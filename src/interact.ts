import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lightMaterials } from './materials'
import { levelObstacles, type LevelObstacle } from './nav'
import {
  formatMinuteOfDay,
  nextDepartures,
  sceneDayTypeAt,
  sceneNow,
  type Direction
} from './schedule'
import { INTERACT_ANCHORS, type ElevatorAnchor } from './station'
import { transit } from './transit'

// ---------------------------------------------------------------------------
// Interactables (lane 3): AFC fare gates, ticket vending machines, info
// counter, LED departure boards, elevators, escalators, benches.
// Desktop: press E when the prompt shows. Mobile: tap the prompt button
// (>=48px). Prompts appear when close to + looking at an object, in the
// page language. Everything is disabled in 2126 (transit.age > 0.02).
//
// Coordinator wiring in main.ts (after walker() is created):
//   import { createInteract } from './interact'
//   const interact = createInteract({ scene, camera, ui, probes })
//   // in frame(), AFTER walk.step(dt, elapsed), before film.draw:
//   interact.update(dt)
// update() must run after walk.step because sitting / elevator rides /
// escalator carry override the camera position the walker just wrote, and
// sync the walker back through setPose at each transition. setPose defaults
// to the walker's window.__setPose hook; pass deps.setPose if walk.ts grows
// a real method. deps.probes (the present-day GI probe field) is optional
// but recommended so the dynamic overlays light like the train/NPCs.
//
// Draw calls: +10 total (instanced AFC wings/flashes/doors/masks/glows,
// 3 merged elevator cabins) against the <=460 budget (measured 425).
// ---------------------------------------------------------------------------

export interface InteractDeps {
  /** Present-day (2026) scene; dynamic overlay meshes are added here. */
  scene: T.Scene | T.Group
  camera: T.PerspectiveCamera
  ui?: { lang?: () => 'vi' | 'en' }
  probes?: T.Data3DTexture
  setPose?: (x: number, z: number, yaw: number, pitch: number, floorY: number) => void
  isFuture?: () => boolean
}

export interface InteractHandle {
  /** Call every frame after walk.step(dt, t), before rendering. */
  update(dt: number): void
  /** Same as pressing E / tapping the prompt button. */
  press(): void
  closePanel(): void
  dispose(): void
  /** Debug state string, e.g. 'idle' | 'sitting' | 'panel:tvm' | 'lift:riding'. */
  readonly state: string
}

type Lang = 'vi' | 'en'

const STR = {
  vi: {
    afc: 'Quẹt thẻ qua cổng',
    afcOpen: 'Cổng mở — mời qua',
    tvm: 'Mua vé ở máy bán vé',
    info: 'Hỏi thông tin ga',
    led: 'Xem bảng chuyến tàu',
    bench: 'Ngồi ghế chờ',
    stand: 'Đứng dậy',
    liftCall: (f: string) => `Gọi thang máy (${f})`,
    liftComing: 'Thang máy đang đến…',
    liftEnter: 'Vào thang máy',
    liftExit: 'Ra khỏi thang máy',
    close: 'Đóng (Esc/E)',
    tvmTitle: 'Máy bán vé tự động',
    tvmSub: 'Ga Tân Cảng (L1-05) · Chọn ga đích tuyến Metro số 1',
    cash: 'Vé lượt · tiền mặt',
    cashless: 'Vé lượt · không tiền mặt',
    buy: 'Mua vé',
    bought: (dest: string, price: string) => `Đã xuất vé đi ${dest} · ${price}. Mời quẹt thẻ ở cổng AFC.`,
    boughtPass: (name: string, price: string) => `Đã xuất ${name} · ${price}. Chúc bạn đi vui!`,
    pass1: 'Vé 1 ngày',
    pass3: 'Vé 3 ngày',
    passMonth: 'Vé tháng',
    passStudent: 'Vé tháng HSSV',
    unlimited: 'không giới hạn lượt',
    fareNote: 'Giá vé lượt theo cự ly (7.000–20.000đ tiền mặt; không tiền mặt rẻ hơn 1.000đ). Phím mũi tên/WASD chọn ga, Enter mua, Esc/E đóng.',
    infoTitle: 'Quầy thông tin · Ga Tân Cảng (L1-05)',
    infoSub: 'Tuyến Metro số 1 · Bến Thành ⇄ Bến xe Suối Tiên',
    ledTitle: 'Bảng thông tin chuyến tàu',
    liftTitle: 'Thang máy',
    liftSub: 'Chọn tầng đến',
    toBenThanh: 'Hướng Bến Thành · Ke ga 2',
    toSuoiTien: 'Hướng Bến xe Suối Tiên · Ke ga 3',
    arriving: 'Sắp đến',
    minutes: (m: number) => `${m} phút`,
    tomorrow: 'Ngày mai',
    clock: 'Giờ trong ga',
    infoLines: [
      'Ke ga 2 đi Bến Thành, ke ga 3 đi Bến xe Suối Tiên. Ke 1 và 4 chưa khai thác (dự phòng tuyến Metro số 5).',
      'Sảnh vé 1F: cổng AFC, máy bán vé, phòng vé. Tầng G: lối ra đường phố, cầu bộ hành qua đường Điện Biên Phủ.',
      'Lối ra 1–2: Vinhomes Central Park · Landmark 81. Lối ra 3–4: Cầu Sài Gòn · trạm xe buýt.',
      'Giá vé lượt 7.000–20.000đ theo cự ly (không tiền mặt 6.000–19.000đ); vé ngày 40.000đ, 3 ngày 90.000đ, tháng 300.000đ.',
      'Tàu đầu tiên khoảng 05:00, tàu cuối khoảng 22:00 (thứ Sáu/cuối tuần tới 23:00).'
    ],
    nextTrains: 'Chuyến kế tiếp từ Tân Cảng',
    floorHere: 'tầng hiện tại',
    liftKeys: 'Bấm nút tầng, hoặc phím số / mũi tên + Enter. Esc/E để ra.',
    panelKeys: 'Esc/E để đóng'
  },
  en: {
    afc: 'Tap card at the gate',
    afcOpen: 'Gate open — please pass',
    tvm: 'Buy a ticket (TVM)',
    info: 'Station information',
    led: 'View departure board',
    bench: 'Sit on the bench',
    stand: 'Stand up',
    liftCall: (f: string) => `Call elevator (${f})`,
    liftComing: 'Elevator coming…',
    liftEnter: 'Enter the elevator',
    liftExit: 'Exit the elevator',
    close: 'Close (Esc/E)',
    tvmTitle: 'Ticket vending machine',
    tvmSub: 'Tan Cang Station (L1-05) · Choose a Line 1 destination',
    cash: 'Single · cash',
    cashless: 'Single · cashless',
    buy: 'Buy ticket',
    bought: (dest: string, price: string) => `Ticket to ${dest} issued · ${price}. Tap at the AFC gate.`,
    boughtPass: (name: string, price: string) => `${name} issued · ${price}. Have a good trip!`,
    pass1: '1-day pass',
    pass3: '3-day pass',
    passMonth: 'Monthly pass',
    passStudent: 'Student monthly',
    unlimited: 'unlimited rides',
    fareNote: 'Distance-based single fares (7,000–20,000 VND cash; cashless 1,000 VND less). Arrow keys/WASD to choose, Enter to buy, Esc/E to close.',
    infoTitle: 'Information counter · Tan Cang (L1-05)',
    infoSub: 'Metro Line 1 · Ben Thanh ⇄ Suoi Tien Terminal',
    ledTitle: 'Departure board',
    liftTitle: 'Elevator',
    liftSub: 'Choose your floor',
    toBenThanh: 'To Ben Thanh · Platform 2',
    toSuoiTien: 'To Suoi Tien Terminal · Platform 3',
    arriving: 'Arriving',
    minutes: (m: number) => `${m} min`,
    tomorrow: 'Tomorrow',
    clock: 'Station clock',
    infoLines: [
      'Platform 2 for Ben Thanh, Platform 3 for Suoi Tien Terminal. Platforms 1 and 4 are not in use (reserved for Metro Line 5).',
      '1F concourse: AFC gates, ticket machines, ticket office. Ground G: street exits and the skybridge over Dien Bien Phu.',
      'Exits 1–2: Vinhomes Central Park · Landmark 81. Exits 3–4: Saigon Bridge · bus station.',
      'Single fares 7,000–20,000 VND by distance (cashless 6,000–19,000 VND); 1-day 40,000, 3-day 90,000, monthly 300,000 VND.',
      'First train about 05:00, last about 22:00 (23:00 Fri/weekends).'
    ],
    nextTrains: 'Next trains from Tan Cang',
    floorHere: 'current floor',
    liftKeys: 'Tap a floor, or number keys / arrows + Enter. Esc/E to exit.',
    panelKeys: 'Esc/E to close'
  }
} as const

