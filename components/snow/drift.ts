// Snow lying on something: a depth for every column along the top of it. It gathers there: flakes heap up where they
// land, it slumps wherever it is steeper than snow will stand, and the longer it snows the deeper it lies. A hand can
// brush it off, and a stretch of it can come away in lumps, which then fall (snowfall.ts). It is drawn on a small canvas that is a child of the thing it lies on, so it scrolls and moves with it
// and can never lag behind it.

export type Look = { snow: string; shade: string }

/** What it lies on, and how deep it gets there, in pixels. `step` is how wide a column is. */
export type Bed = {
  step: number
  width: number
  height: number
  most: number
  /** how far the thing goes down below its top at each column, where snow fills a notch in it and lies level across (tops.ts) */
  hollow?: Float32Array
  /** a step in the top higher than this is an edge that it ends at */
  cliff?: number
  /** a small thing, seen large: it is rounded off towards its ends, and its surface is smoother */
  round?: boolean
}
/** One stretch of it, as lines: x, y, x, y ... along its surface, and along its underside. */
export type Stretch = { upper: number[]; lower: number[] }

/** A lump that has come away: its middle on the canvas, and its size. */
export type Lump = { x: number; y: number; w: number; h: number }

export type Drift = {
  /** the thing has changed size: lie on its new top (the y of the top at each column, NaN where there is nothing) */
  fit(top: Float32Array, o: Bed): void
  /** the y of the snow's surface at x, on the canvas; NaN where there is nothing for it to lie on */
  surface(x: number): number
  /** some more lands at x: false if it is as deep there as it gets, and the flake falls past */
  land(x: number, amount: number): boolean
  /** brush it off around x; how much came away */
  brush(x: number, reach: number): number
  /** all of it from x to x comes away, in lumps */
  shed(from: number, to: number): Lump[]
  /** how much of it there is, 0 to about 1 */
  full(): number
  /** the thing has been shaken: this much of it comes off everywhere, 0 to 1. How much came away */
  shake(share: number): number
  /** its outline, for whoever draws something of the same shape (the sides of the snow on the letters of the hero) */
  outline(): Stretch[]
  /** whether it snows on it. `lies` is how much of it is lying from now on, 0 to 1; without that, what is there stays */
  cover(on: boolean, lies?: number): void
  /** time passes (a moment, or as long as it was out of sight): it gathers, slumps, and is drawn if it has changed */
  settle(dt: number, look: Look, dpr: number): void
  /** it has to be drawn again (the theme has changed) */
  touch(): void
}

/** The steepest that it stands: the rise from one column to the next, over the column's width. */
const STEEP = 1.15
/** The steepest side of a thing that any of it lies on. */
const LEDGE = 1.7
/** How much of the depth it could have it gathers to by itself; flakes heap it up over that. */
const LIES = 0.8
/** The seconds in which it gathers most of that: after so long it lacks a third of it, after twice as long a seventh. */
export const GATHERS = 15

