import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { dressForChristmas, HAT_TOP } from "./christmas"
import { jersey } from "./jersey"

// A small 3D me, modelled in code: a developer in a Bulls 23 jersey over a black hoodie with three white
// stripes down each sleeve, with dark spiky hair and bright blue eyes, drawn cel-shaded with an ink outline.
// Every part is a simple solid hung on a joint, so the figure is posed by turning joints, the way a toy is.
// At Christmas it puts on a hat, a muffler, mittens and boots as well (christmas.ts).
//
// Axes: +X is the figure's left (the viewer's right when it faces you), +Y is up, +Z is where it faces.
// Its feet stand on y = 0. It is about HEIGHT units tall and WIDTH units across the shoulders.

export const HEIGHT = 3.45
export const WIDTH = 1.55

const SKIN = 0xf3cfb6
const HAIR = 0x1b1e30
const HOODIE = 0x1e1c27
const HOODIE_2 = 0x2d2a38
const JEANS = 0x2e3a5c
const SHOE = 0xf6f6f8
const SOLE = 0xb84c2a
const IRIS = 0x2aa8ff
const LASH = 0x15131d

export const HIPS = 1.15 // from the ground to the hip joints
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number) => x * x * (3 - 2 * x)

export type Pose = {
  /** 0 standing, 1 walking */
  walk: number
  /** where in the stride, 0..1 */
  phase: number
  /** seconds, for the small movements of standing */
  t: number
  /** where the head is turned, in radians: + to its left, + down */
  lookYaw: number
  lookPitch: number
  /** 0..1, how far into a wave the right arm is */
  wave: number
  /** 0..1, the eyes closing */
  blink: number
  /** 0..1, down on one knee: its left foot planted in front, its right knee on the ground */
  kneel?: number
  /** 0..1, on the Bullet: sitting, with both hands on the bars */
  ride?: number
  /** 0..1, the wind of the ride, in what hangs loose */
  wind?: number
  // ---- in conversation (the crew's window acts through the avatar: walker.ts, components/site/crew) ----
  /** 0..1, the mouth open, as it talks */
  mouth?: number
  /** 0..1, its right hand to its chin and the other folded under it: thinking */
  think?: number
  /** 0..1, both forearms up in front, moving as it explains */
  talk?: number
  /** 0..1, both hands out with the palms up: it does not know */
  shrug?: number
  /** 0..1, its left hand cupped behind its ear: listening to a voice */
  ear?: number
  /** -1..1, the brows up (curious, listening) or down (puzzled) */
  brow?: number
  /** radians, the head tipped to one side, + to its left */
  tilt?: number
  /** -1..1, an arm out pointing at something: + with its left arm, to its left; - with its right, to its right */
  point?: number
  /** radians, how far above (+) or below (-) the shoulder the thing pointed at is */
  pointLift?: number
}

/** What the figure's parts are made with, for the clothes that are made elsewhere (christmas.ts). */
export type Kit = {
  /** hang a solid on a joint, with its ink outline */
  part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], at: [number, number, number], outline?: number): THREE.Mesh
  joint(parent: THREE.Object3D, at: [number, number, number]): THREE.Group
  toon(color: number): THREE.Material
  /** a drawing as cloth, shaded in the same three tones as everything else */
  cloth(drawing: HTMLCanvasElement, repeat?: [number, number]): THREE.Material
  capsule(r: number, len: number): THREE.BufferGeometry
  rounded(w: number, h: number, d: number, r: number): THREE.BufferGeometry
  /** dispose of this with the figure */
  track<T extends { dispose(): void }>(d: T): T
  ink: THREE.Material
}
/** The joints that clothes are hung on. */
export type Body = {
  torso: THREE.Object3D
  head: THREE.Object3D
  face: THREE.Object3D
  arms: { shoulder: THREE.Object3D; elbow: THREE.Object3D; side: 1 | -1 }[]
  ankles: THREE.Object3D[]
  /** a point on the front of the head, and the way out of it there */
  onFace(x: number, y: number, lift?: number): { p: THREE.Vector3; n: THREE.Vector3 }
}

/** Three flat tones, for the cel shading. */
function toonRamp() {
  const data = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255])
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

