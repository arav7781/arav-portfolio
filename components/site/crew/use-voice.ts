"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { tour } from "@/components/avatar/bus"
import { canSpeak, createSpeaker, type How, type Sound, type Speaker } from "@/components/avatar/voice"

/** SAITAMA's voice (components/avatar/voice.ts). It is off until the reader switches it on, or calls, and then stays on for the visit. */
export function useVoice() {
  const [can, setCan] = useState(false)
  const [on, setOn] = useState(false)
  const [sound, setSound] = useState<Sound>("quiet")
  const speaker = useRef<Speaker | null>(null)
  const aloud = useRef(false)
  /** told what the voice does, while there is a call */
  const call = useRef<((to: Sound, text: string) => void) | null>(null)

  useEffect(() => {
    setCan(canSpeak())
    speaker.current = createSpeaker({
      turn: (to, text) => {
        setSound(to)
        tour.speaking = to === "talking"
        call.current?.(to, text)
      },
      word: () => {
        tour.syll = 0.9
        tour.syllAt = performance.now()
      },
    })
    tour.loud = () => speaker.current?.loud() ?? null
    return () => speaker.current?.rest()
  }, [])

  const acts = useMemo(
    () => ({
      /** it is reading aloud (or would be): the typing does not move its mouth */
      aloud,
      /** Switches the voice. Switched on, it needs something to read in the same click: a browser lets no sound begin otherwise. */
      toggle() {
        aloud.current = !aloud.current
        setOn(aloud.current)
        if (!aloud.current) speaker.current?.rest()
      },
      /** A call begins, in a click, and the voice is on; or it is over, and the voice is as it was before. */
      call(told: ((to: Sound, text: string) => void) | null, before = false) {
        call.current = told
        aloud.current = told ? true : before
        setOn(aloud.current)
        speaker.current?.call(!!told)
        if (told) speaker.current?.open()
        else speaker.current?.rest()
      },
      /** The voice itself, for the call. */
      speaker: () => speaker.current,
      /** Read this out, if the voice is on. `then` is told whether it was heard. */
      read(text: string, how?: How) {
        if (aloud.current) speaker.current?.say(text, how)
      },
      /** This will be read next. */
      ready(text: string) {
        if (aloud.current) speaker.current?.ready(text)
      },
      pause: () => speaker.current?.pause(),
      resume: () => speaker.current?.resume(),
      /** Stop reading. */
      hush: () => speaker.current?.cancel(),
    }),
    [],
  )
  // (what is still being fetched is "coming")
  return { ...acts, can, on, talking: sound === "talking", coming: sound === "coming" }
}
export type Voice = ReturnType<typeof useVoice>
