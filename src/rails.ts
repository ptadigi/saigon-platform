import * as T from 'three'
import { box, label, paint, rod, slab } from './parts'
import { normalMap, surfaceMap } from './textures'

const inox = paint(0xcad0d4, 0.28, 0.76)
const satin = paint(0x8a9298, 0.48, 0.55)
const whitePanel = paint(0xe8edf0, 0.42, 0.16)
const metroBlue = paint(0x0077c8, 0.36, 0.2)
const safetyYellow = paint(0xf2b705, 0.46, 0.1)
const darkRubber = paint(0x21262b, 0.76, 0.1)
const blackHardware = paint(0x161a1e, 0.62, 0.32)
const railFoot = paint(0x3a2e28, 0.78, 0.42)
const railWeb = paint(0x614434, 0.74, 0.48)
const railHead = paint(0x767c82, 0.32, 0.82)
const railTop = paint(0xc8ced3, 0.18, 0.9)
const oilSteel = paint(0x2c2824, 0.7, 0.34)
const copperWire = paint(0x4b5560, 0.45, 0.65)
const insulatorCeramic = paint(0xcbd5e1, 0.25, 0.15)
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

function tileBox(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilePitch = 4.0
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
  facing: number,
  index: number,
  art: ReturnType<typeof psdArt>
) {
  const g = new T.Group()
  g.position.set(xEdge, 0, z)
  g.rotation.y = facing > 0 ? Math.PI / 2 : -Math.PI / 2
  parent.add(g)

  for (const dir of [-1, 1]) {
    const leaf = new T.Group()
    leaf.userData.psdLeaf = true
    leaf.userData.bayIndex = index
    g.add(leaf)

    const dx = dir * 0.46
    const glass = box(leaf, psdGlass, dx, 0.62, 0, 0.88, 0.94, 0.024)
    glass.userData.glassPane = true
    slab(leaf, inox, dx, 0.14, 0, 0.9, 0.14, 0.058, 0.008)
    slab(leaf, inox, dx, 1.14, 0, 0.9, 0.12, 0.058, 0.008)
    // Door outer lock stile + yellow pinch-guard indicator line
    box(leaf, satin, dx + dir * 0.42, 0.62, 0, 0.036, 0.96, 0.036)
    box(leaf, metroBlue, dx, 0.68, 0.016, 0.86, 0.09, 0.006)
    box(leaf, safetyYellow, dir * 0.025, 0.62, 0.018, 0.032, 0.9, 0.012)
    box(leaf, darkRubber, dir * 0.008, 0.62, 0, 0.016, 1.04, 0.048)

    if (dir === 1) {
      const strip = box(leaf, art.doorSafety, dx, 0.68, 0.021, 0.84, 0.085, 0.004)
      strip.userData.psdGraphic = true
    }

    // Flanking motor & control cabinets with fasteners, keyhole lock, release lever, & laser sensor
    const cx = dir * 1.22
    slab(g, whitePanel, cx, 0.61, 0, 0.6, 1.22, 0.24, 0.016)
    box(g, blackHardware, cx, 0.61, 0.118, 0.54, 1.08, 0.008)
    box(g, whitePanel, cx, 0.61, 0.12, 0.52, 1.04, 0.008)
    box(g, darkRubber, cx, 0.03, 0, 0.62, 0.06, 0.26)
    slab(g, inox, cx, 1.21, 0, 0.61, 0.05, 0.25, 0.01)
    box(g, metroBlue, cx, 1.04, 0.125, 0.54, 0.09, 0.006)
    box(g, greenLight, cx, 1.17, 0.126, 0.12, 0.016, 0.006)

    // Laser obstruction sensor pod on top cap + 4 captive panel bolts + maintenance lock
    box(g, blackHardware, cx, 1.242, 0.03, 0.16, 0.022, 0.05)
    for (const bx of [-0.21, 0.21]) {
      for (const by of [0.16, 1.1]) {
        rod(g, satin, cx + bx, by, 0.124, cx + bx, by, 0.13, 0.009, 6)
      }
    }
    rod(g, satin, cx, 0.74, 0.124, cx, 0.74, 0.136, 0.018, 8)
    box(g, blackHardware, cx, 0.74, 0.137, 0.006, 0.02, 0.003)
    // Emergency manual door-release yellow handle recess on inner cabinet wall
    box(g, safetyYellow, cx - dir * 0.27, 0.44, 0.06, 0.04, 0.12, 0.03)

    if (dir === 1) {
      const badge = box(g, art.doorBadges[index % 12], cx, 0.88, 0.127, 0.42, 0.16, 0.004)
      badge.userData.psdGraphic = true
      if (index % 5 === 0) {
        box(g, art.stopSign, cx, 0.55, 0.127, 0.24, 0.24, 0.004)
        rod(g, blackHardware, cx, 0.55, 0.128, cx, 0.55, 0.15, 0.044, 12)
        rod(g, redStop, cx, 0.55, 0.15, cx, 0.55, 0.18, 0.034, 12)
        // Protective stainless hood shroud shielding the emergency mushroom button
        box(g, inox, cx, 0.615, 0.165, 0.16, 0.008, 0.08)
        for (const s of [-1, 1]) {
          box(g, inox, cx + s * 0.08, 0.56, 0.165, 0.008, 0.11, 0.08)
        }
      }
    }
  }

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
  ballastMat.userData = { noAtlas: true, finish: 'ballast' }

  const sleeperMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0x8d9398,
    roughness: 0.86,
    metalness: 0.05
  })
  sleeperMat.userData = { noAtlas: true, finish: 'concrete' }

  // Seamless 4m tiled track bed plinth & concrete sleepers
  tileBox(root, ballastMat, tx, -0.82, 0, 3.6, 0.42, 114, 4.0)
  const innerTrack = Math.abs(tx) < 8

  for (let z = -56.44; z <= 56.44; z += 0.68) {
    box(root, sleeperMat, tx, -0.59, z, 2.25, 0.09, 0.24)
    if (innerTrack && Math.abs(z) <= 46) {
      for (const rx of [-0.718, 0.718]) {
        // Oiled steel tie-plate + angled Pandrol spring clips + vertical fastener bolts
        box(root, oilSteel, tx + rx, -0.542, z, 0.3, 0.018, 0.18)
        for (const side of [-1, 1]) {
          box(root, satin, tx + rx - side * 0.09, -0.515, z, 0.075, 0.018, 0.085, 0, 0, -0.25 * side)
          rod(root, railFoot, tx + rx + side * 0.108, -0.532, z, tx + rx + side * 0.108, -0.5, z, 0.016, 6)
        }
      }
    }
  }

  // Rolled Vignoles I-profile rails (base flange, rusted web, steel head, gleaming wear-band) + bolted fishplates
  for (const rx of [-0.718, 0.718]) {
    const cx = tx + rx
    box(root, railFoot, cx, -0.541, 0, 0.142, 0.016, 114)
    box(root, oilSteel, cx, -0.525, 0, 0.092, 0.016, 114)
    box(root, railWeb, cx, -0.478, 0, 0.022, 0.076, 114)
    box(root, railHead, cx, -0.428, 0, 0.072, 0.026, 114)
    box(root, railTop, cx, -0.413, 0, 0.056, 0.008, 114)

    for (let jz = -37.5; jz <= 37.5; jz += 12.5) {
      box(root, oilSteel, cx, -0.478, jz, 0.052, 0.068, 0.68)
      for (let b = -1.5; b <= 1.5; b += 1) {
        rod(root, satin, cx - 0.036, -0.478, jz + b * 0.14, cx + 0.036, -0.478, jz + b * 0.14, 0.014, 6)
      }
    }
  }

  // Trackside concrete signal/power cable trough + CBTC transponders + track-circuit impedance bonds
  box(root, sleeperMat, tx + (tx > 0 ? 1.5 : -1.5), -0.56, 0, 0.28, 0.1, 112)
  for (let z = -40; z <= 40; z += 20) {
    box(root, safetyYellow, tx, -0.52, z, 0.36, 0.06, 0.44)
  }
  for (let z = -37.5; z <= 37.5; z += 25) {
    box(root, blackHardware, tx, -0.54, z, 0.42, 0.14, 0.56)
    for (const s of [-1, 1]) {
      rod(root, copperWire, tx + s * 0.2, -0.5, z, tx + s * 0.718, -0.49, z, 0.012, 5)
    }
  }
  box(root, darkRubber, tx, -0.61, 0, 0.28, 0.03, 114)
  for (const rx of [-0.718, 0.718]) {
    box(root, darkRubber, tx + rx, -0.549, 0, 0.15, 0.008, 114)
  }

  if (overhead) {
    rod(root, copperWire, tx, 4.42, -55, tx, 4.42, 55, 0.012, 6)
    rod(root, copperWire, tx, 4.88, -55, tx, 4.88, 55, 0.01, 6)
    for (let z = -48; z <= 48; z += 8) {
      rod(root, inox, tx, 4.42, z, tx, 4.88, z, 0.008, 5)
      rod(root, inox, tx - 0.55, 4.88, z, tx + 0.55, 4.88, z, 0.016, 6)
    }
  }
}

