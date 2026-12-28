import { KAFKA_PROFILE, NODE_BY_ID, NODES } from "@/content/corpus"
import { certifications, contact, experience, hero, links, more, projects, research, skills, type Diagram, type DiagramNode, type Project } from "@/content/site"
import type { GraphNode, LinkItem } from "@/content/types"
import { SPECIALISTS, type SpecialistId } from "./contract"

// What the crew may know: every record it can open, who holds each one, and a search over them. They are
// built once, from content/corpus.ts and content/site.ts. Where the two differ the page (site.ts) is right,
// because the visitor can see it; the corpus fills in what the page leaves out. No fact is written here.

export type CrewRecord = {
  id: string
  label: string
  kind: "project" | "experience" | "research" | "award" | "certificate" | "skills" | "education" | "contact" | "kafka"
  /** who may open it */
  holders: SpecialistId[]
  /** it in one line: what a search shows, and what is said of it when no model can be reached */
  summary: string
  /** what an agent reads */
  text: string
  /** how a project drawn on the page runs: its parts in the order the work flows, then the wires between them */
  architecture?: string
}

/** Who holds what, beside the kinds below. A record can have several holders. */
const HOLDS: Record<SpecialistId, string[]> = {
  backend: [
    "freight", "topology", "marketplace", "cron-scheduler", "kafka", "bajaj-payments-kafka", "bajaj-observerx",
    "skills-languages", "skills-backend", "skills-streaming", "skills-cloud",
  ],
  agents: [
    "legalrag", "dao", "delaylens", "agcv", "topology", "agentlatch", "treadops", "gurukulx", "data-analyst-agent", "basic-mcp-servers", "bluebox",
    "sql-assistant", "healthquery", "arogyamitra", "dashing-vision", "clinical-ai", "bajaj-ai-cortex", "bajaj-observerx", "site-crew",
    "certifications", "skills-ai",
  ],
  data: ["delaylens", "dashboard", "bluebox", "sql-assistant", "data-analyst-agent", "cdac-intern", "scaai-intern", "skills-data", "skills-languages"],
  research: ["agcv", "paper-agcv", "patent-legal", "patent-query", "scaai-intern", "treadops", "bharatshot", "posturesync", "healthquery", "warehouse-twin"],
  career: [],
}
const CAREER_KINDS: CrewRecord["kind"][] = ["experience", "education", "award", "certificate", "contact", "skills"]
/** Who gets a project added to the corpus and not yet to HOLDS, by its domains: nothing may be out of reach. */
const BY_DOMAIN: Record<string, SpecialistId> = { backend: "backend", cloud: "backend", frontend: "backend", nlp: "agents", ai: "agents", data: "data" }

/**
 * What to leave out of the corpus's words: the sentences, tools and links that say again what the page has
 * said, or that the page tells otherwise.
 */
const LEFT_OUT: Record<string, RegExp> = {
  freight: /50,000\+|JWT-secured/,
  // the page draws LegalRAG on Qdrant, not on a graph, and its patent is published, not filed
  legalrag: /Neo4j|Patent filed/,
  dao: /^Automated/,
  delaylens: /^Raw CSVs|9 tools/,
  // the repository it links to is not there (404 on 25 Dec 2026)
  marketplace: /^Secure|^Domain-driven|arav7781\/backend/,
  // the page gives that repository to another project, the Data analyst agent
  "sql-assistant": /DataAnalystAgent/,
  "bajaj-ai-cortex": /^Building/,
  "bajaj-payments-kafka": /^Payment and claims/,
  "scaai-intern": /^Built SQL|^Reduced/,
  "cdac-intern": /^Delivered/,
  "patent-legal": /^Officially/,
  "award-patil": /^Won/,
  "award-path": /^Won/,
  // the page has moved on to 340+ problems
  "leetcode-solutions": /332/,
}

/** What to put right in them: he left Bajaj in November 2026, and of one sentence the page has said all but the end. */
const PUT_RIGHT: [string | RegExp, string][] = [
  ["designs and runs", "designed and ran"],
  ["Also works on", "Also worked on"],
  [/^Architected a journey-isolated.*?(polyglot [^)]*)\).* and (a WebGL [^.]*)/, "It has $1, and $2"],
]
const putRight = (text: string) => PUT_RIGHT.reduce((t, [from, to]) => t.replace(from, to), text)

