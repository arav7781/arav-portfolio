"use client"

import { useEffect, useRef } from "react"
import { season } from "@/content/site"
import { createSnowfall } from "./snowfall"
import { weather } from "./weather"

/** The snow over the whole site, at Christmas (content/site.ts, season). It falls behind everything that is read. */
export default function Snow() {
  return season === "christmas" ? <Sky /> : null
}

function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    const snowfall = createSnowfall({ canvas, snowing: weather.snowing(), still })
    if (!snowfall) return
    const forget = weather.subscribe(() => snowfall.set(weather.snowing()))
    // next-themes puts the theme on the root as a class
    const watcher = new MutationObserver(() => snowfall.look())
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => {
      forget()
      watcher.disconnect()
      snowfall.dispose()
    }
  }, [])

  return <canvas ref={ref} className="snow-sky" aria-hidden />
}
