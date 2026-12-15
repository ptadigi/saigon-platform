import * as T from 'three'
import { block, box, label, paint, rod, signFaceDepth, slab } from './parts'
import { posterTexture } from './textures'

const inox = paint(0xcfd5da, 0.28, 0.74)
const darkFrame = paint(0x283038, 0.5, 0.56)
const blackTrim = paint(0x14181c, 0.65, 0.35)
const metroBlue = paint(0x0077c8, 0.4, 0.2)
const redFire = paint(0xdc2626, 0.38, 0.25)

function group(parent: T.Object3D, x: number, y: number, z: number, ry = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

function stationSignMat(trackNum: 1 | 2, destVi: string, destEn: string, prevStation: string, nextStation: string) {
  return label(1024, 300, ctx => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 1024, 300)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 54)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(`TUYẾN METRO SỐ 1  ·  SÂN GA ${trackNum}`, 34, 28)
    ctx.textAlign = 'right'
    ctx.fillText(`LINE 1 · PLATFORM ${trackNum}`, 990, 28)

    ctx.beginPath()
    ctx.arc(112, 162, 62, 0, Math.PI * 2)
    ctx.fillStyle = '#0077c8'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#e0f2fe'
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = 'bold 28px "DejaVu Sans", sans-serif'
    ctx.fillText('L1', 112, 140)
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText('05', 112, 184)

    ctx.fillStyle = '#0f172a'
    ctx.textAlign = 'left'
    ctx.font = 'bold 64px "DejaVu Sans", sans-serif'
    ctx.fillText('Ga Tân Cảng', 206, 134)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText(`Tan Cang Station  ·  ${destVi} / ${destEn}`, 208, 196)

    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, 244, 1024, 56)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(`◀ ${prevStation}`, 34, 273)
    ctx.textAlign = 'right'
    ctx.fillText(`${nextStation} ▶`, 990, 273)

    const bezelShade = ctx.createLinearGradient(0, 0, 0, 300)
    bezelShade.addColorStop(0, 'rgba(15, 23, 42, 0.24)')
    bezelShade.addColorStop(0.08, 'rgba(15, 23, 42, 0)')
    bezelShade.addColorStop(0.91, 'rgba(15, 23, 42, 0)')
    bezelShade.addColorStop(1, 'rgba(30, 41, 59, 0.2)')
    ctx.fillStyle = bezelShade
    ctx.fillRect(0, 0, 1024, 300)
  }, 0.72)
}

function pidBoardMat(towardBenThanh: boolean) {
  return label(1024, 280, ctx => {
    ctx.fillStyle = '#0b1116'
    ctx.fillRect(0, 0, 1024, 280)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 58)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 28px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(
      towardBenThanh ? 'HƯỚNG BẾN THÀNH  ·  TO BEN THANH' : 'HƯỚNG BẾN XE SUỐI TIÊN  ·  TO SUOI TIEN',
      28,
      30
    )
    ctx.textAlign = 'right'
    ctx.font = 'bold 28px ui-monospace, Consolas, monospace'
    ctx.fillText('17:26', 994, 30)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 46px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '01  L1  Ga Bến Thành' : '01  L1  BX Suối Tiên', 32, 128)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#4ade80'
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '1 phút · Sắp đến' : '3 phút', 990, 128)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#cbd5e1'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '02  L1  Ga Bến Thành' : '02  L1  BX Suối Tiên', 32, 214)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#94a3b8'
    ctx.fillText(towardBenThanh ? '7 phút (17:33)' : '9 phút (17:35)', 990, 214)

    // Fine RGB LED matrix scanline grid
    ctx.fillStyle = 'rgba(2, 6, 14, 0.48)'
    for (let x = 0; x < 1024; x += 5) ctx.fillRect(x, 60, 1.5, 220)
    for (let y = 60; y < 280; y += 5) ctx.fillRect(0, y, 1024, 1.5)
  }, 1.35)
}

