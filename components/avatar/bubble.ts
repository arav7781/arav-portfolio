// Where my avatar's speech bubble goes, for where it stands: over its head if there is room there, else at the side
// with more of it, else at the foot of the window. The guide (components/site/crew/guide.tsx) hangs the bubble by
// this every frame, and the walker asks it before choosing where to stand beside a drawing, so that it does not
// stand where the bubble would hide what it is about to explain.

export type Side = "above" | "left" | "right" | "dock"

/** Where it stands on the window, in pixels: the middle of it, the top of its head, its feet, and half its width. */
export type Stand = { x: number; top: number; feet: number; half: number }

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)

/** Which side, how wide, and the most it may be tall. `nav`: the lower edge of the menu. `was`: the side it is on now, so that a few pixels do not flip it to and fro. */
export function sideOf(a: Stand, W: number, H: number, nav: number, was?: Side): { side: Side; width: number; most: number } {
  const above = a.top - 16 - nav
  const left = a.x - a.half - 30
  const right = W - (a.x + a.half) - 30
  if (W >= 640) {
    if (above >= (was === "above" ? 170 : 200)) return { side: "above", width: 340, most: Math.min(above, 420) }
    if (Math.max(left, right) >= 280) return { side: right >= left ? "right" : "left", width: Math.min(340, Math.max(left, right)), most: Math.min(H - nav - 24, 420) }
  }
  return { side: "dock", width: Math.min(W - 16, 440), most: Math.min(H * 0.5, 420) }
}

/** Its top left corner once it is `h` tall, and how far along its edge the tail is. */
export function cornerOf(a: Stand, side: Side, width: number, h: number, W: number, H: number, nav: number) {
  const head = a.top + (a.feet - a.top) * 0.18
  if (side === "dock") return { x: (W - width) / 2, y: H - 14 - h, tail: 0 }
  if (side === "above") {
    const x = clamp(a.x - width / 2, 12, W - width - 12)
    return { x, y: a.top - 16 - h, tail: clamp(a.x - x, 26, width - 26) }
  }
  const y = clamp(head - 46, nav, H - h - 14)
  return { x: side === "right" ? a.x + a.half + 18 : a.x - a.half - 18 - width, y, tail: clamp(head - y, 24, h - 24) }
}

/** The lower edge of the menu, and a little air under it. */
export const underNav = () => (document.querySelector(".p-nav")?.getBoundingClientRect().bottom ?? 64) + 10

/** Where on the window the guide brings the top of a drawing `h` tall: the middle, or somewhat lower if there is room for that, which leaves more over the avatar's head. */
export const drawingTop = (h: number, H: number) => (H - h) / 2 + clamp((H - h) / 2 - 24, 0, 70)
