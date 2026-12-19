import * as T from 'three'
import { addNavZone, blockAt, type NavHole } from './nav'
import { block, box, label, paint, rod, slab } from './parts'

const concreteMat = new T.MeshStandardMaterial({
  color: 0xc4c1ba,
  roughness: 0.8,
  metalness: 0.02
})
// Normal strength 0.35 (was 0.8): at grazing sun the strong concrete
// normal map sparkled/shimmered across the big girder and plinth walls.
concreteMat.userData = { noAtlas: true, finish: 'concrete', pbr: { set: 'concrete', scale: 2.4, albedo: 0.7, normal: 0.35 } }

const darkConcreteMat = new T.MeshStandardMaterial({
  // Lightened toward concreteMat so the stacked slab layers (platform
  // floor / plinth / viaduct girder) read as one structure, not three
  // unrelated brown bands.
  color: 0xaca9a0,
  roughness: 0.84,
  metalness: 0.02
})
darkConcreteMat.userData = { noAtlas: true, finish: 'concrete', pbr: { set: 'concrete', scale: 2.4, albedo: 0.75, normal: 0.35 } }

const steel = paint(0xcdd3d8, 0.34, 0.72)
steel.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.35, normal: 0.2 } }
const columnCladMat = paint(0x262b33, 0.36, 0.55)
columnCladMat.userData.pbr = { set: 'metal', scale: 1.4, albedo: 0, rough: 0.35, normal: 0.25 }
columnCladMat.userData.noAtlas = true
// Real-photo panel face (V24-07 1F column, docs/photo-lane3.md); paint combo
// 0x262b33/0.36/0.55 is unique in src, so the shared cache is safe to tag.
// One repeat = column face 1.0 x 2.56m; lightbox stays emissive geometry.
columnCladMat.userData.photo = { set: 'column_clad', scale: [1.0, 2.56], strength: 0.9, gain: 1.45 }
const cladJointMat = paint(0x0d0f12, 0.6, 0.3)
const columnLightboxMat = new T.MeshStandardMaterial({
  color: 0xf3f5f7,
  roughness: 0.3,
  metalness: 0.0,
  emissive: 0xeef2f6,
  emissiveIntensity: 0.85
})
const darkSteel = paint(0x373e45, 0.54, 0.6)
const rubberBlack = paint(0x191d22, 0.72, 0.12)
const tactileYellow = paint(0xeab308, 0.56, 0.04)
// Real ribbed tactile tile (V24-04, docs/photo-lane3.md) on the platform
// warning strip only; stair nosings keep plain tactileYellow (atlas-eligible).
// One repeat = 0.36m strip width x 0.30m tile length, ribs along z.
const tactilePhotoMat = new T.MeshStandardMaterial({ color: 0xeab308, roughness: 0.56, metalness: 0.04 })
tactilePhotoMat.userData = {
  noAtlas: true,
  photo: { set: 'tactile', scale: [0.36, 0.3], strength: 0.9, gain: 0.95 }
}
// Red safety line inboard of the tactile strip along operating PSD (W-07)
const safetyRedLine = paint(0xc1272d, 0.55, 0.05)
const cableSteel = paint(0x7c848c, 0.36, 0.82)
const metroBlue = paint(0x0077c8, 0.4, 0.2)

const glowLED = new T.MeshStandardMaterial({
  color: 0xf8fafc,
  roughness: 0.25,
  metalness: 0.05,
  emissive: 0xf8fafc,
  emissiveIntensity: 1.35
})
glowLED.userData = { alwaysLit: true }

const throatGreen = new T.MeshStandardMaterial({
  color: 0x22c55e,
  roughness: 0.25,
  metalness: 0.1,
  emissive: 0x22c55e,
  emissiveIntensity: 1.4
})
throatGreen.userData = { alwaysLit: true }

const glassBalustrade = new T.MeshStandardMaterial({
  color: 0xa5d8ea,
  roughness: 0.09,
  metalness: 0.12,
  transparent: true,
  opacity: 0.34,
  depthWrite: false
})

// Real 2F platform floor: sand-beige large-format porcelain (sampled ≈ #c0a891 in daylight photos)
const floorMat = graniteMat('floor', 0xd6c2a8, [1.2, 0.6], true)
const edgeMat = graniteMat('edge')
const safetyCopingMat = graniteMat('edge', 0x8e9194)
// 1F concourse: warm light-grey 600×600 porcelain grid (vnx24_06/07)
const concourseFloorMat = graniteMat('floor', 0xd3ccc2, [0.6, 0.6], false)
// Ground G entrance plaza: flamed grey granite pavers (vnx24_10 ≈ #adadb2)
const plazaFloorMat = graniteMat('floor', 0xbfc0c4, [0.6, 0.6], false, 'granite')
// Real-photo floor albedo (docs/photo-lane3.md). Textures are grout-softened
// tile interiors, mirror-tiled; scale = exact multiple of the real tile size
// (2x2 tiles per repeat) and strength < 1 so the procedural 'floor' grout —
// correct grid/stagger/roughness — shows through instead of doubling seams.
floorMat.userData.photo = { set: 'floor_platform', scale: [2.4, 1.2], strength: 0.85, gain: 0.98 }
concourseFloorMat.userData.photo = { set: 'floor_concourse', scale: 1.2, strength: 0.85, gain: 0.98 }
plazaFloorMat.userData.photo = { set: 'floor_plaza', scale: 1.2, strength: 0.88, gain: 0.98 }
// 1F concourse suspended ceiling: white metal tray panels + downlights (procedural 'ceiling' finish)
const ceilingMat = new T.MeshStandardMaterial({ color: 0xeef0f0, roughness: 0.42, metalness: 0.18 })
ceilingMat.userData = { finish: 'ceiling', noAtlas: true, noAge: true }

