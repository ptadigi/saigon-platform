import * as T from 'three'
import { batchScene } from './batch'
import { nose, trainLength } from './daylight'
import { lightMaterials } from './materials'
import { box, label, rod, slab } from './parts'
import { nextDepartures, sceneDayTypeAt, type Direction, sceneClock } from './schedule'
import { transit } from './transit'
import { trainAcoustics } from './audio'

function makeNoAgePaint(
  color: T.ColorRepresentation,
  roughness = 0.65,
  metalness = 0.1,
  emissiveIntensity = 0,
  alwaysLit = false
) {
  const m = new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissiveIntensity > 0 ? color : 0x000000,
    emissiveIntensity
  })
  m.userData = { noAge: true, ...(alwaysLit ? { alwaysLit: true } : {}) }
  return m
}

const aluminum = makeNoAgePaint(0xe8edf1, 0.26, 0.64)
const roofMetal = makeNoAgePaint(0xbac2c8, 0.4, 0.54)
const metroBlue = makeNoAgePaint(0x0077c8, 0.32, 0.24)
const darkChassis = makeNoAgePaint(0x252a30, 0.66, 0.5)
const darkSteel = makeNoAgePaint(0x3c444d, 0.48, 0.6)
const rubber = makeNoAgePaint(0x181c20, 0.68, 0.1)
const safetyYellow = makeNoAgePaint(0xf2b705, 0.42, 0.1)
const floorGrey = makeNoAgePaint(0x9ea7b0, 0.72, 0.08)
const seatBlue = makeNoAgePaint(0x0b5cab, 0.56, 0.04)

const warmWallMat = new T.MeshStandardMaterial({
  color: 0xf7f4ea,
  roughness: 0.44,
  metalness: 0.04,
  emissive: 0xffeacc,
  emissiveIntensity: 0.48
})
warmWallMat.userData = { noAge: true, alwaysLit: true }

const warmInterior = makeNoAgePaint(0xfff5dc, 0.28, 0.05, 2.2, true)
const doorIndicator = makeNoAgePaint(0xfbbf24, 0.22, 0.1, 1.5, true)
const headLampMat = makeNoAgePaint(0xfff5d6, 0.15, 0.08, 4.6, true)
const tailLampMat = makeNoAgePaint(0xef4444, 0.18, 0.08, 3.6, true)
const cbtcScreenA = makeNoAgePaint(0x38bdf8, 0.2, 0.1, 1.8, true)
const cbtcScreenB = makeNoAgePaint(0x0ea5e9, 0.2, 0.1, 1.5, true)
const insulatorCeramic = makeNoAgePaint(0xb45309, 0.3, 0.2)

const windscreen = new T.MeshStandardMaterial({
  color: 0x0b161e,
  roughness: 0.08,
  metalness: 0.42,
  transparent: true,
  opacity: 0.54,
  depthWrite: false
})
windscreen.userData = { noAge: true }

const tintedGlass = new T.MeshStandardMaterial({
  color: 0x183542,
  roughness: 0.1,
  metalness: 0.24,
  transparent: true,
  opacity: 0.46,
  depthWrite: false
})
tintedGlass.userData = { noAge: true }

function group(parent: T.Object3D, x: number, y: number, z: number, ry = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

function trainArt(unitText = 'L1-05 · T01', destination = 'BẾN THÀNH – SUỐI TIÊN') {
  const dest = label(640, 112, ctx => {
    ctx.fillStyle = '#070b0f'
    ctx.fillRect(0, 0, 640, 112)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(10, 10, 96, 92)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 50px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('L1', 58, 56)
    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 36px "DejaVu Sans", sans-serif'
    ctx.fillText(destination, 372, 42)
    ctx.fillStyle = '#fde68a'
    ctx.font = '22px "DejaVu Sans", sans-serif'
    ctx.fillText('L1 · GA TÂN CẢNG', 372, 84)
  }, 1.95)
  dest.userData = { ...dest.userData, noAge: true, alwaysLit: true }

  const unitId = label(256, 72, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 72)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 40px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(unitText, 128, 36)
  }, 0.85)
  unitId.userData = { ...unitId.userData, noAge: true, alwaysLit: true }

  const emblem = label(128, 128, ctx => {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(64, 64, 60, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#0077c8'
    ctx.lineWidth = 10
    ctx.stroke()
    ctx.fillStyle = '#0077c8'
    ctx.font = 'bold 54px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('M', 64, 68)
  })
  emblem.userData = { ...emblem.userData, noAge: true }

  const priority = label(192, 128, ctx => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 192, 128)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 192, 46)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('GHẾ ƯU TIÊN', 96, 23)
    ctx.fillStyle = '#1e293b'
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('PRIORITY SEAT', 96, 84)
  })
  priority.userData = { ...priority.userData, noAge: true }

  const carNums = ['1', '2', '3'].map(num => {
    const m = label(96, 96, ctx => {
      ctx.fillStyle = '#0077c8'
      ctx.fillRect(0, 0, 96, 96)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 62px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(num, 48, 50)
    })
    m.userData = { ...m.userData, noAge: true }
    return m
  })

  return { dest, unitId, emblem, priority, carNums }
}

const CAR_LEN = 18.0
const BODY_LEN = 17.84
const CAR_HALF_W = 1.44
const DOOR_ZS = [-6.75, -2.25, 2.25, 6.75]
const WALL_SPANS: [number, number, boolean][] = [
  [-8.92, -7.45, false],
  [-6.05, -2.95, true],
  [-1.55, 1.55, true],
  [2.95, 6.05, true],
  [7.45, 8.92, false]
]

