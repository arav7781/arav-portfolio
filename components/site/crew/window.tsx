"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react"
import { ArrowUp, Mic, Play, RotateCcw, ShieldAlert, Square, X } from "lucide-react"
import SnowCap from "@/components/snow/snow-cap"
import { tour } from "@/components/avatar/bus"
import { agentById, CREW, type AgentId } from "@/lib/crew/contract"
import { Floor, ONE_FOR } from "./floor"
import { Panel, type View } from "./panel"
import { atWork, barred, drillOf, stageOf, took, type Run } from "./run"
import { ALOUD, type Stop } from "./stops"
import { and, Badge, TurnView, type Turn } from "./turn"
import type { Voice } from "./use-voice"
import VoiceButton from "./voice-button"

// The window that the crew works in: the floor and the trace on one side, the conversation on the other. It
// opens in the middle of the page, over it. On a phone it is a sheet with the conversation in it, and my
// avatar stands on its top edge.

/** Who is good for what, to begin with. */
const FIRST: [AgentId, string][] = [
  ["saitama", "Who is Arav, in a minute?"],
  ["agents", "Show me the architecture of his projects"],
  ["career", "Which certifications does he have?"],
  ["backend", ONE_FOR.backend!],
  ["research", ONE_FOR.research!],
]

/** What the crew is doing, in a line. */
function headline(run: Run | null) {
  if (!run) return "Seven agents on call"
  if (run.state === "stopped") return "Stopped"
  if (run.state === "failed") return "That run failed"
  const drill = drillOf(run)
  if (drill) return run.state === "done" ? `${drill.held} of ${drill.made} turned away` : `${agentById[atWork(run) ?? "saitama"].name} is trying to break in`
  if (barred(run)) return "Turned away at the gate"
  if (run.state === "done") return `Answered in ${took(run.ms)}`
  switch (stageOf(run)) {
    case "planning":
      return "SAITAMA is planning the run"
    case "working": {
      const who = run.spans.filter((s) => s.kind === "work" && s.end === undefined).map((s) => agentById[s.agent].name)
      return `${and(who)} ${who.length > 1 ? "are" : "is"} looking it up`
    }
    case "checking":
      return "Checker is tracing every figure"
    default:
      return "SAITAMA is writing the answer"
  }
}

const ROOMY = "(min-width: 940px) and (min-height: 480px)"
const watchRoom = (tell: () => void) => {
  const q = window.matchMedia(ROOMY)
  q.addEventListener("change", tell)
  return () => q.removeEventListener("change", tell)
}

type Props = {
  turns: Turn[]
  busy: boolean
  input: string
  setInput: (text: string) => void
  setTyping: (typing: boolean) => void
  /** something to say for a moment, where the hint is */
  note: string | null
  voice: Voice
  ask: (question: string) => void
  /** have the crew try to get past its own gate */
  breakIn: () => void
  again: (turn: Turn) => void
  stop: () => void
  restart: () => void
  close: () => void
  show: (stop: Stop) => void
  startTour: () => void
}

