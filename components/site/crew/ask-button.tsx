"use client"

import Link from "next/link"
import { useEffect, useState, type MouseEvent } from "react"
import { Sparkles } from "lucide-react"
import { toLab } from "./to-lab"

/** The way to the lab that is always in the menu. */
export default function AskButton() {
  // which key it is depends on the computer, which only the browser knows
  const [key, setKey] = useState("")
  useEffect(() => setKey(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"), [])
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // (it is to be opened somewhere else)
    if (toLab(true)) e.preventDefault()
  }
  return (
    <Link href="/#ask" className="p-ask" onClick={onClick} aria-label="Ask my agents">
      <Sparkles size={16} strokeWidth={2} aria-hidden />
      <span>Ask my agents</span>
      <kbd aria-hidden>{key}</kbd>
    </Link>
  )
}
