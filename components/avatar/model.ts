import * as THREE from "three"

// My avatar, as Blender made it (tools/mascot): its parts, the light that it stands in, and what is printed on its jersey.
// tools/mascot/pack.py writes public/mascot/mascot.bin, and light.py the lights: they are read here.

export type Season = "christmas" | "plain"
export type Mat = "enamel" | "gold" | "rubber" | "chrome" | "eye" | "ink" | "hollow" | "tongue" | "stole" | "felt" | "fur" | "jersey"
export type Part = {
  name: string
  joint: string
  mat: Mat
  geometry: THREE.BufferGeometry
  /** on its left (1) or its right (-1) */
  eye?: number
  mouth?: "shut" | "open"
  /** how long its fur is */
  fur?: number
  winter?: boolean
  /** it hangs on a chain: the hat, or the end of the stole */
  chain?: "hat" | "stole"
}
export type Model = {
  joints: Record<string, [parent: string | null, at: [number, number, number]]>
  stole: { at: [number, number, number]; long: number }
  hat: { long: number }
  parts: Part[]
  print: ImageBitmap
  /** how Blender shows a colour (tools/mascot/grade.py) */
  grade: THREE.Data3DTexture
}
/** The light of a place: a picture of all that is round it, what the sky throws on a side of it, and its one lamp. */
export type Light = { around: THREE.DataTexture; sky: THREE.Vector3[]; lamp: THREE.Color; from: THREE.Vector3 }

type Kept = {
  name: string
  joint: string
  mat: Mat
  points: number
  faces: number
  reach: number
  uv?: number
  along?: number
  data: Partial<Record<"at" | "face" | "way" | "shade" | "uv" | "s", number>>
} & Omit<Part, "geometry" | "name" | "joint" | "mat">

