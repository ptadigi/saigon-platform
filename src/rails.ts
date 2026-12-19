import * as T from 'three'
import { box, label, paint, rod, slab } from './parts'
import { normalMap, photoTexture, posterTexture, surfaceMap } from './textures'

export const PSD_COUNT = 28
export const PSD_FIRST_Z = -60.75
export const PSD_STEP_Z = 4.5
export const PSD_STOP_START_IDX = 8

const inox = paint(0xcad0d4, 0.28, 0.76)
inox.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.35, normal: 0.2 } }
const satin = paint(0x8a9298, 0.48, 0.55)
// Operating PSD frames/panels are charcoal-black, not white (W-07).
// Real-photo charcoal panel grain (W-07 lower cabinet) world-projected over
// the charcoal base; no text in the texture, so the track side never shows
// reversed lettering. Dedicated material: paint() instances are shared.
const psdPanel = new T.MeshStandardMaterial({ color: 0x23272b, roughness: 0.5, metalness: 0.35 })
psdPanel.userData = {
  noAtlas: true,
  photo: { set: 'psd_panel', scale: 0.6, strength: 0.88, gain: 1.05 }
}

// Door-leaf rail strip (W-07 seam band). Created lazily inside the build:
// module scope runs before preloadTextures(), so photoTexture() would miss.
let psdDoorMatCache: T.MeshStandardMaterial | null = null
function psdDoorMat() {
  if (!psdDoorMatCache) {
    const map = photoTexture('psd_door')
    psdDoorMatCache = new T.MeshStandardMaterial({
      map: map ?? undefined,
      color: map ? 0xffffff : 0x23272b,
      roughness: 0.46,
      metalness: 0.38
    })
    psdDoorMatCache.userData = { noAtlas: true }
  }
  return psdDoorMatCache
}
const metroBlue = paint(0x0077c8, 0.36, 0.2)
const safetyYellow = paint(0xf2b705, 0.46, 0.1)
const darkRubber = paint(0x21262b, 0.76, 0.1)
const blackHardware = paint(0x161a1e, 0.62, 0.32)
// Slab track steel is grey with light surface rust, not dark brown (V22-07/08, P1-7)
const railFoot = paint(0x4a4d4f, 0.78, 0.42)
const railWeb = paint(0x5f564d, 0.74, 0.48)
const railHead = paint(0x767c82, 0.32, 0.82)
const railTop = paint(0xc8ced3, 0.18, 0.9)
const oilSteel = paint(0x3c3f42, 0.7, 0.34)
const copperWire = paint(0x4b5560, 0.45, 0.65)
const insulatorCeramic = paint(0xcbd5e1, 0.25, 0.15)
const redStop = paint(0xd11f1b, 0.42, 0.12)

const greenLight = new T.MeshStandardMaterial({
  color: 0x4ade80,
  roughness: 0.2,
  metalness: 0.1,
  emissive: 0x4ade80,
  emissiveIntensity: 1.4
})
greenLight.userData = { alwaysLit: true }

const strobeAmber = new T.MeshStandardMaterial({
  color: 0xf59e0b,
  roughness: 0.24,
  metalness: 0.1,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.45
})
strobeAmber.userData = { alwaysLit: true }

// Operating PSD glass is near-clear, only slightly tinted (W-07)
const psdGlass = new T.MeshStandardMaterial({
  color: 0xd7e6ea,
  roughness: 0.1,
  metalness: 0.14,
  transparent: true,
  opacity: 0.25,
  depthWrite: false
})

// Generic advertising posters for fixed PSD panels (existing poster textures, no real brands)
function psdPosterMat(name: 'metro' | 'caphe') {
  const map = posterTexture(name)
  const m = new T.MeshStandardMaterial({
    map,
    color: 0xd8dee6,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.14,
    roughness: 0.34,
    metalness: 0.04
  })
  m.userData = { noAtlas: true }
  return m
}
const psdPosterMetro = psdPosterMat('metro')
const psdPosterCaphe = psdPosterMat('caphe')