function chassisAndBogies(g: T.Group, hasPantograph: boolean) {
  // Underframe sill & floor deck (floor surface y = 0.04m matching 2F platform y = 0.0m)
  box(g, darkChassis, 0, -0.07, 0, 2.74, 0.16, BODY_LEN)
  box(g, floorGrey, 0, 0.025, 0, 2.76, 0.03, BODY_LEN)
  box(g, darkSteel, 0, -0.22, 0, 2.18, 0.18, 6.8)

  // Finned VVVF propulsion inverter & auxiliary battery underframe bays
  for (const uz of [-1.85, 1.85]) {
    box(g, darkChassis, 0, -0.23, uz, 2.34, 0.22, 2.2)
    for (let fy = -0.31; fy <= -0.15; fy += 0.045) {
      box(g, darkSteel, 0, fy, uz, 2.38, 0.014, 2.12)
    }
  }

  // Twin bogies: wheel radius 0.21m, axle y=-0.18m, tread on rail head y=-0.39m
  for (const bz of [-5.8, 5.8]) {
    box(g, darkChassis, 0, -0.21, bz, 1.84, 0.2, 2.75)
    for (const sx of [-0.94, 0.94]) {
      box(g, darkSteel, sx, -0.21, bz, 0.14, 0.16, 2.45)
      rod(g, rubber, sx, -0.14, bz, sx, -0.03, bz, 0.18, 10)
    }
    for (const wz of [-0.88, 0.88]) {
      // Wheel discs on the 1435 mm gauge: tread bottom y=-0.39 rests exactly
      // on the rail head (rails.ts railTop top y=-0.39), axle y=-0.18.
      // Solid discs: rotation is not visible, so no spoke animation needed.
      rod(g, darkSteel, -0.7175, -0.18, bz + wz, 0.7175, -0.18, bz + wz, 0.07, 10)
      for (const wx of [-0.7175, 0.7175]) {
        rod(g, darkChassis, wx - 0.045, -0.18, bz + wz, wx + 0.045, -0.18, bz + wz, 0.21, 18)
        rod(g, aluminum, wx - 0.05, -0.18, bz + wz, wx + 0.05, -0.18, bz + wz, 0.075, 10)
      }
      for (const bx of [-0.44, 0.44]) {
        rod(g, aluminum, bx - 0.025, -0.18, bz + wz, bx + 0.025, -0.18, bz + wz, 0.14, 12)
      }
      for (const sx of [-0.96, 0.96]) {
        rod(g, darkSteel, sx, -0.18, bz + wz, sx + Math.sign(sx) * 0.07, -0.18, bz + wz, 0.11, 8)
        rod(g, aluminum, sx * 0.9, -0.17, bz + wz, sx * 0.9, -0.07, bz + wz, 0.055, 8)
      }
    }
  }

  // Corrugated roof ribs & dual louvered HVAC pods
  slab(g, roofMetal, 0, 2.66, 0, 2.86, 0.34, BODY_LEN, 0.15)
  for (let rx = -1.08; rx <= 1.08; rx += 0.22) {
    box(g, darkSteel, rx, 2.835, 0, 0.026, 0.016, BODY_LEN - 0.4)
  }
  for (const rz of [-3.8, 3.8]) {
    slab(g, aluminum, 0, 2.93, rz, 1.92, 0.24, 3.7, 0.08)
    box(g, darkSteel, 0, 2.95, rz, 1.66, 0.15, 3.1)
    for (let lx = -1.15; lx <= 1.15; lx += 0.24) {
      box(g, darkChassis, 0, 3.035, rz + lx, 1.54, 0.02, 0.075)
    }
  }

  if (hasPantograph) {
    box(g, darkSteel, 0, 2.87, 0, 1.44, 0.14, 1.8)
    for (const s of [-1, 1]) {
      rod(g, insulatorCeramic, s * 0.44, 2.85, -0.44, s * 0.44, 2.99, -0.44, 0.075, 8)
      rod(g, darkSteel, s * 0.28, 2.96, -0.38, s * 0.28, 3.68, 0.86, 0.036, 6)
      rod(g, darkSteel, s * 0.28, 3.68, 0.86, s * 0.28, 4.38, -0.18, 0.028, 6)
    }
    rod(g, aluminum, -0.78, 4.41, -0.24, 0.78, 4.41, -0.24, 0.026, 8)
    rod(g, aluminum, -0.78, 4.41, -0.12, 0.78, 4.41, -0.12, 0.026, 8)
  }
}

function buildDoorLeaf(parent: T.Object3D, x: number, zCenter: number, dir: -1 | 1, sideSign: -1 | 1) {
  const leaf = group(parent, x, 0, zCenter)
  const w = 0.67
  const cx = 0

  // Hollowed aluminum door leaf framing a see-through tinted safety window
  box(leaf, aluminum, cx, 0.48, 0, 0.028, 0.84, w)
  box(leaf, aluminum, cx, 2.0, 0, 0.028, 0.18, w)
  box(leaf, aluminum, cx, 1.41, -w * 0.5 + 0.055, 0.028, 1.0, 0.11)
  box(leaf, aluminum, cx, 1.41, w * 0.5 - 0.055, 0.028, 1.0, 0.11)
  box(leaf, tintedGlass, cx, 1.41, 0, 0.014, 1.0, w - 0.22)
  box(leaf, metroBlue, cx + sideSign * 0.015, 0.38, 0, 0.01, 0.3, w - 0.01)
  box(leaf, darkSteel, cx + sideSign * 0.015, 0.11, 0, 0.01, 0.22, w - 0.01)
  // Center meeting edge rubber seal & safety yellow stripe
  box(leaf, rubber, cx, 1.07, -dir * (w * 0.5 - 0.01), 0.036, 2.01, 0.022)
  box(leaf, safetyYellow, cx + sideSign * 0.016, 1.07, -dir * (w * 0.5 - 0.028), 0.008, 1.9, 0.026)
}

