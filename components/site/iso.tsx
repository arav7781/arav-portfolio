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
