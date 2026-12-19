import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { createTropicalWoodland } from './foliage'
import { addNavZone, blockAt } from './nav'
import { box, label, paint, rod, slab, tube } from './parts'
import { photoTexture, surfaceMap } from './textures'

export const groundY = -11.2

export function sampleDienBienPhuY(z: number): number {
  if (z <= 45) return -11.2
  if (z < 115) return -11.2 + 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 45)) / 70))
  if (z <= 255) return -4.2
  if (z < 325) return -4.2 - 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 255)) / 70))
  return -11.2
}

export function tileBox(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tileSize = 6
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const px = pos.getX(i) * w
    const py = pos.getY(i) * h
    const pz = pos.getZ(i) * d
    if (ny > 0.5) uv.setXY(i, px / tileSize, pz / tileSize)
    else if (nx > 0.5) uv.setXY(i, pz / tileSize, py / tileSize)
    else uv.setXY(i, px / tileSize, py / tileSize)
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

export function paving(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  tileSize = 6
) {
  const geo = new T.PlaneGeometry(w, d)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * w) / tileSize, (uv.getY(i) * d) / tileSize)
  }
  const m = new T.Mesh(geo, mat)
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  m.receiveShadow = true
  parent.add(m)
  return m
}

function addPalmTree(
  parent: T.Group,
  leafMat: T.MeshStandardMaterial,
  barkMat: T.MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  h: number,
  rnd: () => number
) {
  const topX = x + (rnd() - 0.5) * 0.45
  const topZ = z + (rnd() - 0.5) * 0.45
  const midY = y + h * 0.52
  const midX = (x + topX) * 0.5 + (rnd() - 0.5) * 0.25
  const midZ = (z + topZ) * 0.5 + (rnd() - 0.5) * 0.25
  rod(parent, barkMat, x, y, z, midX, midY, midZ, 0.16, 7)
  rod(parent, barkMat, midX, midY, midZ, topX, y + h, topZ, 0.12, 7)

  const plane = new T.PlaneGeometry(1, 1)
  const fronds = 9
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rnd() * 0.35
    const len = 1.65 + rnd() * 0.65
    const tier = i < 4 ? 0.25 : -0.15
    const g = plane.clone()
    const u = g.attributes.uv
    const col = new Float32Array(u.count * 3)
    for (let k = 0; k < u.count; k++) {
      u.setXY(k, u.getX(k) * 0.48 + 0.01, u.getY(k) * 0.48 + 0.01)
      col[k * 3] = 0.42
      col[k * 3 + 1] = 0.72
      col[k * 3 + 2] = 0.3
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    const card = new T.Mesh(g, leafMat)
    card.position.set(topX + Math.cos(a) * len * 0.46, y + h + tier, topZ + Math.sin(a) * len * 0.46)
    card.rotation.order = 'YXZ'
    card.rotation.y = -a + Math.PI / 2
    card.rotation.x = Math.PI * 0.42 + (i % 2) * 0.18
    card.scale.set(len * 0.72, len, 1)
    parent.add(card)
  }
}

export type VehiclePalette = {
  bodyMat: T.MeshStandardMaterial
  darkGlass: T.MeshStandardMaterial
  tireMat: T.MeshStandardMaterial
  rimMat: T.MeshStandardMaterial
  chromeMat: T.MeshStandardMaterial
  headLamp: T.MeshStandardMaterial
  tailLamp: T.MeshStandardMaterial
  taxiRoof?: T.MeshStandardMaterial
}

export function addVehicle(
  parent: T.Group,
  x: number,
  y: number,
  z: number,
  ry: number,
  kind: 'bus' | 'sedan' | 'taxi' | 'truck' | 'moto',
  mats: VehiclePalette,
  riderJacketHex = 0x15803d
) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)

  const { bodyMat, darkGlass, tireMat, rimMat, chromeMat, headLamp, tailLamp, taxiRoof } = mats
  const grillMat = paint(0x1e242b, 0.65, 0.35)

  if (kind === 'bus') {
    slab(g, bodyMat, 0, 1.5, 0, 2.42, 2.52, 9.6, 0.14)
    box(g, paint(0xf8fafc, 0.4, 0.1), 0, 0.74, 0, 2.45, 0.16, 9.62)
    box(g, darkGlass, 0, 1.92, 4.79, 2.26, 1.05, 0.06)
    box(g, headLamp, 0, 2.52, 4.81, 1.12, 0.18, 0.03)
    box(g, grillMat, 0, 0.56, 4.82, 1.45, 0.28, 0.04)
    box(g, paint(0xe2e8f0, 0.4, 0.15), 0, 1.85, -4.82, 1.85, 0.72, 0.04)
    slab(g, paint(0xf1f5f9, 0.45, 0.15), 0, 2.86, 0.3, 1.75, 0.26, 3.8, 0.08)
    for (const sx of [-1.22, 1.22]) {
      box(g, darkGlass, sx, 1.98, 0.2, 0.04, 0.96, 8.2)
      box(g, darkGlass, sx + Math.sign(sx) * 0.02, 1.48, 3.2, 0.03, 1.88, 0.96)
      rod(g, chromeMat, sx, 2.15, 4.75, sx + Math.sign(sx) * 0.28, 2.22, 5.02, 0.018, 5)
      box(g, grillMat, sx + Math.sign(sx) * 0.28, 2.18, 5.02, 0.06, 0.26, 0.12)
    }
    for (const wz of [-3.1, 3.1]) {
      for (const sx of [-1.06, 1.06]) {
        rod(g, tireMat, sx - 0.16, 0.42, wz, sx + 0.16, 0.42, wz, 0.42, 12)
        rod(g, rimMat, sx - 0.17, 0.42, wz, sx + 0.17, 0.42, wz, 0.24, 10)
      }
    }
    for (const sx of [-0.9, 0.9]) {
      box(g, headLamp, sx, 0.68, 4.83, 0.36, 0.16, 0.04)
      box(g, tailLamp, sx, 0.88, -4.83, 0.32, 0.22, 0.04)
    }
  } else if (kind === 'truck') {
    slab(g, paint(0xf1f5f9, 0.48, 0.14), 0, 1.66, -0.78, 2.18, 2.08, 4.35, 0.06)
    slab(g, bodyMat, 0, 1.15, 2.05, 2.02, 1.38, 1.45, 0.1)
    box(g, darkGlass, 0, 1.4, 2.77, 1.88, 0.64, 0.05)
    box(g, paint(0xf8fafc, 0.4, 0.15), 0, 2.04, 1.85, 1.88, 0.36, 0.9, 0.35, 0, 0)
    box(g, grillMat, 0, 0.82, 2.79, 1.62, 0.34, 0.04)
    box(g, chromeMat, 0, 0.45, 2.8, 2.04, 0.14, 0.12)
    for (const wz of [-1.95, 1.95]) {
      for (const sx of [-0.96, 0.96]) {
        rod(g, tireMat, sx - 0.14, 0.38, wz, sx + 0.14, 0.38, wz, 0.38, 10)
        rod(g, rimMat, sx - 0.15, 0.38, wz, sx + 0.15, 0.38, wz, 0.22, 8)
      }
    }
    for (const sx of [-0.76, 0.76]) {
      box(g, headLamp, sx, 0.68, 2.81, 0.28, 0.14, 0.03)
      box(g, tailLamp, sx, 0.68, -2.96, 0.28, 0.16, 0.03)
    }
  } else if (kind === 'moto') {
    rod(g, tireMat, -0.05, 0.26, 0.56, 0.05, 0.26, 0.56, 0.26, 8)
    rod(g, rimMat, -0.055, 0.26, 0.56, 0.055, 0.26, 0.56, 0.15, 8)
    rod(g, tireMat, -0.05, 0.26, -0.56, 0.05, 0.26, -0.56, 0.26, 8)
    rod(g, rimMat, -0.055, 0.26, -0.56, 0.055, 0.26, -0.56, 0.15, 8)
    box(g, bodyMat, 0, 0.6, -0.05, 0.28, 0.32, 1.32)
    box(g, grillMat, 0, 0.74, -0.1, 0.24, 0.12, 0.74)
    rod(g, chromeMat, 0, 0.26, 0.56, 0, 0.98, 0.38, 0.035, 5)
    box(g, bodyMat, 0, 0.88, 0.44, 0.26, 0.26, 0.22, -0.22, 0, 0)
    rod(g, chromeMat, -0.32, 0.96, 0.36, 0.32, 0.96, 0.36, 0.018, 5)
    box(g, headLamp, 0, 0.94, 0.52, 0.14, 0.1, 0.03)
    box(g, tailLamp, 0, 0.72, -0.71, 0.12, 0.08, 0.03)
    if (riderJacketHex !== -1) {
      box(g, paint(riderJacketHex, 0.7, 0.05), 0, 1.08, -0.08, 0.38, 0.56, 0.28)
      rod(g, paint(0xf8fafc, 0.35, 0.2), 0, 1.38, -0.04, 0, 1.56, -0.04, 0.12, 8)
    }
  } else {
    slab(g, bodyMat, 0, 0.56, 0, 1.84, 0.6, 4.38, 0.12)
    slab(g, bodyMat, 0, 1.06, -0.22, 1.56, 0.52, 2.28, 0.14)
    box(g, darkGlass, 0, 1.04, -0.22, 1.59, 0.42, 1.98)
    box(g, darkGlass, 0, 1.05, 0.92, 1.46, 0.4, 0.08, -0.52, 0, 0)
    box(g, darkGlass, 0, 1.04, -1.35, 1.44, 0.38, 0.08, 0.5, 0, 0)
    box(g, grillMat, 0, 0.5, 2.2, 1.12, 0.22, 0.04)
    box(g, grillMat, 0, 0.38, -2.2, 1.56, 0.14, 0.05)
    for (const sx of [-0.84, 0.84]) {
      box(g, bodyMat, sx + Math.sign(sx) * 0.08, 0.92, 0.62, 0.14, 0.09, 0.1)
    }
    if (kind === 'taxi' && taxiRoof) {
      box(g, taxiRoof, 0, 1.38, 0.1, 0.46, 0.14, 0.18)
    }
    for (const wz of [-1.34, 1.34]) {
      for (const sx of [-0.84, 0.84]) {
        rod(g, tireMat, sx - 0.12, 0.32, wz, sx + 0.12, 0.32, wz, 0.32, 10)
        rod(g, rimMat, sx - 0.125, 0.32, wz, sx + 0.125, 0.32, wz, 0.19, 8)
      }
    }
    for (const sx of [-0.68, 0.68]) {
      box(g, headLamp, sx, 0.56, 2.21, 0.3, 0.12, 0.03)
      box(g, tailLamp, sx, 0.64, -2.21, 0.32, 0.12, 0.03)
    }
  }
}

export type CityStreetContext = {
  concreteMat: T.MeshStandardMaterial
  asphaltMat: T.MeshStandardMaterial
  sidewalkMat: T.MeshStandardMaterial
  silver: T.MeshStandardMaterial
  metal: T.MeshStandardMaterial
  darkSteel: T.MeshStandardMaterial
  bridgeConcrete: T.MeshStandardMaterial
  metroBlue: T.MeshStandardMaterial
  railSteel: T.MeshStandardMaterial
  curbMat: T.MeshStandardMaterial
  laneWhite: T.MeshStandardMaterial
  lampGlow: T.MeshStandardMaterial
  carHead: T.MeshStandardMaterial
  carTail: T.MeshStandardMaterial
  glassRail: T.MeshStandardMaterial
  highwaySignMat: T.MeshStandardMaterial
  billboardMats: T.MeshStandardMaterial[]
  woodland: ReturnType<typeof createTropicalWoodland>
  leafMat: T.MeshStandardMaterial
  barkMat: T.MeshStandardMaterial
  rnd: () => number
}

function prepGeo(g: T.BufferGeometry): T.BufferGeometry {
  const nonIdx = g.index ? g.toNonIndexed() : g
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals()
  if (!nonIdx.attributes.uv) {
    nonIdx.setAttribute('uv', new T.BufferAttribute(new Float32Array(nonIdx.attributes.position.count * 2), 2))
  }
  for (const k of Object.keys(nonIdx.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') nonIdx.deleteAttribute(k)
  }
  return nonIdx
}

function xformGeo(
  proto: T.BufferGeometry,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = proto.clone()
  const m = new T.Matrix4()
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz))
  m.compose(new T.Vector3(x, y, z), q, new T.Vector3(sx, sy, sz))
  g.applyMatrix4(m)
  return prepGeo(g)
}

function rodGeo(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, radius: number, sides = 6) {
  const g = new T.CylinderGeometry(radius, radius, 1, sides)
  const dir = new T.Vector3(x2 - x1, y2 - y1, z2 - z1)
  const len = Math.max(0.001, dir.length())
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  const m = new T.Matrix4().compose(
    new T.Vector3((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5),
    q,
    new T.Vector3(1, len, 1)
  )
  g.applyMatrix4(m)
  return prepGeo(g)
}

// Build a watertight swept quad-profile prism along zSamples with profile(z) returning [x, y][] closed loop (CCW outward)
function buildSweptProfile(
  zSamples: number[],
  profileFn: (z: number) => [number, number][],
  uvScale = 7
): T.BufferGeometry {
  const p0 = profileFn(zSamples[0])
  const nPts = p0.length
  const pos: number[] = []
  const uv: number[] = []

  const addTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], uA: [number, number], uB: [number, number], uC: [number, number]) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
    uv.push(uA[0], uA[1], uB[0], uB[1], uC[0], uC[1])
  }

  for (let zi = 0; zi < zSamples.length - 1; zi++) {
    const z0 = zSamples[zi]
    const z1 = zSamples[zi + 1]
    const r0 = profileFn(z0)
    const r1 = profileFn(z1)
    for (let i = 0; i < nPts; i++) {
      const j = (i + 1) % nPts
      const a: [number, number, number] = [r0[i][0], r0[i][1], z0]
      const b: [number, number, number] = [r0[j][0], r0[j][1], z0]
      const c: [number, number, number] = [r1[j][0], r1[j][1], z1]
      const d: [number, number, number] = [r1[i][0], r1[i][1], z1]
      const horizontal = Math.abs(r0[j][1] - r0[i][1]) < Math.abs(r0[j][0] - r0[i][0])
      const ua: [number, number] = horizontal ? [a[0] / uvScale, z0 / uvScale] : [z0 / uvScale, a[1] / uvScale]
      const ub: [number, number] = horizontal ? [b[0] / uvScale, z0 / uvScale] : [z0 / uvScale, b[1] / uvScale]
      const uc: [number, number] = horizontal ? [c[0] / uvScale, z1 / uvScale] : [z1 / uvScale, c[1] / uvScale]
      const ud: [number, number] = horizontal ? [d[0] / uvScale, z1 / uvScale] : [z1 / uvScale, d[1] / uvScale]
      addTri(a, c, b, ua, uc, ub)
      addTri(a, d, c, ua, ud, uc)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  return geo
}


// --- Lane A interchange helpers: smooth blends + swept ribbons along a path ---
function smooth01(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}
function plateau(z: number, a: number, b: number, feather: number): number {
  return smooth01((z - a + feather) / feather) * smooth01((b + feather - z) / feather)
}

type PathSample = { x: number; y: number; z: number; tx: number; tz: number; s: number }

function samplePath(pts: [number, number, number][], step = 3): PathSample[] {
  const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.35)
  const len = curve.getLength()
  const n = Math.max(2, Math.ceil(len / step))
  const out: PathSample[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = curve.getPointAt(t)
    const tan = curve.getTangentAt(t)
    const hl = Math.max(0.001, Math.hypot(tan.x, tan.z))
    out.push({ x: p.x, y: p.y, z: p.z, tx: tan.x / hl, tz: tan.z / hl, s: t * len })
  }
  return out
}

