import recorded from "@/content/voice.json"
import { CALL_LINES, type CallLine } from "@/lib/call"
import { keyOf, plain, spoken } from "./lines"

// SAITAMA's voice. What it says word for word the same each time has been recorded (./lines.ts). What its crew writes is
// spoken live by /api/speech, a piece at a time, each fetched while the one before it is heard. What neither of them can
// say, for whatever reason, the browser's own speech synthesis does. (Its ears are ./ear.ts.)

export const canSpeak = () => typeof window !== "undefined" && (typeof AudioContext !== "undefined" || typeof SpeechSynthesisUtterance !== "undefined")

const RECORDED = new Set<string>(recorded)
/** The most characters that are given to the live voice at a time. (It takes 200, and `spoken` can add a few.) */
const MOST = 186
/** How long a sound is waited for, in milliseconds. */
const PATIENCE = 8000
/** For how long the live voice is left alone when it has said no but not for how long, in seconds. */
const LEAVE = 600

const SENTENCE = /[.!?…]["'”’)]*(?=\s)/g
const CLAUSE = /(?:[,;:]["'”’)]*|\s[-–])(?=\s)/g
const WORD = /\S(?=\s)/g
/** Ends like these end no sentence: "e.g.", "vs.", and the "1." of a list. */
const SHORT = /(?:^|[\s(])(?:(?:[a-z]\.)+|(?:dr|mr|mrs|ms|st|vs)\.|\d\d?\.)$/i

/**
 * An answer as it is read out, in pieces that the live voice takes. They end where a sentence does, or else a clause,
 * or else a word, but none so early that there would be no time to fetch the next one while it is heard.
 */
export function pieces(md: string): string[] {
  const out: string[] = []
  // (an item of a list is read as a sentence, though it seldom ends in a full stop, and a dot between two names as a comma)
  const lines = md.split("\n").map((l) => plain(l).replace(/ · /g, ", ")).filter(Boolean)
  let rest = lines.map((l) => (/[.,;:!?…]["'”’)]*$/.test(l) ? l : `${l}.`)).join(" ")
  while (rest.length > MOST) {
    const room = rest.slice(0, MOST + 1)
    const last = (end: RegExp) => Array.from(room.matchAll(end), (m) => m.index + m[0].length).findLast((at) => at > MOST / 3 && !SHORT.test(room.slice(0, at)))
    const at = last(SENTENCE) ?? last(CLAUSE) ?? last(WORD) ?? MOST
    out.push(rest.slice(0, at))
    rest = rest.slice(at).trim()
  }
  return rest ? [...out, rest] : out
}

/** "coming": it has something to say, and that is still being fetched. */
export type Sound = "quiet" | "coming" | "talking"

export type How = {
  /** It is over, and was heard, or not. (It is not called if this is cancelled.) */
  then?(heard: boolean): void
  /** A piece of it begins to be heard, and lasts for so many seconds. */
  piece?(text: string, seconds: number): void
  /** It is one of the lines of a call (lib/call.ts). */
  line?: CallLine
}
export type Speaker = {
  /** Let it be heard from now on. That has to be in a click of the reader's, or the browser allows nothing of the kind. */
  open(): void
  /** Read this out, after what is being read already. (The first time has to be in such a click too, if it was not opened.) */
  say(text: string, how?: How): void
  /** This will be said next, so its recording can be fetched now; or this line of a call. */
  ready(text: string): void
  readyLine(line: CallLine): void
  /** Lower the voice while somebody else talks, or raise it again. */
  duck(on: boolean): void
  /** A call begins, in which it listens as well as speaks, or is over. */
  call(on: boolean): void
  /** A little sound: the call has begun, the visitor has been heard, the call is over. */
  chime(what: "open" | "heard" | "over"): void
  /** Something comes out of the loudspeaker, or did a moment ago. */
  sounding(): boolean
  /** Stop, in the middle of a word if need be, … */
  pause(): void
  /** … and go on from there. */
  resume(): void
  /** Be silent, at once, and forget what was still to be said. */
  cancel(): void
  /** The same, and let go of the loudspeaker: there will be nothing to say for a while, or it is time to listen. */
  rest(): void
  /** How loud it is at this moment, from 0 to 1, or null if that cannot be told. */
  loud(): number | null
}

type Line = { text: string; how: How; fetching: AbortController; early?: Promise<AudioBuffer> }
/** How loud it is while somebody else talks. */
const LOW = 0.2
/** How many pieces are kept. */
const KEPT = 6
/** The tones of the little sounds: what they are, when they come and how loud they get. */
const CHIMES: Record<"open" | "heard" | "over", [number, number, number][]> = {
  open: [[523.3, 0, 0.05], [784, 0.11, 0.05]],
  heard: [[880, 0, 0.018]],
  over: [[784, 0, 0.045], [523.3, 0.12, 0.045]],
}

/** `turn` is told what it is doing, and what it says while it talks. */
export function createSpeaker(h: { turn(to: Sound, text: string): void; word(): void }): Speaker | null {
  if (!canSpeak()) return null
  /** what is being read, and what comes after it */
  let now: Line | null = null
  const later: Line[] = []
  let held = false

  // ---- what comes as a sound: the recordings, and the live voice ----
  let ctx: AudioContext | null = null
  let meter: AnalyserNode | null = null
  let out: GainNode | null = null
  let calling = false
  let last = -Infinity // when it was last heard, in performance.now()
  const wave = new Float32Array(1024)
  const playing = new Set<AudioBufferSourceNode>()
  let until = 0 // when the last of them ends, on the clock of ctx
  let stuck = -1 // where that clock stood still, if it did: then nothing is heard of them
  let ahead: { key: string; fetching: AbortController; sound: Promise<AudioBuffer> } | null = null
  let again = 0 // when the live voice may be asked again

  // ---- the browser's own voice ----
  const synth = typeof SpeechSynthesisUtterance === "undefined" ? null : window.speechSynthesis
  let voice: SpeechSynthesisVoice | null = null
  // a natural English voice if there is one; a woman's first, and an Indian English one, as in the recordings
  const pick = () => {
    const all = synth?.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("en")) ?? []
    const score = (v: SpeechSynthesisVoice) =>
      (/natural|neural|online|premium|enhanced/i.test(v.name) ? 4 : 0) +
      (/female|neerja|heera|veena|sangeeta|isha|tara|samantha|karen|ava|aria|jenny|sonia|zira/i.test(v.name) ? 3 : 0) +
      (/en[-_]in/i.test(v.lang) ? 2 : 0) +
      (v.localService ? 0 : 1)
    voice = all.sort((a, b) => score(b) - score(a))[0] ?? null
  }
  pick()
  synth?.addEventListener?.("voiceschanged", pick)
  /** what it is saying: what is left of that, from the word that it is at */
  let own: { rest: string; begun: boolean; begins: () => void; over: (heard: boolean) => void; saying?: SpeechSynthesisUtterance; timer?: number } | null = null
  let dumb = false // it has none

  const heard = () => playing.size > 0 || !!own?.begun
  const tell = () => {
    if (heard()) last = performance.now()
    h.turn(!now || held ? "quiet" : heard() ? "talking" : "coming", now?.text ?? "")
  }

  /** An iPhone's mute switch silences a page, unless the page says that it is there to be heard, or for a call. */
  const { audioSession } = navigator as { audioSession?: { type: "playback" | "play-and-record" | "auto" } }
  const wake = () => ctx?.resume().catch(() => {})
  const open = () => {
    if (audioSession) audioSession.type = calling ? "play-and-record" : "playback"
    if (!ctx && typeof AudioContext !== "undefined") {
      ctx = new AudioContext()
      meter = ctx.createAnalyser()
      meter.fftSize = wave.length
      out = ctx.createGain()
      meter.connect(out).connect(ctx.destination)
      // (nor does an iPhone let the browser's own voice speak up later, unless it was asked to once in a click)
      if (audioSession) synth?.speak(new SpeechSynthesisUtterance(""))
      if (audioSession) synth?.cancel()
    }
    wake()
  }

  const fetched = async (url: string, fetching: AbortController, init?: RequestInit) => {
    const timer = setTimeout(() => fetching.abort(), PATIENCE)
    try {
      const res = await fetch(url, { ...init, signal: fetching.signal })
      if (!res.ok) throw res
      return await ctx!.decodeAudioData(await res.arrayBuffer())
    } finally {
      clearTimeout(timer)
    }
  }
  const recording = (key: string, fetching: AbortController) => fetched(`/voice/${key}.mp3`, fetching)
  /** It said no, or took too long, so it is left alone for a while (but not because the reader went on, or is offline). */
  const no = (wanted: boolean) => (why: unknown) => {
    if (wanted && !(why instanceof TypeError)) again = Date.now() + (Number(why instanceof Response && why.headers.get("retry-after")) || LEAVE) * 1000
    throw why
  }
  /** What was said last, in case it is to be said again. */
  const kept = new Map<string, AudioBuffer>()
  const live = async (text: string, line: Line) => {
    const known = kept.get(text)
    if (known) return known
    const sound = await fetched("/api/speech", line.fetching, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: spoken(text) }) }).catch((why) =>
      no(now === line || later.includes(line))(why),
    )
    kept.set(text, sound)
    if (kept.size > KEPT) kept.delete(kept.keys().next().value!)
    return sound
  }
  /** The lines of a call, each fetched once. */
  const lines = new Map<CallLine, Promise<AudioBuffer>>()
  const lineOf = (id: CallLine) => {
    const known = lines.get(id)
    if (known) return known
    const sound = fetched(`/api/speech?say=${id}`, new AbortController()).catch((why) => (lines.delete(id), no(true)(why)))
    lines.set(id, sound)
    return sound
  }

  /** Starts a sound where the one before it ends. It settles when that has been heard, or with false when it will not be. */
  const start = (sound: AudioBuffer, ctx: AudioContext, begun?: () => void) =>
    new Promise<boolean>((over) => {
      const s = ctx.createBufferSource()
      s.buffer = sound
      s.connect(meter!)
      until = Math.max(until, ctx.currentTime + 0.02)
      s.start(until)
      const from = until
      until += sound.duration
      playing.add(s)
      tell()
      const begins = () => playing.has(s) && (ctx.currentTime < from ? setTimeout(begins, 40) : begun?.())
      begins()
      const end = (heard: boolean) => {
        clearInterval(watch)
        playing.delete(s)
        tell()
        over(heard)
      }
      s.onended = () => end(true)
      // it can come to a standstill (a phone call, or no loudspeaker): it is given a push, and three seconds
      let at = -1
      let still = 0
      const watch = setInterval(() => {
        still = held || document.hidden || ctx.currentTime !== at ? 0 : still + 1
        at = ctx.currentTime
        if (still > 5) {
          stuck = at
          silence()
        }
        if (!playing.has(s)) end(false)
        else if (still) wake()
      }, 500)
    })
  const silence = () => {
    playing.forEach((s) => s.stop())
    playing.clear()
    until = 0
  }
  /** Plays sounds with no gap between them, each fetched while the one before it is heard. Says how many were heard. */
  const play = async (line: Line, sounds: (() => Promise<AudioBuffer>)[], texts: string[] = []) => {
    let before = Promise.resolve(true)
    for (let i = 0; ; i++) {
      const sound = ctx && ctx.currentTime !== stuck && now === line && i < sounds.length ? await sounds[i]().catch(() => null) : null
      const heard = sound && now === line ? start(sound, ctx!, () => line.how.piece?.(texts[i] ?? line.text, sound.duration)) : null
      if (!(await before)) return i - 1
      if (!heard) return i
      before = heard
    }
  }

  const speak = () => {
    const mine = own
    if (!mine || !synth) return
    const { rest } = mine
    const u = (mine.saying = new SpeechSynthesisUtterance(spoken(rest)))
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? "en-US"
    u.rate = 1.04
    // (one that was paused or cancelled begins and ends too, but that is no longer of interest)
    const current = () => own === mine && mine.saying === u
    const end = () => current() && leave(mine.begun)
    // some never begin, and some never say that they are done
    const patience = (ms: number) => {
      clearTimeout(mine.timer)
      mine.timer = window.setTimeout(() => {
        synth.cancel()
        end()
      }, ms)
    }
    u.onstart = () => {
      if (!current()) return
      const first = !mine.begun
      mine.begun = true
      patience(4000 + rest.length * 120)
      tell()
      if (first) mine.begins()
    }
    u.onboundary = (e) => {
      mine.rest = u.text.slice(e.charIndex)
      h.word()
    }
    u.onend = u.onerror = end
    patience(4000)
    synth.speak(u)
  }
  const leave = (heard: boolean) => {
    const mine = own
    own = null
    clearTimeout(mine?.timer)
    mine?.over(heard)
  }
  /** The browser's own voice says it. Settles when it has, with whether it was heard. */
  const utter = (text: string, begins: () => void) =>
    new Promise<boolean>((over) => {
      if (!synth || dumb) return over(false)
      own = { rest: text, begun: false, begins, over }
      if (!held) speak()
    })

  // ---- one line after another ----
  /** Reads a line out, and says whether it was heard. */
  const read = async (line: Line) => {
    const key = keyOf(line.text)
    if (RECORDED.has(key) && (await play(line, [() => (ahead?.key === key ? ahead.sound : recording(key, line.fetching))]))) return true
    // an answer is read by one voice: from where the live one fails, the browser's reads all of the rest
    const { line: fixed, piece } = line.how
    const parts = fixed ? [CALL_LINES[fixed]] : pieces(line.text)
    const sounds = fixed ? [() => lineOf(fixed)] : parts.map((text, i) => () => (!i && line.early) || live(text, line))
    let said = Date.now() < again ? 0 : await play(line, sounds, parts)
    for (; said < parts.length && now === line; said++) {
      if (await utter(parts[said], () => piece?.(parts[said], parts[said].length / 14))) continue
      dumb ||= !voice && now === line
      break
    }
    return said > 0
  }
  const next = () => {
    const line = (now = later.shift() ?? null)
    tell()
    if (!line) return
    open()
    read(line).then((heard) => {
      if (now !== line) return
      next()
      line.how.then?.(heard)
    })
  }

  const cancel = () => {
    ;[now, ...later].forEach((l) => l?.fetching.abort())
    now = null
    later.length = 0
    held = false
    silence()
    if (own?.saying) synth?.cancel()
    leave(false)
    tell()
  }

  return {
    open,
    say(text, how = {}) {
      const line: Line = { text, how, fetching: new AbortController() }
      later.push(line)
      if (!now) return next()
      // (what is said now will soon be over)
      if (ctx && !how.line && !RECORDED.has(keyOf(text)) && Date.now() >= again) {
        line.early = live(pieces(text)[0] ?? "", line)
        line.early.catch(() => (line.early = undefined))
      }
    },
    ready(text) {
      const key = keyOf(text)
      if (!ctx || !RECORDED.has(key) || ahead?.key === key) return
      const fetching = new AbortController()
      const mine = (ahead = { key, fetching, sound: recording(key, fetching) })
      // (one that did not come is asked for again when it is said)
      mine.sound.catch(() => ahead === mine && (ahead = null))
    },
    readyLine(id) {
      if (ctx && Date.now() >= again) lineOf(id).catch(() => {})
    },
    duck(on) {
      if (ctx) out?.gain.setTargetAtTime(on ? LOW : 1, ctx.currentTime, on ? 0.03 : 0.09)
    },
    call(on) {
      calling = on
      if (audioSession) audioSession.type = on ? "play-and-record" : "auto"
    },
    chime(what) {
      if (!ctx || held) return
      wake()
      for (const [tone, after, loud] of CHIMES[what]) {
        const at = ctx.currentTime + 0.01 + after
        const by = ctx.createGain()
        by.gain.setValueAtTime(0, at)
        by.gain.linearRampToValueAtTime(loud, at + 0.012)
        by.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
        const bell = ctx.createOscillator()
        bell.frequency.value = tone
        bell.connect(by).connect(ctx.destination)
        bell.start(at)
        bell.stop(at + 0.24)
      }
    },
    sounding: () => (!held && heard()) || performance.now() - last < 260,
    pause() {
      if (!now || held) return
      held = true
      ctx?.suspend()
      if (own?.saying) {
        clearTimeout(own.timer)
        own.saying = undefined
        synth?.cancel()
      }
      tell()
    },
    resume() {
      if (!held) return
      held = false
      wake()
      speak()
      tell()
    },
    cancel,
    rest() {
      cancel()
      ahead?.fetching.abort()
      ahead = null
      stuck = -1
      if (calling) return
      ctx?.suspend()
      if (audioSession) audioSession.type = "auto"
    },
    loud() {
      if (own) return null
      if (!meter || !playing.size) return 0
      meter.getFloatTimeDomainData(wave)
      // (a stressed vowel in the recordings comes to about 0.2 here)
      return Math.min(1, 5 * Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length))
    },
  }
}
