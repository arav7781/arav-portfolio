// What the page and my avatar tell each other, every frame, without either holding the other.

// ---- where the page wants my avatar to look ----
// Written by whatever is showing something worth looking at (an architecture drawing, as the light reaches
// each of its parts) and read by the avatar every frame. A point on the window, and when it was last set:
// a stale point is not looked at.

export const lookBus = { x: 0, y: 0, at: -1 }

/** Look here (a point on the window) for the next moment. */
export function lookAt(x: number, y: number) {
  lookBus.x = x
  lookBus.y = y
  lookBus.at = performance.now()
}

/** The point to look at, if one was set in the last quarter of a second. */
export function lookTarget(now = performance.now()) {
  return now - lookBus.at < 250 ? lookBus : null
}

// ---- where my avatar is ----
// Written by the walker each time it draws, read by the guide (components/site/crew/guide.tsx), which hangs its
// speech bubble over the avatar's head. All on the window, in pixels.

export const avatarAt = {
  /** the walker is drawing it (WebGL works, and it has started) */
  live: false,
  /** it is on the window */
  shown: false,
  x: 0,
  /** the top of its head, and where its feet are */
  top: 0,
  feet: 0,
  /** half its width */
  half: 0,
}

// ---- the snow globe in the hero ----
// Written by the globe (components/hero/globe.ts) as it is laid out and every frame that it moves, and read by the
// walker, so that my avatar walks in through the glass, stands in it, and is carried along when it is picked up.
// All of it is on the page (the scroll is in it), in pixels.

export const globe = {
  /** it is on this page, and laid out */
  live: false,
  /** the middle of the glass, and its radius, when nobody is holding it */
  x: 0,
  y: 0,
  r: 0,
  /** where my avatar's feet belong in it, when nobody is holding it */
  seat: { x: 0, y: 0 },
  /** how big my avatar is in there: the pixels to one of the figure's units (it stands figure.top of them tall) */
  size: 0,
  /** where that place is at this moment, and how far the globe is tipped (radians, clockwise) */
  now: { x: 0, y: 0, tilt: 0 },
  /** how hard it is being shaken: 0 at rest, 1 as hard as it goes */
  shake: 0,
}

// ---- the conversation ----
// Written by the crew's window and guide (components/site/crew) and acted out by the avatar (walker.ts): how it
// should look, its mouth, and where it should take the reader. With motion reduced it is drawn only when something
// changes, so whoever changes any of this also sends "avatar:pose" to the window.

export type Mood = "hello" | "idle" | "listening" | "recording" | "thinking" | "talking" | "confused"

/** Somewhere on the page to walk the reader to (a selector, so a drawing redrawn for another project is still found): an architecture drawing, or a section's heading. */
export type Guide = { sel: string; kind: "diagram" | "heading" }

export const tour = {
  /** the crew's window is open, or it is showing the reader round: it stops wandering off and acts out the conversation */
  open: false,
  mood: "idle" as Mood,
  /** a syllable just typed (0..1, how far the mouth opens) and when, in performance.now() */
  syll: 0,
  syllAt: -1,
  /** a voice is reading the answer aloud */
  speaking: false,
  /** when it last asked to be waved at (the window opening) */
  waveAt: -1,
  /** when it last asked for a nod (a key typed) */
  nodAt: -1,
  /** where to take the reader, if anywhere */
  guide: null as Guide | null,
  /** the part it is explaining, or the agent at work (a selector): it points at it, as a teacher points at the board */
  point: null as string | null,
}