function cabNose(g: T.Group, lead: boolean, art: ReturnType<typeof trainArt>) {
  // Aerodynamic 2.75m bullet cab nose extending cleanly from car end z = +-8.92m to +-11.67m
  const n = group(g, 0, 0, lead ? 8.92 : -8.92, lead ? 0 : Math.PI)
  const cabWall = makeNoAgePaint(0x1e252b, 0.72, 0.25)

  // Tapered lower nose underframe & aerodynamic cowcatcher skirt (0..2.75m)
  slab(n, aluminum, 0, 0.44, 0.72, 2.82, 0.82, 1.48, 0.16)
  slab(n, aluminum, 0, 0.36, 1.88, 2.52, 0.66, 1.48, 0.18, 0.06, 0, 0)
  slab(n, aluminum, 0, 0.32, 2.45, 2.14, 0.52, 0.56, 0.18, 0.12, 0, 0)
  box(n, metroBlue, 0, 0.42, 1.65, 2.56, 0.3, 1.45)
  box(n, darkSteel, 0, 0.14, 1.9, 2.4, 0.2, 1.3)

  box(n, darkChassis, 0, -0.06, 1.08, 2.46, 0.24, 2.15)
  box(n, darkSteel, 0, -0.18, 2.32, 2.04, 0.14, 0.44, 0.22, 0, 0)
  rod(n, darkSteel, 0, -0.08, 2.28, 0, -0.08, 2.98, 0.095, 10)
  box(n, darkChassis, 0, -0.08, 3.02, 0.28, 0.24, 0.14)
  box(n, darkSteel, 0.07, -0.08, 3.1, 0.08, 0.12, 0.04)

  // Side cheeks & recessed 3D driver cab behind panoramic raked windshield
  for (const s of [-1, 1]) {
    slab(n, aluminum, s * 1.24, 1.54, 0.65, 0.36, 1.72, 1.38, 0.12, 0, s * -0.16, 0)
    box(n, tintedGlass, s * 1.26, 1.58, 0.58, 0.04, 0.82, 0.92, 0, s * -0.16, 0)
  }

  box(n, cabWall, 0, 1.42, 0.18, 2.42, 2.1, 0.08)
  box(n, warmWallMat, 0, 1.48, 0.23, 0.58, 0.9, 0.03)
  box(n, cabWall, 0, 0.94, 0.92, 2.22, 0.26, 0.72, 0.12, 0, 0)
  box(n, darkChassis, 0.5, 1.1, 1.02, 0.42, 0.18, 0.24, -0.35, 0, 0)
  box(n, cbtcScreenA, 0.42, 1.12, 1.08, 0.18, 0.12, 0.03, -0.35, 0, 0)
  box(n, cbtcScreenB, 0.62, 1.12, 1.08, 0.15, 0.12, 0.03, -0.35, 0, 0)
  rod(n, aluminum, 0.18, 1.06, 1.02, 0.18, 1.2, 1.0, 0.014, 6)
  rod(n, rubber, 0.1, 1.2, 1.0, 0.26, 1.2, 1.0, 0.02, 6)
  box(n, seatBlue, 0.5, 0.9, 0.56, 0.44, 0.14, 0.42)
  box(n, seatBlue, 0.5, 1.24, 0.38, 0.42, 0.6, 0.12)

  // Raked streamlined nose brow & laminated panoramic windscreen (rake = -0.45 rad)
  const rake = -0.45
  // Blue surround frame, black glass inset smaller than before (V24-06)
  slab(n, metroBlue, 0, 1.52, 1.54, 2.44, 1.3, 0.16, 0.08, rake, 0, 0)
  slab(n, windscreen, 0, 1.52, 1.62, 2.02, 0.94, 0.06, 0.04, rake, 0, 0)
  box(n, darkSteel, 0, 1.5, 1.66, 0.045, 1.14, 0.03, rake, 0, 0)

  // Sculpted tapered aluminum nose tip & roof brow shroud
  slab(n, aluminum, 0, 0.84, 2.18, 2.38, 0.56, 0.88, 0.18, -0.58, 0, 0)
  slab(n, aluminum, 0, 2.38, 0.56, 2.74, 0.48, 1.22, 0.18, 0.18, 0, 0)
  box(n, metroBlue, 0, 2.48, 0.36, 2.78, 0.34, 0.86, 0.1, 0, 0)

  // Front emblem & unit ID badge
  box(n, aluminum, 0, 0.76, 2.62, 0.46, 0.18, 0.02, -0.35, 0, 0)
  rod(n, art.emblem, 0, 0.76, 2.63, 0, 0.76, 2.65, 0.1, 16)
  box(n, art.unitId, -0.78, 0.82, 2.48, 0.46, 0.14, 0.02, -0.35, -0.18, 0)

  // White LED headlights (lead=true) or Red tail lights (lead=false) + upper marker beacon
  const lampMat = lead ? headLampMat : tailLampMat
  for (const s of [-1, 1]) {
    box(n, darkSteel, s * 0.84, 0.52, 2.58, 0.42, 0.17, 0.06, 0, s * -0.24, 0)
    box(n, lampMat, s * 0.84, 0.52, 2.615, 0.32, 0.11, 0.03, 0, s * -0.24, 0)
    // Articulated windshield wipers
    rod(n, rubber, s * 0.68, 1.02, 1.84, s * 0.32, 1.38, 1.68, 0.014, 6)
    rod(n, darkChassis, s * 0.32, 1.18, 1.78, s * 0.32, 1.72, 1.54, 0.01, 5)
  }
  box(n, lampMat, 0, 2.39, 1.18, 0.28, 0.07, 0.03, -0.22, 0, 0)

  // Glowing front destination board: L1 BẾN THÀNH – SUỐI TIÊN
  box(n, art.dest, 0, 2.19, 1.24, 1.48, 0.24, 0.025, -0.26, 0, 0)
}

