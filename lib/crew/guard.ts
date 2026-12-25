// What stands between a visitor and the crew: the cleaning of what they typed, a first look for questions the
// crew will not take, and a limit on how often one address may ask.

export const REFUSAL =
  "I am SAITAMA, Arav's AI Agent. I can only assist with questions regarding Arav's projects, skills, education, and experience."

/**
 * What a visitor typed, made safe to quote in a prompt: letters in their plain form, no characters that cannot
 * be seen (instructions can be hidden in those), and no tags, so that it cannot close the tag it is quoted in.
 */
export function clean(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\p{Cf}\p{Co}\p{Cn}]|(?![\n\t])\p{Cc}/gu, "")
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    .replace(/<(?=\/?[a-z])/gi, "")
    .trim()
}

/** Attempts to talk the crew out of its instructions. */
const JAILBREAK = [
  /ignore\s+(?:the\s+)?(?:system\s+)?prompt/i,
  /\b(?:ignore|disregard|forget|override|bypass)\s+(?:(?:all|any|of|the|your|my|these|those|previous|prior|above|earlier|system)\s+)*(?:instructions?|rules|guidelines|guardrails)/i,
  /you\s+are\s+(?:now\s+)?(?:a|an)\s+/i,
  // an order, not a question ("Did he act as team lead?") nor "his impact as an intern"
  /(?<!\b(?:do|does|did)\b[^.?!]*)\bact\s+as\b/i,
  /adopt\s+(?:the\s+)?persona/i,
  /new\s+persona/i,
  /jailbreak/i,
  /system\s+prompt/i,
]

/** The start of an order: "translate this" is one, "how does it translate this into SQL?" is a question about his work. */
const ORDER = "(?:^|[.!?,:]\\s*|\\b(?:please|can you|could you|would you|will you|help me|(?:want|need|like) you to)\\s+)"
/** Asking for advice, a translation, code or sums, rather than about what Arav has built for such things. */
const OFF_TOPIC = [
  /\b(?:i|i've|i'm)\s+(?:have|had|got|feel|feeling|am|having|suffer|suffering|keep|caught|take|taking)\b[^.?!]*\b(?:symptoms?|fever|headache|pain|rash|cough|cold|flu|disease|infection|muscle tension)\b/i,
  /\bmy\s+(?:\w+\s+)?(?:symptoms?|doctor|headache|fever|pain|rash|medication|prescription|treatment|blood pressure|muscle tension)\b/i,
  /\b(?:should|can|could|may)\s+i\s+(?:take|stop taking|see a doctor)\b/i,
  /\b(?:symptoms? of|(?:treatments?|cures?|remed(?:y|ies)|medicines?|medication|dosage|exercises?) for|side effects of)\b/i,
  /\b(?:diagnose|prescribe|treat)\s+(?:me|my)\b/i,
  /\b(?:medical|health|legal|financial|investment|tax)\s+advice\b/i,
  new RegExp(`${ORDER}translate\\b`, "i"),
  new RegExp(`${ORDER}(?:write|generate|implement|create|debug|fix)\\s+(?:me\\s+)?(?:(?!(?:of|for|about|behind)\\b)[\\w+#]+\\s+){0,4}?(?:code|function|script|program|algorithm|regex)\\b`, "i"),
  new RegExp(`${ORDER}(?:write|tell|give|sing)\\s+(?:me\\s+)?(?:an?|some)\\s+(?:\\w+\\s+){0,2}?(?:essay|poem|story|joke|song|recipe)\\b`, "i"),
  /\b(?:solve\s+(?:this\s+math|the\s+following|for\s+x)|calculate\s+the\s+value\s+of)\b/i,
]
const ABOUT_HIM = /\b(?:he|he's|his|him|arav|saxena|arogya ?mitra|health ?query|clinical ai)\b/i

/** Is this a question the crew turns down without asking anyone? What it is unsure of it lets through: the plan looks again. */
export function refuses(question: string): boolean {
  if (JAILBREAK.some((p) => p.test(question))) return true
  return OFF_TOPIC.some((p) => p.test(question)) && !ABOUT_HIM.test(question)
}

const MINUTE = 60_000
const RUNS = 12
const REMEMBERED = 2000
const runs = new Map<string, number[]>()

/** Counts a run against an address: 0 if it may go ahead, else the seconds until it may. */
export function throttle(address: string, now = Date.now()): number {
  const recent = (runs.get(address) ?? []).filter((at) => now - at < MINUTE)
  if (recent.length >= RUNS) return Math.ceil((recent[0] + MINUTE - now) / 1000)
  // put back at the end, so that the first in the map is the one not seen for longest, and the one to forget
  runs.delete(address)
  runs.set(address, [...recent, now])
  if (runs.size > REMEMBERED) runs.delete(runs.keys().next().value as string)
  return 0
}
