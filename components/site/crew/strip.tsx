"use client"

import { useEffect, useRef, type RefObject } from "react"
import { BAR, type Bar, type Call } from "./call"

// What is heard and said in a call, as it runs by: the visitor's voice and SAITAMA's, and between them the silence that
// tells whose turn it is. Now is in the middle. While the visitor is silent a line stands in the future, where their turn
// will be over: close by after a sentence that sounds finished, and far off after one that does not.

/** A bar and the gap after it, in pixels, and where now is, as a part of the width. */
const WIDE = 3
const STEP = 5
const NOW = 0.62

export function Strip({ call, still }: { call: RefObject<Call | null>; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext("2d")
    if (!c || !g) return
    let raf = 0
    let frames = 0
    let head = 0
    let last = 0
    let ink = { you: "", me: "", wait: "", line: "" }
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const live = call.current
      if (!live) return
      const dt = Math.min(0.1, (now - last) / 1000)
      // (with motion reduced it is drawn three times a second)
      if (still && dt < 0.1 && now - last < 330) return
      last = now
      const [W, H] = [c.clientWidth, c.clientHeight]
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) (c.width = Math.round(W * dpr)), (c.height = Math.round(H * dpr))
      if (frames++ % 40 === 0) {
        const css = getComputedStyle(c)
        const of = (name: string) => css.getPropertyValue(name).trim()
        ink = { you: of("--tk-you"), me: of("--tk-me"), wait: of("--tk-wait"), line: of("--tk-line") }
      }
      const { bars, count } = live
      // the bars come in jerks, and are drawn as if they did not
      const total = count()
      head = still || total - head > 12 ? total : Math.min(total, head + dt * (1000 / BAR) + (total - head) * Math.min(1, dt * 5))
      const x0 = Math.round(W * NOW)
      const mid = H / 2
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)

      const left = live.left()
      if (left) {
        // the silence so far, and what is left of it
        const all = (left.ms / BAR) * STEP
        const done = Math.min(x0, all * left.part)
        const end = Math.min(W - 5, x0 + all * (1 - left.part))
        g.fillStyle = ink.wait
        g.beginPath()
        g.roundRect(x0 - done, 9, done + (end - x0), H - 18, 6)
        g.fill()
        g.strokeStyle = g.fillStyle = ink.me
        g.lineWidth = 2
        g.setLineDash([4, 4])
        line(end, 9, H - 9)
        g.setLineDash([])
        g.beginPath()
        g.arc(end, 7, 3.5, 0, 7)
        g.fill()
      }

      const first = total - bars.length
      for (let i = bars.length - 1; i >= 0; i--) {
        const x = x0 - (head - (first + i)) * STEP
        if (x < -STEP) break
        const b = bars[i]
        if (b.mark) {
          g.fillStyle = g.strokeStyle = b.mark === "over" ? ink.you : ink.me
          g.beginPath()
          g.arc(x + 1.5, 7, 3.5, 0, 7)
          g.fill()
        }
        const mine = b.me > 0.04 && b.me > b.you * 0.7
        bar(x, mine ? b.me : b.you, mine ? ink.me : ink.you)
      }
      g.strokeStyle = ink.line
      g.lineWidth = 1
      line(x0 + 4.5, 0, H)

      function line(x: number, from: number, to: number) {
        g!.beginPath()
        g!.moveTo(x, from)
        g!.lineTo(x, to)
        g!.stroke()
      }
      function bar(x: number, loud: number, colour: string) {
        const h = Math.max(3, loud * (H - 26))
        g!.fillStyle = loud < 0.06 ? ink.line : colour
        g!.beginPath()
        g!.roundRect(x, mid - h / 2, WIDE, h, 1.5)
        g!.fill()
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [call, still])
  return <canvas ref={canvas} className="tk-strip" aria-hidden />
}

// ---------- how it knows, before there is a call ----------

/** Somebody who stops to think: a question that was really said, as loud as it was, sixteen times a second. */
const SAID = {
  before: [0.56, 0.86, 1, 0.76, 0.7, 0.98, 0.56, 0.57, 0.85, 0.66, 0.81, 0.93, 0.79, 0.72, 0.6, 0.35],
  after: [0.57, 0.77, 0.76, 0.68, 0.82, 0.68, 0.56, 0.91, 0.91, 0.88, 0.77, 0.51, 0.32],
  answer: [0.62, 0.77, 0.92, 0.52, 0.76, 0.99, 0.55, 0.92, 0.45, 0.96, 0.68, 0.69, 0.54, 0.9],
}
/** The two silences, in bars. */
const THINKS = 20
const DONE = 10
const SHOWN: (Bar & { at: number })[] = (() => {
  const out: (Bar & { at: number })[] = []
  let at = 0
  const say = (levels: number[], who: "you" | "me") => levels.forEach((l) => out.push({ at: at++, you: 0, me: 0, [who]: l }))
  const wait = (n: number) => {
    for (let i = 0; i < n; i++) out.push({ at: at++, you: 0, me: 0 })
  }
  say(SAID.before, "you")
  wait(THINKS)
  say(SAID.after, "you")
  wait(DONE)
  say(SAID.answer, "me")
  return out
})()

/** A sentence with a pause in the middle, and what is made of each of its two silences. */
export function Example() {
  const from = SAID.before.length
  const done = from + THINKS + SAID.after.length
  const part = (n: number) => `${((n / SHOWN.length) * 100).toFixed(2)}%`
  const H = 76
  return (
    <figure className="tk-example">
      <svg viewBox={`0 0 ${SHOWN.length * STEP - 2} ${H}`} role="img" aria-label="A question with a pause of 1.2 seconds in the middle, which is waited out, and one of 0.6 seconds at its end, after which SAITAMA answers">
        <rect className="is-wait" x={from * STEP - 1} y={8} width={THINKS * STEP} height={H - 16} rx={6} />
        <rect className="is-wait is-done" x={done * STEP - 1} y={8} width={DONE * STEP} height={H - 16} rx={6} />
        {SHOWN.map(({ at, you, me }) => {
          const loud = Math.max(you, me)
          const h = Math.max(3, loud * (H - 26))
          return <rect key={at} className={me ? "is-me" : you ? "is-you" : "is-none"} x={at * STEP} y={(H - h) / 2} width={WIDE} height={h} rx={1.5} />
        })}
        <circle className="is-me" cx={(done + DONE) * STEP - 1} cy={8} r={3.5} />
      </svg>
      <figcaption>
        <span style={{ left: 0, width: part(from) }}>“What did he build at the</span>
        <span className="is-note" style={{ left: part(from), width: part(THINKS) }}>
          unfinished, so it waits
        </span>
        <span style={{ left: part(from + THINKS), width: part(SAID.after.length + DONE) }}>insurance company?”</span>
        <span className="is-me" style={{ left: part(done + DONE), width: part(SAID.answer.length) }}>
          its turn
        </span>
      </figcaption>
    </figure>
  )
}
