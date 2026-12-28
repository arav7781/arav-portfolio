"use client"

import { Access, type Forgery } from "./access"
import type { Run } from "./run"
import { Trace, type Pick } from "./trace"

/** What a run can be looked at as: what was done when, or who was allowed to. */
export type View = "trace" | "access"
const VIEWS: [View, string][] = [
  ["trace", "Trace"],
  ["access", "Access"],
]

type Props = {
  run: Run | null
  view: View
  setView: (view: View) => void
  /** what the reader has done to the log */
  forgery: Forgery
  forge: (to: Forgery) => void
  /** a task asks for a step of the trace, or for the line of the log that tells on them */
  pick?: Pick
  asked?: boolean
}

export function Panel({ run, view, setView, forgery, forge, pick, asked }: Props) {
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
  return view === "access" ? <Access run={run} tabs={tabs} forgery={forgery} forge={forge} asked={asked} /> : <Trace run={run} tabs={tabs} pick={pick} />
}
