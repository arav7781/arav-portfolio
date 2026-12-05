// The path my avatar walks, ported from the cheetah's road on the AI Cortex landing page: straight
// stretches joined by quarter turns, through corners the page gives it, with the scroll position at
// which it should be at each corner. Between them its place along the path is a smooth, monotone
// function of the scroll, so it walks evenly however the page is scrolled.
//
// The path is part of the page (an SVG that scrolls with it), not of the avatar's canvas: the way
// ahead is drawn as a faint dotted line, and the way it has come in solid, as it goes.

/** a straight stretch, or the quarter turn between two of them */
type Part =
  | { arc: false; from: number; len: number; x: number; y: number; dx: number; dy: number }
  | { arc: true; from: number; len: number; cx: number; cy: number; r: number; ix: number; iy: number; ox: number; oy: number }

export type Road = {
  parts: Part[]
  /** [scroll position, distance along the road, speed there]: where on the road the page wants the walker */
  keys: [number, number, number][]
  total: number
  /** the distance at which the last stretch begins: the run in to where the walker stands at the end */
  finale: number
  /** the whole road as an SVG path */
  d: string
  /** how far along the road each corner is */
  marks: number[]
}

const NS = "http://www.w3.org/2000/svg"

export type Corner = { x: number; y: number; at: number }

/**
 * A road through corners in page coordinates, each with the scroll position at which the walker should
 * be there. `ride` (0 the top of the window, 1 the foot) keeps it riding at one height of the window on a
 * long straight down the page.
 */
export function roadThrough(corners: Corner[], o: { radius: number; view: number; maxScroll: number; ride?: number }): Road {
  // ---- the road itself: straight stretches joined by quarter turns ----
  const parts: Part[] = []
  const at: number[] = [0] // how far along the road each corner is
  let d = `M${corners[0].x} ${corners[0].y}`
  let total = 0
  let px = corners[0].x, py = corners[0].y
  const straight = (tx: number, ty: number) => {
    const len = Math.abs(tx - px) + Math.abs(ty - py)
    if (len > 0.01) {
      parts.push({ arc: false, from: total, len, x: px, y: py, dx: (tx - px) / len, dy: (ty - py) / len })
      total += len
      d += `L${tx} ${ty}`
    }
    px = tx
    py = ty
  }
  for (let i = 1; i < corners.length; i++) {
    const c = corners[i], was = corners[i - 1]
    if (i === corners.length - 1) {
      straight(c.x, c.y)
      at.push(total)
      break
    }
    const next = corners[i + 1]
    const inLen = Math.abs(c.x - was.x) + Math.abs(c.y - was.y)
    const outLen = Math.abs(next.x - c.x) + Math.abs(next.y - c.y)
    const ix = (c.x - was.x) / inLen, iy = (c.y - was.y) / inLen
    const ox = (next.x - c.x) / outLen, oy = (next.y - c.y) / outLen
    const r = Math.max(1, Math.floor(Math.min(o.radius, inLen / 2, outLen / 2)))
    straight(c.x - ix * r, c.y - iy * r)
    const len = (r * Math.PI) / 2
    parts.push({ arc: true, from: total, len, cx: px + ox * r, cy: py + oy * r, r, ix, iy, ox, oy })
    at.push(total + len / 2)
    total += len
    px = c.x + ox * r
    py = c.y + oy * r
    d += `A${r} ${r} 0 0 ${ix * oy - iy * ox > 0 ? 1 : 0} ${px} ${py}`
  }

  // ---- when it is where ----
  // The page can only be scrolled forwards along the road, the walker never has to go more than a
  // few times faster than the page, and it must have arrived before the page runs out.
  const keys: [number, number, number][] = []
  corners.forEach((c, i) => {
    keys.push([c.at, at[i], 0])
    // On a long straight down the page it does not hang at the foot of the window: it comes up
    // to ride part of the way up it, and drops back as the straight ends.
    const next = corners[i + 1]
    if (!next || o.ride === undefined || next.x !== c.x || at[i + 1] - at[i] < o.view * 1.6) return
    const alongAt = (scroll: number) => at[i] + (scroll + o.view * o.ride! - c.y)
    const up = c.at + o.view * 0.5, down = next.at - o.view * 0.5
    if (down > up + 60 && alongAt(up) > at[i] + 20 && alongAt(down) < at[i + 1] - 20) keys.push([up, alongAt(up), 0], [down, alongAt(down), 0])
  })
  for (let i = 1; i < keys.length; i++) keys[i][0] = Math.max(keys[i][0], keys[i - 1][0] + Math.max(24, (keys[i][1] - keys[i - 1][1]) / 6))
  const lastKey = keys.length - 1
  keys[lastKey][0] = Math.max(keys[0][0] + 24 * lastKey, Math.min(keys[lastKey][0], o.maxScroll - 12))
  for (let i = lastKey - 1; i > 0; i--) keys[i][0] = Math.min(keys[i][0], keys[i + 1][0] - 24)
  // its speed at each key, chosen so that it gathers and eases between them instead of lurching
  // (a monotone cubic through the keys); it starts from rest and arrives at rest
  for (let i = 1; i < lastKey; i++) {
    const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0]
    const s0 = (keys[i][1] - keys[i - 1][1]) / h0, s1 = (keys[i + 1][1] - keys[i][1]) / h1
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0
    keys[i][2] = s0 > 0 && s1 > 0 ? (w0 + w1) / (w0 / s0 + w1 / s1) : 0
  }

  return { parts, keys, total, finale: at[Math.max(0, at.length - 2)], d, marks: at }
}

