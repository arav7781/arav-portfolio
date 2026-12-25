import recorded from "@/content/voice.json"
import { keyOf, plain } from "./lines"

// The chat's ears and voice.
//
// Listening: the browser's own speech recognition (Chrome, Edge, Safari) writes the words into the box as
// they are spoken and sends them when the speaker stops. Where there is none (Firefox) the microphone is
// recorded instead and written down by /api/transcribe.
//
// Speaking: what SAITAMA says word for word the same each time has been recorded (./lines.ts). What its crew writes is
// spoken live by /api/speech, a piece at a time, each fetched while the one before it is heard. What neither of them can
// say, for whatever reason, the browser's own speech synthesis does.

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

const recognition = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
const recorder = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined"

export const canListen = () => !!recognition() || recorder()
export const canSpeak = () => typeof window !== "undefined" && (typeof AudioContext !== "undefined" || typeof SpeechSynthesisUtterance !== "undefined")

export type Listener = {
  /** "speech": words appear as they are spoken; "record": they are written down after */
  kind: "speech" | "record"
  start(): void
  stop(): void
  abort(): void
}

export function createListener(h: {
  /** the words so far, while they are still being spoken */
  partial(text: string): void
  /** what was said, once the speaker has stopped */
  final(text: string): void
  /** the microphone opened or closed */
  live(on: boolean): void
  /** a recording is being written down */
  writing(on: boolean): void
  error(message: string): void
}): Listener | null {
  const SR = recognition()
  if (SR) {
    let rec: Recognition | null = null
    let heard = ""
    return {
      kind: "speech",
      start() {
        rec?.abort()
        heard = ""
        rec = new SR()
        const lang = navigator.language || "en-US"
        rec.lang = lang.toLowerCase().startsWith("en") ? lang : "en-US"
        rec.interimResults = true
        rec.continuous = false
        rec.maxAlternatives = 1
        rec.onresult = (e) => {
          heard = Array.from(e.results, (r) => r[0]?.transcript ?? "").join("")
          h.partial(heard)
        }
        rec.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "service-not-allowed") h.error("The microphone is blocked for this site.")
          else if (e.error !== "no-speech" && e.error !== "aborted") h.error("I couldn't hear that. Try again, or type it.")
        }
        rec.onend = () => {
          h.live(false)
          const text = heard.trim()
          heard = ""
          if (text) h.final(text)
        }
        try {
          rec.start()
          h.live(true)
        } catch {
          h.error("The microphone could not start.")
        }
      },
      stop() {
        rec?.stop()
      },
      abort() {
        heard = ""
        rec?.abort()
      },
    }
  }

  if (!recorder()) return null
  let rec: MediaRecorder | null = null
  let stream: MediaStream | null = null
  let parts: Blob[] = []
  let timer = 0
  let dropped = false
  const close = () => {
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
  }
  return {
    kind: "record",
    async start() {
      dropped = false
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch {
        h.error("The microphone is blocked for this site.")
        return
      }
      parts = []
      rec = new MediaRecorder(stream)
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
      rec.onstop = async () => {
        close()
        h.live(false)
        if (dropped || !parts.length) return
        const type = rec?.mimeType || "audio/webm"
        const form = new FormData()
        form.append("file", new File(parts, type.includes("mp4") ? "speech.mp4" : "speech.webm", { type }))
        h.writing(true)
        try {
          const res = await fetch("/api/transcribe", { method: "POST", body: form })
          const { text } = (await res.json()) as { text?: string }
          if (!res.ok || !text?.trim()) throw new Error("no text")
          h.final(text.trim())
        } catch {
          h.error("I couldn't make that out. Try again, or type it.")
        } finally {
          h.writing(false)
        }
      }
      rec.start()
      h.live(true)
      // a question, not a speech
      timer = window.setTimeout(() => rec?.state === "recording" && rec.stop(), 20000)
    },
    stop() {
      if (rec?.state === "recording") rec.stop()
    },
    abort() {
      dropped = true
      if (rec?.state === "recording") rec.stop()
      else close()
    },
  }
}

// ---------- speaking ----------

const RECORDED = new Set<string>(recorded)
/** The most characters that the live voice takes at a time. */
const MOST = 200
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

