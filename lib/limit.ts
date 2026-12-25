// How often one address may ask for something that all visitors have to share.

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** How many addresses are remembered. The one that has not asked for longest is forgotten first. */
const REMEMBERED = 2000

/**
 * Keeps count, for one thing that is asked for: so many times in a minute, and in a day. What it returns takes an
 * address, and says 0 if that may go ahead (and counts it), or else the seconds until it may.
 */
export function limit(most: { minute: number; day: number }) {
  const asked = new Map<string, number[]>()
  return (address: string, now = Date.now()): number => {
    const recent = (asked.get(address) ?? []).filter((at) => now - at < DAY)
    // as many times back as it may ask, and the time that has to have passed since
    const next = Math.max((recent.at(-most.minute) ?? -Infinity) + MINUTE, (recent.at(-most.day) ?? -Infinity) + DAY)
    if (next > now) return Math.ceil((next - now) / 1000)
    // put back at the end, so that the first in the map is the one to forget
    asked.delete(address)
    asked.set(address, [...recent, now])
    if (asked.size > REMEMBERED) asked.delete(asked.keys().next().value as string)
    return 0
  }
}

/** The address that a request comes from, as the platform tells it. */
export const addressOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "local"
