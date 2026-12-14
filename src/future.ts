import * as T from 'three'
import { ball, box, paint, random, rod, tube } from './parts'
import { buildTrainCarriage } from './train'
import { yieldPage } from './startup'

function organicMat(color: T.ColorRepresentation, roughness = 0.78, sway = true, swim = false, finish = 'foliage') {
  const m = new T.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02,
    side: T.DoubleSide
  })
  m.userData = { organic: true, sway, swim, finish }
  return m
}

const banyanBark = organicMat(0x524133, 0.92, false, false, 'bark')
const vineGreen = organicMat(0x3a6b2e, 0.74, true, false, 'vine')
const fernBright = organicMat(0x4d8a34, 0.72, true, false, 'foliage')
const fernDeep = organicMat(0x2e5e26, 0.76, true, false, 'foliage')
const hyacinthPad = organicMat(0x3e7a30, 0.64, true, false, 'pond')
const hyacinthFlower = organicMat(0x9b72cf, 0.68, true, false, 'pond')
const riverGrassMat = organicMat(0x285a30, 0.78, false, false, 'riverGrass')
riverGrassMat.userData.underwater = true

function addFernClump(parent: T.Group, x: number, y: number, z: number, scale: number, rnd: () => number) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  const fronds = 5 + Math.floor(rnd() * 4)
  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * Math.PI * 2 + rnd() * 0.4
    const len = (0.35 + rnd() * 0.45) * scale
    const h = (0.28 + rnd() * 0.35) * scale
    const mat = i % 2 === 0 ? fernBright : fernDeep
    const tipX = Math.cos(ang) * len
    const tipZ = Math.sin(ang) * len
    const blade = box(g, mat, tipX * 0.5, h * 0.45, tipZ * 0.5, 0.08 * scale, len * 0.95, 0.02 * scale, 0.45, -ang, 0)
    blade.castShadow = true
  }
}

function addBanyanColumn(parent: T.Group, cx: number, z: number, rnd: () => number) {
  // Twisted aerial banyan roots wrapping the steel V-columns & hanging down from the arches
  const strandCount = 3 + Math.floor(rnd() * 3)
  for (let i = 0; i < strandCount; i++) {
    const a0 = rnd() * Math.PI * 2
    const pts = [
      new T.Vector3(cx + Math.cos(a0) * 0.24, 0.0, z + Math.sin(a0) * 0.24),
      new T.Vector3(cx + Math.cos(a0 + 1.1) * 0.28, 1.3, z + Math.sin(a0 + 1.1) * 0.28),
      new T.Vector3(cx + Math.cos(a0 + 2.3) * 0.25, 2.8, z + Math.sin(a0 + 2.3) * 0.25),
      new T.Vector3(cx + Math.cos(a0 + 3.2) * 0.32, 4.3, z + Math.sin(a0 + 3.2) * 0.32)
    ]
    const root = tube(parent, banyanBark, pts, 0.032 + rnd() * 0.025, 14, 6)
    root.castShadow = true
  }
  // Hanging vine lianas swaying from the canopy arch
  for (let i = 0; i < 4; i++) {
    const vx = cx + (rnd() - 0.5) * 4.4
    const vz = z + (rnd() - 0.5) * 5.2
    const drop = 1.4 + rnd() * 2.1
    const vPts = [
      new T.Vector3(vx, 4.85, vz),
      new T.Vector3(vx + (rnd() - 0.5) * 0.25, 4.85 - drop * 0.5, vz + (rnd() - 0.5) * 0.25),
      new T.Vector3(vx + (rnd() - 0.5) * 0.35, 4.85 - drop, vz + (rnd() - 0.5) * 0.35)
    ]
    tube(parent, vineGreen, vPts, 0.014 + rnd() * 0.01, 10, 5)
  }
}

