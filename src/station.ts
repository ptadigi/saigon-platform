import * as T from 'three'
import { concourseBoardMaterial, pidBoardMaterial } from './boards'
import { blockAt } from './nav'
import { block, box, label, paint, rod, signFaceDepth, slab } from './parts'
import { photoTexture, posterTexture } from './textures'

const inox = paint(0xcfd5da, 0.28, 0.74)
// Brushed stainless: metal PBR rough/normal detail only (albedo 0 keeps the bright inox tone)
inox.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.35, normal: 0.2 } }
const darkFrame = paint(0x283038, 0.5, 0.56)
const blackTrim = paint(0x14181c, 0.65, 0.35)
const metroBlue = paint(0x0077c8, 0.4, 0.2)
const redFire = paint(0xdc2626, 0.38, 0.25)
const whiteShell = paint(0xf1f5f9, 0.42, 0.14)
// TVM bodies keep the bright-yellow livery (V24-08/09). AFC gate cabinets
// are brushed stainless per the owner's 2026 reference photo (19/12/2026):
// grey inox body, dark top deck, red X / green arrow LEDs, card readers.
const afcYellow = paint(0xf5b301, 0.38, 0.12)
const afcInox = paint(0xb9c0c6, 0.34, 0.82)
afcInox.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.4, normal: 0.25 } }
const afcInoxEnd = paint(0x9aa3ab, 0.4, 0.78)
afcInoxEnd.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.4, normal: 0.25 } }
const afcStripeGreen = paint(0x1a9e4b, 0.42, 0.1)
// Standing station-name boards: deep navy posts/frame (V24-05, W-04)
const signNavy = paint(0x0b2a6b, 0.45, 0.2)

const afcGreenLed = new T.MeshStandardMaterial({
  color: 0x22c55e,
  roughness: 0.2,
  metalness: 0.1,
  emissive: 0x22c55e,
  emissiveIntensity: 2.0
})
afcGreenLed.userData = { alwaysLit: true }

const afcRedLed = new T.MeshStandardMaterial({
  color: 0xef4444,
  roughness: 0.2,
  metalness: 0.1,
  emissive: 0xef4444,
  emissiveIntensity: 1.8
})
afcRedLed.userData = { alwaysLit: true }

// Real-photo materials (docs/photo-lane2.md). Created lazily inside the
// build functions: module scope runs before preloadTextures(), so a
// top-level photoTexture() call would always miss and fall back.
function photoMat(
  name: 'info_counter' | 'gate_sign',
  fallback: number,
  roughness: number,
  metalness: number,
  glow = 0
) {
  const map = photoTexture(name)
  const m = new T.MeshStandardMaterial({
    map: map ?? undefined,
    // map already carries the photographed colour; tinting it again with the
    // fallback colour would double-darken it
    color: map ? 0xffffff : fallback,
    emissive: glow && map ? 0xffffff : 0x000000,
    emissiveMap: glow && map ? map : null,
    emissiveIntensity: glow,
    roughness,
    metalness
  })
  m.userData = { noAtlas: true }
  return m
}
let infoCounterMatCache: T.MeshStandardMaterial | null = null
const infoCounterMat = () => (infoCounterMatCache ??= photoMat('info_counter', 0xcfd5da, 0.3, 0.72))
let gateSignMatCache: T.MeshStandardMaterial | null = null
const gateSignPhotoMat = () =>
  (gateSignMatCache ??= photoTexture('gate_sign') ? photoMat('gate_sign', 0x2438e8, 0.4, 0.05, 0.85) : null)

const glassClear = new T.MeshStandardMaterial({
  color: 0xbfe8fa,
  roughness: 0.08,
  metalness: 0.16,
  transparent: true,
  opacity: 0.3,
  depthWrite: false
})

function lowerArchY(worldX: number) {
  const u = (worldX + 8.4) / 23.0
  return 8.4 - 2.2 * u * u
}

