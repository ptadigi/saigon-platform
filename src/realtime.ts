import * as T from 'three'
import { clampPsdLine, pushOutOfObstacles } from './life'
import { TRAIN_DOOR_ZS } from './nav'
import { PeopleModels, type PeopleClaim, type PeoplePose } from './peopleModels'

// Realtime visitors: every connected visitor is a FULL 3D person model in
// the station (head, torso, swinging arms/legs — same visual language as
// the NPC passengers), animated from the pose state they broadcast
// (stand/walk/run/crouch/sit/aboard/overview). The name over the head is
// only a label. Shirt colour + hair style differ per visitor.
//
// Transport: one WebSocket to /realtime on the same origin (OpenResty
// proxies to server/realtime.mjs). State is sent 10x/s and interpolated
// locally. If the server is absent/down the page simply runs solo and
// retries quietly in the background. See docs/REALTIME.md.

export type VisitorPose = 'stand' | 'walk' | 'run' | 'crouch' | 'sit' | 'aboard' | 'overview'
export interface VisitorState {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  speed: number
  pose: VisitorPose
  zone: string
  era: 2026 | 2126
}
export interface RealtimeHandle {
  update(dt: number, localEra: 2026 | 2126): void
  /** Colliders for peers in the same era, for walk.ts body collision. */
  colliders(localEra: 2026 | 2126): { x: number; y: number; z: number; r: number }[]
  /** First visit: suggest choosing a display name (non-blocking card). */
  maybePromptName(): void
  readonly count: number
  readonly connected: boolean
}

const MAX_PEERS = 100
const SEND_INTERVAL = 0.1 // 10 Hz
const NAME_KEY = 'saigon.visitorName'
const ENABLED_KEY = 'saigon.realtimeEnabled'
const SKIN = [0xf2c79b, 0xe8b088, 0xd99a6c, 0xc47e52, 0xf6d3ae]
const PANTS = [0x2f3a4a, 0x3b3f46, 0x5b4636, 0x243b53, 0x4a4a42, 0x6b4f71]
const HAIR_COLORS = [0x1c1410, 0x2d1d12, 0x3d2a18, 0x111111, 0x54371e]


// ---------------------------------------------------------------------------
// Peer render physics (pure, unit-tested in scripts/test-physics-people.mjs).
// Broadcast state arrives at 10 Hz; the render body chases it with a capped
// speed so a lag spike or zone jump cannot slide a person through walls at
// 12 m/s (the old exponential chase), and snaps outright on teleports.
// ---------------------------------------------------------------------------

export interface PeerRenderPos {
  x: number
  y: number
  z: number
}

/** True when the render body should teleport to the state, not slide. */
export function peerSnapNeeded(
  prev: PeerRenderPos & { zone?: string; era?: number; pose?: string },
  state: VisitorState
): boolean {
  const dx = state.x - prev.x
  const dz = state.z - prev.z
  if (Math.hypot(dx, dz) > 2.6) return true // teleport / zone jump / long lag
  if (Math.abs(state.y - prev.y) > 1.6) return true // floor jump (lift ride is gradual)
  if (prev.zone !== undefined && prev.zone !== state.zone && Math.hypot(dx, dz) > 1.1) return true
  if (prev.pose === 'overview' && state.pose !== 'overview' && Math.hypot(dx, dz) > 1.1) return true
  return false
}

/**
 * One interpolation step toward the broadcast state. Horizontal speed is
 * capped at a plausible multiple of the peer's own reported speed (run
 * pace 3.5 m/s in walk.ts), vertical at lift/escalator pace, so corner
 * cutting through PSD glass / columns is bounded and then clamped.
 */
