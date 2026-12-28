"use client"

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { agentById, type AgentId } from "@/lib/crew/contract"
import { plural, took, type Run, type Span } from "./run"

// The run as a trace: a row for every stretch of work, against the clock, in the order that they began, with an
// agent's calls to its tools under it. The times are the server's own; only a bar that is still growing is
// measured here.

/** The time since a run began, for as long as it is going. */
function useClock(run: Run | null) {
  const [now, setNow] = useState(0)
  const { since = 0, clock } = run ?? {}
  const going = run?.state === "running"
  useEffect(() => {
    if (!going) return
    let raf = requestAnimationFrame(function tick() {
      setNow(clock ? clock() : performance.now() - since)
      raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [going, since, clock])
  return going ? now : (run?.ms ?? 0)
}

/** What a run will look like, before there has been one. */
const TO_COME: { who: AgentId; does: string; from: number; to: number }[] = [
  { who: "saitama", does: "plans who looks what up", from: 0, to: 0.17 },
  { who: "backend", does: "searches its records", from: 0.17, to: 0.52 },
  { who: "research", does: "does the same, meanwhile", from: 0.17, to: 0.6 },
  { who: "saitama", does: "writes the answer", from: 0.6, to: 0.9 },
  { who: "checker", does: "traces every figure", from: 0.9, to: 0.97 },
]

/** One of the rows is asked for: what a press on one does, and what has been pressed, right or wrong. */
export type Pick = { press: (span: Span) => void; marks: Record<string, "yes" | "no"> }

const inOrder = (spans: Span[]) => spans.filter((s) => !s.parent).flatMap((s) => [s, ...spans.filter((t) => t.parent === s.id)])

export const Trace = memo(function Trace({ run, tabs, pick }: { run: Run | null; tabs: ReactNode; pick?: Pick }) {
  const now = useClock(run)
  const spans = run?.spans
  const rows = useMemo(() => inOrder(spans ?? []), [spans])
  const list = useRef<HTMLOListElement>(null)
  const end = Math.max(1000, now, ...rows.map((s) => s.end ?? s.at))
  const step = [250, 500, 1000, 2000, 5000, 10000].find((s) => end / s <= 4.6) ?? 20000
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step)
  const pct = (ms: number) => `${((Math.min(ms, end) / end) * 100).toFixed(2)}%`

  // the newest row is kept in view
  useEffect(() => {
    if (run?.state === "running") list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [rows.length, run?.state])

  return (
    <section className={`ct ${rows.length ? "" : "is-empty"}`} aria-label="Trace of the run">
      <header className="ct-head">
        {tabs}
        <p>
          {run && rows.length ? (
            <>
              <b>{took(now)}</b>
              {run.state === "done" ? (
                <>
                  <span>{plural(run.calls, "model call")}</span>
                  <span>{plural(run.tokens, "token")}</span>
                </>
              ) : (
                <span>{run.state === "running" ? "running" : run.state}</span>
              )}
            </>
          ) : (
            "Every run is traced here as it happens"
          )}
        </p>
      </header>
      <div className="ct-body">
        {rows.length ? (
          <div className="ct-axis" aria-hidden>
            {ticks.map((t) => (
              <i key={t} style={{ left: pct(t) }}>
                <span>{t === 0 ? "0" : `${t / 1000} s`}</span>
              </i>
            ))}
          </div>
        ) : null}
        {rows.length ? (
          <ol ref={list} className="ct-rows">
            {rows.map((s) => {
              const a = agentById[s.agent]
              const stop = s.end ?? Math.max(s.at, now)
              const mark = pick?.marks[s.id]
              return (
                <li key={s.id} className={`${s.parent ? "is-tool" : ""} ${s.end === undefined ? "is-open" : ""} ${mark ? `is-${mark}` : ""}`} data-line={a.line}>
                  {pick ? <button type="button" className="ct-press" onClick={() => pick.press(s)} aria-label={`${a.name}: ${s.label}, ${took(stop - s.at)}`} /> : null}
                  <span className="ct-what" title={s.note ? `${s.label} (${s.note})` : s.label}>
                    {s.parent ? null : <b>{a.name}</b>}
                    <span>{s.label}</span>
                  </span>
                  <span className="ct-lane" aria-hidden>
                    <i style={{ left: pct(s.at), width: `max(3px, ${pct(stop - s.at)})` }} />
                  </span>
                  <span className="ct-took">{took(stop - s.at)}</span>
                </li>
              )
            })}
          </ol>
        ) : (
          <ol className="ct-rows">
            {TO_COME.map((r, i) => (
              <li key={i} data-line={agentById[r.who].line}>
                <span className="ct-what">
                  <b>{agentById[r.who].name}</b>
                  <span>{r.does}</span>
                </span>
                <span className="ct-lane" aria-hidden>
                  <i style={{ left: `${r.from * 100}%`, width: `${(r.to - r.from) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
})