export type Speaker = {
  /**
   * Read this out, after what is being read already. `then` is told whether it was heard; it is not called if this is
   * cancelled. The first time has to be in a click of the reader's, or the browser lets nothing be heard.
   */
  say(text: string, then?: (heard: boolean) => void): void
  /** This will be said next, so its recording can be fetched now. */
  ready(text: string): void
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

type Line = { text: string; then?: (heard: boolean) => void; fetching: AbortController }

export function createSpeaker(h: { turn(to: Sound): void; word(): void }): Speaker | null {
  if (!canSpeak()) return null
  /** what is being read, and what comes after it */
  let now: Line | null = null
  const later: Line[] = []
  let held = false

  // ---- what comes as a sound: the recordings, and the live voice ----
  let ctx: AudioContext | null = null
  let meter: AnalyserNode | null = null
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
  let own: { rest: string; begun: boolean; over: (heard: boolean) => void; saying?: SpeechSynthesisUtterance; timer?: number } | null = null

  const tell = () => h.turn(!now || held ? "quiet" : playing.size || own?.begun ? "talking" : "coming")

  /** An iPhone's mute switch silences a page, unless the page says that it is there to be heard. It cannot listen while it says so. */
  const { audioSession } = navigator as { audioSession?: { type: "playback" | "auto" } }
  const wake = () => ctx?.resume().catch(() => {})
  const open = () => {
    if (audioSession) audioSession.type = "playback"
    if (!ctx && typeof AudioContext !== "undefined") {
      ctx = new AudioContext()
      meter = ctx.createAnalyser()
      meter.fftSize = wave.length
      meter.connect(ctx.destination)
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
  const live = (text: string, line: Line) =>
    fetched("/api/speech", line.fetching, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch((why) => {
      // it said no, or took too long, so it is left alone for a while (but not because the reader went on, or is offline)
      if (now === line && !(why instanceof TypeError)) again = Date.now() + (Number(why instanceof Response && why.headers.get("retry-after")) || LEAVE) * 1000
      throw why
    })

  /** Starts a sound where the one before it ends. It settles when that has been heard, or with false when it will not be. */
  const start = (sound: AudioBuffer, ctx: AudioContext) =>
    new Promise<boolean>((over) => {
      const s = ctx.createBufferSource()
      s.buffer = sound
      s.connect(meter!)
      until = Math.max(until, ctx.currentTime + 0.02)
      s.start(until)
      until += sound.duration
      playing.add(s)
      tell()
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
  const play = async (line: Line, sounds: (() => Promise<AudioBuffer>)[]) => {
    let before = Promise.resolve(true)
    for (let i = 0; ; i++) {
      const sound = ctx && ctx.currentTime !== stuck && now === line && i < sounds.length ? await sounds[i]().catch(() => null) : null
      const heard = sound && now === line ? start(sound, ctx!) : null
      if (!(await before)) return i - 1
      if (!heard) return i
      before = heard
    }
  }

  const speak = () => {
    const mine = own
    if (!mine || !synth) return
    const { rest } = mine
    const u = (mine.saying = new SpeechSynthesisUtterance(rest))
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
      mine.begun = true
      patience(4000 + rest.length * 120)
      tell()
    }
    u.onboundary = (e) => {
      mine.rest = rest.slice(e.charIndex)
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
  const utter = (text: string) =>
    new Promise<boolean>((over) => {
      if (!synth) return over(false)
      own = { rest: text, begun: false, over }
      if (!held) speak()
    })

  // ---- one line after another ----
  /** Reads a line out, and says whether it was heard. */
  const read = async (line: Line) => {
    const key = keyOf(line.text)
    if (RECORDED.has(key) && (await play(line, [() => (ahead?.key === key ? ahead.sound : recording(key, line.fetching))]))) return true
    // an answer is read by one voice: from where the live one fails, the browser's reads all of the rest
    const parts = pieces(line.text)
    let said = Date.now() < again ? 0 : await play(line, parts.map((text) => () => live(text, line)))
    let heard = said > 0
    for (; said < parts.length && now === line; said++) heard = (await utter(parts[said])) || heard
    return heard
  }
  const next = () => {
    const line = (now = later.shift() ?? null)
    tell()
    if (!line) return
    open()
    read(line).then((heard) => {
      if (now !== line) return
      next()
      line.then?.(heard)
    })
  }

  const cancel = () => {
    now?.fetching.abort()
    now = null
    later.length = 0
    held = false
    silence()
    if (own?.saying) synth?.cancel()
    leave(false)
    tell()
  }

  return {
    say(text, then) {
      later.push({ text, then, fetching: new AbortController() })
      if (!now) next()
    },
    ready(text) {
      const key = keyOf(text)
      if (!ctx || !RECORDED.has(key) || ahead?.key === key) return
      const fetching = new AbortController()
      const mine = (ahead = { key, fetching, sound: recording(key, fetching) })
      // (one that did not come is asked for again when it is said)
      mine.sound.catch(() => ahead === mine && (ahead = null))
    },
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
      ctx?.suspend()
      if (audioSession) audioSession.type = "auto"
      stuck = -1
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
