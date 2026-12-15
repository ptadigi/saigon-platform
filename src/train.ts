import * as T from 'three'
import { batchScene } from './batch'
import { nose, trainLength, trainSpeed } from './daylight'
import { lightMaterials } from './materials'
import { box, label, paint, rod, slab } from './parts'

const aluminum = paint(0xe8edf1, 0.28, 0.65)
const roofMetal = paint(0xbac2c8, 0.42, 0.56)
const metroBlue = paint(0x0077c8, 0.34, 0.24)
const azureStripe = paint(0x38bdf8, 0.34, 0.25)
const darkChassis = paint(0x252a30, 0.66, 0.5)
const darkSteel = paint(0x3c444d, 0.48, 0.62)
const rubber = paint(0x181c20, 0.68, 0.1)
const interiorWhite = paint(0xf2f5f7, 0.5, 0.08)
const seatBlue = paint(0x0b5cab, 0.58, 0.04)
const warmInterior = paint(0xfff6e0, 0.35, 0.05, 1.5)
const doorIndicator = paint(0xf87171, 0.25, 0.1, 1.1)
const windscreen = new T.MeshStandardMaterial({
  color: 0x0b161e,
  roughness: 0.08,
  metalness: 0.42,
  transparent: true,
  opacity: 0.56,
  depthWrite: false
})

const tintedGlass = new T.MeshStandardMaterial({
  color: 0x16323d,
  roughness: 0.12,
  metalness: 0.26,
  transparent: true,
  opacity: 0.52,
  depthWrite: false
})

function group(parent: T.Object3D, x: number, y: number, z: number, ry = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

function trainArt() {
  const dest = label(512, 112, ctx => {
    ctx.fillStyle = '#090d10'
    ctx.fillRect(0, 0, 512, 112)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(10, 10, 106, 92)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 52px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('L1', 63, 56)
    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 48px "DejaVu Sans", sans-serif'
    ctx.fillText('BẾN THÀNH', 310, 44)
    ctx.fillStyle = '#fde68a'
    ctx.font = '24px "DejaVu Sans", sans-serif'
    ctx.fillText('Ben Thanh Terminal', 310, 88)
  }, 1.75)

  const unitId = label(256, 72, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 72)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 42px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('L1-05 · T01', 128, 36)
  }, 0.7)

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

  const carNums = ['1', '2', '3'].map(num =>
    label(96, 96, ctx => {
      ctx.fillStyle = '#0077c8'
      ctx.fillRect(0, 0, 96, 96)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 62px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(num, 48, 50)
    })
  )

  return { dest, unitId, emblem, priority, carNums }
}

