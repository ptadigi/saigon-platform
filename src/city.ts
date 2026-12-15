import * as T from 'three'
import { createHighRiseMaterials, createSaigonBillboards, createSaigonFacadeAtlas } from './cityAtlas'
import { createTropicalWoodland, foliageMaterial } from './foliage'
import { box, label, paint, random, rod, slab } from './parts'
import { yieldPage } from './startup'
import { normalMap, surfaceMap } from './textures'

const groundY = -11.4

function tileBox(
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

function paving(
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

function towerMesh(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  yBase: number,
  z: number,
  w: number,
  h: number,
  d: number,
  floorH = 3.6,
  bayW = 4.5
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const px = (pos.getX(i) + 0.5) * w
    const py = (pos.getY(i) + 0.5) * h
    const pz = (pos.getZ(i) + 0.5) * d
    if (ny > 0.5) {
      uv.setXY(i, px / (w || 1), pz / (d || 1))
    } else if (nx > 0.5) {
      uv.setXY(i, pz / Math.max(4, bayW * 4), py / (floorH * 16))
    } else {
      uv.setXY(i, px / Math.max(4, bayW * 4), py / (floorH * 16))
    }
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, yBase + h / 2, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function landmarkTubeMesh(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  yBase: number,
  z: number,
  w: number,
  h: number,
  d: number,
  floorH: number,
  variantIdx: number
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const norm = geo.attributes.normal
  const rows = h / floorH
  const vSpan = rows / 32
  const v0 = ((variantIdx * 5) % 16) / 32
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const uLocal = uv.getX(i)
    const vLocal = uv.getY(i)
    if (ny > 0.5) {
      uv.setXY(i, 0.02 + uLocal * 0.21, 0.02)
    } else {
      const faceVariant = (nx > 0.5 ? variantIdx : variantIdx + 1) % 4
      const u0 = faceVariant * 0.25
      uv.setXY(i, u0 + uLocal * 0.25, v0 + vLocal * vSpan)
    }
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, yBase + h / 2, z)
  m.scale.set(w, h, d)
  m.castShadow = true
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
  // Lush layered feathered fronds using botanical fern/palm quadrant (Q2)
  const plane = new T.PlaneGeometry(1, 1)
  const fronds = 9
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rnd() * 0.35
    const len = 1.65 + rnd() * 0.65
    const tier = i < 4 ? 0.25 : -0.15
    const card = new T.Mesh(plane, leafMat)
    // Assign palm frond quadrant (Q2: u 0..0.5, v 0..0.5)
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
    card.geometry = g
    card.position.set(topX + Math.cos(a) * len * 0.46, y + h + tier, topZ + Math.sin(a) * len * 0.46)
    card.rotation.order = 'YXZ'
    card.rotation.y = -a + Math.PI / 2
    card.rotation.x = Math.PI * 0.42 + (i % 2) * 0.18
    card.scale.set(len * 0.72, len, 1)
    parent.add(card)
  }
}

function addVehicle(
  parent: T.Group,
  x: number,
  y: number,
  z: number,
  dir: 1 | -1,
  kind: 'bus' | 'sedan' | 'truck' | 'moto',
  bodyMat: T.MeshStandardMaterial,
  darkGlass: T.MeshStandardMaterial,
  tireMat: T.MeshStandardMaterial,
  headLamp: T.MeshStandardMaterial,
  tailLamp: T.MeshStandardMaterial
) {
  const g = new T.Group()
  g.position.set(x, y, z)
  if (dir < 0) g.rotation.y = Math.PI
  parent.add(g)

  if (kind === 'bus') {
    slab(g, paint(0x16803d, 0.36, 0.22), 0, 1.48, 0, 2.38, 2.55, 9.6, 0.14)
    box(g, darkGlass, 0, 2.02, 4.78, 2.22, 1.05, 0.06)
    for (const sx of [-1.2, 1.2]) {
      box(g, darkGlass, sx, 1.98, 0.2, 0.04, 0.95, 8.2)
    }
    box(g, paint(0xf8fafc, 0.4, 0.1), 0, 0.72, 0, 2.41, 0.16, 9.62)
    for (const wz of [-3.1, 3.1]) {
      for (const sx of [-1.05, 1.05]) {
        rod(g, tireMat, sx - 0.16, 0.42, wz, sx + 0.16, 0.42, wz, 0.42, 12)
      }
    }
    for (const sx of [-0.88, 0.88]) {
      box(g, headLamp, sx, 0.72, 4.82, 0.34, 0.16, 0.04)
      box(g, tailLamp, sx, 0.88, -4.82, 0.32, 0.18, 0.04)
    }
  } else if (kind === 'truck') {
    // White urban box delivery truck
    slab(g, paint(0xf1f5f9, 0.48, 0.14), 0, 1.62, -0.75, 2.18, 2.05, 4.35, 0.06)
    slab(g, paint(0x0284c7, 0.35, 0.25), 0, 1.15, 2.05, 2.02, 1.38, 1.45, 0.1)
    box(g, darkGlass, 0, 1.4, 2.77, 1.88, 0.62, 0.05)
    for (const wz of [-1.95, 1.95]) {
      for (const sx of [-0.95, 0.95]) {
        rod(g, tireMat, sx - 0.14, 0.38, wz, sx + 0.14, 0.38, wz, 0.38, 10)
      }
    }
    for (const sx of [-0.76, 0.76]) {
      box(g, headLamp, sx, 0.68, 2.79, 0.28, 0.12, 0.03)
      box(g, tailLamp, sx, 0.68, -2.94, 0.28, 0.14, 0.03)
    }
  } else if (kind === 'moto') {
    // Saigon motorbike (xe may) with rider silhouette
    rod(g, tireMat, -0.05, 0.26, 0.58, 0.05, 0.26, 0.58, 0.26, 8)
    rod(g, tireMat, -0.05, 0.26, -0.58, 0.05, 0.26, -0.58, 0.26, 8)
    box(g, bodyMat, 0, 0.62, 0, 0.26, 0.36, 1.35)
    // Helmeted rider silhouette
    box(g, paint(0x1f2937, 0.7, 0.05), 0, 1.06, -0.1, 0.36, 0.55, 0.28)
    rod(g, paint(0xe11d48, 0.35, 0.2), 0, 1.36, -0.06, 0, 1.54, -0.06, 0.12, 8)
    box(g, headLamp, 0, 0.76, 0.68, 0.14, 0.1, 0.03)
    box(g, tailLamp, 0, 0.7, -0.68, 0.12, 0.08, 0.03)
  } else {
    slab(g, bodyMat, 0, 0.56, 0, 1.84, 0.62, 4.35, 0.12)
    slab(g, bodyMat, 0, 1.06, -0.22, 1.56, 0.52, 2.25, 0.14)
    box(g, darkGlass, 0, 1.04, -0.22, 1.59, 0.42, 2.0)
    box(g, darkGlass, 0, 1.05, 0.9, 1.46, 0.4, 0.08, -0.52, 0, 0)
    for (const wz of [-1.34, 1.34]) {
      for (const sx of [-0.84, 0.84]) {
        rod(g, tireMat, sx - 0.12, 0.32, wz, sx + 0.12, 0.32, wz, 0.32, 10)
      }
    }
    for (const sx of [-0.66, 0.66]) {
      box(g, headLamp, sx, 0.56, 2.18, 0.28, 0.12, 0.03)
      box(g, tailLamp, sx, 0.62, -2.18, 0.28, 0.12, 0.03)
    }
  }
}

export async function buildCity(root: T.Group) {
  const g = new T.Group()
  g.name = 'Saigon Panorama'
  root.add(g)

  const rnd = random(8715)

  const asphaltMat = new T.MeshStandardMaterial({
    map: surfaceMap('asphalt'),
    normalMap: normalMap('asphalt') ?? undefined,
    color: 0x82878c,
    roughness: 0.86,
    metalness: 0.04
  })
  asphaltMat.userData = { noAtlas: true, finish: 'asphalt' }

  const concreteMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0xadb1b3,
    roughness: 0.82,
    metalness: 0.05
  })
  concreteMat.userData = { noAtlas: true, finish: 'concrete' }

  const sidewalkMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    color: 0x9aa0a2,
    roughness: 0.85,
    metalness: 0.03
  })
  sidewalkMat.userData = { noAtlas: true, finish: 'concrete' }

  const riverMat = new T.MeshStandardMaterial({
    color: 0x1e4a52,
    roughness: 0.16,
    metalness: 0.32
  })
  const earthMat = paint(0x303b31, 0.95, 0.02)
  const metal = paint(0x6c7379, 0.45, 0.62)
  const silver = paint(0xc4c9ce, 0.28, 0.78)
  const darkSteel = paint(0x2d333a, 0.54, 0.58)
  const bridgeConcrete = paint(0xa5aaae, 0.78, 0.06)
  const metroBlue = paint(0x0077c8, 0.4, 0.2)
  const railSteel = paint(0x6e7378, 0.34, 0.8)
  const curbMat = paint(0xbcb9b2, 0.82, 0.04)
  const laneWhite = paint(0xe8eaec, 0.68, 0.04)
  const tintRoofA = paint(0x1f4e78, 0.48, 0.45)
  const tintRoofB = paint(0x88382c, 0.54, 0.38)
  const lampGlow = paint(0xffe7b8, 0.24, 0.1, 2.2)
  const carHead = paint(0xfff5db, 0.18, 0.1, 2.6)
  const carTail = paint(0xef4444, 0.2, 0.1, 2.1)
  const glassRail = new T.MeshStandardMaterial({
    color: 0x567a8a,
    roughness: 0.2,
    metalness: 0.55
  })

  lampGlow.userData.cityLamp = true
  carHead.userData.cityLamp = true
  carTail.userData.cityLamp = true

  const { bay: facadeBay, solidBox: facadeSolidBox } = createSaigonFacadeAtlas(random(322))
  const { towerMats, landmarkMat } = createHighRiseMaterials(random(6142))
  const { mats: billboardMats, highwaySignMat } = createSaigonBillboards()
  const woodland = createTropicalWoodland(g, 99187)
  const leafMat = foliageMaterial()
  const barkMat = new T.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.92, metalness: 0.02 })
  barkMat.userData = { organic: true, sway: false, finish: 'bark' }

  const acGrille = label(240, 164, ctx => {
    ctx.fillStyle = '#c8c6bd'
    ctx.fillRect(0, 0, 240, 164)
    ctx.fillStyle = '#3c4042'
    ctx.beginPath()
    ctx.arc(86, 82, 70, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#9aa0a4'
    ctx.lineWidth = 2
    for (let r = 10; r < 72; r += 7) {
      ctx.beginPath()
      ctx.arc(86, 82, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = '#1d4ed8'
    ctx.fillRect(184, 24, 38, 10)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(184, 42, 38, 18)
  })

  // 1. Base Saigon Delta Terrain & Paved City Surface
  box(g, earthMat, -20, groundY - 0.65, 0, 1500, 0.4, 1500)
  paving(g, concreteMat, -20, groundY - 0.16, -20, 420, 760, 14)

  // 2. Continuing 4-Track Metro Line 1 Viaduct beyond z = +-57 .. +-250m
  const ballastMat = new T.MeshStandardMaterial({
    map: surfaceMap('ballast'),
    color: 0x9aa0a4,
    roughness: 0.9,
    metalness: 0.05
  })
  ballastMat.userData = { noAtlas: true, finish: 'ballast' }
  const railWebMat = paint(0x614434, 0.74, 0.48)

  const viaductSegments: [number, number][] = [
    [-250, -57],
    [57, 250]
  ]
  for (const [zStart, zEnd] of viaductSegments) {
    const len = zEnd - zStart
    const zMid = (zStart + zEnd) / 2
    // Concrete deck girder & soffit spine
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
      // Continuing 1500V DC catenary wires
      rod(g, darkSteel, tx, 4.42, zStart, tx, 4.42, zEnd, 0.012, 5)
      rod(g, darkSteel, tx, 4.88, zStart, tx, 4.88, zEnd, 0.01, 5)
    }
    // Piers & portal H-frames every 24m
    const step = 24
    const firstZ = zStart < 0 ? zEnd - 12 : zStart + 12
    const dir = zStart < 0 ? -1 : 1
    for (let pz = firstZ; Math.abs(pz) <= 235; pz += dir * step) {
      for (const px of [0, -16.8]) {
        tileBox(g, concreteMat, px, -2.5, pz, 5.6, 1.25, 1.7, 6)
        tileBox(g, concreteMat, px, groundY + 4.4, pz, 2.7, 8.8, 1.45, 6)
      }
      // Catenary portal gantry across all 4 tracks
      for (const mx of [9.0, -3.9, -13.0, -25.8]) {
        rod(g, silver, mx, -0.6, pz, mx, 5.25, pz, 0.095, 6)
      }
      rod(g, silver, -25.8, 5.2, pz, 9.0, 5.2, pz, 0.1, 6)
    }
  }

  // 3. Vo Nguyen Giap / Dien Bien Phu 10-Lane Boulevard & Sidewalks (y = -11.4m)
  // Three paved traffic carriageways fitting cleanly between viaduct pier lines (piers at x=0 and x=-16.8)
  const roads: [number, number][] = [
    [-23.2, 9.2],
    [-8.4, 11.4],
    [8.2, 10.6]
  ]
  for (const [rx, rw] of roads) {
    paving(g, asphaltMat, rx, groundY + 0.02, -45, rw, 315, 7)
    // Dashed lane dividers
    for (let z = -195; z <= 105; z += 9) {
      box(g, laneWhite, rx, groundY + 0.035, z, 0.14, 0.02, 4.2)
    }
  }
  // Raised landscaped center islands along x = 0 and x = -16.8, plus East/West pedestrian sidewalks
  for (const mx of [0, -16.8]) {
    box(g, curbMat, mx, groundY + 0.14, -45, 3.6, 0.28, 315)
    box(g, paint(0x3a5f2f, 0.9, 0.02), mx, groundY + 0.3, -45, 2.2, 0.12, 315)
  }
  paving(g, sidewalkMat, 21.5, groundY + 0.12, -35, 16, 330, 5)
  paving(g, sidewalkMat, -35.0, groundY + 0.12, -35, 14.5, 330, 5)
  box(g, curbMat, 13.7, groundY + 0.14, -35, 0.45, 0.28, 330)
  box(g, curbMat, -28.0, groundY + 0.14, -35, 0.45, 0.28, 330)

  // Overhead highway directional gantry sign
  for (const gz of [-68, 76]) {
    rod(g, silver, 2.6, groundY, gz, 2.6, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 14.0, groundY, gz, 14.0, groundY + 6.4, gz, 0.14, 8)
    rod(g, silver, 2.6, groundY + 6.3, gz, 14.0, groundY + 6.3, gz, 0.11, 8)
    box(g, metal, 8.3, groundY + 6.35, gz, 5.4, 1.55, 0.14)
    box(g, highwaySignMat, 8.3, groundY + 6.35, gz - 0.08, 5.2, 1.4, 0.02, 0, Math.PI, 0)
    box(g, highwaySignMat, 8.3, groundY + 6.35, gz + 0.08, 5.2, 1.4, 0.02)
  }

  // Streetlamps, lush street trees, palms, utility poles & sculpted 3D traffic
  const carPalettes = [
    paint(0xd8dde2, 0.28, 0.55),
    paint(0x1e293b, 0.25, 0.5),
    paint(0x991b1b, 0.3, 0.42),
    paint(0x1d4ed8, 0.3, 0.45),
    paint(0xf1f5f9, 0.32, 0.35)
  ]
  const carGlass = paint(0x172530, 0.14, 0.6)
  const tireMat = paint(0x191c20, 0.8, 0.08)

  let prevPoleZ: number | null = null
  for (let z = -150; z <= 96; z += 22) {
    // East & West sidewalk streetlamps + tropical trees + royal palms
    for (const side of [-1, 1]) {
      const curbX = side > 0 ? 14.3 : -28.6
      rod(g, silver, curbX, groundY, z, curbX, groundY + 7.2, z, 0.09, 7)
      rod(g, silver, curbX, groundY + 7.1, z, curbX - side * 1.85, groundY + 7.55, z, 0.055, 6)
      box(g, metal, curbX - side * 1.9, groundY + 7.5, z, 0.72, 0.15, 0.36)
      box(g, lampGlow, curbX - side * 1.9, groundY + 7.41, z, 0.6, 0.06, 0.32)

      // Alternate bushy tropical shade trees & layered palms along boulevard
      const tx = side > 0 ? 16.5 + (rnd() - 0.5) * 1.2 : -30.5 + (rnd() - 0.5) * 1.2
      if (Math.abs(Math.floor(z / 22)) % 2 === 0) {
        woodland.tree(tx, groundY + 0.12, z + 6.5, 6.4 + rnd() * 2.4, true)
      } else {
        addPalmTree(g, leafMat, barkMat, tx, groundY + 0.12, z + 6.5, 6.2 + rnd() * 1.8, rnd)
      }
    }

    // Power distribution poles along East frontage road (x = 18.8)
    const px = 18.8
    rod(g, bridgeConcrete, px, groundY, z, px, groundY + 8.6, z, 0.14, 8)
    box(g, darkSteel, px, groundY + 8.1, z, 2.2, 0.1, 0.1)
    box(g, darkSteel, px, groundY + 6.4, z, 1.6, 0.09, 0.09)
    if (prevPoleZ !== null) {
      for (const ox of [-0.85, 0, 0.85]) {
        const segs = 4
        for (let k = 0; k < segs; k++) {
          const t0 = k / segs
          const t1 = (k + 1) / segs
          const y0 = groundY + 8.1 - 0.45 * 4 * t0 * (1 - t0)
          const y1 = groundY + 8.1 - 0.45 * 4 * t1 * (1 - t1)
          rod(g, darkSteel, px + ox, y0, prevPoleZ + t0 * 22, px + ox, y1, prevPoleZ + t1 * 22, 0.015, 4)
        }
      }
    }
    prevPoleZ = z

    // Flowing 3D traffic along lanes (buses, white delivery trucks, cars, & motorbikes)
    if (rnd() < 0.78) {
      const k1 = rnd() < 0.16 ? 'bus' : rnd() < 0.34 ? 'truck' : 'sedan'
      addVehicle(
        g,
        8.2 + (rnd() - 0.5) * 4.2,
        groundY + 0.02,
        z + rnd() * 10,
        -1,
        k1,
        carPalettes[Math.floor(rnd() * carPalettes.length)],
        carGlass,
        tireMat,
        carHead,
        carTail
      )
    }
    if (rnd() < 0.72) {
      const k2 = rnd() < 0.14 ? 'bus' : rnd() < 0.3 ? 'truck' : 'sedan'
      addVehicle(
        g,
        -8.4 + (rnd() - 0.5) * 5.0,
        groundY + 0.02,
        z + 4 + rnd() * 10,
        1,
        k2,
        carPalettes[Math.floor(rnd() * carPalettes.length)],
        carGlass,
        tireMat,
        carHead,
        carTail
      )
    }
    // Scooter/motorbike clusters along inner and frontage lanes
    for (let m = 0; m < 2; m++) {
      if (rnd() < 0.65) {
        addVehicle(
          g,
          (m === 0 ? 11.4 : -24.5) + (rnd() - 0.5) * 2.2,
          groundY + 0.02,
          z + rnd() * 14,
          m === 0 ? -1 : 1,
          'moto',
          carPalettes[Math.floor(rnd() * carPalettes.length)],
          carGlass,
          tireMat,
          carHead,
          carTail
        )
      }
    }
    if (rnd() < 0.6) {
      addVehicle(
        g,
        -22.2 + (rnd() - 0.5) * 3.2,
        groundY + 0.02,
        z + 2 + rnd() * 9,
        1,
        rnd() < 0.25 ? 'truck' : 'sedan',
        carPalettes[Math.floor(rnd() * carPalettes.length)],
        carGlass,
        tireMat,
        carHead,
        carTail
      )
    }
  }

  // Ga Tan Cang Covered Pedestrian Skybridge branching from concourse East (+x)
  const sbZ = -14
  tileBox(g, concreteMat, 22, -4.6, sbZ, 34, 0.45, 4.4, 5)
  box(g, glassRail, 22, -3.85, sbZ + 2.15, 34, 1.05, 0.04)
  box(g, glassRail, 22, -3.85, sbZ - 2.15, 34, 1.05, 0.04)
  for (let sx = 8; sx <= 36; sx += 4) {
    rod(g, silver, sx, -4.4, sbZ - 2.1, sx, -1.9, sbZ, 0.07, 6)
    rod(g, silver, sx, -4.4, sbZ + 2.1, sx, -1.9, sbZ, 0.07, 6)
  }
  box(g, paint(0xeef2f5, 0.52, 0.18), 22, -2.0, sbZ, 33, 0.12, 4.6)
  tileBox(g, concreteMat, 38.5, groundY + 3.5, sbZ, 3.6, 7.0, 4.6, 5)

  await yieldPage()

  // 4. Detailed Near-Field Binh Thanh Shophouses & Apartments along East & West Frontage Roads
  const storyH = 3.25
  const bayW = 3.15
  let boardIdx = 0

  function buildStreetBuilding(bx: number, bz: number, side: 1 | -1, bays: number, depth: number, floors: number, style: number) {
    const bg = new T.Group()
    bg.position.set(bx, groundY, bz)
    bg.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
    g.add(bg)

    const w = bays * bayW
    const h = floors * storyH
    // Textured side & rear structural mass
    facadeSolidBox(bg, style, 0, h / 2, -depth / 2, w - 0.04, h - 0.04, depth)
    // Concrete cornice & rooftop parapet
    tileBox(bg, concreteMat, 0, h + 0.18, -depth / 2, w + 0.22, 0.36, depth + 0.22, 5)

    // Front textured bay grid
    for (let fl = 0; fl < floors; fl++) {
      const yMid = (fl + 0.5) * storyH
      const hasBalcony = fl > 0 && style !== 3 && style !== 4 && rnd() < 0.45
      for (let b = 0; b < bays; b++) {
        const px = (b - (bays - 1) / 2) * bayW
        const variant = fl === 0 ? 6 : style === 3 || style === 4 ? (rnd() < 0.7 ? 0 : 1) : rnd() < 0.14 ? 5 : Math.floor(rnd() * 4)
        facadeBay(bg, style, variant, px, yMid, 0.03, bayW, storyH, 0)
        // Side return window bays on corner buildings
        if (b === 0 || b === bays - 1) {
          const sx = b === 0 ? -w / 2 - 0.02 : w / 2 + 0.02
          const sry = b === 0 ? -Math.PI / 2 : Math.PI / 2
          const sb = fl === 0 ? 7 : Math.floor(rnd() * 4)
          facadeBay(bg, style, sb, sx, yMid, -bayW * 0.55, bayW, storyH, sry)
        }
      }
      if (hasBalcony) {
        const yB = fl * storyH
        box(bg, concreteMat, 0, yB + 0.08, 0.58, w - 0.12, 0.16, 1.1)
        box(bg, darkSteel, 0, yB + 0.165, 1.1, w - 0.12, 0.03, 0.08)
        rod(bg, silver, -w / 2 + 0.08, yB + 1.06, 1.1, w / 2 - 0.08, yB + 1.06, 1.1, 0.025, 6)
        rod(bg, darkSteel, -w / 2 + 0.08, yB + 0.58, 1.1, w / 2 - 0.08, yB + 0.58, 1.1, 0.016, 5)
        for (let rx = -w / 2 + 0.12; rx <= w / 2 - 0.12; rx += 0.45) {
          rod(bg, darkSteel, rx, yB + 0.16, 1.1, rx, yB + 1.06, 1.1, 0.014, 5)
        }
        for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) {
          rod(bg, silver, sx, yB + 1.06, 0.04, sx, yB + 1.06, 1.1, 0.024, 6)
        }
        if (rnd() < 0.65) {
          box(bg, paint(0x7c2d12, 0.85, 0.05), -w * 0.25, yB + 0.28, 0.82, 0.72, 0.22, 0.28)
          box(bg, paint(0x15803d, 0.82, 0.02), -w * 0.25, yB + 0.46, 0.82, 0.78, 0.28, 0.34)
        }
      } else if (fl > 0 && style !== 3 && style !== 4) {
        // Projecting concrete window sun-hoods (Ô văng) above shophouse windows
        box(bg, concreteMat, 0, fl * storyH + 2.72, 0.24, w - 0.16, 0.1, 0.48)
      }
    }

    // Continuous vertical rainwater downpipe & mounting brackets on corner edge
    const pipeX = w / 2 - 0.14
    rod(bg, silver, pipeX, 0.1, 0.08, pipeX, h + 0.05, 0.08, 0.045, 6)
    for (let py = 1.6; py < h; py += storyH) {
      box(bg, darkSteel, pipeX, py, 0.08, 0.12, 0.05, 0.12)
    }

    // Ground-floor striped Vietnamese shopfront awnings (mai hien di dong) & projecting blade signs
    const awningMat = paint(rnd() < 0.35 ? 0x0284c7 : rnd() < 0.7 ? 0xb91c1c : 0x15803d, 0.72, 0.08)
    if (rnd() < 0.78) {
      box(bg, awningMat, 0, 2.95, 0.72, w * 0.92, 0.08, 1.45, 0.28, 0, 0)
      for (const sx of [-w * 0.42, w * 0.42]) {
        rod(bg, metal, sx, 2.75, 0.04, sx, 2.82, 1.38, 0.024, 5)
      }
    }
    if (rnd() < 0.55) {
      const bxSign = (rnd() < 0.5 ? -1 : 1) * (w * 0.42)
      const shopFace = billboardMats[(boardIdx + 2) % billboardMats.length]
      box(bg, darkSteel, bxSign, 4.8, 0.56, 0.09, 2.2, 0.9, 0, 0, 0)
      box(bg, shopFace, bxSign + 0.05, 4.8, 0.56, 0.02, 2.05, 0.8, 0, Math.PI / 2, 0)
      box(bg, shopFace, bxSign - 0.05, 4.8, 0.56, 0.02, 2.05, 0.8, 0, -Math.PI / 2, 0)
    }

    // AC outdoor units on lower exterior
    for (let k = 0; k < Math.min(3, bays); k++) {
      if (rnd() < 0.6) {
        const ax = (k - 1) * bayW * 0.9
        const ay = (1.35 + Math.floor(rnd() * (floors - 1))) * storyH - 0.4
        const ac = box(bg, paint(0xbac0c4, 0.6, 0.2), ax, ay, 0.26, 0.82, 0.56, 0.36)
        box(bg, acGrille, ax, ay, 0.45, 0.78, 0.52, 0.02)
        void ac
      }
    }

    // Rooftop stairwell core, stainless water tank, solar water heater rack, tin roof canopy, telecom mast & billboard
    const px = (rnd() - 0.5) * w * 0.4
    const pz = -depth * 0.55
    tileBox(bg, concreteMat, px, h + 1.2, pz, Math.min(4.2, w * 0.42), 2.1, 3.6, 4)

    if (rnd() < 0.85) {
      const tx = -px * 0.8
      const tz = -depth * 0.35
      for (const s of [-0.55, 0.55]) {
        box(bg, metroBlue, tx + s, h + 0.72, tz, 0.08, 0.95, 0.85)
      }
      rod(bg, silver, tx - 0.85, h + 1.38, tz, tx + 0.85, h + 1.38, tz, 0.52, 12)
    }

    // Rooftop solar vacuum-tube water heater rack (May nuoc nong nang luong mat troi)
    if (rnd() < 0.65) {
      const sx = px * 0.5 + 1.2
      const sz = -depth * 0.28
      box(bg, darkSteel, sx, h + 0.55, sz, 1.4, 0.75, 0.08)
      rod(bg, silver, sx - 0.75, h + 1.1, sz - 0.35, sx + 0.75, h + 1.1, sz - 0.35, 0.22, 10)
      box(bg, paint(0x0f172a, 0.22, 0.55), sx, h + 0.68, sz + 0.22, 1.35, 0.06, 1.15, 0.48, 0, 0)
    }

    // Corrugated tin canopy roof shed
    if (rnd() < 0.55) {
      const shed = box(bg, rnd() < 0.5 ? tintRoofA : tintRoofB, 0, h + 1.55, -depth * 0.35, w * 0.68, 0.1, depth * 0.48, 0.14, 0, 0)
      shed.userData.tinRoof = true
      for (const sx of [-w * 0.3, 0, w * 0.3]) {
        rod(bg, metal, sx, h + 0.35, -depth * 0.14, sx, h + 1.5, -depth * 0.14, 0.05, 6)
      }
    }

    // Rooftop TV/Telecom antenna mast
    if (rnd() < 0.7) {
      rod(bg, silver, -w * 0.35, h + 0.3, -depth * 0.68, -w * 0.35, h + 3.1, -depth * 0.68, 0.035, 6)
      box(bg, silver, -w * 0.35, h + 2.75, -depth * 0.68, 0.9, 0.03, 0.03)
      box(bg, silver, -w * 0.35, h + 2.4, -depth * 0.68, 0.65, 0.03, 0.03)
    }

    // Vietnamese facade or rooftop steel-truss billboard + gooseneck floodlights
    if (rnd() < 0.62) {
      const bw = Math.min(8.6, w * 0.88)
      const bh = bw * 0.28
      const by = h + bh * 0.5 + 0.65
      for (const kx of [-0.42, 0, 0.42]) {
        box(bg, darkSteel, kx * bw, h + bh * 0.5 + 0.35, -0.4, 0.1, bh + 0.7, 0.1)
        rod(bg, darkSteel, kx * bw, h + bh + 0.4, -0.4, kx * bw, h + 0.3, -2.0, 0.05, 4)
        rod(bg, silver, kx * bw, h + bh + 0.75, -0.35, kx * bw, h + bh + 0.98, 0.45, 0.028, 5)
        box(bg, darkSteel, kx * bw, h + bh + 0.94, 0.52, 0.36, 0.08, 0.18, -0.35, 0, 0)
      }
      box(bg, darkSteel, 0, by, -0.32, bw + 0.12, bh + 0.12, 0.16)
      const face = box(bg, billboardMats[boardIdx++ % billboardMats.length], 0, by, -0.22, bw, bh, 0.02)
      face.userData.billboardFace = true
    }

    if (rnd() < 0.65) {
      woodland.tree(bx + side * (depth * 0.5), h + groundY + 0.4, bz, 1.5 + rnd() * 1.4, true)
    }
  }

  for (const side of [1, -1] as const) {
    const startX = side > 0 ? 34.5 : -42.5
    let z = -142
    while (z < 92) {
      if (side > 0 && Math.abs(z + 14) < 11) {
        z += 15
        continue // Keep skybridge staircase clear
      }
      const bays = 3 + Math.floor(rnd() * 4)
      const w = bays * bayW
      const depth = 11 + rnd() * 6
      const floors = 3 + Math.floor(rnd() * 6)
      const style = [0, 1, 2, 3, 5, 6][Math.floor(rnd() * 6)]
      buildStreetBuilding(startX + side * (depth * 0.25), z + w * 0.5, side, bays, depth, floors, style)
      // Second row behind main frontage avenue
      if (rnd() < 0.72) {
        buildStreetBuilding(
          startX + side * (depth + 13 + rnd() * 9),
          z + w * 0.5 + (rnd() - 0.5) * 4,
          side,
          3 + Math.floor(rnd() * 3),
          12,
          5 + Math.floor(rnd() * 7),
          Math.floor(rnd() * 8)
        )
      }
      z += w + 2.4 + rnd() * 4.5
    }
  }

  await yieldPage()

  // 5. Saigon River (z = +116 .. +310) & Twin-Deck Cau Sai Gon Bridge (z = +134)
  paving(g, earthMat, -20, groundY - 0.7, 215, 760, 185, 20)
  const river = box(g, riverMat, -20, groundY - 0.48, 212, 740, 0.28, 178)
  river.userData.saigonRiver = true
  // Concrete riverbanks & riprap quay walls along North & South river edges
  for (const bankZ of [120, 298]) {
    tileBox(g, concreteMat, -20, groundY + 1.2, bankZ, 720, 3.6, 3.2, 8)
  }
  // River barges gliding beneath Cau Sai Gon
  for (const [bx, bz] of [[-58, 182], [66, 205]]) {
    box(g, paint(0x4b5563, 0.7, 0.35), bx, groundY + 0.35, bz, 28, 1.4, 7.2)
    box(g, paint(0x9a3412, 0.65, 0.3), bx, groundY + 1.35, bz, 18, 0.8, 5.4)
    box(g, paint(0xf1f5f9, 0.5, 0.1), bx - 10.5, groundY + 1.85, bz, 4.5, 2.0, 5.6)
  }

  // Cau Sai Gon Bridge spanning East-West at z = +134m
  const bridgeZ = 134
  tileBox(g, bridgeConcrete, -20, -4.6, bridgeZ, 440, 1.35, 24, 12)
  paving(g, asphaltMat, -20, -3.88, bridgeZ, 440, 21, 8)
  for (const s of [-1, 1]) {
    box(g, bridgeConcrete, -20, -3.3, bridgeZ + s * 11.4, 440, 1.1, 0.55)
  }
  // Bridge concrete river piers
  for (let px = -210; px <= 190; px += 34) {
    tileBox(g, concreteMat, px, -8.8, bridgeZ, 2.8, 7.8, 20.5, 6)
    tileBox(g, concreteMat, px, -5.6, bridgeZ, 4.4, 1.4, 22.5, 6)
  }
  // Central steel truss arch spans over river navigation channel & bridge lamps
  for (const s of [-1, 1]) {
    for (let x = -92; x < 70; x += 6) {
      const u0 = ((x + 11) / 81) * Math.PI
      const u1 = ((x + 17) / 81) * Math.PI
      const h0 = Math.max(0, Math.sin(u0)) * 7.8 - 3.6
      const h1 = Math.max(0, Math.sin(u1)) * 7.8 - 3.6
      rod(g, silver, x, h0, bridgeZ + s * 10.6, x + 6, h1, bridgeZ + s * 10.6, 0.14, 6)
      rod(g, silver, x, -3.6, bridgeZ + s * 10.6, x, h0, bridgeZ + s * 10.6, 0.08, 5)
    }
  }
  for (let lx = -190; lx <= 170; lx += 18) {
    rod(g, silver, lx, -3.5, bridgeZ, lx, 0.8, bridgeZ, 0.1, 6)
    box(g, lampGlow, lx, 0.88, bridgeZ, 0.45, 0.2, 1.6)
  }

  await yieldPage()

  // 6. Hero Skyline: Vincom Landmark 81 (Atkins 6x6 Bundled-Bamboo Architecture), Bitexco, Vinhomes Central Park & Horizon Ring
  const crownLedMat = paint(0xbae6fd, 0.2, 0.1, 1.85)
  crownLedMat.userData.cityLamp = true
  const vertLedMat = paint(0x93c5fd, 0.2, 0.15, 1.4)
  vertLedMat.userData.cityLamp = true
  const atriumGlow = paint(0xffdfa8, 0.3, 0.1, 1.4)
  atriumGlow.userData.cityLamp = true
  const beaconMat = paint(0xef4444, 0.2, 0.1, 2.2)
  beaconMat.userData.cityLamp = true
  const skyGardenMat = paint(0x2d5a32, 0.9, 0.02)

  // Landmark 81 (6x6 = 36 asymmetric bundled square tubes, 8.54:1 supertall slenderness ratio)
  {
    const lm = new T.Group()
    lm.position.set(-168, groundY, -155)
    lm.rotation.y = 0.36
    lm.userData.landmarkTower = true
    g.add(lm)

    // Vincom Center Landmark 81 Stepped Glazed Mall Podium (y = 0..12.5m)
    const podiumL = landmarkTubeMesh(lm, landmarkMat, 0, 0, 0, 43.0, 7.0, 43.0, 2.8, 0)
    podiumL.userData.skylineTower = true
    box(lm, darkSteel, 0, 7.15, 0, 43.4, 0.35, 43.4)
    box(lm, silver, 0, 3.6, 0, 43.3, 0.18, 43.3)
    box(lm, atriumGlow, 0, 6.8, 0, 43.25, 0.28, 43.25)

    const podiumU = landmarkTubeMesh(lm, landmarkMat, 0, 7.0, 0, 36.5, 5.5, 36.5, 2.75, 2)
    podiumU.userData.skylineTower = true
    box(lm, darkSteel, 0, 12.65, 0, 36.9, 0.35, 36.9)
    box(lm, crownLedMat, 0, 12.9, 0, 37.0, 0.18, 37.0)
    box(lm, skyGardenMat, 0, 12.8, 0, 35.4, 0.2, 35.4)

    const tubeFloors: number[][] = [
      [18, 29, 43, 34, 24, 15],
      [27, 48, 63, 56, 41, 22],
      [38, 61, 79, 81, 66, 35],
      [32, 53, 75, 72, 58, 28],
      [23, 39, 54, 47, 36, 20],
      [14, 25, 33, 26, 19, 12]
    ]
    const colW = 5.2
    const floorH = 2.73
    const tubeW = colW * 0.992

    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 6; iz++) {
        const fl = tubeFloors[ix][iz]
        const h = fl * floorH
        const ox = (ix - 2.5) * colW
        const oz = (iz - 2.5) * colW
        const shaft = landmarkTubeMesh(lm, landmarkMat, ox, 0, oz, tubeW, h, tubeW, floorH, ix * 6 + iz)
        shaft.userData.skylineTower = true

        // Dark glass roof-garden parapet & signature ice-cyan LED setback rim (no grey concrete slabs)
        box(lm, darkSteel, ox, h + 0.42, oz, colW * 0.99, 0.85, colW * 0.99)
        box(lm, crownLedMat, ox, h + 0.86, oz, colW * 0.995, 0.22, colW * 0.995)
        if (fl < 75) {
          box(lm, skyGardenMat, ox, h + 0.88, oz, colW * 0.76, 0.16, colW * 0.76)
        }
        if (fl >= 38 && (ix === 1 || ix === 4 || iz === 1 || iz === 4)) {
          box(lm, vertLedMat, ox + colW * 0.49, h * 0.78, oz + colW * 0.49, 0.18, h * 0.36, 0.18)
        }
      }
    }

    // SkyView Crown & Iconic Square Structural Lattice Spire above Apex Tube (2, 3) -> 272.5m
    const sx = (2 - 2.5) * colW
    const sz = (3 - 2.5) * colW
    const hApex = 81 * floorH // 221.13m
    const spireLo = landmarkTubeMesh(lm, landmarkMat, sx, hApex, sz, colW * 0.76, 27.37, colW * 0.76, floorH, 2)
    spireLo.userData.skylineTower = true
    for (let ry = hApex + 4.5; ry <= 248.5; ry += 4.5) {
      box(lm, silver, sx, ry, sz, colW * 0.78, 0.28, colW * 0.78)
    }
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        box(lm, vertLedMat, sx + cx * colW * 0.38, hApex + 13.7, sz + cz * colW * 0.38, 0.18, 27.4, 0.18)
      }
    }

    const spireHi = landmarkTubeMesh(lm, landmarkMat, sx, 248.5, sz, colW * 0.48, 18.0, colW * 0.48, floorH, 0)
    spireHi.userData.skylineTower = true
    for (let ry = 252.5; ry <= 266.5; ry += 4.5) {
      box(lm, silver, sx, ry, sz, colW * 0.5, 0.24, colW * 0.5)
    }
    box(lm, darkSteel, sx, 266.6, sz, colW * 0.5, 0.32, colW * 0.5)
    rod(lm, silver, sx, 266.5, sz, sx, 272.5, sz, 0.34, 8)
    box(lm, beaconMat, sx, 272.7, sz, 0.75, 0.85, 0.75)
  }

  // Bitexco Financial Tower (District 1 — tapering elliptical lotus-bud silhouette + 52F Helipad disk)
  {
    const bx = new T.Group()
    bx.position.set(-82, groundY, -285)
    bx.rotation.y = 0.52
    g.add(bx)

    const cylinderGeo = new T.CylinderGeometry(6.8, 9.6, 162, 24, 1, false)
    const bUV = cylinderGeo.attributes.uv
    for (let i = 0; i < bUV.count; i++) {
      bUV.setXY(i, bUV.getX(i) * 0.5, bUV.getY(i) * 1.85)
    }
    const shaft = new T.Mesh(cylinderGeo, landmarkMat)
    shaft.scale.set(1, 1, 1.36)
    shaft.position.y = 81
    shaft.userData.skylineTower = true
    bx.add(shaft)

    // Slanted diagonal lotus crown at roof top (y ~ 162..172m)
    const crownGeo = new T.CylinderGeometry(6.8, 6.8, 12, 24, 1, false)
    const crownPos = crownGeo.attributes.position
    for (let i = 0; i < crownPos.count; i++) {
      if (crownPos.getY(i) > 0) {
        crownPos.setY(i, 6 + (crownPos.getX(i) / 6.8) * 5.2)
      }
    }
    crownGeo.computeVertexNormals()
    const crown = new T.Mesh(crownGeo, landmarkMat)
    crown.scale.set(1, 1, 1.36)
    crown.position.y = 162
    crown.userData.skylineTower = true
    bx.add(crown)

    // 52nd-floor signature cantilevered circular helipad disk + diagonal braces
    const pad = new T.Mesh(new T.CylinderGeometry(7.4, 6.8, 1.0, 20), silver)
    pad.position.set(12.2, 118, 0)
    bx.add(pad)
    box(bx, darkSteel, 6.2, 118, 0, 12.2, 0.9, 6.2)
    rod(bx, silver, 6.8, 102, -2.1, 14.5, 117.5, -1.6, 0.34, 6)
    rod(bx, silver, 6.8, 102, 2.1, 14.5, 117.5, 1.6, 0.34, 6)
  }

  // Mid-range Vinhomes Central Park, Binh Thanh & Thao Dien High-Rises
  const midTowers: [number, number, number, number, number, number][] = [
    [-116, -68, 18, 16, 86, 0],
    [-128, -212, 18, 18, 98, 1],
    [-216, -116, 20, 18, 94, 0],
    [-224, -192, 20, 18, 108, 3],
    [-152, -42, 18, 16, 82, 3],
    [-102, -176, 19, 18, 90, 1],
    [-92, 64, 18, 18, 72, 0],
    [-142, 84, 22, 18, 84, 3],
    [-168, 225, 24, 20, 82, 1],
    [-96, 255, 22, 20, 74, 2],
    [82, -118, 18, 18, 66, 3],
    [94, -56, 20, 18, 56, 0],
    [86, 48, 20, 18, 62, 1],
    [78, 98, 20, 18, 68, 2],
    [118, 232, 24, 22, 86, 0],
    [68, 265, 22, 20, 76, 3],
    [146, -182, 24, 20, 78, 1],
    [-46, -220, 22, 20, 92, 0],
    [38, -225, 22, 20, 76, 2],
    [-18, -275, 26, 22, 104, 1],
    [62, -268, 24, 22, 82, 3],
    [-128, -248, 24, 20, 96, 2],
    // Additional East Binh Thanh & Thao Dien mid-ground infill
    [76, -148, 18, 16, 48, 2],
    [118, -112, 20, 18, 64, 0],
    [152, -74, 22, 20, 58, 1],
    [126, -18, 18, 18, 44, 3],
    [164, 24, 22, 18, 62, 0],
    [112, 64, 20, 18, 52, 2],
    [148, -135, 20, 20, 56, 3],
    [98, 14, 16, 16, 36, 1],
    [138, 72, 20, 18, 46, 0],
    [88, -86, 16, 16, 38, 2]
  ]
  for (let i = 0; i < midTowers.length; i++) {
    const [tx, tz, tw, td, th, matIdx] = midTowers[i]
    const tMat = towerMats[matIdx % towerMats.length]
    // Wider commercial base podium
    const podium = towerMesh(g, tMat, tx, groundY, tz, tw * 1.26, 11, td * 1.26, 3.6, 4.5)
    podium.userData.skylineTower = true
    const tower = towerMesh(g, tMat, tx, groundY, tz, tw, th, td)
    tower.userData.skylineTower = true
    // Stepped upper crown setback + mechanical penthouse & occasional spire
    const crown = towerMesh(g, tMat, tx, groundY + th, tz, tw * 0.72, 6.5, td * 0.72, 3.6, 4.5)
    crown.userData.skylineTower = true
    tileBox(g, concreteMat, tx, groundY + th + 8.6, tz, tw * 0.44, 4.2, td * 0.44, 5)
    if (i % 5 < 2) {
      rod(g, silver, tx, groundY + th + 10.7, tz, tx, groundY + th + 19.5, tz, 0.28, 6)
    }
  }

  // 360-degree outer metropolitan skyline ring (r = 285..470m) so horizon is completely urban
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2
    const rad = 295 + rnd() * 165
    const fx = -20 + Math.cos(a) * rad
    const fz = Math.sin(a) * rad
    const fw = 22 + rnd() * 26
    const fd = 20 + rnd() * 24
    const fh = 34 + rnd() * 78
    const tm = towerMesh(g, towerMats[i % towerMats.length], fx, groundY, fz, fw, fh, fd)
    tm.userData.skylineTower = true
  }

  woodland.finish()
}

