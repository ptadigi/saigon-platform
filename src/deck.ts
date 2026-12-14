import * as T from 'three'
import { block, box, paint, rod, slab } from './parts'
import { surfaceMap } from './textures'

const concrete = paint(0xbec2c4, 0.78, 0.04)
const darkConcrete = paint(0x7c8287, 0.84, 0.05)
const steel = paint(0xcdd3d8, 0.34, 0.72)
const darkSteel = paint(0x373e45, 0.54, 0.6)
const tactileYellow = paint(0xeab308, 0.56, 0.04)
const glassBalustrade = new T.MeshStandardMaterial({
  color: 0xa5d8ea,
  roughness: 0.09,
  metalness: 0.12,
  transparent: true,
  opacity: 0.34,
  depthWrite: false
})

function graniteMat(finish: 'floor' | 'edge') {
  const map = surfaceMap('granite')
  const m = new T.MeshStandardMaterial({
    map,
    color: finish === 'edge' ? 0xd9dee2 : 0xe9ecee,
    roughness: finish === 'edge' ? 0.58 : 0.64,
    metalness: 0.04
  })
  m.userData.finish = finish
  return m
}

function viaductPier(root: T.Group, x: number, z: number) {
  // Sculpted hammerhead viaduct pier descending to Vo Nguyen Giap / Dien Bien Phu street below
  slab(root, darkConcrete, x, -1.55, z, 11.4, 0.65, 1.85, 0.14)
  box(root, darkConcrete, x, -2.55, z, 5.2, 1.5, 1.55)
  box(root, concrete, x, -6.9, z, 2.9, 7.6, 1.45)
  for (const s of [-1, 1]) {
    box(root, darkConcrete, x + s * 3.8, -1.9, z, 3.6, 0.55, 1.5, 0, 0, s * 0.24)
  }
}

function stairConcourse(root: T.Group) {
  // Central staircase & escalator enclosure descending to B1 ticket hall (z in [-20, -8])
  block(0, -14, 3.2, 12.6)
  // Low concrete curb framing the stair opening
  for (const s of [-1, 1]) {
    slab(root, concrete, s * 1.48, 0.45, -14, 0.14, 0.9, 12.2, 0.03)
    box(root, glassBalustrade, s * 1.48, 0.66, -14, 0.03, 1.05, 11.8)
    rod(root, steel, s * 1.48, 1.2, -20.0, s * 1.48, 1.2, -7.9, 0.032, 10)
  }
  // Rear parapet wall at z = -20.05
  slab(root, concrete, 0, 0.52, -20.05, 3.1, 1.04, 0.18, 0.04)
  rod(root, steel, -1.48, 1.2, -20.05, 1.48, 1.2, -20.05, 0.032, 10)

  // Descending terrazzo steps & escalator balustrade inside the well
  for (let i = 0; i < 16; i++) {
    const sy = -0.18 - i * 0.17
    const sz = -8.6 - i * 0.45
    box(root, darkConcrete, -0.65, sy, sz, 1.32, 0.18, 0.48)
    box(root, tactileYellow, -0.65, sy + 0.092, sz + 0.2, 1.3, 0.008, 0.04)
  }
  // Escalator side deck descending parallel on +x side
  box(root, darkSteel, 0.72, -1.45, -12.6, 1.15, 0.35, 8.6, 0.36, 0, 0)
  box(root, steel, 0.18, -1.1, -12.6, 0.08, 0.85, 8.6, 0.36, 0, 0)
  box(root, steel, 1.26, -1.1, -12.6, 0.08, 0.85, 8.6, 0.36, 0, 0)
}

