import type { Drift, Look } from "./drift"

// Is it snowing? The visitor can stop it (the snowflake in the menu, snow-toggle.tsx), and that is remembered.

const KEY = "snow"
let snowing: boolean | null = null
const told = new Set<() => void>()
/** The stylesheet is told too, for the snow that is drawn into a picture (iso-snow.tsx). */
const mark = () => document.documentElement.setAttribute("data-snow", snowing ? "on" : "off")

export const weather = {
  snowing() {
    if (snowing === null) {
      try {
        snowing = localStorage.getItem(KEY) !== "off"
      } catch {
        snowing = true // no storage (a private window): it snows
      }
      mark()
    }
    return snowing
  },
  set(on: boolean) {
    snowing = on
    try {
      localStorage.setItem(KEY, on ? "on" : "off")
    } catch {}
    mark()
    told.forEach((tell) => tell())
  },
  subscribe(tell: () => void) {
    told.add(tell)
    return () => {
      told.delete(tell)
    }
  },
}

/**
 * Snow that is lying somewhere on the page: it puts itself here while it is there (snow-cap.tsx), and the snowfall looks
 * after it. `look` is for a piece that has colours of its own.
 */
export type Piece = { canvas: HTMLCanvasElement; drift: Drift; look?: Look }
export const lying = new Set<Piece>()

/** Snow that has just been thrown off something, for the snowfall to let fly: where on the window, and how fast (pixels a second). */
export const loose: { x: number; y: number; vx: number; vy: number; size: number }[] = []

/**
 * The hero is a winter scene (components/hero). It snows thicker over it, as far down the page as `until`, and thins out below;
 * and what falls far off comes down on its ground, which begins at `horizon`.
 */
export const flurry = { until: 0, horizon: 0 }
