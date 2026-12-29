import * as THREE from "three"
import type { Light } from "./model"

// The light that my avatar stands in: that of the Bullet beside it, as Blender has it (tools/mascot/light.py). It mirrors
// what is round it there, the sky lights it from all sides, and the one lamp before it casts its shadow on itself.

/** `tilt`: the ground it stands on leans to the reader by so much, and what is round it with that (radians). */
export function createStudio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, { fine, tilt }: { fine: boolean; tilt: number }) {
  // (a little more than that: else its face, which leans forward with it, would mirror nothing but snow)
  scene.environmentRotation.x = tilt * 2
  const probe = new THREE.LightProbe()
  const lamp = new THREE.DirectionalLight(0xffffff, 1)
  scene.add(probe, lamp, lamp.target)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  lamp.castShadow = true
  lamp.shadow.mapSize.setScalar(fine ? 1024 : 512)
  lamp.shadow.radius = 5
  const from = new THREE.Vector3(0, 0.7, 0.7)
  let around: THREE.WebGLRenderTarget | null = null
  let sizeWas = 0
  return {
    set(light: Light) {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const next = pmrem.fromEquirectangular(light.around)
      pmrem.dispose()
      light.around.dispose()
      around?.dispose()
      around = next
      scene.environment = next.texture
      probe.sh.set(light.sky)
      lamp.color.copy(light.lamp)
      from.copy(light.from)
    },
    /** Its shadow is worked out where it stands: its feet, in the pixels of the window, and how large a unit of it is there. */
    follow(x: number, y: number, size: number) {
      lamp.target.position.set(x, y + size * 1.5, 0)
      lamp.position.copy(lamp.target.position).addScaledVector(from, size * 6)
      if (Math.abs(size - sizeWas) < 0.01) return
      sizeWas = size
      const c = lamp.shadow.camera
      c.left = c.bottom = -2.3 * size
      c.right = c.top = 2.3 * size
      c.near = size * 2
      c.far = size * 10
      c.updateProjectionMatrix()
      lamp.shadow.normalBias = 0.022 * size
      lamp.shadow.bias = -0.0015
    },
    dispose() {
      around?.dispose()
      lamp.dispose()
    },
  }
}
