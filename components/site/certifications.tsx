"use client"

import { useEffect, useId, useRef, useState } from "react"
import { ArrowUpRight, Check, Copy } from "lucide-react"
import SnowCap from "@/components/snow/snow-cap"
import { certifications, issuers, type Certification, type IssuerId } from "@/content/site"
import { engrave } from "./engraving"
import { IssuerLogo } from "./issuer-logo"

/** All of them, the newest first. */
export const ALL: Certification[] = certifications.groups
  .flatMap((g) => g.items)
  .map((c, i) => ({ c, i, at: Date.parse(`1 ${c.issued}`) }))
  .sort((a, b) => b.at - a.at || a.i - b.i)
  .map(({ c }) => c)
const WHO = (Object.keys(issuers) as IssuerId[]).map((id) => ({ id, name: issuers[id], count: ALL.filter((c) => c.issuer === id).length }))

/** Its name. (An exam's code at the end of it is not broken in two.) */
export function CertName({ c }: { c: Certification }) {
  const [name, code] = c.name.split(/ (?=\([^)]+\)$)/)
  return code ? (
    <>
      {name} <span className="cred-code">{code}</span>
    </>
  ) : (
    name
  )
}

/**
 * The certificates: the chosen one large, with whoever issued it, and all of them under it. Its engraving is drawn from
 * its credential ID, as the pattern on a banknote belongs to that note, so that no two are alike.
 */
