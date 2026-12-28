"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { toLab } from "./to-lab"

const inField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/**
 * What else takes the reader to the lab, beside the button in the menu (ask-button.tsx): my avatar and the bubble next to
 * it, and ⌘K, Ctrl K or a slash. From another page that is by way of the home page.
 */
export default function WaysIn() {
  const router = useRouter()
  useEffect(() => {
    const go = (ask: boolean) => {
      if (!toLab(ask)) router.push(ask ? "/#ask" : "/#lab")
    }
    const enter = () => go(false)
    const onKey = (e: KeyboardEvent) => {
      const k = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k"
      const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !inField(e.target)
      if (!k && !slash) return
      e.preventDefault()
      go(true)
    }
    window.addEventListener("avatar:chat", enter)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("avatar:chat", enter)
      window.removeEventListener("keydown", onKey)
    }
  }, [router])
  return null
}
