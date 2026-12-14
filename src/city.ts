import * as T from 'three'
import { box, paint, random, rod, tube } from './parts'

const asphalt = paint(0x2d3238, 0.88, 0.05)
const sidewalk = paint(0x888d92, 0.85, 0.04)
const riverWater = paint(0x1f4954, 0.14, 0.35)
const towerGlass = paint(0x284b63, 0.2, 0.72)
const towerSteel = paint(0xaec0ce, 0.3, 0.76)
const landmarkGlow = paint(0xffdf9e, 0.25, 0.1, 1.9)
const landmarkSkyBlue = paint(0x52c4ff, 0.2, 0.1, 1.6)
const bridgeConcrete = paint(0x9ea4a8, 0.78, 0.06)
const palmTrunk = paint(0x6b5344, 0.9, 0.02)
const palmLeaf = paint(0x3f6e34, 0.76, 0.02)
const amberLight = paint(0xffcc70, 0.2, 0.1, 3.0)
const carHead = paint(0xfff4d4, 0.2, 0.1, 3.4)
const carTail = paint(0xff3b2f, 0.2, 0.1, 2.6)
const skybridgeRoof = paint(0xeef2f5, 0.52, 0.18)

function buildLandmark81(parent: T.Group, cx: number, cz: number) {
  const g = new T.Group()
  g.position.set(cx, -11.4, cz)
  g.userData.landmarkTower = true
  parent.add(g)

  // Landmark 81's signature 5x5 bundled square-tube stepped bamboo-inspired massing
  // Scaled so it looms dramatically in the WSW Saigon sunset skyline from the platform
  const heights = [
    [68, 86, 102, 82, 62],
    [88, 128, 148, 122, 84],
    [108, 152, 186, 145, 104],
    [82, 126, 146, 118, 80],
    [60, 84, 98, 78, 56]
  ]
  const colW = 5.4
  for (let ix = 0; ix < 5; ix++) {
    for (let iz = 0; iz < 5; iz++) {
      const h = heights[ix][iz]
      const ox = (ix - 2) * colW
      const oz = (iz - 2) * colW
      const shaft = box(g, towerGlass, ox, h / 2, oz, colW * 0.92, h, colW * 0.92)
      shaft.userData.skylineTower = true
      // Glowing architectural vertical LED accent strips on stepped crowns
      box(g, landmarkGlow, ox, h + 0.15, oz, colW * 0.88, 0.35, colW * 0.88)
      if ((ix === 2 || iz === 2) && h > 100) {
        box(g, landmarkSkyBlue, ox + colW * 0.45, h * 0.72, oz, 0.24, h * 0.46, 0.24)
      }
    }
  }
  // Landmark 81 illuminated crown & tapered spire
  rod(g, towerSteel, 0, 186, 0, 0, 214, 0, 0.65, 8)
  box(g, landmarkSkyBlue, 0, 194, 0, 1.3, 18, 1.3)
  box(g, landmarkGlow, 0, 214, 0, 1.1, 1.1, 1.1)
}

function buildBitexco(parent: T.Group, cx: number, cz: number) {
  const g = new T.Group()
  g.position.set(cx, -11.4, cz)
  parent.add(g)
  // Iconic District 1 lotus-bud tower with cantilevered circular helipad
  rod(g, towerGlass, 0, 0, 0, 0, 122, 0, 9.8, 12)
  rod(g, towerSteel, 0, 92, 0, 0, 124, 0, 7.6, 12)
  // Cantilevered helipad disc at ~82m height facing the river
  box(g, towerSteel, 11.5, 82, 0, 13.5, 1.4, 11.5)
  box(g, landmarkGlow, 17.5, 82.8, 0, 0.8, 0.5, 9.0)
}

function buildCityBlock(parent: T.Group) {
  const rnd = random(202605)
  const blockMatA = paint(0x6e7880, 0.74, 0.12)
  const blockMatB = paint(0x525d66, 0.65, 0.22)
  const warmWin = paint(0xffe0a8, 0.3, 0.05, 1.2)
  const coolWin = paint(0xc4e7ff, 0.3, 0.05, 0.9)

  // Vinhomes Central Park & Binh Thanh high-rises framing Landmark 81
  const towers: [number, number, number, number, number][] = [
    [-115, -96, 15, 15, 76],
    [-132, -162, 16, 14, 92],
    [-182, -98, 14, 16, 84],
    [-196, -158, 16, 16, 98],
    [-142, -55, 14, 14, 64],
    [-98, -145, 14, 15, 72],
    [68, -110, 16, 14, 58],
    [82, -52, 18, 15, 48],
    [76, 48, 15, 18, 56],
    [62, 108, 16, 16, 62],
    [-108, 72, 15, 15, 68],
    [-148, 165, 18, 16, 78],
    [95, -185, 22, 18, 74],
    [-46, -210, 20, 18, 86],
    [45, 205, 22, 18, 66],
    [46, -85, 16, 15, 58],
    [54, -145, 18, 16, 74],
    [38, -195, 16, 16, 68],
    [72, -165, 16, 18, 82],
    [52, -32, 15, 15, 46]
  ]

  for (const [bx, bz, bw, bd, bh] of towers) {
    const mat = rnd() > 0.5 ? blockMatA : blockMatB
    const tower = box(parent, mat, bx, -11.4 + bh / 2, bz, bw, bh, bd)
    tower.userData.skylineTower = true
    // Scattered warm & cool window light ribbons
    for (let k = 0; k < 4; k++) {
      const wy = -11.4 + 12 + rnd() * (bh - 18)
      const winMat = rnd() > 0.35 ? warmWin : coolWin
      box(parent, winMat, bx, wy, bz, bw + 0.3, 1.4, bd + 0.3)
    }
  }

  // Lower urban shophouses & apartments across Binh Thanh & Thao Dien
  for (let i = 0; i < 42; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const bx = side * (34 + rnd() * 145)
    const bz = -240 + rnd() * 480
    if (Math.abs(bz - 118) < 22) continue // keep Saigon Bridge corridor clear
    const bw = 9 + rnd() * 13
    const bd = 9 + rnd() * 13
    const bh = 10 + rnd() * 28
    box(parent, rnd() > 0.5 ? blockMatA : blockMatB, bx, -11.4 + bh / 2, bz, bw, bh, bd)
  }
}