function buildWaysideSignal(root: T.Group, x: number, z: number, facingNorth: boolean) {
  const dir = facingNorth ? -1 : 1
  const sig = new T.Group()
  sig.position.set(x, -0.52, z)
  sig.rotation.y = facingNorth ? Math.PI : 0
  root.add(sig)

  // Concrete pedestal + wayside grey CBTC relay cabinet + stainless mast
  box(sig, satin, 0, 0.18, -0.35, 0.56, 0.52, 0.42)
  box(sig, blackHardware, 0, 0.2, -0.13, 0.46, 0.44, 0.02)
  rod(sig, inox, 0, 0.0, 0, 0, 3.55, 0, 0.065, 8)
  box(sig, blackHardware, 0, 3.45, 0.08, 0.48, 1.18, 0.14)
  box(sig, paint(0xf8fafc, 0.5, 0.1), 0, 3.45, 0.152, 0.44, 1.12, 0.008)
  box(sig, blackHardware, 0, 3.45, 0.158, 0.39, 1.07, 0.01)

  const aspects = [
    paint(0xef4444, 0.25, 0.1, 0.2),
    paint(0xf59e0b, 0.25, 0.1, 0.2),
    paint(0x22c55e, 0.2, 0.1, 3.2)
  ]
  for (let i = 0; i < 3; i++) {
    const ay = 3.82 - i * 0.36
    rod(sig, blackHardware, 0, ay, 0.16, 0, ay, 0.36, 0.115, 12)
    box(sig, blackHardware, 0, ay + 0.09, 0.3, 0.22, 0.03, 0.24)
    rod(sig, aspects[i], 0, ay, 0.17, 0, ay, 0.22, 0.09, 12)
  }
  // Rear maintenance steel ladder
  for (const sx of [-0.14, 0.14]) {
    rod(sig, satin, sx, 0.4, -0.14, sx, 3.3, -0.14, 0.014, 6)
  }
  for (let ry = 0.65; ry <= 3.15; ry += 0.35) {
    rod(sig, satin, -0.14, ry, -0.14, 0.14, ry, -0.14, 0.012, 5)
  }
  void dir
}