function group(parent: T.Object3D, x: number, y: number, z: number, ry = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

// Suspended platform signs are read from a few metres away and fill a
// large part of the frame (19/12 screenshot: station sign + yellow
// exit board behind the PID), where a 1024px canvas over a ~2.45m
// board magnifies past 1:1 and letter edges stair-step. Draw the
// same design coordinates at 2x and raise anisotropy to 16 so the
// mip chain stays stable at grazing angles down the platform.
// parts.label() itself is shared with small labels, so the boost
// lives here for the big suspended signs only.
function label2x(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  glow = 0
) {
  const m = label(width * 2, height * 2, ctx => {
    ctx.scale(2, 2)
    draw(ctx)
  }, glow)
  if (m.map) {
    m.map.anisotropy = 16
    m.map.generateMipmaps = true
    m.map.minFilter = T.LinearMipmapLinearFilter
    m.map.magFilter = T.LinearFilter
    m.map.needsUpdate = true
  }
  return m
}

function stationSignMat(trackNum: 1 | 2 | 3 | 4, destVi: string, destEn: string, prevStation: string, nextStation: string) {
  return label2x(1024, 300, ctx => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 1024, 300)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 54)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(`TUYẾN METRO SỐ 1  ·  KE GA ${trackNum}`, 34, 28)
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
    ctx.font = 'bold 60px "DejaVu Sans", sans-serif'
    ctx.fillText('Ga Tân Cảng', 206, 132)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    ctx.fillText(`Ke ga ${trackNum}: ${destVi}  ·  ${destEn}`, 208, 196)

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

// Outer platforms 1 & 4 are not in service (reserved for Metro Line 5); only the
// inner platforms 2 (Ben Thanh) and 3 (Suoi Tien) operate. See docs/KIEM_CHUNG_ANH_THAT.md P0-1.
function closedPlatformSignMat(trackNum: 1 | 4, usePlatform: 2 | 3) {
  return label2x(1024, 300, ctx => {
    ctx.fillStyle = '#e8eaed'
    ctx.fillRect(0, 0, 1024, 300)
    ctx.fillStyle = '#475569'
    ctx.fillRect(0, 0, 1024, 54)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(`TUYẾN METRO SỐ 1  ·  KE GA ${trackNum}`, 34, 28)
    ctx.textAlign = 'right'
    ctx.fillText(`LINE 1 · PLATFORM ${trackNum}`, 990, 28)

    ctx.beginPath()
    ctx.arc(112, 162, 62, 0, Math.PI * 2)
    ctx.fillStyle = '#64748b'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = '#cbd5e1'
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = 'bold 28px "DejaVu Sans", sans-serif'
    ctx.fillText('L1', 112, 140)
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText('05', 112, 184)

    ctx.fillStyle = '#334155'
    ctx.textAlign = 'left'
    ctx.font = 'bold 58px "DejaVu Sans", sans-serif'
    ctx.fillText('Ke ga chưa khai thác', 206, 132)
    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 27px "DejaVu Sans", sans-serif'
    ctx.fillText('Dự phòng tuyến Metro số 5  ·  Platform not in use', 208, 196)

    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(0, 244, 1024, 56)
    ctx.fillStyle = '#1e293b'
    ctx.font = 'bold 25px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`Vui lòng dùng ke ga ${usePlatform}  ·  Please use Platform ${usePlatform}`, 512, 273)
  }, 0.5)
}

// Suspended royal-blue gate signs over each AFC bank (V24-08/09): entry side vs no-entry side.
// Entry face uses the photographed sign (V24-08, text readable, correct
// orientation on its own panel); the no-entry face stays canvas art because
// no photo shows it large/clear enough to extract (V24-09 is distant).
function gateSignMat(entry: boolean) {
  if (entry) {
    const photo = gateSignPhotoMat()
    if (photo) return photo
  }
  return label2x(1024, 192, ctx => {
    ctx.fillStyle = '#2438e8'
    ctx.fillRect(0, 0, 1024, 192)
    ctx.textBaseline = 'middle'
    // L1-05 station badge at the left end, as photographed 09/2026
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(28, 52, 88, 88)
    ctx.fillStyle = '#2438e8'
    ctx.textAlign = 'center'
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    ctx.fillText('L1', 72, 82)
    ctx.font = 'bold 36px "DejaVu Sans", sans-serif'
    ctx.fillText('05', 72, 120)
    if (!entry) {
      ctx.beginPath()
      ctx.arc(300, 96, 52, 0, Math.PI * 2)
      ctx.fillStyle = '#dc2626'
      ctx.fill()
      ctx.lineWidth = 6
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(264, 84, 72, 24)
    }
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = 'bold 68px "DejaVu Sans", sans-serif'
    ctx.fillText(entry ? 'Cửa vào' : 'Cấm vào', entry ? 560 : 620, 70)
    ctx.font = 'bold 42px "DejaVu Sans", sans-serif'
    ctx.fillText(entry ? 'Gate' : 'No Entry', entry ? 560 : 620, 140)
  }, 0.9)
}

// Standing navy station-name board on two posts (V24-05, W-04). nextSide: which
// label the travel-direction arrow points to (-1 left / +1 right).
function stationNameBoardMat(
  leftVi: string,
  leftEn: string,
  leftCode: string,
  rightVi: string,
  rightEn: string,
  rightCode: string,
  nextSide: -1 | 1
) {
  return label2x(1024, 420, ctx => {
    ctx.fillStyle = '#0b2a6b'
    ctx.fillRect(0, 0, 1024, 420)
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = 'bold 92px "DejaVu Sans", sans-serif'
    ctx.fillText('Tân Cảng', 512, 92)
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText('Tan Cang', 512, 168)
    ctx.fillStyle = '#3b82c4'
    ctx.fillRect(0, 216, 1024, 8)

    // Centre L1-05 badge + direction arrow toward the next station
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(472, 240, 80, 64)
    ctx.fillStyle = '#0b2a6b'
    ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
    ctx.fillText('L1', 512, 262)
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    ctx.fillText('05', 512, 292)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 56px "DejaVu Sans", sans-serif'
    ctx.fillText(nextSide < 0 ? '◀' : '▶', 512 + nextSide * 92, 272)

    const side = (cx: number, vi: string, en: string, code: string) => {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(cx - 170, 240, 56, 56)
      ctx.fillStyle = '#0b2a6b'
      ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
      ctx.fillText('L1', cx - 142, 260)
      ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
      ctx.fillText(code, cx - 142, 284)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.font = 'bold 31px "DejaVu Sans", sans-serif'
      ctx.fillText(vi, cx - 100, 262)
      ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
      ctx.fillText(en, cx - 100, 300)
      ctx.textAlign = 'center'
    }
    side(200, leftVi, leftEn, leftCode)
    side(730, rightVi, rightEn, rightCode)
  }, 0.55)
}

// A standing board is read from both sides, and the two faces mirror each
// other along Z: on the -X face (ry=-PI/2) canvas-left points to -Z, while
// on the +X face (ry=+PI/2) canvas-left points to +Z. One shared material
// therefore puts the neighbouring stations (and the arrow) backwards on
// one face, so each face gets its own material derived from geography:
// negZ/posZ are the stations lying toward -Z/+Z, next is the one the
// travel-direction arrow must point to.
type AdjacentStation = readonly [vi: string, en: string, code: string]

function stationNameBoardMats(
  negZ: AdjacentStation,
  posZ: AdjacentStation,
  next: 'negZ' | 'posZ'
): { negX: T.Material; posX: T.Material } {
  return {
    // -X face: canvas left = -Z, canvas right = +Z
    negX: stationNameBoardMat(...negZ, ...posZ, next === 'negZ' ? -1 : 1),
    // +X face: canvas left = +Z, canvas right = -Z
    posX: stationNameBoardMat(...posZ, ...negZ, next === 'posZ' ? -1 : 1)
  }
}

function stationNameBoard(
  parent: T.Group,
  x: number,
  z: number,
  worldX: number,
  mats: { negX: T.Material; posX: T.Material }
) {
  block(worldX, z, 0.34, 2.8)
  const g = group(parent, x, 0, z)
  for (const pz of [-1.12, 1.12]) {
    box(g, signNavy, 0, 1.05, pz, 0.14, 2.1, 0.14)
  }
  box(g, signNavy, 0, 1.68, 0, 0.1, 1.14, 2.68)
  for (const s of [-1, 1]) {
    const face = box(g, s > 0 ? mats.posX : mats.negX, s * 0.056, 1.68, 0, 2.56, 1.05, 0.01, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0)
    Object.assign(face.material, signFaceDepth)
  }
}

// Round stainless information counter sign (V24-09)
function infoCounterSignMat() {
  return label(256, 256, ctx => {
    ctx.fillStyle = '#0b2a6b'
    ctx.fillRect(0, 0, 256, 256)
    ctx.beginPath()
    ctx.arc(128, 128, 92, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.fillStyle = '#0b2a6b'
    ctx.font = 'bold 150px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('?', 128, 136)
  }, 0.8)
}

// Real platform exit signs are plain yellow boards with black text (V24-04)
function exitBoardMat() {
  return label2x(1024, 240, ctx => {
    ctx.fillStyle = '#f7c948'
    ctx.fillRect(0, 0, 1024, 240)
    ctx.fillStyle = '#111827'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = 'bold 76px "DejaVu Sans", sans-serif'
    ctx.fillText('↓ Lối ra', 44, 82)
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText('Exit', 118, 168)
    ctx.fillRect(500, 28, 6, 184)
    ctx.font = 'bold 64px "DejaVu Sans", sans-serif'
    ctx.fillText('Thang máy ↑', 548, 82)
    ctx.font = 'bold 44px "DejaVu Sans", sans-serif'
    ctx.fillText('Elevator', 548, 168)
  }, 0.55)
}

function hurc1TotemMat() {
  return label(384, 768, ctx => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 384, 768)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 384, 180)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 42px "DejaVu Sans", sans-serif'
    ctx.fillText('HURC1', 192, 56)
    ctx.font = 'bold 54px "DejaVu Sans", sans-serif'
    ctx.fillText('L1 · 05', 192, 124)

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 40px "DejaVu Sans", sans-serif'
    ctx.fillText('GA TÂN CẢNG', 192, 250)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('TAN CANG STATION', 192, 294)

    ctx.fillStyle = '#0077c8'
    ctx.fillRect(48, 336, 288, 6)

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.fillText('TUYẾN METRO SỐ 1', 192, 392)
    ctx.fillStyle = '#334155'
    ctx.font = '22px "DejaVu Sans", sans-serif'
    ctx.fillText('Bến Thành ⇄ BX Suối Tiên', 192, 434)

    ctx.fillStyle = '#eab308'
    ctx.fillRect(32, 496, 320, 110)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('LỐI RA 1–2: VINHOMES', 192, 532)
    ctx.fillText('LỐI RA 3–4: CẦU SÀI GÒN', 192, 572)

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.fillText('METRO TP.HỒ CHÍ MINH', 192, 692)
  }, 0.45)
}