export function peerStep(
  prev: PeerRenderPos,
  state: VisitorState,
  dt: number
): PeerRenderPos & { speed: number } {
  const dtC = Math.max(0, Math.min(dt, 0.1))
  const dx = state.x - prev.x
  const dz = state.z - prev.z
  const dist = Math.hypot(dx, dz)
  // Exponential chase (lag ~80ms) but never faster than the body can move.
  const k = 1 - Math.exp(-12 * dtC)
  const maxSpeed = Math.max(1.7, Math.min(4.6, state.speed * 1.45 + 0.55))
  let step = dist * k
  const cap = maxSpeed * dtC
  if (step > cap) step = cap
  if (step > dist) step = dist
  const nx = dist > 0.0001 ? prev.x + (dx / dist) * step : state.x
  const nz = dist > 0.0001 ? prev.z + (dz / dist) * step : state.z
  const dy = state.y - prev.y
  const maxDy = 1.6 * dtC // lift cabin 1.15 m/s, escalator slope ~0.23 m/s
  const ny = prev.y + Math.max(-maxDy, Math.min(maxDy, dy * k + Math.sign(dy) * Math.min(Math.abs(dy), 0.35 * dtC)))
  return { x: nx, y: ny, z: nz, speed: dtC > 0 ? step / dtC : 0 }
}

/** Push render bodies apart so two visitors never occupy the same spot. */
export function separatePeers(
  bodies: { x: number; y: number; z: number; era: number }[],
  minDist = 0.62
): void {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const b = bodies[j]
      if (a.era !== b.era || Math.abs(a.y - b.y) > 1.3) continue
      let dx = b.x - a.x
      let dz = b.z - a.z
      let dist = Math.hypot(dx, dz)
      if (dist >= minDist) continue
      if (dist < 0.001) {
        dx = 1
        dz = 0
        dist = 1
      }
      const push = (minDist - dist) / 2
      const nx = dx / dist
      const nz = dz / dist
      a.x -= nx * push
      a.z -= nz * push
      b.x += nx * push
      b.z += nz * push
    }
  }
}

interface Peer {
  id: string
  name: string
  shirt: number
  hair: string
  slot: number
  state: VisitorState | null
  // Render (interpolated) transform + gait phase.
  x: number
  y: number
  z: number
  yaw: number
  phase: number
  /** Smoothed gait amplitude / hip height / render speed (no pose snaps). */
  amp: number
  hip: number
  renderSpeed: number
  prevZone: string
  prevPose: string
  prevX: number
  prevZ: number
  seen: boolean
  sprites: T.Sprite[]
}

function nameSprite(name: string): T.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 80
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
  )
  sprite.scale.set(1.7, 0.425, 1)
  sprite.userData.redraw = (label: string) => {
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.font = '700 34px system-ui, sans-serif'
    const w = Math.min(canvas.width - 16, ctx.measureText(label).width + 36)
    const x0 = (canvas.width - w) / 2
    ctx.fillStyle = 'rgba(8,18,26,0.72)'
    ctx.beginPath()
    ctx.roundRect(x0, 14, w, 52, 26)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,206,145,0.85)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#fff9eb'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, canvas.width / 2, 41, w - 24)
    texture.needsUpdate = true
  }
  ;(sprite.userData.redraw as (s: string) => void)(name)
  return sprite
}

// One instanced body-part set per scene (2026 present + 2126 future share
// peer data; a peer renders in the scene matching their era).
interface BodySet {
  group: T.Group
  parts: Record<string, T.InstancedMesh>
}