function exitBoardMat() {
  return label(1024, 240, ctx => {
    ctx.fillStyle = '#facc15'
    ctx.fillRect(0, 0, 1024, 240)
    ctx.fillStyle = '#111827'
    ctx.fillRect(14, 14, 996, 62)
    ctx.fillStyle = '#facc15'
    ctx.font = 'bold 32px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText('LỐI RA  /  EXIT  ↓  SẢNH VÉ B1 & CẦU BỘ HÀNH', 34, 46)

    ctx.fillStyle = '#111827'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText('1–2   Landmark 81 · Vinhomes Central Park · Nguyễn Hữu Cảnh', 36, 122)
    ctx.fillText('3–4   Cầu Sài Gòn · Điện Biên Phủ · Trạm Xe Buýt Kết Nối', 36, 188)
  }, 0.55)
}

function line1MapMat() {
  return label(1024, 512, ctx => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 1024, 512)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 78)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 32px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText('SƠ ĐỒ TUYẾN METRO SỐ 1  ·  BẾN THÀNH – SUỐI TIÊN (19.7 KM)', 36, 40)

    const stations = [
      '01 Bến Thành',
      '02 Nhà hát TP',
      '03 Ba Son',
      '04 Văn Thánh',
      '05 Tân Cảng',
      '06 Thảo Điền',
      '07 An Phú',
      '08 Rạch Chiếc',
      '09 Phước Long',
      '10 Bình Thái',
      '11 Thủ Đức',
      '12 CNC',
      '13 ĐH QG',
      '14 BX Suối Tiên'
    ]
    ctx.strokeStyle = '#0077c8'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.moveTo(64, 260)
    ctx.lineTo(960, 260)
    ctx.stroke()

    stations.forEach((name, idx) => {
      const sx = 64 + (idx / 13) * 896
      const isHere = idx === 4
      ctx.beginPath()
      ctx.arc(sx, 260, isHere ? 18 : 11, 0, Math.PI * 2)
      ctx.fillStyle = isHere ? '#f59e0b' : '#ffffff'
      ctx.fill()
      ctx.lineWidth = 5
      ctx.strokeStyle = isHere ? '#b45309' : '#0077c8'
      ctx.stroke()

      ctx.save()
      ctx.translate(sx, idx % 2 === 0 ? 228 : 292)
      ctx.rotate(idx % 2 === 0 ? -0.55 : 0.55)
      ctx.fillStyle = isHere ? '#b45309' : '#1e293b'
      ctx.font = isHere ? 'bold 21px "DejaVu Sans", sans-serif' : '18px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(name, 0, 0)
      ctx.restore()
    })

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('● Bạn đang ở đây / You are here: L1-05 Ga Tân Cảng  |  Giá vé: 6.000 – 20.000 đ', 36, 466)
  }, 0.5)
}

function lightboxPosterMat(name: 'metro' | 'caphe') {
  const map = posterTexture(name)
  const m = new T.MeshStandardMaterial({
    map,
    color: 0xd8dee6,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.14,
    roughness: 0.34,
    metalness: 0.04
  })
  m.userData = { noAtlas: true }
  return m
}

function suspendBoard(
  parent: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  frontMat: T.Material,
  backMat: T.Material
) {
  const g = group(parent, x, y, z)
  box(g, darkFrame, 0, 0, 0, w + 0.08, h + 0.08, 0.14)
  for (const s of [-1, 1]) {
    box(g, inox, s * (w * 0.5 + 0.04), 0, 0, 0.03, h + 0.1, 0.16)
    const ceilY = 4.65 - y
    rod(g, inox, s * (w * 0.38), h / 2, 0, s * (w * 0.38), ceilY, 0, 0.018, 6)
    rod(g, darkFrame, s * (w * 0.38), h / 2 + 0.02, 0, s * (w * 0.38), h / 2 + 0.08, 0, 0.032, 6)
    box(g, darkFrame, s * (w * 0.38), ceilY - 0.03, 0, 0.14, 0.08, 0.18)
    for (let vi = -2; vi <= 2; vi++) {
      box(g, blackTrim, s * (w * 0.5 + 0.056), vi * 0.04, 0, 0.004, 0.012, 0.09)
    }
    for (const bx of [-w * 0.48, w * 0.48]) {
      for (const by of [-h * 0.46, h * 0.46]) {
        rod(g, inox, bx, by, s * 0.074, bx, by, s * 0.08, 0.006, 6)
      }
    }
  }
  rod(g, blackTrim, w * 0.38 - 0.032, h / 2, 0, w * 0.38 - 0.032, 4.65 - y, 0, 0.008, 5)
  const f = box(g, frontMat, 0, 0, 0.075, w, h, 0.01)
  Object.assign(f.material, signFaceDepth)
  const b = box(g, backMat, 0, 0, -0.075, w, h, 0.01, 0, Math.PI, 0)
  Object.assign(b.material, signFaceDepth)
}

