import {
  TIME_LABELS,
  type TimeOfDay,
  clockPeriod,
  currentTimeOfDay,
  displayClock,
  formatClock
} from './daylight'
import { isMobile } from './device'
import { type TeleportSpotId, currentZoneLabel } from './nav'
import { waterSSR } from './waterline'

const messages = {
  vi: {
    controls: {
      reflectionTitle: 'Phản chiếu nước',
      planar: 'Planar',
      timeTitle: 'Ánh sáng',
      zoneTitle: 'Khu vực',
      zonePrefix: 'Vị trí:',
      btnMorning: 'Sáng 07:30',
      btnSunset: 'Chiều 17:26',
      btnNight: 'Tối 20:30',
      btnZonePlatform: '2F Ke ga',
      btnZoneConcourse: '1F Sảnh vé',
      btnZoneSkybridge: 'Cầu bộ hành',
      btnZoneStreet: 'Đường phố G'
    },
    touch: { crouch: 'Ngồi thấp', mute: 'Âm thanh', restart: 'Đặt lại', perf: 'Thông số' },
    canvas:
      'Sân ga Tân Cảng tuyến Metro số 1 TP.HCM. Nhấp để bắt đầu. Dùng WASD để di chuyển nhiều tầng, chuột để nhìn quanh, 1/2/3 hoặc L đổi Sáng/Chiều/Tối, 5/6/7/8 chuyển nhanh 2F/1F/Cầu bộ hành/Phố G, T để chuyển giữa năm 2026 và 2126.',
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
      btnMorning: '07:30 AM',
      btnSunset: '17:26 Dusk',
      btnNight: '20:30 Night',
      btnZonePlatform: '2F Platform',
      btnZoneConcourse: '1F Concourse',
      btnZoneSkybridge: 'Skybridge',
      btnZoneStreet: 'Ground G'
    },
    touch: { crouch: 'Crouch', mute: 'Mute', restart: 'Restart', perf: 'Stats' },
    canvas:
      'Tan Cang Station, HCMC Metro Line 1. Click to start. Use WASD to walk across levels, mouse to look, 1/2/3 or L for Morning/Sunset/Night lighting, 5/6/7/8 for 2F/1F/Skybridge/Ground zones, T to switch between 2026 and 2126.',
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
  const btnMorning = document.getElementById('btnMorning')!
  const btnSunset = document.getElementById('btnSunset')!
  const btnNight = document.getElementById('btnNight')!
  const btnZonePlatform = document.getElementById('btnZonePlatform')!
  const btnZoneConcourse = document.getElementById('btnZoneConcourse')!
  const btnZoneSkybridge = document.getElementById('btnZoneSkybridge')!
  const btnZoneStreet = document.getElementById('btnZoneStreet')!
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
  let onZoneSelect: ((spot: TeleportSpotId) => void) | undefined
  let lastZoneText = ''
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
    btnMorning.setAttribute('aria-pressed', String(mode === 'morning'))
    btnSunset.setAttribute('aria-pressed', String(mode === 'sunset'))
    btnNight.setAttribute('aria-pressed', String(mode === 'night'))
  }

  btnMorning.onclick = () => onTimeSelect?.('morning')
  btnSunset.onclick = () => onTimeSelect?.('sunset')
  btnNight.onclick = () => onTimeSelect?.('night')
  btnZonePlatform.onclick = () => onZoneSelect?.('platform')
  btnZoneConcourse.onclick = () => onZoneSelect?.('concourse')
  btnZoneSkybridge.onclick = () => onZoneSelect?.('skybridge')
  btnZoneStreet.onclick = () => onZoneSelect?.('street')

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
      age === 1 ? text.future : age === 0 ? `${periodName} · ${clockStr}` : text.station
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
    bindEnv(onTime: (mode: TimeOfDay) => void, onZone: (spot: TeleportSpotId) => void) {
      onTimeSelect = onTime
      onZoneSelect = onZone
    },
    syncTime(mode: TimeOfDay) {
      syncTimeButtons(mode)
      updateTime()
    },
    syncZone(px: number, pz: number, py: number) {
      const lang = document.documentElement.lang === 'en' ? 'en' : 'vi'
      const lbl = currentZoneLabel(px, pz, py, age >= 0.5, lang)
      if (lbl !== lastZoneText) {
        lastZoneText = lbl
        zoneName.textContent = lbl
        const spot: TeleportSpotId =
          py < -8.0 ? 'street' : py < -2.5 ? (px > 8.2 || px < -24.8 ? 'skybridge' : 'concourse') : 'platform'
        btnZonePlatform.setAttribute('aria-pressed', String(spot === 'platform'))
        btnZoneConcourse.setAttribute('aria-pressed', String(spot === 'concourse'))
        btnZoneSkybridge.setAttribute('aria-pressed', String(spot === 'skybridge'))
        btnZoneStreet.setAttribute('aria-pressed', String(spot === 'street'))
      }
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
