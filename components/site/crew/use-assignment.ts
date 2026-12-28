"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { tour } from "@/components/avatar/bus"
import { ATTACKS, SPECIALISTS, type AgentId, type AttackId, type SpecialistId } from "@/lib/crew/contract"
import type { Forgery } from "./access"
import { perform, type Act, type Piece } from "./act"
import type { Tap } from "./floor"
import { attemptOf, barred, FAILED, named, Refused, took, type Run, type Span } from "./run"
import { bend, claimOf, culprit, isLongest, JOBS, nameOf, TASKS, WAYS, wayOf } from "./tasks"

/** What the checker found in the reader's sentence, and whether that was still the one that they were given. */
export type Verdict = { claims: number; missing: string[]; changed: boolean }

const FRESH = {
  /** the task that is open; past the last one, the end of it all */
  at: 0,
  /** what came of those that are done, in a line each */
  report: [] as string[],
  /** the job: one of those that there are, or, past the last of them, one of the reader's own */
  job: 0,
  own: "",
  guess: new Set<SpecialistId>() as ReadonlySet<SpecialistId>,
  /** the step of the trace that was pressed last, and all that were, right or wrong */
  pressed: null as Span | null,
  marks: {} as Record<string, "yes" | "no">,
  /** the sentence, once the reader has touched it */
  text: null as string | null,
  verdict: null as Verdict | null,
  /** the way in that was tried last, and how each of them went */
  way: null as AttackId | null,
  tries: {} as Partial<Record<AttackId, Run>>,
  forgery: 0 as Forgery,
  /** what is, or was, on the floor for it: the job, the sentence at the checker, the break-in */
  acts: {} as { job?: Act; lie?: Act; crime?: Act },
  busy: false,
  trouble: null as string | null,
}
type State = typeof FRESH

/** What stays on the floor when something else begins: what is over, and SAITAMA has nothing more to say to it. */
const settled = (acts: State["acts"]) => Object.fromEntries(Object.entries(acts).flatMap(([slot, a]) => (a && !a.live ? [[slot, { ...a, talking: false }]] : []))) as State["acts"]

const flat = (text: string) => text.replace(/\s+/g, " ").trim()

/**
 * The assignment, as far as the reader has got with it: five tasks (tasks.ts), each done on the crew itself. `begin` and
 * `end` are called round everything that is performed on the floor for it.
 */