function graniteMat(
  finish: 'floor' | 'edge',
  color = finish === 'edge' ? 0xd9dee2 : 0xe9ecee,
  tile?: [number, number],
  stagger?: boolean,
  set: 'porcelain' | 'granite' = finish === 'edge' ? 'granite' : 'porcelain'
) {
  const m = new T.MeshStandardMaterial({
    color,
    roughness: finish === 'edge' ? 0.58 : 0.5,
    metalness: 0.02
  })
  m.userData = {
    finish,
    noAtlas: true,
    tile,
    stagger,
    pbr: { set, scale: set === 'granite' ? 1.2 : 1.6, albedo: set === 'granite' ? 0.55 : 0.28, rough: 0.5, normal: 0.35 }
  }
  return m
}

function tileBoxWorld(
  parent: T.Object3D,
  mat: T.Material,
  minX: number,
  maxX: number,
  yCenter: number,
  h: number,
  minZ: number,
  maxZ: number,
  tilePitch = 3.6
) {
  const w = maxX - minX
  const d = maxZ - minZ
  if (w <= 0.005 || d <= 0.005) return null
  const x = (minX + maxX) * 0.5
  const z = (minZ + maxZ) * 0.5
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const wx = x + pos.getX(i) * w
    const py = yCenter + pos.getY(i) * h
    const wz = z + pos.getZ(i) * d
    if (ny > 0.5) uv.setXY(i, wx / tilePitch, wz / tilePitch)
    else if (nx > 0.5) uv.setXY(i, wz / tilePitch, py / tilePitch)
    else uv.setXY(i, wx / tilePitch, py / tilePitch)
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, yCenter, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function buildSlabWithHoles(
  parent: T.Object3D,
  mat: T.Material,
  minX: number,
  maxX: number,
  yCenter: number,
  h: number,
  minZ: number,
  maxZ: number,
  holes: NavHole[],
  tilePitch = 3.6
) {
  const xs = [minX, maxX]
  const zs = [minZ, maxZ]
  for (const hole of holes) {
    if (hole.minX > minX && hole.minX < maxX) xs.push(hole.minX)
    if (hole.maxX > minX && hole.maxX < maxX) xs.push(hole.maxX)
    if (hole.minZ > minZ && hole.minZ < maxZ) zs.push(hole.minZ)
    if (hole.maxZ > minZ && hole.maxZ < maxZ) zs.push(hole.maxZ)
  }
  const ux = [...new Set(xs)].sort((a, b) => a - b)
  const uz = [...new Set(zs)].sort((a, b) => a - b)

  for (let ix = 0; ix < ux.length - 1; ix++) {
    const x0 = ux[ix]
    const x1 = ux[ix + 1]
    if (x1 - x0 < 0.01) continue
    const cx = (x0 + x1) * 0.5
    for (let iz = 0; iz < uz.length - 1; iz++) {
      const z0 = uz[iz]
      const z1 = uz[iz + 1]
      if (z1 - z0 < 0.01) continue
      const cz = (z0 + z1) * 0.5
      let inside = false
      for (const hole of holes) {
        if (cx > hole.minX && cx < hole.maxX && cz > hole.minZ && cz < hole.maxZ) {
          inside = true
          break
        }
      }
      if (!inside) {
        tileBoxWorld(parent, mat, x0, x1, yCenter, h, z0, z1, tilePitch)
      }
    }
  }
}

function makeBoardingDecalMat() {
  const m = label(256, 128, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(6, 6, 244, 116)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(14, 14, 228, 100)

    // Left / right boarding chevron lanes + center alighting exit zone
    ctx.fillStyle = '#22c55e'
    for (const ax of [48, 208]) {
      ctx.beginPath()
      ctx.moveTo(ax, 28)
      ctx.lineTo(ax - 18, 56)
      ctx.lineTo(ax + 18, 56)
      ctx.closePath()
      ctx.fill()
      ctx.fillRect(ax - 7, 56, 14, 34)
    }
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(92, 24, 72, 80)
    ctx.fillStyle = '#0077c8'
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('LÊN TÀU', 128, 50)
    ctx.fillStyle = '#ef4444'
    ctx.font = 'bold 15px "DejaVu Sans", sans-serif'
    ctx.fillText('NHƯỜNG LỐI', 128, 82)
  })
  m.polygonOffset = true
  m.polygonOffsetUnits = -2
  return m
}

const boardingDecalMat = makeBoardingDecalMat()

function buildFlightStair(
  root: T.Group,
  xCenter: number,
  width: number,
  zTop: number,
  yTop: number,
  zBot: number,
  yBot: number,
  steps: number,
  addCenterRail = false
) {
  const dz = zBot - zTop
  const dy = yBot - yTop
  const run = Math.abs(dz) / steps
  const rise = Math.abs(dy) / steps
  const dir = Math.sign(dz)
  const len = Math.hypot(dz, dy)
  const angle = Math.atan2(Math.abs(dy), Math.abs(dz)) * dir

  // Sloped structural concrete waist slab beneath treads
  box(root, concreteMat, xCenter, (yTop + yBot) * 0.5 - 0.19, (zTop + zBot) * 0.5, width + 0.08, 0.24, len, angle, 0, 0)

  for (let i = 0; i < steps; i++) {
    const sy = yTop - (i + 0.5) * rise
    const sz = zTop + dir * (i + 0.5) * run
    box(root, darkConcreteMat, xCenter, sy, sz, width, rise + 0.02, run + 0.03)
    box(root, tactileYellow, xCenter, sy + rise * 0.5 + 0.004, sz + dir * (run * 0.42), width - 0.04, 0.008, 0.045)
  }

  // Side glass balustrades & brushed steel handrails
  for (const s of [-1, 1]) {
    const rx = xCenter + s * (width * 0.5 + 0.04)
    box(root, glassBalustrade, rx, (yTop + yBot) * 0.5 + 0.52, (zTop + zBot) * 0.5, 0.03, 0.96, len, angle, 0, 0)
    rod(root, steel, rx, yTop + 1.02, zTop, rx, yBot + 1.02, zBot, 0.028, 8)
    for (let p = 0; p <= 4; p++) {
      const t = p / 4
      const py = T.MathUtils.lerp(yTop, yBot, t)
      const pz = T.MathUtils.lerp(zTop, zBot, t)
      rod(root, darkSteel, rx, py, pz, rx, py + 1.02, pz, 0.022, 6)
    }
  }

  if (addCenterRail) {
    rod(root, steel, xCenter, yTop + 0.98, zTop, xCenter, yBot + 0.98, zBot, 0.026, 8)
    for (let p = 0; p <= 4; p++) {
      const t = p / 4
      const py = T.MathUtils.lerp(yTop, yBot, t)
      const pz = T.MathUtils.lerp(zTop, zBot, t)
      rod(root, steel, xCenter, py, pz, xCenter, py + 0.98, pz, 0.02, 6)
    }
  }
}