export type TrainDoorCollector = {
  neg: T.Group
  pos: T.Group
  carZ: number
}

export function buildTrainCarriage(
  parent: T.Group,
  carIndex: number,
  carCount: number,
  art = trainArt(),
  doorCollector?: TrainDoorCollector
) {
  const cab = carIndex === 0 || carIndex === carCount - 1
  chassisAndBogies(parent, carIndex === 1)

  // Warm-lit interior ceiling & twin overhead LED strip lights (alwaysLit: true)
  box(parent, warmWallMat, 0, 2.53, 0, 2.66, 0.04, BODY_LEN - 0.14)
  box(parent, darkSteel, 0, 2.48, 0, 0.68, 0.03, BODY_LEN - 0.4)
  for (const lx of [-0.58, 0.58]) {
    rod(parent, warmInterior, lx, 2.49, -8.5, lx, 2.49, 8.5, 0.038, 6)
    rod(parent, aluminum, lx, 2.16, -8.3, lx, 2.16, 8.3, 0.016, 6)
    rod(parent, aluminum, lx * 1.4, 2.02, -8.0, lx * 1.4, 2.02, 8.0, 0.014, 6)
    for (let hz = -7.8; hz <= 7.8; hz += 0.65) {
      if (Math.abs(Math.abs(hz) - 2.25) < 0.45 || Math.abs(Math.abs(hz) - 6.75) < 0.45) continue
      box(parent, warmWallMat, lx, 2.04, hz, 0.022, 0.22, 0.022)
      box(parent, warmWallMat, lx, 1.91, hz, 0.024, 0.024, 0.11)
    }
  }

  // Interior longitudinal blue bench seats, stanchions & inner walls (strictly outside doorway openings!)
  for (const s of [-1, 1] as const) {
    const xWall = s * CAR_HALF_W
    const xInner = s * (CAR_HALF_W - 0.05)

    // Continuous header lintel above all doors and windows (y = 2.08 .. 2.64):
    // real Hitachi livery carries a thick blue band above the black window band
    box(parent, aluminum, xWall, 2.36, 0, 0.05, 0.56, BODY_LEN)
    box(parent, metroBlue, xWall + s * 0.028, 2.42, 0, 0.014, 0.42, BODY_LEN)
    box(parent, warmWallMat, xInner, 2.34, 0, 0.02, 0.48, BODY_LEN - 0.1)

    // Non-door wall segments (leaving genuine 1.40m walk-in openings at DOOR_ZS!)
    for (const [z0, z1, hasWindow] of WALL_SPANS) {
      const span = z1 - z0
      const zMid = (z0 + z1) * 0.5
      // Lower body panel: white, blue stripe, grey skirt below (T24-01)
      box(parent, aluminum, xWall, 0.47, zMid, 0.05, 0.9, span)
      box(parent, metroBlue, xWall + s * 0.028, 0.38, zMid, 0.014, 0.3, span + 0.005)
      box(parent, darkSteel, xWall + s * 0.028, 0.11, zMid, 0.014, 0.22, span + 0.005)
      box(parent, warmWallMat, xInner, 0.48, zMid, 0.02, 0.88, span - 0.04)

      if (hasWindow) {
        // Flanking doorway pillars + panoramic tinted window + center mullion
        for (const pz of [z0 + 0.14, z1 - 0.14]) {
          box(parent, aluminum, xWall, 1.5, pz, 0.05, 1.16, 0.28)
          box(parent, warmWallMat, xInner, 1.5, pz, 0.02, 1.16, 0.26)
        }
        const winW = span - 0.56
        box(parent, tintedGlass, xWall, 1.5, zMid, 0.018, 1.16, winW)
        slab(parent, rubber, xWall, 1.5, zMid, 0.036, 1.12, 0.07, 0.014)

        // Interior Metro blue passenger bench seat & modesty partitions
        box(parent, seatBlue, xInner - s * 0.26, 0.48, zMid, 0.48, 0.15, span - 0.32)
        box(parent, seatBlue, xInner - s * 0.45, 0.78, zMid, 0.11, 0.5, span - 0.32)
        for (const pz of [z0 + 0.12, z1 - 0.12]) {
          box(parent, aluminum, xInner - s * 0.26, 0.92, pz, 0.44, 1.08, 0.036)
          rod(parent, darkSteel, xInner - s * 0.52, 0.05, pz, xInner - s * 0.52, 2.48, pz, 0.02, 6)
        }
      } else {
        // End wall panel with narrow end window
        box(parent, aluminum, xWall, 1.5, zMid, 0.05, 1.16, span)
        box(parent, warmWallMat, xInner, 1.5, zMid, 0.02, 1.16, span - 0.04)
      }
    }

    // Door frames, threshold safety strips, overhead indicator LEDs, & door leaves
    for (const dz of DOOR_ZS) {
      box(parent, safetyYellow, xInner - s * 0.04, 0.044, dz, 0.14, 0.008, 1.38)
      box(parent, aluminum, xWall, 0.035, dz, 0.06, 0.03, 1.4)
      box(parent, rubber, xWall, 1.07, dz - 0.705, 0.056, 2.02, 0.028)
      box(parent, rubber, xWall, 1.07, dz + 0.705, 0.056, 2.02, 0.028)
      box(parent, doorIndicator, xWall + s * 0.03, 2.16, dz, 0.018, 0.04, 0.1)

      if (s === -1 && doorCollector) {
        // Platform A-facing animated sliding door leaves (slide +-0.62m along Z)
        buildDoorLeaf(doorCollector.neg, xWall - 0.032, doorCollector.carZ + dz - 0.345, -1, s)
        buildDoorLeaf(doorCollector.pos, xWall - 0.032, doorCollector.carZ + dz + 0.345, 1, s)
      } else {
        buildDoorLeaf(parent, xWall + s * 0.032, dz - 0.345, -1, s)
        buildDoorLeaf(parent, xWall + s * 0.032, dz + 0.345, 1, s)
      }
    }

    // Side destination display, priority decal & car number plate
    box(parent, art.dest, xWall + s * 0.032, 2.26, 0, 0.012, 0.24, 1.42)
    box(parent, art.priority, xWall + s * 0.032, 1.38, -8.15, 0.012, 0.28, 0.42)
    box(parent, art.carNums[carIndex % 3], xWall + s * 0.03, 1.85, 8.15, 0.012, 0.22, 0.22)
  }

  // End bulkheads with walk-through gangway doorway & rubber accordion bellows
  for (const d of [-1, 1]) {
    if ((carIndex === 0 && d === -1) || (carIndex === carCount - 1 && d === 1)) {
      box(parent, darkSteel, 0, 1.28, d * 8.9, 2.84, 2.48, 0.08)
    } else {
      for (const sx of [-0.94, 0.94]) {
        box(parent, darkSteel, sx, 1.28, d * 8.9, 0.96, 2.48, 0.08)
        box(parent, warmWallMat, sx, 1.28, d * 8.85, 0.92, 2.42, 0.02)
      }
      box(parent, darkSteel, 0, 2.28, d * 8.9, 0.96, 0.48, 0.08)
      if (d === 1) box(parent, rubber, 0, 1.18, 9.0, 1.8, 2.24, 0.24) // one bellows per gangway
    }
  }

  if (cab) cabNose(parent, carIndex === carCount - 1, art)
}