function makePerforatedBenchMat() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#abb3bb'
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = '#5c646c'
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4; x < 128; x += 8) {
      ctx.beginPath()
      ctx.arc(x, y, 1.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(3, 3)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.MeshStandardMaterial({
    map,
    roughness: 0.3,
    metalness: 0.72,
    side: T.DoubleSide
  })
  m.userData = { noAtlas: true }
  return m
}

function makeCurvedBenchShellGeo(width: number) {
  const profile: [number, number][] = [
    [0.24, 0.42],
    [0.21, 0.46],
    [0.08, 0.45],
    [-0.08, 0.44],
    [-0.17, 0.49],
    [-0.2, 0.62],
    [-0.24, 0.84],
    [-0.27, 0.9]
  ]
  const verts: number[] = []
  const uvs: number[] = []
  const ix: number[] = []
  const half = width * 0.5
  for (let i = 0; i < profile.length; i++) {
    const [x, y] = profile[i]
    const v = i / (profile.length - 1)
    verts.push(x, y, -half, x, y, half)
    uvs.push(0, v, 1, v)
    if (i > 0) {
      const a = (i - 1) * 2
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return geo
}

const doubleBenchMat = makePerforatedBenchMat()
const seatShellGeo = makeCurvedBenchShellGeo(0.43)

function bench(parent: T.Group, x: number, z: number, facingSide = 1, walkable = true) {
  if (walkable) block(x, z, 0.76, 2.55)
  const g = group(parent, x, 0, z, facingSide > 0 ? 0 : Math.PI)

  for (const lz of [-0.95, 0.95]) {
    rod(g, darkFrame, -0.06, 0, lz, -0.06, 0.04, lz, 0.14, 10)
    rod(g, darkFrame, -0.06, 0.04, lz, -0.06, 0.4, lz, 0.045, 8)
    rod(g, inox, 0.2, 0.44, lz, -0.18, 0.44, lz, 0.024, 6)
    for (const bx of [-0.14, 0.02]) {
      rod(g, inox, bx, 0.04, lz + 0.08, bx, 0.06, lz + 0.08, 0.012, 6)
    }
  }
  box(g, darkFrame, -0.06, 0.36, 0, 0.09, 0.07, 2.34)
  for (const az of [-1.2, 0, 1.2]) {
    rod(g, inox, 0.18, 0.44, az, 0.18, 0.62, az, 0.015, 6)
    rod(g, inox, 0.18, 0.62, az, -0.18, 0.62, az, 0.015, 6)
  }

  for (let i = 0; i < 5; i++) {
    const sz = -0.96 + i * 0.48
    const shell = new T.Mesh(seatShellGeo, doubleBenchMat)
    shell.position.set(0, 0, sz)
    shell.castShadow = true
    shell.receiveShadow = true
    shell.userData.benchSeat = true
    g.add(shell)
    // Contoured cast-aluminum spine bracket + Metro blue seat pad
    box(g, darkFrame, -0.03, 0.415, sz, 0.24, 0.024, 0.045)
    slab(g, metroBlue, 0.02, 0.46, sz, 0.33, 0.014, 0.34, 0.006)
  }
}

const VN_DRINKS = [
  ['CÀ PHÊ', 'SỮA ĐÁ', '#3e2723', '#fde68a', 0x4b2c20, true],
  ['TRÀ XANH', 'KHÔNG ĐỘ', '#15803d', '#ecfdf5', 0x4ade80, false],
  ['LAVIE', 'NƯỚC KHOÁNG', '#e0f2fe', '#0369a1', 0x7dd3fc, false],
  ['TRÀ Ô LONG', 'TEA+ PLUS', '#78350f', '#fef3c7', 0xd97706, false],
  ['SODA', 'CHANH TƯƠI', '#0284c7', '#f0f9ff', 0x38bdf8, false],
  ['ĐEN ĐÁ', 'ROAST 100%', '#18181b', '#f59e0b', 0x1c1917, true],
  ['CAM ÉP', 'TWISTER', '#ea580c', '#fff7ed', 0xfb923c, false],
  ['TRÀ ĐÀO', 'CAM SẢ', '#f43f5e', '#fff1f2', 0xfb7185, false],
  ['NƯỚC YẾN', 'SÂM DỨA', '#b45309', '#fef08a', 0xfacc15, true],
  ['ĐẬU NÀNH', 'FAMI NGUYÊN', '#fde047', '#713f12', 0xfef08a, false],
  ['NƯỚC DỪA', 'BẾN TRE', '#ecfeff', '#047857', 0xd1fae5, false],
  ['TĂNG LỰC', 'STING DÂU', '#be123c', '#ffe4e6', 0xe11d48, true]
] as const

function buildDrinkStock() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 768
  const ctx = c.getContext('2d')!
  VN_DRINKS.forEach(([title, sub, bg, fg], i) => {
    const ox = (i % 4) * 256
    const oy = Math.floor(i / 4) * 256
    ctx.save()
    ctx.translate(ox, oy)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = fg
    ctx.fillRect(0, 10, 256, 8)
    ctx.fillRect(0, 232, 256, 12)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText(title, 128, 92)
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.fillText(sub, 128, 140)
    ctx.fillRect(72, 182, 112, 32)
    ctx.fillStyle = bg
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.fillText(i === 0 || i === 5 || i === 8 || i === 11 ? '250 ml' : '450 ml', 128, 198)

    const spec = ctx.createLinearGradient(0, 0, 256, 0)
    spec.addColorStop(0, 'rgba(255,255,255,0.4)')
    spec.addColorStop(0.25, 'rgba(255,255,255,0.02)')
    spec.addColorStop(0.45, 'rgba(255,255,255,0.28)')
    spec.addColorStop(0.7, 'rgba(255,255,255,0)')
    spec.addColorStop(1, 'rgba(255,255,255,0.45)')
    ctx.fillStyle = spec
    ctx.fillRect(0, 0, 256, 256)
    ctx.restore()
  })
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const wrapMat = new T.MeshStandardMaterial({
    map,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.36,
    roughness: 0.25,
    metalness: 0.12
  })
  wrapMat.userData = { noAtlas: true }

  return VN_DRINKS.map(([, , , , liquidHex, isCan], i) => {
    const geom = new T.CylinderGeometry(0.024, 0.024, 0.092, 10, 1, true, -Math.PI * 0.45, Math.PI * 0.9)
    const uv = geom.attributes.uv
    const col = i % 4
    const row = Math.floor(i / 4)
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (col + 0.01 + uv.getX(j) * 0.98) / 4, (2 - row + 0.01 + uv.getY(j) * 0.98) / 3)
    }
    return { geom, wrapMat, liquid: paint(liquidHex, 0.22, 0.15, 0.32), isCan }
  })
}

