import { createDrift, wander, type Look } from "@/components/snow/drift"
import { shelves, type Shelf } from "@/components/snow/tops"
import { flurry, loose, lying, weather, type Piece } from "@/components/snow/weather"
import { beam, bow, bullet, fort, GROUP, lamps, palm, PAINTS, type Paint, type Shape } from "./art"
import { drawn, outline } from "./letters"
import { tractor, TRACTOR, wheel } from "./tractor"

// The hero is one winter scene. My name stands in the snow with a low light behind it: the letters throw their shadow
// towards the reader, and the sides of them that the light reaches are bright. By night the letters are the lamps, and
// what they throw is light. The light goes where the pointer goes. A tractor from Punjab drives in and stops in the open
// snow; in front of it stands my Bullet, and my avatar walks in and stands beside that (components/avatar).
//
// The stylesheet lays all of it out (app/hero.css), and the name and the words are text. This measures where they are and
// draws the rest round them, in pixels of the page. Of one size everything is measured in `u`, which is what a pixel of
// the drawing at 1440 by 900 has become.

const TAU = Math.PI * 2
/** How far back the letters go, as a share of the way to the point that they are seen from. */
const DEEP = 0.028
/** How far the light goes to either side of its place, in `u`. */
const SWING = 330

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)

type Point = [x: number, y: number]
type Letter = { lines: number[][]; left: number; right: number; laid: Laid[] }
/** A piece of lying snow, and where its canvas begins on the page. */
type Laid = { piece: Piece; x: number; y: number }
/** A line that my name is set on: one, or in an upright window two, the last of them in front. */
type Row = { base: number; size: number; letters: Letter[]; sides: Sheet; crest: Sheet; caps: HTMLElement }

/** A canvas over a part of the page, in the page's own pixels. */
function createSheet(host: HTMLElement, z?: number) {
  const canvas = document.createElement("canvas")
  canvas.className = "hg-sheet"
  canvas.setAttribute("aria-hidden", "true")
  if (z !== undefined) canvas.style.zIndex = String(z)
  host.append(canvas)
  const ctx = canvas.getContext("2d")!
  let area = [0, 0, 0, 0]
  return {
    canvas,
    ctx,
    /** Lay it over (x0, y0) to (x1, y1). (left, top) is where its host begins on the page. */
    cover(left: number, top: number, x0: number, y0: number, x1: number, y1: number, dpr: number) {
      const x = Math.floor(x0), y = Math.floor(y0), w = Math.ceil(x1) - x, h = Math.ceil(y1) - y
      Object.assign(canvas.style, { left: `${x - left}px`, top: `${y - top}px`, width: `${w}px`, height: `${h}px` })
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr)
      area = [x, y, w, h]
    },
    clear() {
      ctx.clearRect(area[0], area[1], area[2], area[3])
    },
    /** Off the page, and out of memory. */
    drop() {
      canvas.width = canvas.height = 0
      canvas.remove()
    },
  }
}
type Sheet = ReturnType<typeof createSheet>

const trace = (ctx: CanvasRenderingContext2D, line: number[]) => {
  ctx.moveTo(line[0], line[1])
  for (let i = 2; i < line.length; i += 2) ctx.lineTo(line[i], line[i + 1])
  ctx.closePath()
}

export type Scene = {
  /** the theme has changed: read its colours again */
  look(): void
  /** somebody has started the Bullet, or the tractor */
  start(which: "bullet" | "tractor"): void
  dispose(): void
}

