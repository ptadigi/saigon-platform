import * as T from 'three'
import { reclaimCityFor2126 } from './city'
import { buildCanalLotusAndHyacinths, buildStationOvergrowth, createLeafBuilder } from './foliage'
import { box, paint, random, rod } from './parts'
import { yieldPage } from './startup'
import { buildTrainCarriage } from './train'
import { trackLevel } from './waterline'

function addTornRoofFlap(parent: T.Group, center: T.Vector3, rnd: () => number, mat: T.MeshStandardMaterial) {
  const verts: number[] = []
  const ix: number[] = []
  const w = 1.6 + rnd() * 0.9
  const drop = 0.65 + rnd() * 0.75
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    const x = center.x + (t - 0.5) * w
    const rag = 0.35 + rnd() * 0.65
    verts.push(x, center.y + 0.08, center.z - 0.4 + rnd() * 0.8)
    verts.push(x + (rnd() - 0.5) * 0.2, center.y - drop * rag, center.z + 0.35 + rnd() * 0.6)
    if (i > 0) {
      const a = (i - 1) * 2
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, mat)
  mesh.castShadow = true
  parent.add(mesh)
}

function addDanglingFixturesAndCables(parent: T.Group, rnd: () => number) {
  const housingIron = paint(0x4e4234, 0.82, 0.42)
  const deadTube = paint(0x888e84, 0.74, 0.08)
  const rustCap = paint(0x7c4328, 0.84, 0.36)
  const cableMat = paint(0x232420, 0.84, 0.1)

  const slots: [number, number][] = [
    [-2.55, -36],
    [2.55, -28],
    [-2.55, 2],
    [2.55, 30]
  ]
  for (const [lx, lz] of slots) {
    const tilt = (lx > 0 ? 1 : -1) * (0.18 + rnd() * 0.22)
    const fx = new T.Group()
    fx.position.set(lx, 3.22, lz)
    fx.rotation.x = tilt
    fx.rotation.y = (rnd() - 0.5) * 0.25
    parent.add(fx)
    box(fx, housingIron, 0, 0, 0, 0.17, 0.075, 2.45)
    rod(fx, deadTube, -0.04, -0.055, -1.16, -0.04, -0.055, 1.16, 0.02, 6)
    box(fx, rustCap, 0, -0.04, -1.21, 0.18, 0.08, 0.04)
    box(fx, rustCap, 0, -0.04, 1.21, 0.18, 0.08, 0.04)
    rod(parent, cableMat, lx, 3.35, lz - 0.9, lx + (rnd() - 0.5) * 0.3, 4.45, lz - 0.7, 0.012, 5)

    // Two sagging torn power/comms cables per torn skylight zone
    for (let k = 0; k < 2; k++) {
      const z0 = lz - 2.6 + k * 2.2
      const len = 2.4 + rnd() * 2.2
      const sag = 0.65 + rnd() * 1.1
      const pts = Array.from({ length: 7 }, (_, i) => {
        const t = i / 6
        return new T.Vector3(
          lx + (k - 0.5) * 0.65 + Math.sin(t * 3.1 + k) * 0.25,
          4.15 - sag * 4 * t * (1 - t),
          z0 + len * t
        )
      })
      const curve = new T.CatmullRomCurve3(pts)
      parent.add(new T.Mesh(new T.TubeGeometry(curve, 12, 0.01 + rnd() * 0.008, 5, false), cableMat))
    }
  }
}

function addPlatformRubble(parent: T.Group, rnd: () => number) {
  const stones = [0x6e6a60, 0x878072, 0x5c5b50].map(c => paint(c, 0.95, 0.02))
  const rustBar = paint(0x63412b, 0.92, 0.45)
  const chunkGeos = Array.from({ length: 6 }, () => {
    const g = new T.DodecahedronGeometry(1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i)
      const vy = p.getY(i)
      const vz = p.getZ(i)
      const s = 0.84 + 0.25 * Math.sin((vx + vy * 19 + vz * 37) * 9)
      p.setXYZ(i, vx * s, vy * s, vz * s)
    }
    g.computeVertexNormals()
    return g
  })

  // Weather-broken concrete debris & fallen purlin straps near torn bays & curb edges
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const cx = side * (2.65 + rnd() * 1.08)
    const cz = -46 + rnd() * 92
    if (Math.abs(cx) < 1.9 && cz > -21 && cz < -7) continue
    if (Math.abs(cx) < 1.8 && cz > 7 && cz < 13.5) continue
    const clusterR = 0.07 + rnd() * 0.14
    for (let k = 0; k < 5; k++) {
      const r = clusterR * (0.35 + rnd() * 0.75) * (1 - k * 0.12)
      const a = rnd() * Math.PI * 2
      const dr = k * 0.06
      const m = new T.Mesh(chunkGeos[(i + k) % chunkGeos.length], stones[(i + k) % stones.length])
      m.position.set(cx + Math.cos(a) * dr, r * 0.25, cz + Math.sin(a) * dr)
      m.rotation.set(rnd() * 0.7, a, rnd() * 0.7)
      m.scale.set(r, r * (0.32 + rnd() * 0.45), r * (0.6 + rnd() * 0.8))
      parent.add(m)
    }
    if (i % 5 === 0) {
      box(parent, rustBar, cx, 0.04, cz, 0.055, 0.016, 0.65 + rnd() * 0.8, 0.04, rnd() * 1.6, 0.12)
    }
  }
}

