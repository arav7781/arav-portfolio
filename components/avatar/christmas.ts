import * as THREE from "three"
import type { Body, Kit, Pose } from "./figure"

// What my avatar puts on for Christmas, over its jersey: a Santa hat whose tip flops about as it moves, a long
// beige muffler looped loosely round its neck with one end hanging down in front, mittens, and boots with fur
// round the top. figure.ts dresses it in this while the site is dressed for the season (`season` in content/site.ts).

const BERRY = 0xcf1f3c
const PINE = 0x1f7d58
const FUR = 0xfaf7f1
const BOOT = 0x5a3b2c
const BOOT_SOLE = 0x2e1e18
const BLUSH = 0xf08f7e
const STOLE = "#dccab9"
const STOLE_LIT = "#e9dccf"
const STOLE_FOLD = "#b39a87"

/** how high the top of the hat stands, in the figure's own units */
export const HAT_TOP = 4.1

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * Soft cloth: a skin over rings of points along a line, laid out again each time that it moves, and its ink outline, a
 * second one a little fatter and inside out. `section` is the shape of a ring at s along the line (0 to 1): how far
 * across and how far out of the cloth its edge is at the angle a.
 */
function softCloth(kit: Kit, parent: THREE.Object3D, o: { rings: number; sides: number; material: THREE.Material; ink: number; section: (s: number, a: number) => [across: number, out: number] }) {
  const { rings, sides, section } = o
  const count = (rings + 1) * (sides + 1)
  const surface = (material: THREE.Material, grow: number) => {
    const geo = kit.track(new THREE.BufferGeometry())
    const at = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    const uv = new Float32Array(count * 2)
    const faces: number[] = []
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j <= sides; j++) {
        const a = i * (sides + 1) + j, b = a + sides + 1
        uv.set([j / sides, i / rings], a * 2)
        if (i < rings && j < sides) faces.push(a, b, a + 1, b, b + 1, a + 1)
      }
    geo.setAttribute("position", at)
    geo.setAttribute("normal", normal)
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
    geo.setIndex(faces)
    const mesh = new THREE.Mesh(geo, material)
    mesh.frustumCulled = false
    parent.add(mesh)
    return { at, normal, grow }
  }
  const skins = [surface(o.material, 0), surface(kit.ink, o.ink)]
  // each ring, and the way out of the cloth at every point of it
  const rim = new Float32Array(count * 4)
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= sides; j++) {
      const s = i / rings, a = (j / sides) * Math.PI * 2
      const [u, v] = section(s, a), p = section(s, a - 0.02), q = section(s, a + 0.02)
      const nu = q[1] - p[1], nv = p[0] - q[0], n = Math.hypot(nu, nv) || 1
      rim.set([u, v, nu / n, nv / n], (i * (sides + 1) + j) * 4)
    }
  const at = new THREE.Vector3(), across = new THREE.Vector3(), out = new THREE.Vector3(), way = new THREE.Vector3()
  return {
    /** Lay it along a line: `line` says for each ring, from the first to the last, where that is and which way its cloth lies there. */
    lay(line: (s: number, at: THREE.Vector3, across: THREE.Vector3, out: THREE.Vector3) => void) {
      for (let i = 0; i <= rings; i++) {
        line(i / rings, at, across, out)
        way.crossVectors(out, across).multiplyScalar(i < rings - 1 ? 0 : 1) // (the outline goes on past its end, along the hem)
        for (let j = 0; j <= sides; j++) {
          const k = i * (sides + 1) + j
          const u = rim[k * 4], v = rim[k * 4 + 1], nu = rim[k * 4 + 2], nv = rim[k * 4 + 3]
          const nx = across.x * nu + out.x * nv, ny = across.y * nu + out.y * nv, nz = across.z * nu + out.z * nv
          for (const skin of skins) {
            const x = (nx + way.x) * skin.grow, y = (ny + way.y) * skin.grow, z = (nz + way.z) * skin.grow
            skin.at.setXYZ(k, at.x + across.x * u + out.x * v + x, at.y + across.y * u + out.y * v + y, at.z + across.z * u + out.z * v + z)
            skin.normal.setXYZ(k, nx, ny, nz)
          }
        }
      }
      for (const skin of skins) skin.at.needsUpdate = skin.normal.needsUpdate = true
    },
  }
}

/** A tapering tube of soft cloth that can be bent over: the hat. */
function softCone(kit: Kit, parent: THREE.Object3D, o: { length: number; radius: (s: number) => number; colour: number }) {
  const RINGS = 28
  const cloth = softCloth(kit, parent, {
    rings: RINGS,
    sides: 32,
    material: kit.toon(o.colour),
    ink: 0.036,
    section: (s, a) => [o.radius(s) * Math.cos(a), o.radius(s) * Math.sin(a)],
  })
  const tip = new THREE.Vector3()
  return {
    /** where its end is, after the last bend */
    tip,
    /** bend it over by an angle, towards a point of the compass round it (radians) */
    bend(angle: number, towards: number) {
      const ca = Math.cos(towards), sa = Math.sin(towards)
      tip.set(0, 0, 0)
      cloth.lay((s, at, across, out) => {
        const lean = angle * smooth(clamp01((s - 0.12) / 0.8))
        const sin = Math.sin(lean), cos = Math.cos(lean)
        if (s > 0) tip.add(at.set(sin * ca, cos, sin * sa).multiplyScalar(o.length / RINGS))
        at.copy(tip)
        across.set(cos * ca, -sin, cos * sa)
        out.set(-sa, 0, ca)
      })
    },
  }
}

