import * as T from 'three'
import { block, box, label, paint, rod, slab } from './parts'
import { normalMap, surfaceMap } from './textures'

const concreteMat = new T.MeshStandardMaterial({
  map: surfaceMap('concrete'),
  normalMap: normalMap('concrete') ?? undefined,
  color: 0xc2c6c8,
  roughness: 0.78,
  metalness: 0.04
})
concreteMat.userData = { noAtlas: true, finish: 'concrete' }

const darkConcreteMat = new T.MeshStandardMaterial({
  map: surfaceMap('concrete'),
  normalMap: normalMap('concrete') ?? undefined,
  color: 0x8a9095,
  roughness: 0.84,
  metalness: 0.05
})
darkConcreteMat.userData = { noAtlas: true, finish: 'concrete' }

const steel = paint(0xcdd3d8, 0.34, 0.72)
const darkSteel = paint(0x373e45, 0.54, 0.6)
const rubberBlack = paint(0x191d22, 0.72, 0.12)
const tactileYellow = paint(0xeab308, 0.56, 0.04)
const glowLED = paint(0xf8fafc, 0.25, 0.05, 1.35)
const cableSteel = paint(0x7c848c, 0.36, 0.82)
const glassBalustrade = new T.MeshStandardMaterial({
  color: 0xa5d8ea,
  roughness: 0.09,
  metalness: 0.12,
  transparent: true,
  opacity: 0.34,
  depthWrite: false
})

