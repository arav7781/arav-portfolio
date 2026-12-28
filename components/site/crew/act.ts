import type { RunEvent, RunRequest } from "@/lib/crew/contract"
import { replay, slowness } from "./replay"
import { askCrew, follow, newRun, type Run } from "./run"
import { createTyper } from "./typed"

// What is performed on the floor for its own sake, and not to answer a question of the reader's: a recorded run, a run
// of theirs once more, or a piece of the assignment.

export type Act = {
  key: number
  question: string
  run: Run
  /** it is under way, and so many times slower than it was, when it is one that is played again */
  live: boolean
  slower: number
  /** what SAITAMA says to it, as far as it has been said, and whether it is still talking */
  says: string
  talking: boolean
}

/** Something to perform: a run that there has been, or one for the server to make (and to be played again `slowly`, when it is over). */
export type Piece = { question: string; says?: string | ((run: Run) => string) } & ({ events: RunEvent[] } | { request: RunRequest; slowly?: boolean })

/** What can come in between: it is stopped, or the reader has seen enough and wants to know how it ends. */
export type Cues = { stop: AbortSignal; skip: AbortSignal }

let keys = 0
const never = new AbortController().signal

export const pause = (ms: number, { stop, skip = never }: { stop: AbortSignal; skip?: AbortSignal }) =>
  new Promise<void>((settle) => {
    if (stop.aborted || skip.aborted) return settle()
    const over = () => (clearTimeout(timer), settle())
    const timer = window.setTimeout(settle, ms)
    stop.addEventListener("abort", over, { once: true })
    skip.addEventListener("abort", over, { once: true })
  })

/**
 * Performs it. `show` is given the act after every change; it settles with the run as soon as that is over, or with null
 * if it was stopped. What SAITAMA says to it comes after that, and `told` settles when it has been said.
 */
export async function perform(piece: Piece, cues: Cues & { still: boolean }, show: (act: Act) => void): Promise<{ run: Run; told: Promise<void> } | null> {
  const { stop, skip, still } = cues
  let act: Act = { key: ++keys, question: piece.question, run: newRun(), live: true, slower: 1, says: "", talking: false }
  const now = (part: Partial<Act>) => {
    act = { ...act, ...part }
    if (!stop.aborted) show(act)
  }
  now({})
  let events: RunEvent[] = []
  const made = "request" in piece
  if (made)
    await askCrew(piece.request, stop, (e) => {
      events.push(e)
      if (!piece.slowly) now({ run: follow(act.run, e) })
    })
  else events = piece.events
  if (stop.aborted) return null
  if (!made || piece.slowly) {
    if (still) now({ run: events.reduce(follow, newRun()) })
    else {
      now({ slower: slowness(events) })
      await replay(events, cues, (run) => now({ run }))
    }
  }
  if (stop.aborted) return null
  const { run } = act
  const says = run.state !== "done" ? "" : typeof piece.says === "function" ? piece.says(run) : (piece.says ?? "")
  now({ live: false, talking: !!says })
  const told = new Promise<void>((settle) => {
    if (!says) return settle()
    const typer = createTyper({ still, silent: () => true, show: (words) => now({ says: words }), pace: 48 })
    stop.addEventListener("abort", () => (typer.stop(), settle()), { once: true })
    typer.feed(says)
    typer.end(() => (now({ talking: false }), settle()))
  })
  return { run, told }
}