function line1MapMat() {
  const m = label(1024, 512, ctx => {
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
  }, 0.85)
  m.userData.screen = true
  m.userData.noAtlas = true
  return m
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
  backMat: T.Material,
  hangToY: number
) {
  const g = group(parent, x, y, z)
  box(g, darkFrame, 0, 0, 0, w + 0.08, h + 0.08, 0.14)
  const ceilY = Math.max(h * 0.5 + 0.35, hangToY - y)
  for (const s of [-1, 1]) {
    box(g, inox, s * (w * 0.5 + 0.04), 0, 0, 0.03, h + 0.1, 0.16)
    rod(g, inox, s * (w * 0.38), h / 2, 0, s * (w * 0.38), ceilY, 0, 0.018, 6)
    rod(g, darkFrame, s * (w * 0.38), h / 2 + 0.02, 0, s * (w * 0.38), h / 2 + 0.08, 0, 0.032, 6)
    box(g, darkFrame, s * (w * 0.38), ceilY - 0.03, 0, 0.14, 0.08, 0.18)
  }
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

function bench(parent: T.Group, x: number, z: number, facingSide = 1, worldX = x, floorY = 0) {
  if (floorY === 0 && Math.abs(worldX) < 5) {
    block(worldX, z, 0.76, 2.55)
  } else {
    blockAt(worldX, z, 0.76, 2.55, floorY - 0.5, floorY + 2.6)
  }
  const g = group(parent, x, 0, z, facingSide > 0 ? 0 : Math.PI)

  for (const lz of [-0.95, 0.95]) {
    rod(g, darkFrame, -0.06, 0, lz, -0.06, 0.04, lz, 0.14, 10)
    rod(g, darkFrame, -0.06, 0.04, lz, -0.06, 0.4, lz, 0.045, 8)
    rod(g, inox, 0.2, 0.44, lz, -0.18, 0.44, lz, 0.024, 6)
  }
  box(g, darkFrame, -0.06, 0.36, 0, 0.09, 0.07, 2.34)
  for (const az of [-0.96, 0, 0.96]) {
    rod(g, inox, 0.18, 0.44, az, 0.18, 0.62, az, 0.015, 6)
    rod(g, inox, 0.18, 0.62, az, -0.18, 0.62, az, 0.015, 6)
  }

  // Real benches are 4 perforated stainless seats with no cushion (V24-05)
  for (let i = 0; i < 4; i++) {
    const sz = -0.72 + i * 0.48
    const shell = new T.Mesh(seatShellGeo, doubleBenchMat)
    shell.position.set(0, 0, sz)
    shell.castShadow = true
    shell.receiveShadow = true
    shell.userData.benchSeat = true
    g.add(shell)
    box(g, darkFrame, -0.03, 0.415, sz, 0.24, 0.024, 0.045)
  }
}

function fireCabinet(parent: T.Group, x: number, z: number, ry: number, worldX = x, floorY = 0) {
  if (floorY === 0 && Math.abs(worldX) < 5) block(worldX, z, 0.85, 0.45)
  else blockAt(worldX, z, 0.85, 0.45, floorY - 0.5, floorY + 2.6)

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
  rod(g, redFire, -0.22, 1.64, 0.12, -0.22, 1.64, 0.18, 0.065, 12)

  box(g, blackTrim, 0, 0.74, 0.13, 0.62, 1.02, 0.09)
  rod(g, redFire, -0.15, 0.32, 0.13, -0.15, 0.94, 0.13, 0.085, 10)
  rod(g, blackTrim, -0.15, 0.94, 0.13, -0.15, 1.04, 0.13, 0.028, 6)
  rod(g, brass, -0.15, 0.98, 0.155, -0.15, 0.98, 0.17, 0.022, 8)
  rod(g, hoseWhite, 0.14, 0.78, 0.12, 0.14, 0.78, 0.16, 0.15, 14)
  rod(g, redFire, 0.14, 0.78, 0.155, 0.14, 0.78, 0.17, 0.06, 12)
  box(g, glassClear, 0, 0.74, 0.174, 0.6, 0.98, 0.01)
}

function dualSortingBin(parent: T.Group, x: number, z: number, worldX = x, floorY = 0) {
  if (floorY === 0 && Math.abs(worldX) < 5) block(worldX, z, 0.55, 0.85)
  else blockAt(worldX, z, 0.55, 0.85, floorY - 0.5, floorY + 2.6)

  const g = group(parent, x, 0, z)
  slab(g, inox, 0, 0.46, 0, 0.44, 0.92, 0.76, 0.025)
  const specs: [number, string, string][] = [
    [0x0284c7, 'TÁI CHẾ', '#0284c7'],
    [0x16a34a, 'RÁC KHÁC', '#16a34a']
  ]
  for (let i = 0; i < 2; i++) {
    const [col, txt, css] = specs[i]
    const cz = -0.18 + i * 0.36
    slab(g, paint(col, 0.45), 0, 0.96, cz, 0.4, 0.1, 0.32, 0.03)
    box(g, darkFrame, 0.222, 0.72, cz, 0.01, 0.16, 0.22)
    const picto = label(96, 96, c => {
      c.fillStyle = '#f8fafc'
      c.fillRect(0, 0, 96, 96)
      c.fillStyle = css
      c.fillRect(0, 0, 96, 30)
      c.fillStyle = '#ffffff'
      c.font = 'bold 15px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(txt, 48, 16)
      c.fillStyle = '#1e293b'
      c.font = 'bold 28px "DejaVu Sans", sans-serif'
      c.fillText(i === 0 ? '♻' : '🗑', 48, 64)
    })
    box(g, picto, 0.224, 0.46, cz, 0.008, 0.24, 0.24)
  }
}

function aedCabinet(parent: T.Group, x: number, z: number, ry: number, worldX = x) {
  if (Math.abs(worldX) < 5) block(worldX, z, 0.6, 0.42)
  else blockAt(worldX, z, 0.6, 0.42, -0.5, 2.6)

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

function hurc1Totem(
  parent: T.Group,
  x: number,
  z: number,
  totemMat: T.Material,
  mapMat: T.Material,
  worldX = x,
  floorY = 0
) {
  if (floorY === 0 && Math.abs(worldX) < 5) block(worldX, z, 0.52, 1.95)
  else blockAt(worldX, z, 0.52, 1.95, floorY - 0.5, floorY + 2.6)

  const g = group(parent, x, 0, z)
  slab(g, darkFrame, 0, 1.28, 0, 0.28, 2.52, 1.86, 0.04)
  box(g, metroBlue, 0, 2.52, 0, 0.3, 0.16, 1.9)
  box(g, inox, 0, 0.04, 0, 0.34, 0.08, 1.92)
  const mapMesh = box(g, mapMat, 0.145, 1.36, 0, 1.72, 0.88, 0.01, 0, Math.PI / 2, 0)
  Object.assign(mapMesh.material, signFaceDepth)
  const totMesh = box(g, totemMat, -0.145, 1.36, 0, 1.02, 2.04, 0.01, 0, -Math.PI / 2, 0)
  Object.assign(totMesh.material, signFaceDepth)
}

function infoTotem(
  parent: T.Group,
  x: number,
  z: number,
  mapMat: T.Material,
  posterMat: T.Material,
  worldX = x,
  floorY = 0
) {
  if (floorY === 0 && Math.abs(worldX) < 5) block(worldX, z, 0.48, 1.95)
  else blockAt(worldX, z, 0.48, 1.95, floorY - 0.5, floorY + 2.6)

  const g = group(parent, x, 0, z)
  slab(g, darkFrame, 0, 1.24, 0, 0.24, 2.42, 1.84, 0.04)
  box(g, metroBlue, 0, 2.42, 0, 0.26, 0.14, 1.86)
  box(g, inox, 0, 0.04, 0, 0.3, 0.08, 1.9)
  const mapMesh = box(g, mapMat, 0.125, 1.32, 0, 1.72, 0.88, 0.01, 0, Math.PI / 2, 0)
  Object.assign(mapMesh.material, signFaceDepth)
  const postMesh = box(g, posterMat, -0.125, 1.32, 0, 1.18, 1.56, 0.01, 0, -Math.PI / 2, 0)
  Object.assign(postMesh.material, signFaceDepth)
}

function buildTicketVendingMachine(parent: T.Group, x: number, z: number, ry: number, screenMat: T.Material) {
  blockAt(x, z, 1.05, 0.72, -5.4, -3.2)
  const g = group(parent, x, 0, z, ry)
  // Ticket machines share the bright-yellow AFC livery (V24-08)
  slab(g, afcYellow, 0, 0.96, 0, 0.96, 1.92, 0.62, 0.025)
  box(g, blackTrim, 0, 0.06, 0, 0.98, 0.12, 0.64)
  box(g, afcStripeGreen, 0, 0.34, 0.312, 0.9, 0.035, 0.012)
  box(g, redFire, 0, 0.29, 0.312, 0.9, 0.035, 0.012)
  box(g, metroBlue, 0, 1.76, 0.312, 0.9, 0.3, 0.015)

  const tvmHeader = label(256, 64, ctx => {
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 21px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('MÁY BÁN VÉ TỰ ĐỘNG', 128, 22)
    ctx.font = 'bold 14px "DejaVu Sans", sans-serif'
    ctx.fillText('TICKET VENDING MACHINE', 128, 48)
  }, 0.6)
  box(g, tvmHeader, 0, 1.76, 0.322, 0.86, 0.24, 0.008)

  // Tilted interactive touchscreen (screen: true). Tagged for interact.ts;
  // the mesh itself stays batchable (draw budget) — interact.ts drives the
  // TVM UI from INTERACT_ANCHORS.tvms and overlays its own screen glow.
  box(g, darkFrame, -0.06, 1.18, 0.305, 0.56, 0.44, 0.03, -0.16, 0, 0)
  const screen = box(g, screenMat, -0.06, 1.18, 0.324, 0.5, 0.38, 0.008, -0.16, 0, 0)
  screen.userData.interact = 'tvmScreen'

  // Cash/IC card reader & QR scanner module + ticket pickup slot
  box(g, blackTrim, 0.31, 1.24, 0.312, 0.22, 0.36, 0.02)
  box(g, paint(0x38bdf8, 0.2, 0.1, 1.1), 0.31, 1.32, 0.324, 0.14, 0.1, 0.008)
  box(g, blackTrim, 0, 0.52, 0.312, 0.68, 0.22, 0.04)
  box(g, inox, 0, 0.56, 0.33, 0.62, 0.08, 0.01, 0.18, 0, 0)
}

function buildAFCGateBank(parent: T.Group, zGate: number, gateEntryMat: T.Material, gateNoEntryMat: T.Material) {
  // 5 walkable AFC smartcard flap-gate lanes across x in [-11.4, -5.4] (6 cabinets spaced 1.20m apart -> 0.96m clear lanes!)
  const cabXs = [-11.4, -10.2, -9.0, -7.8, -6.6, -5.4]
  const flapRed = paint(0xdc2626, 0.32, 0.18)

  for (let i = 0; i < cabXs.length; i++) {
    const cx = cabXs[i]
    blockAt(cx, zGate, 0.24, 1.52, -5.4, -3.8)
    const g = group(parent, cx, 0, zGate)
    // Brushed-stainless cabinet per the 2026 reference photo: inox body
    // with metal PBR grain, slightly darker end panels, dark top deck and
    // plinth below. The yellow photo textures (afc_side/afc_front, V24-08)
    // are retired from the gates; interaction/collision anchors unchanged.
    slab(g, afcInox, 0, 0.52, 0, 0.22, 1.04, 1.48, 0.02)
    for (const endZ of [-0.743, 0.743]) {
      box(g, afcInoxEnd, 0, 0.52, endZ, 0.22, 1.04, 0.006)
    }
    // Dark top deck strip running the cabinet length, as photographed
    box(g, blackTrim, 0, 1.045, 0, 0.2, 0.015, 1.4)
    box(g, blackTrim, 0, 0.05, 0, 0.23, 0.1, 1.5)
    box(g, blackTrim, 0, 1.0, 0, 0.23, 0.05, 1.44)

    // Contactless IC / VietQR card reader pads on top at both ends
    for (const endZ of [-0.52, 0.52]) {
      box(g, blackTrim, 0, 1.05, endZ, 0.16, 0.02, 0.2)
      box(g, paint(0x38bdf8, 0.2, 0.1, 1.4), 0, 1.064, endZ, 0.1, 0.008, 0.12)
      // Green arrow (lanes 0..3) / Red X (end cabinet) indicator LED (alwaysLit: true)
      const isOpen = i < cabXs.length - 1
      box(g, isOpen ? afcGreenLed : afcRedLed, 0, 0.82, Math.sign(endZ) * 0.745, 0.11, 0.11, 0.012)
    }

    // Retracted red acrylic flap wings visible inside side slots (never blocking the walkable lanes!)
    if (i < cabXs.length - 1) {
      box(g, flapRed, 0.12, 0.56, 0, 0.025, 0.62, 0.28)
    }
    if (i > 0) {
      box(g, flapRed, -0.12, 0.56, 0, 0.025, 0.62, 0.28)
    }
  }

  // Suspended blue "Cửa vào / Gate" sign over the bank; the paid-area side reads
  // "Cấm vào / No Entry" (V24-08/09). Paid area is between the two banks.
  const entryOnPlusZ = zGate > 0
  suspendBoard(
    parent,
    -8.4,
    2.05,
    zGate,
    6.4,
    0.72,
    entryOnPlusZ ? gateEntryMat : gateNoEntryMat,
    entryOnPlusZ ? gateNoEntryMat : gateEntryMat,
    2.52
  )

  // Flanking glass/stainless AFC barrier screens from x = -24.3 to -11.6 and x = -5.2 to +7.6
  for (const [x0, x1] of [
    [-24.3, -11.65],
    [-5.15, 7.6]
  ]) {
    const w = x1 - x0
    const mx = (x0 + x1) * 0.5
    box(parent, inox, mx, 0.08, zGate, w, 0.16, 0.1)
    // Vertical-bar stainless railing as photographed, not glass screens
    rod(parent, inox, x0, 1.14, zGate, x1, 1.14, zGate, 0.028, 8)
    rod(parent, inox, x0, 0.22, zGate, x1, 0.22, zGate, 0.02, 8)
    for (let px = x0 + 0.28; px <= x1 - 0.2; px += 0.55) {
      rod(parent, inox, px, 0.16, zGate, px, 1.14, zGate, 0.014, 5)
    }
    blockAt(mx, zGate, w, 0.18, -5.4, -3.8)
  }
}


// Details from the owner's 09/2026 Google Maps concourse photo: fare
// adjustment corner, platform direction signs inside the paid area,
// souvenir/admin/technical signage, standing fan, blue staff stools,
// staff figures and small flags on the gate cabinets.
function buildConcoursePhotoDetails(conc: T.Group) {
  const blueSign = (vi: string, en: string) =>
    label2x(1024, 192, ctx => {
      ctx.fillStyle = '#2438e8'
      ctx.fillRect(0, 0, 1024, 192)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 62px "DejaVu Sans", sans-serif'
      ctx.fillText(vi, 512, 68)
      ctx.font = 'bold 40px "DejaVu Sans", sans-serif'
      ctx.fillText(en, 512, 138)
    }, 0.85)

  for (const sgn of [-1, 1]) {
    const zGate = 24.5 * sgn
    const unpaid = sgn // unpaid hall lies outward of each gate line
    // Red floor line in front of the gates
    box(conc, redFire, -8.4, 0.012, zGate + unpaid * 2.2, 7.2, 0.012, 0.09)
    // Small flags on two cabinets per bank
    for (const fx of [-10.2, -6.6]) {
      rod(conc, darkFrame, fx, 1.04, zGate, fx, 1.42, zGate, 0.008, 5)
      box(conc, redFire, fx + 0.09, 1.34, zGate, 0.18, 0.12, 0.008)
      box(conc, paint(0xfacc15, 0.4, 0.1), fx + 0.09, 1.34, zGate + 0.006, 0.05, 0.05, 0.004)
    }
    // Blue plastic stools + staff figure beside the gate line
    const stoolBlue = paint(0x2563eb, 0.5, 0.05)
    for (const sx of [-4.4, -3.7]) {
      box(conc, stoolBlue, sx, 0.3, zGate + unpaid * 0.9, 0.34, 0.06, 0.34)
      for (const [lx, lz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const)
        box(conc, stoolBlue, sx + lx, 0.14, zGate + unpaid * 0.9 + lz, 0.05, 0.28, 0.05)
    }
    // Staff: light-blue shirt, dark trousers, standing at the railing
    const staff = group(conc, -4.05, 0, zGate + unpaid * 1.7, unpaid > 0 ? Math.PI : 0)
    const shirt = paint(0xa8c8e8, 0.6, 0.02)
    const trousers = paint(0x1f2937, 0.65, 0.02)
    const skin = paint(0xd9a37e, 0.6, 0.02)
    box(staff, trousers, -0.09, 0.42, 0, 0.13, 0.84, 0.16)
    box(staff, trousers, 0.09, 0.42, 0, 0.13, 0.84, 0.16)
    slab(staff, shirt, 0, 1.12, 0, 0.4, 0.58, 0.22, 0.05)
    box(staff, shirt, -0.27, 1.08, 0, 0.1, 0.52, 0.12, 0.12, 0, 0.1)
    box(staff, shirt, 0.27, 1.08, 0, 0.1, 0.52, 0.12, 0.12, 0, -0.1)
    rod(staff, skin, 0, 1.52, 0, 0, 1.68, 0, 0.105, 12)
    rod(staff, paint(0x1a1512, 0.7, 0.02), 0, 1.62, -0.02, 0, 1.76, -0.02, 0.11, 12)
    blockAt(-4.05, zGate + unpaid * 1.7, 0.5, 0.5, -5.4, -3.6)

    // Large black standing fan in the unpaid hall near the gates
    const fan = group(conc, -2.6, 0, zGate + unpaid * 3.1, unpaid > 0 ? Math.PI : 0)
    rod(fan, blackTrim, 0, 0, 0, 0, 1.05, 0, 0.035, 8)
    rod(fan, blackTrim, 0, 0.02, 0, 0, 0.08, 0, 0.3, 16)
    const cage = new T.Mesh(
      new T.TorusGeometry(0.42, 0.018, 8, 36),
      blackTrim
    )
    cage.position.set(0, 1.35, 0.05)
    fan.add(cage)
    for (const r of [0.14, 0.26, 0.36]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.006, 6, 28), darkFrame)
      ring.position.set(0, 1.35, 0.055)
      fan.add(ring)
    }
    for (let i = 0; i < 3; i++) {
      const blade = box(fan, darkFrame, 0, 1.35, 0.02, 0.16, 0.34, 0.012, 0, 0, (i * Math.PI * 2) / 3)
      blade.position.x = Math.sin((i * Math.PI * 2) / 3) * 0.17
      blade.position.y = 1.35 + Math.cos((i * Math.PI * 2) / 3) * 0.17
    }
    rod(fan, blackTrim, 0, 1.35, -0.08, 0, 1.35, 0.1, 0.07, 12)
    blockAt(-2.6, zGate + unpaid * 3.1, 0.7, 0.7, -5.4, -3.6)

    // Fare adjustment sign + machine beside the TVM row
    const fareMat = blueSign('Điều chỉnh giá vé', 'Fare Adjustment')
    suspendBoard(conc, -19.6, 2.15, 29.2 * sgn, 2.6, 0.5, fareMat, fareMat, 2.52)
    const fm = group(conc, -19.6, 0, 29.2 * sgn, sgn > 0 ? Math.PI : 0)
    slab(fm, inox, 0, 0.85, 0, 0.72, 1.7, 0.5, 0.025)
    box(fm, darkFrame, 0, 1.25, 0.26, 0.5, 0.42, 0.03)
    box(fm, paint(0x38bdf8, 0.2, 0.1, 1.1), 0, 1.25, 0.28, 0.42, 0.34, 0.01)
    box(fm, blackTrim, 0, 0.62, 0.26, 0.44, 0.16, 0.03)
    blockAt(-19.6, 29.2 * sgn, 0.9, 0.7, -5.4, -3.4)

    // Platform direction sign inside the paid area
    const dirSign = label2x(1024, 160, ctx => {
      ctx.fillStyle = '#2438e8'
      ctx.fillRect(0, 0, 1024, 160)
      ctx.fillStyle = '#ffffff'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 54px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('← 1–2  Đi Bến Thành', 36, 80)
      ctx.textAlign = 'right'
      ctx.fillText('3–4  Đi Suối Tiên →', 988, 80)
    }, 0.85)
    suspendBoard(conc, -8.4, 2.3, zGate - unpaid * 3.4, 4.6, 0.52, dirSign, dirSign, 2.52)
  }

  // Souvenir counter sign on the north kiosk + admin/technical door signs
  const souvenir = blueSign('Quầy lưu niệm', 'Souvenir Shop')
  box(conc, souvenir, 0.92, 2.2, 34.5, 0.02, 0.44, 3.4, 0, -Math.PI / 2, 0)
  const admin = blueSign('Phòng hành chính', 'Station Office')
  box(conc, admin, 1.12, 2.2, -34.2, 0.02, 0.44, 2.6, 0, -Math.PI / 2, 0)
  const tech = blueSign('Phòng kỹ thuật · PCCC', 'Technical · Fire Safety')
  box(conc, tech, 1.12, 2.2, -28.8, 0.02, 0.44, 2.6, 0, -Math.PI / 2, 0)
}

function build1FConcourseFurniture(conc: T.Group, routeMapMat: T.Material, concourseMat: T.Material, concourseMatFlip: T.Material) {
  const tvmScreenMat = label(512, 384, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 512, 384)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 512, 62)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CHỌN GA ĐẾN · SELECT DESTINATION', 256, 32)
    const btns = ['L1-01 BẾN THÀNH', 'L1-03 BA SON', 'L1-06 THẢO ĐIỀN', 'L1-14 SUỐI TIÊN']
    btns.forEach((b, idx) => {
      const bx = 24 + (idx % 2) * 240
      const by = 92 + Math.floor(idx / 2) * 96
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(bx, by, 224, 76)
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 3
      ctx.strokeRect(bx, by, 224, 76)
      ctx.fillStyle = '#e0f2fe'
      ctx.font = 'bold 19px "DejaVu Sans", sans-serif'
      ctx.fillText(b, bx + 112, by + 38)
    })
    ctx.fillStyle = '#22c55e'
    ctx.fillRect(24, 296, 464, 64)
    ctx.fillStyle = '#052e16'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('GIÁ VÉ: 12.000 đ  ·  CHẠM THANH TOÁN VIETQR', 256, 328)
  }, 1.35)
  tvmScreenMat.userData.screen = true
  tvmScreenMat.userData.noAtlas = true

  // 2 banks of 5 yellow AFC flap-gates (10 gates total at z = -24.5m & z = +24.5m)
  const gateEntryMat = gateSignMat(true)
  const gateNoEntryMat = gateSignMat(false)
  buildAFCGateBank(conc, -24.5, gateEntryMat, gateNoEntryMat)
  buildAFCGateBank(conc, 24.5, gateEntryMat, gateNoEntryMat)
  buildConcoursePhotoDetails(conc)

  // Round stainless information counter mid-concourse with suspended "?" sign (V24-09).
  // Sits between the two AFC banks at x = -8.4, z = 0, clear of both gate lines.
  {
    const cx = -8.4
    const cz = 0
    blockAt(cx, cz, 3.7, 3.7, -5.4, -3.4)
    const counter = group(conc, cx, 0, cz)
    // Outer drum: photographed brushed stainless (V24-09), mirror-tiled in
    // the texture file so the cylinder wrap meets itself; inner well and
    // rim keep the plain inox material
    rod(counter, infoCounterMat(), 0, 0.02, 0, 0, 1.02, 0, 1.7, 28)
    rod(counter, blackTrim, 0, 0.0, 0, 0, 0.07, 0, 1.72, 28)
    rod(counter, blackTrim, 0, 1.02, 0, 0, 1.1, 0, 1.8, 28)
    rod(counter, inox, 0, 0.86, 0, 0, 1.04, 0, 1.28, 24)
    rod(counter, darkFrame, 0, 0.84, 0, 0, 0.88, 0, 1.3, 24)
    // Small flower arrangement in the counter well, as in the reference photo
    const leafGreen = paint(0x16a34a, 0.35, 0.15)
    for (const [fx, fz] of [
      [0, 0],
      [0.22, 0.1],
      [-0.2, 0.14],
      [0.12, -0.2],
      [-0.14, -0.16]
    ]) {
      slab(counter, leafGreen, fx, 1.06, fz, 0.24, 0.14, 0.24, 0.05)
    }
    slab(counter, whiteShell, 0, 1.15, 0, 0.3, 0.08, 0.3, 0.03)
    const qMat = infoCounterSignMat()
    suspendBoard(conc, cx, 2.0, cz, 0.56, 0.56, qMat, qMat, 2.52)
  }

  // 6 Touchscreen TVMs (3 South unpaid hall + 3 North unpaid hall)
  for (const tx of [-16.4, -14.9, -13.4]) {
    buildTicketVendingMachine(conc, tx, -29.2, 0, tvmScreenMat)
    buildTicketVendingMachine(conc, tx, 29.2, Math.PI, tvmScreenMat)
  }

  // HURC1 Ticket Office (Phòng vé & Hỗ trợ hành khách) in South Unpaid Zone (x = +2.4, z = -31.5)
  {
    const tx = 2.4
    const tz = -31.5
    blockAt(tx, tz, 2.7, 6.3, -5.4, -2.4)
    const office = group(conc, tx, 0, tz)
    slab(office, whiteShell, 0, 1.5, 0, 2.5, 3.0, 6.1, 0.04)
    box(office, metroBlue, 0, 2.78, 0, 2.58, 0.5, 6.18)
    box(office, darkFrame, -1.25, 1.38, 0, 0.04, 1.2, 5.2)
    box(office, glassClear, -1.26, 1.45, 0, 0.02, 1.05, 4.9)
    box(office, inox, -1.32, 0.88, 0, 0.28, 0.08, 5.2)

    const ticketHeader = label(512, 96, ctx => {
      ctx.fillStyle = '#0077c8'
      ctx.fillRect(0, 0, 512, 96)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PHÒNG VÉ & HỖ TRỢ HÀNH KHÁCH', 256, 34)
      ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
      ctx.fillText('HURC1 TICKET OFFICE · CUSTOMER SERVICE', 256, 68)
    }, 0.75)
    box(office, ticketHeader, -1.3, 2.78, 0, 0.02, 0.44, 5.4, 0, -Math.PI / 2, 0)
  }

  // Convenience Kiosk (Cửa hàng tiện lợi Metro 24H) in North Unpaid Zone (x = +2.2, z = +34.5)
  {
    const kx = 2.2
    const kz = 34.5
    blockAt(kx, kz, 2.7, 5.3, -5.4, -2.4)
    const kiosk = group(conc, kx, 0, kz)
    slab(kiosk, whiteShell, 0, 1.48, 0, 2.5, 2.96, 5.1, 0.04)
    box(kiosk, paint(0x16a34a, 0.35, 0.15), 0, 2.76, 0, 2.58, 0.48, 5.18)
    box(kiosk, glassClear, -1.25, 1.4, 0, 0.02, 1.4, 4.2)
    box(kiosk, inox, -1.3, 0.72, 0, 0.26, 0.08, 4.4)
    const kioskSign = label(512, 96, ctx => {
      ctx.fillStyle = '#15803d'
      ctx.fillRect(0, 0, 512, 96)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('CỬA HÀNG TIỆN LỢI METRO 24H', 256, 34)
      ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
      ctx.fillText('CONVENIENCE KIOSK · CÀ PHÊ & SNACKS', 256, 68)
    }, 0.75)
    box(kiosk, kioskSign, -1.3, 2.76, 0, 0.02, 0.42, 4.6, 0, -Math.PI / 2, 0)
  }

  // Illuminated Line 1 14-station Route Map displays (userData.screen = true)
  const dirMat = label(512, 256, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(0, 0, 512, 54)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BẢNG CHỈ DẪN LỐI RA · EXIT DIRECTORY', 256, 27)
    ctx.fillStyle = '#f8fafc'
    ctx.textAlign = 'left'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.fillText('Lối ra 1: Vinhomes Central Park · Landmark 81', 24, 96)
    ctx.fillText('Lối ra 2: Nguyễn Hữu Cảnh · Cầu bộ hành Đông', 24, 138)
    ctx.fillText('Lối ra 3: Điện Biên Phủ · Cầu bộ hành Tây', 24, 180)
    ctx.fillText('Lối ra 4: Cầu Sài Gòn · Trạm Xe Buýt', 24, 222)
  }, 0.65)

  // Centre totem omitted: the round information counter now occupies (-8.4, 0)
  for (const [mx, mz] of [
    [-8.4, -30.5],
    [-8.4, 30.5]
  ]) {
    hurc1Totem(conc, mx, mz, dirMat, routeMapMat, mx, -5.4)
  }

  // Neighborhood Exit Directory boards near Skybridge portals & 1F <-> G stairs
  for (const [dx, dz] of [
    [6.1, -17.4],
    [-22.7, -17.4],
    [-1.2, -35.0],
    [-1.2, 35.0]
  ]) {
    blockAt(dx, dz, 0.4, 1.45, -5.4, -2.8)
    const b = group(conc, dx, 0, dz)
    slab(b, darkFrame, 0, 1.24, 0, 0.16, 2.38, 1.38, 0.03)
    box(b, metroBlue, 0, 2.4, 0, 0.18, 0.12, 1.42)
    box(b, dirMat, 0.088, 1.34, 0, 1.28, 0.64, 0.01, 0, Math.PI / 2, 0)
    box(b, dirMat, -0.088, 1.34, 0, 1.28, 0.64, 0.01, 0, -Math.PI / 2, 0)
  }

  // Concourse benches, PCCC fire cabinets, dual sorting bins & suspended directional boards
  for (const bz of [-36, -4, 4, 36]) {
    bench(conc, -19.2, bz, 1, -19.2, -5.4)
  }
  for (const bz of [-4, 4]) {
    bench(conc, 3.0, bz, -1, 3.0, -5.4)
  }
  fireCabinet(conc, 4.1, -21.0, -Math.PI / 2, 4.1, -5.4)
  fireCabinet(conc, -21.0, 21.0, Math.PI / 2, -21.0, -5.4)
  dualSortingBin(conc, -12.2, -23.0, -12.2, -5.4)
  dualSortingBin(conc, -4.6, 23.0, -4.6, -5.4)

  const concWayfinding = label(1024, 240, ctx => {
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(0, 0, 1024, 240)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('↑ LÊN KE GA 2F (2·3)   |   CẦU BỘ HÀNH ⇄   |   LỐI RA G ↓', 512, 84)
    ctx.fillStyle = '#fde047'
    ctx.font = 'bold 26px "DejaVu Sans", sans-serif'
    ctx.fillText('PLATFORMS 2F  ·  PEDESTRIAN SKYBRIDGE  ·  STREET EXITS 1–4', 512, 166)
  }, 0.8)
  suspendBoard(conc, -8.4, 2.75, -21.8, 3.8, 0.72, concWayfinding, concWayfinding, 3.22)
  suspendBoard(conc, -8.4, 2.75, 21.8, 3.8, 0.72, concWayfinding, concWayfinding, 3.22)

  // Concourse departure PIDs: ONE wide black/orange board per gate
  // line, hung just outside the gates under the blue Gate sign line
  // so it reads before the ticket gates (owner's 09/2026 Google Maps
  // photo; V24-07 close-up): platform 2 Ben Thanh left, clock centre,
  // platform 3 Suoi Tien Terminal right, two departures per direction
  // on the real timetable. Two boards total (one per gate bank at
  // z = -24.5 / +24.5); the flip material keeps the back face's
  // left/right halves correct. Count/position before this pass were
  // estimated (two 3.1m clock boards), not from drawings — no MAUR
  // drawing is public (docs/KIEM_CHUNG_ANH_THAT.md).
  for (const cz of [-26.8, 26.8]) {
    suspendBoard(conc, -8.4, 2.62, cz, 5.8, 0.72, concourseMat, concourseMatFlip, 3.22)
  }
}

