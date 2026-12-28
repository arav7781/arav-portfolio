import { more, projects } from "@/content/site"
import { flowOrder } from "@/components/site/iso-diagram"
import { placeAsked } from "./asked"
import { barred, type Run } from "./run"

// The places on the page that SAITAMA can take the reader to, and what it says there.

/** A project's drawing (its tab in Work), or a section. */
export type Stop = { id: string; label: string; tab?: string; section?: string; say: string }

const PROJECTS: Stop[] = projects.map((p) => ({
  id: p.id,
  label: p.name,
  tab: p.id,
  say: `This is **${p.name}**. ${p.tagline} Let me walk you through how it runs.`,
}))
const SECTIONS: Stop[] = [
  { id: "experience", label: "his experience", section: "#experience", say: "Here's his **experience**, starting with his internship at **Bajaj Finserv Health**." },
  { id: "research", label: "research and awards", section: "#research", say: "And here are his **patents, paper and awards**." },
  { id: "certifications", label: "his certifications", section: "#certifications", say: "These are his **certifications**, with who issued each of them, and when." },
  { id: "skills", label: "his skills", section: "#skills", say: "These are his **skills**, grouped by what they are for." },
  { id: "more", label: "more projects", section: "#more", say: "A few **more of his projects**, each with a link to its code." },
  { id: "contact", label: "how to reach him", section: "#contact", say: "This is **how to reach him**: email, his résumé, GitHub and LinkedIn." },
]
const STOPS = [...PROJECTS, ...SECTIONS]
export const stopById = (id: string) => STOPS.find((s) => s.id === id)

/** The tour of the page, in the order the page is read: every drawing, then the sections after them. */
export const TOUR = [...PROJECTS.map((s) => s.id), "experience", "research", "contact"]
/** The first stop of it past the drawings. */
export const PAST_DRAWINGS = PROJECTS.length

/** Where a record that was read is shown on the page, if it is. */
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
const MORE = new Set(more.items.map((m) => slug(m.name)))
export function stopForRecord(r: { id: string; kind: string }): Stop | undefined {
  if (r.id === "kafka") return stopById("freight")
  if (r.kind === "project") return stopById(r.id) ?? (MORE.has(r.id) ? stopById("more") : undefined)
  if (r.kind === "experience" || r.kind === "education") return stopById("experience")
  if (r.kind === "research" || r.kind === "award") return stopById("research")
  if (r.kind === "certificate") return stopById("certifications")
  return stopById(r.kind)
}

/** The place that an answer is most about: what it read counts, what it then named counts more, and a drawing is worth seeing. */
export function stopForAnswer(records: { id: string; label: string; kind: string }[], answer: string): Stop | undefined {
  const said = answer.toLowerCase()
  const scores = new Map<Stop, number>()
  for (const r of records) {
    const stop = stopForRecord(r)
    if (!stop) continue
    const named = said.includes((stop.tab ? stop.label : r.label).toLowerCase())
    scores.set(stop, (scores.get(stop) ?? 0) + 1 + (named ? 3 : 0) + (stop.tab ? 0.5 : 0))
  }
  return [...scores].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Where on the page a run is to be seen: the project that was `picked` under it, or what the question asked for by name, or what the answer is most about. */
export const placeOf = (question: string, run: Run, picked = "") => (barred(run) ? undefined : (stopById(picked || placeAsked(question)) ?? stopForAnswer(run.read, run.answer)))

/**
 * A lesson on a project, the way a teacher takes a class through a diagram on the board: what it is, then
 * each part in the order the work flows through them, in the drawing's own words (each part's note).
 */
export type Beat = { part: string | null; text: string }
export function lessonFor(stop: Stop): Beat[] {
  const p = projects.find((x) => x.id === stop.tab)
  if (!p) return [{ part: null, text: stop.say }]
  const byId = new Map(p.diagram.nodes.map((n) => [n.id, n]))
  const parts = flowOrder(p.diagram).flatMap((id) => {
    const n = byId.get(id)
    return n ? [{ part: id, text: `**${n.label}.** ${n.note}` }] : []
  })
  return [{ part: null, text: stop.say }, ...parts]
}

export const TOUR_ENDS = "That's the tour. Ask my crew anything else, or close me and I'll go back to my walk."
export const ALOUD = "Okay. I'll read my answers out loud."
/** All that it says word for word the same each time, a stop at a time: what tools/voice records. */
export const LINES: string[][] = [...STOPS.map((s) => lessonFor(s).map((b) => b.text)), [TOUR_ENDS], [ALOUD]]
