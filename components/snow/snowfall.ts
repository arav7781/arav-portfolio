import { wander, type Look } from "./drift"
import { flurry, loose, lying, type Piece } from "./weather"

// The snow. It falls on one see-through canvas, fixed over the window but behind everything that is read, so it
// passes behind the cards and the words and never over them. Where it meets the top of something that snow is
// lying on (weather.ts), it lands there and the snow gets deeper. Along the foot of the window it settles too, and
// that gets deeper the further down the page the reader is: by the end of it they are standing in it.
//
// It is meant to be calm: few flakes, slow, no gusts, and the pointer only stirs what is near it. A flake here
// and there is a small star, of the kind that turns while Claude thinks (· ✢ ✳ ✶ ✻ ✽). Only over the hero, which is
// a winter scene, does it snow thicker, and at three depths (weather.ts, flurry).

export type Snowfall = {
  /** let it snow, or stop: it thins out and what is lying melts */
  set(on: boolean): void
  /** the theme has changed: read its colours again */
  look(): void
  dispose(): void
}

type Flake = {
  x: number
  y: number
  /** 0 far off, small and slow; 1 close by, large and quick */
  near: number
  size: number
  fall: number
  /** what the pointer and the wind have given it, on top of its fall */
  vx: number
  vy: number
  sway: number
  pace: number
  turn: number
  spin: number
  /** which picture it is: 0 a ball of snow, else a star, or one so close by that it is out of focus */
  kind: number
  /** one of those that only fall over the hero: far off, halfway or close by */
  extra: 0 | 1 | 2 | 3
  /** where that comes down on the hero's ground: at the horizon (0), or nearer (1 is its foot) */
  lands: number
}
type Powder = { x: number; y: number; vx: number; vy: number; life: number; size: number }

const PICTURE = 64 // pixels across each flake's picture, which is then drawn at the flake's size
const STARS: [arms: number, width: number][] = [
  [6, 0.17],
  [8, 0.12],
  [6, 0.11],
  [4, 0.16],
]
const SOFT = STARS.length + 1
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)

/** The pictures of the flakes, in the colours of the theme: white, with a soft shadow that shows them against a pale page. */
export function pictures(white: string, shadow: string) {
  const make = (draw: (g: CanvasRenderingContext2D, r: number) => void) => {
    const c = document.createElement("canvas")
    c.width = c.height = PICTURE
    const g = c.getContext("2d")!
    g.translate(PICTURE / 2, PICTURE / 2)
    g.fillStyle = white
    g.shadowColor = shadow
    g.shadowBlur = PICTURE * 0.12
    g.shadowOffsetY = PICTURE * 0.06
    draw(g, PICTURE / 2)
    return c
  }
  const ball = make((g, r) => {
    g.beginPath()
    g.arc(0, 0, r * 0.62, 0, 7)
    g.fill()
  })
  const stars = STARS.map(([arms, w]) =>
    make((g, r) => {
      // each arm is a petal: narrow at the heart, round at the tip
      const petals = new Path2D()
      for (let i = 0; i < arms; i++) {
        const petal = new Path2D()
        petal.moveTo(0, 0)
        petal.bezierCurveTo(r * w * 0.5, -r * 0.3, r * w * 1.5, -r * 0.82, 0, -r * 0.84)
        petal.bezierCurveTo(-r * w * 1.5, -r * 0.82, -r * w * 0.5, -r * 0.3, 0, 0)
        petals.addPath(petal, new DOMMatrix().rotateSelf((360 / arms) * i))
      }
      g.fill(petals)
    }),
  )
  const soft = make((g, r) => {
    const fade = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 0.9)
    fade.addColorStop(0, white)
    fade.addColorStop(1, `${white}00`) // (not "transparent", which is black, and would leave a dark ring)
    g.shadowColor = "transparent"
    g.fillStyle = fade
    g.fillRect(-r, -r, r * 2, r * 2)
  })
  return [ball, ...stars, soft]
}

