"use client"

import { useEffect, useRef } from "react"
import { season } from "@/content/site"
import { boxTop, createDrift } from "./drift"
import { lying, weather } from "./weather"

const STEP = 3 // pixels to a column

/**
 * Snow lying along the top of the thing this is put in (which has to be positioned, and to let what is in it
 * hang over its edge). `deep` is about how deep it gets, in pixels. Out of season it is nothing at all.
 */
export default function SnowCap({ deep = 23, seed = 1 }: { deep?: number; seed?: number }) {
  return season === "christmas" ? <Cap deep={deep} seed={seed} /> : null
}

function Cap({ deep, seed }: { deep: number; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const box = canvas?.parentElement
    if (!canvas || !box) return
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    const drift = createDrift(canvas, seed, still ? 1 : weather.gathered())
    const above = Math.ceil(deep * 1.1) + 2
    const height = above + Math.ceil(deep * 0.9) + 2
    const lay = () => {
      const width = box.offsetWidth
      if (!width) return
      // a child is placed inside its parent's border, and the snow lies on the outside of it
      canvas.style.left = `${-box.clientLeft}px`
      canvas.style.top = `${-box.clientTop - above}px`
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      const radius = Math.min(parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0, box.offsetHeight / 2)
      drift.fit(boxTop(width, STEP, above, radius), { step: STEP, width, height, most: deep })
      window.dispatchEvent(new Event("snow:laid"))
    }
    if (!weather.snowing()) drift.cover(false, 0)
    const piece = { canvas, drift }
    lying.add(piece)
    // (it is told the size once to begin with)
    const watcher = new ResizeObserver(lay)
    watcher.observe(box)
    return () => {
      lying.delete(piece)
      watcher.disconnect()
    }
  }, [deep, seed])

  return <canvas ref={ref} className="snow-cap" aria-hidden />
}
