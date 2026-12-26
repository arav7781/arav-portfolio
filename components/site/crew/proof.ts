import { NONE_BEFORE, written, type Entry, type Seal } from "@/lib/crew/contract"

// The reader's own browser looks whether the access log is whole. It takes the hash of every line again, from the
// words that the line says, and holds it against the next line's; then it checks the signature on the last one with
// the run's public key. Nothing is asked of the server for it.

/** The log holds, or the line at which it breaks (0: the signature), or it cannot be looked at here. */
export type Proof = { state: "whole" } | { state: "broken"; at: number } | { state: "unknown" }

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")
const bytes = (base64url: string) => Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))

export async function prove(log: Entry[], { head, signature, key }: Seal): Promise<Proof> {
  const subtle = globalThis.crypto?.subtle // (there is none on a page without https)
  if (!subtle) return { state: "unknown" }
  const text = new TextEncoder()
  try {
    let last = NONE_BEFORE
    for (const [i, line] of log.entries()) {
      if (line.n !== i + 1 || line.prev !== last || hex(await subtle.digest("SHA-256", text.encode(written(line)))) !== line.hash) return { state: "broken", at: i + 1 }
      last = line.hash
    }
    const publicKey = await subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
    const good = last === head && (await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, bytes(signature), text.encode(head)))
    return good ? { state: "whole" } : { state: "broken", at: 0 }
  } catch {
    return { state: "unknown" }
  }
}
