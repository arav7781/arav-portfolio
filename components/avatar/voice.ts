// The chat's ears and voice, both from the browser where it has them.
//
// Listening: the browser's own speech recognition (Chrome, Edge, Safari) writes the words into the box as
// they are spoken and sends them when the speaker stops. Where there is none (Firefox) the microphone is
// recorded instead and written down by /api/transcribe.
//
// Speaking: the browser's speech synthesis reads each answer aloud a sentence at a time, as the sentences
// arrive, so the avatar starts talking before the answer has finished coming in.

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
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"

/** Markdown as it would be read out: no marks, no links' addresses, no list bullets. */
export function plain(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
}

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

export type Speaker = {
  /** the answer so far: whole sentences are read out as they arrive; with done, the rest too */
  feed(text: string, done?: boolean): void
  say(text: string): void
  cancel(): void
}

export function createSpeaker(h: { start(): void; end(): void; word(): void }): Speaker | null {
  if (!canSpeak()) return null
  const synth = window.speechSynthesis
  let said = 0
  let queued = 0
  let talking = false
  let voice: SpeechSynthesisVoice | null = null
  // a natural English voice if there is one; an Indian English one first, since it is Arav's
  const pick = () => {
    const all = synth.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("en"))
    const score = (v: SpeechSynthesisVoice) =>
      (/natural|neural|online|premium|enhanced/i.test(v.name) ? 4 : 0) +
      (/en[-_]in/i.test(v.lang) ? 3 : 0) +
      (/prabhat|rishi|ravi|google uk english male|daniel|guy|ryan/i.test(v.name) ? 2 : 0) +
      (v.localService ? 0 : 1)
    voice = all.sort((a, b) => score(b) - score(a))[0] ?? null
  }
  pick()
  synth.addEventListener?.("voiceschanged", pick)

  const say = (text: string) => {
    const t = plain(text)
    if (!t) return
    const u = new SpeechSynthesisUtterance(t)
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? "en-US"
    u.rate = 1.04
    u.onstart = () => {
      if (!talking) {
        talking = true
        h.start()
      }
    }
    u.onboundary = () => h.word()
    u.onend = u.onerror = () => {
      queued = Math.max(0, queued - 1)
      if (!queued && talking) {
        talking = false
        h.end()
      }
    }
    queued++
    synth.speak(u)
  }

  return {
    feed(text, done = false) {
      if (text.length < said) said = 0
      const rest = text.slice(said)
      let cut = done ? rest.length : -1
      if (!done) {
        // the end of the last whole sentence in what has arrived
        const ends = /[.!?](?=\s)|\n/g
        for (let m = ends.exec(rest); m; m = ends.exec(rest)) cut = m.index + 1
      }
      if (cut > 0) {
        say(rest.slice(0, cut))
        said += cut
      }
      if (done) said = 0
    },
    say,
    cancel() {
      said = 0
      queued = 0
      synth.cancel()
      if (talking) {
        talking = false
        h.end()
      }
    },
  }
}