const slabConcreteMat = new T.MeshStandardMaterial({
  map: surfaceMap('concrete'),
  normalMap: normalMap('concrete') ?? undefined,
  color: 0xb8bcbe,
  roughness: 0.82,
  metalness: 0.04
})
slabConcreteMat.userData = {
  noAtlas: true,
  finish: 'concrete',
  pbr: { set: 'concrete', scale: 3.6, albedo: 0.5, rough: 0.5, normal: 0.35 }
}

const plinthConcreteMat = new T.MeshStandardMaterial({
  map: surfaceMap('concrete'),
  normalMap: normalMap('concrete') ?? undefined,
  color: 0xa8adb0,
  roughness: 0.86,
  metalness: 0.05
})
plinthConcreteMat.userData = { noAtlas: true, finish: 'concrete' }

function tileBox(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilePitch = 4.0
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
    if (ny > 0.5) uv.setXY(i, px / tilePitch, pz / tilePitch)
    else if (nx > 0.5) uv.setXY(i, pz / tilePitch, py / tilePitch)
    else uv.setXY(i, px / tilePitch, py / tilePitch)
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function psdArt() {
  const doorSafety = label(256, 64, ctx => {
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('KHÔNG TỰA CỬA · DO NOT LEAN', 128, 33)
  })
  const doorBadges = Array.from({ length: 12 }, (_, idx) => {
    const car = Math.floor(idx / 4) + 1
    const doorIdx = idx % 4
    const doorCode = `${car}${['A', 'B', 'C', 'D'][doorIdx]}`
    return label(256, 96, ctx => {
      ctx.fillStyle = '#f4f7f9'
      ctx.fillRect(0, 0, 256, 96)
      ctx.fillStyle = '#0077c8'
      ctx.fillRect(0, 0, 256, 40)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`CỬA ${doorCode} · TOA ${car}`, 128, 21)
      ctx.fillStyle = '#1e293b'
      ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
      ctx.fillText(`CAR ${car} · DOOR ${doorCode}`, 128, 68)
    })
  })
  const futureBadge = label(256, 96, ctx => {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, 0, 256, 96)
    ctx.fillStyle = '#475569'
    ctx.fillRect(0, 0, 256, 40)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('KHU VỰC DỰ PHÒNG', 128, 21)
    ctx.fillStyle = '#334155'
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.fillText('6-CAR EXPANSION', 128, 68)
  })
  // Outer platform edges (ke 1/4) are not in service: doors signed as unusable (P0-1)
  const notInUseBadge = label(256, 96, ctx => {
    ctx.fillStyle = '#f4f7f9'
    ctx.fillRect(0, 0, 256, 96)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(0, 0, 256, 40)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 17px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('KHÔNG SỬ DỤNG CỬA NÀY', 128, 21)
    ctx.fillStyle = '#1e293b'
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('THIS DOOR IS NOT IN USE', 128, 68)
  })
  const stopSign = label(160, 160, ctx => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 160, 160)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(8, 8, 144, 62)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('DỪNG TÀU', 80, 40)
    ctx.fillStyle = '#111827'
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('KHẨN CẤP', 80, 102)
    ctx.font = '13px "DejaVu Sans", sans-serif'
    ctx.fillText('EMERGENCY STOP', 80, 132)
  })
  return { doorSafety, doorBadges, futureBadge, notInUseBadge, stopSign }
}

