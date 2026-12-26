import type { Look } from "./drift"

// Snow that has come away from what it was lying on. It falls in front of the page, on a canvas of its own: lumps that
// tumble, crumble as they go and burst when they come down, and the powder that is thrown up. The canvas has a size only
// while there is something on it.

type Falling = { x: number; y: number; w: number; h: number; round: number; vx: number; vy: number; turn: number; spin: number; shape: number; look: Look; left: number; dust: number }
type Dust = { x: number; y: number; vx: number; vy: number; size: number; life: number; look: Look; heavy: boolean }

const PULL = 1500 // how fast it gathers speed on its way down, in pixels a second, every second
const SHAPES = 4
const MOST = 420 // lumps in the air at once, and as much dust again
const TAU = Math.PI * 2

/** A lump of snow in two flat tones, 64 by 64, like the snow that it was part of. */
function drawn(look: Look, shape: number, edge: string) {
  const c = document.createElement("canvas")
  c.width = c.height = 72
  const g = c.getContext("2d")!
  g.translate(36, 36)
  const path = new Path2D()
  const n = 9
  const at = (i: number) => {
    const a = (i / n) * TAU, r = 25 + 6 * Math.sin(i * 2.4 + shape * 1.9) + (i % n === shape ? 3 : 0)
    return [Math.cos(a) * r, Math.sin(a) * r]
  }
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(i % n), [u, v] = at((i + 1) % n)
    if (i) path.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2)
    else path.moveTo((x + u) / 2, (y + v) / 2)
  }
  path.closePath()
  g.save()
  g.shadowColor = edge
  g.shadowBlur = 5
  g.fillStyle = look.shade
  g.fill(path)
  g.restore()
  g.clip(path)
  g.translate(-3, -8)
  g.fillStyle = look.snow
  g.fill(path)
  return c
}

export type Lumps = ReturnType<typeof createLumps>

export function createLumps(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d")
  let width = 1, height = 1, dpr = 1
  const falling: Falling[] = []
  const dust: Dust[] = []
  const art = new Map<string, HTMLCanvasElement[]>()
  let edge = "transparent"
  let empty = true

  const picture = (look: Look, shape: number) => {
    const key = look.snow + look.shade
    let set = art.get(key)
    if (!set) art.set(key, (set = Array.from({ length: SHAPES }, (_, i) => drawn(look, i, edge))))
    return set[shape]
  }
  const puff = (x: number, y: number, vx: number, vy: number, size: number, look: Look, life = 0.35 + Math.random() * 0.45, heavy = true) => {
    if (dust.length < MOST) dust.push({ x, y, vx, vy, size, life, look, heavy })
  }
  const burst = (l: Falling, up: number) => {
    const n = Math.min(7, 2 + Math.round((l.w * l.h) / 60))
    for (let i = 0; i < n; i++) puff(l.x + (Math.random() - 0.5) * l.w, l.y, (Math.random() - 0.5) * 190 + l.vx * 0.3, -up * (0.3 + Math.random()), 2.5 + Math.random() * Math.min(7, l.h * 0.6), l.look)
  }

  return {
    size(w: number, h: number, d: number) {
      width = w
      height = h
      dpr = d
      empty = true
      canvas.width = canvas.height = 0
    },
    /** The theme has changed: the edge that shows it against a pale page. */
    look(shadow: string) {
      edge = shadow
      art.clear()
    },
    puff,
    /** Let a lump go, its middle at (x, y) on the window. */
    drop(x: number, y: number, w: number, h: number, vx: number, vy: number, look: Look) {
      if (falling.length >= MOST) return
      falling.push({
        x, y, vx, vy, look,
        w: Math.max(4, w), h: Math.max(3.5, h),
        round: Math.sqrt(Math.max(4, w) * Math.max(3.5, h)) * 1.12,
        turn: 0,
        spin: (Math.random() - 0.5) * 7 + vx * 0.012,
        shape: Math.floor(Math.random() * SHAPES),
        // how far it falls before it has gone to powder: a big one further
        left: 260 + Math.random() * 420 + w * 9,
        dust: Math.random() * 0.1,
      })
    },
    busy: () => falling.length + dust.length > 0,
    /** `floor` is where it comes down at x, and `lands` is told of each that does. */
    move(dt: number, scrolled: number, floor: (x: number) => number, lands: (x: number, much: number) => void) {
      for (let i = falling.length - 1; i >= 0; i--) {
        const l = falling[i]
        l.vy += PULL * dt
        l.vx *= Math.exp(-dt * 0.9)
        l.x += l.vx * dt
        l.y += l.vy * dt - scrolled
        l.turn += l.spin * dt
        // it comes off as a slab, and is a lump a moment later
        const k = 1 - Math.exp(-dt * 7)
        l.w += (l.round * 1.12 - l.w) * k
        l.h += (l.round * 0.88 - l.h) * k
        l.left -= Math.max(0, l.vy) * dt
        l.dust -= dt
        if (l.dust <= 0) {
          l.dust = 0.05 + Math.random() * 0.09
          puff(l.x + (Math.random() - 0.5) * l.w * 0.7, l.y - l.h * 0.3, l.vx * 0.4 + (Math.random() - 0.5) * 40, l.vy * 0.22, 1.8 + Math.random() * 3.2, l.look)
        }
        const down = l.y > floor(l.x)
        if (!down && l.left > 0) continue
        burst(l, down ? 200 : 40)
        if (down) lands(l.x, l.w * l.h)
        falling.splice(i, 1)
      }
      for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i]
        d.life -= dt
        if (d.life <= 0) {
          dust.splice(i, 1)
          continue
        }
        if (d.heavy) d.vy += 520 * dt
        d.vx *= Math.exp(-dt * 2.2)
        d.x += d.vx * dt
        d.y += d.vy * dt - scrolled
      }
    },
    draw() {
      if (!g) return
      if (!falling.length && !dust.length) {
        // nothing in the air: the canvas is let go
        if (!empty) canvas.width = canvas.height = 0
        empty = true
        return
      }
      if (empty) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
        empty = false
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, canvas.width, canvas.height)
      for (const d of dust) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.globalAlpha = Math.min(1, d.life * 3)
        const s = d.size * 1.5
        g.drawImage(picture(d.look, 0), d.x - s / 2, d.y - s / 2, s, s)
      }
      g.globalAlpha = 1
      for (const l of falling) {
        if (l.y < -60 || l.y > height + 60) continue
        const c = Math.cos(l.turn) * dpr, s = Math.sin(l.turn) * dpr
        // it crumbles on its way (and its picture is a little larger than the lump in it)
        const k = 1.22 * Math.min(1, 0.45 + l.left / 420)
        g.setTransform(c, s, -s, c, l.x * dpr, l.y * dpr)
        g.drawImage(picture(l.look, l.shape), (-l.w * k) / 2, (-l.h * k) / 2, l.w * k, l.h * k)
      }
    },
    clear() {
      falling.length = dust.length = 0
      canvas.width = canvas.height = 0
      empty = true
    },
  }
}
