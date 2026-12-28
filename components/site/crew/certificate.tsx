"use client"

import { useEffect, useRef, useState } from "react"
import { Download, Footprints, MessagesSquare, RotateCcw } from "lucide-react"
import { season } from "@/content/site"
import { CREW } from "@/lib/crew/contract"
import type { Assignment } from "./use-assignment"

// The end of the assignment: a certificate with the reader's own name on it, to keep or to send on. It is drawn on a
// canvas, so that what they see is what they save. The name stays in their browser.

const W = 1200
const H = 800
const INK = "#10202e"
const GREEN = "#17563f"
const PAPER = season === "christmas" ? "#f1f7fc" : "#fbf9f4"

/** The largest size, in whole pixels, at which this fits. */
function fitted(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, most: number, width: number) {
  let px = most
  do ctx.font = font(px)
  while (ctx.measureText(text).width > width && --px > 20)
}

function draw(canvas: HTMLCanvasElement, name: string, me: HTMLImageElement | null) {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const css = getComputedStyle(canvas)
  const [display, body] = ["--font-display", "--font-body"].map((v) => css.getPropertyValue(v) || "sans-serif")
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  const frame = (inset: number, r: number) => {
    ctx.beginPath()
    ctx.roundRect(inset, inset, W - 2 * inset, H - 2 * inset, r)
  }

  ctx.save()
  frame(34, 30)
  ctx.fillStyle = "#ffffff"
  ctx.fill()
  ctx.clip()
  // the ground that I stand on
  ctx.fillStyle = season === "christmas" ? "#dbe8f3" : "#ece6d9"
  ctx.beginPath()
  ctx.ellipse(985, H + 10, 330, 120, 0, 0, 7)
  ctx.fill()
  if (me) ctx.drawImage(me, 797, 214, 376, (376 * me.height) / me.width)
  ctx.restore()
  frame(34, 30)
  ctx.strokeStyle = INK
  ctx.lineWidth = 7
  ctx.stroke()

  const left = 96
  const room = 700
  ctx.textBaseline = "alphabetic"
  ctx.fillStyle = GREEN
  ctx.font = `680 36px ${display}`
  ctx.fillText("Certificate of completion", left, 148)
  ctx.fillStyle = INK
  fitted(ctx, name, (px) => `760 ${px}px ${display}`, 104, room)
  ctx.fillText(name, left, 284)
  ctx.fillRect(left, 318, 96, 6)
  ctx.font = `450 33px ${body}`
  let line = ""
  let y = 392
  for (const word of "ran a crew of seven AI agents: gave them a job, read their trace, lied to their Checker, and tried to break in.".split(" ")) {
    if (ctx.measureText(`${line} ${word}`).width > room - 30) {
      ctx.fillText(line, left, y)
      y += 48
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  ctx.fillText(line, left, y)

  // the crew, a tile for each in its colour
  CREW.forEach((a, i) => {
    canvas.dataset.line = a.line
    ctx.fillStyle = getComputedStyle(canvas).getPropertyValue("--p-line") || INK
    ctx.beginPath()
    ctx.roundRect(left + i * 52, 566, 40, 40, 11)
    ctx.fill()
  })
  delete canvas.dataset.line
  ctx.fillStyle = INK
  ctx.font = `620 28px ${body}`
  ctx.fillText(`${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, in Arav Saxena's lab`, left, 672)
  ctx.font = `450 26px ${body}`
  ctx.fillStyle = "#566878"
  ctx.fillText(location.host, left, 710)
}

type Props = { work: Assignment; toAsk: () => void; startTour: () => void }

export default function Certificate({ work, toAsk, startTour }: Props) {
  const [name, setName] = useState("")
  const [me, setMe] = useState<HTMLImageElement | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const shown = name.trim() || "Your name"
  useEffect(() => {
    // my avatar is pleased about it
    window.dispatchEvent(new Event("avatar:wave"))
    const img = new Image()
    img.onload = () => setMe(img)
    img.src = season === "christmas" ? "/avatar-christmas.webp" : "/avatar-still.png"
  }, [])
  useEffect(() => {
    if (canvas.current) draw(canvas.current, shown, me)
  }, [shown, me])

  const save = () =>
    canvas.current?.toBlob(async (blob) => {
      if (!blob) return
      const file = new File([blob], "ai-agents-lab-certificate.png", { type: "image/png" })
      // a phone sends it on to wherever it is wanted; a computer keeps it as a file
      if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }).catch(() => {})
        return
      }
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement("a"), { href: url, download: file.name }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    })

  return (
    <div className="la-end">
      {season === "christmas" ? (
        <span className="la-flakes" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ) : null}
      <h3 tabIndex={-1}>You ran the crew</h3>
      <p>Every question on this page is answered that way: planned, looked up, written, checked, and held to a log that nobody can change.</p>
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Certificate of completion for ${shown}`} />
      <div className="la-name">
        <input type="text" value={name} maxLength={40} placeholder="Your name" aria-label="Your name, for the certificate" autoComplete="name" onChange={(e) => setName(e.target.value)} />
        <button type="button" className="cw-key is-main" onClick={save}>
          <Download size={15} aria-hidden />
          Save it
        </button>
      </div>
      <div className="la-keys">
        <button type="button" className="cw-key" onClick={toAsk}>
          <MessagesSquare size={14} aria-hidden />
          Ask a question
        </button>
        <button type="button" className="cw-key" onClick={startTour}>
          <Footprints size={14} aria-hidden />
          Show me round
        </button>
        <button type="button" className="cw-key" onClick={work.reset}>
          <RotateCcw size={14} aria-hidden />
          Start again
        </button>
      </div>
    </div>
  )
}
