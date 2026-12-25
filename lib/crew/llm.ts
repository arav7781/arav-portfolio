import { setTimeout as pause } from "node:timers/promises"
import Groq from "groq-sdk"
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming, ChatCompletionMessageParam, ChatCompletionTool } from "groq-sdk/resources/chat/completions"

// Every call to Groq goes through here: which models there are, how they are set, how long they are waited
// for, and what happens when one says no. A run never depends on a call: it has a way on without each of them.

/** Groq limits each model on its own, so looking things up is given to one and writing to the other. */
export const CREW_MODEL = "openai/gpt-oss-20b"
export const WRITER_MODEL = "openai/gpt-oss-120b"

const PATIENCE = 12_000

export type Message = ChatCompletionMessageParam
export type Tool = ChatCompletionTool
export type Ask = {
  model: string
  messages: Message[]
  tools?: Tool[]
  /** the exact shape the reply must have (it cannot be asked for along with tools) */
  schema?: { name: string; shape: object }
  /** tokens for the reply, its reasoning included */
  room: number
  /** when the run needs to have moved on, on the clock of performance.now() */
  until: number
}
export type Reply = { text: string; call?: { id: string; name: string; args: string } }

/** No answer to be had from a model: it is limited, down, too slow, or what it made was no good. */
export class NoAnswer extends Error {}

// Created on first use, so that a missing GROQ_API_KEY costs a run its models and not the whole route at import.
// The retry is ours, below: the SDK's own would also retry a 429, and sleep on after the visitor has gone.
let groq: Groq | null = null
function client(): Groq {
  if (groq) return groq
  if (!process.env.GROQ_API_KEY) throw new NoAnswer("there is no GROQ_API_KEY")
  return (groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 }))
}

/** When a model that said "too many requests" may be asked again. It holds for every visitor: the limit is shared. */
const limitedUntil = new Map<string, number>()

/** The models, for one run: it counts what it asks of them, and stops at once when `signal` says the visitor has gone. */
export function models(signal: AbortSignal) {
  const used = { calls: 0, tokens: 0 }
  // a model that was down, or let the run wait in vain, is not asked again in the same run
  const out = new Set<string>()

  async function ask({ model, messages, tools, schema, room, until }: Ask): Promise<Reply> {
    const api = client()
    if (out.has(model)) throw new NoAnswer(`${model} has already failed this run`)
    if (Date.now() < (limitedUntil.get(model) ?? 0)) throw new NoAnswer(`${model} is limited`)

    // reasoning_effort, include_reasoning and a strict json_schema are newer than this SDK's types, hence the cast.
    // These models reason before they answer: keep that brief, and out of the reply.
    const body = {
      model,
      messages,
      temperature: 0.1,
      max_completion_tokens: room,
      reasoning_effort: "low",
      include_reasoning: false,
      ...(tools && { tools }),
      ...(schema && { response_format: { type: "json_schema", json_schema: { name: schema.name, strict: true, schema: schema.shape } } }),
    } as unknown as ChatCompletionCreateParamsNonStreaming

    for (let retried = false; ; retried = true) {
      const time = Math.floor(Math.min(PATIENCE, until - performance.now()))
      if (time < 500) throw new NoAnswer("there is no time left for it")
      const timer = AbortSignal.timeout(time)
      let reply: ChatCompletion
      try {
        used.calls++
        reply = await api.chat.completions.create(body, { signal: AbortSignal.any([signal, timer]), timeout: time })
      } catch (error) {
        if (signal.aborted) throw error
        const { status, headers, message } = error as { status?: number; headers?: Record<string, string | null | undefined>; message: string }
        const why = timer.aborted ? `no answer in ${Math.round(time / 1000)} s` : message.slice(0, 200) // a failed call can quote the visitor at length
        console.warn(`Groq, ${model}: ${why}`)
        if (status === 429) {
          const wait = (Number(headers?.["retry-after"]) || 10) * 1000
          // calls made at the same time can be told different times: the longest holds
          limitedUntil.set(model, Math.max(Date.now() + wait, limitedUntil.get(model) ?? 0))
          throw new NoAnswer(why)
        }
        // a hiccup of the service or of the network: once more, after a breath
        if ((!status || status >= 500) && !timer.aborted && !retried) {
          await pause(400, undefined, { signal })
          continue
        }
        // a call that Groq will not take, or that the run had no more time for, says nothing of the next one
        if (![400, 413, 422].includes(status ?? 0) && !(timer.aborted && time < PATIENCE)) out.add(model)
        throw new NoAnswer(why)
      }
      // read with care: something between here and Groq can answer 200 with a page of its own, and that is an empty reply
      used.tokens += reply?.usage?.total_tokens ?? 0
      const { message, finish_reason } = reply?.choices?.[0] ?? {}
      if (finish_reason === "length") throw new NoAnswer("its reply ran out of room") // half a sentence is no reply
      const call = message?.tool_calls?.[0] // one a turn: these models do not make several at once
      return { text: message?.content?.trim() ?? "", call: call?.function?.name ? { id: call.id, name: call.function.name, args: call.function.arguments } : undefined }
    }
  }

  return { used, ask }
}
