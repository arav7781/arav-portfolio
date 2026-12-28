import { NONE_BEFORE, written, type Entry, type Seal } from "@/lib/crew/contract"

// The reader's own browser looks whether the access log is whole. It takes the hash of every line again, from the
// words that the line says, and holds it against the next line's; then it checks the signature on the last one with
// the run's public key. Nothing is asked of the server for it.

/** The log holds, or the line at which it breaks (0: the signature), or it cannot be looked at here. */
export type Proof = { state: "whole" } | { state: "broken"; at: number } | { state: "unknown" }

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")
const digest = async (line: Omit<Entry, "hash">) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(written(line))))
const bytes = (base64url: string) => Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))

export async function prove(log: Entry[], { head, signature, key }: Seal): Promise<Proof> {
  const subtle = globalThis.crypto?.subtle // (there is none on a page without https)
  if (!subtle) return { state: "unknown" }
  const text = new TextEncoder()
  try {
    let last = NONE_BEFORE
    for (const [i, line] of log.entries()) {
      if (line.n !== i + 1 || line.prev !== last || (await digest(line)) !== line.hash) return { state: "broken", at: i + 1 }
      last = line.hash
    }
    const publicKey = await subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
    const good = last === head && (await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, bytes(signature), text.encode(head)))
    return good ? { state: "whole" } : { state: "broken", at: 0 }
  } catch {
    return { state: "unknown" }
  }
}

/** The log with all its hashes taken again, as somebody would who has changed a line of it: they fit each other, whatever it says now. */
export async function rehash(log: Entry[]): Promise<Entry[]> {
  const out: Entry[] = []
  for (const line of log) {
    const next = { ...line, prev: out.at(-1)?.hash ?? NONE_BEFORE }
    out.push({ ...next, hash: await digest(next) })
  }
  return out
}