export function buildStation(scene: T.Group, oppositePlat: T.Group, liveBoards = true) {
  const g = group(scene, 0, 0, 0)
  g.name = 'Ga Tân Cảng L1-05'

  // Only inner platforms 2 (Ben Thanh) and 3 (Suoi Tien) operate; outer 1 & 4
  // are reserved for Metro Line 5 and signed as not in use (P0-1)
  const signT1 = closedPlatformSignMat(1, 2)
  const signT2 = stationSignMat(2, 'Đi Bến Thành', 'To Ben Thanh', 'Thảo Điền (L1-06)', 'Văn Thánh (L1-04)')
  const signT3 = stationSignMat(3, 'Đi Bến xe Suối Tiên', 'To Suoi Tien', 'Văn Thánh (L1-04)', 'Thảo Điền (L1-06)')
  const signT4 = closedPlatformSignMat(4, 3)
  // Standing navy name boards (two face materials each, see
  // stationNameBoardMats): Van Thanh (L1-04) lies toward -Z, Thao Dien
  // (L1-06) toward +Z. Ke 2 runs Ben Thanh-bound (-Z), so its next station
  // is Van Thanh; ke 3 runs Suoi Tien-bound (+Z), next is Thao Dien.
  const vanThanh: AdjacentStation = ['Công viên Văn Thánh', 'Van Thanh Park', '04']
  const thaoDien: AdjacentStation = ['Thảo Điền', 'Thao Dien', '06']
  const nameBoardA = stationNameBoardMats(vanThanh, thaoDien, 'negZ')
  const nameBoardB = stationNameBoardMats(vanThanh, thaoDien, 'posZ')
  const pidSuoiTien = pidBoardMaterial('suoiTien', liveBoards)
  const pidBenThanh = pidBoardMaterial('benThanh', liveBoards)
  const concourseMat = concourseBoardMaterial(liveBoards)
  const concourseMatFlip = concourseBoardMaterial(liveBoards, true)
  const exitBoard = exitBoardMat()
  const totemMat = hurc1TotemMat()
  const routeMap = line1MapMat()
  const posterMetro = lightboxPosterMat('metro')
  const posterCaphe = lightboxPosterMat('caphe')

  // 2F Platform A (x = 0, z in [-62, +62])
  for (const z of [-52, -32, -4, 24, 52]) {
    suspendBoard(g, 2.35, 3.25, z, 2.45, 0.7, signT1, signT1, lowerArchY(2.35))
    suspendBoard(g, -2.35, 3.25, z, 2.45, 0.7, signT2, signT2, lowerArchY(-2.35))
  }
  // PID only over operating platform 2 (inner edge); none over closed platform 1
  for (const z of [-40, -4, 36]) {
    suspendBoard(g, -2.15, 3.15, z, 2.15, 0.6, pidBenThanh, pidBenThanh, lowerArchY(-2.15))
  }
  // Yellow exit/elevator boards at both stair cores (V24-04)
  suspendBoard(g, 0, 3.05, -7.2, 2.65, 0.64, exitBoard, exitBoard, lowerArchY(0))
  suspendBoard(g, 0, 3.05, 7.2, 2.65, 0.64, exitBoard, exitBoard, lowerArchY(0))
  for (const z of [-24, 24]) {
    stationNameBoard(g, -2.7, z, -2.7, nameBoardA)
  }

  for (const z of [-56, -42, -32, 34, 44, 56]) {
    bench(g, 1.45, z, 1, 1.45, 0)
    bench(g, -1.45, z, -1, -1.45, 0)
  }
  for (const z of [-48, -28, 28, 48]) {
    hurc1Totem(g, 0, z, totemMat, routeMap, 0, 0)
  }
  infoTotem(g, 0, -58, routeMap, posterMetro, 0, 0)
  infoTotem(g, 0, 58, routeMap, posterCaphe, 0, 0)
  dualSortingBin(g, 2.1, -36, 2.1, 0)
  dualSortingBin(g, -2.1, 6, -2.1, 0)
  dualSortingBin(g, 2.1, 38, 2.1, 0)
  fireCabinet(g, -1.75, -22.5, Math.PI / 2, -1.75, 0)
  fireCabinet(g, 1.75, 6.5, -Math.PI / 2, 1.75, 0)
  fireCabinet(g, -1.75, 50.0, Math.PI / 2, -1.75, 0)
  aedCabinet(g, 1.75, -22.5, -Math.PI / 2, 1.75)
  aedCabinet(g, -1.75, 22.5, Math.PI / 2, -1.75)

  // 2F Platform B (oppositePlat at x = -16.8, z in [-62, +62])
  for (const z of [-52, -32, -4, 24, 52]) {
    suspendBoard(oppositePlat, 2.35, 3.25, z, 2.45, 0.7, signT3, signT3, lowerArchY(-16.8 + 2.35))
    suspendBoard(oppositePlat, -2.35, 3.25, z, 2.45, 0.7, signT4, signT4, lowerArchY(-16.8 - 2.35))
  }
  // PID only over operating platform 3 (inner edge); none over closed platform 4
  for (const z of [-40, -4, 36]) {
    suspendBoard(oppositePlat, 2.15, 3.15, z, 2.15, 0.6, pidSuoiTien, pidSuoiTien, lowerArchY(-16.8 + 2.15))
  }
  suspendBoard(oppositePlat, 0, 3.05, -7.2, 2.65, 0.64, exitBoard, exitBoard, lowerArchY(-16.8))
  suspendBoard(oppositePlat, 0, 3.05, 7.2, 2.65, 0.64, exitBoard, exitBoard, lowerArchY(-16.8))
  for (const z of [-24, 24]) {
    stationNameBoard(oppositePlat, 2.7, z, -16.8 + 2.7, nameBoardB)
  }
  for (const z of [-56, -42, -32, 34, 44, 56]) {
    bench(oppositePlat, 1.45, z, 1, -16.8 + 1.45, 0)
    bench(oppositePlat, -1.45, z, -1, -16.8 - 1.45, 0)
  }
  for (const z of [-48, -28, 28, 48]) {
    hurc1Totem(oppositePlat, 0, z, totemMat, routeMap, -16.8, 0)
  }
  dualSortingBin(oppositePlat, 2.1, -36, -16.8 + 2.1, 0)
  dualSortingBin(oppositePlat, -2.1, 6, -16.8 - 2.1, 0)
  dualSortingBin(oppositePlat, 2.1, 38, -16.8 + 2.1, 0)
  fireCabinet(oppositePlat, 1.75, -22.5, -Math.PI / 2, -16.8 + 1.75, 0)
  fireCabinet(oppositePlat, -1.75, 6.5, Math.PI / 2, -16.8 - 1.75, 0)
  fireCabinet(oppositePlat, 1.75, 50.0, -Math.PI / 2, -16.8 + 1.75, 0)

  // 1F Concourse (y = -5.4m)
  const conc = group(g, 0, -5.4, 0)
  build1FConcourseFurniture(conc, routeMap, concourseMat, concourseMatFlip)
}

