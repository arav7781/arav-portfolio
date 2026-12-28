import { LEDGES, PIECES, SPOKES } from "./bullet-map"

// My Bullet Standard. It is a model with the parts of the real machine (tools/bullet), taken from its right side by day and
// by night, and taken apart into what moves here: its stand folds, its wheels turn, and the snow on the fir that is tied to
// it at Christmas comes and goes. All the pieces are on one picture, which is loaded for the light and in the size that are
// needed. The spokes are lines, and are drawn here, so that they can stand at any angle.
//
// Its place is measured from where its back wheel stands, (0, 0), at 0.14 units to a millimetre: 1370 mm between the axles,
// 660 mm across a wheel. My avatar stands beside its front wheel, in the same units.

/** The Bullet and me beside it: how far to the left of the back wheel that begins, how wide and how high it is, and where I stand. */
export const GROUP = { left: -69, width: 437, height: 262, seat: 306 }
const MM = 0.14
export const WHEEL = 330 * MM
/** The pieces are on their picture at this many pixels to a unit, and on the small one at half as many. */
const FINE = 0.5 / MM

/** Where it is seen from, in millimetres: forwards of the back axle, how far off, and how high. The picture is what falls on the plane of its wheels. */
const EYE = { x: 1650, y: 4300, z: 1560 }
const seen = (x: number, y: number, z: number) => {
  const k = EYE.y / (EYE.y + y)
  return [(EYE.x + (x - EYE.x) * k) * MM, -(EYE.z + (z - EYE.z) * k) * MM]
}
/** Each wheel: where its axle is, and how far from it, and from the middle of the wheel, its spokes begin. */
const HUBS = [
  [0, 98, 42],
  [1370, 105, 43],
]
const PIVOT = [486 * MM, -250 * MM] // what the stand hangs on

const radians = (degrees: number) => (degrees * Math.PI) / 180

type Sheet = { picture: HTMLImageElement; light: keyof typeof SPOKES; scale: number }
export type Bullet = ReturnType<typeof createBullet>