function buildPSDBay(
  parent: T.Group,
  xEdge: number,
  z: number,
  facing: number,
  index: number,
  art: ReturnType<typeof psdArt>,
  includeLeaves: boolean,
  inUse: boolean
) {
  const g = new T.Group()
  g.position.set(xEdge, 0, z)
  g.rotation.y = facing > 0 ? Math.PI / 2 : -Math.PI / 2
  parent.add(g)

  const isStopBay = index >= PSD_STOP_START_IDX && index < PSD_STOP_START_IDX + 12
  const stopIdx = index - PSD_STOP_START_IDX

  for (const dir of [-1, 1]) {
    if (includeLeaves) {
      const leaf = new T.Group()
      leaf.userData.psdLeaf = true
      leaf.userData.bayIndex = index
      g.add(leaf)

      const dx = dir * 0.46
      const glass = box(leaf, psdGlass, dx, 0.62, 0, 0.88, 0.94, 0.024)
      glass.userData.glassPane = true
      slab(leaf, psdDoorMat(), dx, 0.14, 0, 0.9, 0.14, 0.058, 0.008)
      slab(leaf, psdDoorMat(), dx, 1.14, 0, 0.9, 0.12, 0.058, 0.008)
      box(leaf, blackHardware, dx + dir * 0.42, 0.62, 0, 0.036, 0.96, 0.036)
      box(leaf, safetyYellow, dir * 0.025, 0.62, 0.018, 0.032, 0.9, 0.012)
      box(leaf, darkRubber, dir * 0.008, 0.62, 0, 0.016, 1.04, 0.048)

      if (dir === 1) {
        const strip = box(leaf, art.doorSafety, dx, 0.68, 0.021, 0.84, 0.085, 0.004)
        strip.userData.psdGraphic = true
      }
    }

    // Flanking motor & control posts/cabinets (0.55m wide each at cx = ±1.18m)
    const cx = dir * 1.18
    slab(g, psdPanel, cx, 0.625, 0, 0.54, 1.25, 0.22, 0.014)
    // Cabinet control face: same photographed charcoal panel (badge, LED and
    // stop button stay as geometry/canvas art on top; small printed decals in
    // the photos are not legible enough to extract honestly)
    box(g, psdPanel, cx, 0.625, 0.108, 0.48, 1.1, 0.008)
    box(g, darkRubber, cx, 0.03, 0, 0.56, 0.06, 0.24)
    slab(g, blackHardware, cx, 1.23, 0, 0.55, 0.05, 0.23, 0.01)
    box(g, greenLight, cx, 1.19, 0.116, 0.12, 0.016, 0.006)

    box(g, blackHardware, cx, 1.262, 0.03, 0.16, 0.022, 0.05)
    for (const bx of [-0.18, 0.18]) {
      for (const by of [0.16, 1.12]) {
        rod(g, satin, cx + bx, by, 0.114, cx + bx, by, 0.12, 0.008, 6)
      }
    }
    rod(g, satin, cx, 0.74, 0.114, cx, 0.74, 0.126, 0.016, 8)
    box(g, safetyYellow, cx - dir * 0.24, 0.44, 0.06, 0.04, 0.12, 0.03)

    if (dir === 1) {
      const badgeMat = !inUse ? art.notInUseBadge : isStopBay ? art.doorBadges[stopIdx] : art.futureBadge
      const badge = box(g, badgeMat, cx, 0.88, 0.117, 0.4, 0.15, 0.004)
      badge.userData.psdGraphic = true
      if (index % 5 === 0) {
        box(g, art.stopSign, cx, 0.55, 0.117, 0.22, 0.22, 0.004)
        rod(g, blackHardware, cx, 0.55, 0.118, cx, 0.55, 0.14, 0.04, 12)
        rod(g, redStop, cx, 0.55, 0.14, cx, 0.55, 0.17, 0.032, 12)
        box(g, inox, cx, 0.615, 0.155, 0.15, 0.008, 0.08)
        for (const s of [-1, 1]) {
          box(g, inox, cx + s * 0.075, 0.56, 0.155, 0.008, 0.11, 0.08)
        }
      }
    }
  }

  // Fixed glass panel spanning the 1.60m gap between adjacent bays (world +Z side)
  if (index < PSD_COUNT - 1) {
    const zGap = z + PSD_STEP_Z * 0.5
    slab(parent, psdPanel, xEdge, 1.22, zGap, 0.18, 0.055, 1.62, 0.01)
    slab(parent, psdPanel, xEdge, 0.13, zGap, 0.18, 0.16, 1.62, 0.01)
    box(parent, psdGlass, xEdge, 0.67, zGap, 0.03, 0.96, 1.6)
    box(parent, blackHardware, xEdge, 0.67, zGap, 0.06, 1.06, 0.06)
    // Generic advertising posters on two fixed panels per operating island edge (W-07)
    if (inUse && (index === 10 || index === 16)) {
      const poster = box(
        parent,
        index === 10 ? psdPosterMetro : psdPosterCaphe,
        xEdge + facing * 0.032,
        0.67,
        zGap,
        1.35,
        0.95,
        0.02,
        0,
        facing > 0 ? Math.PI / 2 : -Math.PI / 2,
        0
      )
      poster.userData.psdGraphic = true
    }
  }
}

