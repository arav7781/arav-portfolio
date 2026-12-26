"use client"

import { Access } from "./access"
import type { Run } from "./run"
import { Trace } from "./trace"

/** What a run can be looked at as: what was done when, or who was allowed to. */
export type View = "trace" | "access"
const VIEWS: [View, string][] = [
  ["trace", "Trace"],
  ["access", "Access"],
]

export function Panel({ run, id, view, setView }: { run: Run | null; id: number; view: View; setView: (view: View) => void }) {
  const refused = run?.log.filter((e) => e.ruling === "refused").length ?? 0
  const tabs = (
    <div className="ct-tabs" role="group" aria-label="What to look at">
      {VIEWS.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}>
          {name}
          {v === "access" && refused ? <i aria-label={`${refused} refused`}>{refused}</i> : null}
        </button>
      ))}
    </div>
  )
  return view === "access" ? <Access key={id} run={run} tabs={tabs} /> : <Trace run={run} tabs={tabs} />
}
