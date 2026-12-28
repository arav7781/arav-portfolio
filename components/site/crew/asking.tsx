"use client"

import { useEffect, useRef, type FormEvent, type RefObject } from "react"
import { ArrowRight, ArrowUp, Footprints, Mic, RotateCcw, Square } from "lucide-react"
import { tour } from "@/components/avatar/bus"
import { agentById, type AgentId } from "@/lib/crew/contract"
import type { Stop } from "./stops"
import { Badge, TurnView } from "./turn"
import type { Asking as Questions } from "./use-asking"

// The reader asks the crew whatever they like: the question field, and under it something to begin with, or the run
// that was asked for with its answer. One run at a time: the others are a number each.

/** A question for each specialist: a press on it, on the floor, asks that. */
export const ONE_FOR: Partial<Record<AgentId, string>> = {
  backend: "How has Arav used Kafka in production?",
  agents: "What AI agents has he built?",
  data: "What has he done with SQL and Hadoop?",
  research: "What has he published and patented?",
  career: "What did he ship at Bajaj Finserv Health?",
}
/** Who is good for what, to begin with. */
const FIRST: [AgentId, string][] = [
  ["saitama", "Who is Arav, in a minute?"],
  ["agents", "Show me the architecture of his projects"],
  ["career", "Which certifications does he have?"],
  ["backend", ONE_FOR.backend!],
  ["research", ONE_FOR.research!],
]

type Props = {
  asking: Questions
  field: RefObject<HTMLInputElement | null>
  setTyping: (typing: boolean) => void
  /** there is no trace beside it (a small window) */
  alone: boolean
  audit: () => void
  show: (stop: Stop) => void
  startTour: () => void
}

export function Asking({ asking, field, setTyping, alone, audit, show, startTour }: Props) {
  const { turns, seen, pick, busy, input, setInput, voice, ask, again, stop, restart, note } = asking
  const log = useRef<HTMLDivElement>(null)
  const runs = useRef<HTMLDivElement>(null)

  // what was on it makes way for a new run, which is read from its beginning
  const id = seen?.id
  const before = useRef(id)
  useEffect(() => {
    if (before.current === id) return
    before.current = id
    log.current?.scrollTo({ top: 0 })
    runs.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
    // (the button that was pressed for it may be gone, and the keyboard goes on from here)
    if (document.activeElement === document.body) log.current?.focus({ preventScroll: true })
  }, [id])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    ask(input)
    // a phone puts its keyboard away, or it would cover the run
    if (window.matchMedia("(pointer: coarse)").matches) (document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <div className={`lab-asking ${seen ? "has-run" : ""}`}>
      <form className="cw-ask" onSubmit={onSubmit}>
        <input
          ref={field}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            // each key typed is a nod, though not every one
            if (performance.now() - tour.nodAt > 450) tour.nodAt = performance.now()
          }}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          placeholder={voice.mic === "live" ? "Listening…" : voice.mic === "writing" ? "Writing down what you said…" : turns.length ? "Ask something else…" : "Ask about my work…"}
          aria-label="Your question"
          maxLength={600}
          enterKeyHint="send"
          autoComplete="off"
        />
        {voice.can.listen ? (
          <button
            type="button"
            className={`cw-mic is-${voice.mic}`}
            onClick={voice.toggleMic}
            disabled={busy || voice.mic === "writing"}
            aria-pressed={voice.mic === "live"}
            aria-label="Ask out loud"
            title={voice.mic === "live" ? "Stop listening" : "Ask out loud"}
          >
            <Mic size={18} aria-hidden />
          </button>
        ) : null}
        {busy ? (
          <button type="button" className="cw-send is-stop" onClick={stop} aria-label="Stop the run" title="Stop">
            <Square size={12} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button type="submit" className="cw-send" disabled={!input.trim()} aria-label="Ask" title="Ask">
            <ArrowUp size={18} strokeWidth={2.5} aria-hidden />
          </button>
        )}
      </form>

      {turns.length ? (
        <div className="lab-runs">
          <div ref={runs} role="group" aria-label="Your questions">
            <button type="button" aria-pressed={!seen} onClick={() => pick(null)}>
              Things to ask
            </button>
            {turns.map((t, i) => (
              <button key={t.id} type="button" aria-pressed={t === seen} onClick={() => pick(t.id)} aria-label={`Question ${i + 1}: ${t.question}`} title={t.question}>
                {i + 1}
              </button>
            ))}
          </div>
          <button type="button" className="cw-tool" onClick={restart} aria-label="Clear your questions" title="Clear your questions">
            <RotateCcw size={16} aria-hidden />
          </button>
        </div>
      ) : null}

      <div ref={log} className="cw-log" role="log" aria-label="Answers" aria-live="polite" aria-busy={busy} tabIndex={-1}>
        {seen ? (
          <TurnView key={seen.id} turn={seen} last={seen === turns.at(-1)} alone={alone} audit={audit} show={show} again={() => again(seen)} />
        ) : (
          <div className="lab-tries">
            <ul>
              {FIRST.map(([agent, question]) => (
                <li key={question}>
                  <button type="button" className="cw-first" data-line={agentById[agent].line} onClick={() => ask(question)}>
                    <Badge agent={agent} />
                    {question}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="lab-round" onClick={startTour}>
              <Footprints size={22} aria-hidden />
              <span>
                <b>Show me round the page</b>
                My avatar walks you through it, and explains each architecture.
              </span>
              <ArrowRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <p className="cw-foot" aria-live="polite">
        {note ?? "They answer only from my records."}
      </p>
    </div>
  )
}
