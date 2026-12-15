import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lightMaterials } from './materials'
import { random } from './parts'

export function sampleDienBienPhuY(z: number): number {
  if (z <= 45) return -11.2
  if (z < 115) return -11.2 + 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 45)) / 70))
  if (z <= 255) return -4.2
  if (z < 325) return -4.2 - 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 255)) / 70))
  return -11.2
}

const PSD_FIRST_Z = -60.75
const PSD_STEP_Z = 4.5
const PSD_STOP_START_IDX = 8
const PSD_BAYS = 12
const PSD_LEAVES = PSD_BAYS * 4 // 12 bays x 2 edges x 2 leaves = 48

function makePart(
  geo: T.BufferGeometry,
  hex: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): T.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  if (rx || ry || rz) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    g.applyMatrix4(m)
  }
  if (x || y || z) g.translate(x, y, z)
  if (!g.attributes.normal) g.computeVertexNormals()
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
  }
  const c = new T.Color(hex)
  const count = g.attributes.position.count
  const cols = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r
    cols[i * 3 + 1] = c.g
    cols[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3))
  geo.dispose()
  return g
}

function mergeParts(parts: T.BufferGeometry[]): T.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) return new T.BoxGeometry(0.1, 0.1, 0.1)
  return merged
}

function buildPsdFrameGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Centered around z=0 (length 0.88m), meeting edge at z=-0.44, outer stile at z=+0.44
  parts.push(makePart(new T.BoxGeometry(0.056, 0.14, 0.88), 0xcfd5da, 0, 0.07, 0))
  parts.push(makePart(new T.BoxGeometry(0.056, 0.11, 0.88), 0xcfd5da, 0, 1.165, 0))
  parts.push(makePart(new T.BoxGeometry(0.044, 1.06, 0.042), 0x64748b, 0, 0.62, 0.42))
  parts.push(makePart(new T.BoxGeometry(0.032, 0.09, 0.82), 0x0077c8, 0, 0.66, 0.01))
  parts.push(makePart(new T.BoxGeometry(0.036, 0.96, 0.03), 0xf2b705, 0, 0.62, -0.415))
  parts.push(makePart(new T.BoxGeometry(0.046, 1.08, 0.018), 0x181c20, 0, 0.62, -0.435))
  return mergeParts(parts)
}

function buildCarBodyGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Sleek sedan/SUV/taxi shell colored white so instanceColor controls exact vehicle livery
  parts.push(makePart(new T.BoxGeometry(1.82, 0.56, 4.34), 0xffffff, 0, 0.54, 0))
  parts.push(makePart(new T.BoxGeometry(1.56, 0.48, 2.24), 0xffffff, 0, 1.02, -0.18))
  // Side mirrors
  parts.push(makePart(new T.BoxGeometry(0.14, 0.09, 0.12), 0xf5f5f5, -0.96, 0.9, 0.56))
  parts.push(makePart(new T.BoxGeometry(0.14, 0.09, 0.12), 0xf5f5f5, 0.96, 0.9, 0.56))
  return mergeParts(parts)
}

function buildCarTrimGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Tinted windows, windshield, grille, bumpers
  parts.push(makePart(new T.BoxGeometry(1.59, 0.39, 1.94), 0x162430, 0, 1.01, -0.18))
  parts.push(makePart(new T.BoxGeometry(1.46, 0.38, 0.08), 0x162430, 0, 1.02, 0.94, -0.52, 0, 0))
  parts.push(makePart(new T.BoxGeometry(1.44, 0.36, 0.08), 0x162430, 0, 1.01, -1.31, 0.5, 0, 0))
  parts.push(makePart(new T.BoxGeometry(1.16, 0.2, 0.05), 0x1e242b, 0, 0.48, 2.18))
  parts.push(makePart(new T.BoxGeometry(1.58, 0.14, 0.06), 0x1e242b, 0, 0.38, -2.18))
  // 4 Tires + metallic alloy rims
  for (const wz of [-1.32, 1.32]) {
    for (const sx of [-0.84, 0.84]) {
      parts.push(makePart(new T.CylinderGeometry(0.32, 0.32, 0.24, 10), 0x181b1f, sx, 0.32, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.19, 0.19, 0.25, 8), 0xc4ccd4, sx, 0.32, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

function buildBusGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // HCMC Metro Feeder Green Bus (9.4m long, 2.42m wide)
  parts.push(makePart(new T.BoxGeometry(2.42, 2.48, 9.4), 0x15803d, 0, 1.48, 0))
  parts.push(makePart(new T.BoxGeometry(2.45, 0.18, 9.42), 0xf8fafc, 0, 0.72, 0))
  parts.push(makePart(new T.BoxGeometry(2.24, 1.02, 0.06), 0x14222c, 0, 1.9, 4.71))
  parts.push(makePart(new T.BoxGeometry(2.45, 0.94, 8.1), 0x14222c, 0, 1.96, 0.18))
  parts.push(makePart(new T.BoxGeometry(1.48, 0.26, 0.05), 0x1e242b, 0, 0.56, 4.72))
  parts.push(makePart(new T.BoxGeometry(1.75, 0.26, 3.7), 0xf1f5f9, 0, 2.84, 0.3))
  parts.push(makePart(new T.BoxGeometry(1.16, 0.18, 0.04), 0xfef08a, 0, 2.52, 4.72))
  for (const wz of [-3.05, 3.05]) {
    for (const sx of [-1.06, 1.06]) {
      parts.push(makePart(new T.CylinderGeometry(0.42, 0.42, 0.3, 10), 0x181b1f, sx, 0.42, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.32, 8), 0xc4ccd4, sx, 0.42, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

function buildMotoGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Scooter frame & dark wheels (darker vertex colors stay dark under instanceColor; jacket/fairing take instanceColor)
  parts.push(makePart(new T.CylinderGeometry(0.25, 0.25, 0.1, 8), 0x22262b, 0, 0.25, 0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.25, 0.25, 0.1, 8), 0x22262b, 0, 0.25, -0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.BoxGeometry(0.28, 0.3, 1.24), 0xd8dce0, 0, 0.58, -0.04))
  parts.push(makePart(new T.BoxGeometry(0.24, 0.12, 0.7), 0x262a30, 0, 0.72, -0.1))
  parts.push(makePart(new T.BoxGeometry(0.26, 0.26, 0.22), 0xd8dce0, 0, 0.86, 0.42, -0.2, 0, 0))
  parts.push(makePart(new T.BoxGeometry(0.62, 0.04, 0.04), 0x9aa4ae, 0, 0.96, 0.36))
  // Jacketed rider torso + thighs + helmet
  parts.push(makePart(new T.BoxGeometry(0.38, 0.54, 0.28), 0xffffff, 0, 1.08, -0.08, 0.14, 0, 0))
  parts.push(makePart(new T.BoxGeometry(0.32, 0.22, 0.38), 0x2a3342, 0, 0.76, 0.08))
  parts.push(makePart(new T.CylinderGeometry(0.12, 0.13, 0.22, 8), 0xf4f6f8, 0, 1.48, -0.02))
  return mergeParts(parts)
}

function buildSignalHousingGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Vertical curb mast + horizontal cantilever arm + crosswalk pedestrian box
  parts.push(makePart(new T.CylinderGeometry(0.11, 0.13, 5.7, 8), 0xc4c9ce, 0, 2.85, 0))
  parts.push(makePart(new T.CylinderGeometry(0.07, 0.09, 6.2, 8), 0xc4c9ce, 3.0, 5.5, 0, 0, 0, Math.PI / 2))
  // Pedestrian Wait/Walk signal housing at y = 3.85m
  parts.push(makePart(new T.BoxGeometry(0.28, 0.62, 0.26), 0x1e242b, 0.22, 3.85, 0))
  // Two overhead 3-aspect roadway signal housings along cantilever arm (offsets x = 1.8 and x = 5.0 from curb)
  for (const ox of [1.8, 5.0]) {
    parts.push(makePart(new T.BoxGeometry(0.36, 0.96, 0.26), 0x1e242b, ox, 5.1, 0))
  }
  return mergeParts(parts)
}

function buildPersonHeadGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.CylinderGeometry(0.045, 0.052, 0.12, 7), 0xdcb092, 0, 1.43, 0))
  parts.push(makePart(new T.BoxGeometry(0.19, 0.21, 0.2), 0xe6b89c, 0, 1.57, 0.01))
  parts.push(makePart(new T.BoxGeometry(0.2, 0.1, 0.21), 0x1a1d22, 0, 1.65, -0.01))
  parts.push(makePart(new T.BoxGeometry(0.2, 0.14, 0.08), 0x1a1d22, 0, 1.56, -0.07))
  return mergeParts(parts)
}

function buildPersonTorsoGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.BoxGeometry(0.36, 0.54, 0.22), 0xffffff, 0, 1.13, 0))
  parts.push(makePart(new T.BoxGeometry(0.34, 0.06, 0.21), 0xd8dce0, 0, 0.85, 0))
  return mergeParts(parts)
}

function buildPersonArmGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Pivot at shoulder (0, 0, 0), hanging down to y = -0.52m
  parts.push(makePart(new T.BoxGeometry(0.095, 0.28, 0.1), 0xffffff, 0, -0.14, 0))
  parts.push(makePart(new T.BoxGeometry(0.085, 0.24, 0.09), 0xe8e2da, 0, -0.39, 0))
  return mergeParts(parts)
}

function buildPersonLegGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  // Pivot at hip (0, 0, 0), down to shoe sole at y = -0.84m
  parts.push(makePart(new T.BoxGeometry(0.13, 0.74, 0.14), 0xffffff, 0, -0.37, 0))
  parts.push(makePart(new T.BoxGeometry(0.135, 0.08, 0.23), 0x20242a, 0, -0.78, 0.04))
  parts.push(makePart(new T.BoxGeometry(0.14, 0.025, 0.24), 0xe2e8f0, 0, -0.828, 0.04))
  return mergeParts(parts)
}

function makeInstMat(opts: T.MeshStandardMaterialParameters, alwaysLit = false) {
  const m = new T.MeshStandardMaterial(opts)
  m.userData = { noAge: true, ...(alwaysLit ? { alwaysLit: true } : {}) }
  return m
}

function detectAviationBeacons(scene: T.Scene): { x: number; y: number; z: number; size: number; phase: number }[] {
  const beacons: { x: number; y: number; z: number; size: number; phase: number }[] = [
    { x: 185, y: 450, z: -195, size: 1.55, phase: 0.0 }, // Landmark 81 spire
    { x: -95, y: 252, z: -620, size: 1.55, phase: 0.7 } // Bitexco Financial Tower
  ]

  const addUnique = (x: number, y: number, z: number, size: number) => {
    for (const b of beacons) {
      if ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < 25) return
    }
    if (beacons.length < 20) {
      beacons.push({ x, y, z, size, phase: beacons.length * 0.43 })
    }
  }

  // Discover Vinhomes towers & 110kV pylons beacons placed in the static city model
  const clusters: { sx: number; sy: number; sz: number; maxY: number; n: number }[] = []
  const tmpV = new T.Vector3()
  scene.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material as T.MeshStandardMaterial | undefined
    if (!mat || !(mat instanceof T.MeshStandardMaterial)) return
    const isRedEmissive =
      mat.emissiveIntensity > 1.0 && mat.emissive.r > 0.6 && mat.emissive.g < 0.35 && mat.emissive.b < 0.35
    if (!isRedEmissive) return
    const pos = o.geometry.attributes.position
    if (!pos) return
    o.updateMatrixWorld()
    for (let i = 0; i < pos.count; i++) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld)
      const py = tmpV.y
      if (py < 18) continue
      const px = tmpV.x
      const pz = tmpV.z
      let matched = false
      for (const c of clusters) {
        const cx = c.sx / c.n
        const cy = c.sy / c.n
        const cz = c.sz / c.n
        if ((px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2 < 16) {
          c.sx += px
          c.sy += py
          c.sz += pz
          if (py > c.maxY) c.maxY = py
          c.n++
          matched = true
          break
        }
      }
      if (!matched && clusters.length < 24) {
        clusters.push({ sx: px, sy: py, sz: pz, maxY: py, n: 1 })
      }
    }
  })

  for (const c of clusters) {
    const cx = c.sx / c.n
    const cy = c.maxY + 0.15
    const cz = c.sz / c.n
    const size = cy > 150 ? 1.45 : cy > 55 ? 0.95 : 0.65
    addUnique(cx, cy, cz, size)
  }

  // Ensure key Vinhomes towers & 110kV corridor always have beacons if static beacons were not scanned
  const fallbackTowers: [number, number, number, number][] = [
    [135, 198, -110, 1.1],
    [155, 175, -245, 1.05],
    [225, 188, -165, 1.1],
    [118, 156, -185, 1.0],
    [95, 128, -58, 0.9],
    [-116, 100, -68, 0.9],
    [-128, 112, -212, 0.95],
    [-216, 108, -116, 0.95],
    [-64, 34, 88, 0.65],
    [-64, 34, -92, 0.65]
  ]
  for (const [fx, fy, fz, fs] of fallbackTowers) {
    if (beacons.length >= 18) break
    addUnique(fx, fy, fz, fs)
  }

  return beacons
}