/** A smooth wander between 0 and 1, always the same for the same place, on the server and in every browser. */
export function wander(x: number, seed: number) {
  const at = (i: number) => {
    let h = Math.imul(i, 374761393) + Math.imul(seed, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const i = Math.floor(x)
  const f = x - i
  const t = f * f * (3 - 2 * f)
  return at(i) + (at(i + 1) - at(i)) * t
}

/** `lies` is how much of it is lying to begin with, 0 to 1. */
export function createDrift(canvas: HTMLCanvasElement, seed: number, lies0 = 1): Drift {
  let top: Float32Array = new Float32Array(0)
  let deep: Float32Array = new Float32Array(0)
  /** the deepest it gets at each column: it varies along the thing, and is nothing where that is too steep to lie on */
  let limit: Float32Array = new Float32Array(0)
  let step = 3
  let width = 0
  let height = 0
  let most = 12
  let hollow: Float32Array | null = null
  let cliff = Infinity
  let round = false
  let turn = 0
  let ticks = 0
  let on = true
  let dirty = false
  let slumping = 0 // turns it may still need to finish slumping
  let passed = 0 // seconds since it last gathered a little
  let start = lies0

  const lies = (i: number) => i >= 0 && i < top.length && top[i] === top[i]
  /** whether the thing goes on from column i to column j beside it, without a step in it */
  const joins = (i: number, j: number) => lies(j) && Math.abs(top[j] - top[i]) <= cliff
  /** the y that it is filled to at a column, before what lies on top of that: a notch fills up first */
  const floor = (i: number) => (hollow && hollow[i] > 0 ? top[i] + hollow[i] * (1 - Math.min(1, deep[i] / (limit[i] * 0.4 || 1))) : top[i])
  const column = (x: number) => Math.floor(x / step)

  /** Snow slides down from a column that stands too far above the next one. True while any is moving. */
  const slump = () => {
    const n = top.length
    const rise = STEEP * step
    let slid = false
    const pass = (i: number, j: number) => {
      if (!lies(i) || deep[i] <= 0) return
      if (!lies(j) || top[j] - top[i] > cliff) {
        // the end of the thing: nothing holds it there, so it rounds off
        const keep = most * 0.4
        if (deep[i] > keep + 0.05) {
          deep[i] += (keep - deep[i]) * 0.5
          slid = true
        }
        return
      }
      const over = floor(j) - deep[j] - (floor(i) - deep[i]) - rise
      if (over > 0.05) {
        const go = Math.min(deep[i], over * 0.5)
        deep[i] -= go
        // where it is too steep to lie, or as deep as it gets, the rest falls off
        deep[j] = Math.min(Math.max(deep[j], limit[j]), deep[j] + go)
        slid = true
      }
    }
    for (let i = 0; i < n; i++) {
      pass(i, i + 1)
      pass(n - 1 - i, n - 2 - i)
    }
    return slid
  }

  /** In a notch it lies as full at one column as at the next. */
  const level = (hollow: Float32Array) => {
    const full = (i: number) => (lies(i) && limit[i] > 0.1 ? deep[i] / limit[i] : -1)
    let was = full(0)
    for (let i = 1; i < deep.length - 1; i++) {
      const here = full(i), next = full(i + 1)
      if (hollow[i] > 0.5 && here >= 0) {
        const a = was < 0 ? here : was, b = next < 0 ? here : next
        deep[i] = limit[i] * Math.max(here, (a + here + b) / 3, Math.min(a, b))
      }
      was = here
    }
  }

  /** One stretch of it: a soft top, and an underside that hangs over the edge in rounded lobes. */
  const edges = (from: number, to: number): Stretch => {
    const upper: number[] = []
    const lower: number[] = []
    for (let i = from; i <= to; i++) {
      const x = i * step + step / 2
      const a = Math.max(from, i - 1), b = Math.min(to, i + 1)
      const d = (deep[a] + deep[i] * 2 + deep[b]) / 4
      const y = (top[a] + top[i] * 2 + top[b]) / 4
      const lobe = Math.pow(wander(x / (most * 1.15), seed + 3), 1.4)
      const up = hollow ? (floor(a) + floor(i) * 2 + floor(b)) / 4 : y
      upper.push(x, up - d)
      lower.push(x, y + (hollow ? hollow[i] : 0) + Math.min(d, most * 0.8) * (0.1 + 0.62 * lobe))
    }
    if (round) {
      const y = upper.filter((_, k) => k & 1), n = y.length
      for (let k = 0; k < n; k++) {
        const w = Math.min(3, k, n - 1 - k) // less at the ends, which stay where they are
        let sum = 0, all = 0
        for (let j = -w; j <= w; j++) {
          sum += y[k + j] * (w + 1 - Math.abs(j))
          all += w + 1 - Math.abs(j)
        }
        upper[k * 2 + 1] = sum / all
      }
    }
    return { upper, lower }
  }
  /** Every stretch of it: from one end, or edge, to the next. */
  const stretches = () => {
    const out: Stretch[] = []
    const has = (i: number) => lies(i) && deep[i] > 0.6
    for (let i = 0; i < top.length; ) {
      if (!has(i)) {
        i++
        continue
      }
      const from = i++
      while (has(i) && joins(i - 1, i)) i++
      if (i - from > 2) out.push(edges(from, i - 1))
    }
    return out
  }

  const paint = (g: CanvasRenderingContext2D, { upper, lower }: Stretch, look: Look) => {
    const n = upper.length
    const path = new Path2D()
    const midway = (p: number[], k: number, j: number) => path.quadraticCurveTo(p[k], p[k + 1], (p[k] + p[j]) / 2, (p[k + 1] + p[j + 1]) / 2)
    path.moveTo(lower[0], lower[1])
    // rounded over at each end, a little past the thing itself
    path.quadraticCurveTo(lower[0] - step * 0.9, (lower[1] + upper[1]) / 2, upper[0], upper[1])
    for (let k = 2; k < n; k += 2) midway(upper, k - 2, k)
    path.lineTo(upper[n - 2], upper[n - 1])
    path.quadraticCurveTo(lower[n - 2] + step * 0.9, (lower[n - 1] + upper[n - 1]) / 2, lower[n - 2], lower[n - 1])
    for (let k = n - 2; k > 0; k -= 2) midway(lower, k, k - 2)
    path.closePath()
    // two flat tones, like everything else here: the shaded one shows along the underside
    g.fillStyle = look.shade
    g.fill(path)
    g.save()
    g.clip(path)
    g.translate(-most * 0.05, -Math.max(1.5, most * 0.19))
    g.fillStyle = look.snow
    g.fill(path)
    g.restore()
  }

  const draw = (look: Look, dpr: number) => {
    const g = canvas.getContext("2d")
    if (!g) return
    const w = Math.round(width * dpr), h = Math.round(height * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    for (const s of stretches()) paint(g, s, look)
  }

  return {
    fit(newTop, o) {
      const same = o.width === width && o.step === step && deep.length === newTop.length
      const was = deep
      top = newTop
      step = o.step
      width = o.width
      height = o.height
      most = o.most
      hollow = o.hollow ?? null
      cliff = o.cliff ?? Infinity
      round = o.round ?? false
      const n = top.length
      deep = new Float32Array(n)
      limit = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (!lies(i)) continue
        const x = i * step
        // mounds and hollows along it, broad ones with small ones on them
        const mound = (0.36 + 0.64 * wander(x / (most * 5), seed)) * (0.8 + 0.2 * wander(x / (most * 1.7), seed + 7))
        // none on a side that is too steep
        const l = joins(i, i - 2) ? top[i - 2] : top[i], r = joins(i, i + 2) ? top[i + 2] : top[i]
        const slope = Math.abs(r - l) / (4 * step)
        limit[i] = most * mound * Math.min(1, Math.max(0, (LEDGE - slope) / 0.8))
      }
      if (round) {
        // how far each column is from the nearest place that has none, up to a little more than it is deep
        const far = new Float32Array(n)
        const reach = most * 1.3
        for (let i = 0, run = 0; i < n; i++) far[i] = run = limit[i] > most * 0.08 && (!i || joins(i, i - 1)) ? run + step : 0
        for (let i = n - 1, run = 0; i >= 0; i--) far[i] = Math.min(far[i], (run = limit[i] > most * 0.08 && (i === n - 1 || joins(i, i + 1)) ? run + step : 0))
        for (let i = 0; i < n; i++) limit[i] *= Math.sqrt(1 - (1 - Math.min(1, far[i] / reach)) ** 2)
      }
      for (let i = 0; i < n; i++) if (lies(i)) deep[i] = same ? was[i] : on ? limit[i] * LIES * start : 0
      for (let k = 0; k < 60 && slump(); k++);
      slumping = 6
      dirty = true
    },
    surface(x) {
      const i = column(x)
      return lies(i) ? floor(i) - deep[i] : NaN
    },
    land(x, amount) {
      const mid = column(x)
      if (!on || !lies(mid) || deep[mid] >= limit[mid]) return false
      // a flake spreads over the columns either side of where it lands
      for (let k = -3; k <= 3; k++) {
        const i = mid + k
        if (lies(i)) deep[i] = Math.min(Math.max(deep[i], limit[i]), deep[i] + amount * (1 - Math.abs(k) / 4))
      }
      slumping = Math.max(slumping, 4)
      dirty = true
      return true
    },
    brush(x, reach) {
      const mid = column(x)
      const span = Math.ceil(reach / step)
      let off = 0
      for (let i = mid - span; i <= mid + span; i++) {
        if (!lies(i)) continue
        const go = deep[i] * Math.min(1, (1 - Math.abs(i - mid) / (span + 1)) * 1.5)
        deep[i] -= go
        off += go * step
      }
      if (off > 0.5) {
        slumping = Math.max(slumping, 10)
        dirty = true
      }
      return off
    },
    shake(share) {
      let off = 0
      for (let i = 0; i < deep.length; i++) {
        // it breaks away in lumps, so not evenly
        const go = deep[i] * Math.min(1, share * (0.4 + 1.2 * wander((i * step) / (most * 1.5), seed + 11 + turn)))
        deep[i] -= go
        off += go * step
      }
      if (off > 0.5) {
        slumping = Math.max(slumping, 6)
        dirty = true
      }
      return off
    },
    shed(from, to) {
      const out: Lump[] = []
      const end = Math.min(top.length, Math.ceil(to / step))
      for (let i = Math.max(0, Math.floor(from / step)); i < end; ) {
        if (!lies(i) || deep[i] < 0.6) {
          if (lies(i)) deep[i] = 0
          i++
          continue
        }
        // about as long as it is deep, or twice that, and never two alike
        const long = Math.max(3, Math.round((most * (0.8 + 1.5 * wander(i * 0.7, seed + 31))) / step))
        const first = i
        let sum = 0, high = Infinity
        for (; i < Math.min(end, first + long) && lies(i) && deep[i] >= 0.6; i++) {
          sum += deep[i]
          high = Math.min(high, floor(i) - deep[i])
          deep[i] = 0
        }
        const n = i - first, h = (sum / n) * 1.35 // (with what hung over the edge)
        out.push({ x: (first + n / 2) * step, y: high + h / 2, w: n * step, h })
      }
      if (out.length) {
        slumping = Math.max(slumping, 10)
        dirty = true
      }
      return out
    },
    full() {
      let sum = 0, all = 0
      for (let i = 0; i < deep.length; i++) {
        sum += deep[i]
        all += limit[i]
      }
      return all ? sum / (all * LIES) : 0
    },
    outline: stretches,
    cover(want, share) {
      on = want
      passed = 0
      if (share === undefined) return
      start = share
      for (let i = 0; i < deep.length; i++) deep[i] = limit[i] * LIES * share
      slumping = 6
      dirty = true
    },
    touch() {
      dirty = true
    },
    settle(dt, look, dpr) {
      passed += dt
      // a little at a time, to save drawing it
      if (on && passed >= 0.2) {
        const share = 1 - Math.exp(-passed / GATHERS)
        passed = 0
        ticks++
        for (let i = 0; i < deep.length; i++) {
          const lacks = limit[i] * LIES - deep[i]
          if (lacks < 0.12) continue
          // more of it comes down here than there, and the next time it is the other way round (a notch fills up evenly)
          const here = hollow && hollow[i] > 0.5 ? 1 : 2 * wander((i * step) / (most * 1.2), seed + 41 + ticks)
          deep[i] += Math.min(lacks, lacks * share * here)
          dirty = true
        }
        if (dirty && hollow) level(hollow)
        if (dirty) slumping = Math.max(slumping, 1)
      }
      if (slumping > 0) {
        slumping -= 1
        if (slump()) slumping = Math.max(slumping, 1)
        dirty = true
      }
      if (!dirty) return
      dirty = false
      turn++
      draw(look, dpr)
    },
  }
}

/** The top of a box with rounded corners, a height for each column of it: `above` is how far down the canvas the box starts. */
export function boxTop(width: number, step: number, above: number, radius: number) {
  const top = new Float32Array(Math.ceil(width / step))
  for (let i = 0; i < top.length; i++) {
    const x = i * step + step / 2
    const edge = Math.min(x, width - x)
    // it stops short of where the corner turns down
    if (edge < radius * 0.22) top[i] = NaN
    else top[i] = above + (edge < radius ? radius - Math.sqrt(radius * radius - (radius - edge) ** 2) : 0)
  }
  return top
}