function buildTrack(root: T.Group, tx: number, zMin: number, zMax: number, overhead: boolean) {
  const len = zMax - zMin
  const zMid = (zMin + zMax) * 0.5

  // Concrete slab-track bed (top y = -0.58m down to viaduct deck y = -1.28m) — NO gravel ballast!
  tileBox(root, slabConcreteMat, tx, -0.93, zMid, 2.85, 0.7, len, 4.0)

  // Recessed central slab drainage channel + slotted drain grates every 2m
  box(root, darkRubber, tx, -0.585, zMid, 0.32, 0.025, len)
  for (let dz = Math.ceil(zMin + 1); dz <= zMax - 1; dz += 2.0) {
    box(root, satin, tx, -0.576, dz, 0.28, 0.012, 0.05)
  }

  // Twin longitudinal concrete rail plinths & resilient elastomer pads (NO fishplates!)
  for (const rx of [-0.7175, 0.7175]) {
    const cx = tx + rx
    tileBox(root, plinthConcreteMat, cx, -0.555, zMid, 0.42, 0.05, len, 4.0)
    box(root, darkRubber, cx, -0.525, zMid, 0.2, 0.014, len)

    // Continuous welded 1435mm UIC60 steel rails
    box(root, railFoot, cx, -0.512, zMid, 0.142, 0.016, len)
    box(root, oilSteel, cx, -0.496, zMid, 0.092, 0.016, len)
    box(root, railWeb, cx, -0.452, zMid, 0.022, 0.072, len)
    box(root, railHead, cx, -0.408, zMid, 0.072, 0.024, len)
    box(root, railTop, cx, -0.394, zMid, 0.056, 0.008, len)
  }

  // Discrete Vossloh / Pandrol elastic rail fastener clips & concrete plinth blocks every 0.65m
  for (let z = zMin + 0.5; z <= zMax - 0.5; z += 0.65) {
    box(root, plinthConcreteMat, tx, -0.562, z, 2.25, 0.038, 0.26)
    for (const rx of [-0.7175, 0.7175]) {
      box(root, oilSteel, tx + rx, -0.522, z, 0.3, 0.016, 0.18)
      for (const side of [-1, 1]) {
        box(root, satin, tx + rx - side * 0.09, -0.5, z, 0.072, 0.016, 0.08, 0, 0, -0.22 * side)
      }
    }
  }

  // Trackside concrete signal/power cable trough, yellow CBTC balises & impedance bonds
  box(root, plinthConcreteMat, tx + (tx > -8.4 ? 1.25 : -1.25), -0.54, zMid, 0.26, 0.08, len)
  for (let z = -60; z <= 60; z += 20) {
    box(root, safetyYellow, tx, -0.535, z, 0.36, 0.05, 0.44)
  }
  for (let z = -50; z <= 50; z += 25) {
    box(root, blackHardware, tx, -0.54, z, 0.42, 0.1, 0.56)
    for (const s of [-1, 1]) {
      rod(root, copperWire, tx + s * 0.2, -0.5, z, tx + s * 0.7175, -0.49, z, 0.012, 5)
    }
  }

  if (overhead) {
    rod(root, copperWire, tx, 4.42, zMin, tx, 4.42, zMax, 0.012, 6)
    rod(root, copperWire, tx, 4.88, zMin, tx, 4.88, zMax, 0.01, 6)
    for (let z = Math.ceil(zMin / 8) * 8; z <= zMax - 2; z += 8) {
      rod(root, inox, tx, 4.42, z, tx, 4.88, z, 0.008, 5)
      rod(root, inox, tx - 0.55, 4.88, z, tx + 0.55, 4.88, z, 0.016, 6)
    }
  }
}