/** How far along the road the page wants the walker, for a scroll position. */
export function roadAt(road: Road, scroll: number): number {
  const k = road.keys
  if (scroll <= k[0][0]) return 0
  for (let i = 1; i < k.length; i++) {
    if (scroll <= k[i][0]) {
      const h = k[i][0] - k[i - 1][0]
      const t = (scroll - k[i - 1][0]) / h
      const t2 = t * t, t3 = t2 * t
      return (2 * t3 - 3 * t2 + 1) * k[i - 1][1] + (t3 - 2 * t2 + t) * h * k[i - 1][2] + (3 * t2 - 2 * t3) * k[i][1] + (t3 - t2) * h * k[i][2]
    }
  }
  return road.total
}

/** The point a distance along the road, and the direction the road runs there. */
export function roadPoint(road: Road, along: number, out: { x: number; y: number; dx: number; dy: number }) {
  const s = Math.min(Math.max(along, 0), road.total)
  const parts = road.parts
  let p = parts[parts.length - 1]
  for (let i = 0; i < parts.length; i++) {
    if (s <= parts[i].from + parts[i].len) {
      p = parts[i]
      break
    }
  }
  const u = Math.min(Math.max(s - p.from, 0), p.len)
  if (p.arc) {
    const a = u / p.r
    const cos = Math.cos(a), sin = Math.sin(a)
    out.x = p.cx + p.r * (p.ix * sin - p.ox * cos)
    out.y = p.cy + p.r * (p.iy * sin - p.oy * cos)
    out.dx = p.ix * cos + p.ox * sin
    out.dy = p.iy * cos + p.oy * sin
  } else {
    out.x = p.x + p.dx * u
    out.y = p.y + p.dy * u
    out.dx = p.dx
    out.dy = p.dy
  }
  return out
}

/** The road drawn into the page: the way ahead as a faint dotted line, the way come in solid. (Its colours are the stylesheet's.) */
export function createTrail() {
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>, parent: Element) => {
    const el = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    parent.appendChild(el)
    return el
  }
  const svg = document.createElementNS(NS, "svg")
  svg.setAttribute("class", "p-trail")
  svg.setAttribute("aria-hidden", "true")
  const ahead = make("path", { class: "ahead" }, svg)
  const come = make("g", {}, svg)
  document.body.appendChild(svg)

  // Each stretch is a path of its own, so drawing the road in only ever repaints the stretch
  // the walker is on, however long the page is.
  let pieces: { from: number; len: number; glow: SVGPathElement; line: SVGPathElement; drawn: number }[] = []

  return {
    /** lay the road out again, after the page has changed shape */
    layout(road: Road, width: number, height: number) {
      svg.setAttribute("width", String(width))
      svg.setAttribute("height", String(height))
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`)
      ahead.setAttribute("d", road.d)
      come.replaceChildren()
      const out = { x: 0, y: 0, dx: 0, dy: 0 }
      pieces = road.parts.map((p) => {
        const a = roadPoint(road, p.from + 0.001, out)
        let d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)}`
        const b = roadPoint(road, p.from + p.len - 0.001, out)
        d += p.arc ? `A${p.r} ${p.r} 0 0 ${p.ix * p.oy - p.iy * p.ox > 0 ? 1 : 0} ${b.x.toFixed(1)} ${b.y.toFixed(1)}` : `L${b.x.toFixed(1)} ${b.y.toFixed(1)}`
        const dash = `${p.len.toFixed(1)} ${(p.len + 8).toFixed(1)}`
        const glow = make("path", { class: "glow", d, "stroke-dasharray": dash }, come)
        const line = make("path", { class: "line", d, "stroke-dasharray": dash }, come)
        glow.style.display = line.style.display = "none"
        return { from: p.from, len: p.len, glow, line, drawn: 0 }
      })
    },
    /** draw the road in as far as the walker has come */
    draw(travelled: number) {
      for (const piece of pieces) {
        const to = Math.round(Math.min(Math.max(travelled - piece.from, 0), piece.len) * 2) / 2
        if (to === piece.drawn) continue
        piece.drawn = to
        const display = to > 0 ? "" : "none"
        const offset = String(piece.len - to)
        for (const path of [piece.glow, piece.line]) {
          path.style.display = display
          path.style.strokeDashoffset = offset
        }
      }
    },
    dispose() {
      svg.remove()
    },
  }
}

export type Trail = ReturnType<typeof createTrail>
