import {
  TIME_LABELS,
  type TimeOfDay,
  clockPeriod,
  currentTimeOfDay,
  displayClock,
  formatClock
} from './daylight'
import { isMobile } from './device'
import { OVERVIEW_VIEW, type ZoneSpotId, currentZoneLabel } from './nav'
import { waterSSR } from './waterline'
import { sceneClock } from './schedule'

const messages = {
  vi: {
    controls: {
      reflectionTitle: 'Phản chiếu nước',
      planar: 'Planar',
      timeTitle: 'Ánh sáng',
      zoneTitle: 'Khu vực',
      zonePrefix: 'Vị trí:',
      btnRealTime: 'Giờ thật',
      btnMorning: 'Sáng 07:30',
      btnSunset: 'Chiều 17:26',
      btnNight: 'Tối 20:30',
      btnZonePlatform: '2F Ke ga',
      btnZoneConcourse: '1F Sảnh vé',
      btnZoneSkybridge: 'Cầu bộ hành',
      btnZoneStreet: 'Đường phố G',
      btnZoneOverview: 'Toàn cảnh',
      btnMap: 'Bản đồ',
      mpToggle: 'Nhiều người'
    },
    map: {
      title: 'Ga Tân Cảng trên Google Maps',
      tabMap: 'Bản đồ',
      tabSat: 'Vệ tinh',
      street: 'Street View ↗',
      directions: 'Chỉ đường ↗',
      open: 'Mở Google Maps ↗',
      close: 'Đóng bản đồ',
      frameTitle: 'Bản đồ Google Maps: Ga Tân Cảng, TP.HCM',
      note: 'Bản đồ/vệ tinh do Google Maps phục vụ trực tiếp trong khung nhúng, không lưu tile vào trang. Street View nhúng chính thức cần API key nên nút Street View mở sang Google Maps.'
    },
    touch: { crouch: 'Ngồi thấp', mute: 'Âm thanh', restart: 'Đặt lại', perf: 'Thông số' },
    canvas:
      'Sân ga Tân Cảng tuyến Metro số 1 TP.HCM. Nhấp để bắt đầu. Dùng WASD để di chuyển nhiều tầng, chuột để nhìn quanh, E để tương tác (quẹt thẻ cổng AFC, máy bán vé, thang máy, ghế chờ), 1/2/3 hoặc L đổi Sáng/Chiều/Tối, 5/6/7/8 chuyển nhanh 2F/1F/Cầu bộ hành/Phố G, 9 xem toàn cảnh từ trên cao (kéo xoay, lăn chuột hoặc +/- zoom, WASD bay chậm, 9 quay lại chỗ cũ), G mở bản đồ Google Maps, T để chuyển giữa năm 2026 và 2126. Mặc định đồng hồ ga chạy giờ thật Việt Nam; Sáng/Chiều/Tối chỉ đổi trên màn hình của bạn, nút Giờ thật quay lại giờ thật. Người truy cập khác xuất hiện như model người 3D trong ga.',
    nowTitlePrefix: 'Ga Tân Cảng (L1-05)',
    futureTitle: 'Ga Tân Cảng (L1-05) Mùa mưa 2126 | Metro TP.HCM',
    future: '100 năm sau · Ngập nước',
    station: 'Ga Tân Cảng',
    forward: 'Đến năm 2126',
    back: 'Quay về 2026',
    webgpu: 'Không thể khởi động WebGPU hoặc WebGL 2 trên trình duyệt này.',
    hdr: 'Trình duyệt cần hỗ trợ đồ họa WebGL 2 hoặc WebGPU.',
    lost: 'Kết nối đồ họa GPU bị gián đoạn. Vui lòng tải lại trang.',
    load: 'Không thể tải dữ liệu sân ga. Vui lòng tải lại trang.',
    reload: 'Tải lại trang'
  },
  en: {
    controls: {
      reflectionTitle: 'Water reflections',
      planar: 'Planar',
      timeTitle: 'Lighting',
      zoneTitle: 'Levels',
      zonePrefix: 'Zone:',
      btnRealTime: 'Real time',
      btnMorning: '07:30 AM',
      btnSunset: '17:26 Dusk',
      btnNight: '20:30 Night',
      btnZonePlatform: '2F Platform',
      btnZoneConcourse: '1F Concourse',
      btnZoneSkybridge: 'Skybridge',
      btnZoneStreet: 'Ground G',
      btnZoneOverview: 'Overview',
      btnMap: 'Map',
      mpToggle: 'Multiplayer'
    },
    map: {
      title: 'Tan Cang Station on Google Maps',
      tabMap: 'Map',
      tabSat: 'Satellite',
      street: 'Street View ↗',
      directions: 'Directions ↗',
      open: 'Open Google Maps ↗',
      close: 'Close map',
      frameTitle: 'Google Map: Tan Cang Station, Ho Chi Minh City',
      note: 'Map/satellite imagery is served live by Google Maps inside the embed; no tiles are stored by this page. The official Street View embed needs an API key, so the Street View button opens Google Maps instead.'
    },
    touch: { crouch: 'Crouch', mute: 'Mute', restart: 'Restart', perf: 'Stats' },
    canvas:
      'Tan Cang Station, HCMC Metro Line 1. Click to start. Use WASD to walk across levels, mouse to look, E to interact (AFC fare gates, ticket machines, elevator, benches), 1/2/3 or L for Morning/Sunset/Night lighting, 5/6/7/8 for 2F/1F/Skybridge/Ground zones, 9 for the aerial overview (drag to orbit, scroll or +/- to zoom, WASD to fly slowly, 9 to return), G for the Google Maps panel, T to switch between 2026 and 2126. The station clock runs on real Vietnam time by default; Morning/Sunset/Night change only your screen, Real time returns to the real clock. Other visitors appear as 3D people in the station.',
    nowTitlePrefix: 'Tan Cang Station (L1-05)',
    futureTitle: 'Tan Cang Station (L1-05) Summer 2126 | HCMC Metro',
    future: '100 years later · Flooded',
    station: 'Tan Cang',
    forward: 'Travel to 2126',
    back: 'Back to 2026',
    webgpu: 'Could not start WebGPU or WebGL 2 in this browser.',
    hdr: 'This scene requires a GPU with WebGL 2 or WebGPU support.',
    lost: 'The graphics connection was lost. Reload the page.',
    load: 'Could not load the station. Reload the page.',
    reload: 'Reload page'
  }
}

