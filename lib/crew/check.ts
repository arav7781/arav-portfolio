// The checker. No model is asked: every figure in a draft, every name in bold and every link must be found in
// the evidence, which is the records the crew read. A name may also be one the visitor used in the question.

export type Checked = { claims: number; missing: string[] }

/** A figure as it is compared: what it is worth, and what of ("%", "s", "₹" ...; "" for a plain number). */
type Figure = { text: string; value: number; unit: string }

const LINK = /https?:\/\/[^\s)\]>*]+/gi
const BULLET = /^\s*(?:[-*•+]|\d{1,2}[.)])\s+/

/** The text with its dashes and spaces made plain, and without what is no claim: addresses and list markers. */
function plain(text: string): string {
  return text
    .replace(/(\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, "$1,") // 50 000, set with a hard space
    .normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(LINK, " ")
    .split("\n")
    .map((line) => line.replace(BULLET, ""))
    .join("\n")
    .replace(/\b((?:19|20)\d)(\d)-(\d\d)(?![\d-])/g, (_, decade, year, end) => `${decade}${year}-${decade.slice(0, 2)}${end}`) // 2023-27
}

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, m: 1e6, mn: 1e6, million: 1e6, crore: 1e7, b: 1e9, bn: 1e9, billion: 1e9 }
const UNIT = "%|per ?cent|x|×|times|ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|days?|weeks?|months?|years?|st|nd|rd|th|[kmgt]b|inr|rupees?|usd|dollars?"
const NUMBER = `(₹|\\$|€|£|rs\\.?|inr|usd)?\\s?(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(?:\\s?(${Object.keys(SCALE).join("|")})(?![\\p{L}\\p{N}]))?\\+?(?:[\\s-]?(${UNIT})(?![\\p{L}\\p{N}]))?(?![\\p{L}\\p{N}])`
/** In a draft a number inside a word ("S3", "p95") is part of a name. In a record it can be a figure ("Llama3.2-11B"). */
const IN_DRAFT = new RegExp(`(?<![\\p{L}\\p{N}_.,])${NUMBER}`, "giu")
const IN_RECORD = new RegExp(`(?<![\\p{N}_.,])${NUMBER}`, "giu")

function unitOf(currency = "", unit = ""): string {
  const u = (currency || unit).toLowerCase()
  if (/^(?:₹|rs|inr|rupee)/.test(u)) return "₹"
  if (/^(?:\$|usd|dollar)/.test(u)) return "$"
  if (/^(?:st|nd|rd|th)$/.test(u)) return "th"
  if (/^(?:%|per)/.test(u)) return "%"
  if (/^(?:x|×|times)$/.test(u)) return "x"
  if (/^milli/.test(u)) return "ms"
  if (/^(?:s|secs?|seconds?)$/.test(u)) return "s"
  if (/^min/.test(u)) return "min"
  if (/^h/.test(u)) return "h"
  return u.length > 2 ? u.replace(/s$/, "") : u
}

function figuresIn(text: string, pattern: RegExp): Figure[] {
  const flat = plain(text)
  const found = [...flat.matchAll(pattern)].map((m) => ({
    text: m[0].trim(),
    value: Number((Number(m[2].replace(/,/g, "")) * (SCALE[m[3]?.toLowerCase()] ?? 1)).toFixed(6)),
    unit: unitOf(m[1], m[4]),
    from: m.index,
    to: m.index + m[0].length,
  }))
  // in "5 to 8 seconds" the 5 is in seconds too
  return found.map((f, i) => {
    const next = found[i + 1]
    const shared = !f.unit && next?.unit && next.unit !== "th" && /^\s*(?:-|to)\s*$/.test(flat.slice(f.to, next.from))
    return shared ? { ...f, unit: next.unit } : f
  })
}

