// What SAITAMA says word for word the same each time (the tour of the page) has been recorded: tools/voice makes the
// recordings, public/voice has them, and content/voice.json lists the ones that there are.

/** Markdown as it would be read out: no marks, no links' addresses, no list bullets. */
export function plain(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * What the recording of a line is called. The name is made from the words (cyrb53), so a line that has been
 * rewritten has no recording any more, and is read out live until it has one again: it never says the old words.
 */
export function keyOf(line: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (const c of plain(line)) {
    const n = c.codePointAt(0) ?? 0
    a = Math.imul(a ^ n, 2654435761)
    b = Math.imul(b ^ n, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