function buildEscalator(
  root: T.Group,
  xCenter: number,
  width: number,
  zTop: number,
  yTop: number,
  zBot: number,
  yBot: number
) {
  const dz = zBot - zTop
  const dy = yBot - yTop
  const dir = Math.sign(dz)
  const len = Math.hypot(dz, dy)
  const angle = Math.atan2(Math.abs(dy), Math.abs(dz)) * dir
  const halfW = width * 0.5

  // Top & bottom brushed-steel comb-plate landings + green throat marker
  for (const [lz, ly, endDir] of [
    [zTop, yTop, -dir],
    [zBot, yBot, dir]
  ] as [number, number, number][]) {
    box(root, steel, xCenter, ly - 0.005, lz + endDir * 0.35, width, 0.025, 0.72)
    box(root, tactileYellow, xCenter, ly + 0.009, lz + endDir * 0.08, width - 0.08, 0.006, 0.14)
    box(root, throatGreen, xCenter, ly + 0.012, lz + endDir * 0.2, 0.22, 0.008, 0.08)
  }

  // Structural truss box & stepped escalator treads
  box(root, darkSteel, xCenter, (yTop + yBot) * 0.5 - 0.28, (zTop + zBot) * 0.5, width, 0.42, len, angle, 0, 0)
  const steps = 26
  const stepColor = paint(0x4b5563, 0.5, 0.55)
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const ey = T.MathUtils.lerp(yTop, yBot, t) - 0.04
    const ez = T.MathUtils.lerp(zTop, zBot, t)
    box(root, stepColor, xCenter, ey, ez, width - 0.34, 0.05, 0.26)
    box(root, tactileYellow, xCenter, ey + 0.027, ez + dir * 0.1, width - 0.38, 0.006, 0.025)
  }

  // Glass balustrades & moving black rubber handrails
  for (const s of [-1, 1]) {
    const bx = xCenter + s * (halfW - 0.1)
    box(root, steel, bx - s * 0.03, (yTop + yBot) * 0.5 - 0.02, (zTop + zBot) * 0.5, 0.035, 0.28, len, angle, 0, 0)
    box(root, glassBalustrade, bx, (yTop + yBot) * 0.5 + 0.48, (zTop + zBot) * 0.5, 0.035, 0.88, len, angle, 0, 0)
    box(root, rubberBlack, bx, (yTop + yBot) * 0.5 + 0.94, (zTop + zBot) * 0.5, 0.085, 0.07, len + 0.1, angle, 0, 0)
    for (const [lz, ly, endDir] of [
      [zTop, yTop, -dir],
      [zBot, yBot, dir]
    ] as [number, number, number][]) {
      rod(root, rubberBlack, bx, ly + 0.94, lz, bx, ly + 0.94, lz + endDir * 0.42, 0.045, 8)
      rod(root, rubberBlack, bx, ly + 0.04, lz + endDir * 0.42, bx, ly + 0.94, lz + endDir * 0.42, 0.038, 8)
    }
  }
}

function buildElevatorShaft(
  root: T.Group,
  wx: number,
  wz: number,
  yBot: number,
  yTop: number,
  floorLabels: [string, string],
  renderParent: T.Group = root,
  localX = wx,
  localZ = wz
) {
  const shaftH = yTop + 3.6 - yBot
  const midY = yBot + shaftH * 0.5
  slab(renderParent, steel, localX, yBot + 0.04, localZ, 2.75, 0.08, 2.75, 0.02)
  slab(renderParent, steel, localX, yTop + 3.62, localZ, 2.75, 0.18, 2.75, 0.04)

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(renderParent, darkSteel, localX + sx * 1.26, midY, localZ + sz * 1.26, 0.13, shaftH, 0.13)
    }
  }

  // Outer laminated glass enclosure & stainless spider clamps
  box(renderParent, glassBalustrade, localX - 1.26, midY, localZ, 0.03, shaftH - 0.15, 2.38)
  box(renderParent, glassBalustrade, localX + 1.26, midY, localZ, 0.03, shaftH - 0.15, 2.38)
  box(renderParent, glassBalustrade, localX, midY, localZ + 1.26, 2.38, shaftH - 0.15, 0.03)
  box(renderParent, glassBalustrade, localX, midY, localZ - 1.26, 2.38, shaftH - 0.15, 0.03)

  // Panoramic passenger elevator cabin positioned near upper landing
  const cabY = yTop + 0.08
  for (const sx of [-1.05, 1.05]) {
    rod(renderParent, steel, localX + sx, yBot + 0.08, localZ + 0.1, localX + sx, yTop + 3.55, localZ + 0.1, 0.032, 6)
  }
  box(renderParent, darkSteel, localX, cabY, localZ + 0.1, 1.82, 0.06, 1.82)
  box(renderParent, steel, localX, cabY + 2.2, localZ + 0.1, 1.82, 0.08, 1.82)
  box(renderParent, glowLED, localX, cabY + 2.14, localZ + 0.1, 1.48, 0.02, 1.48)
  for (const sx of [-0.88, 0.88]) {
    for (const sz of [-0.88, 0.88]) {
      box(renderParent, steel, localX + sx, cabY + 1.1, localZ + 0.1 + sz, 0.055, 2.16, 0.055)
    }
  }
  rod(renderParent, cableSteel, localX - 0.75, cabY + 0.86, localZ + 0.86, localX + 0.75, cabY + 0.86, localZ + 0.86, 0.02, 8)

  // Landing doors & call plates at both bottom & top levels
  const levels: [number, string][] = [
    [yTop, floorLabels[0]],
    [yBot, floorLabels[1]]
  ]
  for (const [ly, txt] of levels) {
    box(renderParent, steel, localX - 0.34, ly + 1.12, localZ - 1.26, 0.64, 2.2, 0.05)
    box(renderParent, steel, localX + 0.34, ly + 1.12, localZ - 1.26, 0.64, 2.2, 0.05)
    box(renderParent, darkSteel, localX, ly + 2.58, localZ - 1.24, 2.42, 0.68, 0.08)
    box(renderParent, metroBlue, localX, ly + 2.28, localZ - 1.29, 2.52, 0.12, 0.03)

    box(renderParent, steel, localX + 0.88, ly + 1.14, localZ - 1.3, 0.16, 0.36, 0.02)
    box(renderParent, glowLED, localX + 0.88, ly + 1.2, localZ - 1.312, 0.05, 0.05, 0.01)
    box(renderParent, glowLED, localX + 0.88, ly + 1.08, localZ - 1.312, 0.05, 0.05, 0.01)
    const floorLed = label(128, 64, ctx => {
      ctx.fillStyle = '#090d12'
      ctx.fillRect(0, 0, 128, 64)
      ctx.fillStyle = '#fbbf24'
      ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(txt, 64, 32)
    }, 1.2)
    floorLed.userData.screen = true
    floorLed.userData.noAtlas = true
    box(renderParent, floorLed, localX + 0.88, ly + 1.85, localZ - 1.29, 0.24, 0.12, 0.01)
  }

  // Register shaft obstacle on both connected floors
  blockAt(wx, wz, 2.85, 2.85, yTop - 0.5, yTop + 2.6)
  blockAt(wx, wz, 2.85, 2.85, yBot - 0.5, yBot + 2.6)
}