function buildRailSegment(root: T.Group, x0: number, z0: number, x1: number, z1: number) {
  const dx = x1 - x0
  const dz = z1 - z0
  const len = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, dz)
  const nx = Math.cos(angle)
  const nz = -Math.sin(angle)
  const cx = (x0 + x1) * 0.5
  const cz = (z0 + z1) * 0.5

  for (const offset of [-0.7175, 0.7175]) {
    const rx = cx + nx * offset
    const rz = cz + nz * offset
    box(root, railFoot, rx, -0.512, rz, 0.14, 0.016, len, 0, angle, 0)
    box(root, railWeb, rx, -0.452, rz, 0.022, 0.072, len, 0, angle, 0)
    box(root, railHead, rx, -0.408, rz, 0.072, 0.024, len, 0, angle, 0)
    box(root, railTop, rx, -0.394, rz, 0.056, 0.008, len, 0, angle, 0)
  }
}

function buildHydraulicBufferStop(root: T.Group, tx: number, z: number) {
  const g = new T.Group()
  g.position.set(tx, -0.58, z)
  root.add(g)

  // Concrete anchor block & heavy steel A-frame hydraulic buffer stop facing South (-Z)
  box(g, plinthConcreteMat, 0, 0.12, 0.65, 2.2, 0.24, 1.9)
  for (const s of [-0.72, 0.72]) {
    rod(g, darkRubber, s, 0.24, 1.35, s, 1.05, -0.25, 0.075, 8)
    rod(g, blackHardware, s, 0.24, -0.75, s, 1.05, -0.25, 0.065, 8)
    // Dual hydraulic damper cylinders + chrome piston rods
    rod(g, safetyYellow, s, 1.05, 0.55, s, 1.05, -0.22, 0.095, 10)
    rod(g, inox, s, 1.05, -0.22, s, 1.05, -0.72, 0.055, 10)
    box(g, blackHardware, s, 1.05, -0.75, 0.26, 0.34, 0.08)
  }
  // Striped yellow/black cross impact beam + LED end-of-track beacon
  box(g, safetyYellow, 0, 1.05, -0.68, 2.05, 0.32, 0.16)
  for (const sx of [-0.68, 0, 0.68]) {
    box(g, blackHardware, sx, 1.05, -0.765, 0.28, 0.32, 0.01)
  }
  const stopLamp = new T.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.2,
    metalness: 0.1,
    emissive: 0xef4444,
    emissiveIntensity: 2.2
  })
  stopLamp.userData = { alwaysLit: true }
  box(g, stopLamp, 0, 1.32, -0.68, 0.22, 0.18, 0.12)
}

function buildTurnoutsAndCrossovers(root: T.Group) {
  // Concrete viaduct spur extensions under Track 1 (+6.05) and Track 4 (-22.85) supporting z = +82m buffer stops
  for (const sx of [6.05, -22.85]) {
    tileBox(root, slabConcreteMat, sx, -1.73, 76.0, 4.2, 0.9, 16.0, 5.0)
    tileBox(root, slabConcreteMat, sx, -0.93, 76.0, 3.0, 0.7, 16.0, 4.0)
  }

  // Slim concrete plinth strips following diagonal turnout crossovers (z = +70..+106m) inside tapered viaduct
  const turnoutPairs: [number, number, number, number][] = [
    [6.05, 70.0, -6.05, 106.0],
    [-22.85, 70.0, -10.75, 106.0],
    [-6.05, 72.0, -10.75, 104.0],
    [-10.75, 72.0, -6.05, 104.0]
  ]
  for (const [x0, z0, x1, z1] of turnoutPairs) {
    const dx = x1 - x0
    const dz = z1 - z0
    const len = Math.hypot(dx, dz)
    const angle = Math.atan2(dx, dz)
    box(root, slabConcreteMat, (x0 + x1) * 0.5, -0.93, (z0 + z1) * 0.5, 2.4, 0.7, len, 0, angle, 0)
    buildRailSegment(root, x0, z0, x1, z1)
  }

  // Yellow electric point machines & frog guardrails at turnout noses
  for (const [px, pz] of [
    [7.4, 70.4],
    [-4.6, 105.5],
    [-24.2, 70.4],
    [-12.1, 105.5],
    [-4.7, 72.4],
    [-12.1, 72.4]
  ]) {
    box(root, safetyYellow, px, -0.46, pz, 0.42, 0.18, 0.85)
    rod(root, oilSteel, px, -0.48, pz, px + (px > -8.4 ? -1.4 : 1.4), -0.48, pz, 0.024, 6)
  }

  // Hydraulic buffer stops at z = +82m on Tracks 1 & 4
  buildHydraulicBufferStop(root, 6.05, 82.0)
  buildHydraulicBufferStop(root, -22.85, 82.0)
}

