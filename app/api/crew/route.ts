import { ATTACKS, type RunRequest } from "@/lib/crew/contract"
import { throttle } from "@/lib/crew/guard"
import { runCrew } from "@/lib/crew/run"

// The way in to the crew: a question is posted, and what the crew does comes back while it does it, one event
// to a line (lib/crew/contract.ts).

export const runtime = "nodejs"
export const maxDuration = 45

const isText = (v: unknown): v is string => typeof v === "string"

/** What was posted, held to its limits, or null when it is no question. The history is the visitor's word as well, both sides of it. */
function read(body: unknown): RunRequest | null {
  const { question, history = [], aloud, drill, trace } = (body ?? {}) as Partial<RunRequest>
  if (!isText(question) || !question.trim() || !Array.isArray(history)) return null
  if (drill !== undefined && !(isText(drill) && Object.hasOwn(ATTACKS, drill))) return null
  if (trace !== undefined && !(isText(trace?.text) && Array.isArray(trace.read))) return null
  const said = history.filter((t) => (t?.role === "user" || t?.role === "assistant") && isText(t.content))
  return {
    question: question.trim().slice(0, 600),
    history: said.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 700) })),
    aloud: aloud === true,
    drill,
    trace: trace && { text: trace.text.slice(0, 400), read: trace.read.filter(isText).slice(0, 24) },
  }
}

export async function POST(request: Request) {
  // A page on another site could have its visitors' browsers ask, each from an address of its own. For JSON a browser
  // needs this route's leave first (CORS), and it gives none.
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return Response.json({ error: "Please send JSON." }, { status: 415 })
  const asked = read(await request.json().catch(() => null))
  if (!asked) return Response.json({ error: "Please send a question." }, { status: 400 })

  const wait = throttle(request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "local", asked.drill || asked.trace ? "trial" : "question")
  if (wait) {
    const again = wait > 60 ? "tomorrow" : `in ${wait} second${wait === 1 ? "" : "s"}`
    const error = `That is a lot in one ${wait > 60 ? "day" : "minute"}. Please try again ${again}.`
    return Response.json({ error }, { status: 429, headers: { "Retry-After": String(wait) } })
  }

  // the visitor left the page or pressed stop: the run ends there
  const left = new AbortController()
  const signal = AbortSignal.any([request.signal, left.signal])
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      await runCrew({ ...asked, signal, emit: (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)) })
      if (!signal.aborted) controller.close()
    },
    cancel() {
      left.abort()
    },
  })
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  })
}
