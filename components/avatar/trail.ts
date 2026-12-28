// The path my avatar walks, ported from the cheetah's road on the AI Cortex landing page: straight
// stretches joined by quarter turns, through corners the page gives it, with the scroll position at
// which it should be at each corner. Between them its place along the path is a smooth, monotone
// function of the scroll, so it walks evenly however the page is scrolled.
//
// The path is part of the page (an SVG that scrolls with it), not of the avatar's canvas: the way
// ahead is drawn as a faint dotted line, and the way it has come in solid, as it goes; or, where there is
// snow on the ground, as the prints of its boots.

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
/** How far apart its feet fall, and how big it is. */
type Stride = { step: number; size: number }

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

/** The print of a right boot, pointing along x and 1 long: the sole, fuller on the outside, and the heel. */
const PRINT =
  "M-0.09 -0.105C0.03 -0.115 0.12 -0.185 0.27 -0.185C0.42 -0.185 0.5 -0.115 0.5 -0.025C0.5 0.1 0.36 0.185 0.2 0.185C0.07 0.185 0 0.13 -0.09 0.115Z" +
  "M-0.17 -0.11C-0.3 -0.15 -0.5 -0.14 -0.5 0C-0.5 0.14 -0.3 0.15 -0.17 0.115Z"

/**
 * The road drawn into the page: the way ahead as a faint dotted line, the way come in solid, or as footprints.
 * (Its colours are the stylesheet's.)
 */
export function createTrail({ prints = false }: { prints?: boolean } = {}) {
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
  // The footprints: the ones it makes coming in to where it first stands, in the hero, and the ones along the road. Each
  // is shown once the walker has gone past it.
  type Print = { el: SVGGElement; at: number; shown: boolean }
  let inbound: Print[] = []
  let way = -1 // the way it comes in: from the right edge of the window, or from where it got off its Bullet, on the left
  let steps: Print[] = []
  let side = 1
  const print = (x: number, y: number, dx: number, dy: number, size: number, at: number): Print => {
    side = -side
    // Left and right of the way it is going, and lying on ground seen from above at a slant: across the page
    // that is nearly edge on, down the margin it is more as on a map.
    const flat = 0.58 + 0.42 * Math.abs(dy)
    const out = side * size * 0.15
    const long = size * 0.52
    const el = make("g", {}, come)
    const press = (kind: string, off: number) =>
      make("path", {
        class: kind,
        d: PRINT,
        transform: `translate(${(x - dy * out + off).toFixed(1)} ${(y + dx * out * flat + off).toFixed(1)}) scale(1 ${flat.toFixed(2)}) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)}) scale(${long.toFixed(1)} ${(long * side).toFixed(1)})`,
      }, el)
    // the light comes from above on the left, so it is the far lip of the print that catches it
    press("print-edge", Math.max(0.8, size * 0.03))
    press("print", 0)
    el.style.display = "none"
    return { el, at, shown: false }
  }
  const show = (p: Print, on: boolean) => {
    if (on === p.shown) return
    p.shown = on
    p.el.style.display = on ? "" : "none"
  }

  return {
    /**
     * Lay the road out again, after the page has changed shape. `stride` is how far apart its feet fall at a
     * distance along the road, and how big it is there. `first` is where it first stands, and what it came from, if not
     * from the edge of the window.
     */
    layout(road: Road, width: number, height: number, stride: (along: number) => Stride, first?: Stride & { x: number; y: number; from?: { x: number; y: number } }) {
      svg.setAttribute("width", String(width))
      svg.setAttribute("height", String(height))
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`)
      ahead.setAttribute("d", road.d)
      come.replaceChildren()
      const out = { x: 0, y: 0, dx: 0, dy: 0 }
      if (prints) {
        inbound = []
        steps = []
        if (!road.total) return
        if (first) {
          const { x: sx, y: sy, step, size, from } = first
          way = from ? 1 : -1
          if (from) for (let x = from.x + step * 0.5; x < sx - step * 0.8; x += step) inbound.push(print(x, from.y + ((sy - from.y) * (x - from.x)) / (sx - from.x), 1, 0, size, x))
          else for (let x = width + step; x > sx + step * 0.6; x -= step) inbound.push(print(x, sy, -1, 0, size, x))
        }
        for (let s = 0; s < road.total - 4; ) {
          const p = roadPoint(road, s, out)
          const { step, size } = stride(s)
          steps.push(print(p.x, p.y, p.dx, p.dy, size, s))
          s += step
        }
        return
      }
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
    /** draw the road in as far as the walker has come; `x` is where it is on the window's width while it is walking in to where it first stands, null otherwise */
    draw(travelled: number, x: number | null) {
      if (x !== null) for (const p of inbound) if (!p.shown && (x - p.at) * way > 2) show(p, true)
      for (const p of steps) show(p, p.at < travelled - 3)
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
