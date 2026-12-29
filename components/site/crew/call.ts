import { canHear, createCaptions, openEar, type Captions, type Ear, type Trouble } from "@/components/avatar/ear"
import { createTurns, isNod, orderOf, type Order, type Patience, type Turned } from "@/components/avatar/turn"
import { createVad } from "@/components/avatar/vad"
import type { Sound, Speaker } from "@/components/avatar/voice"
import { CALL_LINES, FILLERS, type CallLine } from "@/lib/call"
import type { Words } from "@/lib/heard"
import type { Said } from "./use-asking"

// A call with SAITAMA. The microphone stays open, and nobody presses anything: it hears when the visitor has finished
// (components/avatar/turn.ts), asks its crew, and says the answer. The visitor can talk over it, and it gives way.
// What was said is written down by /api/transcribe; there is no model in the browser, and none on the server either.

export { canHear }

export type Phase = "off" | "opening" | "listening" | "hearing" | "thinking" | "talking"
export type CallState = {
  phase: Phase
  muted: boolean
  /** what the visitor is saying, as far as it can be told while they do */
  heard: string
  /** one of the lines that it says in every call, while it does */
  says: string
  /** how it sounds, while they are silent and it is not over yet */
  sounds: Patience["sounds"] | null
  /** how long the last turn took, in milliseconds: the silence that ended it, the crew, and the voice until it was heard */
  took: { silence: number; crew?: number; voice?: number } | null
  /** what is in the way */
  trouble: Trouble | "deaf" | null
  /** when it began, in performance.now() */
  since: number
}
export const NO_CALL: CallState = { phase: "off", muted: false, heard: "", says: "", sounds: null, took: null, trouble: null, since: 0 }

/** What was heard and said over the last seconds, for the strip that shows it (strip.tsx): a bar every so many milliseconds. */
export const BAR = 60
export type Bar = { you: number; me: number; mark?: "turn" | "over" }

type Does = {
  tell(state: CallState): void
  /** Ask the crew this, in place of the last question if they went on with that. */
  ask(text: string, instead: boolean, on: { answer(text: string, said: Said): void; failed(): void }): void
  /** Stop the crew, and what is being said of its answer. */
  drop(): void
  /** Do as told, on the page. False if there is nothing to be done. */
  obey(order: Order): boolean
  /** The page is being shown to the visitor, and the voice is the guide's. */
  guiding(): boolean
  /** It is over, whoever ended it. */
  over(): void
}

const FIXED = new Set<string>(Object.values(CALL_LINES))

/** After so long a silence it asks whether anybody is there, and then says goodbye, in milliseconds: the microphone is not left open. */
const ALONE = 18_000
const GONE = 13_000
const ALONE_GUIDED = 60_000
const MUTED_FOR = 180_000
/** The longest that a call can be. */
const MOST = 15 * 60_000
/** It says that it is asking its crew when it has been thinking for so long. */
const FILLS = 480

