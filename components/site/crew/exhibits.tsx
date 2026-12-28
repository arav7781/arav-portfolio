"use client"

import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Maximize2, X } from "lucide-react"
import { issuers, projects, type Certification, type IssuerId, type Project } from "@/content/site"
import { ALL as CERTIFICATES, Certificate, CertName } from "../certifications"
import IsoDiagram from "../iso-diagram"
import { IssuerLogo } from "../issuer-logo"
import { barred, type Run } from "./run"

// What there is to see with an answer: the architecture of the projects that it is about, drawn as it is on the page,
// and the certificates, with the logos of whoever issued them. Code picks them, from the question, from what the crew
// read and from what the answer names; no model has a say in it.

const plain = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `
const says = (text: string, name: string) => plain(text).includes(plain(name))

/** What else a visitor calls a project. */
const CALLED: Record<string, string[]> = { freight: ["freight"], legalrag: ["legal rag"], delaylens: ["delay lens"], topology: ["topology", "cartographer"] }
const namesOf = (p: Project) => [p.name, ...(CALLED[p.id] ?? [])]

const named = (question: string) => projects.filter((p) => namesOf(p).some((n) => says(question, n)))
const ASKS_CERTIFICATES = /\bcertif\w*/i

/** Where on the page a question asks to be taken, when it says so itself: to a project, or to the certificates. */
export const placeAsked = (question: string) => named(question)[0]?.id ?? (ASKS_CERTIFICATES.test(question) ? "certifications" : "")

function drawingsFor(question: string, run: Run): Project[] {
  const asked = named(question)
  if (asked.length) return asked
  const told = projects.filter((p) => says(run.answer, p.name))
  // asked for his projects, or for drawings, and not for one of them: all there are, those of the answer first
  if (/\b(?:projects|architectures|diagrams|drawings)\b/i.test(question)) return [...told, ...projects.filter((p) => !told.includes(p))]
  const read = new Set(run.read.map((r) => (r.id === "kafka" ? "freight" : r.id)))
  return told.filter((p) => read.has(p.id))
}

/** What else an issuer goes by. */
const ISSUED_BY: Partial<Record<IssuerId, string[]>> = { anthropic: ["claude"], oracle: ["oci"], stanford: ["stanford"], microsoft: ["linkedin"] }
/** The words that are in the name of one certificate and of no other: "bedrock", "kubernetes", "tensorflow". */
const OWN_WORDS = (() => {
  const of = CERTIFICATES.map((c) => new Set(plain(c.name).split(" ").filter((w) => w.length > 4)))
  return new Map(CERTIFICATES.map((c, i) => [c, [...of[i]].filter((w) => of.every((o, j) => j === i || !o.has(w)))]))
})()

function certificatesFor(question: string, run: Run): Certification[] {
  // asked for in so many words they are shown, whatever the crew then read
  if (!ASKS_CERTIFICATES.test(question) && !run.read.some((r) => r.kind === "certificate")) return []
  const about = /\b(?:certif\w*|credentials?|courses?|licen[cs]es?)\b/i.test(question)
  const called = (text: string) => CERTIFICATES.filter((c) => says(text, c.name.replace(/\s+\d+$/, "")))
  if (!about) return called(run.answer)
  const byName = called(question)
  if (byName.length) return byName
  const byIssuer = CERTIFICATES.filter((c) => [issuers[c.issuer], ...(ISSUED_BY[c.issuer] ?? [])].some((n) => says(question, n)))
  const byWord = (byIssuer.length ? byIssuer : CERTIFICATES).filter((c) => OWN_WORDS.get(c)!.some((w) => says(question, w)))
  return byWord.length ? byWord : byIssuer.length ? byIssuer : CERTIFICATES
}

type Props = {
  question: string
  run: Run
  /** told which project's drawing was picked */
  picked: (project: string) => void
}

export const Exhibits = memo(function Exhibits({ question, run, picked }: Props) {
  const { drawings, certificates } = useMemo(() => {
    if (!run.read.length || barred(run)) return { drawings: [], certificates: [] }
    return { drawings: drawingsFor(question, run), certificates: certificatesFor(question, run) }
  }, [question, run])
  return (
    <>
      {certificates.length ? <Certificates of={certificates} /> : null}
      {drawings.length ? <Drawings of={drawings} picked={picked} /> : null}
    </>
  )
})

/** The architecture of a project, and of each of the others when there are more; and any of them as large as the window. */
function Drawings({ of, picked }: { of: Project[]; picked: Props["picked"] }) {
  const [id, setId] = useState(of[0].id)
  const [large, setLarge] = useState(false)
  const p = of.find((x) => x.id === id) ?? of[0]
  // (on a phone the large one is wider than the screen: its middle first)
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const scroll = sheet.current?.querySelector(".iso-scroll")
    if (scroll) scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2
  }, [large, id])
  const pick = (to: string) => {
    setId(to)
    picked(to)
  }
  const which =
    of.length > 1 ? (
      <div className="cx-tabs" role="group" aria-label="Whose architecture to see">
        {of.map((x) => (
          <button key={x.id} type="button" aria-pressed={x === p} data-line={x.line} onClick={() => pick(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
    ) : (
      <h4>{p.name}</h4>
    )
  return (
    <section className="cx cx-drawings" data-line={p.line} aria-label={`Architecture of ${p.name}`}>
      {which}
      <p className="cx-kind">
        {p.kind}
        <button type="button" onClick={() => setLarge(true)}>
          <Maximize2 size={13} aria-hidden /> See it large
        </button>
      </p>
      {/* (a press on it does the same) */}
      <div className="cx-small" onClick={() => setLarge(true)}>
        <IsoDiagram key={p.id} diagram={p.diagram} line={p.line} />
      </div>
      {large ? (
        <Large name={p.name} close={() => setLarge(false)}>
          <div ref={sheet} data-line={p.line}>
            {which}
            <p className="cx-kind">{p.tagline}</p>
            <IsoDiagram key={p.id} diagram={p.diagram} line={p.line} />
          </div>
        </Large>
      ) : null}
    </section>
  )
}

/** A sheet over the whole page. The keyboard stays in it, and Escape or a press beside it puts it away. */
function Large({ name, close, children }: { name: string; close: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    document.documentElement.classList.add("cx-lock")
    sheet.current?.querySelector<HTMLElement>(".cx-close")?.focus({ preventScroll: true })
    return () => {
      document.documentElement.classList.remove("cx-lock")
      before?.focus?.({ preventScroll: true })
    }
  }, [])
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === "Escape") return close()
    if (e.key !== "Tab" || !sheet.current) return
    const all = Array.from(sheet.current.querySelectorAll<HTMLElement>('button, [tabindex="0"]'))
    const at = all.indexOf(document.activeElement as HTMLElement)
    if (e.shiftKey ? at > 0 : at < all.length - 1) return
    e.preventDefault()
    all.at(e.shiftKey ? -1 : 0)?.focus()
  }
  return createPortal(
    // (what is pressed in here is not pressed in the answer that it came out of)
    <div className="cx-over" onKeyDown={onKeyDown} onClick={(e) => e.stopPropagation()}>
      <div className="cx-shade" onClick={close} />
      <div ref={sheet} className="cx-large" role="dialog" aria-modal="true" aria-label={`Architecture of ${name}`}>
        <button type="button" className="cw-tool cx-close" onClick={close} aria-label="Close the drawing" title="Close (Esc)">
          <X size={18} aria-hidden />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** The certificate that is chosen, engraved, and the others to choose from. */
function Certificates({ of }: { of: Certification[] }) {
  const [chosen, setChosen] = useState(of[0])
  return (
    <section className="cx cred-set" aria-label="Certificates">
      <Certificate c={chosen} small />
      {of.length > 1 ? (
        <ul className="cx-certs">
          {of.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={c === chosen} data-issuer={c.issuer} onClick={() => setChosen(c)}>
                <span className="cred-logo">
                  <IssuerLogo id={c.issuer} size={18} />
                </span>
                <span>
                  <b>
                    <CertName c={c} />
                  </b>
                  <span>
                    {issuers[c.issuer]}, {c.issued}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
