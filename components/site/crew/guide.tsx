"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowDown, ArrowRight, CornerUpLeft, Pause, Play, X } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import ChatMarkdown from "@/components/chat-markdown"
import { cornerOf, drawingTop, sideOf, underNav, type Side } from "@/components/avatar/bubble"
import { avatarAt, tour } from "@/components/avatar/bus"
import { lessonFor, PAST_DRAWINGS, stopById, TOUR, TOUR_ENDS, type Beat, type Stop } from "./stops"
import { createTyper, type Typer } from "./typed"
import type { Voice } from "./use-voice"
import VoiceButton from "./voice-button"

// SAITAMA showing the reader something on the page: it walks there as the page scrolls along with it, points at it,
// and explains it in a speech bubble over its head. An architecture it takes a part at a time, as a teacher
// takes a class through a drawing on the board. Where it cannot be seen, the bubble stands at the foot of the window.

/** Where to begin: at one place, or on the tour of all of them. */
export type Start = { stop: string } | { tour: true }

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
/** The breath that it takes between two parts when it reads them out, in milliseconds. */
const BREATH = 450

/**
 * A lesson, and how far it is with the part it is at: that has been typed out; the voice is still busy with it; the
 * voice has read it out.
 */
type Lesson = { beats: Beat[]; i: number; timer: number; paused: boolean; typed: boolean; reading: boolean; heard: boolean }

/** The thing on the page that a stop is about. */
const DRAWING = "#work .iso-diagram svg"
const selOf = (stop: Stop) => (stop.tab ? DRAWING : `${stop.section} h2`)

type Props = {
  start: Start
  reduce: boolean
  voice: Voice
  /** to the question field; and to where it began in the lab, by name */
  ask: () => void
  back: () => void
  from: string
  close: () => void
}

