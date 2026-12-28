// Is somebody talking? That is told from the sound alone, a block of some 20 ms at a time, here in the reader's browser:
// there is no model in it, and nothing to load. A voice is louder than the room, it hums (what the vocal cords make comes
// back every few milliseconds, which a key that is pressed or a door does not do), and it is never the same for long,
// which a fan is.

/** What is looked at, in samples a second: all that is needed of a voice for this is under 4 kHz. */
const RATE = 8000
/** The pitch of a voice, in Hz. */
const LOW = 75
const HIGH = 400
/** How much louder than the room a voice has to be, in dB, and how loud at the least. */
const OVER = 9
const LEAST = -52
/** … and, while SAITAMA's own voice comes out of the loudspeaker, how much louder than what is left of that. */
const OVER_OWN = 8
/** That long after it began to talk nothing is made of what comes in, in blocks: the echo canceller has to find its feet. */
const SETTLES = 14
/** A voice begins with so many blocks that hum (more of them over SAITAMA's own), and ends with so many that are nothing. */
const BEGINS = 4
const BEGINS_OWN = 7
const ENDS = 9
/** What does not hum, an s at the end of a word, belongs to the voice for so many blocks. */
const HISS = 11
/** That many blocks are looked back on, and what has moved by fewer dB than this in all of them is no voice. */
const LOOKS = 45
const STEADY = 8
/** The room is listened to for so many blocks before anything is taken for a voice. */
const FIRST = 12

export type Heard = {
  /** somebody is talking … */
  voice: boolean
  /** … and in this very block (a voice goes on through the breath between two words) */
  now: boolean
  /** how loud it is, from 0 to 1 */
  loud: number
}

export function createVad() {
  let room = -60 // how loud it is when nobody talks, in dB
  let echo = -90 // … and how loud SAITAMA's own voice comes back in, at its loudest
  let peak = -90 // how loud it got since a voice began
  let since = SETTLES // blocks since that began
  let settling = false
  let hum = 0 // evidence for a voice
  let hiss = HISS
  let gone = ENDS
  let voice = false
  let blocks = 0
  let was = 0
  let kept = 0 // the filter's memory
  let before = new Float32Array(0)
  const levels: number[] = [] // how loud the last blocks were

  return {
    /** The next block of sound. `own`: SAITAMA is talking, out of the loudspeaker. */
    hear(block: Float32Array, rate: number, own: boolean): Heard {
      // a coarser copy of it, without the rumble
      const step = Math.max(1, Math.floor(rate / RATE))
      const n = Math.floor(block.length / step)
      const now = new Float32Array(n)
      let power = 0
      for (let i = 0; i < n; i++) {
        let sum = 0
        for (let k = 0; k < step; k++) sum += block[i * step + k]
        const x = sum / step
        kept = x - was + 0.93 * kept
        was = x
        now[i] = kept
        power += kept * kept
      }
      const db = 10 * Math.log10(power / n + 1e-10)
      const tones = pitched(before, now, rate / step)
      before = now
      levels.push(db)
      if (levels.length > LOOKS) levels.shift()

      // the room is as loud as it gets when it is quiet; it is followed down at once, and up slowly
      if (++blocks <= FIRST) room = Math.min(blocks === 1 ? 0 : room, db)
      else if (db < room) room += (db - room) * 0.25
      else if (!voice) room += Math.min(0.12, (db - room) * 0.01)
      // … unless it has been the same all the while: then it is a fan, however much it hums
      const steady = levels.length === LOOKS && Math.max(...levels) - Math.min(...levels) < STEADY
      if (steady && !own) room = Math.max(room, levels.reduce((a, b) => a + b, 0) / LOOKS)
      room = Math.min(-32, Math.max(-78, room))

      // when somebody is talking just as it begins, what comes in is them, and says nothing about its own voice
      since = own ? since + 1 : -1
      if (since === 0) settling = !voice
      if (since === SETTLES || !own) settling = false
      const over = Math.max(LEAST, room + OVER, own ? echo + OVER_OWN : -99)
      const loud = db > over && blocks > FIRST && !settling
      const strong = loud && tones > 0.5
      hiss = strong ? 0 : hiss + 1
      // what comes back of SAITAMA's voice is what comes in while it talks, short of somebody talking over it
      if (own && (settling || !loud)) echo += (db - echo) * (db > echo ? 0.5 : 0.003)

      const begins = own ? BEGINS_OWN : BEGINS
      hum = Math.max(0, Math.min(begins + 2, hum + (strong ? 1 : loud ? 0.2 : -0.7)))
      gone = loud && hiss < HISS ? 0 : gone + 1
      peak = voice || loud ? Math.max(peak, db) : -90
      if (!voice && hum >= begins) voice = true
      else if (voice && (gone >= ENDS || (steady && !own))) {
        voice = false
        hum = 0
      }
      return { voice, now: voice && gone === 0, loud: Math.max(0, Math.min(1, (db + 56) / 44)) ** 1.6 }
    },
    /** What was taken for a voice just now was SAITAMA's own: so loud does it come back in, then. */
    mine(level: number) {
      echo = Math.max(echo, Math.min(-20, level))
    },
    /** How loud the voice got that is heard now, for `mine`. */
    get peak() {
      return peak
    },
  }
}

/**
 * How much it hums, from 0 to 1: how like itself the sound is one turn of the vocal cords later. It has to have been less
 * like itself in between, or it is only a rumble, which changes too slowly to tell.
 */
function pitched(a: Float32Array, b: Float32Array, rate: number): number {
  const all = new Float32Array(a.length + b.length)
  all.set(a)
  all.set(b, a.length)
  const from = Math.floor(rate / HIGH)
  const to = Math.min(Math.ceil(rate / LOW), all.length >> 1)
  const n = all.length - to
  if (n < from) return 0
  let own = 1e-9
  for (let i = 0; i < n; i++) own += all[i] * all[i]
  let best = 0
  let least = 1
  for (let lag = 3; lag <= to; lag++) {
    let with_ = 0
    let other = 1e-9
    for (let i = 0; i < n; i++) {
      with_ += all[i] * all[i + lag]
      other += all[i + lag] * all[i + lag]
    }
    const like = with_ / Math.sqrt(own * other)
    least = Math.min(least, like)
    if (lag >= from) best = Math.max(best, Math.min(like, like - least + 0.1))
  }
  return best
}