const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).filter(Boolean)
const lines = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join("\n")
/** "2024 - 2025" as the page writes it. */
const dates = (period = "") => period.replace(" - ", " – ")
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-")

/** What the corpus says of a record, less what is left out. */
function corpus(id: string) {
  const node = NODE_BY_ID[id] as GraphNode | undefined
  const keep = (s: string) => !LEFT_OUT[id]?.test(s)
  return {
    node,
    said: sentences(`${node?.desc ?? ""} ${node?.meta?.impact ?? ""}`.trim()).filter(keep).map(putRight).join(" "),
    stack: (node?.meta?.stack ?? []).filter(keep),
    links: (node?.links ?? []).filter((l) => keep(l.href) && l.href !== links.github), // his profile is not a project's code
  }
}

/** The stack line, and a second one for the tools only the corpus names. */
function builtWith(stack: string[], alsoIn: string[] = [], text = "") {
  const known = new Set(terms(`${stack.join(" ")} ${text}`))
  const also = alsoIn.filter((s) => terms(s).some((t) => !known.has(t)))
  if (!stack.length) return also.length ? `Built with: ${also.join(", ")}.` : ""
  return lines(`Built with: ${stack.join(", ")}.`, also.length > 0 && `Also used: ${also.join(", ")}.`)
}
const linkLine = (to: LinkItem[]) => (to.length ? `Links: ${to.map((l) => `${l.label} ${l.href}`).join(", ")}` : "")

/**
 * A drawing's parts in the order the work flows through them: before a part comes everything that feeds it (loops
 * aside). The work starts at a source, so a store that nothing in the drawing fills comes where it is first used.
 */
function flowOrder({ nodes, edges }: Diagram): DiagramNode[] {
  const order: DiagramNode[] = []
  const seen = new Set<DiagramNode>()
  const add = (part: DiagramNode) => {
    if (seen.has(part)) return
    seen.add(part)
    nodes.filter((n) => edges.some((e) => !e.loop && e.from === n.id && e.to === part.id)).forEach(add)
    order.push(part)
  }
  nodes.filter((n) => n.kind === "source" || edges.some((e) => e.to === n.id)).forEach(add)
  nodes.forEach(add)
  return order
}
function architecture(diagram: Diagram) {
  const name = (id: string) => diagram.nodes.find((n) => n.id === id)?.label ?? id
  return lines(
    diagram.title,
    "Parts, in the order the work flows:",
    ...flowOrder(diagram).map((n) => `${n.label}${n.sub ? ` (${n.sub})` : ""}: ${n.note}`),
    `Wires: ${diagram.edges.map((e) => `${name(e.from)} -> ${name(e.to)}`).join(", ")}`,
  )
}

type Draft = Omit<CrewRecord, "holders">

const drawnProject = (p: Project): Draft => {
  const c = corpus(p.id)
  const text = lines(
    `${p.name}, a project, ${p.period}. ${p.kind}.`,
    p.tagline,
    p.summary,
    c.said,
    `Figures: ${p.stats.map((s) => `${s.value} ${s.label}`).join("; ")}.`,
  )
  return {
    id: p.id,
    label: p.name,
    kind: "project",
    summary: p.tagline,
    text: lines(text, builtWith(p.stack, c.stack, text), linkLine(p.links)),
    architecture: architecture(p.diagram),
  }
}

/** The corpus's other projects. The page may still say something of one, among the "more" or as part of an internship. */
const otherProject = (node: GraphNode): Draft => {
  const c = corpus(node.id)
  const inMore = more.items.find((m) => m.name === node.label)
  const at = experience.items.find((e) => e.parts.some((p) => p.name === node.label))
  const onPage = inMore?.text ?? at?.parts.find((p) => p.name === node.label)?.text
  // the Kafka profile knows of the marketplace's payment providers, which its own entry does not
  const points = KAFKA_PROFILE.projects.find((p) => p.id === node.id)?.points.filter((s) => !LEFT_OUT[node.id]?.test(s))
  const text = lines(
    `${node.label}, a project${node.meta?.period ? `, ${dates(node.meta.period)}` : ""}. ${node.summary ?? ""}`,
    onPage && `${onPage}${at ? ` Built as ${at.role} at ${at.org}.` : ""}`,
    [c.said, ...(points ?? [])].join(" ").trim(),
  )
  return {
    id: node.id,
    label: node.label,
    kind: "project",
    summary: onPage ?? node.summary ?? "",
    text: lines(text, builtWith([], c.stack), linkLine(inMore?.links ?? c.links)),
  }
}

