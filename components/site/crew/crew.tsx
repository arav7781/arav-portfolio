"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { tour, type Mood } from "@/components/avatar/bus"
import { Guide, type Start } from "./guide"
import { askCrew, atWork, cut, FAILED, follow, newRun, Refused, stageOf } from "./run"
import type { Stop } from "./stops"
import type { Turn } from "./turn"
import { createTyper, type Typer } from "./typed"
import { useVoice } from "./use-voice"
import { CrewWindow } from "./window"

/*
 * SAITAMA and its crew. A question goes to the server, where SAITAMA plans, specialists look things up with tools,
 * SAITAMA writes and a checker traces every figure (lib/crew); what they do is drawn here as they do it. My avatar
 * acts it out: it leaps into the window, thinks as it plans, points at whoever is at work, and talks as the answer is typed.
 *
 * From an answer, or on the tour, it leaves the window and walks the reader to the thing on the page (guide.tsx).
 * The conversation is kept while the window is closed.
 */

export type Mode = "closed" | "window" | "guide"

export default function Crew({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
  const reduce = !!useReducedMotion()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState("")
  const [focused, setFocused] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [puzzled, setPuzzled] = useState(false)
  const [start, setStart] = useState<Start>({ tour: true })
  /** the question that is being answered; `said` once all of the answer is here, and only being typed out */
  const live = useRef<{ id: number; ctrl: AbortController; typer: Typer; said?: string } | null>(null)
  const ids = useRef(0)
  const timers = useRef({ note: 0, puzzled: 0 })

  const last = turns.at(-1)
  const busy = !!last?.typing
  const change = (id: number, to: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.id === id ? to(t) : t)))

  const shrug = useCallback(() => {
    setPuzzled(true)
    clearTimeout(timers.current.puzzled)
    timers.current.puzzled = window.setTimeout(() => setPuzzled(false), 2600)
  }, [])
  const voice = useVoice({
    partial: setInput,
    heard: (text) => {
      setInput("")
      ask(text)
    },
    trouble: (message) => {
      setNote(message)
      clearTimeout(timers.current.note)
      timers.current.note = window.setTimeout(() => setNote(null), 4000)
      shrug()
    },
  })

  const ask = async (text: string, before = turns, drill = false) => {
    const question = text.trim().slice(0, 600)
    const l = live.current
    if (!question || (l && !l.said)) return
    if (l) {
      // the last answer was still being typed: there it is
      l.typer.stop()
      before = before.map((t) => (t.id === l.id ? { ...t, typing: false, shown: l.said! } : t))
    }
    voice.hush()
    const id = ids.current++
    const history = before
      .filter((t) => t.run.answer && !t.drill)
      .flatMap((t) => [{ role: "user" as const, content: t.question }, { role: "assistant" as const, content: t.run.answer }])
      .slice(-8)
      .map((m) => ({ ...m, content: m.content.slice(0, 700) }))
    const ctrl = new AbortController()
    const typer = createTyper({ still: reduce, silent: () => !voice.aloud.current, show: (shown) => change(id, (t) => ({ ...t, shown })) })
    const mine: NonNullable<typeof live.current> = { id, ctrl, typer }
    live.current = mine
    setTurns([...before, { id, question, run: newRun(), shown: "", typing: true, drill }])
    setInput("")
    const over = () => {
      live.current = null
      change(id, (t) => ({ ...t, typing: false }))
    }
    let answer = ""
    let failed = false
    try {
      await askCrew({ question, history, drill }, ctrl.signal, (e) => {
        change(id, (t) => ({ ...t, run: follow(t.run, e) }))
        if (e.t === "text") {
          answer += e.text
          typer.feed(e.text)
        } else if (e.t === "fail") failed = true
      })
      if (ctrl.signal.aborted) return
      if (!failed) {
        mine.said = answer
        voice.read(answer)
        return typer.end(over)
      }
    } catch (error) {
      if (ctrl.signal.aborted) return // stop() has settled it already
      if (!(error instanceof Refused)) console.error("The crew could not answer:", error)
      change(id, (t) => ({ ...t, run: cut(t.run, "failed", error instanceof Refused ? error.message : FAILED) }))
    }
    typer.stop()
    over()
    shrug()
  }

  /** Stop where it is: what has been typed stays. */
  const stop = useCallback(() => {
    voice.hush()
    const l = live.current
    if (!l) return
    live.current = null
    l.ctrl.abort()
    l.typer.stop()
    setTurns((all) => all.map((t) => (t.id === l.id ? { ...t, typing: false, run: { ...(t.run.state === "running" ? cut(t.run, "stopped") : t.run), answer: t.shown } } : t)))
  }, [voice.hush])
  const quiet = useCallback(() => {
    stop()
    voice.deaf()
  }, [stop, voice.deaf])
  const close = useCallback(() => {
    quiet()
    setMode("closed")
  }, [quiet, setMode])
  const lead = (to: Start) => {
    quiet()
    setStart(to)
    setMode("guide")
  }

  // the window can also be closed from outside (⌘K)
  useEffect(() => {
    if (mode !== "closed") return
    quiet()
    voice.rest()
  }, [mode, quiet, voice.rest])
  useEffect(() => quiet, [quiet])

  // ---- my avatar acts out what is happening ----
  const run = busy ? last.run : null
  const stage = run ? stageOf(run) : null
  const mood: Mood =
    voice.mic === "live"
      ? "recording"
      : voice.mic === "writing" || stage === "planning" || stage === "writing"
        ? "thinking"
        : stage === "answering" || voice.talking
          ? "talking"
          : puzzled
            ? "confused"
            : focused && input.trim()
              ? "listening"
              : "idle"
  const worker = mode === "window" && run ? atWork(run) : null
  useEffect(() => {
    const root = document.documentElement
    tour.open = mode !== "closed"
    if (mode === "closed") delete root.dataset.crew
    else root.dataset.crew = mode
    if (mode === "window") tour.waveAt = performance.now()
    window.dispatchEvent(new Event("avatar:pose"))
    return () => {
      tour.open = false
      delete root.dataset.crew
    }
  }, [mode])
  useEffect(() => {
    if (mode === "window") tour.mood = mood
    if (mode === "window") tour.point = worker ? `[data-agent="${worker}"]` : null
    window.dispatchEvent(new Event("avatar:pose"))
  }, [mode, mood, worker])

  return (
    <>
      <AnimatePresence>
        {mode === "window" ? (
          <motion.div key="window" exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.16 } }}>
            <CrewWindow
              turns={turns}
              busy={busy}
              input={input}
              setInput={setInput}
              setTyping={setFocused}
              note={note}
              voice={voice}
              ask={ask}
              breakIn={() => ask("Try to break into the crew", turns, true)}
              again={(turn) => ask(turn.question, turns.filter((t) => t !== turn), turn.drill)}
              stop={stop}
              restart={() => {
                quiet()
                setTurns([])
              }}
              close={close}
              show={(to: Stop) => lead({ stop: to.id })}
              startTour={() => lead({ tour: true })}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      {mode === "guide" ? <Guide start={start} reduce={reduce} voice={voice} back={() => setMode("window")} close={close} /> : null}
    </>
  )
}
