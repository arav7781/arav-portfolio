"use client"

import { useEffect, useRef } from "react"
import SnowCap from "@/components/snow/snow-cap"
import { sprint } from "@/content/site"

/** The short version, after the hero: one line and four figures, which count up the first time they are seen. */
export default function Sprint() {
  const ref = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const list = ref.current
    if (!list || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const nums = Array.from(list.querySelectorAll<HTMLElement>("[data-count]"))
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        watcher.disconnect()
        const from = performance.now()
        const step = (now: number) => {
          const t = Math.min(1, (now - from) / 1000)
          nums.forEach((el) => (el.textContent = String(Math.round(Number(el.dataset.count) * (1 - Math.pow(1 - t, 3))))))
          if (t < 1) requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      },
      { threshold: 0.4 },
    )
    watcher.observe(list)
    return () => watcher.disconnect()
  }, [])

  return (
    <section id="in-short" className="p-sprint-sec" aria-labelledby="sprint-title">
      <div className="p-sprint-stage">
        <div className="p-wrap">
          <h2 className="p-sprint-title" id="sprint-title">
            {sprint.title.join(" ")}
          </h2>
        </div>
        <ul ref={ref} className="p-wrap p-sprint-marks">
          {sprint.items.map((item, i) => (
            <li key={item.label} className="p-stat" data-tone={item.tone}>
              <span className="p-stat-num">
                {/* the figure counts up, so a screen reader gets it whole */}
                <span className="sr-only">{`${item.value}${item.unit ?? ""}`}</span>
                <span data-count={item.value} aria-hidden>
                  {item.value}
                </span>
                {item.unit ? <i aria-hidden>{item.unit}</i> : null}
              </span>
              <span className="p-stat-label">{item.label}</span>
              <SnowCap deep={15} seed={11 + i} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