const drinkStock = buildDrinkStock()

function vendingMachine(parent: T.Group, x: number, z: number, ry: number) {
  block(x, z, 1.15, 0.95)
  const g = group(parent, x, 0, z, ry)
  slab(g, inox, 0, 0.96, 0, 1.08, 1.94, 0.82, 0.03)
  box(g, metroBlue, 0, 1.78, 0.415, 1.02, 0.26, 0.02)

  const headerMat = label(256, 64, ctx => {
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('NƯỚC GIẢI KHÁT 24/7', 128, 33)
  }, 1.0)
  box(g, headerMat, 0, 1.78, 0.428, 0.96, 0.2, 0.008)

  // Recessed showcase cabinet with 10x3 = 30 branded 3D bottles & aluminum cans
  box(g, paint(0x111827, 0.5, 0.2), -0.08, 1.14, 0.37, 0.68, 0.98, 0.14)
  box(g, paint(0xf8fafc, 0.2, 0.05, 0.65), -0.08, 1.14, 0.31, 0.64, 0.94, 0.01)
  const capMat = paint(0xf8fafc, 0.38, 0.1)
  const coldBtnMat = paint(0x0284c7, 0.28, 0.1, 0.78)
  const hotBtnMat = paint(0xdc2626, 0.28, 0.1, 0.85)
  const prices = [false, true].map(hot =>
    label(512, 24, ctx => {
      ctx.fillStyle = hot ? '#b91c1c' : '#0369a1'
      ctx.fillRect(0, 0, 512, 24)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 14px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < 10; i++) {
        ctx.fillText(['10K', '12K', '15K', '15K', '20K'][i % 5], 26 + i * 51, 13)
      }
    }, 0.35)
  )

  for (let row = 0; row < 3; row++) {
    const ryPos = 0.8 + row * 0.28
    const isHotRow = row === 0
    box(g, inox, -0.08, ryPos, 0.36, 0.64, 0.02, 0.1)
    box(g, prices[+isHotRow], -0.08, ryPos - 0.018, 0.414, 0.64, 0.03, 0.008)
    for (let col = 0; col < 10; col++) {
      const bx = -0.35 + col * 0.06
      const d = drinkStock[(row * 4 + col) % drinkStock.length]
      const sleeve = new T.Mesh(d.geom, d.wrapMat)
      sleeve.position.set(bx, ryPos + 0.064, 0.365)
      g.add(sleeve)
      rod(g, d.isCan ? inox : d.liquid, bx, ryPos + 0.01, 0.365, bx, ryPos + 0.022, 0.365, 0.022, 8)
      rod(
        g,
        d.isCan ? inox : d.liquid,
        bx,
        ryPos + 0.108,
        0.365,
        bx,
        ryPos + (d.isCan ? 0.12 : 0.145),
        0.365,
        0.022,
        8
      )
      if (!d.isCan) {
        rod(g, d.liquid, bx, ryPos + 0.145, 0.365, bx, ryPos + 0.162, 0.365, 0.013, 6)
        rod(g, capMat, bx, ryPos + 0.162, 0.365, bx, ryPos + 0.176, 0.365, 0.011, 6)
      }
      box(g, isHotRow ? hotBtnMat : coldBtnMat, bx, ryPos - 0.044, 0.415, 0.032, 0.014, 0.012)
    }
  }
  box(
    g,
    new T.MeshStandardMaterial({ color: 0xbfe8fa, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.26 }),
    -0.08,
    1.14,
    0.43,
    0.68,
    0.98,
    0.01
  )

  // VietQR / NFC payment module, coin return tray, clear pickup flap & side serial plate
  const payConsole = label(160, 256, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 160, 256)
    ctx.fillStyle = '#86efac'
    ctx.fillRect(18, 16, 124, 42)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('15.000 đ', 80, 38)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(28, 76, 104, 104)
    ctx.fillStyle = '#0f172a'
    for (let y = 84; y < 172; y += 12) {
      for (let x = 36; x < 124; x += 12) {
        if ((x + y) % 24 === 0) ctx.fillRect(x, y, 8, 8)
      }
    }
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('VietQR / IC', 80, 214)
  }, 0.6)
  box(g, payConsole, 0.37, 1.15, 0.418, 0.19, 0.46, 0.02)
  box(g, blackTrim, 0.37, 0.72, 0.416, 0.12, 0.12, 0.024)
  box(g, blackTrim, -0.08, 0.38, 0.415, 0.68, 0.28, 0.04)
  box(g, inox, -0.08, 0.44, 0.436, 0.62, 0.14, 0.012, 0.15, 0, 0)
  box(g, inox, 0.545, 0.9, 0, 0.01, 0.24, 0.22)
}

