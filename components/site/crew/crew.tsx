"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { useReducedMotion } from "framer-motion"
import { FastForward, Gauge, Pause, Play } from "lucide-react"
import { createPortal } from "react-dom"
import { tour, type Mood } from "@/components/avatar/bus"
import { pause, perform, type Act, type Piece } from "./act"
import { Asking, ONE_FOR } from "./asking"
import { Assignment } from "./assignment"
import { Bench, type Tab } from "./bench"
import type { Tap } from "./floor"
import { Guide, type GuideHandle, type Start } from "./guide"
import { atWork, stageOf } from "./run"
import { Stage, type Control, type Focus } from "./stage"
import { placeOf } from "./stops"
import { Talk } from "./talk"
import { DEMOS } from "./tasks"
import { bring, bringEnd, NARROW, ROOMY, toLab, wanted } from "./to-lab"
import { useAsking } from "./use-asking"
import { useAssignment } from "./use-assignment"
import { useTalk } from "./use-talk"

/*
 * SAITAMA and its crew, at work in the lab under the hero (components/site/lab.tsx). A question goes to the server, where
 * SAITAMA plans, specialists look things up with tools, SAITAMA writes and a checker traces every figure (lib/crew); what
 * they do is drawn here as they do it. My avatar acts it out: it leaps onto its plate when the lab is on the window, thinks
 * as it plans, points at whoever is at work, and talks as the answer is typed.
 *
 * On the bench is an assignment, as in a course: five tasks, done on the crew itself (use-assignment.ts). Beside it the
 * reader can ask them anything (use-asking.ts), or call SAITAMA and ask out loud (use-talk.ts). Until somebody touches
 * something, recorded runs are played on the floor.
 *
 * From an answer, or on the tour, my avatar leaves the lab and walks the reader to the thing on the page (guide.tsx).
 */

const watch = (query: string) => (tell: () => void) => {
  const q = window.matchMedia(query)
  q.addEventListener("change", tell)
  return () => q.removeEventListener("change", tell)
}
const [watchRoomy, watchNarrow] = [watch(ROOMY), watch(NARROW)]

