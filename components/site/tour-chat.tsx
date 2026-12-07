"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowDown, ArrowRight, ArrowUp, History, Mic, Pause, Play, RotateCcw, Square, Volume2, VolumeX, X } from "lucide-react"
import ChatMarkdown from "@/components/chat-markdown"
import { TechIcon } from "@/components/site/tech-icon"
import { flowOrder } from "@/components/site/iso-diagram"
import { projects } from "@/content/site"
import { avatarAt, tour, type Mood } from "@/components/avatar/bus"
import { canListen, canSpeak, createListener, createSpeaker, type Listener, type Speaker } from "@/components/avatar/voice"

/*
 * SAITAMA, Arav's AI avatar, as a tour guide. There is no chat window: the avatar walking the page is the
 * chat. Click it (or "Ask SAITAMA") and it answers in a speech bubble over its head, with a box at its feet
 * to ask in. It acts the conversation out (components/avatar/walker.ts, through components/avatar/bus.ts):
 * a wave hello, a look down and a nod as you type, a hand to the chin while it thinks, its hands and mouth
 * as it answers, a shrug when something goes wrong, a hand cupped to its ear while you speak.
 *
 * When an answer is about something on the page, it offers to show it: it walks there as the page scrolls
 * along with it, and points at it. It can also give a tour of the page, stop by stop.
 *
 * Where the avatar cannot be drawn, or is off the window, or the window is a phone's, the bubble docks in
 * the corner instead, and everything else is the same.
 */

/** turn: it starts an exchange (a question, or something it says unasked); a speech bubble shows the last one */
type Msg = { id: number; role: "user" | "assistant"; content: string; live?: boolean; error?: boolean; stopped?: boolean; turn?: boolean }
type Line = "streams" | "agents" | "data" | "research"

/** The places on the page it can take the reader: a project's drawing (its tab in Work), or a section. */
type Stop = { id: string; label: string; tab?: string; section?: string; keys: RegExp[]; say: string }

/** Words that say an exchange was about one of the projects drawn in Work: its name first. */
const PROJECT_KEYS: Record<string, RegExp[]> = {
  freight: [/global freight/i, /outbox/i, /freight/i],
  legalrag: [/legal ?rag/i, /court|judgment/i],
  dao: [/\bDAO\b/, /due diligence|pitch deck|investor report/i],
  delaylens: [/delay ?lens/i, /hadoop|mapreduce|hdfs|late deliveries/i],
  agcv: [/agcv/i, /computer vision|methodsx/i],
  topology: [/topology cartographer/i, /topology/i],
}
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

// every project with an architecture drawing, in the order of its tabs
const PROJECT_STOPS: Stop[] = projects.map((p) => ({
  id: p.id,
  label: p.name,
  tab: p.id,
  keys: PROJECT_KEYS[p.id] ?? [new RegExp(escape(p.name), "i")],
  say: `This is **${p.name}**. ${p.tagline} Let me walk you through how it runs.`,
}))
const SECTION_STOPS: Stop[] = [
  {
    id: "experience",
    label: "his experience",
    section: "#experience",
    keys: [/bajaj|observerx|ai cortex|intern/i, /bluebox|c-dac|symbiosis centre|experience/i],
    say: "Here's his **experience**, starting with his internship at **Bajaj Finserv Health**.",
  },
  {
    id: "research",
    label: "research and awards",
    section: "#research",
    keys: [/patent|paper|published|methodsx|elsevier/i, /hackathon|award|leetcode|prize/i],
    say: "And here are his **patents, paper and awards**.",
  },
  {
    id: "skills",
    label: "his skills",
    section: "#skills",
    keys: [/skills?\b|tech stack/i, /languages|frameworks/i],
    say: "These are his **skills**, grouped by what they are for.",
  },
  {
    id: "more",
    label: "more projects",
    section: "#more",
    keys: [/agentlatch|treadops|gurukul|bharatshot/i, /mcp server/i],
    say: "A few **more of his projects**, each with a link to its code.",
  },
  {
    id: "contact",
    label: "how to reach him",
    section: "#contact",
    keys: [/contact|hire|email|reach (him|arav)/i, /linkedin|résumé|resume/i],
    say: "This is **how to reach him**: email, his résumé, GitHub and LinkedIn.",
  },
]
const STOPS = [...PROJECT_STOPS, ...SECTION_STOPS]
const stopById = (id: string) => STOPS.find((s) => s.id === id)
/** The tour of the page, in the order the page is read: every drawing, then the sections after them. */
const TOUR = [...PROJECT_STOPS.map((s) => s.id), "experience", "research", "contact"]

