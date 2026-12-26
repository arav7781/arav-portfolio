"use client"

import { memo, useId, type KeyboardEvent } from "react"
import { SnowOnPart, SnowRoundPart } from "@/components/snow/iso-snow"
import { season } from "@/content/site"
import { agentById, type AgentId } from "@/lib/crew/contract"
import { at, onTop, rounded, Slab, visible, type Pt, type Rect } from "../iso"
import { TechIcon } from "../tech-icon"
import { barred, drillOf, plural, type Run } from "./run"

// The crew at work, drawn the way the architectures on the page are: SAITAMA on a plate in the middle, the
// agents on chips round it, and light along the wires between them. My avatar itself stands on the plate
// (components/avatar/walker.ts). What a chip shows is what its agent is doing in the run: an agent at work warms
// up, takes its colour, and the snow on it melts. On the way in stands the gate that every one of them has to get past
// (lib/crew/gate.ts), and a chip wears a key for as long as its agent has a credential.

// the diagrams' own measures (iso-diagram.tsx): a column, a row, and a chip
const CX = 262
const CY = 196
const A = 212
const B = 110
const UP = 24 // the top of a chip
const PLATE: Rect = { x: CX, y: CY, a: A, b: 132 }

type Seat = Exclude<AgentId, "saitama" | "gate">
/** Where each of them sits, as column and row (the one behind SAITAMA is left empty), and what its pill says while it has nothing to do. */
const SEATS: { id: Seat; cell: [number, number]; about: string; via?: [number, number][] }[] = [
  { id: "agents", cell: [1, 0], about: "LLMs, RAG" }, // (its pill is at the far end, or SAITAMA would stand in front of it)
  { id: "backend", cell: [0, 1], about: "Java, Kafka" },
  { id: "data", cell: [2, 0], about: "SQL, Hadoop", via: [[1.5, 1], [1.5, 0]] },
  { id: "research", cell: [2, 1], about: "papers, vision" },
  { id: "checker", cell: [1, 2], about: "every figure" },
  { id: "career", cell: [2, 2], about: "jobs, awards", via: [[1.5, 1], [1.5, 2]] },
]
const YOU: [number, number] = [0, 2]
/** The gate, on the wire that comes in from the reader, where it crosses the way between the chips. */
const GATE: Rect = { x: 0.5 * CX + A / 2 - 29, y: 1.5 * CY + B / 2 - 24, a: 58, b: 54 }
/** A question for each specialist: pointing at it offers it, and a click asks it. */
export const ONE_FOR: Partial<Record<AgentId, string>> = {
  backend: "How has Arav used Kafka in production?",
  agents: "What AI agents has he built?",
  data: "What has he done with SQL and Hadoop?",
  research: "What has he published and patented?",
  career: "What did he ship at Bajaj Finserv Health?",
}

const mid = ([c, r]: [number, number]): Pt => [c * CX + A / 2, r * CY + B / 2]
const chip = ([c, r]: [number, number]): Rect => ({ x: c * CX, y: r * CY, a: A, b: B })
const wire = (cell: [number, number], via: [number, number][] = []) => {
  const path = [mid([1, 1]), ...via.map(mid), mid(cell)]
  return { d: rounded(path), lit: rounded(visible(path, PLATE, chip(cell))) }
}
const WIRES = Object.fromEntries([...SEATS.map((s) => [s.id, wire(s.cell, s.via)]), ["you", wire(YOU, [[0.5, 1], [0.5, 2]])]]) as Record<Seat | "you", { d: string; lit: string }>

// my avatar's place: its feet on the plate, and how tall it is
const FEET = at(PLATE.x + 98, PLATE.y + 40, UP)
const TALL = 322
const VIEW = { x: -462, y: FEET[1] - TALL - 16, w: 1126, h: 662 - (FEET[1] - TALL - 16) }

const GRID = 98
const grid: string[] = []
for (let i = -4; i <= 11; i++) {
  grid.push(`M${i * GRID} ${-4 * GRID}V${9 * GRID}`)
  if (i <= 9) grid.push(`M${-4 * GRID} ${i * GRID}H${11 * GRID}`)
}

type Look = { state: "idle" | "asked" | "busy" | "done" | "out" | "barred"; pill: string }
const DOING: Record<string, string> = { search: "searching", read: "reading", trace: "tracing" }

