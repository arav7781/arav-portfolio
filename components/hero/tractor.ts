import { pen, type Paint } from "./art"

// The tractor that stands in the open snow between my name and the words: one from Punjab, low and long in front and high
// behind, painted all over as trucks are painted there. It has the Bullet's units and its ink line, and faces left.

/** Its measures, from the ground under the middle of its back wheel: how far it reaches, its near wheels with their tyres, the mouth of its
    exhaust, and the middles of its loudspeakers' cones, the big one first. */
export const TRACTOR = {
  left: -402, right: 118, top: -318,
  rear: { x: 0, y: -99, r: 99 }, front: { x: -316, y: -57, r: 57 },
  pipe: { x: -262, y: -314 }, speakers: [{ x: 75, y: -266, r: 23 }, { x: 27, y: -283, r: 9.5 }, { x: 27, y: -250, r: 9.5 }],
}

const LINE = 4.2, FINE = 2.4 // the ink round a part, and round what is on it: heavier than the Bullet's, for it is drawn smaller

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The places for a pattern: along a line, or round a point and `r` from it, from one angle to another (0 is up, and it goes with the clock). */
const along = (x: number, y: number, u: number, v: number) => (t: number) =>
  new DOMMatrix().translate(mix(x, u, t), mix(y, v, t)).rotate((Math.atan2(v - y, u - x) * 180) / Math.PI)
const around = (x: number, y: number, r: number, from = 0, to = 360) => (t: number) =>
  new DOMMatrix().translate(x, y).rotate(mix(from, to, t)).translate(0, -r)

/** One thing `n` times over at such places, as one shape. */
function row(n: number, place: (t: number) => DOMMatrix, one: string) {
  const all = new Path2D(), p = new Path2D(one)
  for (let k = 0; k < n; k++) all.addPath(p, place((k + 0.5) / n))
  return all
}

/** A petal that stands on y = 0, `w` wide and `h` high; it hangs if `h` is less than 0. */
const petal = (w: number, h: number) =>
  `M${-w / 2} 0C${-w / 2} ${-h * 0.6} ${-w * 0.18} ${-h * 0.8} 0 ${-h}C${w * 0.18} ${-h * 0.8} ${w / 2} ${-h * 0.6} ${w / 2} 0Z`
/** The eye of a peacock's feather: a point at y = 0, and round at its far end. */
const eye = (w: number, h: number) =>
  `M0 0C${-w * 0.3} ${-h * 0.2} ${-w / 2} ${-h * 0.45} ${-w / 2} ${-h * 0.65}C${-w / 2} ${-h * 0.88} ${-w * 0.27} ${-h} 0 ${-h}` +
  `C${w * 0.27} ${-h} ${w / 2} ${-h * 0.88} ${w / 2} ${-h * 0.65}C${w / 2} ${-h * 0.45} ${w * 0.3} ${-h * 0.2} 0 0Z`

/** Places on a string that hangs between two points, `sag` deep, one every `step`: the flowers of a garland, lamps. */
function hang(x: number, y: number, u: number, v: number, sag: number, step: number) {
  const out: [number, number][] = [[x, y]]
  for (let k = 1; k <= 400; k++) {
    const t = k / 400, px = mix(x, u, t), py = mix(y, v, t) + sag * 4 * t * (1 - t), [lx, ly] = out[out.length - 1]
    if (Math.hypot(px - lx, py - ly) >= step) out.push([px, py])
  }
  return out
}

