// Tan Cang realtime relay — dependency-free WebSocket (RFC 6455) server.
//
// One shared room ("the station"): every visitor is a full 3D person model
// on everyone else's screen. The server only relays small JSON state
// packets (position / heading / pose); it stores nothing, logs no IPs and
// keeps no history — a peer exists only while its socket is open.
//
// Run:  node server/realtime.mjs            (127.0.0.1:8787 by default)
// Env:  HOST, PORT, MAX_PEERS (default 100)
// Behind OpenResty: location /realtime -> proxy_pass http://127.0.0.1:8787
// with Upgrade headers (see server/openresty-realtime.conf + docs/REALTIME.md).
import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT || 8787)
const MAX_PEERS = Math.max(1, Math.min(500, Number(process.env.MAX_PEERS || 100)))
const MAX_PAYLOAD = 2048 // bytes per client message
const MAX_MSGS_PER_SEC = 30 // state is 10/s; headroom for hello/ping bursts
const IDLE_TIMEOUT_MS = 45_000 // no frame at all -> drop (client pings ~15s)
const HEARTBEAT_MS = 20_000

const POSES = new Set(['stand', 'walk', 'run', 'crouch', 'sit', 'aboard', 'overview'])
const ZONES = new Set(['platform', 'concourse', 'skybridge', 'street', 'overview', 'train'])
// Display-name hygiene: strip controls/markup, cap length, block a small
// profanity list (vi + en). Names are cosmetic labels over the 3D model.
const BLOCKED = [
  'dm', 'dmm', 'vcl', 'vl', 'cc', 'lon', 'cac', 'buoi', 'dit', 'du ma', 'dau buoi',
  'fuck', 'shit', 'bitch', 'dick', 'pussy', 'nigger', 'faggot'
]

export function sanitizeName(raw) {
  let name = String(raw ?? '')
    .normalize('NFC')
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
  const folded = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
  if (!name || BLOCKED.some(w => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(folded))) {
    name = `Khách ${Math.floor(1000 + Math.random() * 9000)}`
  }
  return name
}

const num = (v, lo, hi) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null
}

// Validate + clamp one visitor state packet. Returns null when unusable.
// Coordinates are station metres; bounds are generous (aerial overview
// included) but finite, so a bad client cannot teleport NaNs into peers.
export function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return null
  const x = num(raw.x, -500, 500)
  const y = num(raw.y, -30, 200)
  const z = num(raw.z, -500, 500)
  const yaw = num(raw.yaw, -Math.PI * 4, Math.PI * 4)
  if (x === null || y === null || z === null || yaw === null) return null
  return {
    x: +x.toFixed(2),
    y: +y.toFixed(2),
    z: +z.toFixed(2),
    yaw: +yaw.toFixed(3),
    pitch: +(num(raw.pitch, -1.6, 1.6) ?? 0).toFixed(3),
    speed: +(num(raw.speed, 0, 12) ?? 0).toFixed(2),
    pose: POSES.has(raw.pose) ? raw.pose : 'stand',
    zone: ZONES.has(raw.zone) ? raw.zone : 'platform',
    era: raw.era === 2126 ? 2126 : 2026
  }
}

// Shirt palette + hair styles assigned round-robin so visitors are easy to
// tell apart; the client renders a full articulated person model.
const SHIRTS = [
  0xe2231a, 0x0077c8, 0x16a34a, 0xf59e0b, 0x9333ea, 0xec4899, 0x0d9488, 0xf97316,
  0x2563eb, 0x65a30d, 0xdb2777, 0x0891b2, 0xca8a04, 0x7c3aed, 0xdc2626, 0x059669
]
const HAIRS = ['short', 'long', 'cap', 'bun']

// --- Minimal RFC 6455 framing ---------------------------------------------
function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload)
  const len = data.length
  let header
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len])
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, data])
}

