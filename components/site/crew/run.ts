import { agentById, type AgentId, type Credential, type Entry, type RunEvent, type RunRequest, type Seal, type SpanKind, type SpecialistId } from "@/lib/crew/contract"

// One run of the crew, as the lab knows it: put together from the events that the server sends as it works
// (lib/crew/contract.ts), and from nothing else.

export type Span = { id: string; parent: string | null; agent: AgentId; kind: SpanKind; label: string; at: number; end?: number; ok?: boolean; note?: string }
export type Read = { id: string; label: string; kind: string; agent: AgentId }
export type Run = {
  state: "running" | "done" | "failed" | "stopped"
  /** who was asked to do what, once it is planned */
  steps: { agent: SpecialistId; task: string }[] | null
  spans: Span[]
  /** the records it read, each once */
  read: Read[]
  /** what the checker found the last time it looked */
  checked: { claims: number; missing: string[] } | null
  /** the credentials that were issued, and when each was taken back */
  credentials: (Credential & { gone?: number })[]
  /** the access log: every ruling of the gate, and the signature that closes it */
  log: Entry[]
  seal: Seal | null
  answer: string
  /** when it began, on this browser's clock, and how long it took, on the server's */
  since: number
  ms: number
  /** the server's time at this moment, when it is played again and not made (replay.ts) */
  clock?: () => number
  calls: number
  tokens: number
  error?: string
}

export const newRun = (): Run => ({ state: "running", steps: null, spans: [], read: [], checked: null, credentials: [], log: [], seal: null, answer: "", since: performance.now(), ms: 0, calls: 0, tokens: 0 })

/** The run, after one more event. */
export function follow(run: Run, e: RunEvent): Run {
  switch (e.t) {
    case "start":
      return { ...run, since: performance.now() }
    case "plan":
      return { ...run, steps: e.steps }
    case "open":
      return { ...run, spans: [...run.spans, { id: e.id, parent: e.parent, agent: e.agent, kind: e.kind, label: e.label, at: e.at }] }
    case "close":
      return { ...run, spans: run.spans.map((s) => (s.id === e.id ? { ...s, end: e.at, ok: e.ok, note: e.note } : s)) }
    case "record":
      return run.read.some((r) => r.id === e.id) ? run : { ...run, read: [...run.read, { id: e.id, label: e.label, kind: e.kind, agent: e.agent }] }
    case "checked":
      return { ...run, checked: { claims: e.claims, missing: e.missing } }
    case "issued":
      return { ...run, credentials: [...run.credentials, e.credential] }
    case "revoked":
      return { ...run, credentials: run.credentials.map((c) => (c.id === e.id ? { ...c, gone: e.at } : c)) }
    case "ruled":
      return { ...run, log: [...run.log, e.entry] }
    case "sealed":
      return { ...run, seal: e.seal }
    case "text":
      return { ...run, answer: run.answer + e.text }
    case "done":
      return { ...run, state: "done", ms: e.at, calls: e.calls, tokens: e.tokens }
    case "fail":
      return cut(run, "failed", e.message)
  }
}

/** It ended before it was over: what was still open is closed where it was. */
export function cut(run: Run, state: "stopped" | "failed", error?: string): Run {
  const ms = Math.max(performance.now() - run.since, ...run.spans.map((s) => s.end ?? s.at))
  return { ...run, state, error, ms, spans: run.spans.map((s) => (s.end === undefined ? { ...s, end: ms } : s)) }
}

export const FAILED = "I couldn't reach my crew just now. Please try again in a moment."
/** The server said no, in words for the visitor. */
export class Refused extends Error {}

/** Ask the crew. Each event is handed over as it arrives; it settles when the run is over. */
export async function askCrew(request: RunRequest, signal: AbortSignal, on: (e: RunEvent) => void) {
  const res = await fetch("/api/crew", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), signal })
  if (!res.ok || !res.body) {
    const said = await res.json().then((j: { error?: unknown }) => j.error, () => null)
    throw typeof said === "string" ? new Refused(said) : new Error(`The crew's API answered ${res.status}`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ""
  let over = false
  const line = (text: string) => {
    if (!text.trim() || signal.aborted) return
    const e = JSON.parse(text) as RunEvent
    if (e.t === "done" || e.t === "fail") over = true
    on(e)
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (rest + value).split("\n")
    rest = lines.pop() ?? ""
    lines.forEach(line)
  }
  line(rest)
  if (!over && !signal.aborted) throw new Error("The crew's run was cut off")
}

/** Milliseconds as a person would write them. */
export const took = (ms: number) => {
  if (ms < 1) return "<1\u00a0ms"
  return ms < 1000 ? `${Math.round(ms)}\u00a0ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)}\u00a0s`
}

/** The attempt to break in, if that is what the run is (lib/crew/drill.ts). It is `ok` when it was turned away. */
export const attemptOf = (run: Run) => run.spans.find((s) => s.kind === "drill")
/** The gate did not let the question in: what it said. */
export const barred = (run: Run) => (attemptOf(run) ? undefined : run.log.find((e) => e.who === "gate" && e.ruling === "refused"))
/** What is going on in a run that is under way. */
export function stageOf(run: Run): "planning" | "working" | "writing" | "checking" | "answering" {
  if (run.answer) return "answering"
  const open = run.spans.filter((s) => s.end === undefined)
  if (open.some((s) => s.kind === "work" || s.kind === "drill")) return "working"
  if (open.some((s) => s.kind === "check")) return "checking"
  return open.some((s) => s.kind === "write") || run.steps ? "writing" : "planning"
}
/** The specialist, or the checker, that last began something and is still at it. */
export function atWork(run: Run): AgentId | null {
  return run.spans.findLast((s) => s.end === undefined && s.agent !== "saitama")?.agent ?? null
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`
export const and = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`)
export const named = (agents: Iterable<AgentId>) => and(Array.from(agents, (id) => agentById[id].name))