/** How an agent looks at this point of a run. */
function look(id: Seat, about: string, run: Run | null): Look {
  if (!run) return { state: "idle", pill: about }
  if (drillOf(run)) {
    const tried = run.spans.findLast((s) => s.kind === "drill" && s.agent === id)
    if (!tried) return { state: "idle", pill: about }
    if (tried.end === undefined) return { state: "busy", pill: "breaking in" }
    return tried.ok ? { state: "barred", pill: "turned away" } : { state: "done", pill: "got through" }
  }
  if (id === "checker") {
    const check = run.spans.findLast((s) => s.kind === "check")
    if (!check) return { state: "idle", pill: about }
    if (check.end === undefined) return { state: "busy", pill: "tracing" }
    return { state: "done", pill: run.checked ? `${run.checked.claims - run.checked.missing.length} traced` : "stopped" }
  }
  const work = run.spans.findLast((s) => s.kind === "work" && s.agent === id)
  if (!work) return run.steps?.some((s) => s.agent === id) ? { state: "asked", pill: "asked" } : { state: run.steps ? "out" : "idle", pill: about }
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
  /** ask a question, by a click on the agent it is one for */
  ask?: (question: string) => void
  /** see what the gate has ruled */
  audit: () => void
  hover: (agent: AgentId | null) => void
}

export const Floor = memo(function Floor({ run, id, live, ask, audit, hover }: Props) {
  const uid = useId().replace(/:/g, "")
  const boss = lead(run, live)
  const looks = Object.fromEntries(SEATS.map((s) => [s.id, look(s.id, s.about, run)])) as Record<Seat, Look>
  const [px, py] = FEET
  const leadKey = keyOf("saitama", run)
  const ruled = run?.log.at(-1)
  const atGate = run?.spans.some((s) => s.agent === "gate" && s.end === undefined)

  return (
    <div className="iso-diagram cf">
      <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="The crew">
        <defs>
          <radialGradient id={`${uid}-f`}>
            <stop offset="0.5" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${uid}-m`} maskContentUnits="objectBoundingBox">
            <rect width="1" height="1" fill={`url(#${uid}-f)`} />
          </mask>
          <filter id={`${uid}-g`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <g mask={`url(#${uid}-m)`}>
          <path className="iso-grid" transform={onTop(0, 0, 0)} d={grid.join("")} />
        </g>

        <g transform={onTop(0, 0, 0)}>
          {Object.entries(WIRES).map(([k, w]) => (
            <path key={k} className={`iso-wire ${k !== "you" && ["asked", "busy", "done"].includes(looks[k as Seat].state) ? "is-on" : ""}`} d={w.d} />
          ))}
          {live
            ? lights(run).map((l) => (
                <g key={`${id}-${l.key}`} className={`cf-light ${l.back ? "is-back" : ""}`} data-line={l.on === "you" ? "none" : agentById[l.on].line}>
                  <path className="iso-streak-glow" d={WIRES[l.on].lit} pathLength={100} filter={`url(#${uid}-g)`} />
                  <path className="iso-streak-core" d={WIRES[l.on].lit} pathLength={100} />
                </g>
              ))
            : null}
        </g>

        {/* in the order that they stand in front of each other */}
        {SEATS.slice(0, 3).map((s) => (
          <Agent key={s.id} {...s} look={looks[s.id]} worn={keyOf(s.id, run)} glow={`${uid}-g`} ask={ask} hover={hover} />
        ))}
        <g className={`iso-node cf-lead is-${boss.state}`} data-line="none">
          <SnowRoundPart x={PLATE.x} y={PLATE.y} z={0} a={PLATE.a} b={PLATE.b} seed={71} />
          <Slab className="iso-chip is-under" x={PLATE.x + 7} y={PLATE.y + 7} z={0} a={PLATE.a - 14} b={PLATE.b - 14} h={5} />
          <g className="iso-chip-glow" transform={onTop(PLATE.x, PLATE.y, UP)}>
            <rect width={PLATE.a} height={PLATE.b} rx={16} filter={`url(#${uid}-g)`} />
          </g>
          <Slab className="iso-chip" x={PLATE.x} y={PLATE.y} z={8} a={PLATE.a} b={PLATE.b} h={16} />
          <SnowOnPart x={PLATE.x} y={PLATE.y} z={UP} a={PLATE.a} b={PLATE.b} r={16} seed={71} />
          <g transform={onTop(PLATE.x + 18, PLATE.y + PLATE.b, UP)}>
            <text className="iso-node-name" y={-40} style={{ fontSize: 29, letterSpacing: "0.03em" }}>
              SAITAMA
            </text>
            <text className="iso-pill-text cf-plate-text" y={-15}>
              {boss.pill}
            </text>
          </g>
          {leadKey ? (
            <g transform={onTop(PLATE.x, PLATE.y, UP)}>
              <Key x={PLATE.a - 24} y={PLATE.b - 50} state={leadKey} />
            </g>
          ) : null}
          {/* where my avatar stands; its picture is there for browsers, and pages, that it is not drawn on */}
          <rect data-avatar="crew" x={px - TALL * 0.25} y={py - TALL} width={TALL * 0.5} height={TALL} fill="none" />
          <image className="cf-picture" href={season === "christmas" ? "/avatar-christmas.webp" : "/avatar-still.png"} x={px - TALL * 0.35} y={py - TALL} width={TALL * 0.7} height={TALL} preserveAspectRatio="xMidYMax meet" />
        </g>
        {SEATS.slice(3).map((s) => (
          <Agent key={s.id} {...s} look={looks[s.id]} worn={keyOf(s.id, run)} glow={`${uid}-g`} ask={ask} hover={hover} />
        ))}

        {/* the gate: a ring goes out from it at every ruling, red when it is a refusal */}
        <g
          className={`iso-node cf-gate ${atGate ? "is-busy" : run && barred(run) ? "is-shut" : ""}`}
          data-agent="gate"
          data-line="none"
          role="button"
          tabIndex={0}
          aria-label="Gate: checks every credential. See what it ruled"
          onClick={audit}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key !== "Enter" && e.key !== " ") return
            e.preventDefault()
            audit()
          }}
          onMouseEnter={() => hover("gate")}
          onMouseLeave={() => hover(null)}
          onFocus={() => hover("gate")}
          onBlur={() => hover(null)}
        >
          {live && ruled ? (
            <g key={`${id}-${ruled.n}`} className={`cf-ruled is-${ruled.ruling}`} transform={onTop(GATE.x, GATE.y, 0)}>
              <rect x={-4} y={-4} width={GATE.a + 8} height={GATE.b + 8} rx={16} />
            </g>
          ) : null}
          <g className="iso-node-lift">
            <Slab className="iso-chip" x={GATE.x} y={GATE.y} z={4} a={GATE.a} b={GATE.b} h={20} />
            <g transform={onTop(GATE.x, GATE.y, UP)}>
              <TechIcon name="shield" x={(GATE.a - 34) / 2} y={(GATE.b - 34) / 2} size={34} />
            </g>
          </g>
        </g>

        {/* the reader */}
        <g className="iso-node is-source" transform={onTop(YOU[0] * CX, YOU[1] * CY, 0)}>
          <rect className="iso-source" width={A} height={B} rx={16} />
          <TechIcon name="question" x={40} y={(B - 36) / 2} size={36} />
          <text className="iso-node-name" x={90} y={B / 2 + 10.5} style={{ fontSize: 30 }}>
            You
          </text>
        </g>
      </svg>
    </div>
  )
})

