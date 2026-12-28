"use client"

import { useCallback, useRef, useState } from "react"
import type { RunEvent } from "@/lib/crew/contract"
import { askCrew, cut, FAILED, follow, newRun, Refused } from "./run"
import type { Turn } from "./turn"
import { createTyper, type Typer } from "./typed"
import { useVoice } from "./use-voice"

/** What a call makes of an answer: it is said when nobody else is talking, and typed out as it is said. */
export type Said = {
  /** this much of it begins to be heard, and lasts so many seconds */
  piece(text: string, seconds: number): void
  /** all of it has been said */
  over(): void
}
type InCall = { answer(text: string, said: Said): void; failed(): void }

/**
 * The reader's own questions to the crew, typed or spoken: each is a run on the server, and its answer is typed out as
 * it comes, and read out if the voice is on. `begin` is called as soon as a question is on its way.
 */
export function useAsking({ still, begin, shrug }: { still: boolean; begin: () => void; shrug: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([])
  /** the run that is on the bench; null: the things to ask */
  const [at, setAt] = useState<number | null>(null)
  const [input, setInput] = useState("")
  /** the question that is being answered; `said` once all of the answer is here, and only being typed out */
  const live = useRef<{ id: number; ctrl: AbortController; typer: Typer; said?: string } | null>(null)
  const events = useRef(new Map<number, RunEvent[]>())
  const ids = useRef(0)
  // (what there is at this moment, for whoever cannot wait for the next render)
  const all = useRef<Turn[]>([])
  const put = useCallback((to: Turn[]) => setTurns((all.current = to)), [])
  const change = useCallback((id: number, to: (t: Turn) => Turn) => put(all.current.map((t) => (t.id === id ? to(t) : t))), [put])

  const busy = !!turns.at(-1)?.typing
  const seen = turns.find((t) => t.id === at)
  const voice = useVoice()
  const { hush, read, aloud } = voice

  /** `without` one that it takes the place of; `call`: it was asked in a call. */
  const ask = async (text: string, { without, call }: { without?: Turn; call?: InCall } = {}) => {
    const question = text.trim().slice(0, 600)
    const l = live.current
    if (!question || (l && !l.said)) return
    if (l) {
      // the last answer was still being typed: there it is
      l.typer.stop()
      change(l.id, (t) => ({ ...t, typing: false, shown: l.said! }))
    }
    if (!call) hush()
    const before = all.current.filter((t) => t !== without && t.id !== without?.id)
    const id = ids.current++
    const history = before
      .filter((t) => t.run.answer)
      .flatMap((t) => [{ role: "user" as const, content: t.question }, { role: "assistant" as const, content: t.run.answer }])
      .slice(-8)
      .map((m) => ({ ...m, content: m.content.slice(0, 700) }))
    const ctrl = new AbortController()
    const typer = createTyper({ still, silent: () => !aloud.current, show: (shown) => change(id, (t) => ({ ...t, shown })) })
    const mine: NonNullable<typeof live.current> = { id, ctrl, typer }
    live.current = mine
    const log: RunEvent[] = []
    events.current.set(id, log)
    put([...before, { id, question, run: newRun(), shown: "", typing: true }])
    setAt(id)
    setInput("")
    begin()
    const over = () => {
      if (live.current === mine) live.current = null
      change(id, (t) => ({ ...t, typing: false }))
    }
    let answer = ""
    let failed = false
    try {
      await askCrew({ question, history, aloud: !!call }, ctrl.signal, (e) => {
        log.push(e)
        change(id, (t) => ({ ...t, run: follow(t.run, e) }))
        if (e.t === "text") {
          answer += e.text
          if (!call) typer.feed(e.text)
        } else if (e.t === "fail") failed = true
      })
      if (ctrl.signal.aborted) return
      if (!failed) {
        mine.said = answer
        if (!call) {
          read(answer)
          return typer.end(over)
        }
        return call.answer(answer, {
          piece: (text, seconds) => live.current === mine && typer.feed(`${text} `, seconds),
          over: () => {
            if (live.current !== mine) return
            typer.stop()
            change(id, (t) => ({ ...t, shown: answer }))
            over()
          },
        })
      }
    } catch (error) {
      if (ctrl.signal.aborted) return // stop() has settled it already
      if (!(error instanceof Refused)) console.error("The crew could not answer:", error)
      change(id, (t) => ({ ...t, run: cut(t.run, "failed", error instanceof Refused ? error.message : FAILED) }))
    }
    typer.stop()
    over()
    call?.failed()
    shrug()
  }

  /** Stop where it is: what has been typed stays, or, `whole`, all of the answer if it is here. */
  const stop = useCallback((whole = false) => {
    hush()
    const l = live.current
    if (!l) return
    live.current = null
    l.ctrl.abort()
    l.typer.stop()
    if (whole && l.said) return change(l.id, (t) => ({ ...t, typing: false, shown: l.said! }))
    change(l.id, (t) => ({ ...t, typing: false, run: { ...(t.run.state === "running" ? cut(t.run, "stopped") : t.run), answer: t.shown.trim() } }))
  }, [hush, change])

  return {
    turns,
    /** … at this very moment */
    all,
    /** the run that is on the bench, and what the server sent of it, once it is over */
    seen,
    sent: seen && !seen.typing && seen.run.state === "done" ? events.current.get(seen.id) : undefined,
    pick: setAt,
    busy,
    input,
    setInput,
    voice,
    ask,
    again: (turn: Turn) => ask(turn.question, { without: turn }),
    stop,
    restart: () => {
      stop()
      put([])
      setAt(null)
    },
  }
}
export type Asking = ReturnType<typeof useAsking>
