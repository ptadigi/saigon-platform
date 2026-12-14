import * as T from 'three'
import { block, box, paint, rod, slab, tube } from './parts'
import { surfaceMap } from './textures'

const archWhite = paint(0xf2f4f5, 0.42, 0.24)
const trimSteel = paint(0xd4dae0, 0.36, 0.56)
const darkIron = paint(0x3a434c, 0.56, 0.52)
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

function buildCurvedArchBay(
  root: T.Group,
  cx: number,
  spanHalf: number,
  z: number,
  isMainPlatform: boolean,
  tensileMat: T.Material,
  bayIndex: number
) {
  // Twin inclined V-columns flanking the spine of the island platform
  const colPositions = isMainPlatform && z >= -20 && z <= -8 ? [-1.72, 1.72] : [-0.92, 0.92]
  for (const ox of colPositions) {
    const s = Math.sign(ox)
    const xBase = cx + ox
    if (isMainPlatform && Math.abs(z - 10) > 2) {
      block(xBase, z, 0.52, 0.52)
    }
    // Concrete plinth & blue Metro Line 1 accent collar
    slab(root, darkIron, xBase, 0.22, z, 0.42, 0.44, 0.42, 0.04)
    box(root, metroBlue, xBase, 1.35, z, 0.32, 1.25, 0.32)
    // Primary tilted tubular steel column rising to meet the curved canopy arch
    rod(root, archWhite, xBase, 0.35, z, cx + s * 1.45, 4.35, z, 0.145, 10)
    // Inner diagonal V-strut supporting ridge truss
    rod(root, archWhite, xBase, 1.65, z, cx + s * 0.28, 5.45, z, 0.095, 8)
  }

  // Sweeping curved white tubular steel roof rib across platform & cantilevering over tracks
  const archPts = [
    new T.Vector3(cx - spanHalf, 4.35, z),
    new T.Vector3(cx - spanHalf * 0.62, 5.62, z),
    new T.Vector3(cx - spanHalf * 0.2, 6.24, z),
    new T.Vector3(cx, 6.42, z),
    new T.Vector3(cx + spanHalf * 0.2, 6.24, z),
    new T.Vector3(cx + spanHalf * 0.62, 5.62, z),
    new T.Vector3(cx + spanHalf, 4.35, z)
  ]
  const mainRib = tube(root, archWhite, archPts, 0.115, 22, 8)
  mainRib.castShadow = true

  // Lower chord truss bar + vertical web struts creating Ga Tan Cang's signature airy space frame
  const lowerPts = [
    new T.Vector3(cx - spanHalf * 0.92, 4.08, z),
    new T.Vector3(cx - spanHalf * 0.45, 5.15, z),
    new T.Vector3(cx, 5.68, z),
    new T.Vector3(cx + spanHalf * 0.45, 5.15, z),
    new T.Vector3(cx + spanHalf * 0.92, 4.08, z)
  ]
  tube(root, trimSteel, lowerPts, 0.065, 16, 6)

  for (let k = -4; k <= 4; k++) {
    const f = k / 4
    const wx = cx + f * spanHalf * 0.85
    const yTop = 6.42 - f * f * 1.85
    const yBot = 5.68 - f * f * 1.48
    rod(root, trimSteel, wx, yBot, z, wx, yTop, z, 0.032, 6)
  }

  // Curved PVDF tensile membrane canopy segments bridging from z to z + 8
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
      // Slight saddle curvature between arches (tension membrane dip in center of bay)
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

    // Diagonal stainless tension X-bracing under canopy
    for (const s of [-1, 1]) {
      rod(root, trimSteel, cx + s * 1.4, 5.42, z0, cx + s * 4.4, 4.95, z1, 0.018, 6)
      rod(root, trimSteel, cx + s * 4.4, 4.95, z0, cx + s * 1.4, 5.42, z1, 0.018, 6)
    }
  }
}

function lightingAndServices(root: T.Group, cx: number) {
  // Continuous longitudinal purlins & canopy ridge beam
  for (const ox of [-5.8, -3.9, -2.0, 0, 2.0, 3.9, 5.8]) {
    const f = ox / 5.8
    const py = 6.38 - f * f * 1.98
    rod(root, trimSteel, cx + ox, py, -48, cx + ox, py, 48, ox === 0 ? 0.095 : 0.052, 8)
  }

  // Suspended linear LED platform luminaires at y = 3.85m along x = +-2.55m
  for (const s of [-1, 1]) {
    const lx = cx + s * 2.55
    rod(root, cableMat, lx, 3.88, -46, lx, 3.88, 46, 0.022, 6)
    for (let z = -44; z <= 44; z += 8) {
      rod(root, darkIron, lx, 3.88, z - 2.6, lx, 5.35, z - 2.6, 0.015, 6)
      rod(root, darkIron, lx, 3.88, z + 2.6, lx, 5.35, z + 2.6, 0.015, 6)
      box(root, darkIron, lx, 3.87, z, 0.16, 0.07, 5.6)
      box(root, warmLamp, lx, 3.825, z, 0.11, 0.028, 5.45)
    }
  }
}

export function buildCanopy(root: T.Group) {
  const tensileMat = makeTensileMat()
  const bays = 13 // z = -48..+48 step 8

  for (let i = 0; i < bays; i++) {
    const z = -48 + i * 8
    // Main Island Platform A canopy (width ~12.2m spanning platform + both adjacent tracks)
    buildCurvedArchBay(root, 0, 6.1, z, true, tensileMat, i)
    // Opposite Island Platform B canopy (centered at x = -16.8m)
    buildCurvedArchBay(root, -16.8, 5.6, z, false, tensileMat, i)

    // High connecting cross-tie arch over Tracks 2 & 3 linking both island canopies into one monumental terminal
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
