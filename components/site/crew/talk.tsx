"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowRight, Mic, MicOff, PhoneOff } from "lucide-react"
import ChatMarkdown from "@/components/chat-markdown"
import { TOPICS_SPOKEN } from "@/lib/call"
import type { CallState } from "./call"
import { Exhibits } from "./exhibits"
import { and, atWork, stageOf, type Run } from "./run"
import { agentById } from "@/lib/crew/contract"
import { placeOf, type Stop } from "./stops"
import { Example, Strip } from "./strip"
import type { Asking } from "./use-asking"
import type { Talk as Line } from "./use-talk"

// The reader talks to SAITAMA (call.ts): what is said on both sides as it runs by, whose turn it is and why, and under
// it the last question with its answer, and what there is to see with that.

const SOUNDS: Record<NonNullable<CallState["sounds"]>, string> = {
  whole: "That sounds finished.",
  cut: "There is more to come, so it waits.",
  thinking: "Take your time.",
  open: "Was that all?",
}
const TROUBLE: Record<NonNullable<CallState["trouble"]>, string> = {
  blocked: "Your browser keeps the microphone from this page. Allow it beside the address, and start again.",
  none: "There is no microphone to be found.",
  busy: "The microphone could not be opened. Another program may be using it.",
  deaf: "Nobody can write down what you say just now. Please type your question instead.",
}

