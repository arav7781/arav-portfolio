import * as THREE from "three"
import type { Mat } from "./model"

// What my avatar is made of: orange enamel and gold lines as on the tank of the Bullet, chrome, rubber, and the cloth of
// its clothes. The colours are those of tools/mascot/scene.py. Each of its points knows how much of the sky it sees
// (`shade`), so there are soft shadows where its parts meet.

/**
 * How the light falls on it. The picture of what is round it (the environment) is what it mirrors, with the lamps in it; what
 * falls on it comes from the sky (a light probe) and from the one lamp that casts its shadow, which is not mirrored a second time.
 * Its colours are shown as Blender shows them, by a table of those (`grade`), so that it looks as the pictures of the Bullet do.
 */
function lit<T extends THREE.MeshStandardMaterial>(material: T, grade: THREE.Data3DTexture, fur = false): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grade = { value: grade }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float shade;\nvarying float vShade;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = shade;")
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShade;\nuniform highp sampler3D grade;")
      .replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", "iblIrradiance += irradiance; irradiance = vec3( 0.0 );"))
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `
        float open = vShade * vShade * ( 3.0 - 2.0 * vShade );
        reflectedLight.indirectDiffuse *= vShade;
        reflectedLight.indirectSpecular *= open;
        reflectedLight.directSpecular = vec3( 0.0 );
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= open;
          clearcoatSpecularDirect = vec3( 0.0 );
        #endif
        #ifdef USE_SHEEN
          sheenSpecularIndirect *= vShade;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader.replace("#include <tonemapping_fragment>", "").replace(
      "#include <colorspace_fragment>",
      /* glsl */ `
      vec3 step_ = clamp( ( log2( max( gl_FragColor.rgb, 0.0 ) + exp2( -9.0 ) ) + 9.0 ) / 13.0, 0.0, 1.0 );
      float steps = float( textureSize( grade, 0 ).x );
      gl_FragColor.rgb = texture( grade, ( step_ * ( steps - 1.0 ) + 0.5 ) / steps ).rgb;`,
    )
    // a hair is lit as the skin that it stands on, from whichever side it is seen
    if (fur) shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;")
  }
  material.customProgramCacheKey = () => (fur ? "mascot fur" : "mascot")
  return material
}

/** How high a surface is at each dot of a square, `size` of them each way. */
type Heights = Float32Array

/** An uneven surface that has no end: it goes on over its edges. -1 to 1, with waves from `coarse` to `fine` of them across it. */
function uneven(size: number, coarse: number, fine: number, many: number, seed: number): Heights {
  const chance = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const out = new Float32Array(size * size)
  const turn = (Math.PI * 2) / size, most = 1 / Math.sqrt(many * 2)
  for (let i = 0; i < many; i++) {
    const a = chance() * Math.PI * 2, f = coarse + (fine - coarse) * chance() ** 1.5
    const along = Math.round(Math.cos(a) * f), down = Math.round(Math.sin(a) * f), at = chance() * Math.PI * 2
    // (from each dot to the next a wave goes on by the same angle)
    const c = Math.cos(along * turn), s = Math.sin(along * turn)
    for (let y = 0; y < size; y++) {
      const from = (along * 0.5 + down * (y + 0.5)) * turn + at
      let u = Math.sin(from) * most, v = Math.cos(from) * most
      for (let x = 0; x < size; x++) {
        out[y * size + x] += u
        const w = u * c + v * s
        v = v * c - u * s
        u = w
      }
    }
  }
  return out
}

/** A picture that is laid over a cloth again and again. */
function tile(size: number, paint: (dots: Uint8ClampedArray) => void) {
  const c = document.createElement("canvas")
  c.width = c.height = size
  const g = c.getContext("2d")!
  const im = g.createImageData(size, size)
  paint(im.data)
  g.putImageData(im, 0, 0)
  const map = new THREE.CanvasTexture(c)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

/** A cloth that is not dyed the same all over: from one colour to another, by how high it is at each place. */
function dyed(size: number, a: THREE.Color, b: THREE.Color, high: Heights) {
  const mid = new THREE.Color()
  const map = tile(size, (dots) => {
    for (let i = 0; i < high.length; i++) {
      mid.lerpColors(a, b, Math.min(1, Math.max(0, 0.5 + 0.5 * high[i]))).convertLinearToSRGB()
      dots.set([mid.r * 255, mid.g * 255, mid.b * 255, 255], i * 4)
    }
  })
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** How a cloth is woven, as the way its surface leans at each place: `high` says how high it is at a place in it, 0 to 1 each way. */
function weave(size: number, deep: number, high: (u: number, v: number, i: number) => number) {
  const all: Heights = Float32Array.from({ length: size * size }, (_, i) => high(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size, i))
  const at = (x: number, y: number) => all[((y + size) % size) * size + ((x + size) % size)]
  const n = new THREE.Vector3()
  const map = tile(size, (dots) => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        n.set((at(x - 1, y) - at(x + 1, y)) * deep, (at(x, y + 1) - at(x, y - 1)) * deep, 1).normalize()
        dots.set([n.x * 127.5 + 127.5, n.y * 127.5 + 127.5, n.z * 127.5 + 127.5, 255], (y * size + x) * 4)
      }
  })
  map.anisotropy = 4
  return map
}

export function createSkin(print: ImageBitmap, grade: THREE.Data3DTexture) {
  const made: { dispose(): void }[] = [grade]
  const keep = <T extends { dispose(): void }>(d: T): T => (made.push(d), d)
  const linear = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)

  const coated = (color: THREE.Color, roughness: number, more: THREE.MeshPhysicalMaterialParameters = {}) =>
    keep(lit(new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: 0.03, ...more }), grade))
  const plain = (color: THREE.Color, roughness: number, metalness = 0) => keep(lit(new THREE.MeshStandardMaterial({ color, roughness, metalness }), grade))
  const cloth = (color: THREE.Color, roughness: number, sheen: number, sheenColor: THREE.Color, more: THREE.MeshPhysicalMaterialParameters) =>
    keep(lit(new THREE.MeshPhysicalMaterial({ color, roughness, sheen, sheenColor, sheenRoughness: 0.45, specularIntensity: 0.5, ...more }), grade))

  const S = Math.sin, TAU = Math.PI * 2
  const fuzz = uneven(128, 10, 34, 90, 5), patches = uneven(64, 2, 7, 30, 11)
  const twill = keep(weave(128, 1.1, (u, v, i) => S(TAU * 8 * (u + v)) * 0.55 + S(TAU * 8 * v) * 0.3 + fuzz[i] * 0.5))
  const holes = keep(weave(64, 0.55, (u, v) => S(TAU * 4 * u) * S(TAU * 4 * v)))
  const nap = keep(weave(128, 0.8, (_u, _v, i) => fuzz[i]))
  const wool = keep(dyed(64, linear(0.55, 0.4, 0.285), linear(0.71, 0.555, 0.42), patches))
  const red = keep(dyed(64, linear(0.27, 0.004, 0.01), linear(0.46, 0.01, 0.022), patches))
  wool.repeat.set(5, 1)
  red.repeat.set(2, 1)
  twill.repeat.set(17, 5)
  holes.repeat.set(48, 10)
  nap.repeat.set(5, 2)

  const jersey = keep(new THREE.Texture(print))
  jersey.colorSpace = THREE.SRGBColorSpace
  jersey.flipY = false // (it was turned over as it was read)
  jersey.wrapS = THREE.RepeatWrapping
  jersey.anisotropy = 8
  jersey.needsUpdate = true

  const strength = (n: number) => new THREE.Vector2(n, n)
  const of: Record<Mat, THREE.MeshStandardMaterial> = {
    enamel: coated(linear(0.82, 0.128, 0.006), 0.27),
    gold: coated(linear(0.62, 0.37, 0.085), 0.34, { metalness: 0.35 }),
    eye: coated(linear(0.0035, 0.0035, 0.005), 0.08, { clearcoatRoughness: 0.01 }),
    ink: coated(linear(0.012, 0.004, 0.003), 0.35, { clearcoat: 0.5 }),
    rubber: plain(linear(0.012, 0.012, 0.0125), 0.62),
    chrome: plain(linear(0.8, 0.81, 0.83), 0.06, 1),
    hollow: plain(linear(0.03, 0.004, 0.005), 0.5),
    tongue: plain(linear(0.5, 0.06, 0.06), 0.4),
    stole: cloth(linear(1, 1, 1), 0.92, 0.5, linear(1, 0.93, 0.85), { map: wool, normalMap: twill, normalScale: strength(0.6) }),
    felt: cloth(linear(1, 1, 1), 0.9, 0.9, linear(1, 0.35, 0.35), { map: red, normalMap: nap, normalScale: strength(0.4) }),
    jersey: cloth(linear(1, 1, 1), 0.62, 0.12, linear(1, 0.9, 0.9), { map: jersey, normalMap: holes, normalScale: strength(0.25), side: THREE.DoubleSide }),
    fur: keep(lit(new THREE.MeshStandardMaterial({ color: linear(0.86, 0.86, 0.84), roughness: 0.95, side: THREE.DoubleSide }), grade, true)),
  }
  return { of, dispose: () => made.forEach((d) => d.dispose()) }
}

/** Fur on a skin: thin blades that lean over in tufts, each a little its own way, and darker where they come out of it. */
export function furOn(skin: THREE.BufferGeometry, long: number, count: number) {
  const at = skin.getAttribute("position"), way = skin.getAttribute("normal"), seen = skin.getAttribute("shade"), index = skin.getIndex()!
  let seed = 7
  const chance = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const p = [0, 1, 2].map(() => new THREE.Vector3())
  // as many on every bit of it as that is large
  const sums = new Float32Array(index.count / 3)
  let sum = 0
  for (let i = 0; i < sums.length; i++) {
    p.forEach((v, k) => v.fromBufferAttribute(at, index.getX(i * 3 + k)))
    sums[i] = sum += p[1].sub(p[0]).cross(p[2].sub(p[0])).length()
  }
  const position = new Float32Array(count * 9), normal = new Float32Array(count * 9), shade = new Float32Array(count * 3)
  const up = new THREE.Vector3(0, 0.45, 0.2)
  const root = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3(), lean = new THREE.Vector3(), side = new THREE.Vector3(), tip = new THREE.Vector3()
  for (let h = 0; h < count; h++) {
    const pick = chance() * sum
    let lo = 0, hi = sums.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sums[mid] < pick) lo = mid + 1
      else hi = mid
    }
    let u = chance(), v = chance()
    if (u + v > 1) (u = 1 - u), (v = 1 - v)
    const parts = [1 - u - v, u, v]
    root.set(0, 0, 0)
    n.set(0, 0, 0)
    let open = 0
    parts.forEach((w, k) => {
      const i = index.getX(lo * 3 + k)
      root.addScaledVector(m.fromBufferAttribute(at, i), w)
      n.addScaledVector(m.fromBufferAttribute(way, i), w)
      open += seen.getX(i) * w
    })
    n.normalize()
    const a = root.x * 31 + root.y * 17 + root.z * 23, b = root.z * 27 - root.x * 19 + root.y * 29, c = root.x * 23 - root.y * 31 + root.z * 19
    lean.set(Math.sin(a + 1) * 0.5 + (chance() - 0.5) * 0.9, Math.sin(b + 2) * 0.5 + (chance() - 0.5) * 0.9 - 0.3, Math.sin(c + 3) * 0.5 + (chance() - 0.5) * 0.9)
    tip.copy(n).addScaledVector(lean, 0.6).normalize().multiplyScalar(long * (0.7 + 0.6 * chance())).add(root)
    side.set(chance() - 0.5, chance() - 0.5, chance() - 0.5).cross(n).normalize().multiplyScalar(0.0085 + 0.005 * chance())
    root.addScaledVector(n, -0.01)
    position.set([root.x - side.x, root.y - side.y, root.z - side.z, root.x + side.x, root.y + side.y, root.z + side.z, tip.x, tip.y, tip.z], h * 9)
    // (light goes through it, so that its far side is not dark)
    n.addScaledVector(lean, 0.35).add(up).normalize()
    for (let k = 0; k < 3; k++) normal.set([n.x, n.y, n.z], h * 9 + k * 3)
    shade.set([open * 0.5, open * 0.5, Math.min(1, open * 1.1)], h * 3)
  }
  const fur = new THREE.BufferGeometry()
  fur.setAttribute("position", new THREE.BufferAttribute(position, 3))
  fur.setAttribute("normal", new THREE.BufferAttribute(normal, 3))
  fur.setAttribute("shade", new THREE.BufferAttribute(shade, 1))
  return fur
}
