// Logic tests for NPC + realtime-visitor physics (src/life.ts helpers,
// src/realtime.ts interpolation). Run: node scripts/test-physics-people.mjs
// Bundles the TS modules with esbuild, then asserts escalator direction /
// belt speed, tread heights, door-gap passability, queue spacing,
// crosswalk pace, obstacle/PSD clamping, and peer interpolation caps.
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = join(mkdtempSync(join(tmpdir(), 'people-physics-')), 'bundle.mjs')
buildSync({
  stdin: {
    contents: "export * from './src/life.ts'\nexport * from './src/realtime.ts'",
    resolveDir: '.',
    loader: 'ts'
  },
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent'
})
const M = await import(pathToFileURL(out).href)

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
  if (!cond) failures++
}
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps

// --- Escalator direction: belts all travel +Z (station.ts anchors) --------
// South flights carry up, north Platform A carries down, B north stairs only.
check('esc A south up', M.escalatorFor('benThanh', -1, true) === 0.95)
check('esc A south down = stairs', M.escalatorFor('benThanh', -1, false) === null)
check('esc A north down', M.escalatorFor('benThanh', 1, false) === -0.95)
check('esc A north up = stairs', M.escalatorFor('benThanh', 1, true) === null)
check('esc B south up', M.escalatorFor('suoiTien', -1, true) === -15.85)
check('esc B south down = stairs', M.escalatorFor('suoiTien', -1, false) === null)
check('esc B north never', M.escalatorFor('suoiTien', 1, true) === null && M.escalatorFor('suoiTien', 1, false) === null)

// Standing rider: horizontal speed equals the belt (interact.ts 0.5 m/s).
const horiz = (M.ESC_RIDE_SPEED * 12) / Math.hypot(12, 5.4)
check('esc ride horiz = belt 0.5', near(horiz, 0.5, 0.005), horiz.toFixed(3))

// --- Tread heights ---------------------------------------------------------
// Stair tread i top = -i*rise + 0.01 at its centre z (deck.ts buildFlightStair).
for (const i of [0, 5, 13, 25]) {
  const zc = 8.5 + (i + 0.5) * (12 / 26)
  const y = M.stairSurfaceY(zc)
  check(`stair tread ${i} height`, y !== null && Math.abs(y - (-i * (5.4 / 26) + 0.01)) < 0.06, `y=${y?.toFixed(3)}`)
}
check('stair surface monotonic down', M.stairSurfaceY(9) > M.stairSurfaceY(14) && M.stairSurfaceY(14) > M.stairSurfaceY(20))
check('G stair tread height', near(M.stairSurfaceY(41), -5.4 - 14 * (5.8 / 28) + 0.01, 0.03), `${M.stairSurfaceY(41)?.toFixed(3)}`)
check('stair surface null on flat', M.stairSurfaceY(0) === null && M.stairSurfaceY(30) === null)
// Escalator treads sit just under the slope line, never +0.11 above it.
check('esc surface at mid-flight', near(M.escalatorSurfaceY(14.5), -2.715, 0.01), `${M.escalatorSurfaceY(14.5)?.toFixed(3)}`)
check('esc surface null off flight', M.escalatorSurfaceY(4) === null)

// --- Door gaps -------------------------------------------------------------
check('door closed impassable', !M.doorPassable(0) && !M.doorPassable(0.4))
check('door half-open impassable for body', !M.doorPassable(0.5))
check('door open passable', M.doorPassable(0.62) && M.doorPassable(1))
check('door clear half full', near(M.doorClearHalf(1), 0.62, 0.001))

// --- Queue slots -----------------------------------------------------------
const q0 = M.queueSlotPosition('benThanh', 2.25, 0)
const q1 = M.queueSlotPosition('benThanh', 2.25, 1)
const q2 = M.queueSlotPosition('benThanh', 2.25, 2)
const q3 = M.queueSlotPosition('suoiTien', 2.25, 3)
check('queue front clear of PSD', q0.x - 0.32 > -4.23, `x=${q0.x}`)
check('queue columns apart', near(Math.abs(q1.z - q0.z), 0.76, 0.001))
check('queue rows apart', near(q2.x - q0.x, 0.62, 0.001))
check('queue B rows step away from PSD', q3.x < -13.35 && q3.x + 0.32 < -12.57 + 0.9, `x=${q3.x}`)