// Sweep a closed cross-section profile ([offset, dy] loop, offset + = left of
// travel when tangent is +z, i.e. +x/east) along path samples.
function sweepPath(
  parent: T.Object3D,
  mat: T.Material,
  samples: PathSample[],
  profileFn: (sm: PathSample, i: number) => [number, number][],
  uvScale = 7,
  castShadow = false
) {
  if (samples.length < 2) return null
  const nPts = profileFn(samples[0], 0).length
  const pos: number[] = []
  const uv: number[] = []
  const pt = (sm: PathSample, off: number, dy: number): [number, number, number] => [
    sm.x + sm.tz * off,
    sm.y + dy,
    sm.z - sm.tx * off
  ]
  for (let i = 0; i < samples.length - 1; i++) {
    const s0 = samples[i]
    const s1 = samples[i + 1]
    const r0 = profileFn(s0, i)
    const r1 = profileFn(s1, i + 1)
    for (let k = 0; k < nPts; k++) {
      const j = (k + 1) % nPts
      const a = pt(s0, r0[k][0], r0[k][1])
      const b = pt(s0, r0[j][0], r0[j][1])
      const c = pt(s1, r1[j][0], r1[j][1])
      const d = pt(s1, r1[k][0], r1[k][1])
      pos.push(...a, ...c, ...b, ...a, ...d, ...c)
      uv.push(r0[k][0] / uvScale, s0.s / uvScale, r1[j][0] / uvScale, s1.s / uvScale, r0[j][0] / uvScale, s0.s / uvScale)
      uv.push(r0[k][0] / uvScale, s0.s / uvScale, r1[k][0] / uvScale, s1.s / uvScale, r1[j][0] / uvScale, s1.s / uvScale)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, mat)
  m.castShadow = castShadow
  m.receiveShadow = true
  parent.add(m)
  return m
}

// Flat fan polygon (gore / junction aprons), pts in xz, normal up.
function flatPolygon(parent: T.Object3D, mat: T.Material, ptsIn: [number, number][], y: number) {
  let area = 0
  for (let i = 0; i < ptsIn.length; i++) {
    const [x0, z0] = ptsIn[i]
    const [x1, z1] = ptsIn[(i + 1) % ptsIn.length]
    area += x0 * z1 - x1 * z0
  }
  const pts = area < 0 ? [...ptsIn].reverse() : ptsIn
  const pos: number[] = []
  const uv: number[] = []
  for (let i = 1; i < pts.length - 1; i++) {
    for (const [px, pz] of [pts[0], pts[i + 1], pts[i]]) {
      pos.push(px, y, pz)
      uv.push(px / 7, pz / 7)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, mat)
  m.receiveShadow = true
  parent.add(m)
  return m
}

function buildLatticePylon(
  parent: T.Group,
  steelMat: T.Material,
  insulatorMat: T.Material,
  redMat: T.Material,
  whiteMat: T.Material,
  x: number,
  y: number,
  z: number,
  ry = 0
) {
  const struts: T.BufferGeometry[] = []
  const insParts: T.BufferGeometry[] = []
  const redParts: T.BufferGeometry[] = []
  const whiteParts: T.BufferGeometry[] = []

  const hTotal = 40.0
  const baseHalf = 2.65
  const waistY = 23.0
  const waistHalf = 1.05
  const topY = 39.5
  const topHalf = 0.42

  const halfAt = (h: number) => {
    if (h <= waistY) return T.MathUtils.lerp(baseHalf, waistHalf, h / waistY)
    return T.MathUtils.lerp(waistHalf, topHalf, (h - waistY) / (topY - waistY))
  }

  const tiers = [0, 5.5, 11.2, 17.0, 23.0, 28.0, 33.0, 38.0, 40.0]
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ]

  for (let i = 0; i < tiers.length - 1; i++) {
    const h0 = tiers[i]
    const h1 = tiers[i + 1]
    const w0 = halfAt(h0)
    const w1 = halfAt(h1)
    const targetArr = i >= 6 ? (i % 2 === 0 ? redParts : whiteParts) : struts

    for (let c = 0; c < 4; c++) {
      const [cx, cz] = corners[c]
      const [nx, nz] = corners[(c + 1) % 4]
      targetArr.push(rodGeo(cx * w0, h0, cz * w0, cx * w1, h1, cz * w1, i < 4 ? 0.1 : 0.075, 5))
      targetArr.push(rodGeo(cx * w1, h1, cz * w1, nx * w1, h1, nz * w1, 0.055, 4))
      targetArr.push(rodGeo(cx * w0, h0, cz * w0, nx * w1, h1, nz * w1, 0.042, 4))
      targetArr.push(rodGeo(nx * w0, h0, nz * w0, cx * w1, h1, cz * w1, 0.042, 4))
    }
  }

  // Three horizontal double-circuit cross-arms (tiers at 26.5m, 31.5m, 36.2m) + lightning shield peak
  const arms: [number, number][] = [
    [26.5, 5.4],
    [31.5, 6.2],
    [36.2, 5.0]
  ]
  const tipAttachLocal: T.Vector3[] = []
  for (const [ay, armReach] of arms) {
    const w = halfAt(ay)
    for (const s of [-1, 1]) {
      struts.push(rodGeo(s * w, ay, -w, s * armReach, ay + 0.25, 0, 0.07, 5))
      struts.push(rodGeo(s * w, ay, w, s * armReach, ay + 0.25, 0, 0.07, 5))
      struts.push(rodGeo(s * w * 0.9, ay + 1.8, 0, s * armReach, ay + 0.25, 0, 0.055, 5))
      // Hanging glass-disc insulator string
      insParts.push(rodGeo(s * armReach, ay + 0.2, 0, s * armReach, ay - 1.35, 0, 0.09, 6))
      tipAttachLocal.push(new T.Vector3(s * armReach, ay - 1.35, 0))
    }
  }
  struts.push(rodGeo(0, topY, 0, 0, hTotal + 2.4, 0, 0.055, 5))
  tipAttachLocal.push(new T.Vector3(0, hTotal + 2.35, 0))

  const grp = new T.Group()
  grp.position.set(x, y, z)
  grp.rotation.y = ry
  parent.add(grp)

  for (const [arr, mat] of [
    [struts, steelMat],
    [insParts, insulatorMat],
    [redParts, redMat],
    [whiteParts, whiteMat]
  ] as [T.BufferGeometry[], T.Material][]) {
    if (!arr.length) continue
    const merged = mergeGeometries(arr, false)
    for (const a of arr) a.dispose()
    if (merged) {
      const m = new T.Mesh(merged, mat)
      m.castShadow = true
      m.receiveShadow = true
      grp.add(m)
    }
  }

  grp.updateMatrixWorld(true)
  return tipAttachLocal.map(v => v.clone().applyAxisAngle(new T.Vector3(0, 1, 0), ry).add(new T.Vector3(x, y, z)))
}

function extrudeProfile(pts: [number, number][], width: number, bevel = 0.03): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  const g = new T.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 2
  })
  g.translate(0, 0, -width * 0.5)
  g.rotateY(Math.PI * 0.5)
  g.computeVertexNormals()
  return prepGeo(g)
}

function buildInstancedMotorbikes(
  parent: T.Group,
  slots: { x: number; y: number; z: number; ry: number; color: number }[],
  silver: T.Material,
  darkSteel: T.Material
) {
  if (!slots.length) return
  const cyl = new T.CylinderGeometry(1, 1, 1, 6)
  const sph = new T.SphereGeometry(1, 6, 4)

  // Sculpted S-profile Vietnamese scooter fairing + rear bodywork + front fork fender
  const fairingProfile: [number, number][] = [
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
  ]
  const fairing = extrudeProfile(fairingProfile, 0.34, 0.035)
  const fender = extrudeProfile(
    [
      [0.34, 0.42],
      [0.56, 0.48],
      [0.68, 0.36],
      [0.48, 0.41],
      [0.34, 0.37]
    ],
    0.16,
    0.015
  )
  const headlightCowl = xformGeo(sph, 0, 0.92, 0.45, 0.26, 0.16, 0.24, -0.22, 0, 0)
  const bodyGeo = mergeGeometries([fairing, fender, headlightCowl], false)!
  fairing.dispose()
  fender.dispose()
  headlightCowl.dispose()

  const darkParts = [
    xformGeo(cyl, 0, 0.24, 0.54, 0.24, 0.11, 0.24, 0, 0, Math.PI / 2),
    xformGeo(cyl, 0, 0.24, -0.54, 0.24, 0.11, 0.24, 0, 0, Math.PI / 2),
    extrudeProfile(
      [
        [-0.66, 0.76],
        [-0.24, 0.82],
        [0.06, 0.74],
        [0.08, 0.68],
        [-0.68, 0.68]
      ],
      0.27,
      0.025
    ),
    xformGeo(cyl, 0.1, 0.14, -0.12, 0.022, 0.26, 0.022, 0, 0, -0.35),
    xformGeo(sph, -0.22, 1.04, 0.31, 0.1, 0.06, 0.05),
    xformGeo(sph, 0.22, 1.04, 0.31, 0.1, 0.06, 0.05)
  ]
  const metalParts = [
    xformGeo(cyl, -0.07, 0.56, 0.48, 0.024, 0.62, 0.024, -0.24, 0, 0),
    xformGeo(cyl, 0.07, 0.56, 0.48, 0.024, 0.62, 0.024, -0.24, 0, 0),
    xformGeo(cyl, 0, 0.96, 0.34, 0.018, 0.62, 0.018, 0, 0, Math.PI / 2),
    xformGeo(cyl, 0.18, 0.32, -0.36, 0.044, 0.6, 0.044, Math.PI / 2 + 0.16, 0, 0),
    xformGeo(cyl, 0, 0.24, 0.54, 0.15, 0.12, 0.15, 0, 0, Math.PI / 2),
    xformGeo(cyl, 0, 0.24, -0.54, 0.15, 0.12, 0.15, 0, 0, Math.PI / 2)
  ]

  const darkGeo = mergeGeometries(darkParts, false)!
  const metalGeo = mergeGeometries(metalParts, false)!
  for (const a of [...darkParts, ...metalParts]) a.dispose()
  cyl.dispose()
  sph.dispose()

  const bodyMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.44 })
  const bodyInst = new T.InstancedMesh(bodyGeo, bodyMat, slots.length)
  const darkInst = new T.InstancedMesh(darkGeo, darkSteel, slots.length)
  const metalInst = new T.InstancedMesh(metalGeo, silver, slots.length)

  const dummy = new T.Object3D()
  const c = new T.Color()
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    dummy.position.set(s.x, s.y, s.z)
    dummy.rotation.set(0, s.ry, 0.08)
    dummy.scale.setScalar(1)
    dummy.updateMatrix()
    bodyInst.setMatrixAt(i, dummy.matrix)
    darkInst.setMatrixAt(i, dummy.matrix)
    metalInst.setMatrixAt(i, dummy.matrix)
    c.setHex(s.color)
    bodyInst.setColorAt(i, c)
  }

  for (const inst of [bodyInst, darkInst, metalInst]) {
    // Only the sculpted fairing casts sun shadow; thin wheels/forks are sub-texel in the shadow map
    inst.castShadow = inst === bodyInst
    inst.receiveShadow = true
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.computeBoundingBox()
    inst.computeBoundingSphere()
    parent.add(inst)
  }
}

