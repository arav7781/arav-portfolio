// SAITAMA's ear in a call: the microphone, open for as long as that lasts. What it hears is handed on in blocks of 20 ms
// (components/avatar/vad.ts tells whether that is a voice), and the last half a minute of it is kept, so that what
// turned out to be a sentence can be cut out of it and written down (/api/transcribe). Nothing else leaves the browser.

const BLOCK = 0.02
/** How much is kept, in seconds, and how much before and after the voice goes with it: a first consonant is easily missed. */
const KEEPS = 30
const LEAD = 0.26
const TAIL = 0.14
/** What a speech model wants. */
const RATE = 16_000

export type Trouble = "blocked" | "none" | "busy"
export type Ear = {
  /** What was heard from here to there, in milliseconds on its own clock, as a WAV file. */
  cut(from: number, to: number): Promise<Blob>
  track: MediaStreamTrack
  mute(on: boolean): void
  close(): void
}

export const canHear = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== "undefined"

/** Runs beside the page, where the sound is, and so misses none of it when the page is busy. */
const WORKLET = `registerProcessor("ear", class extends AudioWorkletProcessor {
  constructor() { super(); this.at = 0; this.block = new Float32Array(Math.round(sampleRate * ${BLOCK})) }
  process([input]) {
    const sound = input[0]
    for (let i = 0; i < (sound ? sound.length : 128); i++) {
      this.block[this.at++] = sound ? sound[i] : 0
      if (this.at === this.block.length) { this.port.postMessage(this.block.slice()); this.at = 0 }
    }
    return true
  }
})`

/** Opens it, which the reader is asked about. It throws what is in the way, as a Trouble. */
export async function openEar(h: { heard(block: Float32Array, rate: number, at: number): void; lost(): void }): Promise<Ear> {
  // ("all": the page's own sound is taken out, and so is what other programs play. A browser that does not know it takes it for a yes)
  const audio = { echoCancellation: "all" as unknown as boolean, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
  const stream = await navigator.mediaDevices.getUserMedia({ audio }).catch((e: DOMException) => {
    throw (e.name === "NotAllowedError" || e.name === "SecurityError" ? "blocked" : e.name === "NotFoundError" ? "none" : "busy") satisfies Trouble
  })
  const [track] = stream.getAudioTracks()
  const ctx = new AudioContext()
  const close = () => {
    track.onended = null
    track.stop()
    if (ctx.state !== "closed") ctx.close().catch(() => {})
  }
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }))
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    await ctx.resume()
  } catch {
    close()
    throw "busy" satisfies Trouble
  }

  const rate = ctx.sampleRate
  const size = Math.round(rate * BLOCK)
  const kept = new Float32Array(Math.round(KEEPS / BLOCK) * size) // round and round
  let blocks = 0
  const node = new AudioWorkletNode(ctx, "ear", { numberOfInputs: 1, numberOfOutputs: 1 })
  node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    kept.set(data, (blocks++ * size) % kept.length)
    h.heard(data, rate, Math.round(blocks * BLOCK * 1000))
  }
  // (what is connected to nothing is not run by every browser: it goes to the loudspeaker, as silence)
  const silence = ctx.createGain()
  silence.gain.value = 0
  ctx.createMediaStreamSource(stream).connect(node).connect(silence).connect(ctx.destination)
  track.onended = h.lost

  return {
    async cut(from, to) {
      const end = Math.min(blocks * size, Math.round((to / 1000 + TAIL) * rate))
      const begin = Math.max(0, blocks * size - kept.length + size, Math.round((from / 1000 - LEAD) * rate))
      const sound = new Float32Array(Math.max(1, end - begin))
      for (let i = 0; i < sound.length; i++) sound[i] = kept[(begin + i) % kept.length]
      // the browser makes the coarser copy of it
      const small = new OfflineAudioContext(1, Math.ceil((sound.length / rate) * RATE), RATE)
      const whole = small.createBuffer(1, sound.length, rate)
      whole.copyToChannel(sound, 0)
      const source = small.createBufferSource()
      source.buffer = whole
      source.connect(small.destination)
      source.start()
      return wav((await small.startRendering()).getChannelData(0))
    },
    track,
    mute(on) {
      track.enabled = !on
    },
    close,
  }
}

/** A WAV file: 16 bits a sample, one channel. */
function wav(sound: Float32Array): Blob {
  const bytes = new DataView(new ArrayBuffer(44 + sound.length * 2))
  const text = (at: number, s: string) => Array.from(s).forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)))
  text(0, "RIFF")
  bytes.setUint32(4, 36 + sound.length * 2, true)
  text(8, "WAVEfmt ")
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, "data")
  bytes.setUint32(40, sound.length * 2, true)
  sound.forEach((x, i) => bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true))
  return new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" })
}

// ---------- captions ----------

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(track?: MediaStreamTrack): void
  abort(): void
}
export type Captions = {
  /** Begin to listen, to this microphone. */
  start(track: MediaStreamTrack): void
  /** What comes from here on is something new. */
  next(): void
  stop(): void
}

const recognition = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  const { userAgentData } = navigator as { userAgentData?: { mobile?: boolean } }
  return userAgentData && !userAgentData.mobile ? (w.SpeechRecognition ?? w.webkitSpeechRecognition) : undefined
}
export const canCaption = () => typeof window !== "undefined" && !!recognition()

/**
 * The words while they are being said, as the browser's own speech recognition guesses them. They are seldom quite right,
 * and what the crew is asked is what the server writes down. They are for the reader to see that they are heard, and to
 * tell from them whether a sentence is over. Only Chromium on a computer can do it beside an open microphone.
 */
export function createCaptions(words: (text: string) => void): Captions | null {
  const SR = recognition()
  if (!SR) return null
  let rec: Recognition | null = null
  let from = 0 // the first result that belongs to what is being said now
  let all = 0
  let on = false
  let fails = 0
  const begin = (track: MediaStreamTrack) => {
    const mine = (rec = new SR())
    from = all = 0
    const lang = navigator.language || "en-US"
    mine.lang = lang.toLowerCase().startsWith("en") ? lang : "en-US"
    mine.interimResults = mine.continuous = true
    mine.onresult = (e) => {
      fails = 0
      all = e.results.length
      const text = Array.from(e.results, (r) => r[0]?.transcript ?? "").slice(from).join(" ").replace(/\s+/g, " ").trim()
      if (rec === mine && text) words(text)
    }
    mine.onerror = (e) => {
      // (it stops by itself when nothing has been said for a while, and is begun again)
      if (e.error !== "no-speech" && e.error !== "aborted") fails++
    }
    mine.onend = () => {
      if (on && rec === mine && fails < 3) setTimeout(() => on && rec === mine && begin(track), fails * 400)
    }
    try {
      try {
        mine.start(track)
      } catch {
        mine.start() // it does not take one, and opens the microphone once more
      }
    } catch {
      fails = 3
    }
  }
  return {
    start(track) {
      on = true
      fails = 0
      begin(track)
    },
    next() {
      from = all
    },
    stop() {
      on = false
      rec?.abort()
      rec = null
    },
  }
}