const morePojects = more.items
  .filter((m) => !NODES.some((n) => n.type === "project" && n.label === m.name))
  .map((m): Draft => ({ id: slug(m.name), label: m.name, kind: "project", summary: m.text, text: lines(`${m.name}, a project.`, m.text, linkLine(m.links)) }))

/** An internship: the page's words on one part of it, then what the corpus adds. */
const job = (id: string, org: string, partName = "", label?: string): Draft => {
  const c = corpus(id)
  const at = experience.items.find((e) => e.org.includes(org))
  const part = at?.parts.find((p) => p.name.includes(partName))
  const when = at ? `${at.role} at ${at.org}, ${at.period}.` : `${c.node?.meta?.role} at ${c.node?.meta?.org}, ${dates(c.node?.meta?.period)}.`
  const text = lines(
    `${when}${at?.lead ? ` ${at.lead}` : ""}`,
    part && `${part.name ? `${part.name}: ` : ""}${part.text}`,
    c.said,
  )
  return {
    id,
    label: label ?? c.node?.short ?? c.node?.label ?? id,
    kind: "experience",
    summary: `${when} ${part ? sentences(part.text)[0] : (c.node?.summary ?? "")}`,
    text: lines(text, builtWith(part?.stack ?? [], c.stack, text)),
  }
}

const paper = (): Draft => {
  const [journal, publisher, year] = research.paper.venue.split(" · ")
  const [name, about] = research.paper.title.split(": ")
  const agcv = projects.find((p) => p.id === "agcv")
  return {
    id: "paper-agcv",
    label: `${name} paper in ${journal}`,
    kind: "research",
    summary: `${about.charAt(0).toUpperCase()}${about.slice(1)}. Published in ${journal} (${publisher}), ${year}.`,
    text: lines(
      `Research paper: "${research.paper.title}". Published in ${journal} (${publisher}) in ${year}.`,
      agcv && `${agcv.stats.map((s) => `${s.value} ${s.label}`).join("; ")}.`,
      linkLine([{ label: "Paper", href: research.paper.href }]),
    ),
  }
}