/** `loaded` is told of every picture that has come, or has failed to, and whether there was none before it. */
export function createBullet(o: { christmas: boolean; loaded: (first: boolean) => void }) {
  let sheet: Sheet | null = null
  let asked = "", failed = false
  let shade: { canvas: HTMLCanvasElement; colour: string } | null = null
  let was = 0 // how far round the wheels were in the frame before

  /** The picture for this light, for a window that has so many pixels to a unit. */
  const want = (night: boolean, pixels: number) => {
    const small = pixels < 0.56 * FINE
    const light = `${o.christmas ? "christmas" : "plain"}-${night ? "night" : "day"}` as const
    const name = `/bullet/${light}${small ? "-small" : ""}.webp`
    if (name === asked) return
    asked = name
    const picture = new Image()
    picture.src = name
    picture.decode().then(
      () => {
        if (name !== asked) return
        const first = !sheet
        sheet = { picture, light, scale: small ? 0.5 : 1 }
        shade = null
        o.loaded(first)
      },
      () => {
        if (name !== asked) return
        failed = true
        o.loaded(false)
      },
    )
  }

  const piece = (ctx: CanvasRenderingContext2D, name: keyof typeof PIECES) => {
    if (!sheet) return
    const [sx, sy, sw, sh, x, y, w, h] = PIECES[name], k = sheet.scale
    ctx.drawImage(sheet.picture, sx * k, sy * k, sw * k, sh * k, x, y, w, h)
  }

  /**
   * The spokes of both wheels on their far or their near side, each as bright as one that points that way is. When it goes
   * fast a spoke is in many places in one frame: they are drawn at all the angles in `turns`, all alike, and faint.
   */
  const spokes = (ctx: CanvasRenderingContext2D, turns: number[], side: 1 | -1) => {
    const colours = SPOKES[sheet!.light][side < 0 ? 0 : 1], fast = turns.length > 1
    const paths = new Map<string, { wires: Path2D; nuts: Path2D }>()
    for (const turn of turns)
      for (const [axle, r, y] of HUBS)
        for (let k = 0; k < 20; k++) {
          // they leave the hub at a slant, every other one the other way, and cross each other
          const way = k % 2 ? -1 : 1, a = radians(18 * k + (side > 0 ? 9 : 0)) - turn, b = a + radians(36 * way)
          const [x0, y0] = seen(axle + Math.cos(a) * r, side * (y + 2.6 * way), 330 + Math.sin(a) * r)
          const [x1, y1] = seen(axle + Math.cos(b) * 229.5, side * 6.5, 330 + Math.sin(b) * 229.5)
          const dx = x1 - x0, dy = y1 - y0, nut = 2.1 / Math.hypot(dx, dy)
          const colour = colours[fast ? 12 : (Math.round(Math.atan2(-dy, dx) / radians(15)) + 24) % 24]
          const { wires, nuts } = paths.get(colour) ?? paths.set(colour, { wires: new Path2D(), nuts: new Path2D() }).get(colour)!
          wires.moveTo(x0, y0)
          wires.lineTo(x1, y1)
          // what holds it in the rim
          nuts.moveTo(x1 - dx * nut, y1 - dy * nut)
          nuts.lineTo(x1, y1)
        }
    ctx.globalAlpha = Math.min(1, 1.25 / turns.length)
    for (const [colour, { wires, nuts }] of paths) {
      ctx.strokeStyle = `#${colour}`
      ctx.lineWidth = 0.5
      ctx.stroke(wires)
      ctx.lineWidth = 0.9
      ctx.stroke(nuts)
    }
    ctx.globalAlpha = 1
  }

  return {
    want,
    /** its picture is there; or it could not be loaded, and there is no Bullet */
    get here() {
      return !!sheet
    },
    get missing() {
      return failed && !sheet
    },
    /** As it stands, or while it moves: `turn` is how far round its wheels are, in radians, and `stand` whether its stand is down, 0 to 1. */
    draw(ctx: CanvasRenderingContext2D, moving?: { turn: number; stand: number }) {
      if (!sheet) return
      const { turn, stand } = moving ?? { turn: 0, stand: 1 }
      ctx.save()
      ctx.imageSmoothingQuality = moving ? "low" : "high"
      piece(ctx, "behind")
      piece(ctx, "behind2")
      ctx.save()
      ctx.translate(PIVOT[0], PIVOT[1])
      ctx.rotate(radians(82 * (1 - stand)))
      ctx.translate(-PIVOT[0], -PIVOT[1])
      piece(ctx, "stand")
      ctx.restore()
      // how far round they have come since the frame before
      const swept = moving ? Math.max(-0.5, Math.min(0.5, turn - was)) : 0, n = Math.min(6, 1 + Math.floor(Math.abs(swept) / 0.03))
      was = turn
      const turns = Array.from({ length: n }, (_, i) => turn - (swept * i) / n)
      spokes(ctx, turns, 1)
      spokes(ctx, turns, -1)
      piece(ctx, "body")
      ctx.restore()
    },
    /** The snow on the branches of the fir, 0 to 1 of it. */
    snow(ctx: CanvasRenderingContext2D, share: number) {
      if (!sheet || !o.christmas || share <= 0) return
      ctx.save()
      ctx.imageSmoothingQuality = "high"
      ctx.globalAlpha = Math.min(1, share)
      piece(ctx, "snow")
      ctx.restore()
    },
    /** The shadow that it stands in, in a colour. */
    shadow(ctx: CanvasRenderingContext2D, colour: string) {
      if (!sheet) return
      const [sx, sy, sw, sh, x, y, w, h] = PIECES.shadow, k = sheet.scale
      if (shade?.colour !== colour) {
        const canvas = document.createElement("canvas")
        canvas.width = sw * k
        canvas.height = sh * k
        const c = canvas.getContext("2d")!
        c.drawImage(sheet.picture, sx * k, sy * k, sw * k, sh * k, 0, 0, sw * k, sh * k)
        c.globalCompositeOperation = "source-in"
        c.fillStyle = colour
        c.fillRect(0, 0, sw * k, sh * k)
        shade = { canvas, colour }
      }
      ctx.drawImage(shade.canvas, x, y, w, h)
    },
    /** What snow lies on: the seat, the tank and the plate. The bars and the lamp are kept clear, or it would not be known for a Bullet. */
    ledges(ctx: CanvasRenderingContext2D) {
      for (const line of LEDGES) {
        ctx.beginPath()
        for (let i = 0; i < line.length; i += 2) ctx.lineTo(line[i], line[i + 1])
        ctx.fill()
      }
    },
  }
}
