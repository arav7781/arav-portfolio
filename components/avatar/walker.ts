import * as THREE from "three"
import { createFigure, HEIGHT, WIDTH } from "./figure"
import { createTrail, roadAt, roadPoint, roadThrough, type Road } from "./trail"
import { lookTarget } from "./bus"

// My avatar at large on the page. One see-through canvas is fixed over everything, and the figure is
// drawn on it where the page wants it. It walks one path, the way the cheetah ran its road on the
// AI Cortex landing page:
//
//   in the hero       it walks in from the right edge of the window to its place beside the drawing,
//                     waves, and stands turned a little towards the drawing, watching the pointer
//   then              as the page is scrolled it walks along the hero's ground to the margin, down the
//                     margin beside the column, and in along the contact card's ground to its last
//                     place, where it waves again
//
// Where it is on that path is a smooth function of the scroll (trail.ts), so it walks evenly; it can
// only walk so fast, so a reader who leaps down the page is caught up with, not kept up with. The path
// is drawn into the page, dotted ahead of it and solid behind.
//
// The page marks its two places with data-avatar="hero" | "closing". On a window with no margin to walk
// in, there is no path: it stands in the hero, and is waiting in the contact card at the end.

export type WalkerOptions = {
  canvas: HTMLCanvasElement
  /** the visitor asked for reduced motion: it only stands in its places, and nothing moves */
  still: boolean
  dark: boolean
}
export type Walker = { setDark(dark: boolean): void; dispose(): void }

const TILT = 0.2 // it is seen a little from above
const STRIDE = 1.25 // the ground one stride covers, in its own units
const WAVE = 2.2 // seconds a wave lasts
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
const clamp01 = (x: number) => clamp(x, 0, 1)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const damp = (from: number, to: number, lambda: number, dt: number) => from + (to - from) * (1 - Math.exp(-lambda * dt))
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const ease = (x: number) => x * x * (3 - 2 * x)

function webgl() {
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
}

