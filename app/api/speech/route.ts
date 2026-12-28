import Groq from "groq-sdk"
import { CALL_LINES, isCallLine, type CallLine } from "@/lib/call"
import { spoken } from "@/components/avatar/lines"
import { addressOf, limit } from "@/lib/limit"

// SAITAMA's live voice. What its crew writes is spoken by Groq's hosted voice, a piece at a time, because that takes no
// more than 200 characters (components/avatar/voice.ts cuts the pieces). When this says no, the browser's own voice reads
// on, so nothing is tried twice here.

export const runtime = "nodejs"
export const maxDuration = 15

const MODEL = "canopylabs/orpheus-v1-english"
/** A woman's, as in the recordings (public/voice). */
const VOICE = "hannah"
const MOST = 200
const PATIENCE = 10_000

/** All visitors together can have 10 pieces a minute and 100 a day. This is how much of that one of them may take. */
const throttle = limit({ minute: 8, day: 40 })

// Created on first use, so that a missing GROQ_API_KEY fails a request and not the build
let groq: Groq | null = null
const client = () => (groq ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 }))

/** All that the reader's browser learns: a status, and a plain sentence. What went wrong is in the server's log. */
const no = (status: number, error: string, wait?: number | string | null) =>
  Response.json({ error }, { status, headers: wait ? { "Retry-After": String(wait) } : undefined })

/** The live voice says it: the sound, or why it does not. */
async function say(input: string, signal: AbortSignal): Promise<ArrayBuffer | Response> {
  if (!process.env.GROQ_API_KEY) return no(503, "There is no live voice here.")
  const late = AbortSignal.timeout(PATIENCE)
  try {
    const sound = await client().audio.speech.create({ model: MODEL, voice: VOICE, input, response_format: "wav" }, { signal: AbortSignal.any([signal, late]) })
    return await sound.arrayBuffer()
  } catch (error) {
    const { status, headers, message } = error as { status?: number; headers?: Record<string, string | null | undefined>; message: string }
    if (!signal.aborted) console.warn(`Groq, ${MODEL}: ${late.aborted ? `no answer in ${PATIENCE / 1000} s` : message.slice(0, 200)}`)
    if (status === 429) return no(429, "The live voice has a lot to say just now. Please try again later.", headers?.["retry-after"])
    return no(503, "The live voice is out of reach just now.")
  }
}

export async function POST(request: Request) {
  // (as at /api/crew: a page on another site cannot send JSON here without leave, and has none)
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return no(415, "Please send JSON.")
  const { text } = ((await request.json().catch(() => null)) ?? {}) as { text?: unknown }
  // to this voice a word in brackets, such as [cheerful], is a direction and not something to say
  const input = typeof text === "string" ? text.replace(/[[\]{}<>]+/g, " ").replace(/\s+/g, " ").trim() : ""
  if (!input || input.length > MOST) return no(400, `Please send a text of up to ${MOST} characters.`)
  const wait = throttle(addressOf(request))
  if (wait) return no(429, "That is a lot to read out. Please try again later.", wait)
  const sound = await say(input, request.signal)
  return sound instanceof Response ? sound : new Response(sound, { headers: { "Content-Type": "audio/wav" } })
}

/** The lines that are the same in every call. Each is spoken once: then this server knows it, and so does the network in front of it. */
const known = new Map<CallLine, Promise<ArrayBuffer | Response>>()
const KEPT = "public, max-age=604800, s-maxage=31536000"

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("say")
  if (!isCallLine(id)) return no(404, "There is no such line.")
  // (whoever asks first may leave: the next one still gets it)
  if (!known.has(id)) known.set(id, say(spoken(CALL_LINES[id]), new AbortController().signal))
  const sound = await known.get(id)!
  if (!(sound instanceof Response)) return new Response(sound, { headers: { "Content-Type": "audio/wav", "Cache-Control": KEPT } })
  known.delete(id)
  return sound.clone()
}