// --- Crosswalk: two-stage, brisk walk, refuge wait -------------------------
let peak = 0
for (let t = 0; t <= 1.0001; t += 0.02) {
  peak = Math.max(peak, M.crosswalkPose(true, 0, 0, t).speed)
  peak = Math.max(peak, M.crosswalkPose(false, 3, 1, t).speed)
}
check('crosswalk peak speed <= 1.75 m/s', peak <= 1.75, `peak=${peak.toFixed(2)}`)
const stageStart = M.crosswalkPose(true, 0, 0, 0)
const stageMid = M.crosswalkPose(true, 0, 0, 0.5)
const stageEnd = M.crosswalkPose(true, 0, 0, 1)
check('crosswalk stage1 west curb -> refuge', near(stageStart.x, 13.1, 0.01) && near(stageEnd.x, 21.22, 0.01))
check('crosswalk refuge feet on island', near(stageEnd.y, -11.1, 0.02), `y=${stageEnd.y.toFixed(3)}`)
check('crosswalk road feet on asphalt', near(stageMid.y, -11.18, 0.03), `y=${stageMid.y.toFixed(3)}`)
const stage2 = M.crosswalkPose(true, 0, 1, 1)
check('crosswalk stage2 refuge -> east curb', near(stage2.x, 29.9, 0.01))
const waitPose = M.crosswalkPose(true, 0, 0, 0)
check('crosswalk waits during vehicle green', !waitPose.moving && waitPose.speed === 0)
// Waiting slots are a body-width apart; the two groups wait in separate
// columns on the refuge so nobody stands inside anybody else.
const slotGap = Math.abs(M.crosswalkPose(true, 1, 0, 0).z - M.crosswalkPose(true, 0, 0, 0).z)
check('crosswalk waiting slots apart', slotGap >= 0.5, `gap=${slotGap.toFixed(2)}`)
const refugeWest = M.crosswalkPose(true, 0, 0, 1).x
const refugeEast = M.crosswalkPose(false, 0, 0, 1).x
check('crosswalk refuge columns apart', Math.abs(refugeEast - refugeWest) >= 0.54, `${refugeWest} vs ${refugeEast}`)

// --- Obstacle push-out -----------------------------------------------------
const cabinet = [{ x: -9.0, z: 24.5, w: 0.12, d: 0.76, minY: -5.4, maxY: -3.8 }]
const [ox1] = M.pushOutOfObstacles(-9.2, 24.5, -5.4, 0.32, cabinet)
check('push out of AFC cabinet', ox1 <= -9.44 + 0.001, `x=${ox1.toFixed(3)}`)
const flap = [{ x: -8.4, z: 24.5, w: 0.46, d: 0.3, minY: -5.4, maxY: -3.8 }]
const [fx1, fz1] = M.pushOutOfObstacles(-8.4, 24.5, -5.4, 0.32, flap)
check('AFC flap does not strand NPC', fx1 === -8.4 && fz1 === 24.5)
const column = [{ x: -5.8, z: 16, w: 0.5, d: 0.5, minY: -5.9, maxY: -2.0 }]
const [cx1, cz1] = M.pushOutOfObstacles(-5.8, 16.4, -5.4, 0.32, column)
check('push out of concourse column', Math.hypot(cx1 + 5.8, cz1 - 16) >= 0.8, `${cx1.toFixed(2)},${cz1.toFixed(2)}`)
const [ux1] = M.pushOutOfObstacles(-5.8, 16, 0, 0.32, column)
check('obstacle ignored on other floor', ux1 === -5.8)

// --- PSD clamp -------------------------------------------------------------
const doorZs = Array.from({ length: 12 }, (_, i) => -24.75 + i * 4.5)
const lineA = { psdX: -4.23, wallX: -4.61, doorOpen: 0 }
// Queued passenger shoved toward the glass stays on the platform side.
const [px1] = M.clampPsdLine(-4.5, 0, -3.35, 0.32, lineA, doorZs)
check('PSD clamp keeps queue off track', px1 >= -4.23 + 0.32 - 0.001, `x=${px1.toFixed(3)}`)
// Boarder inside an open gap is centred, not blocked.
const lineOpen = { psdX: -4.23, wallX: -4.61, doorOpen: 1 }
const [px2, pz2] = M.clampPsdLine(-4.4, 2.55, -3.6, 0.32, lineOpen, doorZs)
check('PSD gap centres boarder', Math.abs(pz2 - 2.25) <= 0.62 - 0.32 + 0.001 && px2 === -4.4, `${px2},${pz2.toFixed(3)}`)
// Same position with doors closed: pushed back to the platform.
const [px3] = M.clampPsdLine(-4.4, 2.25, -3.6, 0.32, lineA, doorZs)
check('PSD closed pushes boarder back', px3 >= -4.23 + 0.32 - 0.001, `x=${px3.toFixed(3)}`)
// Alighter inside the train stays inside when shoved at the wall off-door.
const [px4] = M.clampPsdLine(-4.75, 0, -5.65, 0.32, lineA, doorZs)
check('train wall keeps alighter inside', px4 <= -4.61 - 0.32 + 0.001, `x=${px4.toFixed(3)}`)

