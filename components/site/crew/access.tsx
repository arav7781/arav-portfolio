"use client"

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Check, KeyRound, ShieldAlert, ShieldCheck, Undo2, X } from "lucide-react"
import { agentById, RULES, type Entry } from "@/lib/crew/contract"
import { prove, type Proof } from "./proof"
import { plural, type Run } from "./run"
import { Badge } from "./turn"

// Who may do what in the run, and what the gate ruled (lib/crew/gate.ts): the credentials on one side, and on the
// other the log, line by line as it is written. When it is signed, the reader's own browser checks it (proof.ts),
// and the reader can change a line of it here, to see that this shows.

/** What the reader's browser makes of the log, once it is closed. */
function useProof(log: Entry[], run: Run | null): Proof | null {
  const [proof, setProof] = useState<Proof | null>(null)
  const seal = run?.seal ?? null
  useEffect(() => {
    if (!seal) return setProof(null)
    let gone = false
    prove(log, seal).then((p) => gone || setProof(p))
    return () => {
      gone = true
    }
  }, [log, seal])
  return proof
}

/** A line worth changing: a refusal that is made out to be none, or else something that was read and now was not. */
function forge(log: Entry[]): Entry | undefined {
  const refused = log.find((e) => e.ruling === "refused")
  if (refused) return { ...refused, ruling: "allowed", why: "nothing to see here" }
  const did = log.find((e) => e.rule === "records") ?? log.find((e) => e.ruling === "allowed")
  return did && { ...did, did: "do nothing at all" }
}

const MARK = { allowed: Check, refused: X, issued: KeyRound, revoked: Undo2 }

export const Access = memo(function Access({ run, tabs }: { run: Run | null; tabs: ReactNode }) {
  const [changed, setChanged] = useState(false)
  const kept = run?.log
  const log = useMemo(() => {
    const line = changed && kept ? forge(kept) : undefined
    return line && kept ? kept.map((e) => (e.n === line.n ? line : e)) : (kept ?? [])
  }, [kept, changed])
  const proof = useProof(log, run)
  const list = useRef<HTMLOListElement>(null)
  const refused = log.filter((e) => e.ruling === "refused").length
  const broken = proof?.state === "broken" ? proof.at : null

  // the newest line is kept in view, and a broken one brought into it
  useEffect(() => {
    if (run?.state === "running") list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [log.length, run?.state])
  useEffect(() => {
    const line = broken ? (list.current?.children[broken - 1] as HTMLElement | undefined) : undefined
    if (line) list.current?.scrollTo({ top: line.offsetTop - 40, behavior: "smooth" })
  }, [broken])

  return (
    <section className={`ct ca ${log.length ? "" : "is-empty"}`} aria-label="Access log of the run">
      <header className="ct-head">
        {tabs}
        <p role="status" className={broken === null ? "" : "is-broken"}>
          {!run || !log.length ? (
            "What each of them is held to"
          ) : broken !== null ? (
            <>
              <ShieldAlert size={14} aria-hidden />
              <b>{broken ? `Line ${broken} was changed` : "The signature does not match"}</b>
            </>
          ) : proof?.state === "whole" ? (
            <>
              <ShieldCheck size={14} aria-hidden />
              <b>{plural(log.length, "line")}</b>
              <span>
                verified<i> in your browser</i>
              </span>
            </>
          ) : (
            <>
              <b>{plural(log.length, "ruling")}</b>
              <span>{run.seal ? "signed" : run.state === "running" ? "so far" : "cut off, so not signed"}</span>
            </>
          )}
        </p>
      </header>

      {run && log.length ? (
        <>
          <div className="ca-body">
            <ul className="ca-ids" aria-label="Credentials">
              {run.credentials.length || !run.seal ? null : <li className="ca-none">No credential was issued: nobody had to be asked.</li>}
              {run.credentials.map((c) => (
                <li key={c.id} className={c.gone === undefined ? "" : "is-gone"} data-line={agentById[c.agent].line}>
                  <Badge agent={c.agent} size={22} />
                  <span className="ca-who">
                    <b>{agentById[c.agent].name}</b>
                    <code>{c.id}</code>
                  </span>
                  <span className="ca-can" title={`Issued on ${agentById[c.by].name}'s word, for: ${c.tools.join(", ").replace(/_/g, " ")}`}>
                    {plural(c.tools.length, "tool")}, {c.records ? plural(c.records, "record") : "no records"}
                  </span>
                  <span className="ca-state">{c.gone === undefined ? "live" : "revoked"}</span>
                </li>
              ))}
            </ul>
            <ol ref={list} className="ca-log" aria-label="Rulings">
              {log.map((e) => {
                const Mark = MARK[e.ruling]
                return (
                  <li key={e.n} className={`is-${e.ruling} ${broken === e.n ? "is-broken" : ""}`} data-line={agentById[e.who].line} title={`${e.ruling}, by the rule "${RULES[e.rule].name}": ${e.why}`}>
                    <Mark size={13} strokeWidth={2.6} aria-label={e.ruling} />
                    <span className="ct-what">
                      <b>{agentById[e.who].name}</b>
                      <span>{e.did}</span>
                    </span>
                    <code>{e.hash.slice(0, 8)}</code>
                    {e.ruling === "refused" ? <span className="ca-why">{e.why}</span> : null}
                  </li>
                )
              })}
            </ol>
          </div>
          {run.seal ? (
            <footer className="ca-foot">
              <span>{changed ? "You changed a line, and its hash no longer fits." : `Each line holds the hash of the one before.${refused ? "" : " Nothing was refused."}`}</span>
              <button type="button" onClick={() => setChanged(!changed)}>
                {changed ? "Put it back" : "Tamper with it"}
              </button>
            </footer>
          ) : null}
        </>
      ) : (
        <ul className="ca-rules">
          {Object.values(RULES).map((r) => (
            <li key={r.name}>
              <b>{r.name}</b>
              {r.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
})