// ---------------------------------------------------------------------------
// Interaction anchors for interact.ts (lane 3). Static world-space points
// mirroring the furniture placed above (and, for elevators/escalators, the
// shafts/flights built in deck.ts — keep the two in sync if geometry moves).
// interact.ts adds its own dynamic overlays (AFC flap wings, elevator cabin
// + doors) on top of these anchors; the static meshes here stay batchable
// so the draw-call budget (<=460, measured 425) is preserved. The retracted
// red AFC flaps inside the cabinets above are the "open" state the dynamic
// wings slide back into.
// ---------------------------------------------------------------------------

export interface AfcLaneAnchor {
  x: number // lane centre
  z: number // gate line
  floorY: number
}
export interface TvmAnchor {
  x: number // touchscreen centre, world
  y: number
  z: number
  floorY: number
  faceYaw: number // yaw a visitor in front of the screen looks along
}
export interface BenchAnchor {
  x: number
  z: number
  floorY: number
  facing: 1 | -1 // seat front direction along world X
}
export interface ElevatorAnchor {
  id: string
  x: number // shaft centre
  z: number
  floors: { label: string; y: number }[] // low -> high; doors face -Z
}
export interface EscalatorAnchor {
  x: number
  zMin: number
  zMax: number
  yAtMin: number // floor Y at zMin
  yAtMax: number // floor Y at zMax; carry runs toward +Z on all three
}