function buildWaysideSignal(root: T.Group, x: number, z: number, facingNorth: boolean) {
  const sig = new T.Group()
  sig.position.set(x, -0.52, z)
  sig.rotation.y = facingNorth ? Math.PI : 0
  root.add(sig)

  box(sig, satin, 0, 0.18, -0.35, 0.56, 0.52, 0.42)
  box(sig, blackHardware, 0, 0.2, -0.13, 0.46, 0.44, 0.02)
  rod(sig, inox, 0, 0.0, 0, 0, 3.55, 0, 0.065, 8)
  box(sig, blackHardware, 0, 3.45, 0.08, 0.48, 1.18, 0.14)
  box(sig, paint(0xf8fafc, 0.5, 0.1), 0, 3.45, 0.152, 0.44, 1.12, 0.008)
  box(sig, blackHardware, 0, 3.45, 0.158, 0.39, 1.07, 0.01)

  const aspects = [
    new T.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.1, emissive: 0xef4444, emissiveIntensity: 0.35 }),
    new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.1, emissive: 0xf59e0b, emissiveIntensity: 0.35 }),
    new T.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.2, metalness: 0.1, emissive: 0x22c55e, emissiveIntensity: 3.2 })
  ]
  for (let i = 0; i < 3; i++) {
    aspects[i].userData = { alwaysLit: true }
    const ay = 3.82 - i * 0.36
    rod(sig, blackHardware, 0, ay, 0.16, 0, ay, 0.36, 0.115, 12)
    box(sig, blackHardware, 0, ay + 0.09, 0.3, 0.22, 0.03, 0.24)
    rod(sig, aspects[i], 0, ay, 0.17, 0, ay, 0.22, 0.09, 12)
  }
  for (const sx of [-0.14, 0.14]) {
    rod(sig, satin, sx, 0.4, -0.14, sx, 3.3, -0.14, 0.014, 6)
  }
  for (let ry = 0.65; ry <= 3.15; ry += 0.35) {
    rod(sig, satin, -0.14, ry, -0.14, 0.14, ry, -0.14, 0.012, 5)
  }
}

