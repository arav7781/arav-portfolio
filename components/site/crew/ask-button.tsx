"use client"

import { useEffect, useState } from "react"
import { Sparkles } from "lucide-react"

/** Opens the crew's window (crew-layer.tsx). */
export default function AskButton() {
  // which key it is depends on the computer, which only the browser knows
  const [key, setKey] = useState("")
  useEffect(() => setKey(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"), [])
  return (
    <button type="button" className="p-ask" onClick={() => window.dispatchEvent(new Event("crew:open"))} aria-haspopup="dialog" aria-label="Ask my agents">
      <Sparkles size={16} strokeWidth={2} aria-hidden />
      <span>Ask my agents</span>
      <kbd aria-hidden>{key}</kbd>
    </button>
  )
}