export function useAssignment({ still, begin, end, shrug }: { still: boolean; begin: () => void; end: () => void; shrug: () => void }) {
  const [s, setState] = useState<State>(FRESH)
  const put = useCallback((part: Partial<State> | ((s: State) => Partial<State>)) => setState((s) => ({ ...s, ...(typeof part === "function" ? part(s) : part) })), [])
  const playing = useRef<{ stop: AbortController; skip: AbortController } | null>(null)
  // (what is called later on, or from the floor, always meets the latest of these)
  const now = useRef({ s, begin, end, shrug, still })
  now.current = { s, begin, end, shrug, still }

  const finish = useCallback(
    (i: number, line: string) => {
      tour.nodAt = performance.now()
      put((s) => ({ report: Object.assign([...s.report], { [i]: line }) }))
    },
    [put],
  )
  /** Perform something on the floor. It settles with the run as it ended, or with null if nothing came of it. */
  const act = useCallback(
    async (slot: keyof State["acts"], piece: Piece): Promise<Run | null> => {
      playing.current?.stop.abort()
      const mine = { stop: new AbortController(), skip: new AbortController() }
      playing.current = mine
      put((s) => ({ busy: true, trouble: null, acts: settled(s.acts) }))
      now.current.begin()
      let run: Run | null = null
      let trouble: string | null = null
      try {
        const over = await perform(piece, { still: now.current.still, stop: mine.stop.signal, skip: mine.skip.signal }, (act) => put((s) => ({ acts: { ...s.acts, [slot]: act } })))
        run = over?.run ?? null
        if (run?.state === "failed") trouble = run.error ?? FAILED
      } catch (error) {
        if (mine.stop.signal.aborted) return null
        if (!(error instanceof Refused)) console.error("The crew could not do it:", error)
        trouble = error instanceof Refused ? error.message : FAILED
      }
      if (playing.current !== mine) return null
      put((s) => ({ busy: false, trouble, acts: trouble ? { ...s.acts, [slot]: undefined } : s.acts }))
      now.current.end()
      if (trouble) now.current.shrug()
      return trouble ? null : run
    },
    [put],
  )
  /** Break off what is on the floor. */
  const halt = useCallback(() => {
    if (!playing.current) return
    playing.current.stop.abort()
    playing.current = null
    put((s) => ({ busy: false, acts: settled(s.acts) }))
  }, [put])
  useEffect(() => () => playing.current?.stop.abort(), [])

  // ---- 1: a job, and a guess at who is sent ----
  const toggle = useCallback(
    (id: AgentId) =>
      put((s) => {
        const guess = new Set(s.guess)
        if (!guess.delete(id as SpecialistId)) guess.add(id as SpecialistId)
        return { guess }
      }),
    [put],
  )
  const send = async () => {
    const question = s.own.trim()
    const job = JOBS[s.job]
    if (!job && !question) return
    // (the two tasks after it are about this run)
    put({ pressed: null, marks: {}, text: null, verdict: null, acts: {} })
    const run = await act("job", job ?? { question, request: { question, history: [] }, slowly: true, says: (run) => `${claimOf(run).text}` })
    if (!run) return
    const no = barred(run)
    if (no) {
      halt() // (it would go on talking)
      put({ acts: {}, trouble: `The Gate turned that one away: ${no.why}. Try another.` })
      return now.current.shrug()
    }
    const sent = run.steps?.map((x) => x.agent) ?? []
    const called = sent.length > 0 && sent.length === s.guess.size && sent.every((x) => s.guess.has(x))
    finish(0, !sent.length ? "It sent nobody" : called ? `You called it: ${named(sent)}` : `It sent ${named(sent)}`)
  }
  const anew = () => {
    halt()
    put({ acts: {}, guess: FRESH.guess, trouble: null })
  }

  // ---- 2: the step that took the longest ----
  const press = useCallback(
    (span: Span) => {
      const { acts, marks } = now.current.s
      if (!acts.job || Object.values(marks).includes("yes")) return
      const right = isLongest(acts.job.run, span)
      put({ pressed: span, marks: { ...marks, [span.id]: right ? "yes" : "no" } })
      if (right) finish(1, `${nameOf(span)} took the longest: ${took((span.end ?? span.at) - span.at)}`)
      else now.current.shrug()
    },
    [put, finish],
  )
  const { marks } = s
  const pick = useMemo(() => ({ press, marks }), [press, marks])

  // ---- 3: a sentence of the answer, to be changed ----
  const run = s.acts.job && !s.acts.job.live ? s.acts.job.run : undefined
  const job = JOBS[s.job]
  const claim = useMemo(() => {
    if (!run) return { text: "", read: [] }
    return job ? { text: job.states, read: run.read.map((r) => r.id) } : claimOf(run)
  }, [run, job])
  const text = s.text ?? claim.text
  const check = async () => {
    const done = await act("lie", { question: text, request: { question: "Trace this", history: [], trace: { text, read: claim.read } } })
    if (!done?.checked) return
    const { claims, missing } = done.checked
    const changed = flat(text) !== flat(claim.text)
    put({ verdict: { claims, missing, changed } })
    if (missing.length) finish(2, `The Checker caught “${missing[0]}”`)
    else if (changed) finish(2, "You got one past the Checker")
  }

  // ---- 4: a break-in ----
  const attack = useCallback(
    async (way: AttackId) => {
      put({ way, forgery: 0 })
      const run = await act("crime", { question: `${culprit(way)} ${ATTACKS[way].does}.`, request: { question: "Break in", history: [], drill: way } })
      if (!run) return
      const tries = { ...now.current.s.tries, [way]: run }
      const through = Object.values(tries).filter((r) => !attemptOf(r)?.ok).length
      put({ tries })
      finish(3, `${Object.keys(tries).length} of ${WAYS.length} ways in tried, ${through ? `${through} got through` : "and no way through"}`)
    },
    [put, act, finish],
  )

  // ---- 5: the log, to be put right ----
  const forge = useCallback(
    (to: Forgery) => {
      put({ forgery: to })
      if (to === 2) finish(4, "The log told on you, twice")
      else if (to) now.current.shrug()
    },
    [put, finish],
  )

  // ---- what a press on an agent does, in the task that is open ----
  const { at, guess } = s
  const picks = at === 0 && !s.acts.job
  const tap = useMemo((): Tap | undefined => {
    if (picks) return { act: toggle, picked: guess, says: Object.fromEntries(SPECIALISTS.map((id) => [id, guess.has(id) ? "Press to leave it out" : "Press if you think it is sent"])) }
    if (at !== 3) return undefined
    return { act: (id) => attack(wayOf(id)!), says: Object.fromEntries(WAYS.map((w) => [ATTACKS[w].who, `Press, and ${culprit(w) === "Your question" ? "a question" : "it"} ${ATTACKS[w].does}`])) }
  }, [picks, at, guess, toggle, attack])

  return {
    ...s,
    put,
    text,
    /** the sentence as it was given */
    given: claim.text,
    /** the run that the reader's job was, once it is over */
    run,
    over: at >= TASKS.length,
    /** what is on the floor for the task that is open */
    act: at < 2 ? s.acts.job : at === 2 ? (s.acts.lie ?? s.acts.job) : at < 5 ? s.acts.crime : undefined,
    tap,
    pick: at === 1 ? pick : undefined,
    toggle,
    send,
    anew,
    bend: () => put({ text: bend(claim.text), verdict: null }),
    check,
    attack,
    forge,
    skip: useCallback(() => playing.current?.skip.abort(), []),
    halt,
    open: (i: number) => {
      if (s.busy) halt()
      put({ at: i, trouble: null })
    },
    reset: () => {
      halt()
      setState(FRESH)
    },
  }
}
export type Assignment = ReturnType<typeof useAssignment>