export function createCall(o: Does, voice: Speaker) {
  const vad = createVad()
  const state: CallState = { ...NO_CALL, phase: "opening", since: performance.now() }
  const bars: Bar[] = []
  let count = 0
  let ear: Ear | null = null
  let captions: Captions | null = null
  let over = false
  let talks = false // the visitor, at this moment
  let sound: Sound = "quiet"
  let saying = ""
  let held = false // it was talking, and has stopped for them
  let paused = false // … because they told it to
  let told = false // it has taken the turn, and waits for the words
  let working = false // the crew is at it, or its answer is not to be heard yet
  let pending: (() => void) | null = null // the answer, to be said when nobody talks
  let last = "" // what it told them last
  let filler = 0
  let filled = 0
  let quiet = 0 // for how long nobody has said anything
  let asked = false // … and whether it has asked if they are there
  let lost = false
  let echo = -90
  let bar: Bar = { you: 0, me: 0 }
  let inBar = 0
  let again = 0 // when the server may be asked to write down again
  let deaf = 0

  const set = (to: Partial<CallState>) => {
    if (over || (Object.keys(to) as (keyof CallState)[]).every((k) => state[k] === to[k])) return
    Object.assign(state, to)
    o.tell({ ...state })
  }
  const settle = () => {
    const mine = working || told ? "thinking" : sound !== "quiet" || held ? "talking" : "open"
    turns.mine(mine, saying)
    const theirs = turns.talks && !told && (mine !== "talking" || held) // (until it gives way, it talks)
    set({ phase: !ear ? "opening" : theirs ? "hearing" : mine === "thinking" ? "thinking" : sound === "talking" ? "talking" : "listening" })
  }

  // ---- what it says ----
  const line = (id: CallLine, then?: () => void) => {
    if (!over) voice.say(CALL_LINES[id], { line: id, then: () => then?.() })
  }
  const hush = () => {
    held = paused = false
    voice.cancel()
  }
  /** It tells them that it is busy, when it has been for a moment. */
  const fill = () => {
    clearTimeout(filler)
    filler = window.setTimeout(() => {
      if ((working || told) && !pending && !talks && sound === "quiet") line(FILLERS[filled++ % FILLERS.length])
    }, FILLS)
  }
  /** The visitor has the floor: whatever it was doing, it lets go of that. */
  const yield_ = () => {
    clearTimeout(filler)
    working = told = false
    pending = null
    hush()
    o.drop()
  }

  // ---- whose turn it is ----
  const turns = createTurns({
    async write(n, from, to) {
      const words = await writeDown(ear!, from, to)
      turns.written(n, words && words.text, words?.doubt)
      if (turns.talks) set({ heard: turns.heard })
    },
    taken(yes) {
      if (yes) {
        noticed()
        fill()
      } else clearTimeout(filler)
      told = yes
      settle()
    },
    turn(turned) {
      if (!over) take(turned)
    },
    lost() {
      settle()
      if (!lost && !o.guiding()) line("lost")
      lost = true
    },
    duck: (on) => voice.duck(on),
    hold(on) {
      held = on
      if (on) voice.pause()
      else voice.resume()
      if (on) mark("over")
      settle()
    },
    own: () => vad.mine(echo),
  })
  const mark = (what: Bar["mark"]) => (bar.mark = what)
  /** They are told that it is SAITAMA's turn now: with a little sound, and on the strip. */
  const noticed = () => {
    if (told) return
    voice.chime("heard")
    mark("turn")
  }

  /** Has it written down: the words, "" if there are none, null if nobody can tell. */
  async function writeDown(ear: Ear, from: number, to: number): Promise<Words | null> {
    if (Date.now() < again) return unheard()
    try {
      const body = await ear.cut(from, to)
      const res = await fetch("/api/transcribe", { method: "POST", headers: { "Content-Type": "audio/wav" }, body, signal: AbortSignal.timeout(9000) })
      if (!res.ok) {
        again = Date.now() + (Number(res.headers.get("retry-after")) || 60) * 1000
        return unheard()
      }
      deaf = 0
      return (await res.json()) as Words
    } catch {
      return unheard()
    }
  }
  /** Then the captions have to do. Without those there is no call. */
  const unheard = () => {
    if (!captions && ++deaf > 1) end("deaf")
    return null
  }

  function take({ text, instead, waited }: Turned) {
    captions?.next()
    voice.duck(false)
    quiet = 0
    asked = lost = false
    const order = orderOf(text)
    // ("go on", when it had said all that it had to say, is for the crew)
    const more = order === "on" && !paused && !o.guiding()
    // (and nobody thanks it for nothing: that was a cough)
    const cough = order === "thanks" && !last && !held
    if ((order && !more) || (more && !last) || (!instead && isNod(text))) {
      if (order && !more && !cough) {
        mark("turn")
        obey(order)
      }
      told = false
      set({ heard: "", sounds: null })
      return settle()
    }
    const before = told
    yield_()
    told = before
    noticed()
    told = false
    working = true
    set({ heard: "", sounds: null, took: { silence: waited } })
    const began = performance.now()
    settle()
    if (!before) fill()
    // (the captions know no capitals)
    o.ask(more ? "Tell me more about that." : text[0].toUpperCase() + text.slice(1), instead, {
      answer(answer, said) {
        clearTimeout(filler)
        last = answer
        const crew = performance.now() - began
        set({ took: { silence: waited, crew } })
        pending = () =>
          voice.say(answer, {
            piece(text, seconds) {
              if (pending) {
                pending = null
                working = false
                set({ took: { silence: waited, crew, voice: performance.now() - began - crew } })
                settle()
              }
              said.piece(text, seconds)
            },
            then() {
              pending = null
              working = false
              said.over()
              settle()
            },
          })
        turns.free(() => pending?.())
      },
      failed() {
        clearTimeout(filler)
        working = false
        hush()
        settle()
        line("failed")
      },
    })
  }

  function obey(order: Order) {
    if (order === "bye") {
      if (o.guiding()) o.obey("pause")
      yield_()
      return line("bye", () => end())
    }
    if (o.guiding()) {
      // the guide has stopped in the middle of a word already: it goes on from there, unless that was to do something else
      if (!o.obey(order) && held) voice.resume()
      held = false
      return
    }
    if (order === "pause" && (held || sound === "talking")) {
      voice.pause()
      paused = true
      held = false
      return
    }
    if (order === "on") {
      paused = false
      return voice.resume()
    }
    yield_()
    if (order === "thanks") line("thanks")
    if (order === "again") return last ? voice.say(last) : line("nothing")
    if (!o.obey(order) && order === "show") line(last ? "nowhere" : "nothing")
  }

  // ---- what it hears, fifty times a second ----
  function heard(block: Float32Array, rate: number, at: number) {
    if (over) return
    const own = voice.sounding()
    const { voice: on, now, loud } = vad.hear(block, rate, own)
    if (on) echo = Math.max(talks ? echo : -90, vad.peak)
    const begins = on && !talks
    talks = on
    turns.hear(on, now, at)
    if (begins) {
      // (while it thinks it may be saying so: it stops that, and says its answer when they are done, if that was nothing)
      if (working && sound !== "quiet") {
        voice.cancel()
        if (pending) turns.free(() => pending?.())
      }
    }
    if (state.phase === "hearing" || state.phase === "listening" || talks) settle()
    const left = turns.left
    // (the captions come a little later than the voice, so it is not said at once how it sounds)
    set({ sounds: left && left.part < 1 && left.part * left.ms > 280 && state.phase === "hearing" ? left.sounds : null })

    bar.you = Math.max(bar.you, state.muted ? 0 : now ? Math.max(0.08, loud) : loud * 0.3)
    bar.me = Math.max(bar.me, own && !held ? (voice.loud() ?? 0.5) * 0.85 : 0)
    if (++inBar * 20 >= BAR) {
      bars.push(bar)
      count++
      if (bars.length > 240) bars.shift()
      bar = { you: 0, me: 0 }
      inBar = 0
    }

    // nobody there?
    quiet = on || turns.talks || working || sound !== "quiet" ? 0 : quiet + 20
    if (!quiet) return
    if (performance.now() - state.since > MOST) return obey("bye")
    if (state.muted) {
      if (quiet > MUTED_FOR) end()
    } else if (quiet > (asked ? GONE : o.guiding() ? ALONE_GUIDED : ALONE)) {
      quiet = 0
      if (asked) return obey("bye")
      asked = true
      line("there")
    }
  }

  async function open() {
    voice.chime("open")
    voice.readyLine("hello")
    try {
      const opened = await openEar({ heard, lost: () => end("none") })
      if (over) return opened.close()
      ear = opened
    } catch (why) {
      return end(why as Trouble)
    }
    captions = createCaptions((text) => {
      if (!turns.talks || state.muted) return
      turns.live(text)
      set({ heard: turns.heard })
    })
    captions?.start(ear.track)
    settle()
    line("hello")
    FILLERS.slice(0, 2).forEach((id) => voice.readyLine(id))
  }

  function end(trouble: CallState["trouble"] = null) {
    if (over) return
    clearTimeout(filler)
    if (state.phase !== "opening") voice.chime("over")
    o.drop()
    set({ phase: "off", heard: "", says: "", sounds: null, trouble })
    over = true
    captions?.stop()
    ear?.close()
    o.over()
  }

  open()
  return {
    /** the last bars, and how many there have been */
    bars,
    count: () => count,
    /** how far the silence is on its way to be the end */
    left: () => turns.left,
    /** What the voice does, as it tells (use-voice.ts). */
    sound(to: Sound, text: string) {
      sound = to
      saying = text
      if (to === "quiet") quiet = 0
      if (over) return
      set({ says: to === "talking" && FIXED.has(text) ? text : "" })
      settle()
    },
    mute(on: boolean) {
      ear?.mute(on)
      turns.reset()
      captions?.next()
      set({ muted: on, heard: "", sounds: null })
      settle()
    },
    /** Something was pressed that starts another thing to be said: what is being said is of no interest any more. */
    yield: () => {
      yield_()
      turns.reset()
      settle()
    },
    end: () => end(),
  }
}
export type Call = ReturnType<typeof createCall>
