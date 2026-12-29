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
/**
 * How it writes a sound that is no word: a cough is "Thank you.", a throat that is cleared is "R", a phone is "Beep.". It
 * is as sure of these as it is of anything else, so they are marked, and the call goes by what else there is (turn.ts).
 */
const SOUND =
  /^(?:thank you(?: (?:so|very) much)?|thanks|(?:i m )?sorry|excuse me|you|so|the|the end|(?:(?:[a-z]|be+p|ding|dong|ring|bang|boom|pop|click|knock|buzz|wo+f|meow|ha|la|na|u+gh|a+rgh|achoo|ahem|sh+|phew|cough(?:s|ing)?|sighs?|laughs|laughter|music|applause|silence)(?: (?=.)|$))+)$/

export type Words = {
  text: string
  /** It could just as well have been a cough. */
  doubt?: true
}

/** The words, or none when nobody seems to have said any. */
export function wordsIn(heard: { text: string; segments?: Segment[] }): Words {
  const text = said(heard)
  return SOUND.test(flat(text)) ? { text, doubt: true } : { text }
}

function said({ text, segments }: { text: string; segments?: Segment[] }): string {
  const left = segments?.length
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
  const words = flat(left)
  if (MADE_UP.test(words)) return ""
  // (four words or more that stand in the hint just so are the hint)
  if (words.split(" ").length >= 4 && flat(HINT).includes(words)) return ""
  return left.replace(/\s+/g, " ").trim()
}