export function buildRails(root: T.Group, includeStopLeaves = true) {
  const art = psdArt()

  // 4 Concrete Slab Tracks (1435mm gauge)
  buildTrack(root, 6.05, -68.0, 82.5, true) // Track 1 (East outer, +Z, buffer stop at z=+82)
  buildTrack(root, -6.05, -68.0, 108.0, true) // Track 2 (East inner, -Z)
  buildTrack(root, -10.75, -68.0, 108.0, true) // Track 3 (West inner)
  buildTrack(root, -22.85, -68.0, 82.5, true) // Track 4 (West outer, buffer stop at z=+82)

  // Rail turnouts/crossovers (z = +70..+106m) & hydraulic buffer stops (z = +82m) on Tracks 1 & 4
  buildTurnoutsAndCrossovers(root)

  // Outer viaduct acoustic parapet walls along x = +9.95 and x = -26.75 (z in [-68, +68])
  const parapetMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0xadb1b3,
    roughness: 0.82,
    metalness: 0.05
  })
  parapetMat.userData = { noAtlas: true, finish: 'concrete' }
  for (const px of [9.95, -26.75]) {
    tileBox(root, parapetMat, px, -0.52, 0, 0.34, 1.5, 136.0, 4.0)
    box(root, metroBlue, px - Math.sign(px + 8.4) * 0.18, 0.05, 0, 0.04, 0.14, 136.0)
    rod(root, inox, px, 0.48, -68, px, 0.48, 68, 0.022, 6)
    for (let pz = -66; pz <= 66; pz += 4) {
      rod(root, inox, px, 0.22, pz, px, 0.48, pz, 0.018, 6)
    }
  }

  // Grounded 1500V DC Overhead Catenary Portal Masts & Ceramic Insulators along station viaduct every 16m
  for (let z = -64; z <= 64; z += 16) {
    for (const [mastX, armTargetX] of [
      [9.65, 6.05],
      [-26.45, -22.85]
    ]) {
      rod(root, inox, mastX, -0.55, z, mastX, 5.25, z, 0.095, 8)
      rod(root, inox, mastX, 4.9, z, armTargetX, 4.9, z, 0.045, 6)
      rod(root, inox, mastX, 4.44, z, armTargetX, 4.44, z, 0.035, 6)
      rod(root, inox, mastX, 5.22, z, armTargetX, 4.9, z, 0.025, 5)
      rod(
        root,
        insulatorCeramic,
        (mastX + armTargetX) * 0.5 - 0.16,
        4.88,
        z,
        (mastX + armTargetX) * 0.5 + 0.16,
        4.88,
        z,
        0.075,
        8
      )
    }
    rod(root, inox, -10.75, 4.9, z, -10.75, 6.45, z, 0.03, 6)
    rod(root, inox, -6.05, 4.9, z, -6.05, 6.45, z, 0.03, 6)
    rod(root, insulatorCeramic, -10.75, 5.2, z, -10.75, 5.45, z, 0.065, 8)
    rod(root, insulatorCeramic, -6.05, 5.2, z, -6.05, 5.45, z, 0.065, 8)
  }

  // Wayside 3-aspect LED Metro signal masts
  buildWaysideSignal(root, 7.9, 68.8, true)
  buildWaysideSignal(root, -4.2, -68.8, false)
  buildWaysideSignal(root, -12.6, 68.8, true)
  buildWaysideSignal(root, -24.7, -68.8, false)

  // Continuous 126m PSD brushed-steel header beams & black threshold sills along all 4 platform edges
  // [x, facing, isPlatA, inUse] — inner edges (ke 2/3) operate, outer (ke 1/4) do not
  const psdEdges: [number, number, boolean, boolean][] = [
    [4.23, -1, true, false],
    [-4.23, 1, true, true],
    [-12.57, -1, false, true],
    [-21.03, 1, false, false]
  ]
  for (const [px] of psdEdges) {
    box(root, inox, px, 1.255, 0, 0.26, 0.045, 126.0)
    box(root, darkRubber, px, 0.012, 0, 0.24, 0.018, 126.0)
  }

  // 28 half-height PSD bays (1.25m high) along all 4 platform edges (z = -60.75 + i * 4.5)
  for (let i = 0; i < PSD_COUNT; i++) {
    const z = PSD_FIRST_Z + i * PSD_STEP_Z
    const isStopBay = i >= PSD_STOP_START_IDX && i < PSD_STOP_START_IDX + 12
    for (const [px, facing, , inUse] of psdEdges) {
      // Present: stop-bay leaves on operating ke 2/3 are animated in life.ts;
      // closed ke 1/4 keep static leaves. Future keeps everything static.
      const includeLeaves = includeStopLeaves || !inUse || !isStopBay
      buildPSDBay(root, px, z, facing, i, art, includeLeaves, inUse)
      box(root, strobeAmber, px, 1.29, z - 1.18, 0.06, 0.032, 0.09)
      box(root, strobeAmber, px, 1.29, z + 1.18, 0.06, 0.032, 0.09)
    }
  }
}
