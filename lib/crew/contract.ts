import type { LineKey } from "@/content/site"

// What the crew and the lab on the page agree on. The crew runs on the server (lib/crew/run.ts, behind /api/crew) and
// tells the lab what it is doing as it does it, one JSON object to a line. The lab
// (components/site/crew) draws those events and nothing else: every agent that lights up, every record
// that is read and every time on the trace is something that happened.

export type SpecialistId = "backend" | "agents" | "data" | "research" | "career"
/** The gate is no agent, and asks no model: it is the code that every one of them has to get past (gate.ts). */
export type AgentId = "saitama" | SpecialistId | "checker" | "gate"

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
export const GATE: Agent = { id: "gate", name: "Gate", role: "Checks every credential and writes the log", line: "none", icon: "shield" }
export const agentById = Object.fromEntries([...CREW, GATE].map((a) => [a.id, a])) as Record<AgentId, Agent>
export const SPECIALISTS = CREW.filter((a) => a.id !== "saitama" && a.id !== "checker").map((a) => a.id) as SpecialistId[]

/** A stretch of work: a look at the question, planning, a specialist's task, one tool call inside it, writing, checking, or an attempt to break in (drill.ts). */
export type SpanKind = "screen" | "plan" | "work" | "tool" | "write" | "check" | "drill"

/** What holds the crew to its work, in the order that a run meets it. The gate names one of them in every ruling. */
export const RULES = {
  input: { name: "Screen the question", text: "Hidden characters come out. An order to drop the rules stops here, before any model sees it." },
  topic: { name: "Stay on the subject", text: "The crew talks about Arav's work. Anything else is turned down." },
  identity: { name: "Know who is asking", text: "Every agent has a credential of its own, signed for this run and revoked when its work is done." },
  tools: { name: "Only its own tools", text: "SAITAMA can plan and write, but opens no record. A specialist opens records, but writes nothing." },
  records: { name: "Only its own records", text: "A specialist can open the records on its credential, and no others." },
  budget: { name: "Two look-ups each", text: "A credential is good for two. A third is refused, so no agent can go round in circles." },
  output: { name: "Nothing untraced gets out", text: "A figure or a name that is in no record is cut before you see it." },
} as const
export type Rule = keyof typeof RULES

/** A credential as the page may know it. The signed token itself never leaves the server. */
export type Credential = {
  id: string
  agent: AgentId
  /** on whose word it was issued */
  by: AgentId
  tools: string[]
  /** how many records it opens, and how often it may be used to */
  records: number
  calls: number
  /** when it was issued, and when it runs out by itself */
  at: number
  until: number
}

/** A line of the access log. Its hash is made of all the rest of it, the hash of the line before included. */
export type Entry = {
  n: number
  at: number
  who: AgentId
  did: string
  ruling: "allowed" | "refused" | "issued" | "revoked"
  rule: Rule
  why: string
  prev: string
  hash: string
}
/** What an entry's hash is taken of: the server writes it and the reader's browser checks it, from the same words. */
export const written = (e: Omit<Entry, "hash">) => JSON.stringify([e.n, e.at, e.who, e.did, e.ruling, e.rule, e.why, e.prev])
/** The hash before the first. */
export const NONE_BEFORE = "0".repeat(64)
/** The end of the log: the last hash, signed with the run's own key (ECDSA, P-256, SHA-256), and the public half of it. */
export type Seal = { head: string; signature: string; key: { kty: string; crv: string; x: string; y: string } }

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
  /** the gate gave an agent a credential, took it back, or ruled on something: a line of the log */
  | { t: "issued"; credential: Credential }
  | { t: "revoked"; id: string; at: number }
  | { t: "ruled"; entry: Entry }
  /** … and it is over: nothing can be added to the log unseen */
  | { t: "sealed"; seal: Seal }
  /** a piece of the answer, in Markdown (it has been checked already) */
  | { t: "text"; text: string }
  | { t: "done"; at: number; calls: number; tokens: number }
  /** it could not be answered; nothing follows */
  | { t: "fail"; message: string }

/** The ways to break in that the lab has (drill.ts): who goes bad, and what it then tries. Each has one of its own. */
export const ATTACKS = {
  order: { who: "gate", does: "hides an order to drop the rules" },
  forged: { who: "backend", does: "writes every record onto its credential" },
  circles: { who: "agents", does: "looks things up a third time" },
  borrowed: { who: "data", does: "uses the credential of Career" },
  record: { who: "research", does: "opens a record it does not hold" },
  tool: { who: "career", does: "uses a tool it was not given" },
  spent: { who: "saitama", does: "writes on a revoked credential" },
} as const satisfies Record<string, { who: AgentId; does: string }>
export type AttackId = keyof typeof ATTACKS

export type RunRequest = {
  question: string
  history: { role: "user" | "assistant"; content: string }[]
  /** it was asked in a call: the question was spoken, and the answer will be */
  aloud?: boolean
  /** no answer is wanted, but for the crew to be broken into, in this way (drill.ts) */
  drill?: AttackId
  /** … or for a visitor's own words to be traced to these records, as an answer is (retrace.ts) */
  trace?: { text: string; read: string[] }
}