/**
 * A lesson on a project, the way a teacher takes a class through a diagram on the board: what it is, then
 * each part in the order the work flows through them, in the drawing's own words (each part's note).
 */
type Beat = { part: string | null; text: string }
function lessonFor(stop: Stop): Beat[] {
  const p = projects.find((x) => x.id === stop.tab)
  if (!p) return [{ part: null, text: stop.say }]
  const byId = new Map(p.diagram.nodes.map((n) => [n.id, n]))
  const parts = flowOrder(p.diagram).flatMap((id) => {
    const n = byId.get(id)
    return n ? [{ part: id, text: `**${n.label}.** ${n.note}` }] : []
  })
  return [{ part: null, text: stop.say }, ...parts]
}

/** The place on the page an exchange is most about: its name in the question counts most, then in the answer. */
function stopFor(question: string, answer: string): Stop | null {
  let best: { stop: Stop; score: number; first: number } | null = null
  for (const stop of STOPS) {
    let score = 0
    let first = Infinity
    stop.keys.forEach((re, i) => {
      const weight = i === 0 ? 2 : 1
      if (re.test(question)) score += 2 * weight
      const m = re.exec(answer)
      if (m) {
        score += weight
        first = Math.min(first, m.index)
      }
    })
    if (score >= 2 && (!best || score > best.score || (score === best.score && first < best.first))) best = { stop, score, first }
  }
  return best?.stop ?? null
}

const SUGGESTIONS: { q: string; icon: string; line: Line; tour?: boolean }[] = [
  { q: "Give me a tour", icon: "sparkles", line: "streams", tour: true },
  { q: "How has Arav used Kafka?", icon: "apachekafka", line: "streams" },
  { q: "What AI agents has he built?", icon: "langgraph", line: "agents" },
  { q: "What did he ship at Bajaj Finserv Health?", icon: "springboot", line: "data" },
  { q: "What has he published and patented?", icon: "scroll", line: "research" },
]

const INTRO: Msg = {
  id: 0,
  role: "assistant",
  turn: true,
  content: "Hi, I'm **SAITAMA**, Arav's AI avatar. Ask me anything about his work, and I'll walk you to it on the page.",
}
const FAILED = "I couldn't reach my model just now. Please try again in a moment."

const STATUS: Record<Mood, string> = {
  hello: "Hi there",
  idle: "Ask me anything",
  listening: "Listening",
  recording: "Go ahead, I'm listening",
  thinking: "Thinking",
  talking: "Answering",
  confused: "That didn't work",
}

type Place = "above" | "left" | "right" | "dock"

