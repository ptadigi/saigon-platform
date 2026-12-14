import { isMobile } from './device'
import { waterSSR } from './waterline'

const messages = {
  vi: {
    controls: { reflectionTitle: 'Phản chiếu nước', planar: 'Planar' },
    touch: { crouch: 'Ngồi thấp', mute: 'Âm thanh', restart: 'Đặt lại', perf: 'Thông số' },
    canvas:
      'Sân ga Tân Cảng tuyến Metro số 1 TP.HCM. Nhấp để bắt đầu. Dùng WASD để di chuyển, chuột để nhìn quanh, Shift để đi nhanh, C để ngồi thấp, T để chuyển đổi giữa năm 2026 và 2126, F để đổi phản chiếu nước SSR/Planar ở năm 2126, M để tắt/bật âm thanh, P để xem thông số FPS.',
    nowTitle: 'Ga Tân Cảng (L1-05) 17:26 | Metro TP.HCM',
    futureTitle: 'Ga Tân Cảng (L1-05) Mùa mưa 2126 | Metro TP.HCM',
    now: 'Hiện tại · Hoàng hôn',
    future: '100 năm sau · Ngập nước',
    station: 'Ga Tân Cảng',
    forward: 'Đến năm 2126',
    back: 'Quay về 2026',
    webgpu: 'Không thể khởi động WebGPU hoặc WebGL 2 trên trình duyệt này.',
    hdr: 'Trình duyệt cần hỗ trợ đồ họa WebGL 2 hoặc WebGPU.',
    lost: 'Kết nối đồ họa GPU bị gián đoạn. Vui lòng tải lại trang.',
    load: 'Không thể tải dữ liệu sân ga. Vui lòng tải lại trang.'
  },
  en: {
    controls: { reflectionTitle: 'Water reflections', planar: 'Planar' },
    touch: { crouch: 'Crouch', mute: 'Mute', restart: 'Restart', perf: 'Stats' },
    canvas:
      'Tan Cang Station, HCMC Metro Line 1. Click to start. Use WASD to move, mouse to look around, Shift to run, C to crouch, T to switch between 2026 and 2126, F to toggle SSR/Planar water reflections in 2126, M to mute, P for stats.',
    nowTitle: 'Tan Cang Station (L1-05) 17:26 | HCMC Metro',
    futureTitle: 'Tan Cang Station (L1-05) Summer 2126 | HCMC Metro',
    now: 'Present day · Sunset',
    future: '100 years later · Flooded',
    station: 'Tan Cang',
    forward: 'Travel to 2126',
    back: 'Back to 2026',
    webgpu: 'Could not start WebGPU or WebGL 2 in this browser.',
    hdr: 'This scene requires a GPU with WebGL 2 or WebGPU support.',
    lost: 'The graphics context was lost during startup. Reload the page.',
    load: 'Could not load the station. Reload the page.'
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
  const ssr = document.getElementById('ssr')!
  const planar = document.getElementById('planar')!
  const year = document.getElementById('year')!
  const era = document.getElementById('era')!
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
  const line = loading.querySelector<HTMLElement>('.line')!

  let text = messages.vi
  let age = startInFuture ? 1 : 0
  let future = startInFuture
  let finish = 0
  let crossed = startInFuture
  let failure: StartupError | 'load' | undefined
  let peekTimer = 0
  let onPerfToggle: (() => boolean) | undefined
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

  function updateTime() {
    reflections.hidden = age === 0
    if (age === 1) crossed = true
    mobileCross.hidden = !crossed
    year.textContent = String(2026 + Math.round(age * 100))
    era.textContent = age === 1 ? text.future : age === 0 ? text.now : text.station
    const dest = future ? text.back : text.forward
    next.textContent = dest
    mobileCross.textContent = dest
    const title = age >= 0.5 ? text.futureTitle : text.nowTitle
    if (document.title !== title) document.title = title
  }

  function localize() {
    text = document.documentElement.lang === 'en' ? messages.en : messages.vi
    for (const [id, label] of Object.entries(text.controls)) {
      document.getElementById(id)!.textContent = label
    }
    btnCrouch.setAttribute('aria-label', text.touch.crouch)
    btnMute.setAttribute('aria-label', text.touch.mute)
    btnRestart.setAttribute('aria-label', text.touch.restart)
    btnPerf.setAttribute('aria-label', text.touch.perf)
    document.querySelector('canvas')!.setAttribute('aria-label', text.canvas)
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
      crossed = false
      mobileCross.hidden = true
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
      localize()
    }
  }
}
