import type { Drift } from "./drift"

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

/** Snow that is lying somewhere on the page: it puts itself here while it is there (snow-cap.tsx), and the snowfall looks after it. */
export type Piece = { canvas: HTMLCanvasElement; drift: Drift }
export const lying = new Set<Piece>()