function addDerelictTrain(parent: T.Group, rnd: () => number) {
  const trainGroup = new T.Group()
  trainGroup.position.set(-6.45, -0.05, 2.0)
  trainGroup.rotation.z = 0.036
  trainGroup.rotation.y = 0.012
  parent.add(trainGroup)

  buildTrainCarriage(trainGroup, 0, 1)

  const leafGroup = new T.Group()
  trainGroup.add(leafGroup)
  const { blade, finish } = createLeafBuilder(leafGroup, rnd)
  for (let i = 0; i < 18; i++) {
    const tx = (rnd() - 0.5) * 2.2
    const tz = -8.5 + rnd() * 17
    const at = new T.Vector3(tx, 2.86, tz)
    for (let k = 0; k < 8; k++) {
      const a = k * 2.399 + rnd() * 0.4
      blade(at, 2, a, 0.42 + rnd() * 0.35, 0.22 + rnd() * 0.14, 0.45 + rnd() * 0.5, 0.3, rnd())
    }
  }
  finish()
}

function addSubmergedRiverGrass(parent: T.Group, rnd: () => number) {
  const grassMat = new T.MeshStandardMaterial({
    color: 0x26522e,
    roughness: 0.78,
    metalness: 0.02,
    side: T.DoubleSide
  })
  grassMat.userData = { organic: true, sway: false, underwater: true, finish: 'riverGrass' }

  const verts: number[] = []
  const ix: number[] = []
  for (let i = 0; i < 90; i++) {
    const trackX = i % 2 === 0 ? -6.45 : 6.45
    const x = trackX + (rnd() - 0.5) * 2.5
    const z = -45 + rnd() * 90
    if (trackX < 0 && z > -11 && z < 14) continue
    const a = rnd() * Math.PI * 2
    const dx = Math.cos(a) * 0.038
    const dz = Math.sin(a) * 0.038
    const h = 0.18 + rnd() * 0.14
    const base = verts.length / 3
    verts.push(
      x - dx, trackLevel - 0.28, z - dz,
      x + dx, trackLevel - 0.28, z + dz,
      x + dx * 0.35 + (rnd() - 0.5) * 0.05, trackLevel - 0.28 + h, z + dz * 0.35
    )
    ix.push(base, base + 1, base + 2)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, grassMat)
  mesh.userData.underwater = true
  parent.add(mesh)
}

