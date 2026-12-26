"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import type { Mode } from "./crew"

const load = () => import("./crew")
const Crew = dynamic(load, { ssr: false })

const inField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/**
 * What opens the crew's window: the button in the menu (ask-button.tsx), my avatar or the bubble over its head, and
 * ⌘K, Ctrl K or a slash. The window itself is only fetched once the page has settled, or is asked for.
 */
export default function CrewLayer() {
  const [mode, setMode] = useState<Mode>("closed")
  const [wanted, setWanted] = useState(false)

  useEffect(() => {
    const open = () => {
      setWanted(true)
      setMode("window")
    }
    const onKey = (e: KeyboardEvent) => {
      const k = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k"
      const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !inField(e.target)
      if (!k && !slash) return
      e.preventDefault()
      setWanted(true)
      setMode((m) => (k && m === "window" ? "closed" : "window"))
    }
    window.addEventListener("crew:open", open)
    window.addEventListener("avatar:chat", open)
    window.addEventListener("keydown", onKey)
    const soon = window.setTimeout(load, 4000)
    return () => {
      window.removeEventListener("crew:open", open)
      window.removeEventListener("avatar:chat", open)
      window.removeEventListener("keydown", onKey)
      clearTimeout(soon)
    }
  }, [])

  return wanted ? <Crew mode={mode} setMode={setMode} /> : null
}
