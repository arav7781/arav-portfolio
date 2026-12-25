"use client"

import { useEffect, useRef } from "react"
import { season } from "@/content/site"
import type { Scene } from "./scene"

/**
 * The tractor in the hero, the Bullet with my avatar's place beside it, and the engine that draws them and the snow that my
 * name stands in (scene.ts). In the markup there is a picture of me too, for browsers that cannot draw me, and the buttons
 * that the two are started by.
 */
export default function SnowScene({ labels }: { labels: { bullet: string; tractor: string } }) {
  const ref = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene | null>(null)

  useEffect(() => {
    const hero = ref.current?.closest<HTMLElement>(".hg")
    const sky = document.querySelector<HTMLElement>(".hg-sky")
    if (!hero || !sky) return
    let gone = false
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    import("./scene")
      .then(({ createScene }) => {
        if (!gone) scene.current = createScene({ hero, sky, still, christmas: season === "christmas" })
      })
      // without it the name stands under the stylesheet's plain sky
      .catch((err) => console.error("The winter scene could not start", err))
    // next-themes puts the theme on the root as a class
    const watcher = new MutationObserver(() => scene.current?.look())
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => {
      gone = true
      watcher.disconnect()
      scene.current?.dispose()
      scene.current = null
    }
  }, [])

  const smoke = (
    <>
      <i className="hg-puff" />
      <i className="hg-puff" />
      <i className="hg-puff" />
    </>
  )
  return (
    <>
      <div className="hg-tractor">
        {smoke}
        <span className="hg-shade" />
        <span className="hg-beat" />
        <button type="button" className="hg-kick" aria-label={labels.tractor} onClick={() => scene.current?.start("tractor")} />
      </div>
      <div ref={ref} className="hg-group">
        <div className="hg-bike">{smoke}</div>
        <div className="hg-him" aria-hidden />
        <div className="hg-seat" data-avatar="hero" aria-hidden />
        <button type="button" className="hg-kick" aria-label={labels.bullet} onClick={() => scene.current?.start("bullet")} />
      </div>
    </>
  )
}