type LaneVehicle = {
  road: 'dbp' | 'nhc'
  laneX: number
  dir: -1 | 1
  kind: 'car' | 'bus' | 'moto'
  typeSlot: number
  z: number
  vMax: number
  speed: number
  halfLen: number
  lampStart: number
}

type PersonSpec = {
  zone: 'platA' | 'platB' | 'concourse' | 'skybridge' | 'crosswalk' | 'vendor'
  x: number
  y: number
  z: number
  x0: number
  z0: number
  x1: number
  z1: number
  speed: number
  phase: number
  ry: number
  scale: number
  boardSide?: 1 | -1
  boardBayZ?: number
  crossZ?: number
  crossStartDir?: 1 | -1
}

export function createLivingSaigon(
  scene: T.Scene,
  probes: T.Data3DTexture
): (elapsed: number, doors: { doorOpenA: number; doorOpenB: number }) => void {
  const group = new T.Group()
  group.name = 'Living Saigon Layer'
  scene.add(group)

  const rnd = random(202605)

  // -------------------------------------------------------------------------
  // 1. Synced Platform A PSDs (48 leaves) & Amber Warning LEDs
  // -------------------------------------------------------------------------
  const psdGlassMat = makeInstMat({
    color: 0xa2d6e8,
    roughness: 0.09,
    metalness: 0.16,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  })
  const psdFrameMat = makeInstMat({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.56,
    vertexColors: true
  })
  const amberLedMat = makeInstMat(
    {
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.4,
      roughness: 0.2,
      metalness: 0.1
    },
    true
  )

  const psdGlassMesh = new T.InstancedMesh(new T.BoxGeometry(0.024, 0.94, 0.82), psdGlassMat, PSD_LEAVES)
  const psdFrameMesh = new T.InstancedMesh(buildPsdFrameGeometry(), psdFrameMat, PSD_LEAVES)
  const amberLedMesh = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.09, 0.12), amberLedMat, PSD_LEAVES + 4)

  // -------------------------------------------------------------------------
  // 2. Multi-Lane Flowing Traffic (~72 vehicles)
  // -------------------------------------------------------------------------
  const CAR_COUNT = 36
  const BUS_COUNT = 8
  const MOTO_COUNT = 28
  const LAMP_COUNT = (CAR_COUNT + BUS_COUNT) * 2 + MOTO_COUNT // 116

  const carBodyMat = makeInstMat({ color: 0xffffff, roughness: 0.25, metalness: 0.48, vertexColors: true })
  const carTrimMat = makeInstMat({ color: 0xffffff, roughness: 0.38, metalness: 0.42, vertexColors: true })
  const busMat = makeInstMat({ color: 0xffffff, roughness: 0.32, metalness: 0.24, vertexColors: true })
  const motoMat = makeInstMat({ color: 0xffffff, roughness: 0.36, metalness: 0.28, vertexColors: true })
  const headLampMat = makeInstMat(
    { color: 0xfff5d8, emissive: 0xfff5d8, emissiveIntensity: 4.0, roughness: 0.16, metalness: 0.08 },
    true
  )
  const tailLampMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.4, roughness: 0.18, metalness: 0.08 },
    true
  )

  const carBodyMesh = new T.InstancedMesh(buildCarBodyGeometry(), carBodyMat, CAR_COUNT)
  const carTrimMesh = new T.InstancedMesh(buildCarTrimGeometry(), carTrimMat, CAR_COUNT)
  const busMesh = new T.InstancedMesh(buildBusGeometry(), busMat, BUS_COUNT)
  const motoMesh = new T.InstancedMesh(buildMotoGeometry(), motoMat, MOTO_COUNT)
  const headLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.24, 0.11, 0.05), headLampMat, LAMP_COUNT)
  const tailLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.26, 0.11, 0.05), tailLampMat, LAMP_COUNT)

  // -------------------------------------------------------------------------
  // 3. Signal Heads, Walk/Don't-Walk Icons & Aviation Obstruction Beacons
  // -------------------------------------------------------------------------
  const signalHousingMat = makeInstMat({ color: 0xffffff, roughness: 0.42, metalness: 0.56, vertexColors: true })
  const redLedMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 4.0, roughness: 0.18, metalness: 0.08 },
    true
  )
  const greenLedMat = makeInstMat(
    { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 3.8, roughness: 0.18, metalness: 0.08 },
    true
  )

  const beacons = detectAviationBeacons(scene)
  const RED_LED_COUNT = 4 + 2 + beacons.length
  const signalHousingMesh = new T.InstancedMesh(buildSignalHousingGeometry(), signalHousingMat, 2)
  const redLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), redLedMat, RED_LED_COUNT)
  const greenLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), greenLedMat, 6)

  // -------------------------------------------------------------------------
  // 4. Animated Commuters, Pedestrians & Sidewalk Vendors (76 people)
  // -------------------------------------------------------------------------
  const PEOPLE_COUNT = 76
  const personHeadMat = makeInstMat({ color: 0xffffff, roughness: 0.65, metalness: 0.04, vertexColors: true })
  const personTorsoMat = makeInstMat({ color: 0xffffff, roughness: 0.72, metalness: 0.04, vertexColors: true })
  const personArmMat = makeInstMat({ color: 0xffffff, roughness: 0.72, metalness: 0.04, vertexColors: true })
  const personLegMat = makeInstMat({ color: 0xffffff, roughness: 0.76, metalness: 0.04, vertexColors: true })

  const personHeadMesh = new T.InstancedMesh(buildPersonHeadGeometry(), personHeadMat, PEOPLE_COUNT)
  const personTorsoMesh = new T.InstancedMesh(buildPersonTorsoGeometry(), personTorsoMat, PEOPLE_COUNT)
  const personArmLMesh = new T.InstancedMesh(buildPersonArmGeometry(), personArmMat, PEOPLE_COUNT)
  const personArmRMesh = new T.InstancedMesh(buildPersonArmGeometry(), personArmMat, PEOPLE_COUNT)
  const personLegLMesh = new T.InstancedMesh(buildPersonLegGeometry(), personLegMat, PEOPLE_COUNT)
  const personLegRMesh = new T.InstancedMesh(buildPersonLegGeometry(), personLegMat, PEOPLE_COUNT)

  const allMeshes: T.InstancedMesh[] = [
    psdGlassMesh,
    psdFrameMesh,
    amberLedMesh,
    carBodyMesh,
    carTrimMesh,
    busMesh,
    motoMesh,
    headLampMesh,
    tailLampMesh,
    signalHousingMesh,
    redLedMesh,
    greenLedMesh,
    personHeadMesh,
    personTorsoMesh,
    personArmLMesh,
    personArmRMesh,
    personLegLMesh,
    personLegRMesh
  ]

  for (const m of allMeshes) {
    m.castShadow = false
    m.receiveShadow = true
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(m)
  }

  // -------------------------------------------------------------------------
  // Populate Vehicles & Colors (48 Dien Bien Phu + 24 Nguyen Huu Canh = 72)
  // -------------------------------------------------------------------------
  const vehicles: LaneVehicle[] = []
  let carSlot = 0
  let busSlot = 0
  let motoSlot = 0
  let lampCursor = 0

  const carColors = [
    0xf1f5f9, // Pearl white
    0xcbd5e1, // Metallic silver
    0x334155, // Graphite SUV
    0xfacc15, // Vinasun / Saigon yellow taxi
    0x06b6d4, // Xanh SM cyan EV taxi
    0x991b1b, // Burgundy sedan
    0x1d4ed8 // Deep blue sedan
  ]
  const jacketColors = [0x16a34a, 0x0284c7, 0xdc2626, 0xf59e0b, 0x334155, 0x7c3aed, 0xf1f5f9]

  const registerVehicle = (
    road: 'dbp' | 'nhc',
    laneX: number,
    dir: -1 | 1,
    kind: 'car' | 'bus' | 'moto',
    z: number,
    vMax: number,
    colorSeed: number
  ) => {
    let typeSlot = 0
    if (kind === 'car') {
      typeSlot = carSlot++
      const col = new T.Color(carColors[colorSeed % carColors.length])
      carBodyMesh.setColorAt(typeSlot, col)
    } else if (kind === 'bus') {
      typeSlot = busSlot++
    } else {
      typeSlot = motoSlot++
      const col = new T.Color(jacketColors[colorSeed % jacketColors.length])
      motoMesh.setColorAt(typeSlot, col)
    }
    const lampsForVeh = kind === 'moto' ? 1 : 2
    const lampStart = lampCursor
    lampCursor += lampsForVeh
    const halfLen = kind === 'bus' ? 4.8 : kind === 'car' ? 2.25 : 0.9
    vehicles.push({ road, laneX, dir, kind, typeSlot, z, vMax, speed: vMax * 0.8, halfLen, lampStart })
  }

  // Dien Bien Phu 6 lanes (z in [-250, +250], elevated over Cau Sai Gon)
  const dbpLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: -54.5, dir: -1, speed: 11.4, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car', 'moto'] },
    { x: -50.2, dir: -1, speed: 13.4, kinds: ['car', 'car', 'moto', 'car', 'bus', 'car', 'car', 'moto'] },
    { x: -45.8, dir: -1, speed: 15.6, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -39.5, dir: 1, speed: 15.8, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -35.2, dir: 1, speed: 13.6, kinds: ['car', 'bus', 'car', 'car', 'moto', 'car', 'car', 'moto'] },
    { x: -31.0, dir: 1, speed: 11.6, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car'] }
  ]
  for (let li = 0; li < dbpLanes.length; li++) {
    const lane = dbpLanes[li]
    const n = lane.kinds.length
    for (let vi = 0; vi < n; vi++) {
      const z = -250 + ((vi + 0.35 + rnd() * 0.3) / n) * 500
      registerVehicle('dbp', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, li * 13 + vi)
    }
  }

  // Nguyen Huu Canh 4 lanes (z in [-195, +165], 24s signal cycle at z = -14.2m crosswalk)
  const nhcLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: 16.0, dir: -1, speed: 11.2, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto'] },
    { x: 19.2, dir: -1, speed: 13.5, kinds: ['car', 'car', 'car', 'moto', 'car', 'car'] },
    { x: 23.8, dir: 1, speed: 13.8, kinds: ['car', 'car', 'car', 'car', 'moto', 'car'] },
    { x: 27.0, dir: 1, speed: 11.5, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto'] }
  ]
  const nhcGroups: LaneVehicle[][] = []
  for (let li = 0; li < nhcLanes.length; li++) {
    const lane = nhcLanes[li]
    const n = lane.kinds.length
    const grp: LaneVehicle[] = []
    for (let vi = 0; vi < n; vi++) {
      const z = -195 + ((vi + 0.4 + rnd() * 0.2) / n) * 360
      registerVehicle('nhc', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, 100 + li * 11 + vi)
      grp.push(vehicles[vehicles.length - 1])
    }
    nhcGroups.push(grp)
  }

  if (carBodyMesh.instanceColor) carBodyMesh.instanceColor.needsUpdate = true
  if (motoMesh.instanceColor) motoMesh.instanceColor.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 2 static Traffic Signal Masts + Cantilevers + Crosswalk Boxes
  // -------------------------------------------------------------------------
  const dummy = new T.Object3D()
  dummy.rotation.order = 'YXZ'
  // West curb pole at x=+14.2, z=-14.2 arm extending +X over southbound lanes (+16.0, +19.2)
  dummy.position.set(14.2, -11.2, -14.2)
  dummy.rotation.set(0, 0, 0)
  dummy.scale.set(1, 1, 1)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(0, dummy.matrix)
  // East curb pole at x=+28.8, z=-14.2 arm extending -X over northbound lanes (+27.0, +23.8)
  dummy.position.set(28.8, -11.2, -14.2)
  dummy.rotation.set(0, Math.PI, 0)
  dummy.scale.set(1, 1, 1)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(1, dummy.matrix)
  signalHousingMesh.instanceMatrix.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 76 People (2F Platforms, 1F Concourse, Skybridge, Crosswalk, Vendors)
  // -------------------------------------------------------------------------
  const people: PersonSpec[] = []
  const shirtPalette = [
    0xf8fafc, 0x0284c7, 0x16a34a, 0xdc2626, 0xf59e0b, 0x1e293b, 0x38bdf8, 0xe11d48, 0x7c3aed, 0xfb923c, 0x0d9488
  ]
  const pantsPalette = [0x1e293b, 0x334155, 0x1f2937, 0x475569, 0x3f3f46, 0x57534e]

  const addPerson = (spec: PersonSpec) => {
    const idx = people.length
    if (idx >= PEOPLE_COUNT) return
    people.push(spec)
    const shirt = new T.Color(shirtPalette[(idx * 5 + Math.floor(rnd() * 4)) % shirtPalette.length])
    const pants = new T.Color(pantsPalette[(idx * 3 + Math.floor(rnd() * 3)) % pantsPalette.length])
    personTorsoMesh.setColorAt(idx, shirt)
    personArmLMesh.setColorAt(idx, shirt)
    personArmRMesh.setColorAt(idx, shirt)
    personLegLMesh.setColorAt(idx, pants)
    personLegRMesh.setColorAt(idx, pants)
  }

  // 2F Platform A (18 commuters: 8 PSD queuing/boarding, 10 longitudinal strollers clear of stairs/elevator)
  for (let i = 0; i < 8; i++) {
    const isEast = i < 4
    const bayIdx = [1, 4, 7, 10][i % 4]
    const bz = PSD_FIRST_Z + (PSD_STOP_START_IDX + bayIdx) * PSD_STEP_Z + (rnd() - 0.5) * 0.45
    const qx = isEast ? 3.2 + (i % 2) * 0.2 : -3.2 - (i % 2) * 0.2
    addPerson({
      zone: 'platA',
      x: qx,
      y: 0,
      z: bz,
      x0: qx,
      z0: bz,
      x1: qx,
      z1: bz,
      speed: 0,
      phase: rnd() * Math.PI * 2,
      ry: isEast ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.94 + rnd() * 0.1,
      boardSide: isEast ? 1 : -1,
      boardBayZ: bz
    })
  }
  for (let i = 0; i < 10; i++) {
    const sideX = (i % 2 === 0 ? 1 : -1) * (2.65 + (i % 3) * 0.22)
    const zStart = -44 + ((i * 8.5) % 86)
    const span = 18 + rnd() * 14
    const z0 = Math.max(-48, zStart - span * 0.5)
    const z1 = Math.min(48, zStart + span * 0.5)
    addPerson({
      zone: 'platA',
      x: sideX,
      y: 0,
      z: zStart,
      x0: sideX,
      z0,
      x1: sideX,
      z1,
      speed: 1.05 + rnd() * 0.45,
      phase: rnd() * Math.PI * 2,
      ry: i % 2 === 0 ? 0 : Math.PI,
      scale: 0.94 + rnd() * 0.11
    })
  }

  // 2F Platform B (8 commuters clear of stairwell)
  for (let i = 0; i < 8; i++) {
    const laneX = i < 4 ? -13.9 - (i % 2) * 0.35 : -19.4 + (i % 2) * 0.35
    const isWalk = i % 2 === 1
    const zMid = -34 + i * 9.5
    addPerson({
      zone: 'platB',
      x: laneX,
      y: 0,
      z: zMid,
      x0: laneX,
      z0: isWalk ? Math.max(-46, zMid - 12) : zMid,
      x1: laneX,
      z1: isWalk ? Math.min(46, zMid + 12) : zMid,
      speed: isWalk ? 1.05 + rnd() * 0.35 : 0,
      phase: rnd() * Math.PI * 2,
      ry: i < 4 ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.94 + rnd() * 0.1
    })
  }

  // 1F Concourse (16 passengers walking between ticket hall, AFC gates & escalators, y = -5.4m)
  const concourseCols = [-14.0, -10.2, -6.4, -3.1, 3.3]
  const concourseRows = [-34, -24, 24, 34]
  for (let i = 0; i < 16; i++) {
    const walkX = i < 6
    if (walkX) {
      const rz = concourseRows[i % concourseRows.length] + (i >= 4 ? 1.4 : 0)
      const cx = -12 + i * 3.2
      addPerson({
        zone: 'concourse',
        x: cx,
        y: -5.4,
        z: rz,
        x0: -15.5,
        z0: rz,
        x1: 4.5,
        z1: rz,
        speed: 1.15 + rnd() * 0.4,
        phase: rnd() * Math.PI * 2,
        ry: 0,
        scale: 0.94 + rnd() * 0.11
      })
    } else {
      const cx = concourseCols[(i - 6) % concourseCols.length]
      const cz = -30 + ((i - 6) * 11) % 60
      addPerson({
        zone: 'concourse',
        x: cx,
        y: -5.4,
        z: cz,
        x0: cx,
        z0: Math.max(-42, cz - 12),
        x1: cx,
        z1: Math.min(38, cz + 12),
        speed: 1.1 + rnd() * 0.45,
        phase: rnd() * Math.PI * 2,
        ry: 0,
        scale: 0.94 + rnd() * 0.11
      })
    }
  }

  // Skybridge (~106m span: y = -5.4m, z = -14.2m, x in [-62, +32])
  for (let i = 0; i < 8; i++) {
    const xStart = -54 + i * 11.2
    const sz = -14.2 + (i % 2 === 0 ? 0.72 : -0.72)
    addPerson({
      zone: 'skybridge',
      x: xStart,
      y: -5.4,
      z: sz,
      x0: -58,
      z0: sz,
      x1: 30,
      z1: sz,
      speed: 1.25 + rnd() * 0.4,
      phase: rnd() * Math.PI * 2,
      ry: i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.94 + rnd() * 0.1
    })
  }

  // Ground G Nguyen Huu Canh zebra crosswalk pedestrians (14 people: y = -11.2m, scattered naturally across curbs)
  for (let i = 0; i < 14; i++) {
    const startWest = i < 7
    const slot = i % 7
    const cz = -15.4 + (slot / 6) * 2.55 + (rnd() - 0.5) * 0.22
    const westX = 11.7 + (slot % 3) * 0.72 + (rnd() - 0.5) * 0.32
    const eastX = 29.75 + (slot % 3) * 0.78 + (rnd() - 0.5) * 0.34
    const xCurb = startWest ? westX : eastX
    addPerson({
      zone: 'crosswalk',
      x: xCurb,
      y: -11.2,
      z: cz,
      x0: westX,
      z0: cz,
      x1: eastX,
      z1: cz,
      speed: 1.85 + rnd() * 0.32,
      phase: rnd() * Math.PI * 2,
      ry: (startWest ? Math.PI * 0.5 : -Math.PI * 0.5) + (rnd() - 0.5) * 0.35,
      scale: 0.93 + rnd() * 0.11,
      crossZ: cz,
      crossStartDir: startWest ? 1 : -1
    })
  }

  // Ground G Sidewalk vendors & patrons around Banh mi / Nuoc mia / Ca phe carts (12 people: x in [32, 41], z in [-32, +20])
  const vendorSpots: [number, number, number, boolean][] = [
    [34.2, -26.5, -Math.PI * 0.5, false],
    [35.4, -25.8, Math.PI * 0.42, false],
    [35.2, -27.2, Math.PI * 0.55, false],
    [38.6, -24.2, -Math.PI * 0.25, true],
    [33.8, -4.5, -Math.PI * 0.48, false],
    [35.1, -3.8, Math.PI * 0.38, false],
    [35.5, -5.2, Math.PI * 0.62, false],
    [37.4, 2.5, 0, true],
    [34.4, 12.2, -Math.PI * 0.5, false],
    [35.6, 13.0, Math.PI * 0.46, false],
    [39.2, 16.5, Math.PI, true],
    [33.2, -18.0, 0, true]
  ]
  for (const [vx, vz, vry, walks] of vendorSpots) {
    addPerson({
      zone: 'vendor',
      x: vx,
      y: -11.2,
      z: vz,
      x0: vx,
      z0: walks ? Math.max(-31, vz - 5.5) : vz,
      x1: vx,
      z1: walks ? Math.min(19, vz + 5.5) : vz,
      speed: walks ? 0.95 + rnd() * 0.3 : 0,
      phase: rnd() * Math.PI * 2,
      ry: vry,
      scale: 0.94 + rnd() * 0.1
    })
  }

  if (personTorsoMesh.instanceColor) personTorsoMesh.instanceColor.needsUpdate = true
  if (personArmLMesh.instanceColor) personArmLMesh.instanceColor.needsUpdate = true
  if (personArmRMesh.instanceColor) personArmRMesh.instanceColor.needsUpdate = true
  if (personLegLMesh.instanceColor) personLegLMesh.instanceColor.needsUpdate = true
  if (personLegRMesh.instanceColor) personLegRMesh.instanceColor.needsUpdate = true

  // -------------------------------------------------------------------------
  // Simulation Helpers (Nguyen Huu Canh signal car-following + pre-warm)
  // -------------------------------------------------------------------------
  const NHC_MIN = -195
  const NHC_MAX = 165
  const NHC_SPAN = NHC_MAX - NHC_MIN

  function stepNhcTraffic(dt: number, sigT: number) {
    const redPhase = sigT >= 16
    const amberPhase = sigT >= 13 && sigT < 16

    for (const lane of nhcGroups) {
      const dir = lane[0].dir
      // Sort front-to-back along direction of travel
      lane.sort((a, b) => (b.z - a.z) * dir)

      for (let i = 0; i < lane.length; i++) {
        const v = lane[i]
        const ahead = lane[(i - 1 + lane.length) % lane.length]
        let centerDist = (ahead.z - v.z) * dir
        if (centerDist <= 0) centerDist += NHC_SPAN
        let effectiveGap = centerDist - (v.halfLen + ahead.halfLen)

        if (redPhase || amberPhase) {
          const stopLine = dir > 0 ? -19.5 : -8.8
          const frontZ = v.z + dir * v.halfLen
          const distToStop = (stopLine - frontZ) * dir
          if (redPhase && distToStop >= -1.2 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          } else if (amberPhase && distToStop > 8.5 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          }
        }

        const minStopGap = 2.4
        const desiredClear = minStopGap + v.vMax * 0.85
        const targetSpeed =
          effectiveGap <= minStopGap
            ? 0
            : v.vMax * Math.min(1, Math.max(0, (effectiveGap - minStopGap) / desiredClear))

        const accel = targetSpeed >= v.speed ? 4.4 : 7.6
        if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * dt)
        else v.speed = Math.max(targetSpeed, v.speed - accel * dt)

        // Hard anti-overlap safeguard
        if (effectiveGap < 1.2 && v.speed > 0) v.speed = 0

        v.z += dir * v.speed * dt
        if (v.z > NHC_MAX) v.z -= NHC_SPAN
        else if (v.z < NHC_MIN) v.z += NHC_SPAN
      }
    }
  }

  // Deterministic 20s pre-warm so Nguyen Huu Canh starts realistically spaced
  for (let w = 0; w < 200; w++) {
    const warmSigT = (((w * 0.1 - 20) % 24) + 24) % 24
    stepNhcTraffic(0.1, warmSigT)
  }

  let prevElapsed = 0
  const vehMat = new T.Matrix4()
  const lampLocal = new T.Matrix4()
  const lampWorld = new T.Matrix4()
  const partLocal = new T.Matrix4()
  const personRoot = new T.Matrix4()
  const partWorld = new T.Matrix4()
  const tmpPos = new T.Vector3()
  const tmpScale = new T.Vector3()
  const idQuat = new T.Quaternion()

  const update = (elapsed: number, doors: { doorOpenA: number; doorOpenB: number }) => {
    const rawDt = elapsed - prevElapsed
    prevElapsed = elapsed
    if (rawDt > 0) {
      if (rawDt <= 0.25) {
        const sigTNow = ((elapsed % 24) + 24) % 24
        stepNhcTraffic(rawDt, sigTNow)
      } else {
        // Fast-forward discrete 0.1s steps on large time jumps (up to 24s cycle)
        const simSpan = Math.min(24, rawDt)
        const steps = Math.max(1, Math.round(simSpan / 0.1))
        const stepDt = simSpan / steps
        const tBase = elapsed - simSpan
        for (let s = 1; s <= steps; s++) {
          const st = (((tBase + s * stepDt) % 24) + 24) % 24
          stepNhcTraffic(stepDt, st)
        }
      }
    }

    const sigT = ((elapsed % 24) + 24) % 24
    const isVehGreen = sigT < 13
    const isVehAmber = sigT >= 13 && sigT < 16
    const isVehRed = sigT >= 16

    // -----------------------------------------------------------------------
    // A. Platform A Synced PSD Leaves & Amber Warning LEDs
    // -----------------------------------------------------------------------
    const movingA = doors.doorOpenA > 0.01 && doors.doorOpenA < 0.99
    const movingB = doors.doorOpenB > 0.01 && doors.doorOpenB < 0.99
    const flashOn = Math.sin(elapsed * 22) > -0.2

    let leafIdx = 0
    for (let k = 0; k < PSD_BAYS; k++) {
      const bayZ = PSD_FIRST_Z + (PSD_STOP_START_IDX + k) * PSD_STEP_Z
      for (const side of [0, 1] as const) {
        const xEdge = side === 0 ? 4.23 : -4.23
        const openVal = side === 0 ? doors.doorOpenA : doors.doorOpenB
        const isMoving = side === 0 ? movingA : movingB
        const slide = 0.62 * openVal

        for (const dir of [-1, 1] as const) {
          const lz = bayZ + dir * (0.45 + slide)
          const ry = dir > 0 ? 0 : Math.PI

          dummy.position.set(xEdge, 0.62, lz)
          dummy.rotation.set(0, ry, 0)
          dummy.scale.set(1, 1, 1)
          dummy.updateMatrix()
          psdGlassMesh.setMatrixAt(leafIdx, dummy.matrix)

          dummy.position.set(xEdge, 0, lz)
          dummy.updateMatrix()
          psdFrameMesh.setMatrixAt(leafIdx, dummy.matrix)

          // Amber warning LEDs above each bay (indices 0..47)
          if (isMoving && flashOn) {
            dummy.position.set(xEdge, 1.26, bayZ + dir * 0.95)
          } else {
            dummy.position.set(0, -500, 0)
          }
          dummy.rotation.set(0, 0, 0)
          dummy.scale.set(0.45, 0.4, 0.85)
          dummy.updateMatrix()
          amberLedMesh.setMatrixAt(leafIdx, dummy.matrix)

          leafIdx++
        }
      }
    }
    psdGlassMesh.instanceMatrix.needsUpdate = true
    psdFrameMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // B. Flowing Traffic (Dien Bien Phu continuous + Nguyen Huu Canh signalized)
    // -----------------------------------------------------------------------
    for (const v of vehicles) {
      let z = v.z
      let y = -11.2
      let pitch = 0

      if (v.road === 'dbp') {
        const raw = v.z + v.dir * v.vMax * elapsed + 250
        z = ((raw % 500) + 500) % 500 - 250
        y = sampleDienBienPhuY(z)
        const forwardSlope = sampleDienBienPhuY(z + 0.5 * v.dir) - sampleDienBienPhuY(z - 0.5 * v.dir)
        pitch = Math.atan2(forwardSlope, 1.0)
      }

      dummy.position.set(v.laneX, y, z)
      dummy.rotation.set(-pitch, v.dir > 0 ? 0 : Math.PI, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      vehMat.copy(dummy.matrix)

      if (v.kind === 'car') {
        carBodyMesh.setMatrixAt(v.typeSlot, vehMat)
        carTrimMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.66 : 0.66
          lampLocal.makeTranslation(sx, 0.54, 2.18)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.62, -2.18)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else if (v.kind === 'bus') {
        busMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.88 : 0.88
          lampLocal.makeTranslation(sx, 0.68, 4.72)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.88, -4.72)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else {
        motoMesh.setMatrixAt(v.typeSlot, vehMat)
        lampLocal.compose(tmpPos.set(0, 0.92, 0.52), idQuat, tmpScale.set(0.55, 0.85, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        headLampMesh.setMatrixAt(v.lampStart, lampWorld)

        lampLocal.compose(tmpPos.set(0, 0.72, -0.68), idQuat, tmpScale.set(0.48, 0.75, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        tailLampMesh.setMatrixAt(v.lampStart, lampWorld)
      }
    }

    carBodyMesh.instanceMatrix.needsUpdate = true
    carTrimMesh.instanceMatrix.needsUpdate = true
    busMesh.instanceMatrix.needsUpdate = true
    motoMesh.instanceMatrix.needsUpdate = true
    headLampMesh.instanceMatrix.needsUpdate = true
    tailLampMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // C. Signal Heads, Pedestrian Walk/Don't-Walk LEDs & Aviation Beacons
    // -----------------------------------------------------------------------
    const signalHeads: [number, number][] = [
      [16.0, 1],
      [19.2, 1],
      [23.8, -1],
      [27.0, -1]
    ]
    for (let i = 0; i < 4; i++) {
      const [sx, faceZ] = signalHeads[i]
      const lz = -14.2 + faceZ * 0.14

      // Red (top y = 5.40 above ground)
      dummy.position.set(sx, isVehRed ? -11.2 + 5.4 : -500, lz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.78, 0.78, 0.55)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(i, dummy.matrix)

      // Amber (middle y = 5.10 above ground, indices 48..51 in amberLedMesh)
      dummy.position.set(sx, isVehAmber ? -11.2 + 5.1 : -500, lz)
      dummy.scale.set(0.78, 0.78, 0.55)
      dummy.updateMatrix()
      amberLedMesh.setMatrixAt(PSD_LEAVES + i, dummy.matrix)

      // Green (bottom y = 4.80 above ground)
      dummy.position.set(sx, isVehGreen ? -11.2 + 4.8 : -500, lz)
      dummy.scale.set(0.78, 0.78, 0.55)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(i, dummy.matrix)
    }

    // 2 Crosswalk Pedestrian Wait/Walk LEDs at x = +14.2 & +28.8, y = -11.2 + 3.85, z = -14.2
    const walkBlink = sigT < 22 || Math.sin(elapsed * 16) > 0
    for (let p = 0; p < 2; p++) {
      const px = p === 0 ? 14.56 : 28.44
      // Don't-Walk Red (0..16s)
      dummy.position.set(px, !isVehRed ? -11.2 + 3.98 : -500, -14.2)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.55, 0.75, 0.75)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(4 + p, dummy.matrix)

      // Walk Green (16..24s)
      dummy.position.set(px, isVehRed && walkBlink ? -11.2 + 3.72 : -500, -14.2)
      dummy.scale.set(0.55, 0.75, 0.75)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(4 + p, dummy.matrix)
    }

    // Blinking Red Aviation Obstruction Beacons
    for (let b = 0; b < beacons.length; b++) {
      const bk = beacons[b]
      const pulse = Math.sin(elapsed * 3.1 + bk.phase)
      const lit = pulse > -0.15
      const s = lit ? bk.size * (0.85 + 0.25 * Math.max(0, pulse)) : 0
      dummy.position.set(bk.x, lit ? bk.y : -500, bk.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(Math.max(0.1, s))
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(6 + b, dummy.matrix)
    }

    amberLedMesh.instanceMatrix.needsUpdate = true
    redLedMesh.instanceMatrix.needsUpdate = true
    greenLedMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // D. Animated Commuters, Pedestrians & Sidewalk Vendors (76 people)
    // -----------------------------------------------------------------------
    const cycleIdx = Math.floor(elapsed / 24)
    const walkPhase = isVehRed ? Math.min(1, Math.max(0, (sigT - 16) / 7.2)) : 0

    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      let px = p.x
      const py = p.y
      let pz = p.z
      let ry = p.ry
      let strideAmp = 0
      let stridePhase = p.phase

      if (p.zone === 'crosswalk') {
        const flip = cycleIdx % 2 === 1 ? -1 : 1
        const dirNow = (p.crossStartDir ?? 1) * flip
        const xFrom = dirNow > 0 ? p.x0 : p.x1
        const xTo = dirNow > 0 ? p.x1 : p.x0
        const smoothT = walkPhase * walkPhase * (3 - 2 * walkPhase)
        px = xFrom + (xTo - xFrom) * smoothT
        ry = dirNow > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
        if (isVehRed && walkPhase > 0.01 && walkPhase < 0.99) {
          strideAmp = 0.52
          stridePhase = p.phase + elapsed * 7.2
        }
      } else if (p.boardSide !== undefined && p.boardBayZ !== undefined) {
        const doorAmt = p.boardSide > 0 ? doors.doorOpenA : doors.doorOpenB
        const stepOffset = doorAmt > 0.45 ? 0.42 * Math.sin((doorAmt - 0.45) * 2.5) : 0
        px = p.x + p.boardSide * stepOffset
        ry = p.boardSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
        if (Math.abs(stepOffset) > 0.08 && doorAmt < 0.96) {
          strideAmp = 0.3
          stridePhase = p.phase + elapsed * 5.0
        }
      } else if (p.speed > 0) {
        const dx = p.x1 - p.x0
        const dz = p.z1 - p.z0
        const dist = Math.hypot(dx, dz)
        if (dist > 0.1) {
          const tripDur = dist / p.speed
          const uRaw = ((elapsed + p.phase * 3.7) % (tripDur * 2)) / tripDur
          const forward = uRaw <= 1
          const tLin = forward ? uRaw : 2 - uRaw
          px = p.x0 + dx * tLin
          pz = p.z0 + dz * tLin
          const dirSign = forward ? 1 : -1
          ry = Math.atan2(dx * dirSign, dz * dirSign)
          strideAmp = 0.48
          stridePhase = p.phase + elapsed * (p.speed * 4.4)
        }
      }

      const legSwing = Math.sin(stridePhase) * strideAmp
      const armSwing = -legSwing * 0.72
      const bob = Math.abs(Math.sin(stridePhase)) * (strideAmp > 0 ? 0.032 : 0) + Math.sin(elapsed * 1.8 + p.phase) * 0.004

      dummy.position.set(px, py + bob, pz)
      dummy.rotation.set(0, ry, 0)
      dummy.scale.setScalar(p.scale)
      dummy.updateMatrix()
      personRoot.copy(dummy.matrix)

      personHeadMesh.setMatrixAt(i, personRoot)
      personTorsoMesh.setMatrixAt(i, personRoot)

      // Left arm & Right arm swing opposite to Left & Right legs
      partLocal.makeRotationX(armSwing).setPosition(0.23, 1.38, 0)
      partWorld.multiplyMatrices(personRoot, partLocal)
      personArmLMesh.setMatrixAt(i, partWorld)

      partLocal.makeRotationX(-armSwing).setPosition(-0.23, 1.38, 0)
      partWorld.multiplyMatrices(personRoot, partLocal)
      personArmRMesh.setMatrixAt(i, partWorld)

      partLocal.makeRotationX(legSwing).setPosition(0.1, 0.84, 0)
      partWorld.multiplyMatrices(personRoot, partLocal)
      personLegLMesh.setMatrixAt(i, partWorld)

      partLocal.makeRotationX(-legSwing).setPosition(-0.1, 0.84, 0)
      partWorld.multiplyMatrices(personRoot, partLocal)
      personLegRMesh.setMatrixAt(i, partWorld)
    }

    personHeadMesh.instanceMatrix.needsUpdate = true
    personTorsoMesh.instanceMatrix.needsUpdate = true
    personArmLMesh.instanceMatrix.needsUpdate = true
    personArmRMesh.instanceMatrix.needsUpdate = true
    personLegLMesh.instanceMatrix.needsUpdate = true
    personLegRMesh.instanceMatrix.needsUpdate = true
  }

  update(0, { doorOpenA: 0, doorOpenB: 0 })
  lightMaterials(group, probes, true)

  return update
}
