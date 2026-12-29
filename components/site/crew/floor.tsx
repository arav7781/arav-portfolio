"use client"

import { memo, type KeyboardEvent, type ReactNode } from "react"
import { SnowOnPart, SnowRoundPart } from "@/components/snow/iso-snow"
import { season } from "@/content/site"
import { agentById, type AgentId } from "@/lib/crew/contract"
import { at, onTop, rounded, Slab, visible, type Pt, type Rect } from "../iso"
import { TechIcon } from "../tech-icon"
import { attemptOf, barred, plural, type Run } from "./run"

// The crew at work, drawn the way the architectures on the page are: SAITAMA on a plate in the middle, the
// agents on chips round it, and light along the wires between them. My avatar itself stands on the plate
// (components/avatar/walker.ts). What a chip shows is what its agent is doing in the run: an agent at work warms
// up, takes its colour, and the snow on it melts. On the way in stands the gate that every one of them has to get past
// (lib/crew/gate.ts), and a chip wears a key for as long as its agent has a credential.

const A = 212 // a chip, as the diagrams have it (iso-diagram.tsx)
const B = 110
const UP = 24 // the top of it

type Seat = Exclude<AgentId, "saitama" | "gate">
type Cell = [number, number]
/** What the pill of each says while it has nothing to do. */
const ABOUT: Record<Seat, string> = { agents: "LLMs, RAG", backend: "Java, Kafka", data: "SQL, Hadoop", research: "papers, vision", checker: "every figure", career: "jobs, awards" }
/** What a press on an agent does, now. */
export type Tap = {
  act: (agent: AgentId) => void
  /** … in words, for each that can be pressed */
  says: Partial<Record<AgentId, string>>
  /** those that have been picked */
  picked?: ReadonlySet<AgentId>
}

// my avatar's place: its feet on the plate, how large a unit of it is there, and how tall that makes it, with its hat or without
const SIZE = 81
const TALL = SIZE * (season === "christmas" ? 3.3 : 2.65)
const GRID = 98

/**
 * A floor: how far its columns and its rows are apart, and where everybody is on it, as column and row. SAITAMA is in the
 * middle, at 1, 1, and the place behind it is left empty. They are given in the order that they stand in front of each other.
 */
