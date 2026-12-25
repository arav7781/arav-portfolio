import * as THREE from "three"
import type { Body, Kit, Pose } from "./figure"

// What my avatar puts on for Christmas, over its jersey: a Santa hat whose tip flops about as it moves, a
// striped scarf, mittens, and boots with fur round the top. figure.ts dresses it in this while the site is
// dressed for the season (`season` in content/site.ts).

const BERRY = 0xcf1f3c
const PINE = 0x1f7d58
const FUR = 0xfaf7f1
const BOOT = 0x5a3b2c
const BOOT_SOLE = 0x2e1e18
const BLUSH = 0xf08f7e

/** how high the top of the hat stands, in the figure's own units */
export const HAT_TOP = 4.1

const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number) => x * x * (3 - 2 * x)

/** Broad pine stripes with a cream one between, running along the cloth. */
function stripes(along: "u" | "v") {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const g = c.getContext("2d")!
  g.fillStyle = css(PINE)
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = css(FUR)
  if (along === "u") g.fillRect(20, 0, 22, 64)
  else g.fillRect(0, 20, 64, 22)
  return c
}

/**
 * A tapering tube of soft cloth that can be bent over: rings of points along a curve, laid out again each time
 * it is bent, with its ink outline a second one a little fatter and inside out.
 */
function softCone(kit: Kit, parent: THREE.Object3D, o: { length: number; radius: (s: number) => number; colour: number }) {
  const RINGS = 28
  const SIDES = 32
  const surface = (material: THREE.Material, grow: number) => {
    const geo = kit.track(new THREE.BufferGeometry())
    const count = (RINGS + 1) * (SIDES + 1)
    const at = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    const out = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    const faces: number[] = []
    for (let i = 0; i < RINGS; i++)
      for (let j = 0; j < SIDES; j++) {
        const a = i * (SIDES + 1) + j
        const b = a + SIDES + 1
        faces.push(a, b, a + 1, b, b + 1, a + 1)
      }
    geo.setAttribute("position", at)
    geo.setAttribute("normal", out)
    geo.setIndex(faces)
    const mesh = new THREE.Mesh(geo, material)
    mesh.frustumCulled = false
    parent.add(mesh)
    return { at, out, grow }
  }
  const skins = [surface(kit.toon(o.colour), 0), surface(kit.ink, 0.036)]
  const tip = new THREE.Vector3()
  return {
    /** where its end is, after the last bend */
    tip,
    /** bend it over by an angle, towards a point of the compass round it (radians) */
    bend(angle: number, towards: number) {
      const ca = Math.cos(towards), sa = Math.sin(towards)
      let x = 0, y = 0, z = 0
      for (let i = 0; i <= RINGS; i++) {
        const s = i / RINGS
        const lean = angle * smooth(clamp01((s - 0.12) / 0.8))
        const sin = Math.sin(lean), cos = Math.cos(lean)
        if (i) {
          const step = o.length / RINGS
          x += sin * ca * step
          y += cos * step
          z += sin * sa * step
        }
        const r = o.radius(s)
        for (let j = 0; j <= SIDES; j++) {
          const a = (j / SIDES) * Math.PI * 2
          // the way out of the cloth here: round the ring that stands square to the curve
          const u = Math.cos(a), v = Math.sin(a)
          const nx = u * cos * ca - v * sa
          const ny = -u * sin
          const nz = u * cos * sa + v * ca
          const k = i * (SIDES + 1) + j
          for (const skin of skins) {
            const grown = r + skin.grow
            skin.at.setXYZ(k, x + nx * grown, y + ny * grown, z + nz * grown)
            skin.out.setXYZ(k, nx, ny, nz)
          }
        }
      }
      tip.set(x, y, z)
      for (const skin of skins) skin.at.needsUpdate = skin.out.needsUpdate = true
    },
  }
}

