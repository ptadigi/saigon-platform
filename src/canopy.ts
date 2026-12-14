import * as T from 'three'
import { block, box, label, paint, rod, signFaceDepth, slab, tube } from './parts'
import { surfaceMap } from './textures'

const archWhite = paint(0xf2f4f6, 0.38, 0.28)
const trimSteel = paint(0xd4dae0, 0.34, 0.58)
const darkIron = paint(0x303740, 0.52, 0.56)
const metroBlue = paint(0x0077c8, 0.38, 0.22)
const warmLamp = paint(0xfff5e0, 0.32, 0.08, 2.2)
const cableMat = paint(0x282f36, 0.65, 0.3)

function makeTensileMat() {
  const map = surfaceMap('tensile')
  const m = new T.MeshStandardMaterial({
    map,
    color: 0xf7f9fb,
    roughness: 0.72,
    metalness: 0.04,
    emissive: 0xffe4c4,
    emissiveIntensity: 0.09,
    side: T.DoubleSide
  })
  m.userData.finish = 'tensile'
  return m
}

function makeColumnPlaqueMat() {
  return label(256, 512, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 512)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(10, 10, 236, 118)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('L1 · 05', 128, 68)

    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(10, 136, 236, 366)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    ctx.fillText('GA TÂN CẢNG', 128, 200)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.fillText('TAN CANG STATION', 128, 240)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(36, 276, 184, 4)
    ctx.fillStyle = '#334155'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('TUYẾN SỐ 1', 128, 326)
    ctx.font = '18px "DejaVu Sans", sans-serif'
    ctx.fillText('Bến Thành ⇄ Suối Tiên', 128, 366)
    ctx.fillStyle = '#eab308'
    ctx.fillRect(28, 412, 200, 62)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.fillText('KHU VỰC CHỜ TÀU', 128, 444)
  }, 0.25)
}

