import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lightMaterials } from './materials'
import { random } from './parts'

export function sampleDienBienPhuY(z: number): number {
  if (z <= 45) return -11.2
  if (z < 115) return -11.2 + 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 45)) / 70))
  if (z <= 255) return -4.2
  if (z < 325) return -4.2 - 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 255)) / 70))
  return -11.2
}

const PSD_FIRST_Z = -60.75
const PSD_STEP_Z = 4.5
const PSD_STOP_START_IDX = 8
const PSD_BAYS = 12
const PSD_LEAVES = PSD_BAYS * 4 // 12 bays x 2 edges x 2 leaves = 48

// Converts an already-smoothed indexed (or raw) BufferGeometry into a merge-ready
// non-indexed mesh with interpolated smooth normals, zero UVs bloat, and vertex color tinting.
function makePart(
  geo: T.BufferGeometry,
  hex: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): T.BufferGeometry {
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  if (x || y || z || rx || ry || rz || sx !== 1 || sy !== 1 || sz !== 1) {
    const m = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
      new T.Vector3(sx, sy, sz)
    )
    g.applyMatrix4(m)
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
  }
  const c = new T.Color(hex)
  const count = g.attributes.position.count
  const cols = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r
    cols[i * 3 + 1] = c.g
    cols[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3))
  geo.dispose()
  return g
}

function mergeParts(parts: T.BufferGeometry[]): T.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) return new T.BoxGeometry(0.1, 0.1, 0.1)
  return merged
}

type RingSpec = {
  y: number
  rx: number
  rz: number
  ox?: number
  oz?: number
  zBiasBack?: number
}

// Smooth elliptical cross-section loft with welded indices before computeVertexNormals()
function loftRings(rings: RingSpec[], radialSegs = 12, capBottom = true, capTop = true): T.BufferGeometry {
  const pos: number[] = []
  const ix: number[] = []
  const rowCount = rings.length

  for (let r = 0; r < rowCount; r++) {
    const ring = rings[r]
    const ox = ring.ox ?? 0
    const oz = ring.oz ?? 0
    const zBack = ring.zBiasBack ?? 1
    for (let s = 0; s < radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2
      const cs = Math.cos(a)
      const sn = Math.sin(a)
      const scaleZ = sn < 0 ? zBack : 1
      pos.push(ox + cs * ring.rx, ring.y, oz + sn * ring.rz * scaleZ)
    }
  }

  for (let r = 0; r < rowCount - 1; r++) {
    const base0 = r * radialSegs
    const base1 = (r + 1) * radialSegs
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(base0 + s, base1 + s, base0 + n)
      ix.push(base0 + n, base1 + s, base1 + n)
    }
  }

  if (capBottom && rings[0].rx > 0.001) {
    const botIdx = pos.length / 3
    pos.push(rings[0].ox ?? 0, rings[0].y, rings[0].oz ?? 0)
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(botIdx, s, n)
    }
  }

  if (capTop && rings[rowCount - 1].rx > 0.001) {
    const topIdx = pos.length / 3
    const last = rings[rowCount - 1]
    pos.push(last.ox ?? 0, last.y, last.oz ?? 0)
    const topBase = (rowCount - 1) * radialSegs
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(topIdx, topBase + n, topBase + s)
    }
  }

  const g = new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

// Extrudes a 2D side silhouette defined in [forwardZ, upY] coordinates along +/-X
function extrudeSideProfile(pts: [number, number][], width: number, bevel = 0.04, bevelSegs = 1): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  const g = new T.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: Math.min(1, bevelSegs),
    curveSegments: 2
  })
  g.translate(0, 0, -width * 0.5)
  g.rotateY(-Math.PI * 0.5)
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function buildPsdFrameGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.BoxGeometry(0.056, 0.14, 0.88), 0xcfd5da, 0, 0.07, 0))
  parts.push(makePart(new T.BoxGeometry(0.056, 0.11, 0.88), 0xcfd5da, 0, 1.165, 0))
  parts.push(makePart(new T.BoxGeometry(0.044, 1.06, 0.042), 0x64748b, 0, 0.62, 0.42))
  parts.push(makePart(new T.BoxGeometry(0.032, 0.09, 0.82), 0x0077c8, 0, 0.66, 0.01))
  parts.push(makePart(new T.BoxGeometry(0.036, 0.96, 0.03), 0xf2b705, 0, 0.62, -0.415))
  parts.push(makePart(new T.BoxGeometry(0.046, 1.08, 0.018), 0x181c20, 0, 0.62, -0.435))
  return mergeParts(parts)
}

// ---------------------------------------------------------------------------
// Sculpted Saigon Vehicles (Extruded Aerodynamic Silhouettes + Contoured Parts)
// ---------------------------------------------------------------------------

function buildCarBodyGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const hull = extrudeSideProfile(
    [
      [-2.14, 0.28],
      [-2.16, 0.62],
      [-2.02, 0.86],
      [-1.58, 0.92],
      [-1.08, 1.38],
      [-0.45, 1.44],
      [0.32, 1.42],
      [0.98, 0.94],
      [1.82, 0.82],
      [2.12, 0.64],
      [2.16, 0.3],
      [1.68, 0.26],
      [1.56, 0.62],
      [1.04, 0.62],
      [0.92, 0.26],
      [-0.92, 0.26],
      [-1.04, 0.62],
      [-1.56, 0.62],
      [-1.68, 0.26]
    ],
    1.62,
    0.085,
    1
  )
  parts.push(makePart(hull, 0xffffff))

  for (const sx of [-0.94, 0.94]) {
    const mirror = new T.SphereGeometry(0.068, 6, 4)
    parts.push(makePart(mirror, 0xf1f5f9, sx, 0.94, 0.72, 0, 0, 0, 1.25, 0.78, 0.95))
  }
  return mergeParts(parts)
}

function buildCarTrimGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const glass = extrudeSideProfile(
    [
      [-1.56, 0.94],
      [-1.07, 1.34],
      [-0.44, 1.4],
      [0.3, 1.38],
      [0.94, 0.94]
    ],
    1.54,
    0.025,
    1
  )
  parts.push(makePart(glass, 0x162430))
  parts.push(makePart(new T.BoxGeometry(1.74, 0.14, 0.08), 0x1b2026, 0, 0.48, 2.18))
  parts.push(makePart(new T.BoxGeometry(1.48, 0.14, 0.08), 0x1b2026, 0, 0.36, -2.18))
  parts.push(makePart(new T.BoxGeometry(1.24, 0.22, 0.05), 0x11161b, 0, 0.56, 2.17))

  for (const wz of [-1.3, 1.3]) {
    for (const sx of [-0.81, 0.81]) {
      parts.push(makePart(new T.CylinderGeometry(0.32, 0.32, 0.23, 9), 0x181b1f, sx, 0.32, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.2, 0.2, 0.245, 6), 0xcbd5e1, sx, 0.32, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

function buildBusGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const shell = extrudeSideProfile(
    [
      [-4.65, 0.42],
      [-4.72, 2.66],
      [-4.52, 2.76],
      [4.28, 2.76],
      [4.62, 2.52],
      [4.74, 1.48],
      [4.74, 0.52],
      [4.42, 0.4],
      [3.56, 0.4],
      [3.42, 0.86],
      [2.68, 0.86],
      [2.54, 0.4],
      [-2.54, 0.4],
      [-2.68, 0.86],
      [-3.42, 0.86],
      [-3.56, 0.4]
    ],
    2.24,
    0.09,
    1
  )
  parts.push(makePart(shell, 0x15803d))
  parts.push(makePart(new T.BoxGeometry(2.44, 0.2, 9.38), 0xf8fafc, 0, 0.94, 0))
  parts.push(makePart(new T.BoxGeometry(2.45, 0.08, 9.38), 0x0077c8, 0, 1.07, 0))

  const frontGlass = extrudeSideProfile(
    [
      [4.42, 2.48],
      [4.68, 2.38],
      [4.77, 1.45],
      [4.77, 1.24],
      [4.35, 1.24]
    ],
    2.18,
    0.02,
    1
  )
  parts.push(makePart(frontGlass, 0x13202b))
  parts.push(makePart(new T.BoxGeometry(2.43, 0.98, 8.2), 0x13202b, 0, 1.98, 0.08))
  for (let mz = -3.4; mz <= 3.6; mz += 1.4) {
    parts.push(makePart(new T.BoxGeometry(2.44, 1.0, 0.07), 0x15803d, 0, 1.98, mz))
  }

  const hvac = extrudeSideProfile(
    [
      [-1.65, 2.78],
      [-1.4, 3.04],
      [1.8, 3.04],
      [2.05, 2.78]
    ],
    1.56,
    0.05,
    1
  )
  parts.push(makePart(hvac, 0xf1f5f9))
  parts.push(makePart(new T.BoxGeometry(1.18, 0.17, 0.04), 0xfef08a, 0, 2.52, 4.74))
  parts.push(makePart(new T.BoxGeometry(1.56, 0.26, 0.05), 0x1c2128, 0, 0.56, 4.78))

  for (const sx of [-1.22, 1.22]) {
    const out = Math.sign(sx)
    parts.push(makePart(new T.CylinderGeometry(0.02, 0.02, 0.42, 5), 0x2a313a, sx + out * 0.14, 2.18, 4.65, 0, 0, Math.PI * 0.45))
    parts.push(makePart(new T.BoxGeometry(0.06, 0.28, 0.14), 0x1e242b, sx + out * 0.3, 2.12, 4.75))
  }
  for (const wz of [-3.05, 3.05]) {
    for (const sx of [-1.05, 1.05]) {
      parts.push(makePart(new T.CylinderGeometry(0.42, 0.42, 0.28, 10), 0x181b1f, sx, 0.42, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.3, 8), 0xcbd5e1, sx, 0.42, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

// Tinted layer (ONLY curved scooter body panels + rider's windbreaker jacket)
function buildMotoBodyGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const fairing = extrudeSideProfile(
    [
      [-0.78, 0.56],
      [-0.36, 0.72],
      [0.06, 0.66],
      [0.24, 0.36],
      [0.36, 0.42],
      [0.54, 0.88],
      [0.44, 0.96],
      [0.32, 0.84],
      [0.14, 0.32],
      [-0.12, 0.32],
      [-0.72, 0.48]
    ],
    0.3,
    0.038,
    1
  )
  parts.push(makePart(fairing, 0xffffff))

  const fender = extrudeSideProfile(
    [
      [0.34, 0.42],
      [0.56, 0.48],
      [0.68, 0.36],
      [0.48, 0.41],
      [0.34, 0.37]
    ],
    0.15,
    0.015,
    1
  )
  parts.push(makePart(fender, 0xffffff))

  const torso = loftRings(
    [
      { y: -0.02, rx: 0.14, rz: 0.1 },
      { y: 0.18, rx: 0.16, rz: 0.11, oz: 0.014 },
      { y: 0.38, rx: 0.18, rz: 0.115, oz: 0.02 },
      { y: 0.52, rx: 0.075, rz: 0.07 }
    ],
    8
  )
  parts.push(makePart(torso, 0xffffff, 0, 0.8, -0.14, 0.22, 0, 0))

  for (const s of [-1, 1]) {
    const sx = s * 0.17
    parts.push(makePart(new T.CylinderGeometry(0.044, 0.036, 0.24, 6), 0xffffff, sx, 1.15, -0.01, -0.45, 0, s * 0.12))
    parts.push(makePart(new T.CylinderGeometry(0.036, 0.028, 0.24, 6), 0xf4f6f8, s * 0.23, 1.03, 0.18, -1.08, s * 0.18, 0))
  }
  return mergeParts(parts)
}

// Untinted true-color scooter hardware, saddle, wheels, jeans, hands & helmeted rider head
function buildMotoTrimGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.11, 9), 0x181b1f, 0, 0.24, 0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.11, 9), 0x181b1f, 0, 0.24, -0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.15, 0.15, 0.12, 7), 0xc4ccd4, 0, 0.24, 0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.15, 0.15, 0.12, 7), 0xc4ccd4, 0, 0.24, -0.54, 0, 0, Math.PI / 2))

  const saddle = extrudeSideProfile(
    [
      [-0.66, 0.76],
      [-0.24, 0.82],
      [0.06, 0.74],
      [0.08, 0.68],
      [-0.68, 0.68]
    ],
    0.25,
    0.025,
    1
  )
  parts.push(makePart(saddle, 0x20242a))
  parts.push(makePart(new T.CylinderGeometry(0.024, 0.024, 0.62, 5), 0xc4ccd4, -0.07, 0.56, 0.48, -0.24, 0, 0))
  parts.push(makePart(new T.CylinderGeometry(0.024, 0.024, 0.62, 5), 0xc4ccd4, 0.07, 0.56, 0.48, -0.24, 0, 0))
  parts.push(makePart(new T.CylinderGeometry(0.018, 0.018, 0.62, 5), 0x9aa4ae, 0, 0.96, 0.34, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.044, 0.044, 0.58, 6), 0x4b5563, 0.18, 0.32, -0.36, Math.PI / 2 + 0.16, 0, 0))
  parts.push(makePart(new T.SphereGeometry(0.045, 5, 4), 0x22262b, -0.22, 1.04, 0.31, 0, 0, 0, 1.3, 0.75, 0.6))
  parts.push(makePart(new T.SphereGeometry(0.045, 5, 4), 0x22262b, 0.22, 1.04, 0.31, 0, 0, 0, 1.3, 0.75, 0.6))

  for (const s of [-1, 1]) {
    parts.push(makePart(new T.CylinderGeometry(0.068, 0.052, 0.36, 6), 0x1e293b, s * 0.13, 0.74, -0.03, -1.25, s * 0.12, 0))
    parts.push(makePart(new T.CylinderGeometry(0.05, 0.038, 0.36, 6), 0x1e293b, s * 0.16, 0.54, 0.16, 0.16, 0, 0))
    parts.push(makePart(new T.SphereGeometry(0.055, 6, 4), 0x262b33, s * 0.16, 0.36, 0.19, 0, 0, 0, 0.85, 0.65, 1.55))
    parts.push(makePart(new T.SphereGeometry(0.036, 5, 4), 0xdcb092, s * 0.27, 0.96, 0.33))
  }

  parts.push(makePart(new T.CylinderGeometry(0.046, 0.052, 0.12, 6), 0xdcb092, 0, 1.32, -0.02))
  parts.push(makePart(new T.SphereGeometry(0.088, 8, 6), 0xe2b496, 0, 1.43, 0.02, 0, 0, 0, 0.92, 1.04, 1.02))
  parts.push(makePart(new T.SphereGeometry(0.118, 9, 7), 0xf1f5f9, 0, 1.48, -0.01, -0.08, 0, 0, 0.98, 1.04, 1.08))
  parts.push(makePart(new T.CylinderGeometry(0.114, 0.114, 0.075, 8, 1, false, -0.95, 1.9), 0x141d26, 0, 1.46, 0.02))
  return mergeParts(parts)
}

function buildSignalHousingGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.CylinderGeometry(0.11, 0.13, 5.7, 8), 0xc4c9ce, 0, 2.85, 0))
  parts.push(makePart(new T.CylinderGeometry(0.07, 0.09, 6.2, 8), 0xc4c9ce, 3.0, 5.5, 0, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.BoxGeometry(0.28, 0.62, 0.26), 0x1e242b, 0.22, 3.85, 0))
  for (const ox of [1.8, 5.0]) {
    parts.push(makePart(new T.BoxGeometry(0.36, 0.96, 0.26), 0x1e242b, ox, 5.1, 0))
  }
  return mergeParts(parts)
}

// ---------------------------------------------------------------------------
// Sculpted 4-Joint Articulated Humans (Lofted Anatomies — Zero Lego Cubes!)
// ---------------------------------------------------------------------------

function buildHeadBaseParts(skinHex: number): T.BufferGeometry[] {
  const parts: T.BufferGeometry[] = []
  const neck = loftRings(
    [
      { y: 1.36, rx: 0.056, rz: 0.056 },
      { y: 1.49, rx: 0.046, rz: 0.051, oz: 0.008 }
    ],
    7
  )
  parts.push(makePart(neck, skinHex))
  const cranium = new T.SphereGeometry(0.092, 9, 7)
  parts.push(makePart(cranium, skinHex, 0, 1.565, 0.012, -0.06, 0, 0, 0.92, 1.12, 1.06))
  const chin = new T.SphereGeometry(0.056, 7, 5)
  parts.push(makePart(chin, skinHex, 0, 1.49, 0.046, 0.18, 0, 0, 0.98, 1.05, 0.96))
  for (const sx of [-0.084, 0.084]) {
    parts.push(makePart(new T.SphereGeometry(0.022, 5, 4), skinHex, sx, 1.545, -0.006, 0, 0, 0, 0.55, 1.2, 0.8))
  }
  return parts
}

