"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { tour } from "@/components/avatar/bus"
import { canListen, canSpeak, createListener, createSpeaker, type Listener, type Speaker } from "@/components/avatar/voice"

/** SAITAMA's ears and voice, where the browser has them (components/avatar/voice.ts). */
export function useVoice(o: { partial: (text: string) => void; heard: (text: string) => void; trouble: (message: string) => void }) {
  const [can, setCan] = useState({ listen: false, speak: false })
  const [on, setOn] = useState(false)
  const [talking, setTalking] = useState(false)
  const [mic, setMic] = useState<"off" | "live" | "writing">("off")
  const speaker = useRef<Speaker | null>(null)
  const listener = useRef<Listener | null>(null)
  const aloud = useRef(false)
  aloud.current = on
  // the listener outlives a render, so it always calls the latest of these
  const calls = useRef(o)
  calls.current = o

  useEffect(() => {
    setCan({ listen: canListen(), speak: canSpeak() })
    speaker.current = createSpeaker({
      start: () => {
        setTalking(true)
        tour.speaking = true
      },
      end: () => {
        setTalking(false)
        tour.speaking = false
      },
      word: () => {
        tour.syll = 0.9
        tour.syllAt = performance.now()
      },
    })
    return () => {
      speaker.current?.cancel()
      listener.current?.abort()
    }
  }, [])

  const hush = useCallback(() => speaker.current?.cancel(), [])
  const toggle = () => {
    setOn(!on)
    if (on) speaker.current?.cancel()
    else speaker.current?.say("Okay. I'll read my answers out loud.")
  }
  const toggleMic = () => {
    if (mic === "live") return listener.current?.stop()
    if (mic === "writing") return
    speaker.current?.cancel()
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
    talking,
    mic,
    toggle,
    toggleMic,
    /** read this out, if it has been asked to read aloud */
    read: useCallback((text: string) => {
      if (aloud.current) speaker.current?.feed(text, true)
    }, []),
    hush,
    deaf: useCallback(() => listener.current?.abort(), []),
  }
}
export type Voice = ReturnType<typeof useVoice>
