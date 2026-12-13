import * as THREE from 'three'

// Layer the skyline sits on. Only the hemisphere light reaches this layer, so
// each block keeps its own colour and lit windows without the key light
// flaring the top of every near tower into a white slab. Ambient light alone
// is dim, so the tint is reinforced with a matching emissive wash.
export const SCENERY_LAYER = 1

// A city built from a handful of block types rather than one repeated box:
// slim towers, mid-rise slabs, wide low blocks and the odd spire, each given
// its own height, footprint, rotation and tint.

const PALETTE = [
  '#2f3c62', // deep blue
  '#412f58', // purple
  '#4f3b2c', // warm brown
  '#23454f', // teal
  '#4e2f3b', // maroon
  '#2b4c3b', // green
  '#574525', // ochre
  '#343c52', // slate
  '#472f4e', // violet
  '#28464f', // petrol
  '#5a3a2a', // terracotta
  '#2c3550', // indigo
]

const TYPES = [
  { name: 'tower', size: [11, 58, 11], weight: 3, lit: 0.42 },
  { name: 'slab', size: [20, 34, 16], weight: 4, lit: 0.3 },
  { name: 'block', size: [27, 19, 21], weight: 3, lit: 0.24 },
  { name: 'spire', size: [8, 86, 8], weight: 1, lit: 0.5 },
]

const rand = (min, max) => min + Math.random() * (max - min)

// Scattered lit windows. Density varies per block type so the towers read as
// busier than the low blocks.
function windowTexture(density) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#000000'
  g.fillRect(0, 0, 64, 128)
  for (let row = 2; row < 31; row++) {
    for (let col = 1; col < 8; col++) {
      if (Math.random() > density) continue
      const warm = Math.random()
      const colour = warm > 0.82 ? '190,214,255' : '255,206,140'
      g.fillStyle = `rgba(${colour},${0.3 + Math.random() * 0.6})`
      g.fillRect(col * 8, row * 4, 4, 2)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function buildSkyline({ from, to, track }) {
  const group = new THREE.Group()
  const bag = TYPES.flatMap((t) => Array(t.weight).fill(t))
  const slots = new Map(TYPES.map((t) => [t.name, []]))

  // Two ranks per side: a near row and a taller, sparser far row.
  for (let z = from; z < to; z += rand(34, 58)) {
    for (const side of [-1, 1]) {
      // Kept well back: any closer and a tower's lit flank fills a corner of
      // the frame and blows out under the key light.
      for (const [dist, spread] of [
        [92, 22],
        [165, 55],
      ]) {
        if (Math.random() < 0.22) continue
        const type = bag[Math.floor(Math.random() * bag.length)]
        const at = track.placeAt(z + rand(-14, 14), side * (dist + rand(-spread, spread)))
        slots.get(type.name).push({
          x: at.x,
          z: at.z,
          heading: at.heading,
          scale: new THREE.Vector3(rand(0.7, 1.3), rand(0.55, 1.5), rand(0.7, 1.3)),
          rotY: rand(-0.35, 0.35),
          colour: new THREE.Color(PALETTE[Math.floor(Math.random() * PALETTE.length)]),
        })
      }
    }
  }

  for (const type of TYPES) {
    const list = slots.get(type.name)
    if (!list.length) continue

    const [w, h, d] = type.size
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        roughness: 0.92,
        metalness: 0.05,
        emissive: 0xffffff,
        emissiveIntensity: 0.95,
        emissiveMap: windowTexture(type.lit),
        // Lifts the painted facade out of the dark without washing out the
        // window texture, which rides on the emissive channel.
        vertexColors: false,
      }),
      list.length,
    )

    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const pos = new THREE.Vector3()
    list.forEach((slot, i) => {
      pos.set(slot.x, (h * slot.scale.y) / 2, slot.z)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), slot.heading + slot.rotY)
      m.compose(pos, q, slot.scale)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, slot.colour)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.layers.set(SCENERY_LAYER)
    group.add(mesh)
  }

  return group
}
