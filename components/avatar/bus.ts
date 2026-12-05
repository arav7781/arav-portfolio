// Where the page wants my avatar to look, written by whatever is showing something worth looking at
// (an architecture drawing, as the light reaches each of its parts) and read by the avatar every frame.
// A point on the window, and when it was last set: a stale point is not looked at.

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