/** Dress the figure. What comes back is called with every pose, and moves what hangs loose: the hat's tip and the scarf's ends. */
export function dressForChristmas(kit: Kit, body: Body) {
  const { part, joint, toon, cloth, rounded, capsule, track } = kit
  const { torso, head, arms, ankles } = body
  const pine = toon(PINE)
  const fur = toon(FUR)
  const boot = toon(BOOT)
  const sole = toon(BOOT_SOLE)

  // ---- mittens: a rounded hand, a thumb on the inside of it, and a cuff of fur ----
  for (const { elbow, side } of arms) {
    const hand = new THREE.SphereGeometry(0.135, 18, 14)
    hand.scale(0.95, 1.14, 0.9)
    part(elbow, hand, pine, [0, -0.49, 0.01])
    part(elbow, new THREE.SphereGeometry(0.056, 12, 10), pine, [side * -0.1, -0.45, 0.07], 0.024)
    const cuff = new THREE.TorusGeometry(0.115, 0.05, 10, 22)
    cuff.rotateX(Math.PI / 2)
    part(elbow, cuff, fur, [0, -0.37, 0], 0.026)
  }

  // ---- the boots ----
  ankles.forEach((ankle) => {
    part(ankle, new THREE.CylinderGeometry(0.17, 0.165, 0.26, 18), boot, [0, 0.1, -0.02])
    part(ankle, rounded(0.33, 0.22, 0.52, 0.1), boot, [0, -0.04, 0.07])
    part(ankle, rounded(0.35, 0.07, 0.54, 0.03), sole, [0, -0.13, 0.07], 0.02)
    const top = new THREE.TorusGeometry(0.15, 0.07, 12, 24)
    top.rotateX(Math.PI / 2)
    part(ankle, top, fur, [0, 0.24, -0.02], 0.03)
  })

  // ---- the scarf ----
  const round = new THREE.TorusGeometry(0.34, 0.12, 14, 36)
  round.rotateX(Math.PI / 2)
  round.scale(1.16, 0.9, 1.02)
  const wrap = part(torso, round, cloth(stripes("u"), [11, 1]), [0, 0.985, 0])
  wrap.rotation.x = 0.06
  const wool = cloth(stripes("v"), [1, 2])
  /** an end of it: two lengths of cloth, the second hung from the first, and a fringe */
  const end = (at: [number, number, number], long: number) => {
    const upper = joint(torso, at)
    part(upper, rounded(0.2, long, 0.08, 0.038), wool, [0, -long / 2, 0], 0.026)
    const lower = joint(upper, [0, -long + 0.03, 0])
    part(lower, rounded(0.205, long, 0.08, 0.038), wool, [0, -long / 2, 0], 0.026)
    for (const x of [-0.07, -0.023, 0.023, 0.07]) part(lower, capsule(0.016, 0.06), fur, [x, -long - 0.03, 0], 0.014)
    return { upper, lower }
  }
  // both are thrown back over its left shoulder, clear of the number, and stream out behind it
  const ends = [end([0.4, 0.98, -0.2], 0.26), end([0.32, 0.96, -0.3], 0.22)]

  // ---- the hat ----
  const hat = joint(head, [0, 0.86, -0.03])
  hat.rotation.x = -0.2 // back on the head, so the fringe shows under it
  const cone = softCone(kit, hat, {
    length: 1.36,
    colour: BERRY,
    // full round the head, then in quickly, so it is thin by the time it turns over and does not fold into itself
    radius: (s) => 0.08 + 0.54 * Math.pow(1 - s, 1.75) + 0.06 * Math.sin(Math.PI * clamp01(s * 2)),
  })
  const brim = new THREE.TorusGeometry(0.61, 0.125, 14, 44)
  brim.rotateX(Math.PI / 2)
  brim.scale(1, 1.12, 0.97)
  part(hat, brim, fur, [0, 0.01, 0], 0.03)
  const pom = part(hat, new THREE.SphereGeometry(0.155, 20, 16), fur, [0, 0, 0], 0.034)

  // ---- a little colour in its cheeks ----
  const blush = track(new THREE.MeshBasicMaterial({ color: BLUSH, transparent: true, opacity: 0.5, depthWrite: false }))
  for (const s of [1, -1]) {
    const { p, n } = body.onFace(s * 0.37, -0.2, 0.004)
    const cheek = new THREE.Mesh(track(new THREE.CircleGeometry(0.075, 24)), blush)
    cheek.position.copy(p)
    cheek.lookAt(p.clone().add(n))
    cheek.scale.set(1.25, 0.8, 1)
    body.face.add(cheek)
  }

  // ---- what hangs loose ----
  // The hat's tip and the scarf's ends are on springs: they are left behind when the head turns, swing past,
  // and settle, and they bounce with each step.
  const lag = { at: 0, v: 0 } // how far the tip trails behind the turn of the head
  const hop = { at: 0, v: 0 } // up and down
  const pull = (s: { at: number; v: number }, to: number, stiff: number, drag: number, dt: number) => {
    s.v += ((to - s.at) * stiff - s.v * drag) * dt
    s.at += s.v * dt
  }
  let last = -1
  let facedWas = 0
  return (p: Pose, faced: number) => {
    const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, p.t - last))
    last = p.t
    const turned = Math.atan2(Math.sin(faced - facedWas), Math.cos(faced - facedWas))
    facedWas = faced
    const step = p.walk * Math.sin(p.phase * Math.PI * 4)
    if (dt > 0) {
      const turning = Math.max(-6, Math.min(6, turned / dt))
      pull(lag, turning * 0.16, 70, 7, dt)
      pull(hop, step, 120, 8, dt)
    }
    const breeze = 0.05 * Math.sin(p.t * 1.1) + 0.03 * Math.sin(p.t * 2.3 + 1)
    // over to its left, and a little forward
    cone.bend(2.3 + hop.at * 0.24 + breeze, 0.28 + lag.at * 1.1)
    pom.position.copy(cone.tip)
    ends.forEach(({ upper, lower }, i) => {
      const flap = hop.at * 0.2 + breeze * 1.8 * (1 + 0.4 * i)
      upper.rotation.set(0.3 + 0.5 * p.walk, 0.35, 1.05 - 0.3 * i + flap - lag.at * 0.5)
      lower.rotation.set(0.1 + 0.2 * p.walk, 0, -0.35 + flap * 1.7 - lag.at * 0.7)
    })
  }
}