export function createSnowfall(o: { canvas: HTMLCanvasElement; snowing: boolean; still: boolean }): Snowfall | null {
  const ctx = o.canvas.getContext("2d")
  if (!ctx) return null
  const g = ctx
  let on = o.snowing
  let width = 1, height = 1, dpr = 1
  let sharp = 2 // the most pixels it draws to a point; fewer on a machine that cannot keep up
  let flakes: Flake[] = []
  const powder: Powder[] = []
  let art: HTMLCanvasElement[] = []
  let snow: Look = { snow: "#fff", shade: "#ccd" }
  let bank = { near: "#fff", far: "#dde" }
  let t = 0
  let scrollY = window.scrollY
  let level = on ? 1 : 0 // how much snow there is: when it is stopped the flakes fade and the bank sinks away
  let read = 0 // how far down the page the reader is, eased
  let thick = 0 // how much of the hero's own snow is falling, eased
  const pointer = { x: 0, y: 0, vx: 0, vy: 0, at: -1e9 }

  const look = () => {
    const css = getComputedStyle(document.documentElement)
    const of = (name: string) => css.getPropertyValue(name).trim()
    art = pictures(of("--snow-flake"), of("--snow-flake-shadow"))
    snow = { snow: of("--snow"), shade: of("--snow-shade") }
    bank = { near: of("--snow-bank"), far: of("--snow-bank-far") }
    lying.forEach((p) => p.drift.touch())
  }

  /** A new flake: anywhere on the window, just over the top of it, or on its way down from well above. */
  const fresh = (from: "anywhere" | "top" | "above", extra: Flake["extra"] = 0): Flake => {
    const near = extra ? [0, 0.02, 0.5, 1.05][extra] + Math.random() * [0, 0.09, 0.14, 0.45][extra] : Math.pow(Math.random(), 1.7)
    const star = extra ? extra === 2 && Math.random() < 0.3 : near > 0.12 && Math.random() < 0.24
    return {
      x: Math.random() * (width + 80) - 40,
      y: from === "anywhere" ? Math.random() * height : -20 - Math.random() * (from === "top" ? 40 : height),
      near,
      size: star ? 9 + near * 11 : 3.2 + near * 8.5,
      fall: 17 + near * 44 + Math.random() * 9,
      vx: 0,
      vy: 0,
      sway: 5 + Math.random() * 13,
      pace: 0.35 + Math.random() * 0.6,
      turn: Math.random() * 7,
      spin: (Math.random() - 0.5) * 0.9,
      kind: extra === 3 ? SOFT : star ? 1 + Math.floor(Math.random() * STARS.length) : 0,
      extra,
      lands: extra === 1 ? Math.random() * 0.2 : extra === 2 ? 0.25 + Math.random() : 9,
    }
  }
  const wanted = () => Math.round(clamp((width * height) / 12500, 26, 150) * (o.still ? 0.6 : 1))
  /** Where on the window one of the hero's flakes comes down. */
  const landing = (f: Flake) => flurry.horizon + f.lands * (flurry.until - flurry.horizon) - scrollY
  /** The flakes that fall over the hero as well, for as long as that is on the window. */
  const thicken = (dt: number) => {
    const goal = flurry.until > 0 ? clamp(1.35 - (window.scrollY * 1.6) / flurry.until, 0, 1) : 0
    thick += (goal - thick) * (o.still ? 1 : 1 - Math.exp(-dt * 3))
    const n = wanted()
    if (thick < 0.01) {
      if (flakes.length > n) flakes.length = n
      return
    }
    const more = on ? n + Math.round(clamp((width * height) / 6500, 44, 340) * (sharp > 1 ? 1 : 0.5)) : 0
    while (flakes.length >= n && flakes.length < more) flakes.push(fresh("anywhere", ([1, 2, 1, 1, 2, 1, 3, 1, 2, 1] as const)[flakes.length % 10]))
  }

  const layout = () => {
    const w = Math.max(1, document.documentElement.clientWidth || window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    const s = Math.min(window.devicePixelRatio || 1, sharp)
    if (w === width && h === height && s === dpr) return
    // the flakes spread out with the window
    flakes.forEach((f) => {
      f.x *= w / width
      f.y *= h / height
    })
    width = w
    height = h
    dpr = s
    o.canvas.width = Math.round(w * s)
    o.canvas.height = Math.round(h * s)
    // (the hero's own are put back as it goes on)
    flakes = flakes.filter((f) => !f.extra)
    const n = wanted()
    while (on && flakes.length < n) flakes.push(fresh("anywhere"))
    if (flakes.length > n) flakes.length = n
  }

  /** How high the bank along the foot of the window stands at x. */
  const bankAt = (x: number, k: number) => {
    const most = (6 + read * Math.min(height * 0.13, 120)) * level
    return most * (0.55 + 0.45 * wander(x / 210 + k * 9, 4 + k)) + (k ? most * 0.35 : 0)
  }
  const drawBank = () => {
    if (level < 0.01) return
    for (const k of [1, 0]) {
      g.beginPath()
      g.moveTo(0, height)
      for (let x = 0; x <= width + 16; x += 16) g.lineTo(x, height - bankAt(x, k))
      g.lineTo(width + 16, height)
      g.fillStyle = k ? bank.far : bank.near
      g.fill()
    }
  }

  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    for (const f of flakes) {
      if (f.y < -20) continue
      // (one that is about to come down on the hero's ground is lost in the snow there)
      const down = f.extra ? clamp((landing(f) - f.y) / 14, 0, 1) : 1
      if (!down) continue
      g.globalAlpha = Math.min(1, 0.5 + f.near * 0.5) * level * (f.extra ? thick * down : 1)
      if (f.kind) {
        const c = Math.cos(f.turn) * dpr, s = Math.sin(f.turn) * dpr
        g.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr)
        g.drawImage(art[f.kind], -f.size / 2, -f.size / 2, f.size, f.size)
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
      } else g.drawImage(art[0], f.x - f.size / 2, f.y - f.size / 2, f.size, f.size)
    }
    for (const p of powder) {
      g.globalAlpha = clamp(p.life * 2, 0, 1)
      g.drawImage(art[0], p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    g.globalAlpha = 1
    drawBank()
  }

  /** The pieces of lying snow that are on the window now, and where they are. */
  const inView = () => {
    const seen: { piece: Piece; left: number; top: number; right: number }[] = []
    lying.forEach((piece) => {
      const r = piece.canvas.getBoundingClientRect()
      if (r.bottom > -40 && r.top < height + 40 && r.width) seen.push({ piece, left: r.left, top: r.top, right: r.right })
    })
    return seen
  }

  /** The pointer goes through the snow on something: it comes away in a puff. */
  const brush = (seen: ReturnType<typeof inView>) => {
    for (const { piece, left, top, right } of seen) {
      if (pointer.x < left - 4 || pointer.x > right + 4) continue
      const surface = piece.drift.surface(pointer.x - left)
      if (!(Math.abs(pointer.y - (top + surface) - 5) < 13)) continue
      const off = piece.drift.brush(pointer.x - left, 13 + Math.min(18, Math.hypot(pointer.vx, pointer.vy) * 0.02))
      const n = Math.min(16, Math.round(off / 16))
      for (let i = 0; i < n && powder.length < 160; i++)
        powder.push({
          x: pointer.x + (Math.random() - 0.5) * 26,
          y: top + surface - Math.random() * 5,
          vx: pointer.vx * 0.16 + (Math.random() - 0.5) * 90,
          vy: -40 - Math.random() * 100 + Math.min(0, pointer.vy * 0.1),
          life: 0.5 + Math.random() * 0.5,
          size: 2.5 + Math.random() * 4.5,
        })
    }
  }

  const move = (dt: number) => {
    const scrolled = window.scrollY - scrollY
    scrollY += scrolled
    const end = document.documentElement.scrollHeight - height
    read += ((end > 0 ? clamp(scrollY / end, 0, 1) : 0) - read) * (1 - Math.exp(-dt * 5))
    level += ((on ? 1 : 0) - level) * (1 - Math.exp(-dt * 2.4))

    thicken(dt)
    while (loose.length) {
      const l = loose.pop()!
      if (powder.length < 260) powder.push({ ...l, life: 0.7 + Math.random() * 0.7 })
    }

    const seen = inView()
    const stirring = performance.now() - pointer.at < 120
    if (stirring) brush(seen)
    const breeze = Math.sin(t * 0.11) * 7 + Math.sin(t * 0.043 + 2) * 9
    const ease = Math.exp(-dt * 1.8)
    for (const f of flakes) {
      if (stirring) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y
        const far = Math.hypot(dx, dy)
        if (far < 100 && far > 0.1) {
          const push = (1 - far / 100) ** 2 * dt
          f.vx += ((dx / far) * 420 + pointer.vx * 0.55) * push
          f.vy += ((dy / far) * 300 + pointer.vy * 0.4) * push
        }
      }
      f.vx *= ease
      f.vy *= ease
      f.x += (breeze * (0.4 + f.near) + Math.cos(t * f.pace + f.turn) * f.sway * 0.7 + f.vx) * dt
      const y = f.y + (f.fall + f.vy) * dt
      f.turn += f.spin * dt
      // it lands on the first thing it meets that has room for it (the far ones fall behind everything)
      let landed = false
      if (f.near > 0.16)
        for (const { piece, left, top, right } of seen) {
          if (f.x < left || f.x > right) continue
          const surface = top + piece.drift.surface(f.x - left)
          if (f.y < surface && y >= surface && piece.drift.land(f.x - left, f.size * 0.1)) {
            landed = true
            break
          }
        }
      // closer ones move more as the page is scrolled, so it has depth
      f.y = y - scrolled * (0.1 + f.near * 0.42)
      if (f.x < -50) f.x += width + 100
      else if (f.x > width + 50) f.x -= width + 100
      if (landed || f.y > height + 20 || (f.extra && f.y > landing(f) + 60)) Object.assign(f, fresh("top", f.extra))
      else if (scrolled > 0 && f.y < -70 && y >= -70) f.y = height + 15 // scrolled down past it: more comes up from below
    }
    for (let i = powder.length - 1; i >= 0; i--) {
      const p = powder[i]
      p.life -= dt
      if (p.life <= 0) powder.splice(i, 1)
      p.vy += 330 * dt
      p.vx *= Math.exp(-dt * 2)
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    for (const { piece } of seen) piece.drift.settle(dt, piece.look ?? snow, dpr)
  }

  // ---- the loop ----
  let raf = 0, last = 0, running = false
  let slow = 0 // frames in a row that came late
  const idle = () => !on && level < 0.01 && !powder.length
  const tick = (now: number) => {
    const took = (now - last) / 1000
    const dt = Math.min(took || 0, 0.05)
    last = now
    t += dt
    // a machine that cannot keep up gets it drawn more coarsely
    slow = took > 0.028 && took < 0.2 ? slow + 1 : Math.max(0, slow - 2)
    if (slow > 50 && sharp > 1) {
      sharp = 1
      slow = 0
      layout()
    }
    move(dt)
    draw()
    // stopped, and all of it gone: there is nothing left to do until it snows again
    if (idle()) {
      running = false
      flakes = []
      return
    }
    raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (running || o.still || document.hidden) return
    running = true
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }
  // with motion reduced it is a picture of snow: nothing falls, and what is lying stays as it is
  let frame = 0
  const picture = () => {
    if (!o.still) return
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const end = document.documentElement.scrollHeight - height
      read = end > 0 ? clamp(window.scrollY / end, 0, 1) : 0
      level = on ? 1 : 0
      inView().forEach(({ piece }) => piece.drift.settle(0.02, piece.look ?? snow, dpr))
      thicken(0)
      draw()
    })
  }

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return // a finger is scrolling, not brushing
    const now = performance.now()
    const dt = Math.max(8, now - pointer.at)
    // how fast it is going, in pixels a second, smoothed a little
    const k = dt > 120 ? 0 : 0.6
    pointer.vx = clamp(pointer.vx * k + (((e.clientX - pointer.x) * 1000) / dt) * (dt > 120 ? 0 : 0.4), -1600, 1600)
    pointer.vy = clamp(pointer.vy * k + (((e.clientY - pointer.y) * 1000) / dt) * (dt > 120 ? 0 : 0.4), -1600, 1600)
    pointer.x = e.clientX
    pointer.y = e.clientY
    pointer.at = now
  }
  const onResize = () => {
    layout()
    picture()
  }
  const onVisibility = () => (document.hidden ? stop() : start())

  look()
  layout()
  window.addEventListener("resize", onResize)
  document.addEventListener("visibilitychange", onVisibility)
  if (o.still) {
    window.addEventListener("scroll", picture, { passive: true })
    window.addEventListener("snow:laid", picture)
  } else window.addEventListener("pointermove", onPointer, { passive: true })
  start()
  picture()

  return {
    set(want) {
      on = want
      // what can be seen melts, or builds up; the rest is changed at once, as the loop may be over before it is seen
      const seen = new Set(inView().map((s) => s.piece))
      lying.forEach((p) => {
        p.drift.cover(on, o.still || !seen.has(p))
        if (!seen.has(p)) p.drift.settle(0, p.look ?? snow, dpr)
      })
      while (on && flakes.length < wanted()) flakes.push(fresh(o.still ? "anywhere" : "above"))
      start()
      picture()
    },
    look() {
      look()
      picture()
    },
    dispose() {
      stop()
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", onResize)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("scroll", picture)
      window.removeEventListener("snow:laid", picture)
      window.removeEventListener("pointermove", onPointer)
    },
  }
}
