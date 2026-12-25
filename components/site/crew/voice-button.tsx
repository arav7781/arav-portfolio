"use client"

import { Volume2, VolumeX } from "lucide-react"
import type { Voice } from "./use-voice"

/** Switches SAITAMA's voice on and off, in the window and in the bubble. `read` is called in the same click, to read something out if it is on now. */
export default function VoiceButton({ voice, size, read }: { voice: Voice; size: number; read: () => void }) {
  if (!voice.can.speak) return null
  const Icon = voice.on ? Volume2 : VolumeX
  return (
    <button
      type="button"
      className={`cw-tool ${voice.on ? "is-on" : ""} ${voice.coming ? "is-coming" : ""}`}
      onClick={() => {
        voice.toggle()
        read()
      }}
      aria-pressed={voice.on}
      aria-label="Read aloud, in a computer-made voice"
      title={voice.on ? "Stop reading aloud (the voice is computer-made)" : "Read aloud, in a computer-made voice"}
    >
      <Icon size={size} aria-hidden />
    </button>
  )
}
