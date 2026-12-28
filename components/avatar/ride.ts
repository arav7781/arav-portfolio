// How I get here: on my Bullet. When the page opens it comes in from the left with me on it, brakes at its place in the
// hero, and puts its stand down. I hop off, walk to my place beside it and wave, and from there I walk through the page
// (walker.ts).
//
// The Bullet is drawn by the hero (components/hero/scene.ts) and I am drawn by the walker, on a canvas over the page. Both
// ask here where it is at the moment of the frame that they draw, so I cannot come off the seat.

export const ride = {
  /** "due": nobody has come yet; "coming": it is on its way; "over": it stands at its place, and I am off it, or never was on it */
  stage: "due" as "due" | "coming" | "over",
  /** I am ready to be drawn on it */
  rider: false,
  /** when it began, on the clock of the frames */
  from: 0,
  /** its place on the page: its back wheel, and the pixels to a unit of it */
  x: 0,
  y: 0,
  z: 1,
  /** how far away it begins, in pixels: just out of the window */
  far: 0,
}

/** In units of the Bullet, from its back wheel: where I sit, where I come down when I hop off, how far its mirrors go forwards and up, and where its front wheel stands. */
export const SEAT = { x: 61, y: -119 }
export const ALIGHT = 92
export const MIRRORS = { x: 138, y: -197 }
const FRONT = 192

const STAND = 0.26 // seconds that the stand takes to come down, once it has stopped
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Where it is at a moment. It comes in at one speed, and brakes to a stop. */
export function rideAt(now: number) {
  const { far, z } = ride
  const t = Math.max(0, (now - ride.from) / 1000)
  // longer over a wide window than over a phone
  const all = 1.55 + Math.min(1, far / 1700) * 1.05
  const brakes = all * 0.42
  const speed = far / (brakes + (all - brakes) / 2)
  const left = all - t
  const slowing = clamp01((t - brakes) / (all - brakes))
  const off = t >= all ? 0 : t < brakes ? speed * (brakes - t + (all - brakes) / 2) : (speed * left * left) / (2 * (all - brakes))
  const going = t >= all ? 0 : speed * (1 - slowing)
  // it goes down at the front as it brakes, and rocks back when it has stopped
  const after = t - all
  const dips = 0.026 * Math.min(1, far / 900)
  const lean = after < 0 ? dips * clamp01((t - brakes) / 0.3) : dips * Math.exp(-6.5 * after) * Math.cos(15 * after)
  // the ground is not quite even
  const bump = z * clamp01(going / 260) * (1.1 * Math.sin(off / 37) + 0.7 * Math.sin(off / 13.7))
  return {
    /** how far it still has to go, and how fast it is going, in pixels and pixels a second */
    off,
    going,
    braking: t > brakes && t < all,
    lean,
    bump,
    /** 0 while it is folded up, 1 when it stands on it */
    stand: clamp01((after - 0.08) / STAND),
    /** it has stopped, and I can get off */
    stands: after > STAND + 0.2,
  }
}

/** Where a point of the Bullet is on the page at such a moment. */
export function onBullet(at: ReturnType<typeof rideAt>, x: number, y: number) {
  const { z } = ride, c = Math.cos(at.lean), s = Math.sin(at.lean)
  const dx = (x - FRONT) * z, dy = y * z
  return { x: ride.x - at.off + FRONT * z + dx * c - dy * s, y: ride.y - at.bump + dx * s + dy * c }
}