const get = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`)
  return res
}

/** The numbers in a picture, just as they were written into it. */
async function pixels(url: string): Promise<ImageData> {
  const picture = await createImageBitmap(await (await get(url)).blob(), { colorSpaceConversion: "none" })
  const c = document.createElement("canvas")
  c.width = picture.width
  c.height = picture.height
  const g = c.getContext("2d", { willReadFrequently: true })!
  g.drawImage(picture, 0, 0)
  picture.close()
  return g.getImageData(0, 0, c.width, c.height)
}

/** A cube of colours, from its slices side by side. */
function table({ data, height: n }: ImageData) {
  const out = new Uint8Array(n * n * n * 4)
  for (let b = 0; b < n; b++)
    for (let g = 0; g < n; g++) out.set(data.subarray((g * n * n + b * n) * 4, (g * n * n + b * n + n) * 4), (b * n * n + g * n) * 4)
  const cube = new THREE.Data3DTexture(out, n, n, n)
  cube.minFilter = cube.magFilter = THREE.LinearFilter
  cube.needsUpdate = true
  return cube
}

const LINKS = 12
/** The links of a chain, and how a point is held by the two that it is between. */
export const links = (long: number) => Array.from({ length: LINKS + 1 }, (_, i) => (i / LINKS) * long)

export async function loadModel(season: Season): Promise<Model> {
  const [packed, print, grade] = await Promise.all([
    get("/mascot/mascot.bin").then((r) => new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
    get("/mascot/jersey.webp").then(async (r) => createImageBitmap(await r.blob(), { imageOrientation: "flipY", colorSpaceConversion: "none" })),
    pixels("/mascot/grade.webp").then(table),
  ])
  const from = 4 + new DataView(packed).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 4, from - 4))) as Omit<Model, "parts" | "print" | "grade"> & { parts: Kept[] }

  /** Numbers that were kept as the differences from one point to the next, a column after the other. */
  const read = <T extends Int8Array | Uint8Array | Int16Array | Uint16Array>(Kind: { new (b: ArrayBuffer, at: number, n: number): T }, at: number, rows: number, columns: number, into: (i: number, value: number) => void) => {
    const kept = new Kind(packed, from + at, rows * columns)
    const sum = new Kind(new ArrayBuffer(kept.BYTES_PER_ELEMENT), 0, 1) // (it runs over its edge, as they did)
    for (let c = 0; c < columns; c++) {
      sum[0] = 0
      for (let r = 0; r < rows; r++) {
        sum[0] += kept[c * rows + r]
        into(r * columns + c, sum[0])
      }
    }
  }

  const parts = head.parts
    .filter((p) => season === "christmas" || !p.winter)
    .map(({ points, faces, reach, uv: top, along, data, ...rest }): Part => {
      const geometry = new THREE.BufferGeometry()
      const array = (columns: number) => new Float32Array(points * columns)
      const at = array(3), way = array(3), shade = array(1)
      read(Int16Array, data.at!, points, 3, (i, v) => (at[i] = (v / 32767) * reach))
      read(Int8Array, data.way!, points, 3, (i, v) => (way[i] = v / 127))
      // (the body and the jersey know their shade without the winter clothes as well)
      const kinds = rest.name === "body" || rest.name === "jersey" ? 2 : 1
      read(Uint8Array, data.shade!, points, kinds, (i, v) => {
        if (i % kinds === (season === "christmas" ? 0 : kinds - 1)) shade[(i / kinds) | 0] = v / 255
      })
      const index = new Uint16Array(faces)
      read(Uint16Array, data.face!, faces, 1, (i, v) => (index[i] = v))
      geometry.setAttribute("position", new THREE.BufferAttribute(at, 3))
      geometry.setAttribute("normal", new THREE.BufferAttribute(way, 3))
      geometry.setAttribute("shade", new THREE.BufferAttribute(shade, 1))
      geometry.setIndex(new THREE.BufferAttribute(index, 1))
      const uv = array(2)
      if (top) read(Uint16Array, data.uv!, points, 2, (i, v) => (uv[i] = (v / 65535) * top))
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
      if (along && rest.chain && rest.mat !== "fur") {
        const long = head[rest.chain].long
        const bones = new Uint8Array(points * 4), weights = array(4)
        read(Uint16Array, data.s!, points, 1, (i, v) => {
          const s = Math.min(0.9999, ((v / 65535) * along) / long) * LINKS
          bones.set([s | 0, (s | 0) + 1], i * 4)
          weights.set([1 - (s % 1), s % 1], i * 4)
        })
        geometry.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4))
        geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4))
      }
      return { ...rest, geometry }
    })
  return { ...head, parts, print, grade }
}

const MOST = 63 // the brightest that light.py keeps

export async function loadLight(season: Season, day: boolean): Promise<Light> {
  const name = `${season}-${day ? "day" : "night"}`
  const [numbers, { data, width: w, height: h }] = await Promise.all([
    get("/mascot/light.json").then((r) => r.json() as Promise<Record<string, { key: number[]; lamp: number[]; sky: number[][] }>>),
    pixels(`/mascot/light-${name}.webp`),
  ])
  // the brightness is kept as a logarithm. The picture has the way into the page in its middle, three.js has the right there
  const linear = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat(2 ** ((i / 255) * Math.log2(1 + MOST)) - 1))
  const out = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = ((h - 1 - y) * w + ((x + w / 4) % w)) * 4, to = (y * w + x) * 4
      for (let k = 0; k < 3; k++) out[to + k] = linear[data[from + k]]
      out[to + 3] = 0x3c00 // 1
    }
  const around = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping)
  around.colorSpace = THREE.LinearSRGBColorSpace
  around.minFilter = around.magFilter = THREE.LinearFilter
  around.needsUpdate = true
  const { key, lamp, sky } = numbers[name]
  return { around, sky: sky.map((v) => new THREE.Vector3(...v)), lamp: new THREE.Color().setRGB(lamp[0], lamp[1], lamp[2], THREE.LinearSRGBColorSpace), from: new THREE.Vector3(...key) }
}