function buildSaigonRiverAndBridge(parent: T.Group) {
  // Saigon River plane running below & across Cau Sai Gon at z = +118m
  const river = box(parent, riverWater, -20, -12.1, 148, 620, 0.25, 145)
  river.userData.saigonRiver = true

  // Cau Sai Gon (Saigon Bridge) spanning East-West at z = +118m
  const bz = 118
  box(parent, bridgeConcrete, -20, -4.8, bz, 360, 1.2, 22)
  box(parent, asphalt, -20, -4.15, bz, 360, 0.14, 19)
  for (const s of [-1, 1]) {
    box(parent, bridgeConcrete, -20, -3.55, bz + s * 10.6, 360, 1.0, 0.45)
  }
  for (let px = -160; px <= 140; px += 32) {
    box(parent, bridgeConcrete, px, -8.5, bz, 2.4, 7.2, 18.5)
  }
  // Streetlamp glow beads along Saigon Bridge
  for (let lx = -140; lx <= 120; lx += 16) {
    rod(parent, towerSteel, lx, -3.5, bz, lx, -0.2, bz, 0.12, 6)
    box(parent, amberLight, lx, -0.1, bz, 0.45, 0.28, 1.4)
  }
}

function buildBoulevardAndSkybridge(parent: T.Group) {
  // Vo Nguyen Giap / Dien Bien Phu 10-lane boulevard below the elevated viaduct
  box(parent, sidewalk, -6.2, -11.4, 0, 56, 0.3, 460)
  box(parent, asphalt, -6.2, -11.2, 0, 44, 0.18, 460)
  // Raised landscaped median under the viaduct
  box(parent, sidewalk, -6.2, -10.95, 0, 2.4, 0.35, 460)

  // Tropical royal palms & street trees along boulevard edges
  const rnd = random(9182)
  for (let z = -120; z <= 100; z += 18) {
    for (const sx of [-28, 16]) {
      const tx = sx + (rnd() - 0.5) * 1.6
      const tz = z + (rnd() - 0.5) * 3
      rod(parent, palmTrunk, tx, -11.1, tz, tx, -6.4, tz, 0.18, 6)
      for (let a = 0; a < 5; a++) {
        const ang = (a / 5) * Math.PI * 2 + rnd()
        const tipX = tx + Math.cos(ang) * 1.9
        const tipZ = tz + Math.sin(ang) * 1.9
        rod(parent, palmLeaf, tx, -6.4, tz, tipX, -6.9, tipZ, 0.14, 5)
      }
    }
  }

  // Evening Saigon traffic headlights & tail streaks along boulevard lanes
  for (let z = -150; z <= 95; z += 14) {
    const laneX1 = -20 + (rnd() - 0.5) * 6
    const laneX2 = 7 + (rnd() - 0.5) * 6
    box(parent, carHead, laneX1, -10.65, z, 1.6, 0.45, 3.6)
    box(parent, carTail, laneX2, -10.65, z + 5, 1.6, 0.45, 3.6)
  }

  // Ga Tan Cang Covered Pedestrian Skybridge (Cau bo hanh mai vom) branching from concourse East (+x)
  const sbZ = -14
  box(parent, bridgeConcrete, 22, -4.6, sbZ, 34, 0.45, 4.4)
  for (let sx = 8; sx <= 36; sx += 4) {
    const arch = [
      new T.Vector3(sx, -4.4, sbZ - 2.1),
      new T.Vector3(sx, -1.9, sbZ),
      new T.Vector3(sx, -4.4, sbZ + 2.1)
    ]
    tube(parent, towerSteel, arch, 0.08, 10, 6)
  }
  box(parent, skybridgeRoof, 22, -2.05, sbZ, 33, 0.12, 4.6)
  box(parent, bridgeConcrete, 38.5, -8.0, sbZ, 3.2, 6.8, 4.4)
}

export async function buildCity(root: T.Group) {
  const g = new T.Group()
  g.name = 'Saigon Panorama'
  root.add(g)

  // Vast ground plane beneath Saigon River delta
  box(g, paint(0x28322b, 0.94, 0.02), -20, -12.4, 0, 1200, 0.4, 1200)

  buildLandmark81(g, -122, -96)
  buildBitexco(g, -68, -235)
  buildCityBlock(g)
  buildSaigonRiverAndBridge(g)
  buildBoulevardAndSkybridge(g)
}