function buildWellGuardrail(
  renderParent: T.Group,
  wx: number,
  wz: number,
  yBase: number,
  w: number,
  d: number,
  openSide: 'north' | 'south',
  registerCollision: boolean,
  localX = wx,
  localZ = wz
) {
  const halfW = w * 0.5
  const halfD = d * 0.5
  for (const s of [-1, 1]) {
    const rx = localX + s * halfW
    slab(renderParent, concreteMat, rx, yBase + 0.25, localZ, 0.14, 0.5, d, 0.02)
    box(renderParent, glassBalustrade, rx, yBase + 0.68, localZ, 0.03, 0.96, d - 0.1)
    rod(renderParent, steel, rx, yBase + 1.16, localZ - halfD, rx, yBase + 1.16, localZ + halfD, 0.03, 8)
    for (let pz = localZ - halfD + 0.4; pz <= localZ + halfD - 0.4; pz += 2.0) {
      rod(renderParent, darkSteel, rx, yBase + 0.4, pz, rx, yBase + 1.16, pz, 0.022, 6)
    }
    if (registerCollision) {
      blockAt(wx + s * halfW, wz, 0.18, d + 0.1, yBase - 0.5, yBase + 2.6)
    }
  }
  const backZ = openSide === 'north' ? localZ - halfD : localZ + halfD
  const wBackZ = openSide === 'north' ? wz - halfD : wz + halfD
  slab(renderParent, concreteMat, localX, yBase + 0.5, backZ, w + 0.14, 1.0, 0.16, 0.03)
  rod(renderParent, steel, localX - halfW, yBase + 1.16, backZ, localX + halfW, yBase + 1.16, backZ, 0.03, 8)
  if (registerCollision) {
    blockAt(wx, wBackZ, w + 0.2, 0.2, yBase - 0.5, yBase + 2.6)
  }
}

// operatingSide: which island edge serves an operating platform (-1 = -X
// edge, +1 = +X edge). Only that edge gets boarding decals and the red
// safety line; the closed outer platforms (ke 1/4, reserved for Line 5)
// have neither.
function buildIslandSlab(
  renderParent: T.Group,
  worldCX: number,
  width: number,
  length: number,
  holes: NavHole[],
  operatingSide: -1 | 1,
  localCX = worldCX
) {
  const halfW = width * 0.5
  const halfL = length * 0.5

  // Convert world holes to local space relative to renderParent if offset
  const dx = localCX - worldCX
  const localHoles: NavHole[] = holes.map(h => ({
    minX: h.minX + dx,
    maxX: h.maxX + dx,
    minZ: h.minZ,
    maxZ: h.maxZ
  }))

  // Granite interior deck + dark safety coping edges + under-platform plinth (punched around stair/elevator wells!)
  buildSlabWithHoles(renderParent, floorMat, localCX - (halfW - 0.4), localCX + (halfW - 0.4), -0.18, 0.36, -halfL, halfL, localHoles, 3.2)
  buildSlabWithHoles(renderParent, concreteMat, localCX - (halfW - 0.45), localCX + (halfW - 0.45), -0.82, 0.92, -halfL, halfL, localHoles, 4.5)

  for (const s of [-1, 1]) {
    // Dark granite safety coping edge (0.40m wide)
    const edgeMinX = s > 0 ? localCX + halfW - 0.4 : localCX - halfW
    const edgeMaxX = s > 0 ? localCX + halfW : localCX - halfW + 0.4
    tileBoxWorld(renderParent, safetyCopingMat, edgeMinX, edgeMaxX, -0.18, 0.36, -halfL, halfL, 2.4)
    tileBoxWorld(renderParent, edgeMat, edgeMinX, edgeMaxX, -0.45, 0.24, -halfL, halfL, 3.2)

    // Yellow tactile warning strip inboard of PSD line (x_edge ± 0.72m -> PSD at ±0.12m, tactile at ±0.72m)
    const tacX = localCX + s * (halfW - 0.72)
    box(renderParent, tactilePhotoMat, tacX, 0.005, 0, 0.36, 0.012, length - 1.2)
    // Red safety line just inboard of the tactile strip (W-07), operating edge only
    if (s === operatingSide) {
      box(renderParent, safetyRedLine, localCX + s * (halfW - 1.02), 0.006, 0, 0.08, 0.008, length - 1.2)
    }
    for (const cOff of [-0.1, -0.034, 0.034, 0.1]) {
      box(renderParent, tactileYellow, tacX + cOff, 0.012, 0, 0.016, 0.004, length - 1.6)
    }

    // 28 PSD boarding/alighting floor decals at z = -60.75 + i * 4.5,
    // operating edge only (none on closed ke 1/4)
    if (s === operatingSide) {
      const decalX = localCX + s * (halfW - 0.56)
      for (let i = 0; i < 28; i++) {
        const bz = -60.75 + i * 4.5
        box(renderParent, boardingDecalMat, decalX, 0.004, bz, 0.62, 0.004, 1.55, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0)
      }
    }

    // Slotted rainwater drainage channel inboard of tactile strip
    const drainX = localCX + s * (halfW - 1.08)
    box(renderParent, darkSteel, drainX, 0.002, 0, 0.12, 0.005, length - 2)
    for (const rs of [-0.055, 0.055]) {
      box(renderParent, steel, drainX + rs, 0.005, 0, 0.014, 0.008, length - 2)
    }
    for (let dz = -64; dz <= 64; dz += 1.0) {
      box(renderParent, steel, drainX, 0.005, dz, 0.11, 0.006, 0.025)
    }
    box(renderParent, darkSteel, localCX + s * (halfW + 0.02), -0.14, 0, 0.04, 0.08, length)
  }

  // Brushed-aluminum floor expansion joint strips every 8m (skipping holes)
  for (let z = -64; z <= 64; z += 8) {
    if (localHoles.some(h => z > h.minZ && z < h.maxZ)) continue
    box(renderParent, steel, localCX, 0.003, z, width - 0.85, 0.005, 0.048)
  }

  // Platform North & South end stainless guardrails (z = ±67.6)
  for (const sz of [-1, 1]) {
    const ez = sz * (halfL - 0.38)
    for (let x = localCX - halfW + 0.45; x <= localCX + halfW - 0.45; x += 0.9) {
      rod(renderParent, steel, x, 0, ez, x, 1.12, ez, 0.024, 6)
    }
    rod(renderParent, steel, localCX - halfW + 0.3, 1.12, ez, localCX + halfW - 0.3, 1.12, ez, 0.032, 8)
    rod(renderParent, steel, localCX - halfW + 0.3, 0.58, ez, localCX + halfW - 0.3, 0.58, ez, 0.024, 8)
  }
}