type Layout = { pitch: [number, number]; before: Seat[]; after: Seat[]; cells: Record<Seat | "you", Cell>; via: Partial<Record<Seat | "you", Cell[]>>; gate: Cell; foot: number; sides: [number, number] }
function lay({ pitch: [cx, cy], before, after, cells, via, gate, foot, sides }: Layout) {
  const mid = ([c, r]: Cell): Pt => [c * cx + A / 2, r * cy + B / 2]
  const chip = ([c, r]: Cell): Rect => ({ x: c * cx, y: r * cy, a: A, b: B })
  const plate: Rect = { x: cx, y: cy, a: A, b: 132 }
  const wire = (to: Cell, round: Cell[] = []) => {
    const path = [mid([1, 1]), ...round.map(mid), mid(to)]
    return { d: rounded(path), lit: rounded(visible(path, plate, chip(to))) }
  }
  const feet = at(plate.x + 98, plate.y + 40, UP)
  const top = feet[1] - TALL - 16
  const [gx, gy] = mid(gate)
  // (the lines go on past the drawing, and fade out in the page)
  const grid: string[] = []
  for (let i = -14; i <= 22; i++) grid.push(`M${i * GRID} ${-14 * GRID}V${22 * GRID}`, `M${-14 * GRID} ${i * GRID}H${22 * GRID}`)
  return {
    before,
    after,
    chips: Object.fromEntries([...before, ...after].map((id) => [id, chip(cells[id])])) as Record<Seat, Rect>,
    you: chip(cells.you),
    wires: Object.fromEntries((Object.keys(cells) as (Seat | "you")[]).map((id) => [id, wire(cells[id], via[id])])) as Record<Seat | "you", { d: string; lit: string }>,
    plate,
    /** The gate, on the wire that comes in from the reader, where it crosses the way between the chips. */
    gate: { x: gx - 29, y: gy - 24, a: 58, b: 54 } as Rect,
    feet,
    view: { x: sides[0], y: top, w: sides[1] - sides[0], h: foot - top },
    grid: grid.join(""),
  }
}
const FLOORS = {
  wide: lay({
    pitch: [262, 196],
    before: ["agents", "backend", "data"],
    after: ["research", "checker", "career"],
    cells: { agents: [1, 0], backend: [0, 1], data: [2, 0], research: [2, 1], checker: [1, 2], career: [2, 2], you: [0, 2] },
    via: { data: [[1.5, 1], [1.5, 0]], career: [[1.5, 1], [1.5, 2]], you: [[0.5, 1], [0.5, 2]] },
    gate: [0.5, 1.5],
    foot: 662,
    sides: [-462, 664],
  }),
  // for a phone held upright: as wide as two chips, and all that goes round goes through the gate
  tall: lay({
    pitch: [250, 236],
    before: ["agents", "backend"],
    after: ["data", "research", "checker", "career"],
    cells: { agents: [1, 0], backend: [0, 1], data: [2, 1], research: [1, 2], checker: [3, 2], career: [2, 3], you: [2, 2] },
    via: { checker: [[1.5, 1], [1.5, 1.5], [2.5, 1.5], [2.5, 2]], career: [[1.5, 1], [1.5, 2.5], [2, 2.5]], you: [[1.5, 1], [1.5, 2]] },
    gate: [1.5, 1.5],
    foot: 812,
    sides: [-316, 432],
  }),
}
type Form = keyof typeof FLOORS
/** Where the reader's words go, and SAITAMA's, over a wide floor: beside the reader's place and beside its face, in parts of the drawing. */
const WORDS = (() => {
  const { view, feet, you } = FLOORS.wide
  const part = ([x, y]: Pt) => ({ left: `${(((x - view.x) / view.w) * 100).toFixed(2)}%`, top: `${(((y - view.y) / view.h) * 100).toFixed(2)}%` })
  return { asks: part([at(you.x, you.y + B)[0] - 14, at(you.x + A, you.y + B)[1] + 22]), says: part([feet[0] + SIZE * 1.3, feet[1] - TALL + 6]) }
})()

type Look = { state: "idle" | "asked" | "busy" | "done" | "out" | "barred"; pill: string }
const DOING: Record<string, string> = { search: "searching", read: "reading", trace: "tracing" }

/** How an agent looks at this point of a run. */
function look(id: Seat, about: string, run: Run | null, picked?: boolean): Look {
  if (!run) return picked ? { state: "asked", pill: "your guess" } : { state: "idle", pill: about }
  const attempt = attemptOf(run)
  if (attempt) {
    if (attempt.agent !== id) return { state: "idle", pill: about }
    if (attempt.end === undefined) return { state: "busy", pill: "breaking in" }
    return attempt.ok ? { state: "barred", pill: "turned away" } : { state: "done", pill: "got through" }
  }
  if (id === "checker") {
    const check = run.spans.findLast((s) => s.kind === "check")
    if (!check) return { state: "idle", pill: about }
    if (check.end === undefined) return { state: "busy", pill: "tracing" }
    if (!run.checked) return { state: "done", pill: "stopped" }
    const { claims, missing } = run.checked
    return missing.length ? { state: "barred", pill: `${missing.length} not found` } : { state: "done", pill: `${claims} traced` }
  }
  const work = run.spans.findLast((s) => s.kind === "work" && s.agent === id)
  if (!work) {
    if (run.steps?.some((s) => s.agent === id)) return { state: "asked", pill: "asked" }
    return { state: run.steps ? "out" : "idle", pill: picked ? (run.steps ? "not sent" : "your guess") : about }
  }
  if (work.end === undefined) {
    const tool = run.spans.findLast((s) => s.parent === work.id && s.end === undefined)
    return { state: "busy", pill: tool ? (DOING[tool.label.split(" ")[0]] ?? "working") : "thinking" }
  }
  return { state: "done", pill: plural(run.read.filter((r) => r.agent === id).length, "record") }
}
/** … and SAITAMA: what it is at is written on its plate. */
function lead(run: Run | null, live: boolean): Look {
  const open = run?.spans.findLast((s) => s.agent === "saitama" && s.end === undefined)
  if (open) return { state: "busy", pill: open.kind === "plan" ? "planning" : open.kind === "drill" ? "breaking in" : "writing" }
  return { state: "idle", pill: live && run?.answer ? "answering" : live && run ? "waiting" : "plans, writes" }
}