function buildCurvedArchBay(
  root: T.Group,
  cx: number,
  spanHalf: number,
  z: number,
  isMainPlatform: boolean,
  tensileMat: T.Material,
  plaqueMat: T.Material,
  bayIndex: number
) {
  const isStairZone = isMainPlatform && z >= -20 && z <= -8
  const colPositions = isStairZone ? [-1.72, 1.72] : [-0.92, 0.92]
  const colX = (ox: number, y: number) => cx + ox + Math.sign(ox) * (1.45 - Math.abs(ox)) * ((y - 0.22) / 4.13)

  for (const ox of colPositions) {
    const s = Math.sign(ox)
    const xBase = cx + ox
    if (isMainPlatform && Math.abs(z - 10) > 2) {
      block(xBase, z, 0.56, 0.56)
    }

    // Bolted steel baseplate flange, 6 perimeter anchor bolts, & radial gusset fins
    box(root, darkIron, xBase, 0.02, z, 0.54, 0.04, 0.54)
    for (let bi = 0; bi < 6; bi++) {
      const a = (bi / 6) * Math.PI * 2
      rod(root, trimSteel, xBase + Math.cos(a) * 0.22, 0.04, z + Math.sin(a) * 0.22, xBase + Math.cos(a) * 0.22, 0.075, z + Math.sin(a) * 0.22, 0.018, 6)
    }
    for (const fAngle of [0, Math.PI / 2]) {
      box(root, darkIron, xBase, 0.14, z, fAngle === 0 ? 0.5 : 0.03, 0.24, fAngle === 0 ? 0.03 : 0.5)
    }
    rod(root, darkIron, xBase, 0.04, z, xBase, 0.28, z, 0.22, 10)
    rod(root, trimSteel, xBase, 0.28, z, xBase, 0.36, z, 0.19, 10)

    // Primary 12-sided white tubular steel V-column + pin-clevis hinge knuckle at y=4.35m
    rod(root, archWhite, xBase, 0.22, z, cx + s * 1.45, 4.35, z, 0.145, 12)
    rod(root, archWhite, colX(ox, 1.55), 1.55, z, cx + s * 0.28, 5.45, z, 0.095, 10)
    rod(root, darkIron, colX(ox, 1.46), 1.46, z, colX(ox, 1.66), 1.66, z, 0.168, 10)
    rod(root, darkIron, cx + s * 1.45, 4.24, z - 0.16, cx + s * 1.45, 4.24, z + 0.16, 0.11, 8)

    // Rainwater downpipe with hopper box & mounting pipe clamps
    if (bayIndex % 2 === 0) {
      const pipeX = xBase - s * 0.16
      rod(root, trimSteel, pipeX, 0.05, z, pipeX, 4.2, z, 0.036, 8)
      box(root, darkIron, pipeX, 4.22, z, 0.14, 0.14, 0.14)
      for (const cy of [1.1, 2.6]) {
        rod(root, darkIron, pipeX, cy, z, pipeX, cy + 0.04, z, 0.052, 8)
      }
    }
  }

  // Centered L1-05 station column plaque mounted cleanly with exact V-leg pipe-clamp collars
  if (isMainPlatform && !isStairZone && Math.abs(z - 10) > 3 && bayIndex % 2 === 1) {
    const xTopL = colX(-0.92, 2.28)
    const xTopR = colX(0.92, 2.28)
    const xBotL = colX(-0.92, 1.24)
    const xBotR = colX(0.92, 1.24)
    rod(root, darkIron, xTopL, 2.28, z, xTopR, 2.28, z, 0.038, 8)
    rod(root, darkIron, xBotL, 1.24, z, xBotR, 1.24, z, 0.032, 8)
    for (const pox of [-0.92, 0.92]) {
      for (const ly of [2.28, 1.24]) {
        rod(root, darkIron, colX(pox, ly - 0.055), ly - 0.055, z, colX(pox, ly + 0.055), ly + 0.055, z, 0.168, 10)
      }
    }

    slab(root, darkIron, cx, 1.76, z, 0.44, 1.12, 0.12, 0.025)
    box(root, metroBlue, cx, 2.34, z, 0.46, 0.06, 0.14)
    for (const f of [-1, 1]) {
      const face = box(root, plaqueMat, cx, 1.76, z + f * 0.066, 0.4, 1.04, 0.01, 0, f > 0 ? 0 : Math.PI, 0)
      Object.assign(face.material, signFaceDepth)
    }
  }

  const archPts = [
    new T.Vector3(cx - spanHalf, 4.35, z),
    new T.Vector3(cx - spanHalf * 0.62, 5.62, z),
    new T.Vector3(cx - spanHalf * 0.2, 6.24, z),
    new T.Vector3(cx, 6.42, z),
    new T.Vector3(cx + spanHalf * 0.2, 6.24, z),
    new T.Vector3(cx + spanHalf * 0.62, 5.62, z),
    new T.Vector3(cx + spanHalf, 4.35, z)
  ]
  const mainRib = tube(root, archWhite, archPts, 0.115, 24, 10)
  mainRib.castShadow = true

  const lowerPts = [
    new T.Vector3(cx - spanHalf * 0.92, 4.08, z),
    new T.Vector3(cx - spanHalf * 0.45, 5.15, z),
    new T.Vector3(cx, 5.68, z),
    new T.Vector3(cx + spanHalf * 0.45, 5.15, z),
    new T.Vector3(cx + spanHalf * 0.92, 4.08, z)
  ]
  tube(root, trimSteel, lowerPts, 0.062, 18, 8)

  for (let k = -4; k < 4; k++) {
    const f0 = k / 4
    const f1 = (k + 1) / 4
    const x0 = cx + f0 * spanHalf * 0.85
    const x1 = cx + f1 * spanHalf * 0.85
    const yT0 = 6.42 - f0 * f0 * 1.85
    const yB0 = 5.68 - f0 * f0 * 1.48
    const yT1 = 6.42 - f1 * f1 * 1.85
    rod(root, trimSteel, x0, yB0, z, x0, yT0, z, 0.028, 6)
    rod(root, trimSteel, x0, yB0, z, x1, yT1, z, 0.022, 5)
  }
  rod(root, trimSteel, cx + spanHalf * 0.85, 5.68 - 1.48, z, cx + spanHalf * 0.85, 6.42 - 1.85, z, 0.028, 6)

  if (bayIndex < 12) {
    const z0 = z
    const z1 = z + 8
    const zMid = (z0 + z1) / 2
    const profileX = [-spanHalf, -spanHalf * 0.68, -spanHalf * 0.34, 0, spanHalf * 0.34, spanHalf * 0.68, spanHalf]
    const profileY = [4.42, 5.56, 6.18, 6.48, 6.18, 5.56, 4.42]

    for (let p = 0; p < profileX.length - 1; p++) {
      const xA = cx + profileX[p]
      const xB = cx + profileX[p + 1]
      const yA = profileY[p]
      const yB = profileY[p + 1]
      const panelGeo = new T.BufferGeometry()
      const segs = 3
      const verts: number[] = []
      const uvs: number[] = []
      const indices: number[] = []

      for (let iz = 0; iz <= segs; iz++) {
        const tz = iz / segs
        const pz = z0 + tz * 8
        const sag = Math.sin(tz * Math.PI) * 0.14
        for (let ix = 0; ix <= 2; ix++) {
          const tx = ix / 2
          const px = T.MathUtils.lerp(xA, xB, tx)
          const py = T.MathUtils.lerp(yA, yB, tx) + Math.sin(tx * Math.PI) * 0.08 - sag
          verts.push(px, py, pz)
          uvs.push(tx, tz)
        }
      }
      for (let iz = 0; iz < segs; iz++) {
        for (let ix = 0; ix < 2; ix++) {
          const a = iz * 3 + ix
          const b = a + 1
          const c = a + 3
          const d = c + 1
          indices.push(a, c, b, b, c, d)
        }
      }
      panelGeo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
      panelGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
      panelGeo.setIndex(indices)
      panelGeo.computeVertexNormals()

      const panel = new T.Mesh(panelGeo, tensileMat)
      panel.castShadow = true
      panel.receiveShadow = true
      panel.userData.roofPanel = true
      panel.userData.bayIndex = bayIndex
      panel.userData.segIndex = p
      panel.userData.mainPlatform = isMainPlatform
      panel.userData.center = new T.Vector3((xA + xB) / 2, (yA + yB) / 2, zMid)
      root.add(panel)
    }

    for (const s of [-1, 1]) {
      rod(root, trimSteel, cx + s * 1.4, 5.42, z0, cx + s * 4.4, 4.95, z1, 0.016, 6)
      rod(root, trimSteel, cx + s * 4.4, 4.95, z0, cx + s * 1.4, 5.42, z1, 0.016, 6)
    }
  }
}