function buildViaductBoxGirder(root: T.Group, all2FHoles: NavHole[]) {
  // Continuous y = -1.28m prestressed concrete viaduct box-girder deck (x in [-27.0, +10.2], z in [-68, +68])
  buildSlabWithHoles(root, darkConcreteMat, -27.0, 10.2, -1.73, 0.9, -68.0, 68.0, all2FHoles, 6.0)

  // Trapezoidal concrete box-girder spine ribs under each track/platform corridor
  for (const rx of [-22.85, -10.75, -6.05, 6.05]) {
    tileBoxWorld(root, concreteMat, rx - 1.35, rx + 1.35, -2.38, 0.42, -68.0, 68.0, 6.0)
  }

  // Framing shaft collars around 2F <-> 1F stair/escalator/elevator openings through the viaduct deck
  for (const h of all2FHoles) {
    const cx = (h.minX + h.maxX) * 0.5
    const cz = (h.minZ + h.maxZ) * 0.5
    const hw = (h.maxX - h.minX) * 0.5
    const hd = (h.maxZ - h.minZ) * 0.5
    for (const s of [-1, 1]) {
      box(root, concreteMat, cx + s * (hw + 0.09), -1.1, cz, 0.18, 2.2, hd * 2 + 0.36)
    }
  }
}

