import { memo } from "react"
import { season } from "@/content/site"
import { at, onTop, type Pt } from "@/components/site/iso"
import { wander } from "./drift"

// Snow in the architecture drawings (components/site/iso-diagram.tsx). A part has it banked up along its two far
// edges, hanging over at the corners, and lying round its foot; the middle, where its name is, is clear. It is
// drawn as everything there is, in space: a shape laid on the top of the part, raised a few times over for its
// sides, and once more for its lit top.

const TALL = 9 // how high it stands
const OVER = 2.5 // how far it reaches past the edge that it lies on
const STEP = 9 // from one point of its outline to the next

/** A closed curve that runs smoothly between points. */
function smooth(p: Pt[]) {
  const put = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`
  const mid = (i: number) => {
    const a = p[i % p.length], b = p[(i + 1) % p.length]
    return put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
  }
  let d = `M${mid(p.length - 1)}`
  for (let i = 0; i < p.length; i++) d += `Q${put(p[i][0], p[i][1])} ${mid(i)}`
  return `${d}Z`
}

/** Points along a quarter of a circle, from one angle to another, in quarter turns. */
function arc(cx: number, cy: number, r: number, from: number, to: number): Pt[] {
  return Array.from({ length: 5 }, (_, i) => {
    const t = ((from + ((to - from) * i) / 4) * Math.PI) / 2
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)]
  })
}

type Top = { a: number; b: number; r: number; back: number; side: number; seed: number }

/** What lies on the top of a part, a by b: `back` is how far it comes forward from the edge along a, `side` from the one along b. */
function banked({ a, b, r, back, side, seed }: Top) {
  const forward = (u: number) => back * (0.46 + 0.66 * wander(u / 40, seed))
  const inward = (v: number) => side * (0.4 + 0.75 * wander(v / 36, seed + 5))
  // the outline of the part, a little outside it: how far along it is at the two corners that the snow ends at
  const right = (v: number) => (v < r ? a - r + Math.sqrt((r + OVER) ** 2 - Math.min(r + OVER, r - v) ** 2) : a + OVER)
  const front = (u: number) => (u < r ? b - r + Math.sqrt((r + OVER) ** 2 - Math.min(r + OVER, r - u) ** 2) : b + OVER)

  const p: Pt[] = []
  const endU = inward(b), endV = forward(a)
  for (let u = endU; u > -OVER * 0.4; u -= 5) p.push([u, front(u)])
  for (let v = b - r; v > r; v -= STEP) p.push([-OVER, v])
  p.push(...arc(r, r, r + OVER, 2, 3))
  for (let u = r + STEP; u < a - r; u += STEP) p.push([u, -OVER])
  for (let v = 0; v < endV; v += 5) p.push([right(v), v])
  p.push([right(endV), endV])
  // back along the inside of it; the corner between the two banks fills in
  const inU = inward(back) + 10, inV = forward(side) + 10
  for (let u = a - STEP * 0.7; u > inU; u -= STEP) p.push([u, forward(u)])
  for (let v = inV; v < b - 4; v += STEP) p.push([inward(v), v])

  // where it ends it hangs over, down the two sides of the part that face the reader
  const hang = (from: number, to: number, place: (s: number, z: number) => Pt, k: number) => {
    const n = Math.max(4, Math.round((to - from) / 5))
    const low: Pt[] = [], high: Pt[] = []
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n
      const round = Math.sin((Math.PI * i) / n) ** 0.5
      low.push(place(s, -(3 + 12 * wander(s / 9, seed + k)) * round))
      high.push(place(s, TALL * (0.35 + 0.5 * round)))
    }
    return smooth([...low, ...high.reverse()])
  }
  return {
    top: smooth(p),
    hung: [
      hang(-OVER, endV + 3, (v, z) => at(right(v), v, z), 11),
      hang(-OVER, endU + 3, (u, z) => at(u, front(u), z), 13),
    ],
  }
}

/** What lies on the floor round something a by b. */
function round(a: number, b: number, seed: number) {
  const p: Pt[] = []
  const out = (s: number) => 7 + 21 * wander(s / 46, seed + 21)
  let s = 0
  const walk = (n: number, at: (t: number, o: number) => Pt) => {
    for (let i = 0; i < n; i++, s += 17) p.push(at((i + 0.5) / n, out(s)))
  }
  walk(Math.round(a / 17), (t, o) => [a * t, -o])
  walk(Math.round(b / 17), (t, o) => [a + o, b * t])
  walk(Math.round(a / 17), (t, o) => [a * (1 - t), b + o])
  walk(Math.round(b / 17), (t, o) => [-o, b * (1 - t)])
  return smooth(p)
}

type Part = { x: number; y: number; z: number; a: number; b: number; r: number; seed: number }

/** The snow on top of a part whose top is at z. `long` is a part that lies across the others, with its name at the near end. */
export const SnowOnPart = memo(function SnowOnPart({ x, y, z, long, ...o }: Part & { long?: boolean }) {
  if (season !== "christmas") return null
  const { top, hung } = banked({ ...o, back: long ? 92 : 29, side: long ? 30 : 13 })
  const [px, py] = at(x, y, z)
  return (
    <g className="iso-snow">
      {[0, 0.33, 0.66].map((k) => (
        <path key={k} className="is-shade" transform={onTop(x, y, z + TALL * k)} d={top} />
      ))}
      <g transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
        {hung.map((d, i) => (
          <path key={i} className="is-shade" d={d} />
        ))}
      </g>
      <path className="is-lit" transform={onTop(x, y, z + TALL)} d={top} />
    </g>
  )
})

/** The snow round the foot of a part. */
export const SnowRoundPart = memo(function SnowRoundPart({ x, y, z, a, b, seed }: Omit<Part, "r">) {
  if (season !== "christmas") return null
  const d = round(a, b, seed)
  return (
    <g className="iso-snow is-floor">
      <path className="is-shade" transform={onTop(x, y, z)} d={d} />
      <path className="is-lit" transform={onTop(x, y, z + 3)} d={d} />
    </g>
  )
})