export async function transformToFuture(raw: T.Group) {
  const rnd = random(212605)
  const toRemove: T.Object3D[] = []
  const tornCenters: T.Vector3[] = []
  const clonedMats = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()

  const tornFabricMat = new T.MeshStandardMaterial({
    color: 0xaab0aa,
    roughness: 0.84,
    metalness: 0.02,
    side: T.DoubleSide
  })
  tornFabricMat.userData = { organic: false, sway: true, finish: 'tensile' }

  raw.traverse(o => {
    if (o.userData.roofPanel) {
      const bay = o.userData.bayIndex as number
      const seg = o.userData.segIndex as number
      const tearZone =
        (bay === 1 || bay === 2 || bay === 5 || bay === 6 || bay === 9 || bay === 10) &&
        seg >= 1 &&
        seg <= 4
      if (tearZone && rnd() < 0.72) {
        if (o.userData.center) tornCenters.push(o.userData.center as T.Vector3)
        toRemove.push(o)
        return
      }
      if (rnd() < 0.26) {
        o.rotation.x += (rnd() - 0.5) * 0.06
        o.rotation.z += (rnd() - 0.5) * 0.08
        o.position.y -= rnd() * 0.14
      }
    }

    if (o.userData.psdLeaf && rnd() < 0.26) {
      o.position.z += (rnd() - 0.5) * 0.48
      o.rotation.x += (rnd() - 0.5) * 0.05
    }

    if (o.userData.benchSeat && rnd() < 0.16) {
      o.rotation.z += (rnd() - 0.5) * 0.22
      o.position.y -= 0.025
    }

    if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
      const m = o.material
      if (!m.userData.organic && (m.emissiveIntensity > 0 || m.emissive.getHex() !== 0)) {
        let cloned = clonedMats.get(m)
        if (!cloned) {
          cloned = m.clone()
          if (m.emissiveIntensity > 1.1 && !m.map) {
            cloned.color.setHex(0x525a58)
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
  for (let i = 0; i < tornCenters.length; i += 2) {
    addTornRoofFlap(raw, tornCenters[i], rnd, tornFabricMat)
  }

  await yieldPage()

  addDanglingFixturesAndCables(raw, rnd)
  addPlatformRubble(raw, rnd)
  addDerelictTrain(raw, rnd)
  await buildStationOvergrowth(raw)
  buildCanalLotusAndHyacinths(raw)
  addSubmergedRiverGrass(raw, rnd)
  await reclaimCityFor2126(raw)
}

function makeFishGeometry() {
  const verts = new Float32Array([
    0, 0, 0.14,
    0.028, 0.022, 0.04,
    -0.028, 0.022, 0.04,
    0.026, -0.02, 0.04,
    -0.026, -0.02, 0.04,
    0, 0.026, -0.05,
    0, -0.02, -0.05,
    0, 0.004, -0.11,
    0, 0.036, -0.16,
    0, -0.034, -0.16
  ])
  const index = [
    0, 2, 1, 0, 1, 3, 0, 3, 4, 0, 4, 2,
    1, 2, 5, 1, 5, 7, 2, 7, 5,
    1, 7, 3, 3, 7, 6, 4, 6, 7, 2, 4, 7,
    7, 8, 9
  ]
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(verts, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function createFishShoals(scene: T.Object3D) {
  const fishMat = new T.MeshStandardMaterial({
    color: 0xd9a154,
    roughness: 0.34,
    metalness: 0.08,
    side: T.DoubleSide
  })
  fishMat.userData = { organic: true, sway: false, swim: true, underwater: true, finish: 'fish' }

  const geo = makeFishGeometry()
  const shoal: { mesh: T.Mesh; cx: number; cz: number; r: number; speed: number; phase: number }[] = []
  const rnd = random(7741)

  for (let i = 0; i < 30; i++) {
    const cx = i % 2 === 0 ? -6.45 + (rnd() - 0.5) * 1.4 : 6.45 + (rnd() - 0.5) * 1.4
    const cz = -38 + rnd() * 76
    const mesh = new T.Mesh(geo, fishMat)
    mesh.userData.underwater = true
    mesh.position.set(cx, trackLevel - 0.14 - rnd() * 0.1, cz)
    mesh.scale.setScalar(0.85 + rnd() * 0.45)
    scene.add(mesh)
    shoal.push({
      mesh,
      cx,
      cz,
      r: 0.45 + rnd() * 0.9,
      speed: 0.65 + rnd() * 0.85,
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
  const leafMat = new T.MeshStandardMaterial({
    color: 0x7b983c,
    roughness: 0.68,
    metalness: 0.02,
    side: T.DoubleSide
  })
  leafMat.userData = { organic: true, sway: false, finish: 'windfall' }

  const count = 48
  const dummy = new T.Object3D()
  const geo = new T.BufferGeometry()
  geo.setAttribute(
    'position',
    new T.BufferAttribute(
      new Float32Array([0, 0, -0.06, 0.028, 0.006, 0, 0, 0, 0.06, -0.028, 0.006, 0]),
      3
    )
  )
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.computeVertexNormals()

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
      const py = (((l.y - t * l.speed) % 4.5) + 4.5) % 4.5 + 0.15
      dummy.position.set(l.x + Math.sin(t * 0.9 + l.phase) * 0.75, py, l.z + Math.cos(t * 0.7 + l.phase) * 0.9)
      dummy.rotation.set(t * 1.4 + l.phase, t * 0.9, Math.sin(t + l.phase) * 0.8)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  }
}
