import type * as THREE from "three"
import type { Kit } from "./figure"

// My avatar's shirt: a Chicago Bulls number 23, worn over the black hoodie. The lettering is drawn here as
// strokes, the way a number is cut for a jersey, so there is no picture and no font to load.

const RED = "#ce1141"
const BLACK = "#17141c"
const WHITE = "#fbf8f2"

/** Block letters, each on a cell 1 wide and 1.4 tall, as the lines a broad pen would take. */
const BLOCK: Record<string, [number, number][][]> = {
  "2": [[[0, 0.24], [0, 0.16], [0.16, 0], [0.84, 0], [1, 0.16], [1, 0.54], [0.84, 0.7], [0.16, 0.7], [0, 0.86], [0, 1.4], [1, 1.4]]],
  "3": [
    [[0, 0.22], [0, 0.16], [0.16, 0], [0.84, 0], [1, 0.16], [1, 0.56], [0.86, 0.7], [1, 0.84], [1, 1.24], [0.84, 1.4], [0.16, 1.4], [0, 1.24], [0, 1.18]],
    [[0.4, 0.7], [0.86, 0.7]],
  ],
  A: [[[0, 1.4], [0, 0.2], [0.2, 0], [0.8, 0], [1, 0.2], [1, 1.4]], [[0, 0.82], [1, 0.82]]],
  B: [[[0, 0.7], [0, 0], [0.82, 0], [1, 0.16], [1, 0.54], [0.84, 0.7], [1, 0.86], [1, 1.24], [0.82, 1.4], [0, 1.4], [0, 0.7], [0.84, 0.7]]],
  E: [[[1, 0], [0, 0], [0, 1.4], [1, 1.4]], [[0, 0.7], [0.8, 0.7]]],
  L: [[[0, 0], [0, 1.4], [1, 1.4]]],
  N: [[[0, 1.4], [0, 0], [1, 1.4], [1, 0]]],
  // its ends are cut off square: hooked, they would close it into an 8 at the size it is seen
  S: [[[1, 0], [0.16, 0], [0, 0.16], [0, 0.54], [0.16, 0.7], [0.84, 0.7], [1, 0.86], [1, 1.24], [0.84, 1.4], [0, 1.4]]],
  U: [[[0, 0], [0, 1.22], [0.18, 1.4], [0.82, 1.4], [1, 1.22], [1, 0]]],
  X: [[[0, 0], [1, 1.4]], [[1, 0], [0, 1.4]]],
}

/** A word in block letters, centred on (x, y) with its top at y: `pen` is the stroke, `edge` the outline round it, `arch` how far the middle rises. */
function letter(g: CanvasRenderingContext2D, word: string, o: { x: number; y: number; w: number; h: number; pen: number; gap: number; edge: number; fill: string; rim: string; arch?: number }) {
  const step = o.w + o.pen + o.gap
  const from = o.x - ((word.length - 1) * step) / 2
  g.lineJoin = "miter"
  g.lineCap = "square"
  // the outline of the whole word first, then the letters over it, so no outline cuts into its neighbour
  for (const [colour, width] of [[o.rim, o.pen + o.edge * 2], [o.fill, o.pen]] as const) {
    g.strokeStyle = colour
    g.lineWidth = width
    Array.from(word).forEach((ch, i) => {
      const t = word.length > 1 ? (i / (word.length - 1)) * 2 - 1 : 0
      const left = from + i * step - o.w / 2
      const top = o.y + o.pen / 2 + (o.arch ?? 0) * t * t
      for (const line of BLOCK[ch] ?? []) {
        g.beginPath()
        line.forEach(([u, v], k) => g[k ? "lineTo" : "moveTo"](left + u * o.w, top + (v / 1.4) * o.h))
        g.stroke()
      }
    })
  }
}

type Side = "front" | "back" | "flank"

/** One side of the jersey. A unit of the figure is 724 pixels here, measured along the cloth. */
function side(which: Side) {
  const W = which === "flank" ? 380 : 640
  const H = 684
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const g = c.getContext("2d")!
  g.fillStyle = RED
  g.fillRect(0, 0, W, H)
  /** an opening the hoodie shows through, with the jersey's trim round it */
  const opening = (path: () => void) => {
    g.beginPath()
    path()
    for (const [colour, width] of [[BLACK, 44], [WHITE, 32]] as const) {
      g.strokeStyle = colour
      g.lineWidth = width
      g.stroke()
    }
    g.fillStyle = BLACK
    g.fill()
  }
  if (which === "flank") opening(() => g.ellipse(W / 2, -20, 142, 330, 0, 0, Math.PI * 2))
  else {
    // the armholes come round from the sides, and the neck dips at the front
    for (const x of [-34, W + 34]) opening(() => g.ellipse(x, 10, 92, 320, 0, 0, Math.PI * 2))
    opening(() => g.ellipse(W / 2, -10, 128, which === "front" ? 104 : 58, 0, 0, Math.PI * 2))
    if (which === "front") {
      // low enough to show under the muffler, and a little to the side of the end of that
      letter(g, "BULLS", { x: W / 2 - 14, y: 200, w: 50, h: 62, pen: 23, gap: 12, edge: 8, fill: WHITE, rim: BLACK, arch: 12 })
      letter(g, "23", { x: W / 2 - 14, y: 330, w: 108, h: 186, pen: 50, gap: 30, edge: 13, fill: WHITE, rim: BLACK })
    } else {
      letter(g, "SAXENA", { x: W / 2, y: 132, w: 44, h: 60, pen: 19, gap: 11, edge: 6, fill: WHITE, rim: BLACK, arch: 10 })
      letter(g, "23", { x: W / 2, y: 290, w: 116, h: 212, pen: 54, gap: 32, edge: 14, fill: WHITE, rim: BLACK })
    }
  }
  // the hem's trim
  for (const [colour, y, h] of [[WHITE, 630, 14], [BLACK, 644, 12], [WHITE, 656, 14]] as const) {
    g.fillStyle = colour
    g.fillRect(0, y, W, h)
  }
  return c
}

/** The jersey, as the materials for the six faces of the body's box. */
export function jersey(kit: Kit): THREE.Material[] {
  const flank = kit.cloth(side("flank"))
  const plain = kit.toon(0xce1141)
  return [flank, flank, plain, plain, kit.cloth(side("front")), kit.cloth(side("back"))]
}