export function buildCityStreets(g: T.Group, ctx: CityStreetContext) {
  const {
    concreteMat,
    asphaltMat,
    sidewalkMat,
    silver,
    metal,
    darkSteel,
    bridgeConcrete,
    metroBlue,
    railSteel,
    curbMat,
    laneWhite,
    lampGlow,
    glassRail,
    highwaySignMat,
    billboardMats,
    woodland,
    leafMat,
    barkMat,
    rnd
  } = ctx

  const earthMat = paint(0x303b31, 0.95, 0.02)
  const yellowLine = paint(0xfacc15, 0.68, 0.04)
  const drainIron = paint(0x1f252b, 0.68, 0.45)
  const greenVane = paint(0x15803d, 0.65, 0.05)
  const planterBrick = paint(0x7c4a3a, 0.86, 0.04)
  planterBrick.userData = {
    noAtlas: true,
    pbr: { set: 'brick', scale: 1.2, albedo: 0.65, rough: 0.5, normal: 0.7, tint: true }
  }
  const skybridgeSoffitMat = new T.MeshStandardMaterial({
    color: 0xffe4ad,
    roughness: 0.22,
    metalness: 0.06,
    emissive: 0xffd584,
    emissiveIntensity: 1.75
  })
  skybridgeSoffitMat.userData = { cityLamp: true, exteriorEmissive: true }

  const stallBulbMat = new T.MeshStandardMaterial({
    color: 0xffdf9a,
    roughness: 0.2,
    metalness: 0.05,
    emissive: 0xffc65c,
    emissiveIntensity: 2.35
  })
  stallBulbMat.userData = { cityLamp: true, exteriorEmissive: true }

  const corrugatedRoofMat = new T.MeshStandardMaterial({
    color: 0xdce3ea,
    roughness: 0.42,
    metalness: 0.52,
    side: T.DoubleSide
  })
  corrugatedRoofMat.userData = {
    noAtlas: true,
    pbr: { set: 'corrugated', scale: 1.35, albedo: 0.45, rough: 0.55, normal: 0.85 },
    // Real-photo skybridge roof sheet (V24-10, docs/photo-lane1.md). Only used
    // by the skybridge + street-stair roofs; mirrored tile, ~0.1m rib pitch.
    photo: { set: 'skybridge_roof', scale: [12, 9.7], strength: 0.82 }
  }

  // =========================================================================
  // 1. Base Delta Earth, Urban Concrete Aprons & Saigon River Channel Cut
  //    River occupies z in [115, 255] + East Vinhomes River Bend x > 345
  // =========================================================================
  // South bank land (z <= +115, x <= +345)
  box(g, earthMat, -207.5, groundY - 0.25, -322.5, 1105, 0.4, 875)
  paving(g, concreteMat, 48, groundY - 0.04, -125, 576, 478, 12)
  // North bank land / Thao Dien (z >= +255)
  box(g, earthMat, 0, groundY - 0.25, 507.5, 1520, 0.4, 505)
  paving(g, concreteMat, 0, groundY - 0.04, 388, 520, 264, 12)
  // Deep riverbed floor under z in [115, 255] & East bend
  box(g, earthMat, 0, -14.4, 185, 1520, 0.4, 156)
  box(g, earthMat, 550, -14.4, -220, 420, 0.4, 720)

  // =========================================================================
  // 2. Metro Line 1 Viaduct Extension (z = +68..+320m & z = -68..-320m)
  //    Axis x = -8.4m, deck top y = -1.28m (matching deck.ts & rails.ts)
  // =========================================================================
  const slabConcreteMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    color: 0xaeb4b8,
    roughness: 0.82,
    metalness: 0.04
  })
  slabConcreteMat.userData = {
    noAtlas: true,
    finish: 'concrete',
    pbr: { set: 'concrete', scale: 3.6, albedo: 0.5, rough: 0.5, normal: 0.35 }
  }
  const railFootMat = paint(0x3a2e28, 0.78, 0.42)
  const railWebMat = paint(0x614434, 0.74, 0.48)
  const chainageMat = label(160, 96, c => {
    c.fillStyle = '#f1f5f9'
    c.fillRect(0, 0, 160, 96)
    c.strokeStyle = '#0f172a'
    c.lineWidth = 6
    c.strokeRect(4, 4, 152, 88)
    c.fillStyle = '#0f172a'
    c.font = 'bold 46px "DejaVu Sans", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('L1·05', 80, 50)
  })

  // North 4-track station turnout deck extension (z = +68..+108m): supports rails.ts plinth & crossovers cleanly
  {
    const len4 = 40.0
    const zMid4 = 88.0
    tileBox(g, concreteMat, -8.4, -1.46, zMid4, 37.2, 0.36, len4, 8)
    tileBox(g, concreteMat, -8.4, -1.96, zMid4, 30.8, 0.64, len4, 8)
    for (const px of [9.95, -26.75]) {
      tileBox(g, concreteMat, px, -0.52, zMid4, 0.34, 1.5, len4, 4)
      box(g, metroBlue, px - Math.sign(px + 8.4) * 0.18, 0.05, zMid4, 0.04, 0.14, len4)
      rod(g, silver, px, 0.48, 68, px, 0.48, 108, 0.022, 6)
      for (let pzRail = 70; pzRail <= 106; pzRail += 4) {
        rod(g, silver, px, 0.22, pzRail, px, 0.48, pzRail, 0.018, 5)
      }
    }
  }

  // Tapered viaduct transitions: South (z = -68..-102m) & North beyond turnouts (z = +108..+122m)
  for (const [zA, zB, isNorth] of [
    [-68.0, -102.0, false],
    [108.0, 122.0, true]
  ] as [number, number, boolean][]) {
    const zMin = Math.min(zA, zB)
    const zMax = Math.max(zA, zB)
    const zSamples = [zMin, (zMin + zMax) * 0.5, zMax]

    if (!isNorth) {
      tileBox(g, darkSteel, -8.4, -1.73, -68.4, 36.8, 0.9, 0.8, 6)
    }

    const taperT = (z: number) => {
      const u = isNorth ? (z - 108) / 14 : (-68 - z) / 34
      return Math.max(0, Math.min(1, u))
    }
    const deckProfile = (z: number): [number, number][] => {
      const t = taperT(z)
      const xL = T.MathUtils.lerp(-27.0, -15.2, t)
      const xR = T.MathUtils.lerp(10.2, -1.6, t)
      const bL = T.MathUtils.lerp(-23.8, -12.1, t)
      const bR = T.MathUtils.lerp(7.0, -4.7, t)
      const yBot = T.MathUtils.lerp(-2.18, -2.64, t)
      return [
        [xL, -1.28],
        [xR, -1.28],
        [xR, -1.64],
        [bR, yBot],
        [bL, yBot],
        [xL, -1.64]
      ]
    }
    const transGeo = buildSweptProfile(zSamples, deckProfile, 8)
    const transMesh = new T.Mesh(transGeo, concreteMat)
    transMesh.castShadow = true
    transMesh.receiveShadow = true
    g.add(transMesh)

    // Tapered acoustic parapets + stainless top rail
    for (const isEast of [false, true]) {
      const xWide = isEast ? 9.95 : -26.75
      const xNarrow = isEast ? -1.75 : -15.05
      const xAtZMin = isNorth ? xWide : xNarrow
      const xAtZMax = isNorth ? xNarrow : xWide
      const wallProf = (z: number): [number, number][] => {
        const t = (z - zMin) / (zMax - zMin)
        const cx = T.MathUtils.lerp(xAtZMin, xAtZMax, t)
        return [
          [cx - 0.17, 0.23],
          [cx + 0.17, 0.23],
          [cx + 0.17, -1.27],
          [cx - 0.17, -1.27]
        ]
      }
      const wallMesh = new T.Mesh(buildSweptProfile([zMin, zMax], wallProf, 4), concreteMat)
      wallMesh.castShadow = true
      wallMesh.receiveShadow = true
      g.add(wallMesh)
      rod(g, silver, xWide, 0.48, zA, xNarrow, 0.48, zB, 0.022, 6)
      for (let k = 0; k <= 4; k++) {
        const t = k / 4
        const px = T.MathUtils.lerp(xWide, xNarrow, t)
        const pz = T.MathUtils.lerp(zA, zB, t)
        rod(g, silver, px, 0.22, pz, px, 0.48, pz, 0.018, 5)
      }
    }

    // South converging concrete slab-track plinth & outer turnouts (+6.05 -> -6.05 and -22.85 -> -10.75) over -68..-102m
    if (!isNorth) {
      const plinthProf = (z: number): [number, number][] => {
        const t = Math.max(0, Math.min(1, (-68 - z) / 34))
        const pL = T.MathUtils.lerp(-25.6, -12.6, t)
        const pR = T.MathUtils.lerp(8.8, -4.2, t)
        return [
          [pL, -0.58],
          [pR, -0.58],
          [pR, -1.28],
          [pL, -1.28]
        ]
      }
      const southPlinth = new T.Mesh(buildSweptProfile([zMin, (zMin + zMax) * 0.5, zMax], plinthProf, 6), slabConcreteMat)
      southPlinth.castShadow = true
      southPlinth.receiveShadow = true
      g.add(southPlinth)

      for (const [txStart, txEnd] of [
        [6.05, -6.05],
        [-22.85, -10.75]
      ]) {
        const segs = 8
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs
          const t1 = (i + 1) / segs
          const z0 = -68.0 - t0 * 34.0
          const z1 = -68.0 - t1 * 34.0
          const x0 = T.MathUtils.lerp(txStart, txEnd, t0 * t0 * (3 - 2 * t0))
          const x1 = T.MathUtils.lerp(txStart, txEnd, t1 * t1 * (3 - 2 * t1))
          for (const rx of [-0.718, 0.718]) {
            rod(g, railWebMat, x0 + rx, -0.5, z0, x1 + rx, -0.5, z1, 0.025, 5)
            rod(g, railSteel, x0 + rx, -0.415, z0, x1 + rx, -0.415, z1, 0.032, 6)
          }
        }
      }
    }
  }

  // Continuous 2-Track Mainline Viaduct Box-Girder (z = -320..-102 & +122..+320, centered at x = -8.4m)
  for (const [zStart, zEnd] of [
    [-320, -102],
    [122, 320]
  ] as [number, number][]) {
    const len = zEnd - zStart
    const zMid = (zStart + zEnd) * 0.5
    // Deck slab (top -1.28m) + prestressed concrete box-girder spine centered at x = -8.4m
    tileBox(g, concreteMat, -8.4, -1.46, zMid, 13.6, 0.36, len, 8)
    tileBox(g, concreteMat, -8.4, -2.14, zMid, 7.4, 1.0, len, 8)

    for (const px of [-1.75, -15.05]) {
      tileBox(g, concreteMat, px, -0.52, zMid, 0.34, 1.5, len, 4)
      box(g, metroBlue, px - Math.sign(px + 8.4) * 0.18, 0.05, zMid, 0.04, 0.14, len)
      rod(g, silver, px, 0.48, zStart, px, 0.48, zEnd, 0.022, 6)
      for (let pzRail = zStart + 4; pzRail <= zEnd - 4; pzRail += 12) {
        rod(g, silver, px, 0.22, pzRail, px, 0.48, pzRail, 0.018, 5)
      }
    }
  }

  // Straight mainline slab-tracks (-6.05, -10.75) matching rails.ts exact gauge & heights
  // South extends -320..-68.0; North begins at +108.0 where rails.ts ends -> +320.0
  for (const [zStart, zEnd] of [
    [-320, -68.0],
    [108.0, 320.0]
  ] as [number, number][]) {
    const len = zEnd - zStart
    const zMid = (zStart + zEnd) * 0.5
    for (const tx of [-6.05, -10.75]) {
      // Concrete slab-track plinth top at -0.58m (avoid duplicating south tapered plinth over -102..-68)
      if (zStart >= 108 || zEnd <= -102) {
        tileBox(g, slabConcreteMat, tx, -0.93, zMid, 2.6, 0.7, len, 4)
      } else {
        const sLen = -102 - zStart
        tileBox(g, slabConcreteMat, tx, -0.93, (zStart - 102) * 0.5, 2.6, 0.7, sLen, 4)
      }
      for (const rx of [-0.718, 0.718]) {
        box(g, railFootMat, tx + rx, -0.568, zMid, 0.14, 0.024, len)
        box(g, railWebMat, tx + rx, -0.496, zMid, 0.03, 0.12, len)
        box(g, railSteel, tx + rx, -0.415, zMid, 0.072, 0.042, len)
      }
      rod(g, darkSteel, tx, 4.44, zStart, tx, 4.44, zEnd, 0.012, 5)
      rod(g, darkSteel, tx, 4.9, zStart, tx, 4.9, zEnd, 0.01, 5)
    }
  }

  // Land viaduct piers (south & north land + Thao Dien)
  for (const pz of [-308, -284, -260, -236, -212, -188, -164, -140, -116, -92, 268, 292, 316]) {
    const capW = Math.abs(pz) < 95 ? 18.0 : 9.4
    tileBox(g, concreteMat, -8.4, -3.1, pz, capW, 1.05, 1.8, 6)
    const colH = -3.6 - groundY
    tileBox(g, concreteMat, -8.4, groundY + colH * 0.5, pz, 2.8, colH, 1.6, 6)
    if (pz === -116) {
      box(g, chainageMat, -1.52, -0.52, pz, 0.02, 0.34, 0.56, 0, Math.PI / 2, 0)
    }
  }
  // North 4-track station approach portal bents (z = +80, +96, +108) aligned to deck.ts pierXs
  for (const pz of [80, 96, 108]) {
    tileBox(g, concreteMat, -8.4, -2.7, pz, 34.4, 1.1, 1.45, 6)
    const colH = -3.25 - groundY
    for (const px of [-21.8, -11.8, -5.8, 4.8]) {
      tileBox(g, concreteMat, px, groundY + colH * 0.5, pz, 1.25, colH, 1.25, 4)
      blockAt(px, pz, 1.4, 1.4, groundY, groundY + 3.2)
    }
  }

  // Overhead catenary portals along extended viaduct (matching deck width at each Z)
  for (const pz of [
    -312, -292, -272, -252, -232, -212, -192, -172, -152, -132, -112, -92, -74, 80, 96, 108, 126, 146, 164, 184, 206, 226,
    244, 264, 284, 304
  ]) {
    let halfSpan = 6.65
    if (pz >= 80 && pz <= 108) halfSpan = 18.05
    else if (pz === -74) halfSpan = 16.0
    else if (pz === -92) halfSpan = 9.7
    for (const s of [-1, 1]) {
      rod(g, silver, -8.4 + s * halfSpan, -0.6, pz, -8.4 + s * halfSpan, 5.25, pz, 0.09, 6)
    }
    rod(g, silver, -8.4 - halfSpan, 5.2, pz, -8.4 + halfSpan, 5.2, pz, 0.095, 6)
  }

  // Cau Metro Sai Gon V-Shaped Reinforced Concrete River Piers (z = +115..+255m, river surface y = -12.6m)
  for (const pz of [126, 164, 206, 244]) {
    // Boat-guard concrete pile cap emerging cleanly above river water (-12.6m)
    tileBox(g, bridgeConcrete, -8.4, -12.4, pz, 13.8, 2.8, 4.4, 5)
    // Triangular East-West cutwaters resisting river current
    box(g, bridgeConcrete, -15.3, -12.4, pz, 2.6, 2.6, 2.6, 0, Math.PI / 4, 0)
    box(g, bridgeConcrete, -1.5, -12.4, pz, 2.6, 2.6, 2.6, 0, Math.PI / 4, 0)

    // Balanced-cantilever pier table cap & haunched concrete soffit under box girder
    tileBox(g, bridgeConcrete, -8.4, -2.1, pz, 11.8, 1.35, 10.6, 6)
    for (const dz of [-1, 1]) {
      const haunch = tileBox(g, concreteMat, -8.4, -1.9, pz + dz * 7.5, 7.6, 0.9, 5.2, 5)
      haunch.rotation.x = dz * -0.18
    }

    // Twin pairs of splayed V-pier legs rising from y = -11.3m up to y = -2.2m
    for (const px of [-11.5, -5.3]) {
      for (const s of [-1, 1]) {
        const legGeo = rodGeo(px, -11.3, pz + s * 0.75, px, -2.2, pz + s * 4.4, 0.72, 6)
        const leg = new T.Mesh(legGeo, concreteMat)
        leg.castShadow = true
        leg.receiveShadow = true
        g.add(leg)
      }
      // Tie collar midway up the V-pier
      tileBox(g, concreteMat, px, -7.2, pz, 1.15, 0.65, 4.6, 4)
    }
    tileBox(g, concreteMat, -8.4, -5.2, pz - 2.9, 6.2, 0.8, 0.9, 4)
    tileBox(g, concreteMat, -8.4, -5.2, pz + 2.9, 6.2, 0.8, 0.9, 4)
  }

  // =========================================================================
  // 3. Dien Bien Phu & Parallel Cau Sai Gon 1 & 2 (Lane A widening)
  //    Real pair: bridge 1 = 24.0m/4 lanes, bridge 2 = 23.5m/6 lanes, 3m gap,
  //    ~50.5m total. The compressed core cannot carry 50.5m past the station
  //    (west facade x=-24.5, metro viaduct deck edge x=-27, skybridge pier
  //    x=-27.2) or the west shophouse frontage (x=-71.6, sidewalk/nav zone),
  //    so the decks flare to the FULL real widths over the river span
  //    (z~125..245: x[-67.5,-43.5] + x[-40.5,-17.0] = 50.5m envelope) and
  //    taper back to a 30.3m Dien Bien Phu corridor on land
  //    (x[-58.5,-43.8] + x[-42.2,-28.2]). life.ts lane centres
  //    (-54.5/-50.2/-45.8 and -39.5/-35.2/-31.0) stay on-deck throughout.
  // =========================================================================
  const dbpZSamples: number[] = [-320, -240, -180, -120, -60, -20, 20, 45]
  for (let z = 50; z <= 325; z += 5) dbpZSamples.push(z)
  dbpZSamples.push(360, 395, 430, 470)

  const bridgeFlare = (z: number) => smooth01((z - 50) / 75) * smooth01((320 - z) / 75)
  const b1L = (z: number) => -58.5 - 9.0 * bridgeFlare(z)
  const b1R = (z: number) => -43.8 + 0.3 * bridgeFlare(z)
  const b2L = (z: number) => -42.2 + 1.7 * bridgeFlare(z)
  const b2R = (z: number) => -28.2 + 11.2 * bridgeFlare(z)
  const dashUnit = new T.BoxGeometry(1, 1, 1)

  for (const isEastBridge of [false, true]) {
    const edgeL = isEastBridge ? b2L : b1L
    const edgeR = isEastBridge ? b2R : b1R
    const lanes = isEastBridge ? 6 : 4

    // Structural concrete deck & prestressed trapezoidal box-girder soffit
    const deckGeo = buildSweptProfile(
      dbpZSamples,
      z => {
        const y = sampleDienBienPhuY(z)
        const xL = edgeL(z)
        const xR = edgeR(z)
        const cx = (xL + xR) * 0.5
        const isElevated = z > 58 && z < 312
        const soffitY = isElevated ? y - 1.95 : groundY - 0.18
        const bHalf = isElevated ? (xR - xL) * 0.34 : (xR - xL) * 0.5
        return [
          [xL, y],
          [xR, y],
          [xR, y - 0.42],
          [cx + bHalf, soffitY],
          [cx - bHalf, soffitY],
          [xL, y - 0.42]
        ]
      },
      8
    )
    const deckMesh = new T.Mesh(deckGeo, bridgeConcrete)
    deckMesh.castShadow = true
    deckMesh.receiveShadow = true
    g.add(deckMesh)

    // Smooth asphalt wearing course
    const roadGeo = buildSweptProfile(
      dbpZSamples,
      z => {
        const y = sampleDienBienPhuY(z) + 0.024
        const xL = edgeL(z) + 0.55
        const xR = edgeR(z) - 0.55
        return [
          [xL, y],
          [xR, y],
          [xR, y - 0.03],
          [xL, y - 0.03]
        ]
      },
      7
    )
    const roadMesh = new T.Mesh(roadGeo, asphaltMat)
    roadMesh.receiveShadow = true
    g.add(roadMesh)

    // Concrete Jersey parapets on elevated ramps & bridges. Gaps where the
    // Lane A interchange ramps merge/diverge: bridge-2 east parapet z74..94
    // (Nguyen Huu Canh flyover merge), bridge-1 west parapet z78..90 (exit
    // ramp down to Ung Van Khiem).
    const parapetRanges: [number, number][] =
      isEastBridge
        ? [
            [45, 74],
            [94, 325]
          ]
        : [
            [45, 78],
            [90, 325]
          ]
    for (const isOuter of [true, false]) {
      // Outer parapet only breaks for its ramp; inner parapets run through
      const ranges = isOuter ? parapetRanges : ([[45, 325]] as [number, number][])
      for (const [rz0, rz1] of ranges) {
        const zs = dbpZSamples.filter(z => z >= rz0 && z <= rz1)
        if (zs[0] !== rz0) zs.unshift(rz0)
        if (zs[zs.length - 1] !== rz1) zs.push(rz1)
        const barrierGeo = buildSweptProfile(
          zs,
          z => {
            const y = sampleDienBienPhuY(z)
            const bx = isEastBridge
              ? isOuter
                ? edgeR(z) - 0.25
                : edgeL(z) + 0.25
              : isOuter
                ? edgeL(z) + 0.25
                : edgeR(z) - 0.25
            return [
              [bx - 0.2, y + 0.92],
              [bx + 0.2, y + 0.92],
              [bx + 0.25, y],
              [bx - 0.25, y]
            ]
          },
          4
        )
        const bm = new T.Mesh(barrierGeo, curbMat)
        bm.castShadow = true
        bm.receiveShadow = true
        g.add(bm)
      }
    }

    // Continuous lane edge lines (yellow inner, white outer), following flare
    for (const [isInner, mat] of [
      [true, yellowLine],
      [false, laneWhite]
    ] as [boolean, T.Material][]) {
      const lineX = (z: number) =>
        isEastBridge
          ? isInner
            ? edgeL(z) + 0.75
            : edgeR(z) - 0.75
          : isInner
            ? edgeR(z) - 0.75
            : edgeL(z) + 0.75
      const lineGeo = buildSweptProfile(
        dbpZSamples,
        z => {
          const y = sampleDienBienPhuY(z) + 0.034
          const lx = lineX(z)
          return [
            [lx - 0.07, y],
            [lx + 0.07, y],
            [lx + 0.07, y - 0.015],
            [lx - 0.07, y - 0.015]
          ]
        },
        6
      )
      g.add(new T.Mesh(lineGeo, mat))
    }

    // Dashed lane dividers: bridge 1 = 4 lanes end to end; bridge 2 outer
    // splits only appear once the flare gives >=2.9m lanes (4 lanes on land,
    // fanning to the real 6 over the river).
    const dashGeos: T.BufferGeometry[] = []
    for (let li = 1; li < lanes; li++) {
      const frac = li / lanes
      const splitX = (z: number) => edgeL(z) + (edgeR(z) - edgeL(z)) * frac
      for (let dz = -314; dz <= 458; dz += 10) {
        const wHere = edgeR(dz + 2) - edgeL(dz + 2)
        if (wHere / lanes < 2.9 && (li === 1 || li === lanes - 1)) continue
        const y0 = sampleDienBienPhuY(dz) + 0.034
        const y1 = sampleDienBienPhuY(dz + 4) + 0.034
        const slope = Math.atan2(y1 - y0, 4)
        const yaw = Math.atan2(splitX(dz + 4) - splitX(dz), 4)
        dashGeos.push(
          xformGeo(dashUnit, splitX(dz + 2), (y0 + y1) * 0.5, dz + 2, 0.12, 0.015, 4.0, -slope, yaw, 0)
        )
      }
    }
    const mergedDash = mergeGeometries(dashGeos, false)
    for (const dg of dashGeos) dg.dispose()
    if (mergedDash) g.add(new T.Mesh(mergedDash, laneWhite))
  }

  // Solid MSE concrete abutment walls on land approach ramps (z = 45..66 & z = 304..325)
  for (const [za, zb] of [
    [45, 66],
    [304, 325]
  ]) {
    const rampZ = [za, za + 7, za + 14, zb]
    for (const [edgeL, edgeR] of [
      [b1L, b1R],
      [b2L, b2R]
    ] as [(z: number) => number, (z: number) => number][]) {
      const wallGeo = buildSweptProfile(
        rampZ,
        z => {
          const y = sampleDienBienPhuY(z) - 0.35
          return [
            [edgeL(z) + 0.2, y],
            [edgeR(z) - 0.2, y],
            [edgeR(z) - 0.2, groundY],
            [edgeL(z) + 0.2, groundY]
          ]
        },
        6
      )
      const wm = new T.Mesh(wallGeo, concreteMat)
      wm.castShadow = true
      wm.receiveShadow = true
      g.add(wm)
    }
  }

  // Cau Sai Gon 1 & 2 twin piers, caps/columns spread with the flared deck width
  for (const pz of [74, 98, 128, 162, 190, 218, 246, 274, 298]) {
    const deckY = sampleDienBienPhuY(pz)
    const inRiver = pz >= 120 && pz <= 250
    const baseFootY = inRiver ? -14.2 : groundY
    const capY = deckY - 2.3
    for (const [edgeL, edgeR] of [
      [b1L, b1R],
      [b2L, b2R]
    ] as [(z: number) => number, (z: number) => number][]) {
      const cx = (edgeL(pz) + edgeR(pz)) * 0.5
      const w = edgeR(pz) - edgeL(pz)
      tileBox(g, concreteMat, cx, capY, pz, w * 0.78, 1.15, 2.2, 5)
      if (inRiver) {
        tileBox(g, bridgeConcrete, cx, -12.4, pz, w * 0.84, 2.6, 3.6, 5)
      }
      const colH = capY - 0.5 - baseFootY
      for (const sx of [-w * 0.3, w * 0.3]) {
        tileBox(g, concreteMat, cx + sx, baseFootY + colH * 0.5, pz, 1.75, colH, 1.75, 5)
      }
    }
  }

  // Land median barrier x=-43 (z <= 45 and z >= 325) + high-mast twin-arm
  // streetlamps following the median gap centre as the decks flare apart
  for (const [z0, z1] of [
    [-320, 45],
    [325, 470]
  ]) {
    const len = z1 - z0
    const zMid = (z0 + z1) * 0.5
    box(g, curbMat, -43.0, groundY + 0.36, zMid, 1.2, 0.72, len)
    for (let vz = Math.max(z0 + 4, -140); vz <= Math.min(z1 - 4, 420); vz += 6) {
      box(g, greenVane, -43.0, groundY + 0.88, vz, 0.08, 0.3, 0.22)
    }
  }
  for (let lz = -260; lz <= 420; lz += 26) {
    if (Math.abs(lz + 14.2) < 6) continue
    const gx = (b1R(lz) + b2L(lz)) * 0.5
    const baseY = sampleDienBienPhuY(lz) + (bridgeFlare(lz) < 0.05 ? 0.72 : 0.05)
    rod(g, silver, gx, baseY, lz, gx, baseY + 7.2, lz, 0.1, 6)
    for (const side of [-1, 1]) {
      rod(g, silver, gx, baseY + 7.1, lz, gx + side * 2.1, baseY + 7.65, lz, 0.055, 5)
      box(g, metal, gx + side * 2.15, baseY + 7.62, lz, 0.76, 0.15, 0.34)
      box(g, lampGlow, gx + side * 2.15, baseY + 7.53, lz, 0.64, 0.06, 0.28)
    }
  }

  // Green highway overhead gantries over Dien Bien Phu (pillars clear of the
  // widened carriageways and the frontage roads)
  for (const gz of [-74, 348]) {
    const gy = sampleDienBienPhuY(gz)
    rod(g, silver, -59.6, gy, gz, -59.6, gy + 6.8, gz, 0.16, 8)
    rod(g, silver, -27.4, gy, gz, -27.4, gy + 6.8, gz, 0.16, 8)
    rod(g, silver, -59.6, gy + 6.65, gz, -27.4, gy + 6.65, gz, 0.13, 8)
    for (const sx of [-51.15, -35.2]) {
      box(g, metal, sx, gy + 6.7, gz, 6.2, 1.65, 0.16)
      box(g, highwaySignMat, sx, gy + 6.7, gz - 0.09, 6.0, 1.5, 0.02, 0, Math.PI, 0)
      box(g, highwaySignMat, sx, gy + 6.7, gz + 0.09, 6.0, 1.5, 0.02)
    }
  }

  // =========================================================================
  // 4. Nguyen Huu Canh (Lane A: curved + widened), crosswalk z=-14.2 & shelters
  //    Real road ~30m/6 lanes with planted median, curving east under the
  //    Cau Sai Gon foot to meet Dien Bien Phu. Core caps: station entrance
  //    pillars x=14.1 / skybridge piers x=12.6+31.2 / elevator x=34.2 /
  //    east plaza + shophouse frontage x=46.4, and life.ts fixed lane
  //    centres x=16.0/19.2/23.8/27.0 + crosswalk median x=21.5 at z=-14.2.
  //    Achieved: 19.3m at the crosswalk, 20.5m typical, 23.3m at the south
  //    end, fanning east to a 35m junction mouth at the riverfront connector
  //    (z~102); 3+3 marked lanes around a 1.6m planted median that curves
  //    with the road (pinned to x=21.5 only at the crosswalk refuge).
  // =========================================================================
  const nhcWest = (z: number) => 12.7 + 1.3 * plateau(z, -6, 6, 10)
  const nhcEast = (z: number) =>
    33.2 - 1.1 * plateau(z, -20, -8, 8) + 14.8 * smooth01((z - 52) / 50) + 2.8 * smooth01((-z - 120) / 180)
  const nhcMedian = (z: number) => {
    const centre = (nhcWest(z) + nhcEast(z)) * 0.5
    return 21.5 + (centre - 21.5) * (1 - plateau(z, -26, -2, 16))
  }
  const nhcSamples = (z0: number, z1: number, step = 4): PathSample[] => {
    const out: PathSample[] = []
    for (let z = z0; z <= z1 + 0.001; z += step) {
      const zz = Math.min(z, z1)
      const cx = (nhcWest(zz) + nhcEast(zz)) * 0.5
      const dcx = ((nhcWest(zz + 2) + nhcEast(zz + 2)) * 0.5 - (nhcWest(zz - 2) + nhcEast(zz - 2)) * 0.5) / 4
      const hl = Math.hypot(dcx, 1)
      out.push({ x: cx, y: groundY, z: zz, tx: dcx / hl, tz: 1 / hl, s: zz - z0 })
      if (zz === z1) break
    }
    return out
  }
  // Profile helper: offsets are x-distances from the sample centreline
  const nhcProfile =
    (left: (z: number) => number, right: (z: number) => number, topDy: number, botDy: number) =>
    (sm: PathSample): [number, number][] => {
      const cx = (nhcWest(sm.z) + nhcEast(sm.z)) * 0.5
      return [
        [left(sm.z) - cx, topDy],
        [right(sm.z) - cx, topDy],
        [right(sm.z) - cx, botDy],
        [left(sm.z) - cx, botDy]
      ]
    }

  // Carriageway ribbon following the curve
  sweepPath(
    g,
    asphaltMat,
    nhcSamples(-318, 104),
    nhcProfile(z => nhcWest(z), z => nhcEast(z), 0.015, -0.13),
    7
  )
  // West sidewalk buffer (station apron side), east sidewalk strip by the plaza
  sweepPath(
    g,
    sidewalkMat,
    nhcSamples(-318, 64),
    nhcProfile(z => nhcWest(z) - 5.4, z => nhcWest(z) - 0.05, 0.06, -0.04),
    4.5
  )
  sweepPath(
    g,
    sidewalkMat,
    nhcSamples(-318, -80),
    nhcProfile(z => nhcEast(z) + 0.05, z => nhcEast(z) + 3.0, 0.06, -0.04),
    4.5
  )
  sweepPath(
    g,
    sidewalkMat,
    nhcSamples(-80, 56),
    nhcProfile(z => nhcEast(z) - 0.2, () => 34.2, 0.055, -0.04),
    4.5
  )
  // Junction mouth apron where the fan meets the riverfront connector drive
  flatPolygon(g, asphaltMat, [[12.7, 94], [36, 94], [44, 106], [12.7, 106]], groundY + 0.018)
  // East-West riverfront connector drive (z=+102, x=+29..+185)
  paving(g, asphaltMat, 106, groundY + 0.02, 102, 156, 10.4, 7)
  box(g, yellowLine, 106, groundY + 0.032, 102, 152, 0.015, 0.12)

  // Raised curbs both edges, broken at the z=-14.2 crosswalk ramps
  for (const edge of [nhcWest, nhcEast]) {
    for (const [z0, z1] of [
      [-318, -16.8],
      [-11.6, 104]
    ] as [number, number][]) {
      sweepPath(
        g,
        curbMat,
        nhcSamples(z0, z1),
        nhcProfile(z => edge(z) - 0.2, z => edge(z) + 0.2, 0.24, 0),
        4
      )
    }
  }

  // Edge lines + median yellow lines, broken at the crosswalk
  for (const [z0, z1] of [
    [-318, -19],
    [-9.5, 100]
  ] as [number, number][]) {
    sweepPath(g, laneWhite, nhcSamples(z0, z1), nhcProfile(z => nhcWest(z) + 0.64, z => nhcWest(z) + 0.76, 0.032, 0.02), 6)
    sweepPath(g, laneWhite, nhcSamples(z0, z1), nhcProfile(z => nhcEast(z) - 0.76, z => nhcEast(z) - 0.64, 0.032, 0.02), 6)
  }
  for (const [z0, z1] of [
    [-318, -19],
    [-9.5, 82]
  ] as [number, number][]) {
    sweepPath(g, yellowLine, nhcSamples(z0, z1), nhcProfile(z => nhcMedian(z) - 1.0, z => nhcMedian(z) - 0.9, 0.032, 0.02), 6)
    sweepPath(g, yellowLine, nhcSamples(z0, z1), nhcProfile(z => nhcMedian(z) + 0.9, z => nhcMedian(z) + 1.0, 0.032, 0.02), 6)
  }

  // Dashed lane splits: 3 lanes each carriageway, following the curve/fan
  {
    const dashGeos: T.BufferGeometry[] = []
    const splits: ((z: number) => number)[] = [
      z => nhcWest(z) + 0.4 + ((nhcMedian(z) - 0.8 - (nhcWest(z) + 0.4)) * 1) / 3,
      z => nhcWest(z) + 0.4 + ((nhcMedian(z) - 0.8 - (nhcWest(z) + 0.4)) * 2) / 3,
      z => nhcMedian(z) + 0.8 + ((nhcEast(z) - 0.4 - (nhcMedian(z) + 0.8)) * 1) / 3,
      z => nhcMedian(z) + 0.8 + ((nhcEast(z) - 0.4 - (nhcMedian(z) + 0.8)) * 2) / 3
    ]
    for (const splitX of splits) {
      for (let dz = -314; dz <= 98; dz += 9) {
        if (dz > -22 && dz < -7) continue
        const yaw = Math.atan2(splitX(dz + 3.8) - splitX(dz), 3.8)
        dashGeos.push(xformGeo(dashUnit, splitX(dz + 1.9), groundY + 0.032, dz + 1.9, 0.12, 0.015, 3.8, 0, yaw, 0))
      }
    }
    const mergedDash = mergeGeometries(dashGeos, false)
    for (const dg of dashGeos) dg.dispose()
    if (mergedDash) g.add(new T.Mesh(mergedDash, laneWhite))
  }
  dashUnit.dispose()

  // Raised planted median following the curve (gap + refuge at crosswalk)
  {
    const medianGrass = paint(0x3a6e32, 0.92, 0.02)
    const medianShrub = paint(0x2d5a32, 0.9, 0.02)
    let seed = 20261219
    const mrnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    const medianHalf = (z: number) => 0.8 * (1 - smooth01((z - 76) / 8))
    for (const [z0, z1] of [
      [-318, -18],
      [-10, 84]
    ] as [number, number][]) {
      sweepPath(
        g,
        curbMat,
        nhcSamples(z0, z1),
        nhcProfile(z => nhcMedian(z) - medianHalf(z), z => nhcMedian(z) + medianHalf(z), 0.18, 0),
        4
      )
      sweepPath(
        g,
        medianGrass,
        nhcSamples(z0, z1),
        nhcProfile(
          z => nhcMedian(z) - medianHalf(z) * 0.8,
          z => nhcMedian(z) + medianHalf(z) * 0.8,
          0.21,
          0.17
        ),
        4
      )
      for (let sz = z0 + 3; sz <= z1 - 3; sz += 6) {
        if (Math.abs(sz + 14.2) < 8 || sz > 74) continue
        const yaw = Math.atan2(nhcMedian(sz + 2) - nhcMedian(sz - 2), 4)
        box(g, medianShrub, nhcMedian(sz), groundY + 0.42, sz, 0.78, 0.44, 1.7, 0, yaw, 0)
      }
    }
    // Pedestrian refuge island in the median gap at the z=-14.2 crosswalk
    box(g, curbMat, 21.5, groundY + 0.05, -14.2, 1.2, 0.1, 4.4)
    box(g, yellowLine, 21.5, groundY + 0.105, -14.2, 0.9, 0.02, 0.5)
    for (const pz of [-198, -162, -126, -90, -54, 18]) {
      addPalmTree(g, leafMat, barkMat, nhcMedian(pz), groundY + 0.2, pz, 6.2 + mrnd() * 1.4, mrnd)
    }
  }

  // Signalized pedestrian zebra crosswalk at z=-14.2 (life.ts adds blinking
  // LEDs; pedestrian lanes x=14.2..28.8 and median refuge x=21.5 unchanged)
  {
    const cwZ = -14.2
    for (let sx = 14.2; sx <= 31.4; sx += 1.2) {
      box(g, laneWhite, sx, groundY + 0.034, cwZ, 0.56, 0.016, 4.0)
    }
    // Stop bars & approach arrows, centred on each carriageway
    box(g, laneWhite, 17.2, groundY + 0.034, cwZ - 4.2, 7.4, 0.016, 0.42)
    box(g, laneWhite, 26.8, groundY + 0.034, cwZ + 4.2, 9.2, 0.016, 0.42)
    box(g, laneWhite, 26.8, groundY + 0.034, cwZ - 8.5, 0.18, 0.014, 2.2)
    box(g, laneWhite, 26.8, groundY + 0.034, cwZ - 7.3, 0.52, 0.014, 0.55)
    box(g, laneWhite, 17.2, groundY + 0.034, cwZ + 8.5, 0.18, 0.014, 2.2)
    box(g, laneWhite, 17.2, groundY + 0.034, cwZ + 7.3, 0.52, 0.014, 0.55)

    // Tactile yellow curb ramps on both curbs
    for (const [rx, dirX] of [
      [12.6, 1],
      [32.3, -1]
    ] as [number, number][]) {
      box(g, sidewalkMat, rx, groundY + 0.06, cwZ, 0.9, 0.12, 4.4, 0, 0, -dirX * 0.08)
      box(g, yellowLine, rx - dirX * 0.15, groundY + 0.125, cwZ, 0.42, 0.02, 4.0)
    }

    const crosswalkSign = label(128, 128, c => {
      c.fillStyle = '#0369a1'
      c.fillRect(0, 0, 128, 128)
      c.strokeStyle = '#ffffff'
      c.lineWidth = 6
      c.strokeRect(6, 6, 116, 116)
      c.fillStyle = '#ffffff'
      c.font = 'bold 26px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('ĐI BỘ', 64, 46)
      c.fillText('WALK', 64, 86)
    })
    for (const [poleX, armEndX, poleZ] of [
      [12.1, 19.5, cwZ + 3.0],
      [32.9, 24.5, cwZ - 3.0]
    ] as [number, number, number][]) {
      rod(g, silver, poleX, groundY, poleZ, poleX, groundY + 5.3, poleZ, 0.1, 8)
      rod(g, silver, poleX, groundY + 5.05, poleZ, armEndX, groundY + 5.05, poleZ, 0.07, 6)
      box(g, darkSteel, poleX, groundY + 2.45, poleZ, 0.26, 0.56, 0.22)
      box(g, crosswalkSign, poleX + Math.sign(21.5 - poleX) * 0.14, groundY + 2.45, poleZ, 0.02, 0.44, 0.44, 0, Math.PI / 2, 0)
      box(g, yellowLine, poleX, groundY + 1.15, poleZ, 0.14, 0.22, 0.16)
    }
    for (const [pedX, pedZ] of [
      [12.1, cwZ - 3.0],
      [32.9, cwZ + 3.0]
    ]) {
      rod(g, silver, pedX, groundY, pedZ, pedX, groundY + 3.1, pedZ, 0.065, 6)
      box(g, darkSteel, pedX, groundY + 2.45, pedZ, 0.24, 0.52, 0.2)
      box(g, crosswalkSign, pedX + Math.sign(21.5 - pedX) * 0.13, groundY + 2.45, pedZ, 0.02, 0.42, 0.42, 0, Math.PI / 2, 0)
      box(g, yellowLine, pedX, groundY + 1.15, pedZ, 0.14, 0.22, 0.16)
    }

    // Stainless corner safety bollards flanking crosswalk
    for (const [bxBase, dir] of [
      [12.3, -1],
      [32.8, 1]
    ] as [number, number][]) {
      for (const bz of [cwZ - 2.6, cwZ + 2.6]) {
        rod(g, silver, bxBase + dir * 0.2, groundY + 0.12, bz, bxBase + dir * 0.2, groundY + 0.94, bz, 0.055, 6)
        rod(g, yellowLine, bxBase + dir * 0.2, groundY + 0.78, bz, bxBase + dir * 0.2, groundY + 0.9, bz, 0.058, 6)
      }
    }
  }

  // Green highway gantry spanning Nguyen Huu Canh at z=-72m
  {
    const gz = -72
    rod(g, silver, 12.0, groundY, gz, 12.0, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 34.0, groundY, gz, 34.0, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 12.0, groundY + 6.3, gz, 34.0, groundY + 6.3, gz, 0.11, 8)
    box(g, metal, 23.0, groundY + 6.35, gz, 7.0, 1.55, 0.14)
    box(g, highwaySignMat, 23.0, groundY + 6.35, gz - 0.08, 6.8, 1.4, 0.02, 0, Math.PI, 0)
    box(g, highwaySignMat, 23.0, groundY + 6.35, gz + 0.08, 6.8, 1.4, 0.02)
  }

  // Nguyen Huu Canh streetlamps following both curbs (exteriorEmissive via
  // lampGlow) & west-curb tree planters. East lamps at z=18/40 are skipped:
  // the Cau Vuot Nguyen Huu Canh flyover deck passes over those spots.
  for (let z = -152; z <= 96; z += 22) {
    for (const [lx, armDir] of [
      [nhcWest(z) - 0.7, 1],
      [nhcEast(z) + 0.7, -1]
    ] as [number, number][]) {
      if (Math.abs(z + 14.2) < 9.5) continue
      if (armDir < 0 && (Math.abs(z - 18) < 2 || Math.abs(z - 40) < 2)) continue
      if (armDir > 0 && Math.abs(z - 40) < 2) continue // west bus shelter
      rod(g, silver, lx, groundY, z, lx, groundY + 7.2, z, 0.09, 7)
      rod(g, silver, lx, groundY + 7.1, z, lx + armDir * 1.85, groundY + 7.55, z, 0.055, 6)
      box(g, metal, lx + armDir * 1.9, groundY + 7.5, z, 0.72, 0.15, 0.36)
      box(g, lampGlow, lx + armDir * 1.9, groundY + 7.41, z, 0.6, 0.06, 0.32)
    }
    const tz = z + 9.0
    if (Math.abs(tz + 14.2) > 9.0 && tz < 60 && Math.abs(tz) > 58) {
      box(g, planterBrick, 11.4, groundY + 0.24, tz, 1.4, 0.26, 1.4)
      box(g, earthMat, 11.4, groundY + 0.36, tz, 1.18, 0.06, 1.18)
      woodland.tree(11.4, groundY + 0.36, tz, 5.8 + rnd() * 2.0, true)
    }
  }

  // Green HCMC Metro bus shelters (moved clear of the widened carriageways:
  // east shelters onto the plaza edge x=35, west shelter onto the narrowed
  // Dien Bien Phu sidewalk x=-65.8, clear of the new frontage road)
  const busHeaderMat = label(256, 64, c => {
    c.fillStyle = '#15803d'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = '#ffffff'
    c.font = 'bold 22px "DejaVu Sans", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('XE BUÝT METRO · BUS', 128, 32)
  })
  for (const [bx, bz, faceDir] of [
    [35.0, -38.5, -1],
    [11.2, 38.0, 1],
    [-65.8, 24.0, 1]
  ] as [number, number, number][]) {
    box(g, darkSteel, bx - faceDir * 0.55, groundY + 1.4, bz, 0.12, 2.6, 4.0)
    box(g, glassRail, bx - faceDir * 0.52, groundY + 1.4, bz, 0.04, 2.2, 3.6)
    box(g, billboardMats[3], bx - faceDir * 0.48, groundY + 1.4, bz + 1.1, 0.03, 1.5, 1.0, 0, faceDir < 0 ? -Math.PI / 2 : Math.PI / 2, 0)
    box(g, greenVane, bx + faceDir * 0.15, groundY + 2.75, bz, 1.9, 0.14, 4.4, 0, 0, faceDir * 0.06)
    box(g, busHeaderMat, bx + faceDir * 1.1, groundY + 2.75, bz, 0.04, 0.24, 3.4, 0, faceDir < 0 ? -Math.PI / 2 : Math.PI / 2, 0)
    box(g, silver, bx - faceDir * 0.18, groundY + 0.52, bz - 0.35, 0.46, 0.08, 1.9)
    rod(g, silver, bx + faceDir * 0.5, groundY + 0.12, bz - 2.6, bx + faceDir * 0.5, groundY + 2.9, bz - 2.6, 0.045, 6)
    box(g, metroBlue, bx + faceDir * 0.5, groundY + 2.55, bz - 2.6, 0.48, 0.56, 0.06)
    blockAt(bx, bz, 1.8, 4.4, groundY, groundY + 2.8)
  }

  // =========================================================================
  // 4b. Northeast interchange (Lane A): Cau Vuot Nguyen Huu Canh flyover ramp,
  //     Ung Van Khiem, Dien Bien Phu frontage/service roads, street-name signs
  //     OSM: flyover = primary bridge lanes=3; Ung Van Khiem = secondary
  //     lanes=2 running NW into Binh Thanh (model: -x/+z quadrant, curving
  //     west to stay south of the river). Houses along Ung Van Khiem are
  //     another lane's work — here: carriageway, sidewalks, curbs, trees,
  //     lamps, hem mouths. Ramps stay clear of the station entrance,
  //     skybridge (z=-14.2) and parking; piers sit in the NHC median / park,
  //     walking routes pass underneath.
  // =========================================================================
  {
    const ptAt = (sm: PathSample, off: number, dy: number): [number, number, number] => [
      sm.x + sm.tz * off,
      sm.y + dy,
      sm.z - sm.tx * off
    ]

    const buildRamp = (
      pts: [number, number, number][],
      width: number,
      lanes: number,
      piers: [number, number, number][]
    ) => {
      const samples = samplePath(pts, 3)
      const hw = width * 0.5
      // Trapezoidal concrete deck + asphalt wearing course
      sweepPath(
        g,
        bridgeConcrete,
        samples,
        () => [
          [-hw, 0],
          [hw, 0],
          [hw, -0.42],
          [hw * 0.55, -1.1],
          [-hw * 0.55, -1.1],
          [-hw, -0.42]
        ],
        8,
        true
      )
      sweepPath(
        g,
        asphaltMat,
        samples,
        () => [
          [-hw + 0.45, 0.03],
          [hw - 0.45, 0.03],
          [hw - 0.45, -0.02],
          [-hw + 0.45, -0.02]
        ],
        7
      )
      // Jersey parapets, height tapering out at the at-grade merge/diverge ends
      for (const side of [-1, 1]) {
        sweepPath(
          g,
          curbMat,
          samples,
          sm => {
            const h = 0.92 * smooth01((sm.y - groundY - 0.3) / 1.8)
            const c = side * (hw - 0.25)
            return [
              [c - 0.2, h],
              [c + 0.2, h],
              [c + 0.25, 0],
              [c - 0.25, 0]
            ]
          },
          4,
          true
        )
        // Edge line
        sweepPath(
          g,
          side < 0 ? yellowLine : laneWhite,
          samples,
          () => {
            const c = side * (hw - 0.7)
            return [
              [c - 0.06, 0.045],
              [c + 0.06, 0.045],
              [c + 0.06, 0.03],
              [c - 0.06, 0.03]
            ]
          },
          6
        )
      }
      // Lane dashes along the ramp
      const unit = new T.BoxGeometry(1, 1, 1)
      const dashGeos: T.BufferGeometry[] = []
      for (let li = 1; li < lanes; li++) {
        const off = -hw + (width * li) / lanes
        for (let i = 2; i < samples.length - 2; i += 3) {
          const sm = samples[i]
          const [px, py, pz] = ptAt(sm, off, 0.045)
          const yaw = Math.atan2(sm.tx, sm.tz)
          const pitch = Math.atan2(samples[i + 1].y - samples[i - 1].y, samples[i + 1].s - samples[i - 1].s)
          dashGeos.push(xformGeo(unit, px, py, pz, 0.12, 0.015, 3.6, -pitch, yaw, 0))
        }
      }
      const mergedDash = mergeGeometries(dashGeos, false)
      for (const dg of dashGeos) dg.dispose()
      unit.dispose()
      if (mergedDash) g.add(new T.Mesh(mergedDash, laneWhite))
      // MSE abutment walls where the ramp is low, piers where it flies
      let run: PathSample[] = []
      const flushRun = () => {
        if (run.length >= 2) {
          sweepPath(
            g,
            concreteMat,
            run,
            sm => [
              [-hw + 0.3, -0.75],
              [hw - 0.3, -0.75],
              [hw - 0.3, groundY - sm.y + 0.05],
              [-hw + 0.3, groundY - sm.y + 0.05]
            ],
            6,
            true
          )
        }
        run = []
      }
      for (const sm of samples) {
        if (sm.y - groundY < 2.6) run.push(sm)
        else flushRun()
      }
      flushRun()
      for (const [px, pz, deckY] of piers) {
        let best = samples[0]
        for (const sm of samples) {
          if (Math.hypot(sm.x - px, sm.z - pz) < Math.hypot(best.x - px, best.z - pz)) best = sm
        }
        const yaw = Math.atan2(best.tx, best.tz)
        const colH = deckY - 1.1 - groundY
        tileBox(g, concreteMat, px, groundY + colH * 0.5, pz, 1.35, colH, 1.35, 4)
        box(g, concreteMat, px, deckY - 1.55, pz, width * 0.82, 0.95, 1.7, 0, yaw, 0)
        blockAt(px, pz, 1.6, 1.6, groundY, groundY + 3.2)
      }
      return samples
    }

    // Cau Vuot Nguyen Huu Canh: diverges from the NHC northbound carriageway,
    // flies over the southbound lanes + median, under the metro viaduct north
    // end (deck soffit y=-2.28, ramp deck y~-6.5 => ~3.8m clear), and merges
    // into Cau Sai Gon 2 through the east-parapet gap at z~79..88.
    buildRamp(
      [
        [30.5, groundY, -2],
        [33.5, groundY + 0.9, 18],
        [34.5, groundY + 2.6, 38],
        [28.0, groundY + 4.2, 54],
        [16.0, groundY + 4.7, 61],
        [2.0, groundY + 4.8, 66],
        [-12.0, groundY + 4.85, 70],
        [-24.0, groundY + 4.85, 78],
        [-31.5, groundY + 4.75, 88]
      ],
      7.6,
      3,
      [
        [34.5, 38, groundY + 2.6],
        [12, 62, groundY + 4.7],
        [-4, 66, groundY + 4.8],
        [-17, 71, groundY + 4.85]
      ]
    )
    // Diverge gore between NHC east edge and the flyover
    flatPolygon(g, asphaltMat, [[33.2, -4], [30.8, 12], [33.2, 22]], groundY + 0.02)
    for (let i = 0; i < 4; i++) {
      box(g, yellowLine, 32.4 - i * 0.35, groundY + 0.035, 2 + i * 5, 0.14, 0.015, 3.2, 0, 0.5, 0)
    }

    // Exit ramp: Cau Sai Gon 1 west carriageway down to Ung Van Khiem
    buildRamp(
      [
        [-56.0, groundY + 5.55, 94],
        [-62.0, groundY + 4.2, 84],
        [-68.0, groundY + 2.6, 74],
        [-76.0, groundY + 1.0, 64],
        [-85.0, groundY, 58]
      ],
      7.6,
      2,
      [[-68, 74, groundY + 2.6]]
    )

    // --- Ung Van Khiem (secondary, 2 lanes, 13m carriageway + sidewalks) ---
    const uvkPts: [number, number, number][] = [
      [-56, groundY, 50],
      [-78, groundY, 60],
      [-104, groundY, 72],
      [-132, groundY, 84],
      [-160, groundY, 94],
      [-186, groundY, 101]
    ]
    const uvk = samplePath(uvkPts, 3.5)
    sweepPath(g, asphaltMat, uvk, () => [[-6.5, 0.015], [6.5, 0.015], [6.5, -0.13], [-6.5, -0.13]], 7)
    for (const side of [-1, 1]) {
      // Sidewalk + curb (houses front onto these; built by another lane).
      // Offsets sorted ascending so profile winding stays outward both sides.
      const band = (a: number, b: number, top: number, bot: number): [number, number][] => {
        const lo = Math.min(side * a, side * b)
        const hi = Math.max(side * a, side * b)
        return [
          [lo, top],
          [hi, top],
          [hi, bot],
          [lo, bot]
        ]
      }
      sweepPath(g, sidewalkMat, uvk, () => band(6.7, 9.7, 0.06, -0.04), 4.5)
      sweepPath(g, curbMat, uvk, () => band(6.3, 6.7, 0.24, 0), 4)
      sweepPath(g, laneWhite, uvk, () => band(5.64, 5.76, 0.032, 0.02), 6)
      sweepPath(g, yellowLine, uvk, () => band(0.12, 0.24, 0.032, 0.02), 6)
    }
    // Junction apron tying Ung Van Khiem + west frontage into Dien Bien Phu
    flatPolygon(
      g,
      asphaltMat,
      [[-64, 40], [-58.4, 44], [-58.2, 58], [-68, 67], [-79, 60], [-74, 45]],
      groundY + 0.02
    )
    // Hem (alley) mouths off both sides
    for (const [sAt, side] of [
      [38, 1],
      [66, -1],
      [96, 1],
      [118, -1]
    ] as [number, number][]) {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - sAt) < Math.abs(a.s - sAt) ? b : a))
      const a = ptAt(sm, side * 6.4, 0)
      const b = ptAt(sm, side * 17, 0)
      const t: [number, number] = [sm.tx * 2.3, sm.tz * 2.3]
      flatPolygon(
        g,
        asphaltMat,
        [
          [a[0] - t[0], a[2] - t[1]],
          [a[0] + t[0], a[2] + t[1]],
          [b[0] + t[0], b[2] + t[1]],
          [b[0] - t[0], b[2] - t[1]]
        ],
        groundY + 0.018
      )
    }
    // Zebra crossings + street trees + lamps along Ung Van Khiem
    for (const sAt of [24, 82]) {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - sAt) < Math.abs(a.s - sAt) ? b : a))
      const yaw = Math.atan2(sm.tx, sm.tz)
      for (let off = -5; off <= 5; off += 1.25) {
        const [px, , pz] = ptAt(sm, off, 0)
        box(g, laneWhite, px, groundY + 0.034, pz, 0.56, 0.016, 3.6, 0, yaw, 0)
      }
    }
    let uvkTreeSide = 1
    for (let sAt = 16; sAt < 145; sAt += 17) {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - sAt) < Math.abs(a.s - sAt) ? b : a))
      const [tx, , tz] = ptAt(sm, uvkTreeSide * 8.3, 0)
      box(g, planterBrick, tx, groundY + 0.2, tz, 1.4, 0.26, 1.4)
      box(g, earthMat, tx, groundY + 0.32, tz, 1.18, 0.06, 1.18)
      woodland.tree(tx, groundY + 0.32, tz, 5.6 + rnd() * 2.0, true)
      blockAt(tx, tz, 1.4, 1.4, groundY, groundY + 2.5)
      uvkTreeSide *= -1
    }
    let uvkLampSide = -1
    for (let sAt = 10; sAt < 150; sAt += 26) {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - sAt) < Math.abs(a.s - sAt) ? b : a))
      const [lx, , lz] = ptAt(sm, uvkLampSide * 7.5, 0)
      const [ax, , az] = ptAt(sm, uvkLampSide * 5.8, 0)
      rod(g, silver, lx, groundY, lz, lx, groundY + 7.0, lz, 0.09, 7)
      rod(g, silver, lx, groundY + 6.9, lz, ax, groundY + 7.35, az, 0.055, 6)
      box(g, metal, ax, groundY + 7.3, az, 0.72, 0.15, 0.36, 0, Math.atan2(sm.tx, sm.tz), 0)
      box(g, lampGlow, ax, groundY + 7.21, az, 0.6, 0.06, 0.32, 0, Math.atan2(sm.tx, sm.tz), 0)
      uvkLampSide *= -1
    }

    // --- Dien Bien Phu frontage / service roads (duong gom) ---
    const frontage = (cx: number, w: number, z0: number, z1: number) => {
      const len = z1 - z0
      const zm = (z0 + z1) * 0.5
      paving(g, asphaltMat, cx, groundY + 0.018, zm, w, len, 7)
      box(g, laneWhite, cx - w * 0.5 + 0.55, groundY + 0.032, zm, 0.12, 0.015, len)
      box(g, laneWhite, cx + w * 0.5 - 0.55, groundY + 0.032, zm, 0.12, 0.015, len)
      for (let dz = z0 + 5; dz <= z1 - 5; dz += 9) {
        box(g, laneWhite, cx, groundY + 0.032, dz, 0.12, 0.015, 3.6)
      }
    }
    // West frontage x[-63.5,-59], broken at the skybridge pier island z=-14.2
    frontage(-61.25, 4.5, -160, -20)
    frontage(-61.25, 4.5, -8, 44)
    box(g, curbMat, -63.65, groundY + 0.12, -90, 0.3, 0.24, 140)
    box(g, curbMat, -63.65, groundY + 0.12, 18, 0.3, 0.24, 52)
    // Planted strip between frontage and the main carriageway
    for (const [z0, z1] of [
      [-160, -20],
      [-8, 42]
    ] as [number, number][]) {
      box(g, paint(0x3a6e32, 0.92, 0.02), -58.75, groundY + 0.1, (z0 + z1) * 0.5, 0.5, 0.2, z1 - z0)
      for (let sz = z0 + 4; sz <= z1 - 4; sz += 8) {
        box(g, paint(0x2d5a32, 0.9, 0.02), -58.75, groundY + 0.38, sz, 0.44, 0.4, 1.5)
      }
    }
    // Pedestrian crossing over the west frontage on the skybridge desire line
    for (const sx of [-62.9, -61.7, -60.5, -59.3]) {
      box(g, laneWhite, sx, groundY + 0.034, -14.2, 0.56, 0.016, 3.6)
    }
    // East frontage x[-28.6,-25.2] in two segments (station facade between),
    // with merge/entry tapers back into the main carriageway
    frontage(-26.9, 3.4, -160, -62)
    frontage(-26.9, 3.4, 62, 102)
    flatPolygon(g, asphaltMat, [[-28.6, -62], [-25.2, -62], [-28.4, -45]], groundY + 0.018)
    flatPolygon(g, asphaltMat, [[-28.6, 62], [-25.2, 62], [-28.4, 45]], groundY + 0.018)
    paving(g, asphaltMat, -21, groundY + 0.08, 103, 14, 6, 7)
    for (let i = 0; i < 3; i++) {
      box(g, yellowLine, -27.2 + i * 0.5, groundY + 0.035, -58 + i * 4, 0.14, 0.015, 3.0, 0, -0.45, 0)
      box(g, yellowLine, -27.2 + i * 0.5, groundY + 0.035, 58 - i * 4, 0.14, 0.015, 3.0, 0, 0.45, 0)
    }

    // Parked vehicles on the frontage roads / Ung Van Khiem shoulder
    const parked = (x: number, z: number, ry: number, kind: 'sedan' | 'taxi' | 'moto', color: number) => {
      addVehicle(
        g,
        x,
        groundY + 0.02,
        z,
        ry,
        kind,
        {
          bodyMat: paint(color, 0.32, 0.5),
          darkGlass: paint(0x1c2b36, 0.18, 0.6),
          tireMat: paint(0x14181d, 0.85, 0.1),
          rimMat: silver,
          chromeMat: silver,
          headLamp: ctx.carHead,
          tailLamp: ctx.carTail,
          taxiRoof: paint(0xfacc15, 0.4, 0.2)
        },
        -1
      )
    }
    parked(-62.2, -96, Math.PI, 'sedan', 0xd8dde2)
    parked(-62.2, -64, Math.PI, 'taxi', 0xf8fafc)
    parked(-62.2, 18, Math.PI, 'sedan', 0x1e3a8a)
    parked(-26.9, -110, 0, 'sedan', 0x991b1b)
    parked(-26.9, 84, 0, 'moto', 0x047857)
    {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - 52) < Math.abs(a.s - 52) ? b : a))
      const [px, , pz] = ptAt(sm, -5.1, 0)
      parked(px, pz, Math.atan2(sm.tx, sm.tz) + Math.PI, 'sedan', 0x334155)
    }

    // Traffic signals at the Ung Van Khiem / Dien Bien Phu junction
    const sigRed = paint(0xdc2626, 0.35, 0.1, 1.6)
    const sigGreen = paint(0x22c55e, 0.35, 0.1, 1.6)
    for (const [px, pz, faceYaw] of [
      [-64.5, 42, 0.6],
      [-64, 65, -2.2],
      [-70, 42, 1.8]
    ] as [number, number, number][]) {
      rod(g, silver, px, groundY, pz, px, groundY + 4.6, pz, 0.09, 7)
      box(g, darkSteel, px, groundY + 4.15, pz, 0.34, 0.95, 0.3, 0, faceYaw, 0)
      const nx = Math.sin(faceYaw) * 0.17
      const nz = Math.cos(faceYaw) * 0.17
      box(g, sigRed, px + nx, groundY + 4.45, pz + nz, 0.16, 0.16, 0.04, 0, faceYaw, 0)
      box(g, sigGreen, px + nx, groundY + 3.85, pz + nz, 0.16, 0.16, 0.04, 0, faceYaw, 0)
      blockAt(px, pz, 0.5, 0.5, groundY, groundY + 3.0)
    }

    // --- Street-name signs (canvas labels, Vietnamese diacritics) ---
    const streetSignMat = (text: string) => {
      const m = label(
        1024,
        192,
        c => {
          c.fillStyle = '#0b4ea2'
          c.fillRect(0, 0, 1024, 192)
          c.strokeStyle = '#ffffff'
          c.lineWidth = 8
          c.strokeRect(10, 10, 1004, 172)
          c.fillStyle = '#ffffff'
          c.font = 'bold 96px "DejaVu Sans", sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(text, 512, 100)
        },
        0.55
      )
      m.userData = { exteriorEmissive: true, cityLamp: true }
      return m
    }
    const signPanel = (mat: T.Material, x: number, y: number, z: number, len: number, h: number, yaw: number) => {
      box(g, metal, x, y, z, len, h, 0.1, 0, yaw, 0)
      const nx = Math.sin(yaw)
      const nz = Math.cos(yaw)
      box(g, mat, x + nx * 0.06, y, z + nz * 0.06, len - 0.1, h - 0.08, 0.03, 0, yaw, 0)
      box(g, mat, x - nx * 0.06, y, z - nz * 0.06, len - 0.1, h - 0.08, 0.03, 0, yaw + Math.PI, 0)
    }
    const signPosts = (x: number, z: number, yaw: number, len: number, topY: number) => {
      const dx = Math.cos(yaw) * len * 0.36
      const dz = -Math.sin(yaw) * len * 0.36
      for (const s of [-1, 1]) {
        rod(g, silver, x + s * dx, groundY, z + s * dz, x + s * dx, topY, z + s * dz, 0.07, 6)
        blockAt(x + s * dx, z + s * dz, 0.4, 0.4, groundY, groundY + 2.6)
      }
    }
    // Dien Bien Phu — west sidewalk, panel along the road
    signPanel(streetSignMat('Điện Biên Phủ'), -65.2, groundY + 3.6, -38, 7.5, 1.35, Math.PI / 2)
    signPosts(-65.2, -38, Math.PI / 2, 7.5, groundY + 3.0)
    // Nguyen Huu Canh — east plaza edge
    signPanel(streetSignMat('Nguyễn Hữu Cảnh'), 35.4, groundY + 3.6, -52, 8.2, 1.35, Math.PI / 2)
    signPosts(35.4, -52, Math.PI / 2, 8.2, groundY + 3.0)
    // Ung Van Khiem — just past the junction, panel along the road
    {
      const sm = uvk.reduce((a, b) => (Math.abs(b.s - 18) < Math.abs(a.s - 18) ? b : a))
      const [sx, , sz] = ptAt(sm, 8.6, 0)
      const yaw = Math.atan2(-sm.tz, sm.tx)
      signPanel(streetSignMat('Ung Văn Khiêm'), sx, groundY + 3.4, sz, 7.5, 1.35, yaw)
      signPosts(sx, sz, yaw, 7.5, groundY + 2.8)
    }
    // Cau Sai Gon — name gantry over the widened pair at the river span
    {
      const gz = 122
      const deckY = sampleDienBienPhuY(gz)
      for (const px of [-68.6, -15.8]) {
        tileBox(g, concreteMat, px, (-12.4 + deckY + 6.6) * 0.5, gz, 0.85, deckY + 6.6 + 12.4, 0.85, 4)
      }
      rod(g, silver, -68.6, deckY + 6.5, gz, -15.8, deckY + 6.5, gz, 0.14, 8)
      rod(g, silver, -68.6, deckY + 5.9, gz, -15.8, deckY + 5.9, gz, 0.08, 6)
      for (let px = -64; px <= -20; px += 5.5) {
        rod(g, silver, px, deckY + 5.9, gz, px + 2.75, deckY + 6.5, gz, 0.045, 5)
      }
      signPanel(streetSignMat('Cầu Sài Gòn'), -42.2, deckY + 4.55, gz, 17, 2.3, 0)
      for (const px of [-48, -36.4]) {
        rod(g, silver, px, deckY + 5.7, gz, px, deckY + 5.95, gz, 0.05, 5)
      }
    }
    // Directional sign at the flyover diverge (NHC northbound)
    {
      const dirMat = label(
        1024,
        256,
        c => {
          c.fillStyle = '#046a38'
          c.fillRect(0, 0, 1024, 256)
          c.strokeStyle = '#ffffff'
          c.lineWidth = 8
          c.strokeRect(10, 10, 1004, 236)
          c.fillStyle = '#ffffff'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.font = 'bold 84px "DejaVu Sans", sans-serif'
          c.fillText('Cầu Sài Gòn ↗', 512, 72)
          c.font = 'bold 72px "DejaVu Sans", sans-serif'
          c.fillText('Điện Biên Phủ', 512, 182)
        },
        0.55
      )
      dirMat.userData = { exteriorEmissive: true, cityLamp: true }
      signPanel(dirMat, 40.5, groundY + 3.6, 48, 6.5, 1.7, 0)
      signPosts(40.5, 48, 0, 6.5, groundY + 2.8)
    }
  }

  // =========================================================================
  // 5. 110kV High-Voltage Steel Lattice Pylons & Cong Vien Da Cau Sai Gon (z = +66..+112m)
  // =========================================================================
  const pylonSteel = paint(0x7c8691, 0.44, 0.72)
  const insulatorPorcelain = paint(0xdbeafe, 0.22, 0.15)
  const cableMat = paint(0x1e2226, 0.75, 0.2)
  const avRed = paint(0xdc2626, 0.42, 0.15)
  const avWhite = paint(0xf1f5f9, 0.42, 0.12)

  const pylonTipsW1 = buildLatticePylon(g, pylonSteel, insulatorPorcelain, avRed, avWhite, -71.5, groundY, 106, 0)
  const pylonTipsW2 = buildLatticePylon(g, pylonSteel, insulatorPorcelain, avRed, avWhite, -71.5, groundY, 268, 0)
  const pylonTipsW3 = buildLatticePylon(g, pylonSteel, insulatorPorcelain, avRed, avWhite, -68, groundY, 398, 0)
  const pylonTipsE1 = buildLatticePylon(g, pylonSteel, insulatorPorcelain, avRed, avWhite, 4, groundY, 106, 0)
  const pylonTipsE2 = buildLatticePylon(g, pylonSteel, insulatorPorcelain, avRed, avWhite, 4, groundY, 268, 0)

  const addCatenarySpan = (a: T.Vector3, b: T.Vector3, sag: number) => {
    const pts: T.Vector3[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const p = a.clone().lerp(b, t)
      p.y -= sag * 4 * t * (1 - t)
      pts.push(p)
    }
    tube(g, cableMat, pts, 0.045, 10, 4)
  }
  for (let i = 0; i < pylonTipsW1.length; i++) {
    const sag = i === pylonTipsW1.length - 1 ? 3.2 : 4.6
    addCatenarySpan(pylonTipsW1[i], pylonTipsW2[i], sag)
    addCatenarySpan(pylonTipsW2[i], pylonTipsW3[i], sag * 0.8)
    addCatenarySpan(pylonTipsE1[i], pylonTipsE2[i], sag)
    // Cross-riverfront tie span high above bridges
    addCatenarySpan(pylonTipsW1[i], pylonTipsE1[i], 2.2)
  }

  // Cong Vien Da Cau Sai Gon Riverside Park (z = +66..+112m, keeping active bridge ramps & Nguyen Huu Canh open)
  {
    const grassParkMat = paint(0x3a6e32, 0.92, 0.02)
    const pathStoneMat = paint(0xc4b8a8, 0.85, 0.04)
    pathStoneMat.userData = {
      noAtlas: true,
      pbr: { set: 'granite', scale: 2.0, albedo: 0.4, rough: 0.5, normal: 0.4 }
    }
    // Riverfront granite promenade & concrete balustrade along South Saigon River edge (z = 107..114m)
    paving(g, pathStoneMat, -18, groundY + 0.08, 110.0, 148, 7.2, 4)
    box(g, curbMat, -18, groundY + 0.45, 113.8, 148, 0.9, 0.36)
    rod(g, silver, -92, groundY + 1.1, 113.8, 56, groundY + 1.1, 113.8, 0.032, 6)
    for (let px = -90; px <= 54; px += 3.0) {
      rod(g, silver, px, groundY + 0.9, 113.8, px, groundY + 1.1, 113.8, 0.02, 5)
    }

    // Lush park lawns, curved stone walkways, benches & park post lamps (strictly outside x in [-58, -29] low ramp & [+14, +29] road!)
    for (const [px, pw] of [
      [-74, 24],
      [-21, 12],
      [6, 14],
      [52, 10]
    ] as [number, number][]) {
      paving(g, grassParkMat, px, groundY + 0.05, 86, pw, 36, 6)
      paving(g, pathStoneMat, px, groundY + 0.07, 86, 2.8, 36, 3)
      for (const pz of [74, 92]) {
        box(g, curbMat, px - 2.1, groundY + 0.32, pz, 0.55, 0.42, 1.8)
        woodland.tree(px + (px < 0 ? -3.4 : 3.4), groundY + 0.06, pz + 2, 6.2 + rnd() * 2.4, true)
        if (!(px === -74 && pz === 74)) {
          addPalmTree(g, leafMat, barkMat, px + (px < 0 ? 3.2 : -3.2), groundY + 0.06, pz - 4, 6.4 + rnd() * 1.8, rnd)
        }
      }
      // Park post lamps (exteriorEmissive: true)
      for (const pz of [70, 88, 106]) {
        if (px === -74 && pz === 70) continue // under the Ung Van Khiem exit ramp
        rod(g, darkSteel, px + 1.8, groundY + 0.06, pz, px + 1.8, groundY + 3.4, pz, 0.055, 6)
        box(g, lampGlow, px + 1.8, groundY + 3.5, pz, 0.34, 0.32, 0.34)
      }
    }
    // High-clearance trees under tall bridge spans near z = 104m (bridge deck at z=104 is y = -4.6m -> 6.6m clearance)
    for (const [tx, tz] of [
      [-62, 102],
      [-22, 100],
      [6, 102],
      [36, 94],
      [50, 78]
    ]) {
      woodland.tree(tx, groundY + 0.06, tz, 5.4, true)
    }
  }

  // Riverfront promenade continuation east toward Vinhomes Central Park
  // (real south-bank waterfront runs ~1km along the Vinhomes river frontage;
  // the model previously stopped the promenade/balustrade at x=+56, leaving a
  // bare concrete apron between Cong Vien Da Cau Sai Gon and the Vinhomes lawn)
  {
    const grassParkMat = paint(0x3a6e32, 0.92, 0.02)
    const pathStoneMat = paint(0xc4b8a8, 0.85, 0.04)
    pathStoneMat.userData = {
      noAtlas: true,
      pbr: { set: 'granite', scale: 2.0, albedo: 0.4, rough: 0.5, normal: 0.4 }
    }
    paving(g, grassParkMat, 119, groundY + 0.05, 86, 126, 18, 6)
    paving(g, pathStoneMat, 119, groundY + 0.07, 86, 126, 2.8, 3)
    paving(g, pathStoneMat, 119, groundY + 0.08, 110.0, 126, 7.2, 4)
    box(g, curbMat, 119, groundY + 0.45, 113.8, 126, 0.9, 0.36)
    rod(g, silver, 56, groundY + 1.1, 113.8, 182, groundY + 1.1, 113.8, 0.032, 6)
    for (let px = 57; px <= 181; px += 3.0) {
      rod(g, silver, px, groundY + 0.9, 113.8, px, groundY + 1.1, 113.8, 0.02, 5)
    }
    for (const [tx, tz, th] of [
      [72, 92, 6.4],
      [104, 80, 7.2],
      [136, 92, 6.0],
      [168, 80, 7.6]
    ] as [number, number, number][]) {
      woodland.tree(tx, groundY + 0.06, tz, th, true)
    }
    for (const px of [88, 120, 152]) {
      rod(g, darkSteel, px, groundY + 0.06, 108.2, px, groundY + 3.4, 108.2, 0.055, 6)
      box(g, lampGlow, px, groundY + 3.5, 108.2, 0.34, 0.32, 0.34)
    }
  }

  // =========================================================================
  // 6. Covered Skybridge (flat metal roof, vertical-bar railings — V24-10/W-09) (y = -5.4m, z = -14.2m, ~106m total span)
  //    East span: x = +7.8..+35.5m | Elevator #3: (34.2, -11.2..-1.0, -15.2)
  //    West span: x = -68.5..-24.5m | East & West street stairs (z: -12.4 -> -3.2)
  // =========================================================================
  {
    const sbZ = -14.2
    const deckY = -5.4
    const spans: [number, number][] = [
      [7.8, 35.5],
      [-68.5, -24.5]
    ]

    // Real skybridge (V24-10/W-09): flat single-slope metal roof on straight steel
    // portal frames, exposed purlins, concrete parapet + vertical stainless bars.
    // No glass balustrade, no planter troughs, no bougainvillea on the bridge.
    const barRailing = (rx0: number, rx1: number, rz: number) => {
      const rLen = rx1 - rx0
      // Solid concrete parapet up to ~0.48m, bars above to handrail at 1.12m
      box(g, concreteMat, (rx0 + rx1) * 0.5, deckY + 0.24, rz, rLen, 0.48, 0.14)
      rod(g, silver, rx0, deckY + 1.12, rz, rx1, deckY + 1.12, rz, 0.038, 6)
      rod(g, silver, rx0, deckY + 0.8, rz, rx1, deckY + 0.8, rz, 0.02, 5)
      for (let bx = rx0 + 0.22; bx <= rx1 - 0.1; bx += 0.45) {
        rod(g, silver, bx, deckY + 0.46, rz, bx, deckY + 1.12, rz, 0.016, 5)
      }
    }

    for (const [x0, x1] of spans) {
      const len = x1 - x0
      const xMid = (x0 + x1) * 0.5
      const isEast = x0 > 0

      // Main skybridge structural slab (deck ~3.7m clear between parapets)
      tileBox(g, concreteMat, xMid, deckY - 0.21, sbZ, len, 0.42, 4.4, 4)
      box(g, metroBlue, xMid, deckY - 0.36, sbZ + 2.22, len, 0.14, 0.05)
      box(g, metroBlue, xMid, deckY - 0.36, sbZ - 2.22, len, 0.14, 0.05)

      // North vertical-bar railing (continuous)
      barRailing(x0, x1, sbZ - 1.85)
      // South railing split around the street staircase opening
      if (isEast) barRailing(x0, 33.0, sbZ + 1.85)
      else barRailing(-65.8, x1, sbZ + 1.85)

      // Straight steel portal frames: posts + flat cross beam (no arch)
      const frameStep = 3.85
      for (let sx = x0 + 1.1; sx <= x1 - 0.6; sx += frameStep) {
        for (const side of [-1, 1]) {
          rod(g, silver, sx, deckY + 0.05, sbZ + side * 1.95, sx, deckY + 2.78, sbZ + side * 1.95, 0.07, 6)
        }
        rod(g, silver, sx, deckY + 2.78, sbZ - 2.05, sx, deckY + 2.92, sbZ + 2.05, 0.06, 6)
      }

      // Flat single-slope metal roof sheet (falls ~0.14m across its width)
      box(g, corrugatedRoofMat, xMid, deckY + 2.95, sbZ, len + 0.3, 0.07, 4.85, 0.029, 0, 0)
      // Exposed longitudinal purlins under the sheet
      for (const pz of [-1.8, -0.9, 0, 0.9, 1.8]) {
        rod(g, darkSteel, x0, deckY + 2.86 - pz * 0.029, sbZ + pz, x1, deckY + 2.86 - pz * 0.029, sbZ + pz, 0.035, 5)
      }
      // Warm soffit LED strip under the roof centre (exteriorEmissive: true)
      box(g, darkSteel, xMid, deckY + 2.8, sbZ, len - 1.2, 0.06, 0.34)
      box(g, skybridgeSoffitMat, xMid, deckY + 2.75, sbZ, len - 1.4, 0.04, 0.22)
    }

    // Greenery belongs at the bridge feet, not on the bridge (V24-10)
    for (const [tx, tz] of [
      [10.6, -19.6],
      [33.4, -19.8],
      [-29.6, -19.6],
      [-63.8, -19.8]
    ] as [number, number][]) {
      box(g, planterBrick, tx, groundY + 0.2, tz, 1.4, 0.26, 1.4)
      box(g, earthMat, tx, groundY + 0.32, tz, 1.18, 0.06, 1.18)
      woodland.tree(tx, groundY + 0.32, tz, 5.6 + rnd() * 1.6, true)
      blockAt(tx, tz, 1.4, 1.4, groundY, groundY + 2.5)
    }

    // Skybridge Support Piers: portal bents straddling East crosswalk (x = 11.9, 32.6 at z = -17.2 & -11.2, clear of the widened NHC edges) + West piers
    for (const px of [11.9, 32.6]) {
      const pierH = deckY - 0.62 - groundY
      for (const pz of [sbZ - 3.0, sbZ + 3.0]) {
        tileBox(g, concreteMat, px, groundY + pierH * 0.5, pz, 0.78, pierH, 0.78, 4)
        blockAt(px, pz, 0.9, 0.9, groundY, groundY + 4.5)
      }
      tileBox(g, concreteMat, px, deckY - 0.56, sbZ, 1.05, 0.52, 7.2, 4)
    }
    for (const px of [-27.2, -43.0, -61.5]) {
      const pierH = deckY - 0.38 - groundY
      const pw = px === -43.0 ? 1.02 : 1.25
      tileBox(g, concreteMat, px, groundY + pierH * 0.5, sbZ, pw, pierH, 1.45, 4)
      tileBox(g, concreteMat, px, deckY - 0.55, sbZ, pw + 0.85, 0.45, 3.6, 4)
      if (px !== -43.0) blockAt(px, sbZ, pw + 0.15, 1.55, groundY, groundY + 4.5)
    }

    // Elevator #3 Glass Shaft at (34.2, -11.2..-1.0, -15.2)
    {
      const ex = 34.2
      const ez = -15.2
      const yBot = groundY
      const yTop = -1.0
      const h = yTop - yBot
      const yMid = (yBot + yTop) * 0.5
      // Corner steel mullions
      for (const sx of [-0.98, 0.98]) {
        for (const sz of [-0.98, 0.98]) {
          box(g, darkSteel, ex + sx, yMid, ez + sz, 0.14, h, 0.14)
        }
      }
      // Roof & base plinth
      slab(g, darkSteel, ex, yTop - 0.15, ez, 2.15, 0.3, 2.15, 0.04)
      slab(g, concreteMat, ex, yBot + 0.12, ez, 2.2, 0.24, 2.2, 0.03)
      // Laminated glass shaft walls
      box(g, glassRail, ex + 0.98, yMid, ez, 0.03, h - 0.4, 1.85)
      box(g, glassRail, ex, yMid, ez - 0.98, 1.85, h - 0.4, 0.03)
      box(g, glassRail, ex, yMid, ez + 0.98, 1.85, h - 0.4, 0.03)
      box(g, glassRail, ex - 0.98, yMid, ez, 0.03, h - 0.4, 1.85)
      // Elevator sliding door portals facing -X at G (-11.2) and 1F (-5.4)
      for (const py of [groundY, deckY]) {
        box(g, silver, ex - 1.0, py + 1.15, ez - 0.34, 0.05, 2.2, 0.66)
        box(g, silver, ex - 1.0, py + 1.15, ez + 0.34, 0.05, 2.2, 0.66)
        box(g, metroBlue, ex - 1.02, py + 2.38, ez, 0.08, 0.26, 2.04)
      }
      // Interior cab poised near mid-shaft
      box(g, silver, ex, -7.8, ez, 1.62, 2.25, 1.62)
      box(g, skybridgeSoffitMat, ex, -6.72, ez, 1.32, 0.04, 1.32)
      blockAt(ex, ez, 2.2, 2.2, groundY, -1.0)
    }

    // East Street Staircase (x in [33.05, 35.35], z: -12.4 -> -3.2, y: -5.4 -> -11.2)
    // West Street Staircase (x in [-68.35, -65.85], z: -12.4 -> -3.2, y: -5.4 -> -11.2)
    for (const [sxCenter, sWidth, isEast] of [
      [34.2, 2.3, true],
      [-67.1, 2.45, false]
    ] as [number, number, boolean][]) {
      const steps = 28
      const zTop = -12.4
      const zBot = -3.2
      const dz = (zBot - zTop) / steps
      const dy = (groundY - deckY) / steps
      for (let i = 0; i < steps; i++) {
        const sy = deckY + (i + 0.5) * dy
        const sz = zTop + (i + 0.5) * dz
        box(g, concreteMat, sxCenter, sy - 0.11, sz, sWidth, 0.22, dz + 0.06)
        box(g, yellowLine, sxCenter, sy + 0.006, sz + dz * 0.42, sWidth - 0.08, 0.014, 0.05)
      }
      // Diagonal stair stringer beams + upper structural canopy
      const diagLen = Math.hypot(zBot - zTop, groundY - deckY)
      const angle = Math.atan2(groundY - deckY, zBot - zTop)
      for (const side of [-1, 1]) {
        const rx = sxCenter + side * (sWidth * 0.5 - 0.04)
        box(g, darkSteel, rx, (deckY + groundY) * 0.5 - 0.28, (zTop + zBot) * 0.5, 0.14, 0.34, diagLen, -angle, 0, 0)
        // Stainless bar railing along stairs (east inner edge terminates cleanly above z=-4.5 so (32.8,-4.0) is open)
        const railEndY = isEast && side < 0 ? groundY + 0.82 : groundY + 1.05
        const railEndZ = isEast && side < 0 ? zBot - 1.3 : zBot
        rod(g, silver, rx, deckY + 1.05, zTop, rx, railEndY, railEndZ, 0.032, 6)
        rod(g, silver, rx, deckY + 0.62, zTop, rx, railEndY - 0.43, railEndZ, 0.02, 5)
        for (let bStep = 1; bStep < 14; bStep++) {
          const bt = bStep / 14
          const bz2 = zTop + (railEndZ - zTop) * bt
          const byTop = deckY + 1.05 + (railEndY - deckY - 1.05) * bt
          const byBot = deckY + (groundY - deckY) * ((bz2 - zTop) / (zBot - zTop))
          rod(g, silver, rx, byBot + 0.05, bz2, rx, byTop, bz2, 0.015, 5)
        }
      }
      // Stair roof canopy
      box(g, corrugatedRoofMat, sxCenter, (deckY + groundY) * 0.5 + 2.95, (zTop + zBot) * 0.5, sWidth + 0.4, 0.08, diagLen + 0.6, -angle, 0, 0)
      box(g, skybridgeSoffitMat, sxCenter, (deckY + groundY) * 0.5 + 2.86, (zTop + zBot) * 0.5, 0.22, 0.04, diagLen - 1.0, -angle, 0, 0)
      // Block walking underneath the low half of the stair soffit on Ground G (minY=-11.2, maxY=-8.0 leaves upper stairs free!)
      blockAt(sxCenter, -8.5, sWidth - 0.15, 7.2, groundY, groundY + 3.2)
    }
  }

  // =========================================================================
  // 6b. Station Facade (P1-8/P1-9, V24-03/W-05/W-09/W-10/V24-11)
  //     Concourse x in [-24.5, +7.8], z in [-56, +56], floor y=-5.4, ceiling
  //     y=-2.88; canopy eaves at x=+14.6/-31.4 (y~6.9) overhang the facade
  //     by ~6.8m in the model (published ~5m — canopy geometry is lane-external,
  //     noted in report). Open ground floor, glass concourse strip, concrete
  //     floor bands, blue station name sign, inclined outer columns.
  // =========================================================================
  {
    // Facade name sign stays canvas: in the clearest photo (W-09) the blue 3D
    // letters are only ~65px wide, illegible when stretched over the 13.5m
    // panel; the canvas keeps the correct text/colour (docs/photo-lane1.md).
    const facadeSign = label(1024, 128, c => {
      c.fillStyle = '#cfc8ba'
      c.fillRect(0, 0, 1024, 128)
      c.fillStyle = '#0057a8'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold 58px "DejaVu Sans", sans-serif'
      c.fillText('Ga Tân Cảng', 512, 42)
      c.font = 'bold 34px "DejaVu Sans", sans-serif'
      c.fillText('Tan Cang Station', 512, 94)
    })
    // Entrance sign: real-photo panel from V24-11 (readable "Tân Cảng Tan
    // Cang"), padded with sampled sign blue to the 5.6m panel aspect so the
    // lettering is not stretched. Canvas fallback if the photo is absent.
    const entrancePhoto = photoTexture('entrance_sign')
    const entranceSign = entrancePhoto
      ? new T.MeshStandardMaterial({
          map: entrancePhoto,
          emissiveMap: entrancePhoto,
          emissive: 0xffffff,
          emissiveIntensity: 0.55,
          roughness: 0.48,
          metalness: 0.05
        })
      : label(512, 96, c => {
          c.fillStyle = '#0057a8'
          c.fillRect(0, 0, 512, 96)
          c.fillStyle = '#ffffff'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.font = 'bold 44px "DejaVu Sans", sans-serif'
          c.fillText('Tân Cảng · Tan Cang', 256, 50)
        }, 0.55)
    entranceSign.userData = { noAtlas: true, exteriorEmissive: true, cityLamp: true }
    const cladDark = paint(0x2b3038, 0.5, 0.4)

    // Real-photo facade surfaces (V24-03, docs/photo-lane1.md): dedicated
    // materials so the shared concreteMat/glassRail stay untouched elsewhere.
    const facadeBandMat = new T.MeshStandardMaterial({
      map: surfaceMap('concrete'),
      color: 0xb8b0a4,
      roughness: 0.84,
      metalness: 0.04
    })
    facadeBandMat.userData = {
      noAtlas: true,
      finish: 'concrete',
      pbr: { set: 'concrete', scale: 3.6, albedo: 0.35, rough: 0.5, normal: 0.55 },
      photo: { set: 'facade_band', scale: [9.6, 1.7], strength: 0.88 }
    }
    const facadeGlassMat = new T.MeshStandardMaterial({
      color: 0x5d7684,
      roughness: 0.22,
      metalness: 0.45
    })
    facadeGlassMat.userData = {
      noAtlas: true,
      photo: { set: 'facade_glass', scale: [9.8, 4.6], strength: 0.92 }
    }

    for (const side of [1, -1] as const) {
      const fx = side > 0 ? 7.92 : -24.62
      // Concrete floor bands above and below the concourse glass strip
      tileBox(g, facadeBandMat, fx + side * 0.1, -2.5, 0, 0.42, 0.85, 112.4, 5)
      tileBox(g, facadeBandMat, fx + side * 0.1, -5.68, 0, 0.42, 0.55, 112.4, 5)
      // Glass concourse strip, split at the skybridge portal z in [-16, -12.4]
      for (const [gz0, gz1] of [
        [-56, -16],
        [-12.4, 56]
      ] as [number, number][]) {
        const gl = gz1 - gz0
        box(g, facadeGlassMat, fx, -4.12, (gz0 + gz1) * 0.5, 0.06, 2.3, gl)
        for (let mz = gz0 + 2; mz <= gz1 - 1; mz += 4) {
          box(g, darkSteel, fx + side * 0.05, -4.12, mz, 0.09, 2.3, 0.09)
        }
      }
      // Blue station name sign on the upper concrete band
      box(g, facadeSign, fx + side * 0.34, -2.5, 10, 13.5, 1.05, 0.06, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0)
      // Inclined outer V-column pairs carrying the canopy eaves live in
      // canopy.ts buildExteriorInclinedColumns (V24-03/W-09) — do not
      // duplicate single inclined columns here.
    }

    // East main entrance: flat canopy slab on dark-clad pillars + blue sign (V24-11)
    {
      const ex = 11.9
      const ez = 0
      slab(g, concreteMat, ex, groundY + 3.65, ez, 5.4, 0.28, 7.6, 0.05)
      slab(g, darkSteel, ex, groundY + 3.45, ez, 5.0, 0.14, 7.2, 0.03)
      for (const pz of [ez - 3.1, ez + 3.1]) {
        box(g, cladDark, ex + 2.2, groundY + 1.7, pz, 0.72, 3.4, 0.72)
        blockAt(ex + 2.2, pz, 0.85, 0.85, groundY, groundY + 3.4)
      }
      box(g, entranceSign, ex + 2.78, groundY + 3.05, ez, 5.6, 0.72, 0.06, 0, Math.PI / 2, 0)
      // Dark backing plate so the mirrored lettering on the panel's back face
      // is never visible from inside the entrance (1 extra batched mesh).
      box(g, cladDark, ex + 2.735, groundY + 3.05, ez, 5.66, 0.78, 0.03, 0, Math.PI / 2, 0)
      box(g, yellowLine, ex + 2.9, groundY + 0.03, ez, 0.14, 0.015, 7.2)
    }
  }

  // =========================================================================
  // 7. Ground G (y = -11.2m) 350-Motorbike Parking Lot (x in [-24, +9], z in [-44, +44])
  // =========================================================================
  {
    // East sidewalk apron bridging deck.ts granite slab (x = +10.5) to Nguyen Huu Canh curb (x = +14.0)
    paving(g, sidewalkMat, 11.2, groundY + 0.014, -6, 2.8, 128, 4)

    // Yellow parking stall lines in 5 zones under the station (avoiding deck.ts piers at x = -21.8 & +4.8)
    const stallGeos: T.BufferGeometry[] = []
    const motoSlots: { x: number; y: number; z: number; ry: number; color: number }[] = []
    const motoColors = [0x991b1b, 0x1e3a8a, 0xd8dde2, 0x1f2937, 0xf8fafc, 0x047857, 0x334155, 0xb45309]
    const cubeUnit = new T.BoxGeometry(1, 1, 1)

    const addParkingZone = (xMin: number, xMax: number, zMin: number, zMax: number) => {
      const cx = (xMin + xMax) * 0.5
      const cz = (zMin + zMax) * 0.5
      const cw = xMax - xMin
      const cd = zMax - zMin
      // Real under-station lot (V24-12): bare concrete slab, no separate canopies —
      // the station structure above is the roof.
      paving(g, concreteMat, cx, groundY + 0.015, cz, cw + 0.4, cd + 0.6, 5)
      // Row markings & parked motorbikes
      for (let rz = zMin + 1.4; rz <= zMax - 1.4; rz += 4.2) {
        stallGeos.push(xformGeo(cubeUnit, cx, groundY + 0.024, rz - 1.1, cw, 0.012, 0.08))
        stallGeos.push(xformGeo(cubeUnit, cx, groundY + 0.024, rz + 1.1, cw, 0.012, 0.08))
        for (let mx = xMin + 0.65; mx <= xMax - 0.65; mx += 0.92) {
          stallGeos.push(xformGeo(cubeUnit, mx - 0.46, groundY + 0.024, rz, 0.06, 0.012, 2.2))
          // Skip deck.ts station pier footprints along x = -21.8 & x = +4.8 at z = 0, +-16, +-32, +-48
          const nearPier =
            (Math.abs(mx + 21.8) < 1.55 || Math.abs(mx - 4.8) < 1.55) &&
            (Math.abs(rz) < 2.2 || Math.abs(Math.abs(rz) - 16) < 2.2 || Math.abs(Math.abs(rz) - 32) < 2.2)
          if (nearPier) continue
          if (rnd() < 0.46 && motoSlots.length < 80) {
            motoSlots.push({
              x: mx + (rnd() - 0.5) * 0.08,
              y: groundY + 0.018,
              z: rz + (rnd() - 0.5) * 0.14,
              ry: (mx < -12 ? 0.12 : -0.12) + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.18,
              color: motoColors[Math.floor(rnd() * motoColors.length)]
            })
          }
        }
      }
      blockAt(cx, cz, cw, cd, groundY, groundY + 2.0)
    }

    addParkingZone(-23.0, -12.6, -42.5, -20.0)
    addParkingZone(-23.0, -12.6, -9.0, 9.0)
    addParkingZone(-23.0, -12.6, 12.0, 41.5)
    addParkingZone(-1.2, 7.6, -42.5, -20.0)
    addParkingZone(-1.2, 7.6, 12.0, 41.5)

    const mergedStalls = mergeGeometries(stallGeos, false)
    for (const sg of stallGeos) sg.dispose()
    cubeUnit.dispose()
    // Stall bay lines are painted yellow in the real lot (V24-12)
    if (mergedStalls) g.add(new T.Mesh(mergedStalls, yellowLine))

    buildInstancedMotorbikes(g, motoSlots, silver, darkSteel)

    // Security Kiosk & Striped Entrance Barrier (clearly north of z = -17.5..-10.5 pedestrian crosswalk path!)
    {
      const kx = 6.6
      const kz = 6.8
      box(g, metroBlue, kx, groundY + 1.25, kz, 2.2, 2.4, 2.4)
      box(g, paint(0xf8fafc, 0.45, 0.1), kx, groundY + 1.85, kz, 2.26, 0.9, 2.46)
      box(g, glassRail, kx + 1.14, groundY + 1.65, kz, 0.04, 0.8, 1.8)
      box(g, glassRail, kx, groundY + 1.65, kz + 1.24, 1.6, 0.8, 0.04)
      slab(g, silver, kx, groundY + 2.55, kz, 2.6, 0.16, 2.8, 0.04)
      const boothSign = label(256, 64, c => {
        c.fillStyle = '#0077c8'
        c.fillRect(0, 0, 256, 64)
        c.fillStyle = '#facc15'
        c.font = 'bold 20px "DejaVu Sans", sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('GIỮ XE MÁY · 350 CHỖ', 128, 32)
      })
      box(g, boothSign, kx + 1.16, groundY + 2.32, kz, 0.03, 0.42, 2.1, 0, Math.PI / 2, 0)
      blockAt(kx, kz, 2.4, 2.6, groundY, groundY + 2.6)

      // Striped parking boom gate at East driveway entrance (z = +10.8)
      const bx = 8.4
      const bz = 10.8
      box(g, yellowLine, bx, groundY + 0.55, bz, 0.42, 1.1, 0.42)
      const redBar = paint(0xdc2626, 0.38, 0.12)
      for (let s = 0; s < 6; s++) {
        box(g, s % 2 === 0 ? redBar : laneWhite, bx - 0.5 - s * 0.42, groundY + 0.96, bz, 0.42, 0.08, 0.06)
      }
      blockAt(7.1, bz, 3.0, 0.5, groundY, groundY + 1.2)
    }
  }

  // =========================================================================
  // 8. East Sidewalk Commerce Plaza (x in [+29.5, +44.5], z in [-68, +42], y = -11.2)
  //    Saigon Sidewalk Commerce along x = +32..+42m, z = -34..+22m + West Sidewalk
  // =========================================================================
  {
    paving(g, sidewalkMat, 40.3, groundY + 0.06, -12, 12.6, 136, 4.5)
    // West Dien Bien Phu Sidewalk (x in [-71.6, -63.5], z in [-85, +66];
    // narrowed by the Lane A frontage road x[-63.5,-59])
    paving(g, sidewalkMat, -67.55, groundY + 0.06, -10, 8.1, 152, 4.5)

    // Drain grates along East & West curbs
    for (let dz = -64; dz <= 44; dz += 14) {
      if (Math.abs(dz + 14.2) < 4) continue
      box(g, drainIron, 33.7, groundY + 0.065, dz, 0.42, 0.04, 0.72)
      box(g, drainIron, -59.3, groundY + 0.065, dz, 0.42, 0.04, 0.72)
    }

    // Brick-rimmed shade trees along East & West sidewalks (strictly clear of stairs, crosswalk, stalls, & (32.8, -4.0))
    for (const [tx, tz] of [
      [35.2, -44],
      [43.5, -56],
      [43.5, 16],
      [43.5, 36],
      [-66.5, -52],
      [-66.5, -30],
      [-66.5, 10],
      [-66.5, 34]
    ]) {
      box(g, planterBrick, tx, groundY + 0.2, tz, 1.4, 0.26, 1.4)
      box(g, earthMat, tx, groundY + 0.32, tz, 1.18, 0.06, 1.18)
      woodland.tree(tx, groundY + 0.32, tz, 5.8 + rnd() * 2.0, true)
      blockAt(tx, tz, 1.4, 1.4, groundY, groundY + 2.5)
    }

    // Vinhomes Central Park entrance marker on the east Nguyen Huu Canh sidewalk
    // (district gateway sign facing the road, south of the commerce stalls)
    {
      const gateSign = label(1024, 128, c => {
        c.fillStyle = '#0e3c68'
        c.fillRect(0, 0, 1024, 128)
        c.fillStyle = '#f8fafc'
        c.font = 'bold 58px "DejaVu Sans", sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('VINHOMES CENTRAL PARK', 512, 66)
      })
      for (const pz of [-69.5, -58.5]) {
        rod(g, silver, 34, groundY, pz, 34, groundY + 3.1, pz, 0.09, 7)
      }
      box(g, darkSteel, 34, groundY + 2.55, -64, 0.18, 1.35, 12.4)
      box(g, gateSign, 33.89, groundY + 2.55, -64, 12.0, 1.2, 0.03, 0, -Math.PI / 2, 0)
      blockAt(34, -64, 0.7, 12.4, groundY, groundY + 3.2)
    }

    // Saigon Sidewalk Commerce: Banh mi Sai Gon cart, Nuoc mia cart, Ca phe sua da cart, parasols, tables, stools & warm string bulbs!
    const breadMat = paint(0xd97706, 0.72, 0.02)
    const redPlastic = paint(0xdc2626, 0.42, 0.05)
    const bluePlastic = paint(0x0284c7, 0.42, 0.05)
    const caneGreen = paint(0x65a30d, 0.58, 0.04)

    const banhMiSign = label(256, 64, c => {
      c.fillStyle = '#b91c1c'
      c.fillRect(0, 0, 256, 64)
      c.strokeStyle = '#fde047'
      c.lineWidth = 4
      c.strokeRect(4, 4, 248, 56)
      c.fillStyle = '#fef08a'
      c.font = 'bold 26px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('BÁNH MÌ SÀI GÒN', 128, 33)
    }, 0.85)
    banhMiSign.userData.exteriorEmissive = true
    banhMiSign.userData.cityLamp = true

    const nuocMiaSign = label(256, 64, c => {
      c.fillStyle = '#15803d'
      c.fillRect(0, 0, 256, 64)
      c.fillStyle = '#fef08a'
      c.font = 'bold 24px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('NƯỚC MÍA SIÊU SẠCH', 128, 33)
    }, 0.65)
    nuocMiaSign.userData.exteriorEmissive = true
    nuocMiaSign.userData.cityLamp = true

    const capheSign = label(256, 64, c => {
      c.fillStyle = '#451a03'
      c.fillRect(0, 0, 256, 64)
      c.fillStyle = '#fde68a'
      c.font = 'bold 24px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('CÀ PHÊ SỮA ĐÁ', 128, 33)
    }, 0.75)
    capheSign.userData.exteriorEmissive = true
    capheSign.userData.cityLamp = true

    const buildCartBase = (cx: number, cz: number, bodyCol: T.Material, signMat: T.Material) => {
      box(g, bodyCol, cx, groundY + 0.54, cz, 0.88, 0.86, 1.65)
      box(g, silver, cx, groundY + 1.0, cz, 0.92, 0.06, 1.7)
      // Glass upper cabinet
      box(g, glassRail, cx, groundY + 1.42, cz, 0.78, 0.78, 1.48)
      for (const sy of [groundY + 1.03, groundY + 1.82]) {
        box(g, silver, cx, sy, cz, 0.82, 0.04, 1.54)
      }
      // Corner frame uprights up to marquee header
      for (const sz of [-0.74, 0.74]) {
        for (const sx of [-0.39, 0.39]) {
          rod(g, silver, cx + sx, groundY + 1.0, cz + sz, cx + sx, groundY + 2.25, cz + sz, 0.022, 5)
        }
        rod(g, darkSteel, cx - 0.36, groundY + 0.18, cz + sz, cx - 0.3, groundY + 0.18, cz + sz, 0.16, 10)
        rod(g, darkSteel, cx + 0.3, groundY + 0.18, cz + sz, cx + 0.36, groundY + 0.18, cz + sz, 0.16, 10)
      }
      box(g, darkSteel, cx, groundY + 2.15, cz, 0.96, 0.38, 1.74)
      box(g, signMat, cx - 0.49, groundY + 2.15, cz, 0.02, 0.34, 1.64, 0, -Math.PI / 2, 0)
      blockAt(cx, cz, 1.1, 1.9, groundY, groundY + 2.4)
    }

    // 1. Banh Mi Sai Gon Cart (x = 38.4, z = -22.8)
    buildCartBase(38.4, -22.8, paint(0xb91c1c, 0.45, 0.15), banhMiSign)
    for (let b = -2; b <= 2; b++) {
      rod(g, breadMat, 38.35, groundY + 1.24, -22.8 + b * 0.24 - 0.08, 38.45, groundY + 1.24, -22.8 + b * 0.24 + 0.08, 0.065, 6)
    }

    // 2. Nuoc Mia Sugarcane Press Cart (x = 38.2, z = +6.5)
    buildCartBase(38.2, 6.5, greenVane, nuocMiaSign)
    rod(g, silver, 38.2, groundY + 1.25, 6.2, 38.2, groundY + 1.25, 6.8, 0.11, 8)
    // Bundle of green sugarcane stalks beside cart
    for (let s = 0; s < 5; s++) {
      rod(g, caneGreen, 38.3, groundY + 0.1, 7.6 + s * 0.06, 38.55, groundY + 1.65, 7.5 + s * 0.05, 0.026, 6)
    }

    // 3. Ca Phe Sua Da Cart (x = 38.4, z = +15.8)
    buildCartBase(38.4, 15.8, paint(0x78350f, 0.5, 0.15), capheSign)
    for (const cz of [15.4, 15.8, 16.2]) {
      rod(g, silver, 38.3, groundY + 1.04, cz, 38.3, groundY + 1.24, cz, 0.05, 8)
    }
    box(g, redPlastic, 38.3, groundY + 0.28, 17.0, 0.55, 0.46, 0.72)

    // Parasols, Low Plastic Tables & Tiny Plastic Stools (Ghe coc) along x = 35.4..42.0, z in [-33, -20] & [+2, +21]
    for (const [tx, tz, colMat, hasParasol] of [
      [35.6, -29.5, bluePlastic, true],
      [41.4, -26.5, redPlastic, false],
      [35.8, -22.0, bluePlastic, true],
      [41.4, -20.5, redPlastic, false],
      [35.4, 3.6, redPlastic, true],
      [41.4, 9.5, bluePlastic, false],
      [41.4, 13.8, bluePlastic, true],
      [41.4, 19.2, redPlastic, true]
    ] as [number, number, T.Material, boolean][]) {
      // Low stainless/plastic table
      box(g, silver, tx, groundY + 0.54, tz, 0.72, 0.04, 0.72)
      for (const lx of [-0.28, 0.28]) {
        for (const lz of [-0.28, 0.28]) {
          rod(g, silver, tx + lx, groundY + 0.06, tz + lz, tx + lx, groundY + 0.54, tz + lz, 0.018, 5)
        }
      }
      // 4 molded Saigon plastic stools (ghe nhua) with beveled seat & flared legs
      for (const [sx, sz] of [
        [-0.55, 0],
        [0.55, 0],
        [0, -0.55],
        [0, 0.55]
      ]) {
        const stx = tx + sx
        const stz = tz + sz
        slab(g, colMat, stx, groundY + 0.4, stz, 0.3, 0.055, 0.3, 0.015)
        for (const [lx, lz] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ]) {
          rod(g, colMat, stx + lx * 0.105, groundY + 0.38, stz + lz * 0.105, stx + lx * 0.145, groundY + 0.06, stz + lz * 0.145, 0.019, 5)
        }
      }
      if (hasParasol) {
        rod(g, silver, tx, groundY + 0.06, tz, tx, groundY + 2.48, tz, 0.025, 6)
        const canopy = new T.Mesh(new T.ConeGeometry(1.35, 0.45, 8), colMat)
        canopy.position.set(tx, groundY + 2.42, tz)
        canopy.castShadow = true
        g.add(canopy)
      }
      blockAt(tx, tz, 1.45, 1.45, groundY, groundY + 2.2)
    }

    // Warm festoon string bulbs (exteriorEmissive: true) strung above the sidewalk stalls
    for (const [zA, zB] of [
      [-33.5, -19.0],
      [1.5, 21.5]
    ]) {
      const xWest = zA > 0 ? 43.2 : 34.8 // north span clears the flyover deck
      for (const xPole of [xWest, 41.8]) {
        rod(g, darkSteel, xPole, groundY + 0.06, zA, xPole, groundY + 3.15, zA, 0.045, 6)
        rod(g, darkSteel, xPole, groundY + 0.06, zB, xPole, groundY + 3.15, zB, 0.045, 6)
      }
      const bulbRows: [T.Vector3, T.Vector3][] = [
        [new T.Vector3(xWest, groundY + 3.1, zA), new T.Vector3(41.8, groundY + 3.1, zB)],
        [new T.Vector3(41.8, groundY + 3.1, zA), new T.Vector3(xWest, groundY + 3.1, zB)],
        [new T.Vector3(38.4, groundY + 3.1, zA), new T.Vector3(38.4, groundY + 3.1, zB)]
      ]
      for (const [p0, p1] of bulbRows) {
        const pts: T.Vector3[] = []
        for (let i = 0; i <= 8; i++) {
          const t = i / 8
          const p = p0.clone().lerp(p1, t)
          p.y -= 0.36 * 4 * t * (1 - t)
          pts.push(p)
          if (i > 0 && i < 8) {
            const bulb = new T.Mesh(new T.SphereGeometry(0.055, 6, 5), stallBulbMat)
            bulb.position.set(p.x, p.y - 0.08, p.z)
            g.add(bulb)
          }
        }
        tube(g, darkSteel, pts, 0.012, 10, 4)
      }
    }
  }

  // =========================================================================
  // 9. Register All NavZones (Skybridges, Street Stairs, Ground G Plaza, East Crosswalk, Sidewalk Plazas)
  // =========================================================================
  addNavZone({
    id: 'skybridge_east',
    labelVi: 'Cầu bộ hành Đông',
    labelEn: 'East Skybridge',
    minX: 7.4,
    maxX: 35.5,
    minZ: -16.0,
    maxZ: -12.4,
    y0: -5.4,
    y1: -5.4
  })

  addNavZone({
    id: 'skybridge_west',
    labelVi: 'Cầu bộ hành Tây',
    labelEn: 'West Skybridge',
    minX: -68.5,
    maxX: -24.1,
    minZ: -16.0,
    maxZ: -12.4,
    y0: -5.4,
    y1: -5.4
  })

  addNavZone({
    id: 'stair_east',
    labelVi: 'Cầu thang Đông',
    labelEn: 'East Street Stairs',
    minX: 32.8,
    maxX: 35.4,
    minZ: -12.5,
    maxZ: -3.2,
    y0: -5.4,
    y1: -11.2,
    slopeAxis: 'z'
  })

  addNavZone({
    id: 'stair_west',
    labelVi: 'Cầu thang Tây',
    labelEn: 'West Street Stairs',
    minX: -68.4,
    maxX: -65.8,
    minZ: -12.5,
    maxZ: -3.2,
    y0: -5.4,
    y1: -11.2,
    slopeAxis: 'z'
  })

  addNavZone({
    id: 'plaza_ground_apron',
    labelVi: 'Lối đi bộ & Quảng trường Tầng G',
    labelEn: 'Ground G East Station Apron',
    minX: 9.8,
    maxX: 12.6,
    minZ: -66.0,
    maxZ: 66.0,
    y0: -11.2,
    y1: -11.2
  })

  addNavZone({
    id: 'crosswalk_east',
    labelVi: 'Vạch qua đường Nguyễn Hữu Cảnh',
    labelEn: 'Nguyen Huu Canh Crosswalk',
    minX: 9.0,
    maxX: 33.6,
    minZ: -16.5,
    maxZ: -11.8,
    y0: -11.2,
    y1: -11.2
  })

  addNavZone({
    id: 'sidewalk_east',
    labelVi: 'Phố ẩm thực vỉa hè Tầng G',
    labelEn: 'East Sidewalk Commerce Plaza',
    minX: 33.4,
    maxX: 44.8,
    minZ: -68.0,
    maxZ: 42.0,
    y0: -11.2,
    y1: -11.2,
    holes: [{ minX: 33.1, maxX: 35.5, minZ: -16.4, maxZ: -3.6 }]
  })

  addNavZone({
    id: 'sidewalk_west',
    labelVi: 'Vỉa hè Điện Biên Phủ',
    labelEn: 'Dien Bien Phu West Sidewalk',
    minX: -70.6,
    maxX: -63.7,
    minZ: -68.0,
    maxZ: 56.0,
    y0: -11.2,
    y1: -11.2,
    holes: [{ minX: -68.4, maxX: -65.8, minZ: -12.4, maxZ: -3.6 }]
  })

  addNavZone({
    id: 'park_saigon_bridge',
    labelVi: 'Công viên Dạ Cầu Sài Gòn',
    labelEn: 'Cau Sai Gon Riverside Park',
    minX: -27.0,
    maxX: 14.0,
    minZ: 64.5,
    maxZ: 112.0,
    y0: -11.2,
    y1: -11.2
  })

  addNavZone({
    id: 'park_east',
    labelVi: 'Công viên Bờ Sông Tân Cảng',
    labelEn: 'Tan Cang Riverside Park',
    minX: 43.0,
    maxX: 56.0,
    minZ: 41.5,
    maxZ: 96.5,
    y0: -11.2,
    y1: -11.2
  })
}
