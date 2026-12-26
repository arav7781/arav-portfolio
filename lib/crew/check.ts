// The checker. No model is asked: every figure in a draft, every name in bold and every link must be found in
// the evidence, which is the records the crew read. A name can also be one that the writer was given without a
// record: it is no invention, but it is not traced either, so it is not counted.

export type Checked = { claims: number; missing: string[] }

/** A figure as it is compared: what it is worth, and what of ("%", "s", "₹" ...; "" for a plain number). */
type Figure = { text: string; value: number; unit: string }

/** A link or an e-mail address, with its https:// or without. (Without, it needs a path: "Node.js/Express" is no link.) */
const LINK = /https?:\/\/[^\s)\]>*]+|(?:mailto:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?<![\w.-])(?:[\w-]+\.)+(?:com|org|net|dev|app)\/[^\s)\]>*]+/gi
/** ... as it is compared, and as a visitor would read it. */
const address = (link: string) => link.toLowerCase().replace(/^(?:https?:\/\/|mailto:)?(?:www\.)?/, "").replace(/[.,;:!?/]+$/, "")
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
  ("a an and the of for in on at to with by his he it its is are as or from via yes no not also one two three four five six seven eight nine ten eleven " +
    "twelve first second third key main core notable current currently previously recent result results impact outcome role team scope scale stack tech " +
    "tools skills strengths highlights project projects work works experience internship internships research paper papers patent patents published " +
    "publications award awards achievement achievements hackathons certificates certifications education degree university graduation expected contact " +
    "email link links code summary overview focus approach architecture pipeline pipelines platform system systems services backend frontend " +
    "data cloud agents production personal performance reliability latency testing monitoring languages frameworks framework programming full technology " +
    "technologies engineering machine learning open source feature features purpose problem solution how what why when where does matters process " +
    "workflow method methodology design leadership responsibilities company location status period duration bottom line short " +
    "idempotency idempotent fault tolerance failure recovery exactly least once delivery effect event events ordering order durability consistency " +
    "compensation observability scalability throughput security accuracy cost costs speed efficiency users adoption retrieval indexing ingestion " +
    "storage orchestration deployment infrastructure messaging database databases dead letter queue queues retry retries apache").split(" "),
)
const MONTHS = "january february march april may june july august september october november december".split(" ")

/** A word as names are compared: no case, no accents, no plural, a month by its first three letters, and NextJS as Next.js or Next. */
function bare(word: string): string {
  const w = word.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/(?<=..)js$/, "").replace(/^center$/, "centre")
  if (MONTHS.includes(w)) return w.slice(0, 3)
  return w.length > 3 ? w.replace(/ies$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/([^su])s$/, "$1") : w
}
const wordsIn = (text: string) => plain(text).replace(/['’]s\b/g, "").match(/[\p{L}\p{N}]+[+#]*/gu) ?? []

/** Every word of a text, and every two or three that stand together, so that "SpringBoot" meets "Spring Boot"; of "Llama3.2" also the "Llama". */
function known(text: string): Set<string> {
  const all = wordsIn(text)
  const together = all.flatMap((_, i) => [1, 2, 3].map((n) => all.slice(i, i + n).join("")))
  return new Set([...together, ...all.flatMap((w) => w.match(/^\p{L}{2,}(?=\d)/u) ?? [])].map(bare))
}
const joined = (name: string) => bare(wordsIn(name).join(""))

/** A paragraph's sentences. A new one opens with a capital letter, and not after a shortened word. */
const sentences = (line: string) => line.split(/(?<!\b(?:e\.g|i\.e|vs|etc|Mrs?|Ms|Dr|Prof|St|Inc|Ltd|[BM]\.Tech)\.)(?<=[.!?][)"'*]*)\s+(?=[*"'(]*\p{Lu})/u)
/** Is all that is opened in it closed again: bold, italics and brackets? */
const closed = (text: string) => ["*", "**"].every((mark) => text.split(mark).length % 2) && text.split("(").length === text.split(")").length
/** A bullet or a sentence that opens with a name in bold says itself what it is about. */
const NAMED = /^(?:[-*•+]\s+|\d{1,2}[.)]\s+)?\*\*\p{Lu}/u
/** A line that announces a list, with no list after it. */
const ANNOUNCES_NOTHING = /^.*:\**[ \t]*$(?!\s+(?:[-*•+]|\d{1,2}[.)])\s)/gm

/** Beside the evidence, the names that the writer was given: those in the visitor's question, and the titles of what he has done. */
export function checker(evidence: string, question: string, titles: string[]) {
  const figures = figuresIn(evidence, IN_RECORD)
  const names = known(`${evidence}\nArav Saxena SAITAMA`)
  const asked = known(question)
  const given = new Set(titles.map(joined))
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
      const among = (...sets: Set<string>[]) =>
        name.every((w, i) => [w, w + (name[i + 1] ?? ""), (name[i - 1] ?? "") + w].some((x) => sets.some((s) => s.has(bare(x)))))
      const traced = among(names)
      if (!traced && (given.has(joined(phrase)) || among(names, asked))) continue
      claims.set(name.map(bare).join(" "), { text: phrase.replace(/[:.,;]+$/, "").trim(), traced })
    }
    for (const link of (draft.match(LINK) ?? []).map(address)) claims.set(link, { text: link, traced: links.has(link) })
    const all = [...claims.values()]
    return { claims: all.length, missing: all.filter((c) => !c.traced).map((c) => c.text) }
  }

  /**
   * The draft without the bullets and sentences that carry something in no record, or null when that leaves nothing
   * to say. What comes after one of them may lean on it ("It also ..."), and then it has to go too: what is set under
   * a bullet, and after a sentence all up to the next that opens with a name.
   */
  function cut(draft: string): string | null {
    let stands: RegExp | null = null // what the next one must look like, to stand without the one that went
    const kept = draft.split("\n").flatMap((line) => {
      if (!line.trim()) return [""]
      const parts = BULLET.test(line) ? [line] : sentences(line)
      const left = parts.filter((part) => {
        const sound = !check(part).missing.length
        if (!sound) stands = BULLET.test(line) ? /^\S/ : NAMED
        else if (stands?.test(part)) stands = null
        return sound && !stands
      })
      const text = left.join(" ")
      return text && (left.length === parts.length || closed(text)) ? [text] : []
    })
    const text = kept.join("\n").replace(ANNOUNCES_NOTHING, "").replace(/\n{3,}/g, "\n\n").trim()
    // a "Yes." is worth nothing without what it rested on
    return text && (check(text).claims || !/^(?:yes|no)\b/i.test(text)) ? text : null
  }

  return { check, cut }
}
