// The drawings of the hero: the fort on its hill and a palm, which are far off, and my Bullet, which is close by (the
// tractor behind it is in tractor.ts). Flat tones, and an ink line round what is close by, as my avatar is drawn.

/** Every colour by what it is for. The stylesheet has them as --hg-<name>, by day and by night, at Christmas and not (app/hero.css). */
export const PAINTS = [
  // the sky from the top down, the fort's hill, the palm, the lamps on the path up to the fort and the one on its mast
  "sky", "sky-2", "sky-3", "sky-4", "sky-5", "hill", "hill-2", "palm", "palm-2", "lamp", "mast",
  // the sides of the letters, and of the snow on them; the snow that is lying, lit and in its own shade
  "side", "snow-side", "snow", "snow-shade",
  // the ground from the horizon to the reader, and what the letters throw on it, close to them and further out
  "far", "crest", "field", "ridge", "near", "cast", "cast-2", "pool",
  // the Bullet: the ink line, its enamel, the lines painted on it (brass), its bright metal, its rubber, its lamp; and the fir tied to it
  "ink", "enamel", "enamel-3", "brass", "brass-2", "brass-3", "metal", "metal-2", "metal-3", "rubber", "rubber-2", "seat", "seat-2",
  "glass", "shine", "beam", "beam-2", "rim", "red", "red-2", "fir", "fir-2", "trunk",
  // the tractor: its enamel in shade and in the light, what is painted on it, its iron, the lugs of its tyres, its coloured lamps
  "tractor", "tractor-2", "tractor-3", "marigold", "marigold-2", "parrot", "parrot-2", "peacock", "cream", "iron", "iron-2", "lug",
  "bulb", "bulb-2", "bulb-3", "bulb-4",
] as const
export type PaintName = (typeof PAINTS)[number]
export type Paint = Record<PaintName, string>

/** A flat shape: its closed outline as x, y, x, y ... */
export type Shape = { line: number[]; paint: PaintName }

const TAU = Math.PI * 2
const LINE = 2.6 // the ink line, as heavy as the one round my avatar

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** What the things with an ink line are drawn with. `line` is how heavy the ink is, 0 for none; round what is small, or on something else, it is `fine`. */
export function pen(ctx: CanvasRenderingContext2D, ink: string, heavy = LINE, fine = heavy) {
  const path = (d: string | Path2D) => (typeof d === "string" ? new Path2D(d) : d)
  /** a line in a colour, without ink */
  const rule = (d: string | Path2D, colour: string, width: number) => {
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.stroke(path(d))
  }
  const draw = (d: string | Path2D, fill: string | null, line = heavy) => {
    const p = path(d)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(p)
    }
    if (line) rule(p, ink, line)
  }
  const oval = (x: number, y: number, rx: number, ry: number, fill: string | null, line = fine, turn = 0) => {
    const p = new Path2D()
    p.ellipse(x, y, rx, ry, turn, 0, TAU)
    draw(p, fill, line)
  }
  return {
    rule,
    draw,
    oval,
    disc: (x: number, y: number, r: number, fill: string | null, line = fine) => oval(x, y, r, r, fill, line),
    /** a line in a colour with ink on both sides of it: a tube, a rope */
    rod(d: string, colour: string, width: number, line = fine) {
      rule(d, ink, width + line * 2)
      rule(d, colour, width)
    },
  }
}

/** Part of a circle, from one angle to another in degrees, counted against the clock from the right. */
function arc(x: number, y: number, r: number, from: number, to: number) {
  const p = new Path2D()
  p.arc(x, y, r, -radians(from), -radians(to), true)
  return p
}

/** The same with a width: a mudguard, the plate on it. */
function band(x: number, y: number, outer: number, inner: number, from: number, to: number) {
  const p = arc(x, y, outer, from, to)
  p.arc(x, y, inner, -radians(to), -radians(from))
  p.closePath()
  return p
}

// ---------------------------------------------------------------- the fort

// Sinhagad, as it is seen from Pune: a slope, a step of rock, a slope, the scarp, and its flat top, which is at TOP. It
// stands on the horizon, which is y = 0, and (0, 0) is under the middle of it.

const TOP = 112
const SLOPE_UP = [-291, 0, -237, 14, -199, 30, -173, 44, -168, 54, -147, 66, -131, 82, -125, 104, -121, TOP]
const SLOPE_DOWN = [81, TOP - 2, 87, 100, 91, 80, 113, 62, 139, 50, 143, 40, 179, 24, 227, 10, 291, 0]
/** What stands along the edge of it: round towers, with a low wall between them. The gate is between the two that are close together. */
const TOWERS = [-111, -61, -37, 25, 71]
const MAST = -3

