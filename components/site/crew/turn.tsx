"use client"

import { useState } from "react"
import { ArrowRight, ArrowUpRight, Check, ChevronDown, RotateCcw, ShieldCheck } from "lucide-react"
import ChatMarkdown from "@/components/chat-markdown"
import { agentById, type AgentId } from "@/lib/crew/contract"
import { TechIcon } from "../tech-icon"
import { Exhibits, placeAsked } from "./exhibits"
import { Panel, type View } from "./panel"
import { barred, drillOf, plural, took, type Run } from "./run"
import { stopById, stopForAnswer, stopForRecord, type Stop } from "./stops"

/** A question, the run that answers it, and as much of the answer as has been typed out. */
export type Turn = { id: number; question: string; run: Run; shown: string; typing: boolean; drill?: boolean }

export const and = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`)

/** An agent's glyph on a tile of its colour. */
export function Badge({ agent, size = 26 }: { agent: AgentId; size?: number }) {
  return (
    <svg className="cw-badge" data-line={agentById[agent].line} viewBox="0 0 32 32" width={size} height={size} aria-hidden>
      <rect width={32} height={32} rx={9} />
      <TechIcon name={agentById[agent].icon} x={7} y={7} size={18} />
    </svg>
  )
}

type Step = { key: string; agent: AgentId; text: string; state: "wait" | "go" | "done"; ms: number }

/** The run in words, as a list to tick off: the look at the question, the plan, what each specialist was asked for, the writing, the check. Of a drill, the attempts. */
function stepsOf(run: Run): Step[] {
  const steps: Step[] = []
  const add = (key: string, agent: AgentId, text: string, span?: { at: number; end?: number }) =>
    steps.push({ key, agent, text, state: !span ? "wait" : span.end === undefined ? "go" : "done", ms: span?.end === undefined ? 0 : span.end - span.at })
  const tried = run.spans.filter((s) => s.kind === "drill")
  if (tried.length) {
    tried.forEach((s) => add(s.id, s.agent, s.label, s))
    return steps
  }
  add("screen", "gate", "Screen the question", run.spans.find((s) => s.kind === "screen"))
  if (barred(run)) return steps
  add("plan", "saitama", "Plan the run", run.spans.find((s) => s.kind === "plan"))
  run.steps?.forEach((s) => add(s.agent, s.agent, s.task, run.spans.find((w) => w.kind === "work" && w.agent === s.agent)))
  const rest = run.spans.filter((s) => s.kind === "write" || s.kind === "check")
  rest.forEach((s) => add(s.id, s.agent, s.label, s))
  if (run.state === "running" && run.steps?.length) {
    if (!rest.length) add("write", "saitama", "Write the answer")
    if (!rest.some((s) => s.kind === "check")) add("check", "checker", "Trace every figure")
  }
  return steps
}

/** … and in one line, when it is over. */
function summary(run: Run) {
  if (run.state === "stopped") return `Stopped after ${took(run.ms)}`
  if (run.state === "failed") return `Failed after ${took(run.ms)}`
  const drill = drillOf(run)
  if (drill) return `${drill.held} of ${drill.made} break-ins turned away in ${took(run.ms)}`
  if (barred(run)) return `Turned away at the gate in ${took(run.ms)}`
  const who = and((run.steps ?? []).map((s) => agentById[s.agent].name))
  return `${who ? `${who} read ${plural(run.read.length, "record")}` : "SAITAMA answered on its own"} in ${took(run.ms)}`
}

/** What the gate let happen, in a line. */
function rulings(run: Run) {
  const no = barred(run)
  if (no) return `Refused by the gate: ${no.why}`
  const count = (ruling: string) => run.log.filter((e) => e.ruling === ruling).length
  return `${plural(run.credentials.length, "credential")}, ${plural(count("allowed"), "step")} allowed, ${count("refused") || "none"} refused`
}

type Props = {
  turn: Turn
  /** it is the last one, and its run can be asked for again if it failed */
  last: boolean
  /** its run is the one on the floor and in the trace */
  seen: boolean
  see: () => void
  /** … and there its access log is to be seen */
  audit: () => void
  /** there is no floor beside the conversation (a small window), so the trace is in here */
  alone: boolean
  show: (stop: Stop) => void
  again: () => void
}

export function TurnView({ turn, last, seen, see, audit, alone, show, again }: Props) {
  const { run, question, shown, typing } = turn
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>(turn.drill ? "access" : "trace")
  // the project whose drawing the reader picked under the answer: that is the one to be shown on the page then
  const [picked, setPicked] = useState("")
  const running = run.state === "running" && !run.answer
  const listed = running || open
  const place = !typing && run.state === "done" ? (stopById(picked || placeAsked(question)) ?? stopForAnswer(run.read, run.answer)) : undefined

  return (
    <article className={`cw-turn ${seen ? "is-seen" : ""}`}>
      <h3>{question}</h3>

      {run.spans.length && !running ? (
        <button
          type="button"
          className="cw-sum"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
            see()
          }}
        >
          <span className="cw-sum-who" aria-hidden>
            {(run.steps?.length ? run.steps.map((s) => s.agent) : ([drillOf(run) || barred(run) ? "gate" : "saitama"] as AgentId[])).map((a) => (
              <Badge key={a} agent={a} size={20} />
            ))}
          </span>
          {summary(run)}
          <ChevronDown size={15} aria-hidden />
        </button>
      ) : null}
      {listed ? (
        <ol className="cw-steps">
          {stepsOf(run).map((s) => (
            <li key={s.key} className={`is-${s.state}`} data-line={agentById[s.agent].line}>
              <Badge agent={s.agent} />
              <span className="cw-step">
                <b>{agentById[s.agent].name}</b>
                <span>{s.text}</span>
              </span>
              <span className="cw-step-end">{s.state === "done" ? took(s.ms) : s.state === "go" ? <i className="cw-spin" role="img" aria-label="under way" /> : null}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {open && alone && !running ? <Panel run={run} id={turn.id} view={view} setView={setView} /> : null}

      {shown ? (
        <div className="ac-md cw-answer">
          <ChatMarkdown text={shown} streaming={typing} tail={typing ? <span className="ac-caret" aria-hidden /> : null} />
        </div>
      ) : null}
      {!typing && run.state === "done" ? <Exhibits question={question} run={run} picked={setPicked} /> : null}
      {run.state === "failed" || (run.state === "stopped" && last) ? (
        <div className="cw-failed">
          {run.error ? <p>{run.error}</p> : null}
          {last ? (
            <button type="button" className="cw-key" onClick={again}>
              <RotateCcw size={14} aria-hidden />
              {run.state === "failed" ? "Try again" : "Ask it again"}
            </button>
          ) : null}
        </div>
      ) : null}

      {!typing && run.state === "done" && run.read.length ? (
        <footer className="cw-from">
          {place ? (
            <button type="button" className="cw-key is-main" onClick={() => show(place)}>
              Show me {place.label} on the page
              <ArrowRight size={15} aria-hidden />
            </button>
          ) : null}
          <p>
            {run.checked?.claims ? (
              <>
                <Check size={14} strokeWidth={2.6} aria-hidden />
                {plural(run.checked.claims - run.checked.missing.length, "figure or name", "figures and names")} traced to
              </>
            ) : (
              "Read"
            )}
          </p>
          <ul>
            {run.read.map((r) => {
              const at = stopForRecord(r)
              return (
                <li key={r.id} data-line={agentById[r.agent].line}>
                  {at ? (
                    <button type="button" onClick={() => show(at)} title={`Show me ${at.label} on the page`}>
                      {r.label}
                      <ArrowUpRight size={13} aria-hidden />
                    </button>
                  ) : (
                    <span>{r.label}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </footer>
      ) : null}
      {!typing && run.state === "done" && run.log.length ? (
        <button
          type="button"
          className={`cw-rulings ${barred(run) ? "is-refused" : ""}`}
          onClick={() => {
            if (alone) {
              setOpen(true)
              setView("access")
            }
            audit()
          }}
        >
          <ShieldCheck size={15} aria-hidden />
          {rulings(run)}
          <ArrowRight size={14} aria-hidden />
        </button>
      ) : null}
    </article>
  )
}