function fireCabinet(parent: T.Group, x: number, z: number, ry: number) {
  block(x, z, 0.85, 0.45)
  const g = group(parent, x, 0, z, ry)
  const brass = paint(0xd97706, 0.32, 0.76)
  const hoseWhite = paint(0xe2e8f0, 0.72, 0.06)

  slab(g, inox, 0, 0.88, 0, 0.78, 1.48, 0.34, 0.02)
  box(g, blackTrim, 0, 0.12, 0, 0.76, 0.18, 0.32)

  const headerSign = label(256, 72, ctx => {
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(0, 0, 256, 72)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('TỦ CHỮA CHÁY PCCC', 128, 26)
    ctx.font = 'bold 14px "DejaVu Sans", sans-serif'
    ctx.fillText('FIRE HOSE REEL & EXTINGUISHER', 128, 52)
  })
  box(g, redFire, 0, 1.44, 0.175, 0.7, 0.2, 0.01)
  box(g, headerSign, 0, 1.44, 0.182, 0.68, 0.18, 0.004)

  // Overhead alarm bell dome & red break-glass manual call point
  rod(g, redFire, -0.22, 1.64, 0.12, -0.22, 1.64, 0.18, 0.065, 12)
  box(g, redFire, 0.24, 1.38, 0.185, 0.11, 0.11, 0.03)
  box(g, paint(0xfef2f2, 0.2, 0.1), 0.24, 1.38, 0.202, 0.06, 0.06, 0.008)

  // Recessed extinguisher cylinder, pressure gauge, layered canvas hose coil & brass nozzle
  box(g, blackTrim, 0, 0.74, 0.13, 0.62, 1.02, 0.09)
  rod(g, redFire, -0.15, 0.32, 0.13, -0.15, 0.94, 0.13, 0.085, 10)
  rod(g, blackTrim, -0.15, 0.94, 0.13, -0.15, 1.04, 0.13, 0.028, 6)
  rod(g, brass, -0.15, 0.98, 0.155, -0.15, 0.98, 0.17, 0.022, 8)
  rod(g, hoseWhite, 0.14, 0.78, 0.12, 0.14, 0.78, 0.16, 0.15, 14)
  rod(g, redFire, 0.14, 0.78, 0.155, 0.14, 0.78, 0.17, 0.06, 12)
  rod(g, brass, 0.22, 0.42, 0.13, 0.22, 0.54, 0.13, 0.02, 8)
  box(g, inox, 0.28, 0.74, 0.18, 0.025, 0.12, 0.022)
  box(
    g,
    new T.MeshStandardMaterial({ color: 0xbfe8fa, roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.28 }),
    0,
    0.74,
    0.174,
    0.6,
    0.98,
    0.01
  )
}

