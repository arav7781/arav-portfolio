"use client"

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react"
import { ArrowUpRight } from "lucide-react"
import { projects, work } from "@/content/site"
import IsoDiagram from "./iso-diagram"

/** Selected work: a tab for each system, its story on the left and its architecture drawn on the right. */
export default function Work() {
  const [pick, setPick] = useState(projects[0].id)
  const section = useRef<HTMLElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  // a link to #work-<id> (the hero's slabs, or a shared URL) opens that project
  const fromHash = useCallback(() => {
    const id = window.location.hash.replace(/^#work-/, "")
    if (id === window.location.hash || !projects.some((p) => p.id === id)) return
    setPick(id)
    requestAnimationFrame(() => section.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
  }, [])
  useEffect(() => {
    fromHash()
    window.addEventListener("hashchange", fromHash)
    return () => window.removeEventListener("hashchange", fromHash)
  }, [fromHash])

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = projects.findIndex((p) => p.id === pick)
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + projects.length) % projects.length
    setPick(projects[next].id)
    tabs.current[next]?.focus()
  }

  // the chat's avatar, if it is showing the reader round, follows to the project they pick (components/site/tour-chat.tsx)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("work:pick", { detail: pick }))
  }, [pick])

  const p = projects.find((x) => x.id === pick) ?? projects[0]

  return (
    <section id="work" ref={section} className="p-section p-work">
      <div className="p-wrap">
        <header className="p-head p-head-row">
          <h2 className="p-h2">{work.title}</h2>
          <p className="p-lede">{work.lede}</p>
        </header>

        <div className="p-tabs" role="tablist" aria-label="Projects" onKeyDown={onKey}>
          {projects.map((x, i) => (
            <button
              key={x.id}
              id={`work-${x.id}`}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              aria-selected={x.id === pick}
              aria-controls="work-panel"
              tabIndex={x.id === pick ? 0 : -1}
              data-line={x.line}
              className={`p-tab ${x.id === pick ? "is-on" : ""}`}
              onClick={() => setPick(x.id)}
            >
              <span className="p-dot" aria-hidden />
              {x.name}
            </button>
          ))}
        </div>

        <div id="work-panel" role="tabpanel" aria-labelledby={`work-${p.id}`} className="p-work-panel" data-line={p.line} key={p.id}>
          <div className="p-work-copy">
            <p className="p-kicker">
              {p.kind} · {p.period}
            </p>
            <h3 className="p-h3">{p.tagline}</h3>
            <p className="p-body">{p.summary}</p>
            <dl className="p-stats">
              {p.stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
            <ul className="p-tags" aria-label="Built with">
              {p.stack.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {p.links.length ? (
              <div className="p-work-links">
                {p.links.map((l) => (
                  <a key={l.href} className="p-btn p-btn-sm" href={l.href} target="_blank" rel="noreferrer">
                    {l.label} <ArrowUpRight size={14} aria-hidden />
                  </a>
                ))}
              </div>
            ) : (
              <p className="p-note">The code for this one is not public.</p>
            )}
          </div>
          <IsoDiagram diagram={p.diagram} line={p.line} name={p.name} />
        </div>
      </div>
    </section>
  )
}