export class StartupError extends Error {
  constructor(readonly reason: 'webgpu' | 'hdr' | 'lost', readonly detail = '', cause?: unknown) {
    super(reason + ' ' + detail, { cause })
  }
}

export function stationUI(startInFuture: boolean) {
  if (isMobile) document.body.classList.add('mobile')
  const reflections = document.getElementById('reflections')!
  const timeGroup = document.getElementById('timeGroup')!
  const ssr = document.getElementById('ssr')!
  const planar = document.getElementById('planar')!
  const btnRealTime = document.getElementById('btnRealTime')!
  const btnMorning = document.getElementById('btnMorning')!
  const btnSunset = document.getElementById('btnSunset')!
  const btnNight = document.getElementById('btnNight')!
  const btnZonePlatform = document.getElementById('btnZonePlatform')!
  const btnZoneConcourse = document.getElementById('btnZoneConcourse')!
  const btnZoneSkybridge = document.getElementById('btnZoneSkybridge')!
  const btnZoneStreet = document.getElementById('btnZoneStreet')!
  const btnZoneOverview = document.getElementById('btnZoneOverview')!
  const btnMap = document.getElementById('btnMap')!
  const mapPanel = document.getElementById('mapPanel')!
  const mapBackdrop = document.getElementById('mapBackdrop')!
  const mapFrame = document.getElementById('mapFrame') as HTMLIFrameElement
  const mapTabMap = document.getElementById('mapTabMap')!
  const mapTabSat = document.getElementById('mapTabSat')!
  const mapClose = document.getElementById('mapClose')!
  const zoneName = document.getElementById('zoneName')!
  const year = document.getElementById('year')!
  const era = document.getElementById('era')!
  const loadClock = document.getElementById('loadClock')
  const next = document.getElementById('destination')!
  const mobileCross = document.getElementById('mobileCross')!
  const touchUI = document.getElementById('touchUI')!
  const btnCrouch = document.getElementById('btnCrouch')!
  const btnMute = document.getElementById('btnMute')!
  const btnRestart = document.getElementById('btnRestart')!
  const btnPerf = document.getElementById('btnPerf')!
  const cross = document.querySelector<HTMLButtonElement>('#cross')!
  const returnHint = document.getElementById('returnHint')!
  const loading = document.getElementById('loading')!
  const reloadBtn = document.getElementById('reloadBtn') as HTMLButtonElement | null
  if (reloadBtn) reloadBtn.onclick = () => location.reload()
  const line = loading.querySelector<HTMLElement>('.line')!

  let text = messages.vi
  let age = startInFuture ? 1 : 0
  let future = startInFuture
  let finish = 0
  let failure: StartupError | 'load' | undefined
  let peekTimer = 0
  let onPerfToggle: (() => boolean) | undefined
  let onTimeSelect: ((mode: TimeOfDay) => void) | undefined
  let onRealSelect: (() => void) | undefined
  let onZoneSelect: ((spot: ZoneSpotId) => void) | undefined
  let lastZoneText = ''
  let overviewActive = false
  let mapOpen = false
  let mapMode: 'map' | 'sat' = 'map'
  let mapLoadedKey = ''
  let mapWasLocked = false
  let lastClockMinute = -1
  const travelKey = 'saigon.travelUsed'
  let travelUsed = false
  try {
    travelUsed = localStorage.getItem(travelKey) === '1'
  } catch {
    /* ignore */
  }

  function setSSR(enabled: boolean) {
    waterSSR.value = enabled
    ssr.setAttribute('aria-pressed', String(enabled))
    planar.setAttribute('aria-pressed', String(!enabled))
  }
  ssr.onclick = () => setSSR(true)
  planar.onclick = () => setSSR(false)
  setSSR(waterSSR.value)

  function syncTimeButtons(mode: TimeOfDay) {
    const real = sceneClock.mode === 'real'
    btnRealTime.setAttribute('aria-pressed', String(real))
    btnMorning.setAttribute('aria-pressed', String(!real && mode === 'morning'))
    btnSunset.setAttribute('aria-pressed', String(sceneClock.mode !== 'real' && mode === 'sunset'))
    btnNight.setAttribute('aria-pressed', String(sceneClock.mode !== 'real' && mode === 'night'))
  }

  btnRealTime.onclick = () => onRealSelect?.()
  btnMorning.onclick = () => onTimeSelect?.('morning')
  btnSunset.onclick = () => onTimeSelect?.('sunset')
  btnNight.onclick = () => onTimeSelect?.('night')
  btnZonePlatform.onclick = () => onZoneSelect?.('platform')
  btnZoneConcourse.onclick = () => onZoneSelect?.('concourse')
  btnZoneSkybridge.onclick = () => onZoneSelect?.('skybridge')
  btnZoneStreet.onclick = () => onZoneSelect?.('street')
  btnZoneOverview.onclick = () => onZoneSelect?.('overview')

  // --- Google Maps panel -------------------------------------------------
  // Keyless official-style embed (maps.google.com/maps?q=...&output=embed,
  // t=m roadmap / t=k satellite) loaded lazily on first open; tiles are
  // served by Google inside the iframe, nothing is scraped or stored.
  // The documented Embed API (incl. streetview mode) requires an API key,
  // so Street View is an outbound official Maps URL (map_action=pano).
  function mapEmbedSrc() {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi'
    const q = encodeURIComponent('Ga Tân Cảng, TP.HCM')
    return `https://maps.google.com/maps?q=${q}&z=16&t=${mapMode === 'sat' ? 'k' : 'm'}&hl=${lang}&output=embed`
  }
  function syncMapFrame() {
    const src = mapEmbedSrc()
    if (src !== mapLoadedKey) {
      mapLoadedKey = src
      mapFrame.src = src
    }
    mapTabMap.setAttribute('aria-pressed', String(mapMode === 'map'))
    mapTabSat.setAttribute('aria-pressed', String(mapMode === 'sat'))
  }
  function openMap() {
    if (mapOpen) return
    // Never stack over an interact.ts panel (AFC/TVM/lift).
    if (document.getElementById('interactPanel')?.classList.contains('show')) return
    mapOpen = true
    syncMapFrame()
    mapPanel.classList.add('show')
    mapPanel.setAttribute('aria-hidden', 'false')
    mapBackdrop.classList.add('show')
    btnMap.setAttribute('aria-pressed', 'true')
    const canvas = document.querySelector('canvas')
    mapWasLocked = document.pointerLockElement === canvas
    if (mapWasLocked) document.exitPointerLock()
    mapClose.focus()
  }
  function closeMap() {
    if (!mapOpen) return
    mapOpen = false
    mapPanel.classList.remove('show')
    mapPanel.setAttribute('aria-hidden', 'true')
    mapBackdrop.classList.remove('show')
    btnMap.setAttribute('aria-pressed', 'false')
    // Hand walking control back: re-lock best-effort (Chrome may refuse
    // right after an Esc exit; clicking the canvas re-locks then).
    if (mapWasLocked && !isMobile) {
      mapWasLocked = false
      const canvas = document.querySelector('canvas')
      try {
        void canvas?.requestPointerLock?.()?.catch(() => {})
      } catch {
        /* user can click the canvas to re-lock */
      }
    }
  }
  btnMap.onclick = () => (mapOpen ? closeMap() : openMap())
  mapClose.onclick = closeMap
  mapBackdrop.onclick = closeMap
  mapTabMap.onclick = () => {
    mapMode = 'map'
    syncMapFrame()
  }
  mapTabSat.onclick = () => {
    mapMode = 'sat'
    syncMapFrame()
  }
  // Modal keys while the panel is open (capture, like interact.ts): Esc/G
  // close, movement/teleport/time keys never reach the walker. Keys typed
  // while focus is inside the Google iframe stay in the iframe; the close
  // button/backdrop always work.
  window.addEventListener(
    'keydown',
    e => {
      if (!mapOpen || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Escape' || e.code === 'KeyG') {
        e.preventDefault()
        e.stopPropagation()
        closeMap()
        return
      }
      if (/^(Key[WASDCTMRHLFPE]|Arrow(Up|Down|Left|Right)|Digit[0-9]|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) {
        e.stopPropagation()
      }
    },
    true
  )

  function updateTime() {
    reflections.hidden = age === 0
    timeGroup.hidden = age >= 0.5
    btnZoneStreet.hidden = age >= 0.5
    // Mobile era switch is available from the start (2026 -> 2126 and
    // back), not only after the first crossing. #touchUI itself stays
    // hidden until ready + mobile, so this never shows on desktop.
    mobileCross.hidden = false
    year.textContent = String(2026 + Math.round(age * 100))
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi'
    const mode = currentTimeOfDay.value
    // HUD clock timelapses with the lighting: label follows the running
    // clock, buttons (aria-pressed) already point at the destination.
    const clockStr = formatClock(displayClock.minutes)
    const periodName = TIME_LABELS[clockPeriod(displayClock.minutes)][lang].split(' · ')[0]
    if (loadClock) loadClock.textContent = clockStr
    era.textContent =
      age === 1
        ? text.future
        : age === 0
          ? `${periodName} · ${clockStr}${sceneClock.mode === 'real' ? (lang === 'en' ? ' · Real time' : ' · Giờ thật') : ''}`
          : text.station
    const dest = future ? text.back : text.forward
    next.textContent = dest
    mobileCross.textContent = dest
    syncTimeButtons(mode)
    const nowTitle = `${text.nowTitlePrefix} ${clockStr} | ${lang === 'en' ? 'HCMC Metro' : 'Metro TP.HCM'}`
    const title = age >= 0.5 ? text.futureTitle : nowTitle
    if (document.title !== title) document.title = title
  }

  function localize() {
    text = document.documentElement.lang === 'en' ? messages.en : messages.vi
    for (const [id, label] of Object.entries(text.controls)) {
      const el = document.getElementById(id)
      if (el) el.textContent = label
    }
    for (const [id, label] of [
      ['mapTitle', text.map.title],
      ['mapTabMap', text.map.tabMap],
      ['mapTabSat', text.map.tabSat],
      ['mapStreet', text.map.street],
      ['mapDirections', text.map.directions],
      ['mapOpen', text.map.open],
      ['mapNote', text.map.note]
    ] as const) {
      const el = document.getElementById(id)
      if (el) el.textContent = label
    }
    mapClose.setAttribute('aria-label', text.map.close)
    mapFrame.title = text.map.frameTitle
    if (mapOpen) syncMapFrame()
    if (overviewActive) {
      zoneName.textContent =
        document.documentElement.lang === 'en'
          ? `${OVERVIEW_VIEW.labelEn} · Tan Cang Station`
          : `${OVERVIEW_VIEW.labelVi} · Ga Tân Cảng`
    }
    btnCrouch.setAttribute('aria-label', text.touch.crouch)
    btnMute.setAttribute('aria-label', text.touch.mute)
    btnRestart.setAttribute('aria-label', text.touch.restart)
    btnPerf.setAttribute('aria-label', text.touch.perf)
    document.querySelector('canvas')!.setAttribute('aria-label', text.canvas)
    if (reloadBtn) reloadBtn.textContent = text.reload
    updateTime()
    if (failure) {
      document.getElementById('status')!.textContent =
        failure === 'load' ? text.load : [text[failure.reason], failure.detail].filter(Boolean).join(' ')
    }
  }
  localize()
  window.addEventListener('languagechange', localize)

  return {
    // Page language for interact.ts prompts/panels (same source localize()
    // reads: <html lang>, set from ?lang= / navigator in index.html).
    lang(): 'vi' | 'en' {
      return document.documentElement.lang === 'en' ? 'en' : 'vi'
    },
    ready() {
      cross.disabled = false
      touchUI.setAttribute('aria-hidden', String(!isMobile))
      document.body.classList.add('ready')
    },
    resetCrossing() {
      // Restart returns to 2026 but must not take the mobile era
      // switch away: keep it visible, label re-syncs via display().
      mobileCross.hidden = false
    },
    acknowledgeTravel() {
      if (travelUsed) return
      travelUsed = true
      returnHint.classList.remove('show')
      try {
        localStorage.setItem(travelKey, '1')
      } catch {
        /* ignore */
      }
    },
    bindEnv(
      onTime: (mode: TimeOfDay) => void,
      onZone: (spot: ZoneSpotId) => void,
      onReal?: () => void
    ) {
      onTimeSelect = onTime
      onZoneSelect = onZone
      onRealSelect = onReal
    },
    syncRealTime() {
      syncTimeButtons(currentTimeOfDay.value)
      updateTime()
    },
    syncTime(mode: TimeOfDay) {
      syncTimeButtons(mode)
      updateTime()
    },
    syncZone(px: number, pz: number, py: number) {
      // Overview owns the label/button states until walk.ts leaves it
      // (interact glide finishes may still call this with the return pose).
      if (overviewActive) return
      const lang = document.documentElement.lang === 'en' ? 'en' : 'vi'
      const lbl = currentZoneLabel(px, pz, py, age >= 0.5, lang)
      if (lbl !== lastZoneText) {
        lastZoneText = lbl
        zoneName.textContent = lbl
        const spot: ZoneSpotId =
          py < -8.0 ? 'street' : py < -2.5 ? (px > 8.2 || px < -24.8 ? 'skybridge' : 'concourse') : 'platform'
        btnZonePlatform.setAttribute('aria-pressed', String(spot === 'platform'))
        btnZoneConcourse.setAttribute('aria-pressed', String(spot === 'concourse'))
        btnZoneSkybridge.setAttribute('aria-pressed', String(spot === 'skybridge'))
        btnZoneStreet.setAttribute('aria-pressed', String(spot === 'street'))
        btnZoneOverview.setAttribute('aria-pressed', 'false')
      }
    },
    syncOverview(on: boolean) {
      overviewActive = on
      btnZoneOverview.setAttribute('aria-pressed', String(on))
      if (on) {
        btnZonePlatform.setAttribute('aria-pressed', 'false')
        btnZoneConcourse.setAttribute('aria-pressed', 'false')
        btnZoneSkybridge.setAttribute('aria-pressed', 'false')
        btnZoneStreet.setAttribute('aria-pressed', 'false')
        zoneName.textContent =
          document.documentElement.lang === 'en'
            ? `${OVERVIEW_VIEW.labelEn} · Tan Cang Station`
            : `${OVERVIEW_VIEW.labelVi} · Ga Tân Cảng`
      } else {
        // Force the next syncZone to repaint label + pressed states.
        lastZoneText = ''
      }
    },
    toggleMap() {
      if (mapOpen) closeMap()
      else openMap()
    },
    bindPerf(handler: () => boolean) {
      onPerfToggle = handler
      btnPerf.onclick = () => {
        const on = handler()
        btnPerf.setAttribute('aria-pressed', String(on))
      }
    },
    syncPerf(on: boolean) {
      btnPerf.setAttribute('aria-pressed', String(on))
    },
    togglePerf() {
      const on = onPerfToggle?.()
      if (typeof on === 'boolean') btnPerf.setAttribute('aria-pressed', String(on))
    },
    toggleReflections() {
      if (reflections.hidden) return
      setSSR(!waterSSR.value)
      if (!document.body.classList.contains('help')) {
        reflections.classList.add('peek')
        clearTimeout(peekTimer)
        peekTimer = window.setTimeout(() => reflections.classList.remove('peek'), 1600)
      }
    },
    progress(percent: number) {
      line.style.setProperty('--progress', String(percent / 100))
      line.setAttribute('aria-valuenow', String(Math.round(percent)))
    },
    display(t: number, value: number, target: boolean) {
      const clockMinute = Math.round(displayClock.minutes)
      if (clockMinute !== lastClockMinute) {
        lastClockMinute = clockMinute
        if (age === value && future === target) updateTime()
      }
      if (age !== value || future !== target) {
        returnHint.classList.toggle('show', value === 1 && target && !travelUsed)
        finish = t + 2.15
        age = value
        future = target
        updateTime()
      }
      document.body.classList.toggle('travel', t < finish)
    },
    fail(error: unknown) {
      if (failure instanceof StartupError && failure.reason === 'lost') return
      failure = error instanceof StartupError ? error : 'load'
      loading.classList.add('failed')
      // Fatal after ready too (e.g. GPU device lost mid-session):
      // drop .ready so HUD/touch UI hide and the error overlay —
      // forced visible by #loading.failed CSS — is what the visitor
      // sees, with a working reload button.
      document.body.classList.remove('ready')
      if (reloadBtn) reloadBtn.hidden = false
      localize()
    }
  }
}
