import * as T from 'three'
import { batchScene } from './batch'
import { nose, trainLength, trainSpeed } from './daylight'
import { lightMaterials } from './materials'
import { box, label, paint, rod, slab } from './parts'

const aluminum = paint(0xe6ebef, 0.3, 0.62)
const roofMetal = paint(0xbac2c8, 0.42, 0.56)
const metroBlue = paint(0x0077c8, 0.34, 0.22)
const azureStripe = paint(0x38bdf8, 0.34, 0.25)
const darkChassis = paint(0x252a30, 0.66, 0.5)
const darkSteel = paint(0x3c444d, 0.48, 0.62)
const rubber = paint(0x181c20, 0.68, 0.1)
const interiorWhite = paint(0xf2f5f7, 0.5, 0.08)
const seatBlue = paint(0x0b5cab, 0.58, 0.04)
const warmInterior = paint(0xfff6e0, 0.35, 0.05, 1.5)
const windscreen = paint(0x162229, 0.14, 0.45)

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

  return { dest, unitId, priority }
}

function chassisAndBogies(g: T.Group, hasPantograph: boolean) {
  // Underframe equipment & skirt beam (car floor sits at y = 0.04, rail top at y = -0.41)
  box(g, darkChassis, 0, -0.1, 0, 2.74, 0.26, 20.1)
  box(g, darkSteel, 0, -0.28, 0, 2.24, 0.28, 8.4)
  for (const bz of [-6.8, 6.8]) {
    box(g, darkChassis, 0, -0.34, bz, 1.88, 0.34, 3.1)
    for (const wz of [-0.95, 0.95]) {
      rod(g, darkChassis, -0.74, -0.42, bz + wz, 0.74, -0.42, bz + wz, 0.39, 14)
      rod(g, darkSteel, -0.86, -0.42, bz + wz, 0.86, -0.42, bz + wz, 0.14, 10)
    }
  }

  // Roof dome, dual HVAC units & cerulean roof fascia
  slab(g, roofMetal, 0, 2.66, 0, 2.86, 0.36, 20.1, 0.16)
  for (const rz of [-4.2, 4.2]) {
    slab(g, aluminum, 0, 2.94, rz, 1.95, 0.26, 4.1, 0.08)
    box(g, darkSteel, 0, 2.96, rz, 1.68, 0.16, 3.4)
  }

  if (hasPantograph) {
    // Single-arm diamond pantograph reaching 4.42m catenary wire
    box(g, darkSteel, 0, 2.88, 0, 1.45, 0.14, 1.85)
    for (const s of [-1, 1]) {
      rod(g, darkSteel, s * 0.28, 2.94, -0.4, s * 0.28, 3.68, 0.9, 0.036, 6)
      rod(g, darkSteel, s * 0.28, 3.68, 0.9, s * 0.28, 4.38, -0.2, 0.028, 6)
    }
    rod(g, aluminum, -0.76, 4.4, -0.2, 0.76, 4.4, -0.2, 0.03, 8)
  }
}

function cabNose(g: T.Group, lead: boolean, art: ReturnType<typeof trainArt>) {
  const n = group(g, 0, 0, lead ? 10.05 : -10.05, lead ? 0 : Math.PI)
  // Aerodynamic sloped front nose in Hitachi white + cerulean blue wrap
  slab(n, aluminum, 0, 1.32, 0, 2.9, 2.68, 0.52, 0.22)
  slab(n, metroBlue, 0, 0.45, 0.22, 2.86, 0.62, 0.34, 0.12)
  slab(n, rubber, 0, 1.62, 0.2, 2.7, 1.82, 0.2, 0.1)
  slab(n, windscreen, 0, 1.66, 0.27, 2.5, 1.24, 0.1, 0.04)
  box(n, darkSteel, 0, 1.66, 0.33, 0.05, 1.26, 0.03)
  box(n, darkChassis, 0, -0.18, 0.14, 2.55, 0.38, 0.36)

  // Head / tail lamps & destination display
  const lampMat = lead ? paint(0xfff1c8, 0.2, 0.1, 5.2) : paint(0xdc2626, 0.2, 0.1, 3.6)
  for (const s of [-1, 1]) {
    box(n, lampMat, s * 1.02, 0.68, 0.32, 0.36, 0.15, 0.03)
    rod(n, rubber, s * 0.72, 1.04, 0.34, s * 0.32, 1.38, 0.34, 0.018, 6)
  }
  box(n, art.dest, 0, 2.42, 0.3, 1.36, 0.25, 0.02)
  box(n, art.unitId, -0.92, 0.88, 0.32, 0.46, 0.14, 0.02)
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
    // Aluminum lower body & cerulean blue Line 1 waist + eaves bands
    box(side, aluminum, 0, 0.46, 0, 20.06, 0.92, 0.05)
    box(side, metroBlue, 0, 0.36, 0.028, 20.07, 0.24, 0.014)
    box(side, azureStripe, 0, 0.51, 0.028, 20.07, 0.07, 0.014)
    box(side, aluminum, 0, 2.26, 0, 20.06, 0.54, 0.05)
    box(side, metroBlue, 0, 2.42, 0.028, 20.07, 0.14, 0.014)

    // Interior ceiling LED strip & continuous seating bench + handrails visible through windows
    rod(side, warmInterior, -9.6, 2.34, -0.7, 9.6, 2.34, -0.7, 0.04, 6)
    for (const dx of [-7.5, -2.5, 2.5, 7.5]) {
      // Double-leaf sliding passenger doors (4 pairs per car side)
      box(side, rubber, dx, 1.12, 0.032, 1.42, 2.02, 0.04)
      for (const d of [-1, 1]) {
        const px = dx + d * 0.34
        box(side, aluminum, px, 1.12, 0.056, 0.66, 1.98, 0.028)
        box(side, tintedGlass, px, 1.42, 0.072, 0.46, 0.96, 0.016)
        box(side, metroBlue, px, 0.42, 0.072, 0.64, 0.18, 0.01)
      }
    }

    // Side window bays & interior blue seats between doors
    for (const wx of [-5, 0, 5]) {
      box(side, seatBlue, wx, 0.5, -2.35, 3.3, 0.16, 0.52)
      box(side, seatBlue, wx, 0.78, -2.56, 3.3, 0.52, 0.12)
      box(side, interiorWhite, wx, 1.38, -2.62, 3.3, 1.6, 0.04)
      box(side, tintedGlass, wx, 1.4, 0.026, 3.1, 1.1, 0.014)
      box(side, aluminum, wx, 1.4, 0.035, 0.08, 1.12, 0.045)
      rod(side, darkSteel, wx - 1.4, 0.35, -0.5, wx - 1.4, 2.32, -0.5, 0.022, 6)
    }

    box(side, art.dest, 4.3, 2.22, 0.058, 1.24, 0.24, 0.01)
    box(side, art.priority, -5.8, 1.34, 0.058, 0.42, 0.28, 0.01)
  }

  // Gangway ends & bellows between coupled cars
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

  // Periodically glides past Ga Tan Cang on Track 2 (x = -6.45, rail top y = -0.41)
  return (t: number) => {
    const front = ((t + 10.6) % 24) * trainSpeed - 125
    cars.position.set(-6.45, 0.0, front)
    nose.value = front
    cars.visible = front > -135 && front < trainLength + 135
  }
}