export default function Certificates() {
  const [chosen, setChosen] = useState(ALL[0])
  const [who, setWho] = useState<IssuerId | null>(null)
  const strip = useRef<HTMLUListElement>(null)

  // on a phone they are a strip to swipe: it goes to the first one of the issuer that was picked
  useEffect(() => {
    const el = strip.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    const first = who ? el.querySelector<HTMLElement>(`[data-issuer="${who}"]`)?.parentElement : null
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollTo({ left: first ? first.offsetLeft - 20 : 0, behavior: still ? "auto" : "smooth" })
  }, [who])

  const pick = (id: IssuerId | null) => {
    const next = id === who ? null : id
    setWho(next)
    if (next && chosen.issuer !== next) setChosen(ALL.find((c) => c.issuer === next)!)
  }

  return (
    <div className="cred">
      <Certificate c={chosen} />

      <div className="cred-who" role="group" aria-label="Show those of one issuer">
        <button type="button" aria-pressed={!who} onClick={() => pick(null)}>
          <span className="cred-all" aria-hidden>
            {WHO.slice(0, 4).map((w) => (
              <IssuerLogo key={w.id} id={w.id} size={11} />
            ))}
          </span>
          <span className="cred-who-name">All issuers</span>
          <span className="cred-count">{ALL.length}</span>
        </button>
        {WHO.map((w) => (
          <button key={w.id} type="button" aria-pressed={who === w.id} data-issuer={w.id} onClick={() => pick(w.id)}>
            <span className="cred-logo">
              <IssuerLogo id={w.id} size={21} />
            </span>
            <span className="cred-who-name">{w.name}</span>
            <span className="cred-count">{w.count}</span>
          </button>
        ))}
      </div>

      <ul className="cred-tiles" ref={strip}>
        {ALL.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="cred-tile"
              data-issuer={c.issuer}
              data-out={(who && who !== c.issuer) || undefined}
              aria-pressed={c === chosen}
              onClick={() => {
                setChosen(c)
                if (who && who !== c.issuer) setWho(null)
              }}
            >
              <span className="cred-logo">
                <IssuerLogo id={c.issuer} size={21} />
              </span>
              <span className="cred-tile-name">
                <CertName c={c} />
              </span>
              <span className="cred-tile-when">
                <span className="cred-unseen">{c.by}, </span>
                {c.issued}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One certificate, engraved. `small` is for the crew's window, where it lies in an answer. */
export function Certificate({ c, small }: { c: Certification; small?: boolean }) {
  const uid = useId().replace(/[:]/g, "")
  const card = useRef<HTMLDivElement>(null)
  const foil = useRef<SVGLinearGradientElement>(null)
  // it is engraved when it comes into sight, and not before
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = card.current
    if (!el) return
    const watcher = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), watcher.disconnect()), { rootMargin: "-15% 0px" })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  // it leans towards the pointer, and the foil catches the light
  useEffect(() => {
    const el = card.current
    if (!el || !matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return
    let frame = 0
    let to = { x: 0, y: 0, on: 0 }
    const at = { x: 0, y: 0, on: 0 }
    const step = () => {
      frame = 0
      const k = 0.14
      at.x += (to.x - at.x) * k
      at.y += (to.y - at.y) * k
      at.on += (to.on - at.on) * k
      el.style.setProperty("--rx", `${(-at.y * 4).toFixed(2)}deg`)
      el.style.setProperty("--ry", `${(at.x * 5).toFixed(2)}deg`)
      el.style.setProperty("--lx", `${(50 + at.x * 50).toFixed(1)}%`)
      el.style.setProperty("--ly", `${(50 + at.y * 50).toFixed(1)}%`)
      el.style.setProperty("--lit", at.on.toFixed(2))
      foil.current?.setAttribute("gradientTransform", `translate(${(at.x * 0.45).toFixed(3)} ${(at.y * 0.45).toFixed(3)}) rotate(${(at.x * 40).toFixed(1)} 0.5 0.5)`)
      if (Math.abs(to.x - at.x) + Math.abs(to.y - at.y) + Math.abs(to.on - at.on) > 0.004) frame = requestAnimationFrame(step)
    }
    const go = () => (frame ||= requestAnimationFrame(step))
    const move = (e: PointerEvent) => {
      const r = el.parentElement!.getBoundingClientRect()
      to = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1, on: 1 }
      go()
    }
    const leave = () => {
      to = { x: 0, y: 0, on: 0 }
      go()
    }
    const area = el.parentElement!
    area.addEventListener("pointermove", move)
    area.addEventListener("pointerleave", leave)
    return () => {
      cancelAnimationFrame(frame)
      area.removeEventListener("pointermove", move)
      area.removeEventListener("pointerleave", leave)
    }
  }, [])

  return (
    <div className="cred-stage" aria-live="polite">
      <div className={`cred-card ${small ? "is-small" : ""}`} ref={card} data-issuer={c.issuer}>
        <div className="cred-paper" key={c.id}>
          <svg className="cred-rose" viewBox="-200 -200 400 400" aria-hidden>
            <defs>
              <linearGradient id={`foil-${uid}`} ref={foil} x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect">
                <stop offset="0" stopColor="var(--tone)" />
                <stop offset="0.3" stopColor="var(--foil)" />
                <stop offset="0.5" stopColor="var(--tone)" />
                <stop offset="0.75" stopColor="var(--foil-2)" />
                <stop offset="1" stopColor="var(--tone)" />
              </linearGradient>
            </defs>
            {seen ? engrave(c.id).map((d, i) => <path key={i} d={d} pathLength={1} stroke={`url(#foil-${uid})`} />) : null}
          </svg>
          <span className="cred-medal">
            <IssuerLogo id={c.issuer} size={small ? 40 : 74} />
          </span>

          <div className="cred-words">
            <p className="cred-by">{c.by}</p>
            <h3>
              <CertName c={c} />
            </h3>
            <p className="cred-to">Awarded to Arav Saxena</p>
            {c.skills ? (
              <ul className="p-tags">
                {c.skills.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="cred-foot">
            <dl className="cred-facts">
              <div>
                <dt>Issued</dt>
                <dd>{c.issued}</dd>
              </div>
              {c.expires ? (
                <div>
                  <dt>Valid until</dt>
                  <dd>{c.expires}</dd>
                </div>
              ) : null}
              <div className="cred-id">
                <dt>Credential ID</dt>
                <dd>
                  <CopyId id={c.id} />
                </dd>
              </div>
            </dl>
            {c.href ? (
              <a className="cred-show" href={c.href} target="_blank" rel="noreferrer" aria-label={`Show credential: ${c.name}`}>
                Show credential <ArrowUpRight size={15} aria-hidden />
              </a>
            ) : null}
          </div>
          <span className="cred-light" aria-hidden />
        </div>
        <SnowCap deep={small ? 15 : 24} seed={61} />
      </div>
    </div>
  )
}

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <button
      type="button"
      className="cred-copy"
      title={id}
      aria-label={copied ? "Copied" : `Copy the credential ID ${id}`}
      onClick={() => navigator.clipboard?.writeText(id).then(() => setCopied(true), () => {})}
    >
      <span>{copied ? "Copied" : id}</span>
      {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
    </button>
  )
}
