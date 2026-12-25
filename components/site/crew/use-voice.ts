"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { tour } from "@/components/avatar/bus"
import { canListen, canSpeak, createListener, createSpeaker, type Listener, type Sound, type Speaker } from "@/components/avatar/voice"

/** SAITAMA's ears and voice (components/avatar/voice.ts). The voice is off until the reader switches it on, and then stays on for the visit. */
export function useVoice(o: { partial: (text: string) => void; heard: (text: string) => void; trouble: (message: string) => void }) {
  const [can, setCan] = useState({ listen: false, speak: false })
  const [on, setOn] = useState(false)
  const [sound, setSound] = useState<Sound>("quiet")
  const [mic, setMic] = useState<"off" | "live" | "writing">("off")
  const speaker = useRef<Speaker | null>(null)
  const listener = useRef<Listener | null>(null)
  const aloud = useRef(false)
  // the listener outlives a render, so it always calls the latest of these
  const calls = useRef(o)
  calls.current = o

  useEffect(() => {
    setCan({ listen: canListen(), speak: canSpeak() })
    speaker.current = createSpeaker({
      turn: (to) => {
        setSound(to)
        tour.speaking = to === "talking"
      },
      word: () => {
        tour.syll = 0.9
        tour.syllAt = performance.now()
      },
    })
    tour.loud = () => speaker.current?.loud() ?? null
    return () => {
      speaker.current?.rest()
      listener.current?.abort()
    }
  }, [])

  const toggleMic = () => {
    if (mic === "live") return listener.current?.stop()
    if (mic === "writing") return
    speaker.current?.rest()
    listener.current ??= createListener({
      partial: (t) => calls.current.partial(t),
      final: (t) => calls.current.heard(t),
      live: (live) => setMic(live ? "live" : "off"),
      writing: (writing) => setMic(writing ? "writing" : "off"),
      error: (message) => calls.current.trouble(message),
    })
    listener.current?.start()
  }
  return {
    can,
    on,
    /** it is reading aloud (or would be): the typing does not move its mouth */
    aloud,
    talking: sound === "talking",
    /** what it is to say next is still being fetched */
    coming: sound === "coming",
    mic,
    /** Switches the voice. Switched on, it needs something to read in the same click: a browser lets no sound begin otherwise. */
    toggle() {
      aloud.current = !aloud.current
      setOn(aloud.current)
      if (!aloud.current) speaker.current?.rest()
    },
    toggleMic,
    /** Read this out, if the voice is on. `then` is told whether it was heard. */
    read(text: string, then?: (heard: boolean) => void) {
      if (aloud.current) speaker.current?.say(text, then)
    },
    /** This will be read next. */
    ready(text: string) {
      if (aloud.current) speaker.current?.ready(text)
    },
    pause: () => speaker.current?.pause(),
    resume: () => speaker.current?.resume(),
    /** Stop reading. */
    hush: useCallback(() => speaker.current?.cancel(), []),
    /** The same, and let go of the loudspeaker until there is something to say again. */
    rest: useCallback(() => speaker.current?.rest(), []),
    deaf: useCallback(() => listener.current?.abort(), []),
  }
}
export type Voice = ReturnType<typeof useVoice>