/** A scarp: bare rock under a level edge. `foot` is how deep it goes at some places along it, with a gully here and there. */
function scarp(from: number, to: number, top: number, foot: number[]): Shape {
  const line = [from, -top, to, -top]
  for (let i = foot.length - 2; i >= 0; i -= 2) line.push(foot[i], foot[i + 1] - top)
  return { line, paint: "hill-2" }
}

export function fort(): Shape[] {
  const hill: number[] = []
  const at = (x: number, h: number) => hill.push(x, -h)
  for (let i = 0; i < SLOPE_UP.length; i += 2) at(SLOPE_UP[i], SLOPE_UP[i + 1])
  TOWERS.forEach((x, i) => {
    at(x - 7.4, TOP)
    at(x - 6.4, TOP + 9)
    at(x + 6.4, TOP + 9)
    at(x + 7.4, TOP)
    const next = TOWERS[i + 1]
    if (!next) return
    if (next - x < 30) {
      at(x + 8, TOP - 5) // the gate
      at(next - 8, TOP - 5)
      return
    }
    // the wall, with its teeth
    const n = Math.round((next - x - 16) / 9), from = x + 8, wide = (next - x - 16) / n
    for (let k = 0; k < n; k++) {
      at(from + k * wide, TOP + 3)
      at(from + (k + 0.5) * wide, TOP + 3)
      at(from + (k + 0.5) * wide, TOP + 0.4)
      at(from + (k + 1) * wide, TOP + 0.4)
    }
  })
  for (let i = 0; i < SLOPE_DOWN.length; i += 2) at(SLOPE_DOWN[i], SLOPE_DOWN[i + 1])
  // the mast with its two crosspieces: one side of it from the foot up, and the other side back down
  const mast: number[] = []
  const half = [[3.4, 0], [1.1, 30], [5, 30], [5, 32], [1.1, 32], [1.1, 40], [3.6, 40], [3.6, 42], [1, 42], [0.8, 56]]
  for (const [w, h] of half) mast.push(MAST - w, -TOP - h)
  for (const [w, h] of half.reverse()) mast.push(MAST + w, -TOP - h)
  return [
    { line: mast, paint: "hill" },
    { line: hill.concat(291, 40, -291, 40), paint: "hill" },
    scarp(-122, 83, TOP - 4, [
      -127, 20, -111, 25, -104, 23, -100, 12, -96, 24, -77, 27, -63, 21, -53, 22, -49, 3, -45, 3, -40, 21, -25, 26, -3, 24, 7, 27, 12, 9, 17, 26,
      39, 22, 51, 24, 58, 13, 62, 24, 79, 26, 88, 21,
    ]),
    scarp(-169, 3, 53, [-171, 8, -151, 11, -139, 9, -135, 3, -130, 9, -103, 12, -81, 9, -75, 10, -71, 2, -66, 10, -37, 9, -13, 5]),
    scarp(55, 143, 48, [67, 4, 91, 9, 103, 8, 107, 3, 111, 9, 133, 10, 145, 7]),
  ]
}

/** The lamps on the path up to the fort, as x, y, x, y ..., with the light on the mast last. They are lit at night. */
export function lamps(): number[] {
  // the path climbs to the gate in turns that get shorter
  const path = [[-179, 18], [67, 34], [-111, 59], [15, 78], [-49, 94], [-49, 110]]
  const out: number[] = []
  for (let i = 0; i < path.length - 1; i++) {
    const [x, h] = path[i], [u, v] = path[i + 1], n = Math.max(1, Math.round(Math.hypot(u - x, v - h) / 15))
    for (let k = 0; k < n; k++) {
      // after a turn they are half a step late, or they would hang right over those before it
      const late = i ? 0.5 : 0, t = k ? (k + late) / (n + late) : 0
      out.push(mix(x, u, t), -mix(h, v, t))
    }
  }
  out.push(MAST, -TOP - 57)
  return out
}

// ---------------------------------------------------------------- the palm

/** Its fronds, furthest first: the rib of each from the crown out, over and down, as a curve, in shares of the trunk's height. */
const FRONDS: { rib: number[]; leaf: number; paint: PaintName }[] = [
  { rib: [0.03, -0.16, 0.1, -0.27, 0.23, -0.26], leaf: 0.1, paint: "palm-2" },
  { rib: [-0.06, -0.19, -0.2, -0.31, -0.37, -0.18], leaf: 0.13, paint: "palm-2" },
  { rib: [0.14, -0.22, 0.36, -0.26, 0.5, -0.06], leaf: 0.14, paint: "palm-2" },
  { rib: [0.16, -0.03, 0.31, 0.1, 0.35, 0.38], leaf: 0.15, paint: "palm-2" },
  { rib: [-0.15, -0.02, -0.3, 0.1, -0.33, 0.4], leaf: 0.15, paint: "palm-2" },
  { rib: [0.2, -0.16, 0.48, -0.08, 0.61, 0.21], leaf: 0.19, paint: "palm" },
  { rib: [-0.2, -0.18, -0.48, -0.12, -0.62, 0.16], leaf: 0.19, paint: "palm" },
]