function tileBox(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilePitch = 3.6
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const px = pos.getX(i) * w
    const py = pos.getY(i) * h
    const pz = pos.getZ(i) * d
    if (ny > 0.5) uv.setXY(i, px / tilePitch, pz / tilePitch)
    else if (nx > 0.5) uv.setXY(i, pz / tilePitch, py / tilePitch)
    else uv.setXY(i, px / tilePitch, py / tilePitch)
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function graniteMat(finish: 'floor' | 'edge') {
  const map = surfaceMap('granite')
  const norm = normalMap('granite')
  const m = new T.MeshStandardMaterial({
    map,
    normalMap: norm ?? undefined,
    normalScale: new T.Vector2(0.45, 0.45),
    color: finish === 'edge' ? 0xd9dee2 : 0xe9ecee,
    roughness: finish === 'edge' ? 0.58 : 0.64,
    metalness: 0.04
  })
  m.userData = { finish, noAtlas: true }
  return m
}

function viaductPier(root: T.Group, x: number, z: number) {
  tileBox(root, darkConcreteMat, x, -1.55, z, 11.4, 0.65, 1.85, 4)
  tileBox(root, darkConcreteMat, x, -2.55, z, 5.2, 1.5, 1.55, 4)
  tileBox(root, concreteMat, x, -6.9, z, 2.9, 7.6, 1.45, 4)
  for (const s of [-1, 1]) {
    const brace = tileBox(root, darkConcreteMat, x + s * 3.8, -1.9, z, 3.6, 0.55, 1.5, 4)
    brace.rotation.z = s * 0.24
  }
}

function stairConcourse(root: T.Group) {
  block(0, -14, 3.2, 12.6)
  for (const s of [-1, 1]) {
    slab(root, concreteMat, s * 1.48, 0.45, -14, 0.14, 0.9, 12.2, 0.03)
    box(root, glassBalustrade, s * 1.48, 0.66, -14, 0.03, 1.05, 11.8)
    rod(root, steel, s * 1.48, 1.2, -20.0, s * 1.48, 1.2, -7.9, 0.032, 10)
    for (let pz = -19.5; pz <= -8.5; pz += 2.2) {
      rod(root, darkSteel, s * 1.48, 0.45, pz, s * 1.48, 1.2, pz, 0.025, 6)
      for (const sy of [0.58, 1.02]) {
        rod(root, steel, s * 1.48 - 0.026, sy, pz, s * 1.48 + 0.026, sy, pz, 0.022, 8)
      }
    }
  }
  // Center divider double-tier stainless handrail separating stairs from escalator
  for (let pz = -19.5; pz <= -8.2; pz += 1.9) {
    rod(root, steel, 0.04, 0.0, pz, 0.04, 1.02, pz, 0.022, 8)
  }
  rod(root, steel, 0.04, 1.02, -19.8, 0.04, 1.02, -8.1, 0.026, 8)
  rod(root, steel, 0.04, 0.72, -19.8, 0.04, 0.72, -8.1, 0.02, 8)

  slab(root, concreteMat, 0, 0.52, -20.05, 3.1, 1.04, 0.18, 0.04)
  rod(root, steel, -1.48, 1.2, -20.05, 1.48, 1.2, -20.05, 0.032, 10)

  for (let i = 0; i < 16; i++) {
    const sy = -0.18 - i * 0.17
    const sz = -8.6 - i * 0.45
    box(root, darkConcreteMat, -0.65, sy, sz, 1.32, 0.18, 0.48)
    box(root, tactileYellow, -0.65, sy + 0.092, sz + 0.2, 1.3, 0.008, 0.04)
  }

  // Escalator comb-plate landing, inner brushed steel skirts, safety brush strips & glowing green entry markers
  const throatGreen = paint(0x22c55e, 0.25, 0.1, 1.4)
  box(root, steel, 0.72, -0.005, -8.35, 1.18, 0.025, 0.85)
  box(root, tactileYellow, 0.72, 0.009, -7.95, 1.1, 0.006, 0.14)
  box(root, throatGreen, 0.72, 0.012, -8.06, 0.18, 0.008, 0.08)
  box(root, darkSteel, 0.72, -1.45, -12.6, 1.15, 0.35, 8.6, 0.36, 0, 0)
  for (let i = 0; i < 18; i++) {
    const ez = -8.9 - i * 0.41
    const ey = -0.14 - i * 0.155
    box(root, paint(0x4b5563, 0.5, 0.55), 0.72, ey, ez, 0.94, 0.04, 0.24)
    box(root, tactileYellow, 0.72, ey + 0.022, ez + 0.1, 0.92, 0.006, 0.028)
  }
  for (const bx of [0.18, 1.26]) {
    const sign = bx < 0.72 ? 1 : -1
    box(root, steel, bx + sign * 0.03, -1.26, -12.6, 0.035, 0.26, 8.5, 0.36, 0, 0)
    box(root, rubberBlack, bx + sign * 0.048, -1.16, -12.6, 0.012, 0.035, 8.5, 0.36, 0, 0)
    box(root, glassBalustrade, bx, -0.92, -12.6, 0.04, 0.85, 8.5, 0.36, 0, 0)
    box(root, rubberBlack, bx, -0.46, -12.6, 0.09, 0.075, 8.6, 0.36, 0, 0)
    rod(root, rubberBlack, bx, 0.46, -8.1, bx, 0.46, -7.85, 0.055, 8)
    rod(root, rubberBlack, bx, 0.04, -7.85, bx, 0.46, -7.85, 0.04, 8)
    rod(root, steel, bx - 0.022, 0.25, -8.1, bx + 0.022, 0.25, -8.1, 0.022, 8)
  }
}

function elevatorShaft(root: T.Group) {
  const z = 10
  block(0, z, 2.9, 2.9)
  slab(root, steel, 0, 0.04, z, 2.75, 0.08, 2.75, 0.02)
  slab(root, steel, 0, 3.62, z, 2.75, 0.18, 2.75, 0.04)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(root, darkSteel, sx * 1.26, 1.82, z + sz * 1.26, 0.13, 3.55, 0.13)
    }
  }

  // Interior glass-walled passenger elevator cabin, stainless frames, LED ceiling diffuser, grab bar, & cables
  for (const sx of [-1.05, 1.05]) {
    rod(root, steel, sx, 0.08, z + 0.1, sx, 3.55, z + 0.1, 0.032, 6)
    rod(root, steel, sx * 0.18, 2.34, z + 0.1, sx * 0.18, 3.55, z + 0.1, 0.012, 6)
  }
  box(root, darkSteel, 0, 0.08, z + 0.1, 1.82, 0.06, 1.82)
  box(root, steel, 0, 2.28, z + 0.1, 1.82, 0.08, 1.82)
  box(root, glowLED, 0, 2.22, z + 0.1, 1.48, 0.02, 1.48)
  for (const sx of [-0.88, 0.88]) {
    for (const sz of [-0.88, 0.88]) {
      box(root, steel, sx, 1.18, z + 0.1 + sz, 0.055, 2.16, 0.055)
    }
  }
  box(root, glassBalustrade, -0.88, 1.18, z + 0.1, 0.02, 2.12, 1.72)
  box(root, glassBalustrade, 0.88, 1.18, z + 0.1, 0.02, 2.12, 1.72)
  box(root, glassBalustrade, 0, 1.18, z + 0.98, 1.72, 2.12, 0.02)
  rod(root, cableSteel, -0.75, 0.94, z + 0.86, 0.75, 0.94, z + 0.86, 0.02, 8)
  box(root, cableSteel, 0.84, 1.18, z - 0.55, 0.04, 0.95, 0.14)

  // Shaft outer laminated glass walls, stainless spider clamps & sliding stainless door leaves
  box(root, glassBalustrade, -1.26, 1.82, z, 0.03, 3.45, 2.38)
  box(root, glassBalustrade, 1.26, 1.82, z, 0.03, 3.45, 2.38)
  box(root, glassBalustrade, 0, 1.82, z + 1.26, 2.38, 3.45, 0.03)
  for (const cy of [0.95, 2.55]) {
    for (const sx of [-1, 1]) {
      rod(root, steel, sx * 1.24, cy, z - 1.14, sx * 1.29, cy, z - 1.14, 0.026, 8)
      rod(root, steel, sx * 1.24, cy, z + 1.14, sx * 1.29, cy, z + 1.14, 0.026, 8)
    }
  }
  box(root, steel, -0.34, 1.12, z - 1.26, 0.64, 2.2, 0.05)
  box(root, steel, 0.34, 1.12, z - 1.26, 0.64, 2.2, 0.05)
  box(root, darkSteel, 0, 2.86, z - 1.24, 2.42, 1.25, 0.08)
  box(root, paint(0x0077c8, 0.4, 0.2), 0, 2.32, z - 1.29, 2.52, 0.12, 0.03)

  // Exterior landing hall-call button plate (▲ / ▼) & LED floor readout
  box(root, steel, 0.88, 1.14, z - 1.3, 0.16, 0.36, 0.02)
  box(root, glowLED, 0.88, 1.2, z - 1.312, 0.05, 0.05, 0.01)
  box(root, glowLED, 0.88, 1.08, z - 1.312, 0.05, 0.05, 0.01)
  const floorLed = label(128, 64, ctx => {
    ctx.fillStyle = '#090d12'
    ctx.fillRect(0, 0, 128, 64)
    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('▲ B1/G', 64, 32)
  }, 1.2)
  box(root, floorLed, 0.88, 1.85, z - 1.29, 0.24, 0.12, 0.01)
}

