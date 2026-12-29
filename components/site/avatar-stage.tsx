"use client"

import { useEffect, useRef } from "react"
import { preload } from "react-dom"
import type { Walker } from "@/components/avatar/walker"
import { season } from "@/content/site"

/**
 * The canvas my avatar is drawn on: fixed over the whole page, under the nav, and clicks pass straight
 * through it. It stands beside the Bullet in the hero (data-avatar="hero"), walks the margin as you scroll, and ends in
 * data-avatar="closing". (components/avatar/walker.ts)
 *
 * On the root element it leaves data-avatar="on" | "still" | "off": it walks; it only stands (reduced
 * motion); or there is no WebGL.
 */
export default function AvatarStage() {
  const ref = useRef<HTMLCanvasElement>(null)
  const hint = useRef<HTMLButtonElement>(null)
  // (its parts are asked for along with the page, and not only when the code that draws them is there)
  preload("/mascot/mascot.bin", { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" })

  useEffect(() => {
    const root = document.documentElement
    const canvas = ref.current
    if (!canvas) return
    let cancelled = false
    let walker: Walker | null = null
    const dark = () => root.classList.contains("dark")
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

    import("@/components/avatar/walker")
      .then(async ({ createWalker }) => {
        if (cancelled) return
        const made = dark()
        const it = await createWalker({ canvas, still, dark: made, christmas: season === "christmas", hint: hint.current })
        if (cancelled) return it?.dispose()
        walker = it
        if (made !== dark()) walker?.setDark(dark())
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

  return (
    <>
      <canvas ref={ref} className="p-avatar-stage" aria-hidden />
      {/* the walker shows this beside it when it stops in the hero; it leads to the lab under that */}
      <button
        ref={hint}
        type="button"
        className="p-avatar-hint"
        tabIndex={-1}
        onClick={() => window.dispatchEvent(new Event("avatar:chat"))}
      >
        <span>Hi! Step into my lab</span>
        {/* on a phone there is less room beside it */}
        <i>My lab</i>
      </button>
    </>
  )
}
