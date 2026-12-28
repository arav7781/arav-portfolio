"use client"

import { useCallback, useRef, useState } from "react"
import type { RunEvent } from "@/lib/crew/contract"
import { askCrew, cut, FAILED, follow, newRun, Refused } from "./run"
import type { Turn } from "./turn"
import { createTyper, type Typer } from "./typed"
import { useVoice } from "./use-voice"

/**
 * The reader's own questions to the crew, typed or spoken: each is a run on the server, and its answer is typed out as
 * it comes, and read out if the voice is on. `begin` is called as soon as a question is on its way.
 */
export function useAsking({ still, begin, shrug }: { still: boolean; begin: () => void; shrug: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([])
  /** the run that is on the bench; null: the things to ask */
  const [at, setAt] = useState<number | null>(null)
  const [input, setInput] = useState("")
  const [note, setNote] = useState<string | null>(null)
  /** the question that is being answered; `said` once all of the answer is here, and only being typed out */
  const live = useRef<{ id: number; ctrl: AbortController; typer: Typer; said?: string } | null>(null)
  const events = useRef(new Map<number, RunEvent[]>())
  const ids = useRef(0)
  const noted = useRef(0)

  const busy = !!turns.at(-1)?.typing
  const seen = turns.find((t) => t.id === at)
  const change = (id: number, to: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.id === id ? to(t) : t)))

  const voice = useVoice({
    partial: setInput,
    heard: (text) => {
      setInput("")
      ask(text)
    },
    trouble: (message) => {
      setNote(message)
      clearTimeout(noted.current)
      noted.current = window.setTimeout(() => setNote(null), 4000)
      shrug()
    },
  })

  const ask = async (text: string, before = turns) => {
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
      .filter((t) => t.run.answer)
      .flatMap((t) => [{ role: "user" as const, content: t.question }, { role: "assistant" as const, content: t.run.answer }])
      .slice(-8)
      .map((m) => ({ ...m, content: m.content.slice(0, 700) }))
    const ctrl = new AbortController()
    const typer = createTyper({ still, silent: () => !voice.aloud.current, show: (shown) => change(id, (t) => ({ ...t, shown })) })
    const mine: NonNullable<typeof live.current> = { id, ctrl, typer }
    live.current = mine
    const log: RunEvent[] = []
    events.current.set(id, log)
    setTurns([...before, { id, question, run: newRun(), shown: "", typing: true }])
    setAt(id)
    setInput("")
    begin()
    const over = () => {
      live.current = null
      change(id, (t) => ({ ...t, typing: false }))
    }
    let answer = ""
    let failed = false
    try {
      await askCrew({ question, history }, ctrl.signal, (e) => {
        log.push(e)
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

  return {
    turns,
    /** the run that is on the bench, and what the server sent of it, once it is over */
    seen,
    sent: seen && !seen.typing && seen.run.state === "done" ? events.current.get(seen.id) : undefined,
    pick: setAt,
    busy,
    input,
    setInput,
    /** something to say for a moment, where the hint is */
    note,
    voice,
    ask,
    again: (turn: Turn) => ask(turn.question, turns.filter((t) => t !== turn)),
    stop,
    restart: () => {
      stop()
      setTurns([])
      setAt(null)
    },
  }
}
export type Asking = ReturnType<typeof useAsking>