/**
 * A coconut palm that stands at x, y. `height` is all of it, with its crown, which rises over the top of the trunk by a
 * quarter of that. `ledges` are the outlines that snow can lie on, frond by frond.
 */
export function palm(x: number, y: number, height: number, lean: number): { shapes: Shape[]; ledges: number[][] } {
  const h = height / 1.26, tx = x + lean * h, ty = y - h
  const shapes: Shape[] = [], ledges: number[][] = []

  // the trunk: thick at the foot, then slim all the way, ringed, and never quite straight
  const left: number[] = [], right: number[] = []
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, w = h * (0.022 + 0.02 * Math.max(0, 1 - t * 5) ** 1.6 - 0.003 * t) * (i % 2 ? 1.1 : 0.92)
    const px = x + lean * h * (0.25 * t + 0.75 * t * t), py = y - h * t
    left.push(px - w, py)
    right.unshift(px + w, py)
  }

  for (const { rib, leaf, paint } of FRONDS) {
    const on = (t: number, k: 0 | 1) => h * (3 * t * (1 - t) ** 2 * rib[k] + 3 * t * t * (1 - t) * rib[k + 2] + t ** 3 * rib[k + 4])
    const upper: number[] = [], lower: number[] = [], N = 13
    for (let i = 0; i <= N; i++) {
      const t = i / N, px = tx + on(t, 0), py = ty + on(t, 1)
      upper.push(px, py)
      if (!i || i === N) continue
      // leaflets hang from the rib and point a little towards its end, longest before the middle: each is a tooth
      const u = Math.min(1, t + 0.02), way = Math.atan2(on(u, 1) - on(t, 1), on(u, 0) - on(t, 0))
      const long = h * leaf * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.72)) ** 0.8
      const ux = Math.cos(way) * 0.55, uy = Math.sin(way) * 0.4 + 0.72
      const v = t + 0.55 / N, mx = tx + on(v, 0), my = ty + on(v, 1)
      lower.unshift(mx + ux * long * 0.22, my + uy * long * 0.22, px + ux * long, py + uy * long)
    }
    shapes.push({ line: upper.concat(lower), paint })
    // snow lies along the rib, but not on the end of it if that hangs
    let end = upper.length
    while (end > 8 && upper[end - 1] - upper[end - 3] > Math.abs(upper[end - 2] - upper[end - 4]) * 1.25) end -= 2
    const under: number[] = []
    for (let i = 0; i < end; i += 2) under.unshift(upper[i], upper[i + 1] + 4)
    ledges.push(upper.slice(0, end).concat(under))
  }
  shapes.splice(5, 0, { line: left.concat(right), paint: "palm" })
  // the coconuts under the crown
  for (const [ox, oy] of [[-0.05, 0.035], [0.046, 0.04], [0, 0.066]]) {
    const nut: number[] = []
    for (let k = 0; k < 14; k++) nut.push(tx + ox * h + Math.cos((k / 14) * TAU) * h * 0.036, ty + oy * h + Math.sin((k / 14) * TAU) * h * 0.04)
    shapes.push({ line: nut, paint: "palm-2" })
  }
  return { shapes, ledges }
}

// ---------------------------------------------------------------- the Bullet

// It is drawn from where its back wheel stands, (0, 0), at 0.14 units to a millimetre: 1370 mm between the axles, 660 mm
// across a wheel. My avatar stands beside its front wheel, in the same units.

/** The Bullet and me beside it: how far to the left of the back wheel that begins, how wide and how high it is, and where I stand. */
export const GROUP = { left: -69, width: 437, height: 262, seat: 306 }
const BASE = 192
const WHEEL = 46

const SEAT_LINE = "M73 -105C68 -112 56 -114.6 40 -114.2L-8 -114.6C-16 -115 -24 -117.6 -28.6 -114.6C-33 -111 -32 -102 -27.6 -99.4L58 -96.8C68 -96.8 76 -99.6 73 -105Z"
const TANK =
  "M67 -99C62.6 -105 69 -111.6 78 -117C91 -126 105 -132 118.6 -132.4C132 -132.8 141 -125 140.4 -114" +
  "C140 -104 131 -98.4 120 -97.4C104 -96 85 -96 75 -96.4C70.5 -96.6 68.4 -97.4 67 -99Z"
/** The underside of the silencer, from its tail to the pipe. */
const UNDER = "L-47 -36L-38 -35.8C-30 -34.4 -22 -33 -10 -32.6L74 -26.8C81 -26.8 85 -29.4 92 -29.8Z"
const SILENCER = "M92 -35.2C85 -35.6 82 -37.6 76 -38.6L-10 -44.4C-22 -45 -30 -42.6 -38 -40.8L-47 -40.6" + UNDER
/** The front plate says UP 14: that much means Ghaziabad, and is nobody's number. Where each letter is on the round of the wheel, and its strokes. */
const UP_14: [turn: number, stroke: string][] = [
  [6, "M-2.6 -3.4V0.7C-2.6 4.3 2.6 4.3 2.6 0.7V-3.4"],
  [13.8, "M-2.2 3.4V-3.4H0.3C3.4 -3.4 3.4 0.7 0.3 0.7H-2.2"],
  [24.8, "M-2 -2L0.3 -3.4V3.4"],
  [31.4, "M1.3 3.4V-3.4L-2.7 1.5H2.9"],
]

