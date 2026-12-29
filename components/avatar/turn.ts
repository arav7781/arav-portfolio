// Whose turn it is to talk. Silence alone does not tell: people stop to think in the middle of a sentence, and they stop
// for no longer than that when they are done. So what was said is looked at too, and SAITAMA waits a little after a
// sentence that is whole, and a good deal longer after "and what about the …".
//
// Nothing here touches the browser, or a clock: it is told what is heard, and when, and says what is to be done about it.

// ---------- words ----------

/** The words of it, plain, to compare them with others. */
export const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/([a-z])[-/]([a-z])/g, "$1 $2")
    .match(/[\p{L}\p{N}][\p{L}\p{N}'+#.]*/gu)
    ?.map((w) => w.replace(/[.']+$/, "")) ?? []

const set = (words: string) => new Set(words.split(" "))

/** No sentence ends with one of these: there is more to come. */
const HANGS = set(
  "a an the this these those my your his their our its of to in on at for from with without into onto by as about between over under than via " +
    "and or but nor because if when while whether although though since unless until so then also plus " +
    "is are was were am be been being do does did has have had can could will would shall should may might must " +
    "i he she we they who whose which what's he's i'm i'd i've who's very really quite more most some any every each no not " +
    "tell show give explain describe compare like",
)
/** … but for these: "what is he good at", "where is he from", "what can he do", "who is he", "tell me what his skills are". */
const ENDS_SO = [
  /\b(?:who|what|where|which|how)\b.* (?:(?:good|bad|best|skilled|look|looking) at|(?:work|works|worked|working|focus|focused|focusing) (?:on|in|for|with|at)|(?:interested|specialise|specialize|major|involved|live|living|experienced|intern|interned) in|(?:he|she|they|it|come|comes|came|graduate|graduated) from|(?:familiar|comfortable|experienced|start|begin|written|built|made|build) with|(?:know|care|passionate|project|projects|all) about|(?:he|she|it|look|looks|sound|sounds) like|(?:looking|known|used|good|it|that|this|made) for|(?:proud|made|capable) of)$/,
  /\b(?:what|how|who)\b.* (?:he|she|they|it|can|to|could|would) do$/,
  /^(?:(?:and|so|okay|but) )?(?:who|what|where|how) (?:is|are|was|were) (?:he|she|they|it|this|that|these|those)$/,
  /\b(?:tell|show|explain|know|see|wonder|wondering|understand)\b.* (?:who|what|where|how|which)\b.* (?:is|are|was|were|does|did|has|can)$/,
]
/** The sounds, and the words, that people think with. */
const THINKS = /(?:^|\s)(?:u+m+|u+h+|e+r+m*|h+m+|mm+|like|well|so|okay so|actually|basically|you know|i mean|let me (?:think|see)|let's see|how (?:do|should|can) i (?:say|put) (?:it|this|that)|one (?:sec|second|moment)|just a (?:sec|second|moment|minute)|hold on|wait)$/
const BEGINS_QUESTION = set("who what where when why how which whose is are was were does did do has have can could will would should may tell show give explain describe list compare name walk take")

export type Patience = {
  /** so long a silence says that it is over, in milliseconds */
  ms: number
  /** how it sounds: like a whole sentence, like part of one, like somebody who thinks, or none of these */
  sounds: "whole" | "cut" | "thinking" | "open"
}

/** How long to wait after this has been said. `slow` is how long this speaker has been seen to stop in the middle, if at all. */
export function patience(text: string, slow = 0): Patience {
  const words = wordsOf(text)
  const flat = words.join(" ")
  const last = words.at(-1) ?? ""
  const patient = (ms: number, sounds: Patience["sounds"], most = 2600) => ({ ms: Math.round(Math.min(most, Math.max(ms, slow ? Math.min(2200, slow * 1.15 + 120) * (sounds === "whole" ? 0.62 : 1) : 0))), sounds })
  if (!words.length) return patient(1150, "open")
  if (orderOf(text)) return { ms: 420, sounds: "whole" }
  if (ENDS_SO.some((so) => so.test(flat))) return patient(900, "open")
  if (THINKS.test(flat)) return patient(2300, "thinking")
  // (a comma or three dots at the end, as it was written down, is a voice that stayed up)
  if (/(?:,|-|–|…|\.\.\.)\s*$/.test(text)) return patient(1700, "cut")
  const asks = BEGINS_QUESTION.has(words[0]) || /\b(?:who|what|where|when|why|how|which)\b/.test(flat)
  if (HANGS.has(last)) return patient(1850, "cut")
  if (words.length === 1) return BEGINS_QUESTION.has(last) ? patient(1700, "cut") : patient(1050, "open")
  if (/\b(?:how about|what about|tell me about|in terms of|as well as|such as|kind of|sort of|the way|(?:tell|give) (?:me|us))$/.test(flat)) return patient(1850, "cut")
  if (asks && words.length >= 3) return patient(/\?\s*$/.test(text) ? 560 : 640, "whole")
  if (/[.?!]\s*$/.test(text) && words.length >= 4) return patient(700, "whole")
  return patient(words.length < 3 ? 1000 : 900, "open")
}
// ---------- orders ----------

/** What can be said to SAITAMA that is no question for its crew. */
export type Order = "stop" | "bye" | "again" | "show" | "tour" | "next" | "pause" | "on" | "back" | "thanks"
const ORDERS: [Order, RegExp][] = [
  ["bye", /^(?:(?:no|nope|nah|okay|ok|alright|great|cool|perfect|thanks|thank you|well)\s)*(?:(?:good ?bye|bye|bye bye|see (?:you|ya)(?: later| soon)?|talk to you later|have a (?:good|nice|great) (?:day|one|evening))|(?:that is|that's|that'll be|that will be) (?:all|it|everything)(?: for (?:now|today))?|(?:end|stop|finish) (?:the |this )?(?:call|conversation|chat)|hang up|(?:i'm|i am|we're|we are) (?:done|finished)|nothing(?: else| more)?|no more questions|good night)(?:\s(?:thanks|thank you|bye|for now|then|saitama))*$/],
  ["tour", /^(?:(?:yes|okay|ok|please|can you|could you|just)\s)*(?:(?:show|take|walk|guide) me (?:a?round|through)(?: (?:the|this|your|his) (?:page|site|website|portfolio|place|work))?|(?:give me|start|take|do) (?:a|the) (?:tour|guided tour)(?: of (?:the|this|your|his) (?:page|site|website|portfolio))?|(?:the )?tour)(?:\splease)?$/],
  ["show", /^(?:(?:yes|yeah|yep|sure|okay|ok|please|can you|could you|and|then|now)\s)*(?:show (?:me|it|that|this|me (?:it|that|this|there|where|where it is|on the page|the (?:page|drawing|diagram|architecture|section)))(?: to me| on the page)?|take me (?:there|to it)|where is (?:it|that)(?: on the page)?|let me see(?: (?:it|that))?|i (?:want|would like|'d like) to see (?:it|that)|go there)(?:\s(?:please|then|now))*$/],
  ["again", /^(?:(?:sorry|okay|ok|please|can you|could you|wait)\s)*(?:(?:say|repeat|explain|read) (?:that|it|this)(?: (?:again|once more|one more time|please))*|repeat(?: again)?|say again|(?:come |once |one (?:more )?time |and )?again|once more|one more time|what did you (?:just )?say|what was that|pardon(?: me)?|come again|i (?:didn't|did not) (?:catch|get|hear|understand) (?:that|it|you))(?:\splease)?$/],
  ["back", /^(?:(?:okay|ok|please|let's|can you|could you|now)\s)*(?:(?:go|take me|bring me|get) back(?: (?:to the (?:lab|top|start|crew|agents)|there|please))*|back(?: to the (?:lab|top|crew|agents))?|(?:stop|end|finish|leave|quit|close|cancel) (?:the|this) (?:tour|guide|explanation|lesson))(?:\s(?:please|now))*$/],
  ["next", /^(?:(?:okay|ok|please|alright|and|the|let's|can you|could you|go to the|move on to the)\s)*(?:next(?: (?:one|project|stop|part|please|thing))*|skip(?: (?:it|this|that|ahead|this one|this part))?|move on)(?:\s(?:please|now))*$/],
  ["on", /^(?:(?:okay|ok|please|yes|yeah|sure|alright|sorry|no|you can|just)\s)*(?:go on|go ahead|carry on|continue|resume|keep (?:going|talking)|un ?pause|proceed|i'm listening)(?:\s(?:please|then|now))*$/],
  ["pause", /^(?:(?:okay|ok|please|just|can you|could you)\s)*(?:pause(?: (?:it|that|there|here))?|wait(?: (?:a|one|just a) (?:sec|second|moment|minute|bit))?|wait wait|hold on(?: (?:a|one) (?:sec|second|moment|minute))?|hang on|(?:one|just a|just one|give me a) (?:sec|second|moment|minute))(?:\s(?:please|there))*$/],
  ["stop", /^(?:(?:okay|ok|please|no|hey|alright|just|can you|could you|yes)\s)*(?:stop(?: (?:it|that|talking|there|now|please|stop))*|(?:be )?quiet|shut up|silence|enough|that's enough|that is enough|cancel(?: (?:that|it))?|never ?mind|forget (?:it|that|about it)|shush|shh+)(?:\s(?:please|now|thanks|thank you))*$/],
  ["thanks", /^(?:(?:okay|ok|oh|great|good|cool|nice|perfect|awesome|wow|alright|yeah|yes|amazing|wonderful|excellent)\s)*(?:thanks|thank you|thank you (?:so|very) much|thanks a lot|many thanks|cheers|much appreciated)(?:\s(?:saitama|again|a lot|so much|very much|for that|for the (?:help|answer)))*$/],
]
const CALLED = /^(?:(?:hey|hi|okay|ok|yo)\s)?(?:sai ?tama|saytama|sitama)\s(?=\S)/

/** What this orders, when it is nothing but an order. */
export function orderOf(text: string): Order | null {
  const flat = wordsOf(text).join(" ").replace(CALLED, "").replace(/\bshow me show me\b/, "show me")
  if (!flat || flat.length > 70) return null
  return ORDERS.find(([, says]) => says.test(flat))?.[0] ?? null
}

const NODS = set("yeah yes yep yup yah ya ok okay right sure cool nice wow great good interesting hmm hm mm mhm mmhm uh huh um ah aha oh ooh alright true exactly perfect awesome amazing i see got it gotcha makes sense fine wonderful impressive huh totally indeed absolutely of course really")
/** Said while the other one talks, this means "I am listening", and not "let me talk". */
export function isNod(text: string): boolean {
  const words = wordsOf(text)
  return words.length > 0 && words.length <= 5 && words.every((w) => NODS.has(w))
}

/**
 * What was heard, without what SAITAMA was saying at the time: the microphone hears that too, when it is loud. Three words
 * in a row that are its own are taken for that.
 */
export function without(heard: string, said: string): string {
  const bare = (w: string) => w.replace(/'/g, "")
  const own = wordsOf(said).map(bare)
  const all = heard.trim().split(/\s+/).filter(Boolean)
  const plain = all.map((w) => bare(wordsOf(w).join(" ")))
  const drop = new Set<number>()
  for (let i = 0; i < all.length; i++) {
    let best = 0
    for (let j = 0; j < own.length; j++) {
      let n = 0
      while (i + n < all.length && j + n < own.length && plain[i + n] === own[j + n]) n++
      best = Math.max(best, n)
    }
    if (best >= 3 || (best && best === all.length)) for (let k = 0; k < best; k++) drop.add(i + k)
  }
  const left = all.filter((_, i) => !drop.has(i))
  // (a word or two that are left over of a long stretch of its own were misheard, that is all)
  return drop.size >= 3 && left.length <= Math.max(1, drop.size / 4) ? "" : left.join(" ")
}

const KEEPS_CAPITAL = /^(?:I\b|I'|[A-Z]{2}|\w+[A-Z])/
/** What was written down a stretch at a time, as one sentence: a full stop in the middle was only a pause. */
export function join(parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .reduce((a, b) => {
      if (!a) return b
      if (/\?$/.test(a)) return `${a} ${b}`
      const first = b.split(/\s/)[0]
      const lower = !KEEPS_CAPITAL.test(first) && (HANGS.has(first.toLowerCase()) || BEGINS_QUESTION.has(first.toLowerCase())) ? b[0].toLowerCase() + b.slice(1) : b
      return `${a.replace(/[.,…]+$/, "")} ${lower}`
    }, "")
}

// ---------- turns ----------

/**
 * After so much silence a stretch of talk is written down, in case it was all, in milliseconds: a little later when there
 * are no captions to go by, and so long before the end when they sound as if there was more to come. (To write it down
 * takes a part of what all visitors share.)
 */
const CUT = 300
const CUT_BLIND = 400
const AHEAD = 550
/** … and after so much talk without any, because it cannot be written down in one piece for ever. */
const LONG = 24_000
/** Shorter than this, a sound is no word. (It takes a moment to tell that it is a voice, and longer over SAITAMA's own: that is counted in.) */
const BLIP = 210
const TELLS = 80
const TELLS_OWN = 140
/** Whoever talks for so long while SAITAMA does wants to be heard; until then it only lowers its voice. */
const INSISTS = 620
/** For so long the words are waited for when the silence has been long enough: with and without a guess at them. */
const WRITES = 1600
const WRITES_BLIND = 6000
/** When nobody can write them down, the captions have to do. Those come a while after the voice, and change until they are right. */
const LAGS = 1300
const SETTLES = 450

/** What SAITAMA is doing: nothing, so the visitor may talk; it has a question, and works on it; it talks. */
export type Mine = "open" | "thinking" | "talking"
type Part = {
  n: number
  from: number
  to: number
  /** for how long there was a voice in it */
  voiced: number
  /** what the captions make of it, and what it is, once that has been written down (null: that could not be told) */
  live: string
  text?: string | null
  /** what it is could just as well have been a cough */
  doubt?: boolean
  cut: boolean
  /** what SAITAMA was saying at the time */
  said: string
}
export type Turned = {
  text: string
  /** they went on with what they had begun: this is in place of the last one */
  instead: boolean
  /** how long the silence was when it was taken for the end, in milliseconds, and how it had sounded */
  waited: number
  sounds: Patience["sounds"]
}

type Does = {
  /** Write down what was heard from here to there. `written` is to be called with the words, or null if there are none to be had. */
  write(n: number, from: number, to: number): void
  /** They seem to be done, though the last words are still being written down; or, false, they go on after all. */
  taken(yes: boolean): void
  /** They are done, and this is what they said, … */
  turn(turned: Turned): void
  /** … or nothing that could be made out. */
  lost(): void
  /** Lower the voice, or raise it again; and stop in the middle of a word, or go on from there. */
  duck(on: boolean): void
  hold(on: boolean): void
  /** What sounded like somebody was SAITAMA's own voice. */
  own(): void
}

export function createTurns(does: Does) {
  let mine: Mine = "open"
  let said = "" // what SAITAMA is saying
  let now = 0
  let voice = false
  let silent = 0 // since when
  let parts: Part[] = []
  let count = 0
  let taken: { waited: number; sounds: Patience["sounds"] } | null = null
  let ducked = false
  let held = false
  let before = "" // the turn that SAITAMA is working on
  let instead = false
  const pauses: number[] = [] // how long this speaker stops in the middle
  let changed = 0 // when the captions last had something new to say
  let captioned = false // … and whether they ever had
  let waits: (() => void) | null = null

  const slow = () => Math.max(0, ...pauses.slice(-4))
  const textOf = (p: Part) => {
    const heard = (p.text ?? p.live).trim()
    return p.said ? without(heard, p.said) : heard
  }
  /** A cough, as far as anybody can tell: a speech model writes one down as "Thank you.", or as a letter, and the captions as nothing. */
  const cough = (p: Part) => !!p.text && !!p.doubt && !p.live
  const thanks = (p: Part) => orderOf(textOf(p)) === "thanks"
  // (among other words it is left out, unless a question may end in it: "does he know … R")
  const fresh = () => join(parts.filter((p, i) => parts.length === 1 || !cough(p) || (i && !thanks(p))).map(textOf))
  const words = () => (instead ? join([before, fresh()]) : fresh())
  /** There was nothing but that. (When it is silent, and there are no captions, they may well have thanked it: call.ts knows what for.) */
  const coughed = () => parts.some(cough) && parts.every((p) => !textOf(p) || cough(p)) && (mine !== "open" || captioned || parts.length > 1 || !thanks(parts[0]))
  const duck = (on: boolean) => ducked !== on && does.duck((ducked = on))
  const hold = (on: boolean) => held !== on && does.hold((held = on))
  const take = (to: typeof taken) => {
    if (!!taken !== !!to) does.taken(!!to)
    taken = to
  }

  /** Nothing came of what was heard: everything is as it was. */
  const clear = () => {
    parts = []
    instead = false
    take(null)
    duck(false)
    hold(false)
    const then = waits
    waits = null
    then?.()
  }
  const over = (at: NonNullable<typeof taken>) => {
    // (an order is no part of the question before it)
    const last = fresh()
    const alone = !instead || !!orderOf(last)
    const turned = { text: alone ? last : words(), instead: !alone, ...at }
    parts = []
    instead = false
    taken = waits = null
    ducked = held = false
    before = turned.text
    does.turn(turned)
  }

  const look = () => {
    if (!parts.length || voice) return
    const silence = now - silent
    const last = parts.at(-1)!
    const guessed = fresh()
    const wait = () => patience(orderOf(fresh()) ? fresh() : words(), slow())
    if (!last.cut && silence >= (last.live ? Math.max(CUT, wait().ms - AHEAD) : CUT_BLIND)) {
      last.cut = true
      last.to = silent
      if (last.voiced < BLIP && !last.live) {
        // a cough, or a cup that was put down
        parts.pop()
        if (!parts.length) return clear()
      } else if (last.live && (orderOf(guessed) || (mine !== "open" && isNod(guessed)))) last.text = last.live // (that is plain enough)
      else does.write(last.n, last.from, last.to)
    }
    // (it was short: that is no reason to go on in a whisper until the words are there)
    if (silence >= CUT && !held) duck(false)
    const missing = parts.some((p) => p.text === undefined)
    const nothing = !missing && coughed()
    const text = nothing ? "" : fresh()
    if (parts.some((p) => p.text === null) && !orderOf(text) && (now - changed < SETTLES || silence < (text ? LAGS / 2 : LAGS))) return
    if (!missing && !text) {
      // it was nothing, or its own voice
      if (!nothing && parts.some((p) => p.said && (p.text ?? p.live).trim())) does.own()
      const lost = mine === "open" && parts.some((p) => p.voiced > 900 && !p.said)
      clear()
      if (lost) does.lost()
      return
    }
    // (while it talks, or works, a nod takes nothing away from it)
    if (!missing && mine !== "open" && isNod(text)) return clear()
    const { ms, sounds } = wait()
    if (silence < ms) return
    if (missing) {
      const guess = parts.every((p) => p.text !== undefined || textOf(p))
      // an order is as good as a guess
      if (guess && orderOf(text)) return over({ waited: Math.round(silence), sounds })
      if (guess && mine === "open") take(taken ?? { waited: Math.round(silence), sounds })
      if (silence < ms + (guess ? WRITES : WRITES_BLIND)) return
      if (!text) {
        clear()
        return does.lost()
      }
      if (mine !== "open" && isNod(text)) return clear()
    }
    over(taken ?? { waited: Math.round(silence), sounds })
  }
  const begin = (at: number) => {
    const since = voice ? 0 : mine === "talking" ? TELLS_OWN : TELLS
    const part: Part = { n: ++count, from: at - since, to: at, voiced: since, live: "", cut: false, said: mine === "talking" ? said : "" }
    parts.push(part)
    return part
  }

  return {
    /** What is heard at this moment: somebody's voice (`on`), and not only the breath between two words (`loud`). To be called all the time. */
    hear(on: boolean, loud: boolean, at: number) {
      const step = Math.min(100, at - now)
      now = at
      if (on) {
        let part = parts.at(-1)
        if (!voice) {
          // they go on after a pause that was not the end: that is how this speaker talks
          const pause = at - silent
          if (pause > CUT && (part || (mine === "thinking" && before && pause < 3500))) pauses.push(pause)
          if (!part && mine === "thinking" && before) instead = true
          if (!part || part.cut) part = begin(at)
          take(null)
        } else if (part && at - part.from > LONG) {
          part.cut = true
          does.write(part.n, part.from, at)
          part = begin(at)
        }
        if (part) {
          if (loud) part.to = at
          if (loud) part.voiced += step
          if (mine === "talking") {
            part.said ||= said
            duck(true)
            if (part.voiced > INSISTS) hold(true)
          }
        }
        if (loud) silent = at
      }
      voice = on
      look()
    },
    /** The words as they are being said, as far as they can be told, of the stretch that is heard now. */
    live(text: string) {
      const part = parts.at(-1)
      if (!part || typeof part.text === "string") return
      if (part.live !== text) changed = now
      if (text) captioned = true
      part.live = text
      const heard = textOf(part)
      // (two words of their own are enough to know that they want to talk, and one is, when it is an order)
      if (mine === "talking" && heard && !isNod(heard) && (wordsOf(heard).length > 1 || orderOf(heard))) hold(true)
    },
    /** A stretch has been written down; null: it could not be. `doubt`: it could just as well have been a cough. */
    written(n: number, text: string | null, doubt = false) {
      const part = parts.find((p) => p.n === n)
      if (!part) return
      // (nothing was said, it says: but not against a whole string of words)
      part.text = text || text === null ? text : wordsOf(part.live).length > 2 ? part.live : ""
      part.doubt = doubt
      look()
    },
    /** What SAITAMA does from now on, and what it says while it talks. */
    mine(to: Mine, text = "") {
      mine = to
      said = to === "talking" ? text : ""
      if (to === "talking") before = "" // (what they say from now on is something new)
      if (to !== "talking") ducked = held = false
    },
    /** SAITAMA has something to say: `then` is called when nobody else is talking, or not at all if they have said something. */
    free(then: () => void) {
      if (!parts.length) then()
      else waits = then
    },
    /** What they have said so far in this turn. */
    get heard() {
      return words()
    },
    /** They are talking, or it is not yet known whether that was all. */
    get talks() {
      return parts.length > 0
    },
    /** How far the silence is on its way to be the end, 0 to 1, and how it sounds; null while they talk, or nobody has. */
    get left(): (Patience & { part: number }) | null {
      if (!parts.length || voice) return null
      const p = patience(words(), slow())
      return { ...p, part: taken ? 1 : Math.min(1, (now - silent) / p.ms) }
    },
    /** Begin again: what was heard so far is forgotten. */
    reset() {
      parts = []
      instead = voice = ducked = held = false
      taken = waits = null
      before = ""
    },
  }
}
export type Turns = ReturnType<typeof createTurns>
