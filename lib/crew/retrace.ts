import { setTimeout as pause } from "node:timers/promises"
import { checker } from "./check"
import type { AgentId, RunEvent, RunRequest, SpanKind } from "./contract"
import type { Gate } from "./gate"
import { clean } from "./guard"
import { NAMES, recordById } from "./records"

// A visitor puts something of their own past the checker: every figure and every name in it has to be in the records that
// the crew has read, as in any answer. It is the same checker, held by the same gate, and it asks no model.

type Span = { id: string; close: (note: string, ok?: boolean) => void }
type Desk = { gate: Gate; open: (agent: AgentId, kind: SpanKind, label: string, parent?: string) => Span; tell: (event: RunEvent) => void; signal: AbortSignal }

/** It is over in a few milliseconds; this gives a reader time to see it at work. */
const BREATH = 900

/** The writer puts every name in bold, for the checker to find. A visitor does not, so whatever has a capital letter is taken for one. */
const named = (text: string) => text.replace(/\*/g, "").replace(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}+#&/.'’-]*(?<![.'’])(?:\s+\p{Lu}[\p{L}\p{N}+#&/.'’-]*(?<![.'’]))*/gu, "**$&**")

export async function retrace({ text, read }: NonNullable<RunRequest["trace"]>, { gate, open, tell, signal }: Desk): Promise<string> {
  const stamp = gate.issue("checker", { by: "gate", tools: ["check"], calls: 1, lasts: 10_000 })
  const { ok, why } = gate.ask(stamp, { who: "checker", tool: "check", did: "trace every figure" })
  if (!ok) throw new Error(`The gate refused: ${why}`)
  const span = open("checker", "check", "Trace every figure")
  await pause(BREATH, undefined, { signal })
  const records = read.flatMap((id) => recordById.get(id) ?? [])
  const { claims, missing } = checker(records.map((r) => [r.label, r.text, r.architecture].join("\n")).join("\n"), "", NAMES).check(named(clean(text, 400)))
  tell({ t: "checked", claims, missing })
  span.close(missing.length ? `${missing.length} of ${claims} not traced` : claims ? `${claims} of ${claims} traced` : "nothing to trace", !missing.length)
  const said = missing.length
    ? `${missing.length} of ${claims} figures and names ${missing.length === 1 ? "is" : "are"} in no record`
    : claims
      ? `${claims} of ${claims} figures and names are in a record`
      : "it states no figure and no name"
  gate.log("checker", "let the answer out", missing.length ? "refused" : "allowed", "output", said)
  gate.revoke(stamp)
  return `${said[0].toUpperCase()}${said.slice(1)}.`
}