/** The light that its headlamp throws at night, in flat steps: along the snow, past where I stand, to `far`. */
export function beam(ctx: CanvasRenderingContext2D, paint: Paint, far: number) {
  const { draw } = pen(ctx, paint.ink)
  ctx.save()
  // it is sheer, and the more so towards its edges and its end
  for (const [share, spread, colour] of [[1, 1, "beam-2"], [0.8, 0.8, "beam-2"], [0.56, 0.56, "beam"]] as const) {
    const x = 170 + (far - 170) * share
    ctx.globalAlpha = 0.13
    draw(`M170 -139L${x} ${-127 - 62 * spread}Q${x + 26 * share} -60 ${x} ${8 * spread}L${170 + 128 / spread ** 0.5} ${4 * spread}L170 -115Z`, paint[colour], 0)
  }
  ctx.restore()
}

/** A Bullet Standard on its centre stand; at Christmas with a fir strapped on behind. `bare`: only what snow can lie on. */
export function bullet(ctx: CanvasRenderingContext2D, paint: Paint, o: { christmas: boolean; bare?: boolean }) {
  const { draw, rule, rod, oval, disc } = pen(ctx, paint.ink)
  ctx.save()
  ctx.lineJoin = ctx.lineCap = "round"

  if (o.bare) {
    // only what snow lies on. The bars and the lamps in front are kept clear, or it would not be known for a Bullet
    draw(band(BASE, -WHEEL, 69, 54, 47, 97), paint.shine, 0)
    ctx.beginPath()
    ctx.rect(-60, -200, 189, 200) // as far as the nacelle, which is in front of the tank
    ctx.clip()
    draw(SEAT_LINE, paint.seat)
    draw(TANK, paint.enamel)
    ctx.restore()
    return
  }

  const wheel = (x: number, turn: number, hub: number) => {
    const y = -WHEEL
    for (let k = 0; k < 20; k++) {
      // the spokes leave the hub at a slant and cross each other
      const a = turn + (k / 20) * TAU, b = a + (k % 2 ? 0.34 : -0.34)
      rule(`M${x + Math.cos(b) * 8} ${y + Math.sin(b) * 8}L${x + Math.cos(a) * 32} ${y + Math.sin(a) * 32}`, paint["metal-3"], 0.9)
    }
    disc(x, y, 38.9, null, 14.6)
    rule(arc(x, y, 40.2, 0, 360), paint.rubber, 7.4)
    rule(arc(x, y, 33.8, 0, 360), paint.metal, 2.8)
    rule(arc(x, y, 41.4, 112, 160), paint["rubber-2"], 1.7)
    disc(x, y, hub, paint["metal-2"], 2)
    disc(x, y, hub * 0.62, paint.metal, 1.3)
    disc(x, y, 1, null, 2)
  }

  if (o.christmas) fir(ctx, paint)

  // the stand, the wheels, the frame
  rod("M72 -34L69 -3", paint["metal-3"], 2.4, 2)
  rod("M64 -36L58 -3M53 -1.6L64 -1.6", paint["metal-3"], 2.8, 2)
  wheel(0, 0.1, 10)
  wheel(BASE, 0.2, 11.5)
  rod("M138 -112L127 -48", paint.enamel, 3.4, 1.8)
  rod("M62 -98L58 -50L0 -46", paint.enamel, 3.6, 1.8)

  // the back mudguard, wrapped deep round the wheel, with its stay and the lamp on it
  rule("M-2 -48L-50 -60", paint.ink, 2)
  draw("M-48 -84L-58 -85L-55 -68L-50 -66Z", paint["metal-2"], 2)
  draw("M-57 -86.6C-64.6 -87.4 -67 -80 -64 -73.4C-62 -69 -57.6 -67 -54.4 -67.6Z", paint.red, 2.2)
  rule("M-61.4 -82.4C-62.6 -80 -62.4 -77 -61.4 -74.8", paint.shine, 1.3)
  draw(band(0, -WHEEL, 55, 42.6, 40, 187), paint.enamel)
  rule(arc(0, -WHEEL, 51.4, 118, 158), paint["enamel-3"], 2.4)
  rule(arc(0, -WHEEL, 51.4, 163, 168), paint["enamel-3"], 2.4)
  rule(arc(0, -WHEEL, 46, 50, 184.5), paint.brass, 1.5)

  // the air goes in behind the cylinder: the hose from the filter, and the carburettor
  rod("M60 -82L92 -85", paint.rubber, 6, 2)
  draw("M86 -91L99 -91L99 -80L96 -74L89 -74L86 -80Z", paint["metal-2"], 1.8)

  // the engine: the gearbox, the crankcase, the fins of the cylinder, its head with the rockers on it
  draw("M65 -64C72 -69 88 -69 96 -64L96 -32C88 -28 72 -28 65 -34C60 -44 60 -56 65 -64Z", paint["metal-2"])
  draw("M95 -67L130 -67C136 -62 138 -50 134 -40C131 -30 124 -25 112 -25L98 -25C91 -27 90 -32 90 -44C90 -56 91 -63 95 -67Z", paint["metal-2"])
  draw("M103 -85L129 -85L129 -67L103 -67Z", paint["metal-3"], 1.6)
  for (let k = 0; k < 4; k++) rod(`M103 ${-69.6 - k * 4.4}L129.4 ${-69.6 - k * 4.4}`, paint["metal-2"], 1.7, 1)
  draw("M106 -92L107 -99L114 -99L115 -92M117 -92L118 -99L125 -99L126 -92", paint.metal, 1.8)
  draw("M100.5 -87C100 -92 103 -94.5 107 -94.5L125 -94.5C130 -94.5 133 -92 132 -87L130 -85L102.5 -85Z", paint.metal, 2)
  rule("M102 -89.6L131 -89.6", paint.ink, 1.1)
  // the timing cover, polished
  draw("M101 -60C108 -65 120 -64 127 -57C134 -50 134 -39 126 -34.5C117 -30.5 103 -31.5 98.5 -38C95 -45 96 -56 101 -60Z", paint.metal, 2)
  draw("M99.6 -40C108 -34.6 122 -36 128.4 -50.6C131.4 -44 130 -37.4 125.4 -35C117 -31.4 103.4 -32.4 99.6 -40Z", paint["metal-2"], 0)
  oval(114, -48.4, 9.4, 6.2, null, 1.2)
  rule("M100.4 -50C101.4 -55.4 105 -59 110 -60.2", paint.shine, 1.8)
  disc(80, -49, 9.6, paint.metal, 2)

  // the pipe sweeps down in front of it and runs into the long silencer
  rod("M129 -90C140 -92 143.5 -84 141.5 -75L135 -48C132 -36 126 -32 114 -32L88 -32.5", paint.metal, 4.8, 2)
  draw(SILENCER, paint.metal, 0)
  draw("M92 -32C85 -31.6 82 -29.8 76 -30.4L-10 -36.4C-22 -37 -30 -37.8 -47 -37.8" + UNDER, paint["metal-2"], 0)
  rule("M70 -36.2L4 -40.8M-3 -41.2L-8 -41.4", paint.shine, 1.6)
  draw(SILENCER, null)
  rod("M69 -36.6L78 -36.2", paint.rubber, 3.4, 1.4)

  // the kick-start, folded up
  rod("M80 -49C78 -60 74 -64 71 -76", paint.metal, 2.6, 1.6)
  rod("M69.6 -77.6L78 -78.6", paint.rubber, 2.8, 1.5)
  disc(80, -49, 3.4, paint["metal-2"], 1.4)

  // the toolbox with its gold line, and the shock absorber
  draw("M24 -96.6L56 -97.4C64 -97 67 -90 65 -82C63 -70 57 -62 46 -61.4L32 -61.4C23 -62.4 19 -70 18 -80C17.4 -89 18 -96 24 -96.6Z", paint.enamel)
  draw("M25 -92L54 -93C58 -93 61 -91 61.4 -87L22 -85.6C21.6 -89 22.4 -92 25 -92Z", paint["enamel-3"], 0)
  rule("M27 -91L54.6 -92C60 -92 62 -88 60.6 -81.6C58.6 -72 54 -65.8 45 -65.4L33 -65.4C27 -66.4 23.4 -72 22.4 -80C21.8 -87 22.4 -91 27 -91Z", paint.brass, 1.4)
  disc(41, -78, 2.2, paint.metal, 1.2)
  rod("M3 -98L-1 -47", paint.metal, 5.6, 2)
  rod("M3 -98L1 -72", paint.enamel, 7, 2)
  rule("M1 -94L-0.6 -76", paint["enamel-3"], 1.5)

  // the seat
  draw(SEAT_LINE, paint.seat)
  rule("M-24 -112.6C-18 -112.4 -12 -111.4 -6 -111.2L38 -111C48 -111 58 -110 64 -106.6", paint["seat-2"], 2)
  rule("M-28 -103.4L70 -101.2", paint["metal-2"], 1.1)
  if (o.christmas) rope(ctx, paint)

  // the tank: the light on it, the double gold line, the rubber for his knee, the cap
  draw(TANK, paint.enamel)
  const lit = "M84 -118.6C95 -126 107 -129.6 118.6 -129.8C127 -130 133.6 -126.6 136 -121.4C129 -125 118 -126.6 107 -124.4C98 -122.6 90 -120.4 84 -118.6Z"
  draw(lit, paint["enamel-3"], 0)
  rule("M80 -113.4C93 -121 107 -124 119 -123.8C130 -123.4 135 -118.4 134.4 -112C133.6 -104.6 127 -101.4 117 -101L80 -100.4", paint.brass, 1.6)
  rule("M88 -113.6C98 -118.4 108 -120.6 118.4 -120.4C127 -120 130.8 -116.6 130.4 -111.8C129.8 -106.6 125 -104.4 116 -104.2L90 -103.8", paint.brass, 0.8)
  const pad = "M73.6 -109.6C77 -113.6 91 -115.4 95.6 -112.6C99.4 -110 98.6 -102.6 94.6 -100.4C89 -98.6 78 -98.4 73.8 -100.6C70.4 -102.6 70.6 -106.6 73.6 -109.6Z"
  draw(pad, paint.rubber, 1.8)
  rule("M76 -109L93.6 -110.8M75 -105.6L95 -106.6M76 -102.4L93.6 -102.6", paint["rubber-2"], 1.5)
  draw("M103 -132.4L105.4 -135L115.4 -135.2L118 -132.8Z", paint.metal, 1.8)

  // the front mudguard with its stays and the old kind of number plate, which stands along the top of it
  rule(`M${BASE} -46L${BASE - 52} -34M${BASE} -46L${BASE - 50} -62M${BASE} -46L${BASE + 36} -79.4`, paint.ink, 1.8)
  draw(band(BASE, -WHEEL, 67.4, 54, 47, 97), paint.shine, 2.2)
  draw(band(BASE, -WHEEL, 55, 42.6, 36, 199), paint.enamel)
  rule(arc(BASE, -WHEEL, 51.4, 122, 160), paint["enamel-3"], 2.4)
  rule(arc(BASE, -WHEEL, 51.4, 165, 170), paint["enamel-3"], 2.4)
  rule(arc(BASE, -WHEEL, 46, 38.5, 196.5), paint.brass, 1.5)
  for (const [turn, stroke] of UP_14) {
    ctx.save()
    ctx.translate(BASE, -WHEEL)
    ctx.rotate(radians(turn))
    ctx.translate(0, -61.2)
    rule(stroke, paint.ink, 1.9)
    ctx.restore()
  }
  // the fork over it
  rod(`M${BASE - 1} -46L${BASE - 24} -90`, paint.metal, 5.6, 2)
  rod(`M${BASE - 21} -85L${BASE - 36} -114`, paint.enamel, 8, 2)
  rule(`M${BASE - 24.6} -86L${BASE - 37} -110`, paint["enamel-3"], 1.6)
  disc(BASE - 1, -46, 4.6, paint.metal, 1.8)

  // the bars with the brake lever and the mirror, the nacelle, the headlamp, the two pilot lamps over it
  rod("M129 -153L124 -166", paint.metal, 1.4, 1.7)
  oval(123.4, -173.4, 7.2, 8.6, paint["metal-2"], 2.2)
  oval(121.4, -173.4, 5, 7, paint.glass, 1.2)
  rule("M119.4 -170.6L123.6 -176.6", paint.shine, 1.6)
  rod("M128 -150C122 -146 114 -143.6 105 -143", paint.metal, 1.5, 1.5)
  rod("M140 -145C139 -152 134 -154.6 126 -154L104 -150", paint.metal, 2.8, 2)
  rod("M118 -152.6L101 -149.4", paint.rubber, 5.4, 1.7)
  oval(164.6, -144.6, 2.4, 3.4, paint["brass-3"], 1.7)
  draw("M150 -110.6C144.6 -117 135 -122.6 131.4 -131C128.6 -138.6 130.6 -145.4 138 -147C147 -148.8 158 -147.4 167 -141L166 -112L160 -109Z", paint.enamel)
  draw("M136.4 -143.4C145 -145.2 153 -144 160 -141L161 -134.6C153 -138 144 -139 135 -137C134 -140 134.4 -142.6 136.4 -143.4Z", paint["enamel-3"], 0)
  oval(167, -126.8, 8, 15.6, paint.metal)
  oval(168.4, -126.8, 6, 12.4, paint["brass-3"], 1.4)
  oval(169.6, -127.6, 3.6, 8.6, paint.shine, 0)
  draw("M148.6 -146.6C151 -149.6 155 -150.4 158.6 -149.8L158.6 -141.8C154 -141.6 150.6 -143 148.6 -146.6Z", paint.metal, 1.8)
  oval(159, -145.8, 2.6, 4.2, paint["brass-3"], 1.8)
  ctx.restore()
}