// Line 1 stations with approximate chainage (km from Ben Thanh; Tan Cang
// km 4.4). Cash single fare by distance tiers fitted to the published
// anchors (Ben Thanh->An Phu 7,000; Rach Chiec 9,000; Phuoc Long 10,000;
// Binh Thai 12,000; Thu Duc 14,000; High Tech Park 16,000; National
// University 18,000; Suoi Tien 20,000 VND); cashless is 1,000 VND less.
const STATIONS: { code: string; vi: string; en: string; km: number }[] = [
  { code: 'L1-01', vi: 'Bến Thành', en: 'Ben Thanh', km: 0 },
  { code: 'L1-02', vi: 'Nhà hát Thành phố', en: 'Opera House', km: 0.7 },
  { code: 'L1-03', vi: 'Ba Son', en: 'Ba Son', km: 1.7 },
  { code: 'L1-04', vi: 'Công viên Văn Thánh', en: 'Van Thanh Park', km: 3.2 },
  { code: 'L1-05', vi: 'Tân Cảng', en: 'Tan Cang', km: 4.4 },
  { code: 'L1-06', vi: 'Thảo Điền', en: 'Thao Dien', km: 5.7 },
  { code: 'L1-07', vi: 'An Phú', en: 'An Phu', km: 7.0 },
  { code: 'L1-08', vi: 'Rạch Chiếc', en: 'Rach Chiec', km: 8.2 },
  { code: 'L1-09', vi: 'Phước Long', en: 'Phuoc Long', km: 9.7 },
  { code: 'L1-10', vi: 'Bình Thái', en: 'Binh Thai', km: 11.0 },
  { code: 'L1-11', vi: 'Thủ Đức', en: 'Thu Duc', km: 12.2 },
  { code: 'L1-12', vi: 'Khu Công nghệ cao', en: 'High Tech Park', km: 13.9 },
  { code: 'L1-13', vi: 'Đại học Quốc gia', en: 'National University', km: 15.9 },
  { code: 'L1-14', vi: 'Bến xe Suối Tiên', en: 'Suoi Tien Terminal', km: 19.7 }
]
const HERE_KM = 4.4
function cashFare(km: number): number {
  const d = Math.abs(km - HERE_KM)
  if (d <= 7.5) return 7000
  if (d <= 8.5) return 9000
  if (d <= 10) return 10000
  if (d <= 11.5) return 12000
  if (d <= 13) return 14000
  if (d <= 14.5) return 16000
  if (d <= 16.5) return 18000
  return 20000
}
const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smooth = (t: number) => t * t * (3 - 2 * t)
const EYE = 1.58