function chassisAndBogies(g: T.Group, hasPantograph: boolean) {
  box(g, darkChassis, 0, -0.1, 0, 2.74, 0.26, 20.1)
  box(g, darkSteel, 0, -0.28, 0, 2.24, 0.28, 8.4)
  // Finned VVVF propulsion inverter & auxiliary battery underframe bays
  for (const uz of [-2.4, 2.4]) {
    box(g, darkChassis, 0, -0.34, uz, 2.38, 0.3, 2.6)
    for (let fy = -0.44; fy <= -0.24; fy += 0.05) {
      box(g, darkSteel, 0, fy, uz, 2.42, 0.015, 2.52)
    }
  }

  for (const bz of [-6.8, 6.8]) {
    box(g, darkChassis, 0, -0.34, bz, 1.88, 0.34, 3.1)
    for (const sx of [-0.96, 0.96]) {
      box(g, darkSteel, sx, -0.34, bz, 0.14, 0.24, 2.75)
      rod(g, rubber, sx, -0.24, bz, sx, -0.1, bz, 0.19, 10)
    }
    for (const wz of [-0.95, 0.95]) {
      rod(g, darkChassis, -0.74, -0.42, bz + wz, 0.74, -0.42, bz + wz, 0.39, 14)
      rod(g, darkSteel, -0.86, -0.42, bz + wz, 0.86, -0.42, bz + wz, 0.14, 10)
      for (const bx of [-0.46, 0.46]) {
        rod(g, aluminum, bx - 0.03, -0.42, bz + wz, bx + 0.03, -0.42, bz + wz, 0.26, 12)
      }
      for (const sx of [-0.98, 0.98]) {
        rod(g, darkSteel, sx, -0.42, bz + wz, sx + Math.sign(sx) * 0.08, -0.42, bz + wz, 0.16, 8)
        rod(g, aluminum, sx * 0.9, -0.36, bz + wz, sx * 0.9, -0.22, bz + wz, 0.065, 8)
      }
    }
  }

  // Corrugated roof ribs & dual louvered HVAC pods
  slab(g, roofMetal, 0, 2.66, 0, 2.86, 0.36, 20.1, 0.16)
  for (let rx = -1.1; rx <= 1.1; rx += 0.22) {
    box(g, darkSteel, rx, 2.845, 0, 0.028, 0.018, 19.6)
  }
  for (const rz of [-4.2, 4.2]) {
    slab(g, aluminum, 0, 2.94, rz, 1.95, 0.26, 4.1, 0.08)
    box(g, darkSteel, 0, 2.96, rz, 1.68, 0.16, 3.4)
    for (let lx = -1.3; lx <= 1.3; lx += 0.26) {
      box(g, darkChassis, 0, 3.05, rz + lx, 1.56, 0.02, 0.08)
    }
  }

  if (hasPantograph) {
    box(g, darkSteel, 0, 2.88, 0, 1.45, 0.14, 1.85)
    for (const s of [-1, 1]) {
      rod(g, paint(0xb45309, 0.3, 0.2), s * 0.45, 2.86, -0.45, s * 0.45, 3.0, -0.45, 0.075, 8)
      rod(g, darkSteel, s * 0.28, 2.96, -0.4, s * 0.28, 3.68, 0.9, 0.036, 6)
      rod(g, darkSteel, s * 0.28, 3.68, 0.9, s * 0.28, 4.38, -0.2, 0.028, 6)
    }
    rod(g, aluminum, -0.78, 4.4, -0.26, 0.78, 4.4, -0.26, 0.028, 8)
    rod(g, aluminum, -0.78, 4.4, -0.14, 0.78, 4.4, -0.14, 0.028, 8)
  }
}

