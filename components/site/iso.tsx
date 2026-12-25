// Drawing in space, for the hero and the architecture diagrams. Space has three axes: x runs down to the
// right, y down to the left, z up. Everything is placed in space and put on the screen by `at`, so a thing
// is moved by moving it, never by redrawing its faces.
export const C = Math.cos(Math.PI / 6)
export const S = 0.5

export type Pt = [number, number]

export const at = (x: number, y: number, z = 0): Pt => [(x - y) * C, (x + y) * S - z]
export const pts = (...p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
const put = ([x, y]: Pt) => `${x.toFixed(1)} ${y.toFixed(1)}`

// Type and lines lying on a face: on the top (or the ground) read along x, or along y; on the left face; on
// the right face. Inside one of these, a point (u, v) is a point on that face.
export const onTop = (x: number, y: number, z: number) => `matrix(${C} ${S} ${-C} ${S} ${put(at(x, y, z))})`
export const onTopAcross = (x: number, y: number, z: number) => `matrix(${C} ${-S} ${C} ${S} ${put(at(x, y, z))})`
export const onLeft = (x: number, y: number, z: number) => `matrix(${C} ${S} 0 1 ${put(at(x, y, z))})`
export const onRight = (x: number, y: number, z: number) => `matrix(${C} ${-S} 0 1 ${put(at(x, y, z))})`

/** A box: the three of its faces that can be seen. */
export function Box({ x, y, z, a, b, h, className }: { x: number; y: number; z: number; a: number; b: number; h: number; className?: string }) {
  return (
    <g className={className}>
      <polygon className="face-left" points={pts(at(x, y + b, z + h), at(x + a, y + b, z + h), at(x + a, y + b, z), at(x, y + b, z))} />
      <polygon className="face-right" points={pts(at(x + a, y + b, z + h), at(x + a, y, z + h), at(x + a, y, z), at(x + a, y + b, z))} />
      <polygon className="face-top" points={pts(at(x, y, z + h), at(x + a, y, z + h), at(x + a, y + b, z + h), at(x, y + b, z + h))} />
    </g>
  )
}

/** A rounded label lying flat on the ground. */
export function Label({ text, w, transform, className }: { text: string; w: number; transform: string; className?: string }) {
  return (
    <g className={`iso-label ${className ?? ""}`} transform={transform}>
      <rect x={-w / 2} y={-19} width={w} height={38} rx={19} />
      <text y={6.5} textAnchor="middle">
        {text}
      </text>
    </g>
  )
}

/** A path through points on the floor, its corners rounded. */
export function rounded(path: Pt[], r = 26) {
  let d = `M${path[0][0].toFixed(1)} ${path[0][1].toFixed(1)}`
  for (let i = 1; i < path.length - 1; i++) {
    const [px, py] = path[i - 1]
    const [x, y] = path[i]
    const [nx, ny] = path[i + 1]
    const l1 = Math.hypot(x - px, y - py) || 1
    const l2 = Math.hypot(nx - x, ny - y) || 1
    const k = Math.min(r, l1 / 2, l2 / 2)
    const a: Pt = [x - ((x - px) / l1) * k, y - ((y - py) / l1) * k]
    const b: Pt = [x + ((nx - x) / l2) * k, y + ((ny - y) / l2) * k]
    d += ` L${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${x.toFixed(1)} ${y.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`
  }
  const [lx, ly] = path[path.length - 1]
  return `${d} L${lx.toFixed(1)} ${ly.toFixed(1)}`
}

export type Rect = { x: number; y: number; a: number; b: number }
const inside = ([px, py]: Pt, r: Rect) => px > r.x && px < r.x + r.a && py > r.y && py < r.y + r.b
/** Where a straight run from `from` (inside r) to `to` leaves r. */
function leave(from: Pt, to: Pt, r: Rect): Pt {
  if (from[1] === to[1]) return [to[0] > from[0] ? r.x + r.a : r.x, from[1]]
  return [from[0], to[1] > from[1] ? r.y + r.b : r.y]
}
/** The part of a wire that can be seen: from the edge of the chip it leaves to the edge of the chip it reaches. */
export function visible(path: Pt[], f: Rect, t: Rect): Pt[] {
  let pts = [...path]
  while (pts.length > 2 && inside(pts[1], f)) pts = pts.slice(1)
  while (pts.length > 2 && inside(pts[pts.length - 2], t)) pts = pts.slice(0, -1)
  const start = inside(pts[0], f) ? leave(pts[0], pts[1], f) : pts[0]
  const n = pts.length
  const end = inside(pts[n - 1], t) ? leave(pts[n - 1], pts[n - 2], t) : pts[n - 1]
  return [start, ...pts.slice(1, -1), end]
}

const CORNER = 16
/** A thin rounded slab: the same rounded rectangle laid down again and again, from its foot up to its top. */
export function Slab({ x, y, z, a, b, h, className }: { x: number; y: number; z: number; a: number; b: number; h: number; className?: string }) {
  const steps = Math.max(1, Math.ceil(h / 2.5))
  return (
    <g className={className}>
      {Array.from({ length: steps }, (_, i) => (
        <rect key={i} className={i ? "slab-side" : "slab-side is-foot"} transform={onTop(x, y, z + (h * i) / steps)} width={a} height={b} rx={CORNER} />
      ))}
      <rect className="slab-top" transform={onTop(x, y, z + h)} width={a} height={b} rx={CORNER} />
    </g>
  )
}
