import * as T from 'three'
import { box, label, paint, rod, slab } from './parts'
import { surfaceMap } from './textures'

const inox = paint(0xcad0d4, 0.3, 0.72)
const satin = paint(0x8a9298, 0.48, 0.55)
const whitePanel = paint(0xe8edf0, 0.42, 0.16)
const metroBlue = paint(0x0077c8, 0.36, 0.2)
const safetyYellow = paint(0xf2b705, 0.46, 0.1)
const darkRubber = paint(0x21262b, 0.76, 0.1)
const railSteel = paint(0x6e7378, 0.34, 0.8)
const railTop = paint(0xbac0c5, 0.22, 0.88)
const copperWire = paint(0x4b5560, 0.45, 0.65)
const redStop = paint(0xd11f1b, 0.42, 0.12)
const greenLight = paint(0x4ade80, 0.2, 0.1, 1.4)

const psdGlass = new T.MeshStandardMaterial({
  color: 0xa2d6e8,
  roughness: 0.1,
  metalness: 0.14,
  transparent: true,
  opacity: 0.42,
  depthWrite: false
})

function psdArt() {
  const doorSafety = label(256, 64, ctx => {
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('KHÔNG TỰA CỬA · DO NOT LEAN', 128, 33)
  })
  const doorBadges = Array.from({ length: 12 }, (_, idx) => {
    const car = Math.floor(idx / 4) + 1
    const door = (idx % 4) + 1
    return label(256, 96, ctx => {
      ctx.fillStyle = '#f4f7f9'
      ctx.fillRect(0, 0, 256, 96)
      ctx.fillStyle = '#0077c8'
      ctx.fillRect(0, 0, 256, 40)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`TOA ${car} · CỬA ${door}`, 128, 21)
      ctx.fillStyle = '#1e293b'
      ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
      ctx.fillText(`CAR ${car} · DOOR ${door}`, 128, 68)
    })
  })
  const stopSign = label(160, 160, ctx => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 160, 160)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(8, 8, 144, 62)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('DỪNG TÀU', 80, 40)
    ctx.fillStyle = '#111827'
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('KHẨN CẤP', 80, 102)
    ctx.font = '13px "DejaVu Sans", sans-serif'
    ctx.fillText('EMERGENCY STOP', 80, 132)
  })
  return { doorSafety, doorBadges, stopSign }
}

function buildPSDBay(
  parent: T.Group,
  xEdge: number,
  z: number,
  facing: number, // +1 faces +x (left side of track), -1 faces -x
  index: number,
  art: ReturnType<typeof psdArt>
) {
  const g = new T.Group()
  g.position.set(xEdge, 0, z)
  g.rotation.y = facing > 0 ? Math.PI / 2 : -Math.PI / 2
  parent.add(g)

  // Two sliding half-height glass doors (1.8m combined clear opening, 1.22m tall)
  for (const dir of [-1, 1]) {
    const leaf = new T.Group()
    leaf.userData.psdLeaf = true
    leaf.userData.bayIndex = index
    g.add(leaf)

    const dx = dir * 0.46
    const glass = box(leaf, psdGlass, dx, 0.62, 0, 0.88, 0.94, 0.024)
    glass.userData.glassPane = true
    // Stainless steel frame bottom & top rails
    slab(leaf, inox, dx, 0.14, 0, 0.9, 0.14, 0.058, 0.008)
    slab(leaf, inox, dx, 1.14, 0, 0.9, 0.12, 0.058, 0.008)
    // Cerulean Metro Line 1 safety strip across middle of glass
    box(leaf, metroBlue, dx, 0.68, 0.016, 0.86, 0.09, 0.006)
    box(leaf, safetyYellow, dir * 0.025, 0.62, 0.018, 0.032, 0.9, 0.012)
    box(leaf, darkRubber, dir * 0.008, 0.62, 0, 0.016, 1.04, 0.048)

    if (dir === 1) {
      const strip = box(leaf, art.doorSafety, dx, 0.68, 0.021, 0.84, 0.085, 0.004)
      strip.userData.psdGraphic = true
    }

    // Flanking motor cabinets
    const cx = dir * 1.22
    slab(g, whitePanel, cx, 0.61, 0, 0.6, 1.22, 0.24, 0.016)
    box(g, darkRubber, cx, 0.03, 0, 0.62, 0.06, 0.26)
    slab(g, inox, cx, 1.21, 0, 0.61, 0.05, 0.25, 0.01)
    box(g, metroBlue, cx, 1.04, 0.123, 0.56, 0.09, 0.006)
    box(g, greenLight, cx, 1.17, 0.124, 0.12, 0.016, 0.006)

    if (dir === 1) {
      const badge = box(g, art.doorBadges[index % 12], cx, 0.88, 0.125, 0.42, 0.16, 0.004)
      badge.userData.psdGraphic = true
      if (index % 5 === 0) {
        const stopMat = art.stopSign
        box(g, stopMat, cx, 0.56, 0.125, 0.24, 0.24, 0.004)
        rod(g, redStop, cx, 0.56, 0.125, cx, 0.56, 0.165, 0.036, 12)
      }
    }
  }

  // Fixed tempered glass barrier panel spanning to next bay (5m pitch)
  if (index < 17) {
    const fx = 2.5
    slab(g, inox, fx, 1.2, 0, 1.96, 0.055, 0.2, 0.01)
    slab(g, whitePanel, fx, 0.13, 0, 1.96, 0.16, 0.2, 0.01)
    box(g, psdGlass, fx, 0.66, 0, 1.94, 0.94, 0.03)
    box(g, metroBlue, fx, 0.68, 0.018, 1.92, 0.085, 0.006)
    box(g, satin, fx, 0.66, 0, 0.06, 1.04, 0.07)
  }
}

