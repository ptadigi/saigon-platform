import * as T from 'three'
import { block, box, label, paint, rod, signFaceDepth, slab } from './parts'

const inox = paint(0xcfd5da, 0.3, 0.72)
const darkFrame = paint(0x283038, 0.5, 0.56)
const metroBlue = paint(0x0077c8, 0.4, 0.2)
const benchMat = paint(0x9ca4ac, 0.34, 0.7)
const yellowExit = paint(0xf4c430, 0.48, 0.08)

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
    // Top Metro Line 1 cerulean band
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 54)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(`TUYẾN METRO SỐ 1  ·  SÂN GA ${trackNum}`, 34, 28)
    ctx.textAlign = 'right'
    ctx.fillText(`LINE 1 · PLATFORM ${trackNum}`, 990, 28)

    // Circular L1-05 station emblem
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

    // Main station name
    ctx.fillStyle = '#0f172a'
    ctx.textAlign = 'left'
    ctx.font = 'bold 64px "DejaVu Sans", sans-serif'
    ctx.fillText('Ga Tân Cảng', 206, 134)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText(`Tan Cang Station  ·  ${destVi} / ${destEn}`, 208, 196)

    // Bottom directional strip
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, 244, 1024, 56)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(`◀ ${prevStation}`, 34, 273)
    ctx.textAlign = 'right'
    ctx.fillText(`${nextStation} ▶`, 990, 273)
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

    // Next train row
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fbbf24'
    ctx.font = 'bold 46px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '01  L1  Ga Bến Thành' : '01  L1  BX Suối Tiên', 32, 128)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#4ade80'
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '1 phút · Sắp đến' : '3 phút', 990, 128)

    // Second train row
    ctx.textAlign = 'left'
    ctx.fillStyle = '#cbd5e1'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.fillText(towardBenThanh ? '02  L1  Ga Bến Thành' : '02  L1  BX Suối Tiên', 32, 214)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#94a3b8'
    ctx.fillText(towardBenThanh ? '7 phút (17:33)' : '9 phút (17:35)', 990, 214)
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
    // Route line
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
      ctx.textAlign = idx % 2 === 0 ? 'left' : 'left'
      ctx.fillText(name, 0, 0)
      ctx.restore()
    })

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('● Bạn đang ở đây / You are here: L1-05 Ga Tân Cảng  |  Giá vé: 6.000 – 20.000 đ', 36, 466)
  }, 0.5)
}

function culturalPosterMat(variant: number) {
  return label(512, 720, ctx => {
    if (variant === 0) {
      const g = ctx.createLinearGradient(0, 0, 0, 720)
      g.addColorStop(0, '#0c4a6e')
      g.addColorStop(0.55, '#0284c7')
      g.addColorStop(1, '#f59e0b')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 512, 720)
      // Stylized Landmark 81 silhouette
      ctx.fillStyle = '#f8fafc'
      for (let i = 0; i < 6; i++) {
        const h = 140 + i * 55
        ctx.fillRect(195 + i * 20, 560 - h, 22, h)
      }
      ctx.fillRect(253, 85, 5, 110)
      ctx.font = 'bold 42px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('SÀI GÒN', 256, 622)
      ctx.font = '24px "DejaVu Sans", sans-serif'
      ctx.fillText('TRÊN ĐƯỜNG RAY MỚI', 256, 668)
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, 720)
      g.addColorStop(0, '#451a03')
      g.addColorStop(1, '#b45309')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 512, 720)
      ctx.fillStyle = '#fef3c7'
      ctx.beginPath()
      ctx.arc(256, 260, 120, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#78350f'
      ctx.fillRect(160, 260, 192, 160)
      ctx.fillStyle = '#fef3c7'
      ctx.font = 'bold 38px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('CÀ PHÊ SỮA ĐÁ', 256, 560)
      ctx.font = '24px "DejaVu Sans", sans-serif'
      ctx.fillText('NHỊP SỐNG SÀI GÒN 2026', 256, 610)
    }
  }, 0.35)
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
    rod(g, inox, s * (w * 0.38), h / 2, 0, s * (w * 0.38), 4.65 - y, 0, 0.018, 6)
  }
  const f = box(g, frontMat, 0, 0, 0.075, w, h, 0.01)
  Object.assign(f.material, signFaceDepth)
  const b = box(g, backMat, 0, 0, -0.075, w, h, 0.01, 0, Math.PI, 0)
  Object.assign(b.material, signFaceDepth)
}

function bench(parent: T.Group, x: number, z: number, walkable = true) {
  if (walkable) block(x, z, 0.72, 2.55)
  const g = group(parent, x, 0, z)
  // 5-seat perforated stainless metro bench
  for (const lz of [-1.05, 1.05]) {
    rod(g, darkFrame, -0.18, 0, lz, -0.18, 0.41, lz, 0.032, 8)
    rod(g, darkFrame, 0.18, 0, lz, 0.18, 0.41, lz, 0.032, 8)
  }
  box(g, darkFrame, 0, 0.36, 0, 0.12, 0.08, 2.32)
  for (let i = 0; i < 5; i++) {
    const sz = -0.96 + i * 0.48
    slab(g, benchMat, 0.04, 0.43, sz, 0.46, 0.045, 0.43, 0.015)
    slab(g, metroBlue, 0.04, 0.455, sz, 0.36, 0.014, 0.34, 0.006)
    slab(g, benchMat, -0.18, 0.68, sz, 0.045, 0.42, 0.43, 0.015, 0, 0, 0.12)
  }
}

