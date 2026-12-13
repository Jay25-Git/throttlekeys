import * as THREE from 'three'

// Surface lofting: the technique boat and car bodies are actually drawn with.
// You describe a handful of cross-sections ("stations") along the length, and
// the skin is swept through them. Because every station is a smooth
// superellipse and the normals are averaged across the seams, the result is
// genuinely curved in both directions - unlike an extrusion, which can only
// ever have one flat cross-section repeated down its length.

// A station is { z, w, bottom, top, nTop, nBot }:
//   w            half-width at this point
//   bottom, top  the lowest and highest the section reaches
//   nTop, nBot   squareness of the upper and lower halves. 2 is a pure
//                ellipse; larger values flatten the faces and tighten the
//                corners, which is what gives a car its flat floor and
//                softly-boxed shoulders.

export function sectionPoint(st, theta, inflate = 0) {
  const cy = (st.bottom + st.top) / 2
  // Clamped: a negative inflate larger than a thin station's own half-height
  // would flip the section inside out and spray spikes across the surface.
  const hh = Math.max(0.012, (st.top - st.bottom) / 2 + inflate)
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  const e = 2 / (s >= 0 ? st.nTop : st.nBot)
  const x = Math.max(0.012, st.w + inflate) * Math.sign(c) * Math.abs(c) ** e
  const y = cy + hh * Math.sign(s) * Math.abs(s) ** e
  return [x, y]
}

// Triangle winding depends on which way the stations run and which way the
// angle sweeps. Rather than hand-solve it for every part, check a sample of
// faces against the shape's own centre and flip the index buffer if they came
// out pointing inwards.
function ensureOutward(geo) {
  geo.computeBoundingSphere()
  const centre = geo.boundingSphere.center
  const pos = geo.attributes.position
  const idx = geo.index
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const centroid = new THREE.Vector3()

  const faces = idx.count / 3
  const stride = Math.max(1, Math.floor(faces / 32))
  let votes = 0
  for (let f = 0; f < faces; f += stride) {
    a.fromBufferAttribute(pos, idx.getX(f * 3))
    b.fromBufferAttribute(pos, idx.getX(f * 3 + 1))
    c.fromBufferAttribute(pos, idx.getX(f * 3 + 2))
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    normal.crossVectors(ab, ac)
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(centre)
    votes += normal.dot(centroid) >= 0 ? 1 : -1
  }

  if (votes < 0) {
    const arr = idx.array
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1]
      arr[i + 1] = arr[i + 2]
      arr[i + 2] = t
    }
    idx.needsUpdate = true
  }
  return geo
}

// UVs are emitted even though nothing is textured yet: merging a lofted panel
// with an extruded one requires both to carry the same attributes.
function finish(pos, idx, uv) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  ensureOutward(geo)
  geo.computeVertexNormals()
  return geo
}

// A closed tube swept through the stations. Shared vertices along the skin are
// what makes the shading smooth.
export function loft(stations, segments = 32, inflate = 0) {
  const pos = []
  const uv = []
  const idx = []
  stations.forEach((st, s) => {
    for (let i = 0; i < segments; i++) {
      const [x, y] = sectionPoint(st, (i / segments) * Math.PI * 2, inflate)
      pos.push(x, y, st.z)
      uv.push(i / segments, s / Math.max(1, stations.length - 1))
    }
  })
  for (let s = 0; s < stations.length - 1; s++) {
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments
      const a = s * segments + i
      const b = s * segments + j
      const c = (s + 1) * segments + i
      const d = (s + 1) * segments + j
      idx.push(a, c, b, b, c, d)
    }
  }
  return finish(pos, idx, uv)
}

// An open strip covering part of the way round - used for roof skins, sills
// and the panels that sit proud of the main bodywork.
export function loftBand(stations, from, to, segments = 20, inflate = 0) {
  const pos = []
  const uv = []
  const idx = []
  stations.forEach((st, s) => {
    for (let i = 0; i <= segments; i++) {
      const theta = from + ((to - from) * i) / segments
      const [x, y] = sectionPoint(st, theta, inflate)
      pos.push(x, y, st.z)
      uv.push(i / segments, s / Math.max(1, stations.length - 1))
    }
  })
  const row = segments + 1
  for (let s = 0; s < stations.length - 1; s++) {
    for (let i = 0; i < segments; i++) {
      const a = s * row + i
      const b = s * row + i + 1
      const c = (s + 1) * row + i
      const d = (s + 1) * row + i + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  return finish(pos, idx, uv)
}

// Flat end cap. Built as its own geometry so it never shares vertices with the
// skin - that keeps the crease at the tail crisp instead of smoothing it off.
export function cap(station, segments = 32) {
  const pos = [0, (station.bottom + station.top) / 2, station.z]
  const uv = [0.5, 0.5]
  const idx = []
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    const [x, y] = sectionPoint(station, theta)
    pos.push(x, y, station.z)
    uv.push(0.5 + Math.cos(theta) * 0.5, 0.5 + Math.sin(theta) * 0.5)
  }
  for (let i = 0; i < segments; i++) {
    idx.push(0, 1 + i, 1 + ((i + 1) % segments))
  }
  return finish(pos, idx, uv)
}

// Resample a station list to a finer spacing, easing between the control
// stations so the surface flows rather than kinking at each one.
export function smoothStations(stations, perSpan = 3) {
  const out = []
  const ease = (t) => t * t * (3 - 2 * t)
  const lerp = (a, b, t) => a + (b - a) * t

  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i]
    const b = stations[i + 1]
    for (let k = 0; k < perSpan; k++) {
      const t = ease(k / perSpan)
      out.push({
        z: lerp(a.z, b.z, k / perSpan),
        w: lerp(a.w, b.w, t),
        bottom: lerp(a.bottom, b.bottom, t),
        top: lerp(a.top, b.top, t),
        nTop: lerp(a.nTop, b.nTop, t),
        nBot: lerp(a.nBot, b.nBot, t),
      })
    }
  }
  out.push(stations[stations.length - 1])
  return out
}
