import * as THREE from "three"
import { loose, weather } from "@/components/snow/weather"
import { createFigure, EYES, HEIGHT, HIPS, SHOULDERS, STRIDE, WIDTH } from "./figure"
import { loadLight, loadModel } from "./model"
import { createStudio } from "./studio"
import { createTrail, roadAt, roadPoint, roadThrough, type Road } from "./trail"
import { cornerOf, drawingTop, sideOf, underNav } from "./bubble"
import { avatarAt, lookTarget, tour } from "./bus"
import { ALIGHT, MIRRORS, onBullet, ride, rideAt, SEAT } from "./ride"

// My avatar at large on the page. One see-through canvas is fixed over everything, and the figure is
// drawn on it where the page wants it:
//
//   in the hero       it comes in on its Bullet (ride.ts, components/hero), hops off, walks to its place beside that,
//                     waves, and stands watching the pointer. (Back from another page, with the Bullet there already, it
//                     walks in from the right edge of the window.)
//   in the lab        when the lab under the hero comes on the window (components/site/crew) it leaps in, onto its plate
//                     among its crew, and acts out what they are doing: it thinks as it plans, points at whoever is at work,
//                     and talks as the answer is written
//   then              it leaps out into the margin beside the column, and walks down that as the page is scrolled, the way
//                     the cheetah ran its road on the AI Cortex landing page, and in along the contact card's ground to its
//                     last place, where it waves again
//
// Where it is on that road is a smooth function of the scroll (trail.ts), so it walks evenly; it can
// only walk so fast, so a reader who leaps down the page is caught up with, not kept up with. The road
// is drawn into the page, dotted ahead of it and solid behind.
//
// The page marks its places with data-avatar="hero" | "crew" | "closing". On a window with no margin to walk
// in, there is no road: it stays on its plate, and is waiting in the contact card at the end.

export type WalkerOptions = {
  canvas: HTMLCanvasElement
  /** the visitor asked for reduced motion: it only stands in its places, and nothing moves */
  still: boolean
  dark: boolean
  /** it is dressed for Christmas */
  christmas?: boolean
  /** what it says beside its head when it stops in the hero; the page takes the reader to the lab when it is clicked */
  hint?: HTMLElement | null
}
export type Walker = { setDark(dark: boolean): void; dispose(): void }

const TILT = 0.2 // it is seen a little from above
const WAVE = 2.2 // seconds a wave lasts
const HOP = 0.62 // seconds it takes to hop off its Bullet; a leap across the window takes longer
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

