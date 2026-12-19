// Two simulated visitors against the real relay: handshake, hello/welcome,
// join visibility, state relay (movement), rename + duplicate suffix,
// profanity filter, ping/pong, leave. Run: node server/test-realtime.mjs
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import net from 'node:net'

const PORT = 18787
const server = spawn(process.execPath, ['server/realtime.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), MAX_PEERS: '100' },
  stdio: ['ignore', 'pipe', 'pipe']
})
let failures = 0
const check = (name, cond, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
  if (!cond) failures++
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

function wsClient(name) {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64')
    const socket = net.connect(PORT, '127.0.0.1')
    const client = { name, socket, messages: [], waiters: [] }
    let buf = Buffer.alloc(0)
    let handshaken = false
    socket.on('connect', () => {
      socket.write(
        `GET /realtime HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nUpgrade: websocket\r\n` +
          `Connection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      )
    })
    socket.on('data', chunk => {
      buf = Buffer.concat([buf, chunk])
      if (!handshaken) {
        const idx = buf.indexOf('\r\n\r\n')
        if (idx < 0) return
        const head = buf.subarray(0, idx).toString()
        const accept = createHash('sha1')
          .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
          .digest('base64')
        if (!head.includes('101') || !head.includes(accept)) return reject(new Error('bad handshake: ' + head))
        handshaken = true
        buf = buf.subarray(idx + 4)
        resolve(client)
      }
      for (;;) {
        if (buf.length < 2) return
        let len = buf[1] & 0x7f
        let off = 2
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4 }
        if (buf.length < off + len) return
        const opcode = buf[0] & 0x0f
        const payload = buf.subarray(off, off + len)
        buf = buf.subarray(off + len)
        if (opcode === 0x9) { client.sendRaw(0xa, payload); continue }
        if (opcode !== 0x1) continue
        const msg = JSON.parse(payload.toString())
        client.messages.push(msg)
        client.waiters = client.waiters.filter(w => !w(msg))
      }
    })
    socket.on('error', reject)
    client.sendRaw = (opcode, payload) => {
      const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload)
      const mask = randomBytes(4)
      const masked = Buffer.from(data)
      for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3]
      const header = data.length < 126
        ? Buffer.from([0x80 | opcode, 0x80 | data.length])
        : Buffer.from([0x80 | opcode, 0x80 | 126, data.length >> 8, data.length & 0xff])
      socket.write(Buffer.concat([header, mask, masked]))
    }
    client.send = obj => client.sendRaw(0x1, JSON.stringify(obj))
    client.waitFor = (pred, timeout = 3000) =>
      new Promise((res, rej) => {
        const found = client.messages.find(pred)
        if (found) return res(found)
        const timer = setTimeout(() => rej(new Error(`${name} timeout waiting; got ${JSON.stringify(client.messages)}`)), timeout)
        client.waiters.push(msg => {
          if (pred(msg)) { clearTimeout(timer); res(msg); return true }
          return false
        })
      })
  })
}

try {
  await sleep(400)
  const health = await fetch(`http://127.0.0.1:${PORT}/healthz`).then(r => r.json())
  check('healthz ok, 0 peers', health.ok && health.peers === 0)

  const a = await wsClient('A')
  a.send({ t: 'hello', name: 'Thành' })
  const welcomeA = await a.waitFor(m => m.t === 'welcome')
  check('A welcome with id/shirt/hair', !!welcomeA.id && typeof welcomeA.shirt === 'number' && !!welcomeA.hair)
  check('A count 1, no peers yet', welcomeA.count === 1 && welcomeA.peers.length === 0)

  const b = await wsClient('B')
  b.send({ t: 'hello', name: 'Thành' }) // duplicate name on purpose
  const welcomeB = await b.waitFor(m => m.t === 'welcome')
  check('B duplicate name gets suffix', welcomeB.name === 'Thành #2', welcomeB.name)
  check('B sees A in welcome peers', welcomeB.peers.length === 1 && welcomeB.peers[0].name === 'Thành')
  const joinSeen = await a.waitFor(m => m.t === 'join')
  check('A notified B joined, count 2', joinSeen.count === 2 && joinSeen.peer.name === 'Thành #2')

  // Movement/state relay A -> B with pose/era/zone.
  a.send({ t: 'state', state: { x: 1.5, y: 0, z: -4.25, yaw: 1.2, pitch: 0.1, speed: 1.9, pose: 'walk', zone: 'platform', era: 2026 } })
  const stateSeen = await b.waitFor(m => m.t === 'state' && m.id === welcomeA.id)
  check('B receives A movement', stateSeen.state.x === 1.5 && stateSeen.state.z === -4.25 && stateSeen.state.pose === 'walk')

  // Invalid state is dropped, valid clamped state still relays.
  const before = b.messages.filter(m => m.t === 'state').length
  a.send({ t: 'state', state: { x: 'NaN-ish', y: 0, z: 0, yaw: 0 } })
  a.send({ t: 'state', state: { x: 99999, y: 0, z: 0, yaw: 0, pose: 'fly', era: 3000 } })
  await sleep(250)
  const states = b.messages.filter(m => m.t === 'state')
  check('invalid dropped, clamped relayed', states.length === before + 1 && states.at(-1).state.x === 500 && states.at(-1).state.pose === 'stand' && states.at(-1).state.era === 2026)

  // Rename + profanity filter.
  b.send({ t: 'name', name: 'Lan Anh' })
  const renamed = await a.waitFor(m => m.t === 'rename' && m.id === welcomeB.id)
  check('A sees B rename', renamed.name === 'Lan Anh')
  b.send({ t: 'name', name: 'fuck you' })
  const filtered = await b.waitFor(m => m.t === 'name' && m.name !== 'Lan Anh')
  check('profanity replaced with guest name', /^Khách \d+$/.test(filtered.name), filtered.name)

  a.send({ t: 'ping', at: 12345 })
  const pong = await a.waitFor(m => m.t === 'pong')
  check('ping/pong', pong.at === 12345)

  b.socket.destroy()
  const leaveSeen = await a.waitFor(m => m.t === 'leave' && m.id === welcomeB.id)
  check('A notified B left, count 1', leaveSeen.count === 1)
  a.socket.destroy()
} catch (error) {
  check('suite completed without exception', false, String(error))
} finally {
  server.kill('SIGTERM')
  await sleep(150)
}
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS')
process.exit(failures ? 1 : 0)