const BONNET = "M-366 -210L-138 -215L-132 -129L-366 -127Q-372 -127 -372 -133L-373 -204Q-373 -210 -366 -210Z"
const GUARD = "M-128 -63.43L-135 -116C-135 -188 -108 -230 -54 -230L68 -230C98 -230 112 -206 114 -165L91.83 -147.82A104 104 0 0 0 -97.73 -63.43Z"
const SEAT = "M-54 -230L-54 -238Q-54 -245 -47 -245L-23 -245L-20 -266Q-18 -276 -9 -276Q1 -276 1 -266L1 -230Z"
const BOX = "M13 -300L106 -300Q111 -300 111 -295L111 -230L8 -230L8 -295Q8 -300 13 -300Z"
/** The strokes of 5911 on the bonnet. */
const NUMBER =
  "M-247.8 -179.2H-263.8L-265.2 -164.2C-262.4 -167 -259 -168.2 -255.8 -168.2C-249.8 -168.2 -246.6 -164 -246.6 -158C-246.6 -151.8 -250.6 -147.8 -256.8 -147.8" +
  "C-260.8 -147.8 -264.2 -149.2 -266.4 -152M-214 -168.2C-214 -175 -217.4 -179.2 -223.6 -179.2C-229.8 -179.2 -233.4 -174.8 -233.4 -168.8C-233.4 -162.6 -229.6 -158.6 -224.4 -158.6" +
  "C-218.2 -158.6 -214 -162.6 -214 -169V-161.6C-214 -152.8 -219 -147.8 -226.8 -147.8H-230.6M-202.4 -172.8L-195 -179.2V-147.8M-180 -172.8L-172.6 -179.2V-147.8"
/** The plate says PB 31: that much means Mansa in Punjab, and is nobody's number. */
const PLATE =
  "M-187 -105V-115H-183Q-180 -115 -180 -112.3Q-180 -109.6 -183 -109.6H-187M-176 -105V-115H-172.4Q-169.6 -115 -169.6 -112.6Q-169.6 -110.2 -172.4 -110.2H-176" +
  "M-172.4 -110.2Q-169 -110.2 -169 -107.6Q-169 -105 -172.4 -105H-176M-161 -114Q-160 -115 -158 -115Q-155 -115 -155 -112.5Q-155 -110.2 -158 -110.2" +
  "Q-154.6 -110.2 -154.6 -107.6Q-154.6 -105 -158 -105Q-160.4 -105 -161.4 -106.2M-149.6 -113L-147 -115V-105"

