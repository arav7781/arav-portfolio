import * as THREE from "three"
import { links, type Model, type Part } from "./model"
import { createSkin, furOn } from "./skin"

// My avatar: a block of orange enamel with two eyes, on two short legs, in a Bulls 23 jersey, and at Christmas in a beige
// stole and a red hat. It is modelled in Blender (tools/mascot), of what the Bullet beside it is made of. Here its parts are
// hung on joints, as those of a toy are, and moved.
//
// Axes: +X is its left (the viewer's right when it faces you), +Y is up, +Z is where it faces. Its feet stand on y = 0. It is
// HEIGHT units tall without its hat, and WIDTH wide with its arms.

export const HEIGHT = 2.6
export const WIDTH = 2.6
export const HIPS = 0.6 // from the ground to the joints of its legs
/** from the ground: the middle of its eyes, and its shoulders */
export const EYES = 2.075
export const SHOULDERS = 1.33
/** the ground that one stride covers */
export const STRIDE = 1.25
const HAT_TOP = 3.3

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
const clamp01 = (x: number) => clamp(x, 0, 1)
const smooth = (x: number) => x * x * (3 - 2 * x)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export type Pose = {
  /** 0 standing, 1 walking */
  walk: number
  /** where in the stride, 0..1 */
  phase: number
  /** seconds, for the small movements of standing */
  t: number
  /** where it looks, in radians: + to its left, + down */
  lookYaw: number
  lookPitch: number
  /** 0..1, how far into a wave the right arm is */
  wave: number
  /** 0..1, the eyes closing */
  blink: number
  /** 0..1, sitting on the ground with its legs out in front, to watch something */
  sit?: number
  /** 0..1, it gives as it lands */
  give?: number
  /** 0..1, on the Bullet: sitting, with both hands on the grips */
  ride?: number
  /** 0..1, the wind of the ride, in what hangs loose */
  wind?: number
  // ---- at work with its crew, and showing the reader round (walker.ts, components/site/crew) ----
  /** 0..1, the mouth open, as it talks */
  mouth?: number
  /** 0..1, its right hand to its cheek: thinking */
  think?: number
  /** 0..1, both hands up in front, moving as it explains */
  talk?: number
  /** 0..1, both hands out: it does not know */
  shrug?: number
  /** 0..1, its left hand up beside its head: listening to a voice */
  ear?: number
  /** -1..1, the eyes wide (curious, listening) or narrow (puzzled) */
  brow?: number
  /** radians, tipped to one side, + to its left */
  tilt?: number
  /** -1..1, an arm out pointing at something: + with its left arm, to its left; - with its right, to its right */
  point?: number
  /** radians, how far above (+) or below (-) the shoulder the thing pointed at is */
  pointLift?: number
}

type V3 = [number, number, number]

// ---- its arms: a hand is put somewhere, and the elbow goes where it has to ----
const UPPER = 0.42, LOWER = 0.41
const SHOULDER = new THREE.Vector3(1.05, SHOULDERS - HIPS, 0) // that of its left, from the hips
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), to = new THREE.Vector3(), pole = new THREE.Vector3(), basis = new THREE.Matrix4()

/** Where a hand is, seen from above: how far round the body from its front, how far out, how high. It goes round the corner of the body that way, and not through it. */
type Hand = { round: number; out: number; high: number; pole: THREE.Vector3; shift: number }
const hand = ([x, y, z]: V3, [px, py, pz]: V3, shift = 0): Hand => ({ round: Math.atan2(x, z), out: Math.hypot(x, z), high: y, pole: new THREE.Vector3(px, py, pz).normalize(), shift })