function build1FConcourseAndGPlaza(root: T.Group) {
  // 1F Concourse Slab: y = -5.4m (soffit -6.05m), x in [-24.5, +7.8], z in [-56.0, +56.0]
  const concourseHoles: NavHole[] = [
    { minX: -5.32, maxX: -2.28, minZ: -46.25, maxZ: -36.0 }, // Stair #5 South (1F <-> G)
    { minX: -5.32, maxX: -2.28, minZ: 36.0, maxZ: 46.25 }, // Stair #6 North (1F <-> G)
    { minX: -10.6, maxX: -7.8, minZ: -39.4, maxZ: -36.6 } // Elevator #3 (1F <-> G)
  ]
  buildSlabWithHoles(root, concourseFloorMat, -24.5, 7.8, -5.52, 0.24, -56.0, 56.0, concourseHoles, 3.2)
  buildSlabWithHoles(root, concreteMat, -24.5, 7.8, -5.845, 0.41, -56.0, 56.0, concourseHoles, 5.0)

  // Brushed steel expansion strips on 1F concourse
  for (let z = -48; z <= 48; z += 16) {
    box(root, steel, -8.35, -5.397, z, 32.0, 0.005, 0.05)
  }

  // 1F Perimeter safety glass/louver railings with OPEN 3.6m portals at z in [-16.0, -12.4] on BOTH East & West sides
  for (const [edgeX, outward] of [
    [7.72, 1],
    [-24.42, -1]
  ] as [number, number][]) {
    for (const [z0, z1] of [
      [-56.0, -16.0],
      [-12.4, 56.0]
    ] as [number, number][]) {
      const len = z1 - z0
      const zMid = (z0 + z1) * 0.5
      slab(root, concreteMat, edgeX, -5.22, zMid, 0.16, 0.36, len, 0.02)
      box(root, glassBalustrade, edgeX, -4.6, zMid, 0.03, 0.92, len - 0.1)
      rod(root, steel, edgeX, -4.14, z0, edgeX, -4.14, z1, 0.03, 8)
      for (let pz = z0 + 0.5; pz <= z1 - 0.5; pz += 2.4) {
        rod(root, darkSteel, edgeX, -5.05, pz, edgeX, -4.14, pz, 0.022, 6)
      }
      // Architectural aluminum louver fascia along concourse edge
      box(root, steel, edgeX + outward * 0.12, -5.72, zMid, 0.08, 0.66, len)
      blockAt(edgeX, zMid, 0.25, len, -5.9, -2.8)
    }

    // Open 3.6m Skybridge Portal Arch Frame (z in [-16.0, -12.4])
    for (const pz of [-16.05, -12.35]) {
      box(root, darkSteel, edgeX, -3.9, pz, 0.24, 3.0, 0.18)
    }
    box(root, metroBlue, edgeX, -2.55, -14.2, 0.26, 0.42, 3.9)
  }

  // 1F North & South perimeter railings (z = -55.92 and +55.92)
  for (const [ez, zBlock] of [
    [-55.92, -55.92],
    [55.92, 55.92]
  ]) {
    slab(root, concreteMat, -8.35, -5.22, ez, 32.3, 0.36, 0.16, 0.02)
    box(root, glassBalustrade, -8.35, -4.6, ez, 32.1, 0.92, 0.03)
    rod(root, steel, -24.45, -4.14, ez, 7.75, -4.14, ez, 0.03, 8)
    box(root, steel, -8.35, -5.72, ez + Math.sign(ez) * 0.12, 32.3, 0.66, 0.08)
    blockAt(-8.35, zBlock, 32.3, 0.25, -5.9, -2.8)
  }

  // Upper 1F -> 2F portal columns (x in [-21.8, -11.8, -5.8, +4.8]) & Ground G viaduct piers (x = 0, -16.8 matching cityStreet.ts cutouts)
  const upperColXs = [-21.8, -11.8, -5.8, 4.8]
  const groundPierXs = [-16.8, 0.0]
  for (let pz = -64; pz <= 64; pz += 16) {
    const inConcourse = Math.abs(pz) <= 56
    tileBoxWorld(root, concreteMat, -25.8, 9.0, -2.45, 0.55, pz - 0.65, pz + 0.65, 5.0)
    if (inConcourse) {
      for (const px of upperColXs) {
        // Real 1F columns: square dark navy-charcoal metal cladding + inset white lightbox panels (vnx24_06/07)
        box(root, columnCladMat, px, -4.12, pz, 1.0, 2.56, 1.0)
        for (const jy of [-4.55, -3.7]) box(root, cladJointMat, px, jy, pz, 1.012, 0.012, 1.012)
        for (const s of [-1, 1]) box(root, columnLightboxMat, px, -4.18, pz + s * 0.503, 0.56, 1.5, 0.012)
        blockAt(px, pz, 1.0, 1.0, -5.9, -2.0)
      }
      tileBoxWorld(root, darkConcreteMat, -23.2, 6.2, -6.38, 0.66, pz - 0.55, pz + 0.55, 5.0)
      for (const gx of groundPierXs) {
        rod(root, concreteMat, gx, -11.2, pz, gx, -6.05, pz, 0.56, 12)
        box(root, darkConcreteMat, gx, -11.05, pz, 1.4, 0.3, 1.4)
        blockAt(gx, pz, 1.45, 1.45, -11.5, -8.5)
      }
    } else {
      for (const gx of groundPierXs) {
        rod(root, concreteMat, gx, -11.2, pz, gx, -2.18, pz, 0.58, 12)
        box(root, darkConcreteMat, gx, -11.05, pz, 1.45, 0.3, 1.45)
        blockAt(gx, pz, 1.5, 1.5, -11.5, -8.5)
      }
    }
  }

  // Ground G Under-Station Plaza sub-base apron (top at -11.205m, cleanly beneath cityStreet.ts parking paving)
  tileBoxWorld(root, plazaFloorMat, -27.5, 10.5, -11.345, 0.28, -68.0, 68.0, 4.0)

  // 1F <-> G Staircase #5 (South: x in [-5.2, -2.4], z in [-46.0, -36.0])
  buildFlightStair(root, -3.8, 2.8, -36.0, -5.4, -46.0, -11.2, 28, true)
  buildWellGuardrail(root, -3.8, -41.2, -5.4, 3.04, 10.4, 'north', false)
  blockAt(-5.32, -41.2, 0.2, 10.4, -5.9, -2.8)
  blockAt(-2.28, -41.2, 0.2, 10.4, -5.9, -2.8)
  blockAt(-3.8, -46.3, 3.1, 0.22, -5.9, -2.8)
  // Guard low-headroom under-stair zone on Ground G (keep z = -46.0 exit open to plaza)
  blockAt(-3.8, -38.75, 2.95, 5.5, -11.5, -8.6)

  // 1F <-> G Staircase #6 (North: x in [-5.2, -2.4], z in [+36.0, +46.0])
  buildFlightStair(root, -3.8, 2.8, 36.0, -5.4, 46.0, -11.2, 28, true)
  buildWellGuardrail(root, -3.8, 41.2, -5.4, 3.04, 10.4, 'south', false)
  blockAt(-5.32, 41.2, 0.2, 10.4, -5.9, -2.8)
  blockAt(-2.28, 41.2, 0.2, 10.4, -5.9, -2.8)
  blockAt(-3.8, 46.3, 3.1, 0.22, -5.9, -2.8)
  blockAt(-3.8, 38.75, 2.95, 5.5, -11.5, -8.6)

  // Glass Elevator #3 connecting 1F <-> G (at x = -9.2, z = -38.0)
  buildElevatorShaft(root, -9.2, -38.0, -11.2, -5.4, ['1F', 'G'])

  // Register 1F Concourse & G Plaza NavZones + Stair #5 & #6 NavZones
  addNavZone({
    id: '1f-concourse',
    labelVi: 'Sảnh vé 1F · Ga Tân Cảng',
    labelEn: '1F Ticket Concourse',
    minX: -24.3,
    maxX: 7.6,
    minZ: -55.8,
    maxZ: 55.8,
    y0: -5.4,
    y1: -5.4,
    holes: [
      { minX: -1.92, maxX: 1.92, minZ: -20.45, maxZ: -15.6 },
      { minX: -1.92, maxX: 1.92, minZ: 15.6, maxZ: 20.45 },
      { minX: -18.72, maxX: -14.88, minZ: -20.45, maxZ: -15.6 },
      { minX: -17.72, maxX: -15.88, minZ: 15.6, maxZ: 20.45 },
      { minX: -1.42, maxX: 1.42, minZ: -1.42, maxZ: 1.42 },
      { minX: -18.22, maxX: -15.38, minZ: -1.42, maxZ: 1.42 },
      { minX: -10.6, maxX: -7.8, minZ: -39.4, maxZ: -36.6 },
      { minX: -5.32, maxX: -2.28, minZ: -46.25, maxZ: -36.05 },
      { minX: -5.32, maxX: -2.28, minZ: 36.05, maxZ: 46.25 }
    ]
  })

  // Threshold bridges linking 1F Concourse cleanly to East & West Skybridge portals
  addNavZone({
    id: '1f-skybridge-portal-east',
    labelVi: 'Cửa Cầu bộ hành Đông',
    labelEn: 'East Skybridge Portal',
    minX: 7.4,
    maxX: 8.1,
    minZ: -15.9,
    maxZ: -12.5,
    y0: -5.4,
    y1: -5.4
  })
  addNavZone({
    id: '1f-skybridge-portal-west',
    labelVi: 'Cửa Cầu bộ hành Tây',
    labelEn: 'West Skybridge Portal',
    minX: -24.8,
    maxX: -24.1,
    minZ: -15.9,
    maxZ: -12.5,
    y0: -5.4,
    y1: -5.4
  })

  addNavZone({
    id: 'stair-5-south',
    labelVi: 'Thang bộ #5 (1F ⇄ G)',
    labelEn: 'Staircase #5 (1F ⇄ G)',
    minX: -5.2,
    maxX: -2.4,
    minZ: -46.1,
    maxZ: -35.95,
    y0: -11.2,
    y1: -5.4,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'stair-6-north',
    labelVi: 'Thang bộ #6 (1F ⇄ G)',
    labelEn: 'Staircase #6 (1F ⇄ G)',
    minX: -5.2,
    maxX: -2.4,
    minZ: 35.95,
    maxZ: 46.1,
    y0: -5.4,
    y1: -11.2,
    slopeAxis: 'z'
  })

  addNavZone({
    id: 'g-station-plaza',
    labelVi: 'Quảng trường G · Ga Tân Cảng',
    labelEn: 'Ground G Station Plaza',
    minX: -27.5,
    maxX: 10.5,
    minZ: -66.0,
    maxZ: 66.0,
    y0: -11.2,
    y1: -11.2,
    holes: [
      { minX: -5.32, maxX: -2.28, minZ: -41.5, maxZ: -36.0 },
      { minX: -5.32, maxX: -2.28, minZ: 36.0, maxZ: 41.5 },
      { minX: -10.6, maxX: -7.8, minZ: -39.4, maxZ: -36.6 }
    ]
  })
}

