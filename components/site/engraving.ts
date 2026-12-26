/** A few numbers out of a text, the same ones every time (mulberry32 on an FNV hash). */
function numbers(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TURN = Math.PI * 2

/** One ring of lace: `lines` closed waves between two radii, each a step further round than the last. */
function ring(from: number, to: number, lines: number, waves: number, swell: number, depth: number, turn: number) {
  const mid = (from + to) / 2, half = (to - from) / 2
  const points = Math.max(120, waves * 14)
  let d = ""
  for (let l = 0; l < lines; l++) {
    const step = (l / lines) * TURN
    for (let i = 0; i < points; i++) {
      const a = (i / points) * TURN
      const r = mid + half * Math.sin(waves * a + step) * (1 - depth + depth * Math.cos(swell * a + turn))
      d += `${i ? "L" : "M"}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`
    }
    d += "Z"
  }
  return d
}

/** The engraving of a certificate: three rings round the middle, 200 in radius, out of its credential ID. */
export function engrave(id: string): string[] {
  const n = numbers(id)
  const among = (a: number, b: number) => a + Math.floor(n() * (b - a + 1))
  return [
    ring(128, 196, 12, among(7, 13), among(3, 9), 0.12 + n() * 0.3, n() * TURN),
    ring(88, 136, 9, among(9, 16), among(4, 8), 0.1 + n() * 0.25, n() * TURN),
    ring(70, 90, 5, among(18, 26), among(2, 6), n() * 0.2, n() * TURN),
  ]
}