export default function Crew() {
  const still = !!useReducedMotion()
  const roomy = useSyncExternalStore(watchRoomy, () => window.matchMedia(ROOMY).matches, () => true)
  const narrow = useSyncExternalStore(watchNarrow, () => window.matchMedia(NARROW).matches, () => false)
  const [tab, setTab] = useState<Tab>("assignment")
  const [focused, setFocused] = useState(false)
  const [puzzled, setPuzzled] = useState(false)
  /** where my avatar begins to show the reader round, while it does */
  const [start, setStart] = useState<Start | null>(null)
  /** a run that is played on the floor: a recorded one, or, `own`, one of the reader's questions once more */
  const [show, setShow] = useState<{ act: Act; own: boolean } | null>(null)
  /** the recorded runs play by themselves until the reader has seen them all, or had enough */
  const [plays, setPlays] = useState(true)
  const [here, setHere] = useState(false)
  /** how often the reader has asked for the access log */
  const [audits, setAudits] = useState(0)
  const playing = useRef<AbortController | null>(null)
  const next = useRef(0) // the recorded run that is due
  const shrugged = useRef(0)
  const floor = useRef<HTMLDivElement>(null)
  const bench = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const guide = useRef<GuideHandle | null>(null)
  const away = useRef(false) // a small window was taken up to the floor, and is to come back
  const onTab = useRef(tab)
  onTab.current = tab

  const shrug = useCallback(() => {
    setPuzzled(true)
    clearTimeout(shrugged.current)
    shrugged.current = window.setTimeout(() => setPuzzled(false), 2600)
  }, [])

  // ---- a run played again ----
  const clear = useCallback(() => {
    playing.current?.abort()
    playing.current = null
    setShow(null)
  }, [])
  /** True if it was played to its end. */
  const play = useCallback(
    async (piece: Piece, own: boolean) => {
      playing.current?.abort()
      const mine = new AbortController()
      playing.current = mine
      const stop = mine.signal
      const over = await perform(piece, { stop, skip: new AbortController().signal, still }, (act) => setShow({ act, own }))
      await over?.told
      await pause(piece.says ? 4200 : 900, { stop })
      if (stop.aborted) return false
      clear()
      return true
    },
    [still, clear],
  )

  /** Something begins on the floor: that is what is to be seen, all of the lab in a large window, and the floor first in a small one. */
  const begin = useCallback(() => {
    clear()
    setPlays(false)
    if (guide.current) return // (an answer is given where the reader is)
    const all = window.matchMedia(ROOMY).matches
    // in a small window what a call has to show comes first, with as much of the floor over it as there is room for
    if (!all && onTab.current === "talk") return bringEnd(bench.current)
    away.current = bring(all ? floor.current?.closest(".lab-in") : floor.current, all ? 70 : 24) && !all
  }, [clear])
  const asking = useAsking({ still, begin, shrug })
  const work = useAssignment({
    still,
    begin,
    // … and in a small one it goes back to the task, when there has been a moment to see how it ended
    end: () => {
      if (!away.current) return
      window.setTimeout(() => {
        if (onTab.current === "assignment" && away.current) bring(bench.current?.querySelector(".is-open"), 60, 20)
        away.current = false
      }, 1100)
    },
    shrug,
  })
  const { turns, seen, busy, input, voice } = asking
  const talk = useTalk({
    asking,
    guide,
    show: () => {
      const last = asking.all.current.findLast((t) => t.run.state === "done")
      const place = last && placeOf(last.question, last.run)
      if (place) lead({ stop: place.id })
      return !!place
    },
    tour: () => lead({ tour: true }),
  })
  const calling = talk.on ? talk.state.phase : null
  useEffect(() => {
    if (talk.on && !window.matchMedia(ROOMY).matches) bringEnd(bench.current)
  }, [talk.on])

  // the lab is on the window, and so is the reader
  useEffect(() => {
    const el = floor.current
    if (!el) return
    let on = false
    const tell = () => setHere(on && !document.hidden)
    const watcher = new IntersectionObserver(([e]) => ((on = e.isIntersecting), tell()), { threshold: 0.5 })
    watcher.observe(el)
    document.addEventListener("visibilitychange", tell)
    return () => {
      watcher.disconnect()
      document.removeEventListener("visibilitychange", tell)
    }
  }, [roomy, narrow])
  // … and has not begun anything: the recorded runs, one after the other, each once
  const untouched = tab === "talk" ? !talk.on && !seen : tab === "ask" ? !seen && !busy && !input : work.at === 0 && !work.act && !work.guess.size && !work.own
  const free = here && !start && untouched
  useEffect(() => {
    if (!free || !plays || still) return
    const over = new AbortController()
    const stop = over.signal
    ;(async () => {
      // (my avatar needs a moment to get there)
      await pause(1300, { stop })
      while (!stop.aborted) {
        if (!(await play(DEMOS[next.current % DEMOS.length], false))) return
        if (++next.current % DEMOS.length === 0) return setPlays(false)
        await pause(700, { stop })
      }
    })()
    return () => {
      over.abort()
      clear()
    }
  }, [free, plays, still, play, clear])

  // ---- the ways in and out ----
  const { stop } = asking
  const { halt, skip } = work
  const quiet = useCallback(() => {
    stop()
    halt()
    clear()
  }, [stop, halt, clear])
  const lead = (to: Start) => {
    talk.yield()
    quiet()
    setStart(to)
  }
  const { end } = talk
  const turnTo = useCallback(
    (to: Tab) => {
      setTab(to)
      // (the microphone is open only where that is to be seen)
      if (to !== "talk") end()
      clear()
      skip()
      away.current = false
    },
    [clear, skip, end],
  )
  const closeGuide = useCallback(() => setStart(null), [])
  useEffect(() => quiet, [quiet])
  /** The question field is wanted, as soon as it is there. */
  const [due, setDue] = useState(0)
  useEffect(() => {
    // (on a touch screen that would bring up the keyboard)
    if (due && window.matchMedia("(pointer: fine)").matches) field.current?.focus({ preventScroll: true })
  }, [due])
  useEffect(() => {
    // asked for from anywhere, my avatar stops showing the reader round
    const enter = () => {
      closeGuide()
      if (!wanted.ask) return
      wanted.ask = false
      turnTo("ask")
      setDue((n) => n + 1)
    }
    window.addEventListener("lab:enter", enter)
    // … and from another page, this is where they come in
    if (wanted.ask || location.hash === "#ask") toLab(true)
    else if (location.hash === "#lab") toLab()
    return () => window.removeEventListener("lab:enter", enter)
  }, [closeGuide, turnTo])

  // ---- what is on the floor, and what can be done with it ----
  const { ask } = asking
  const askNow = useRef(ask)
  askNow.current = ask
  const asks = tab !== "assignment"
  const act = asks ? show?.act : (work.act ?? show?.act)
  const run = act?.run ?? (asks ? (seen?.run ?? null) : null)
  const live = act ? act.live : asks && !!seen?.typing
  const askTap = useMemo(
    (): Tap => ({ act: (id) => askNow.current(ONE_FOR[id]!), says: Object.fromEntries(Object.entries(ONE_FOR).map(([id, q]) => [id, `Press to ask: ${q.replace(/\?$/, "")}`])) }),
    [],
  )
  const tap = asks ? (busy ? undefined : askTap) : work.tap
  const slower = act && act.slower > 1 ? `, ${act.slower}× slower` : ""
  const control: Control | null = asks || !work.act
    ? show
      ? {
          icon: Pause,
          filled: true,
          on: true,
          label: show.own ? "Stop the replay" : "Stop the recorded runs",
          text: `${show.own ? "Your run" : "Recorded"}${slower}`,
          act: () => {
            if (!show.own) setPlays(false)
            clear()
          },
        }
      : asks && asking.sent && !still
        ? { icon: Gauge, label: "Watch this run again, slowly", text: "Watch it slowly", act: () => play({ question: seen!.question, events: asking.sent! }, true) }
        : !run && !busy && (asks || work.at === 0)
          ? {
              icon: Play,
              filled: true,
              label: "Play a recorded run",
              text: "Play a recorded run",
              act: () => {
                setPlays(true)
                if (still || !free) play(DEMOS[next.current++ % DEMOS.length], false)
              },
            }
          : null
    : work.act.live && slower
      ? { icon: FastForward, filled: true, on: true, label: "Skip to the end", text: `${work.job < 3 ? "Recorded" : "Your run"}${slower}`, act: skip }
      : null
  // (in the assignment what there is to see goes with the task)
  const focus: Focus = asks
    ? { key: `ask ${audits} ${seen?.id}`, view: audits ? "access" : "trace", tall: !!audits }
    : { key: `${work.at}`, view: work.at === 3 || work.at === 4 ? "access" : "trace", tall: work.at === 1 || (work.at === 4 && (run?.log.length ?? 0) > 5) }

  // ---- my avatar acts out what is happening ----
  const acted = act?.live ? act.run : asks && busy ? turns.at(-1)!.run : null
  const talks = !!act?.talking
  const stage = acted && !talks && (acted.state === "running" || acted.answer) ? stageOf(acted) : null
  const mood: Mood =
    calling === "hearing"
      ? "recording"
      : calling === "thinking" || stage === "planning" || stage === "writing"
        ? "thinking"
        : talks || (stage === "answering" && !act && !calling) || voice.talking
          ? "talking"
          : puzzled
            ? "confused"
            : calling === "listening" || (focused && input.trim())
              ? "listening"
              : "idle"
  const worker = acted && stage !== "answering" ? atWork(acted) : null
  const guiding = !!start
  useEffect(() => {
    const root = document.documentElement
    tour.open = guiding
    if (guiding) root.dataset.crew = "guide"
    else delete root.dataset.crew
    window.dispatchEvent(new Event("avatar:pose"))
    return () => {
      tour.open = false
      delete root.dataset.crew
    }
  }, [guiding])
  useEffect(() => {
    if (guiding) return // (then the guide says how it looks)
    tour.mood = mood
    tour.point = worker ? `[data-agent="${worker}"]` : null
    window.dispatchEvent(new Event("avatar:pose"))
  }, [guiding, mood, worker])
  // my avatar stands on SAITAMA's plate: a press on the one is a press on the other
  const plate = tap?.says.saitama ? tap.act : null
  useEffect(() => {
    if (!plate || !here) return
    const press = () => plate("saitama")
    window.addEventListener("avatar:chat", press)
    return () => window.removeEventListener("avatar:chat", press)
  }, [plate, here])

  const startTour = () => lead({ tour: true })
  return (
    <>
      <Stage
        ref={floor}
        run={run}
        id={act?.key ?? -1 - (seen?.id ?? 0)}
        live={live}
        busy={busy || work.busy}
        asks={act?.question ?? (calling === "hearing" && talk.state.heard ? talk.state.heard : asks ? seen?.question : undefined)}
        says={act?.says ?? (calling ? talk.state.says || seen?.shown : undefined)}
        talking={talks || (calling === "talking" && !talk.state.says)}
        tap={tap}
        control={control}
        focus={focus}
        pick={asks ? undefined : work.pick}
        forgery={!asks && work.at === 4 ? work.forgery : undefined}
        forge={!asks && work.at === 4 ? work.forge : undefined}
        roomy={roomy}
        narrow={narrow}
        voice={talk.on ? undefined : voice}
      />
      <div ref={bench} className="lab-side">
        <Bench tab={tab} setTab={turnTo}>
          {tab === "talk" ? (
            <Talk talk={talk} asking={asking} still={still} show={(to) => lead({ stop: to.id })} toAsked={() => turnTo("ask")} />
          ) : tab === "ask" ? (
            <Asking
              talk={
                talk.can
                  ? () => {
                      turnTo("talk")
                      talk.start()
                    }
                  : undefined
              }
              asking={{
                ...asking,
                pick: (id) => {
                  clear()
                  asking.pick(id)
                },
                restart: () => {
                  quiet()
                  asking.restart()
                },
              }}
              field={field}
              setTyping={setFocused}
              alone={!roomy}
              audit={() => setAudits((n) => n + 1)}
              show={(to) => lead({ stop: to.id })}
              startTour={startTour}
            />
          ) : (
            <Assignment work={work} alone={!roomy} toAsk={() => toLab(true)} startTour={startTour} />
          )}
        </Bench>
      </div>
      {start ? createPortal(<Guide start={start} reduce={still} voice={voice} talk={talk} handle={guide} aside={talk.aside ? turns.at(-1) : undefined} ask={() => toLab(true)} back={() => toLab()} from={asks && seen ? "Back to the answer" : "Back to the lab"} close={closeGuide} />, document.body) : null}
    </>
  )
}