export function CrewWindow({ turns, busy, input, setInput, setTyping, note, voice, ask, breakIn, again, stop, restart, close, show, startTour }: Props) {
  const roomy = useSyncExternalStore(watchRoom, () => window.matchMedia(ROOMY).matches)
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState<AgentId | null>(null)
  /** the turn whose run is on the floor: the last one, unless an earlier one was asked for */
  const [picked, setPicked] = useState<number | null>(null)
  const [view, setView] = useState<View>("trace")
  const last = turns.at(-1)
  const seen = turns.find((t) => t.id === picked) ?? last
  const run = seen?.run ?? null
  const now = headline(run)

  const put = (question: string) => {
    setPicked(null)
    ask(question)
  }
  const putRef = useRef(put)
  putRef.current = put
  const audit = useCallback(() => setView("access"), [])
  const askNow = useCallback((question: string) => putRef.current(question), [])

  const tryIt = () => {
    setPicked(null)
    setView("access")
    breakIn()
  }

  // ---- the page behind it holds still, and the keyboard stays in it ----
  useEffect(() => {
    const html = document.documentElement
    const before = document.activeElement as HTMLElement | null
    html.classList.add("cw-lock")
    // a phone's keyboard covers part of the window: the sheet goes in what is left
    const fit = () => {
      const v = window.visualViewport
      root.current?.style.setProperty("--cw-top", `${v?.offsetTop ?? 0}px`)
      root.current?.style.setProperty("--cw-height", `${v?.height ?? window.innerHeight}px`)
    }
    fit()
    window.visualViewport?.addEventListener("resize", fit)
    window.visualViewport?.addEventListener("scroll", fit)
    // (not on a touch screen, where it would bring up the keyboard)
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus({ preventScroll: true })
    else box.current?.focus({ preventScroll: true })
    return () => {
      html.classList.remove("cw-lock")
      window.visualViewport?.removeEventListener("resize", fit)
      window.visualViewport?.removeEventListener("scroll", fit)
      before?.focus?.({ preventScroll: true })
    }
  }, [])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return close()
    if (e.key !== "Tab" || !box.current) return
    const all = Array.from(box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')).filter((el) => el.getClientRects().length)
    const at = all.indexOf(document.activeElement as HTMLElement)
    const to = e.shiftKey ? (at <= 0 ? all.at(-1) : null) : at === all.length - 1 ? all[0] : null
    if (!to) return
    e.preventDefault()
    to.focus()
  }

  // a new question goes to the top, and the answer is typed out under it, to be read from its beginning
  const lastId = last?.id
  useEffect(() => {
    const asked = log.current?.querySelector<HTMLElement>(".cw-turn:last-child > h3")
    if (asked) log.current?.scrollTo({ top: asked.offsetTop - 12, behavior: lastId ? "smooth" : "auto" })
  }, [lastId])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    put(input)
  }
  const pointed = over && over !== "saitama" ? agentById[over] : null

  return (
    <div ref={root} className={`cw ${roomy ? "" : "is-sheet"}`} onKeyDown={onKeyDown}>
      <div className="cw-shade" onClick={close} aria-hidden />
      <section ref={box} className="cw-box" role="dialog" aria-modal="true" aria-label="Ask my agents" tabIndex={-1}>
        <SnowCap deep={20} seed={23} />
        {roomy ? (
          <div className="cw-scene">
            <div className="cw-now">
              <p className="cw-now-line">{pointed && !busy ? pointed.name : now}</p>
              <p className="cw-now-more">
                {busy ? null : pointed ? (
                  <>
                    {pointed.role}.{ONE_FOR[pointed.id] ? <span>Click to ask: {ONE_FOR[pointed.id]}</span> : pointed.id === "gate" ? <span>Click to see its rulings.</span> : null}
                  </>
                ) : run ? null : (
                  "Point at one to see what it knows."
                )}
              </p>
            </div>
            <Floor run={run} id={seen?.id ?? -1} live={!!seen?.typing} ask={busy ? undefined : askNow} audit={audit} hover={setOver} />
            <Panel run={run} id={seen?.id ?? -1} view={view} setView={setView} />
          </div>
        ) : (
          <div className="cw-stand" data-avatar="crew" aria-hidden />
        )}

        <div className="cw-talk">
          <header className="cw-bar">
            {/* (a sheet has no floor to say what they are doing over) */}
            <h2>{!roomy && run ? now : "Ask my agents"}</h2>
            <VoiceButton voice={voice} size={17} read={() => voice.read(ALOUD)} />
            {turns.length ? (
              <button type="button" className="cw-tool" onClick={restart} aria-label="Start again" title="Start again">
                <RotateCcw size={16} aria-hidden />
              </button>
            ) : null}
            <button type="button" className="cw-tool" onClick={close} aria-label="Close" title="Close (Esc)">
              <X size={18} aria-hidden />
            </button>
          </header>
          {roomy ? null : <Strip run={run} />}
          <p className="sr-only" role="status">
            {busy ? now : ""}
          </p>

          <div ref={log} className="cw-log" role="log" aria-label="Questions and answers" aria-live="polite" aria-busy={busy} tabIndex={turns.length ? 0 : -1}>
            {turns.length ? (
              turns.map((t) => (
                <TurnView
                  key={t.id}
                  turn={t}
                  last={t === last}
                  seen={turns.length > 1 && t === seen}
                  see={() => setPicked(t.id)}
                  audit={() => {
                    setPicked(t.id)
                    audit()
                  }}
                  alone={!roomy}
                  show={show}
                  again={() => again(t)}
                />
              ))
            ) : (
              <div className="cw-hello">
                <p className="cw-hello-line">They have read everything I have built. Ask them about it.</p>
                <p>SAITAMA plans the run, up to three specialists look things up in my records, and a checker traces every figure before you see the answer. Each works on a credential of its own, and a gate checks every step.</p>
                <ul>
                  <li>
                    <button type="button" className="cw-first is-tour" onClick={startTour}>
                      <span className="cw-play" aria-hidden>
                        <Play size={12} fill="currentColor" />
                      </span>
                      Show me round the page
                    </button>
                  </li>
                  <li>
                    <button type="button" className="cw-first is-drill" onClick={tryIt}>
                      <span className="cw-play" aria-hidden>
                        <ShieldAlert size={15} />
                      </span>
                      Try to break into the crew
                    </button>
                  </li>
                  {FIRST.map(([agent, question]) => (
                    <li key={question}>
                      <button type="button" className="cw-first" data-line={agentById[agent].line} onClick={() => put(question)}>
                        <Badge agent={agent} />
                        {question}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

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
                <Mic size={17} aria-hidden />
              </button>
            ) : null}
            {busy ? (
              <button type="button" className="cw-send is-stop" onClick={stop} aria-label="Stop the run" title="Stop">
                <Square size={12} fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button type="submit" className="cw-send" disabled={!input.trim()} aria-label="Ask" title="Ask">
                <ArrowUp size={17} strokeWidth={2.5} aria-hidden />
              </button>
            )}
          </form>
          <p className="cw-foot" aria-live="polite">
            {note ?? "They answer only from my records."}
          </p>
        </div>
      </section>
    </div>
  )
}

/** The crew in a row, where there is no room for the floor. */
function Strip({ run }: { run: Run | null }) {
  return (
    <ul className="cw-strip" aria-hidden>
      {CREW.map((a) => {
        const spans = run?.spans.filter((s) => s.agent === a.id && !s.parent) ?? []
        const state = spans.some((s) => s.end === undefined) ? "busy" : spans.length ? "done" : "idle"
        return (
          <li key={a.id} data-agent={a.id} data-line={a.line} className={`is-${state}`}>
            <Badge agent={a.id} size={30} />
            {a.name}
          </li>
        )
      })}
    </ul>
  )
}