/**
 * The four tiers of the fir from the ground up, drawn from the foot of its trunk. `over` is the upper side of each from
 * one end to the other, as curves, and spreads flat at its ends, so that snow can lie there; `under` is the way back.
 */
const TIERS = [
  {
    over: [
      -42, -22.6, -39, -25, -34, -25.2, -29, -26.4, -20, -28.6, -13, -35, -10, -48,
      -4, -49, 4, -49, 10, -48, 13, -35, 19, -27.6, 27, -25.2, 31, -24, 36, -23.6, 39.6, -20.4,
    ],
    under:
      "C37.6 -14 31 -11 24.6 -12.6C22 -7 15.4 -5.6 11 -9C8 -4 1 -3.6 -2.6 -8.6" +
      "C-6 -4 -13.4 -4.6 -16.4 -11C-21 -7.4 -27 -9 -29 -15.6C-35 -14 -41 -16.4 -42 -22.6Z",
  },
  {
    over: [
      -35.4, -53, -32.6, -55.6, -28.6, -55.8, -24, -57, -16, -59, -11, -65, -8.6, -76,
      -3, -77, 3, -77, 8.6, -76, 11, -65, 16, -58.4, 23, -56.2, 27, -55, 31, -55, 34, -52.4,
    ],
    under:
      "C33.6 -48.6 30 -46 26 -46.6C24.6 -41.8 19 -39.6 14.6 -42C12 -37 5.6 -36 2 -40.6" +
      "C-1 -36 -8 -36.4 -11 -42C-15.4 -38.4 -21.4 -39.6 -23.4 -46C-29 -44.6 -34.4 -47 -35.4 -53Z",
  },
  {
    over: [
      -28.2, -81.8, -26, -84, -23, -84.2, -19.4, -85.2, -13, -87, -8.6, -92, -6.6, -102,
      -2, -103, 2, -103, 6.6, -102, 8.6, -92, 12.4, -87, 18, -84.8, 21, -83.8, 24, -83.8, 26.6, -81.6,
    ],
    under:
      "C26 -77.6 22 -75.4 18 -76.4C16 -71.4 10.4 -70 7 -73C4 -68.4 -2 -68 -5.4 -73" +
      "C-9 -69.4 -15 -70 -17.6 -76C-22.6 -74.4 -27.2 -76.4 -28.2 -81.8Z",
  },
  {
    over: [
      -19.8, -107, -18, -109, -15.6, -109.4, -12.4, -110.4, -6, -112.6, -1.6, -119, -0.6, -129,
      -0.4, -130.4, 0.4, -130.4, 0.6, -129, 1.6, -119, 5.6, -112.4, 11.4, -110, 14, -109, 16.4, -108.8, 18.6, -106.8,
    ],
    under:
      "C18 -103.6 14.8 -101.6 11.2 -102.4C9 -98 4 -97 1 -100.4" +
      "C-2 -96.6 -7.6 -97 -10.4 -102.4C-14.4 -100.8 -18.8 -102.4 -19.8 -107Z",
  },
]
const outline = ({ over, under }: (typeof TIERS)[number]) => {
  let d = `M${over[0]} ${over[1]}`
  for (let i = 2; i < over.length; i += 6) d += `C${over.slice(i, i + 6).join(" ")}`
  return new Path2D(d + under)
}
/** Where the tree stands on the seat, and how far back it leans. */
const TREE = [4, -112, -0.1] as const