export function createScene(o: { hero: HTMLElement; sky: HTMLElement; still: boolean; christmas: boolean }): Scene | null {
  const { hero, sky, still, christmas } = o
  if (!document.createElement("canvas").getContext("2d")) return null
  const of = <T extends HTMLElement>(name: string) => hero.querySelector<T>(name)!
  const name = of(".hg-name"), acts = of(".hg-acts"), group = of(".hg-group"), bike = of(".hg-bike"), farm = of(".hg-tractor")
  const root = document.documentElement

  const land = createSheet(sky)
  const thrown = createSheet(sky)
  const lip = createSheet(hero, 21)
  const machine = createSheet(bike)
  const tied = createSheet(bike, 2)
  const body = createSheet(farm)
  const wheels = (["front", "rear"] as const).map((which) => {
    const sheet = createSheet(farm)
    sheet.canvas.classList.add("hg-wheel")
    return { which, sheet }
  })

  const paint = {} as Paint
  let night = false
  let page = ""
  let dpr = 1, u = 1
  let wide = 0, head = 0, foot = 0 // the page's width, and where the hero begins and ends on it
  let rows: Row[] = []
  let laid: Laid[] = []
  let ready = false
  /** The places of the Bullet and of the tractor on the page: their back wheels, and the pixels to a unit of them. */
  const at = { x: 0, y: 0, z: 1 }
  const far = { x: 0, y: 0, z: 1 }
  /** Where the light is, where it belongs, and where the pointer would have it. It is `high` over the feet of the letters. */
  const light = { x: 0, rest: 0, to: 0, high: 0 }

  // ---- colours ----
  const readPaint = () => {
    const css = getComputedStyle(root)
    for (const name of PAINTS) paint[name] = css.getPropertyValue(`--hg-${name}`).trim()
    page = css.getPropertyValue("--p-ground").trim()
    night = root.classList.contains("dark")
  }
  const look = (): Look => ({ snow: paint.snow, shade: paint["snow-shade"] })

  // ---- the snow that is lying ----
  /** Snow for a shelf (tops.ts) of something that was looked at from (left, top) on the page. (hx, hy) is where the host of its canvas begins. */
  const lay = (host: HTMLElement, hx: number, hy: number, left: number, top: number, s: Shelf, d: { most: number; seed: number; cliff?: number }) => {
    let low = Infinity, high = -Infinity
    s.top.forEach((y, i) => {
      if (y !== y) return
      low = Math.min(low, y)
      high = Math.max(high, y + s.hollow[i])
    })
    if (low > high) return []
    const above = Math.ceil(d.most * 1.15) + 2
    const x = left + s.x, y = Math.floor(top + low - above)
    const height = Math.ceil(top + high - y + d.most * 0.9) + 2
    const canvas = document.createElement("canvas")
    canvas.className = "hg-sheet"
    canvas.setAttribute("aria-hidden", "true")
    canvas.style.cssText = `left:${x - hx}px;top:${y - hy}px;width:${s.width}px;height:${height}px`
    host.append(canvas)
    const drift = createDrift(canvas, d.seed)
    drift.fit(s.top.map((v) => v + top - y), { ...d, step: s.step, width: s.width, height, hollow: s.hollow, round: true })
    if (!weather.snowing()) drift.cover(false, true)
    const it: Laid = { piece: { canvas, drift, look: look() }, x, y }
    lying.add(it.piece)
    laid.push(it)
    return [it]
  }
  const unlay = () => {
    for (const { piece } of laid) {
      lying.delete(piece)
      piece.canvas.remove()
    }
    laid = []
  }
  /** What would lie on something that is drawn on the page between (x0, y0) and (x1, y1). */
  const above = (draw: (c: CanvasRenderingContext2D) => void, [x0, y0, x1, y1]: number[], f: { step: number; ball: number; least?: number }) => {
    const left = Math.floor(x0) - 4, top = Math.floor(y0) - 4
    const found = shelves(
      (c) => {
        c.translate(-left, -top)
        draw(c)
      },
      { width: x1 - left + 4, height: y1 - top + 2, ...f },
    )
    return { left, top, found }
  }
  const bounds = (lines: number[][]) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const l of lines)
      for (let i = 0; i < l.length; i += 2) {
        box[0] = Math.min(box[0], l[i])
        box[1] = Math.min(box[1], l[i + 1])
        box[2] = Math.max(box[2], l[i])
        box[3] = Math.max(box[3], l[i + 1])
      }
    return box
  }
  const fill = (lines: number[][]) => (c: CanvasRenderingContext2D) => {
    c.beginPath()
    for (const l of lines) trace(c, l)
    c.fill()
  }
  /** The snow on each letter is by itself, or it would hang between them. */
  const onLetter = (row: Row, letter: Letter, seed: number) => {
    const { size } = row
    const { left, top, found } = above(fill(letter.lines), bounds(letter.lines), { step: size > 120 ? 1.5 : 1, ball: size * 0.055, least: size * 0.09 })
    const most = size * 0.092
    letter.laid = found.flatMap((s, k) => lay(row.caps, 0, head, left, top, s, { most: k ? Math.min(most * 0.55, s.room * 0.3) : most, seed: seed * 7 + k * 3 + 2, cliff: size * 0.06 }))
  }

  // ---- my name ----
  const dropRows = () => {
    for (const row of rows) {
      row.sides.drop()
      row.crest.drop()
      row.caps.remove()
    }
    rows = []
  }
  /** The letters as they stand on the page, with their outlines. */
  const readRows = () => {
    dropRows()
    const tall = parseFloat(getComputedStyle(name).getPropertyValue("--hg-tall")) || 1
    for (const word of name.children as HTMLCollectionOf<HTMLElement>) {
      // something with no height stands on the line that the letters stand on
      const mark = document.createElement("i")
      mark.style.cssText = "display:inline-block;width:0;height:0"
      word.append(mark)
      const base = mark.getBoundingClientRect().bottom + window.scrollY
      mark.remove()
      const size = parseFloat(getComputedStyle(word).fontSize)
      let row = rows.find((r) => Math.abs(r.base - base) < 4)
      if (!row) {
        // the last word is at z 11 in the stylesheet, and in front of the first
        const z = rows.length * 10
        const caps = document.createElement("div")
        caps.className = "hg-caps"
        caps.setAttribute("aria-hidden", "true")
        hero.append(caps)
        row = { base, size, letters: [], sides: createSheet(hero, z), crest: createSheet(hero, z), caps }
        rows.push(row)
      }
      const text = word.firstChild as Text
      for (let i = 0; i < text.length; i++) {
        if (!drawn(text.data[i])) continue
        const range = document.createRange()
        range.setStart(text, i)
        range.setEnd(text, i + 1)
        const box = range.getBoundingClientRect()
        const left = box.left + window.scrollX
        row.letters.push({ lines: outline(text.data[i], size, left, base, tall), left, right: left + box.width, laid: [] })
      }
    }
    rows.forEach((row, i) => {
      const over = i === rows.length - 1 ? 12 : 2
      row.caps.style.zIndex = String(over)
      row.crest.canvas.style.zIndex = String(over + 1)
    })
    const [first] = rows, last = rows[rows.length - 1]
    u = last.size / 208
    tallest = 0.66 * last.size * tall
    // it stands in the gap between the words, or where they are one above the other, in the room beside the first
    light.rest = rows.length > 1 ? mix(first.letters[first.letters.length - 1].right, wide, 0.5) : mix(last.letters[3].right, last.letters[4].left, 0.5)
    light.high = 262 * u
  }
  let tallest = 1 // how high the letters are

  /** The top of the drift that a row stands in, which its feet are under. */
  const drift = (row: Row, x: number) => {
    const { base, letters } = row, k = row.size / 208
    const mound = (at: number, broad: number, high: number) => high * Math.exp(-(((x - at) / (broad * k)) ** 2))
    const ends = mound(letters[0].left, 80, 12) + mound(letters[letters.length - 1].right, 90, 14)
    return base - k * (6 + 10 * wander(x / (165 * k), 1) + 6 * wander(x / (54 * k), 2) + ends)
  }
  /** Where the light on that ends. */
  const crest = (row: Row, x: number) => drift(row, x) + (row.size / 208) * (13 + 15 * wander(x / (90 * (row.size / 208)), 9))

  /** A closed shape and the same shape further back, and all that is between them, always the same way round so that they add up. */
  const extrude = (ctx: CanvasRenderingContext2D, line: number[], back: (x: number, y: number) => Point) => {
    const far: number[] = []
    for (let i = 0; i < line.length; i += 2) far.push(...back(line[i], line[i + 1]))
    const n = line.length
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n
      const ax = line[i], ay = line[i + 1], bx = line[j], by = line[j + 1], cx = far[j], cy = far[j + 1], dx = far[i], dy = far[i + 1]
      const turn = (cx - ax) * (dy - by) - (cy - ay) * (dx - bx)
      trace(ctx, turn > 0 ? [ax, ay, bx, by, cx, cy, dx, dy] : [dx, dy, cx, cy, bx, by, ax, ay])
    }
    return far
  }
  const drawSides = (row: Row) => {
    const { ctx } = row.sides, vy = row.base - 34 * u, k = 1 - DEEP
    const back = (x: number, y: number): Point => [light.x + (x - light.x) * k, vy + (y - vy) * k]
    row.sides.clear()
    ctx.fillStyle = paint.side
    for (const { lines } of row.letters) {
      ctx.beginPath()
      const far = lines.map((l) => extrude(ctx, l, back))
      ctx.fill()
      ctx.beginPath()
      for (const l of far) trace(ctx, l)
      ctx.fill()
    }
    if (!christmas) return
    // the snow on them is as deep as they are
    ctx.fillStyle = paint["snow-side"]
    ctx.beginPath()
    for (const { laid } of row.letters)
      for (const { piece, x, y } of laid.slice(0, 1))
        for (const { upper, lower } of piece.drift.outline()) {
          const line: number[] = []
          for (let i = 0; i < upper.length; i += 4) line.push(x + upper[i], y + upper[i + 1])
          for (let i = lower.length - 2; i >= 0; i -= 4) line.push(x + lower[i], y + lower[i + 1])
          extrude(ctx, line, back)
        }
    ctx.fill()
  }

  // ---- the ground ----
  /** The line of the ground that the buttons, the Bullet and I stand on: under the buttons, and then to where I walk. */
  let ridge = (_x: number) => 0
  const edge = (ctx: CanvasRenderingContext2D, f: (x: number) => number, colour: string, bottom: number, step = 4) => {
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(-8, bottom)
    for (let x = -8; x < wide + 8; x += step) ctx.lineTo(x, f(x))
    ctx.lineTo(wide + 8, f(wide + 8))
    ctx.lineTo(wide + 8, bottom)
    ctx.fill()
  }

  /** What the letters throw on the snow: a stem of them runs away from the light, and the higher a point is the further out it lands. */
  const drawThrown = (ctx: CanvasRenderingContext2D, row: Row) => {
    const { base } = row, vy = base - light.high, lx = light.x
    const line = (p: number[]) => {
      const out: number[] = []
      for (let i = 0; i < p.length; i += 2) {
        const f = Math.min(drift(row, p[i]) + 1, base - 2 * u)
        const near = Math.max(0.05, 1 - Math.max(0, f - p[i + 1]) / (tallest * (1 + (f - vy) / reach)))
        out.push(lx + (p[i] - lx) / near, vy + (f - vy) / near)
      }
      return out
    }
    const all = row.letters.flatMap((l) => l.lines.map(line))
    const far = (x: number) => base + u * (24 + 12 * wander(x / (120 * u), 17))
    // in two flat steps, the stronger one next to the letters
    ctx.fillStyle = paint.cast
    ctx.beginPath()
    for (const l of all) trace(ctx, l)
    ctx.fill()
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-8, base - 60 * u)
    for (let x = -8; x < wide + 14; x += 6) ctx.lineTo(x, far(x))
    ctx.lineTo(wide + 14, base - 60 * u)
    ctx.clip()
    ctx.fillStyle = paint["cast-2"]
    ctx.beginPath()
    for (const l of all) trace(ctx, l)
    ctx.fill()
    ctx.restore()
  }
  let reach = 1 // how far out the tops of the letters are thrown

  /** The drift over the feet of a row, with what the letters throw running across it. */
  const drawCrest = (row: Row) => {
    const { ctx } = row.crest, last = row === rows[rows.length - 1]
    row.crest.clear()
    ctx.save()
    ctx.beginPath()
    for (let x = -8; x < wide + 12; x += 4) ctx.lineTo(x, drift(row, x))
    if (last) for (let x = wide + 8; x > -12; x -= 4) ctx.lineTo(x, Math.max(crest(row, x), row.base + 5 * u))
    else ctx.lineTo(wide + 8, rows[rows.length - 1].base), ctx.lineTo(-8, rows[rows.length - 1].base)
    ctx.clip()
    edge(ctx, (x) => drift(row, x) - 1, paint.crest, row.base + 200 * u)
    edge(ctx, (x) => crest(row, x), last ? paint.field : paint.far, row.base + 400 * u)
    if (last) drawThrown(ctx, row)
    ctx.restore()
  }

  /** All that moves with the light. */
  const drawLit = () => {
    const last = rows[rows.length - 1]
    thrown.clear()
    drawThrown(thrown.ctx, last)
    for (const row of rows) {
      drawSides(row)
      if (row === last) drawCrest(row)
    }
  }

  const palmAt = { x: 0, y: 0, high: 0, lean: 0, ledges: [] as number[][] }
  const drawLand = () => {
    const { ctx } = land
    const [first] = rows, last = rows[rows.length - 1]
    const horizon = first.base - 24 * u
    land.clear()
    // the sky, in level bands
    ctx.fillStyle = paint.sky
    ctx.fillRect(0, 0, wide, horizon + 40 * u)
    const from = 84
    ;(["sky-2", "sky-3", "sky-4", "sky-5"] as const).forEach((band, i) => {
      const y = mix(from, horizon, [0.3, 0.54, 0.74, 0.89][i])
      edge(ctx, (x) => y + ((wander(x / (190 * u), i * 7 + 7) - 0.5) * 24 + (wander(x / (520 * u), i * 3 + 3) - 0.5) * 34) * u, paint[band], horizon + 40 * u, 8)
    })
    // low hills all along the horizon, the fort on its own, and the palm
    edge(ctx, (x) => horizon - u * (4 + 26 * wander(x / (230 * u), 61) + 9 * wander(x / (80 * u), 62)), paint["hill-2"], horizon + 40 * u, 6)
    const shapes = (list: Shape[], x: number, y: number, k: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(k, k)
      for (const s of list) {
        ctx.fillStyle = paint[s.paint]
        ctx.beginPath()
        trace(ctx, s.line)
        ctx.fill()
      }
      ctx.restore()
    }
    const two = rows.length > 1
    const k = two ? (wide * 0.72) / 582 : Math.min(1.7 * u, (horizon - 96) / 172)
    const fx = two ? wide * 0.86 : wide / 2 + 446 * u, fy = horizon + 6 * u
    shapes(fort(), fx, fy, k)
    if (night) {
      const lit = lamps(), n = lit.length - 2
      // (not those that would show between the letters, as specks)
      const under = two ? Infinity : last.base - 0.56 * tallest - 30 * u
      for (let i = 0; i <= n; i += 2) {
        const y = fy + lit[i + 1] * k
        if (i < n && y > under) continue
        ctx.fillStyle = i === n ? paint.mast : paint.lamp
        ctx.beginPath()
        ctx.arc(fx + lit[i] * k, y, (i === n ? 2.8 : 2.1) * Math.max(0.8, u), 0, TAU)
        ctx.fill()
      }
    }
    const tree = palm(palmAt.x, palmAt.y, palmAt.high, palmAt.lean)
    shapes(tree.shapes, 0, 0, 1)

    // the snow from the horizon down to the reader, each of its folds with an edge that catches the light
    edge(ctx, (x) => horizon - u * (6 * wander(x / (210 * u), 5) + 5 * wander(x / (60 * u), 6)), paint.far, foot + 60)
    edge(ctx, (x) => drift(last, x), paint.crest, foot + 60)
    edge(ctx, (x) => crest(last, x), paint.field, foot + 60)
    edge(ctx, (x) => ridge(x) - u * (4 + 7 * wander(x / (150 * u), 11)), paint.ridge, foot + 60)
    edge(ctx, ridge, paint.near, foot + 60)
    if (night) put(at, (c) => beam(c, paint, (wide - at.x) / at.z + 40))(ctx)
    ctx.fillStyle = paint.pool
    ctx.beginPath()
    ctx.ellipse(at.x + 95 * at.z, at.y + 5 * at.z, 162 * at.z, 10 * at.z, 0, 0, TAU)
    ctx.fill()
    // and the last of it is the page's own ground
    const hem = (x: number) => foot - u * (16 + 16 * wander(x / (240 * u), 33) + 5 * wander(x / (70 * u), 34))
    edge(ctx, (x) => hem(x) - 3.4 * u, paint.ridge, foot + 60)
    edge(ctx, hem, page, foot + 60)
  }

  // ---- the Bullet and the tractor ----
  /** Something in its own units, at its place on the page. */
  const put = (p: typeof at, draw: (c: CanvasRenderingContext2D) => void) => (c: CanvasRenderingContext2D) => {
    c.save()
    c.translate(p.x, p.y)
    c.scale(p.z, p.z)
    draw(c)
    c.restore()
  }
  /** By night the light is behind it, and shows along the top of it, `wide` pixels of it. */
  const rim = ({ canvas, ctx }: Sheet, draw: (c: CanvasRenderingContext2D) => void, wide: number) => {
    if (!night) return
    const shape = document.createElement("canvas")
    shape.width = canvas.width
    shape.height = canvas.height
    const c = shape.getContext("2d")!
    c.setTransform(ctx.getTransform())
    draw(c)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = "source-in"
    c.fillStyle = paint.rim
    c.fillRect(0, 0, shape.width, shape.height)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(shape, -0.76 * wide * dpr, -wide * dpr)
    ctx.restore()
  }
  const drawBike = () => {
    const draw = put(at, (c) => bullet(c, paint, { christmas }))
    machine.clear()
    rim(machine, draw, 1.7)
    draw(machine.ctx)
  }
  const drawTractor = () => {
    const draw = put(far, (c) => tractor(c, paint, { christmas }))
    const turn = (which: "front" | "rear") =>
      put(far, (c) => {
        c.translate(TRACTOR[which].x, TRACTOR[which].y)
        wheel(c, paint, which)
      })
    body.clear()
    rim(
      body,
      (c) => {
        draw(c)
        for (const { which } of wheels) turn(which)(c)
      },
      Math.max(1, 2 * far.z),
    )
    draw(body.ctx)
    for (const { which, sheet } of wheels) {
      sheet.clear()
      turn(which)(sheet.ctx)
    }
  }
  /** The bow, and the snow on the branches of the fir, which is gone when it does not snow. */
  const drawBow = () => {
    tied.clear()
    if (!christmas) return
    put(at, (c) => bow(c, paint, weather.snowing() ? 6 : 0))(tied.ctx)
  }

  /** The buttons are planted in the ground too: a little of it lies against their feet. */
  const drawLip = () => {
    lip.clear()
    const box = acts.getBoundingClientRect()
    if (rows.length > 1) return
    const l = box.left + window.scrollX - 46 * u, r = l + box.width + 92 * u, { ctx } = lip
    const end = (x: number) => smooth(clamp(Math.min(x - l, r - x) / (44 * u), 0, 1))
    ctx.fillStyle = paint.near
    ctx.beginPath()
    for (let x = l; x <= r; x += 3) ctx.lineTo(x, ridge(x) + 2 - (6 + 4 * wander(x / 74, 14)) * end(x))
    for (let x = r; x >= l; x -= 3) ctx.lineTo(x, ridge(x) + 2 + 6 * end(x))
    ctx.fill()
  }

  // ---- layout ----
  const layout = () => {
    if (!hero.offsetWidth) return // the page is being taken away
    unlay()
    farm.classList.remove("is-coming") // (it is measured where it stops)
    const sx = window.scrollX, sy = window.scrollY
    const rect = (el: HTMLElement) => {
      const b = el.getBoundingClientRect()
      return { left: b.left + sx, top: b.top + sy, right: b.right + sx, bottom: b.bottom + sy }
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    wide = root.clientWidth
    const all = rect(hero)
    head = all.top
    foot = Math.round(all.bottom)
    readRows()
    const [first] = rows, last = rows[rows.length - 1], two = rows.length > 1
    light.x = light.to = light.rest

    const g = rect(group)
    at.z = (g.right - g.left) / GROUP.width
    at.x = g.left - GROUP.left * at.z
    at.y = g.bottom
    const f = rect(farm)
    far.z = (f.right - f.left) / (TRACTOR.right - TRACTOR.left)
    far.x = f.left - TRACTOR.left * far.z
    far.y = f.bottom
    const words = rect(acts.parentElement!)
    // as far as the words, or the top of my hat
    reach = clamp((two ? g.top + 0.3 * (g.bottom - g.top) : words.top) - last.base - 16 * u, 8, 135 * u)

    // under the buttons, down to the Bullet, and out of the window without a step, for I walk in along it
    const b = rect(acts), behind = at.y - 34 * at.z / 1.34
    const ground: Point[] = two
      ? [[0, behind], [wide, behind]]
      : [[-90, b.bottom - 14 * u], [b.left + 60 * u, b.bottom - 1], [b.right - 30 * u, b.bottom], [g.left + 40 * u, behind], [wide + 100, behind]]
    ridge = (x) => {
      let i = 0
      while (i < ground.length - 2 && x > ground[i + 1][0]) i++
      const [x0, y0] = ground[i], [x1, y1] = ground[i + 1]
      return mix(y0, y1, smooth(clamp((x - x0) / (x1 - x0), 0, 1))) + 2.5 * u * Math.sin(x / (170 * u))
    }

    const base0 = first.base - 24 * u
    if (two) Object.assign(palmAt, { x: mix(first.letters[first.letters.length - 1].right, wide, 0.42), y: base0 + 14 * u, high: Math.min(first.size * 1.5, base0 - 90), lean: 0.12 })
    else Object.assign(palmAt, { x: light.rest - 4 * u, y: base0 + 12 * u, high: Math.min(292 * u, base0 - 60), lean: 0.06 })

    land.cover(0, 0, 0, 0, wide, foot + 40, dpr)
    thrown.cover(0, 0, 0, last.base - 50 * u, wide, last.base + reach + 4, dpr)
    lip.cover(0, head, b.left - 60 * u, b.bottom - 24, b.right + 60 * u, b.bottom + 24, dpr)
    for (const row of rows) {
      const from = row.letters[0].left, to = row.letters[row.letters.length - 1].right
      row.sides.cover(0, head, from - 40 * u, row.base - tallest - 40 * u, to + 40 * u, row.base + 4, dpr)
      row.crest.cover(0, head, 0, row.base - 60 * u, wide, row === last ? row.base + 34 * u : last.base + 2, dpr)
    }
    const bx = rect(bike)
    const cover = (s: Sheet) => s.cover(bx.left, bx.top, at.x - 76 * at.z, at.y - 270 * at.z, at.x + 270 * at.z, at.y + 6 * at.z, dpr)
    cover(machine)
    cover(tied)
    const pad = 4
    body.cover(f.left, f.top, f.left - pad, f.top - pad, f.right + pad, f.bottom + pad, dpr)
    farm.style.setProperty("--hg-far", `${wide - f.left + 60 * far.z}px`)
    for (const { which, sheet } of wheels) {
      const { x, y, r } = TRACTOR[which], hx = far.x + x * far.z, hy = far.y + y * far.z, half = r * far.z + pad
      sheet.cover(f.left, f.top, hx - half, hy - half, hx + half, hy + half, dpr)
      // it turns about its hub, and by as much as it has come
      sheet.canvas.style.transformOrigin = `${hx - f.left - sheet.canvas.offsetLeft}px ${hy - f.top - sheet.canvas.offsetTop}px`
      sheet.canvas.style.setProperty("--hg-turn", `${(wide - f.left + 60 * far.z) / (r * far.z)}rad`)
    }

    if (christmas) {
      rows.forEach((row, r) => row.letters.forEach((letter, i) => onLetter(row, letter, r * 5 + i)))
      palm(palmAt.x, palmAt.y, palmAt.high, palmAt.lean).ledges.forEach((ledge, i) => {
        const { left, top, found } = above(fill([ledge]), bounds([ledge]), { step: 2, ball: 5 * u })
        if (found[0]) lay(sky, 0, 0, left, top, found[0], { most: Math.max(3.5, 6.5 * u), seed: i + 2 })
      })
      // on the Bullet: not on the bars and the lamps, or it would not be known for one
      const on = above(
        put(at, (c) => bullet(c, paint, { christmas, bare: true })),
        [at.x - 40 * at.z, at.y - 150 * at.z, at.x + 262 * at.z, at.y - 60 * at.z],
        { step: 2, ball: 3 },
      )
      if (on.found[0]) lay(bike, bx.left, bx.top, on.left, on.top, on.found[0], { most: 8 * at.z, seed: 3, cliff: 12 * at.z })
      const over = above(put(far, (c) => tractor(c, paint, { christmas, bare: true })), [f.left, f.top, f.right, far.y - 100 * far.z], { step: far.z > 0.4 ? 1.5 : 1, ball: 2 })
      if (over.found[0]) lay(farm, f.left, f.top, over.left, over.top, over.found[0], { most: Math.max(3, 13 * far.z), seed: 8, cliff: 9 * far.z })
    }
    Object.assign(flurry, { until: christmas ? foot : 0, horizon: first.base - 20 * u })
    drawAll()
    // the snowfall draws what is lying, and with motion reduced both it and my avatar have to be told
    window.dispatchEvent(new Event("snow:laid"))
    window.dispatchEvent(new Event("avatar:pose"))
  }
  const drawAll = () => {
    drawLand()
    for (const row of rows) drawCrest(row)
    drawLit()
    drawTractor()
    drawBike()
    drawBow()
    drawLip()
  }

  // ---- the light goes where the pointer goes ----
  let raf = 0, then = 0
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - then) / 1000)
    then = now
    const off = light.to - light.x
    light.x = Math.abs(off) < 0.3 ? light.to : light.x + off * (1 - Math.exp(-dt * 3.4))
    drawLit()
    raf = light.x === light.to ? 0 : requestAnimationFrame(tick)
  }
  const shine = (x: number) => {
    light.to = light.rest + clamp((x - light.rest) * 0.62, -SWING * u, SWING * u)
    if (raf || !ready || light.to === light.x) return
    then = performance.now()
    raf = requestAnimationFrame(tick)
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && window.scrollY < foot - 200) shine(e.clientX + window.scrollX)
  }
  const onLeave = () => shine(light.rest)

  let gone = false
  let was = ""
  const size = () => `${root.clientWidth} ${hero.offsetWidth} ${hero.offsetHeight} ${window.devicePixelRatio}`
  const sizes = new ResizeObserver(() => {
    if (!ready || size() === was) return
    was = size()
    layout()
  })
  const unhear = weather.subscribe(() => {
    if (ready) drawBow()
  })
  const onStop = (e: AnimationEvent) => {
    if (e.animationName === "hg-come") farm.classList.remove("is-coming")
  }
  const begin = () => {
    if (gone) return
    readPaint()
    ready = true
    was = size()
    layout()
    hero.dataset.live = sky.dataset.live = ""
    sizes.observe(hero)
    if (still) return
    farm.classList.add("is-coming")
    farm.addEventListener("animationend", onStop)
    // it comes round from the right as the page opens
    light.x = light.rest + SWING * 1.3 * u
    shine(light.rest)
    window.addEventListener("pointermove", onMove, { passive: true })
    root.addEventListener("pointerleave", onLeave)
  }
  // the letters are measured, so they have to be in their own typeface
  document.fonts.load(`800 40px ${getComputedStyle(name).fontFamily}`).then(begin, begin)

  const calm = new Map<HTMLElement, number>()
  const quiet = (it: HTMLElement) => {
    window.clearTimeout(calm.get(it))
    it.classList.remove("is-running")
  }
  return {
    look() {
      if (!ready) return
      readPaint()
      for (const { piece } of laid) {
        piece.look = look()
        piece.drift.touch()
      }
      drawAll()
      window.dispatchEvent(new Event("snow:laid"))
    },
    start(which) {
      const it = which === "bullet" ? bike : farm
      if (!ready || still || it.classList.contains("is-coming")) return
      // the stylesheet shakes it and lets it smoke (.is-running); here the snow comes off it
      quiet(it)
      void it.offsetWidth // (so that it begins again)
      it.classList.add("is-running")
      calm.set(it, window.setTimeout(quiet, 3400, it))
      for (const { piece } of laid) {
        if (piece.canvas.parentElement !== it) continue
        const off = piece.drift.shake(0.8), box = piece.canvas.getBoundingClientRect()
        for (let i = 0; i < Math.min(26, off / 14); i++)
          loose.push({
            x: box.left + (0.1 + 0.6 * Math.random()) * box.width,
            y: box.top + Math.random() * box.height * 0.5,
            vx: (Math.random() - 0.6) * 220,
            vy: -60 - Math.random() * 190,
            size: 3 + Math.random() * 6,
          })
      }
    },
    dispose() {
      gone = true
      ready = false
      cancelAnimationFrame(raf)
      quiet(bike)
      quiet(farm)
      farm.classList.remove("is-coming")
      farm.removeEventListener("animationend", onStop)
      sizes.disconnect()
      unhear()
      window.removeEventListener("pointermove", onMove)
      root.removeEventListener("pointerleave", onLeave)
      unlay()
      dropRows()
      for (const sheet of [land, thrown, lip, machine, tied, body, ...wheels.map((w) => w.sheet)]) sheet.drop()
      delete hero.dataset.live
      delete sky.dataset.live
      flurry.until = 0
    },
  }
}