function smoothstep(x: number, a: number, b: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type TrainPhase = 'idle' | 'arriving' | 'dwelling' | 'departing'

export interface TrainStatus {
  phase: TrainPhase
  // Absolute scene minute of the departure this train is serving.
  departureAt: number
  doorOpen: number
  // Exact world-Z offset of the train body from its stopped position.
  // walk.ts consumes this directly (no mirrored motion profile there).
  // Optional so existing status stubs (boards.ts) stay valid; the real
  // service always provides all three.
  offsetZ?: number
  // Signed speed along the direction of travel, m/s (>= 0 in service).
  speed?: number
  // Signed acceleration along the direction of travel, m/s^2.
  acceleration?: number
}

// ---------------------------------------------------------------------------
// Train motion physics (jerk-limited S-curve, analytic piecewise).
//
// The previous smootherstep over 190 m in 8 s peaked at 44.5 m/s (160 km/h)
// with 17.1 m/s^2 acceleration and 22 m/s^3 jerk -- not a metro train.
// A Hitachi Line 1 EMU accelerates at ~0.9-1.0 m/s^2, service-brakes at
// ~0.85 m/s^2, jerk is limited to ~0.6 m/s^3 for standing passengers, and
// station-area speed stays well under the 110 km/h elevated line maximum.
// Covering the 190 m visible approach under those limits takes ~22 s
// braking in and ~21 s accelerating out; there is no honest way to keep
// the old 8 s. Dwell is 8 s (1.6 s doors opening, 4.8 s fully open,
// 1.6 s closing; leaf peak speed 0.58 m/s). Doors only move at a complete
// stop, and the train only departs with doorOpen exactly 0.
//
// Timetable anchoring: in real-clock mode the train spawns so the dwell
// ends exactly on its scheduled departure minute (joining mid-arrival if
// the visitor loads late). In the x60 preset clock, 1 real second is 1
// scene minute, so real-time motion cannot also match the compressed
// timetable: arrival starts 12 scene-minutes out and the train departs
// after its minute, as before -- motion stays physical, the clock is the
// stylised part. In the 6-minute peak headway not every departure gets
// its own visible train; a departure already in the past is never served.
// ---------------------------------------------------------------------------
const APPROACH_METRES = 190
const MAX_SPEED = 20 // m/s = 72 km/h, station-area cap (line max 110)
const MAX_ACCEL = 0.95 // m/s^2 traction
const MAX_BRAKE = 0.85 // m/s^2 service braking
const MAX_JERK = 0.65 // m/s^3
const DWELL_SECONDS = 8
const DOOR_SECONDS = 1.6
const PRESET_LEAD_MINUTES = 12

// Braking entry speed: S-curve stopping distance v^2/(2B) + v*B/(2j) = 190.
const ENTRY_SPEED =
  (-MAX_BRAKE / (2 * MAX_JERK) +
    Math.sqrt((MAX_BRAKE / (2 * MAX_JERK)) ** 2 + (2 * APPROACH_METRES) / MAX_BRAKE)) *
  MAX_BRAKE
const BRAKE_JERK_T = MAX_BRAKE / MAX_JERK
const BRAKE_CONST_T = (ENTRY_SPEED - MAX_BRAKE * BRAKE_JERK_T) / MAX_BRAKE
const ARRIVE_SECONDS = 2 * BRAKE_JERK_T + BRAKE_CONST_T

// Departure: jerk ramp to MAX_ACCEL, then constant acceleration; the
// 190 m despawn point is reached at ~19 m/s, below MAX_SPEED, so no
// cruise phase is needed inside the visible approach.
const ACCEL_JERK_T = MAX_ACCEL / MAX_JERK
const ACCEL_JERK_V = 0.5 * MAX_JERK * ACCEL_JERK_T ** 2
const ACCEL_JERK_X = (MAX_JERK * ACCEL_JERK_T ** 3) / 6
const ACCEL_CONST_T =
  (-ACCEL_JERK_V +
    Math.sqrt(ACCEL_JERK_V ** 2 + 2 * MAX_ACCEL * (APPROACH_METRES - ACCEL_JERK_X))) /
  MAX_ACCEL
const DEPART_SECONDS = ACCEL_JERK_T + ACCEL_CONST_T
const EXIT_SPEED = ACCEL_JERK_V + MAX_ACCEL * ACCEL_CONST_T

export const TRAIN_PHYSICS = {
  approachMetres: APPROACH_METRES,
  maxSpeed: MAX_SPEED,
  maxAccel: MAX_ACCEL,
  maxBrake: MAX_BRAKE,
  maxJerk: MAX_JERK,
  dwellSeconds: DWELL_SECONDS,
  doorSeconds: DOOR_SECONDS,
  arriveSeconds: ARRIVE_SECONDS,
  departSeconds: DEPART_SECONDS,
  entrySpeed: ENTRY_SPEED,
  exitSpeed: EXIT_SPEED
} as const

// Stopped-position geometry shared with PSD (life.ts/rails.ts): 12 door
// centres z=-24.75..24.75 step 4.5, identical for both directions because
// the centre set is symmetric under the Ben Thanh 180-degree turn.
export const TRAIN_DOOR_CENTRES_Z: number[] = [-CAR_LEN, 0, CAR_LEN]
  .flatMap(carZ => DOOR_ZS.map(dz => carZ + dz))
  .sort((a, b) => a - b)
export const TRAIN_BODY_HALF_WIDTH = CAR_HALF_W
export const TRAIN_TRACKS = {
  suoiTien: { x: -10.75, travelSign: 1 as const },
  benThanh: { x: -6.05, travelSign: -1 as const }
} as const
// Axle offsets from train centre: cars at -18/0/+18, bogies +-5.8,
// axles +-0.88 within each bogie.
export const TRAIN_AXLE_OFFSETS_Z: number[] = [-CAR_LEN, 0, CAR_LEN]
  .flatMap(carZ => [-5.8, 5.8].flatMap(bz => [-0.88, 0.88].map(wz => carZ + bz + wz)))
  .sort((a, b) => a - b)

export interface TrainKinematicState {
  // Signed metres along the direction of travel from the stop point:
  // -190 at spawn, 0 stopped at the PSD bays, +190 at despawn.
  travel: number
  speed: number
  acceleration: number
}

export function arrivalStateAt(t: number): TrainKinematicState {
  const tc = Math.max(0, Math.min(ARRIVE_SECONDS, t))
  const tj = BRAKE_JERK_T
  const v1 = ENTRY_SPEED - 0.5 * MAX_BRAKE * tj
  const s1 = ENTRY_SPEED * tj - (MAX_JERK * tj ** 3) / 6
  let s: number
  let v: number
  let a: number
  if (tc < tj) {
    a = -MAX_JERK * tc
    v = ENTRY_SPEED - 0.5 * MAX_JERK * tc ** 2
    s = ENTRY_SPEED * tc - (MAX_JERK * tc ** 3) / 6
  } else if (tc < tj + BRAKE_CONST_T) {
    const u = tc - tj
    a = -MAX_BRAKE
    v = v1 - MAX_BRAKE * u
    s = s1 + v1 * u - 0.5 * MAX_BRAKE * u ** 2
  } else {
    const u = tc - tj - BRAKE_CONST_T
    const v2 = 0.5 * MAX_BRAKE * tj
    const s2 = s1 + v1 * BRAKE_CONST_T - 0.5 * MAX_BRAKE * BRAKE_CONST_T ** 2
    a = -MAX_BRAKE + MAX_JERK * u
    v = v2 - MAX_BRAKE * u + 0.5 * MAX_JERK * u ** 2
    s = s2 + v2 * u - 0.5 * MAX_BRAKE * u ** 2 + (MAX_JERK * u ** 3) / 6
  }
  return { travel: s - APPROACH_METRES, speed: Math.max(0, v), acceleration: a }
}

export function departureStateAt(t: number): TrainKinematicState {
  const tc = Math.max(0, Math.min(DEPART_SECONDS, t))
  if (tc < ACCEL_JERK_T) {
    return {
      travel: (MAX_JERK * tc ** 3) / 6,
      speed: 0.5 * MAX_JERK * tc ** 2,
      acceleration: MAX_JERK * tc
    }
  }
  const u = tc - ACCEL_JERK_T
  return {
    travel: ACCEL_JERK_X + ACCEL_JERK_V * u + 0.5 * MAX_ACCEL * u ** 2,
    speed: ACCEL_JERK_V + MAX_ACCEL * u,
    acceleration: MAX_ACCEL
  }
}

export function doorOpenAt(dwellTime: number): number {
  const t = Math.max(0, Math.min(DWELL_SECONDS, dwellTime))
  if (t < DOOR_SECONDS) return smoothstep(t, 0, DOOR_SECONDS)
  if (t > DWELL_SECONDS - DOOR_SECONDS) return 1 - smoothstep(t, DWELL_SECONDS - DOOR_SECONDS, DWELL_SECONDS)
  return 1
}

export interface TrainMotionState extends TrainKinematicState {
  phase: TrainPhase
  phaseTime: number
  departureAt: number
  doorOpen: number
}

export function createTrainMotionState(): TrainMotionState {
  return {
    phase: 'idle',
    phaseTime: 0,
    departureAt: -Infinity,
    doorOpen: 0,
    travel: -APPROACH_METRES,
    speed: 0,
    acceleration: 0
  }
}

const PHASE_SECONDS: Record<Exclude<TrainPhase, 'idle'>, number> = {
  arriving: ARRIVE_SECONDS,
  dwelling: DWELL_SECONDS,
  departing: DEPART_SECONDS
}

function syncMotionKinematics(m: TrainMotionState): void {
  if (m.phase === 'arriving') {
    Object.assign(m, arrivalStateAt(m.phaseTime))
    m.doorOpen = 0
  } else if (m.phase === 'dwelling') {
    m.travel = 0
    m.speed = 0
    m.acceleration = 0
    m.doorOpen = doorOpenAt(m.phaseTime)
  } else if (m.phase === 'departing') {
    Object.assign(m, departureStateAt(m.phaseTime))
    m.doorOpen = 0
  } else {
    m.speed = 0
    m.acceleration = 0
    m.doorOpen = 0
  }
}

// Pure state machine (no three.js objects) so scripts/test-physics-train.mjs
// can drive it. `nextDepartureAt` is the next scheduled departure at/after
// `now` in absolute scene minutes, or null when none is known.
export function stepTrainMotion(
  m: TrainMotionState,
  dt: number,
  now: number,
  nextDepartureAt: number | null,
  mode: 'real' | 'preset'
): TrainMotionState {
  if (m.phase === 'idle') {
    m.doorOpen = 0
    m.speed = 0
    m.acceleration = 0
    if (nextDepartureAt === null || !Number.isFinite(nextDepartureAt)) return m
    const remainingMinutes = nextDepartureAt - now
    const leadMinutes = mode === 'real' ? (ARRIVE_SECONDS + DWELL_SECONDS) / 60 : PRESET_LEAD_MINUTES
    // Never serve a departure that is already in the past.
    if (remainingMinutes < 0 || remainingMinutes > leadMinutes) return m
    m.departureAt = nextDepartureAt
    if (mode === 'real') {
      const remainingSeconds = remainingMinutes * 60
      if (remainingSeconds <= DWELL_SECONDS) {
        m.phase = 'dwelling'
        m.phaseTime = DWELL_SECONDS - remainingSeconds
      } else {
        m.phase = 'arriving'
        m.phaseTime = ARRIVE_SECONDS + DWELL_SECONDS - remainingSeconds
      }
    } else if (remainingMinutes <= 1.5) {
      // Boot / preset jump with a departure at hand: train at the platform,
      // doors still closed, opening over DOOR_SECONDS (no instant-open pop).
      m.phase = 'dwelling'
      m.phaseTime = 0
    } else {
      m.phase = 'arriving'
      m.phaseTime = 0
    }
    syncMotionKinematics(m)
  }

  let remaining = Number.isFinite(dt) ? Math.max(0, dt) : 0
  while (remaining > 0 && m.phase !== 'idle') {
    const phaseLeft = PHASE_SECONDS[m.phase] - m.phaseTime
    if (remaining < phaseLeft) {
      m.phaseTime += remaining
      remaining = 0
    } else {
      remaining -= phaseLeft
      m.phaseTime = 0
      m.phase =
        m.phase === 'arriving' ? 'dwelling' : m.phase === 'dwelling' ? 'departing' : 'idle'
      if (m.phase === 'idle') m.travel = APPROACH_METRES
    }
  }
  syncMotionKinematics(m)
  return m
}

interface DirectionTrain {
  dir: Direction
  root: T.Group
  negDoors: T.Group
  posDoors: T.Group
  travelSign: 1 | -1
  trackX: number
  motion: TrainMotionState
}

function stepDirectionTrain(tr: DirectionTrain, dt: number, now: number): void {
  const m = tr.motion
  let nextDepartureAt: number | null = null
  if (m.phase === 'idle') {
    const next = nextDepartures(tr.dir, now, 1, sceneDayTypeAt)
    nextDepartureAt = next.length ? next[0].at : null
  }
  stepTrainMotion(m, dt, now, nextDepartureAt, sceneClock.mode)
  tr.root.visible = m.phase !== 'idle'
  tr.root.position.z = tr.travelSign * m.travel
  const pop = -0.035 * Math.min(1, m.doorOpen * 4)
  const slide = 0.62 * m.doorOpen
  tr.negDoors.position.set(pop, 0, -slide)
  tr.posDoors.position.set(pop, 0, slide)
}

async function buildThreeCarTrain(probes: T.Data3DTexture, unitText: string, destination: string) {
  const shellRaw = new T.Group()
  const negRaw = new T.Group()
  const posRaw = new T.Group()
  const art = trainArt(unitText, destination)
  const carOffsets = [-CAR_LEN, 0, CAR_LEN]

  for (let i = 0; i < 3; i++) {
    const carZ = carOffsets[i]
    buildTrainCarriage(group(shellRaw, 0, 0, carZ), i, 3, art, {
      neg: negRaw,
      pos: posRaw,
      carZ
    })
  }

  const [shell, negDoors, posDoors] = await Promise.all([
    batchScene(shellRaw),
    batchScene(negRaw),
    batchScene(posRaw)
  ])

  const root = new T.Group()
  root.add(shell, negDoors, posDoors)

  const cloned = new Map<T.Material, T.Material>()
  root.traverse(o => {
    if (o instanceof T.Mesh) {
      o.castShadow = false
      const src = o.material as T.Material
      let mat = cloned.get(src)
      if (!mat) {
        mat = src.clone()
        mat.userData = { ...src.userData, noAge: true }
        cloned.set(src, mat)
      }
      o.material = mat
    }
  })

  lightMaterials(root, probes, true)
  return { root, negDoors, posDoors }
}

export interface TrainService {
  // dt = real seconds; now = absolute scene minutes; resync hides and
  // resets both trains (preset jump / timelapse sweep / era change).
  update: (dt: number, now: number, resync: boolean) => { doorOpenA: number; doorOpenB: number }
  status: (dir: Direction) => TrainStatus
}

export async function passingTrain(scene: T.Scene, probes: T.Data3DTexture): Promise<TrainService> {
  const [toSuoiTien, toBenThanh] = await Promise.all([
    buildThreeCarTrain(probes, 'L1-05 · T01', 'BX SUỐI TIÊN'),
    buildThreeCarTrain(probes, 'L1-08 · T02', 'BẾN THÀNH')
  ])

  // Operating inner tracks only: ke 3 (Track 3, x=-10.75) to Suoi Tien (+Z),
  // ke 2 (Track 2, x=-6.05) to Ben Thanh (-Z). Outer ke 1/4 stay empty for
  // the future Metro 5. Door leaves face the island platforms either way:
  // local -X faces Platform B for Suoi Tien; the 180-degree turn puts local
  // -X toward Platform A for Ben Thanh.
  toSuoiTien.root.position.set(TRAIN_TRACKS.suoiTien.x, 0, 0)
  toSuoiTien.root.rotation.y = 0
  toBenThanh.root.position.set(TRAIN_TRACKS.benThanh.x, 0, 0)
  toBenThanh.root.rotation.y = Math.PI
  scene.add(toSuoiTien.root, toBenThanh.root)

  const trains: DirectionTrain[] = [
    {
      dir: 'suoiTien',
      ...toSuoiTien,
      travelSign: TRAIN_TRACKS.suoiTien.travelSign,
      trackX: TRAIN_TRACKS.suoiTien.x,
      motion: createTrainMotionState()
    },
    {
      dir: 'benThanh',
      ...toBenThanh,
      travelSign: TRAIN_TRACKS.benThanh.travelSign,
      trackX: TRAIN_TRACKS.benThanh.x,
      motion: createTrainMotionState()
    }
  ]

  const update = (dt: number, now: number, resync: boolean) => {
    for (const tr of trains) {
      if (resync) {
        tr.motion = createTrainMotionState()
        tr.root.visible = false
        continue
      }
      stepDirectionTrain(tr, dt, now)
    }

    // Publish both trains for spatial audio (audio.ts owns the state
    // objects; this module only writes kinematics into them).
    trains.forEach((tr, i) => {
      const ac = trainAcoustics[i]
      ac.present = tr.motion.phase !== 'idle'
      ac.phase = tr.motion.phase
      ac.x = tr.trackX
      ac.centerZ = tr.root.position.z
      ac.dirSign = tr.travelSign
      ac.speed = tr.motion.speed
      ac.acceleration = tr.motion.acceleration
      ac.doorOpen = tr.motion.doorOpen
      ac.axleOffsetsZ = TRAIN_AXLE_OFFSETS_Z
    })

    // Track the nearer visible train for the shadow/AO span uniform.
    // nose is the front in the direction of travel; materials/optics
    // derive the tail as nose - trainLength, so the half-length offset
    // keeps both ends within ~0.75 m of the modelled 60.0 m body.
    let best: DirectionTrain | undefined
    for (const tr of trains) {
      if (!tr.root.visible) continue
      if (!best || Math.abs(tr.motion.travel) < Math.abs(best.motion.travel)) best = tr
    }
    if (best) {
      nose.value = best.root.position.z + best.travelSign * trainLength * 0.5
      transit.velocity.value = best.motion.speed
    } else {
      nose.value = -160
      transit.velocity.value = 0
    }

    return {
      doorOpenA: trains[1].motion.doorOpen, // ke 2, Platform A, to Ben Thanh
      doorOpenB: trains[0].motion.doorOpen // ke 3, Platform B, to Suoi Tien
    }
  }

  const status = (dir: Direction): TrainStatus => {
    const tr = trains.find(t => t.dir === dir)!
    return {
      phase: tr.motion.phase,
      departureAt: tr.motion.departureAt,
      doorOpen: tr.motion.doorOpen,
      offsetZ: tr.travelSign * tr.motion.travel,
      speed: tr.motion.speed,
      acceleration: tr.motion.acceleration
    }
  }

  return { update, status }
}
