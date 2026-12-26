import type { Bed } from "./drift"

// Where snow would lie on a drawing. It is drawn out of sight and looked at column by column: its top edge, with the
// notches in it filled (the fork of a v, the gap in an r), and the ledges inside it (the bar of an A, the bowl of an e).

/** A place for a drift to lie: `x` is how far to the right it begins. `room` is the free height over it. */
export type Shelf = Required<Pick<Bed, "step" | "width" | "hollow">> & { x: number; top: Float32Array; room: number }

/** What would be under snow on what `draw` draws, on a canvas width by height: its top first, then the ledges in it that are at least `least` wide. */
export function shelves(
  draw: (g: CanvasRenderingContext2D) => void,
  o: { width: number; height: number; step: number; ball: number; least?: number },
): Shelf[] {
  const n = Math.ceil(o.width / o.step)
  const k = 2 // pixels to a unit, so that an edge is found to half of one
  const probe = document.createElement("canvas")
  probe.width = Math.ceil(n * o.step * k)
  probe.height = Math.ceil(o.height * k)
  const g = probe.getContext("2d", { willReadFrequently: true })
  if (!g) return []
  g.scale(k, k)
  draw(g)
  const wide = probe.width, tall = probe.height
  const seen = g.getImageData(0, 0, wide, tall).data

  const top = new Float32Array(n).fill(NaN)
  type Ledge = { from: number; to: number; y: number[]; room: number }
  const ledges: Ledge[] = []
  for (let i = 0; i < n; i++) {
    const x = Math.round((i + 0.5) * o.step * k)
    let clear = 0 // how far it is clear above this pixel, under something
    let under = false
    for (let y = 0; y < tall; y++) {
      const solid = seen[(y * wide + x) * 4 + 3] > 128
      if (!solid) {
        clear++
        continue
      }
      if (!under) top[i] = y / k
      else if (o.least && clear > 6) {
        const at = y / k
        const on = ledges.find((l) => l.to === i - 1 && Math.abs(l.y[l.y.length - 1] - at) < o.step * 1.4)
        if (on) {
          on.to = i
          on.y.push(at)
          on.room = Math.max(on.room, clear / k)
        } else ledges.push({ from: i, to: i, y: [at], room: clear / k })
      }
      under = true
      clear = 0
    }
  }

  // a ball rolled along the top does not get down into a notch: there the snow lies level from side to side
  const level = roll(top, o.step, o.ball)
  const out: Shelf[] = [{ x: 0, top: level, hollow: level.map((y, i) => top[i] - y || 0), step: o.step, width: n * o.step, room: Infinity }]
  for (const l of ledges) {
    const wideness = (l.to - l.from + 1) * o.step
    if (!o.least || wideness < o.least) continue
    out.push({ x: l.from * o.step, top: Float32Array.from(l.y), hollow: new Float32Array(l.y.length), step: o.step, width: wideness, room: l.room })
  }
  return out
}

/** The path of a ball's underside, rolled along a top: the top itself, but for the places that it is too big to get into. */
function roll(top: Float32Array, step: number, ball: number) {
  const n = top.length
  const reach = Math.max(1, Math.round(ball / step))
  const round = Array.from({ length: 2 * reach + 1 }, (_, k) => Math.sqrt(Math.max(0, reach * reach - (k - reach) ** 2)) * step)
  const lies = (i: number) => i >= 0 && i < n && top[i] === top[i]
  // the highest that its middle can be at each column, and then the lowest that it gets there
  const middle = new Float32Array(n + 2 * reach).fill(-1e6)
  for (let i = 0; i < n; i++) if (lies(i)) for (let k = 0; k <= 2 * reach; k++) middle[i + k] = Math.max(middle[i + k], round[k] - top[i])
  const out = top.slice()
  for (let i = 0; i < n; i++) {
    if (!lies(i)) continue
    let low = 1e6
    for (let k = 0; k <= 2 * reach; k++) low = Math.min(low, middle[i + k] - round[k])
    out[i] = Math.min(top[i], -low)
  }
  for (let i = 1; i < n - 1; i++) {
    if (!lies(i) || top[i] - out[i] <= 0.5) continue
    let j = i
    while (j < n - 2 && lies(j + 1) && top[j + 1] - out[j + 1] > 0.5) j++
    // (as high as the lower of its two sides)
    const level = Math.max(lies(i - 1) ? out[i - 1] : out[i], lies(j + 1) ? out[j + 1] : out[j])
    for (let k = i; k <= j; k++) out[k] = Math.min(out[k], Math.max(level, top[k] - (top[k] - out[k]) * 2))
    i = j
  }
  return out
}