export function createInteract(deps: InteractDeps): InteractHandle {
  const { scene, camera } = deps
  const lang = (): Lang =>
    deps.ui?.lang?.() ?? (document.documentElement.lang === 'en' ? 'en' : 'vi')
  const S = () => STR[lang()]
  const isFuture = deps.isFuture ?? (() => transit.age.value > 0.02)
  let warnedNoSetPose = false
  const setPose =
    deps.setPose ??
    ((x: number, z: number, yaw: number, pitch: number, floorY: number) => {
      const hook = (window as unknown as {
        __setPose?: (x: number, z: number, yaw: number, pitch: number, floorY: number) => void
      }).__setPose
      if (hook) hook(x, z, yaw, pitch, floorY)
      else if (!warnedNoSetPose) {
        warnedNoSetPose = true
        console.warn('[interact] no setPose available (deps.setPose / window.__setPose); elevator/sit sync degraded')
      }
    })

  // Position-only walker sync / nudge hooks from walk.ts (see there).
  // syncPose keeps the walker body at the elevator cabin while riding;
  // nudgePose adds escalator belt motion without eating visitor input.
  const syncPose = (x: number, z: number, floorY: number) => {
    const hook = (window as unknown as { __syncPose?: (x: number, z: number, floor: number) => void }).__syncPose
    if (hook) hook(x, z, floorY)
  }
  const nudgePose = (dx: number, dz: number): boolean => {
    const hook = (window as unknown as { __nudgePose?: (dx: number, dz: number) => void }).__nudgePose
    if (!hook) return false
    hook(dx, dz)
    return true
  }

  const promptEl = document.getElementById('interactPrompt') as HTMLButtonElement | null
  const promptText = document.getElementById('interactPromptText')
  const panelEl = document.getElementById('interactPanel')
  const backdropEl = document.getElementById('interactBackdrop')

  // --- Sound: tiny synth (audio.ts engine is private to walk.ts and has no
  // beep API; these mimic gate beep / elevator ding at low volume). Created
  // lazily on first user gesture so autoplay policies are satisfied.
  let actx: AudioContext | null = null
  let humOsc: OscillatorNode | null = null
  let humGain: GainNode | null = null
  function audio(): AudioContext | null {
    if (!actx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      actx = new AC()
    }
    if (actx.state === 'suspended') void actx.resume()
    return actx
  }
  function tone(freq: number, dur: number, vol = 0.08, type: OscillatorType = 'sine', delay = 0, slideTo?: number) {
    const ctx = audio()
    if (!ctx) return
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }
  function noiseBurst(dur: number, cutoff: number, vol = 0.04, delay = 0) {
    const ctx = audio()
    if (!ctx) return
    const t = ctx.currentTime + delay
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filt = ctx.createBiquadFilter()
    filt.type = 'lowpass'
    filt.frequency.value = cutoff
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filt).connect(g).connect(ctx.destination)
    src.start(t)
  }
  const sndTap = () => { tone(1568, 0.1, 0.1, 'square'); tone(2093, 0.14, 0.07, 'sine', 0.07) }
  const sndSelect = () => tone(990, 0.06, 0.05, 'sine')
  const sndBuy = () => { tone(1318, 0.1, 0.08); tone(1760, 0.16, 0.08, 'sine', 0.09) }
  const sndDing = () => { tone(880, 0.5, 0.09); tone(1318, 0.65, 0.07, 'sine', 0.16) }
  const sndDoor = () => noiseBurst(0.8, 420, 0.045)
  const sndSit = () => noiseBurst(0.18, 300, 0.05)
  function hum(on: boolean, freq = 58) {
    if (!on && !humOsc) return // never create an AudioContext without a gesture
    const ctx = audio()
    if (!ctx) return
    if (on && !humOsc) {
      humOsc = ctx.createOscillator()
      humOsc.type = 'sawtooth'
      humOsc.frequency.value = freq
      const filt = ctx.createBiquadFilter()
      filt.type = 'lowpass'
      filt.frequency.value = 220
      humGain = ctx.createGain()
      humGain.gain.setValueAtTime(0.0001, ctx.currentTime)
      humGain.gain.linearRampToValueAtTime(0.016, ctx.currentTime + 0.4)
      humOsc.connect(filt).connect(humGain).connect(ctx.destination)
      humOsc.start()
    } else if (!on && humOsc && humGain) {
      humGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12)
      const osc = humOsc
      window.setTimeout(() => { try { osc.stop() } catch { /* already stopped */ } }, 500)
      humOsc = null
      humGain = null
    }
  }

  // --- Dynamic overlay meshes (instanced where possible) -------------------
  const root = new T.Group()
  root.name = 'interactables'
  scene.add(root)
  const dummy = new T.Object3D()
  function instanced(geo: T.BufferGeometry, mat: T.Material, count: number) {
    const mesh = new T.InstancedMesh(geo, mat, count)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(mesh)
    return mesh
  }
  function setInst(mesh: T.InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0) {
    dummy.position.set(x, y, z)
    dummy.rotation.set(rx, ry, 0)
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    mesh.instanceMatrix.needsUpdate = true
  }

  const steelMat = new T.MeshStandardMaterial({ color: 0xcdd3d8, roughness: 0.34, metalness: 0.72 })

  // AFC flap wings: 10 lanes x 2 wings, red acrylic like the static
  // retracted flaps in station.ts. Closed = across the lane; open = slid
  // and squashed into the cabinet slots.
  const lanes = INTERACT_ANCHORS.afcLanes.map(a => ({
    ...a,
    open01: 0,
    target: 0,
    timer: 0,
    flash: 0,
    flashSide: 1,
    flashCabX: a.x,
    obstacle: { x: a.x, z: a.z, w: 0.46, d: 0.3, minY: a.floorY, maxY: a.floorY + 1.6 } as LevelObstacle
  }))
  for (const lane of lanes) levelObstacles.push(lane.obstacle)
  const wingMesh = instanced(
    new T.BoxGeometry(0.46, 0.62, 0.035),
    new T.MeshStandardMaterial({
      color: 0xdc2626, roughness: 0.32, metalness: 0.18,
      transparent: true, opacity: 0.88, emissive: 0x7f1d1d, emissiveIntensity: 0.35
    }),
    lanes.length * 2
  )
  const flashMesh = instanced(
    new T.CircleGeometry(0.1, 20),
    new T.MeshStandardMaterial({
      color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.4,
      transparent: true, opacity: 0.9, depthWrite: false
    }),
    lanes.length * 2
  )
  function drawLane(i: number) {
    const lane = lanes[i]
    const o = smooth(clamp(lane.open01, 0, 1))
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1
      const cx = lane.x + side * (0.24 + 0.225 * o)
      setInst(wingMesh, i * 2 + s, cx, lane.floorY + 0.56, lane.z, 1 - 0.88 * o, 1, 1)
      const f = clamp(lane.flash, 0, 1)
      const endSign = s === 0 ? -1 : 1
      const show = f > 0 && endSign === lane.flashSide ? f : 0.0001
      setInst(flashMesh, i * 2 + s, lane.flashCabX, lane.floorY + 1.078, lane.z + endSign * 0.52, show, show, show, 0, -Math.PI / 2)
    }
  }
  lanes.forEach((_, i) => drawLane(i))

  // TVM screen glow (pulses while that machine's panel is open).
  const tvms = INTERACT_ANCHORS.tvms
  const tvmGlow = instanced(
    new T.PlaneGeometry(0.52, 0.4),
    new T.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6,
      transparent: true, opacity: 0.32, depthWrite: false
    }),
    tvms.length
  )
  function drawTvmGlow(active: number, pulse: number) {
    tvms.forEach((t, i) => {
      const s = i === active ? 0.9 + 0.18 * pulse : 0.0001
      // Offset slightly toward the visitor so it sits over the screen face.
      const nz = t.z < 0 ? 0.02 : -0.02
      setInst(tvmGlow, i, t.x, t.y, t.z + nz, s, s, s, t.faceYaw - Math.PI, -0.16)
    })
  }
  drawTvmGlow(-1, 0)

  // --- Elevators -----------------------------------------------------------
  // deck.ts builds static glass shafts with a parked cabin shell at the top
  // landing and closed landing-door panels. The dynamic cabin below nests
  // just inside that shell at the top floor (slightly smaller, so no
  // z-fighting) and travels the shaft; overlay landing doors + a dark
  // doorway mask sit in front of the static panels so opening reads true.
  interface ElevState {
    anchor: ElevatorAnchor
    cabinY: number
    floorIdx: number // floor the cabin is at / heading to
    door01: number
    doorTarget: number
    mode: 'idle' | 'travel' | 'opening' | 'open' | 'closing'
    openTimer: number
    group: T.Group
  }
  const elevators: ElevState[] = INTERACT_ANCHORS.elevators.map(anchor => {
    const top = anchor.floors[anchor.floors.length - 1]
    const parts: T.BufferGeometry[] = []
    const part = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new T.BoxGeometry(w, h, d)
      g.translate(x, y, z)
      parts.push(g)
    }
    part(1.78, 0.07, 1.78, 0, 0.045, 0.1) // cabin floor (deck shell floor at +0.08)
    part(1.78, 0.07, 1.78, 0, 2.24, 0.1) // roof
    for (const sx of [-0.85, 0.85]) for (const sz of [-0.75, 0.95]) part(0.06, 2.24, 0.06, sx, 1.14, sz)
    part(1.78, 0.24, 0.08, 0, 2.3, -0.76) // front header over cabin doors
    part(0.05, 0.05, 1.6, -0.82, 0.9, 0.1) // handrails
    part(0.05, 0.05, 1.6, 0.82, 0.9, 0.1)
    part(1.6, 0.05, 0.05, 0, 0.9, 0.92)
    const merged = mergeGeometries(parts, false)
    const group = new T.Group()
    group.position.set(anchor.x, top.y, anchor.z)
    if (merged) {
      const cabin = new T.Mesh(merged, steelMat)
      cabin.castShadow = true
      cabin.receiveShadow = true
      group.add(cabin)
    }
    root.add(group)
    return {
      anchor,
      cabinY: top.y,
      floorIdx: anchor.floors.length - 1,
      door01: 0,
      doorTarget: 0,
      mode: 'idle' as const,
      openTimer: 0,
      group
    }
  })
  // Door panels: per elevator [cabin L, cabin R, landing(floor0) L/R, landing(floor1) L/R]
  const doorMesh = instanced(new T.BoxGeometry(1, 1, 1), steelMat, elevators.length * 6)
  const maskMesh = instanced(
    new T.PlaneGeometry(1.36, 2.2),
    new T.MeshBasicMaterial({ color: 0x06090c, side: T.FrontSide }),
    elevators.length * 2
  )
  // Cabin ceiling glow + landing call-button glow share one instanced mesh:
  // per elevator [ceiling, call(floor0), call(floor1)].
  const glowMesh = instanced(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 2.0 }),
    elevators.length * 3
  )
  function drawElevator(ei: number, pulse: number) {
    const e = elevators[ei]
    const { x, z } = e.anchor
    const o = smooth(clamp(e.door01, 0, 1))
    e.group.position.y = e.cabinY
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1
      // Cabin doors (travel with the cabin, inside the shaft front face)
      setInst(doorMesh, ei * 6 + s, x + side * (0.33 + 0.58 * o), e.cabinY + 1.1, z - 0.8, 0.66, 2.14, 0.04)
    }
    e.anchor.floors.forEach((floor, fi) => {
      const atThisFloor = Math.abs(e.cabinY - floor.y) < 0.02
      const lo = atThisFloor ? o : 0
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1
        setInst(doorMesh, ei * 6 + 2 + fi * 2 + s, x + side * (0.34 + 0.6 * lo), floor.y + 1.12, z - 1.33, 0.68, 2.2, 0.04)
      }
      // Dark doorway mask behind the overlay doors, in front of deck panels
      const ms = lo > 0.02 ? 0.25 + 0.75 * lo : 0.0001
      setInst(maskMesh, ei * 2 + fi, x, floor.y + 1.12, z - 1.305, ms, 1, 1, Math.PI)
      // Call button glow: pulses while the cabin is coming to this floor
      const called = e.mode === 'travel' && e.floorIdx === fi
      const cs = called ? 0.75 + 0.45 * pulse : 1
      setInst(glowMesh, ei * 3 + 1 + fi, x + 0.88, floor.y + 1.14, z - 1.325, 0.07 * cs, 0.07 * cs, 0.02)
    })
    setInst(glowMesh, ei * 3, x, e.cabinY + 2.19, z + 0.1, 1.44, 0.025, 1.44)
  }
  elevators.forEach((_, i) => drawElevator(i, 0))
  if (deps.probes) lightMaterials(root, deps.probes, true)

  // --- Player session state -------------------------------------------------
  type Session =
    | { kind: 'none' }
    | { kind: 'sitting'; bench: (typeof INTERACT_ANCHORS.benches)[number]; seatZ: number; baseX: number; baseZ: number; baseSet: boolean; settled: boolean }
    | {
        kind: 'lift'
        elev: number
        phase: 'waiting' | 'canEnter' | 'entering' | 'inside' | 'riding' | 'exiting'
        fromFloor: number
        toFloor: number
        offX: number
        offZ: number
        exitTimer: number
      }
  let session: Session = { kind: 'none' }
  let glide: { t: number; dur: number; from: T.Vector3; to: T.Vector3; onDone?: () => void } | null = null
  // Where the visitor stood when a panel opened; walking away from a
  // TVM/info/LED panel (mobile stick is not swallowed by the modal)
  // closes it instead of leaving it floating over the concourse.
  let panelAnchor: T.Vector3 | null = null
  let elapsed = 0
  let futureLatch = false

  function startGlide(to: T.Vector3, dur: number, onDone?: () => void) {
    glide = { t: 0, dur, from: camera.position.clone(), to: to.clone(), onDone }
  }
  const camYaw = () => camera.rotation.y
  const camPitch = () => camera.rotation.x
  const floorEst = () => camera.position.y - EYE

  // Seat pan top is ~0.45m over the floor (station.ts bench shell
  // profile); sitting eye ~0.75m over the pan.
  const SIT_EYE = 1.2
  // Dynamic cabin floor top sits 0.08m over the landing level (cabin
  // floor slab in the elevator build above); feet/eye ride on that.
  const CABIN_FLOOR = 0.08

  function standUp(instant = false) {
    if (session.kind !== 'sitting') return
    const { bench, seatZ } = session
    session = { kind: 'none' }
    // Clear of the bench collider (half-width 0.29 + body radius 0.36),
    // so standing up does not end with a push-out pop.
    const standX = bench.x + bench.facing * 0.78
    const finish = () => setPose(standX, seatZ, camYaw(), camPitch(), bench.floorY)
    if (instant) {
      finish()
      return
    }
    sndSit()
    startGlide(new T.Vector3(standX, bench.floorY + EYE, seatZ), 0.42, finish)
  }

  function sit(bench: (typeof INTERACT_ANCHORS.benches)[number], seatZ: number) {
    const seatX = bench.x - bench.facing * 0.04
    const facingYaw = bench.facing > 0 ? -Math.PI / 2 : Math.PI / 2
    session = { kind: 'sitting', bench, seatZ, baseX: seatX, baseZ: seatZ, baseSet: false, settled: false }
    setPose(seatX, seatZ, facingYaw, -0.02, bench.floorY)
    sndSit()
    startGlide(new T.Vector3(seatX, bench.floorY + SIT_EYE, seatZ), 0.5, () => {
      if (session.kind === 'sitting') session.settled = true
    })
  }

  function exitLift(instant = false) {
    if (session.kind !== 'lift') return
    const e = elevators[session.elev]
    // Still outside (waiting / doors open): just cancel, don't move anyone.
    if (session.phase === 'waiting' || session.phase === 'canEnter') {
      session = { kind: 'none' }
      closePanel()
      e.doorTarget = 0
      if (e.mode === 'open' || e.mode === 'opening') e.mode = 'closing'
      return
    }
    const destFloor = session.phase === 'inside' || session.phase === 'entering' ? session.fromFloor : session.toFloor
    const y = e.anchor.floors[destFloor].y
    const to = new T.Vector3(e.anchor.x, y + EYE, e.anchor.z - 2.1)
    session = { kind: 'none' }
    closePanel()
    const finish = () => {
      setPose(to.x, to.z, camYaw(), camPitch(), y)
      e.doorTarget = 0
      if (e.mode === 'open') e.mode = 'closing'
    }
    if (instant) {
      camera.position.copy(to)
      finish()
    } else {
      session = { kind: 'lift', elev: elevators.indexOf(e), phase: 'exiting', fromFloor: destFloor, toFloor: destFloor, offX: 0, offZ: 0, exitTimer: 0 }
      startGlide(to, 0.75, () => {
        session = { kind: 'none' }
        finish()
      })
    }
  }

  // --- Panels (DOM) ----------------------------------------------------------
  type Panel =
    | { kind: 'tvm'; tvm: number; sel: number; msg: string }
    | { kind: 'info' }
    | { kind: 'led' }
    | { kind: 'lift'; elev: number; sel: number }
  let panel: Panel | null = null
  let panelRefresh = 0
  let relockOnClose = false

  function esc(s: string) {
    return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  }
  function departureRows(dir: Direction, count: number): string {
    const s = S()
    const now = sceneNow()
    return nextDepartures(dir, now, count, sceneDayTypeAt)
      .map(dep => {
        const mins = Math.ceil(dep.minutesUntil)
        const when =
          dep.dayOffset > 0
            ? `${s.tomorrow} ${formatMinuteOfDay(dep.minuteOfDay)}`
            : mins <= 1
              ? `${s.arriving} · ${formatMinuteOfDay(dep.minuteOfDay)}`
              : `${s.minutes(mins)} (${formatMinuteOfDay(dep.minuteOfDay)})`
        return `<div class="row"><span>${dir === 'benThanh' ? esc(s.toBenThanh) : esc(s.toSuoiTien)}</span><span class="when">${esc(when)}</span></div>`
      })
      .join('')
  }
  function ledHtml(count: number): string {
    const s = S()
    return `<div class="ip-led">
      <h3>${esc(s.toSuoiTien)}</h3>${departureRows('suoiTien', count)}
      <h3>${esc(s.toBenThanh)}</h3>${departureRows('benThanh', count)}
      <div class="row"><span>${esc(s.clock)}</span><span class="when">${formatMinuteOfDay(sceneNow())}</span></div>
    </div>`
  }

  function renderPanel() {
    if (!panelEl || !panel) return
    const s = S()
    const l = lang()
    let title = ''
    let sub = ''
    let body = ''
    let foot: string = s.panelKeys
    if (panel.kind === 'tvm') {
      title = s.tvmTitle
      sub = s.tvmSub
      const dests = STATIONS.filter(st => st.km !== HERE_KM)
      const selIdx = panel.sel
      const sel = dests[selIdx]
      const cash = cashFare(sel.km)
      body = `<div class="ip-grid">${dests
        .map(
          (st, i) =>
            `<button type="button" class="ip-btn${i === selIdx ? ' sel' : ''}" data-act="dest" data-i="${i}">${st.code} ${esc(l === 'vi' ? st.vi : st.en)}<small>${vnd(cashFare(st.km))} · ${Math.abs(st.km - HERE_KM).toFixed(1)} km</small></button>`
        )
        .join('')}</div>
      <div class="ip-fare">
        <div class="cell"><span>${esc(s.cash)}</span><b>${vnd(cash)}</b></div>
        <div class="cell"><span>${esc(s.cashless)}</span><b>${vnd(cash - 1000)}</b></div>
      </div>
      <div class="ip-passes">
        <button type="button" class="ip-btn" data-act="pass" data-name="${esc(s.pass1)}" data-price="40000">${esc(s.pass1)}<small>${vnd(40000)} · ${esc(s.unlimited)}</small></button>
        <button type="button" class="ip-btn" data-act="pass" data-name="${esc(s.pass3)}" data-price="90000">${esc(s.pass3)}<small>${vnd(90000)} · ${esc(s.unlimited)}</small></button>
        <button type="button" class="ip-btn" data-act="pass" data-name="${esc(s.passMonth)}" data-price="300000">${esc(s.passMonth)}<small>${vnd(300000)} · 30 ${l === 'vi' ? 'ngày' : 'days'}</small></button>
        <button type="button" class="ip-btn" data-act="pass" data-name="${esc(s.passStudent)}" data-price="150000">${esc(s.passStudent)}<small>${vnd(150000)} · 30 ${l === 'vi' ? 'ngày' : 'days'}</small></button>
      </div>
      <button type="button" class="ip-buy" data-act="buy">${esc(s.buy)} · ${esc(l === 'vi' ? sel.vi : sel.en)} · ${vnd(cash)}</button>
      ${panel.msg ? `<div class="ip-msg">${esc(panel.msg)}</div>` : ''}`
      foot = s.fareNote
    } else if (panel.kind === 'info') {
      title = s.infoTitle
      sub = s.infoSub
      body = `<ul class="ip-info">${s.infoLines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>
      <p><b>${esc(s.nextTrains)}</b></p>${ledHtml(2)}`
    } else if (panel.kind === 'led') {
      title = s.ledTitle
      sub = `Ga Tân Cảng (L1-05) · ${s.clock} ${formatMinuteOfDay(sceneNow())}`
      body = ledHtml(3)
    } else {
      const e = elevators[panel.elev]
      const selIdx = panel.sel
      title = `${s.liftTitle} ${e.anchor.id}`
      sub = s.liftSub
      body = `<div class="ip-floors">${e.anchor.floors
        .map((floor, i) => {
          const here = session.kind === 'lift' && session.fromFloor === i && session.phase === 'inside'
          return `<button type="button" class="ip-btn${i === selIdx ? ' sel' : ''}" data-act="floor" data-i="${i}" ${here ? 'disabled' : ''}>${floor.label}${here ? `<small>${esc(s.floorHere)}</small>` : ''}</button>`
        })
        .join('')}</div>`
      foot = s.liftKeys
    }
    panelEl.innerHTML = `<div class="ip-head"><h2>${esc(title)}<span class="sub">${esc(sub)}</span></h2>
      <button type="button" class="ip-close" data-act="close" aria-label="${esc(s.close)}">✕</button></div>
      <div class="ip-body">${body}</div><div class="ip-foot">${esc(foot)}</div>`
  }

  function openPanel(p: Panel) {
    panel = p
    panelAnchor = camera.position.clone()
    panelRefresh = 0
    renderPanel()
    panelEl?.classList.add('show')
    panelEl?.setAttribute('aria-hidden', 'false')
    backdropEl?.classList.add('show')
    // Free the mouse for panel buttons; re-lock on close if it was locked.
    if (document.pointerLockElement) {
      relockOnClose = true
      document.exitPointerLock()
    }
  }
  function closePanel() {
    if (!panel) return
    panel = null
    panelAnchor = null
    panelEl?.classList.remove('show')
    panelEl?.setAttribute('aria-hidden', 'true')
    backdropEl?.classList.remove('show')
    drawTvmGlow(-1, 0)
    if (relockOnClose) {
      relockOnClose = false
      const canvas = document.querySelector('canvas')
      try {
        void canvas?.requestPointerLock?.()?.catch(() => {})
      } catch {
        /* user can click the canvas to re-lock */
      }
    }
  }

  function chooseFloor(i: number) {
    if (session.kind !== 'lift' || session.phase !== 'inside') return
    const e = elevators[session.elev]
    if (i === session.fromFloor) return
    session.toFloor = i
    session.phase = 'riding'
    closePanel()
    e.floorIdx = i
    e.doorTarget = 0
    e.mode = 'closing'
    sndDoor()
  }

  function onPanelClick(ev: Event) {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]')
    if (!btn || !panel) return
    const act = btn.dataset.act
    const s = S()
    const l = lang()
    if (act === 'close') {
      if (panel.kind === 'lift') exitLift()
      else closePanel()
    } else if (act === 'dest' && panel.kind === 'tvm') {
      panel.sel = Number(btn.dataset.i)
      panel.msg = ''
      sndSelect()
      renderPanel()
    } else if (act === 'buy' && panel.kind === 'tvm') {
      const dests = STATIONS.filter(st => st.km !== HERE_KM)
      const sel = dests[panel.sel]
      panel.msg = s.bought(l === 'vi' ? sel.vi : sel.en, vnd(cashFare(sel.km)))
      sndBuy()
      renderPanel()
    } else if (act === 'pass' && panel.kind === 'tvm') {
      panel.msg = s.boughtPass(btn.dataset.name ?? '', vnd(Number(btn.dataset.price ?? 0)))
      sndBuy()
      renderPanel()
    } else if (act === 'floor' && panel.kind === 'lift') {
      chooseFloor(Number(btn.dataset.i))
    }
  }
  panelEl?.addEventListener('click', onPanelClick)
  backdropEl?.addEventListener('click', () => {
    if (panel?.kind === 'lift') exitLift()
    else closePanel()
  })

  // --- Prompt targeting ------------------------------------------------------
  interface Target {
    label: string
    score: number
    act: () => void
  }
  let currentTarget: Target | null = null
  let promptLabel = ''

  function lookDot(tx: number, ty: number, tz: number): { dist: number; dot: number } {
    const p = camera.position
    const dx = tx - p.x
    const dy = ty - p.y
    const dz = tz - p.z
    const dist = Math.hypot(dx, dy, dz)
    if (dist < 0.001) return { dist, dot: 1 }
    const dir = new T.Vector3()
    camera.getWorldDirection(dir)
    return { dist, dot: (dx * dir.x + dy * dir.y + dz * dir.z) / dist }
  }

  function computeTarget(): Target | null {
    const s = S()
    const p = camera.position
    const fy = floorEst()
    // Session actions take priority over world objects.
    if (session.kind === 'sitting' && session.settled) {
      return { label: s.stand, score: -10, act: () => standUp() }
    }
    if (session.kind === 'lift') {
      const e = elevators[session.elev]
      if (session.phase === 'waiting') return { label: s.liftComing, score: -10, act: () => {} }
      if (session.phase === 'canEnter') {
        // No prompt (and no entry glide) from across the concourse.
        return atLiftDoor(session.elev, session.fromFloor)
          ? { label: s.liftEnter, score: -10, act: () => enterLift() }
          : null
      }
      if (session.phase === 'riding' && e.mode === 'open') return { label: s.liftExit, score: -10, act: () => exitLift() }
      return null
    }
    if (panel || glide) return null

    const candidates: Target[] = []
    const consider = (label: string, tx: number, ty: number, tz: number, maxDist: number, minDot: number, act: () => void) => {
      const { dist, dot } = lookDot(tx, ty, tz)
      if (dist <= maxDist && dot >= minDot) candidates.push({ label, score: dist - dot * 1.2, act })
    }

    if (Math.abs(fy + 5.4) < 1.35) {
      lanes.forEach((lane, i) => {
        if (lane.target === 1) return
        consider(s.afc, lane.x, lane.floorY + 0.95, lane.z, 2.1, 0.22, () => tapGate(i))
      })
      tvms.forEach((t, i) => {
        consider(s.tvm, t.x, t.y, t.z, 2.4, 0.42, () => {
          sndSelect()
          openPanel({ kind: 'tvm', tvm: i, sel: 0, msg: '' })
        })
      })
      const info = INTERACT_ANCHORS.infoCounter
      consider(s.info, info.x, info.floorY + 1.2, info.z, 3.6, 0.3, () => {
        sndSelect()
        openPanel({ kind: 'info' })
      })
    }
    if (Math.abs(fy) < 1.35) {
      for (const board of INTERACT_ANCHORS.pidBoards) {
        consider(s.led, board.x, board.y, board.z, 5.2, 0.42, () => {
          sndSelect()
          openPanel({ kind: 'led' })
        })
      }
    }
    for (const bench of INTERACT_ANCHORS.benches) {
      if (Math.abs(fy - bench.floorY) > 1.35) continue
      // Only from the seat-front side: sitting down from behind would
      // glide the visitor through the backrest.
      if ((p.x - bench.x) * bench.facing < 0.25) continue
      const dx = bench.x - p.x
      const dz = bench.z - p.z
      if (dx * dx + dz * dz > 3.2 * 3.2) continue
      // Nearest of the four seat shells on this bench.
      let seatZ = bench.z
      let best = Infinity
      for (const off of [-0.72, -0.24, 0.24, 0.72]) {
        const d = Math.abs(p.z - (bench.z + off))
        if (d < best) {
          best = d
          seatZ = bench.z + off
        }
      }
      consider(s.bench, bench.x, bench.floorY + 0.55, seatZ, 2.0, 0.35, () => sit(bench, seatZ))
    }
    elevators.forEach((e, ei) => {
      e.anchor.floors.forEach((floor, fi) => {
        if (Math.abs(fy - floor.y) > 1.35) return
        consider(s.liftCall(floor.label), e.anchor.x, floor.y + 1.3, e.anchor.z - 1.26, 3.1, 0.28, () =>
          callLift(ei, fi)
        )
      })
    })

    candidates.sort((a, b) => a.score - b.score)
    return candidates[0] ?? null
  }

  function tapGate(i: number) {
    const lane = lanes[i]
    if (lane.target === 1) return
    lane.target = 1
    lane.timer = 4.5
    lane.flash = 1
    lane.flashSide = camera.position.z >= lane.z ? 1 : -1
    lane.flashCabX = lane.x + (camera.position.x < lane.x ? -0.6 : 0.6)
    sndTap()
  }

  function callLift(ei: number, floorIdx: number) {
    const e = elevators[ei]
    session = { kind: 'lift', elev: ei, phase: 'waiting', fromFloor: floorIdx, toFloor: floorIdx, offX: 0, offZ: 0, exitTimer: 0 }
    sndSelect()
    if (Math.abs(e.cabinY - e.anchor.floors[floorIdx].y) < 0.02 && e.mode !== 'travel') {
      e.floorIdx = floorIdx
      e.doorTarget = 1
      e.mode = 'opening'
      sndDoor()
    } else {
      e.floorIdx = floorIdx
      e.doorTarget = 0
      e.mode = e.door01 > 0.02 ? 'closing' : 'travel'
    }
  }

  // Visitor is in front of the landing doors, close enough to step in
  // without the entry glide crossing shaft glass or door panels.
  function atLiftDoor(ei: number, floorIdx: number): boolean {
    const e = elevators[ei]
    const p = camera.position
    return (
      Math.abs(floorEst() - e.anchor.floors[floorIdx].y) < 1.35 &&
      Math.abs(p.x - e.anchor.x) < 1.4 &&
      p.z < e.anchor.z - 0.8 &&
      p.z > e.anchor.z - 3.4
    )
  }

  function enterLift() {
    if (session.kind !== 'lift' || session.phase !== 'canEnter') return
    const e = elevators[session.elev]
    // Cabin must be at this floor with doors fully open, and the visitor
    // in front of them; otherwise the glide would clip through the
    // shaft/doors from wherever they wandered off to.
    if (e.mode !== 'open' || e.door01 < 0.98) return
    if (Math.abs(e.cabinY - e.anchor.floors[session.fromFloor].y) > 0.02) return
    if (!atLiftDoor(session.elev, session.fromFloor)) return
    session.phase = 'entering'
    const floorY = e.anchor.floors[session.fromFloor].y
    // Two legs: align in front of the doorway first, then step straight
    // through the opening into the cabin centre.
    const staging = new T.Vector3(e.anchor.x, floorY + EYE, e.anchor.z - 2.0)
    const to = new T.Vector3(e.anchor.x, e.cabinY + CABIN_FLOOR + EYE, e.anchor.z + 0.1)
    const leg1 = clamp(camera.position.distanceTo(staging) / 1.6, 0.25, 0.9)
    startGlide(staging, leg1, () => {
      if (session.kind !== 'lift' || session.phase !== 'entering') return
      startGlide(to, 0.8, () => {
        if (session.kind !== 'lift' || session.phase !== 'entering') return
        session.phase = 'inside'
        session.offX = 0
        session.offZ = 0
        syncPose(e.anchor.x, e.anchor.z + 0.1, e.cabinY + CABIN_FLOOR)
        const other = session.fromFloor === 0 ? e.anchor.floors.length - 1 : 0
        openPanel({ kind: 'lift', elev: session.elev, sel: other })
      })
    })
  }

  function press() {
    if (isFuture()) return
    audio()
    if (panel) {
      if (panel.kind === 'lift') exitLift()
      else closePanel()
      return
    }
    currentTarget?.act()
  }
  promptEl?.addEventListener('click', press)

  // --- Keyboard ---------------------------------------------------------------
  const MOVE_KEYS = /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/
  function onKeyDown(ev: KeyboardEvent) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return
    const ready = document.body.classList.contains('ready')
    if (panel) {
      // Modal: swallow movement/teleport/time keys so walk.ts stays put.
      if (ev.code === 'Escape' || ev.code === 'KeyE') {
        ev.preventDefault()
        ev.stopPropagation()
        if (panel.kind === 'lift') exitLift()
        else closePanel()
        return
      }
      if (MOVE_KEYS.test(ev.code) || ev.code === 'Enter' || ev.code === 'Space' || /^Digit[1-9]$/.test(ev.code)) {
        ev.preventDefault()
        ev.stopPropagation()
        if (!ev.repeat) panelKey(ev.code)
        return
      }
      if (/^(Key[CTMRHLFP]|Digit0)$/.test(ev.code)) ev.stopPropagation()
      return
    }
    if (!ready || isFuture()) return
    if (ev.code === 'KeyE' && !ev.repeat) {
      press()
      return
    }
    if (session.kind === 'sitting' && MOVE_KEYS.test(ev.code)) {
      standUp()
      return
    }
    // While seated or in a lift session, block teleport/time shortcuts that
    // would desync the walker from the camera override.
    if (session.kind !== 'none' && /^(Digit[1-8]|KeyL)$/.test(ev.code)) {
      ev.stopPropagation()
    }
  }
  function panelKey(code: string) {
    if (!panel) return
    const up = code === 'ArrowUp' || code === 'KeyW'
    const down = code === 'ArrowDown' || code === 'KeyS'
    const left = code === 'ArrowLeft' || code === 'KeyA'
    const right = code === 'ArrowRight' || code === 'KeyD'
    if (panel.kind === 'tvm') {
      const count = STATIONS.length - 1
      if (right) panel.sel = Math.min(count - 1, panel.sel + 1)
      else if (left) panel.sel = Math.max(0, panel.sel - 1)
      else if (down) panel.sel = Math.min(count - 1, panel.sel + 3)
      else if (up) panel.sel = Math.max(0, panel.sel - 3)
      else if (code === 'Enter' || code === 'Space') {
        const dests = STATIONS.filter(st => st.km !== HERE_KM)
        const sel = dests[panel.sel]
        panel.msg = S().bought(lang() === 'vi' ? sel.vi : sel.en, vnd(cashFare(sel.km)))
        sndBuy()
        renderPanel()
        return
      } else return
      panel.msg = ''
      sndSelect()
      renderPanel()
    } else if (panel.kind === 'lift') {
      const e = elevators[panel.elev]
      if (/^Digit[1-9]$/.test(code)) {
        const i = Number(code.slice(5)) - 1
        if (i < e.anchor.floors.length) chooseFloor(i)
      } else if (up || right) {
        panel.sel = Math.min(e.anchor.floors.length - 1, panel.sel + 1)
        sndSelect()
        renderPanel()
      } else if (down || left) {
        panel.sel = Math.max(0, panel.sel - 1)
        sndSelect()
        renderPanel()
      } else if (code === 'Enter' || code === 'Space') {
        chooseFloor(panel.sel)
      }
    }
  }
  window.addEventListener('keydown', onKeyDown, true)

  // walk.ts relocates the visitor body outside normal walking (teleport
  // keys/HUD buttons, overview, restart). Drop any session that owns the
  // camera so it cannot override the new spot or yank the visitor back.
  // For overview, settle into a standing pose first: that pose is the
  // overview return spot. For teleport the walker has already moved, so
  // only clear state (and close lift doors behind us).
  function onRelocate(ev: Event) {
    const kind = (ev as CustomEvent<{ kind?: string }>).detail?.kind
    if (kind === 'overview') {
      if (session.kind === 'sitting') standUp(true)
      if (session.kind === 'lift') exitLift(true)
    } else {
      if (session.kind === 'lift') {
        const e = elevators[session.elev]
        e.doorTarget = 0
        if (e.mode === 'open' || e.mode === 'opening') e.mode = 'closing'
      }
      session = { kind: 'none' }
    }
    glide = null
    closePanel()
    hum(false)
  }
  window.addEventListener('visitor-relocate', onRelocate)

  // --- Per-frame update ---------------------------------------------------------
  function teardownForFuture() {
    if (session.kind === 'sitting') standUp(true)
    if (session.kind === 'lift') exitLift(true)
    closePanel()
    glide = null
    hum(false)
    for (const lane of lanes) {
      lane.target = 0
      lane.obstacle.minY = 1e6
      lane.obstacle.maxY = 1e6 + 1
    }
    for (const e of elevators) {
      e.doorTarget = 0
      if (e.mode === 'open' || e.mode === 'opening') e.mode = 'closing'
    }
    currentTarget = null
    promptLabel = ''
    promptEl?.classList.remove('show')
  }

  function update(dtRaw: number) {
    // Same physics dt clamp as walk.ts: a hitch must not slam doors,
    // teleport the cabin or carry the visitor through a landing.
    const dt = clamp(dtRaw, 0, 0.1)
    elapsed += dt
    const future = isFuture()
    if (future && !futureLatch) teardownForFuture()
    if (!future && futureLatch) {
      for (const lane of lanes) {
        lane.obstacle.minY = lane.floorY
        lane.obstacle.maxY = lane.floorY + 1.6
      }
    }
    futureLatch = future
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6)

    // AFC lanes
    lanes.forEach((lane, i) => {
      if (lane.target === 1 && !future) {
        lane.timer -= dt
        const p = camera.position
        const passed = Math.abs(p.z - lane.z) > 1.5 && Math.abs(p.x - lane.x) < 1.6
        const inside = Math.abs(p.z - lane.z) < 1.1 && Math.abs(p.x - lane.x) < 0.9 && Math.abs(floorEst() - lane.floorY) < 1.35
        if ((lane.timer <= 0 && !inside) || (passed && lane.timer < 3.6)) {
          lane.target = 0
          sndDoor()
        }
      }
      const speed = lane.target === 1 ? 2.6 : 1.8
      lane.open01 = clamp(lane.open01 + (lane.target === 1 ? speed : -speed) * dt, 0, 1)
      lane.flash = Math.max(0, lane.flash - dt * 1.4)
      // The flap obstacle lifts only once the wings have retracted far
      // enough for a body (clear ~0.82m at open01 0.85); at the old 0.55
      // the clear gap was ~0.51m and the visitor clipped through the
      // wings. Closing re-blocks at the same point, and the obstacle
      // push-out ejects a visitor caught in the lane decisively to the
      // side they came from instead of clamping them in the gate. The
      // timer above also refuses to start closing while they are inside.
      const blocked = lane.open01 < 0.85 && !future
      lane.obstacle.minY = blocked ? lane.floorY : 1e6
      lane.obstacle.maxY = blocked ? lane.floorY + 1.6 : 1e6 + 1
      drawLane(i)
    })

    // Walking away while waiting for / able to enter a lift cancels the
    // session (the cabin still arrives, opens and closes on its timer);
    // otherwise the session suppresses every other prompt indefinitely
    // and the entry prompt follows the visitor around the station.
    if (session.kind === 'lift' && (session.phase === 'waiting' || session.phase === 'canEnter') && !future) {
      const e = elevators[session.elev]
      const p = camera.position
      const far =
        Math.hypot(p.x - e.anchor.x, p.z - (e.anchor.z - 1.3)) > 6 ||
        Math.abs(floorEst() - e.anchor.floors[session.fromFloor].y) > 1.35
      if (far) session = { kind: 'none' }
    }

    // Elevators
    elevators.forEach((e, ei) => {
      const destY = e.anchor.floors[e.floorIdx].y
      if (e.mode === 'travel') {
        const dy = destY - e.cabinY
        const step = clamp(dy, -1.15 * dt, 1.15 * dt)
        e.cabinY += step
        if (Math.abs(destY - e.cabinY) < 0.005) {
          e.cabinY = destY
          e.mode = 'opening'
          e.doorTarget = 1
          sndDing()
          sndDoor()
        }
      } else if (e.mode === 'opening') {
        if (e.door01 >= 0.98) {
          e.mode = 'open'
          e.openTimer = 7
          if (session.kind === 'lift' && session.elev === ei && session.phase === 'waiting') {
            session.phase = 'canEnter'
          }
        }
      } else if (e.mode === 'open') {
        const occupied =
          session.kind === 'lift' &&
          session.elev === ei &&
          (session.phase === 'entering' || session.phase === 'inside' || session.phase === 'riding' || session.phase === 'exiting')
        if (!occupied) {
          e.openTimer -= dt
          if (e.openTimer <= 0) {
            e.mode = 'closing'
            e.doorTarget = 0
            sndDoor()
            if (session.kind === 'lift' && session.elev === ei && session.phase === 'canEnter') {
              session = { kind: 'none' }
            }
          }
        }
      } else if (e.mode === 'closing') {
        if (e.door01 <= 0.02) {
          if (session.kind === 'lift' && session.elev === ei && session.phase === 'riding') {
            e.mode = 'travel'
            hum(true, 49)
          } else if (Math.abs(e.cabinY - destY) > 0.02) {
            e.mode = 'travel'
          } else {
            e.mode = 'idle'
          }
        }
      }
      // Riding: cabin travel ends with ding + doors; then auto-exit.
      if (
        session.kind === 'lift' &&
        session.elev === ei &&
        session.phase === 'riding' &&
        e.mode === 'open'
      ) {
        hum(false)
        session.exitTimer += dt
        if (session.exitTimer > 1.1) exitLift()
      }
      const doorSpeed = 1.15
      e.door01 = clamp(e.door01 + (e.doorTarget === 1 ? doorSpeed : -doorSpeed) * dt, 0, 1)
      drawElevator(ei, pulse)
    })

    if (future) return

    // Camera override: glide > lift ride/inside > sitting.
    if (glide) {
      glide.t += dt
      const k = smooth(clamp(glide.t / glide.dur, 0, 1))
      camera.position.lerpVectors(glide.from, glide.to, k)
      if (glide.t >= glide.dur) {
        const done = glide.onDone
        glide = null
        done?.()
      }
    } else if (session.kind === 'lift' && (session.phase === 'inside' || session.phase === 'riding')) {
      const e = elevators[session.elev]
      const sway = session.phase === 'riding' && e.mode === 'travel' ? Math.sin(elapsed * 7) * 0.004 : 0
      camera.position.set(
        e.anchor.x + session.offX,
        e.cabinY + CABIN_FLOOR + EYE + sway,
        e.anchor.z + 0.1 + session.offZ
      )
      // Keep the walker body in the cabin (realtime pose, NPC steering,
      // zone label), not standing at the boarding landing.
      syncPose(e.anchor.x + session.offX, e.anchor.z + 0.1 + session.offZ, e.cabinY + CABIN_FLOOR)
    } else if (session.kind === 'sitting' && session.settled) {
      const { bench, seatZ } = session
      // camera.position here is still the walker's output (bench obstacle
      // pushes it to the bench edge). Record that as baseline once; stick /
      // held-key drift away from it stands the visitor up (desktop movement
      // keys are also caught directly in onKeyDown).
      if (!session.baseSet) {
        session.baseX = camera.position.x
        session.baseZ = camera.position.z
        session.baseSet = true
      } else if (Math.hypot(camera.position.x - session.baseX, camera.position.z - session.baseZ) > 0.38) {
        standUp()
      }
      if (session.kind === 'sitting') {
        camera.position.set(bench.x - bench.facing * 0.04, bench.floorY + SIT_EYE, seatZ)
      }
    }

    // Escalator carry (only when free-roaming). The belt motion is added
    // as a positional nudge on top of the walker's own movement, so
    // standing, walking with the belt and walking against it all compose
    // (the old setPose-every-frame carry reset the walker each frame and
    // its sway deadzone ate ordinary walking input whole: 1.9 m/s is
    // 0.03m/frame, under the 0.045 deadzone). Lateral position is the
    // walker's, kept inside the balustrades by nav's slope inset clamp.
    // Belt speed is the standard 0.5 m/s along the incline, so the
    // horizontal component is 0.5*cos(slope); all three flights travel
    // toward +Z (station.ts anchors).
    let carrying = false
    if (session.kind === 'none' && !panel && !glide) {
      const p = camera.position
      let onEsc: (typeof INTERACT_ANCHORS.escalators)[number] | null = null
      for (const esc of INTERACT_ANCHORS.escalators) {
        if (Math.abs(p.x - esc.x) > 0.5) continue
        if (p.z < esc.zMin - 0.1 || p.z > esc.zMax + 0.35) continue
        const t = clamp((p.z - esc.zMin) / (esc.zMax - esc.zMin), 0, 1)
        const slopeY = esc.yAtMin + (esc.yAtMax - esc.yAtMin) * t
        if (Math.abs(floorEst() - slopeY) > 0.9) continue
        onEsc = esc
        break
      }
      if (onEsc) {
        const run = Math.abs(onEsc.zMax - onEsc.zMin)
        const rise = Math.abs(onEsc.yAtMax - onEsc.yAtMin)
        const beltHorizontal = 0.5 * (run / Math.hypot(run, rise))
        carrying = nudgePose(0, beltHorizontal * dt)
        if (!carrying) {
          // No nudge hook (walk.ts not wired): fall back to setPose with
          // the same belt step; input composition degrades but the ride
          // still happens and stays inside the balustrades.
          const nz = Math.min(p.z + beltHorizontal * dt, onEsc.zMax + 0.35)
          const nt = clamp((nz - onEsc.zMin) / (onEsc.zMax - onEsc.zMin), 0, 1)
          const newY = onEsc.yAtMin + (onEsc.yAtMax - onEsc.yAtMin) * nt
          setPose(clamp(p.x, onEsc.x - 0.32, onEsc.x + 0.32), nz, camYaw(), camPitch(), newY)
          carrying = true
        }
      }
    }
    if (!carrying && !(session.kind === 'lift' && session.phase === 'riding')) hum(false)
    else if (carrying) hum(true, 58)

    // Panel live refresh (LED / info countdowns tick with the scene clock).
    if (panel && (panel.kind === 'led' || panel.kind === 'info')) {
      panelRefresh += dt
      if (panelRefresh > 0.5) {
        panelRefresh = 0
        renderPanel()
      }
    }
    if (panel?.kind === 'tvm') drawTvmGlow(panel.tvm, pulse)
    // Walked away from a world panel (stick input is not modal): close it.
    if (panel && panel.kind !== 'lift' && panelAnchor && camera.position.distanceTo(panelAnchor) > 1.6) {
      closePanel()
    }

    // Prompt.
    currentTarget = computeTarget()
    const label = currentTarget?.label ?? ''
    if (label !== promptLabel) {
      promptLabel = label
      if (promptText) promptText.textContent = label
      promptEl?.classList.toggle('show', label !== '')
      promptEl?.setAttribute('aria-label', label)
    }
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('visitor-relocate', onRelocate)
    promptEl?.removeEventListener('click', press)
    panelEl?.removeEventListener('click', onPanelClick)
    closePanel()
    hum(false)
    for (const lane of lanes) {
      const i = levelObstacles.indexOf(lane.obstacle)
      if (i >= 0) levelObstacles.splice(i, 1)
    }
    scene.remove(root)
    promptEl?.classList.remove('show')
  }

  return {
    update,
    press,
    closePanel,
    dispose,
    get state() {
      if (panel) return `panel:${panel.kind}`
      if (session.kind === 'sitting') return 'sitting'
      if (session.kind === 'lift') return `lift:${session.phase}`
      return currentTarget ? 'prompt' : 'idle'
    }
  }
}