const Agent = memo(function Agent({ id, cell, look, worn, glow, ask, hover }: { id: Seat; cell: [number, number]; look: Look; worn: "live" | "gone" | null; glow: string; ask?: (q: string) => void; hover: (a: AgentId | null) => void }) {
  const { name, role, line, icon } = agentById[id]
  const { x, y } = chip(cell)
  const seed = cell[0] * 31 + cell[1] * 17 + 5
  const question = ONE_FOR[id]
  const askIt = question && ask ? () => ask(question) : undefined
  const does = askIt
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": `${name}: ${role}. Ask: ${question}`,
        onClick: askIt,
        onKeyDown: (e: KeyboardEvent) => {
          if (e.key !== "Enter" && e.key !== " ") return
          e.preventDefault()
          askIt()
        },
      }
    : { role: "img", "aria-label": `${name}: ${look.pill}` }
  return (
    <g
      className={`iso-node cf-agent is-${look.state} ${look.state === "busy" ? "is-held is-on" : ""}`}
      data-agent={id}
      data-line={line}
      {...does}
      onMouseEnter={() => hover(id)}
      onMouseLeave={() => hover(null)}
      onFocus={() => hover(id)}
      onBlur={() => hover(null)}
    >
      <SnowRoundPart x={x} y={y} z={0} a={A} b={B} seed={seed} />
      <Pill x={x} y={y} text={look.pill} far={id === "agents"} />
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
