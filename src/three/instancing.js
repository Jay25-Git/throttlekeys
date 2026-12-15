import * as THREE from 'three'

// Scenery is drawn as instanced meshes, but in chunks along the track rather
// than one mesh per prototype for the whole two kilometres.
//
// The reason is frustum culling. An instanced mesh is culled as a single
// object, so one that spans the entire road has a bounding sphere the size of
// the road and is never off screen - every tree and every building is
// submitted every frame, including the ones behind you and the ones well past
// the fog. Cutting them into chunks a few hundred metres long means the
// handful you can actually see are the only ones drawn.
//
// It costs more draw calls on paper and far fewer in practice.

export const CHUNK_METRES = 300

const matrix = new THREE.Matrix4()
const quat = new THREE.Quaternion()
const pos = new THREE.Vector3()
const scaleVec = new THREE.Vector3()
const AXIS_Y = new THREE.Vector3(0, 1, 0)

/**
 * @param parts  [{ geometry, material }] - one prototype, flattened
 * @param list   [{ along, x, y, z, scale, rotY }] - where to put it
 * @param layer  render layer for the meshes
 */
export function instanceInChunks(parts, list, layer, castShadow = true) {
  const chunks = new Map()
  for (const slot of list) {
    const key = Math.floor(slot.along / CHUNK_METRES)
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(slot)
  }

  const meshes = []
  for (const slots of chunks.values()) {
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, slots.length)
      slots.forEach((slot, i) => {
        pos.set(slot.x, slot.y ?? 0, slot.z)
        quat.setFromAxisAngle(AXIS_Y, slot.rotY)
        // `size` for things that are not the same in every direction - a
        // blade of grass is tall and thin - otherwise a uniform scale.
        if (slot.size) scaleVec.copy(slot.size)
        else scaleVec.setScalar(slot.scale)
        matrix.compose(pos, quat, scaleVec)
        mesh.setMatrixAt(i, matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      // Scenery casts and receives. The shadow camera is a 26-metre box that
      // travels with the player, so the overwhelming majority of the city is
      // culled straight out of the shadow pass; only what is actually beside
      // you pays for it.
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      mesh.layers.set(layer)
      meshes.push(mesh)
    }
  }
  return meshes
}
