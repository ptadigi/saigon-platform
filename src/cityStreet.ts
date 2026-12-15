import * as T from 'three'
import type { createTropicalWoodland } from './foliage'
import { box, label, paint, rod, slab, tube } from './parts'
import { surfaceMap } from './textures'

export const groundY = -7.8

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
    // HCMC Metro feeder green bus with panoramic windscreen, side mirrors, AC roof pod & LED route header
    slab(g, bodyMat, 0, 1.5, 0, 2.42, 2.52, 9.6, 0.14)
    box(g, paint(0xf8fafc, 0.4, 0.1), 0, 0.74, 0, 2.45, 0.16, 9.62)
    box(g, darkGlass, 0, 1.92, 4.79, 2.26, 1.05, 0.06)
    box(g, headLamp, 0, 2.52, 4.81, 1.12, 0.18, 0.03)
    box(g, grillMat, 0, 0.56, 4.82, 1.45, 0.28, 0.04)
    box(g, paint(0xe2e8f0, 0.4, 0.15), 0, 1.85, -4.82, 1.85, 0.72, 0.04)
    // Rooftop HVAC unit + white roof crown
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
    // Urban corrugated box delivery truck with wind deflector, bumper & wheel hubs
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
    // Saigon commuter motorbike with front fork, handlebars, headlight fairing & jacketed rider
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
    // Detailed sedan or Saigon taxi (Xanh SM cyan / Vinasun white) with cabin roof beacon, grille & wheel rims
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
    carHead,
    carTail,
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
  const medianSoil = paint(0x35582c, 0.9, 0.02)

  // 1. Base Delta Earth & Urban Block Concrete Apron
  box(g, earthMat, -20, groundY - 0.55, 0, 1500, 0.4, 1500)
  paving(g, concreteMat, -20, groundY - 0.14, -20, 460, 740, 12)

  // 2. Continuing 4-Track Metro Line 1 Viaduct (z = +-57 .. +-250m) anchored cleanly to groundY = -7.8m
  const ballastMat = new T.MeshStandardMaterial({
    map: surfaceMap('ballast'),
    color: 0x9aa0a4,
    roughness: 0.9,
    metalness: 0.05
  })
  ballastMat.userData = { noAtlas: true, finish: 'ballast' }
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

  for (const [zStart, zEnd] of [
    [-250, -57],
    [57, 250]
  ] as [number, number][]) {
    const len = zEnd - zStart
    const zMid = (zStart + zEnd) / 2
    tileBox(g, concreteMat, -6.2, -1.24, zMid, 33.4, 0.62, len, 8)
    tileBox(g, concreteMat, 0, -1.85, zMid, 6.2, 0.9, len, 8)
    tileBox(g, concreteMat, -16.8, -1.85, zMid, 5.8, 0.9, len, 8)

    const paraZStart = zStart < 0 ? zStart : 58
    const paraZEnd = zStart < 0 ? -58 : zEnd
    const paraLen = paraZEnd - paraZStart
    const paraMid = (paraZStart + paraZEnd) / 2
    for (const px of [9.2, -26.1]) {
      tileBox(g, concreteMat, px, -0.52, paraMid, 0.34, 1.36, paraLen, 4)
      box(g, metroBlue, px - Math.sign(px) * 0.18, 0.02, paraMid, 0.04, 0.13, paraLen)
      rod(g, silver, px, 0.42, paraZStart, px, 0.42, paraZEnd, 0.022, 6)
      const p0 = zStart < 0 ? -130 : 60
      const p1 = zStart < 0 ? -60 : 130
      for (let pzRail = p0; pzRail <= p1; pzRail += 8) {
        rod(g, silver, px, 0.16, pzRail, px, 0.42, pzRail, 0.018, 6)
      }
    }
    for (const tx of [6.45, -6.45, -10.45, -23.25]) {
      tileBox(g, ballastMat, tx, -0.82, zMid, 3.6, 0.42, len, 4)
      for (const rx of [-0.718, 0.718]) {
        box(g, railWebMat, tx + rx, -0.485, zMid, 0.026, 0.09, len)
        box(g, railSteel, tx + rx, -0.424, zMid, 0.07, 0.032, len)
      }
      const sz0 = zStart < 0 ? -135 : 57.12
      const sz1 = zStart < 0 ? -57.12 : 135
      for (let sz = sz0; sz <= sz1; sz += 0.76) {
        box(g, concreteMat, tx, -0.59, sz, 2.25, 0.09, 0.24)
      }
      rod(g, darkSteel, tx, 4.42, zStart, tx, 4.42, zEnd, 0.012, 5)
      rod(g, darkSteel, tx, 4.88, zStart, tx, 4.88, zEnd, 0.01, 5)
    }

    const step = 24
    const firstZ = zStart < 0 ? zEnd - 12 : zStart + 12
    const dir = zStart < 0 ? -1 : 1
    for (let pz = firstZ; Math.abs(pz) <= 235; pz += dir * step) {
      for (const px of [0, -16.8]) {
        tileBox(g, concreteMat, px, -2.5, pz, 5.6, 1.25, 1.7, 6)
        tileBox(g, concreteMat, px, groundY + 2.65, pz, 2.7, 5.3, 1.45, 6)
        rod(g, paint(0x7c848c, 0.6, 0.2), px + 1.42, groundY + 0.1, pz, px + 1.42, -1.6, pz, 0.075, 6)
        box(g, darkSteel, px + 1.42, -3.8, pz, 0.2, 0.06, 0.2)
      }
      if (Math.abs(pz) < 120) {
        box(g, chainageMat, 9.42, -0.52, pz, 0.02, 0.34, 0.56, 0, Math.PI / 2, 0)
      }
      for (const mx of [9.0, -3.9, -13.0, -25.8]) {
        rod(g, silver, mx, -0.6, pz, mx, 5.25, pz, 0.095, 6)
      }
      rod(g, silver, -25.8, 5.2, pz, 9.0, 5.2, pz, 0.1, 6)
    }
  }

  // 3. Ga Tan Cang Under-Deck Concourse (Tang trung chuyen) between soffit (-1.55m) and boulevard headway (-4.65m)
  {
    const cy = -3.55
    const ch = 2.2
    tileBox(g, concreteMat, -8.4, cy, 0, 24.4, ch, 84, 6)
    box(g, darkSteel, -8.4, cy, 0, 24.6, 0.28, 84.4)
    box(g, paint(0x1f2d38, 0.18, 0.55), -8.4, cy + 0.12, 0, 24.65, 1.05, 80)
    for (const s of [-1, 1]) {
      const lx = -8.4 + s * 12.34
      for (let z = -36; z <= 36; z += 12) {
        box(g, lampGlow, lx, cy + 0.16, z, 0.04, 0.58, 7.2)
        box(g, silver, lx, -1.9, z, 0.26, 1.25, 0.26)
      }
    }
  }

  // 4. Upgraded Covered Metro Line 1 Pedestrian Skybridge branching East (z = -14, landing plaza x = 30.6)
  {
    const sbZ = -14
    const deckY = -3.15
    tileBox(g, concreteMat, 16.6, deckY, sbZ, 26.0, 0.42, 4.4, 5)
    box(g, glassRail, 16.6, deckY + 0.72, sbZ + 2.14, 26.0, 1.02, 0.04)
    box(g, glassRail, 16.6, deckY + 0.72, sbZ - 2.14, 26.0, 1.02, 0.04)
    rod(g, silver, 3.6, deckY + 1.24, sbZ + 2.14, 29.6, deckY + 1.24, sbZ + 2.14, 0.035, 6)
    rod(g, silver, 3.6, deckY + 1.24, sbZ - 2.14, 29.6, deckY + 1.24, sbZ - 2.14, 0.035, 6)
    for (let sx = 5.4; sx <= 29.0; sx += 3.9) {
      tube(
        g,
        silver,
        [
          new T.Vector3(sx, deckY + 1.24, sbZ - 2.14),
          new T.Vector3(sx, deckY + 2.55, sbZ - 1.5),
          new T.Vector3(sx, deckY + 2.86, sbZ),
          new T.Vector3(sx, deckY + 2.55, sbZ + 1.5),
          new T.Vector3(sx, deckY + 1.24, sbZ + 2.14)
        ],
        0.065,
        10,
        6
      )
    }
    box(g, paint(0xeef2f5, 0.48, 0.22), 16.6, deckY + 2.9, sbZ, 26.0, 0.1, 4.5)
    box(g, lampGlow, 16.6, deckY + 2.74, sbZ, 24.4, 0.05, 0.24)
    // Skybridge sidewalk support pier & East Entrance Pavilion with stepped stairs down to groundY
    tileBox(g, concreteMat, 22.6, (deckY + groundY) * 0.5, sbZ, 1.5, deckY - groundY, 2.2, 4)
    tileBox(g, concreteMat, 30.6, (deckY + 3.0 + groundY) * 0.5, sbZ, 4.4, deckY + 3.0 - groundY, 6.4, 4)
    box(g, metroBlue, 28.38, deckY + 1.85, sbZ, 0.14, 0.55, 6.2)
    box(g, paint(0xf8fafc, 0.4, 0.1, 0.4), 28.3, deckY + 1.85, sbZ, 0.04, 0.36, 4.4)
    for (let st = 0; st < 12; st++) {
      const fy = groundY + 0.35 + st * 0.36
      const fz = sbZ + 2.9 - st * 0.44
      box(g, concreteMat, 28.2, fy, fz, 2.2, 0.24, 0.46)
    }
  }

  // 5. Vo Nguyen Giap / Dien Bien Phu 10-Lane Boulevard, z=-24 & z=+44 Cross-Streets, Full Markings & Crosswalks
  const crossZs = [-24, 44]
  const nsCarriageways: [number, number][] = [
    [-32.6, 11.2],
    [-8.4, 11.6],
    [15.6, 11.2]
  ]
  const nsSpans: [number, number][] = [
    [-215, -30.5],
    [-17.5, 37.5],
    [50.5, 120]
  ]
  for (const [rx, rw] of nsCarriageways) {
    paving(g, asphaltMat, rx, groundY + 0.02, -47.5, rw, 335, 7)
    for (const [z0, z1] of nsSpans) {
      const spanLen = z1 - z0
      const zMid = (z0 + z1) * 0.5
      // Continuous white outer curb line + yellow inner median edge line + 2 dashed lane dividers (3 lanes)
      box(g, laneWhite, rx + rw * 0.5 - 0.32, groundY + 0.032, zMid, 0.12, 0.015, spanLen)
      box(g, yellowLine, rx - rw * 0.5 + 0.32, groundY + 0.032, zMid, 0.12, 0.015, spanLen)
      for (const laneOff of [-rw * 0.17, rw * 0.17]) {
        for (let z = z0 + 4; z <= z1 - 4; z += 9) {
          box(g, laneWhite, rx + laneOff, groundY + 0.032, z, 0.12, 0.015, 3.8)
        }
      }
    }
    // Thick white stop bars & 9-stripe Zebra Crosswalks framing z = -24 and z = +44 intersections
    for (const cz of crossZs) {
      for (const dir of [-1, 1]) {
        const stopZ = cz + dir * 9.8
        const walkZ = cz + dir * 7.6
        box(g, laneWhite, rx, groundY + 0.034, stopZ, rw - 1.1, 0.016, 0.42)
        const stripes = Math.floor((rw - 1.2) / 1.1)
        for (let si = 0; si < stripes; si++) {
          const sx = rx - (stripes - 1) * 0.55 + si * 1.1
          box(g, laneWhite, sx, groundY + 0.034, walkZ, 0.48, 0.016, 2.8)
        }
        // White forward pavement directional arrow before stop bar
        const arrZ = stopZ + dir * 5.2
        box(g, laneWhite, rx, groundY + 0.034, arrZ, 0.16, 0.014, 2.1)
        box(g, laneWhite, rx, groundY + 0.034, arrZ - dir * 1.15, 0.46, 0.014, 0.55)
      }
    }
  }
  // Under-viaduct concrete aprons & raised shoulder curbs (x = 9.5 & x = -26.5) framing outer express lanes
  for (const [z0, z1] of nsSpans) {
    const spanLen = z1 - z0
    const zMid = (z0 + z1) * 0.5
    paving(g, sidewalkMat, 5.4, groundY + 0.03, zMid, 7.6, spanLen, 4)
    paving(g, sidewalkMat, -22.3, groundY + 0.03, zMid, 7.6, spanLen, 4)
    box(g, curbMat, 9.5, groundY + 0.14, zMid, 0.6, 0.28, spanLen)
    box(g, curbMat, -26.5, groundY + 0.14, zMid, 0.6, 0.28, spanLen)
  }

  // East-West Cross-Streets at z = -24 and z = +44 (x = -130..+130) + Crosswalk Stripes & Centerlines
  for (const cz of crossZs) {
    paving(g, asphaltMat, -20, groundY + 0.025, cz, 260, 11.4, 7)
    for (const ewSide of [-1, 1]) {
      const ewX = ewSide > 0 ? 79 : -96
      paving(g, sidewalkMat, ewX, groundY + 0.12, cz - 7.3, 108, 3.2, 5)
      paving(g, sidewalkMat, ewX, groundY + 0.12, cz + 7.3, 108, 3.2, 5)
      box(g, curbMat, ewX, groundY + 0.14, cz - 5.7, 108, 0.28, 0.34)
      box(g, curbMat, ewX, groundY + 0.14, cz + 5.7, 108, 0.28, 0.34)
    }
    for (let x = -135; x <= 105; x += 8.5) {
      if ((x > -40 && x < -25.5) || (x > -15.5 && x < -1.5) || (x > 9.0 && x < 22.5)) continue
      box(g, yellowLine, x, groundY + 0.035, cz, 3.6, 0.015, 0.14)
    }
    for (const mouthX of [-39.6, 22.6]) {
      box(g, laneWhite, mouthX + (mouthX > 0 ? 2.4 : -2.4), groundY + 0.036, cz, 0.4, 0.016, 9.8)
      for (let zi = -3.8; zi <= 3.8; zi += 1.25) {
        box(g, laneWhite, mouthX, groundY + 0.036, cz + zi, 2.6, 0.016, 0.48)
      }
    }
    for (const midX of [-58, 48]) {
      box(g, laneWhite, midX - 2.6, groundY + 0.036, cz - 2.7, 0.36, 0.016, 4.8)
      box(g, laneWhite, midX + 2.6, groundY + 0.036, cz + 2.7, 0.36, 0.016, 4.8)
      for (let zi = -3.8; zi <= 3.8; zi += 1.25) {
        box(g, laneWhite, midX, groundY + 0.036, cz + zi, 2.8, 0.016, 0.5)
      }
    }
  }

  // 6. 3D Concrete Jersey Median Barriers, Landscaped Medians & Tiled Curb Sidewalks + Grates + Tree Planters
  const barrierSpans: [number, number][] = [
    [-195, -31.8],
    [-16.2, 36.2],
    [51.8, 114]
  ]
  for (const mx of [0, -16.8]) {
    for (const [z0, z1] of barrierSpans) {
      const len = z1 - z0
      const zMid = (z0 + z1) * 0.5
      box(g, curbMat, mx, groundY + 0.15, zMid, 3.3, 0.3, len)
      box(g, medianSoil, mx, groundY + 0.32, zMid, 2.0, 0.1, len - 2)
      for (const ms of [-1.45, 1.45]) {
        box(g, bridgeConcrete, mx + ms, groundY + 0.38, zMid, 0.42, 0.24, len)
        box(g, curbMat, mx + ms, groundY + 0.65, zMid, 0.22, 0.34, len)
      }
      // Anti-glare green paddles along near median top
      if (len > 40) {
        for (let vz = Math.max(z0 + 4, -72); vz <= Math.min(z1 - 4, 88); vz += 5.5) {
          box(g, greenVane, mx + 1.45, groundY + 0.96, vz, 0.06, 0.34, 0.24)
        }
      }
    }
  }

  for (const [sx, sw, cxEdge] of [
    [23.6, 4.8, 21.2],
    [-40.6, 4.8, -38.2]
  ] as [number, number, number][]) {
    for (const [z0, z1] of [
      [-185, -30.0],
      [-18.0, 38.0],
      [50.0, 116]
    ]) {
      const len = z1 - z0
      const zMid = (z0 + z1) * 0.5
      paving(g, sidewalkMat, sx, groundY + 0.12, zMid, sw, len, 4.5)
      box(g, curbMat, cxEdge, groundY + 0.14, zMid, 0.42, 0.28, len)
      for (let dz = Math.max(z0 + 6, -96); dz <= Math.min(z1 - 6, 96); dz += 16) {
        box(g, drainIron, cxEdge + (sx > 0 ? 0.35 : -0.35), groundY + 0.14, dz, 0.42, 0.04, 0.72)
      }
    }
    // Stainless corner pedestrian safety bollards at crosswalks
    for (const cz of crossZs) {
      for (const dir of [-1, 1]) {
        for (let bi = 0; bi < 3; bi++) {
          const bx = cxEdge + (sx > 0 ? 0.45 + bi * 1.15 : -0.45 - bi * 1.15)
          const bz = cz + dir * 6.3
          rod(g, silver, bx, groundY + 0.14, bz, bx, groundY + 0.94, bz, 0.055, 6)
          rod(g, yellowLine, bx, groundY + 0.78, bz, bx, groundY + 0.9, bz, 0.058, 6)
        }
      }
    }
  }

  // 7. Traffic Signal Gantries (z = -24, z = +44), Bus Shelter, Cultural Quarter Archway & Highway Gantries
  const signalRed = paint(0xef4444, 0.2, 0.1, 2.2)
  const signalGreen = paint(0x22c55e, 0.2, 0.1, 2.2)
  signalRed.userData.cityLamp = true
  signalGreen.userData.cityLamp = true

  for (const cz of crossZs) {
    for (const [poleX, armEndX, sigZ, goGreen] of [
      [21.3, 14.6, cz + 6.4, cz > 0],
      [-38.4, -31.8, cz - 6.4, cz < 0]
    ] as [number, number, number, boolean][]) {
      rod(g, silver, poleX, groundY, sigZ, poleX, groundY + 6.3, sigZ, 0.1, 7)
      rod(g, silver, poleX, groundY + 6.0, sigZ, armEndX, groundY + 6.0, sigZ, 0.07, 6)
      for (const hx of [armEndX + Math.sign(poleX - armEndX) * 0.4, (poleX + armEndX) * 0.5]) {
        box(g, darkSteel, hx, groundY + 5.7, sigZ, 0.32, 0.85, 0.22)
        const dirFace = sigZ > cz ? 1 : -1
        box(g, goGreen ? darkSteel : signalRed, hx, groundY + 5.95, sigZ + dirFace * 0.12, 0.18, 0.18, 0.03)
        box(g, goGreen ? signalGreen : darkSteel, hx, groundY + 5.45, sigZ + dirFace * 0.12, 0.18, 0.18, 0.03)
      }
    }
  }

  // Ga Tan Cang Bus Stop Shelter on East sidewalk (x = 22.8, z = 14.5)
  {
    const bx = 22.8
    const bz = 14.5
    box(g, darkSteel, bx + 0.65, groundY + 1.4, bz, 0.12, 2.6, 3.8)
    box(g, glassRail, bx + 0.62, groundY + 1.4, bz, 0.04, 2.2, 3.5)
    box(g, billboardMats[3], bx + 0.58, groundY + 1.4, bz + 1.1, 0.03, 1.5, 1.0, 0, -Math.PI / 2, 0)
    box(g, metroBlue, bx - 0.15, groundY + 2.75, bz, 1.8, 0.12, 4.2, 0, 0, -0.06)
    box(g, silver, bx + 0.25, groundY + 0.52, bz - 0.4, 0.46, 0.08, 1.8)
    rod(g, silver, bx - 0.9, groundY + 0.12, bz - 2.4, bx - 0.9, groundY + 2.9, bz - 2.4, 0.045, 6)
    box(g, metroBlue, bx - 0.9, groundY + 2.55, bz - 2.4, 0.48, 0.56, 0.06)
  }

  // Cultural Quarter Archway (Cong chao Khu pho van hoa Tan Cang) spanning East cross-street z = -24
  {
    const archMat = paint(0xb91c1c, 0.52, 0.22)
    const archTrim = paint(0xfef3c7, 0.48, 0.15)
    const archSign = label(512, 96, c => {
      c.fillStyle = '#991b1b'
      c.fillRect(0, 0, 512, 96)
      c.strokeStyle = '#fde047'
      c.lineWidth = 4
      c.strokeRect(6, 6, 500, 84)
      c.fillStyle = '#fef08a'
      c.font = 'bold 26px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('KHU PHỐ VĂN HÓA · TÂN CẢNG', 256, 48)
    })
    const ax = 26.4
    const cz = -24
    for (const sz of [-5.5, 5.5]) {
      box(g, archMat, ax, groundY + 3.2, cz + sz, 0.65, 6.2, 0.65)
      box(g, archTrim, ax, groundY + 5.9, cz + sz, 0.74, 0.35, 0.74)
    }
    box(g, archMat, ax, groundY + 6.2, cz, 0.45, 1.15, 11.4)
    box(g, archSign, ax - 0.24, groundY + 6.2, cz, 0.04, 0.95, 5.8, 0, -Math.PI / 2, 0)
    box(g, archSign, ax + 0.24, groundY + 6.2, cz, 0.04, 0.95, 5.8, 0, Math.PI / 2, 0)
    for (const lz of [-3.6, 3.6]) {
      box(g, lampGlow, ax, groundY + 6.95, cz + lz, 0.34, 0.38, 0.34)
    }
  }

  for (const gz of [-68, 76]) {
    rod(g, silver, 9.8, groundY, gz, 9.8, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 21.4, groundY, gz, 21.4, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 9.8, groundY + 6.3, gz, 21.4, groundY + 6.3, gz, 0.11, 8)
    box(g, metal, 15.6, groundY + 6.35, gz, 5.4, 1.55, 0.14)
    box(g, highwaySignMat, 15.6, groundY + 6.35, gz - 0.08, 5.2, 1.4, 0.02, 0, Math.PI, 0)
    box(g, highwaySignMat, 15.6, groundY + 6.35, gz + 0.08, 5.2, 1.4, 0.02)
  }

  // 8. Dual-Side Boulevard Lamps, Tree-Pit Planters, EVN Poles, Transformers, Telecom Coils & Wires
  const evnMat = paint(0x9b9e9c, 0.84, 0.05)
  const transformerMat = paint(0x7c848a, 0.55, 0.45)
  const insulatorMat = paint(0xdbe3ea, 0.3, 0.15)
  const slackMat = paint(0x181c20, 0.65, 0.15)
  const meterMat = paint(0xe2e8f0, 0.5, 0.2)

  const prevPole: Record<string, number | null> = { east: null, west: null }
  for (let z = -146; z <= 96; z += 22) {
    const inCross = Math.abs(z + 24) < 8 || Math.abs(z - 44) < 8
    for (const side of [-1, 1] as const) {
      if (!inCross) {
        const curbX = side > 0 ? 21.7 : -38.5
        rod(g, silver, curbX, groundY, z, curbX, groundY + 7.2, z, 0.09, 7)
        rod(g, silver, curbX, groundY + 7.1, z, curbX - side * 1.85, groundY + 7.55, z, 0.055, 6)
        box(g, metal, curbX - side * 1.9, groundY + 7.5, z, 0.72, 0.15, 0.36)
        box(g, lampGlow, curbX - side * 1.9, groundY + 7.41, z, 0.6, 0.06, 0.32)
      }

      // Trees & raised brick planter beds strictly outside cross-streets & skybridge landing
      const treeZ = z + 6.5
      const treeClear =
        Math.abs(treeZ + 24) > 8.5 &&
        Math.abs(treeZ - 44) > 8.5 &&
        !(side > 0 && Math.abs(treeZ + 14) < 7) &&
        !(side > 0 && Math.abs(treeZ - 14.5) < 4)
      if (treeClear) {
        const tx = side > 0 ? 23.4 + (rnd() - 0.5) * 0.5 : -40.2 + (rnd() - 0.5) * 0.5
        box(g, planterBrick, tx, groundY + 0.24, treeZ, 1.48, 0.26, 1.48)
        box(g, earthMat, tx, groundY + 0.36, treeZ, 1.24, 0.06, 1.24)
        if (Math.abs(Math.floor(z / 22)) % 2 === 0) {
          woodland.tree(tx, groundY + 0.36, treeZ, 6.2 + rnd() * 2.2, true)
        } else {
          addPalmTree(g, leafMat, barkMat, tx, groundY + 0.36, treeZ, 6.0 + rnd() * 1.8, rnd)
        }
      }

      // Dual-side EVN Spun-Concrete Power & Telecom Poles (East x = 25.0, West x = -41.8)
      if (!inCross && !(side > 0 && Math.abs(z + 14) < 6)) {
        const key = side > 0 ? 'east' : 'west'
        const px = side > 0 ? 25.0 : -41.8
        const near = Math.abs(z) < 86
        rod(g, evnMat, px, groundY, z, px, groundY + 8.8, z, 0.145, 8)
        box(g, darkSteel, px, groundY + 8.2, z, 2.2, 0.1, 0.1)
        box(g, darkSteel, px, groundY + 6.5, z, 1.65, 0.09, 0.09)
        box(g, darkSteel, px, groundY + 5.1, z, 1.2, 0.08, 0.08)

        if (near) {
          box(g, meterMat, px - side * 0.2, groundY + 2.4, z, 0.22, 0.48, 0.34)
          // Cylindrical slack telecom cable coils (cuon cap vien thong) on lower rack
          rod(g, slackMat, px, groundY + 5.0, z - 0.18, px, groundY + 5.0, z - 0.12, 0.32, 10)
          if (Math.abs(Math.floor(z / 22)) % 2 === 1) {
            for (const ts of [-0.46, 0.46]) {
              rod(g, transformerMat, px + ts, groundY + 5.85, z + 0.3, px + ts, groundY + 6.95, z + 0.3, 0.28, 8)
              rod(g, insulatorMat, px + ts, groundY + 6.95, z + 0.3, px + ts, groundY + 7.22, z + 0.3, 0.055, 6)
            }
          }
        }

        const prevZ = prevPole[key]
        if (prevZ !== null) {
          const span = z - prevZ
          const segs = near ? 4 : 2
          const circuits: [number, number, number][] = [
            [-0.86, 8.22, 0.015],
            [0, 8.22, 0.015],
            [0.86, 8.22, 0.015],
            [-0.58, 6.52, 0.022],
            [0.58, 6.52, 0.02],
            [0, 5.12, 0.028]
          ]
          for (const [ox, dy, r] of circuits) {
            if (near) rod(g, insulatorMat, px + ox, groundY + dy, z, px + ox, groundY + dy + 0.18, z, 0.05, 5)
            const sag = 0.42 + r * 8
            for (let k = 0; k < segs; k++) {
              const t0 = k / segs
              const t1 = (k + 1) / segs
              const y0 = groundY + dy - sag * 4 * t0 * (1 - t0)
              const y1 = groundY + dy - sag * 4 * t1 * (1 - t1)
              rod(g, slackMat, px + ox, y0, prevZ + t0 * span, px + ox, y1, prevZ + t1 * span, r, 4)
            }
          }
        }
        prevPole[key] = z
      }
    }
  }

  // Cross-street sidewalk streetlamps along z = -24 and z = +44 corridors
  for (const cz of crossZs) {
    for (const lx of [36, 54, 72, -52, -70]) {
      for (const ls of [-1, 1]) {
        const lz = cz + ls * 6.4
        rod(g, silver, lx, groundY, lz, lx, groundY + 6.4, lz, 0.08, 6)
        rod(g, silver, lx, groundY + 6.3, lz, lx, groundY + 6.65, lz - ls * 1.6, 0.05, 5)
        box(g, metal, lx, groundY + 6.6, lz - ls * 1.65, 0.34, 0.14, 0.65)
        box(g, lampGlow, lx, groundY + 6.51, lz - ls * 1.65, 0.3, 0.05, 0.54)
      }
    }
  }

  // 9. Multi-Lane Flowing Traffic, Intersection Stop-Bar Queues, Cross-Street Traffic & Sidewalk Parked Motorbikes
  const vPalettes = [
    paint(0xd8dde2, 0.26, 0.58),
    paint(0x1e293b, 0.24, 0.52),
    paint(0x991b1b, 0.28, 0.45),
    paint(0x1d4ed8, 0.28, 0.48),
    paint(0xf1f5f9, 0.3, 0.38)
  ]
  const taxiCyan = paint(0x06b6d4, 0.24, 0.35)
  const busGreen = paint(0x15803d, 0.34, 0.22)
  const truckWhite = paint(0x0284c7, 0.35, 0.25)
  const darkGlass = paint(0x142029, 0.12, 0.65)
  const tireMat = paint(0x181b1f, 0.82, 0.08)
  const rimMat = paint(0xbec6ce, 0.28, 0.82)
  const taxiRoof = paint(0xfef08a, 0.2, 0.1, 2.0)
  taxiRoof.userData.cityLamp = true

  const makeMatSet = (bodyMat: T.MeshStandardMaterial): VehiclePalette => ({
    bodyMat,
    darkGlass,
    tireMat,
    rimMat,
    chromeMat: silver,
    headLamp: carHead,
    tailLamp: carTail,
    taxiRoof
  })

  const jackets = [0x15803d, 0x0284c7, 0xdc2626, 0x1e293b, 0x7c3aed, 0xd97706]

  // Active N-S traffic (carefully clear of cross-street mouths & bridge piers)
  const nsVehicles: [number, number, 0 | 1 | 2 | 3 | 4, 'bus' | 'sedan' | 'taxi' | 'truck' | 'moto'][] = [
    [12.2, -12, 0, 'sedan'],
    [18.8, 18, 0, 'bus'],
    [15.4, 62, 0, 'taxi'],
    [12.0, -48, 0, 'truck'],
    [19.4, 6, 0, 'moto'],
    [19.0, 58, 0, 'moto'],
    [15.0, 28, 0, 'taxi'],
    [-6.2, -10, 1, 'taxi'],
    [-10.4, 24, 1, 'sedan'],
    [-7.8, 60, 1, 'bus'],
    [-11.2, 64, 1, 'moto'],
    [-6.5, -52, 1, 'sedan'],
    [-9.2, 14, 1, 'truck'],
    [-29.2, -8, 2, 'truck'],
    [-32.6, 22, 2, 'sedan'],
    [-30.0, 60, 2, 'taxi'],
    [-35.6, 16, 2, 'moto'],
    [-29.4, -46, 2, 'bus']
  ]
  for (let i = 0; i < nsVehicles.length; i++) {
    const [vx, vz, , kind] = nsVehicles[i]
    const ry = vx > 0 ? Math.PI : 0
    const bMat =
      kind === 'bus'
        ? busGreen
        : kind === 'taxi'
          ? i % 2 === 0
            ? taxiCyan
            : vPalettes[4]
          : kind === 'truck'
            ? truckWhite
            : vPalettes[Math.floor(rnd() * vPalettes.length)]
    addVehicle(g, vx, groundY + 0.025, vz, ry, kind, makeMatSet(bMat), jackets[i % jackets.length])
  }

  // Vehicles queued right behind stop bars at z = +44 and driving along both cross-streets (z = -24, z = +44)
  for (const [vx, vz, ry, kind] of [
    [12.2, 32.5, Math.PI, 'sedan'],
    [15.8, 31.8, Math.PI, 'taxi'],
    [19.2, 33.4, Math.PI, 'moto'],
    [18.4, 33.8, Math.PI, 'moto'],
    [-6.4, 56.2, 0, 'sedan'],
    [-10.2, 56.6, 0, 'truck'],
    [-32.4, 56.0, 0, 'sedan'],
    [34.0, 41.4, -Math.PI / 2, 'taxi'],
    [42.0, 46.8, Math.PI / 2, 'sedan'],
    [54.0, 41.4, -Math.PI / 2, 'bus'],
    [62.0, 46.8, Math.PI / 2, 'moto'],
    [65.0, 41.2, -Math.PI / 2, 'moto'],
    [72.0, 46.6, Math.PI / 2, 'truck'],
    [-48.0, 41.4, -Math.PI / 2, 'bus'],
    [-62.0, 46.8, Math.PI / 2, 'sedan'],
    [36.5, -26.8, -Math.PI / 2, 'sedan'],
    [52.0, -21.2, Math.PI / 2, 'taxi'],
    [66.0, -26.8, -Math.PI / 2, 'moto'],
    [-48.0, -21.2, Math.PI / 2, 'moto']
  ] as [number, number, number, 'bus' | 'sedan' | 'taxi' | 'truck' | 'moto'][]) {
    const bMat = kind === 'taxi' ? taxiCyan : kind === 'bus' ? busGreen : vPalettes[Math.floor(rnd() * vPalettes.length)]
    addVehicle(g, vx, groundY + 0.025, vz, ry, kind, makeMatSet(bMat), jackets[Math.floor(rnd() * jackets.length)])
  }

  // Sidewalk parked motorbike clusters outside Binh Thanh shopfronts
  for (const [baseX, zStart, ry] of [
    [25.5, 2.0, -Math.PI * 0.36],
    [25.5, 24.0, -Math.PI * 0.36],
    [-42.2, 8.0, Math.PI * 0.36],
    [-42.2, 30.0, Math.PI * 0.36]
  ] as [number, number, number][]) {
    for (let k = 0; k < 4; k++) {
      const mMat = vPalettes[(k + 1) % vPalettes.length]
      addVehicle(g, baseX, groundY + 0.12, zStart + k * 0.92, ry, 'moto', makeMatSet(mMat), -1)
    }
  }
}