/** The tree that is going home on the back seat. */
function fir(ctx: CanvasRenderingContext2D, paint: Paint) {
  const { draw } = pen(ctx, paint.ink)
  ctx.save()
  ctx.translate(TREE[0], TREE[1])
  ctx.rotate(TREE[2])
  draw("M-4 -16L4 -16L4.6 6L-4.6 6Z", paint.trunk)
  TIERS.forEach((tier, i) => {
    const p = outline(tier)
    draw(p, paint.fir, 0)
    ctx.save()
    ctx.clip(p)
    // the side away from the light, and the shade of the tier above
    draw("M5 -132C8 -100 12 -60 8 0L60 0L60 -132Z", paint["fir-2"], 0)
    if (TIERS[i + 1]) {
      ctx.translate(-1, 5.5)
      draw(outline(TIERS[i + 1]), paint["fir-2"], 0)
    }
    ctx.restore()
    draw(p, null)
  })
  ctx.restore()
}

/** The snow on its branches, `deep` at most. It lies on one tier above another, so it is drawn here and not found from above like the rest. */
function frost(ctx: CanvasRenderingContext2D, paint: Paint, deep: number) {
  if (deep < 0.5) return
  ctx.save()
  ctx.translate(TREE[0], TREE[1])
  ctx.rotate(TREE[2])
  TIERS.forEach(({ over }, tier) => {
    const edge: [number, number][] = []
    for (let i = 0; i + 7 < over.length; i += 6) {
      for (let k = 0; k < 14; k++) {
        const t = k / 14, u = 1 - t
        const on = (j: number) => u ** 3 * over[i + j] + 3 * t * u * u * over[i + j + 2] + 3 * t * t * u * over[i + j + 4] + t ** 3 * over[i + j + 6]
        edge.push([on(0), on(1)])
      }
    }
    edge.push([over[over.length - 2], over[over.length - 1]])
    // it is deepest on the flat ends of the branches, rounds off at their tips, and hangs over them in lobes
    const crest: string[] = [], hem: string[] = []
    edge.forEach(([x, y], i) => {
      const [ax, ay] = edge[Math.max(0, i - 1)], [bx, by] = edge[Math.min(edge.length - 1, i + 1)]
      const end = Math.min(1, Math.min(x - edge[0][0], edge[edge.length - 1][0] - x) / 4) ** 0.5
      const lies = x > over[12] - 1 && x < over[18] + 1 ? 0 : Math.max(0, 1 - Math.max(0, Math.abs((by - ay) / (bx - ax || 0.01)) - 0.6) * 0.6)
      const lobe = Math.abs(Math.sin(x * 0.36 + tier * 1.9)) ** 0.8
      crest.push(`${x.toFixed(1)} ${(y - deep * end * lies).toFixed(1)}`)
      hem.push(`${x.toFixed(1)} ${(y + deep * end * lies * (0.16 + 0.62 * lobe)).toFixed(1)}`)
    })
    const p = new Path2D(`M${crest.join("L")}L${hem.reverse().join("L")}Z`)
    if (!TIERS[tier + 1]) {
      const tip = new Path2D("M-4 9C-4.4 3 -2.4 -4 0 -4C2.4 -4 4.4 3 4 9C2.6 11.4 1.4 8 0 9.4C-1.4 11 -2.8 10.6 -4 9Z")
      p.addPath(tip, new DOMMatrix([deep / 7, 0, 0, deep / 7, 0, -130.4]))
    }
    ctx.save()
    if (TIERS[tier + 1]) {
      // the tier above is in front of it
      const past = outline(TIERS[tier + 1])
      past.rect(-90, -180, 180, 240)
      ctx.clip(past, "evenodd")
    }
    ctx.fillStyle = paint["snow-shade"]
    ctx.fill(p)
    ctx.clip(p)
    ctx.translate(-0.4, -Math.min(1.7, deep * 0.24))
    ctx.fillStyle = paint.snow
    ctx.fill(p)
    ctx.restore()
  })
  ctx.restore()
}