export function createFigure({ model, christmas = false, fine = true }: { model: Model; christmas?: boolean; fine?: boolean }) {
  const skin = createSkin(model.print, model.grade)
  const made: { dispose(): void }[] = [skin]

  // ---- its joints ----
  const root = new THREE.Group()
  root.name = "avatar"
  const joints: Record<string, THREE.Object3D> = {}
  for (const [name, [up, at]] of Object.entries(model.joints)) {
    const j = new THREE.Group()
    j.position.set(...at)
    ;(up ? joints[up] : root).add(j)
    joints[name] = j
  }
  const { hips, torso } = joints
  const legs = [joints["leg.L"], joints["leg.R"]]
  const arms = [1, -1].map((side) => ({ side, shoulder: joints[side > 0 ? "arm.L" : "arm.R"], elbow: joints[side > 0 ? "elbow.L" : "elbow.R"] }))

  // ---- what hangs loose: a chain of links, each with its own place and axes, that the cloth is held by ----
  const chain = (parent: THREE.Object3D, long: number) => {
    const at = links(long)
    const bones = at.map(() => {
      const b = new THREE.Bone()
      b.matrixAutoUpdate = false
      parent.add(b)
      return b
    })
    const skeleton = new THREE.Skeleton(bones, at.map((s) => new THREE.Matrix4().makeTranslation(0, s, 0)))
    made.push(skeleton)
    return { at, long, bones, skeleton }
  }
  type Chain = ReturnType<typeof chain>
  const chains: Partial<Record<"hat" | "stole", Chain>> = christmas ? { hat: chain(joints.hat, model.hat.long), stole: chain(torso, model.stole.long) } : {}
  // (the hat stands up from its joint, and the stole hangs down from where it begins)
  chains.hat?.skeleton.boneInverses.forEach((m, i) => m.makeTranslation(0, -chains.hat!.at[i], 0))
  const tip = new THREE.Group()
  joints.hat.add(tip)

  // ---- its parts ----
  const eyes: { group: THREE.Group; side: number }[] = [1, -1].map((side) => {
    const group = new THREE.Group()
    torso.add(group)
    return { group, side }
  })
  const smile = new THREE.Group(), open = new THREE.Group()
  torso.add(smile, open)
  const middle = (g: THREE.BufferGeometry) => {
    g.computeBoundingBox()
    return g.boundingBox!.getCenter(new THREE.Vector3())
  }
  const hang = (p: Part) => {
    const geometry = p.geometry
    if (p.fur) {
      // (the skin under it is there too: nothing is to be seen through it)
      const fur = furOn(p.geometry, p.fur, Math.round((p.chain ? 2600 : 7200) * (fine ? 1 : 0.5)))
      const hairs = new THREE.Mesh(fur, skin.of.fur)
      made.push(fur)
      hairs.receiveShadow = true
      hairs.frustumCulled = false
      ;(p.chain ? tip : joints[p.joint]).add(hairs)
    }
    made.push(geometry)
    const cloth = p.chain && !p.fur ? chains[p.chain] : null
    let mesh: THREE.Object3D = new THREE.Mesh(geometry, skin.of[p.mat])
    if (cloth) {
      const soft = new THREE.SkinnedMesh(geometry, skin.of[p.mat])
      soft.bind(cloth.skeleton, new THREE.Matrix4())
      mesh = soft
    }
    mesh.frustumCulled = false
    mesh.castShadow = !p.mouth && !p.eye
    mesh.receiveShadow = true
    if (p.eye) eyes.find((e) => e.side === p.eye)!.group.add(mesh)
    else if (p.mouth) (p.mouth === "open" ? open : smile).add(mesh)
    else if (p.fur && p.chain) tip.add(mesh)
    else (cloth ? cloth.bones[0].parent! : joints[p.joint]).add(mesh)
    // its right arm and leg are its left ones in a mirror
    if (p.joint.endsWith(".L")) {
      const twin = new THREE.Mesh(geometry, skin.of[p.mat])
      twin.scale.x = -1
      twin.castShadow = twin.receiveShadow = true
      twin.frustumCulled = false
      joints[p.joint.replace(".L", ".R")].add(twin)
    }
  }
  model.parts.forEach(hang)
  // its eyes and its mouth are moved about their own middle
  for (const g of [...eyes.map((e) => e.group), smile, open]) {
    const mid = middle((g.children[0] as THREE.Mesh).geometry)
    g.position.copy(mid)
    g.children.forEach((m) => m.position.copy(mid).negate())
  }
  const eyeAt = eyes.map((e) => e.group.position.clone())
  const mouthAt = [smile.position.clone(), open.position.clone()]
  /** its face is a little full: how far it stands back at a place on it */
  const back = (x: number, y: number) => 0.05 * (1 - (1 - (x / 0.95) ** 2) * (1 - ((y - 0.93) / 1.03) ** 2))

  // ---- the arms ----
  const reach = (arm: (typeof arms)[number], h: Hand, more: number) => {
    const { side, shoulder, elbow } = arm
    shoulder.position.set(side * SHOULDER.x, SHOULDER.y + more, SHOULDER.z + h.shift)
    to.set(Math.sin(h.round) * h.out * side, h.high, Math.cos(h.round) * h.out).sub(shoulder.position)
    const d = clamp(to.length(), 0.3, UPPER + LOWER - 0.004)
    to.normalize()
    pole.set(h.pole.x * side, h.pole.y, h.pole.z).addScaledVector(to, -(h.pole.x * side * to.x + h.pole.y * to.y + h.pole.z * to.z)).normalize()
    const a = (UPPER * UPPER - LOWER * LOWER + d * d) / (2 * d)
    const b = Math.sqrt(Math.max(0, UPPER * UPPER - a * a))
    // down along the upper arm; and the forearm folds away from the elbow, towards the front of the arm
    Y.copy(to).multiplyScalar(-a / UPPER).addScaledVector(pole, -b / UPPER)
    Z.copy(pole).negate().addScaledVector(Y, pole.dot(Y)).normalize()
    X.crossVectors(Y, Z)
    shoulder.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z))
    elbow.rotation.set(Math.acos(clamp((UPPER * UPPER + LOWER * LOWER - d * d) / (2 * UPPER * LOWER), -1, 1)) - Math.PI, 0, 0)
  }
  const now: Hand[] = [hand([0, 0, 1], [0, 0, 1]), hand([0, 0, 1], [0, 0, 1])]
  const toward = (h: Hand, b: Hand, w: number) => {
    if (w <= 0) return
    h.round = mix(h.round, b.round, w)
    h.out = mix(h.out, b.out, w)
    h.high = mix(h.high, b.high, w)
    h.shift = mix(h.shift, b.shift, w)
    h.pole.lerp(b.pole, w)
    if (h.pole.lengthSq() < 0.02) h.pole.copy(b.pole)
    h.pole.normalize()
  }

  // ---- what hangs loose ----
  // The tip of the hat and the end of the stole are on springs: they are left behind when it turns, swing past, and settle,
  // and they bounce with each step.
  const lag = { at: 0, v: 0 }, hop = { at: 0, v: 0 }
  const pull = (s: { at: number; v: number }, aim: number, stiff: number, drag: number, dt: number) => {
    s.v += ((aim - s.at) * stiff - s.v * drag) * dt
    s.at += s.v * dt
  }
  let last = -1, facedWas = 0
  const p0 = new THREE.Vector3(), way = new THREE.Vector3(), axis = new THREE.Vector3(), turn = new THREE.Quaternion()
  /** Bends the hat over by an angle, towards a point of the compass round it (0 its left, a quarter turn the front). */
  const bend = (c: Chain, angle: number, towards: number) => {
    const ca = Math.cos(towards), sa = Math.sin(towards)
    axis.set(sa, 0, -ca)
    p0.set(0, 0, 0)
    const N = 4
    c.bones.forEach((b, i) => {
      const lean = angle * smooth(clamp01((i / (c.bones.length - 1) - 0.16) / 0.62))
      b.matrix.makeRotationFromQuaternion(turn.setFromAxisAngle(axis, lean)).setPosition(p0)
      if (i === c.bones.length - 1) return
      for (let k = 0; k < N; k++) {
        const l = angle * smooth(clamp01(((i + (k + 0.5) / N) / (c.bones.length - 1) - 0.16) / 0.62))
        p0.addScaledVector(way.set(Math.sin(l) * ca, Math.cos(l), Math.sin(l) * sa), c.long / (c.bones.length - 1) / N)
      }
    })
    tip.position.copy(p0)
  }
  /** Lays the end of the stole: how far its lower half is lifted by what is under it, and how far it swings out and aside. */
  const drop = (c: Chain, lift: number, swing: number, aside: number) => {
    p0.set(...model.stole.at)
    const N = 4, n = c.bones.length - 1
    const go = (t: number) => {
      const pitch = 0.62 * (1 - smooth(clamp01(t / 0.17))) - 0.035 * smooth(clamp01(t / 0.3)) + swing * t + (lift + swing) * smooth(clamp01((t - 0.45) / 0.35))
      const roll = 0.02 + aside * t * (1 + t)
      way.set(Math.sin(roll), -Math.cos(roll) * Math.cos(pitch), Math.sin(pitch)).normalize()
      Z.set(0, Math.sin(pitch), Math.cos(pitch))
      Z.addScaledVector(way, -Z.dot(way)).normalize()
    }
    c.bones.forEach((b, i) => {
      go(i / n)
      Y.copy(way).negate()
      b.matrix.makeBasis(X.crossVectors(Y, Z), Y, Z).setPosition(p0)
      for (let k = 0; k < N && i < n; k++) {
        go((i + (k + 0.5) / N) / n)
        p0.addScaledVector(way, c.long / n / N)
      }
    })
  }

  // ---- the places its hands go to (those of its left; its right ones are the same in a mirror) ----
  const DOWN: V3 = [1.2, -0.08, 0.07]
  const OUTWARDS: V3 = [0.7, 0, -1]
  const pose = (p: Pose) => {
    const th = p.phase * Math.PI * 2
    const w = p.walk
    const sit = p.sit ?? 0, r = p.ride ?? 0, give = p.give ?? 0
    // it waddles: its short legs swing from the hips, the one that comes forward is lifted, and it leans over the other
    legs.forEach((leg, i) => {
      const a = th + (i ? Math.PI : 0)
      leg.rotation.x = -0.52 * w * Math.sin(a) - (Math.PI / 2) * sit - 0.62 * r
      leg.rotation.z = (i ? -1 : 1) * (0.1 * sit + 0.16 * r)
      leg.position.y = 0.13 * w * Math.max(0, Math.cos(a)) + 0.2 * sit + 0.14 * give - 0.05 * r
      leg.position.z = 0.36 * sit - 0.06 * r
    })
    hips.position.y = HIPS + 0.045 * w * Math.abs(Math.cos(th)) - 0.02 * w - 0.48 * sit - 0.14 * give
    const breath = (1 - w) * Math.sin(p.t * 2.1)
    torso.scale.set(1 - breath * 0.0015, 1 + breath * 0.006, 1 - breath * 0.0015)
    const shrug = p.shrug ?? 0, think = p.think ?? 0, ear = p.ear ?? 0, talk = p.talk ?? 0, point = p.point ?? 0
    torso.rotation.set(
      0.05 * w + 0.36 * p.lookPitch - 0.03 * r + 0.05 * give,
      p.lookYaw * 0.4 * (1 - 0.6 * sit) - 0.12 * w * Math.sin(th),
      -0.085 * w * Math.cos(th) + (1 - w) * 0.012 * Math.sin(p.t * 0.7) - 0.8 * (p.tilt ?? 0) - 0.05 * shrug - 0.07 * think + 0.06 * ear,
    )

    // ---- its face: the eyes slide to where it looks, blink, and grow or narrow ----
    const dx = 0.17 * Math.sin(clamp(p.lookYaw, -1.2, 1.2)), dy = -0.13 * Math.sin(clamp(p.lookPitch * 1.6, -1.2, 1.2))
    const brow = p.brow ?? 0
    eyes.forEach(({ group, side }, i) => {
      const { x, y, z } = eyeAt[i]
      group.position.set(x + dx, y + dy, z + back(x, y) - back(x + dx, y + dy))
      // (puzzled, one is smaller than the other)
      const size = 1 + 0.1 * brow - (side > 0 ? 0.24 : -0.06) * shrug - 0.1 * think
      group.scale.set(1 + 0.03 * brow, Math.max(0.07, size * (1 - p.blink)), 1)
    })
    const mouth = p.mouth ?? 0
    smile.visible = mouth < 0.1
    open.visible = !smile.visible
    open.scale.set(0.74 + 0.26 * mouth, 0.24 + 0.76 * mouth, 1)
    ;[smile, open].forEach((m, i) => m.position.set(mouthAt[i].x + dx * 0.85, mouthAt[i].y + dy * 0.7, mouthAt[i].z))

    // ---- its hands ----
    // Talking with them, the way a teacher does: it moves between three gestures every few seconds, easing from one to the
    // next. Beats: both hands up in front, moving with the words. Showing: one of them out to the side, as if to say "this
    // here" (they take turns). Spreading: both apart, "the whole of it".
    const SEG = 2.7
    const cyc = p.t / SEG, seg = Math.floor(cyc), blend = smooth(clamp01((cyc - seg) / 0.3))
    const gesture = (g: number, i: number, s: number): Hand => {
      const kind = ((g % 3) + 3) % 3
      if (kind === 1 && i === ((g >> 1) & 1)) return hand([1.72 + 0.04 * Math.sin(s), 0.74 + 0.07 * Math.sin(s * 1.1), 0.42], [0.5, -1, -0.4], 0.1)
      if (kind === 2) return hand([1.42 + 0.08 * Math.sin(s * 0.7), 0.56 + 0.09 * Math.sin(s * 1.3), 0.66], [0.6, -1, -0.3], 0.14)
      return hand([1.02 + 0.07 * Math.sin(s * 0.7 + 1), 0.52 + 0.15 * Math.sin(s * 1.35), 0.92 + 0.04 * Math.sin(s)], [0.8, -1, -0.2], 0.2)
    }
    arms.forEach((arm, i) => {
      const { side } = arm
      const h = now[i]
      const a = th + (i ? 0 : Math.PI)
      const swing = 0.42 * w * Math.sin(a)
      Object.assign(h, hand([DOWN[0] + 0.02 * Math.sin(p.t * 1.3), DOWN[1] + 0.18 * swing * swing + 0.05 * w, DOWN[2] + swing], OUTWARDS))
      if (talk > 0) {
        // each hand on its own slow beat, so the two never move as one
        const s = p.t * (i ? 2.3 : 1.8) + i * 1.9
        const g = gesture(seg - 1, i, s)
        toward(g, gesture(seg, i, s), blend)
        toward(h, g, talk)
      }
      if (think > 0 && i) toward(h, hand([0.8, 1.12, 0.97], [0.7, -1, 0], 0.3), think)
      if (think > 0 && !i) toward(h, hand([1.12, 0.12, 0.62], [0.8, -0.4, -1], 0.1), think)
      if (shrug > 0) toward(h, hand([1.66, 0.76, 0.5], [0.2, -1, -0.5], 0.12), shrug)
      if (ear > 0 && !i) toward(h, hand([1.33, 1.42, 0.2], [1, -0.3, -0.5], 0.05), ear)
      if (point * side > 0) {
        // the arm on that side comes up and out, raised or lowered to the height of what it points at
        const lift = clamp(p.pointLift ?? 0, -0.75, 0.95)
        toward(h, hand([SHOULDER.x + 0.8 * Math.cos(lift), SHOULDER.y + 0.8 * Math.sin(lift), 0.24], [0, -1, -0.3]), Math.abs(point))
      }
      if (sit > 0) toward(h, hand([1.18, 0.05, 0.62], [1, 0.2, -0.6], 0.1), sit * (point * side > 0 ? 1 - Math.abs(point) : 1))
      // (its right hand is the one on this side)
      if (r > 0) toward(h, i ? hand([1, 0.72, 1.1], [0.9, -0.5, -0.4], 0.32) : hand([0.98, 0.46, 1.1], [0.9, -0.3, -0.4], 0.32), r)
      if (i && p.wave > 0) toward(h, hand([1.5 + 0.17 * Math.sin(p.t * 10.5), 1.4 - 0.04 * Math.abs(Math.sin(p.t * 10.5)), 0.12], [1, -0.8, -0.1]), p.wave)
      reach(arm, h, 0.1 * shrug)
    })

    // ---- the hat and the stole ----
    if (!chains.hat || !chains.stole) return
    const dt = last < 0 ? 0 : clamp(p.t - last, 0, 0.05)
    last = p.t
    const faced = root.rotation.y + torso.rotation.y
    const turned = Math.atan2(Math.sin(faced - facedWas), Math.cos(faced - facedWas))
    facedWas = faced
    if (dt > 0) {
      pull(lag, clamp(turned / dt, -6, 6) * 0.16, 70, 7, dt)
      pull(hop, w * Math.sin(th * 2) - 1.4 * give, 120, 8, dt)
    }
    const breeze = 0.05 * Math.sin(p.t * 1.1) + 0.03 * Math.sin(p.t * 2.3 + 1)
    // over to its left, and a little forward; on the Bullet it streams out behind
    const wind = p.wind ?? 0
    const flaps = wind * (0.16 * Math.sin(p.t * 17) + 0.08 * Math.sin(p.t * 29 + 1))
    bend(chains.hat, 2.25 - 0.7 * wind + hop.at * 0.2 + breeze + flaps, 0.25 - 1.75 * wind + lag.at * 1.1)
    // its left leg lifts the end of the stole as that comes forward, and as it sits it lies over it
    const leg = 0.35 * w * Math.max(0, Math.sin(th))
    drop(chains.stole, leg + 1.1 * sit + 0.95 * r, 0.05 * w + hop.at * 0.05 + breeze * 0.25 + flaps * 0.12, breeze * 0.3 - lag.at * 0.16 + flaps * 0.5)
  }
  pose({ walk: 0, phase: 0, t: 0, lookYaw: 0, lookPitch: 0, wave: 0, blink: 0 })

  return {
    root,
    pose,
    /** how high it stands, with its hat */
    top: christmas ? HAT_TOP : HEIGHT * 1.02,
    dispose() {
      made.forEach((d) => d.dispose())
    },
  }
}

export type Figure = ReturnType<typeof createFigure>
