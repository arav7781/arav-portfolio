import { tour } from "@/components/avatar/bus"

// What SAITAMA says is typed out, about 130 characters a second (or at the `pace` it is given), faster when there is a lot of it, and never
// stopping on a half-typed Markdown mark. Every so often the letter that was just typed opens its mouth: wide on
// a vowel, a little on a consonant (unless a voice is reading aloud, which moves it instead).

export type Typer = {
  /** say some more, in so many seconds if that matters */
  feed(text: string, seconds?: number): void
  /** that is all of it: `then` is called when it has been typed out */
  end(then?: () => void): void
  /** stop where it is */
  stop(): void
}

export function createTyper(o: { still: boolean; silent: () => boolean; show: (text: string) => void; pace?: number }): Typer {
  let all = ""
  let pace = o.pace
  let shown = 0
  let over: (() => void) | null = null
  let raf = 0
  let last = 0
  let carry = 0
  let syllAt = 0
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    raf = 0
    const behind = all.length - shown
    if (behind > 0) {
      if (o.still) shown = all.length
      else {
        carry += (pace ?? Math.min(700, Math.max(130, behind * 1.6))) * dt
        const step = Math.floor(carry)
        carry -= step
        shown = Math.min(all.length, shown + step)
        while (shown < all.length && "*`".includes(all[shown - 1] ?? "")) shown++
      }
      if (o.silent() && now - syllAt > 110) {
        const ch = all[shown - 1] ?? ""
        const by = /[aeiouy]/i.test(ch) ? 0.75 + Math.random() * 0.25 : /[a-z0-9]/i.test(ch) ? 0.35 : 0
        if (by) {
          tour.syll = by
          tour.syllAt = now
          syllAt = now
        }
      }
      o.show(all.slice(0, shown))
    }
    if (shown < all.length) raf = requestAnimationFrame(tick)
    else if (over) {
      const then = over
      over = null
      then()
    }
  }
  const go = () => {
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  return {
    feed(text, seconds) {
      all += text
      // (a little ahead of the voice, so as not to fall behind it)
      if (seconds) pace = ((all.length - shown) / seconds) * 1.08
      go()
    },
    end(then) {
      over = then ?? (() => {})
      go()
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
      over = null
    },
  }
}