/** The credential that an agent wears: a live one, one that has been taken back, or none in this run. */
function keyOf(id: AgentId, run: Run | null): "live" | "gone" | null {
  const all = run?.credentials.filter((c) => c.agent === id) ?? []
  return !all.length ? null : all.some((c) => c.gone === undefined) ? "live" : "gone"
}
/** … on the top of its chip. */
function Key({ x, y, state }: { x: number; y: number; state: "live" | "gone" }) {
  return (
    <g className={`cf-key is-${state}`} transform={`translate(${x} ${y})`}>
      <circle r={14} />
      <path d="M-1.6 1.6 6.6 -6.6M3.4 -3.4 6 -0.8M6.6 -6.6 8.4 -4.8" />
      <circle className="cf-key-bow" cx={-3.8} cy={3.8} r={3.4} />
    </g>
  )
}

/** The light that has run along the wires so far: out to an agent as it is asked, and back as it hands in what it found. */
function lights(run: Run | null) {
  if (!run) return []
  const out: { key: string; on: Seat | "you"; back?: boolean }[] = [{ key: "asked", on: "you", back: true }]
  for (const s of run.spans) {
    if ((s.kind !== "work" && s.kind !== "check" && s.kind !== "drill") || s.agent === "saitama" || s.agent === "gate") continue
    out.push({ key: `${s.id}-out`, on: s.agent })
    if (s.end !== undefined) out.push({ key: `${s.id}-back`, on: s.agent, back: true })
  }
  if (run.answer) out.push({ key: "answered", on: "you" })
  return out
}

/** Which snow lies on each (components/snow/iso-snow.tsx). */
const SEEDS: Record<Seat, number> = { agents: 36, backend: 22, data: 67, research: 84, checker: 70, career: 101 }

const PILL = 23 // the size of the type on a pill
/** On the floor in front of a chip, at its near end, or at its `far` one. */
function Pill({ x, y, text, far }: { x: number; y: number; text: string; far?: boolean }) {
  const w = text.length * PILL * 0.6 + 32
  return (
    <g transform={onTop(far ? x + A + 18 - w : x - 6, y + B + 9, 0)}>
      <rect className="iso-pill" width={w} height={40} rx={20} />
      <text className="iso-pill-text cf-pill-text" x={16} y={27.5}>
        {text}
      </text>
    </g>
  )
}

type Props = {
  run: Run | null
  /** which run it is, and whether it is the one under way (light runs along the wires for that one only) */
  id: number
  live: boolean
  form: Form
  /** the question of the run, at the reader's place, and what SAITAMA says to it, over its plate (on a wide floor) */
  asks?: string
  says?: ReactNode
  /** what a press on an agent does; without it they are only there to be seen */
  tap?: Tap
  /** see what the gate has ruled, by a press on that */
  audit: () => void
  hover: (agent: AgentId | null) => void
}