/** Words that head a line or count things: in bold they name nothing, capital letter or not. */
const COMMON = new Set(
  ("a an and the of for in on at to with by his he it its is are as or from via yes no also one two three four five six seven eight nine ten eleven " +
    "twelve first second third key main core notable current recent result results impact outcome role team scope scale stack tech tools skills " +
    "strengths highlights project projects work experience internship internships research paper papers patent patents published award awards " +
    "certificates education contact email link links code summary overview focus approach architecture pipeline pipelines platform system systems " +
    "services backend frontend data cloud agents production personal performance reliability latency testing monitoring languages frameworks").split(" "),
)
const MONTHS = "january february march april may june july august september october november december".split(" ")

/** A word as names are compared: no case, no accents, no plural, a month by its first three letters. */
function bare(word: string): string {
  const w = word.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  if (MONTHS.includes(w)) return w.slice(0, 3)
  return w.length > 3 ? w.replace(/ies$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/([^su])s$/, "$1") : w
}
const wordsIn = (text: string) => plain(text).replace(/['’]s\b/g, "").match(/[\p{L}\p{N}]+[+#]*/gu) ?? []

/** Every word of a text, and every two or three that stand together, so that "SpringBoot" meets "Spring Boot". */
function known(text: string): Set<string> {
  const all = wordsIn(text)
  return new Set(all.flatMap((_, i) => [1, 2, 3].map((n) => bare(all.slice(i, i + n).join("")))))
}

/** A paragraph's sentences, each of which can be taken out whole. */
const sentences = (line: string) => line.split(/(?<!\b(?:e\.g|i\.e|vs|Dr|etc)\.)(?<=[.!?][)"'*]*)\s+(?=[\p{Lu}\d*"'(₹$])/u)

export function checker(evidence: string, question: string) {
  const figures = figuresIn(evidence, IN_RECORD)
  const names = known(`${evidence}\n${question}\nArav Saxena SAITAMA`)
  const address = (link: string) => link.replace(/[.,;:!?/]+$/, "").toLowerCase()
  const links = new Set((evidence.match(LINK) ?? []).map(address))

  /** How many figures, names and links there are in a draft, and which of them are in no record. */
  function check(draft: string): Checked {
    const claims = new Map<string, { text: string; traced: boolean }>()
    for (const f of figuresIn(draft, IN_DRAFT)) {
      if (!f.unit && Number.isInteger(f.value) && f.value < 13) continue // it may count things itself
      claims.set(`${f.value}${f.unit}`, { text: f.text, traced: figures.some((e) => e.value === f.value && (!f.unit || e.unit === f.unit)) })
    }
    for (const [, phrase] of draft.matchAll(/\*\*([^*\n]+?)\*\*/g)) {
      const name = wordsIn(plain(phrase).replace(IN_DRAFT, " ")).filter((w) => /[\p{Lu}\p{N}]/u.test(w) && !COMMON.has(w.toLowerCase()))
      if (!name.length) continue
      const traced = name.every((w, i) => [w, w + (name[i + 1] ?? ""), (name[i - 1] ?? "") + w].some((x) => names.has(bare(x))))
      claims.set(name.map(bare).join(" "), { text: phrase.replace(/[:.,;]+$/, "").trim(), traced })
    }
    for (const link of draft.match(LINK) ?? []) claims.set(address(link), { text: address(link).replace(/^https?:\/\//, ""), traced: links.has(address(link)) })
    const all = [...claims.values()]
    return { claims: all.length, missing: all.filter((c) => !c.traced).map((c) => c.text) }
  }

  /** The draft without the bullets and sentences that carry something in no record; null when that would leave nothing. */
  function cut(draft: string): string | null {
    const sound = (text: string) => !check(text).missing.length
    const kept = draft.split("\n").flatMap((line) => {
      if (BULLET.test(line)) return sound(line) ? [line] : []
      const said = sentences(line).filter(sound).join(" ")
      return said || !line.trim() ? [said] : []
    })
    const text = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim()
    // an opening line that only announces a list is nothing on its own
    return text.split("\n").some((line) => line.trim() && !/:\**$/.test(line.trim())) ? text : null
  }

  return { check, cut }
}
