import * as T from 'three'
import { batchScene } from './batch'
import { nose, trainLength } from './daylight'
import { lightMaterials } from './materials'
import { box, label, rod, slab } from './parts'
import { transit } from './transit'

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

function trainArt(unitText = 'L1-05 · T01') {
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
    ctx.fillText('BẾN THÀNH – SUỐI TIÊN', 372, 42)
    ctx.fillStyle = '#fde68a'
    ctx.font = '22px "DejaVu Sans", sans-serif'
    ctx.fillText('L1 BẾN THÀNH – SUỐI TIÊN', 372, 84)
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

  // Twin bogies resting cleanly on rail head (y = -0.42m): wheel radius = 0.21m, axle y = -0.21m
  for (const bz of [-5.8, 5.8]) {
    box(g, darkChassis, 0, -0.21, bz, 1.84, 0.2, 2.75)
    for (const sx of [-0.94, 0.94]) {
      box(g, darkSteel, sx, -0.21, bz, 0.14, 0.16, 2.45)
      rod(g, rubber, sx, -0.14, bz, sx, -0.03, bz, 0.18, 10)
    }
    for (const wz of [-0.88, 0.88]) {
      rod(g, darkChassis, -0.74, -0.21, bz + wz, 0.74, -0.21, bz + wz, 0.21, 14)
      rod(g, darkSteel, -0.84, -0.21, bz + wz, 0.84, -0.21, bz + wz, 0.09, 10)
      for (const bx of [-0.44, 0.44]) {
        rod(g, aluminum, bx - 0.025, -0.21, bz + wz, bx + 0.025, -0.21, bz + wz, 0.14, 12)
      }
      for (const sx of [-0.96, 0.96]) {
        rod(g, darkSteel, sx, -0.21, bz + wz, sx + Math.sign(sx) * 0.07, -0.21, bz + wz, 0.11, 8)
        rod(g, aluminum, sx * 0.9, -0.2, bz + wz, sx * 0.9, -0.1, bz + wz, 0.055, 8)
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
        box(parent, tintedGlass, xWall, 1.5, zMid, 0.018, 1.06, winW)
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
      box(parent, rubber, 0, 1.18, d * 9.0, 1.8, 2.24, 0.24)
    }
  }

  if (cab) cabNose(parent, carIndex === carCount - 1, art)
}

function smoothstep(x: number, a: number, b: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

type CycleSample = {
  visible: boolean
  travel: number
  speed: number
  doorOpen: number
}

// 36-second stop-and-go metro cycle:
// 0..8s stopped at 0m (doors open 0..1.1s, hold 1.1..6.7s, close 6.7..7.8s)
// 8..19s smooth zero-jerk departure (0 -> +240m)
// 19..25s offscreen
// 25..36s smooth zero-jerk arrival (-240m -> 0m)
function sampleCycle(seconds: number, shift: number): CycleSample {
  const t = (((seconds + shift) % 36) + 36) % 36
  if (t < 8) {
    let doorOpen = 1
    if (t < 1.1) doorOpen = smoothstep(t, 0, 1.1)
    else if (t > 6.7) doorOpen = 1 - smoothstep(t, 6.7, 7.8)
    return { visible: true, travel: 0, speed: 0, doorOpen }
  }
  const tAcc = 4.5
  const cruiseV = 240 / (0.5 * tAcc + (11 - tAcc))
  if (t < 19) {
    const tau = t - 8
    if (tau < tAcc) {
      const k = (Math.PI * tau) / tAcc
      const travel = cruiseV * 0.5 * (tau - (tAcc / Math.PI) * Math.sin(k))
      const speed = cruiseV * 0.5 * (1 - Math.cos(k))
      return { visible: true, travel, speed, doorOpen: 0 }
    }
    const travel = cruiseV * (0.5 * tAcc + (tau - tAcc))
    return { visible: true, travel, speed: cruiseV, doorOpen: 0 }
  }
  if (t < 25) {
    return { visible: false, travel: 260, speed: 0, doorOpen: 0 }
  }
  const rem = 36 - t
  if (rem < tAcc) {
    const k = (Math.PI * rem) / tAcc
    const distLeft = cruiseV * 0.5 * (rem - (tAcc / Math.PI) * Math.sin(k))
    const speed = cruiseV * 0.5 * (1 - Math.cos(k))
    return { visible: true, travel: -distLeft, speed, doorOpen: 0 }
  }
  const distLeft = cruiseV * (0.5 * tAcc + (rem - tAcc))
  return { visible: true, travel: -distLeft, speed: cruiseV, doorOpen: 0 }
}

async function buildThreeCarTrain(probes: T.Data3DTexture, unitText: string) {
  const shellRaw = new T.Group()
  const negRaw = new T.Group()
  const posRaw = new T.Group()
  const art = trainArt(unitText)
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

export async function passingTrain(
  scene: T.Scene,
  probes: T.Data3DTexture
): Promise<(seconds: number) => { doorOpenA: number; doorOpenB: number }> {
  const [trainA, trainB] = await Promise.all([
    buildThreeCarTrain(probes, 'L1-05 · T01'),
    buildThreeCarTrain(probes, 'L1-08 · T02')
  ])

  // Track 1 (East outer, northbound +Z) at x = +6.05m
  trainA.root.position.set(6.05, 0, 0)
  trainA.root.rotation.y = 0

  // Track 2 (West inner, southbound -Z) at x = -6.05m, rotated 180 deg so -X still faces Platform A
  trainB.root.position.set(-6.05, 0, 0)
  trainB.root.rotation.y = Math.PI

  scene.add(trainA.root, trainB.root)

  const update = (seconds: number) => {
    const stA = sampleCycle(seconds, 0)
    const stB = sampleCycle(seconds, 18)

    const zA = stA.travel
    const zB = -stB.travel

    trainA.root.visible = stA.visible
    trainA.root.position.z = zA
    const popA = -0.035 * Math.min(1, stA.doorOpen * 4)
    const slideA = 0.62 * stA.doorOpen
    trainA.negDoors.position.set(popA, 0, -slideA)
    trainA.posDoors.position.set(popA, 0, slideA)

    trainB.root.visible = stB.visible
    trainB.root.position.z = zB
    const popB = -0.035 * Math.min(1, stB.doorOpen * 4)
    const slideB = 0.62 * stB.doorOpen
    trainB.negDoors.position.set(popB, 0, -slideB)
    trainB.posDoors.position.set(popB, 0, slideB)

    // Track active/closer train for shadow span and spatial web-audio velocity
    const distA = stA.visible ? Math.abs(zA) : Infinity
    const distB = stB.visible ? Math.abs(zB) : Infinity
    if (distB <= distA && distB < Infinity) {
      nose.value = zB + trainLength * 0.5
      transit.velocity.value = stB.speed
    } else if (distA < Infinity) {
      nose.value = zA + trainLength * 0.5
      transit.velocity.value = stA.speed
    } else {
      nose.value = -160
      transit.velocity.value = 0
    }

    return { doorOpenA: stA.doorOpen, doorOpenB: stB.doorOpen }
  }

  update(0)
  return update
}
