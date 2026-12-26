"use client"

import { useInView, useReducedMotion } from "framer-motion"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import type { Diagram, DiagramNode, LineKey, NodeKind } from "@/content/site"
import { at, onTop, onTopAcross, rounded, Slab, visible, type Pt } from "./iso"
import { hasIcon, TechIcon } from "./tech-icon"
import { lookAt } from "@/components/avatar/bus"
import { SnowOnPart, SnowRoundPart } from "@/components/snow/iso-snow"

// A system drawn in space, on a dark stage: its parts are thin rounded chips lying on a grid, the wires
// between them are hairlines on the floor, and a streak of light runs along the wires in the order the
// work flows through them, lighting each part as it arrives. A part I wrote carries the project's
// colour; the infrastructure around it is plain.
const CX = 262 // a column, along x
const CY = 196 // a row, along y
const A = 212 // a chip's footprint
const B = 110
const RIM = 46 // from the outermost chip to the edge of the zone
const GRID = 98 // the floor's grid
const R = 16 // a chip's corner (the slab's own)
const HEIGHT: Record<NodeKind, number> = { core: 16, plain: 12, store: 32, source: 0, bus: 12 }
const STEP = 0.95 // seconds from one part to the next
const RUN = 1.2 // seconds a streak takes along one wire
const DWELL = 2600

type Placed = DiagramNode & { x: number; y: number; a: number; b: number; h: number; cx: number; cy: number }

const grid = ([c, r]: [number, number]): Pt => [c * CX + A / 2, r * CY + B / 2]

function place(n: DiagramNode): Placed {
  const [cols, rows] = n.span ?? [1, 1]
  const x = n.at[0] * CX
  const y = n.at[1] * CY
  const a = cols * CX - (CX - A)
  const b = rows * CY - (CY - B)
  return { ...n, x, y, a, b, h: HEIGHT[n.kind ?? "plain"], cx: x + a / 2, cy: y + b / 2 }
}

/** A chip is drawn after every chip it stands in front of: on the floor, behind means smaller along x or y. */
function paintOrder(nodes: Placed[]): Placed[] {
  const behind = (p: Placed, q: Placed) => p.x + p.a <= q.x || p.y + p.b <= q.y
  const left = [...nodes]
  const out: Placed[] = []
  while (left.length) {
    const i = left.findIndex((p) => !left.some((q) => q !== p && behind(q, p)))
    out.push(...left.splice(i < 0 ? 0 : i, 1))
  }
  return out
}

/** How far each part is from where the work starts: the parts nothing feeds are 0. Loops are left aside. */
function depths(d: Diagram): Record<string, number> {
  const fed = new Set(d.edges.filter((e) => !e.loop).map((e) => e.to))
  const depth: Record<string, number> = {}
  let frontier = d.nodes.filter((n) => !fed.has(n.id)).map((n) => n.id)
  frontier.forEach((id) => (depth[id] = 0))
  let k = 0
  while (frontier.length && k < 50) {
    k++
    const next: string[] = []
    for (const id of frontier)
      for (const e of d.edges)
        if (!e.loop && e.from === id && depth[e.to] === undefined) {
          depth[e.to] = depth[id] + 1
          next.push(e.to)
        }
    frontier = next
  }
  d.nodes.forEach((n) => (depth[n.id] ??= 0))
  return depth
}

/** The parts in the order the work flows through them (by depth, then as they are listed). My avatar teaches them in this order. */
export function flowOrder(d: Diagram): string[] {
  const depth = depths(d)
  return d.nodes.map((n, i) => ({ id: n.id, i })).sort((p, q) => depth[p.id] - depth[q.id] || p.i - q.i).map((p) => p.id)
}

/** Type that fits: shrinks for a long name rather than running off the chip. */
const fit = (text: string, room: number, size: number, em = 0.56) => Math.min(size, room / (text.length * em))