function cabNose(g: T.Group, lead: boolean, art: ReturnType<typeof trainArt>) {
  const n = group(g, 0, 0, lead ? 10.02 : -10.02, lead ? 0 : Math.PI)
  const rake = -0.21
  const cabWall = paint(0x1e252b, 0.72, 0.25)
  const cbtcScreenA = paint(0x38bdf8, 0.2, 0.1, 1.8)
  const cbtcScreenB = paint(0x0ea5e9, 0.2, 0.1, 1.5)

  slab(n, metroBlue, 0, 0.36, 0.34, 2.88, 0.64, 0.46, 0.14)
  // Obstacle cowcatcher skirt + Scharfenberg automatic coupler + brake hose lines
  box(n, darkChassis, 0, -0.14, 0.26, 2.55, 0.34, 0.42)
  box(n, darkSteel, 0, -0.32, 0.4, 2.15, 0.12, 0.16, 0.25, 0, 0)
  rod(n, darkSteel, 0, -0.16, 0.44, 0, -0.16, 0.92, 0.11, 10)
  box(n, darkChassis, 0, -0.16, 0.94, 0.3, 0.26, 0.14)
  box(n, darkSteel, 0.07, -0.16, 1.02, 0.08, 0.12, 0.04)

  // Raked aerodynamic shell + deep recessed 3D driver's cab cockpit behind see-through laminated glass
  slab(n, aluminum, 0, 1.38, 0.04, 2.9, 2.38, 0.48, 0.22, rake, 0, 0)
  box(n, cabWall, 0, 1.48, -0.62, 2.56, 2.15, 0.08)
  box(n, interiorWhite, 0, 1.54, -0.57, 0.62, 0.92, 0.03)
  box(n, cabWall, 0, 0.98, 0.02, 2.38, 0.28, 0.56, 0.12, 0, 0)
  box(n, darkChassis, 0.54, 1.15, 0.14, 0.42, 0.18, 0.24, -0.35, 0, 0)
  box(n, cbtcScreenA, 0.46, 1.17, 0.18, 0.18, 0.12, 0.03, -0.35, 0, 0)
  box(n, cbtcScreenB, 0.66, 1.17, 0.18, 0.15, 0.12, 0.03, -0.35, 0, 0)
  rod(n, aluminum, 0.18, 1.1, 0.14, 0.18, 1.24, 0.12, 0.014, 6)
  rod(n, rubber, 0.1, 1.24, 0.12, 0.26, 1.24, 0.12, 0.02, 6)
  box(n, seatBlue, 0.54, 0.94, -0.28, 0.46, 0.14, 0.44)
  box(n, seatBlue, 0.54, 1.28, -0.46, 0.44, 0.62, 0.12)
  box(n, darkChassis, 0, 1.98, 0.1, 2.25, 0.12, 0.18, 0.2, 0, 0)

  slab(n, rubber, 0, 1.54, 0.28, 2.66, 1.48, 0.14, 0.09, rake, 0, 0)
  slab(n, windscreen, 0, 1.54, 0.35, 2.46, 1.12, 0.06, 0.04, rake, 0, 0)
  box(n, darkSteel, 0, 1.54, 0.39, 0.04, 1.14, 0.03, rake, 0, 0)
  box(n, aluminum, 0, 0.72, 0.49, 0.52, 0.18, 0.015, rake, 0, 0)
  rod(n, art.emblem, 0, 0.72, 0.5, 0, 0.72, 0.52, 0.1, 16)
  slab(n, aluminum, 0, 2.38, -0.02, 2.82, 0.44, 0.42, 0.16, rake * 0.6, 0, 0)

  const lampMat = lead ? paint(0xfff1c8, 0.2, 0.1, 4.8) : paint(0xdc2626, 0.2, 0.1, 3.4)
  for (const s of [-1, 1]) {
    box(n, darkSteel, s * 1.02, 0.56, 0.53, 0.46, 0.2, 0.04, 0, s * -0.18, 0)
    box(n, lampMat, s * 1.02, 0.56, 0.555, 0.36, 0.13, 0.025, 0, s * -0.18, 0)
    // Twin articulated pantograph windshield wipers
    rod(n, rubber, s * 0.72, 1.02, 0.48, s * 0.34, 1.36, 0.41, 0.014, 6)
    rod(n, darkChassis, s * 0.34, 1.18, 0.43, s * 0.34, 1.72, 0.34, 0.01, 5)
  }
  box(n, art.dest, 0, 2.28, 0.16, 1.42, 0.25, 0.02, rake * 0.65, 0, 0)
  box(n, art.unitId, -0.92, 0.78, 0.47, 0.48, 0.15, 0.02, rake, 0, 0)
}

