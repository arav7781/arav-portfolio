import { underNav } from "@/components/avatar/bubble"

/** Wide enough for the floor and the bench side by side (app/crew.css has the same number). */
export const ROOMY = "(min-width: 1080px)"
/** So narrow that the floor is drawn upright. */
export const NARROW = "(max-width: 639px)"

/**
 * Scroll until this is right under the menu, `below` it by so much, unless it is about there already (within `give`).
 * True if there was any need to.
 */
export function bring(el: Element | null | undefined, give = 0, below = 0): boolean {
  if (!el) return false
  const top = el.getBoundingClientRect().top - underNav() - below
  if (top > -give - 1 && top < give + 1) return false
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  window.scrollTo({ top: Math.max(0, window.scrollY + top), behavior: still ? "auto" : "smooth" })
  return true
}

/** … or until its end is at the foot of the window, with as much of what is over it as there is room for. */
export function bringEnd(el: Element | null | undefined) {
  if (el) bring(el, 40, Math.max(0, window.innerHeight - underNav() - el.getBoundingClientRect().height - 14))
}

/** What the reader wants in the lab, until it is there to give it to them (crew.tsx): its question field. */
export const wanted = { ask: false }

/** Take the reader to the lab, or, to `ask` something, to its question field. False if it is not on this page. */
export function toLab(ask = false) {
  const lab = document.querySelector("#lab .lab-in")
  wanted.ask ||= ask
  if (!lab) return false
  window.dispatchEvent(new Event("lab:enter"))
  bring(lab)
  return true
}