const AFC_CABINET_XS = [-11.4, -10.2, -9.0, -7.8, -6.6, -5.4]
const afcLanes: AfcLaneAnchor[] = []
for (const z of [-24.5, 24.5]) {
  for (let i = 0; i < AFC_CABINET_XS.length - 1; i++) {
    afcLanes.push({ x: (AFC_CABINET_XS[i] + AFC_CABINET_XS[i + 1]) / 2, z, floorY: -5.4 })
  }
}

// TVMs: buildTicketVendingMachine at x in [-16.4,-14.9,-13.4], z = -29.2
// facing +Z (ry=0) and z = +29.2 facing -Z (ry=PI); screen local
// (-0.06, 1.18, 0.324) inside the 1F concourse group (y = -5.4).
const tvms: TvmAnchor[] = []
for (const tx of [-16.4, -14.9, -13.4]) {
  tvms.push({ x: tx - 0.06, y: -5.4 + 1.18, z: -29.2 + 0.324, floorY: -5.4, faceYaw: Math.PI })
  tvms.push({ x: tx + 0.06, y: -5.4 + 1.18, z: 29.2 - 0.324, floorY: -5.4, faceYaw: 0 })
}

const benches: BenchAnchor[] = []
for (const z of [-56, -42, -32, 34, 44, 56]) {
  benches.push({ x: 1.45, z, floorY: 0, facing: 1 })
  benches.push({ x: -1.45, z, floorY: 0, facing: -1 })
  benches.push({ x: -16.8 + 1.45, z, floorY: 0, facing: 1 })
  benches.push({ x: -16.8 - 1.45, z, floorY: 0, facing: -1 })
}
for (const z of [-36, -4, 4, 36]) benches.push({ x: -19.2, z, floorY: -5.4, facing: 1 })
for (const z of [-4, 4]) benches.push({ x: 3.0, z, floorY: -5.4, facing: -1 })

