import { projects, type Project } from "@/content/site"

// What a question asks for by name.

export const plain = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `
export const says = (text: string, name: string) => plain(text).includes(plain(name))

/** What else a visitor calls a project. */
const CALLED: Record<string, string[]> = { freight: ["freight"], legalrag: ["legal rag"], delaylens: ["delay lens"], topology: ["topology", "cartographer"] }
const namesOf = (p: Project) => [p.name, ...(CALLED[p.id] ?? [])]

export const named = (question: string) => projects.filter((p) => namesOf(p).some((n) => says(question, n)))
export const ASKS_CERTIFICATES = /\bcertif\w*/i

/** Where on the page a question asks to be taken, when it says so itself: to a project, or to the certificates. */
export const placeAsked = (question: string) => named(question)[0]?.id ?? (ASKS_CERTIFICATES.test(question) ? "certifications" : "")