function elevatorShaft(root: T.Group) {
  // Glass & brushed-inox passenger elevator shaft at z = 10
  const z = 10
  block(0, z, 2.9, 2.9)
  slab(root, steel, 0, 0.04, z, 2.75, 0.08, 2.75, 0.02)
  slab(root, steel, 0, 3.62, z, 2.75, 0.18, 2.75, 0.04)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(root, darkSteel, sx * 1.26, 1.82, z + sz * 1.26, 0.13, 3.55, 0.13)
    }
  }
  // Glass enclosure walls (3 sides + front portal at z - 1.28)
  box(root, glassBalustrade, -1.26, 1.82, z, 0.03, 3.45, 2.38)
  box(root, glassBalustrade, 1.26, 1.82, z, 0.03, 3.45, 2.38)
  box(root, glassBalustrade, 0, 1.82, z + 1.26, 2.38, 3.45, 0.03)
  // Front sliding inox door leaves facing the concourse
  box(root, steel, -0.34, 1.12, z - 1.26, 0.64, 2.2, 0.05)
  box(root, steel, 0.34, 1.12, z - 1.26, 0.64, 2.2, 0.05)
  box(root, darkSteel, 0, 2.86, z - 1.24, 2.42, 1.25, 0.08)
  // Cerulean Line 1 trim band
  box(root, paint(0x0077c8, 0.4, 0.2), 0, 2.32, z - 1.29, 2.52, 0.12, 0.03)
}

function buildIslandSlab(root: T.Group, cx: number, width: number, length: number, main: boolean) {
  const floorMat = graniteMat('floor')
  const edgeMat = graniteMat('edge')
  const halfW = width / 2

  // Main walkable deck slab (top precisely at y = 0)
  const deck = box(root, floorMat, cx, -0.18, 0, width - 0.8, 0.36, length)
  deck.receiveShadow = true

  // Platform coping edge slabs along both sides
  for (const s of [-1, 1]) {
    const edge = box(root, edgeMat, cx + s * (halfW - 0.2), -0.18, 0, 0.4, 0.36, length)
    edge.receiveShadow = true
    // Yellow tactile warning blocks along platform safety line
    box(root, tactileYellow, cx + s * (halfW - 0.72), 0.005, 0, 0.38, 0.012, length - 1.2)
    // Structural fascia & concrete overhang girder
    box(root, concrete, cx + s * (halfW - 0.12), -0.45, 0, 0.26, 0.28, length)
    box(root, darkSteel, cx + s * (halfW + 0.02), -0.14, 0, 0.04, 0.08, length)
  }

  // Viaduct spine box girder beneath platform & tracks
  box(root, concrete, cx, -0.98, 0, width + 1.8, 1.24, length + 2)

  // Stainless expansion joint strips every 8m
  for (let z = -48; z <= 48; z += 8) {
    box(root, darkSteel, cx, 0.002, z, width - 0.4, 0.004, 0.035)
  }

  // Viaduct piers every 16m
  for (let z = -48; z <= 48; z += 16) {
    viaductPier(root, cx, z)
  }

  // End platform safety railings at z = +-55.5
  for (const sz of [-1, 1]) {
    const ez = sz * (length / 2 - 0.4)
    for (let x = cx - halfW + 0.5; x <= cx + halfW - 0.5; x += 0.9) {
      rod(root, steel, x, 0, ez, x, 1.12, ez, 0.024, 6)
    }
    rod(root, steel, cx - halfW + 0.3, 1.12, ez, cx + halfW - 0.3, 1.12, ez, 0.032, 8)
    rod(root, steel, cx - halfW + 0.3, 0.58, ez, cx + halfW - 0.3, 0.58, ez, 0.024, 8)
  }

  if (main) {
    stairConcourse(root)
    elevatorShaft(root)
  }
}

export function buildDeck(root: T.Group) {
  // Island Platform A (walkable hero platform at x = 0, width = 8.4m)
  buildIslandSlab(root, 0, 8.4, 112, true)
  // Full 4-track elevated viaduct cross-slab beneath Tracks 1, 2, 3, 4 (y = -1.24.. -0.58)
  box(root, darkConcrete, -6.2, -1.28, 0, 34.5, 0.52, 116)
}

export function opposite(root: T.Group) {
  // Island Platform B across Tracks 2 & 3 (centered at x = -16.8m, width = 7.6m)
  const opp = new T.Group()
  opp.position.set(-16.8, 0, 0)
  root.add(opp)
  buildIslandSlab(opp, 0, 7.6, 112, false)
  // Opposite platform stair pavilion silhouette
  slab(opp, concrete, 0, 0.55, -14, 2.8, 1.1, 11.6, 0.04)
  box(opp, glassBalustrade, 1.38, 0.85, -14, 0.03, 1.1, 11.4)
  box(opp, glassBalustrade, -1.38, 0.85, -14, 0.03, 1.1, 11.4)
  return opp
}