export const INTERACT_ANCHORS = {
  afcLanes,
  tvms,
  benches,
  // Round information counter mid-concourse (build1FConcourseFurniture).
  infoCounter: { x: -8.4, z: 0, floorY: -5.4, radius: 1.85 },
  // Suspended PID boards: ke 2 (Platform A, Ben Thanh-bound) and ke 3
  // (Platform B, Suoi Tien-bound); see suspendBoard calls in buildStation.
  pidBoards: [
    ...[-40, -4, 36].map(z => ({ x: -2.15, y: 3.15, z, dir: 'benThanh' as const })),
    ...[-40, -4, 36].map(z => ({ x: -16.8 + 2.15, y: 3.15, z, dir: 'suoiTien' as const }))
  ],
  // Glass elevator shafts from deck.ts buildElevatorShaft: A/B link
  // 1F<->2F at the island centres, #3 links G<->1F south concourse.
  // No single shaft spans G..2F in the built geometry; G->2F rides #3
  // then A or B. Landing doors are on the -Z face of each shaft.
  elevators: [
    { id: 'A', x: 0, z: 0, floors: [{ label: '1F', y: -5.4 }, { label: '2F', y: 0 }] },
    { id: 'B', x: -16.8, z: 0, floors: [{ label: '1F', y: -5.4 }, { label: '2F', y: 0 }] },
    { id: 'G', x: -9.2, z: -38.0, floors: [{ label: 'G', y: -11.2 }, { label: '1F', y: -5.4 }] }
  ] as ElevatorAnchor[],
  // Escalators from deck.ts buildEscalator: south flights carry up
  // (1F->2F), the north Platform A flight carries down (2F->1F);
  // all three travel toward +Z.
  escalators: [
    { x: 0.95, zMin: -20.5, zMax: -8.5, yAtMin: -5.4, yAtMax: 0 },
    { x: -0.95, zMin: 8.5, zMax: 20.5, yAtMin: 0, yAtMax: -5.4 },
    { x: -16.8 + 0.95, zMin: -20.5, zMax: -8.5, yAtMin: -5.4, yAtMax: 0 }
  ] as EscalatorAnchor[]
}
