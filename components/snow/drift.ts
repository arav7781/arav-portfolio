// Snow lying on something: a depth for every column along the top of it. Flakes add to it where they land, it
// slumps wherever it is steeper than snow will stand, a hand can brush it off, and it fills in again while it
// snows. It is drawn on a small canvas that is a child of the thing it lies on, so it scrolls and moves with it
// and can never lag behind it.

export type Look = { snow: string; shade: string }

export type Drift = {
  /** how wide the thing is, in pixels */
  readonly width: number
  /** the thing has changed size: lie on its new top (the y of the top at each column, NaN where there is nothing) */
  fit(top: Float32Array, o: { step: number; width: number; height: number; most: number }): void
  /** the y of the snow's surface at x, on the canvas; NaN where there is nothing for it to lie on */
  surface(x: number): number
  /** some more lands at x: false if it is as deep there as it gets, and the flake falls past */
  land(x: number, amount: number): boolean
  /** brush it off around x; how much came away */
  brush(x: number, reach: number): number
  /** whether there should be any: it melts away or builds up over a second or so, or at once */
  cover(on: boolean, atOnce?: boolean): void
  /** a moment passes: it slumps, fills in, melts, and is drawn if it has changed */
  settle(dt: number, look: Look, dpr: number): void
  /** it has to be drawn again (the theme has changed) */
  touch(): void
}

/** The steepest that it stands: the rise from one column to the next, over the column's width. */
const STEEP = 1.15
/** How much of the depth it could have it starts with, and fills back in to. */
const LIES = 0.8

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

export function createDrift(canvas: HTMLCanvasElement, seed: number): Drift {
  let top: Float32Array = new Float32Array(0)
  let deep: Float32Array = new Float32Array(0)
  /** the deepest it gets at each column: it varies along the thing, and is nothing where that is too steep to lie on */
  let limit: Float32Array = new Float32Array(0)
  let step = 3
  let width = 0
  let height = 0
  let most = 12
  let on = true
  let dirty = false
  let slumping = 0 // turns it may still need to finish slumping
  let fill = 0 // seconds until it next fills in or melts a little

  const lies = (i: number) => i >= 0 && i < top.length && top[i] === top[i]
  const column = (x: number) => Math.floor(x / step)

  /** Snow slides down from a column that stands too far above the next one. True while any is moving. */
  const slump = () => {
    const n = top.length
    const rise = STEEP * step
    let slid = false
    const pass = (i: number, j: number) => {
      if (!lies(i) || deep[i] <= 0) return
      if (!lies(j)) {
        // the end of the thing: nothing holds it there, so it rounds off
        const keep = most * 0.4
        if (deep[i] > keep + 0.05) {
          deep[i] += (keep - deep[i]) * 0.5
          slid = true
        }
        return
      }
      const over = top[j] - deep[j] - (top[i] - deep[i]) - rise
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

  /** One stretch of it: a soft top, and an underside that hangs over the edge in rounded lobes. */
  const blanket = (g: CanvasRenderingContext2D, from: number, to: number, look: Look) => {
    const upper: number[] = []
    const lower: number[] = []
    for (let i = from; i <= to; i++) {
      const x = i * step + step / 2
      const a = Math.max(from, i - 1), b = Math.min(to, i + 1)
      const d = (deep[a] + deep[i] * 2 + deep[b]) / 4
      const y = (top[a] + top[i] * 2 + top[b]) / 4
      const lobe = Math.pow(wander(x / (most * 1.15), seed + 3), 1.4)
      upper.push(x, y - d)
      lower.push(x, y + Math.min(d, most * 0.8) * (0.1 + 0.62 * lobe))
    }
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
    const has = (i: number) => lies(i) && deep[i] > 0.6
    for (let i = 0; i < top.length; ) {
      if (!has(i)) {
        i++
        continue
      }
      const from = i
      while (has(i)) i++
      if (i - from > 2) blanket(g, from, i - 1, look)
    }
  }

  return {
    get width() {
      return width
    },
    fit(newTop, o) {
      const same = o.width === width && o.step === step && deep.length === newTop.length
      const was = deep
      top = newTop
      step = o.step
      width = o.width
      height = o.height
      most = o.most
      const n = top.length
      deep = new Float32Array(n)
      limit = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (!lies(i)) continue
        const x = i * step
        // mounds and hollows along it, broad ones with small ones on them
        const mound = (0.42 + 0.58 * wander(x / (most * 5.5), seed)) * (0.82 + 0.18 * wander(x / (most * 1.7), seed + 7))
        // none on a side that is too steep
        const l = lies(i - 2) ? top[i - 2] : top[i], r = lies(i + 2) ? top[i + 2] : top[i]
        const slope = Math.abs(r - l) / (4 * step)
        limit[i] = most * mound * Math.min(1, Math.max(0, (1.7 - slope) / 0.8))
        deep[i] = same ? was[i] : on ? limit[i] * LIES : 0
      }
      for (let k = 0; k < 60 && slump(); k++);
      slumping = 6
      dirty = true
    },
    surface(x) {
      const i = column(x)
      return lies(i) ? top[i] - deep[i] : NaN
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
    cover(want, atOnce) {
      on = want
      fill = 0
      if (!atOnce) return
      for (let i = 0; i < deep.length; i++) deep[i] = on ? limit[i] * LIES : 0
      slumping = 6
      dirty = true
    },
    touch() {
      dirty = true
    },
    settle(dt, look, dpr) {
      fill -= dt
      if (fill <= 0) {
        let changed = false
        // melting is quick and smooth; filling in is slow, and done a little at a time to save drawing it
        for (let i = 0; i < deep.length; i++) {
          if (on ? deep[i] < limit[i] * LIES - 0.35 : deep[i] > 0) {
            deep[i] = on ? deep[i] + (limit[i] * LIES - deep[i]) * 0.03 : deep[i] < 0.3 ? 0 : deep[i] * (1 - Math.min(0.5, dt * 4.5))
            changed = true
          }
        }
        fill = on ? 0.3 : 0
        if (changed) dirty = true
      }
      if (slumping > 0) {
        slumping -= 1
        if (slump()) slumping = Math.max(slumping, 1)
        dirty = true
      }
      if (!dirty) return
      dirty = false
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