const achievement = (node: GraphNode): Draft | null => {
  const c = corpus(node.id)
  const { period, org = "" } = node.meta ?? {}
  if (node.id === "paper-agcv") return paper()
  if (node.id.startsWith("patent")) {
    // the page counts his published patents and names each: one it does not name is not claimed here either
    const title = research.patents.find((t) => terms(node.desc ?? "").join(" ").includes(terms(t.replace(/^A /, "")).join(" ")))
    if (!title) return null
    return {
      id: node.id,
      label: node.label.replace("Patent Published:", "Patent:"),
      kind: "research",
      summary: `Published Indian patent: "${title}".`,
      text: lines(`Published patent, ${org}, ${dates(period)}: "${title}".`, c.said.replace(/ for '[^']+'/, "")),
    }
  }
  if (node.id.startsWith("edu")) {
    const at = experience.items.find((e) => e.org.includes("Institute of Technology"))
    const text = lines(at && `${at.role} at ${at.org} (${org}), ${at.period}.`, c.said, node.summary)
    return { id: node.id, label: node.label, kind: "education", summary: `${contact.education}.`, text }
  }
  if (node.id.startsWith("cert")) return null // they are one record, below, or an answer about them would leave most of them out
  // the awards of the page: the hackathons, and LeetCode
  const award = research.awards.find((a) => a.title.includes(org))
  const label = LEFT_OUT[node.id]?.test(node.label) ? (award?.title ?? node.label) : node.label
  return {
    id: node.id,
    label,
    kind: "award",
    summary: award?.text ?? node.summary ?? "",
    text: lines(
      `${award?.title ?? node.label}${/\d/.test(period ?? "") ? `, ${period}` : ""}. ${award?.text ?? ""}`,
      c.said,
      !LEFT_OUT[node.id]?.test(node.summary ?? "") && node.summary,
    ),
  }
}

// the rest of the profile's summary lists the patterns, which are given in full below
const kafkaWork = putRight(sentences(KAFKA_PROFILE.summary)[0])
const kafka: Draft = {
  id: "kafka",
  label: "Kafka and event streaming",
  kind: "kafka",
  summary: kafkaWork,
  text: lines(
    kafkaWork,
    "Patterns he applies:",
    ...KAFKA_PROFILE.patterns.map((p) => `${p.title}: ${p.detail}`),
    `Tooling: ${KAFKA_PROFILE.tooling.join(", ")}.`,
  ),
}

/** All his certificates, by group, as the page has them. (Not their addresses: the window shows each with a button to it.) */
const certificates = (): Draft => {
  const all = certifications.groups.flatMap((g) => g.items)
  return {
    id: "certifications",
    label: "Certifications",
    kind: "certificate",
    summary: `${all.length} certifications, among them ${certifications.groups.map((g) => `${g.items[0].name} by ${g.items[0].by}`).join(", ")}.`,
    text: lines(
      `He has ${all.length} certifications, from ${new Set(all.map((c) => c.issuer)).size} issuers:`,
      ...certifications.groups.map(
        (g) => `${g.name}: ${g.items.map((c) => `${c.name}, by ${c.by}, ${c.issued}${c.expires ? ` (valid until ${c.expires})` : ""}`).join("; ")}.`,
      ),
    ),
  }
}

/** The skills by group, as the page has them, with what the corpus says of each; then the corpus's others. */
function skillGroups(): Draft[] {
  const nodes = NODES.filter((n) => n.type === "skill")
  const squash = (s: string) => s.toLowerCase().replace(/\band\b|[^a-z0-9]/g, "")
  const within = (item: string, n: GraphNode) => squash(item) === squash(n.label) || terms(item).every((t) => terms(n.label).includes(t))
  const others = nodes.filter((n) => !skills.groups.some((g) => g.items.some((item) => within(item, n))))
  const group = (name: string, items: string[], about: GraphNode[]): Draft => ({
    id: `skills-${slug(name)}`,
    label: `Skills: ${name}`,
    kind: "skills",
    summary: `${items.join(", ")}.`,
    text: lines(`Skills (${name}): ${items.join(", ")}.`, ...about.filter((n) => n.desc).map((n) => `${n.label}: ${n.desc}`)),
  })
  return [
    ...skills.groups.map((g) => group(g.name, g.items, nodes.filter((n) => g.items.some((item) => within(item, n))))),
    group("Other", others.map((n) => n.label), others),
  ]
}

const profile = (): Draft => {
  const who = `${hero.eyebrow.replace(" · ", ", ")}.` // "Backend and AI engineer, Pune, India."
  const email = links.email.replace("mailto:", "")
  const fastest = contact.text.replace(/\bme\b/, "him")
  const resume = `Résumé: ${links.resume} on this site.`
  return {
    id: "contact",
    label: "Profile and contact",
    kind: "contact",
    summary: `${who} ${fastest.replace(/\.$/, "")}: ${email}. ${resume} GitHub: ${links.github}, LinkedIn: ${links.linkedin}`,
    text: lines(
      `Arav Saxena. ${who}`,
      NODE_BY_ID.arav?.desc,
      `Email: ${email}. ${fastest}`,
      resume,
      `Links: GitHub ${links.github}, LinkedIn ${links.linkedin}, LeetCode ${links.leetcode}`,
    ),
  }
}

const words = (text: string) =>
  text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bc-dac\b/g, "cdac").replace(/\bb\.\s?tech\b/g, "btech").match(/[a-z0-9]+/g) ?? []

/** A rough stem, so that "patents" meets "patent", "losing" meets "lose" and "caching" meets "cache". */
function stem(word: string): string {
  if (word.length < 4) return word
  const one = word.replace(/ie[sd]$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/([^su])s$/, "$1").replace("judgement", "judgment")
  const root = one.replace(/^(.*[aeiouy].*)(?:ing|ed)$/, (whole, r) => (r.length > 2 ? r : whole))
  return root.replace(/([^aeiouls])\1$/, "$1").replace(/e$/, "")
}
function terms(text: string): string[] {
  return words(text).map(stem)
}