export function Guide({ start, reduce, voice, ask, back, from, close }: Props) {
  const router = useRouter()
  const path = usePathname()
  const [text, setText] = useState("")
  const [typing, setTyping] = useState(true)
  const [tourAt, setTourAt] = useState("tour" in start ? 0 : -1)
  const [part, setPart] = useState<{ i: number; of: number; paused: boolean } | null>(null)
  const [place, setPlace] = useState<Side>("dock")
  const bubble = useRef<HTMLElement>(null)
  const typer = useRef<Typer | null>(null)
  const said = useRef("")
  const lesson = useRef<Lesson | null>(null)
  const tab = useRef<string | null>(null)
  const waiting = useRef(0)

  /** Say something, typed out as an answer is, and read out if the voice is on. */
  const say = (line: string) => {
    typer.current?.stop()
    voice.hush()
    said.current = line
    setText("")
    setTyping(true)
    const l = lesson.current
    if (l) l.typed = false
    const t = createTyper({ still: reduce, silent: () => !voice.aloud.current, show: setText })
    typer.current = t
    t.feed(line)
    t.end(() => {
      setTyping(false)
      if (l) l.typed = true
      onward()
    })
    readOut()
  }
  /** What it is saying, read out from the start, if the voice is on. */
  const readOut = () => {
    const l = lesson.current
    if (l) {
      clearTimeout(l.timer)
      l.reading = voice.aloud.current
      l.heard = false
    }
    voice.read(said.current, (heard) => {
      if (l) {
        l.reading = false
        l.heard = heard
      }
      onward()
    })
    if (l?.paused) voice.pause()
    const next = l?.beats[l.i + 1]
    if (next) voice.ready(next.text)
    onward()
  }

  // ---- a lesson: it lights each part of the drawing in turn, points at it, and explains it ----
  const light = (id: string | null) => {
    tour.point = id ? `#work .iso-node[data-id="${id}"]` : null
    window.dispatchEvent(new CustomEvent("diagram:teach", { detail: id }))
  }
  const endLesson = useCallback(() => {
    if (lesson.current) clearTimeout(lesson.current.timer)
    lesson.current = null
    voice.hush()
    light(null)
    setPart(null)
  }, [voice.hush])
  const beat = (i: number) => {
    const l = lesson.current
    if (!l) return
    l.i = i
    if (i >= l.beats.length) {
      // the end of it: it stops pointing, and waits for the reader
      lesson.current = null
      light(null)
      setPart(null)
      return
    }
    const b = l.beats[i]
    light(b.part)
    setPart({ i, of: l.beats.length - 1, paused: l.paused })
    say(b.text)
  }
  /** On to the next part, a breath after the voice has finished with this one, or when there has been time to read it. */
  const onward = () => {
    const l = lesson.current
    if (!l || l.paused || !l.typed || l.reading) return
    const words = l.beats[l.i].text.split(/\s+/).length
    const next = () => {
      // (it does not go on in a tab that nobody is looking at)
      if (document.hidden) l.timer = window.setTimeout(next, 500)
      else beat(l.i + 1)
    }
    clearTimeout(l.timer)
    l.timer = window.setTimeout(next, l.heard ? BREATH : clamp(words * 260, 1800, 6500))
  }
  const togglePause = () => {
    const l = lesson.current
    if (!l) return
    l.paused = !l.paused
    clearTimeout(l.timer)
    setPart((p) => (p ? { ...p, paused: l.paused } : p))
    if (l.paused) voice.pause()
    else if (l.typed && !l.reading) beat(l.i + 1)
    else voice.resume()
  }

  /** Take the reader to a place on the page: open its tab, scroll it in, walk there, and explain it. */
  const show = (stop: Stop) => {
    endLesson()
    clearTimeout(waiting.current)
    tab.current = stop.tab ?? null
    tour.guide = { sel: selOf(stop), kind: stop.tab ? "diagram" : "heading" }
    let tries = 0
    const go = () => {
      // (it may have been asked from another page, and this one still be on its way)
      const there = stop.tab ? document.getElementById(`work-${stop.tab}`) : document.querySelector(selOf(stop))
      if (!there) {
        if (tries++ < 80) waiting.current = window.setTimeout(go, 100)
        return
      }
      if (stop.tab) (there as HTMLElement).click()
      // the tab's drawing is drawn on the next frame
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const r = document.querySelector(selOf(stop))?.getBoundingClientRect()
          if (!r) return
          // (either with room over its head for the bubble)
          const top = r.top - (stop.tab ? drawingTop(r.height, window.innerHeight) : window.innerHeight * 0.48)
          window.scrollTo({ top: Math.max(0, window.scrollY + top), behavior: reduce ? "auto" : "smooth" })
          if (stop.tab) {
            lesson.current = { beats: lessonFor(stop), i: 0, timer: 0, paused: false, typed: false, reading: false, heard: false }
            beat(0)
          } else say(stop.say)
        }),
      )
    }
    if (path !== "/") router.push("/")
    go()
  }
  /** On to a stop of the tour (the next one, or the first past the drawings). */
  const goTo = (i: number) => {
    const stop = stopById(TOUR[i] ?? "")
    setTourAt(stop ? i : -1)
    if (stop) return show(stop)
    endLesson()
    say(TOUR_ENDS)
  }

  const acts = useRef({ show, goTo })
  acts.current = { show, goTo }
  // (before the next frame, so that my avatar walks straight from the lab to where it is needed)
  useLayoutEffect(() => {
    const stop = "stop" in start ? stopById(start.stop) : null
    if (stop) acts.current.show(stop)
    else acts.current.goTo(0)
    const timer = waiting
    return () => {
      clearTimeout(timer.current)
      typer.current?.stop()
      endLesson()
      tour.guide = null
    }
  }, [start, endLesson])

  // the reader leaves the page that it is showing them round
  const been = useRef(false)
  useEffect(() => {
    if (path === "/") been.current = true
    else if (been.current) close()
  }, [path, close])

  // it talks as it is typed, or read out
  const talking = typing || voice.talking
  useEffect(() => {
    tour.mood = talking ? "talking" : "idle"
    window.dispatchEvent(new Event("avatar:pose"))
  }, [talking])

  // the reader picks another project while it is showing one: it follows, and explains that one instead
  useEffect(() => {
    const onPick = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      const stop = stopById(id)
      if (!stop || !tab.current || id === tab.current) return
      setTourAt((at) => (at >= 0 ? TOUR.indexOf(id) : at))
      acts.current.show(stop)
    }
    window.addEventListener("work:pick", onPick)
    return () => window.removeEventListener("work:pick", onPick)
  }, [])

  // ---- hang the bubble over its head, every frame, wherever it walks ----
  useEffect(() => {
    let raf = 0
    let last: Side = "dock"
    let lostAt = -1
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const b = bubble.current
      if (!b) return
      const W = document.documentElement.clientWidth || window.innerWidth
      const H = window.innerHeight
      const nav = underNav()
      const a = avatarAt
      const now = performance.now()
      // a moment off the window (a scroll it has not caught up with) does not send the bubble to the foot of it
      const seen = a.live && a.shown && a.top > nav - 60 && a.feet < H + 20
      if (seen) lostAt = -1
      else if (lostAt < 0) lostAt = now
      // (standing nowhere, it is at the foot of the window)
      const usable = seen || (last !== "dock" && now - lostAt < 500)
      const { side, width, most } = sideOf(usable ? a : { x: 0, top: 0, feet: 0, half: W }, W, H, nav, last)
      b.style.width = `${width}px`
      b.style.maxHeight = `${Math.max(160, most)}px`
      const { x, y, tail } = cornerOf(a, side, width, b.offsetHeight, W, H, nav)
      b.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
      b.style.setProperty("--tail", `${Math.round(tail)}px`)
      if (side !== last) {
        last = side
        setPlace(side)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [close])

  const here = tourAt >= 0 ? stopById(TOUR[tourAt]) : null
  const next = tourAt >= 0 ? stopById(TOUR[tourAt + 1] ?? "") : null
  const status = part ? (part.paused ? "Paused" : part.i ? `Part ${part.i} of ${part.of}` : "") : here ? `Stop ${tourAt + 1} of ${TOUR.length}` : ""

  return (
    <section ref={bubble} className={`cg is-${place}`} role="region" aria-label="SAITAMA, showing you round the page">
      <div className="cg-card">
        <header>
          {place === "dock" ? <span className="cg-face" aria-hidden /> : null}
          <b>SAITAMA</b>
          <span className="cg-status">{status}</span>
          <VoiceButton voice={voice} size={15} read={readOut} />
          {part ? (
            <button type="button" className="cw-tool" onClick={togglePause} aria-label={part.paused ? "Carry on explaining" : "Pause the explanation"} title={part.paused ? "Carry on" : "Pause"}>
              {part.paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
            </button>
          ) : null}
          <button type="button" className="cw-tool" onClick={close} aria-label="Close" title="Close (Esc)">
            <X size={16} aria-hidden />
          </button>
        </header>
        <div className="cg-says ac-md" role="log" aria-live="polite" aria-busy={typing}>
          <ChatMarkdown text={text} streaming={typing} tail={typing ? <span className="ac-caret" aria-hidden /> : null} />
        </div>
        <footer>
          {here ? (
            <button type="button" className="cw-key is-main" onClick={() => goTo(tourAt + 1)}>
              {next ? `Next: ${next.label}` : "Finish the tour"}
              <ArrowRight size={15} aria-hidden />
            </button>
          ) : null}
          {here?.tab && next?.tab ? (
            <button type="button" className="cw-key" onClick={() => goTo(PAST_DRAWINGS)} title={`Skip to ${stopById(TOUR[PAST_DRAWINGS])?.label}`}>
              Skip
              <ArrowDown size={14} aria-hidden />
            </button>
          ) : null}
          {here ? (
            <button type="button" className="cw-key" onClick={ask}>
              Ask
            </button>
          ) : (
            <button type="button" className="cw-key" onClick={back}>
              <CornerUpLeft size={14} aria-hidden />
              {from}
            </button>
          )}
        </footer>
      </div>
    </section>
  )
}
