import Groq, { toFile } from "groq-sdk"
import { HINT, wordsIn } from "@/lib/heard"
import { addressOf, limit } from "@/lib/limit"

// Writes down what a visitor says in a call, a stretch at a time (components/avatar/ear.ts cuts them out). The sound goes
// to Groq's Whisper and is not kept here. When this says no, the browser's own guess at the words is taken.

export const runtime = "nodejs"
export const maxDuration = 15

const MODEL = "whisper-large-v3-turbo"
/** The longest stretch, half a minute at 16 bits and 16 kHz, in bytes. */
const MOST = 1_000_000
const PATIENCE = 8000

/** All visitors together can have 10 stretches a minute and 100 a day. This is how much of that one of them may take. */
const throttle = limit({ minute: 10, day: 50 })

// Created on first use, so that a missing GROQ_API_KEY fails a request and not the build
let groq: Groq | null = null
const client = () => (groq ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 }))

const no = (status: number, error: string, wait?: number | string | null) =>
  Response.json({ error }, { status, headers: wait ? { "Retry-After": String(wait) } : undefined })

export async function POST(request: Request) {
  // (a page on another site cannot send this type here without leave, and has none)
  if (!/^audio\/wav\b/i.test(request.headers.get("content-type") ?? "")) return no(415, "Please send a WAV file.")
  if (Number(request.headers.get("content-length")) > MOST) return no(413, "That is too long.")
  const sound = await request.arrayBuffer().catch(() => null)
  if (!sound || sound.byteLength > MOST) return no(413, "That is too long.")
  if (sound.byteLength < 1000 || !["RIFF", "WAVE"].every((mark, i) => Buffer.from(sound, i * 8, 4).toString("latin1") === mark)) return no(400, "Please send a WAV file.")
  if (!process.env.GROQ_API_KEY) return no(503, "Nobody can write that down here.")
  const wait = throttle(addressOf(request))
  if (wait) return no(429, "That is a lot to write down. Please try again later.", wait)

  const late = AbortSignal.timeout(PATIENCE)
  try {
    const file = await toFile(sound, "said.wav", { type: "audio/wav" })
    const heard = await client().audio.transcriptions.create(
      { file, model: MODEL, language: "en", temperature: 0, prompt: HINT, response_format: "verbose_json" },
      { signal: AbortSignal.any([request.signal, late]) },
    )
    return Response.json({ text: wordsIn(heard) }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    const { status, headers, message } = error as { status?: number; headers?: Record<string, string | null | undefined>; message: string }
    if (!request.signal.aborted) console.warn(`Groq, ${MODEL}: ${late.aborted ? `no answer in ${PATIENCE / 1000} s` : message.slice(0, 200)}`)
    if (status === 429) return no(429, "There is a lot to write down just now. Please try again later.", headers?.["retry-after"])
    return no(503, "Nobody can write that down just now.")
  }
}