function recycleBin(parent: T.Group, x: number, z: number) {
  block(x, z, 0.55, 1.05)
  const g = group(parent, x, 0, z)
  slab(g, inox, 0, 0.46, 0, 0.44, 0.92, 0.96, 0.025)
  const specs: [number, string, string][] = [
    [0x16a34a, 'HỮU CƠ', '#16a34a'],
    [0x0284c7, 'TÁI CHẾ', '#0284c7'],
    [0xeab308, 'RÁC KHÁC', '#ca8a04']
  ]
  for (let i = 0; i < 3; i++) {
    const [col, txt, css] = specs[i]
    const cz = -0.3 + i * 0.3
    slab(g, paint(col, 0.45), 0, 0.96, cz, 0.4, 0.1, 0.26, 0.03)
    box(g, darkFrame, 0.222, 0.72, cz, 0.01, 0.16, 0.18)
    const picto = label(96, 96, c => {
      c.fillStyle = '#f8fafc'
      c.fillRect(0, 0, 96, 96)
      c.fillStyle = css
      c.fillRect(0, 0, 96, 30)
      c.fillStyle = '#ffffff'
      c.font = 'bold 16px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(txt, 48, 16)
      c.fillStyle = '#1e293b'
      c.font = 'bold 28px "DejaVu Sans", sans-serif'
      c.fillText(i === 1 ? '♻' : '🗑', 48, 64)
    })
    box(g, picto, 0.224, 0.46, cz, 0.008, 0.22, 0.2)
  }
}