// --- Realtime peer interpolation -------------------------------------------
const baseState = {
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 1.9, pose: 'walk', zone: 'platform', era: 2026
}
check('peer snap on teleport', M.peerSnapNeeded({ x: 0, y: 0, z: 0 }, { ...baseState, x: 20, z: 30 }))
check('peer snap on floor jump', M.peerSnapNeeded({ x: 0, y: 0, z: 0 }, { ...baseState, y: -5.4 }))
check('peer no snap on normal step', !M.peerSnapNeeded({ x: 0, y: 0, z: 0 }, { ...baseState, x: 0.2 }))
check(
  'peer snap on zone jump',
  M.peerSnapNeeded({ x: 0, y: 0, z: 0, zone: 'platform' }, { ...baseState, x: 1.5, zone: 'train' })
)
// Lag spike: state 2m ahead, one 16ms frame must not move at 12 m/s.
const stepped = M.peerStep({ x: 0, y: 0, z: 0 }, { ...baseState, x: 2 }, 1 / 60)
check('peer step speed capped', stepped.speed <= 4.6, `speed=${stepped.speed.toFixed(2)} x=${stepped.x.toFixed(3)}`)
// Converges to a stationary peer without overshoot.
let pos = { x: 0, y: 0, z: 0 }
for (let i = 0; i < 240; i++) pos = M.peerStep(pos, { ...baseState, x: 1.2, speed: 0, pose: 'stand' }, 1 / 60)
check('peer converges, no overshoot', pos.x <= 1.2 && pos.x > 1.19, `x=${pos.x.toFixed(3)}`)
// Vertical: lift ride pace, not a floor-to-floor slide in one frame.
const liftStep = M.peerStep({ x: 0, y: -5.4, z: 0 }, { ...baseState, y: 0, speed: 0, pose: 'stand' }, 1 / 60)
check('peer vertical step capped', liftStep.y - -5.4 <= 1.6 / 60 + 0.001, `dy=${(liftStep.y + 5.4).toFixed(3)}`)
// Peer separation: overlapping bodies end up a body-width apart, other
// era / other floor untouched.
const bodies = [
  { x: 0, y: 0, z: 0, era: 2026 },
  { x: 0.1, y: 0, z: 0, era: 2026 },
  { x: 0.05, y: 0, z: 0, era: 2126 },
  { x: 0.05, y: -5.4, z: 0, era: 2026 }
]
M.separatePeers(bodies)
check('peer separation same era/floor', Math.hypot(bodies[1].x - bodies[0].x, bodies[1].z - bodies[0].z) >= 0.619)
check('peer separation ignores other era', bodies[2].x === 0.05)
check('peer separation ignores other floor', bodies[3].x === 0.05)

// --- Mini simulation: queue + visitor shove against PSD --------------------
// A queued body repeatedly pushed toward the PSD by separation must never
// cross the glass while doors are closed.
{
  let bx = -3.35
  let bz = 2.63
  let prevX = bx
  let crossed = false
  for (let i = 0; i < 600; i++) {
    bx -= 0.012 // sustained shove toward the track
    bz += Math.sin(i * 0.3) * 0.004
    ;[bx, bz] = M.clampPsdLine(bx, bz, prevX, 0.32, lineA, doorZs)
    if (bx - 0.32 < -4.23 - 0.001) crossed = true
    prevX = bx
  }
  check('sim: shoved queue never crosses PSD', !crossed, `final x=${bx.toFixed(3)}`)
}
// Boarder walking the door axis while doors close mid-crossing: once the
// gap is impassable the clamp returns them to the platform side.
{
  let bx = -3.35
  let prevX = bx
  let clipped = false
  for (let i = 0; i < 240; i++) {
    const open = Math.max(0, 1 - i / 90) // doors closing
    bx -= 1.3 / 60
    ;[bx] = M.clampPsdLine(bx, 2.25, prevX, 0.32, { psdX: -4.23, wallX: -4.61, doorOpen: open }, doorZs)
    // Body intersecting a leaf plane outside the clear gap = clip.
    if (Math.abs(bx + 4.23) < 0.32 && M.doorClearHalf(open) < 0.32) clipped = true
    prevX = bx
    if (bx < -5.4) break
  }
  check('sim: closing doors do not clip boarder body', !clipped, `final x=${bx.toFixed(3)}`)
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS')
process.exit(failures ? 1 : 0)