function buildPersonHeadGeometry(kind: 'short' | 'long' | 'cap'): T.BufferGeometry {
  const skinHex = kind === 'long' ? 0xebbfa5 : 0xdcb092
  const parts = buildHeadBaseParts(skinHex)
  const hairHex = 0x1b1e23

  if (kind === 'short') {
    parts.push(makePart(new T.SphereGeometry(0.095, 9, 7), hairHex, 0, 1.59, -0.005, -0.1, 0, 0, 0.95, 0.98, 1.08))
    parts.push(makePart(new T.SphereGeometry(0.072, 7, 5), hairHex, 0, 1.635, 0.028, 0.14, 0, 0, 1.12, 0.72, 1.04))
  } else if (kind === 'long') {
    parts.push(makePart(new T.SphereGeometry(0.096, 9, 7), hairHex, 0, 1.585, -0.008, -0.08, 0, 0, 0.98, 1.02, 1.08))
    const ponytail = loftRings(
      [
        { y: 1.32, rx: 0.036, rz: 0.032 },
        { y: 1.43, rx: 0.054, rz: 0.046, oz: -0.01 },
        { y: 1.54, rx: 0.048, rz: 0.044 }
      ],
      6
    )
    parts.push(makePart(ponytail, hairHex, 0, 0, -0.095, 0.16, 0, 0))
  } else {
    parts.push(makePart(new T.SphereGeometry(0.092, 8, 6), hairHex, 0, 1.575, -0.012, 0, 0, 0, 0.94, 0.94, 1.0))
    parts.push(makePart(new T.SphereGeometry(0.102, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.54), 0x334155, 0, 1.585, 0.005, -0.08, 0, 0, 0.96, 0.98, 1.08))
    const brim = new T.CylinderGeometry(0.105, 0.112, 0.016, 8, 1, false, -0.9, 1.8)
    parts.push(makePart(brim, 0x1e293b, 0, 1.595, 0.072, 0.12, 0, 0, 1, 1, 1.25))
  }
  return mergeParts(parts)
}

function buildPersonTorsoGeometry(): T.BufferGeometry {
  const body = loftRings(
    [
      { y: 0.81, rx: 0.146, rz: 0.102, oz: -0.004, zBiasBack: 1.08 },
      { y: 0.95, rx: 0.132, rz: 0.094, oz: 0.004 },
      { y: 1.13, rx: 0.158, rz: 0.108, oz: 0.016, zBiasBack: 0.96 },
      { y: 1.3, rx: 0.178, rz: 0.106, oz: 0.014 },
      { y: 1.4, rx: 0.068, rz: 0.064, oz: 0.0 }
    ],
    9
  )
  return makePart(body, 0xffffff)
}

// Upper arm pivoting at shoulder (0, 0, 0) down to elbow at (0, -0.25, 0)
function buildPersonUpperArmGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.SphereGeometry(0.048, 5, 3), 0xffffff, 0, 0, 0))
  const sleeve = loftRings(
    [
      { y: -0.25, rx: 0.038, rz: 0.038 },
      { y: -0.14, rx: 0.044, rz: 0.044 },
      { y: -0.01, rx: 0.048, rz: 0.047 }
    ],
    7
  )
  parts.push(makePart(sleeve, 0xffffff))
  return mergeParts(parts)
}

// Forearm + sculpted bare hand pivoting at elbow (0, 0, 0)
function buildPersonForearmGeometry(skinHex = 0xdcb092): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const arm = loftRings(
    [
      { y: -0.24, rx: 0.027, rz: 0.025 },
      { y: -0.11, rx: 0.034, rz: 0.033 },
      { y: 0, rx: 0.037, rz: 0.036 }
    ],
    7
  )
  parts.push(makePart(arm, skinHex))
  parts.push(makePart(new T.SphereGeometry(0.035, 5, 3), skinHex, 0, 0, 0))
  parts.push(makePart(new T.SphereGeometry(0.038, 6, 5), skinHex, 0, -0.285, 0.008, 0.1, 0, 0, 0.56, 1.38, 0.92))
  return mergeParts(parts)
}

// Upper trouser thigh pivoting at hip (0, 0, 0) down to knee at (0, -0.39, 0)
function buildPersonThighGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.SphereGeometry(0.068, 5, 3), 0xffffff, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 1.04))
  const thigh = loftRings(
    [
      { y: -0.39, rx: 0.049, rz: 0.05 },
      { y: -0.2, rx: 0.061, rz: 0.064, oz: 0.006 },
      { y: 0, rx: 0.068, rz: 0.071 }
    ],
    7
  )
  parts.push(makePart(thigh, 0xffffff))
  return mergeParts(parts)
}

// Lower calf + sculpted sneaker pivoting at knee (0, 0, 0) down to sole y = -0.45
function buildPersonShinGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const shin = loftRings(
    [
      { y: -0.37, rx: 0.039, rz: 0.04 },
      { y: -0.18, rx: 0.046, rz: 0.05, oz: -0.007 },
      { y: 0, rx: 0.048, rz: 0.049 }
    ],
    7
  )
  parts.push(makePart(shin, 0xffffff))
  parts.push(makePart(new T.SphereGeometry(0.049, 5, 3), 0xffffff, 0, 0, 0))
  const upper = extrudeSideProfile(
    [
      [-0.075, -0.428],
      [-0.065, -0.365],
      [0.015, -0.365],
      [0.145, -0.4],
      [0.155, -0.428]
    ],
    0.088,
    0.012,
    1
  )
  parts.push(makePart(upper, 0x1e242c, 0, 0, 0.012))
  parts.push(makePart(new T.BoxGeometry(0.105, 0.022, 0.245), 0xe2e8f0, 0, -0.439, 0.048))
  return mergeParts(parts)
}

function buildBackpackGeometry(): T.BufferGeometry {
  const pack = extrudeSideProfile(
    [
      [-0.14, -0.2],
      [-0.16, 0.14],
      [-0.08, 0.21],
      [0.01, 0.18],
      [0.01, -0.2]
    ],
    0.22,
    0.03,
    1
  )
  return makePart(pack, 0xffffff, 0, 0.02, -0.115)
}

function buildNonLaGeometry(): T.BufferGeometry {
  const cone = new T.ConeGeometry(0.215, 0.155, 14, 1, true)
  const parts: T.BufferGeometry[] = [
    makePart(cone, 0xe8d5a8, 0, 1.66, 0.01, -0.05, 0, 0),
    makePart(new T.ConeGeometry(0.205, 0.148, 14), 0xd4be8b, 0, 1.652, 0.01, -0.05, 0, 0)
  ]
  return mergeParts(parts)
}

function makeInstMat(opts: T.MeshStandardMaterialParameters, alwaysLit = false) {
  const m = new T.MeshStandardMaterial(opts)
  m.userData = { noAge: true, ...(alwaysLit ? { alwaysLit: true } : {}) }
  return m
}

function detectAviationBeacons(scene: T.Scene): { x: number; y: number; z: number; size: number; phase: number }[] {
  const beacons: { x: number; y: number; z: number; size: number; phase: number }[] = [
    { x: 185, y: 450, z: -195, size: 1.55, phase: 0.0 },
    { x: -95, y: 252, z: -620, size: 1.55, phase: 0.7 }
  ]

  const addUnique = (x: number, y: number, z: number, size: number) => {
    for (const b of beacons) {
      if ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < 25) return
    }
    if (beacons.length < 20) {
      beacons.push({ x, y, z, size, phase: beacons.length * 0.43 })
    }
  }

  const clusters: { sx: number; sy: number; sz: number; maxY: number; n: number }[] = []
  const tmpV = new T.Vector3()
  scene.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material as T.MeshStandardMaterial | undefined
    if (!mat || !(mat instanceof T.MeshStandardMaterial)) return
    const isRedEmissive =
      mat.emissiveIntensity > 1.0 && mat.emissive.r > 0.6 && mat.emissive.g < 0.35 && mat.emissive.b < 0.35
    if (!isRedEmissive) return
    const pos = o.geometry.attributes.position
    if (!pos) return
    o.updateMatrixWorld()
    for (let i = 0; i < pos.count; i++) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld)
      const py = tmpV.y
      if (py < 18) continue
      const px = tmpV.x
      const pz = tmpV.z
      let matched = false
      for (const c of clusters) {
        const cx = c.sx / c.n
        const cy = c.sy / c.n
        const cz = c.sz / c.n
        if ((px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2 < 16) {
          c.sx += px
          c.sy += py
          c.sz += pz
          if (py > c.maxY) c.maxY = py
          c.n++
          matched = true
          break
        }
      }
      if (!matched && clusters.length < 24) {
        clusters.push({ sx: px, sy: py, sz: pz, maxY: py, n: 1 })
      }
    }
  })

  for (const c of clusters) {
    const cx = c.sx / c.n
    const cy = c.maxY + 0.15
    const cz = c.sz / c.n
    const size = cy > 150 ? 1.45 : cy > 55 ? 0.95 : 0.65
    addUnique(cx, cy, cz, size)
  }

  const fallbackTowers: [number, number, number, number][] = [
    [135, 198, -110, 1.1],
    [155, 175, -245, 1.05],
    [225, 188, -165, 1.1],
    [118, 156, -185, 1.0],
    [95, 128, -58, 0.9],
    [-116, 100, -68, 0.9],
    [-128, 112, -212, 0.95],
    [-216, 108, -116, 0.95],
    [-64, 34, 88, 0.65],
    [-64, 34, -92, 0.65]
  ]
  for (const [fx, fy, fz, fs] of fallbackTowers) {
    if (beacons.length >= 18) break
    addUnique(fx, fy, fz, fs)
  }

  return beacons
}