export const Floor = memo(function Floor({ run, id, live, form, asks, says, tap, audit, hover }: Props) {
  const uid = `cf-${form}` // (there is one floor on the page)
  const { before, after, chips, wires, plate, gate, you, feet, view, grid } = FLOORS[form]
  const boss = lead(run, live)
  const looks = Object.fromEntries([...before, ...after].map((s) => [s, look(s, ABOUT[s], run, tap?.picked?.has(s))])) as Record<Seat, Look>
  const [px, py] = feet
  const leadKey = keyOf("saitama", run)
  const ruled = run?.log.at(-1)
  const atGate = run?.spans.some((s) => s.agent === "gate" && s.end === undefined)
  // (on the wide floor the pill of Agents is at the far end, or SAITAMA would stand in front of it)
  const stand = (s: Seat) => <Agent key={s} id={s} at={chips[s]} far={s === "agents"} look={looks[s]} worn={keyOf(s, run)} glow={`${uid}-g`} says={tap?.says[s]} picked={tap?.picked?.has(s)} act={tap?.act} hover={hover} />
  const leadSays = tap?.says.saitama
  const gateSays = tap?.says.gate ?? "See what it ruled"

  return (
    <div className={`iso-diagram cf is-${form}`}>
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="The crew">
        <defs>
          <radialGradient id={`${uid}-f`}>
            <stop offset="0.3" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${uid}-m`} maskUnits="userSpaceOnUse" x={view.x - view.w * 0.32} y={view.y - view.h * 0.16} width={view.w * 1.64} height={view.h * 1.32}>
            <rect x={view.x - view.w * 0.32} y={view.y - view.h * 0.16} width={view.w * 1.64} height={view.h * 1.32} fill={`url(#${uid}-f)`} />
          </mask>
          <filter id={`${uid}-g`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <g mask={`url(#${uid}-m)`}>
          <path className="iso-grid" transform={onTop(0, 0, 0)} d={grid} />
        </g>

        <g transform={onTop(0, 0, 0)}>
          {Object.entries(wires).map(([k, w]) => (
            <path key={k} className={`iso-wire ${k !== "you" && ["asked", "busy", "done"].includes(looks[k as Seat].state) ? "is-on" : ""}`} d={w.d} />
          ))}
          {live
            ? lights(run).map((l) => (
                <g key={`${id}-${l.key}`} className={`cf-light ${l.back ? "is-back" : ""}`} data-line={l.on === "you" ? "none" : agentById[l.on].line}>
                  <path className="iso-streak-glow" d={wires[l.on].lit} pathLength={100} filter={`url(#${uid}-g)`} />
                  <path className="iso-streak-core" d={wires[l.on].lit} pathLength={100} />
                </g>
              ))
            : null}
        </g>

        {/* the reader, on the ground */}
        <g className="iso-node is-source" transform={onTop(you.x, you.y, 0)}>
          <rect className="iso-source" width={A} height={B} rx={16} />
          <TechIcon name="question" x={40} y={(B - 36) / 2} size={36} />
          <text className="iso-node-name" x={90} y={B / 2 + 10.5} style={{ fontSize: 30 }}>
            You
          </text>
        </g>

        {/* in the order that they stand in front of each other */}
        {before.map(stand)}
        <g className={`iso-node cf-lead is-${boss.state}`} data-agent="saitama" data-line="none" {...(leadSays ? pressed(() => tap!.act("saitama"), `SAITAMA. ${leadSays}`) : {})} {...pointed("saitama", hover)}>
          <SnowRoundPart x={plate.x} y={plate.y} z={0} a={plate.a} b={plate.b} seed={71} />
          <Slab className="iso-chip is-under" x={plate.x + 7} y={plate.y + 7} z={0} a={plate.a - 14} b={plate.b - 14} h={5} />
          <g className="iso-chip-glow" transform={onTop(plate.x, plate.y, UP)}>
            <rect width={plate.a} height={plate.b} rx={16} filter={`url(#${uid}-g)`} />
          </g>
          <Slab className="iso-chip" x={plate.x} y={plate.y} z={8} a={plate.a} b={plate.b} h={16} />
          <SnowOnPart x={plate.x} y={plate.y} z={UP} a={plate.a} b={plate.b} r={16} seed={71} />
          <g transform={onTop(plate.x + 18, plate.y + plate.b, UP)}>
            <text className="iso-node-name" y={-40} style={{ fontSize: 29, letterSpacing: "0.03em" }}>
              SAITAMA
            </text>
            <text className="iso-pill-text cf-plate-text" y={-15}>
              {boss.pill}
            </text>
          </g>
          {leadKey ? (
            <g transform={onTop(plate.x, plate.y, UP)}>
              <Key x={plate.a - 24} y={plate.b - 50} state={leadKey} />
            </g>
          ) : null}
          {/* where my avatar stands; its picture is there for browsers, and pages, that it is not drawn on */}
          <rect data-avatar="crew" x={px - SIZE * 1.3} y={py - TALL} width={SIZE * 2.6} height={TALL} fill="none" />
          <image className="cf-picture" href={`/mascot/still-${season ?? "plain"}.webp`} x={px - SIZE * 1.46} y={py - SIZE * 3.54} width={SIZE * 2.92} height={SIZE * 3.676} />
        </g>
        {after.map(stand)}

        {/* the gate: a ring goes out from it at every ruling, red when it is a refusal */}
        <g
          className={`iso-node cf-gate ${atGate ? "is-busy" : run && barred(run) ? "is-shut" : ""}`}
          data-agent="gate"
          data-line="none"
          {...pressed(() => (tap?.says.gate ? tap.act("gate") : audit()), `Gate: checks every credential. ${gateSays}`)}
          {...pointed("gate", hover)}
        >
          {live && ruled ? (
            <g key={`${id}-${ruled.n}`} className={`cf-ruled is-${ruled.ruling}`} transform={onTop(gate.x, gate.y, 0)}>
              <rect x={-4} y={-4} width={gate.a + 8} height={gate.b + 8} rx={16} />
            </g>
          ) : null}
          <g className="iso-node-lift">
            <Slab className="iso-chip" x={gate.x} y={gate.y} z={4} a={gate.a} b={gate.b} h={20} />
            <g transform={onTop(gate.x, gate.y, UP)}>
              <TechIcon name="shield" x={(gate.a - 34) / 2} y={(gate.b - 34) / 2} size={34} />
            </g>
          </g>
        </g>
      </svg>
      {form === "wide" && asks ? (
        <p key={`asks-${id}`} className="cf-words is-asks" style={WORDS.asks}>
          {asks}
        </p>
      ) : null}
      {form === "wide" && says ? (
        <div key={`says-${id}`} className="cf-words is-says" style={WORDS.says}>
          {says}
        </div>
      ) : null}
    </div>
  )
})

/** Something drawn that is there to be pressed, with a pointer or a key … */
const pressed = (act: () => void, name: string, picked?: boolean) => ({
  role: "button",
  tabIndex: 0,
  "aria-label": name,
  "aria-pressed": picked,
  onClick: act,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return
    e.preventDefault()
    act()
  },
})
/** … and that says when it is pointed at. */
const pointed = (id: AgentId, hover: Props["hover"]) => ({ onMouseEnter: () => hover(id), onMouseLeave: () => hover(null), onFocus: () => hover(id), onBlur: () => hover(null) })

type AgentProps = { id: Seat; at: Rect; far: boolean; look: Look; worn: "live" | "gone" | null; glow: string; says?: string; picked?: boolean; act?: Tap["act"]; hover: Props["hover"] }

const Agent = memo(function Agent({ id, at: { x, y }, far, look, worn, glow, says, picked, act, hover }: AgentProps) {
  const { name, role, line, icon } = agentById[id]
  const seed = SEEDS[id]
  return (
    <g
      className={`iso-node cf-agent is-${look.state} ${look.state === "busy" ? "is-held is-on" : ""}`}
      data-agent={id}
      data-line={line}
      {...(says && act ? pressed(() => act(id), `${name}: ${role}. ${says}`, picked) : { role: "img", "aria-label": `${name}: ${look.pill}` })}
      {...pointed(id, hover)}
    >
      <SnowRoundPart x={x} y={y} z={0} a={A} b={B} seed={seed} />
      <Pill x={x} y={y} text={look.pill} far={far} />
      <g className="iso-node-lift">
        <Slab className="iso-chip is-under" x={x + 7} y={y + 7} z={0} a={A - 14} b={B - 14} h={5} />
        <g className="iso-chip-glow" transform={onTop(x, y, UP)}>
          <rect width={A} height={B} rx={16} filter={`url(#${glow})`} />
        </g>
        <Slab className="iso-chip" x={x} y={y} z={8} a={A} b={B} h={16} />
        <SnowOnPart x={x} y={y} z={UP} a={A} b={B} r={16} seed={seed} />
        <g transform={onTop(x, y, UP)}>
          {/* a light runs round the edge of it while it works */}
          <rect className="cf-round" width={A} height={B} rx={16} pathLength={100} />
          <TechIcon name={icon} x={20} y={(B - 38) / 2} size={38} />
          <text className="iso-node-name" x={70} y={B / 2 + 10.5} style={{ fontSize: 29 }}>
            {name}
          </text>
          {worn ? <Key x={A - 24} y={24} state={worn} /> : null}
        </g>
      </g>
    </g>
  )
})
