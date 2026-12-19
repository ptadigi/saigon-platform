import * as T from 'three'
import { audioEngine } from './audio'
import { type TimeOfDay, currentTimeOfDay } from './daylight'
import { isMobile } from './device'
import {
  BOARDING,
  DOOR_PASS_OPEN,
  OVERVIEW_VIEW,
  TELEPORT_SPOTS,
  TRAIN_DOOR_ZS,
  type BoardingSideId,
  type TrainNavState,
  type ZoneSpotId,
  resolveWalkStep,
  slopeGradeAt,
  trainInteriorAt
} from './nav'
import { collapse, reveal, transit, tremor } from './transit'
import { puddleWetFraction, splash } from './waterline'

// --- Coordinator wiring (main.ts) -------------------------------------------
// Each frame, after train.update() + living() and before walk.step():
//   walk.setNpcPositions(getNpcColliders()) // life.ts NPC colliders
//   walk.setTrainState({
//     benThanh: train.status('benThanh'), // ke 2, Platform A
//     suoiTien: train.status('suoiTien')  // ke 3, Platform B
//   })
// For NPC steering around the visitor, main.ts can also pass
// walk.getPosition() as living()'s third argument (or setNpcVisitorPosition).
// Without these calls the visitor simply cannot board (PSD stays solid)
// and NPCs have no body collision; everything else behaves as before.
export type NpcPosition =
  | { x: number; y: number; z: number; r?: number }
  | { position: { x: number; y: number; z: number }; radius: number }

export type TrainPhase = 'idle' | 'arriving' | 'dwelling' | 'departing'

export type TrainSideState = {
  phase: TrainPhase
  doorOpen: number
  // Optional exact world-Z offset of the train body. When omitted, walk.ts
  // mirrors train.ts motion (8s arrive/depart, 190m, smootherstep) from the
  // observed phase transitions; exposing `travel` in train.ts TrainStatus
  // and passing it here would delete that mirror.
  offsetZ?: number
}

export type TrainState = {
  benThanh: TrainSideState
  suoiTien: TrainSideState
}

type UI = {
  ready(): void
  resetCrossing(): void
  acknowledgeTravel(): void
  toggleReflections(): void
  togglePerf(): void
  syncZone?(px: number, pz: number, py: number): void
  // Overview (key 9) entered/left: ui.ts swaps the zone label + button
  // pressed states; toggleMap opens/closes the Google Maps panel (key G).
  syncOverview?(on: boolean): void
  toggleMap?(): void
}

const start = TELEPORT_SPOTS.platform

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

function damp(a: number, b: number, lambda: number, dt: number) {
  return T.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt))
}