export async function createWalker(o: WalkerOptions): Promise<Walker | null> {
  if (!webgl()) return null
  const season = o.christmas ? "christmas" : "plain"
  const [model, light] = await Promise.all([loadModel(season), loadLight(season, !o.dark)])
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
  // (a phone draws half the hairs, and a coarser shadow)
  const fine = !window.matchMedia?.("(pointer: coarse)").matches
  const studio = createStudio(renderer, scene, { fine, tilt: TILT })
  studio.set(light)

  const stage = new THREE.Group() // the ground it stands on, seen a little from above, in its size
  stage.rotation.x = TILT
  scene.add(stage)
  const figure = createFigure({ model, christmas: o.christmas, fine })
  stage.add(figure.root)

  const shadowTex = shadowTexture()
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false, opacity: o.dark ? 0.7 : 0.5 })
  const shadowGeo = new THREE.PlaneGeometry(2.7, 1.9)
  const shadow = new THREE.Mesh(shadowGeo, shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.005
  stage.add(shadow)

  // ---- the page ----
  let heroSlot: HTMLElement | null = null
  let closeSlot: HTMLElement | null = null
  let column: HTMLElement | null = null
  let lab: HTMLElement | null = null
  const find = () => {
    heroSlot = document.querySelector('[data-avatar="hero"]')
    closeSlot = document.querySelector('[data-avatar="closing"]')
    column = document.querySelector("#work .p-wrap") ?? document.querySelector("main .p-wrap")
    lab = document.getElementById("lab")
  }
  let width = 1, height = 1
  let roadDue = true
  const layout = () => {
    width = Math.max(1, document.documentElement.clientWidth || window.innerWidth)
    height = Math.max(1, o.canvas.clientHeight || window.innerHeight)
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
  /** Its place in the hero, on the page, where the stylesheet has it. */
  const heroPlace = (scrollY: number) => {
    const r = heroSlot?.getBoundingClientRect()
    return r && r.height > 4 ? { x: r.left + r.width / 2, y: r.bottom + scrollY, size: r.height / figure.top } : null
  }
  const closeSize = (box: DOMRect) => Math.min((box.height * 0.86) / HEIGHT, (box.width * 0.7) / WIDTH)

  // ---- the road ----
  // (at Christmas it leaves footprints in the snow)
  const trail = o.still ? null : createTrail({ prints: o.christmas })
  let road: Road | null = null
  let roadKey = ""
  let plannedAt = -1
  const planned = { x: 0, y: 0 } // the place in the hero when it was planned
  let wall = 0
  const sizes = { hero: 50, margin: 40, close: 50 }
  const plan = () => {
    roadDue = false
    plannedAt = wall
    const scrollY = window.scrollY
    const home = heroPlace(scrollY)
    const closeBox = closeSlot?.getBoundingClientRect()
    const colBox = column?.getBoundingClientRect()
    const labBox = lab?.getBoundingClientRect()
    planned.x = home?.x ?? 0
    planned.y = home?.y ?? 0
    if (!trail || !home || !closeBox || !colBox || !labBox || !column) {
      road = null
      return
    }
    const inset = colBox.left + (parseFloat(getComputedStyle(column).paddingLeft) || 0)
    sizes.hero = home.size
    sizes.close = closeSize(closeBox)
    sizes.margin = Math.min((inset * 0.8) / WIDTH, (height * 0.16) / HEIGHT)
    // with no margin to walk in, there is no road
    if (inset < 64) {
      if (road) trail.layout({ parts: [], keys: [[0, 0, 0]], total: 0, finale: 0, d: "", marks: [0] }, width, 1, () => ({ step: 1, size: 1 }))
      road = null
      roadKey = ""
      return
    }
    const lane = Math.round(width - inset / 2)
    const a = { x: Math.round(home.x), y: Math.round(home.y) }
    const d = { x: Math.round(closeBox.left + closeBox.width / 2), y: Math.round(closeBox.bottom + scrollY - closeBox.height * 0.04) }
    const view = height
    const tallest = document.documentElement.scrollHeight
    const maxScroll = Math.max(0, tallest - height)
    // where it is at each corner: it comes down in the margin beside the foot of the lab as that goes, and comes in to
    // the contact card as that comes up
    const foot = Math.round(labBox.bottom + scrollY)
    const corners = [
      { x: lane, y: foot, at: foot - view * 0.66 },
      { x: lane, y: d.y, at: d.y - view * 0.66 },
      { x: d.x, y: d.y, at: d.y - view * 0.5 },
    ]
    const key = [width, height, lane, foot, a.x, a.y, d.x, d.y, maxScroll].join(",")
    if (road && key === roadKey) return
    roadKey = key
    road = roadThrough(corners, { radius: clamp(height * 0.06, 28, 64), view, maxScroll, ride: 0.62 })
    const strideOf = (size: number) => ({ step: (STRIDE * size) / 2, size })
    trail.layout(road, width, Math.min(tallest, Math.ceil(d.y + 24)), (at) => strideOf(sizeAt(at)), { ...a, ...strideOf(sizes.hero), from: rode ? alight() : undefined })
  }
  /** Where it comes down when it hops off its Bullet: before it, a little nearer than that stands. */
  const alight = () => ({ x: ride.x + ALIGHT * ride.z, y: ride.y + sizes.hero * 0.34 })
  /** How big it is at a distance along the road: it grows on the way in to the contact card. */
  const sizeAt = (at: number) => {
    const c = road?.marks[1]
    if (!road || c === undefined || at <= c) return sizes.margin
    return Math.exp(mix(Math.log(sizes.margin), Math.log(sizes.close), ease(clamp01((at - c) / Math.max(1, road.total - c)))))
  }
  // the page changes height as fonts and pictures arrive
  const pageWatcher = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => (roadDue = true)) : null
  pageWatcher?.observe(document.body)

  // ---- state ----
  // Where it is is ONE point on the page (not the window), and it only ever walks towards ONE target at a
  // time: a point on its road, one of its places, or a place it has gone to look at something. Which way it faces and how its
  // legs move are worked out from how far it actually moved this frame, so it can never face one way and
  // slide another, and nothing moves it that it did not walk.
  const atTop = window.scrollY < 80
  const pos = { x: 0, y: 0 }
  let placed = false
  let attached = false // at its place, or on its road and following that exactly
  let leg: "home" | "road" | "close" = "home" // what it is at when it is not visiting anything: its place in the hero, the road, or, without one, its last place
  let size = 0
  let yaw = 0
  let walk = 0
  let phase = 0
  const vel = { x: 0, y: 0 } // how fast it is going, smoothed, in pixels a second on the page
  let flow = window.scrollY // the scroll, eased: what the road follows
  let along = 0 // how far along its road the page wants it, in pixels
  let rested = 0 // seconds it has stood still
  let waveAt = -100
  let blinkAt = 2.5
  let greeted = false // it has waved in the hero
  let closed = false // it has reached the contact card and waved, until it leaves it again
  let lookYaw = 0, lookPitch = 0
  let sit = 0 // 0 standing, 1 sitting on the ground to watch a drawing
  let settled = 0 // seconds it has stood at the place it went to
  const pointer = { x: 0, y: 0, active: false }
  let hintOn = false
  let over = false
  // ---- a leap: where from, how far into it (0..1), how many seconds it takes and how high it goes; and when it last landed ----
  let leap: { x: number; y: number; size: number; t: number; takes: number; rise: number } | null = null
  // ---- the ride in ----
  let rode = false // it came on its Bullet
  let walkedIn = false // or it walked in from the edge of the window
  let getsOff = false // it is on its way down from it
  let strolls = false // and then to its place, with all the time in the world
  let seated = 0
  let landedAt = -100
  // ---- at work with its crew, or showing the reader round (through the bus): how far into each gesture it is ----
  const cv = { think: 0, talk: 0, shrug: 0, ear: 0, brow: 0, tilt: 0, point: 0 }
  let mouth = 0
  let pointLift = 0
  const pt = { x: 0, y: 0, dx: 0, dy: 1 }

  // ---- the places it goes off its road to ----
  // Each is worked out once for a layout and kept, in page coordinates, so it never shifts under it while
  // it stands there (a lit part of a drawing lifts a little, and must not move it).
  // a "guide" spot is where it was asked to take the reader; aim is what it points at there
  type Spot = { x: number; y: number; size: number; kind: "diagram" | "guide" | "crew"; aim?: { x: number; y: number } }
  const wide = () => width >= 1000 && !o.still
  let diagramKey = ""
  let diagramSpot: Spot | null = null
  let diagramIn = false // the drawing fills the window (with some give, so it does not flicker at the edge)
  let visiting: Spot | null = null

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
      diagramSpot = floorBeside(svg, r, scrollY)
    }
    return diagramIn ? diagramSpot : null
  }

  /**
   * The open floor of a drawing closest to its parts, where it can stand among them without standing on one. If it
   * is going to `talk` there, its bubble should not hide them either.
   */
  function floorBeside(svg: Element, r: DOMRect, scrollY: number, talk = false): Spot | null {
    {
      const s = Math.min((r.height * 0.2) / HEIGHT, sizes.hero)
      // what it must not stand on: each part's top (less the empty corners a chip seen at an angle leaves),
      // and a little more, for the lift a lit part makes
      const parts = Array.from(svg.querySelectorAll(".iso-chip:not(.is-under) .slab-top, .iso-source")).map((el) => {
        const b = el.getBoundingClientRect()
        const ix = b.width * 0.18, iy = b.height * 0.18
        return { l: b.left + ix, r: b.right - ix, t: b.top + iy - 12, b: b.bottom - iy }
      })
      const half = WIDTH * s * 0.5, tall = HEIGHT * s
      // (what is beside the drawing, which a bubble at its side could hide, and where the guide will have brought it all)
      const words = talk ? Array.from(svg.closest(".p-section")?.querySelectorAll(".p-tab, .p-work-copy > *") ?? []).map((el) => el.getBoundingClientRect()) : []
      const nav = talk ? underNav() : 0
      const up = drawingTop(r.height, height) - r.top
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
          let score = gap + (r.right - x) * 0.04 + Math.abs(g - (r.top + r.height * 0.62)) * 0.03
          if (talk) {
            const a = { x, top: g - figure.top * s + up, feet: g + up, half }
            const { side, width: w } = sideOf(a, width, height, nav)
            const c = cornerOf(a, side, w, 180, width, height, nav)
            const over = (l: number, t: number, rt: number, b: number) => Math.max(0, Math.min(rt, c.x + w) - Math.max(l, c.x)) * Math.max(0, Math.min(b + up, c.y + 180) - Math.max(t + up, c.y))
            for (const p of parts) score += over(p.l, p.t, p.r, p.b) / 18
            for (const p of words) score += over(p.left, p.top, p.right, p.bottom) / 18
          }
          if (!best || score < best.score) best = { x, g, score }
        }
      }
      return best ? { x: best.x, y: best.g + scrollY, size: s, kind: "diagram" } : null
    }
  }

  /**
   * Where it was asked to take the reader: beside an architecture drawing, among its parts; or beside a
   * section's heading, at the end of its words, pointing back at them. Worked out once for a layout, like the others.
   */
  let guideKey = ""
  let guideSpot: Spot | null = null
  const guideWanted = (scrollY: number): Spot | null => {
    const g = tour.open ? tour.guide : null
    const el = g ? document.querySelector(g.sel) : null
    if (!g || !el) return null
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) return null
    const key = [el.getAttribute("aria-label"), g.kind, width, height, Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)].join(",")
    if (key === guideKey) return guideSpot
    guideKey = key
    guideSpot = null
    if (g.kind === "diagram") {
      const at = floorBeside(el, r, scrollY, true)
      if (at) guideSpot = { ...at, kind: "guide", aim: { x: r.left + r.width / 2, y: r.top + r.height * 0.45 + scrollY } }
      return guideSpot
    }
    // the words of the heading, not the box it is in (a heading can be as wide as the column)
    const range = document.createRange()
    range.selectNodeContents(el)
    const t = range.getBoundingClientRect()
    const words = t.width > 0 ? t : r
    const s = clamp((height * 0.14) / HEIGHT, 24, 64)
    const half = WIDTH * s * 0.5
    const gap = 20
    let x: number
    if (words.right + gap + half * 2 + 8 <= width) x = words.right + gap + half
    else if (words.left - gap - half * 2 - 8 >= 0) x = words.left - gap - half
    else x = clamp(words.right - half, half + 8, width - half - 8)
    const aim = { x: x > words.right ? words.right - Math.min(40, words.width / 3) : words.left + Math.min(40, words.width / 3), y: words.top + words.height / 2 + scrollY }
    guideSpot = { x, y: words.bottom + scrollY + 2, size: s, kind: "guide", aim }
    return guideSpot
  }

  /** Its place in the lab, among its crew: on the lower edge of the mark there, and as tall as that is. */
  const crewSpot: Spot = { x: 0, y: 0, size: 0, kind: "crew" }
  let crewSlot: Element | null = null
  let crewIn = false // it is on the window, and so is my avatar
  let past = false // the reader is further down the page than that
  const watchLab = (scrollY: number) => {
    // (the lab is drawn in another way when the window becomes a narrow one)
    if (!crewSlot?.isConnected) crewSlot = document.querySelector('[data-avatar="crew"]')
    const r = crewSlot?.getBoundingClientRect()
    if (!r || r.height < 4) {
      crewIn = false
      return
    }
    crewSpot.x = r.left + r.width / 2
    crewSpot.y = r.bottom + scrollY
    crewSpot.size = r.height / figure.top
    past = r.top + r.height / 2 < height / 2
    // once in it stays a little longer; and it does not leap in for somebody who is only rushing past
    const give = crewIn ? r.height / 2 : 0
    crewIn = r.top > 40 - give && r.bottom < height - 6 + give && (crewIn || o.still || Math.abs(scrollY - flow) < height * 0.12)
  }

  /** Off to somewhere else in one leap, from where it is; what takes it out of the window and in again is not seen. */
  const leapTo = (x: number, y: number, scrollY: number): typeof leap => {
    const off = (at: number, s: number) => at < scrollY || at - s * figure.top > scrollY + height
    const from = { x: pos.x, y: pos.y, size }
    if (off(pos.y, size)) {
      if (off(y, size)) return null
      // it drops in from the top of the window
      Object.assign(from, { x, y: scrollY - 10 })
    }
    const far = Math.hypot(x - from.x, y - from.y)
    return { ...from, t: 0, takes: clamp(0.5 + far / 2400, 0.58, 0.95), rise: Math.min(200, 50 + far * 0.16) }
  }

  const draw = (dt: number, now = performance.now()) => {
    const scrollY = window.scrollY
    if (!placed && !o.still && atTop && ride.stage === "due" && !tour.open && wall < 7) {
      // the hero has yet to say whether it comes on its Bullet
      ride.rider = true
      return where
    }
    const riding = ride.stage === "coming" && !tour.open
    if (riding && !rode) {
      rode = true
      roadDue = true
      plannedAt = -1
    }
    const on = riding ? rideAt(now) : null
    if (roadDue && wall - plannedAt > 0.2) plan()
    flow = o.still || !placed ? scrollY : damp(flow, scrollY, 12, dt)
    if (Math.abs(scrollY - flow) < 0.05) flow = scrollY
    const home = heroPlace(scrollY)
    const closeBox = closeSlot?.getBoundingClientRect()
    const closing = !!closeBox && closeBox.top < height * 0.8 && closeBox.bottom > 0
    watchLab(scrollY)
    if (home && (Math.abs(home.x - planned.x) > 1 || Math.abs(home.y - planned.y) > 1)) roadDue = true

    // -- where it belongs: a point on the page, and how big it is there --
    let tx = pos.x, ty = pos.y, tsize = size || sizes.hero
    const where_ = road && past && !o.still ? "road" : closing ? "close" : "home"
    const turned = where_ !== leg
    if (turned) {
      leg = where_
      attached = false
    }
    if (road && leg === "road") {
      // the page says where along the road it should be; along that it can only go so fast
      const want = roadAt(road, flow)
      const fastest = Math.max(1000, width * 1.1) // a brisk walk at most: it is no cheetah
      if (!placed || turned) along = want
      if (Math.abs(want - along) > fastest * 0.75) along = want - Math.sign(want - along) * fastest * 0.75
      along += clamp(want - along, -fastest * dt, fastest * dt)
      roadPoint(road, along, pt)
      tx = pt.x
      ty = pt.y
      tsize = sizeAt(along)
    } else if (leg === "close" && closeBox) {
      tx = closeBox.left + closeBox.width / 2
      ty = closeBox.bottom - closeBox.height * 0.04 + scrollY
      tsize = closeSize(closeBox)
    } else if (home) {
      tx = home.x
      ty = home.y
      tsize = home.size
    }
    trail?.draw(leg === "road" ? along : 0, leg === "home" && (rode || walkedIn) && !riding && !getsOff && !leap && !visiting ? pos.x : null)

    // -- somewhere else to be: where it takes the reader, its plate in the lab, or an architecture drawing that fills the
    //    window; and without a road it waits on its plate for the end of the page --
    const want =
      guideWanted(scrollY) ??
      (tour.open ? null : crewIn ? crewSpot : ((wide() ? diagramWanted(scrollY) : null) ?? (!road && past && !closing ? crewSpot : null)))
    let hops = false
    // sitting, it gets up before it goes anywhere else
    if (want !== visiting && !(visiting && sit > 0.12)) {
      const inside = visiting?.kind === "crew"
      visiting = want
      if (visiting?.kind === "guide") leap = null
      else hops = placed && !o.still && (visiting?.kind === "crew" || inside)
    }
    if (visiting) {
      tx = visiting.x
      ty = visiting.y
      tsize = visiting.size
      attached = false
    }

    // -- where it is: on its road it is exactly where that wants it; anywhere else it walks there, or leaps --
    if (on?.stands) {
      // it has stopped: it hops off, on the side of the reader
      ride.stage = "over"
      getsOff = strolls = !visiting
      if (visiting) hops = true
      else leap = { x: pos.x, y: pos.y, size, t: 0, takes: HOP, rise: size * 0.75 }
    }
    if (hops && !(on && !on.stands)) {
      leap = leapTo(tx, ty, scrollY)
      getsOff = strolls = false
      if (!leap && (visiting || leg !== "road")) {
        // (nobody sees it go)
        pos.x = tx
        pos.y = ty
        size = tsize
        attached = !visiting
      }
    }
    if (getsOff && !visiting) {
      const to = alight()
      tx = to.x
      ty = to.y
      tsize = sizes.hero
    }
    const was = { x: pos.x, y: pos.y }
    if (on && !on.stands) {
      // on the seat of its Bullet, wherever that is by now
      const seat = onBullet(on, SEAT.x, SEAT.y)
      size = home?.size ?? sizes.hero
      pos.x = seat.x
      pos.y = seat.y + HIPS * size * Math.cos(TILT)
      was.x = pos.x
      was.y = pos.y
      placed = true
      attached = false
    } else if (!placed) {
      placed = true
      size = tsize
      if (atTop && !o.still) {
        // it walks in from the right edge of the window
        walkedIn = true
        pos.x = width + WIDTH * tsize * 1.2
        pos.y = home ? home.y : height * 0.8 + scrollY
        was.x = pos.x
        was.y = pos.y
      } else {
        pos.x = tx
        pos.y = ty
        attached = !visiting
      }
    }
    if (on && !on.stands) {
      // (it goes where the Bullet goes)
    } else if (leap) {
      leap.t = Math.min(1, leap.t + dt / leap.takes)
      const k = ease(leap.t)
      pos.x = mix(leap.x, tx, k)
      pos.y = mix(leap.y, ty, k) - Math.sin(leap.t * Math.PI) * leap.rise
    } else if (attached || (visiting?.kind === "crew" && !o.still && placed && Math.hypot(tx - pos.x, ty - pos.y) < height * 0.5)) {
      // (on its plate it moves with that)
      pos.x = tx
      pos.y = ty
    } else {
      const dx = tx - pos.x, dy = ty - pos.y
      const far = Math.hypot(dx, dy)
      const pace = Math.max(240, size * 6.5) // a walk, in pixels a second
      // Catching up with its road, which moves as the page is scrolled, it goes faster the further behind
      // it is, so it closes in smoothly and is on its road again a moment after the page stops; never
      // faster than the road itself can go.
      const fastest = Math.max(1000, width * 1.1)
      // taking the reader somewhere it hurries, as the page scrolls along with it
      const speed =
        visiting?.kind === "guide"
          ? Math.min(fastest, Math.max(pace * 2.2, far * 2.5))
          : visiting
            ? pos.y < scrollY || pos.y - size * figure.top > scrollY + height
              ? fastest // (nobody sees it hurry)
              : pace
            : strolls && flow < height * 0.3
              ? size * 3.3
              : Math.min(fastest * 1.2, Math.max(pace * 1.5, far * 8))
      // left far behind, it is put down most of a second short and walks in from there
      if (far > Math.max(width, height) * 1.2) {
        pos.x = tx - (dx / far) * speed * 0.6
        pos.y = ty - (dy / far) * speed * 0.6
        was.x = pos.x
        was.y = pos.y
      } else if (o.still) {
        pos.x = tx
        pos.y = ty
      } else if (far > 0.01) {
        const step = Math.min(far, speed * dt)
        pos.x += (dx / far) * step
        pos.y += (dy / far) * step
      }
      if (!visiting && Math.hypot(tx - pos.x, ty - pos.y) < 1.5) {
        attached = true
        strolls = false
      }
    }
    size = o.still ? tsize : leap ? mix(leap.size, tsize, ease(leap.t)) : damp(size, tsize, 8, dt)
    const inAir = !!leap || (!!on && !on.stands)
    if (leap && leap.t >= 1) {
      leap = null
      landedAt = wall
      attached = !visiting && !getsOff
      if (weather.snowing())
        for (let i = 0; i < 14; i++) loose.push({ x: pos.x + (Math.random() - 0.5) * size * 0.7, y: pos.y - scrollY - 3, vx: (Math.random() - 0.5) * 260, vy: -50 - Math.random() * 130, size: 2 + Math.random() * 5 })
      getsOff = false
    }
    seated = damp(seated, on && !on.stands ? 1 : 0, on && !on.stands ? 60 : 11, dt)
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
    // (in the air its legs stay apart, as they were in the stride that it took off with)
    phase = inAir ? 0.12 : (phase + moved / (STRIDE * Math.max(size, 1))) % 1
    shadow.visible = !inAir

    // -- which way it faces: the way it is going; standing, to what it is looking at --
    const sx = pos.x, sg = pos.y - scrollY // where it stands on the window
    const seen = o.still ? null : lookTarget()
    const watching = !!seen && !going
    // at work with its crew, or showing the reader round, it does as it is told
    const acts = tour.open || (visiting?.kind === "crew" && !leap)
    const mood = acts ? tour.mood : "idle"
    // what it is showing: the agent at work, the part it is explaining, else the place it was brought to (on the window)
    const partEl = acts && tour.point ? document.querySelector(tour.point) : null
    const partBox = partEl?.getBoundingClientRect()
    const guideAim = visiting?.kind === "guide" && visiting.aim ? { x: visiting.aim.x, y: visiting.aim.y - scrollY } : null
    const aim = partBox && partBox.width > 0 ? { x: partBox.left + partBox.width / 2, y: partBox.top + partBox.height / 2 } : guideAim
    let yawTo: number
    if (on && !on.stands) yawTo = 1.36 // the way the Bullet goes, turned a little to the reader
    else if (getsOff) yawTo = 0.7
    else if (going) yawTo = Math.atan2(vel.x, vel.y * 1.4)
    // a teacher at the board stands open to the class: turned only a little towards what it shows
    else if (aim) yawTo = Math.sign(aim.x - sx || 1) * 0.3
    else if (watching && seen) yawTo = Math.sign(seen.x - sx || -1) * 0.75
    else if (acts) yawTo = mood === "thinking" ? 0.25 : 0.08
    else {
      const toPointer = pointer.active ? clamp((pointer.x - sx) / (width * 0.5), -1, 1) : 0
      const inMargin = !!road && !visiting && leg === "road" && along < (road.marks[1] ?? 0) - 1
      yawTo = inMargin ? -0.35 + toPointer * 0.25 : toPointer * 0.45
    }
    yaw = on && !on.stands ? yawTo : wrap(yaw + wrap(yawTo - yaw) * (1 - Math.exp(-9 * dt)))

    // -- at a drawing it sits down to watch --
    settled = !tour.open && visiting && visiting === want && visiting.kind === "diagram" && arrived && !going ? settled + dt : 0
    sit = damp(sit, settled > 0.35 ? 1 : 0, 5, dt)

    // -- it waves when it gets to its place in the hero the first time, and when it gets to the contact card --
    const inHero = !visiting && !leap && leg === "home"
    if (!o.still && !greeted && inHero && arrived && attached && !going) {
      greeted = true
      waveAt = wall + 0.2
    }
    const atEnd = !visiting && (leg === "road" ? !!road && along > road.total - 2 && attached : leg === "close")
    if (atEnd && !closed) {
      closed = true
      if (!o.still) waveAt = wall + 0.15
    }
    if (!atEnd) closed = false
    const ws = wall - waveAt
    const wave = ws > 0 && ws < WAVE ? Math.min(1, ws / 0.3, (WAVE - ws) / 0.35) : 0

    // -- where it looks: at what it was brought to see, else at the pointer; and it blinks --
    const headY = sg - size * (EYES - 0.48 * sit)
    // (at work with its crew that decides where it looks, not a drawing's light)
    if (on) {
      // it looks where it is going, and as it stops, at you
      lookYaw = damp(lookYaw, on.off > 60 * ride.z ? -0.32 : -0.85, 7, dt)
      lookPitch = damp(lookPitch, 0.02, 7, dt)
    } else if (watching && seen && !acts) {
      const dx = clamp((seen.x - sx) / (width * 0.3), -1, 1)
      const dy = clamp((seen.y - headY) / (height * 0.45), -1, 1)
      lookYaw = damp(lookYaw, dx * 0.5, 5, dt)
      lookPitch = damp(lookPitch, dy * 0.32, 5, dt)
    } else if (acts && !going) {
      // up at its thoughts, at the question as it is typed, at you as it talks, at what it shows
      let ly = 0, lp = 0.04
      const field = mood === "listening" ? document.querySelector(".lab .cw-ask")?.getBoundingClientRect() : null
      if (mood === "thinking") (ly = 0.4), (lp = -0.26)
      else if (field) {
        ly = clamp((field.left + 60 - sx) / (width * 0.3), -1, 1) * 0.5
        lp = clamp((field.top + field.height / 2 - headY) / (height * 0.35), -1, 1) * 0.3
      }
      else if (mood === "recording") (ly = -0.1), (lp = 0.06)
      else if (aim && (mood !== "talking" || wall % 3.4 < 1.5)) {
        // it looks at what it points at, and while it explains, glances back at you between times
        ly = clamp((aim.x - sx) / (width * 0.3), -1, 1) * 0.55
        lp = clamp((aim.y - headY) / (height * 0.45), -1, 1) * 0.3
      } else if (mood === "talking") (ly = 0.07 * Math.sin(wall * 0.8)), (lp = 0.02 + 0.035 * Math.sin(wall * 4.6))
      else if (pointer.active) {
        ly = clamp((pointer.x - sx) / (width * 0.35), -1, 1) * 0.5
        lp = clamp((pointer.y - headY) / (height * 0.5), -1, 1) * 0.28
      }
      lookYaw = damp(lookYaw, ly - Math.sin(yaw) * 0.4, 6, dt)
      lookPitch = damp(lookPitch, lp, 6, dt)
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
    studio.follow(sx, -sg, size)
    figure.root.rotation.y = yaw
    // -- the gestures it is drawn towards, its mouth, and a nod now and then --
    const target = {
      think: mood === "thinking" ? 1 : 0,
      talk: mood === "talking" ? 0.85 : 0,
      shrug: mood === "confused" ? 1 : 0,
      ear: mood === "recording" ? 1 : 0,
      brow: mood === "listening" || mood === "recording" ? 0.6 : mood === "thinking" ? -0.4 : 0,
      tilt: mood === "listening" ? 0.1 : mood === "recording" ? -0.06 : 0,
      point: aim && (visiting?.kind === "guide" ? arrived : true) && !going && mood !== "thinking" ? Math.sign(aim.x - sx || 1) : 0,
    }
    for (const k of Object.keys(cv) as (keyof typeof cv)[]) cv[k] = o.still ? target[k] : damp(cv[k], target[k], 7, dt)
    const clock = performance.now()
    const fall = (clock - tour.syllAt) / 1000
    const fromSyllable = acts && fall >= 0 && fall < 0.14 ? tour.syll * (1 - fall / 0.14) : 0
    // a voice opens it as loud as it is; the browser's own cannot be measured, so for that one it just moves
    const loud = acts && tour.speaking ? tour.loud() : 0
    const fromVoice = loud ?? clamp(0.35 + 0.35 * Math.sin(wall * 17) + 0.25 * Math.sin(wall * 9.3 + 1), 0, 1)
    const opened = Math.max(fromSyllable, fromVoice)
    // (quick to open, and a little slower to close)
    mouth = o.still ? 0 : damp(mouth, opened, !loud ? 28 : opened > mouth ? 40 : 22, dt)
    const landed = (wall - landedAt) / 0.34 // it gives as it lands
    const ns = (clock - tour.nodAt) / 1000
    const nod = acts && ns > 0 && ns < 0.42 ? Math.sin((ns / 0.42) * Math.PI) * 0.16 : 0
    const still = 1 - walk // it does not talk with its hands while it walks
    // the arm is raised to the height of what it points at: the angle from its shoulder
    const shoulderY = sg - size * SHOULDERS
    const pointTo = aim ? Math.atan2(shoulderY - aim.y, Math.max(20, Math.abs(aim.x - sx))) : 0
    pointLift = o.still ? pointTo : damp(pointLift, pointTo, 6, dt)
    figure.pose({
      walk: walk * (1 - sit),
      ride: seated,
      wind: on ? clamp01(on.going / 520) : 0,
      phase,
      t: wall,
      lookYaw,
      lookPitch: lookPitch + nod,
      wave,
      blink,
      sit,
      give: landed > 0 && landed < 1 ? Math.sin(landed * Math.PI) * (1 - 0.4 * landed) : 0,
      mouth,
      think: cv.think * still,
      talk: cv.talk * still * (1 - wave),
      shrug: cv.shrug * still,
      ear: cv.ear * still,
      brow: cv.brow,
      tilt: cv.tilt,
      point: cv.point * still,
      pointLift,
    })
    // standing at its place in the hero, it offers to talk: a bubble beside its face, or where the window ends there,
    // on its other side, over the Bullet
    if (o.hint) {
      const offer = greeted && !going && rested > 0.8 && inHero && !tour.open && sg > size * figure.top
      if (offer !== hintOn) {
        hintOn = offer
        o.hint.classList.toggle("is-on", offer)
      }
      if (offer) {
        const off = size * 1.12 + 10, wide = o.hint.offsetWidth
        const right = sx + off + wide + 10 <= width
        // (over its mirrors, not before them)
        const mirrors = sx - off - wide < ride.x + MIRRORS.x * ride.z ? ride.y - scrollY + MIRRORS.y * ride.z - o.hint.offsetHeight / 2 - 10 : Infinity
        o.hint.dataset.side = right ? "right" : "left"
        o.hint.style.transform = right
          ? `translate3d(${Math.round(sx + off)}px, ${Math.round(sg - size * 2.05)}px, 0) translateY(-50%)`
          : `translate3d(${Math.round(sx - off)}px, ${Math.round(Math.min(sg - size * 2.3, mirrors))}px, 0) translate(-100%, -50%)`
      }
    }
    const visible = sg > -size * HEIGHT * 0.2 && sg < height + size * figure.top
    // out of the window there is nothing to draw: the frame that cleared it stays up
    if (visible || stage.visible) {
      stage.visible = visible
      renderer.render(scene, camera)
    }
    // where it is, for the guide to hang its speech bubble on
    avatarAt.live = true
    avatarAt.shown = visible && sg > 0 && sg - size * figure.top < height
    avatarAt.x = sx
    avatarAt.feet = sg
    avatarAt.top = sg - size * (figure.top - 0.48 * sit)
    avatarAt.half = WIDTH * size * 0.5
    // in development it leaves what it is doing on window.__avatar, for the checks in the browser
    if (process.env.NODE_ENV !== "production")
      (window as unknown as { __avatar?: object }).__avatar = { x: sx, y: sg, px: pos.x, py: pos.y, lag: Math.hypot(tx - pos.x, ty - pos.y), yaw, walk, sit, mouth, visiting: visiting?.kind ?? "", leg, leaps: !!leap, attached, seated }
    return { x: sx, headY, size }
  }

  // ---- the loop ----
  let raf = 0, last = 0, running = false, disposed = false
  let night = o.dark
  let where = { x: 0, headY: 0, size: 0 }
  const tick = (now: number) => {
    if (!running) return
    const dt = Math.min((now - last) / 1000 || 0, 0.05)
    last = now
    wall += dt
    where = draw(dt, now)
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
  /** Is this point on the window on the figure? */
  const onFigure = (x: number, y: number) =>
    Math.abs(x - where.x) / (WIDTH * 0.6 * where.size) < 1 && Math.abs(y - where.headY) / (HEIGHT * 0.6 * where.size) < 1.4
  const onPointer = (e: PointerEvent) => {
    pointer.active = true
    pointer.x = e.clientX
    pointer.y = e.clientY
    // over the figure, the pointer says it can be clicked (it does not take the click from anything under it)
    const on = where.size > 0 && onFigure(e.clientX, e.clientY) && !(e.target as Element | null)?.closest?.("a, button, input, textarea, select, label, [role=button], [role=tab]")
    if (on !== over) {
      over = on
      if (on) document.documentElement.dataset.avatarOver = ""
      else delete document.documentElement.dataset.avatarOver
    }
  }
  const onLeave = () => (pointer.active = false)
  // clicked, it waves, and takes the reader to the lab (components/site/crew)
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.("a, button, input, textarea, select, label, [role=button], [role=tab]")) return
    if (!onFigure(e.clientX, e.clientY)) return
    if (wall - waveAt > WAVE) waveAt = wall
    if (!tour.open) window.dispatchEvent(new Event("avatar:chat"))
  }
  const onWave = () => (waveAt = wall)
  const onResize = () => {
    layout()
    redraw()
  }
  const onVisibility = () => (document.hidden ? stop() : start())

  layout()
  await renderer.compileAsync(scene, camera)
  const canvasWatcher = new ResizeObserver(() => {
    if (Math.abs(o.canvas.clientHeight - height) > 1 || Math.abs(o.canvas.clientWidth - width) > 1) onResize()
  })
  canvasWatcher.observe(o.canvas)
  window.addEventListener("resize", onResize)
  document.addEventListener("visibilitychange", onVisibility)
  window.addEventListener("pointermove", onPointer, { passive: true })
  window.addEventListener("click", onClick)
  window.addEventListener("avatar:wave", onWave)
  if (o.still) {
    window.addEventListener("scroll", redraw, { passive: true })
    window.addEventListener("avatar:pose", redraw)
    redraw()
  } else {
    document.documentElement.addEventListener("pointerleave", onLeave)
    start()
  }

  return {
    setDark(dark) {
      night = dark
      shadowMat.opacity = dark ? 0.7 : 0.5
      redraw()
      loadLight(season, !dark).then((light) => {
        if (disposed || night !== dark) return light.around.dispose()
        studio.set(light)
        redraw()
      }, console.error)
    },
    dispose() {
      disposed = true
      stop()
      cancelAnimationFrame(stillRaf)
      canvasWatcher.disconnect()
      window.removeEventListener("resize", onResize)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("scroll", redraw)
      window.removeEventListener("avatar:pose", redraw)
      window.removeEventListener("pointermove", onPointer)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("click", onClick)
      window.removeEventListener("avatar:wave", onWave)
      delete document.documentElement.dataset.avatarOver
      avatarAt.live = false
      avatarAt.shown = false
      o.hint?.classList.remove("is-on")
      pageWatcher?.disconnect()
      trail?.dispose()
      figure.dispose()
      studio.dispose()
      shadowTex.dispose()
      shadowMat.dispose()
      shadowGeo.dispose()
      renderer.dispose()
    },
  }
}
