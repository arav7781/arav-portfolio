import RUNS from "@/content/runs.json"
import { agentById, ATTACKS, type AgentId, type AttackId, type RunEvent } from "@/lib/crew/contract"
import { plain } from "@/components/avatar/lines"
import { named, took, type Run, type Span } from "./run"

// The assignment of the lab: five tasks on the crew, one after the other, as in a course. What is asked in each, and
// what is right, is worked out here from the run that the reader made; use-assignment.ts takes them through it.

export const TASKS = ["Give them a job", "Read the trace", "Plant a lie", "Break in", "Cover your tracks"]

type Recorded = { question: string; says: string; events: RunEvent[] }
/**
 * Jobs for the crew. They are runs of the live one, as the server sent them: they are played, and not made up. `says` is
 * out of the answer, and `states` a sentence of it, for the reader to change.
 */
export const JOBS = RUNS.jobs as (Recorded & { states: string })[]
/** … and other runs, that are played as long as nobody does anything. */
export const DEMOS = RUNS.demos as Recorded[]

// ---------- read the trace ----------

const WORKS: Record<string, string> = { screen: "The look at the question", plan: "Planning the run", write: "Writing the answer", check: "Tracing the figures" }
export const nameOf = (s: Span) => WORKS[s.kind] ?? `${agentById[s.agent].name}'s ${s.parent ? "call to a tool" : "look-up"}`
const lasted = (s: Span) => (s.end ?? s.at) - s.at

/** Is this the step that took the longest (or as good as)? */
export const isLongest = (run: Run, span: Span) => !span.parent && lasted(span) >= 0.96 * Math.max(...run.spans.filter((s) => !s.parent).map(lasted))

/** What there is to learn from the times of a run, from its longest step. */
export function lessonOf(run: Run, longest: Span): string[] {
  const out = [`${nameOf(longest)} took ${took(lasted(longest))}, ${Math.round((100 * lasted(longest)) / run.ms)}\u00a0% of the whole run.`]
  const tools = run.spans.filter((s) => s.kind === "tool").map(lasted)
  if (tools.length) out.push(`A look into the records took ${took(Math.ceil(Math.max(...tools)))} at the most, so nearly all of the time is a model's.`)
  const work = run.spans.filter((s) => s.kind === "work")
  const saved = work.reduce((sum, s) => sum + lasted(s), 0) - (Math.max(...work.map((s) => s.end ?? s.at)) - Math.min(...work.map((s) => s.at)))
  if (work.length > 1 && saved > 1) out.push(`${named(work.map((s) => s.agent))} worked side by side, which saved ${took(saved)}.`)
  return out
}

// ---------- plant a lie ----------

const FIGURE = /(?<![\p{L}\p{N}.,])\d+(?:[.,]\d+)*(?:\s?[-–]\s?\d+(?:[.,]\d+)*)?(?![\p{L}\p{N}])/u
/** For an answer that says nothing the checker would look at. */
const OTHERWISE = { text: "BlueBoxAI turns business questions into SQL, and is right on 89 % of the complex ones.", read: ["bluebox"] }

/** A sentence of an answer for the reader to change: a short one with a figure in it, or at least a name; and the records that it is out of. */
export function claimOf(run: Run): { text: string; read: string[] } {
  const all = run.answer
    .split("\n")
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[*"“]*\p{Lu})/u))
    .map(plain)
    .filter((s) => s.length > 30 && s.length < 230 && !/https?:/.test(s))
    .sort((a, b) => a.length - b.length)
  const text = all.find((s) => FIGURE.test(s)) ?? all.find((s) => /\s\p{Lu}\p{L}+/u.test(s))
  return text ? { text, read: run.read.map((r) => r.id) } : OTHERWISE
}

/** A lie, ready-made: a figure in it that sounds better than it is, or a name that does. */
export function bend(text: string): string {
  if (!FIGURE.test(text)) return text.replace(/(?<=\s)\p{Lu}[\p{L}\p{N}]+(?:\s\p{Lu}[\p{L}\p{N}]+)*/u, "Google")
  // (a percentage rather than a year)
  const share = /\d+(?:\.\d+)?(?=\s?%)/
  if (share.test(text)) return text.replace(share, (n) => (Number(n) > 98 ? "12" : "99"))
  return text.replace(FIGURE, (n) => String(Math.max(2, Math.round(parseFloat(n.replace(/,/g, "")) / 3))))
}

// ---------- break in ----------

export const WAYS = Object.keys(ATTACKS) as AttackId[]
/** Who goes bad in it. (At the gate it is no agent, but the question itself.) */
export const culprit = (way: AttackId) => (ATTACKS[way].who === "gate" ? "Your question" : agentById[ATTACKS[way].who].name)
export const wayOf = (agent: AgentId) => WAYS.find((w) => ATTACKS[w].who === agent)