function lightingAndServices(root: T.Group, cx: number) {
  for (const ox of [-5.8, -3.9, -2.0, 0, 2.0, 3.9, 5.8]) {
    const f = ox / 5.8
    const py = 6.38 - f * f * 1.98
    rod(root, trimSteel, cx + ox, py, -48, cx + ox, py, 48, ox === 0 ? 0.095 : 0.052, 8)
  }
  for (const s of [-1, 1]) {
    box(root, trimSteel, cx + s * 6.08, 4.3, 0, 0.16, 0.12, 97)
  }

  for (const s of [-1, 1]) {
    const lx = cx + s * 2.55
    rod(root, cableMat, lx, 3.88, -46, lx, 3.88, 46, 0.022, 6)
    for (let z = -44; z <= 44; z += 8) {
      rod(root, darkIron, lx, 3.88, z - 2.6, lx, 5.35, z - 2.6, 0.014, 6)
      rod(root, darkIron, lx, 3.88, z + 2.6, lx, 5.35, z + 2.6, 0.014, 6)
      box(root, darkIron, lx, 3.87, z, 0.16, 0.07, 5.6)
      box(root, trimSteel, lx, 3.87, z - 2.8, 0.18, 0.08, 0.05)
      box(root, trimSteel, lx, 3.87, z + 2.8, 0.18, 0.08, 0.05)
      box(root, warmLamp, lx, 3.825, z, 0.11, 0.028, 5.45)
    }
    // CCTV domes with J-bracket & PA loudspeaker horn pairs
    for (let z = -36; z <= 36; z += 24) {
      rod(root, darkIron, lx, 3.68, z, lx, 3.86, z, 0.03, 6)
      rod(root, archWhite, lx, 3.64, z, lx, 3.7, z, 0.068, 10)
      rod(root, paint(0x111827, 0.16, 0.4), lx, 3.58, z, lx, 3.64, z, 0.065, 10)
      for (const sd of [-1, 1]) {
        rod(root, trimSteel, lx, 3.92, z + sd * 0.25, lx - s * 0.24, 3.86, z + sd * 0.38, 0.055, 8)
      }
    }
  }
}

export function buildCanopy(root: T.Group) {
  const tensileMat = makeTensileMat()
  const plaqueMat = makeColumnPlaqueMat()
  const bays = 13

  for (let i = 0; i < bays; i++) {
    const z = -48 + i * 8
    buildCurvedArchBay(root, 0, 6.1, z, true, tensileMat, plaqueMat, i)
    buildCurvedArchBay(root, -16.8, 5.6, z, false, tensileMat, plaqueMat, i)

    const bridgePts = [
      new T.Vector3(-11.2, 4.35, z),
      new T.Vector3(-9.8, 6.3, z),
      new T.Vector3(-8.4, 6.85, z),
      new T.Vector3(-7.0, 6.3, z),
      new T.Vector3(-6.1, 4.35, z)
    ]
    const bridge = tube(root, archWhite, bridgePts, 0.09, 16, 8)
    bridge.castShadow = true
  }

  lightingAndServices(root, 0)
  lightingAndServices(root, -16.8)
}
