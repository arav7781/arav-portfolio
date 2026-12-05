"use client"

import { useEffect, useRef } from "react"
import type { Walker } from "@/components/avatar/walker"

/**
 * The canvas my avatar is drawn on: fixed over the whole page, under the nav, and clicks pass straight
 * through it. It stands in data-avatar="hero", walks the margin as you scroll, and ends in
 * data-avatar="closing". (components/avatar/walker.ts)
 *
 * On the root element it leaves data-avatar="on" | "still" | "off": it walks; it only stands (reduced
 * motion); or there is no WebGL.
 */
export default function AvatarStage() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const root = document.documentElement
    const canvas = ref.current
    if (!canvas) return
    let cancelled = false
    let walker: Walker | null = null
    const dark = () => root.classList.contains("dark")
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

    import("@/components/avatar/walker")
      .then(({ createWalker }) => {
        if (cancelled) return
        walker = createWalker({ canvas, still, dark: dark() })
        root.dataset.avatar = walker ? (still ? "still" : "on") : "off"
      })
      .catch((err) => {
        console.error("The avatar could not start", err)
        if (!cancelled) root.dataset.avatar = "off"
      })

    // next-themes puts the theme on the root as a class
    const watcher = new MutationObserver(() => walker?.setDark(dark()))
    watcher.observe(root, { attributes: true, attributeFilter: ["class"] })

    return () => {
      cancelled = true
      watcher.disconnect()
      walker?.dispose()
      delete root.dataset.avatar
    }
  }, [])

  return <canvas ref={ref} className="p-avatar-stage" aria-hidden />
}