/** A soft round shadow, as a texture. */
function shadowTexture() {
  const c = document.createElement("canvas")
  c.width = c.height = 128
  const g = c.getContext("2d")!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, "rgba(0,0,0,0.5)")
  grad.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export function createWalker(o: WalkerOptions): Walker | null {
  if (!webgl()) return null
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas: o.canvas, alpha: true, antialias: true })
  } catch {
    return null
  }
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace

  // ---- the scene: a camera in pixels, so the figure can be put anywhere on the window ----
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 6000)
  camera.position.z = 3000
  scene.add(new THREE.HemisphereLight(0xfffcf4, 0xb3b9a8, 1.25))
  const key = new THREE.DirectionalLight(0xffffff, 2.1)
  key.position.set(-0.6, 1, 1.1)
  scene.add(key)

  const stage = new THREE.Group() // placed and sized on the window; the figure stands in it
  stage.rotation.x = TILT
  scene.add(stage)
  const figure = createFigure()
  stage.add(figure.root)
  figure.setDay(!o.dark)

  const shadowTex = shadowTexture()
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: o.dark ? 0.6 : 0.32 })
  const shadowGeo = new THREE.PlaneGeometry(1.7, 1.1)
  const shadow = new THREE.Mesh(shadowGeo, shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.005
  stage.add(shadow)

  // ---- the page ----
  let heroSlot: HTMLElement | null = null
  let closeSlot: HTMLElement | null = null
  let column: HTMLElement | null = null
  const find = () => {
    heroSlot = document.querySelector('[data-avatar="hero"]')
    closeSlot = document.querySelector('[data-avatar="closing"]')
    column = document.querySelector("#work .p-wrap") ?? document.querySelector("main .p-wrap")
  }
  let width = 1, height = 1
  let roadDue = true
  const layout = () => {
    width = Math.max(1, document.documentElement.clientWidth || window.innerWidth)
    height = Math.max(1, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    camera.left = 0
    camera.right = width
    camera.top = 0
    camera.bottom = -height
    camera.updateProjectionMatrix()
    find()
    roadDue = true
  }
  const heroSize = (box: DOMRect) => (box.height * (width < 1000 ? 0.96 : 1.45)) / HEIGHT
  const closeSize = (box: DOMRect) => Math.min((box.height * 0.86) / HEIGHT, (box.width * 0.7) / WIDTH)

  // ---- the path ----
  const trail = o.still ? null : createTrail()
  let road: Road | null = null
  let roadKey = ""
  let plannedAt = -1
  let wall = 0
  const sizes = { hero: 50, margin: 40, close: 50 }
  const plan = () => {
    roadDue = false
    plannedAt = wall
    const scrollY = window.scrollY
    const heroBox = heroSlot?.getBoundingClientRect()
    const closeBox = closeSlot?.getBoundingClientRect()
    const colBox = column?.getBoundingClientRect()
    if (!trail || !heroBox || !closeBox || !colBox || !column) {
      road = null
      return
    }
    const inset = colBox.left + (parseFloat(getComputedStyle(column).paddingLeft) || 0)
    sizes.hero = heroSize(heroBox)
    sizes.close = closeSize(closeBox)
    sizes.margin = Math.min((inset * 0.6) / WIDTH, (height * 0.2) / HEIGHT)
    // with no margin to walk in, there is no path
    if (inset < 64) {
      if (road) trail.layout({ parts: [], keys: [[0, 0, 0]], total: 0, finale: 0, d: "", marks: [0] }, width, 1)
      road = null
      roadKey = ""
      return
    }
    const lane = Math.round(width - inset / 2)
    const a = { x: Math.round(heroBox.left + heroBox.width / 2), y: Math.round(heroBox.bottom + scrollY - heroBox.height * 0.06) }
    const d = { x: Math.round(closeBox.left + closeBox.width / 2), y: Math.round(closeBox.bottom + scrollY - closeBox.height * 0.04) }
    const view = height
    const tallest = document.documentElement.scrollHeight
    const maxScroll = Math.max(0, tallest - height)
    // where it is at each corner: it leaves its place as the hero goes, is in the margin by the time the
    // hero's ground is half way up the window, and comes in to the contact card as that comes up
    const corners = [
      { x: a.x, y: a.y, at: a.y - view * 0.82 },
      { x: lane, y: a.y, at: a.y - view * 0.5 },
      { x: lane, y: d.y, at: d.y - view * 0.66 },
      { x: d.x, y: d.y, at: d.y - view * 0.5 },
    ]
    const key = [width, height, lane, a.x, a.y, d.x, d.y, maxScroll].join(",")
    if (road && key === roadKey) return
    roadKey = key
    road = roadThrough(corners, { radius: clamp(height * 0.06, 28, 64), view, maxScroll, ride: 0.62 })
    trail.layout(road, width, Math.min(tallest, Math.ceil(d.y + 24)))
  }
  // the page changes height as fonts and pictures arrive
  const pageWatcher = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => (roadDue = true)) : null
  pageWatcher?.observe(document.body)

  // ---- state ----
  // Where it is is ONE point on the page (not the window), and it only ever walks towards ONE target at a
  // time: a point on its path, or a place it has gone to look at something. Which way it faces and how its
  // legs move are worked out from how far it actually moved this frame, so it can never face one way and
  // slide another, and nothing moves it that it did not walk.
  const atTop = window.scrollY < 80
  const pos = { x: 0, y: 0 }
  let placed = false
  let attached = false // on its path, following it exactly
  let size = 0
  let yaw = 0
  let walk = 0
  let phase = 0
  const vel = { x: 0, y: 0 } // how fast it is going, smoothed, in pixels a second on the page
  let flow = window.scrollY // the scroll, eased: what the path follows
  let along = 0 // how far along its path the page wants it, in pixels
  let rested = 0 // seconds it has stood still
  let waveAt = -100
  let blinkAt = 2.5
  let greeted = false // it has waved in the hero
  let closed = false // it has reached the contact card and waved, until it leaves it again
  let lookYaw = 0, lookPitch = 0
  let kneel = 0 // 0 standing, 1 down on one knee to watch a drawing
  let settled = 0 // seconds it has stood at the place it went to
  const pointer = { x: 0, y: 0, active: false }
  const pt = { x: 0, y: 0, dx: 0, dy: 1 }

  // ---- the places it goes off its path to look at something ----
  // Each is worked out once for a layout and kept, in page coordinates, so it never shifts under it while
  // it stands there (a lit part of a drawing lifts a little, and must not move it).
  type Spot = { x: number; y: number; size: number; kind: "hero" | "diagram" }
  const wide = () => width >= 1000 && !o.still
  let heroKey = ""
  let heroSpot: Spot | null = null
  let diagramKey = ""
  let diagramSpot: Spot | null = null
  let diagramIn = false // the drawing fills the window (with some give, so it does not flicker at the edge)
  let visiting: Spot | null = null

  /** In the hero the page marks the place in front of the stacks (data-avatar-spot). */
  const heroWanted = (scrollY: number): Spot | null => {
    const mark = document.querySelector<SVGElement>("[data-avatar-spot]")
    const svg = mark?.ownerSVGElement
    if (!mark || !svg) return null
    const r = svg.getBoundingClientRect()
    const key = [width, height, Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)].join(",")
    if (key !== heroKey) {
      heroKey = key
      const m = mark.getBoundingClientRect()
      heroSpot = { x: m.left + m.width / 2, y: m.top + m.height / 2 + scrollY, size: Math.min((r.height * 0.19) / HEIGHT, sizes.hero), kind: "hero" }
    }
    // it goes there while it is at the start of its path and the stacks are on the screen
    const atStart = !road || along < 2
    return atStart && r.bottom > height * 0.35 && r.top < height * 0.7 ? heroSpot : null
  }

  /** Beside an architecture drawing: the open floor closest to its parts. */
  const diagramWanted = (scrollY: number): Spot | null => {
    const svg = document.querySelector<SVGSVGElement>("#work .iso-diagram svg")
    if (!svg) return null
    const r = svg.getBoundingClientRect()
    if (r.width < 200) return null
    diagramIn = diagramIn ? r.top < height * 0.6 && r.bottom > height * 0.5 : r.top < height * 0.42 && r.bottom > height * 0.68
    const key = [svg.getAttribute("aria-label"), svg.getAttribute("viewBox"), width, height, Math.round(r.left), Math.round(r.top + scrollY)].join("|")
    if (key !== diagramKey) {
      diagramKey = key
      diagramSpot = null
      const s = Math.min((r.height * 0.3) / HEIGHT, sizes.hero)
      // what it must not stand on: each part's top (less the empty corners a chip seen at an angle leaves),
      // and a little more, for the lift a lit part makes
      const parts = Array.from(svg.querySelectorAll(".iso-chip:not(.is-under) .slab-top, .iso-source")).map((el) => {
        const b = el.getBoundingClientRect()
        const ix = b.width * 0.18, iy = b.height * 0.18
        return { l: b.left + ix, r: b.right - ix, t: b.top + iy - 12, b: b.bottom - iy }
      })
      const half = WIDTH * s * 0.5, tall = HEIGHT * s
      let best: { x: number; g: number; score: number } | null = null
      for (let x = r.left + half + 8; x <= r.right - half - 8; x += 14) {
        for (let g = r.top + tall + 8; g <= r.bottom - 8; g += 14) {
          const l = x - half, rt = x + half, t = g - tall
          let gap = Infinity
          for (const p of parts) {
            const dx = Math.max(p.l - rt, l - p.r, 0)
            const dy = Math.max(p.t - g, t - p.b, 0)
            gap = Math.min(gap, Math.hypot(dx, dy))
            if (gap === 0) break
          }
          if (!parts.length || gap < 6) continue
          const score = gap + (r.right - x) * 0.04 + Math.abs(g - (r.top + r.height * 0.62)) * 0.03
          if (!best || score < best.score) best = { x, g, score }
        }
      }
      if (best) diagramSpot = { x: best.x, y: best.g + scrollY, size: s, kind: "diagram" }
    }
    return diagramIn ? diagramSpot : null
  }

  const draw = (dt: number) => {
    const scrollY = window.scrollY
    if (roadDue && wall - plannedAt > 0.2) plan()
    flow = o.still || !placed ? scrollY : damp(flow, scrollY, 12, dt)
    if (Math.abs(scrollY - flow) < 0.05) flow = scrollY
    const heroBox = heroSlot?.getBoundingClientRect()
    const closeBox = closeSlot?.getBoundingClientRect()

    // -- where its path wants it: a point on the page, and how big it is there --
    let tx = pos.x, ty = pos.y, tsize = size || sizes.hero
    if (road && !o.still) {
      // the page says where along the path it should be; along that it can only go so fast
      const want = roadAt(road, flow)
      const fastest = Math.max(1000, width * 1.1) // a brisk walk at most: it is a person, not a cheetah
      if (!placed) along = want
      if (Math.abs(want - along) > fastest * 0.75) along = want - Math.sign(want - along) * fastest * 0.75
      along += clamp(want - along, -fastest * dt, fastest * dt)
      roadPoint(road, along, pt)
      tx = pt.x
      ty = pt.y
      const b = road.marks[1] ?? 0
      const c = road.marks[2] ?? road.total
      tsize =
        along <= b
          ? Math.exp(mix(Math.log(sizes.hero), Math.log(sizes.margin), ease(clamp01(along / Math.max(1, b)))))
          : along >= c
            ? Math.exp(mix(Math.log(sizes.margin), Math.log(sizes.close), ease(clamp01((along - c) / Math.max(1, road.total - c)))))
            : sizes.margin
      trail?.draw(along)
    } else if (closeBox && closeBox.top < height * 0.8 && closeBox.bottom > 0) {
      tx = closeBox.left + closeBox.width / 2
      ty = closeBox.bottom - closeBox.height * 0.04 + scrollY
      tsize = closeSize(closeBox)
    } else if (heroBox) {
      tx = heroBox.left + heroBox.width / 2
      ty = heroBox.bottom - heroBox.height * 0.06 + scrollY
      tsize = heroSize(heroBox)
    }

    // -- a place to go and look at something: an architecture drawing that fills the window, or the hero's stacks --
    const want = wide() ? diagramWanted(scrollY) ?? heroWanted(scrollY) : null
    // down on one knee, it gets up before it goes anywhere else
    if (want !== visiting && !(visiting && kneel > 0.12)) visiting = want
    if (visiting) {
      tx = visiting.x
      ty = visiting.y
      tsize = visiting.size
      attached = false
    }

    // -- where it is: on its path it is exactly where its path is; anywhere else it walks there --
    const was = { x: pos.x, y: pos.y }
    if (!placed) {
      placed = true
      size = tsize
      if (atTop && !o.still) {
        // when the page opens it walks in from the right edge of the window
        pos.x = width + WIDTH * tsize * 1.2
        pos.y = (heroBox ? heroBox.bottom - heroBox.height * 0.06 : height * 0.8) + scrollY
        was.x = pos.x
        was.y = pos.y
      } else {
        pos.x = tx
        pos.y = ty
        attached = !visiting
      }
    }
    if (attached) {
      pos.x = tx
      pos.y = ty
    } else {
      const dx = tx - pos.x, dy = ty - pos.y
      const far = Math.hypot(dx, dy)
      const pace = Math.max(240, size * 6.5) // a walk, in pixels a second
      // Catching up with its path, which moves as the page is scrolled, it goes faster the further behind
      // it is, so it closes in smoothly and is on its path again a moment after the page stops; never
      // faster than the path itself can go.
      const fastest = Math.max(1000, width * 1.1)
      const speed = visiting ? pace : Math.min(fastest * 1.2, Math.max(pace * 1.5, far * 8))
      // left far behind, it is put down most of a second short and walks in from there
      if (far > Math.max(width, height) * 1.2) {
        pos.x = tx - (dx / far) * speed * 0.6
        pos.y = ty - (dy / far) * speed * 0.6
        was.x = pos.x
        was.y = pos.y
      } else if (far > 0.01) {
        const step = Math.min(far, speed * dt)
        pos.x += (dx / far) * step
        pos.y += (dy / far) * step
      }
      if (!visiting && Math.hypot(tx - pos.x, ty - pos.y) < 1.5) attached = true
    }
    size = o.still ? tsize : damp(size, tsize, 8, dt)
    const arrived = Math.hypot(tx - pos.x, ty - pos.y) < 2

    // -- how it moves: from what it actually did this frame --
    const mx = pos.x - was.x, my = pos.y - was.y
    const moved = Math.hypot(mx, my)
    if (dt > 0) {
      vel.x = damp(vel.x, mx / dt, 12, dt)
      vel.y = damp(vel.y, my / dt, 12, dt)
    }
    const speedNow = Math.hypot(vel.x, vel.y)
    const going = speedNow > Math.max(size, 1) * 0.35
    rested = going ? 0 : rested + dt
    walk = damp(walk, o.still ? 0 : clamp(speedNow / (Math.max(size, 1) * 2), 0, 1), 10, dt)
    phase = (phase + moved / (STRIDE * Math.max(size, 1))) % 1

    // -- which way it faces: the way it is going; standing, to what it is looking at --
    const sx = pos.x, sg = pos.y - scrollY // where it stands on the window
    const seen = o.still ? null : lookTarget()
    const watching = !!seen && !going
    let yawTo: number
    if (going) yawTo = Math.atan2(vel.x, vel.y * 1.4)
    else if (watching && seen) yawTo = Math.sign(seen.x - sx || -1) * 0.75
    else {
      const toPointer = pointer.active ? clamp((pointer.x - sx) / (width * 0.5), -1, 1) : 0
      const inMargin = !!road && !visiting && along > (road.marks[1] ?? 0) + 1 && along < (road.marks[2] ?? 0) - 1
      yawTo = inMargin ? -0.35 + toPointer * 0.25 : toPointer * 0.45
    }
    yaw = wrap(yaw + wrap(yawTo - yaw) * (1 - Math.exp(-9 * dt)))

    // -- at a drawing it goes down on one knee to watch; in the hero it stands and looks up --
    settled = visiting && visiting === want && visiting.kind === "diagram" && arrived && !going ? settled + dt : 0
    kneel = damp(kneel, settled > 0.35 ? 1 : 0, 5, dt)

    // -- it waves when it gets to the hero's stacks the first time, and when it gets to the contact card --
    const atStart = visiting?.kind === "hero" ? arrived : !visiting && (road ? along < 2 : !!heroBox && heroBox.bottom > height * 0.4) && arrived && attached
    if (!o.still && !greeted && atStart && !going) {
      greeted = true
      waveAt = wall + 0.2
    }
    const atEnd = !visiting && (road ? along > road.total - 2 && attached : !!closeBox && closeBox.top < height * 0.8 && closeBox.bottom > 0)
    if (atEnd && !closed) {
      closed = true
      if (!o.still) waveAt = wall + 0.15
    }
    if (!atEnd) closed = false
    const ws = wall - waveAt
    const wave = ws > 0 && ws < WAVE ? Math.min(1, ws / 0.3, (WAVE - ws) / 0.35) : 0

    // -- where it looks: at what it was brought to see, else at the pointer; and it blinks --
    const headY = sg - size * HEIGHT * (0.8 - 0.14 * kneel)
    if (watching && seen) {
      const dx = clamp((seen.x - sx) / (width * 0.3), -1, 1)
      const dy = clamp((seen.y - headY) / (height * 0.45), -1, 1)
      lookYaw = damp(lookYaw, dx * 0.5, 5, dt)
      lookPitch = damp(lookPitch, dy * 0.32, 5, dt)
    } else {
      const lx = pointer.active ? clamp((pointer.x - sx) / (width * 0.35), -1, 1) : 0
      const ly = pointer.active ? clamp((pointer.y - headY) / (height * 0.5), -1, 1) : 0.1
      const facingYou = Math.cos(yaw) > 0.3 ? 1 : 0
      lookYaw = damp(lookYaw, (lx * 0.6 - Math.sin(yaw) * 0.3) * facingYou * (1 - walk * 0.7), 6, dt)
      lookPitch = damp(lookPitch, ly * 0.28 * facingYou * (1 - walk * 0.7), 6, dt)
    }
    if (wall > blinkAt + 0.16) blinkAt = wall + 2.6 + Math.random() * 3
    const bs = wall - blinkAt
    const blink = !o.still && bs > 0 && bs < 0.16 ? Math.sin((bs / 0.16) * Math.PI) : 0

    // -- place it, pose it, draw it --
    stage.position.set(sx, -sg, 0)
    stage.scale.setScalar(size)
    figure.root.rotation.y = yaw
    figure.pose({ walk: walk * (1 - kneel), phase, t: wall, lookYaw, lookPitch, wave, blink, kneel })
    const visible = sg > -size * HEIGHT * 0.2 && sg < height + size * HEIGHT
    // out of the window there is nothing to draw: the frame that cleared it stays up
    if (visible || stage.visible) {
      stage.visible = visible
      renderer.render(scene, camera)
    }
    // in development it leaves what it is doing on window.__avatar, for the checks in the browser
    if (process.env.NODE_ENV !== "production")
      (window as unknown as { __avatar?: object }).__avatar = { x: sx, y: sg, px: pos.x, py: pos.y, lag: Math.hypot(tx - pos.x, ty - pos.y), yaw, walk, kneel, visiting: visiting?.kind ?? "", attached }
    return { x: sx, headY, size }
  }

  // ---- the loop ----
  let raf = 0, last = 0, running = false, disposed = false
  let where = { x: 0, headY: 0, size: 0 }
  const tick = (now: number) => {
    if (!running) return
    const dt = Math.min((now - last) / 1000 || 0, 0.05)
    last = now
    wall += dt
    where = draw(dt)
    raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (running || disposed || o.still || document.hidden) return
    running = true
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }
  // with motion reduced there is no loop: a frame is drawn when the page moves
  let stillRaf = 0
  const redraw = () => {
    if (!o.still || disposed) return
    cancelAnimationFrame(stillRaf)
    stillRaf = requestAnimationFrame(() => (where = draw(0)))
  }

  // ---- wiring ----
  const onPointer = (e: PointerEvent) => {
    pointer.active = true
    pointer.x = e.clientX
    pointer.y = e.clientY
  }
  const onLeave = () => (pointer.active = false)
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.("a, button, input, textarea, select, label, [role=button], [role=tab]")) return
    const dx = Math.abs(e.clientX - where.x) / (WIDTH * 0.6 * where.size)
    const dy = Math.abs(e.clientY - where.headY) / (HEIGHT * 0.6 * where.size)
    if (dx < 1 && dy < 1.4 && wall - waveAt > WAVE) waveAt = wall
  }
  const onResize = () => {
    layout()
    redraw()
  }
  const onVisibility = () => (document.hidden ? stop() : start())

  layout()
  window.addEventListener("resize", onResize)
  document.addEventListener("visibilitychange", onVisibility)
  if (o.still) {
    window.addEventListener("scroll", redraw, { passive: true })
    redraw()
  } else {
    window.addEventListener("pointermove", onPointer, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)
    window.addEventListener("click", onClick)
    renderer.compile(scene, camera)
    start()
  }

  return {
    setDark(dark) {
      figure.setDay(!dark)
      shadowMat.opacity = dark ? 0.6 : 0.32
      redraw()
    },
    dispose() {
      disposed = true
      stop()
      cancelAnimationFrame(stillRaf)
      window.removeEventListener("resize", onResize)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("scroll", redraw)
      window.removeEventListener("pointermove", onPointer)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("click", onClick)
      pageWatcher?.disconnect()
      trail?.dispose()
      figure.dispose()
      shadowTex.dispose()
      shadowMat.dispose()
      shadowGeo.dispose()
      renderer.dispose()
    },
  }
}