export function buildRails(root: T.Group) {
  const art = psdArt()

  for (const tx of [6.45, -6.45, -10.45, -23.25]) {
    buildTrack(root, tx, true)
  }

  // Outer viaduct acoustic parapet walls matching city.ts concreteMat seamlessly (tiled every 4m)
  const parapetMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0xadb1b3,
    roughness: 0.82,
    metalness: 0.05
  })
  parapetMat.userData = { noAtlas: true, finish: 'concrete' }
  for (const px of [9.2, -26.1]) {
    tileBox(root, parapetMat, px, -0.52, 0, 0.34, 1.36, 116, 4.0)
    box(root, metroBlue, px - Math.sign(px) * 0.18, 0.02, 0, 0.04, 0.13, 116)
    rod(root, inox, px, 0.42, -58, px, 0.42, 58, 0.022, 6)
    for (let pz = -56; pz <= 56; pz += 4) {
      rod(root, inox, px, 0.16, pz, px, 0.42, pz, 0.018, 6)
    }
  }

  // Grounded 1500V DC Overhead Catenary Portal Masts & Ceramic Insulators along viaduct every 16m
  for (let z = -48; z <= 48; z += 16) {
    for (const [mastX, armTargetX] of [
      [8.95, 6.45],
      [-25.85, -23.25]
    ]) {
      rod(root, inox, mastX, -0.5, z, mastX, 5.25, z, 0.095, 8)
      rod(root, inox, mastX, 4.9, z, armTargetX, 4.9, z, 0.045, 6)
      rod(root, inox, mastX, 4.44, z, armTargetX, 4.44, z, 0.035, 6)
      rod(root, inox, mastX, 5.22, z, armTargetX, 4.9, z, 0.025, 5)
      rod(
        root,
        insulatorCeramic,
        (mastX + armTargetX) * 0.5 - 0.16,
        4.88,
        z,
        (mastX + armTargetX) * 0.5 + 0.16,
        4.88,
        z,
        0.075,
        8
      )
    }
    rod(root, inox, -10.45, 4.9, z, -10.45, 6.25, z, 0.03, 6)
    rod(root, inox, -6.45, 4.9, z, -6.45, 6.25, z, 0.03, 6)
    rod(root, insulatorCeramic, -10.45, 5.2, z, -10.45, 5.45, z, 0.065, 8)
    rod(root, insulatorCeramic, -6.45, 5.2, z, -6.45, 5.45, z, 0.065, 8)
  }

  // Wayside 3-aspect LED Metro signal masts & continuous PSD brushed-steel header beams/sills
  buildWaysideSignal(root, 4.45, 49.5, true)
  buildWaysideSignal(root, -4.45, -49.5, false)
  buildWaysideSignal(root, -12.8, 49.5, true)
  buildWaysideSignal(root, -20.8, -49.5, false)

  const strobeAmber = paint(0xf59e0b, 0.24, 0.1, 1.35)
  for (const px of [4.02, -4.02, -13.18, -20.42]) {
    box(root, inox, px, 1.245, 0, 0.28, 0.045, 90)
    box(root, inox, px, 0.012, 0, 0.24, 0.016, 90)
  }

  for (let i = 0; i < 18; i++) {
    const z = -42.5 + i * 5
    buildPSDBay(root, 4.02, z, -1, i, art)
    buildPSDBay(root, -4.02, z, 1, i, art)
    buildPSDBay(root, -13.18, z, -1, i, art)
    buildPSDBay(root, -20.42, z, 1, i, art)
    for (const px of [4.02, -4.02, -13.18, -20.42]) {
      box(root, strobeAmber, px, 1.28, z - 1.22, 0.06, 0.032, 0.09)
      box(root, strobeAmber, px, 1.28, z + 1.22, 0.06, 0.032, 0.09)
    }
  }
}