function buildTrack(root: T.Group, tx: number, overhead: boolean) {
  const ballastMat = new T.MeshStandardMaterial({
    map: surfaceMap('ballast'),
    color: 0x9aa0a4,
    roughness: 0.9,
    metalness: 0.05
  })
  const sleeperMat = paint(0x7c8186, 0.86, 0.05)

  // Track slab plinth & gravel bed at y = -0.96 .. -0.58
  box(root, ballastMat, tx, -0.82, 0, 3.6, 0.42, 114)
  // Concrete plinth blocks & twin steel rails (1.435m standard gauge)
  for (let z = -54; z <= 54; z += 0.68) {
    box(root, sleeperMat, tx, -0.59, z, 2.25, 0.09, 0.24)
  }
  for (const rx of [-0.718, 0.718]) {
    box(root, railSteel, tx + rx, -0.49, 0, 0.09, 0.13, 114)
    box(root, railTop, tx + rx, -0.42, 0, 0.068, 0.025, 114)
  }
  // Third/guard channel & drainage grate
  box(root, darkRubber, tx, -0.61, 0, 0.28, 0.03, 114)

  if (overhead) {
    // 1500V DC overhead catenary contact & messenger wire
    rod(root, copperWire, tx, 4.42, -55, tx, 4.42, 55, 0.012, 6)
    rod(root, copperWire, tx, 4.88, -55, tx, 4.88, 55, 0.01, 6)
    for (let z = -48; z <= 48; z += 8) {
      rod(root, inox, tx, 4.42, z, tx, 4.88, z, 0.008, 5)
      rod(root, inox, tx - 0.55, 4.88, z, tx + 0.55, 4.88, z, 0.016, 6)
    }
  }
}

export function buildRails(root: T.Group) {
  const art = psdArt()

  // 4 elevated Metro Line 1 tracks across Ga Tan Cang:
  // Track 1 (+6.45m, Suoi Tien bound), Track 2 (-6.45m, Ben Thanh bound / animated train),
  // Track 3 (-10.45m, future Line 5 / express), Track 4 (-23.25m, outer west track)
  for (const tx of [6.45, -6.45, -10.45, -23.25]) {
    buildTrack(root, tx, true)
  }

  // Outer viaduct acoustic parapet walls on East (+9.2m) & West (-26.1m) edges
  const parapetMat = paint(0xb2b8bd, 0.74, 0.08)
  for (const px of [9.2, -26.1]) {
    box(root, parapetMat, px, -0.22, 0, 0.34, 1.55, 116)
    box(root, metroBlue, px - Math.sign(px) * 0.18, 0.42, 0, 0.04, 0.14, 116)
  }

  // Half-height PSDs along all 4 platform edges (18 bays, z = -42.5 .. +42.5 step 5m)
  for (let i = 0; i < 18; i++) {
    const z = -42.5 + i * 5
    // Main Island Platform A (east x=+4.02, west x=-4.02)
    buildPSDBay(root, 4.02, z, -1, i, art)
    buildPSDBay(root, -4.02, z, 1, i, art)
    // Opposite Island Platform B (east x=-13.18, west x=-20.42)
    buildPSDBay(root, -13.18, z, -1, i, art)
    buildPSDBay(root, -20.42, z, 1, i, art)
  }
}