const drafts: Draft[] = [
  ...projects.map(drawnProject),
  ...NODES.filter((n) => n.type === "project" && !projects.some((p) => p.id === n.id)).map(otherProject),
  ...morePojects,
  job("bajaj-ai-cortex", "Bajaj", "AI Cortex"),
  job("bajaj-payments-kafka", "Bajaj", "Payments"),
  job("bajaj-observerx", "Bajaj", "ObserveRx", "Bajaj · ObserveRx"),
  job("scaai-intern", "Applied AI"),
  job("cdac-intern", "C-DAC"),
  ...NODES.filter((n) => n.type === "achievement").flatMap((n) => achievement(n) ?? []),
  certificates(),
  kafka,
  ...skillGroups(),
  profile(),
]

function holdersOf(d: Draft): SpecialistId[] {
  const named = SPECIALISTS.filter((s) => HOLDS[s].includes(d.id) || (s === "career" && CAREER_KINDS.includes(d.kind)))
  return named.length ? named : [...new Set((NODE_BY_ID[d.id]?.domains ?? ["ai"]).map((x) => BY_DOMAIN[x]))]
}

export const RECORDS: CrewRecord[] = drafts.map((d) => ({ ...d, holders: holdersOf(d) }))
export const recordById = new Map(RECORDS.map((r) => [r.id, r]))
/** What his projects, his jobs and those he worked for are called, each on its own ("Bajaj", "AI Cortex"). */
export const NAMES = [
  ...RECORDS.filter((r) => r.kind === "project" || r.kind === "experience").flatMap((r) => r.label.split(/ [·@] /)),
  ...experience.items.map((e) => e.org),
]

// ---------- search ----------

