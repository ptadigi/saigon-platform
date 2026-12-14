import * as T from 'three'
import { audioEngine } from './audio'
import { isMobile } from './device'
import { obstacles } from './parts'
import { collapse, reveal, transit, tremor } from './transit'
import { splash, waterMargin } from './waterline'

type UI = {
  ready(): void
  resetCrossing(): void
  acknowledgeTravel(): void
  toggleReflections(): void
  togglePerf(): void
}

const start = { x: 2.15, z: 27.5, yaw: 0.42, pitch: 0.03 }

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

function damp(a: number, b: number, lambda: number, dt: number) {
  return T.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt))
}

function constrain(pos: T.Vector2) {
  const r = 0.36
  pos.x = clamp(pos.x, -3.65 + r, 3.65 - r)
  pos.y = clamp(pos.y, -48.5 + r, 48.5 - r)
  for (const b of obstacles) {
    const dx = pos.x - b.x
    const dz = pos.y - b.z
    const px = b.w + r - Math.abs(dx)
    const pz = b.d + r - Math.abs(dz)
    if (px > 0 && pz > 0) {
      if (px < pz) pos.x += dx >= 0 ? px : -px
      else pos.y += dz >= 0 ? pz : -pz
    }
  }
}

export function walker(canvas: HTMLCanvasElement, camera: T.PerspectiveCamera, ui: UI) {
  const audio = audioEngine()
  const keys = new Set<string>()
  const pos = new T.Vector2(start.x, start.z)
  const last = pos.clone()
  const target = new T.Vector2()
  const velocity = new T.Vector2()

  let aim = start.yaw
  let yaw = start.yaw
  let tilt = start.pitch
  let pitch = start.pitch
  let height = 1.58
  let roll = 0
  let cycle = 0
  let weight = 0
  let crouch = 0
  let crouchToggle = false
  let dragging = false
  let stickX = 0
  let stickY = 0
  let stickPointerId: number | null = null
  let lookPointerId: number | null = null
  let lookX = 0
  let lookY = 0

  const stick = document.getElementById('stick')
  const stickKnob = document.getElementById('stickKnob')
  const btnCrouch = document.getElementById('btnCrouch')
  const btnMute = document.getElementById('btnMute')
  const btnRestart = document.getElementById('btnRestart')

  function help(on: boolean) {
    document.body.classList.toggle('help', on)
  }

  function resetStick() {
    stickX = 0
    stickY = 0
    stickPointerId = null
    stick?.classList.remove('active')
    if (stickKnob) stickKnob.style.transform = ''
  }

  function updateStick(clientX: number, clientY: number) {
    if (!stick || !stickKnob) return
    const rect = stick.getBoundingClientRect()
    const radius = rect.width * 0.36
    const dx = clientX - (rect.left + rect.width / 2)
    const dy = clientY - (rect.top + rect.height / 2)
    const dist = Math.hypot(dx, dy)
    const clamped = Math.min(dist, radius)
    const nx = dist > 0 ? dx / dist : 0
    const ny = dist > 0 ? dy / dist : 0
    const mag = clamped / radius
    stickKnob.style.transform = `translate(${(nx * clamped).toFixed(1)}px,${(ny * clamped).toFixed(1)}px)`
    if (mag < 0.08) {
      stickX = 0
      stickY = 0
    } else {
      const scaled = (mag - 0.08) / 0.92
      stickX = nx * scaled
      stickY = -ny * scaled
    }
  }

  function move(dx: number, dy: number) {
    aim -= clamp(dx, -350, 350) * 0.00192
    tilt = clamp(tilt - clamp(dy, -350, 350) * 0.00192, -1.4, 1.4)
  }

  const locked = () => document.pointerLockElement === canvas

  function begin() {
    transit.running = true
    audio.start()
    help(false)
  }

  function clear() {
    keys.clear()
    dragging = false
    lookPointerId = null
    resetStick()
    velocity.set(0, 0)
  }

  function restart() {
    pos.set(start.x, start.z)
    aim = yaw = start.yaw
    tilt = pitch = start.pitch
    height = 1.58
    roll = cycle = weight = crouch = 0
    crouchToggle = false
    btnCrouch?.setAttribute('aria-pressed', 'false')
    transit.restart()
    ui.resetCrossing()
    begin()
    clear()
  }

  document.addEventListener('pointerlockchange', () => {
    clear()
    help(!locked())
  })
  window.addEventListener('blur', () => {
    clear()
    audio.pause()
  })
  window.addEventListener('focus', () => {
    if (transit.running) audio.start()
  })

  canvas.addEventListener('pointerdown', event => {
    if (!document.body.classList.contains('ready')) return
    if (event.pointerType === 'touch') {
      begin()
      if (lookPointerId === null) {
        lookPointerId = event.pointerId
        lookX = event.clientX
        lookY = event.clientY
        try {
          canvas.setPointerCapture(event.pointerId)
        } catch {
          /* ignore */
        }
      }
      return
    }
    if (event.button !== 0) return
    dragging = true
    begin()
    canvas.focus()
    if (!locked()) {
      try {
        void canvas.requestPointerLock?.()?.catch(() => {})
      } catch {
        /* fallback to drag look */
      }
    }
  })

  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' && event.pointerId === lookPointerId) {
      const dx = event.clientX - lookX
      const dy = event.clientY - lookY
      lookX = event.clientX
      lookY = event.clientY
      move(dx * 1.45, dy * 1.45)
    }
  })

  const endLook = (event: PointerEvent) => {
    if (event.pointerId === lookPointerId) lookPointerId = null
  }
  canvas.addEventListener('pointerup', endLook)
  canvas.addEventListener('pointercancel', endLook)
  canvas.addEventListener(
    'touchend',
    () => {
      if (transit.running) audio.start()
    },
    { passive: true }
  )

  if (stick) {
    stick.addEventListener('pointerdown', event => {
      if (!document.body.classList.contains('ready') || stickPointerId !== null) return
      event.stopPropagation()
      begin()
      stickPointerId = event.pointerId
      stick.classList.add('active')
      try {
        stick.setPointerCapture(event.pointerId)
      } catch {
        /* ignore */
      }
      updateStick(event.clientX, event.clientY)
    })
    stick.addEventListener('pointermove', event => {
      if (event.pointerId !== stickPointerId) return
      event.stopPropagation()
      updateStick(event.clientX, event.clientY)
    })
    const endStick = (event: PointerEvent) => {
      if (event.pointerId === stickPointerId) resetStick()
    }
    stick.addEventListener('pointerup', endStick)
    stick.addEventListener('pointercancel', endStick)
  }

  window.addEventListener('pointerup', () => {
    dragging = false
  })
  window.addEventListener('mousemove', e => {
    if (locked() || dragging) move(e.movementX, e.movementY)
  })

  function cross() {
    ui.acknowledgeTravel()
    begin()
    transit.travel()
    canvas.focus()
  }

  document.querySelectorAll('#cross,#mobileCross,#returnHint').forEach(btn => btn.addEventListener('click', cross))
  btnCrouch?.addEventListener('click', () => {
    begin()
    crouchToggle = !crouchToggle
    btnCrouch.setAttribute('aria-pressed', String(crouchToggle))
  })
  btnMute?.addEventListener('click', () => {
    begin()
    const muted = audio.toggle()
    btnMute.setAttribute('aria-pressed', String(muted))
  })
  btnRestart?.addEventListener('click', restart)

  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !document.body.classList.contains('ready')) return
    if (e.code === 'KeyF') {
      ui.toggleReflections()
      return
    }
    if (e.code === 'KeyH') {
      document.body.classList.toggle('help')
      return
    }
    if (e.code === 'KeyM') {
      const muted = audio.toggle()
      btnMute?.setAttribute('aria-pressed', String(muted))
      return
    }
    if (e.code === 'KeyP') {
      ui.togglePerf()
      return
    }
    if (e.code === 'KeyT') {
      e.preventDefault()
      cross()
      return
    }
    if (e.code === 'Escape') {
      clear()
      help(true)
      return
    }
    if (e.code === 'KeyR') {
      restart()
      return
    }
    if (!/^(Key[WASDC]|ShiftLeft|ShiftRight|Arrow(Up|Down|Left|Right))$/.test(e.code)) return
    e.preventDefault()
    keys.add(e.code)
    begin()
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  const down = (code: string) => Number(keys.has(code))

  if (isMobile) help(false)

  ;(window as unknown as { __setPose?: (x: number, z: number, y: number, p: number) => void }).__setPose = (
    x: number,
    z: number,
    newYaw: number,
    newPitch: number
  ) => {
    pos.set(x, z)
    last.copy(pos)
    velocity.set(0, 0)
    aim = yaw = newYaw
    tilt = pitch = newPitch
    camera.position.set(x, 1.58, z)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  }

  return (dt: number, t: number) => {
    const time = transit.seconds
    move(850 * dt * (down('ArrowRight') - down('ArrowLeft')), 620 * dt * (down('ArrowDown') - down('ArrowUp')))
    const strafe = clamp(down('KeyD') - down('KeyA') + stickX, -1, 1)
    const forward = clamp(down('KeyW') - down('KeyS') + stickY, -1, 1)
    const stickMag = Math.hypot(stickX, stickY)

    yaw = damp(yaw, aim, 26, dt)
    pitch = damp(pitch, tilt, 25, dt)
    crouch = damp(crouch, Math.max(down('KeyC'), crouchToggle ? 1 : 0), 10, dt)
    const fast = down('ShiftLeft') || down('ShiftRight') || stickMag > 0.85
    const pace = (fast ? 3.2 : 1.75) * (1 - crouch * 0.56)
    const moveScale = Math.min(1, Math.hypot(strafe, forward))
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    target.set(strafe * cos - forward * sin, -forward * cos - strafe * sin)
    if (target.lengthSq() > 0) target.normalize().multiplyScalar(pace * moveScale)
    velocity.lerp(target, 1 - Math.exp(-dt * (target.lengthSq() ? 10 : 14)))

    last.copy(pos)
    pos.addScaledVector(velocity, dt)
    constrain(pos)

    const traveled = pos.distanceTo(last)
    const speed = traveled / Math.max(0.0001, dt)
    const stride = 0.64 + 0.085 * speed
    const old = Math.floor(cycle / Math.PI)
    cycle += traveled * Math.PI / stride
    if (Math.floor(cycle / Math.PI) !== old) {
      const side = old % 2 ? 0.11 : -0.11
      const fx = pos.x + side * cos - 0.17 * sin
      const fz = pos.y - side * sin - 0.17 * cos
      const wet = transit.age.value > 0.5 ? T.MathUtils.smoothstep(waterMargin(fx, fz), 0, 0.21) : 0
      if (wet > 0) splash(fx, fz, t)
      audio.step(speed, Math.abs(pos.x) > 2.95, wet)
    }

    audio.position(pos.x, pos.y, yaw)
    weight = damp(weight, clamp(speed / 1.7, 0, 1.35), 12, dt)
    const shift = Math.sin(cycle)
    const bob = -Math.cos(cycle * 2)
    const sway = weight * 0.038 * shift + 0.002 * Math.sin(t * 1.4)
    const breath = 0.0038 * Math.sin(t * 1.74)
    const y = 1.58 - 0.58 * crouch + weight * (bob * 0.025 + Math.sin(cycle * 4) * 0.004) + breath
    height = damp(height, y, 36, dt)
    roll = damp(roll, clamp((yaw - aim) * 0.085, -0.045, 0.045) - 0.012 * strafe - 0.014 * weight * shift, 12, dt)
    camera.rotation.set(
      pitch + weight * (bob * 0.005 + 0.0035 * Math.sin(cycle * 4)) + breath * 0.4,
      yaw + 0.007 * shift * weight + 0.0014 * Math.sin(t * 1.22),
      roll + 0.0018 * Math.cos(t * 0.84),
      'YXZ'
    )
    camera.position.set(pos.x + cos * sway, height, pos.y - sin * sway)
    if (time >= 0) {
      const kick = 0.5 * tremor(time, 0.68) + tremor(time, reveal) + 1.2 * tremor(time, collapse)
      const tide = transit.field.value.z
      camera.rotation.x += 0.03 * kick + 0.0025 * tide * Math.sin(1.9 * time)
      camera.rotation.y += 0.009 * kick * Math.cos(63 * time)
      camera.rotation.z += 0.018 * kick + 0.014 * tide * Math.cos(0.79 * time)
      camera.position.y += 0.055 * kick
    }
    return weight
  }
}
