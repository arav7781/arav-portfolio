import { NAMES } from "@/lib/crew/records"

// What was said, from what the speech model (Whisper) made of it. It writes something down whatever it is given: of a
// noise it makes the end of a video, or the hint that it was given.

/** The names that a visitor may say, for it to know them. It takes some 200 words of hint, and the last ones count most. */
export const HINT = `A visitor asks SAITAMA about Arav Saxena's work: ${[...new Set(NAMES)].join(", ").slice(-560).replace(/^[^,]*, /, "")}, Kafka, LangGraph, RAG, microservices.`

type Segment = { text: string; no_speech_prob?: number; avg_logprob?: number; compression_ratio?: number }

const flat = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")
const MADE_UP = /^(?:(?:thanks|thank you)(?: (?:so|very) much)? for (?:watching|listening|your attention|viewing).*|(?:please )?(?:like and )?subscribe.*|(?:subtitles|captions|transcribed|translated) by .*|see you (?:in the )?next (?:video|time).*|(?:www )?[a-z]+ (?:com|org))$/
/** Said by people too, and by the model when it hears nothing. */
const DOUBTFUL = /^(?:thank you|thanks|you|bye|bye bye|okay|ok|so|yeah|hmm|oh|the|i|music|applause|silence)$/

/** The words, or none when nobody seems to have said any. */
export function wordsIn({ text, segments }: { text: string; segments?: Segment[] }): string {
  const said = segments?.length
    ? segments
        .filter(({ text, no_speech_prob: none = 0, avg_logprob: sure = 0, compression_ratio: again = 1 }) => {
          const words = flat(text)
          if (!words || MADE_UP.test(words)) return false
          if (none > 0.6 && sure < -0.7) return false
          if (again > 2.6) return false // the same words over and over
          return !(DOUBTFUL.test(words) && (none > 0.35 || sure < -1))
        })
        .map((s) => s.text.trim())
        .join(" ")
    : text.trim()
  const words = flat(said)
  if (MADE_UP.test(words)) return ""
  // (four words or more that stand in the hint just so are the hint)
  if (words.split(" ").length >= 4 && flat(HINT).includes(words)) return ""
  return said.replace(/\s+/g, " ").trim()
}
