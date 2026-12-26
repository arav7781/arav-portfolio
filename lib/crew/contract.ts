import type { LineKey } from "@/content/site"

// What the crew and its window agree on. The crew runs on the server (lib/crew/run.ts, behind /api/crew) and
// tells the window what it is doing as it does it, one JSON object to a line. The window
// (components/site/crew) draws those events and nothing else: every agent that lights up, every record
// that is read and every time on the trace is something that happened.

export type SpecialistId = "backend" | "agents" | "data" | "research" | "career"
export type AgentId = "saitama" | SpecialistId | "checker"

export type Agent = {
  id: AgentId
  name: string
  /** what it does, in a few words */
  role: string
  /** the line of work whose colour it wears */
  line: LineKey | "career" | "none"
  /** its glyph (components/site/tech-icon.tsx) */
  icon: string
}

export const CREW: Agent[] = [
  { id: "saitama", name: "SAITAMA", role: "Plans the run and writes the answer", line: "none", icon: "sparkles" },
  { id: "backend", name: "Backend", role: "Java, Kafka and microservices", line: "streams", icon: "apachekafka" },
  { id: "agents", name: "Agents", role: "LangGraph, RAG and copilots", line: "agents", icon: "langgraph" },
  { id: "data", name: "Data", role: "Pipelines, SQL and Hadoop", line: "data", icon: "database" },
  { id: "research", name: "Research", role: "Papers, patents and vision", line: "research", icon: "book" },
  { id: "career", name: "Career", role: "Jobs, education and awards", line: "career", icon: "scroll" },
  { id: "checker", name: "Checker", role: "Traces every figure to a record", line: "none", icon: "check" },
]
export const agentById = Object.fromEntries(CREW.map((a) => [a.id, a])) as Record<AgentId, Agent>
export const SPECIALISTS = CREW.filter((a) => a.id !== "saitama" && a.id !== "checker").map((a) => a.id) as SpecialistId[]

/** A stretch of work: planning, a specialist's task, one tool call inside it, writing, or checking. */
export type SpanKind = "plan" | "work" | "tool" | "write" | "check"

/** Every time is in milliseconds since the run began, on the server's clock. */
export type RunEvent =
  | { t: "start"; run: string }
  /** the plan: who is asked to do what (none, when it needs nobody: a greeting, or something it will not answer) */
  | { t: "plan"; steps: { agent: SpecialistId; task: string }[] }
  /** a stretch of work begins … `parent` is the span it belongs to; `label` says what it is in a few words */
  | { t: "open"; id: string; parent: string | null; agent: AgentId; kind: SpanKind; label: string; at: number }
  /** … and ends. `note` says how it came out, in a few words */
  | { t: "close"; id: string; at: number; ok: boolean; note?: string }
  /** a record was read: it is a source of the answer */
  | { t: "record"; id: string; label: string; kind: string; agent: AgentId }
  /** what the checker found: how many figures and names it looked at, and those it could not trace to a record */
  | { t: "checked"; claims: number; missing: string[] }
  /** a piece of the answer, in Markdown (it has been checked already) */
  | { t: "text"; text: string }
  | { t: "done"; at: number; calls: number; tokens: number }
  /** it could not be answered; nothing follows */
  | { t: "fail"; message: string }

export type RunRequest = { question: string; history: { role: "user" | "assistant"; content: string }[] }
