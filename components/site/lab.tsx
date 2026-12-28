import { Suspense } from "react"
import { lab } from "@/content/site"
import LabCrew from "./crew/lab-crew"

/** My agents at work, straight under the hero: the floor that they work on, and the bench where the reader asks them. */
export default function Lab() {
  return (
    <section id="lab" className="lab" aria-labelledby="lab-title">
      <div className="p-wrap lab-in">
        <h2 id="lab-title" className="lab-title">
          {lab.title}
        </h2>
        {/* (nothing else on the page waits for its script) */}
        <Suspense>
          <LabCrew />
        </Suspense>
      </div>
    </section>
  )
}