/** All of it but its two near wheels. `christmas`: with its lamps strung up. `bare`: only what snow can lie on. */
export function tractor(ctx: CanvasRenderingContext2D, paint: Paint, o: { christmas: boolean; bare?: boolean }) {
  const { draw, rule, rod, oval, disc } = pen(ctx, paint.ink, LINE, FINE)
  ctx.save()
  ctx.lineJoin = ctx.lineCap = "round"
  if (o.bare) {
    // not under the two ends of the garland, which was hung on it when the snow lay there already
    ctx.clip(new Path2D("M-355 -320H-307V0H-355ZM-281 -320H120V0H-281Z"))
    for (const part of [BONNET, GUARD, SEAT, BOX]) draw(part, paint.tractor)
    return ctx.restore()
  }

  /** a tassel that hangs from x, y: its cord, its threads, the bead that holds them */
  const tassel = (x: number, y: number, colour: string) => {
    ctx.save()
    ctx.translate(x, y)
    rule("M0 0V9", paint.ink, FINE)
    draw("M-4 13C-4.5 24 -7.8 31 -7.2 42Q0 45 7.2 42C7.8 31 4.5 24 4 13ZM0 27V38", colour, FINE)
    disc(0, 12, 5.2, paint.cream)
    ctx.restore()
  }

  // the loudspeakers in their painted box, the big one with petals round it, and the seat before it
  draw(BOX, paint.parrot, 0)
  rule("M12 -234.6H107", paint["parrot-2"], 6)
  draw(BOX, null)
  const [loud] = TRACTOR.speakers
  draw(row(14, around(loud.x, loud.y, loud.r - 1), petal(12.5, 10)), paint.marigold, 0)
  for (const { x, y, r } of TRACTOR.speakers) {
    disc(x, y, r, paint.rubber)
    disc(x, y, r * 0.36, paint.metal)
  }
  rule("M61.5 -272A15 15 0 0 1 72 -280.6", paint["rubber-2"], 2.4)
  draw(SEAT, paint.seat)
  rule("M-47 -238.6H-21", paint.marigold, 2.4)

  // the steering wheel
  rod("M-132 -206L-106 -252", paint["metal-2"], 4)
  oval(-105, -254, 32, 8, null, 7.4, 0.5)
  rule("M-131.6 -270.6C-126 -272.6 -116 -270 -106 -265", paint["rubber-2"], 2)

  // under the bonnet: what carries the front axle, with its louvres; the block with the fan belt and a filter; the number plate; the drag link
  draw("M-398 -121H-378V-130H-256V-104L-280 -92H-372L-380 -101H-398Z", paint["iron-2"])
  tassel(-389, -99, paint.parrot)
  draw(row(8, along(-374, -122, -262, -122), "M-1 -4H3L1 14H-3Z"), paint.iron, 0)
  draw("M-258 -132H-110V-76L-140 -62H-236L-246 -76H-258Z", paint.iron)
  draw("M-246 -76H-120L-140 -62H-236Z", paint["iron-2"], FINE)
  rod("M-250 -96L-236 -122", paint.rubber, 8)
  disc(-250, -96, 12, paint["metal-3"])
  disc(-250, -96, 4, paint["metal-2"])
  draw("M-222 -118H-206V-94Q-206 -90 -210 -90H-218Q-222 -90 -222 -94Z", paint["metal-3"], FINE)
  draw("M-224 -122H-204V-114H-224Z", paint["metal-2"], FINE)
  draw("M-194 -121H-140V-99H-194Z", paint.cream, FINE)
  rule(PLATE, paint.ink, 2.4)
  rod("M-146 -84L-290 -70", paint["metal-3"], 5)

  // the dashboard, and the mudguard, on which a peacock spreads its tail; its foot stands on the step
  draw("M-140 -214L-126 -208L-116 -150L-130 -120Z", paint["tractor-2"])
  draw("M89.15 -152.56A104 104 0 0 0 -97.73 -63.43L0 -99Z", paint["tractor-2"], FINE)
  draw(GUARD, paint.tractor, 0)
  draw("M72 -230C99 -230 112 -206 114 -165L107 -160C105 -192 95 -216 72 -230Z", paint["tractor-2"], 0)
  rule("M-120 -166C-114 -194 -96 -219 -62 -224.5", paint["tractor-3"], 3)
  draw(row(11, around(0, -99, 106, -88, 58), eye(24, 23)), paint.marigold, 0)
  draw(row(11, around(0, -99, 109.4, -88, 58), eye(17, 17)), paint.parrot, 0)
  draw(row(11, around(0, -99, 112.4, -88, 58), eye(10.6, 11)), paint.peacock, 0)
  draw(GUARD, null)
  tassel(108, -160, paint.marigold)
  rod("M-150 -61H-98", paint["metal-3"], 5)

  // the exhaust with its silencer, and the mushroom that the air goes in by
  rod("M-262 -206V-311", paint.metal, 6)
  oval(-262, -313, 5.4, 2.6, paint.rubber)
  draw("M-272 -276Q-272 -284 -262 -284Q-252 -284 -252 -276V-232Q-252 -224 -262 -224Q-272 -224 -272 -232Z", paint.metal)
  draw("M-259 -282Q-254 -281 -254 -275V-233Q-254 -227 -259 -226Z", paint["metal-2"], 0)
  rule("M-266.6 -274V-244", paint.shine, 2.4)
  rod("M-216 -206V-224", paint.rubber, 6)
  draw("M-231 -225C-231 -237 -224 -241 -216 -241C-208 -241 -201 -237 -201 -225Z", paint.rubber)
  rule("M-225.6 -230C-225 -234.4 -222 -236.2 -218 -236.4", paint["rubber-2"], 2.4)

  // the bonnet: under its lit edge hangs a border of petals, and a zigzag runs along its foot
  draw(BONNET, paint.tractor, 0)
  ctx.save()
  ctx.clip(new Path2D(BONNET))
  rule("M-376 -206.4L-130 -211.6", paint["tractor-3"], 5)
  draw("M-376 -204L-130 -209.4V-194L-376 -188.6Z", paint.parrot, 0)
  draw(row(13, along(-373, -204, -134, -209), petal(18.4, -13)), paint.marigold, 0)
  draw(row(13, along(-373, -204, -134, -209), petal(9.6, -8)), paint.tractor, 0)
  rule("M-376 -188L-130 -193.4", paint.cream, 2.6)
  draw("M-376 -138L-130 -140V-126H-376Z", paint["tractor-2"], 0)
  draw(row(20, along(-373, -128, -131, -130), "M-6 0L0 -8.4L6 0Z"), paint.marigold, 0)
  ctx.restore()
  draw(BONNET, null)
  // the number: its ink goes on to the right and down, as a sign painter does it
  rule(row(3, (t) => new DOMMatrix().translate(4.2 * t - 0.7, 3.6 * t - 0.6), NUMBER), paint.ink, 14)
  rule(NUMBER, paint.cream, 9.2)

  // at Christmas, strings of coloured lamps from the top of the exhaust to both ends of the bonnet, as on a tree
  const bulbs = [paint.bulb, paint["bulb-2"], paint["bulb-3"], paint["bulb-4"]]
  for (const [u, v] of o.christmas ? [[-374, -208], [-142, -217]] : []) {
    const string = hang(-262, -304, u, v, 9, 17)
    rule(`M${string.join("L")}`, paint.ink, 2)
    string.slice(1).forEach(([x, y], k) => oval(x, y + 5, 4.4, 5.8, bulbs[k % 4]))
  }

  // the nose, with its grille and a headlamp
  draw("M-368 -210L-384 -207Q-391 -205 -391 -199L-389 -133Q-389 -127 -384 -127H-366Z", paint.cream)
  draw("M-386.6 -163H-372.4L-371.8 -134H-385.6Z", paint["iron-2"], FINE)
  rule("M-384 -155.6H-374.4M-383.8 -148.6H-374.2M-383.6 -141.6H-374", paint.cream, 2.4)
  oval(-385, -185, 11, 18, paint.metal, 3)
  oval(-387.6, -185, 8, 14, paint["brass-3"])
  oval(-389, -186, 3.6, 8, paint.shine, 0)

  // a garland of marigolds over it, with two mango leaves where it hangs lowest
  const flowers = hang(-367, -207, -293, -211, 48, 12.4)
  for (const [x, y] of flowers) disc(x, y, 11.2, paint.ink, 0)
  draw("M-331 -156C-344 -150 -345 -138 -337 -129C-330 -136 -327 -146 -329 -156Z", paint.parrot, FINE)
  draw("M-331 -156C-318 -150 -317 -138 -325 -129C-332 -136 -335 -146 -333 -156Z", paint.parrot, FINE)
  flowers.forEach(([x, y], k) => {
    disc(x, y, 8.8, k % 2 ? paint["marigold-2"] : paint.marigold, 0)
    disc(x, y, 3, k % 2 ? paint.marigold : paint["marigold-2"], 0)
  })
  ctx.restore()
}