function aedCabinet(parent: T.Group, x: number, z: number, ry: number) {
  block(x, z, 0.6, 0.42)
  const g = group(parent, x, 0, z, ry)
  const emOrange = paint(0xf97316, 0.38, 0.12)
  const emGreen = paint(0x16a34a, 0.35, 0.15)
  slab(g, inox, 0, 0.95, 0, 0.56, 1.72, 0.28, 0.03)
  box(g, emOrange, 0, 1.56, 0.145, 0.52, 0.26, 0.015)

  const aedHeader = label(192, 96, ctx => {
    ctx.fillStyle = '#16a34a'
    ctx.fillRect(0, 0, 192, 96)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('AED ♥ SOS', 96, 36)
    ctx.font = 'bold 16px "DejaVu Sans", sans-serif'
    ctx.fillText('KHỬ RUNG TIM KHẨN CẤP', 96, 74)
  }, 0.55)
  box(g, aedHeader, 0, 1.56, 0.155, 0.48, 0.22, 0.006)
  box(g, darkFrame, 0, 1.08, 0.11, 0.44, 0.48, 0.07)
  box(g, emGreen, -0.06, 1.08, 0.125, 0.22, 0.24, 0.06)
  box(g, emOrange, 0.12, 1.12, 0.125, 0.12, 0.16, 0.04)
  box(g, paint(0xdc2626, 0.25, 0.1, 1.1), 0, 1.86, 0, 0.14, 0.1, 0.14)
}

function emergencyPillar(parent: T.Group, x: number, z: number) {
  block(x, z, 0.4, 0.4)
  const g = group(parent, x, 0, z)
  slab(g, darkFrame, 0, 0.95, 0, 0.32, 1.9, 0.22, 0.03)
  box(g, paint(0xdc2626, 0.35, 0.1, 0.8), 0, 1.72, 0, 0.34, 0.28, 0.24)
  box(g, inox, 0, 1.12, 0.115, 0.2, 0.32, 0.01)
  box(g, inox, 0, 1.12, -0.115, 0.2, 0.32, 0.01)
}

function infoTotem(parent: T.Group, x: number, z: number, mapMat: T.Material, posterMat: T.Material) {
  block(x, z, 0.48, 1.95)
  const g = group(parent, x, 0, z)
  slab(g, darkFrame, 0, 1.24, 0, 0.24, 2.42, 1.84, 0.04)
  box(g, metroBlue, 0, 2.42, 0, 0.26, 0.14, 1.86)
  box(g, inox, 0, 0.04, 0, 0.3, 0.08, 1.9)
  const mapMesh = box(g, mapMat, 0.125, 1.32, 0, 1.72, 0.88, 0.01, 0, Math.PI / 2, 0)
  Object.assign(mapMesh.material, signFaceDepth)
  const postMesh = box(g, posterMat, -0.125, 1.32, 0, 1.18, 1.56, 0.01, 0, -Math.PI / 2, 0)
  Object.assign(postMesh.material, signFaceDepth)
}