export function buildDeck(root: T.Group) {
  const platAHoles: NavHole[] = [
    { minX: -1.92, maxX: 1.92, minZ: -20.5, maxZ: -8.55 },
    { minX: -1.92, maxX: 1.92, minZ: 8.55, maxZ: 20.5 },
    { minX: -1.42, maxX: 1.42, minZ: -1.42, maxZ: 1.42 }
  ]
  const platBHoles: NavHole[] = [
    { minX: -18.72, maxX: -14.88, minZ: -20.5, maxZ: -8.55 },
    { minX: -17.72, maxX: -15.88, minZ: 8.55, maxZ: 20.5 },
    { minX: -18.22, maxX: -15.38, minZ: -1.42, maxZ: 1.42 }
  ]

  // 2F Platform A (East Island: x = 0, w = 8.7m, l = 136m)
  buildIslandSlab(root, 0, 8.7, 136.0, platAHoles, -1) // ke 2 operating (-X edge), ke 1 closed

  // Continuous y = -1.28m prestressed concrete viaduct box-girder deck across all 4 tracks & both islands
  buildViaductBoxGirder(root, [...platAHoles, ...platBHoles])

  // 1F suspended white metal-panel ceiling with round downlights (real concourse, vnx24_06/07) at y = -2.88
  const ceilingHoles = [...platAHoles, ...platBHoles].map(h => ({
    minX: h.minX - 0.12,
    maxX: h.maxX + 0.12,
    minZ: h.minZ - 0.12,
    maxZ: h.maxZ + 0.12
  }))
  buildSlabWithHoles(root, ceilingMat, -24.4, 7.7, -2.88, 0.05, -55.9, 55.9, ceilingHoles, 3.2)

  // Platform A Vertical Circulation (2F <-> 1F): Stair #1 & #2, Escalator #1 & #2, Elevator #1
  buildFlightStair(root, -0.95, 1.56, -8.5, 0.0, -20.5, -5.4, 26)
  buildEscalator(root, 0.95, 1.56, -8.5, 0.0, -20.5, -5.4)
  buildWellGuardrail(root, 0, -14.55, 0.0, 3.74, 12.1, 'north', true)
  rod(root, steel, 0, 1.05, -20.5, 0, 1.05, -8.5, 0.026, 8)
  blockAt(0, -14.5, 0.14, 12.0, -0.5, 2.6)
  // Low-headroom 1F barrier under Platform A South stair flight
  buildWellGuardrail(root, 0, -18.0, -5.4, 3.74, 4.9, 'south', false)
  blockAt(-1.87, -18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(1.87, -18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(0, -15.55, 3.85, 0.2, -5.9, -3.0)

  buildFlightStair(root, 0.95, 1.56, 8.5, 0.0, 20.5, -5.4, 26)
  buildEscalator(root, -0.95, 1.56, 8.5, 0.0, 20.5, -5.4)
  buildWellGuardrail(root, 0, 14.55, 0.0, 3.74, 12.1, 'south', true)
  rod(root, steel, 0, 1.05, 8.5, 0, 1.05, 20.5, 0.026, 8)
  blockAt(0, 14.5, 0.14, 12.0, -0.5, 2.6)
  buildWellGuardrail(root, 0, 18.0, -5.4, 3.74, 4.9, 'north', false)
  blockAt(-1.87, 18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(1.87, 18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(0, 15.55, 3.85, 0.2, -5.9, -3.0)

  buildElevatorShaft(root, 0, 0, -5.4, 0.0, ['2F', '1F'])

  // 1F Concourse & Ground G Plaza + Stairs #5/#6 + Elevator #3
  build1FConcourseAndGPlaza(root)

  // Register 2F Platform A & Platform A <-> 1F Stair/Escalator NavZones
  addNavZone({
    id: '2f-platform-a',
    labelVi: 'Ke ga 2F · Sân ga A',
    labelEn: '2F Platform A',
    minX: -4.16,
    maxX: 4.16,
    minZ: -67.4,
    maxZ: 67.4,
    y0: 0,
    y1: 0,
    holes: platAHoles
  })
  addNavZone({
    id: 'stair-1-a-south',
    labelVi: 'Thang bộ #1 (2F ⇄ 1F)',
    labelEn: 'Staircase #1 (2F ⇄ 1F)',
    minX: -1.78,
    maxX: -0.08,
    minZ: -20.55,
    maxZ: -8.45,
    y0: -5.4,
    y1: 0.0,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'esc-1-a-south',
    labelVi: 'Thang cuốn #1 (2F ⇄ 1F)',
    labelEn: 'Escalator #1 (2F ⇄ 1F)',
    minX: 0.08,
    maxX: 1.78,
    minZ: -20.55,
    maxZ: -8.45,
    y0: -5.4,
    y1: 0.0,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'stair-2-a-north',
    labelVi: 'Thang bộ #2 (2F ⇄ 1F)',
    labelEn: 'Staircase #2 (2F ⇄ 1F)',
    minX: 0.08,
    maxX: 1.78,
    minZ: 8.45,
    maxZ: 20.55,
    y0: 0.0,
    y1: -5.4,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'esc-2-a-north',
    labelVi: 'Thang cuốn #2 (2F ⇄ 1F)',
    labelEn: 'Escalator #2 (2F ⇄ 1F)',
    minX: -1.78,
    maxX: -0.08,
    minZ: 8.45,
    maxZ: 20.55,
    y0: 0.0,
    y1: -5.4,
    slopeAxis: 'z'
  })
  // Keep legacy block list synced with elevator shaft on Platform A
  block(0, 0, 2.85, 2.85)
}

export function opposite(root: T.Group) {
  const opp = new T.Group()
  opp.position.set(-16.8, 0, 0)
  root.add(opp)

  const platBHoles: NavHole[] = [
    { minX: -18.72, maxX: -14.88, minZ: -20.5, maxZ: -8.55 },
    { minX: -17.72, maxX: -15.88, minZ: 8.55, maxZ: 20.5 },
    { minX: -18.22, maxX: -15.38, minZ: -1.42, maxZ: 1.42 }
  ]

  // 2F Platform B (West Island: x = -16.8, w = 8.7m, l = 136m)
  buildIslandSlab(opp, -16.8, 8.7, 136.0, platBHoles, 1, 0) // ke 3 operating (+X edge), ke 4 closed

  // Platform B Vertical Circulation (2F <-> 1F): Stair #3 & #4, Escalator #3, Elevator #2
  buildFlightStair(opp, -0.95, 1.56, -8.5, 0.0, -20.5, -5.4, 26)
  buildEscalator(opp, 0.95, 1.56, -8.5, 0.0, -20.5, -5.4)
  buildWellGuardrail(opp, -16.8, -14.55, 0.0, 3.74, 12.1, 'north', true, 0, -14.55)
  rod(opp, steel, 0, 1.05, -20.5, 0, 1.05, -8.5, 0.026, 8)
  blockAt(-16.8, -14.5, 0.14, 12.0, -0.5, 2.6)
  buildWellGuardrail(opp, -16.8, -18.0, -5.4, 3.74, 4.9, 'south', false, 0, -18.0)
  blockAt(-18.67, -18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(-14.93, -18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(-16.8, -15.55, 3.85, 0.2, -5.9, -3.0)

  buildFlightStair(opp, 0, 1.72, 8.5, 0.0, 20.5, -5.4, 26)
  buildWellGuardrail(opp, -16.8, 14.55, 0.0, 1.9, 12.1, 'south', true, 0, 14.55)
  buildWellGuardrail(opp, -16.8, 18.0, -5.4, 1.9, 4.9, 'north', false, 0, 18.0)
  blockAt(-17.75, 18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(-15.85, 18.0, 0.18, 4.9, -5.9, -3.0)
  blockAt(-16.8, 15.55, 2.0, 0.2, -5.9, -3.0)

  buildElevatorShaft(root, -16.8, 0, -5.4, 0.0, ['2F', '1F'], opp, 0, 0)

  // Register 2F Platform B & Platform B <-> 1F Stair/Escalator NavZones
  addNavZone({
    id: '2f-platform-b',
    labelVi: 'Ke ga 2F · Sân ga B',
    labelEn: '2F Platform B',
    minX: -20.96,
    maxX: -12.64,
    minZ: -67.4,
    maxZ: 67.4,
    y0: 0,
    y1: 0,
    holes: platBHoles
  })
  addNavZone({
    id: 'stair-3-b-south',
    labelVi: 'Thang bộ #3 (2F ⇄ 1F)',
    labelEn: 'Staircase #3 (2F ⇄ 1F)',
    minX: -18.58,
    maxX: -16.88,
    minZ: -20.55,
    maxZ: -8.45,
    y0: -5.4,
    y1: 0.0,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'esc-3-b-south',
    labelVi: 'Thang cuốn #3 (2F ⇄ 1F)',
    labelEn: 'Escalator #3 (2F ⇄ 1F)',
    minX: -16.72,
    maxX: -15.02,
    minZ: -20.55,
    maxZ: -8.45,
    y0: -5.4,
    y1: 0.0,
    slopeAxis: 'z'
  })
  addNavZone({
    id: 'stair-4-b-north',
    labelVi: 'Thang bộ #4 (2F ⇄ 1F)',
    labelEn: 'Staircase #4 (2F ⇄ 1F)',
    minX: -17.65,
    maxX: -15.95,
    minZ: 8.45,
    maxZ: 20.55,
    y0: 0.0,
    y1: -5.4,
    slopeAxis: 'z'
  })

  return opp
}