export async function reclaimCityFor2126(root: T.Group) {
  const rnd = random(212677)
  const floodedStreet = new T.Group()
  floodedStreet.name = 'Saigon Flooded Streets'
  root.add(floodedStreet)

  const canalMat = new T.MeshStandardMaterial({
    color: 0x16443d,
    roughness: 0.16,
    metalness: 0.28
  })
  canalMat.userData.saigonRiver = true
  // Widen Saigon floodwaters across lower road basin (well below -1.6m elevated viaduct soffit)
  paving(floodedStreet, canalMat, -20, groundY + 2.6, 15, 760, 760, 16)

  const woodland = createTropicalWoodland(floodedStreet, 212688)
  const rooftops: { x: number; y: number; z: number }[] = []
  const deadTrim = paint(0x3a4046, 0.78, 0.32)

  root.traverse(o => {
    if (o instanceof T.Mesh) {
      if (o.userData.cityLamp || (o.material as T.Material | undefined)?.userData?.cityLamp) {
        o.material = deadTrim
      }
      if (o.userData.billboardFace && rnd() < 0.45) {
        o.visible = false
        return
      }
      if (o.userData.tinRoof && rnd() < 0.4) {
        o.rotation.z += (rnd() - 0.5) * 0.14
        o.position.y -= 0.12
      }
      if (o.userData.skylineTower && o.scale.y > 40 && o.scale.y < 160 && rnd() < 0.48) {
        const wp = o.getWorldPosition(new T.Vector3())
        rooftops.push({ x: wp.x, y: wp.y + o.scale.y * 0.5, z: wp.z })
      }
    }
  })

  // Dense rooftop forests & overhanging jungle vines reclaiming Binh Thanh & Vinhomes towers
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const tx = side > 0 ? range(29, 62) : range(-68, -32)
    const tz = range(-135, 95)
    const ty = groundY + 10 + Math.floor(rnd() * 5) * 3.25
    woodland.tree(tx, ty, tz, 4.2 + rnd() * 5.2, rnd() < 0.5)
  }
  for (const rt of rooftops.slice(0, 18)) {
    woodland.tree(rt.x, rt.y, rt.z, 5.5 + rnd() * 6.5, true)
  }
  // Trees erupting from exposed viaduct shoulders at +-58..180m
  for (let z = -165; z <= 165; z += 18) {
    if (Math.abs(z) < 55) continue
    for (const sx of [8.2, -24.5]) {
      woodland.tree(sx, -0.5, z + range(-3, 3), 5.0 + rnd() * 4.5, true)
    }
  }
  woodland.finish()
  await yieldPage()

  function range(a: number, b: number) {
    return a + (b - a) * rnd()
  }
}
