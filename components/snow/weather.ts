import { GATHERS, type Drift, type Look } from "./drift"

// Is it snowing? The visitor can stop it (the snowflake in the menu, snow-toggle.tsx), and that is remembered.

const KEY = "snow"
let snowing: boolean | null = null
/** how much is lying as the page opens: a dusting. The rest of it is seen to come down */
const DUSTING = 0.16
let since = 0 // when it began to snow, in performance.now()
let dusted = DUSTING // and how much was lying then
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
  /** How much of the snow there will be has gathered by now, 0 to 1. */
  gathered() {
    return weather.snowing() ? 1 - (1 - dusted) * Math.exp((since - performance.now()) / 1000 / GATHERS) : 0
  },
  set(on: boolean) {
    snowing = on
    since = performance.now()
    dusted = 0 // it was cleared away, so it begins from nothing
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
export type Piece = {
  canvas: HTMLCanvasElement
  drift: Drift
  look?: Look
  /** when the snowfall last looked after it, on its own clock */
  at?: number
}
export const lying = new Set<Piece>()

/** Snow that has just been thrown up by something, for the snowfall to let fly: where on the window, and how fast (pixels a second). */
export const loose: { x: number; y: number; vx: number; vy: number; size: number }[] = []

/**
 * The hero is a winter scene (components/hero). It snows thicker over it, as far down the page as `until`, and thins out below;
 * and what falls far off comes down on its ground, which begins at `horizon`.
 */
export const flurry = { until: 0, horizon: 0 }