const STOP = new Set(
  ("a about all also am an and any architecture architectures are arav as at based be been build built but by can could describe diagram diagrams did do does done each else expect expected find for from " +
    "get give had has have he her him his how i if in into is it its just know like made make many me more most much my not number of on one open or " +
    "other our out s saxena show so some something tell than that the their them then there these they thing things this those to too up us use used " +
    "uses using very was we were what when where which who whom whose why will with work worked working works would you your").split(" "),
)
/** What a visitor may call a thing, and the words the records have for it. These count for less than the visitor's own words. */
const ALSO: [RegExp, string][] = [
  [/\bllms?\b/, "language model"],
  [/\blanguage models?\b/, "llm"],
  [/\b(?:nlp|natural language)\b/, "language model llm rag"],
  [/\bk8s\b/, "kubernetes"],
  [/\bevent[- ](?:stream|driven)/, "kafka"],
  [/\bmcp\b/, "model context protocol"],
  [/\bmodel context protocol\b/, "mcp"],
  [/\binternships?\b/, "intern experience"],
  // where he has worked, or what on; but "has he worked with Hadoop?" asks about Hadoop
  [/\b(?:jobs?|employ\w*|compan(?:y|ies)|career|work(?:ed|s|ing)? (?:at|for|as))\b|\bwhere\b.*\bwork|^what (?:has|did|does|is) \w+ work(?:ed|ing)? on\b/, "experience intern"],
  [/\b(?:stud(?:y|ies|ied|ying)|degree|b\.?\s?tech|universit(?:y|ies)|college|school|graduat\w+)\b/, "education"],
  [/\b(?:hir(?:e|ing)|recruit\w*|open to|availab\w+|reach|phone|e-?mail|in touch|r[ée]sum[ée]|cv|linkedin|github|location|relocat\w+|city)\b/, "contact"],
  [/\bwhere\b.*\b(?:he|arav)\b.*\b(?:based|located|lives?|living|from)\b/, "contact"],
  [/\bdatabases?\b/, "data postgresql mongodb redis"],
  [/\b(?:publi(?:shed|cations?)|journals?|articles?)\b/, "paper research"],
  [/\b(?:priz\w+|won|wins?|competitions?|podiums?)\b/, "award hackathon"],
  [/\b(?:certifi\w+|courses?)\b/, "certificate"],
  [/\b(?:(?:cyber)?security|secured?|governance|governed|identit(?:y|ies)|guardrails?|permissions?|access control|least privilege|audit\w*)\b/, "credential gate governed identity"],
  [/\b(?:medical|medicine|health(?:care)?|clinic(?:al|s)?|doctors?|patients?)\b/, "medical health healthcare clinical clinics patient"],
  [/\bbuil[dt]\b|\b(?:architectures?|diagrams?)\b/, "project"],
  [/\b(?:programming languages?|tech stack|technolog(?:y|ies)|good at|strengths?)\b/, "skills"],
  [/\bwho(?:'s| is)\b|\babout (?:arav|him)\b|\b(?:introduce|overview|background)\b/, "profile experience"],
]

const INDEX = RECORDS.map((record) => {
  const name = record.label.replace(/([a-z])([A-Z])/g, "$1 $2") // LegalRAG is also "legal rag"
  const count = new Map<string, number>()
  const add = (text: string, weight: number) => terms(text).forEach((t) => count.set(t, (count.get(t) ?? 0) + weight))
  add(record.text, 1)
  add(record.text.match(/^Built with: .*$/m)?.[0] ?? "", 1) // the stack counts twice
  add(record.architecture ?? "", 0.5)
  return { record, name: new Set(terms(`${record.label} ${name}`)), kind: stem(record.kind), count, length: terms(record.text).length }
})
const AVERAGE = INDEX.reduce((n, d) => n + d.length, 0) / INDEX.length
const rarity = (term: string) => {
  const n = INDEX.filter((d) => d.count.has(term) || d.name.has(term) || d.kind === term).length
  return Math.log(1 + (INDEX.length - n + 0.5) / (n + 0.5))
}

/** What names a thing without being a piece of his work with it counts for less. */
const LISTED: Partial<Record<CrewRecord["kind"], number>> = { skills: 0.75, award: 0.75, certificate: 0.4 }

/**
 * The records that answer a query, best first: BM25, with a hit in a record's name or kind worth more than any
 * number in its text, and a record that has all of what was asked for before one that has a part of it. What he
 * has built comes before the skills, certificates and awards that name the same thing.
 */
export function searchRecords(query: string, { holder, limit = 4 }: { holder?: SpecialistId; limit?: number } = {}): CrewRecord[] {
  const asked = new Map<string, number>()
  const typed = query.toLowerCase().replace(/\bfinserv health\b/g, "finserv") // a company's name, and nothing medical
  // "experience with Kafka" asks about Kafka and not about his jobs, and a "tech stack" is not "full-stack"
  const about = typed.replace(/\bexperience\b(?=[^.?!]*\b(?:with|in|of|using)\s+[a-z])|\btech stack\b/g, " ")
  for (const w of words(about)) if (!STOP.has(w)) asked.set(stem(w), 1)
  for (const [said, meant] of ALSO) if (said.test(typed)) for (const t of terms(meant)) if (!asked.has(t)) asked.set(t, 0.6)
  const weighed = [...asked].map(([term, weight]) => ({ term, weight: weight * rarity(term) }))
  const all = weighed.reduce((n, w) => n + w.weight, 0)
  const found = INDEX.filter((d) => !holder || d.record.holders.includes(holder))
    .map((d) => {
      const long = 0.5 + (0.5 * d.length) / AVERAGE
      let score = 0
      let has = 0
      for (const { term, weight } of weighed) {
        // asked for by kind ("projects"), they are all as good, and stay in the order of the page
        const n = d.kind === term ? 0 : (d.count.get(term) ?? 0)
        const worth = (n * 2.2) / (n + 1.2 * long) + (d.name.has(term) ? 2 : 0) + (d.kind === term ? 2 : 0)
        score += weight * worth
        if (worth) has += weight
      }
      return { record: d.record, score: score * (0.4 + (0.6 * has) / all) * (LISTED[d.record.kind] ?? 1) }
    })
    .sort((a, b) => b.score - a.score)
  // a record that shares only a passing word with the query is not an answer to it
  return found.filter((f) => f.score > 0 && f.score >= found[0].score * 0.35).slice(0, limit).map((f) => f.record)
}