export function walker(
  canvas: HTMLCanvasElement,
  camera: T.PerspectiveCamera,
  ui: UI,
  onTimeShortcut?: (mode: TimeOfDay) => void
) {
  const audio = audioEngine()
  const keys = new Set<string>()
  const pos = new T.Vector2(start.x, start.z)
  const last = pos.clone()
  const target = new T.Vector2()
  const velocity = new T.Vector2()

  let floorY = start.y
  let smoothFloorY = start.y
  let aim = start.yaw
  let yaw = start.yaw
  let tilt = start.pitch
  let pitch = start.pitch
  let height = start.y + 1.58
  let roll = 0
  let cycle = 0
  let weight = 0
  let crouch = 0
  let lastSpeed = 0
  let crouchToggle = false
  let dragging = false
  let stickX = 0
  let stickY = 0
  let stickPointerId: number | null = null
  let lookPointerId: number | null = null
  let lookX = 0
  let lookY = 0

  // --- Overview orbit (key 9 / HUD "Toàn cảnh") ---------------------------
  // While on, step() drives an orbit camera around the station and the
  // walk state (pos/floorY/yaw/pitch) is frozen as the return pose, so
  // 9/Esc/the button drops the visitor back exactly where they stood and
  // 5-8 teleports down to that zone as usual. Collision, boarding and
  // interact prompts simply never run against the aerial camera.
  let overview = false
  let overviewSince = 0
  let ovAz = OVERVIEW_VIEW.azimuth
  let ovPolar = OVERVIEW_VIEW.polar
  let ovRadius = OVERVIEW_VIEW.radius
  let ovAzCur = ovAz
  let ovPolarCur = ovPolar
  let ovRadiusCur = ovRadius
  const ovTarget = new T.Vector3(OVERVIEW_VIEW.target.x, OVERVIEW_VIEW.target.y, OVERVIEW_VIEW.target.z)
  const ovTargetCur = ovTarget.clone()
  let ovIdle = 0
  // Short blend from the walking camera into the orbit on entry.
  let ovBlend = 1
  const ovBlendFromPos = new T.Vector3()
  const ovBlendFromQuat = new T.Quaternion()
  // Pinch zoom: second touch pointer on the canvas.
  let pinchPointerId: number | null = null
  let pinchX = 0
  let pinchY = 0
  let pinchDist = 0

  const stick = document.getElementById('stick')
  const stickKnob = document.getElementById('stickKnob')
  const btnCrouch = document.getElementById('btnCrouch')
  const btnMute = document.getElementById('btnMute')
  const btnRestart = document.getElementById('btnRestart')

  // --- Collision / boarding state (fed by setNpcPositions / setTrainState)
  let npcPositions: readonly { x: number; y: number; z: number; r?: number }[] = []
  let trainState: TrainState | null = null
  // Per-side runtime: phase clock + mirrored body offset (see TrainSideState).
  const sideRuntime: Record<BoardingSideId, { phase: TrainPhase; t: number; offsetZ: number }> = {
    a: { phase: 'idle', t: 0, offsetZ: 0 },
    b: { phase: 'idle', t: 0, offsetZ: 0 }
  }
  let aboard: BoardingSideId | null = null
  let aboardDoorZ = 0
  let aboardOffsetZ = 0
  // Fade-to-platform after riding a departing train one segment.
  let fadePhase: 'none' | 'out' | 'in' = 'none'
  let fadeT = 0

  const fadeEl = document.createElement('div')
  fadeEl.id = 'trainFade'
  fadeEl.style.cssText =
    'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:15'
  document.body.appendChild(fadeEl)

  const hintEl = document.createElement('div')
  hintEl.id = 'boardHint'
  hintEl.style.cssText =
    'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);' +
    'background:#0e171eb8;border:1px solid #ffffff30;border-radius:999px;box-shadow:0 4px 22px #0004;' +
    'backdrop-filter:blur(12px);color:#fff;font-size:13px;letter-spacing:.04em;padding:8px 16px;' +
    'pointer-events:none;opacity:0;transition:opacity .25s;white-space:nowrap;max-width:92vw;' +
    'overflow:hidden;text-overflow:ellipsis;z-index:11'
  document.body.appendChild(hintEl)
  let hintText = ''

  function setHint(text: string) {
    if (text === hintText) return
    hintText = text
    hintEl.textContent = text
    hintEl.style.opacity = text ? '1' : '0'
  }

  function clearBoarding() {
    aboard = null
    fadePhase = 'none'
    fadeT = 0
    fadeEl.style.opacity = '0'
    setHint('')
  }

  // Instant return to the platform beside the door the visitor boarded at.
  function returnToPlatform() {
    if (!aboard) return
    const g = BOARDING[aboard]
    pos.set(g.returnX, aboardDoorZ + 1.6)
    last.copy(pos)
    velocity.set(0, 0)
    floorY = smoothFloorY = 0
    height = 1.58 - 0.58 * crouch
    clearBoarding()
  }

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
    if (overview) {
      // Drag / pointer-lock / arrow keys orbit instead of looking:
      // right = view rotates right, up = camera sinks toward horizon.
      ovAz -= clamp(dx, -350, 350) * 0.003
      ovPolar = clamp(ovPolar - clamp(dy, -350, 350) * 0.003, OVERVIEW_VIEW.minPolar, OVERVIEW_VIEW.maxPolar)
      if (dx || dy) {
        ovIdle = 0
        ovBlend = 1
      }
      return
    }
    aim -= clamp(dx, -350, 350) * 0.00192
    tilt = clamp(tilt - clamp(dy, -350, 350) * 0.00192, -1.4, 1.4)
  }

  // Tell interact.ts the visitor body is being relocated by something
  // other than walking (teleport button/key, overview, restart), so a
  // sitting / lift / panel / escalator session cannot keep overriding
  // the camera from the old spot or yank the visitor back to it.
  // kind 'overview': interact settles the session into a standing pose
  // that becomes the overview return pose. kind 'teleport': the walker
  // has already moved; interact just drops the session.
  function dispatchRelocate(kind: 'teleport' | 'overview') {
    window.dispatchEvent(new CustomEvent('visitor-relocate', { detail: { kind } }))
  }

  function enterOverview() {
    if (overview) return
    // Step off a departing/dwelling train first: the return pose is the
    // platform beside the boarding door, never a moving train interior.
    if (aboard) returnToPlatform()
    clearBoarding()
    dispatchRelocate('overview')
    overview = true
    overviewSince = performance.now()
    ovAz = ovAzCur = OVERVIEW_VIEW.azimuth
    ovPolar = ovPolarCur = OVERVIEW_VIEW.polar
    ovRadius = ovRadiusCur = OVERVIEW_VIEW.radius
    ovTarget.set(OVERVIEW_VIEW.target.x, OVERVIEW_VIEW.target.y, OVERVIEW_VIEW.target.z)
    ovTargetCur.copy(ovTarget)
    ovIdle = 0
    ovBlend = 0
    ovBlendFromPos.copy(camera.position)
    ovBlendFromQuat.copy(camera.quaternion)
    velocity.set(0, 0)
    clear()
    document.body.classList.add('overview')
    ui.syncOverview?.(true)
    begin()
  }

  // Back to the exact walking pose saved on entry. If the era flipped to
  // 2126 while flying and the saved pose was street level (flooded), land
  // on the platform instead, same rule as cross().
  function exitOverview() {
    if (!overview) return
    overview = false
    pinchPointerId = null
    document.body.classList.remove('overview')
    ui.syncOverview?.(false)
    if (transit.future && floorY < -6.2) {
      teleport('platform')
      return
    }
    velocity.set(0, 0)
    height = floorY + 1.58 - 0.58 * crouch
    camera.position.set(pos.x, height, pos.y)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    ui.syncZone?.(pos.x, pos.y, floorY)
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
    pinchPointerId = null
    resetStick()
    velocity.set(0, 0)
  }

  function teleport(spotId: ZoneSpotId) {
    if (spotId === 'overview') {
      // The HUD button toggles: second press returns to the saved pose.
      if (overview) exitOverview()
      else enterOverview()
      return
    }
    if (transit.future && spotId === 'street') return
    dispatchRelocate('teleport')
    if (overview) {
      overview = false
      pinchPointerId = null
      document.body.classList.remove('overview')
      ui.syncOverview?.(false)
    }
    clearBoarding()
    const spot = TELEPORT_SPOTS[spotId]
    pos.set(spot.x, spot.z)
    last.copy(pos)
    velocity.set(0, 0)
    floorY = smoothFloorY = spot.y
    aim = yaw = spot.yaw
    tilt = pitch = spot.pitch
    height = floorY + 1.58 - 0.58 * crouch
    camera.position.set(pos.x, height, pos.y)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    ui.syncZone?.(pos.x, pos.y, floorY)
  }

  function restart() {
    teleport('platform')
    roll = cycle = weight = crouch = 0
    height = start.y + 1.58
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
      } else if (overview && pinchPointerId === null && event.pointerId !== lookPointerId) {
        // Second finger in overview: pinch zoom (orbit drag pauses).
        pinchPointerId = event.pointerId
        pinchX = event.clientX
        pinchY = event.clientY
        pinchDist = Math.hypot(pinchX - lookX, pinchY - lookY)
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
    if (event.pointerType !== 'touch') return
    if (event.pointerId === pinchPointerId) {
      pinchX = event.clientX
      pinchY = event.clientY
    } else if (event.pointerId === lookPointerId && pinchPointerId === null) {
      const dx = event.clientX - lookX
      const dy = event.clientY - lookY
      lookX = event.clientX
      lookY = event.clientY
      move(dx * 1.45, dy * 1.45)
      return
    } else if (event.pointerId === lookPointerId) {
      lookX = event.clientX
      lookY = event.clientY
    } else {
      return
    }
    if (overview && pinchPointerId !== null && pinchDist > 0) {
      const dist = Math.hypot(pinchX - lookX, pinchY - lookY)
      if (dist > 0) {
        ovRadius = clamp(
          (ovRadius * pinchDist) / dist,
          OVERVIEW_VIEW.minRadius,
          OVERVIEW_VIEW.maxRadius
        )
        pinchDist = dist
        ovIdle = 0
        ovBlend = 1
      }
    }
  })

  const endLook = (event: PointerEvent) => {
    if (event.pointerId === lookPointerId) lookPointerId = null
    if (event.pointerId === pinchPointerId) pinchPointerId = null
  }

  // Wheel zoom, overview only; walking keeps the page's native behaviour.
  canvas.addEventListener(
    'wheel',
    event => {
      if (!overview) return
      event.preventDefault()
      const scale = Math.exp(clamp(event.deltaY, -240, 240) * 0.0016)
      ovRadius = clamp(ovRadius * scale, OVERVIEW_VIEW.minRadius, OVERVIEW_VIEW.maxRadius)
      ovIdle = 0
      ovBlend = 1
    },
    { passive: false }
  )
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
    // Era change while aboard: step back onto the platform first so 2126
    // starts from the same place as a normal platform visit.
    if (aboard) returnToPlatform()
    ui.acknowledgeTravel()
    begin()
    transit.travel()
    // Overview survives the era flip (2126 aerial works too); the saved
    // street-level pose is swapped for the platform on exit instead.
    if (!overview && transit.future && floorY < -6.2) {
      teleport('platform')
    }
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

  const TIME_CYCLE: TimeOfDay[] = ['morning', 'sunset', 'night']

  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !document.body.classList.contains('ready')) return
    // Overview zoom keys are hold-to-zoom, so repeats still register.
    if (overview && /^(Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) {
      e.preventDefault()
      keys.add(e.code)
      ovIdle = 0
      return
    }
    if (e.repeat) return
    if (e.code === 'Digit9') {
      if (overview) exitOverview()
      else enterOverview()
      return
    }
    if (e.code === 'KeyG') {
      ui.toggleMap?.()
      return
    }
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
    if (!transit.future && e.code === 'Digit1') {
      onTimeShortcut?.('morning')
      return
    }
    if (!transit.future && e.code === 'Digit2') {
      onTimeShortcut?.('sunset')
      return
    }
    if (!transit.future && e.code === 'Digit3') {
      onTimeShortcut?.('night')
      return
    }
    if (!transit.future && e.code === 'KeyL') {
      const next = TIME_CYCLE[(TIME_CYCLE.indexOf(currentTimeOfDay.value) + 1) % TIME_CYCLE.length]
      onTimeShortcut?.(next)
      return
    }
    if (e.code === 'Digit5') {
      teleport('platform')
      return
    }
    if (e.code === 'Digit6') {
      teleport('concourse')
      return
    }
    if (e.code === 'Digit7') {
      teleport('skybridge')
      return
    }
    if (e.code === 'Digit8') {
      teleport('street')
      return
    }
    if (e.code === 'Escape') {
      // In overview Esc first drops back to the saved walking pose.
      // (With pointer lock the browser eats Esc to unlock; press again,
      // or use 9 / the HUD button.)
      if (overview) exitOverview()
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

  ;(window as unknown as { __setPose?: (x: number, z: number, y: number, p: number, floor?: number) => void }).__setPose = (
    x: number,
    z: number,
    newYaw: number,
    newPitch: number,
    newFloor?: number
  ) => {
    // External pose sets (QA scripts) leave overview; interact.ts glide
    // finishes (stand up / lift exit) landing within ~1s of entering
    // overview must not cancel it, they only move the return pose.
    if (overview && performance.now() - overviewSince > 1200) {
      overview = false
      pinchPointerId = null
      document.body.classList.remove('overview')
      ui.syncOverview?.(false)
    }
    clearBoarding()
    pos.set(x, z)
    last.copy(pos)
    velocity.set(0, 0)
    if (typeof newFloor === 'number') {
      floorY = smoothFloorY = newFloor
    }
    aim = yaw = newYaw
    tilt = pitch = newPitch
    height = floorY + 1.58
    camera.position.set(x, height, z)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    ui.syncZone?.(x, z, floorY)
  }

  // Position-only sync for interact.ts sessions that own the camera
  // (elevator cabin): keeps the walker body, realtime pose and NPC
  // steering at the cabin instead of wherever the visitor boarded,
  // without touching look direction or velocity.
  ;(window as unknown as { __syncPose?: (x: number, z: number, floor?: number) => void }).__syncPose = (
    x: number,
    z: number,
    newFloor?: number
  ) => {
    pos.set(x, z)
    last.copy(pos)
    if (typeof newFloor === 'number') floorY = smoothFloorY = newFloor
  }

  // Small positional nudge that preserves velocity/input: escalator
  // carry in interact.ts adds its belt motion on top of whatever the
  // visitor is doing (standing, walking with or against the belt)
  // instead of resetting the pose every frame and eating their input.
  ;(window as unknown as { __nudgePose?: (dx: number, dz: number) => void }).__nudgePose = (
    dx: number,
    dz: number
  ) => {
    pos.x += dx
    pos.y += dz
    last.copy(pos)
  }

  // Mirror of train.ts motion constants (ARRIVE/DEPART 8s, 190m approach,
  // smootherstep easing) used only when the coordinator does not supply
  // offsetZ. Phase-clock alignment matches stepDirectionTrain: the frame a
  // train starts arriving its phaseTime is already dt; the frame it starts
  // departing its travel is still 0.
  function smootherstep01(v: number) {
    const x = clamp(v, 0, 1)
    return x * x * x * (x * (x * 6 - 15) + 10)
  }

  function updateTrainRuntime(dt: number): TrainNavState | undefined {
    if (!trainState || transit.future) return undefined
    const out: TrainNavState = {}
    const sides: [BoardingSideId, TrainSideState, 1 | -1][] = [
      ['a', trainState.benThanh, -1], // ke 2 departs toward -Z
      ['b', trainState.suoiTien, 1] // ke 3 departs toward +Z
    ]
    for (const [side, state, sign] of sides) {
      const rt = sideRuntime[side]
      if (state.phase !== rt.phase) {
        rt.phase = state.phase
        rt.t = state.phase === 'arriving' ? dt : 0
      } else {
        rt.t += dt
      }
      if (typeof state.offsetZ === 'number') {
        rt.offsetZ = state.offsetZ
      } else if (state.phase === 'arriving') {
        rt.offsetZ = sign * -190 * (1 - smootherstep01(rt.t / 8))
      } else if (state.phase === 'departing') {
        rt.offsetZ = sign * 190 * smootherstep01(rt.t / 8)
      } else {
        rt.offsetZ = 0
      }
      out[side] = { doorOpen: state.doorOpen, offsetZ: rt.offsetZ, present: state.phase !== 'idle' }
    }

    if (aboard) {
      const rt = sideRuntime[aboard]
      // Ride along: carry the visitor with the departing train body. The
      // train peaks at ~44.5 m/s, so at a 72ms frame the body legitimately
      // moves ~3.2m; only a jump beyond what the train can travel in dt
      // (a resync teleporting it away) must not yank the camera — the
      // fade below handles that return instead.
      const dz = rt.offsetZ - aboardOffsetZ
      if (Math.abs(dz) <= 46 * dt + 0.05) pos.y += dz
      aboardOffsetZ = rt.offsetZ
      const phase = aboard === 'a' ? trainState.benThanh.phase : trainState.suoiTien.phase
      if (fadePhase === 'none' && (phase === 'idle' || (phase === 'departing' && rt.t >= 2.6))) {
        // Rode one segment (or the train was resynced away): fade back to
        // the platform beside the boarding door.
        fadePhase = 'out'
        fadeT = 0
      }
    }
    return out
  }

  function updateFade(dt: number) {
    if (fadePhase === 'out') {
      fadeT += dt / 0.45
      fadeEl.style.opacity = String(Math.min(1, fadeT))
      if (fadeT >= 1) {
        returnToPlatform()
        fadePhase = 'in'
        fadeT = 0
        fadeEl.style.opacity = '1'
      }
    } else if (fadePhase === 'in') {
      fadeT += dt / 0.45
      fadeEl.style.opacity = String(Math.max(0, 1 - fadeT))
      if (fadeT >= 1) {
        fadePhase = 'none'
        fadeEl.style.opacity = '0'
      }
    }
  }

  function updateBoardingHint() {
    const en = document.documentElement.lang === 'en'
    if (fadePhase !== 'none' || transit.future || !trainState) {
      setHint('')
      return
    }
    if (aboard) {
      const phase = aboard === 'a' ? trainState.benThanh.phase : trainState.suoiTien.phase
      setHint(
        phase === 'departing'
          ? en
            ? 'Train departing…'
            : 'Tàu đang rời ga…'
          : en
            ? "You're on board — step out if you're not travelling"
            : 'Đang trên tàu — bước ra nếu chưa muốn đi'
      )
      return
    }
    if (Math.abs(floorY) < 0.8) {
      for (const side of ['a', 'b'] as const) {
        const state = side === 'a' ? trainState.benThanh : trainState.suoiTien
        if (state.phase !== 'dwelling' || state.doorOpen < DOOR_PASS_OPEN) continue
        const g = BOARDING[side]
        const fromPsd = g.platformDir * (pos.x - g.psdX)
        if (fromPsd < 0 || fromPsd > 1.7) continue
        if (TRAIN_DOOR_ZS.some(dz => Math.abs(pos.y - dz) < 1.5)) {
          setHint(en ? 'Doors open — step through to board' : 'Cửa đang mở — bước qua để lên tàu')
          return
        }
      }
    }
    setHint('')
  }

  // Orbit camera update; returns 0 (no head-bob speed for motion blur).
  // WASD / stick pan the orbit target slowly around the station (Shift =
  // faster), +/- zoom, idle >10s starts a very slow auto-orbit that any
  // input stops. Train/NPC simulation keeps running in main.ts; boarding
  // state is untouched because the visitor body never moves up here.
  function stepOverview(dt: number) {
    move(850 * dt * (down('ArrowRight') - down('ArrowLeft')), 620 * dt * (down('ArrowDown') - down('ArrowUp')))
    const strafe = clamp(down('KeyD') - down('KeyA') + stickX, -1, 1)
    const forward = clamp(down('KeyW') - down('KeyS') + stickY, -1, 1)
    const zoomIn = down('Equal') + down('NumpadAdd')
    const zoomOut = down('Minus') + down('NumpadSubtract')
    if (zoomIn || zoomOut) {
      ovRadius = clamp(
        ovRadius * Math.exp((zoomOut - zoomIn) * dt * 1.1),
        OVERVIEW_VIEW.minRadius,
        OVERVIEW_VIEW.maxRadius
      )
      ovIdle = 0
      ovBlend = 1
    }
    if (strafe || forward) {
      const fast = down('ShiftLeft') || down('ShiftRight')
      const speed = (fast ? 42 : 16) * dt
      // Camera-relative ground plane: forward points from camera to target.
      const fx = -Math.sin(ovAz)
      const fz = -Math.cos(ovAz)
      const rx = -fz
      const rz = fx
      ovTarget.x += (fx * forward + rx * strafe) * speed
      ovTarget.z += (fz * forward + rz * strafe) * speed
      // Stay around the station: clamp pan to a 115m disc on its centre.
      const dx = ovTarget.x - OVERVIEW_VIEW.target.x
      const dz = ovTarget.z - OVERVIEW_VIEW.target.z
      const d = Math.hypot(dx, dz)
      if (d > 115) {
        ovTarget.x = OVERVIEW_VIEW.target.x + (dx / d) * 115
        ovTarget.z = OVERVIEW_VIEW.target.z + (dz / d) * 115
      }
      ovIdle = 0
      ovBlend = 1
    } else {
      ovIdle += dt
      if (ovIdle > 10) ovAz += dt * 0.02
    }

    // Damped orbit state (azimuth takes the shortest wrap).
    const azDelta = Math.atan2(Math.sin(ovAz - ovAzCur), Math.cos(ovAz - ovAzCur))
    ovAzCur += azDelta * (1 - Math.exp(-7 * dt))
    ovPolarCur = damp(ovPolarCur, ovPolar, 7, dt)
    ovRadiusCur = damp(ovRadiusCur, ovRadius, 7, dt)
    ovTargetCur.x = damp(ovTargetCur.x, ovTarget.x, 6, dt)
    ovTargetCur.z = damp(ovTargetCur.z, ovTarget.z, 6, dt)

    const sinPolar = Math.sin(ovPolarCur)
    camera.position.set(
      ovTargetCur.x + ovRadiusCur * sinPolar * Math.sin(ovAzCur),
      ovTargetCur.y + ovRadiusCur * Math.cos(ovPolarCur),
      ovTargetCur.z + ovRadiusCur * sinPolar * Math.cos(ovAzCur)
    )
    // Never sink into the canopy at close radius + low angle.
    if (camera.position.y < 17) camera.position.y = 17
    camera.lookAt(ovTargetCur)

    if (ovBlend < 1) {
      ovBlend = Math.min(1, ovBlend + dt / 0.95)
      const k = smootherstep01(ovBlend)
      camera.position.lerpVectors(ovBlendFromPos, camera.position.clone(), k)
      camera.quaternion.slerpQuaternions(ovBlendFromQuat, camera.quaternion.clone(), k)
    }
    setHint('')
    audio.position(ovTargetCur.x, ovTargetCur.z, ovAzCur + Math.PI)
    return 0
  }

  return {
    teleport,
    isOverview: () => overview,
    setNpcPositions(list: readonly NpcPosition[]) {
      npcPositions = list.map(n =>
        'position' in n
          ? { x: n.position.x, y: n.position.y, z: n.position.z, r: n.radius }
          : n
      )
    },
    getPosition: () => ({ x: pos.x, y: floorY, z: pos.y }),
    // Full pose for the realtime person model other visitors see.
    getPose: () => ({
      x: pos.x,
      y: floorY,
      z: pos.y,
      yaw,
      pitch,
      crouch,
      overview,
      aboard: aboard !== null,
      speed: lastSpeed
    }),
    setTrainState(state: TrainState) {
      trainState = state
    },
    isAboard: () => aboard,
    step(dtRaw: number, t: number) {
      // Clamp the physics dt: main.ts already caps at 72ms, but a hitch
      // or a hidden-tab resume must not turn into a multi-metre stride
      // (nav substeps stop tunneling either way; this keeps velocity,
      // head-bob and train carry sane). No jump: this is a station
      // visitor, and every edge that could be fallen from is railed,
      // glazed or zone-clamped, so there is no free-fall state to model;
      // step-downs are capped by nav MAX_STEP_Y and smoothed below.
      const dt = clamp(dtRaw, 0, 0.1)
      if (dt <= 0) return weight
      if (overview) { lastSpeed = 0; return stepOverview(dt) }
      const time = transit.seconds
      move(850 * dt * (down('ArrowRight') - down('ArrowLeft')), 620 * dt * (down('ArrowDown') - down('ArrowUp')))
      const strafe = clamp(down('KeyD') - down('KeyA') + stickX, -1, 1)
      const forward = clamp(down('KeyW') - down('KeyS') + stickY, -1, 1)
      const stickMag = Math.hypot(stickX, stickY)

      yaw = damp(yaw, aim, 26, dt)
      pitch = damp(pitch, tilt, 25, dt)
      crouch = damp(crouch, Math.max(down('KeyC'), crouchToggle ? 1 : 0), 10, dt)
      const fast = down('ShiftLeft') || down('ShiftRight') || stickMag > 0.85
      // Pace: brisk walk 1.9, jog 3.5 on the flat. Crouching caps at a
      // shuffle even with Shift held, and stairs/escalators (grade ~0.45,
      // street stairs ~0.62) slow the horizontal pace to a climb.
      const grade = slopeGradeAt(pos.x, pos.y, floorY, transit.future)
      let pace = ((fast ? 3.5 : 1.9) * (1 - crouch * 0.56)) / (1 + 1.4 * grade)
      if (crouch > 0.5) pace = Math.min(pace, 1.1)
      const moveScale = Math.min(1, Math.hypot(strafe, forward))
      const sin = Math.sin(yaw)
      const cos = Math.cos(yaw)
      target.set(strafe * cos - forward * sin, -forward * cos - strafe * sin)
      if (target.lengthSq() > 0) target.normalize().multiplyScalar(pace * moveScale)
      velocity.lerp(target, 1 - Math.exp(-dt * (target.lengthSq() ? 10 : 14)))

      const trainNav = updateTrainRuntime(dt)
      updateFade(dt)
      if (fadePhase === 'out') velocity.set(0, 0)

      last.copy(pos)
      const nextX = pos.x + velocity.x * dt
      const nextZ = pos.y + velocity.y * dt
      const solved = resolveWalkStep(last.x, last.y, floorY, nextX, nextZ, 0.36, transit.future, {
        circles: npcPositions,
        train: trainNav
      })
      pos.set(solved.x, solved.z)
      floorY = solved.y
      smoothFloorY = damp(smoothFloorY, floorY, 24, dt)

      // Boarding / alighting detection from the resolved position.
      if (!transit.future && trainState) {
        if (aboard) {
          const g = BOARDING[aboard]
          if (g.platformDir * (pos.x - g.psdX) > 0.05) aboard = null
        } else {
          const side = trainInteriorAt(pos.x, pos.y, trainNav)
          if (side) {
            const phase = side === 'a' ? trainState.benThanh.phase : trainState.suoiTien.phase
            if (phase === 'dwelling' || phase === 'departing') {
              aboard = side
              aboardOffsetZ = sideRuntime[side].offsetZ
              aboardDoorZ = TRAIN_DOOR_ZS.reduce((best, dz) =>
                Math.abs(pos.y - aboardOffsetZ - dz) < Math.abs(pos.y - aboardOffsetZ - best) ? dz : best
              )
            }
          }
        }
      }
      updateBoardingHint()

      const traveled = pos.distanceTo(last)
      const speed = traveled / Math.max(0.0001, dt)
      lastSpeed = speed
      const stride = 0.64 + 0.085 * speed
      const old = Math.floor(cycle / Math.PI)
      cycle += (traveled * Math.PI) / stride
      if (Math.floor(cycle / Math.PI) !== old) {
        const side = old % 2 ? 0.11 : -0.11
        const fx = pos.x + side * cos - 0.17 * sin
        const fz = pos.y - side * sin - 0.17 * cos
        const onUpperPlat = Math.abs(floorY) < 0.8
        const wet = transit.age.value > 0.5 && onUpperPlat ? puddleWetFraction(fx, fz) : 0
        if (wet > 0) splash(fx, fz, t)
        audio.step(speed, Math.abs(pos.x) > 2.95, wet)
      }

      ui.syncZone?.(pos.x, pos.y, floorY)
      audio.position(pos.x, pos.y, yaw)
      weight = damp(weight, clamp(speed / 1.7, 0, 1.35), 12, dt)
      const shift = Math.sin(cycle)
      const bob = -Math.cos(cycle * 2)
      const sway = weight * 0.038 * shift + 0.002 * Math.sin(t * 1.4)
      const breath = 0.0038 * Math.sin(t * 1.74)
      const y = smoothFloorY + 1.58 - 0.58 * crouch + weight * (bob * 0.025 + Math.sin(cycle * 4) * 0.004) + breath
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
}