export function buildTrainCarriage(
  parent: T.Group,
  carIndex: number,
  carCount: number,
  art = trainArt()
) {
  const cab = carIndex === 0 || carIndex === carCount - 1
  chassisAndBogies(parent, carIndex === 1)

  for (const s of [-1, 1]) {
    const side = group(parent, s * 1.44, 0, 0, (s * Math.PI) / 2)
    box(side, aluminum, 0, 0.46, 0, 20.06, 0.92, 0.05)
    box(side, metroBlue, 0, 0.36, 0.028, 20.07, 0.24, 0.014)
    box(side, azureStripe, 0, 0.51, 0.028, 20.07, 0.07, 0.014)
    box(side, aluminum, 0, 2.26, 0, 20.06, 0.54, 0.05)
    box(side, metroBlue, 0, 2.42, 0.028, 20.07, 0.14, 0.014)

    rod(side, warmInterior, -9.6, 2.34, -0.7, 9.6, 2.34, -0.7, 0.04, 6)
    rod(side, aluminum, -9.6, 2.16, -0.7, 9.6, 2.16, -0.7, 0.016, 6)
    // Interior luggage rack rails & AC ceiling louver slots
    rod(side, aluminum, -9.2, 2.02, -0.28, 9.2, 2.02, -0.28, 0.014, 6)
    box(side, darkSteel, 0, 2.36, -1.44, 19.2, 0.02, 0.35)

    for (const dx of [-7.5, -2.5, 2.5, 7.5]) {
      box(side, rubber, dx, 1.12, 0.032, 1.42, 2.02, 0.04)
      box(side, rubber, dx, 1.12, 0.075, 0.024, 1.98, 0.018)
      box(side, aluminum, dx, 0.13, 0.045, 1.38, 0.025, 0.06)
      box(side, doorIndicator, dx, 2.22, 0.048, 0.08, 0.04, 0.015)
      for (const d of [-1, 1]) {
        const px = dx + d * 0.34
        box(side, aluminum, px, 1.12, 0.056, 0.66, 1.98, 0.028)
        box(side, tintedGlass, px, 1.42, 0.072, 0.46, 0.96, 0.016)
        box(side, metroBlue, px, 0.42, 0.072, 0.64, 0.18, 0.01)
      }
    }

    for (const wx of [-5, 0, 5]) {
      box(side, seatBlue, wx, 0.5, -2.35, 3.3, 0.16, 0.52)
      box(side, seatBlue, wx, 0.78, -2.56, 3.3, 0.52, 0.12)
      box(side, interiorWhite, wx, 1.38, -2.62, 3.3, 1.6, 0.04)
      box(side, tintedGlass, wx, 1.4, 0.026, 3.1, 1.1, 0.014)
      slab(side, rubber, wx, 1.4, 0.035, 0.09, 1.14, 0.04, 0.015)
      rod(side, darkSteel, wx - 1.4, 0.35, -0.5, wx - 1.4, 2.32, -0.5, 0.022, 6)
      rod(side, aluminum, wx, 0.14, -1.05, wx, 2.38, -1.05, 0.02, 8)
      // Seat-end windscreen partition flanking doorway
      box(side, aluminum, wx + 1.56, 0.92, -0.35, 0.04, 1.12, 0.48)
      for (let h = -2; h <= 2; h++) {
        const hx = wx + h * 0.52
        box(side, interiorWhite, hx, 2.04, -0.7, 0.025, 0.24, 0.02)
        box(side, interiorWhite, hx, 1.9, -0.7, 0.11, 0.024, 0.022)
      }
    }

    box(side, art.dest, 4.3, 2.22, 0.058, 1.24, 0.24, 0.01)
    box(side, art.priority, -5.8, 1.34, 0.058, 0.42, 0.28, 0.01)
    box(side, art.carNums[carIndex % 3], 8.85, 1.85, 0.054, 0.22, 0.22, 0.01)
  }

  for (const d of [-1, 1]) {
    box(parent, darkSteel, 0, 1.26, d * 10.0, 2.84, 2.46, 0.08)
    if ((carIndex === 0 && d === 1) || (carIndex === carCount - 1 && d === -1)) continue
    box(parent, rubber, 0, 1.16, d * 10.22, 1.85, 2.25, 0.4)
  }

  if (cab) cabNose(parent, carIndex === 0, art)
}

export async function passingTrain(scene: T.Scene, probes: T.Data3DTexture) {
  const root = new T.Group()
  const art = trainArt()
  const carCount = Math.round(trainLength / 20.5)
  for (let i = 0; i < carCount; i++) {
    buildTrainCarriage(group(root, 0, 0, -10.25 - i * 20.5), i, carCount, art)
  }
  const cars = await batchScene(root)
  scene.add(cars)
  cars.traverse(o => {
    if (o instanceof T.Mesh) {
      o.castShadow = false
      o.material = o.material.clone()
    }
  })
  lightMaterials(cars, probes, true)

  return (t: number) => {
    const front = ((t + 10.6) % 24) * trainSpeed - 125
    cars.position.set(-6.45, 0.0, front)
    nose.value = front
    cars.visible = front > -135 && front < trainLength + 135
  }
}
