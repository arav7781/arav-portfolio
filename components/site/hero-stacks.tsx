"use client"

import { useInView, useReducedMotion } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { hero, lines, type Line, type LineKey } from "@/content/site"
import { at, Box, Label, onLeft, onRight, onTop, onTopAcross, pts } from "./iso"
import { TechIcon } from "./tech-icon"
import { lookAt } from "@/components/avatar/bus"

// The hero's picture: my work as four stacks standing on one base, drawn in space. A stack is a line of
// work, with a slab for each project in it. What the work is made from comes in along the base's left edge,
// and what each line makes goes out along its right.
const FOOT = { a: 196, b: 164 } // a stack's footprint
const EDGE = 48 // from the edge of the base to a stack
// between the stacks. The lane across is as wide as a front stack is tall with its slabs apart, so the front
// row never hides a name on the back row
const LANE = { x: 68, y: 130 }
const BASE = { w: 2 * (EDGE + FOOT.a) + LANE.x, d: 2 * (EDGE + FOOT.b) + LANE.y, h: 50 }
const SLAB = 46
const GAP = 6
const NEAR = { x: EDGE + FOOT.a + LANE.x, y: EDGE + FOOT.b + LANE.y }
// the tallest stacks at the back
const PLACE: Record<LineKey, [number, number]> = {
  streams: [EDGE, EDGE],
  agents: [NEAR.x, EDGE],
  data: [EDGE, NEAR.y],
  research: [NEAR.x, NEAR.y],
}
const DRAWN: LineKey[] = ["streams", "agents", "data", "research"] // from the back to the front
const OUT_ORDER: LineKey[] = ["research", "data", "agents", "streams"] // from the front of the right edge to the back
const DWELL = 3400

/** Go to a project: a work tab opens itself when its hash is set, anything else is scrolled to. */
function go(href: string) {
  if (window.location.hash === href) window.dispatchEvent(new Event("hashchange"))
  else window.location.hash = href
}