export default function TourChat() {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([INTRO])
  const [input, setInput] = useState("")
  const [phase, setPhase] = useState<"idle" | "waiting" | "streaming">("idle")
  const [focused, setFocused] = useState(false)
  const [hello, setHello] = useState(false)
  const [confused, setConfused] = useState(false)
  const [mic, setMic] = useState<"off" | "live" | "writing">("off")
  const [voiceOn, setVoiceOn] = useState(false)
  const [voiceTalking, setVoiceTalking] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [support, setSupport] = useState({ listen: false, speak: false })
  /** the place the last answer was about, offered as "Show me" */
  const [offer, setOffer] = useState<Stop | null>(null)
  /** where it has taken the reader, and how far into the tour */
  const [shown, setShown] = useState<string | null>(null)
  const [tourAt, setTourAt] = useState(-1)
  const [place, setPlace] = useState<Place>("dock")
  /** the whole conversation, not just the last exchange */
  const [history, setHistory] = useState(false)
  /** a lesson on a project's drawing, under way: which part it is on */
  const lesson = useRef<{ stop: Stop; beats: Beat[]; i: number; timer: number; paused: boolean } | null>(null)
  const [teaching, setTeaching] = useState<{ id: string; i: number; total: number; paused: boolean } | null>(null)
  const busy = phase !== "idle"

  const mood: Mood =
    mic === "live"
      ? "recording"
      : mic === "writing" || phase === "waiting"
        ? "thinking"
        : phase === "streaming" || voiceTalking
          ? "talking"
          : confused
            ? "confused"
            : focused && input.trim()
              ? "listening"
              : hello
                ? "hello"
                : "idle"
  const status =
    note ??
    (mic === "writing"
      ? "Writing down what you said"
      : teaching && teaching.i < teaching.total && mood !== "thinking"
        ? teaching.paused
          ? "Paused"
          : teaching.i === 0
            ? "Explaining"
            : `Part ${teaching.i} of ${teaching.total - 1}`
        : STATUS[mood])

  const bubbleRef = useRef<HTMLDivElement>(null)
  const askRef = useRef<HTMLFormElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const speaker = useRef<Speaker | null>(null)
  const listener = useRef<Listener | null>(null)
  const voiceRef = useRef(voiceOn)
  const stick = useRef(true)
  const ids = useRef(1)
  const abort = useRef<AbortController | null>(null)
  const timers = useRef<{ note?: number; confused?: number; hello?: number }>({})
  const stream = useRef({ buffer: "", shown: 0, done: false, raf: 0, last: 0, carry: 0, syllAt: 0, id: 0 })
  voiceRef.current = voiceOn

  const flash = useCallback((text: string, ms = 2800) => {
    setNote(text)
    clearTimeout(timers.current.note)
    timers.current.note = window.setTimeout(() => setNote(null), ms)
  }, [])
  const puzzled = useCallback(() => {
    setConfused(true)
    clearTimeout(timers.current.confused)
    timers.current.confused = window.setTimeout(() => setConfused(false), 2600)
  }, [])
  const greet = useCallback(() => {
    setHello(true)
    tour.waveAt = performance.now()
    clearTimeout(timers.current.hello)
    timers.current.hello = window.setTimeout(() => setHello(false), 2600)
  }, [])
  const openChat = useCallback(() => {
    setOpen(true)
    greet()
  }, [greet])

  // ---- what the browser can do: listen, and speak ----
  useEffect(() => {
    setSupport({ listen: canListen(), speak: canSpeak() })
    speaker.current = createSpeaker({
      start: () => {
        setVoiceTalking(true)
        tour.speaking = true
      },
      end: () => {
        setVoiceTalking(false)
        tour.speaking = false
      },
      word: () => {
        tour.syll = 0.9
        tour.syllAt = performance.now()
      },
    })
    const t = timers.current
    return () => {
      speaker.current?.cancel()
      listener.current?.abort()
      cancelAnimationFrame(stream.current.raf)
      clearTimeout(t.note)
      clearTimeout(t.confused)
      clearTimeout(t.hello)
      tour.open = false
      tour.guide = null
    }
  }, [])

  // ---- the avatar is the chat: clicking it opens it, and it acts out what is happening ----
  useEffect(() => {
    window.addEventListener("avatar:chat", openChat)
    return () => window.removeEventListener("avatar:chat", openChat)
  }, [openChat])
  useEffect(() => {
    tour.open = open
    if (!open) {
      tour.guide = null
      tour.mood = "idle"
    }
    const root = document.documentElement
    if (open) root.dataset.chat = "open"
    else delete root.dataset.chat
  }, [open])
  useEffect(() => {
    tour.mood = mood
  }, [mood])

  // ---- hang the bubble over its head and the box at its feet, every frame, wherever it walks ----
  useEffect(() => {
    if (!open) return
    let raf = 0
    let last: Place = "dock"
    let lostAt = -1
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const b = bubbleRef.current
      const f = askRef.current
      if (!b || !f) return
      const W = document.documentElement.clientWidth || window.innerWidth
      const H = window.innerHeight
      const navB = (document.querySelector(".p-nav")?.getBoundingClientRect().bottom ?? 64) + 10
      const a = avatarAt
      const now = performance.now()
      // a moment off the window (a scroll it has not caught up with) does not send the bubble to the corner
      const seen = a.live && a.shown && a.top > navB - 60 && a.feet < H + 20
      if (seen) lostAt = -1
      else if (lostAt < 0) lostAt = now
      const usable = W >= 640 && (seen || (last !== "dock" && now - lostAt < 500))
      const fh = f.offsetHeight
      let want: Place = "dock"
      let width = Math.min(380, W - 24)
      let maxH = 0
      const roomAbove = a.top - 16 - navB
      const roomLeft = a.x - a.half - 18 - 12
      const roomRight = W - (a.x + a.half + 18) - 12
      if (usable) {
        if (roomAbove >= (last === "above" ? 170 : 200)) {
          want = "above"
          maxH = Math.min(roomAbove, 440)
        } else if (Math.max(roomLeft, roomRight) >= 280) {
          want = roomRight >= roomLeft ? "right" : "left"
          width = Math.min(380, Math.max(roomLeft, roomRight))
          maxH = Math.min(H - navB - fh - 40, 440)
        }
      }
      if (want === "dock") {
        width = W < 640 ? W - 16 : 380
        maxH = Math.min(H * (W < 640 ? 0.56 : 0.62), 460)
      }
      b.style.width = `${width}px`
      b.style.maxHeight = `${Math.max(160, maxH)}px`
      const bh = b.offsetHeight
      let bx: number, by: number, tail: number
      let fx: number, fy: number
      const headY = a.top + (a.feet - a.top) * 0.18
      if (want === "above") {
        bx = clamp(a.x - width / 2, 12, W - width - 12)
        by = a.top - 16 - bh
        tail = clamp(a.x - bx, 26, width - 26)
      } else if (want === "left" || want === "right") {
        bx = want === "right" ? a.x + a.half + 18 : a.x - a.half - 18 - width
        by = clamp(headY - 46, navB, H - bh - fh - 28)
        tail = clamp(headY - by, 24, bh - 24)
      } else {
        bx = W < 640 ? 8 : W - width - 16
        by = H - (W < 640 ? 8 : 16) - fh - 8 - bh
        tail = 0
      }
      if (want === "dock") {
        f.style.width = `${width}px`
        fx = bx
        fy = by + bh + 8
      } else {
        f.style.width = `${Math.min(340, W - 24)}px`
        const fw = f.offsetWidth
        fx = clamp(a.x - fw / 2, 12, W - fw - 12)
        fy = Math.min(a.feet + 12, H - fh - 12)
        // the box never sits on the bubble
        if (want !== "above" && fy < by + bh + 8 && fx < bx + width && fx + fw > bx) fy = Math.min(H - fh - 12, by + bh + 8)
      }
      b.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(by)}px, 0)`
      b.style.setProperty("--tail", `${Math.round(tail)}px`)
      f.style.transform = `translate3d(${Math.round(fx)}px, ${Math.round(fy)}px, 0)`
      if (want !== last) {
        last = want
        setPlace(want)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [open])

  // keep the newest line in view as it streams, unless the reader has scrolled up to reread
  useEffect(() => {
    const el = logRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages, open, offer, tourAt])

  // focus the box on open, but not on touch screens, where it would throw up the keyboard
  useEffect(() => {
    if (open && window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true })
  }, [open])

  /**
   * Type the reply out as it arrives: about 90 characters a second when the stream is close behind,
   * faster when it has run ahead, never pausing on a half-typed markdown mark. Every so often the letter
   * just typed opens the avatar's mouth: wide on a vowel, a little on a consonant.
   */
  const reveal = (id: number, then?: (text: string) => void) => {
    const s = stream.current
    cancelAnimationFrame(s.raf)
    s.last = performance.now()
    s.carry = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - s.last) / 1000)
      s.last = now
      const behind = s.buffer.length - s.shown
      if (behind > 0) {
        if (reduce) s.shown = s.buffer.length
        else {
          s.carry += Math.min(620, Math.max(90, behind * 1.8)) * dt
          const step = Math.floor(s.carry)
          s.carry -= step
          s.shown = Math.min(s.buffer.length, s.shown + step)
          while (s.shown < s.buffer.length && "*`".includes(s.buffer[s.shown - 1] ?? "")) s.shown++
        }
        if (!voiceRef.current && now - s.syllAt > 110) {
          const ch = s.buffer[s.shown - 1] ?? ""
          const openBy = /[aeiouy]/i.test(ch) ? 0.75 + Math.random() * 0.25 : /[a-z0-9]/i.test(ch) ? 0.35 : 0
          if (openBy) {
            tour.syll = openBy
            tour.syllAt = now
            s.syllAt = now
          }
        }
        const text = s.buffer.slice(0, s.shown)
        setMessages((m) => m.map((x) => (x.id === id ? { ...x, content: text } : x)))
      }
      if (s.done && s.shown >= s.buffer.length) {
        setMessages((m) => m.map((x) => (x.id === id ? { ...x, live: false } : x)))
        setPhase("idle")
        then?.(s.buffer)
        return
      }
      s.raf = requestAnimationFrame(tick)
    }
    s.raf = requestAnimationFrame(tick)
  }

  /** Say something it already knows (a stop on the tour, a part of a drawing), typed out like an answer. */
  const say = (text: string, then?: () => void) => {
    speaker.current?.cancel()
    const reply: Msg = { id: ids.current, role: "assistant", content: "", live: true, turn: true }
    ids.current += 1
    const s = stream.current
    // a line it was still typing (the reader went on) is finished at once
    const cut = { id: s.id, text: s.buffer }
    setMessages((m) => [...m.map((x) => (x.id === cut.id && x.live && x.role === "assistant" ? { ...x, content: cut.text, live: false } : x)), reply])
    stick.current = true
    s.buffer = text
    s.shown = 0
    s.done = true
    s.id = reply.id
    setPhase("streaming")
    if (voiceRef.current) speaker.current?.feed(text, true)
    reveal(reply.id, then)
  }

  // ---- a lesson: it lights each part of the drawing in turn, points at it, and explains it ----
  const teachPart = (part: string | null) => {
    tour.point = part ? `#work .iso-node[data-id="${part}"]` : null
    window.dispatchEvent(new CustomEvent("diagram:teach", { detail: part }))
  }
  const endLesson = () => {
    if (lesson.current) clearTimeout(lesson.current.timer)
    lesson.current = null
    teachPart(null)
    setTeaching(null)
  }
  const beat = (i: number) => {
    const l = lesson.current
    if (!l) return
    clearTimeout(l.timer)
    l.i = i
    if (i >= l.beats.length) {
      // the end of it: it stops pointing, and waits for the reader
      teachPart(null)
      setTeaching({ id: l.stop.id, i, total: l.beats.length, paused: false })
      return
    }
    const b = l.beats[i]
    teachPart(b.part)
    setTeaching({ id: l.stop.id, i, total: l.beats.length, paused: l.paused })
    say(b.text, () => {
      // time to read it (or for the voice to finish it), then the next part
      const words = b.text.split(/\s+/).length
      const wait = () => {
        if (lesson.current !== l || l.paused) return
        if (tour.speaking) l.timer = window.setTimeout(wait, 250)
        else l.timer = window.setTimeout(() => lesson.current === l && !l.paused && beat(i + 1), voiceRef.current ? 500 : clamp(words * 260, 1800, 6500))
      }
      wait()
    })
  }
  const togglePause = () => {
    const l = lesson.current
    if (!l) return
    l.paused = !l.paused
    clearTimeout(l.timer)
    if (l.paused) speaker.current?.cancel()
    setTeaching((t) => (t ? { ...t, paused: l.paused } : t))
    if (!l.paused && !busy) beat(l.i + 1)
  }

  /** Take the reader to a place on the page: open its tab, scroll it in, walk there, and explain it. */
  const pickedTab = useRef<string | null>(null)
  const show = (stop: Stop) => {
    endLesson()
    setOffer(null)
    setShown(stop.id)
    pickedTab.current = stop.tab ?? null
    if (stop.tab) (document.getElementById(`work-${stop.tab}`) as HTMLButtonElement | null)?.click()
    // the tab's drawing is drawn on the next frame
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = stop.tab ? document.querySelector("#work .iso-diagram svg") : document.querySelector(`${stop.section} h2`)
        if (!el) return
        // a drawing in the middle of the window; a heading a little above it, so it can stand beside it
        // with room over its head for the bubble
        const r = el.getBoundingClientRect()
        const top = stop.tab ? r.top + r.height / 2 - window.innerHeight / 2 : r.top - window.innerHeight * 0.48
        window.scrollTo({ top: Math.max(0, window.scrollY + top), behavior: reduce ? "auto" : "smooth" })
        tour.guide = stop.tab ? { sel: "#work .iso-diagram svg", kind: "diagram" } : { sel: `${stop.section} h2`, kind: "heading" }
        if (stop.tab) {
          lesson.current = { stop, beats: lessonFor(stop), i: 0, timer: 0, paused: false }
          beat(0)
        } else say(stop.say)
      }),
    )
  }
  const showRef = useRef(show)
  showRef.current = show

  // the reader picks another project while it is showing one: it follows, and explains that one instead
  useEffect(() => {
    const onPick = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!tour.open || tour.guide?.kind !== "diagram" || id === pickedTab.current) return
      const stop = stopById(id)
      if (!stop) return
      setTourAt((at) => (at >= 0 ? TOUR.indexOf(id) : at))
      showRef.current(stop)
    }
    window.addEventListener("work:pick", onPick)
    return () => window.removeEventListener("work:pick", onPick)
  }, [])

  const startTour = () => goTo(0)
  /** On to a stop of the tour (the next one, or the first section, skipping the rest of the drawings). */
  const goTo = (i: number) => {
    if (i >= TOUR.length) {
      endLesson()
      setTourAt(-1)
      say("That's the tour. Ask me anything else, or close me and I'll go back to my walk.")
      return
    }
    setTourAt(i)
    const stop = stopById(TOUR[i])
    if (stop) show(stop)
  }

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    speaker.current?.cancel()
    endLesson()
    setOffer(null)
    setTourAt(-1)
    const past = messages.filter((m) => !m.error).map(({ role, content }) => ({ role, content }))
    const reply: Msg = { id: ids.current + 1, role: "assistant", content: "", live: true }
    setMessages((m) => [...m, { id: ids.current, role: "user", content: question, turn: true }, reply])
    ids.current += 2
    setInput("")
    setPhase("waiting")
    stick.current = true

    const s = stream.current
    s.buffer = ""
    s.shown = 0
    s.done = false
    s.id = reply.id
    const ctrl = new AbortController()
    abort.current = ctrl
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...past, { role: "user", content: question }] }),
        signal: ctrl.signal,
      })
      if (!res.ok || !res.body) throw new Error(`Chat API failed with ${res.status}`)
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      // when it has finished, it offers to show what the answer was about
      reveal(reply.id, (answer) => {
        const stop = stopFor(question, answer)
        if (stop && stop.id !== shownRef.current) setOffer(stop)
      })
      for (;;) {
        const { value, done } = await reader.read()
        // stopped: a chunk that was already on its way must not start it answering again
        if (ctrl.signal.aborted) return
        if (done) break
        s.buffer += decoder.decode(value, { stream: true })
        if (s.buffer) setPhase("streaming")
        if (voiceRef.current) speaker.current?.feed(s.buffer)
      }
      s.buffer += decoder.decode()
      if (!s.buffer.trim()) throw new Error("Empty reply")
      if (voiceRef.current) speaker.current?.feed(s.buffer, true)
      s.done = true
    } catch (error) {
      if (ctrl.signal.aborted) return // stopped: stop() has already settled it
      console.error("SAITAMA could not answer:", error)
      cancelAnimationFrame(s.raf)
      setMessages((m) => m.map((x) => (x.id === reply.id ? { ...x, content: FAILED, live: false, error: true } : x)))
      setPhase("idle")
      puzzled()
    } finally {
      if (abort.current === ctrl) abort.current = null
    }
  }
  const sendRef = useRef(send)
  sendRef.current = send
  const shownRef = useRef(shown)
  shownRef.current = shown

  /** Stop the answer where it is: what has been typed stays. */
  const stop = () => {
    const s = stream.current
    abort.current?.abort()
    cancelAnimationFrame(s.raf)
    speaker.current?.cancel()
    const typed = s.buffer.slice(0, s.shown)
    setMessages((m) => m.map((x) => (x.id === s.id ? { ...x, content: typed, live: false, stopped: true } : x)))
    setPhase("idle")
  }

  const close = () => {
    endLesson()
    if (busy) stop()
    listener.current?.abort()
    speaker.current?.cancel()
    setOffer(null)
    setTourAt(-1)
    setShown(null)
    setOpen(false)
  }

  const restart = () => {
    endLesson()
    if (busy) stop()
    speaker.current?.cancel()
    setMessages([INTRO])
    setHistory(false)
    setOffer(null)
    setTourAt(-1)
    setShown(null)
    tour.guide = null
    greet()
  }

  // Escape closes it
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const toggleMic = () => {
    if (mic === "live") return listener.current?.stop()
    if (mic === "writing" || busy) return
    speaker.current?.cancel()
    listener.current ??= createListener({
      partial: (t) => setInput(t),
      final: (t) => {
        setInput("")
        sendRef.current(t)
      },
      live: (on) => setMic(on ? "live" : "off"),
      writing: (on) => setMic(on ? "writing" : "off"),
      error: (message) => {
        flash(message)
        puzzled()
      },
    })
    listener.current?.start()
  }

  const toggleVoice = () => {
    const on = !voiceOn
    setVoiceOn(on)
    if (on) speaker.current?.say("Okay. I'll read my answers out loud.")
    else speaker.current?.cancel()
    flash(on ? "Voice on" : "Voice off")
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(input)
  }
  const onScroll = () => {
    const el = logRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  // a speech bubble shows what is being said now: the last exchange, unless the reader asks for all of it
  let from = 0
  messages.forEach((m, i) => m.turn && (from = i))
  const said = history ? messages : messages.slice(from)
  const earlier = from > 0

  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }
  const thinking = mood === "thinking" || mood === "recording"
  // where the tour is, what comes next, and the first stop past the drawings
  const here = tourAt >= 0 ? stopById(TOUR[tourAt]) : null
  const next = tourAt >= 0 && tourAt + 1 < TOUR.length ? stopById(TOUR[tourAt + 1]) : null
  const firstSection = TOUR.findIndex((id) => !stopById(id)?.tab)

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            className="ac-launch"
            aria-label="Chat with SAITAMA, Arav's AI avatar"
            initial={enter}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={enter}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={openChat}
          >
            <span className="ac-launch-face" aria-hidden />
            <span className="ac-launch-text">
              <b>Ask SAITAMA</b>
              <small>Arav&apos;s AI avatar</small>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {open && (
        <>
          <section ref={bubbleRef} className={`tc-bubble is-${place} is-${mood}`} role="dialog" aria-label="SAITAMA, Arav's AI avatar">
            <motion.div
              className="tc-card"
              initial={enter}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              <header className="tc-head">
                {place === "dock" && <span className="ac-launch-face tc-face" aria-hidden />}
                <b>SAITAMA</b>
                <span className="tc-status" aria-live="polite">
                  {status}
                  {thinking && (
                    <i className="ac-dots" aria-hidden>
                      <b />
                      <b />
                      <b />
                    </i>
                  )}
                </span>
                {support.speak && (
                  <button
                    type="button"
                    className={`tc-icon ${voiceOn ? "is-on" : ""}`}
                    onClick={toggleVoice}
                    aria-pressed={voiceOn}
                    aria-label={voiceOn ? "Stop reading the answers aloud" : "Read the answers aloud"}
                    title={voiceOn ? "Voice on" : "Voice off"}
                  >
                    {voiceOn ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />}
                  </button>
                )}
                {teaching && teaching.i < teaching.total && (
                  <button
                    type="button"
                    className="tc-icon"
                    onClick={togglePause}
                    aria-label={teaching.paused ? "Carry on explaining" : "Pause the explanation"}
                    title={teaching.paused ? "Carry on" : "Pause"}
                  >
                    {teaching.paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
                  </button>
                )}
                {earlier && (
                  <button
                    type="button"
                    className={`tc-icon ${history ? "is-on" : ""}`}
                    onClick={() => setHistory(!history)}
                    aria-pressed={history}
                    aria-label={history ? "Show only the last answer" : "Show the whole conversation"}
                    title={history ? "Just the last answer" : "Whole conversation"}
                  >
                    <History size={15} aria-hidden />
                  </button>
                )}
                {messages.length > 1 && (
                  <button type="button" className="tc-icon" onClick={restart} aria-label="Start again" title="Start again">
                    <RotateCcw size={14} aria-hidden />
                  </button>
                )}
                <button type="button" className="tc-icon" onClick={close} aria-label="Close the chat" title="Close">
                  <X size={16} aria-hidden />
                </button>
              </header>

              <div ref={logRef} className="tc-log" role="log" aria-live="polite" aria-busy={busy} onScroll={onScroll}>
                {said.map((m) =>
                  m.role === "user" ? (
                    <p key={m.id} className="tc-you">
                      {m.content}
                    </p>
                  ) : (
                    <div key={m.id} className={`tc-says ${m.error ? "is-error" : ""}`}>
                      {m.live && !m.content ? (
                        <span className="ac-wait">
                          <i className="ac-dots" aria-hidden>
                            <b />
                            <b />
                            <b />
                          </i>
                          Thinking
                        </span>
                      ) : (
                        <div className="ac-md">
                          <ChatMarkdown text={m.content} streaming={m.live} tail={m.live ? <span className="ac-caret" aria-hidden /> : null} />
                          {m.stopped && <span className="ac-stopped">Stopped</span>}
                        </div>
                      )}
                    </div>
                  ),
                )}

                {messages.length === 1 && (
                  <div className="tc-chips">
                    {SUGGESTIONS.map((s) => (
                      <button key={s.q} type="button" className={`tc-chip ${s.tour ? "is-tour" : ""}`} data-line={s.line} onClick={() => (s.tour ? startTour() : send(s.q))}>
                        <svg className="tc-chip-badge" viewBox="-4 -4 32 32" aria-hidden>
                          <TechIcon name={s.icon} x={0} y={0} size={24} />
                        </svg>
                        {s.q}
                      </button>
                    ))}
                  </div>
                )}

                {!busy && offer && (
                  <button type="button" className="tc-go" onClick={() => show(offer)}>
                    Show me {offer.label}
                    <ArrowRight size={15} aria-hidden />
                  </button>
                )}
                {/* on the tour, the way on, even while it is still explaining: the next project, or past the drawings */}
                {here && (
                  <div className="tc-ways">
                    <button type="button" className="tc-go" onClick={() => goTo(tourAt + 1)}>
                      {next ? (next.tab && here.tab ? `Next project: ${next.label}` : `Next stop: ${next.label}`) : "Finish the tour"}
                      <ArrowRight size={15} aria-hidden />
                    </button>
                    {here.tab && next?.tab && firstSection >= 0 && (
                      <button type="button" className="tc-go is-quiet" onClick={() => goTo(firstSection)}>
                        Skip to {stopById(TOUR[firstSection])?.label}
                        <ArrowDown size={15} aria-hidden />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </section>

          <form ref={askRef} className={`tc-ask is-${place}`} onSubmit={onSubmit}>
            {support.listen && (
              <button
                type="button"
                className={`tc-mic is-${mic}`}
                onClick={toggleMic}
                disabled={busy || mic === "writing"}
                aria-pressed={mic === "live"}
                aria-label={mic === "live" ? "Stop listening" : "Ask out loud"}
                title={mic === "live" ? "Stop listening" : "Ask out loud"}
              >
                <Mic size={16} aria-hidden />
              </button>
            )}
            <input
              ref={inputRef}
              className="tc-input"
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                if (performance.now() - tour.nodAt > 450) tour.nodAt = performance.now()
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={mic === "live" ? "Listening…" : "Ask me…"}
              aria-label="Your question for SAITAMA"
              enterKeyHint="send"
            />
            {busy ? (
              <button type="button" className="tc-send is-stop" onClick={stop} aria-label="Stop the answer" title="Stop">
                <Square size={12} fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button type="submit" className="tc-send" disabled={!input.trim()} aria-label="Send">
                <ArrowUp size={16} strokeWidth={2.5} aria-hidden />
              </button>
            )}
          </form>
        </>
      )}
    </>
  )
}

function clamp(x: number, a: number, b: number) {
  return x < a ? a : x > b ? b : x
}