// Incremental frame parser for one socket. Client frames must be masked.
class FrameParser {
  constructor(onMessage, onControl, onError) {
    this.buf = Buffer.alloc(0)
    this.fragments = []
    this.fragmentBytes = 0
    this.onMessage = onMessage
    this.onControl = onControl
    this.onError = onError
  }
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk
    for (;;) {
      if (this.buf.length < 2) return
      const b0 = this.buf[0]
      const b1 = this.buf[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let len = b1 & 0x7f
      let off = 2
      if (len === 126) {
        if (this.buf.length < off + 2) return
        len = this.buf.readUInt16BE(off)
        off += 2
      } else if (len === 127) {
        if (this.buf.length < off + 8) return
        const big = this.buf.readBigUInt64BE(off)
        if (big > BigInt(MAX_PAYLOAD)) return this.onError('payload-too-large')
        len = Number(big)
        off += 8
      }
      if (len > MAX_PAYLOAD) return this.onError('payload-too-large')
      if (!masked) return this.onError('unmasked-client-frame')
      if (this.buf.length < off + 4 + len) return
      const mask = this.buf.subarray(off, off + 4)
      const payload = Buffer.from(this.buf.subarray(off + 4, off + 4 + len))
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
      this.buf = this.buf.subarray(off + 4 + len)
      if (opcode >= 0x8) {
        this.onControl(opcode, payload)
        continue
      }
      if (opcode === 0x0) {
        this.fragments.push(payload)
        this.fragmentBytes += payload.length
        if (this.fragmentBytes > MAX_PAYLOAD) return this.onError('payload-too-large')
        if (fin) {
          const whole = Buffer.concat(this.fragments)
          this.fragments = []
          this.fragmentBytes = 0
          this.onMessage(whole)
        }
      } else if (opcode === 0x1 || opcode === 0x2) {
        if (fin) this.onMessage(payload)
        else {
          this.fragments = [payload]
          this.fragmentBytes = payload.length
        }
      } else {
        return this.onError('bad-opcode')
      }
    }
  }
}

// --- Room -------------------------------------------------------------------
const peers = new Map() // id -> peer
let joinCounter = 0

function send(peer, obj) {
  if (peer.socket.destroyed) return
  try {
    peer.socket.write(encodeFrame(0x1, JSON.stringify(obj)))
  } catch {
    dropPeer(peer)
  }
}
function broadcast(obj, exceptId) {
  const frame = encodeFrame(0x1, JSON.stringify(obj))
  for (const peer of peers.values()) {
    if (peer.id === exceptId || peer.socket.destroyed) continue
    try {
      peer.socket.write(frame)
    } catch {
      dropPeer(peer)
    }
  }
}
// Same display name twice in the room -> "Tên #2", "Tên #3", ...
function uniqueName(base, selfId) {
  const taken = new Set(
    [...peers.values()].filter(p => p.id !== selfId).map(p => p.name.toLowerCase())
  )
  if (!taken.has(base.toLowerCase())) return base
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base.slice(0, 20)} #${i}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  return base
}
function publicPeer(peer) {
  return {
    id: peer.id,
    name: peer.name,
    shirt: peer.shirt,
    hair: peer.hair,
    state: peer.state
  }
}
function dropPeer(peer) {
  if (!peers.delete(peer.id)) return
  try {
    peer.socket.destroy()
  } catch { /* already gone */ }
  broadcast({ t: 'leave', id: peer.id, count: peers.size })
}