/** It is tied down with two turns of rope that cross in front of it. */
function rope(ctx: CanvasRenderingContext2D, paint: Paint) {
  const { rod, rule } = pen(ctx, paint.ink)
  ctx.save()
  const front = new Path2D()
  front.rect(-60, -129, 140, 65)
  const lean = new DOMMatrix().translate(TREE[0], TREE[1]).rotate((TREE[2] * 180) / Math.PI)
  for (const tier of TIERS) front.addPath(outline(tier), lean)
  ctx.clip(front)
  for (const turn of ["M-29 -100C-24 -124 6 -146 40 -164", "M44 -98C36 -124 8 -146 -40 -166"]) {
    rod(turn, paint["brass-2"], 2.8, 1.7)
    ctx.lineCap = "butt"
    ctx.setLineDash([0.9, 3])
    rule(turn, paint.trunk, 2.8)
    ctx.setLineDash([])
    ctx.lineCap = "round"
  }
  ctx.restore()
}

/** The bow on the fir, and the snow on its branches, `lift` deep: they go on over the snow that is found from above. */
export function bow(ctx: CanvasRenderingContext2D, paint: Paint, lift: number) {
  const { draw, disc } = pen(ctx, paint.ink)
  frost(ctx, paint, Math.min(7, lift))
  ctx.save()
  ctx.translate(2, -138 - lift * 0.2)
  ctx.rotate(-0.1)
  ctx.lineJoin = ctx.lineCap = "round"
  draw("M-2 1C-7 7 -10 14 -11 21L-5.6 19L-2 23.4C-0.6 16 0.4 8 1 2Z", paint["red-2"])
  draw("M2 1C6 7 10 12 13 18L7.4 18L4.4 22.6C2 15 0 8 -1 2Z", paint["red-2"])
  draw("M0 0C-5 -9 -18 -13 -19 -5C-20 3 -8 6 0 0Z", paint.red)
  draw("M0 0C5 -9 18 -13 19 -5C20 3 8 6 0 0Z", paint.red)
  draw("M-4 -1.4C-8 -5 -14 -6 -14.6 -3.4C-14.6 -0.6 -8 0.6 -4 -1.4ZM4 -1.4C8 -5 14 -6 14.6 -3.4C14.6 -0.6 8 0.6 4 -1.4Z", paint["red-2"], 0)
  disc(0, -0.6, 4, paint.red)
  ctx.restore()
}
