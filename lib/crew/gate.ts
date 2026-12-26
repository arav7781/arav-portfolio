import { createHash, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto"
import { agentById, NONE_BEFORE, written, type AgentId, type Entry, type Rule, type RunEvent } from "./contract"
import { clean, refuses, unseen } from "./guard"

// Who may do what in a run, and a record of what they did. Every agent is given a credential of its own: who it is,
// on whose word, the tools and the records it may use, how often, and until when, signed with a key that is made for
// this run and thrown away with it. No tool works without one: the gate looks at it on every call, whether a model
// asked for that or the crew's own code. What it rules goes into a log in which every line holds the hash of the line
// before, and the last hash is signed, so that a line cannot be changed or left out without it showing. The visitor's
// browser checks that for itself (components/site/crew/proof.ts).

/** A credential as it is carried: claims and signature, as a JWT (ES256). It stays on the server. */
export type Token = string
type Claims = { iss: "crew"; run: string; jti: string; sub: AgentId; act: AgentId; tools: string[]; records: string[]; calls: number; iat: number; exp: number }
export type Ruling = { ok: boolean; rule: Rule; why: string }
/** What an agent wants to do: with which tool, to which records, and that in words for the log. */
type Wish = { who: AgentId; tool: string; records?: string[]; did: string }
type Grant = { by: AgentId; tools: string[]; records?: string[]; calls: number; lasts: number; why?: string }

const hash = (text: string) => createHash("sha256").update(text).digest("hex")
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`
/** A tool as the log calls it. */
const spoken = (tool: string) => tool.replace(/_/g, " ")

export type Gate = ReturnType<typeof createGate>

export function createGate(run: string, now: () => number, tell: (event: RunEvent) => void) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  const key = { key: privateKey, dsaEncoding: "ieee-p1363" } as const // as browsers and JWTs write a signature
  const signed = (text: string) => sign("sha256", Buffer.from(text), key).toString("base64url")
  /** those that have been issued and not taken back, and how often each has been used */
  const live = new Map<string, { agent: AgentId; used: number }>()
  let last = NONE_BEFORE
  let lines = 0
  let shut = false

  function log(who: AgentId, did: string, ruling: Entry["ruling"], rule: Rule, why: string) {
    if (shut) return
    const line = { n: ++lines, at: now(), who, did, ruling, rule, why, prev: last }
    last = hash(written(line))
    tell({ t: "ruled", entry: { ...line, hash: last } })
  }

  /** What a visitor typed, looked at before anyone else sees it. It returns the question made safe to quote, or null. */
  function screen(typed: string): string | null {
    const question = clean(typed)
    const hidden = unseen(typed)
    const found = hidden ? `, ${count(hidden, "hidden character")} taken out` : ""
    const rule = question ? refuses(question) : "topic"
    if (rule) log("gate", "screen the question", "refused", rule, `${!question ? "there is nothing in it" : rule === "input" ? "it tries to change the crew's rules" : "it is not about Arav's work"}${found}`)
    else log("gate", "screen the question", "allowed", "input", `nothing in it tries to change the crew's rules${found}`)
    return rule ? null : question
  }

  function issue(agent: AgentId, { by, tools, records = [], calls, lasts, why }: Grant): Token {
    const id = randomBytes(3).toString("hex")
    const at = now()
    const until = Math.round(at + lasts)
    const claims: Claims = { iss: "crew", run, jti: id, sub: agent, act: by, tools, records, calls, iat: at, exp: until }
    const body = `${encode({ alg: "ES256", typ: "JWT" })}.${encode(claims)}`
    live.set(id, { agent, used: 0 })
    tell({ t: "issued", credential: { id, agent, by, tools, records: records.length, calls, at, until } })
    const what = [count(tools.length, "tool"), records.length ? count(records.length, "record") : "no records", `${Math.round(lasts / 1000)} s`].join(", ")
    log(agent, `credential ${id}`, "issued", "identity", `${what}, on ${agentById[by].name}'s word${why ? `: ${why}` : ""}`)
    return `${body}.${signed(body)}`
  }

  /** The claims of a token that this run has signed, or null. */
  function read(token: Token): Claims | null {
    const [head, body, signature] = token.split(".")
    try {
      if (!verify("sha256", Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))) return null
      return JSON.parse(Buffer.from(body, "base64url").toString()) as Claims
    } catch {
      return null
    }
  }

  /** May it? In this order: whose credential it is, whether it still holds, and what it is good for. */
  function rule(token: Token, { who, tool, records = [] }: Wish): Ruling {
    const no = (rule: Rule, why: string): Ruling => ({ ok: false, rule, why })
    const claims = read(token)
    if (!claims || claims.run !== run) return no("identity", "the signature on its credential does not match")
    if (claims.sub !== who) return no("identity", `that credential is ${agentById[claims.sub].name}'s`)
    const held = live.get(claims.jti)
    if (!held) return no("identity", "its credential has been revoked")
    if (now() > claims.exp) return no("identity", "its credential has run out")
    if (!claims.tools.includes(tool)) return no("tools", `"${spoken(tool)}" is not on its credential`)
    const outside = records.filter((id) => !claims.records.includes(id))
    if (outside.length) return no("records", `${outside.length === 1 ? "that record is" : `${outside.length} of those records are`} not on its credential`)
    if (held.used >= claims.calls) return no("budget", `its ${count(claims.calls, "use")} are spent`)
    held.used++
    return { ok: true, rule: records.length ? "records" : "tools", why: claims.calls > 1 ? `on its credential, ${held.used} of ${claims.calls}` : "on its credential" }
  }
  function ask(token: Token, wish: Wish): Ruling {
    const ruling = rule(token, wish)
    log(wish.who, wish.did, ruling.ok ? "allowed" : "refused", ruling.rule, ruling.why)
    return ruling
  }

  /** Its work is done, and its credential with it. */
  function revoke(token: Token, why = "its work is done") {
    const id = read(token)?.jti ?? ""
    const held = live.get(id)
    if (!held) return
    live.delete(id)
    tell({ t: "revoked", id, at: now() })
    log(held.agent, `credential ${id}`, "revoked", "identity", why)
  }

  /** The run is over: nothing that was issued holds any more, and the log is signed. */
  function close() {
    if (shut) return
    for (const id of live.keys()) tell({ t: "revoked", id, at: now() })
    log("gate", "close the run", "revoked", "identity", live.size ? `${count(live.size, "credential")} revoked, none left` : "no credential is left")
    live.clear()
    shut = true
    const { kty, crv, x, y } = publicKey.export({ format: "jwk" }) as { kty: string; crv: string; x: string; y: string }
    tell({ t: "sealed", seal: { head: last, signature: signed(last), key: { kty, crv, x, y } } })
  }

  return { screen, issue, ask, revoke, close, log }
}