const server = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ ok: true, peers: peers.size, maxPeers: MAX_PEERS }))
    return
  }
  res.writeHead(404, { 'content-type': 'text/plain' })
  res.end('not found')
})

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url || '/', 'http://localhost')
  const key = req.headers['sec-websocket-key']
  if (url.pathname !== '/realtime' || !key || req.headers.upgrade?.toLowerCase() !== 'websocket') {
    socket.destroy()
    return
  }
  if (peers.size >= MAX_PEERS) {
    // Still complete the handshake so the client can show "station full"
    // and fall back to solo instead of a mysterious connection error.
    const accept = createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    )
    socket.write(encodeFrame(0x1, JSON.stringify({ t: 'full', maxPeers: MAX_PEERS })))
    socket.end(encodeFrame(0x8, Buffer.from([0x03, 0xf5]))) // 1013 try again later
    return
  }
  const accept = createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64')
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  )
  socket.setNoDelay(true)

  const n = joinCounter++
  const peer = {
    id: randomUUID().slice(0, 8),
    name: `Khách ${1000 + (n % 9000)}`,
    shirt: SHIRTS[n % SHIRTS.length],
    hair: HAIRS[n % HAIRS.length],
    state: null,
    socket,
    lastSeen: Date.now(),
    msgWindowStart: Date.now(),
    msgCount: 0,
    greeted: false
  }
  peers.set(peer.id, peer)

  const parser = new FrameParser(
    payload => {
      peer.lastSeen = Date.now()
      const now = Date.now()
      if (now - peer.msgWindowStart >= 1000) {
        peer.msgWindowStart = now
        peer.msgCount = 0
      }
      if (++peer.msgCount > MAX_MSGS_PER_SEC) {
        send(peer, { t: 'error', code: 'rate-limit' })
        dropPeer(peer)
        return
      }
      let msg
      try {
        msg = JSON.parse(payload.toString('utf8'))
      } catch {
        return // ignore malformed frames, do not amplify
      }
      if (msg?.t === 'hello') {
        peer.name = uniqueName(sanitizeName(msg.name), peer.id)
        peer.greeted = true
        send(peer, {
          t: 'welcome',
          id: peer.id,
          name: peer.name,
          shirt: peer.shirt,
          hair: peer.hair,
          count: peers.size,
          peers: [...peers.values()].filter(p => p.id !== peer.id).map(publicPeer)
        })
        broadcast({ t: 'join', peer: publicPeer(peer), count: peers.size }, peer.id)
      } else if (msg?.t === 'name') {
        // Rename any time; duplicates get a light numeric suffix.
        peer.name = uniqueName(sanitizeName(msg.name), peer.id)
        send(peer, { t: 'name', id: peer.id, name: peer.name })
        broadcast({ t: 'rename', id: peer.id, name: peer.name }, peer.id)
      } else if (msg?.t === 'state') {
        const state = sanitizeState(msg.state)
        if (!state) return
        peer.state = state
        broadcast({ t: 'state', id: peer.id, state }, peer.id)
      } else if (msg?.t === 'ping') {
        send(peer, { t: 'pong', at: msg.at ?? null })
      }
    },
    (opcode, payload) => {
      peer.lastSeen = Date.now()
      if (opcode === 0x9) {
        // ping -> pong, echo payload
        try {
          socket.write(encodeFrame(0xa, payload))
        } catch {
          dropPeer(peer)
        }
      } else if (opcode === 0x8) {
        try {
          socket.end(encodeFrame(0x8, payload))
        } catch { /* ignore */ }
        dropPeer(peer)
      }
    },
    () => dropPeer(peer)
  )
  socket.on('data', chunk => parser.push(chunk))
  socket.on('end', () => dropPeer(peer))
  socket.on('close', () => dropPeer(peer))
  socket.on('error', () => dropPeer(peer))
})

// Heartbeat + idle reaping: protocol ping every 20s, drop sockets silent
// for 45s (half-open mobile connections, crashed tabs).
const reaper = setInterval(() => {
  const now = Date.now()
  for (const peer of [...peers.values()]) {
    if (now - peer.lastSeen > IDLE_TIMEOUT_MS) {
      dropPeer(peer)
    } else {
      try {
        peer.socket.write(encodeFrame(0x9, Buffer.alloc(0)))
      } catch {
        dropPeer(peer)
      }
    }
  }
}, HEARTBEAT_MS)
reaper.unref?.()

if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(PORT, HOST, () => {
    console.log(`tancang-realtime listening on ws://${HOST}:${PORT}/realtime (max ${MAX_PEERS} peers)`)
  })
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      for (const peer of [...peers.values()]) dropPeer(peer)
      server.close(() => process.exit(0))
      setTimeout(() => process.exit(0), 2000).unref()
    })
  }
}

export { server }
