"use client"

import { forwardRef, useCallback, useEffect, useMemo, useState } from "react"
import { ChevronDown, ChevronUp, type LucideIcon } from "lucide-react"
import ChatMarkdown from "@/components/chat-markdown"
import SnowCap from "@/components/snow/snow-cap"
import { agentById, type AgentId } from "@/lib/crew/contract"
import type { Forgery } from "./access"
import { Floor, type Tap } from "./floor"
import { Panel, type View } from "./panel"
import { atWork, attemptOf, barred, named, stageOf, took, type Run } from "./run"
import { ALOUD } from "./stops"
import type { Pick } from "./trace"
import type { Voice } from "./use-voice"
import VoiceButton from "./voice-button"

// The floor of the lab: the crew at work on it, what they are doing in a line, and the trace of the run or its access
// log. A small window has the line only, and the rest is on the bench.

/** What the crew is doing, in a line. */
function headline(run: Run | null) {
  if (!run) return "Seven agents on call"
  if (run.state === "stopped") return "Stopped"
  if (run.state === "failed") return "That run failed"
  const attempt = attemptOf(run)
  if (attempt) {
    const who = attempt.agent === "gate" ? "Your question" : agentById[attempt.agent].name
    return attempt.end === undefined ? `${who} is trying to get in` : `${who} ${attempt.ok ? "was turned away" : "got in"}`
  }
  if (barred(run)) return "Turned away at the gate"
  if (run.state === "done") {
    // (a sentence of the reader's own at the checker, or an answer)
    if (run.checked && run.spans.every((s) => s.kind === "check")) return run.checked.missing.length ? "The Checker did not find all of it" : "The Checker found all of it"
    return `Answered in ${took(run.ms)}`
  }
  switch (stageOf(run)) {
    case "planning":
      return "SAITAMA is planning the run"
    case "working": {
      const who = run.spans.filter((s) => s.kind === "work" && s.end === undefined).map((s) => s.agent)
      return `${named(who)} ${who.length > 1 ? "are" : "is"} looking it up`
    }
    case "checking":
      return "Checker is tracing every figure"
    default:
      return "SAITAMA is writing the answer"
  }
}

const short = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most).replace(/\s+\S*$/, "")}…`)

/** What there is to do with the run on the floor: stop it, see how it ends, see it again. */
export type Control = { icon: LucideIcon; filled?: boolean; on?: boolean; label: string; text: string; act: () => void }
/** What of the run is to be seen beside the floor, and whether that needs the room. It is turned to whenever `key` changes. */
export type Focus = { key: string; view: View; tall: boolean }

type Props = {
  run: Run | null
  /** which run it is, and whether it is under way */
  id: number
  live: boolean
  /** (to say what is going on to those who cannot see it) */
  busy: boolean
  asks?: string
  says?: string
  talking?: boolean
  tap?: Tap
  control: Control | null
  focus: Focus
  pick?: Pick
  /** the log is the assignment's, and what is done to it is known there */
  forgery?: Forgery
  forge?: (to: Forgery) => void
  roomy: boolean
  narrow: boolean
  /** (in a call it cannot be switched) */
  voice?: Voice
}

export const Stage = forwardRef<HTMLDivElement, Props>(function Stage({ run, id, live, busy, asks, says, talking, tap, control, focus, pick, forgery, forge, roomy, narrow, voice }, ref) {
  const [over, setOver] = useState<AgentId | null>(null)
  const [view, setView] = useState<View>("trace")
  const [tall, setTall] = useState(false)
  const [own, setOwn] = useState<Forgery>(0)
  const now = headline(run)
  const pointed = over && (over === "gate" || tap?.says[over]) && !live ? agentById[over] : null

  const audit = useCallback(() => {
    setView("access")
    setTall(true)
  }, [])
  useEffect(() => {
    setView(focus.view)
    setTall(focus.tall)
  }, [focus.key, focus.view, focus.tall])
  // any run needs the floor
  useEffect(() => {
    if (live) setTall(false)
    setOwn(0)
  }, [live, id])

  const words = useMemo(() => (says ? <ChatMarkdown text={says} streaming={!!talking} tail={talking ? <span className="ac-caret" aria-hidden /> : null} /> : null), [says, talking])

  return (
    <div className="lab-floor" ref={ref}>
      <div className="lab-view">
        <Floor run={run} id={id} live={live} form={narrow ? "tall" : "wide"} asks={asks ? short(asks, 84) : undefined} says={words} tap={tap} audit={audit} hover={setOver} />
      </div>
      <div className={`lab-rec ${tall ? "is-tall" : ""}`}>
        <SnowCap deep={14} seed={29} />
        <div className="lab-now">
          <p className="lab-line">
            {pointed ? (
              <>
                <b>{pointed.name}</b>
                <span>{`${pointed.role}. ${tap?.says[pointed.id] ?? "Press to see what it ruled"}.`}</span>
              </>
            ) : (
              <>
                <b>{now}</b>
                {narrow ? <span className="lab-asked">{asks ?? "Give them a job below, or watch them do one."}</span> : null}
              </>
            )}
          </p>
          {control ? (
            <button type="button" className={`lab-play ${control.on ? "is-on" : ""}`} onClick={control.act} aria-label={`${control.label}. ${control.text}`} title={control.label}>
              <control.icon size={13} aria-hidden fill={control.filled ? "currentColor" : "none"} />
              <span>{control.text}</span>
            </button>
          ) : null}
          {/* (where there is no room for that in the button) */}
          {narrow && control?.on ? <p className="lab-how">{control.text}</p> : null}
          {voice ? <VoiceButton voice={voice} size={17} read={() => voice.read(ALOUD)} /> : null}
          {roomy ? (
            <button type="button" className="cw-tool" onClick={() => setTall(!tall)} aria-expanded={tall} aria-label={tall ? "Make the trace smaller" : "Make the trace larger"} title={tall ? "Smaller" : "Larger"}>
              {tall ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
            </button>
          ) : null}
        </div>
        {roomy ? <Panel run={run} view={view} setView={setView} pick={pick} forgery={forgery ?? own} forge={forge ?? setOwn} asked={!!forge} /> : null}
      </div>
      <p className="sr-only" role="status">
        {busy ? now : ""}
      </p>
    </div>
  )
})