function addWaterHyacinths(parent: T.Group, rnd: () => number) {
  // Floating Saigon river water hyacinths (luc binh) in flooded Track 1 & Track 2 canals
  for (let i = 0; i < 42; i++) {
    const trackX = i % 2 === 0 ? -6.45 : 6.45
    const x = trackX + (rnd() - 0.5) * 2.6
    const z = -46 + rnd() * 92
    if (trackX < 0 && z > -10 && z < 16) continue // avoid colliding with derelict train body
    const g = new T.Group()
    g.position.set(x, -0.24, z)
    parent.add(g)
    const leaves = 3 + Math.floor(rnd() * 3)
    for (let k = 0; k < leaves; k++) {
      const a = (k / leaves) * Math.PI * 2 + rnd() * 0.4
      ball(g, hyacinthPad, Math.cos(a) * 0.14, 0.03, Math.sin(a) * 0.14, 0.13, 0.02, 0.1)
    }
    if (rnd() > 0.45) {
      rod(g, hyacinthFlower, 0, 0.02, 0, 0, 0.16, 0, 0.022, 6)
    }
  }

  // Submerged aquatic river grass swaying beneath Track 2 & Track 1 water
  for (let i = 0; i < 55; i++) {
    const trackX = i % 2 === 0 ? -6.45 : 6.45
    const gx = trackX + (rnd() - 0.5) * 2.4
    const gz = -44 + rnd() * 88
    const blade = box(parent, riverGrassMat, gx, -0.44, gz, 0.06, 0.32, 0.02, 0, rnd() * Math.PI, 0)
    blade.userData.underwater = true
  }
}

function addDerelictTrain(parent: T.Group, rnd: () => number) {
  // Mossy abandoned Hitachi Metro carriage resting tilted in flooded Track 2 canal
  const trainGroup = new T.Group()
  trainGroup.position.set(-6.45, -0.05, 4.5)
  trainGroup.rotation.z = 0.042
  trainGroup.rotation.y = 0.015
  parent.add(trainGroup)

  buildTrainCarriage(trainGroup, 0, 1)
  // Cloak train roof and side in tropical moss & ferns
  for (let i = 0; i < 12; i++) {
    addFernClump(trainGroup, (rnd() - 0.5) * 2.1, 2.82, -8 + i * 1.5, 0.9 + rnd() * 0.6, rnd)
  }
}

export async function transformToFuture(raw: T.Group) {
  const rnd = random(212605)
  const toRemove: T.Object3D[] = []
  const clonedMats = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()

  raw.traverse(o => {
    // Tear ~38% of PVDF tensile membrane panels in select bays so tropical sunlight pours through
    if (o.userData.roofPanel) {
      const bay = o.userData.bayIndex as number
      const seg = o.userData.segIndex as number
      const tearZone =
        (bay === 1 || bay === 2 || bay === 5 || bay === 6 || bay === 9 || bay === 10) &&
        (seg === 1 || seg === 2 || seg === 3 || seg === 4)
      if (tearZone && rnd() < 0.72) {
        toRemove.push(o)
        return
      }
      if (rnd() < 0.25) {
        o.rotation.x += (rnd() - 0.5) * 0.08
        o.rotation.z += (rnd() - 0.5) * 0.09
        o.position.y -= rnd() * 0.18
      }
    }

    // Slide/open or tilt a few Platform Screen Door glass leaves
    if (o.userData.psdLeaf && rnd() < 0.28) {
      o.position.z += (rnd() - 0.5) * 0.5
      o.rotation.x += (rnd() - 0.5) * 0.06
    }

    // Grow tropical vertical-forest greenery onto Landmark 81 & skyline towers
    if (o instanceof T.Mesh && o.userData.skylineTower && rnd() < 0.55) {
      const greenOverlay = box(
        o.parent!,
        fernDeep,
        o.position.x,
        o.position.y + o.scale.y * 0.22,
        o.position.z,
        o.scale.x * 1.03,
        o.scale.y * 0.45,
        o.scale.z * 1.03
      )
      greenOverlay.userData.organic = true
    }

    // Kill 2026 electrical lighting & dim emissive signs for abandoned 2126 era
    if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
      const m = o.material
      if (!m.userData.organic) {
        let cloned = clonedMats.get(m)
        if (!cloned) {
          cloned = m.clone()
          if (m.emissiveIntensity > 1.2 && m.emissiveMap) {
            cloned.color.multiplyScalar(0.08)
          } else if (m.emissiveIntensity > 1.2 && !m.map) {
            cloned.color.setHex(0x6b7068)
          }
          cloned.emissiveIntensity = 0
          cloned.emissiveMap = null
          cloned.emissive.setHex(0x000000)
          clonedMats.set(m, cloned)
        }
        o.material = cloned
      }
    }
  })

  for (const r of toRemove) {
    r.parent?.remove(r)
  }

  await yieldPage()

  // Derelict Hitachi car + flooded canal flora
  addDerelictTrain(raw, rnd)
  addWaterHyacinths(raw, rnd)

  // Banyan roots wrapping canopy V-columns & hanging vines along Ga Tan Cang
  for (let z = -40; z <= 40; z += 16) {
    addBanyanColumn(raw, z >= -20 && z <= -8 ? -1.72 : -0.92, z, rnd)
    addBanyanColumn(raw, z >= -20 && z <= -8 ? 1.72 : 0.92, z, rnd)
  }

  // Lush platform ferns & monstera clumps reclaiming tactile strips & seating bays
  for (let i = 0; i < 48; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const fx = side * (2.6 + rnd() * 1.25)
    const fz = -46 + rnd() * 92
    if (Math.abs(fx) < 2.1 && fz > -20 && fz < -6) continue
    if (Math.abs(fx) < 1.8 && fz > 7 && fz < 13) continue
    addFernClump(raw, fx, 0, fz, 0.75 + rnd() * 0.7, rnd)
  }

  // Widen Saigon River floodwaters into lower district plain
  const floodPlain = box(raw, paint(0x16443d, 0.14, 0.32), -20, -10.2, 0, 820, 0.2, 820)
  floodPlain.userData.underwater = true
}