function analogClock(parent: T.Group, x: number, y: number, z: number) {
  const clockMat = label(256, 256, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(128, 128, 126, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.arc(128, 128, 114, 0, Math.PI * 2)
    ctx.fill()
    ctx.translate(128, 128)
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(i % 5 === 0 ? -3 : -1.5, -108, i % 5 === 0 ? 6 : 3, i % 5 === 0 ? 18 : 8)
      ctx.rotate(Math.PI / 30)
    }
    ctx.save()
    ctx.rotate(((5 + 26 / 60) * Math.PI) / 6)
    ctx.fillRect(-5, -62, 10, 70)
    ctx.restore()
    ctx.save()
    ctx.rotate((26 * Math.PI) / 30)
    ctx.fillRect(-3, -92, 6, 102)
    ctx.restore()
    ctx.save()
    ctx.rotate(Math.PI * 0.82)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(-1.5, -96, 3, 116)
    ctx.restore()
    ctx.fillStyle = '#0077c8'
    ctx.beginPath()
    ctx.arc(0, 0, 8, 0, Math.PI * 2)
    ctx.fill()
  }, 0.45)

  const g = group(parent, x, y, z)
  rod(g, darkFrame, 0, 0, -0.12, 0, 0, 0.12, 0.34, 24)
  rod(g, inox, 0, 0, -0.135, 0, 0, -0.12, 0.355, 24)
  rod(g, inox, 0, 0, 0.12, 0, 0, 0.135, 0.355, 24)
  rod(g, inox, 0, 0.34, 0, 0, 4.7 - y, 0, 0.025, 8)
  box(g, clockMat, 0, 0, 0.138, 0.62, 0.62, 0.01)
  box(g, clockMat, 0, 0, -0.138, 0.62, 0.62, 0.01, 0, Math.PI, 0)
}

export function buildStation(scene: T.Group, oppositePlat: T.Group) {
  const g = group(scene, 0, 0, 0)
  g.name = 'Ga Tân Cảng L1-05'

  const signT1 = stationSignMat(1, 'Đi BX Suối Tiên', 'To Suoi Tien', 'Văn Thánh (L1-04)', 'Thảo Điền (L1-06)')
  const signT2 = stationSignMat(2, 'Đi Bến Thành', 'To Ben Thanh', 'Thảo Điền (L1-06)', 'Văn Thánh (L1-04)')
  const pidSuoiTien = pidBoardMat(false)
  const pidBenThanh = pidBoardMat(true)
  const exitBoard = exitBoardMat()
  const routeMap = line1MapMat()
  const posterMetro = lightboxPosterMat('metro')
  const posterCaphe = lightboxPosterMat('caphe')

  for (const z of [-36, -12, 14, 36]) {
    suspendBoard(g, 2.35, 3.05, z, 2.35, 0.68, signT1, signT1)
    suspendBoard(g, -2.35, 3.05, z, 2.35, 0.68, signT2, signT2)
  }
  for (const z of [-24, 2, 26]) {
    suspendBoard(g, 2.15, 2.95, z, 2.1, 0.58, pidSuoiTien, pidSuoiTien)
    suspendBoard(g, -2.15, 2.95, z, 2.1, 0.58, pidBenThanh, pidBenThanh)
  }

  suspendBoard(g, 0, 2.85, -7.2, 2.65, 0.64, exitBoard, exitBoard)
  analogClock(g, 0, 3.05, 17.5)

  const elevHeader = label(512, 128, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#facc15'
    ctx.font = 'bold 38px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('THANG MÁY · ELEVATOR', 256, 64)
  }, 0.8)
  box(g, elevHeader, 0, 2.92, 8.69, 2.35, 0.55, 0.02)

  for (const z of [-38, -26, -2, 22, 34, 44]) {
    bench(g, 1.95, z, 1)
    bench(g, -1.95, z + 3, -1)
  }
  infoTotem(g, 0, -28, routeMap, posterMetro)
  infoTotem(g, 0, 16, routeMap, posterCaphe)
  recycleBin(g, 2.25, -10)
  recycleBin(g, -2.25, 14)
  emergencyPillar(g, 0, 4.5)
  fireCabinet(g, -1.9, -20.5, Math.PI / 2)
  fireCabinet(g, 1.7, 7.2, -Math.PI / 2)
  aedCabinet(g, 1.7, -18.5, -Math.PI / 2)
  aedCabinet(g, -1.9, 24.5, Math.PI / 2)
  vendingMachine(g, 0, 12.15, 0)
  vendingMachine(g, 0, -35.5, Math.PI)

  for (const z of [-36, -12, 14, 36]) {
    suspendBoard(oppositePlat, 0, 3.05, z, 2.35, 0.68, signT2, signT1)
  }
  for (const z of [-34, -22, 2, 26, 40]) {
    bench(oppositePlat, 1.5, z, 1, false)
  }
}
