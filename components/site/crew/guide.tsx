"use client"

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { ArrowDown, ArrowRight, CornerUpLeft, Mic, MicOff, Pause, Play, X } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import ChatMarkdown from "@/components/chat-markdown"
import { cornerOf, drawingTop, sideOf, underNav, type Side } from "@/components/avatar/bubble"
import { avatarAt, tour, type Mood } from "@/components/avatar/bus"
import type { Order } from "@/components/avatar/turn"
import { lessonFor, PAST_DRAWINGS, stopById, TOUR, TOUR_ENDS, type Beat, type Stop } from "./stops"
import type { Turn } from "./turn"
import { createTyper, type Typer } from "./typed"
import type { Talk } from "./use-talk"
import type { Voice } from "./use-voice"
import VoiceButton from "./voice-button"

// SAITAMA showing the reader something on the page: it walks there as the page scrolls along with it, points at it,
// and explains it in a speech bubble over its head. An architecture it takes a part at a time, as a teacher
// takes a class through a drawing on the board. Where it cannot be seen, the bubble stands at the foot of the window.

/** Where to begin: at one place, or on the tour of all of them. */
export type Start = { stop: string } | { tour: true }

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
/** The breath that it takes between two parts when it reads them out, and between two stops of a tour in a call, in milliseconds. */
const BREATH = 450
const REST = 2600

/** What a call does with it (use-talk.ts). */
export type GuideHandle = {
  /** Do as told. False if that means nothing here. */
  obey(order: Order): boolean
  /** The reader has asked something. It waits until that is answered, in its own bubble, and then goes on. */
  aside(on: boolean): void
}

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
  talk: Talk
  handle: RefObject<GuideHandle | null>
  /** the question that is being answered meanwhile */
  aside?: Turn
  /** to the question field; and to where it began in the lab, by name */
  ask: () => void
  back: () => void
  from: string
  close: () => void
}

