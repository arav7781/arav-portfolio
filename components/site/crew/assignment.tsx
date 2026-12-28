"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { ArrowRight, Check, FastForward, ShieldCheck, X } from "lucide-react"
import { agentById, ATTACKS, SPECIALISTS } from "@/lib/crew/contract"
import { plain } from "@/components/avatar/lines"
import Certificate from "./certificate"
import { Panel } from "./panel"
import { attemptOf, named, plural, took } from "./run"
import { culprit, JOBS, lessonOf, nameOf, TASKS, WAYS } from "./tasks"
import { Badge } from "./turn"
import type { Assignment as Work } from "./use-assignment"

// The assignment, as it lies on the bench: a sheet with five tasks on the crew (use-assignment.ts). The one that is open
// says what to do, and what came of it; those that are done keep a line of that, as a lab report does.

type Props = {
  work: Work
  /** there is no trace beside it (a small window), so it is in here */
  alone: boolean
  toAsk: () => void
  startTour: () => void
}

export function Assignment({ work, alone, toAsk, startTour }: Props) {
  const { at, report, over, busy } = work
  const sheet = useRef<HTMLDivElement>(null)
  const was = useRef(at)
  useEffect(() => {
    if (was.current === at) return
    was.current = at
    // the button that led here is gone, so the keyboard goes on from the name of what has opened
    const head = sheet.current?.querySelector<HTMLElement>(".is-open h4, .la-end h3")
    head?.focus({ preventScroll: true })
    const scroll = sheet.current
    const row = head?.closest<HTMLElement>("li, .la-end")
    if (!scroll || !row) return
    if (!alone) scroll.scrollTo({ top: row.offsetTop - 70, behavior: "smooth" })
    else row.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [at, alone])

  // what came of it is brought into view, and the way on with it
  const done = at < report.length && !busy
  const told = `${work.verdict?.missing} ${work.forgery} ${work.way} ${work.pressed?.id} ${work.trouble}`
  useEffect(() => {
    const scroll = sheet.current
    const last = scroll?.querySelector<HTMLElement>(".is-open .la-task > :last-child")
    if (alone || !scroll || !last || (!done && !work.trouble)) return
    const below = last.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom + 22
    if (below > 0) scroll.scrollBy({ top: below, behavior: "smooth" })
  }, [alone, done, told, work.trouble])

  return (
    <div ref={sheet} className="la">
      {over ? (
        <Certificate work={work} toAsk={toAsk} startTour={startTour} />
      ) : (
        <header className="la-head">
          <h3>Run a crew of AI agents</h3>
          <p>A lab assignment on my seven agents, in five small tasks.</p>
        </header>
      )}
      <p className="la-bar">
        {TASKS.map((t, i) => (
          <i key={t} className={i < report.length ? "is-done" : i === at ? "is-on" : ""} aria-hidden />
        ))}
        <span>
          {report.length} of {TASKS.length}
          <span className="sr-only"> tasks done</span>
        </span>
      </p>
      <ol className="la-tasks">
        {TASKS.map((name, i) => {
          const ticked = i < report.length
          const open = i === at
          const Body = BODIES[i]
          return (
            <li key={name} className={`${open ? "is-open" : ""} ${ticked ? "is-done" : ""}`} aria-current={open ? "step" : undefined}>
              <span className="la-n" aria-hidden>
                {ticked ? <Check size={15} strokeWidth={3} /> : i + 1}
              </span>
              {open ? (
                <div className="la-task">
                  <h4 tabIndex={-1}>{name}</h4>
                  <Body work={work} alone={alone} />
                  {work.trouble ? <Say no>{work.trouble}</Say> : null}
                  {done ? (
                    <button type="button" className="cw-key is-main la-next" onClick={() => work.open(i + 1)}>
                      {TASKS[i + 1] ? `Next: ${TASKS[i + 1]}` : "Finish the lab"}
                      <ArrowRight size={15} aria-hidden />
                    </button>
                  ) : null}
                </div>
              ) : i <= report.length ? (
                <button type="button" className="la-row" onClick={() => work.open(i)}>
                  <b>{name}</b>
                  {ticked ? <span>{report[i]}</span> : null}
                </button>
              ) : (
                <p className="la-row">
                  <b>{name}</b>
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

type BodyProps = { work: Work; alone: boolean }

/** What came of it: right, wrong, or neither. */
function Say({ yes, no, children }: { yes?: boolean; no?: boolean; children: ReactNode }) {
  return <div className={`la-say ${yes ? "is-yes" : no ? "is-no" : ""}`}>{children}</div>
}

// ---------- 1 ----------

function Job({ work }: BodyProps) {
  const { job, own, guess, acts, busy, put } = work
  const act = acts.job
  const sent = act?.run.steps?.map((s) => s.agent) ?? null
  const mine = job >= JOBS.length
  const people = (
    <div className="la-crew" role="group" aria-label={act ? "Whom it sent" : "Whom will it send?"}>
      {SPECIALISTS.map((id) => {
        const picked = guess.has(id)
        const went = !!sent?.includes(id)
        const face = (
          <>
            <Badge agent={id} size={26} />
            {agentById[id].name}
            {sent && (went || picked) ? went ? <Check size={15} strokeWidth={3} aria-label="was sent" /> : <X size={15} strokeWidth={3} aria-label="was not sent" /> : null}
          </>
        )
        return act ? (
          <span key={id} className={`${picked ? "is-picked" : ""} ${sent ? (went ? "is-sent" : "is-out") : ""}`} data-line={agentById[id].line}>
            {face}
          </span>
        ) : (
          <button key={id} type="button" className={picked ? "is-picked" : ""} data-line={agentById[id].line} aria-pressed={picked} title={agentById[id].role} onClick={() => work.toggle(id)}>
            {face}
          </button>
        )
      })}
    </div>
  )

  if (act) {
    const called = !!sent?.length && sent.length === guess.size && sent.every((id) => guess.has(id))
    return (
      <>
        <blockquote className="la-quote">{act.question}</blockquote>
        {people}
        <div role="status">
          {busy ? (
            <p className="la-wait">
              <i className="cw-spin" aria-hidden />
              {act.slower > 1 ? "Watch them work." : "The crew is at work."}
            </p>
          ) : sent ? (
            <Say yes={called}>
              <b>{!sent.length ? "It sent nobody." : called ? `You called it. It sent ${named(sent)}, and nobody else.` : `It sent ${named(sent)}.${guess.size ? ` You said ${named(guess)}.` : ""}`}</b>{" "}
              {sent.length ? "Each agent holds the records of one field, and SAITAMA sends as few of them as it can." : "They look up my work and nothing else, so there was nothing for them to do."}
            </Say>
          ) : null}
        </div>
        {busy ? (
          act.slower > 1 ? (
            <button type="button" className="cw-key" onClick={work.skip}>
              <FastForward size={14} aria-hidden />
              Skip to the end
            </button>
          ) : null
        ) : (
          <button type="button" className="cw-key la-other" onClick={work.anew}>
            Another question
          </button>
        )}
      </>
    )
  }
  return (
    <>
      <p>SAITAMA decides which agents look a question up. Pick a question, and guess whom it will send.</p>
      <fieldset className="la-jobs">
        <legend className="sr-only">The question</legend>
        {JOBS.map((j, i) => (
          <label key={j.question}>
            <input type="radio" name="job" checked={i === job} onChange={() => put({ job: i, trouble: null })} />
            <span>{j.question}</span>
          </label>
        ))}
        <label>
          <input type="radio" name="job" checked={mine} onChange={() => put({ job: JOBS.length, trouble: null })} aria-label="A question of your own" />
          <input
            type="text"
            value={own}
            maxLength={300}
            placeholder="Or ask one of your own"
            aria-label="Your own question"
            enterKeyHint="done"
            autoComplete="off"
            // (the keyboard passes through it on its way to the others, and that chooses nothing)
            onClick={() => mine || put({ job: JOBS.length, trouble: null })}
            onChange={(e) => put({ own: e.target.value, job: JOBS.length, trouble: null })}
          />
        </label>
      </fieldset>
      {people}
      <button type="button" className="cw-key is-main" onClick={work.send} disabled={mine && !own.trim()}>
        Run it
        <ArrowRight size={15} aria-hidden />
      </button>
    </>
  )
}

// ---------- 2 ----------

function Timing({ work, alone }: BodyProps) {
  const { run, pressed, marks, pick } = work
  if (!run) return null
  const right = pressed && marks[pressed.id] === "yes"
  return (
    <>
      <p>
        {alone ? "This is" : "Under the drawing is"} the trace of that run: every step has a bar, as long as the step took. Which one took the longest? Press it.
      </p>
      {alone ? (
        <div className="la-panel">
          <Panel run={run} view="trace" setView={() => {}} forgery={0} forge={() => {}} pick={pick} />
        </div>
      ) : null}
      <div role="status">
        {!pressed ? null : right ? (
          <Say yes>
            {lessonOf(run, pressed).map((line, i) => (i ? ` ${line}` : <b key="b">{`Right. ${line}`}</b>))}
          </Say>
        ) : (
          <Say no>
            <b>{`${nameOf(pressed)} took ${took((pressed.end ?? pressed.at) - pressed.at)}.`}</b> There is a longer bar.
          </Say>
        )}
      </div>
    </>
  )
}

// ---------- 3 ----------

function Lie({ work }: BodyProps) {
  const { text, given, verdict, busy, put } = work
  const touched = text !== given
  return (
    <>
      <p>A model can make things up. So before an answer goes out, the Checker looks for every figure and every name of it in the records. Here is a sentence of that answer. Change something in it, and see if it notices.</p>
      <textarea
        className={`la-text ${verdict?.missing.length ? "is-no" : ""}`}
        aria-label="A sentence of the answer"
        value={text}
        rows={3}
        maxLength={300}
        disabled={busy}
        onChange={(e) => put({ text: e.target.value, verdict: null })}
      />
      <div className="la-keys">
        <button type="button" className="cw-key is-main" onClick={work.check} disabled={busy || !text.trim()}>
          Send it to the Checker
        </button>
        <button type="button" className="cw-key" onClick={touched ? () => put({ text: given, verdict: null }) : work.bend} disabled={busy}>
          {touched ? "Put it back" : "Change a figure for me"}
        </button>
      </div>
      <div role="status">
        {!verdict ? null : verdict.missing.length ? (
          <Say yes>
            <b>{`Caught. ${verdict.missing.map((m) => `“${m}”`).join(", ")} ${verdict.missing.length > 1 ? "are" : "is"} in no record.`}</b> In a real answer SAITAMA would have to write that again, or lose the sentence.
          </Say>
        ) : verdict.changed ? (
          <Say no>
            <b>It got through.</b> The Checker knows whether a figure or a name is in the records, and not whether the sentence is true. That is its blind spot.
          </Say>
        ) : (
          <Say>
            <b>{`All ${plural(verdict.claims, "figure or name", "figures and names")} are in the records.`}</b> Now change one of them.
          </Say>
        )}
      </div>
    </>
  )
}

// ---------- 4 ----------

function BreakIn({ work, alone }: BodyProps) {
  const { way, tries, busy, attack } = work
  const last = way && tries[way]
  const held = !!last && !!attemptOf(last)?.ok
  return (
    <>
      <p>
        Every agent works on a signed credential that says what it may open, and the Gate looks at it at every step. Turn one of them bad, here or in the drawing, and see how far it gets.
      </p>
      <ul className="la-ways">
        {WAYS.map((w) => {
          const tried = tries[w]
          return (
            <li key={w}>
              <button type="button" data-line={agentById[ATTACKS[w].who].line} aria-pressed={w === way} onClick={() => attack(w)}>
                <Badge agent={ATTACKS[w].who} size={24} />
                <span>
                  <b>{culprit(w)}</b> {ATTACKS[w].does}
                </span>
                {busy && w === way ? <i className="cw-spin" role="img" aria-label="under way" /> : tried ? attemptOf(tried)?.ok ? <ShieldCheck size={17} aria-label="turned away" /> : <X size={17} aria-label="got through" /> : null}
              </button>
            </li>
          )
        })}
      </ul>
      <div role="status">
        {last && !busy ? (
          <Say yes={held} no={!held}>
            {held ? <b>Turned away. </b> : null}
            {plain(last.answer)}
          </Say>
        ) : null}
      </div>
    </>
  )
}

// ---------- 5 ----------

function Tracks({ work, alone }: BodyProps) {
  const { acts, forgery, forge } = work
  const run = acts.crime?.run
  if (!run) return null
  return (
    <>
      <p>
        Your break-in is in the access log{alone ? "" : " under the drawing"}, in red. Nobody has to know: press that line, and make it say that you were allowed in.
      </p>
      {alone ? (
        <div className="la-panel">
          <Panel run={run} view="access" setView={() => {}} forgery={forgery} forge={forge} asked />
        </div>
      ) : null}
      <div role="status">
        {!forgery ? null : forgery === 1 ? (
          <Say no>
            <b>It shows.</b> Your browser has taken the hash of every line again, and that of yours no longer fits. You could write the hashes again too.
          </Say>
        ) : (
          <Say yes>
            <b>It still shows.</b> Every hash fits now, but the last one is signed, with a key that was thrown away when the run ended. So nobody can change what an agent did, and that goes for me too.
          </Say>
        )}
      </div>
      {forgery === 1 ? (
        <button type="button" className="cw-key is-main" onClick={() => forge(2)}>
          Write the hashes again
        </button>
      ) : null}
    </>
  )
}

const BODIES = [Job, Timing, Lie, BreakIn, Tracks]