/** The cloth of the muffler: plain, with the lines of its folds along it. `lines` says how far round it each of them is, 0 to 1, and how heavy. */
function folds(lines: [at: number, weight: number][]) {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 8
  const g = c.getContext("2d")!
  g.fillStyle = STOLE
  g.fillRect(0, 0, 256, 8)
  for (const [at, weight] of lines) {
    g.fillStyle = STOLE_LIT
    g.fillRect(at * 256 + weight, 0, weight * 2.4, 8)
    g.fillStyle = STOLE_FOLD
    g.fillRect(at * 256 - weight / 2, 0, weight, 8)
  }
  return c
}

/** The muffler: looped loosely round the neck, lowest in front, and one long end that hangs down from there on its left, clear of the number. */
function muffler(kit: Kit, torso: THREE.Object3D) {
  const SIDES = 24
  const up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3()
  /** One turn of it, from the back of the neck round to the back again. */
  const loop = (o: { wide: number; deep: number; back: number; front: number; aside: number; half: number; thick: number; lines: [number, number][] }) => {
    const cloth = softCloth(kit, torso, {
      rings: 56,
      sides: SIDES,
      material: kit.cloth(folds(o.lines)),
      ink: 0.024,
      section: (_, a) => [o.half * Math.cos(a), o.thick * Math.sin(a)],
    })
    const on = (s: number, p: THREE.Vector3) => {
      const a = s * Math.PI * 2, f = smooth((1 - Math.cos(a)) / 2)
      return p.set(o.wide * Math.sin(a) + o.aside * f, o.back + (o.front - o.back) * f, -o.deep * Math.cos(a))
    }
    cloth.lay((s, at, across, out) => {
      way.copy(on(s + 0.004, across)).sub(on(s - 0.004, at)).normalize()
      on(s, at)
      // it lies on the shoulders and the chest, so it faces out and a little up
      out.set(at.x, 0, at.z).normalize().addScaledVector(up, 0.4)
      out.addScaledVector(way, -out.dot(way)).normalize()
      across.crossVectors(way, out)
    })
  }
  loop({ wide: 0.35, deep: 0.33, back: 1.05, front: 0.99, aside: 0, half: 0.095, thick: 0.075, lines: [[0.3, 5]] })
  loop({ wide: 0.41, deep: 0.4, back: 0.99, front: 0.89, aside: 0.03, half: 0.1, thick: 0.08, lines: [[0.24, 6]] })
  loop({ wide: 0.455, deep: 0.45, back: 0.95, front: 0.805, aside: 0.07, half: 0.105, thick: 0.08, lines: [[0.2, 6], [0.32, 5]] })

  // the end that hangs: a broad band with soft edges, a little wider at the hem. It comes out from under the lowest turn
  const LONG = 1.2, RINGS = 34
  const end = softCloth(kit, torso, {
    rings: RINGS,
    sides: SIDES,
    material: kit.cloth(folds([[0.13, 6], [0.29, 8], [0.39, 4]])),
    ink: 0.028,
    section: (s, a) => {
      if (s === 1) return [0, 0] // the last ring closes the hem
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6
      return [(0.12 + 0.025 * s) * round(Math.cos(a)), 0.036 * round(Math.sin(a))]
    },
  })
  const p = new THREE.Vector3()
  /** Hang it: how far its lower half is lifted forward by the leg behind it, and how far it swings out and to the side (radians). */
  return (lift: number, swing: number, aside: number) => {
    p.set(0.4, 0.85, 0.21)
    end.lay((s, at, across, out) => {
      const low = smooth(clamp01((s - 0.45) / 0.35))
      const pitch = 0.75 * (1 - smooth(clamp01(s / 0.22))) + swing * s + (lift + swing) * low
      const roll = 0.03 + aside * s * (1 + s)
      // down, and out of that by the two angles
      way.set(Math.sin(roll), -Math.cos(roll) * Math.cos(pitch), Math.sin(pitch)).normalize()
      if (s > 0 && s < 1) p.addScaledVector(way, LONG / (RINGS - 1))
      at.copy(p)
      out.set(0, Math.sin(pitch), Math.cos(pitch))
      out.addScaledVector(way, -out.dot(way)).normalize()
      across.crossVectors(way, out)
    })
  }
}

/** Dress the figure. What comes back is called with every pose, and moves what hangs loose: the hat's tip and the end of the muffler. */
export function dressForChristmas(kit: Kit, body: Body) {
  const { part, joint, toon, rounded, track } = kit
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

  const hang = muffler(kit, torso)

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
  // The hat's tip and the end of the muffler are on springs: they are left behind when the head turns, swing past,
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
    // over to its left, and a little forward; on the Bullet it streams out behind
    const wind = p.wind ?? 0
    const flaps = wind * (0.16 * Math.sin(p.t * 17) + 0.08 * Math.sin(p.t * 29 + 1))
    cone.bend(2.3 - 0.75 * wind + hop.at * 0.24 + breeze + flaps, 0.28 - 1.75 * wind + lag.at * 1.1)
    pom.position.copy(cone.tip)
    // its left leg lifts the end of the muffler as that comes forward, and on one knee it lies over the thigh
    const leg = 0.5 * p.walk * Math.max(0, Math.sin(p.phase * Math.PI * 2))
    hang(leg + 1.15 * (p.kneel ?? 0) + 1.05 * (p.ride ?? 0), 0.05 * p.walk + hop.at * 0.05 + breeze * 0.25 + flaps * 0.12, breeze * 0.35 - lag.at * 0.16 + flaps * 0.5)
  }
}