/** What the crew is doing for it, in a few words. */
function at(run: Run | undefined) {
  if (!run) return "Asking the crew"
  if (run.state !== "running") return "Putting it into words"
  const stage = stageOf(run)
  if (stage === "planning") return "Planning who looks it up"
  if (stage === "checking") return "Checking every figure"
  if (stage === "writing" || stage === "answering") return "Putting it into words"
  const who = run.spans.filter((s) => s.kind === "work" && s.end === undefined).map((s) => agentById[s.agent].name)
  return who.length ? `${and(who)} ${who.length > 1 ? "are" : "is"} looking it up` : agentById[atWork(run) ?? "saitama"].name
}
const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`

type Props = {
  talk: Line
  asking: Asking
  still: boolean
  show: (stop: Stop) => void
  /** to the questions that have been asked, with all that belongs to them */
  toAsked: () => void
}

export function Talk({ talk, asking, still, show, toAsked }: Props) {
  const { state, on, start } = talk
  const [asked, setAsked] = useState(0) // how many questions there were when the call began
  // (the key that began or ended it is gone, and the keyboard would begin again at the top of the page)
  const key = useRef<HTMLButtonElement>(null)
  const was = useRef(on)
  useEffect(() => {
    if (was.current !== on && !on && document.activeElement === document.body) key.current?.focus({ preventScroll: true })
    was.current = on
  }, [on])
  if (on) return <InCall talk={talk} asking={asking} still={still} show={show} since={asked} />
  const count = asking.turns.length - asked
  return (
    <div className="tk is-off">
      <h3>Talk to SAITAMA</h3>
      <p>Ask out loud, and stop when you have finished. It can tell that from a pause to think, and you can talk over it at any time.</p>
      <Example />
      {state.trouble ? (
        <p className="tk-trouble" role="alert">
          {TROUBLE[state.trouble]}
        </p>
      ) : null}
      <button
        ref={key}
        type="button"
        className="tk-start"
        onClick={() => {
          setAsked(asking.all.current.length)
          start()
        }}
      >
        <Mic size={22} aria-hidden />
        {state.since ? "Start again" : "Start talking"}
      </button>
      {state.since && count > 0 ? (
        <button type="button" className="tk-link" onClick={toAsked}>
          Read what you asked, and the answers
          <ArrowRight size={14} aria-hidden />
        </button>
      ) : null}
      <Ideas />
      <p className="tk-small">
        Your browser asks you for the microphone. Groq writes down what you say{talk.captions ? ", and so does your browser's own service, for the words you see as you speak" : ""}. This site keeps none of it. The voice is computer-made.
      </p>
    </div>
  )
}

/** Something to say, for whoever does not know what. */
const Ideas = () => (
  <div className="tk-say">
    <h4>You could say</h4>
    <ul>
      {TOPICS_SPOKEN.map((t) => (
        <li key={t}>“{t}”</li>
      ))}
    </ul>
  </div>
)

function InCall({ talk, asking, still, show, since }: Omit<Props, "toAsked"> & { since: number }) {
  const { state, end, mute, call } = talk
  const { phase, heard, says, sounds, took, muted } = state
  const [turn, ...earlier] = asking.turns.slice(since).reverse()
  const [picked, setPicked] = useState("")
  const card = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setPicked("")
    words.current?.scrollTo({ top: 0 })
  }, [turn?.id])
  useEffect(() => {
    if (document.activeElement === document.body) card.current?.focus({ preventScroll: true })
  }, [])

  const hearing = phase === "hearing"
  const title = muted ? "You are muted" : { off: "", opening: "Waiting for your microphone", listening: "Listening", hearing: "Listening to you", thinking: at(turn?.run), talking: "Talking" }[phase]
  const hint = muted
    ? "It cannot hear you."
    : phase === "opening"
      ? "Your browser asks you for it."
      : hearing
        ? sounds
          ? SOUNDS[sounds]
          : ""
        : phase === "talking"
          ? "Talk over it whenever you like."
          : phase === "listening"
            ? turn
              ? "Go on, or say “again”, “show me” or “bye”."
              : "Ask something about his work."
            : ""
  const place = turn && turn.run.state === "done" ? placeOf(turn.question, turn.run, picked) : undefined

  return (
    <div ref={card} className={`tk is-on is-${phase}`} tabIndex={-1}>
      <header>
        <p role="status">
          <b>{title}</b>
          <span>{hint}</span>
        </p>
        <Clock since={state.since} />
      </header>
      <Strip call={call} still={still} />
      <div className="tk-keys">
        <button type="button" className="cw-key" onClick={() => mute(!muted)} aria-pressed={muted} disabled={phase === "opening"}>
          {muted ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}
          {muted ? "Unmute" : "Mute"}
        </button>
        <button type="button" className="cw-key tk-end" onClick={end}>
          <PhoneOff size={16} aria-hidden />
          End the call
        </button>
      </div>

      <div ref={words} className="tk-words" tabIndex={-1}>
        {hearing || (phase === "thinking" && heard) ? (
          <p className="tk-you">{heard || "…"}</p>
        ) : says && phase === "talking" ? (
          <p className="tk-me">{says}</p>
        ) : turn ? (
          <>
            <p className="tk-you">{turn.question}</p>
            {turn.run.state === "failed" ? <p className="tk-me">{turn.run.error}</p> : turn.shown ? <ChatMarkdown text={turn.shown} streaming={turn.typing} /> : null}
          </>
        ) : null}
        {!turn && !hearing ? <Ideas /> : null}
        {turn && turn.run.state === "done" && !hearing ? (
          <>
            {place ? (
              <button type="button" className="cw-key is-main" onClick={() => show(place)}>
                Show me {place.label} on the page
                <ArrowRight size={15} aria-hidden />
              </button>
            ) : null}
            <Exhibits question={turn.question} run={turn.run} picked={setPicked} />
          </>
        ) : null}
        {earlier.length ? (
          <section className="tk-before" aria-label="Earlier in this call">
            {earlier.map((t) => (
              <div key={t.id}>
                <h4>{t.question}</h4>
                <p>{t.run.error ?? (t.shown || "You went on before there was an answer.")}</p>
              </div>
            ))}
          </section>
        ) : null}
      </div>

      {took ? (
        <dl className="tk-took">
          <div>
            <dt>Your turn was over after</dt>
            <dd>{seconds(took.silence)}</dd>
          </div>
          <div>
            <dt>The crew took</dt>
            <dd>{took.crew ? seconds(took.crew) : "…"}</dd>
          </div>
          <div>
            <dt>The voice took</dt>
            <dd>{took.voice ? seconds(took.voice) : "…"}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  )
}

/** How long it has been going on. */
function Clock({ since }: { since: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  const s = Math.max(0, Math.floor((performance.now() - since) / 1000))
  return <time>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</time>
}
