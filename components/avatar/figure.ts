import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"

// A small 3D me, modelled in code: a developer in a black hoodie with three white stripes down each
// sleeve, dark spiky hair and bright blue eyes, drawn cel-shaded with an ink outline. Every part is a simple solid hung on a joint, so the
// figure is posed by turning joints, the way a toy is.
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

const HIPS = 1.15 // from the ground to the hip joints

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

/** The little "</>" on the chest. */
function chestMark() {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 128
  const g = c.getContext("2d")!
  g.clearRect(0, 0, c.width, c.height)
  g.fillStyle = "#ffffff"
  g.font = "700 92px ui-monospace, SFMono-Regular, Menlo, monospace"
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.fillText("</>", 128, 68)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function createFigure() {
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d)
    return d
  }
  const ramp = track(toonRamp())
  const toon = (color: number) => track(new THREE.MeshToonMaterial({ color, gradientMap: ramp }))
  const flat = (color: number) => track(new THREE.MeshBasicMaterial({ color }))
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
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number], outline = OUTLINE) => {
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
  const joint = (parent: THREE.Object3D, at: [number, number, number]) => {
    const g = new THREE.Group()
    g.position.set(...at)
    parent.add(g)
    return g
  }
  const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14)
  const rounded = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r)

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
    part(ankle, rounded(0.3, 0.2, 0.5, 0.09), shoe, [0, -0.04, 0.07])
    part(ankle, rounded(0.32, 0.07, 0.52, 0.03), sole, [0, -0.13, 0.07], 0.02)
    return { thigh, knee }
  })

  // the hoodie
  const torso = joint(hips, [0, 0, 0])
  part(torso, rounded(1.0, 1.06, 0.64, 0.27), hoodie, [0, 0.46, 0])
  part(torso, rounded(0.98, 0.15, 0.62, 0.07), hoodie2, [0, -0.02, 0], 0.02)
  part(torso, rounded(0.56, 0.25, 0.06, 0.03), hoodie2, [0, 0.2, 0.31], 0.015)
  // the hood, gathered behind the neck
  const hood = new THREE.SphereGeometry(0.4, 24, 14)
  hood.scale(1.15, 0.62, 0.85)
  part(torso, hood, hoodie, [0, 0.98, -0.2])
  // drawstrings
  for (const side of [1, -1]) {
    part(torso, new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), flat(0xe9e7f0), [side * 0.11, 0.8, 0.322], 0.012)
    part(torso, new THREE.SphereGeometry(0.035, 10, 8), flat(0xe9e7f0), [side * 0.11, 0.66, 0.325], 0.012)
  }
  const markTex = track(chestMark())
  const mark = new THREE.Mesh(track(new THREE.PlaneGeometry(0.34, 0.17)), track(new THREE.MeshBasicMaterial({ map: markTex, transparent: true })))
  mark.position.set(-0.22, 0.66, 0.322)
  torso.add(mark)
  part(torso, new THREE.CylinderGeometry(0.13, 0.14, 0.22, 16), skin, [0, 1.02, 0])

  // arms: [0] its left, [1] its right (the one that waves)
  const arms = ([1, -1] as const).map((side) => {
    const shoulder = joint(torso, [side * 0.56, 0.86, 0])
    part(shoulder, capsule(0.14, 0.26), hoodie, [0, -0.24, 0])
    const elbow = joint(shoulder, [0, -0.46, 0])
    part(elbow, capsule(0.13, 0.2), hoodie, [0, -0.17, 0])
    // three white stripes down the outside of the sleeve, turned a little to the front so they show
    for (const deg of [46, 61, 76]) {
      const a = (deg * Math.PI) / 180
      part(shoulder, capsule(0.015, 0.3), stripe, [side * 0.143 * Math.sin(a), -0.24, 0.143 * Math.cos(a)], 0)
      part(elbow, capsule(0.014, 0.2), stripe, [side * 0.133 * Math.sin(a), -0.17, 0.133 * Math.cos(a)], 0)
    }
    part(elbow, new THREE.CylinderGeometry(0.135, 0.135, 0.08, 16), hoodie2, [0, -0.35, 0], 0.02)
    part(elbow, new THREE.SphereGeometry(0.13, 16, 12), skin, [0, -0.47, 0.01])
    return { shoulder, elbow, side }
  })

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
  // and up and back over the crown, untidy
  ;[
    [0, 1.12, 0.05, 0.1, 1, 0.5, 0.17, 0.34],
    [-0.32, 1.04, 0, -0.7, 1, 0.3, 0.16, 0.34],
    [0.32, 1.04, 0, 0.75, 1, 0.25, 0.16, 0.34],
    [0, 1.02, -0.35, 0, 0.7, -1, 0.17, 0.36],
    [-0.4, 0.82, -0.3, -0.9, 0.2, -0.6, 0.15, 0.3],
    [0.4, 0.82, -0.3, 0.9, 0.2, -0.6, 0.15, 0.3],
    [-0.58, 0.66, 0.1, -1, -0.5, 0.25, 0.12, 0.26],
    [0.58, 0.66, 0.1, 1, -0.5, 0.25, 0.12, 0.26],
  ].forEach(([x, y, z, dx, dy, dz, r, h]) => spike([x, y, z], [dx, dy, dz], r, h))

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
  for (const side of [1, -1]) {
    const { p, n } = onFace(side * 0.25, 0.17, 0.01)
    const brow = new THREE.Mesh(track(rounded(0.2, 0.045, 0.03, 0.015)), flat(HAIR))
    brow.position.copy(p)
    brow.lookAt(p.clone().add(n))
    brow.rotateZ(side * 0.2)
    face.add(brow)
  }
  {
    const { p, n } = onFace(0, -0.3)
    const mouth = new THREE.Mesh(track(new THREE.TorusGeometry(0.055, 0.013, 6, 14, Math.PI * 0.9)), flat(0x7a2e3a))
    mouth.position.copy(p)
    mouth.lookAt(p.clone().add(n))
    mouth.rotateZ(Math.PI * 1.05)
    face.add(mouth)
  }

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
      const [left, right] = arms
      left.shoulder.rotation.x = m(left.shoulder.rotation.x, -0.8)
      left.elbow.rotation.x = m(left.elbow.rotation.x, -0.9)
      if (p.wave === 0) {
        right.shoulder.rotation.x = m(right.shoulder.rotation.x, -0.3)
        right.elbow.rotation.x = m(right.elbow.rotation.x, -0.55)
      }
    }
  }
  pose({ walk: 0, phase: 0, t: 0, lookYaw: 0, lookPitch: 0, wave: 0, blink: 0 })

  return {
    root,
    pose,
    /** dark ink on a light page; on a dark page the outline is mint, so the figure glows a little */
    setDay(day: boolean) {
      ink.color.set(day ? LASH : 0x5cc49a)
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}

export type Figure = ReturnType<typeof createFigure>