function vendingMachine(parent: T.Group, x: number, z: number, ry: number) {
  block(x, z, 1.15, 0.95)
  const g = group(parent, x, 0, z, ry)
  slab(g, inox, 0, 0.96, 0, 1.06, 1.92, 0.8, 0.03)
  box(g, metroBlue, 0, 1.78, 0.405, 1.0, 0.24, 0.02)
  const faceMat = label(256, 384, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 384)
    ctx.fillStyle = '#e0f2fe'
    ctx.fillRect(16, 18, 224, 210)
    const colors = ['#dc2626', '#16a34a', '#0284c7', '#eab308']
    for (let r = 0; r < 3; r++) {
      ctx.fillStyle = '#475569'
      ctx.fillRect(22, 68 + r * 64, 212, 6)
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = colors[(r + c) % colors.length]
        ctx.fillRect(30 + c * 34, 30 + r * 64, 20, 36)
      }
    }
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(26, 286, 204, 52)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('NƯỚC GIẢI KHÁT 24/7', 128, 318)
  }, 0.9)
  const front = box(g, faceMat, 0, 0.92, 0.41, 0.92, 1.46, 0.01)
  Object.assign(front.material, signFaceDepth)
}

function recycleBin(parent: T.Group, x: number, z: number) {
  block(x, z, 0.55, 1.05)
  const g = group(parent, x, 0, z)
  slab(g, inox, 0, 0.48, 0, 0.44, 0.96, 0.96, 0.025)
  const colors = [paint(0x16a34a, 0.5), paint(0x0284c7, 0.5), paint(0xeab308, 0.5)]
  for (let i = 0; i < 3; i++) {
    box(g, colors[i], 0, 0.97, -0.3 + i * 0.3, 0.38, 0.04, 0.25)
    box(g, darkFrame, 0.222, 0.72, -0.3 + i * 0.3, 0.01, 0.16, 0.18)
  }
}

function infoTotem(parent: T.Group, x: number, z: number, mapMat: T.Material, posterMat: T.Material) {
  block(x, z, 0.48, 1.95)
  const g = group(parent, x, 0, z)
  slab(g, darkFrame, 0, 1.24, 0, 0.22, 2.38, 1.82, 0.04)
  box(g, metroBlue, 0, 2.38, 0, 0.24, 0.14, 1.84)
  const mapMesh = box(g, mapMat, 0.115, 1.32, 0, 1.72, 0.92, 0.01, 0, Math.PI / 2, 0)
  Object.assign(mapMesh.material, signFaceDepth)
  const postMesh = box(g, posterMat, -0.115, 1.32, 0, 1.04, 1.45, 0.01, 0, -Math.PI / 2, 0)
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
    // 17:26 hands
    ctx.save()
    ctx.rotate(((5 + 26 / 60) * Math.PI) / 6)
    ctx.fillRect(-5, -62, 10, 70)
    ctx.restore()
    ctx.save()
    ctx.rotate((26 * Math.PI) / 30)
    ctx.fillRect(-3, -92, 6, 102)
    ctx.restore()
    ctx.fillStyle = '#0077c8'
    ctx.beginPath()
    ctx.arc(0, 0, 8, 0, Math.PI * 2)
    ctx.fill()
  }, 0.45)

  const g = group(parent, x, y, z)
  rod(g, darkFrame, 0, 0, -0.12, 0, 0, 0.12, 0.34, 24)
  rod(g, inox, 0, 0.34, 0, 0, 4.7 - y, 0, 0.025, 8)
  box(g, clockMat, 0, 0, 0.125, 0.62, 0.62, 0.01)
  box(g, clockMat, 0, 0, -0.125, 0.62, 0.62, 0.01, 0, Math.PI, 0)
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
  const posterSaigon = culturalPosterMat(0)
  const posterCoffee = culturalPosterMat(1)

  // Overhead station name signs & LED PID boards along Main Island Platform A
  for (const z of [-36, -12, 14, 36]) {
    suspendBoard(g, 2.35, 3.05, z, 2.35, 0.68, signT1, signT1)
    suspendBoard(g, -2.35, 3.05, z, 2.35, 0.68, signT2, signT2)
  }
  for (const z of [-24, 2, 26]) {
    suspendBoard(g, 2.15, 2.95, z, 2.1, 0.58, pidSuoiTien, pidSuoiTien)
    suspendBoard(g, -2.15, 2.95, z, 2.1, 0.58, pidBenThanh, pidBenThanh)
  }

  // Yellow Exit directory sign right over the central stairs (-7.2) and elevator (5.5)
  suspendBoard(g, 0, 2.85, -7.2, 2.65, 0.64, exitBoard, exitBoard)
  analogClock(g, 0, 3.05, 17.5)

  // Elevator header banner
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

  // Platform furniture: stainless benches, route maps, recycle bins, vending machines
  for (const z of [-38, -26, -2, 22, 34, 44]) {
    bench(g, 1.95, z)
    bench(g, -1.95, z + 3)
  }
  infoTotem(g, 0, -28, routeMap, posterSaigon)
  infoTotem(g, 0, 16, routeMap, posterCoffee)
  recycleBin(g, 2.25, -10)
  recycleBin(g, -2.25, 14)
  vendingMachine(g, 0, 12.1, 0)
  vendingMachine(g, 0, -35.5, Math.PI)

  // Opposite Island Platform B signage & benches
  for (const z of [-36, -12, 14, 36]) {
    suspendBoard(oppositePlat, 0, 3.05, z, 2.35, 0.68, signT2, signT1)
  }
  for (const z of [-34, -22, 2, 26, 40]) {
    bench(oppositePlat, 1.5, z, false)
  }
  // Keep yellowExit material reference cleanly utilized for any trim
  void yellowExit
}
