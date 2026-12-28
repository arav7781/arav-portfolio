"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { canCaption } from "@/components/avatar/ear"
import type { Order } from "@/components/avatar/turn"
import { canHear, createCall, NO_CALL, type Call } from "./call"
import type { GuideHandle } from "./guide"
import type { Asking } from "./use-asking"

/** So long is the little sound at the end of a call, in milliseconds. */
const RINGS = 450

/** A call with SAITAMA (call.ts), and what it does on the page. */
export function useTalk(o: {
  asking: Asking
  /** the guide, while it shows the reader round */
  guide: RefObject<GuideHandle | null>
  /** Take the reader to what the last answer was about (false if that is nowhere), or on a tour of the page. */
  show: () => boolean
  tour: () => void
}) {
  const [can, setCan] = useState(false)
  const [captions, setCaptions] = useState(false)
  const [state, setState] = useState(NO_CALL)
  /** the question that is being answered while the guide waits */
  const [aside, setAside] = useState(false)
  const call = useRef<Call | null>(null)
  const ringing = useRef(0)
  const now = useRef(o)
  now.current = o

  useEffect(() => {
    setCan(canHear())
    setCaptions(canCaption())
    return () => call.current?.end()
  }, [])
  const on = state.phase !== "off"
  // (the way to the lab in the menu shows that the microphone is open)
  useEffect(() => {
    const root = document.documentElement
    if (on) root.dataset.call = ""
    return () => void delete root.dataset.call
  }, [on])

  const obey = (order: Order): boolean => {
    const { guide, show, tour } = now.current
    if (order === "tour") return tour(), true
    if (!guide.current) return order === "show" && show()
    return guide.current.obey(order)
  }
  /** Begins one. That has to be in a click, or nothing could be heard of it. */
  const start = useCallback(() => {
    const { voice } = now.current.asking
    const speaker = voice.speaker()
    if (call.current || !speaker) return
    clearTimeout(ringing.current)
    const before = voice.on
    voice.call((to, text) => call.current?.sound(to, text))
    call.current = createCall(
      {
        tell: setState,
        ask(text, instead, { answer, failed }) {
          const { asking, guide } = now.current
          const guided = guide.current
          guided?.aside(true)
          setAside(!!guided)
          const on = () => {
            guided?.aside(false)
            setAside(false)
          }
          asking.ask(text, {
            without: instead ? asking.all.current.at(-1) : undefined,
            call: { answer: (text, said) => answer(text, { ...said, over: () => (said.over(), on()) }), failed: () => (failed(), on()) },
          })
        },
        drop: () => now.current.asking.stop(true),
        obey,
        guiding: () => !!now.current.guide.current,
        over() {
          call.current = null
          setAside(false)
          ringing.current = window.setTimeout(() => voice.call(null, before), RINGS)
        },
      },
      speaker,
    )
  }, [])

  return {
    can,
    /** the browser writes along, so the words are there while they are said */
    captions,
    state,
    on,
    aside,
    /** the call itself, for what is drawn of it all the time (strip.tsx) */
    call,
    start,
    end: useCallback(() => call.current?.end(), []),
    mute: useCallback((on: boolean) => call.current?.mute(on), []),
    /** Something else is going to be said, because something was pressed. */
    yield: useCallback(() => call.current?.yield(), []),
  }
}
export type Talk = ReturnType<typeof useTalk>