/** One of its near wheels, round (0, 0): the tyre with its lugs, or with one rib in front, and a flower painted on the disc. */
export function wheel(ctx: CanvasRenderingContext2D, paint: Paint, which: "rear" | "front") {
  const { draw, disc } = pen(ctx, paint.ink, LINE, FINE)
  ctx.save()
  ctx.lineJoin = ctx.lineCap = "round"
  if (which === "rear") {
    disc(0, 0, 90, paint.rubber, LINE)
    draw(row(20, around(0, 0, 0, 9, 369), "M-10 -97.2H4.6Q5.4 -84 14 -75L4 -71.6Q-7 -80 -10 -97.2Z"), paint.lug, FINE)
    disc(0, 0, 73, paint.rubber)
    disc(0, 0, 61, paint.cream, LINE)
    disc(0, 0, 51, paint.tractor)
    draw(row(8, around(0, 0, 15), petal(24, 32)), paint.marigold, 0)
    draw(row(8, around(0, 0, 15), petal(12, 20)), paint["marigold-2"], 0)
    draw(row(8, around(0, 0, 42, 22.5, 382.5), "M-3 0A3 3 0 0 0 3 0A3 3 0 0 0 -3 0Z"), paint.cream, 0)
    disc(0, 0, 16, paint.parrot)
    disc(0, 0, 6, paint.cream)
  } else {
    disc(0, 0, 54.9, paint.rubber, LINE)
    disc(0, 0, 48, paint.lug)
    disc(0, 0, 41, paint.rubber)
    disc(0, 0, 32, paint.cream, LINE)
    disc(0, 0, 25, paint.tractor)
    draw(row(6, around(0, 0, 8), petal(15, 15)), paint.marigold, 0)
    disc(0, 0, 9, paint.parrot)
    disc(0, 0, 3.4, paint.cream, 0)
  }
  ctx.restore()
}
