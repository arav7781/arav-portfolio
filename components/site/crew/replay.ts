import type { RunEvent } from "@/lib/crew/contract"
import { follow, newRun, type Run } from "./run"

// A run played again, slowly. The crew answers in about a second, which is too fast to follow, so its run can be
// watched again: the same events in the same order, spread over some eight seconds. The clock of the trace goes on
// saying the server's own time, as the picture of a slow-motion camera does.

/** An event, when it was on the server, and when it is due in the replay, both in milliseconds. */
type Due = { e: RunEvent; at: number; due: number }

/** How long a run is spread over, and the time that each thing in it would take at the least, to be seen. */
const LONG = 7600
const HOLD: Partial<Record<RunEvent["t"], number>> = { open: 130, close: 90, record: 60, ruled: 75, plan: 200, checked: 250 }

function plan(events: RunEvent[]): Due[] {
  const all = events.reduce((most, e) => Math.max(most, e.t === "done" ? e.at : 0), 1)
  const slower = Math.max(1, LONG / all)
  let at = 0
  let due = 0
  let hold = 0
  const dues = events.map((e) => {
    // (what has no time of its own came with the event before it)
    const when = "at" in e ? e.at : e.t === "issued" ? e.credential.at : e.t === "ruled" ? e.entry.at : at
    const next = Math.max(at, when)
    due += Math.max((next - at) * slower, hold)
    at = next
    hold = e.t === "open" && e.kind === "tool" ? 320 : (HOLD[e.t] ?? 0)
    return { e, at, due }
  })
  // (where a lot happens, all of it goes by a little faster)
  const fit = Math.min(1, LONG / Math.max(1, due))
  return dues.map((d) => ({ ...d, due: d.due * fit }))
}

/** How many times slower than it was. */
export function slowness(events: RunEvent[]) {
  const last = plan(events).at(-1)
  return last ? Math.round(last.due / Math.max(1, last.at)) : 1
}

/** Plays it. `show` is given the run as it stands, after every change; it settles when the run is over, or stopped. The rest of it can be skipped. */
export function replay(events: RunEvent[], { stop, skip }: { stop: AbortSignal; skip?: AbortSignal }, show: (run: Run) => void): Promise<void> {
  const dues = plan(events)
  const from = performance.now()
  const clock = () => {
    const t = performance.now() - from
    const i = dues.findIndex((d) => d.due > t)
    if (i < 0) return dues.at(-1)?.at ?? 0
    const [a, b] = [dues[i - 1] ?? { at: 0, due: 0 }, dues[i]]
    return b.due > a.due ? a.at + ((b.at - a.at) * (t - a.due)) / (b.due - a.due) : a.at
  }
  let run: Run = { ...newRun(), clock }
  let i = 0
  return new Promise((settle) => {
    let timer = 0
    const step = () => {
      const t = skip?.aborted ? Infinity : performance.now() - from
      const was = i
      for (; i < dues.length && dues[i].due <= t; i++) run = follow(run, dues[i].e)
      if (i > was) show(run)
      if (i < dues.length) timer = window.setTimeout(step, dues[i].due - t)
      else settle()
    }
    stop.addEventListener("abort", () => (clearTimeout(timer), settle()), { once: true })
    skip?.addEventListener("abort", () => (clearTimeout(timer), stop.aborted || step()), { once: true })
    if (stop.aborted) settle()
    else step()
  })
}