export function Guide({ start, reduce, voice, talk, handle, aside, ask, back, from, close }: Props) {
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
  const walks = useRef(0)
  /** it was told to wait, and by whom: `asks`, there is a question to be answered first */
  const waits = useRef(false)
  const asks = useRef(false)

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
    voice.read(said.current, {
      then: (heard) => {
        if (l) {
          l.reading = false
          l.heard = heard
        }
        onward()
        if (!l) walkOn()
      },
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
      return walkOn()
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
  const hold = (on: boolean) => {
    const l = lesson.current
    if (!l || l.paused === on) return
    l.paused = on
    clearTimeout(l.timer)
    setPart((p) => (p ? { ...p, paused: on } : p))
    if (on) voice.pause()
    else if (l.typed && !l.reading) beat(l.i + 1)
    else voice.resume()
  }
  const togglePause = () => hold(!lesson.current?.paused)

  /** In a call nobody has to press anything: a tour goes on to its next stop by itself, when nobody is talking. */
  const walkOn = () => {
    clearTimeout(walks.current)
    if (!live.current.touring || !live.current.call) return
    walks.current = window.setTimeout(() => {
      const { touring, call, at, busy } = live.current
      if (!touring || !call || lesson.current) return
      if (busy || waits.current || asks.current || document.hidden) return walkOn()
      goTo(at + 1)
    }, REST)
  }
  const live = useRef({ touring: false, call: false, at: -1, busy: false })
  live.current = { touring: tourAt >= 0, call: talk.on, at: tourAt, busy: talk.state.phase === "hearing" || talk.state.phase === "thinking" }

  useImperativeHandle(handle, () => ({
    obey(order) {
      const l = lesson.current
      waits.current = order === "pause" || order === "stop"
      if (waits.current) {
        if (l) hold(true)
        else voice.pause()
        return true
      }
      if (order === "on") {
        if (asks.current) this.aside(false)
        else if (l) hold(false)
        else {
          voice.resume()
          walkOn()
        }
        return true
      }
      if (order === "next") {
        if (tourAt >= 0) goTo(tourAt + 1)
        else if (l) beat(l.i + 1)
        return tourAt >= 0 || !!l
      }
      if (order === "again") {
        if (l) beat(l.i)
        else say(said.current)
        return true
      }
      if (order === "back") return back(), true
      return false
    },
    aside(on) {
      if (on === asks.current) return
      asks.current = on
      const l = lesson.current
      if (l) {
        clearTimeout(l.timer)
        l.paused = on || waits.current
        setPart((p) => (p ? { ...p, paused: l.paused } : p))
        // (what it was saying has been cut short: it says that again)
        if (!l.paused) beat(l.reading || !l.typed ? l.i : l.i + 1)
      } else if (!on) walkOn()
    },
  }))

  /** Take the reader to a place on the page: open its tab, scroll it in, walk there, and explain it. */
  const show = (stop: Stop) => {
    endLesson()
    clearTimeout(waiting.current)
    clearTimeout(walks.current)
    waits.current = asks.current = false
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
    const timers = [waiting, walks]
    return () => {
      timers.forEach((t) => clearTimeout(t.current))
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

  // it talks as it is typed, or read out, and listens in a call
  const { phase, heard, muted } = talk.state
  const mood: Mood = phase === "hearing" ? "recording" : phase === "thinking" ? "thinking" : voice.talking || (typing && !talk.on) ? "talking" : "idle"
  useEffect(() => {
    tour.mood = mood
    window.dispatchEvent(new Event("avatar:pose"))
  }, [mood])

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

  // (in a call the reader is not left alone with an open microphone: it takes them back to where that is seen)
  const leave = talk.on ? back : close
  const leaves = useRef(leave)
  leaves.current = leave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && leaves.current()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  /** (in a call it may be in the middle of an answer) */
  const press = (then: () => void) => {
    talk.yield()
    then()
  }
  const here = tourAt >= 0 ? stopById(TOUR[tourAt]) : null
  const next = tourAt >= 0 ? stopById(TOUR[tourAt + 1] ?? "") : null
  const where = part ? (part.paused ? "Paused" : part.i ? `Part ${part.i} of ${part.of}` : "") : here ? `Stop ${tourAt + 1} of ${TOUR.length}` : ""
  const status = phase === "hearing" ? "Listening" : phase === "thinking" ? "Asking the crew" : aside ? "Your question" : where
  // what the reader says, and what they are told, comes before what it was explaining
  const theirs = phase === "hearing" && heard ? heard : aside?.question

  return (
    <section ref={bubble} className={`cg is-${place}`} role="region" aria-label="SAITAMA, showing you round the page">
      <div className="cg-card">
        <header>
          {place === "dock" ? <span className="cg-face" aria-hidden /> : null}
          <b>SAITAMA</b>
          <span className="cg-status">{status}</span>
          {talk.on ? (
            <button type="button" className={`cw-tool ${muted ? "" : "is-on"}`} onClick={() => talk.mute(!muted)} aria-pressed={muted} aria-label="Mute your microphone" title={muted ? "Your microphone is muted" : "Your microphone is open: talk, or say “next”"}>
              {muted ? <MicOff size={15} aria-hidden /> : <Mic size={15} aria-hidden />}
            </button>
          ) : (
            <VoiceButton voice={voice} size={15} read={readOut} />
          )}
          {part ? (
            <button type="button" className="cw-tool" onClick={togglePause} aria-label={part.paused ? "Carry on explaining" : "Pause the explanation"} title={part.paused ? "Carry on" : "Pause"}>
              {part.paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
            </button>
          ) : null}
          <button type="button" className="cw-tool" onClick={leave} aria-label="Close" title="Close (Esc)">
            <X size={16} aria-hidden />
          </button>
        </header>
        <div className="cg-says ac-md" role="log" aria-live={talk.on ? "off" : "polite"} aria-busy={typing}>
          {theirs ? <p className="cg-theirs">{theirs}</p> : null}
          {theirs ? <ChatMarkdown text={aside?.shown ?? ""} streaming={!!aside?.typing} /> : <ChatMarkdown text={text} streaming={typing} tail={typing ? <span className="ac-caret" aria-hidden /> : null} />}
        </div>
        <footer>
          {here ? (
            <button type="button" className="cw-key is-main" onClick={() => press(() => goTo(tourAt + 1))}>
              {next ? `Next: ${next.label}` : "Finish the tour"}
              <ArrowRight size={15} aria-hidden />
            </button>
          ) : null}
          {here?.tab && next?.tab ? (
            <button type="button" className="cw-key" onClick={() => press(() => goTo(PAST_DRAWINGS))} title={`Skip to ${stopById(TOUR[PAST_DRAWINGS])?.label}`}>
              Skip
              <ArrowDown size={14} aria-hidden />
            </button>
          ) : null}
          {here && !talk.on ? (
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