export function createFigure({ christmas = false }: { christmas?: boolean } = {}) {
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d)
    return d
  }
  const ramp = track(toonRamp())
  const toon = (color: number) => track(new THREE.MeshToonMaterial({ color, gradientMap: ramp }))
  const flat = (color: number) => track(new THREE.MeshBasicMaterial({ color }))
  const cloth: Kit["cloth"] = (drawing, repeat = [1, 1]) => {
    const map = track(new THREE.CanvasTexture(drawing))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(...repeat)
    return track(new THREE.MeshToonMaterial({ map, gradientMap: ramp }))
  }
  /** the ink outline: each solid is drawn again, a little bigger and inside out, in one colour */
  const ink = track(new THREE.MeshBasicMaterial({ color: LASH, side: THREE.BackSide }))
  const OUTLINE = 0.034

  const skin = toon(SKIN)
  const hair = toon(HAIR)
  const hoodie = toon(HOODIE)
  const hoodie2 = toon(HOODIE_2)
  const stripe = toon(0xf6f6f8)
  const jeans = toon(JEANS)
  const shoe = toon(SHOE)
  const sole = toon(SOLE)

  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  const half = new THREE.Vector3()
  /** Hang a solid on a joint, with its outline. */
  const part: Kit["part"] = (parent, geo, mat, at, outline = OUTLINE) => {
    track(geo)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(...at)
    parent.add(mesh)
    if (outline > 0) {
      geo.computeBoundingBox()
      box.copy(geo.boundingBox!)
      box.getCenter(centre)
      box.getSize(half).multiplyScalar(0.5)
      const s = new THREE.Vector3(1 + outline / Math.max(half.x, 1e-3), 1 + outline / Math.max(half.y, 1e-3), 1 + outline / Math.max(half.z, 1e-3))
      const hull = new THREE.Mesh(geo, ink)
      hull.scale.copy(s)
      // grown about the middle of the solid, not about its origin
      hull.position.set(centre.x * (1 - s.x), centre.y * (1 - s.y), centre.z * (1 - s.z))
      mesh.add(hull)
    }
    return mesh
  }
  const joint: Kit["joint"] = (parent, at) => {
    const g = new THREE.Group()
    g.position.set(...at)
    parent.add(g)
    return g
  }
  const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14)
  const rounded = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r)
  const kit: Kit = { part, joint, toon, cloth, capsule, rounded, track, ink }

  // ---- the figure ----
  const root = new THREE.Group()
  root.name = "avatar"
  const hips = joint(root, [0, HIPS, 0])

  // legs
  const legs = ([1, -1] as const).map((side) => {
    const thigh = joint(hips, [side * 0.19, 0, 0])
    part(thigh, capsule(0.15, 0.36), jeans, [0, -0.3, 0])
    const knee = joint(thigh, [0, -0.52, 0])
    part(knee, capsule(0.14, 0.26), jeans, [0, -0.24, 0])
    const ankle = joint(knee, [0, -0.47, 0])
    if (!christmas) {
      part(ankle, rounded(0.3, 0.2, 0.5, 0.09), shoe, [0, -0.04, 0.07])
      part(ankle, rounded(0.32, 0.07, 0.52, 0.03), sole, [0, -0.13, 0.07], 0.02)
    }
    return { thigh, knee, ankle }
  })

  const torso = joint(hips, [0, 0, 0])
  part(torso, new THREE.CylinderGeometry(0.13, 0.14, 0.22, 16), skin, [0, 1.02, 0])
  // arms: [0] its left, [1] its right (the one that waves)
  const arms = ([1, -1] as const).map((side) => {
    const shoulder = joint(torso, [side * 0.56, 0.86, 0])
    return { shoulder, elbow: joint(shoulder, [0, -0.46, 0]), side }
  })

  // the jersey, and what shows of the hoodie under it: its hem, its sleeves, and its hood
  part(torso, rounded(1.0, 1.06, 0.64, 0.27), jersey(kit), [0, 0.46, 0])
  part(torso, rounded(0.98, 0.15, 0.62, 0.07), hoodie2, [0, -0.04, 0], 0.02)
  for (const { shoulder, elbow, side } of arms) {
    part(shoulder, capsule(0.14, 0.26), hoodie, [0, -0.24, 0])
    part(elbow, capsule(0.13, 0.2), hoodie, [0, -0.17, 0])
    // three white stripes down the outside of the sleeve, turned a little to the front so they show
    for (const deg of [46, 61, 76]) {
      const a = (deg * Math.PI) / 180
      part(shoulder, capsule(0.015, 0.3), stripe, [side * 0.143 * Math.sin(a), -0.24, 0.143 * Math.cos(a)], 0)
      part(elbow, capsule(0.014, 0.2), stripe, [side * 0.133 * Math.sin(a), -0.17, 0.133 * Math.cos(a)], 0)
    }
    part(elbow, new THREE.CylinderGeometry(0.135, 0.135, 0.08, 16), hoodie2, [0, -0.35, 0], 0.02)
    if (!christmas) part(elbow, new THREE.SphereGeometry(0.13, 16, 12), skin, [0, -0.47, 0.01])
  }
  if (!christmas) {
    // the hood, gathered behind the neck
    const hood = new THREE.SphereGeometry(0.4, 24, 14)
    hood.scale(1.15, 0.62, 0.85)
    part(torso, hood, hoodie, [0, 0.98, -0.2])
    // drawstrings
    for (const side of [1, -1]) {
      part(torso, new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), flat(0xe9e7f0), [side * 0.11, 0.86, 0.322], 0.012)
      part(torso, new THREE.SphereGeometry(0.035, 10, 8), flat(0xe9e7f0), [side * 0.11, 0.77, 0.325], 0.012)
    }
  }

  // the head
  const head = joint(torso, [0, 1.1, 0])
  head.scale.setScalar(1.1) // a chibi's head: a little too big, on purpose
  const skull = new THREE.SphereGeometry(0.62, 40, 30)
  skull.scale(1, 0.95, 0.93)
  part(head, skull, skin, [0, 0.56, 0])
  for (const side of [1, -1]) {
    const ear = new THREE.SphereGeometry(0.12, 12, 10)
    ear.scale(0.55, 1, 0.8)
    part(head, ear, skin, [side * 0.61, 0.5, -0.02], 0.02)
  }
  // hair: a cap over the crown and the back, and spikes
  const cap = new THREE.SphereGeometry(0.67, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.56)
  const capMesh = part(head, cap, hair, [0, 0.6, -0.03])
  capMesh.rotation.x = -0.32
  const back = new THREE.SphereGeometry(0.62, 32, 20)
  back.scale(1.04, 0.92, 0.9)
  part(head, back, hair, [0, 0.55, -0.12])
  const spike = (at: [number, number, number], dir: [number, number, number], r: number, h: number) => {
    const geo = new THREE.ConeGeometry(r, h, 10)
    geo.translate(0, h / 2, 0) // its base at the joint, its tip along +Y
    const mesh = part(head, geo, hair, at, 0.022)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize())
  }
  // the fringe, falling over the forehead
  ;[
    [-0.42, 0.86, 0.36, -0.35, -1, 0.55, 0.15, 0.42],
    [-0.24, 0.92, 0.44, -0.15, -1, 0.6, 0.15, 0.46],
    [-0.05, 0.94, 0.47, 0.05, -1, 0.65, 0.16, 0.5],
    [0.15, 0.93, 0.45, 0.2, -1, 0.6, 0.15, 0.44],
    [0.34, 0.88, 0.4, 0.35, -1, 0.55, 0.14, 0.4],
  ].forEach(([x, y, z, dx, dy, dz, r, h]) => spike([x, y, z], [dx, dy, dz], r, h))
  // and up and back over the crown, untidy (a hat keeps those down)
  ;[
    [0, 1.12, 0.05, 0.1, 1, 0.5, 0.17, 0.34],
    [-0.32, 1.04, 0, -0.7, 1, 0.3, 0.16, 0.34],
    [0.32, 1.04, 0, 0.75, 1, 0.25, 0.16, 0.34],
    [0, 1.02, -0.35, 0, 0.7, -1, 0.17, 0.36],
    [-0.4, 0.82, -0.3, -0.9, 0.2, -0.6, 0.15, 0.3],
    [0.4, 0.82, -0.3, 0.9, 0.2, -0.6, 0.15, 0.3],
    [-0.58, 0.66, 0.1, -1, -0.5, 0.25, 0.12, 0.26],
    [0.58, 0.66, 0.1, 1, -0.5, 0.25, 0.12, 0.26],
  ].forEach(([x, y, z, dx, dy, dz, r, h]) => (christmas && y > 0.7 ? null : spike([x, y, z], [dx, dy, dz], r, h)))

  // the face: big anime eyes, brows and a small mouth, laid on the front of the head
  const face = joint(head, [0, 0.56, 0])
  const onFace = (x: number, y: number, lift = 0) => {
    // a point on the front of the (squashed) skull, and the way out of it there
    const n = new THREE.Vector3(x / 0.62, y / 0.59, 0)
    n.z = Math.sqrt(Math.max(0.02, 1 - n.x * n.x - n.y * n.y))
    const p = new THREE.Vector3(n.x * 0.62, n.y * 0.59, n.z * 0.577 + 0.012 + lift)
    return { p, n: new THREE.Vector3(n.x / 0.62, n.y / 0.59, n.z / 0.577).normalize() }
  }
  const disc = (parent: THREE.Object3D, r: number, color: number, sx: number, sy: number, at: [number, number, number]) => {
    const m = new THREE.Mesh(track(new THREE.CircleGeometry(r, 28)), flat(color))
    m.scale.set(sx, sy, 1)
    m.position.set(...at)
    parent.add(m)
    return m
  }
  const eyes = ([1, -1] as const).map((side) => {
    const { p, n } = onFace(side * 0.24, -0.06)
    const eye = new THREE.Group()
    eye.position.copy(p)
    eye.lookAt(p.clone().add(n))
    face.add(eye)
    const lid = new THREE.Group() // what blinks
    eye.add(lid)
    disc(lid, 0.11, 0xffffff, 1, 1.25, [0, 0, 0])
    disc(lid, 0.082, IRIS, 1, 1.28, [side * -0.01, -0.012, 0.002])
    disc(lid, 0.04, 0x0b1a3a, 1, 1.25, [side * -0.01, -0.02, 0.004])
    disc(lid, 0.026, 0xffffff, 1, 1, [side * -0.035, 0.035, 0.006])
    // the upper lash line
    const lash = new THREE.Mesh(track(rounded(0.27, 0.045, 0.02, 0.01)), flat(LASH))
    lash.position.set(side * 0.01, 0.13, 0.008)
    lash.rotation.z = side * -0.18
    lid.add(lash)
    return lid
  })
  const brows = ([1, -1] as const).map((side) => {
    const { p, n } = onFace(side * 0.25, 0.17, 0.01)
    const brow = new THREE.Mesh(track(rounded(0.2, 0.045, 0.03, 0.015)), flat(HAIR))
    brow.position.copy(p)
    brow.lookAt(p.clone().add(n))
    brow.rotateZ(side * 0.2)
    face.add(brow)
    return { brow, y: p.y, side }
  })
  // the mouth: a small smile when it is shut, and an open oval when it talks
  let smile: THREE.Mesh
  let open: THREE.Mesh
  {
    const { p, n } = onFace(0, -0.3)
    smile = new THREE.Mesh(track(new THREE.TorusGeometry(0.055, 0.013, 6, 14, Math.PI * 0.9)), flat(0x7a2e3a))
    smile.position.copy(p)
    smile.lookAt(p.clone().add(n))
    smile.rotateZ(Math.PI * 1.05)
    face.add(smile)
    const q = onFace(0, -0.32, 0.004)
    open = new THREE.Mesh(track(new THREE.CircleGeometry(0.068, 28)), flat(0x5c1d2b))
    open.position.copy(q.p)
    open.lookAt(q.p.clone().add(q.n))
    open.visible = false
    face.add(open)
    // the tongue, low in the open mouth
    const tongue = new THREE.Mesh(track(new THREE.CircleGeometry(0.04, 20)), flat(0xd9707a))
    tongue.scale.set(1.2, 0.6, 1)
    tongue.position.set(0, -0.035, 0.002)
    open.add(tongue)
  }

  const sway = christmas ? dressForChristmas(kit, { torso, head, face, arms, ankles: legs.map((l) => l.ankle), onFace }) : null

  // ---- posing ----
  const pose = (p: Pose) => {
    const th = p.phase * Math.PI * 2
    const w = p.walk
    // legs swing from the hip and bend at the knee as they come through
    legs.forEach(({ thigh, knee }, i) => {
      const a = th + (i ? Math.PI : 0)
      thigh.rotation.x = -0.55 * w * Math.sin(a)
      knee.rotation.x = w * (0.12 + 0.6 * Math.max(0, Math.sin(a - 0.9)))
    })
    // a step lifts the body twice a stride; standing, it breathes
    hips.position.y = HIPS + 0.05 * w * Math.abs(Math.cos(th)) - 0.03 * w
    torso.rotation.y = 0.09 * w * Math.sin(th)
    torso.rotation.x = 0.06 * w
    torso.scale.y = 1 + (1 - w) * 0.012 * Math.sin(p.t * 2.1)
    // arms swing against the legs; the right one may wave instead
    arms.forEach(({ shoulder, elbow, side }, i) => {
      const a = th + (i ? 0 : Math.PI)
      const swing = -0.45 * w * Math.sin(a)
      const rest = side * (0.1 + 0.015 * Math.sin(p.t * 1.3))
      if (i === 1 && p.wave > 0) {
        const up = p.wave
        // up and out to the side, and the forearm waves from the elbow
        shoulder.rotation.set(-0.15 * up, 0, side * 2.55 * up + rest * (1 - up))
        elbow.rotation.set(-0.2 * up, 0, side * up * (0.3 + 0.5 * Math.sin(p.t * 11)))
      } else {
        shoulder.rotation.set(swing, 0, rest)
        elbow.rotation.set(-0.3 - 0.3 * w, 0, 0)
      }
    })
    // the head looks where it is told, a little against the body's twist
    head.rotation.y = p.lookYaw - torso.rotation.y
    head.rotation.x = p.lookPitch - torso.rotation.x * 0.5
    head.rotation.z = (1 - w) * 0.03 * Math.sin(p.t * 0.7)
    eyes.forEach((lid) => (lid.scale.y = Math.max(0.08, 1 - p.blink)))

    // ---- in conversation: each gesture is a pose the arms are drawn towards, by how far into it it is ----
    const toward = (e: THREE.Euler, w: number, x: number, y: number, z: number) => {
      if (w <= 0) return
      e.x += (x - e.x) * w
      e.y += (y - e.y) * w
      e.z += (z - e.z) * w
    }
    const [left, right] = arms
    const talk = p.talk ?? 0
    if (talk > 0) {
      // Talking with its hands, the way a teacher does: it moves between three gestures every few seconds,
      // easing from one to the next. Beats: both forearms up in front, moving with the words. Showing: one
      // hand out to the side, palm open, as if to say "this here" (the hands take turns). Spreading: both
      // hands apart, "the whole of it".
      const SEG = 2.7
      const cyc = p.t / SEG
      const seg = Math.floor(cyc)
      const blend = smooth(clamp01((cyc - seg) / 0.3))
      const gesture = (g: number, side: 1 | -1, i: number, s: number): [number, number, number, number] => {
        const kind = ((g % 3) + 3) % 3
        if (kind === 1 && i === ((g >> 1) & 1))
          return [-0.55 + 0.06 * Math.sin(s), side * (0.55 + 0.08 * Math.sin(s * 0.8)), side * (0.95 + 0.08 * Math.sin(s * 1.1)), -0.65 - 0.12 * Math.sin(s * 1.4)]
        if (kind === 2) return [-0.5 + 0.08 * Math.sin(s), side * (0.75 + 0.1 * Math.sin(s * 0.9)), side * (0.55 + 0.1 * Math.sin(s * 0.7)), -0.95 - 0.15 * Math.sin(s * 1.3)]
        return [-0.6 + 0.16 * Math.sin(s), side * (-0.1 + 0.4 * Math.sin(s * 0.7 + 1)), side * 0.18, -1.35 - 0.3 * Math.sin(s * 1.35 + 0.5)]
      }
      arms.forEach(({ shoulder, elbow, side }, i) => {
        if (i === 1 && p.wave > 0) return
        // each hand on its own slow beat, so the two never move as one
        const s = p.t * (i ? 2.3 : 1.8) + i * 1.9
        const a = gesture(seg - 1, side, i, s)
        const b = gesture(seg, side, i, s)
        const m = (k: number) => a[k] + (b[k] - a[k]) * blend
        // the turn about the upright (y) swings the bent forearm in and out across the body
        toward(shoulder.rotation, talk, m(0), m(1), m(2))
        toward(elbow.rotation, talk, m(3), 0, 0)
      })
    }
    const think = p.think ?? 0
    if (think > 0) {
      // the right hand up to the chin, the left arm folded across the waist under its elbow
      toward(right.shoulder.rotation, think, -0.95, 0.0, 0.5)
      toward(right.elbow.rotation, think, -2.2, -0.2, 0.45)
      toward(left.shoulder.rotation, think, -0.25, -0.75, -0.12)
      toward(left.elbow.rotation, think, -1.55, 0, 0)
    }
    const shrug = p.shrug ?? 0
    if (shrug > 0)
      arms.forEach(({ shoulder, elbow, side }) => {
        toward(shoulder.rotation, shrug, -0.12, side * 0.85, side * 0.5)
        toward(elbow.rotation, shrug, -1.4, 0, 0)
      })
    const ear = p.ear ?? 0
    if (ear > 0) {
      toward(left.shoulder.rotation, ear, -0.12, 0, left.side * 2.25)
      toward(left.elbow.rotation, ear, 0, 0, left.side * 1.3)
    }
    const point = p.point ?? 0
    if (point !== 0) {
      // the arm on that side comes up and out, nearly straight, the hand a little above the shoulder
      const arm = point > 0 ? left : right
      if (!(arm === right && p.wave > 0)) {
        const w = Math.abs(point)
        // raised or lowered to the height of what it points at, a little forward of its body
        const lift = Math.max(-0.75, Math.min(0.95, p.pointLift ?? 0))
        toward(arm.shoulder.rotation, w, -0.35, 0, arm.side * (1.5 + lift))
        toward(arm.elbow.rotation, w, -0.2, 0, arm.side * 0.1)
      }
    }
    // the shoulders come up in a shrug
    arms.forEach(({ shoulder }) => (shoulder.position.y = 0.86 + 0.07 * shrug))
    head.rotation.z += (p.tilt ?? 0) + 0.14 * shrug + 0.1 * think - 0.12 * ear
    const browUp = (p.brow ?? 0) + 0.6 * shrug
    brows.forEach(({ brow, y }) => (brow.position.y = y + 0.035 * browUp))
    const mouth = p.mouth ?? 0
    smile.visible = mouth < 0.1
    open.visible = !smile.visible
    open.scale.set(0.72 + 0.28 * mouth, 0.22 + 0.78 * mouth, 1)

    // down on one knee, to look at something low: the hips drop, the left thigh comes up level with the
    // shin straight down under it, the right knee goes to the ground, and the left forearm rests on the knee
    const k = p.kneel ?? 0
    if (k > 0) {
      const m = (a: number, b: number) => a + (b - a) * k
      const [front, back] = legs
      front.thigh.rotation.x = m(front.thigh.rotation.x, -1.4)
      front.knee.rotation.x = m(front.knee.rotation.x, 1.4)
      back.thigh.rotation.x = m(back.thigh.rotation.x, 0.12)
      back.knee.rotation.x = m(back.knee.rotation.x, 1.45)
      hips.position.y = m(hips.position.y, HIPS - 0.45)
      torso.rotation.x = m(torso.rotation.x, 0.2)
      head.rotation.x = m(head.rotation.x, p.lookPitch - 0.1)
      left.shoulder.rotation.x = m(left.shoulder.rotation.x, -0.8)
      left.elbow.rotation.x = m(left.elbow.rotation.x, -0.9)
      if (p.wave === 0) {
        right.shoulder.rotation.x = m(right.shoulder.rotation.x, -0.3)
        right.elbow.rotation.x = m(right.elbow.rotation.x, -0.55)
      }
    }

    // on the Bullet: it sits upright, its boots on the pegs and its hands on the bars. Its left leg is behind the tank
    const r = p.ride ?? 0
    legs[0].thigh.visible = r < 0.5
    if (r > 0) {
      const m = (a: number, b: number) => a + (b - a) * r
      legs.forEach(({ thigh, knee }) => {
        thigh.rotation.x = m(thigh.rotation.x, -0.98)
        knee.rotation.x = m(knee.rotation.x, 1.12)
      })
      torso.rotation.x = m(torso.rotation.x, 0.13)
      arms.forEach(({ shoulder, elbow, side }) => {
        // (its right hand is the one on this side)
        toward(shoulder.rotation, r, side < 0 ? -1.12 : -0.92, side * -0.12, side * 0.06)
        toward(elbow.rotation, r, side < 0 ? -0.62 : -0.74, 0, 0)
      })
      head.rotation.x = m(head.rotation.x, p.lookPitch - 0.08)
    }
    sway?.(p, root.rotation.y + p.lookYaw)
  }
  pose({ walk: 0, phase: 0, t: 0, lookYaw: 0, lookPitch: 0, wave: 0, blink: 0 })

  return {
    root,
    pose,
    /** how high it stands, with its hair or its hat */
    top: christmas ? HAT_TOP : HEIGHT * 1.04,
    /** dark ink on a light page; on a dark page the outline is mint, so the figure glows a little */
    setDay(day: boolean) {
      // by night its outline is light: mint, or at Christmas the pale blue of snow under the moon
      ink.color.set(day ? LASH : christmas ? 0xbcd3ec : 0x5cc49a)
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}

export type Figure = ReturnType<typeof createFigure>