export default function HeroStacks() {
  const box = useRef<HTMLDivElement>(null)
  const seen = useInView(box, { amount: 0.3 })
  const still = useReducedMotion()
  const [on, setOn] = useState<LineKey>("streams")
  const [held, setHeld] = useState(false)

  // it goes round the lines on its own, and stays with the one that is pointed at
  useEffect(() => {
    if (still || held || !seen) return
    const id = window.setInterval(() => setOn((k) => DRAWN[(DRAWN.indexOf(k) + 1) % DRAWN.length]), DWELL)
    return () => window.clearInterval(id)
  }, [still, held, seen])

  // my avatar, standing in front of the drawing, watches the stack that is lit
  useEffect(() => {
    if (still || !seen) return
    let raf = 0
    const frame = () => {
      const top = box.current?.querySelector(".hs-line.is-on .hs-name")
      if (top) {
        const r = top.getBoundingClientRect()
        lookAt(r.left + r.width / 2, r.top + r.height / 2)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [still, seen])

  const { w, d, h } = BASE
  const mx = w / 2
  const my = d / 2
  const cx = [EDGE + FOOT.a / 2, NEAR.x + FOOT.a / 2]
  const cy = [EDGE + FOOT.b / 2, NEAR.y + FOOT.b / 2]
  const rim = 24

  return (
    <div ref={box} className={`hs ${seen && !still ? "is-live" : ""}`}>
      <svg viewBox="-540 -196 1120 806" role="img" aria-label={hero.picture}>
        <defs>
          <radialGradient id="hs-fade" cx="0.5" cy="0.56" r="0.56">
            <stop offset="0.45" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <mask id="hs-mask" maskUnits="userSpaceOnUse" x={-800} y={-400} width={1700} height={1300}>
            <rect x={-800} y={-400} width={1700} height={1300} fill="url(#hs-fade)" />
          </mask>
          <filter id="hs-soft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>

        {/* the ground */}
        <g mask="url(#hs-mask)">
          <g className="iso-ground" transform={onTop(0, 0, 0)}>
            {Array.from({ length: 23 }, (_, i) => (
              <path key={i} d={`M${-420 + i * 66} -420 V1040 M-420 ${-420 + i * 66} H1040`} />
            ))}
          </g>
        </g>

        {/* the base */}
        <polygon className="iso-shade" points={pts(at(-14, d + 34), at(w + 34, d + 34), at(w + 34, -14), at(w, 0), at(w, d), at(0, d))} />
        <Box className="iso-base" x={0} y={0} z={0} a={w} b={d} h={h} />
        <g transform={onTop(0, 0, h)} className="hs-links">
          <path d={`M${rim} ${rim} H${w - rim} V${d - rim} H${rim} Z M${rim} ${my} H${w - rim} M${mx} ${rim} V${d - rim} M${cx[0]} ${cy[0]} V${cy[1]} M${cx[1]} ${cy[0]} V${cy[1]} M${cx[0]} ${cy[0]} H${cx[1]} M${cx[0]} ${cy[1]} H${cx[1]}`} />
          {[rim, cx[0], mx, cx[1], w - rim]
            .flatMap((x) => [rim, cy[0], my, cy[1], d - rim].map((y) => [x, y]))
            .map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={x === mx && y === my ? 10 : 6} className={x === mx && y === my ? "is-heart" : undefined} />
            ))}
        </g>
        <text className="hs-base-name" transform={onLeft(122, d, h)} y={33}>
          {hero.base.name}
        </text>
        <text className="hs-base-name is-quiet" transform={onRight(w, d - 34, h)} y={33}>
          {hero.base.quiet}
        </text>
        {/* where my avatar comes to stand and look: just in front of the base's near corner */}
        {(() => {
          const [sx, sy] = at(w + 74, d + 96, 0)
          return <circle data-avatar-spot cx={sx} cy={sy} r={1} fill="none" />
        })()}

        {/* what comes in */}
        {hero.sources.map((name, i) => {
          const x = 84 + i * 136
          return (
            <g key={name}>
              <g transform={onTop(0, 0, 0)}>
                <path className="iso-wire" d={`M${x} ${d + 56} V${d + 2}`} />
                <path className="iso-packet" d={`M${x} ${d + 56} V${d + 2}`} pathLength={100} style={{ animationDelay: `${-i * 0.6}s` }} />
              </g>
              <Label text={name} w={124} transform={onTop(x, d + 76, 0)} />
            </g>
          )
        })}

        {/* what each line makes, going out */}
        {OUT_ORDER.map((key, i) => {
          const line = lines.find((l) => l.key === key) as Line
          const y = d - 86 - i * 140
          return (
            <g key={key} data-line={key} className={`hs-out ${key === on ? "is-on" : ""}`}>
              <g transform={onTop(0, 0, 0)}>
                <path className="iso-wire" d={`M${w + 2} ${y} H${w + 56}`} />
                <path className="iso-packet" d={`M${w + 2} ${y} H${w + 56}`} pathLength={100} />
              </g>
              <Label text={line.makes} w={136} transform={onTopAcross(w + 76, y, 0)} />
            </g>
          )
        })}

        {/* the lines of work */}
        {DRAWN.map((key, n) => {
          const line = lines.find((l) => l.key === key) as Line
          const [x, y] = PLACE[key]
          const { a, b } = FOOT
          const last = line.slabs.length - 1
          return (
            <g
              key={key}
              data-line={key}
              className={`hs-line ${key === on ? "is-on" : ""}`}
              onMouseEnter={() => {
                setHeld(true)
                setOn(key)
              }}
              onMouseLeave={() => setHeld(false)}
            >
              <polygon className="hs-foot" points={pts(at(x - 12, y - 12, h), at(x + a + 12, y - 12, h), at(x + a + 12, y + b + 12, h), at(x - 12, y + b + 12, h))} />
              {/* its shadow on the base: the light comes from the front left, so it falls to the back right */}
              <polygon className="hs-cast" filter="url(#hs-soft)" points={pts(at(x + 10, y - 6, h), at(x + a + 34, y - 6, h), at(x + a + 34, y + b - 16, h), at(x + 10, y + b - 16, h))} />
              {line.slabs.map((slab, i) => {
                const z = h + i * (SLAB + GAP)
                return (
                  <g key={slab.name} className="hs-slab" style={{ ["--i" as string]: i, ["--n" as string]: n }} onClick={() => go(slab.href)}>
                    <title>{`${slab.name}, ${slab.domain.toLowerCase()}: open it`}</title>
                    <g className="hs-drop">
                      <Box x={x} y={y} z={z} a={a} b={b} h={SLAB} />
                      {/* the field the project is in, with the logo of the tech it is known by */}
                      <g transform={onLeft(x + 12, y + b, z + SLAB)}>
                        {/* the logo on a badge of its own, like an app's icon */}
                        <rect className="hs-badge" x={0} y={8} width={30} height={30} rx={8} />
                        <TechIcon name={slab.icon} x={5} y={13} size={20} className="hs-slab-icon" />
                        <text className="hs-slab-name" x={42} y={30}>
                          {slab.domain}
                        </text>
                      </g>
                      <g className="hs-vents" transform={onRight(x + a, y + b, z + SLAB)}>
                        <path d={`M16 23 H${b - 46}`} />
                        <circle cx={b - 22} cy={23} r={5} />
                      </g>
                      {i === last ? (
                        <g transform={onTop(x + a / 2, y + b / 2, z + SLAB)}>
                          <text className="hs-name" y={8} textAnchor="middle">
                            {line.name}
                          </text>
                          <text className="hs-count" y={40} textAnchor="middle">
                            {line.slabs.length} projects
                          </text>
                        </g>
                      ) : null}
                    </g>
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