type LaneVehicle = {
  road: 'dbp' | 'nhc'
  laneX: number
  dir: -1 | 1
  kind: 'car' | 'bus' | 'moto'
  typeSlot: number
  z: number
  vMax: number
  speed: number
  halfLen: number
  lampStart: number
}

type PersonSpec = {
  zone: 'platA' | 'platB' | 'concourse' | 'skybridge' | 'crosswalk' | 'vendor'
  headKind: 'short' | 'long' | 'cap'
  headSlot: number
  hasNonLa: boolean
  nonLaSlot: number
  bagSlot: number
  x: number
  y: number
  z: number
  x0: number
  z0: number
  x1: number
  z1: number
  speed: number
  phase: number
  ry: number
  scale: number
  boardSide?: 1 | -1
  boardDoor?: 'benThanh' | 'suoiTien'
  crossStartDir?: 1 | -1
}

export function createLivingSaigon(
  scene: T.Scene,
  probes: T.Data3DTexture
): (elapsed: number, doors: { doorOpenA: number; doorOpenB: number }) => void {
  const group = new T.Group()
  group.name = 'Living Saigon Layer'
  scene.add(group)

  const rnd = random(202605)

  // -------------------------------------------------------------------------
  // 1. Synced PSDs on operating ke 2/3 (48 leaves) & amber warning LEDs
  // -------------------------------------------------------------------------
  const psdGlassMat = makeInstMat({
    color: 0xa2d6e8,
    roughness: 0.09,
    metalness: 0.16,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  })
  const psdFrameMat = makeInstMat({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.56,
    vertexColors: true
  })
  const amberLedMat = makeInstMat(
    {
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.4,
      roughness: 0.2,
      metalness: 0.1
    },
    true
  )

  const psdGlassMesh = new T.InstancedMesh(new T.BoxGeometry(0.024, 0.94, 0.82), psdGlassMat, PSD_LEAVES)
  const psdFrameMesh = new T.InstancedMesh(buildPsdFrameGeometry(), psdFrameMat, PSD_LEAVES)
  const amberLedMesh = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.09, 0.12), amberLedMat, PSD_LEAVES + 4)

  // -------------------------------------------------------------------------
  // 2. Multi-Lane Flowing Traffic (~72 sculpted vehicles)
  // -------------------------------------------------------------------------
  const CAR_COUNT = 36
  const BUS_COUNT = 8
  const MOTO_COUNT = 28
  const LAMP_COUNT = (CAR_COUNT + BUS_COUNT) * 2 + MOTO_COUNT // 116

  const carBodyMat = makeInstMat({ color: 0xffffff, roughness: 0.24, metalness: 0.5, vertexColors: true })
  const carTrimMat = makeInstMat({ color: 0xffffff, roughness: 0.36, metalness: 0.44, vertexColors: true })
  const busMat = makeInstMat({ color: 0xffffff, roughness: 0.3, metalness: 0.26, vertexColors: true })
  const motoBodyMat = makeInstMat({ color: 0xffffff, roughness: 0.32, metalness: 0.36, vertexColors: true })
  const motoTrimMat = makeInstMat({ color: 0xffffff, roughness: 0.46, metalness: 0.28, vertexColors: true })
  const headLampMat = makeInstMat(
    { color: 0xfff5d8, emissive: 0xfff5d8, emissiveIntensity: 4.0, roughness: 0.16, metalness: 0.08 },
    true
  )
  const tailLampMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.4, roughness: 0.18, metalness: 0.08 },
    true
  )

  const carBodyMesh = new T.InstancedMesh(buildCarBodyGeometry(), carBodyMat, CAR_COUNT)
  const carTrimMesh = new T.InstancedMesh(buildCarTrimGeometry(), carTrimMat, CAR_COUNT)
  const busMesh = new T.InstancedMesh(buildBusGeometry(), busMat, BUS_COUNT)
  const motoBodyMesh = new T.InstancedMesh(buildMotoBodyGeometry(), motoBodyMat, MOTO_COUNT)
  const motoTrimMesh = new T.InstancedMesh(buildMotoTrimGeometry(), motoTrimMat, MOTO_COUNT)
  const headLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.24, 0.11, 0.05), headLampMat, LAMP_COUNT)
  const tailLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.26, 0.11, 0.05), tailLampMat, LAMP_COUNT)

  // -------------------------------------------------------------------------
  // 3. Signal Heads, Walk/Don't-Walk Icons & Aviation Obstruction Beacons
  // -------------------------------------------------------------------------
  const signalHousingMat = makeInstMat({ color: 0xffffff, roughness: 0.42, metalness: 0.56, vertexColors: true })
  const redLedMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 4.0, roughness: 0.18, metalness: 0.08 },
    true
  )
  const greenLedMat = makeInstMat(
    { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 3.8, roughness: 0.18, metalness: 0.08 },
    true
  )

  const beacons = detectAviationBeacons(scene)
  const RED_LED_COUNT = 4 + 2 + beacons.length
  const signalHousingMesh = new T.InstancedMesh(buildSignalHousingGeometry(), signalHousingMat, 2)
  const redLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), redLedMat, RED_LED_COUNT)
  const greenLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), greenLedMat, 6)

  // -------------------------------------------------------------------------
  // 4. Sculpted 4-Joint Articulated Humans (76 people) + Backpacks + Non La
  // -------------------------------------------------------------------------
  const PEOPLE_COUNT = 76
  const MAX_HEAD_SHORT = 38
  const MAX_HEAD_LONG = 28
  const MAX_HEAD_CAP = 20
  const BAG_COUNT = 34
  const NONLA_COUNT = 8

  const personClothMat = makeInstMat({ color: 0xffffff, roughness: 0.76, metalness: 0.04, vertexColors: true })
  const personSkinMat = makeInstMat({ color: 0xffffff, roughness: 0.64, metalness: 0.04, vertexColors: true })
  const personBagMat = makeInstMat({ color: 0xffffff, roughness: 0.68, metalness: 0.08, vertexColors: true })

  const personHeadShortMesh = new T.InstancedMesh(buildPersonHeadGeometry('short'), personSkinMat, MAX_HEAD_SHORT)
  const personHeadLongMesh = new T.InstancedMesh(buildPersonHeadGeometry('long'), personSkinMat, MAX_HEAD_LONG)
  const personHeadCapMesh = new T.InstancedMesh(buildPersonHeadGeometry('cap'), personSkinMat, MAX_HEAD_CAP)
  const personTorsoMesh = new T.InstancedMesh(buildPersonTorsoGeometry(), personClothMat, PEOPLE_COUNT)
  const personUpperArmLMesh = new T.InstancedMesh(buildPersonUpperArmGeometry(), personClothMat, PEOPLE_COUNT)
  const personUpperArmRMesh = new T.InstancedMesh(buildPersonUpperArmGeometry(), personClothMat, PEOPLE_COUNT)
  const personForearmLMesh = new T.InstancedMesh(buildPersonForearmGeometry(), personSkinMat, PEOPLE_COUNT)
  const personForearmRMesh = new T.InstancedMesh(buildPersonForearmGeometry(), personSkinMat, PEOPLE_COUNT)
  const personThighLMesh = new T.InstancedMesh(buildPersonThighGeometry(), personClothMat, PEOPLE_COUNT)
  const personThighRMesh = new T.InstancedMesh(buildPersonThighGeometry(), personClothMat, PEOPLE_COUNT)
  const personShinLMesh = new T.InstancedMesh(buildPersonShinGeometry(), personClothMat, PEOPLE_COUNT)
  const personShinRMesh = new T.InstancedMesh(buildPersonShinGeometry(), personClothMat, PEOPLE_COUNT)
  const personBagMesh = new T.InstancedMesh(buildBackpackGeometry(), personBagMat, BAG_COUNT)
  const personNonLaMesh = new T.InstancedMesh(buildNonLaGeometry(), personClothMat, NONLA_COUNT)

  const allMeshes: T.InstancedMesh[] = [
    psdGlassMesh,
    psdFrameMesh,
    amberLedMesh,
    carBodyMesh,
    carTrimMesh,
    busMesh,
    motoBodyMesh,
    motoTrimMesh,
    headLampMesh,
    tailLampMesh,
    signalHousingMesh,
    redLedMesh,
    greenLedMesh,
    personHeadShortMesh,
    personHeadLongMesh,
    personHeadCapMesh,
    personTorsoMesh,
    personUpperArmLMesh,
    personUpperArmRMesh,
    personForearmLMesh,
    personForearmRMesh,
    personThighLMesh,
    personThighRMesh,
    personShinLMesh,
    personShinRMesh,
    personBagMesh,
    personNonLaMesh
  ]

  for (const m of allMeshes) {
    m.castShadow = false
    m.receiveShadow = true
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(m)
  }

  // Park unused cap/head/nonLa slots cleanly offscreen
  const parkOffscreen = (inst: T.InstancedMesh, start: number) => {
    const zMat = new T.Matrix4().makeScale(0.0001, 0.0001, 0.0001).setPosition(0, -500, 0)
    for (let k = start; k < inst.count; k++) inst.setMatrixAt(k, zMat)
  }

  // -------------------------------------------------------------------------
  // Populate Vehicles & Colors (48 Dien Bien Phu + 24 Nguyen Huu Canh = 72)
  // -------------------------------------------------------------------------
  const vehicles: LaneVehicle[] = []
  let carSlot = 0
  let busSlot = 0
  let motoSlot = 0
  let lampCursor = 0

  const carColors = [
    0xf1f5f9, // Pearl white
    0xcbd5e1, // Metallic silver
    0x334155, // Graphite SUV
    0x1e293b, // Midnight black
    0xfacc15, // Vinasun yellow taxi
    0x14b8a6, // Xanh SM teal EV
    0x881337, // Deep burgundy
    0x1d4ed8 // Sapphire blue
  ]
  const riderColors = [
    0x15803d, // Grab emerald windbreaker
    0x0369a1, // Steel blue hoodie
    0x334155, // Charcoal commuter jacket
    0x991b1b, // Burgundy scooter + jacket
    0xd6d3d1, // Sand beige jacket
    0x475569, // Slate windbreaker
    0xb45309, // Muted amber trim
    0xf1f5f9 // Crisp pearl scooter
  ]

  const registerVehicle = (
    road: 'dbp' | 'nhc',
    laneX: number,
    dir: -1 | 1,
    kind: 'car' | 'bus' | 'moto',
    z: number,
    vMax: number,
    colorSeed: number
  ) => {
    let typeSlot = 0
    if (kind === 'car') {
      typeSlot = carSlot++
      carBodyMesh.setColorAt(typeSlot, new T.Color(carColors[colorSeed % carColors.length]))
    } else if (kind === 'bus') {
      typeSlot = busSlot++
    } else {
      typeSlot = motoSlot++
      motoBodyMesh.setColorAt(typeSlot, new T.Color(riderColors[colorSeed % riderColors.length]))
    }
    const lampsForVeh = kind === 'moto' ? 1 : 2
    const lampStart = lampCursor
    lampCursor += lampsForVeh
    const halfLen = kind === 'bus' ? 4.8 : kind === 'car' ? 2.25 : 0.9
    vehicles.push({ road, laneX, dir, kind, typeSlot, z, vMax, speed: vMax * 0.8, halfLen, lampStart })
  }

  const dbpLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: -54.5, dir: -1, speed: 11.4, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car', 'moto'] },
    { x: -50.2, dir: -1, speed: 13.4, kinds: ['car', 'car', 'moto', 'car', 'bus', 'car', 'car', 'moto'] },
    { x: -45.8, dir: -1, speed: 15.6, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -39.5, dir: 1, speed: 15.8, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -35.2, dir: 1, speed: 13.6, kinds: ['car', 'bus', 'car', 'car', 'moto', 'car', 'car', 'moto'] },
    { x: -31.0, dir: 1, speed: 11.6, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car'] }
  ]
  for (let li = 0; li < dbpLanes.length; li++) {
    const lane = dbpLanes[li]
    const n = lane.kinds.length
    for (let vi = 0; vi < n; vi++) {
      const z = -250 + ((vi + 0.35 + rnd() * 0.3) / n) * 500
      registerVehicle('dbp', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, li * 13 + vi)
    }
  }

  const nhcLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: 16.0, dir: -1, speed: 11.2, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto'] },
    { x: 19.2, dir: -1, speed: 13.5, kinds: ['car', 'car', 'car', 'moto', 'car', 'car'] },
    { x: 23.8, dir: 1, speed: 13.8, kinds: ['car', 'car', 'car', 'car', 'moto', 'car'] },
    { x: 27.0, dir: 1, speed: 11.5, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto'] }
  ]
  const nhcGroups: LaneVehicle[][] = []
  for (let li = 0; li < nhcLanes.length; li++) {
    const lane = nhcLanes[li]
    const n = lane.kinds.length
    const grp: LaneVehicle[] = []
    for (let vi = 0; vi < n; vi++) {
      const z = -195 + ((vi + 0.4 + rnd() * 0.2) / n) * 360
      registerVehicle('nhc', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, 100 + li * 11 + vi)
      grp.push(vehicles[vehicles.length - 1])
    }
    nhcGroups.push(grp)
  }

  if (carBodyMesh.instanceColor) carBodyMesh.instanceColor.needsUpdate = true
  if (motoBodyMesh.instanceColor) motoBodyMesh.instanceColor.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 2 Static Traffic Signal Masts
  // -------------------------------------------------------------------------
  const dummy = new T.Object3D()
  dummy.rotation.order = 'YXZ'
  dummy.position.set(14.2, -11.2, -14.2)
  dummy.rotation.set(0, 0, 0)
  dummy.scale.set(1, 1, 1)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(0, dummy.matrix)
  dummy.position.set(28.8, -11.2, -14.2)
  dummy.rotation.set(0, Math.PI, 0)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(1, dummy.matrix)
  signalHousingMesh.instanceMatrix.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 76 Articulated People across All Station Zones & Street Plazas
  // -------------------------------------------------------------------------
  const people: PersonSpec[] = []
  // Natural Vietnamese commuter wardrobe (muted realistic linens, polos, jackets, denim, chinos)
  const shirtPalette = [
    0xeef2f6, // Crisp off-white office shirt
    0xcbd5e1, // Dove grey polo
    0x274c77, // Muted navy blazer/shirt
    0x3a5a40, // Sage olive jacket
    0x1e3a5f, // Deep slate indigo
    0xd6b89c, // Warm beige linen
    0x8b3a3a, // Muted wine blouse
    0x4a6b82, // Dusty steel blue
    0x6b705c, // Stone moss shirt
    0xb56547, // Terracotta pastel tee
    0x1f7a8c // Hurc metro aqua shirt
  ]
  const pantsPalette = [0x1e293b, 0x2f3b4c, 0x262930, 0x3b4252, 0x4b4a45, 0x374151]
  const bagPalette = [0x1e293b, 0x334155, 0x451a03, 0x1e3a5f, 0x3f3f46]

  let shortCount = 0
  let longCount = 0
  let capCount = 0
  let bagCursor = 0
  let nonLaCursor = 0

  const addPerson = (
    spec: Omit<PersonSpec, 'headKind' | 'headSlot' | 'hasNonLa' | 'nonLaSlot' | 'bagSlot'>,
    preferHat = false
  ) => {
    const idx = people.length
    if (idx >= PEOPLE_COUNT) return

    let headKind: 'short' | 'long' | 'cap' = 'short'
    let headSlot = 0
    if ((preferHat || idx % 5 === 4) && capCount < MAX_HEAD_CAP) {
      headKind = 'cap'
      headSlot = capCount++
    } else if (idx % 3 === 1 && longCount < MAX_HEAD_LONG) {
      headKind = 'long'
      headSlot = longCount++
    } else if (shortCount < MAX_HEAD_SHORT) {
      headKind = 'short'
      headSlot = shortCount++
    } else if (longCount < MAX_HEAD_LONG) {
      headKind = 'long'
      headSlot = longCount++
    } else {
      headKind = 'cap'
      headSlot = capCount++
    }

    const hasNonLa = preferHat && nonLaCursor < NONLA_COUNT
    const nonLaSlot = hasNonLa ? nonLaCursor++ : -1
    const wantBag = !hasNonLa && bagCursor < BAG_COUNT && (spec.zone === 'platA' || spec.zone === 'concourse' || spec.zone === 'skybridge') && idx % 2 === 0
    const bagSlot = wantBag ? bagCursor++ : -1

    people.push({ ...spec, headKind, headSlot, hasNonLa, nonLaSlot, bagSlot })

    const shirt = new T.Color(shirtPalette[(idx * 5 + Math.floor(rnd() * 3)) % shirtPalette.length])
    const pants = new T.Color(pantsPalette[(idx * 3 + Math.floor(rnd() * 3)) % pantsPalette.length])
    personTorsoMesh.setColorAt(idx, shirt)
    personUpperArmLMesh.setColorAt(idx, shirt)
    personUpperArmRMesh.setColorAt(idx, shirt)
    personThighLMesh.setColorAt(idx, pants)
    personThighRMesh.setColorAt(idx, pants)
    personShinLMesh.setColorAt(idx, pants)
    personShinRMesh.setColorAt(idx, pants)
    if (bagSlot >= 0) {
      personBagMesh.setColorAt(bagSlot, new T.Color(bagPalette[bagSlot % bagPalette.length]))
    }
    if (nonLaSlot >= 0) {
      personNonLaMesh.setColorAt(nonLaSlot, new T.Color(0xffffff))
    }
  }

  // 2F Platform A (18 commuters)
  for (let i = 0; i < 8; i++) {
    const isEast = i < 4
    const bayIdx = [1, 4, 7, 10][i % 4]
    const bz = PSD_FIRST_Z + (PSD_STOP_START_IDX + bayIdx) * PSD_STEP_Z + (rnd() - 0.5) * 0.45
    const qx = isEast ? 3.2 + (i % 2) * 0.22 : -3.2 - (i % 2) * 0.22
    addPerson({
      zone: 'platA',
      x: qx,
      y: 0,
      z: bz,
      x0: qx,
      z0: bz,
      x1: qx,
      z1: bz,
      speed: 0,
      phase: rnd() * Math.PI * 2,
      ry: (isEast ? Math.PI * 0.5 : -Math.PI * 0.5) + (rnd() - 0.5) * 0.28,
      scale: 0.96 + rnd() * 0.08,
      ...(isEast ? {} : { boardSide: -1 as const, boardDoor: 'benThanh' as const })
    })
  }
  for (let i = 0; i < 10; i++) {
    const sideX = (i % 2 === 0 ? 1 : -1) * (2.65 + (i % 3) * 0.22)
    const zStart = -44 + ((i * 8.5) % 86)
    const span = 18 + rnd() * 14
    const z0 = Math.max(-48, zStart - span * 0.5)
    const z1 = Math.min(48, zStart + span * 0.5)
    addPerson({
      zone: 'platA',
      x: sideX,
      y: 0,
      z: zStart,
      x0: sideX,
      z0,
      x1: sideX,
      z1,
      speed: 1.05 + rnd() * 0.42,
      phase: rnd() * Math.PI * 2,
      ry: i % 2 === 0 ? 0 : Math.PI,
      scale: 0.96 + rnd() * 0.09
    })
  }

  // 2F Platform B (8 commuters)
  for (let i = 0; i < 8; i++) {
    const laneX = i < 4 ? -13.9 - (i % 2) * 0.35 : -19.4 + (i % 2) * 0.35
    const isWalk = i % 2 === 1
    const zMid = -34 + i * 9.5
    addPerson({
      zone: 'platB',
      x: laneX,
      y: 0,
      z: zMid,
      x0: laneX,
      z0: isWalk ? Math.max(-46, zMid - 12) : zMid,
      x1: laneX,
      z1: isWalk ? Math.min(46, zMid + 12) : zMid,
      speed: isWalk ? 1.05 + rnd() * 0.35 : 0,
      phase: rnd() * Math.PI * 2,
      ry: i < 4 ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.95 + rnd() * 0.09,
      ...(i < 4 && !isWalk ? { boardSide: 1 as const, boardDoor: 'suoiTien' as const } : {})
    })
  }

  // 1F Concourse (16 passengers walking between ticket hall, AFC gates & escalators)
  const concourseCols = [-14.0, -10.2, -6.4, -3.1, 3.3]
  const concourseRows = [-34, -24, 24, 34]
  for (let i = 0; i < 16; i++) {
    if (i < 6) {
      const rz = concourseRows[i % concourseRows.length] + (i >= 4 ? 1.4 : 0)
      const cx = -12 + i * 3.2
      addPerson({
        zone: 'concourse',
        x: cx,
        y: -5.4,
        z: rz,
        x0: -15.5,
        z0: rz,
        x1: 4.5,
        z1: rz,
        speed: 1.15 + rnd() * 0.35,
        phase: rnd() * Math.PI * 2,
        ry: Math.PI * 0.5,
        scale: 0.96 + rnd() * 0.09
      })
    } else if (i < 12) {
      const lx = concourseCols[i % concourseCols.length]
      const zMid = i % 2 === 0 ? -24 : 24
      addPerson({
        zone: 'concourse',
        x: lx,
        y: -5.4,
        z: zMid,
        x0: lx,
        z0: zMid - 14,
        x1: lx,
        z1: zMid + 14,
        speed: 1.2 + rnd() * 0.3,
        phase: rnd() * Math.PI * 2,
        ry: 0,
        scale: 0.96 + rnd() * 0.09
      })
    } else {
      const sx = -10.8 + (i - 12) * 1.4
      const sz = -4.2 + (i % 2) * 8.4
      addPerson({
        zone: 'concourse',
        x: sx,
        y: -5.4,
        z: sz,
        x0: sx,
        z0: sz,
        x1: sx,
        z1: sz,
        speed: 0,
        phase: rnd() * Math.PI * 2,
        ry: (i % 2 === 0 ? 0.5 : -0.5) + (rnd() - 0.5) * 0.3,
        scale: 0.95 + rnd() * 0.09
      })
    }
  }

  // ~106m Skybridge Strollers (8 people: y = -5.4m, z in [-15.1, -13.3])
  for (let i = 0; i < 8; i++) {
    const isEastSpan = i < 4
    const sz = -14.2 + (i % 2 === 0 ? -0.65 : 0.65)
    const x0 = isEastSpan ? 10.5 : -62.5
    const x1 = isEastSpan ? 31.8 : -27.5
    addPerson({
      zone: 'skybridge',
      x: x0 + ((i % 4) / 4) * (x1 - x0),
      y: -5.4,
      z: sz,
      x0,
      z0: sz,
      x1,
      z1: sz,
      speed: 1.25 + rnd() * 0.4,
      phase: rnd() * Math.PI * 2,
      ry: i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.96 + rnd() * 0.09
    })
  }

  // Ground G Nguyen Huu Canh zebra crosswalk pedestrians (14 people scattered organically at both curbs)
  for (let i = 0; i < 14; i++) {
    const startWest = i < 7
    const slot = i % 7
    const cz = -15.4 + (slot / 6) * 2.55 + (rnd() - 0.5) * 0.22
    const westX = 11.7 + (slot % 3) * 0.72 + (rnd() - 0.5) * 0.32
    const eastX = 29.75 + (slot % 3) * 0.78 + (rnd() - 0.5) * 0.34
    const xCurb = startWest ? westX : eastX
    addPerson({
      zone: 'crosswalk',
      x: xCurb,
      y: -11.2,
      z: cz,
      x0: westX,
      z0: cz,
      x1: eastX,
      z1: cz,
      speed: 1.85 + rnd() * 0.32,
      phase: rnd() * Math.PI * 2,
      ry: (startWest ? Math.PI * 0.5 : -Math.PI * 0.5) + (rnd() - 0.5) * 0.35,
      scale: 0.95 + rnd() * 0.09,
      crossStartDir: startWest ? 1 : -1
    })
  }

  // Ground G Sidewalk Vendors & Patrons (12 people: vendors wearing traditional Non La!)
  const vendorSpots: [number, number, number, boolean, boolean][] = [
    [37.4, -22.8, -Math.PI * 0.5, false, true],
    [36.4, -23.6, Math.PI * 0.44, false, false],
    [35.2, -27.2, Math.PI * 0.55, false, false],
    [38.8, -26.2, -Math.PI * 0.25, true, false],
    [37.3, 6.5, -Math.PI * 0.48, false, true],
    [35.6, 4.4, Math.PI * 0.38, false, false],
    [35.8, -21.2, Math.PI * 0.62, false, false],
    [37.4, 2.5, 0, true, false],
    [37.5, 15.8, -Math.PI * 0.5, false, true],
    [36.5, 13.5, Math.PI * 0.46, false, false],
    [39.2, 16.5, Math.PI, true, false],
    [33.2, -18.0, 0, true, false]
  ]
  for (const [vx, vz, vry, walks, isVendor] of vendorSpots) {
    addPerson(
      {
        zone: 'vendor',
        x: vx,
        y: -11.2,
        z: vz,
        x0: vx,
        z0: walks ? Math.max(-31, vz - 5.5) : vz,
        x1: vx,
        z1: walks ? Math.min(19, vz + 5.5) : vz,
        speed: walks ? 0.95 + rnd() * 0.3 : 0,
        phase: rnd() * Math.PI * 2,
        ry: vry,
        scale: 0.96 + rnd() * 0.08
      },
      isVendor
    )
  }

  parkOffscreen(personHeadShortMesh, shortCount)
  parkOffscreen(personHeadLongMesh, longCount)
  parkOffscreen(personHeadCapMesh, capCount)
  parkOffscreen(personBagMesh, bagCursor)
  parkOffscreen(personNonLaMesh, nonLaCursor)

  for (const inst of [
    personTorsoMesh,
    personUpperArmLMesh,
    personUpperArmRMesh,
    personThighLMesh,
    personThighRMesh,
    personShinLMesh,
    personShinRMesh,
    personBagMesh,
    personNonLaMesh
  ]) {
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }

  // -------------------------------------------------------------------------
  // Traffic Simulation Helpers (Nguyen Huu Canh signal queue + pre-warm)
  // -------------------------------------------------------------------------
  const NHC_MIN = -195
  const NHC_MAX = 165
  const NHC_SPAN = NHC_MAX - NHC_MIN

  function stepNhcTraffic(dt: number, sigT: number) {
    const redPhase = sigT >= 16
    const amberPhase = sigT >= 13 && sigT < 16

    for (const lane of nhcGroups) {
      const dir = lane[0].dir
      lane.sort((a, b) => (b.z - a.z) * dir)

      for (let i = 0; i < lane.length; i++) {
        const v = lane[i]
        const ahead = lane[(i - 1 + lane.length) % lane.length]
        let centerDist = (ahead.z - v.z) * dir
        if (centerDist <= 0) centerDist += NHC_SPAN
        let effectiveGap = centerDist - (v.halfLen + ahead.halfLen)

        if (redPhase || amberPhase) {
          const stopLine = dir > 0 ? -19.5 : -8.8
          const frontZ = v.z + dir * v.halfLen
          const distToStop = (stopLine - frontZ) * dir
          if (redPhase && distToStop >= -1.2 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          } else if (amberPhase && distToStop > 8.5 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          }
        }

        const minStopGap = 2.4
        const desiredClear = minStopGap + v.vMax * 0.85
        const targetSpeed =
          effectiveGap <= minStopGap
            ? 0
            : v.vMax * Math.min(1, Math.max(0, (effectiveGap - minStopGap) / desiredClear))

        const accel = targetSpeed >= v.speed ? 4.4 : 7.6
        if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * dt)
        else v.speed = Math.max(targetSpeed, v.speed - accel * dt)

        if (effectiveGap < 1.2 && v.speed > 0) v.speed = 0

        v.z += dir * v.speed * dt
        if (v.z > NHC_MAX) v.z -= NHC_SPAN
        else if (v.z < NHC_MIN) v.z += NHC_SPAN
      }
    }
  }

  for (let w = 0; w < 200; w++) {
    const warmSigT = (((w * 0.1 - 20) % 24) + 24) % 24
    stepNhcTraffic(0.1, warmSigT)
  }

  let prevElapsed = 0
  const vehMat = new T.Matrix4()
  const lampLocal = new T.Matrix4()
  const lampWorld = new T.Matrix4()
  const personRoot = new T.Matrix4()
  const headMat = new T.Matrix4()
  const jointA = new T.Matrix4()
  const jointB = new T.Matrix4()
  const worldA = new T.Matrix4()
  const worldB = new T.Matrix4()
  const localRot = new T.Matrix4()
  const tmpEuler = new T.Euler(0, 0, 0, 'YXZ')
  const tmpPos = new T.Vector3()
  const tmpScale = new T.Vector3()
  const idQuat = new T.Quaternion()

  const update = (elapsed: number, doors: { doorOpenA: number; doorOpenB: number }) => {
    const rawDt = elapsed - prevElapsed
    prevElapsed = elapsed
    if (rawDt > 0) {
      if (rawDt <= 0.25) {
        const sigTNow = ((elapsed % 24) + 24) % 24
        stepNhcTraffic(rawDt, sigTNow)
      } else {
        const simSpan = Math.min(24, rawDt)
        const steps = Math.max(1, Math.round(simSpan / 0.1))
        const stepDt = simSpan / steps
        const tBase = elapsed - simSpan
        for (let s = 1; s <= steps; s++) {
          const st = (((tBase + s * stepDt) % 24) + 24) % 24
          stepNhcTraffic(stepDt, st)
        }
      }
    }

    const sigT = ((elapsed % 24) + 24) % 24
    const isVehGreen = sigT < 13
    const isVehAmber = sigT >= 13 && sigT < 16
    const isVehRed = sigT >= 16

    // -----------------------------------------------------------------------
    // A. Synced PSD leaves on operating ke 2/3 & amber warning LEDs
    // -----------------------------------------------------------------------
    const movingA = doors.doorOpenA > 0.01 && doors.doorOpenA < 0.99
    const movingB = doors.doorOpenB > 0.01 && doors.doorOpenB < 0.99
    const flashOn = Math.sin(elapsed * 22) > -0.2

    let leafIdx = 0
    for (let k = 0; k < PSD_BAYS; k++) {
      const bayZ = PSD_FIRST_Z + (PSD_STOP_START_IDX + k) * PSD_STEP_Z
      for (const side of [0, 1] as const) {
        // Operating edges only: ke 2 (Platform A inner, to Ben Thanh) and
        // ke 3 (Platform B inner, to Suoi Tien); ke 1/4 leaves stay static.
        const xEdge = side === 0 ? -4.23 : -12.57
        const openVal = side === 0 ? doors.doorOpenA : doors.doorOpenB
        const isMoving = side === 0 ? movingA : movingB
        const slide = 0.62 * openVal

        for (const dir of [-1, 1] as const) {
          const lz = bayZ + dir * (0.45 + slide)
          const ry = dir > 0 ? 0 : Math.PI

          dummy.position.set(xEdge, 0.62, lz)
          dummy.rotation.set(0, ry, 0)
          dummy.scale.set(1, 1, 1)
          dummy.updateMatrix()
          psdGlassMesh.setMatrixAt(leafIdx, dummy.matrix)

          dummy.position.set(xEdge, 0, lz)
          dummy.updateMatrix()
          psdFrameMesh.setMatrixAt(leafIdx, dummy.matrix)

          if (isMoving && flashOn) {
            dummy.position.set(xEdge, 1.26, bayZ + dir * 0.95)
          } else {
            dummy.position.set(0, -500, 0)
          }
          dummy.rotation.set(0, 0, 0)
          dummy.scale.set(0.45, 0.4, 0.85)
          dummy.updateMatrix()
          amberLedMesh.setMatrixAt(leafIdx, dummy.matrix)

          leafIdx++
        }
      }
    }
    psdGlassMesh.instanceMatrix.needsUpdate = true
    psdFrameMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // B. Flowing Traffic (Dien Bien Phu continuous + Nguyen Huu Canh signalized)
    // -----------------------------------------------------------------------
    for (const v of vehicles) {
      let z = v.z
      let y = -11.2
      let pitch = 0

      if (v.road === 'dbp') {
        const raw = v.z + v.dir * v.vMax * elapsed + 250
        z = ((raw % 500) + 500) % 500 - 250
        y = sampleDienBienPhuY(z)
        const forwardSlope = sampleDienBienPhuY(z + 0.5 * v.dir) - sampleDienBienPhuY(z - 0.5 * v.dir)
        pitch = Math.atan2(forwardSlope, 1.0)
      }

      dummy.position.set(v.laneX, y, z)
      dummy.rotation.set(-pitch, v.dir > 0 ? 0 : Math.PI, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      vehMat.copy(dummy.matrix)

      if (v.kind === 'car') {
        carBodyMesh.setMatrixAt(v.typeSlot, vehMat)
        carTrimMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.66 : 0.66
          lampLocal.makeTranslation(sx, 0.56, 2.16)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.64, -2.16)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else if (v.kind === 'bus') {
        busMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.88 : 0.88
          lampLocal.makeTranslation(sx, 0.68, 4.74)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.88, -4.74)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else {
        motoBodyMesh.setMatrixAt(v.typeSlot, vehMat)
        motoTrimMesh.setMatrixAt(v.typeSlot, vehMat)
        lampLocal.compose(tmpPos.set(0, 0.92, 0.52), idQuat, tmpScale.set(0.55, 0.85, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        headLampMesh.setMatrixAt(v.lampStart, lampWorld)

        lampLocal.compose(tmpPos.set(0, 0.72, -0.7), idQuat, tmpScale.set(0.48, 0.75, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        tailLampMesh.setMatrixAt(v.lampStart, lampWorld)
      }
    }

    carBodyMesh.instanceMatrix.needsUpdate = true
    carTrimMesh.instanceMatrix.needsUpdate = true
    busMesh.instanceMatrix.needsUpdate = true
    motoBodyMesh.instanceMatrix.needsUpdate = true
    motoTrimMesh.instanceMatrix.needsUpdate = true
    headLampMesh.instanceMatrix.needsUpdate = true
    tailLampMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // C. Signal Heads, Pedestrian Walk/Don't-Walk LEDs & Aviation Beacons
    // -----------------------------------------------------------------------
    const signalHeads: [number, number][] = [
      [16.0, 1],
      [19.2, 1],
      [23.8, -1],
      [27.0, -1]
    ]
    for (let i = 0; i < 4; i++) {
      const [sx, faceZ] = signalHeads[i]
      const lz = -14.2 + faceZ * 0.14

      dummy.position.set(sx, isVehRed ? -11.2 + 5.4 : -500, lz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.78, 0.78, 0.55)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.set(sx, isVehAmber ? -11.2 + 5.1 : -500, lz)
      dummy.updateMatrix()
      amberLedMesh.setMatrixAt(PSD_LEAVES + i, dummy.matrix)

      dummy.position.set(sx, isVehGreen ? -11.2 + 4.8 : -500, lz)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(i, dummy.matrix)
    }

    const walkBlink = sigT < 22 || Math.sin(elapsed * 16) > 0
    for (let p = 0; p < 2; p++) {
      const px = p === 0 ? 14.56 : 28.44
      dummy.position.set(px, !isVehRed ? -11.2 + 3.98 : -500, -14.2)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.55, 0.75, 0.75)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(4 + p, dummy.matrix)

      dummy.position.set(px, isVehRed && walkBlink ? -11.2 + 3.72 : -500, -14.2)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(4 + p, dummy.matrix)
    }

    for (let b = 0; b < beacons.length; b++) {
      const bk = beacons[b]
      const pulse = Math.sin(elapsed * 3.1 + bk.phase)
      const lit = pulse > -0.15
      const s = lit ? bk.size * (0.85 + 0.25 * Math.max(0, pulse)) : 0
      dummy.position.set(bk.x, lit ? bk.y : -500, bk.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(Math.max(0.1, s))
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(6 + b, dummy.matrix)
    }

    amberLedMesh.instanceMatrix.needsUpdate = true
    redLedMesh.instanceMatrix.needsUpdate = true
    greenLedMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // D. Articulated 4-Joint Humans (Walking Knee/Elbow Flexion & Relaxed Idles)
    // -----------------------------------------------------------------------
    const cycleIdx = Math.floor(elapsed / 24)
    const walkPhase = isVehRed ? Math.min(1, Math.max(0, (sigT - 16) / 7.2)) : 0

    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      let px = p.x
      const py = p.y
      let pz = p.z
      let ry = p.ry
      let strideAmp = 0
      let stridePhase = p.phase

      if (p.zone === 'crosswalk') {
        const flip = cycleIdx % 2 === 1 ? -1 : 1
        const dirNow = (p.crossStartDir ?? 1) * flip
        const xFrom = dirNow > 0 ? p.x0 : p.x1
        const xTo = dirNow > 0 ? p.x1 : p.x0
        const smoothT = walkPhase * walkPhase * (3 - 2 * walkPhase)
        px = xFrom + (xTo - xFrom) * smoothT
        ry = dirNow > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
        if (isVehRed && walkPhase > 0.01 && walkPhase < 0.99) {
          strideAmp = 0.5
          stridePhase = p.phase + elapsed * 7.2
        }
      } else if (p.boardSide !== undefined) {
        const doorAmt = p.boardDoor === 'suoiTien' ? doors.doorOpenB : doors.doorOpenA
        const stepOffset = doorAmt > 0.45 ? 0.42 * Math.sin((doorAmt - 0.45) * 2.5) : 0
        px = p.x + p.boardSide * stepOffset
        ry = p.boardSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
        if (Math.abs(stepOffset) > 0.08 && doorAmt < 0.96) {
          strideAmp = 0.28
          stridePhase = p.phase + elapsed * 5.0
        }
      } else if (p.speed > 0) {
        const dx = p.x1 - p.x0
        const dz = p.z1 - p.z0
        const dist = Math.hypot(dx, dz)
        if (dist > 0.1) {
          const tripDur = dist / p.speed
          const uRaw = ((elapsed + p.phase * 3.7) % (tripDur * 2)) / tripDur
          const forward = uRaw <= 1
          const tLin = forward ? uRaw : 2 - uRaw
          px = p.x0 + dx * tLin
          pz = p.z0 + dz * tLin
          const dirSign = forward ? 1 : -1
          ry = Math.atan2(dx * dirSign, dz * dirSign)
          strideAmp = 0.46
          stridePhase = p.phase + elapsed * (p.speed * 4.4)
        }
      }

      const walking = strideAmp > 0.01
      const bob = walking
        ? Math.abs(Math.sin(stridePhase)) * 0.028
        : Math.sin(elapsed * 1.7 + p.phase) * 0.0035
      const hipRoll = walking ? Math.cos(stridePhase) * 0.025 : Math.sin(elapsed * 0.6 + p.phase) * 0.018

      dummy.position.set(px, py + bob, pz)
      dummy.rotation.set(walking ? 0.04 : 0.015, ry, hipRoll)
      dummy.scale.setScalar(p.scale)
      dummy.updateMatrix()
      personRoot.copy(dummy.matrix)

      personTorsoMesh.setMatrixAt(i, personRoot)

      // Natural head glance around while waiting
      const headLookY = walking ? 0.03 * Math.sin(stridePhase * 0.5) : 0.2 * Math.sin(elapsed * 0.55 + p.phase)
      const headTiltX = walking ? 0 : 0.04 * Math.cos(elapsed * 0.8 + p.phase)
      localRot.makeRotationFromEuler(tmpEuler.set(headTiltX, headLookY, -hipRoll * 0.6))
      headMat.multiplyMatrices(personRoot, localRot)

      if (p.headKind === 'short') personHeadShortMesh.setMatrixAt(p.headSlot, headMat)
      else if (p.headKind === 'long') personHeadLongMesh.setMatrixAt(p.headSlot, headMat)
      else personHeadCapMesh.setMatrixAt(p.headSlot, headMat)

      if (p.hasNonLa) personNonLaMesh.setMatrixAt(p.nonLaSlot, headMat)
      if (p.bagSlot >= 0) personBagMesh.setMatrixAt(p.bagSlot, personRoot)

      // 4-Joint Kinematics (Three.js +X rotation swings limb backward, -X forward!)
      const sL = walking ? Math.sin(stridePhase) : 0
      const thighAngleL = walking ? -strideAmp * sL : -0.04
      const thighAngleR = walking ? strideAmp * sL : 0.05
      const kneeFlexL = walking
        ? Math.max(0.05, 0.52 * strideAmp * (0.55 + 0.45 * Math.cos(stridePhase - 0.75)))
        : 0.04
      const kneeFlexR = walking
        ? Math.max(0.05, 0.52 * strideAmp * (0.55 - 0.45 * Math.cos(stridePhase - 0.75)))
        : 0.09

      // Arms swing opposite to legs with natural forward elbow bend (-elbowFlex around X)
      const upperArmL = walking ? strideAmp * 0.62 * sL : -0.06 + 0.03 * Math.sin(elapsed * 0.9 + p.phase)
      const upperArmR = walking ? -strideAmp * 0.62 * sL : 0.04 - 0.03 * Math.sin(elapsed * 0.9 + p.phase)
      const elbowBendL = walking ? Math.max(0.22, 0.36 - upperArmL * 0.45) : 0.36 + (i % 3) * 0.08
      const elbowBendR = walking ? Math.max(0.22, 0.36 - upperArmR * 0.45) : 0.42 - (i % 2) * 0.1

      // Left Upper Arm -> Forearm
      jointA.makeRotationFromEuler(tmpEuler.set(upperArmL, 0, -0.06)).setPosition(0.172, 1.335, 0.005)
      worldA.multiplyMatrices(personRoot, jointA)
      personUpperArmLMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(-elbowBendL, 0, 0.04)).setPosition(0, -0.25, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personForearmLMesh.setMatrixAt(i, worldB)

      // Right Upper Arm -> Forearm
      jointA.makeRotationFromEuler(tmpEuler.set(upperArmR, 0, 0.06)).setPosition(-0.172, 1.335, 0.005)
      worldA.multiplyMatrices(personRoot, jointA)
      personUpperArmRMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(-elbowBendR, 0, -0.04)).setPosition(0, -0.25, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personForearmRMesh.setMatrixAt(i, worldB)

      // Left Thigh -> Knee/Shin/Sneaker
      jointA.makeRotationFromEuler(tmpEuler.set(thighAngleL, 0, 0)).setPosition(0.088, 0.84, 0)
      worldA.multiplyMatrices(personRoot, jointA)
      personThighLMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(kneeFlexL, 0, 0)).setPosition(0, -0.39, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personShinLMesh.setMatrixAt(i, worldB)

      // Right Thigh -> Knee/Shin/Sneaker
      jointA.makeRotationFromEuler(tmpEuler.set(thighAngleR, 0, 0)).setPosition(-0.088, 0.84, 0)
      worldA.multiplyMatrices(personRoot, jointA)
      personThighRMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(kneeFlexR, 0, 0)).setPosition(0, -0.39, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personShinRMesh.setMatrixAt(i, worldB)
    }

    personHeadShortMesh.instanceMatrix.needsUpdate = true
    personHeadLongMesh.instanceMatrix.needsUpdate = true
    personHeadCapMesh.instanceMatrix.needsUpdate = true
    personTorsoMesh.instanceMatrix.needsUpdate = true
    personUpperArmLMesh.instanceMatrix.needsUpdate = true
    personUpperArmRMesh.instanceMatrix.needsUpdate = true
    personForearmLMesh.instanceMatrix.needsUpdate = true
    personForearmRMesh.instanceMatrix.needsUpdate = true
    personThighLMesh.instanceMatrix.needsUpdate = true
    personThighRMesh.instanceMatrix.needsUpdate = true
    personShinLMesh.instanceMatrix.needsUpdate = true
    personShinRMesh.instanceMatrix.needsUpdate = true
    personBagMesh.instanceMatrix.needsUpdate = true
    personNonLaMesh.instanceMatrix.needsUpdate = true
  }

  update(0, { doorOpenA: 0, doorOpenB: 0 })
  lightMaterials(group, probes, true)

  return update
}