export function createFishShoals(scene: T.Object3D) {
  const fishMat = organicMat(0xd4a359, 0.35, false, true, 'fish')
  fishMat.userData.underwater = true
  const shoal: { mesh: T.Mesh; cx: number; cz: number; r: number; speed: number; phase: number }[] = []
  const rnd = random(7741)

  for (let i = 0; i < 28; i++) {
    const cx = i % 2 === 0 ? -6.45 + (rnd() - 0.5) * 1.2 : 6.45 + (rnd() - 0.5) * 1.2
    const cz = -38 + rnd() * 76
    const geo = new T.ConeGeometry(0.032, 0.18, 5)
    geo.rotateX(Math.PI / 2)
    const mesh = new T.Mesh(geo, fishMat)
    mesh.userData.underwater = true
    mesh.position.set(cx, -0.44 - rnd() * 0.12, cz)
    scene.add(mesh)
    shoal.push({
      mesh,
      cx,
      cz,
      r: 0.45 + rnd() * 0.85,
      speed: 0.7 + rnd() * 0.9,
      phase: rnd() * Math.PI * 2
    })
  }

  return (t: number) => {
    for (const f of shoal) {
      const a = t * f.speed + f.phase
      f.mesh.position.x = f.cx + Math.cos(a) * f.r * 0.55
      f.mesh.position.z = f.cz + Math.sin(a) * f.r
      f.mesh.rotation.y = -a
    }
  }
}

export function createWindfall(scene: T.Object3D) {
  const leafMat = organicMat(0x8a9a42, 0.72, false, false, 'windfall')
  const count = 48
  const dummy = new T.Object3D()
  const geo = new T.PlaneGeometry(0.11, 0.065)
  const inst = new T.InstancedMesh(geo, leafMat, count)
  inst.frustumCulled = false
  scene.add(inst)

  const rnd = random(9931)
  const leaves = Array.from({ length: count }, () => ({
    x: (rnd() - 0.5) * 14,
    y: 0.4 + rnd() * 4.5,
    z: (rnd() - 0.5) * 76,
    speed: 0.25 + rnd() * 0.35,
    phase: rnd() * Math.PI * 2
  }))

  return (t: number) => {
    for (let i = 0; i < count; i++) {
      const l = leaves[i]
      const py = ((l.y - t * l.speed) % 4.5 + 4.5) % 4.5 + 0.15
      dummy.position.set(
        l.x + Math.sin(t * 0.9 + l.phase) * 0.75,
        py,
        l.z + Math.cos(t * 0.7 + l.phase) * 0.9
      )
      dummy.rotation.set(t * 1.4 + l.phase, t * 0.9, Math.sin(t + l.phase) * 0.8)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  }
}