function buildIslandSlab(root: T.Group, cx: number, width: number, length: number, main: boolean) {
  const floorMat = graniteMat('floor')
  const edgeMat = graniteMat('edge')
  const halfW = width / 2

  const deck = tileBox(root, floorMat, cx, -0.18, 0, width - 0.8, 0.36, length, 3.2)
  deck.receiveShadow = true

  for (const s of [-1, 1]) {
    const edge = tileBox(root, edgeMat, cx + s * (halfW - 0.2), -0.18, 0, 0.4, 0.36, length, 2.4)
    edge.receiveShadow = true
    // Tactile warning strip with directional rib bars + PSD entrance blister studs + slotted drainage channel
    const tacX = cx + s * (halfW - 0.72)
    box(root, tactileYellow, tacX, 0.005, 0, 0.38, 0.012, length - 1.2)
    for (const cOff of [-0.11, -0.036, 0.036, 0.11]) {
      box(root, tactileYellow, tacX + cOff, 0.012, 0, 0.016, 0.004, length - 1.6)
    }
    for (let i = 0; i < 18; i++) {
      const bz = -42.5 + i * 5
      for (const sd of [-0.45, 0, 0.45]) {
        box(root, tactileYellow, tacX, 0.014, bz + sd, 0.32, 0.006, 0.12)
      }
    }

    // Continuous brushed-steel slotted rainwater drainage channel inboard of tactile tiles
    const drainX = cx + s * (halfW - 1.06)
    box(root, darkSteel, drainX, 0.002, 0, 0.12, 0.005, length - 2)
    for (const rs of [-0.055, 0.055]) {
      box(root, steel, drainX + rs, 0.005, 0, 0.014, 0.008, length - 2)
    }
    for (let dz = -52; dz <= 52; dz += 1.0) {
      box(root, steel, drainX, 0.005, dz, 0.11, 0.006, 0.025)
    }

    tileBox(root, concreteMat, cx + s * (halfW - 0.12), -0.45, 0, 0.26, 0.28, length, 4.0)
    box(root, darkSteel, cx + s * (halfW + 0.02), -0.14, 0, 0.04, 0.08, length)
  }

  tileBox(root, concreteMat, cx, -0.98, 0, width + 1.8, 1.24, length + 2, 5.0)

  // Brushed-aluminum floor expansion joint cover strips every 8m
  for (let z = -48; z <= 48; z += 8) {
    box(root, steel, cx, 0.003, z, width - 0.85, 0.005, 0.048)
  }
  for (let z = -48; z <= 48; z += 16) {
    viaductPier(root, cx, z)
  }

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
  buildIslandSlab(root, 0, 8.4, 112, true)
  tileBox(root, darkConcreteMat, -6.2, -1.28, 0, 34.5, 0.52, 116, 6.0)
}

export function opposite(root: T.Group) {
  const opp = new T.Group()
  opp.position.set(-16.8, 0, 0)
  root.add(opp)
  buildIslandSlab(opp, 0, 7.6, 112, false)
  slab(opp, concreteMat, 0, 0.55, -14, 2.8, 1.1, 11.6, 0.04)
  box(opp, glassBalustrade, 1.38, 0.85, -14, 0.03, 1.1, 11.4)
  box(opp, glassBalustrade, -1.38, 0.85, -14, 0.03, 1.1, 11.4)
  return opp
}