function makeBodySet(): BodySet {
  const group = new T.Group()
  group.name = 'realtime-visitors'
  const cloth = new T.MeshStandardMaterial({ roughness: 0.85, metalness: 0 })
  const skin = new T.MeshStandardMaterial({ roughness: 0.7, metalness: 0 })
  const hairMat = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
  const pants = new T.MeshStandardMaterial({ roughness: 0.9, metalness: 0 })
  const defs: Record<string, [T.BufferGeometry, T.Material]> = {
    torso: [new T.BoxGeometry(0.42, 0.62, 0.24), cloth],
    head: [new T.SphereGeometry(0.135, 18, 14), skin],
    hairShort: [new T.SphereGeometry(0.142, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat],
    hairLong: [new T.BoxGeometry(0.3, 0.52, 0.16), hairMat],
    hairCap: [new T.CylinderGeometry(0.15, 0.155, 0.09, 18), cloth],
    hairBun: [new T.SphereGeometry(0.085, 14, 10), hairMat],
    upperArmL: [new T.BoxGeometry(0.11, 0.34, 0.11), cloth],
    upperArmR: [new T.BoxGeometry(0.11, 0.34, 0.11), cloth],
    forearmL: [new T.BoxGeometry(0.095, 0.32, 0.095), skin],
    forearmR: [new T.BoxGeometry(0.095, 0.32, 0.095), skin],
    thighL: [new T.BoxGeometry(0.15, 0.44, 0.16), pants],
    thighR: [new T.BoxGeometry(0.15, 0.44, 0.16), pants],
    shinL: [new T.BoxGeometry(0.12, 0.42, 0.13), pants],
    shinR: [new T.BoxGeometry(0.12, 0.42, 0.13), pants]
  }
  const parts: Record<string, T.InstancedMesh> = {}
  const zero = new T.Matrix4().makeScale(0, 0, 0)
  for (const [key, [geo, mat]] of Object.entries(defs)) {
    const mesh = new T.InstancedMesh(geo, mat, MAX_PEERS)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    for (let i = 0; i < MAX_PEERS; i++) mesh.setMatrixAt(i, zero)
    parts[key] = mesh
    group.add(mesh)
  }
  return { group, parts }
}

const dummy = new T.Object3D()
const tmpColor = new T.Color()

function setPart(
  set: BodySet,
  key: string,
  slot: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz = 0,
  scale = 1
) {
  dummy.position.set(x, y, z)
  dummy.rotation.set(rx, ry, rz)
  dummy.scale.setScalar(scale)
  dummy.updateMatrix()
  set.parts[key].setMatrixAt(slot, dummy.matrix)
}

// Pose one full person model. Local frame: facing -Z rotated by yaw around
// the peer position; hip height drives crouch/sit, gait phase drives limbs.
function posePeer(set: BodySet, peer: Peer, visible: boolean) {
  const slot = peer.slot
  if (!visible || !peer.state) {
    for (const mesh of Object.values(set.parts)) {
      dummy.position.set(0, -100, 0)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      mesh.setMatrixAt(slot, dummy.matrix)
    }
    return
  }
  const pose = peer.state.pose
  const moving = pose === 'walk' || pose === 'run'
  // peer.amp / peer.hip are smoothed in update(): legs and hip height ease
  // between stand/walk/run/sit/crouch instead of snapping mid-stride.
  const swing = Math.sin(peer.phase) * peer.amp
  const bob = Math.abs(Math.cos(peer.phase)) * peer.amp * 0.035
  const hipY = peer.hip + bob
  const lean = pose === 'run' ? 0.22 : pose === 'crouch' ? 0.35 : pose === 'sit' ? 0.08 : 0.03
  const yaw = peer.yaw
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  // Local (right, up, forward=-Z) -> world offset.
  const at = (right: number, up: number, fwd: number): [number, number, number] => [
    peer.x + right * cos - fwd * sin,
    peer.y + up,
    peer.z - right * sin - fwd * cos
  ]
  const P = (key: string, right: number, up: number, fwd: number, rx: number, rz = 0, scale = 1) => {
    const [x, y, z] = at(right, up, fwd)
    setPart(set, key, slot, x, y, z, rx, yaw, rz, scale)
  }

  // Torso + head (pitch nod follows the visitor's look pitch lightly).
  P('torso', 0, hipY + 0.31, 0, lean)
  const headY = hipY + 0.78
  const headFwd = Math.sin(lean) * 0.35
  P('head', 0, headY, headFwd, lean + peer.state.pitch * 0.45)
  // Hair styles; hide the others with scale 0.
  const hair = peer.hair
  P('hairShort', 0, headY + 0.025, headFwd - 0.012, lean, 0, hair === 'short' || hair === 'bun' ? 1 : 0)
  P('hairLong', 0, headY - 0.16, headFwd - 0.1, lean * 0.6, 0, hair === 'long' ? 1 : 0)
  P('hairCap', 0, headY + 0.085, headFwd, lean, 0, hair === 'cap' ? 1 : 0)
  P('hairBun', 0, headY + 0.1, headFwd - 0.12, 0, 0, hair === 'bun' ? 1 : 0)

  // Arms: shoulder pivots, opposite swing to legs; sit/crouch rest forward.
  for (const side of [-1, 1] as const) {
    const armSwing = moving ? swing * side : pose === 'sit' ? -0.5 : pose === 'crouch' ? -0.7 : -0.06
    const shoulderY = hipY + 0.56
    const upperLen = 0.34
    const foreLen = 0.32
    const elbowBend = moving ? 0.5 + Math.max(0, -armSwing) * 0.5 : pose === 'sit' ? 0.9 : 0.25
    const ux = side * 0.27
    const uy = shoulderY - Math.cos(armSwing) * upperLen * 0.5
    const uf = Math.sin(armSwing) * upperLen * 0.5 + headFwd * 0.5
    P(side < 0 ? 'upperArmL' : 'upperArmR', ux, uy, uf, -armSwing, side * 0.08)
    const elbowY = shoulderY - Math.cos(armSwing) * upperLen
    const elbowF = Math.sin(armSwing) * upperLen + headFwd * 0.5
    const foreAngle = armSwing + elbowBend
    P(
      side < 0 ? 'forearmL' : 'forearmR',
      ux,
      elbowY - Math.cos(foreAngle) * foreLen * 0.5,
      elbowF + Math.sin(foreAngle) * foreLen * 0.5,
      -foreAngle,
      side * 0.05
    )
  }
  // Legs: thigh/shin with knee bend; sit = thighs horizontal, shins down.
  for (const side of [-1, 1] as const) {
    const legSwing = moving ? -swing * side : 0
    const thighLen = 0.44
    const shinLen = 0.42
    const lx = side * 0.11
    if (pose === 'sit') {
      // Seat shell top is ~0.45m (station.ts bench): thigh underside rests
      // on it, shin hangs to a sole ~0.03m off the floor.
      P(side < 0 ? 'thighL' : 'thighR', lx, hipY - 0.02, 0.2, Math.PI / 2 - 0.12)
      P(side < 0 ? 'shinL' : 'shinR', lx, hipY - 0.3, 0.4, 0.1)
    } else if (pose === 'crouch') {
      P(side < 0 ? 'thighL' : 'thighR', lx, hipY - 0.14, 0.14, 1.15)
      P(side < 0 ? 'shinL' : 'shinR', lx, 0.22, -0.06, -0.35)
    } else {
      const kneeBend = moving ? Math.max(0, Math.sin(peer.phase + (side < 0 ? 0 : Math.PI))) * 0.7 : 0.04
      const kneeY = hipY - Math.cos(legSwing) * thighLen
      const kneeF = Math.sin(legSwing) * thighLen
      P(
        side < 0 ? 'thighL' : 'thighR',
        lx,
        hipY - Math.cos(legSwing) * thighLen * 0.5,
        Math.sin(legSwing) * thighLen * 0.5,
        -legSwing
      )
      const shinAngle = legSwing - kneeBend
      P(
        side < 0 ? 'shinL' : 'shinR',
        lx,
        kneeY - Math.cos(shinAngle) * shinLen * 0.5,
        kneeF + Math.sin(shinAngle) * shinLen * 0.5,
        -shinAngle
      )
    }
  }
}

export function createRealtime(
  presentScene: T.Scene,
  futureScene: T.Scene,
  getLocalState: () => VisitorState
): RealtimeHandle {
  const present = makeBodySet()
  const future = makeBodySet()
  presentScene.add(present.group)
  futureScene.add(future.group)
  // Real rigged models for the nearest visitors in each era (LOD over the
  // instanced bodies, which remain the far fallback).
  const coarsePointer =
    typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const presentModels = new PeopleModels(presentScene, coarsePointer ? 10 : 16, 42)
  const futureModels = new PeopleModels(futureScene, coarsePointer ? 10 : 16, 42)

  const peers = new Map<string, Peer>()
  const freeSlots: number[] = Array.from({ length: MAX_PEERS }, (_, i) => MAX_PEERS - 1 - i)
  let socket: WebSocket | null = null
  let connected = false
  let count = 0
  let selfId = ''
  let reconnectTimer = 0
  let reconnectDelay = 1000
  let sendAcc = 0
  let pingAcc = 0
  let enabled = true
  try {
    enabled = localStorage.getItem(ENABLED_KEY) !== '0'
    if (new URLSearchParams(location.search).get('realtime') === 'off') enabled = false
  } catch { /* storage unavailable: default on */ }
  let myName = ''
  try {
    myName = localStorage.getItem(NAME_KEY) || ''
  } catch { /* ignore */ }

  // --- HUD (elements live in index.html) -----------------------------------
  const countEl = document.getElementById('mpCount')
  const toggleBtn = document.getElementById('mpToggle') as HTMLButtonElement | null
  const nameBtn = document.getElementById('mpName') as HTMLButtonElement | null
  const panel = document.getElementById('namePanel')
  const input = document.getElementById('nameInput') as HTMLInputElement | null
  const saveBtn = document.getElementById('nameSave') as HTMLButtonElement | null
  const skipBtn = document.getElementById('nameSkip') as HTMLButtonElement | null
  const vi = () => document.documentElement.lang !== 'en'

  function syncHud() {
    if (countEl) {
      countEl.textContent = !enabled
        ? vi() ? 'Một mình' : 'Solo'
        : connected
          ? vi() ? `${count} người trong ga` : `${count} in station`
          : vi() ? 'Đang nối…' : 'Connecting…'
    }
    toggleBtn?.setAttribute('aria-pressed', String(enabled))
    if (nameBtn) nameBtn.textContent = myName || (vi() ? 'Đặt tên' : 'Set name')
  }

  function openNamePanel() {
    if (!panel || !input) return
    input.value = myName
    panel.classList.add('show')
    panel.setAttribute('aria-hidden', 'false')
    if (document.pointerLockElement) document.exitPointerLock()
    setTimeout(() => input.focus(), 30)
  }
  function closeNamePanel() {
    panel?.classList.remove('show')
    panel?.setAttribute('aria-hidden', 'true')
  }
  function saveName() {
    const value = (input?.value || '').trim().slice(0, 24)
    if (value) {
      myName = value
      try {
        localStorage.setItem(NAME_KEY, value)
      } catch { /* ignore */ }
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ t: 'name', name: value }))
      }
    }
    closeNamePanel()
    syncHud()
  }
  saveBtn?.addEventListener('click', saveName)
  skipBtn?.addEventListener('click', closeNamePanel)
  nameBtn?.addEventListener('click', openNamePanel)
  panel?.addEventListener(
    'keydown',
    e => {
      // Typing a name must never drive the walker (WASD/1-3/T...).
      e.stopPropagation()
      if (e.code === 'Enter') saveName()
      if (e.code === 'Escape') closeNamePanel()
    },
    true
  )
  toggleBtn?.addEventListener('click', () => {
    enabled = !enabled
    try {
      localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0')
    } catch { /* ignore */ }
    if (enabled) connect()
    else disconnect()
    syncHud()
  })

  function addPeer(raw: { id: string; name: string; shirt: number; hair: string; state: VisitorState | null }) {
    if (peers.has(raw.id) || raw.id === selfId) return
    const slot = freeSlots.pop()
    if (slot === undefined) return
    const peer: Peer = {
      id: raw.id,
      name: raw.name,
      shirt: raw.shirt,
      hair: raw.hair,
      slot,
      state: raw.state,
      x: raw.state?.x ?? 0,
      y: raw.state?.y ?? 0,
      z: raw.state?.z ?? 0,
      yaw: raw.state?.yaw ?? 0,
      phase: Math.random() * Math.PI * 2,
      amp: 0,
      hip: 0.86,
      renderSpeed: 0,
      prevZone: raw.state?.zone ?? '',
      prevPose: raw.state?.pose ?? 'stand',
      prevX: raw.state?.x ?? 0,
      prevZ: raw.state?.z ?? 0,
      seen: !!raw.state,
      sprites: [nameSprite(raw.name), nameSprite(raw.name)]
    }
    peers.set(peer.id, peer)
    present.group.add(peer.sprites[0])
    future.group.add(peer.sprites[1])
    // Per-visitor colours: shirt, pants, skin, hair.
    for (const set of [present, future]) {
      tmpColor.setHex(peer.shirt)
      for (const key of ['torso', 'upperArmL', 'upperArmR', 'hairCap']) {
        set.parts[key].setColorAt(slot, tmpColor)
      }
      tmpColor.setHex(PANTS[slot % PANTS.length])
      for (const key of ['thighL', 'thighR', 'shinL', 'shinR']) set.parts[key].setColorAt(slot, tmpColor)
      tmpColor.setHex(SKIN[slot % SKIN.length])
      for (const key of ['head', 'forearmL', 'forearmR']) set.parts[key].setColorAt(slot, tmpColor)
      tmpColor.setHex(HAIR_COLORS[slot % HAIR_COLORS.length])
      for (const key of ['hairShort', 'hairLong', 'hairBun']) set.parts[key].setColorAt(slot, tmpColor)
      for (const mesh of Object.values(set.parts)) {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
  }

  function removePeer(id: string) {
    const peer = peers.get(id)
    if (!peer) return
    peers.delete(id)
    freeSlots.push(peer.slot)
    present.group.remove(peer.sprites[0])
    future.group.remove(peer.sprites[1])
    for (const sprite of peer.sprites) {
      ;(sprite.material as T.SpriteMaterial).map?.dispose()
      ;(sprite.material as T.SpriteMaterial).dispose()
    }
    posePeer(present, peer, false)
    posePeer(future, peer, false)
  }

  function clearPeers() {
    for (const id of [...peers.keys()]) removePeer(id)
    count = 0
  }

  function connect() {
    if (!enabled || socket) return
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    let ws: WebSocket
    try {
      ws = new WebSocket(`${proto}//${location.host}/realtime`)
    } catch {
      scheduleReconnect()
      return
    }
    socket = ws
    ws.onopen = () => {
      reconnectDelay = 1000
      ws.send(JSON.stringify({ t: 'hello', name: myName || undefined }))
    }
    ws.onmessage = event => {
      let msg: any
      try {
        msg = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (msg.t === 'welcome') {
        connected = true
        selfId = msg.id
        count = msg.count
        if (msg.name && msg.name !== myName) {
          myName = msg.name // server-filtered / de-duplicated display name
          try {
            localStorage.setItem(NAME_KEY, myName)
          } catch { /* ignore */ }
        }
        clearPeers()
        count = msg.count
        for (const p of msg.peers || []) addPeer(p)
        syncHud()
      } else if (msg.t === 'join') {
        count = msg.count
        addPeer(msg.peer)
        syncHud()
      } else if (msg.t === 'leave') {
        count = msg.count
        removePeer(msg.id)
        syncHud()
      } else if (msg.t === 'state') {
        const peer = peers.get(msg.id)
        if (peer) {
          const first = !peer.state
          peer.state = msg.state
          if (first) {
            peer.x = msg.state.x
            peer.y = msg.state.y
            peer.z = msg.state.z
            peer.yaw = msg.state.yaw
            peer.seen = true
          }
        }
      } else if (msg.t === 'rename') {
        const peer = peers.get(msg.id)
        if (peer) {
          peer.name = msg.name
          for (const sprite of peer.sprites) {
            ;(sprite.userData.redraw as (s: string) => void)(msg.name)
          }
        }
      } else if (msg.t === 'name') {
        myName = msg.name
        try {
          localStorage.setItem(NAME_KEY, myName)
        } catch { /* ignore */ }
        syncHud()
      } else if (msg.t === 'full') {
        // Station full: stay solo, retry slowly.
        connected = false
        count = msg.maxPeers || MAX_PEERS
        if (countEl) countEl.textContent = vi() ? 'Ga đã đủ người' : 'Station full'
      }
    }
    ws.onclose = () => {
      if (socket === ws) socket = null
      connected = false
      clearPeers()
      syncHud()
      scheduleReconnect()
    }
    ws.onerror = () => {
      try {
        ws.close()
      } catch { /* onclose handles retry */ }
    }
  }

  function scheduleReconnect() {
    if (!enabled || reconnectTimer) return
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = 0
      connect()
    }, reconnectDelay)
    reconnectDelay = Math.min(15_000, reconnectDelay * 2)
  }

  function disconnect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = 0
    }
    const ws = socket
    socket = null
    connected = false
    clearPeers()
    try {
      ws?.close()
    } catch { /* ignore */ }
  }

  syncHud()
  connect()

  return {
    get count() {
      return count
    },
    get connected() {
      return connected
    },
    maybePromptName() {
      if (!myName) setTimeout(openNamePanel, 1200)
    },
    colliders(localEra) {
      const out: { x: number; y: number; z: number; r: number }[] = []
      for (const peer of peers.values()) {
        if (peer.state && peer.state.era === localEra && peer.state.pose !== 'overview') {
          out.push({ x: peer.x, y: peer.y, z: peer.z, r: 0.34 })
        }
      }
      return out
    },
    update(dt, localEra) {
      // Broadcast local pose at 10 Hz; app-level ping keeps NAT/idle alive.
      if (socket?.readyState === WebSocket.OPEN && connected) {
        sendAcc += dt
        pingAcc += dt
        if (sendAcc >= SEND_INTERVAL) {
          sendAcc = 0
          socket.send(JSON.stringify({ t: 'state', state: getLocalState() }))
        }
        if (pingAcc >= 15) {
          pingAcc = 0
          socket.send(JSON.stringify({ t: 'ping', at: Date.now() }))
        }
      }
      // Resolve full rigged models for the nearest peers per era first, so
      // the instanced write below can hide claimed bodies. Interpolation
      // uses last frame's positions for the distance sort — fine at 10 Hz.
      const local = getLocalState()
      const claimFor = (era: 2026 | 2126): PeopleClaim[] => {
        const out: PeopleClaim[] = []
        for (const peer of peers.values()) {
          if (!peer.state || peer.state.era !== era || peer.state.pose === 'overview') continue
          const pose: PeoplePose =
            peer.state.pose === 'walk'
              ? 'walk'
              : peer.state.pose === 'run'
                ? 'run'
                : peer.state.pose === 'sit'
                  ? 'sit'
                  : peer.state.pose === 'crouch'
                    ? 'crouch'
                    : 'idle'
          let seed = peer.shirt
          for (const ch of peer.id) seed = (seed * 31 + ch.charCodeAt(0)) | 0
          out.push({
            id: peer.id,
            x: peer.x,
            y: peer.y,
            z: peer.z,
            ry: peer.yaw + Math.PI,
            speed: Math.max(0.2, peer.renderSpeed),
            pose,
            seed
          })
        }
        return out
      }
      const claimedPresent = presentModels.resolve(claimFor(2026), local.x, local.y, local.z)
      const claimedFuture = futureModels.resolve(claimFor(2126), local.x, local.y, local.z)
      presentModels.update(dt)
      futureModels.update(dt)
      // Interpolate every peer body: capped-speed chase (peerStep), snap
      // on teleports/zone jumps, then peer separation + hard obstacle/PSD
      // clamp so the render body never slides through glass or columns
      // while cutting a corner between 10 Hz state packets.
      const dtC = Math.max(0, Math.min(dt, 0.1))
      const k = 1 - Math.exp(-12 * dtC)
      for (const peer of peers.values()) {
        if (!peer.state) continue
        const st = peer.state
        peer.prevX = peer.x
        peer.prevZ = peer.z
        if (
          peerSnapNeeded(
            { x: peer.x, y: peer.y, z: peer.z, zone: peer.prevZone, pose: peer.prevPose },
            st
          )
        ) {
          peer.x = st.x
          peer.y = st.y
          peer.z = st.z
          peer.yaw = st.yaw
          peer.renderSpeed = 0
        } else {
          const stepped = peerStep(peer, st, dt)
          peer.x = stepped.x
          peer.y = stepped.y
          peer.z = stepped.z
          peer.renderSpeed += (stepped.speed - peer.renderSpeed) * Math.min(1, dtC * 10)
          let dyaw = st.yaw - peer.yaw
          while (dyaw > Math.PI) dyaw -= Math.PI * 2
          while (dyaw < -Math.PI) dyaw += Math.PI * 2
          peer.yaw += dyaw * k
        }
        peer.prevZone = st.zone
        peer.prevPose = st.pose
        // Gait: phase from actual ground speed (step length ~0.68m walk,
        // ~0.95m run), amplitude/hip eased so pose changes never snap.
        const moving = st.pose === 'walk' || st.pose === 'run'
        if (moving) {
          peer.phase += dtC * Math.max(0.4, peer.renderSpeed) * (st.pose === 'run' ? 3.4 : 4.6)
        }
        const ampTarget = st.pose === 'run' ? 0.85 : st.pose === 'walk' ? 0.55 : 0
        peer.amp += (ampTarget - peer.amp) * Math.min(1, dtC * 7)
        const hipTarget = st.pose === 'sit' ? 0.54 : st.pose === 'crouch' ? 0.55 : 0.86
        peer.hip += (hipTarget - peer.hip) * Math.min(1, dtC * 7)
      }
      {
        const bodies = [...peers.values()]
          .filter(peer => peer.state && peer.state.pose !== 'overview' && peer.state.pose !== 'sit')
          .map(peer => ({ peer, x: peer.x, y: peer.y, z: peer.z, era: peer.state!.era }))
        separatePeers(bodies)
        for (const b of bodies) {
          b.peer.x = b.x
          b.peer.z = b.z
        }
        for (const peer of peers.values()) {
          if (!peer.state || peer.state.pose === 'overview' || peer.state.pose === 'sit') continue
          // Inside an elevator cabin the shaft obstacle would shove the
          // rider out through the glass; the cabin is legitimately there.
          const inLift = [
            [0, 0],
            [-16.8, 0],
            [-9.2, -38]
          ].some(([lx, lz]) => Math.abs(peer.x - lx) < 1.35 && Math.abs(peer.z - lz) < 1.35)
          if (inLift) continue
          const prevX = peer.prevX
          ;[peer.x, peer.z] = pushOutOfObstacles(peer.x, peer.z, peer.y, 0.34)
          if (Math.abs(peer.y) < 1.6 && peer.state.era === 2026) {
            // PSD + train wall: crossing only inside a door gap. Door
            // openness is not broadcast, so a peer whose state crossed
            // the plane is treated as passing through their door: the
            // clamp centres them in the nearest gap instead of blocking.
            for (const line of [
              { psdX: -4.23, wallX: -4.61, doorOpen: 1 },
              { psdX: -12.57, wallX: -12.19, doorOpen: 1 },
              { psdX: 4.23, wallX: 4.23, doorOpen: 0 },
              { psdX: -21.03, wallX: -21.03, doorOpen: 0 }
            ]) {
              ;[peer.x, peer.z] = clampPsdLine(peer.x, peer.z, prevX, 0.34, line, TRAIN_DOOR_ZS)
            }
          }
        }
      }
      for (const peer of peers.values()) {
        posePeer(
          present,
          peer,
          peer.state?.era === 2026 && !claimedPresent.has(peer.id)
        )
        posePeer(
          future,
          peer,
          peer.state?.era === 2126 && !claimedFuture.has(peer.id)
        )
        const labelY = peer.y + (peer.state?.pose === 'sit' || peer.state?.pose === 'crouch' ? 1.55 : 2.02)
        peer.sprites[0].position.set(peer.x, labelY, peer.z)
        peer.sprites[1].position.set(peer.x, labelY, peer.z)
        peer.sprites[0].visible = peer.state?.era === 2026 && peer.state?.pose !== 'overview'
        peer.sprites[1].visible = peer.state?.era === 2126 && peer.state?.pose !== 'overview'
        void localEra
      }
      for (const set of [present, future]) {
        for (const mesh of Object.values(set.parts)) mesh.instanceMatrix.needsUpdate = true
      }
    }
  }
}
