"use client"

import { useSyncExternalStore } from "react"
import { Snowflake } from "lucide-react"
import { season } from "@/content/site"
import { weather } from "./weather"

/** The snowflake in the menu: it stops the snow, for anyone who would rather read without it, and starts it again. */
export default function SnowToggle() {
  // the server cannot know what the visitor chose last time, so it says it is snowing
  const snowing = useSyncExternalStore(weather.subscribe, weather.snowing, () => true)
  if (season !== "christmas") return null
  return (
    <button
      type="button"
      className={`p-icon-btn snow-toggle ${snowing ? "is-on" : ""}`}
      onClick={() => weather.set(!snowing)}
      aria-pressed={snowing}
      aria-label="Snow"
      title={snowing ? "Stop the snow" : "Let it snow"}
    >
      <Snowflake size={18} aria-hidden />
    </button>
  )
}
