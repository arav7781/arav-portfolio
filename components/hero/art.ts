// The drawings of the hero: the fort on its hill and a palm, which are far off, in flat tones. My Bullet, which is close by,
// is a model (bullet.ts).

/** Every colour by what it is for. The stylesheet has them as --hg-<name>, by day and by night, at Christmas and not (app/hero.css). */
export const PAINTS = [
  // the sky from the top down, the fort's hill, the palm, the lamps on the path up to the fort and the one on its mast
  "sky", "sky-2", "sky-3", "sky-4", "sky-5", "hill", "hill-2", "palm", "palm-2", "lamp", "mast",
  // the sides of the letters, and of the snow on them; the snow that is lying, lit and in its own shade
  "side", "snow-side", "snow", "snow-shade",
  // the ground from the horizon to the reader, and what the letters throw on it, close to them and further out
  "far", "crest", "field", "ridge", "near", "cast", "cast-2", "pool",
  // the shadow that the Bullet stands in, and the light of its lamp
  "shade", "beam", "beam-2",
] as const
export type PaintName = (typeof PAINTS)[number]
export type Paint = Record<PaintName, string>

/** A flat shape: its closed outline as x, y, x, y ... */
export type Shape = { line: number[]; paint: PaintName }

const TAU = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t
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

// ---------------------------------------------------------------- the light of the Bullet

/** The light that its headlamp throws at night, in flat steps: along the snow, past where I stand, to `far`. In the units of the Bullet (bullet.ts). */
export function beam(ctx: CanvasRenderingContext2D, paint: Paint, far: number) {
  ctx.save()
  // it is sheer, and the more so towards its edges and its end
  for (const [share, spread, colour] of [[1, 1, "beam-2"], [0.8, 0.8, "beam-2"], [0.56, 0.56, "beam"]] as const) {
    const x = 168 + (far - 168) * share
    ctx.globalAlpha = 0.13
    ctx.fillStyle = paint[colour]
    ctx.fill(new Path2D(`M168 -141L${x} ${-129 - 62 * spread}Q${x + 26 * share} -62 ${x} ${8 * spread}L${168 + 130 / spread ** 0.5} ${4 * spread}L168 -120Z`))
  }
  ctx.restore()
}
