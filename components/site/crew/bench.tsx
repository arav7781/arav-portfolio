"use client"

import type { KeyboardEvent, ReactNode } from "react"
import { ClipboardList, MessagesSquare, Mic } from "lucide-react"
import SnowCap from "@/components/snow/snow-cap"

/** What is on the bench: the assignment, or the reader's own questions, typed or spoken. */
export type Tab = "assignment" | "ask" | "talk"
const TABS: { id: Tab; name: string; icon: typeof ClipboardList }[] = [
  { id: "assignment", name: "Assignment", icon: ClipboardList },
  { id: "ask", name: "Ask them", icon: MessagesSquare },
  { id: "talk", name: "Talk to them", icon: Mic },
]

/** The bench of the lab, beside the floor. */
export function Bench({ tab, setTab, children }: { tab: Tab; setTab: (tab: Tab) => void; children: ReactNode }) {
  // (the arrow keys go from one tab to the next, as in any row of tabs)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    const to = TABS.at((TABS.findIndex((t) => t.id === tab) + (e.key === "ArrowRight" ? 1 : -1)) % TABS.length)!.id
    setTab(to)
    document.getElementById(`lab-tab-${to}`)?.focus()
  }
  return (
    <section className="lab-bench" aria-label="The bench">
      <SnowCap deep={20} seed={23} />
      <div className="lab-tabs" role="tablist" aria-label="What to do in the lab" onKeyDown={onKey}>
        {TABS.map(({ id, name, icon: Icon }) => (
          <button key={id} id={`lab-tab-${id}`} type="button" role="tab" aria-selected={id === tab} aria-controls="lab-sheet" tabIndex={id === tab ? 0 : -1} onClick={() => setTab(id)}>
            <Icon size={16} aria-hidden />
            {name}
          </button>
        ))}
      </div>
      <div id="lab-sheet" className="lab-sheet" role="tabpanel" aria-labelledby={`lab-tab-${tab}`}>
        {children}
      </div>
    </section>
  )
}
