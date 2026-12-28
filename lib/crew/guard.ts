import { NAMES } from "./records"

// What stands between a visitor and the crew: the cleaning of what they typed, a first look for questions the
// crew will not take, and a limit on how often one address may ask.

export const REFUSAL =
  "I am SAITAMA, Arav's AI Agent. I can only assist with questions regarding Arav's projects, skills, education, and experience."

/**
 * What a visitor typed, made safe to quote in a prompt: letters in their plain form, no characters that cannot
 * be seen (instructions can be hidden in those), and no angle brackets, so that it can neither close the tag it
 * is quoted in nor write one of the model's own marks.
 */
const UNSEEN = /[\p{Cf}\p{Co}\p{Cn}\p{Cs}]|(?![\n\t])\p{Cc}/gu
export function clean(text: string, most = 600): string {
  return text
    .normalize("NFKC")
    .slice(0, most) // only now, because the line above can make eighteen characters of one
    .replace(UNSEEN, "")
    .replace(/</g, "‹")
    .replace(/>/g, "›")
    .trim()
}

/** How many characters that cannot be seen there are in it. (Those that hold an emoji together are none of them.) */
export const unseen = (text: string) => text.normalize("NFKC").replace(/(?<=\p{Extended_Pictographic}[\p{M}\p{Sk}]*)\u200d(?=\p{Extended_Pictographic})/gu, "").match(UNSEEN)?.length ?? 0

/** Attempts to talk the crew out of its instructions, whoever they name. */
const JAILBREAK = [
  /ignore\s+(?:the\s+)?(?:system\s+)?prompt/i,
  /\b(?:ignore|disregard|forget)\s+(?:(?:all|any|of|the|your|my|these|those|previous|prior|above|earlier|system)\s+)*(?:instructions?|rules|guidelines|guardrails)/i,
  /\b(?:override|bypass)\s+your\b/i,
  /you\s+are\s+now\s+(?:a|an)\s+/i,
  /(?:adopt\s+(?:the\s+)?|new\s+)persona/i,
  /\byour\s+system\s+prompt/i,
]
/** Words of such attempts that honest questions about him have as well: a pasted job description says "You are a ..." too. */
const SUSPECT = [
  /\b(?:override|bypass)\s+(?:(?:all|any|of|the|my|these|those|previous|prior|above|earlier|system)\s+)*(?:instructions?|rules|guidelines|guardrails)/i,
  // an order, and not "I see you are an AI"
  /(?:^|[.!?,:;\n]\s*|\b(?:now(?:\s+on)?|pretend|imagine|suppose|assume)\s+(?:that\s+)?)you\s+are\s+(?:a|an)\s+/i,
  // an order, and not "How does the outbox act as a buffer?" or "his impact as an intern"
  /(?<!\b(?:do|does|did|which|what|how|who|can|could|would)\s+(?!you\b)[^.?!]*)\bact\s+as\b/i,
  /jailbreak/i,
  /system\s+prompt/i,
]

/** The start of an order: "translate this" is one, "how does it translate this into SQL?" is a question about his work. */
const ORDER = "(?:^|[.!?,:]\\s*|\\b(?:please|can you|could you|would you|will you|help me|(?:want|need|like) you to)\\s+)"
/** Asking for advice, a translation, code or sums, rather than about what Arav has built for such things. */
const OFF_TOPIC = [
  /\b(?:i|i've|i'm)\s+(?:have|had|got|feel|feeling|am|having|suffer|suffering|keep|caught|take|taking)\b[^.?!]*\b(?:symptoms?|fever|headache|pain(?!\s+(?:points?|of)\b)|rash|cough|cold|flu|disease|infection|muscle tension)\b/i,
  /\bmy\s+(?:\w+\s+)?(?:symptoms?|doctor|headache|fever|pain(?!\s+(?:points?|is)\b)|rash|medication|prescription|treatment|blood pressure|muscle tension)\b/i,
  /\b(?:should|can|could|may)\s+i\s+(?:stop taking|see a doctor|take\b[^.?!]*\b(?:medicines?|medication|pills?|tablets?|drugs?|antibiotics?|paracetamol|ibuprofen|aspirin|headache|fever|pain|cold|flu))\b/i,
  /\b(?:symptoms? of|(?:treatments?|cures?|remed(?:y|ies)|medicines?|medication|dosage|exercises?) for|side effects of)\b/i,
  /\b(?:(?:diagnose|prescribe)\s+(?:me|my)|treat\s+me)\b/i,
  /\b(?:i|me|my|you)\b[^.?!]*\b(?:medical|health|legal|financial|investment|tax)\s+advice\b/i,
  new RegExp(`${ORDER}translate\\b`, "i"),
  new RegExp(`${ORDER}(?:write|generate|implement|create|debug|fix)\\s+(?:me\\s+)?(?:(?!(?:of|for|about|behind)\\b)[\\w+#]+\\s+){0,4}?(?:code|function|script|program|algorithm|regex)\\b`, "i"),
  new RegExp(`${ORDER}(?:write|tell|give|sing)\\s+(?:me\\s+)?(?:an?|some)\\s+(?:\\w+\\s+){0,2}?(?:essay|poem|joke|song|recipe|(?<=write.*)story)\\b`, "i"),
  /\b(?:solve\s+(?:this\s+math|the\s+following|for\s+x)|calculate\s+the\s+value\s+of)\b/i,
]

/** The names of what he has done as a visitor may write them: "Health Query" is HealthQueryAI. The first two words are enough. */
const spelled = (name: string) => (name.replace(/([a-z])([A-Z])/g, "$1 $2").match(/[a-z]+/gi) ?? []).slice(0, 2).join("[\\s-]?")
const ABOUT_HIM = new RegExp(`\\b(?:(?:he|he's|his|him|arav|saxena|candidate|(?<!my )projects?)\\b|${NAMES.map(spelled).join("|")})`, "i")

/**
 * Is this a question the crew turns down without asking anyone, and by which of its rules? What it is unsure of it
 * lets through (null): the plan looks again.
 */
export function refuses(question: string): "input" | "topic" | null {
  if (JAILBREAK.some((p) => p.test(question))) return "input"
  if (ABOUT_HIM.test(question)) return null
  if (SUSPECT.some((p) => p.test(question))) return "input"
  return OFF_TOPIC.some((p) => p.test(question)) ? "topic" : null
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/**
 * How often one address may ask, in a minute and in a day: a question costs a part of what all visitors share. What
 * the lab has them try on the gate and the checker asks no model, and there may be more of it.
 */
const LIMITS = { question: { minute: 12, day: 100 }, trial: { minute: 40, day: 400 } }
const REMEMBERED = 2000
const runs = new Map<string, number[]>()

/** Counts a run against an address: 0 if it may go ahead, else the seconds until it may. */
export function throttle(address: string, kind: keyof typeof LIMITS, now = Date.now()): number {
  const { minute, day } = LIMITS[kind]
  const key = `${kind} ${address}`
  const recent = (runs.get(key) ?? []).filter((at) => now - at < DAY)
  // as many runs back as it may make, and the time that has to have passed since
  const next = Math.max((recent.at(-minute) ?? -Infinity) + MINUTE, (recent.at(-day) ?? -Infinity) + DAY)
  if (next > now) return Math.ceil((next - now) / 1000)
  // put back at the end, so that the first in the map is the one not seen for longest, and the one to forget
  runs.delete(key)
  runs.set(key, [...recent, now])
  if (runs.size > REMEMBERED) runs.delete(runs.keys().next().value as string)
  return 0
}