export default function IsoDiagram({ diagram, line, name }: { diagram: Diagram; line: LineKey; name?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const seen = useInView(ref, { amount: 0.3 })
  const still = useReducedMotion()
  const [pointed, setHeld] = useState<string | null>(null)
  const [tick, setTick] = useState<string | null>(null)
  // my avatar, teaching this drawing on a tour of the page (components/site/crew/guide.tsx), holds the part it is explaining
  const [taught, setTaught] = useState<string | null>(null)
  useEffect(() => {
    const onTeach = (e: Event) => setTaught((e as CustomEvent<string | null>).detail ?? null)
    window.addEventListener("diagram:teach", onTeach)
    return () => window.removeEventListener("diagram:teach", onTeach)
  }, [])
  useEffect(() => setTaught(null), [diagram])
  // a part pointed at by the reader wins over the one the avatar is explaining
  const held = pointed ?? (taught && diagram.nodes.some((n) => n.id === taught) ? taught : null)
  const uid = useId().replace(/[:]/g, "")

  const { nodes, byId, order, depth, wires, view, zone, floor } = useMemo(() => {
    const placed = diagram.nodes.map(place)
    const byId = Object.fromEntries(placed.map((p) => [p.id, p])) as Record<string, Placed>
    const depth = depths(diagram)
    const wires = diagram.edges.map((e) => {
      const f = byId[e.from]
      const t = byId[e.to]
      // out of a bus, along the bus first, so the part of the wire under it is hidden by it
      const yx = e.yx ?? f.kind === "bus"
      const via = (e.via ?? []).map(grid)
      const path: Pt[] = via.length
        ? [[f.cx, f.cy], ...via, [t.cx, t.cy]]
        : yx
          ? [[f.cx, f.cy], [f.cx, t.cy], [t.cx, t.cy]]
          : [[f.cx, f.cy], [t.cx, f.cy], [t.cx, t.cy]]
      // a loop goes back after the work has been through once
      const start = e.loop ? depth[e.from] + 1 : depth[e.from]
      return { ...e, key: `${e.from}-${e.to}`, d: rounded(path), lit: rounded(visible(path, f, t)), path, start }
    })
    // the zone round everything, and the view round the zone and its grid
    const xs = [...placed.flatMap((p) => [p.x, p.x + p.a]), ...wires.flatMap((w) => w.path.map((q) => q[0]))]
    const ys = [...placed.flatMap((p) => [p.y, p.y + p.b]), ...wires.flatMap((w) => w.path.map((q) => q[1]))]
    const zone = { x: Math.min(...xs) - RIM, y: Math.min(...ys) - RIM, a: 0, b: 0 }
    zone.a = Math.max(...xs) + RIM - zone.x
    zone.b = Math.max(...ys) + RIM - zone.y
    const pad = GRID * 1.2
    const floor = { x: zone.x - pad, y: zone.y - pad, a: zone.a + pad * 2, b: zone.b + pad * 2 }
    const corners: Pt[] = [
      at(zone.x, zone.y, 0),
      at(zone.x + zone.a, zone.y, 0),
      at(zone.x, zone.y + zone.b, 0),
      at(zone.x + zone.a, zone.y + zone.b, 0),
      ...placed.map((p) => at(p.x, p.y, p.h + 24)),
    ]
    const sx = corners.map((q) => q[0])
    const sy = corners.map((q) => q[1])
    const m = 34
    const view = `${(Math.min(...sx) - m).toFixed(0)} ${(Math.min(...sy) - m).toFixed(0)} ${(Math.max(...sx) - Math.min(...sx) + m * 2).toFixed(0)} ${(Math.max(...sy) - Math.min(...sy) + m * 2).toFixed(0)}`
    const order = flowOrder(diagram)
    return { nodes: paintOrder(placed), byId, order, depth, wires, view, zone, floor }
  }, [diagram])

  // on its own it walks the parts in the order the work flows through them; a part pointed at is held
  useEffect(() => setTick(null), [diagram])
  useEffect(() => {
    if (still || held || !seen) return
    const id = window.setInterval(() => setTick((k) => order[(order.indexOf(k ?? "") + 1) % order.length]), DWELL)
    return () => window.clearInterval(id)
  }, [still, held, seen, order])

  // The light along the wires. It is set straight on the elements every frame, not through React.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || still || !seen) return
    const streaks = Array.from(svg.querySelectorAll<SVGGElement>(".iso-streak"))
    const parts = Array.from(svg.querySelectorAll<SVGGElement>(".iso-node"))
    const last = Math.max(0, ...wires.map((w) => w.start))
    const cycle = last * STEP + RUN + 1.2
    let raf = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      const t = ((now - t0) / 1000) % cycle
      streaks.forEach((g, i) => {
        const w = wires[i]
        // while a part is held, light runs only along its own wires, round and round
        const mine = held ? w.from === held || w.to === held : true
        const p = held ? (((now - t0) / 1000 / RUN) % 1.4) / 1.0 : (t - w.start * STEP) / RUN
        const on = mine && p > 0 && p < 1
        g.style.opacity = on ? "1" : "0"
        if (on) {
          const off = `${(24 - p * 124).toFixed(2)}`
          for (const path of Array.from(g.children) as SVGPathElement[]) path.style.strokeDashoffset = off
        }
      })
      // a part lights up for a moment as the light reaches it
      let latest: SVGGElement | null = null
      let latestAt = -1
      parts.forEach((el) => {
        const id = el.dataset.id!
        const arrive = depth[id] === 0 ? 0 : (depth[id] - 1) * STEP + RUN
        const since = t - arrive
        const hit = !held && since > 0 && since < 0.7
        el.classList.toggle("is-hit", hit)
        if (since > 0 && arrive > latestAt) {
          latest = el
          latestAt = arrive
        }
      })
      // my avatar watches the part that is pointed at, else the one the light reached last
      const watched = held ? parts.find((el) => el.dataset.id === held) ?? null : latest
      if (watched) {
        const box = (watched as SVGGElement).getBoundingClientRect()
        lookAt(box.left + box.width / 2, box.top + box.height / 2)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      streaks.forEach((g) => (g.style.opacity = "0"))
      parts.forEach((el) => el.classList.remove("is-hit"))
    }
  }, [wires, depth, held, still, seen])

  const on = held ?? tick
  const shown = on ? byId[on] : null
  const near = (k: string) => !!on && (k.startsWith(`${on}-`) || k.endsWith(`-${on}`))

  // the floor's grid, on whole steps so it lines up with the chips
  const gx0 = Math.floor(floor.x / GRID) * GRID
  const gy0 = Math.floor(floor.y / GRID) * GRID
  const gridLines: string[] = []
  for (let x = gx0; x <= floor.x + floor.a; x += GRID) gridLines.push(`M${x} ${floor.y} L${x} ${floor.y + floor.b}`)
  for (let y = gy0; y <= floor.y + floor.b; y += GRID) gridLines.push(`M${floor.x} ${y} L${floor.x + floor.a} ${y}`)
  const fade = `fade-${uid}`
  const glow = `glow-${uid}`

  return (
    <figure ref={ref} className={`iso-diagram ${seen && !still ? "is-live" : ""}`} data-line={line}>
      <div className="iso-scroll">
        <svg ref={svgRef} viewBox={view} role="group" aria-label={diagram.title}>
          <defs>
            <radialGradient id={`${fade}-g`} cx="50%" cy="50%" r="60%">
              <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <mask id={fade} maskContentUnits="objectBoundingBox">
              <rect width="1" height="1" fill={`url(#${fade}-g)`} />
            </mask>
            <filter id={glow} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>

          {/* the floor: a faint grid, fading out at its edges */}
          <g mask={`url(#${fade})`}>
            <g transform={onTop(0, 0, 0)}>
              <path className="iso-grid" d={gridLines.join(" ")} />
            </g>
          </g>

          {/* the system's name, lying on the floor in front of it (no outline round it) */}
          {name ? (
            <g transform={onTop(zone.x + 30, zone.y + zone.b + 32, 0)}>
              <text className="iso-zone-name" x={0} y={0}>
                {name.toUpperCase()} ↗
              </text>
            </g>
          ) : null}

          {/* the wires, and the light that runs along them */}
          <g transform={onTop(0, 0, 0)}>
            {wires.map((w) => (
              <path key={w.key} className={`iso-wire ${w.loop ? "is-loop" : ""} ${near(w.key) ? "is-on" : ""}`} d={w.d} />
            ))}
            {wires.map((w) => (
              <g key={w.key} className="iso-streak">
                <path className="iso-streak-glow" d={w.lit} pathLength={100} filter={`url(#${glow})`} />
                <path className="iso-streak-core" d={w.lit} pathLength={100} />
              </g>
            ))}
          </g>

          {/* the parts */}
          {nodes.map((n, i) => {
            const kind = n.kind ?? "plain"
            const across = kind === "bus"
            const top = kind === "store" ? 32 : 8 + n.h // where the top of the chip is
            const icon = hasIcon(n.icon) ? n.icon : undefined
            const ICON = 36 // the logo on a chip, and the room it takes before the name
            const room = (across ? n.b : n.a) - 36 - (icon ? ICON + 12 : 0)
            const size = fit(n.label, room, 30)
            const lit = on === n.id
            const pillW = n.sub ? Math.min(n.a + 30, n.sub.length * 11.2 + 34) : 0
            return (
              <g
                key={n.id}
                data-id={n.id}
                className={`iso-node is-${kind} ${lit ? "is-on" : ""} ${held === n.id ? "is-held" : ""}`}
                tabIndex={0}
                role="img"
                aria-label={`${n.label}${n.sub ? `, ${n.sub}` : ""}: ${n.note}`}
                // (moved on to it: a part that is scrolled to under a mouse at rest is not pointed at)
                onMouseMove={(e) => (e.movementX || e.movementY) && setHeld(n.id)}
                onMouseLeave={() => setHeld(null)}
                onFocus={() => setHeld(n.id)}
                onBlur={() => setHeld(null)}
              >
                {kind === "source" ? null : <SnowRoundPart x={n.x} y={n.y} z={0} a={n.a} b={n.b} seed={i * 7 + 3} />}
                {/* what it is made with: a pill on the floor in front of it */}
                {n.sub && !across ? (
                  <g transform={onTop(n.x - 6, n.y + n.b + 9, 0)}>
                    <rect className="iso-pill" width={pillW} height={34} rx={17} />
                    <text className="iso-pill-text" x={17} y={23}>
                      {n.sub}
                    </text>
                  </g>
                ) : null}
                <g className="iso-node-lift">
                  {kind === "source" ? (
                    <g transform={onTop(n.x, n.y, 0)}>
                      <rect className="iso-source" width={n.a} height={n.b} rx={R} />
                    </g>
                  ) : kind === "store" ? (
                    <>
                      <Slab className="iso-chip is-under" x={n.x + 8} y={n.y + 8} z={0} a={n.a - 16} b={n.b - 16} h={7} />
                      <Slab className="iso-chip is-under" x={n.x + 4} y={n.y + 4} z={12} a={n.a - 8} b={n.b - 8} h={7} />
                      <g className="iso-chip-glow" transform={onTop(n.x, n.y, 24 + 8)}>
                        <rect width={n.a} height={n.b} rx={R} filter={`url(#${glow})`} />
                      </g>
                      <Slab className="iso-chip" x={n.x} y={n.y} z={24} a={n.a} b={n.b} h={8} />
                    </>
                  ) : (
                    <>
                      <Slab className="iso-chip is-under" x={n.x + 7} y={n.y + 7} z={0} a={n.a - 14} b={n.b - 14} h={5} />
                      <g className="iso-chip-glow" transform={onTop(n.x, n.y, 8 + n.h)}>
                        <rect width={n.a} height={n.b} rx={R} filter={`url(#${glow})`} />
                      </g>
                      <Slab className="iso-chip" x={n.x} y={n.y} z={8} a={n.a} b={n.b} h={n.h} />
                    </>
                  )}
                  {kind === "source" ? null : <SnowOnPart x={n.x} y={n.y} z={top} a={n.a} b={n.b} r={R} long={across} seed={i * 7 + 3} />}
                  {/* its name, on top */}
                  {across ? (
                    <g transform={onTopAcross(n.cx, n.y + n.b - 30, 8 + n.h)}>
                      {icon ? <TechIcon name={icon} x={0} y={-22 - ICON * 0.9} size={ICON * 1.3} /> : null}
                      <text className="iso-node-name" x={icon ? ICON * 1.3 + 14 : 0} y={-22} style={{ fontSize: size }}>
                        {n.label}
                      </text>
                      {n.sub ? (
                        <text className="iso-node-sub" x={icon ? ICON * 1.3 + 14 : 0} y={8} style={{ fontSize: fit(n.sub, room, 19, 0.62) }}>
                          {n.sub}
                        </text>
                      ) : null}
                    </g>
                  ) : (
                    <g transform={onTop(n.x + 18, n.y, kind === "source" ? 0 : top)}>
                      {icon ? (
                        <TechIcon name={icon} x={0} y={(n.b - ICON) / 2} size={ICON} />
                      ) : kind === "core" ? (
                        <circle className="iso-node-dot" cx={6} cy={n.b / 2 + 0.5} r={6} />
                      ) : null}
                      <text className="iso-node-name" x={icon ? ICON + 12 : kind === "core" ? 22 : 0} y={n.b / 2 + size * 0.36} style={{ fontSize: size }}>
                        {n.label}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            )
          })}
        </svg>
      </div>
      {/* on a phone the drawing is an overview, too small to read, so the steps are also written out */}
      <ol className="iso-steps">
        {order.map((id) => {
          const n = byId[id]
          return (
            <li key={id} className={`is-${n.kind ?? "plain"}`}>
              <strong>{n.label}</strong>
              {n.sub ? <span className="iso-steps-sub">{n.sub}</span> : null}
              <span className="iso-steps-note">{n.note}</span>
            </li>
          )
        })}
      </ol>
      <figcaption className="iso-caption" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown.label}.</strong> {shown.note}
          </>
        ) : (
          <span className="is-hint">Point at a part to see what it does.</span>
        )}
      </figcaption>
    </figure>
  )
}
