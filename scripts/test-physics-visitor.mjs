// Logic tests for visitor physics in src/nav.ts (run: node scripts/test-physics-visitor.mjs).
// Bundles the TS module with esbuild, registers zones/obstacles mirroring
// the built geometry (deck.ts / station.ts / cityStreet.ts coordinates),
// then asserts: PSD/train boarding thresholds, decisive door ejection,
// tunneling at huge dt, AFC gates, lift shaft, bench/counter, stair tread
// heights + full flights, escalator lateral clamp, street-stair under-block,
// skybridge edge clamp, step up/down limit, NPC body collision.
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = join(mkdtempSync(join(tmpdir(), 'nav-')), 'nav.mjs')
buildSync({ entryPoints: ['src/nav.ts'], bundle: true, format: 'esm', outfile: out })
const N = await import(pathToFileURL(out).href)

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
  if (!cond) failures++
}
const R = 0.36 // visitor radius used by walk.ts
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps
function walk(p, dx, dz, opts, steps = 1) {
  let cur = { ...p }
  for (let i = 0; i < steps; i++) {
    cur = N.resolveWalkStep(cur.x, cur.z, cur.y, cur.x + dx, cur.z + dz, R, false, opts)
  }
  return cur
}
function platforms() {
  N.clearNavigation()
  N.addNavZone({ id: '2f-platform-a', labelVi: '', labelEn: '', minX: -4.16, maxX: 4.16, minZ: -67.4, maxZ: 67.4, y0: 0, y1: 0 })
  N.addNavZone({ id: '2f-platform-b', labelVi: '', labelEn: '', minX: -20.96, maxX: -12.64, minZ: -67.4, maxZ: 67.4, y0: 0, y1: 0 })
}
const trainA = doorOpen => ({ train: { a: { doorOpen, offsetZ: 0, present: true } } })

// --- PSD closed / closed ke 1: no crossing, no tunneling at huge dt ---
platforms()
check('PSD closed stops at glass', near(walk({ x: -3, z: 0, y: 0 }, -0.05, 0, undefined, 40).x, -3.77))
check('PSD closed 5m single step does not tunnel', near(N.resolveWalkStep(-3, 0, 0, -8, 0, R, false).x, -3.77))
check('closed ke1 PSD stops', near(walk({ x: 3, z: 0, y: 0 }, 0.05, 0, undefined, 40).x, 3.77))
check('platform end guardrail stops', walk({ x: 0, z: 66, y: 0 }, 0, 0.05, undefined, 60).z < 67.2)

// --- Boarding only when doors open enough ---
for (const open of [0, 0.4, 0.65, 0.79]) {
  platforms()
  const end = walk({ x: -3, z: -2.25, y: 0 }, -0.04, 0, trainA(open), 80)
  check(`boarding blocked at doorOpen=${open}`, end.x > -4.0, `x=${end.x.toFixed(2)}`)
}
for (const open of [N.DOOR_PASS_OPEN, 1]) {
  platforms()
  const end = walk({ x: -3, z: -2.25, y: 0 }, -0.04, 0, trainA(open), 80)
  check(`boarding passes at doorOpen=${open}`, end.x < -5.5 && near(end.y, 0.04), `x=${end.x.toFixed(2)} y=${end.y}`)
}
platforms()
check('boarding between doors blocked (full open)', walk({ x: -3, z: 0, y: 0 }, -0.04, 0, trainA(1), 80).x > -4.0)
check('huge step cannot board closed train', N.resolveWalkStep(-3, -2.25, 0, -8, -2.25, R, false, trainA(0)).x > -4.0)
check('huge step cannot alight closed train', N.resolveWalkStep(-6.05, -2.25, 0.04, -1, -2.25, R, false, trainA(0)).x < -4.9)
check('alighting passes when open', walk({ x: -6.05, z: -2.25, y: 0.04 }, 0.04, 0, trainA(1), 80).x > -3.4)

// --- Caught in threshold as doors close: decisive ejection, no trap ---
for (const open of [0.6, 0.2, 0]) {
  platforms()
  const idle = walk({ x: -4.42, z: -2.25, y: 0.02 }, 0, 0, trainA(open), 5)
  check(
    `threshold ejection decisive doorOpen=${open}`,
    idle.x < -4.95 || idle.x > -3.85,
    `x=${idle.x.toFixed(2)} (cavity is -4.61..-4.23)`
  )
}
platforms()
const ejectOut = walk({ x: -4.15, z: -2.25, y: 0.02 }, 0, 0, trainA(0), 5)
check('threshold centre platform-side of PSD plane ejects out', ejectOut.x > -3.85, `x=${ejectOut.x.toFixed(2)}`)

// --- Train interior: far wall, seats, cab end, aisle through cars ---
platforms()
check('train far wall stops', near(walk({ x: -6.05, z: -2.25, y: 0.04 }, -0.05, 0, trainA(1), 60).x, -7.07))
check('train seat row stops at seat front', near(walk({ x: -6.05, z: 0, y: 0.04 }, -0.05, 0, trainA(1), 60).x, -6.58))
check('train cab end stops', near(walk({ x: -6.05, z: 20, y: 0.04 }, 0, 0.05, trainA(1), 200).z, 26.5))
check('train aisle walks through cars', walk({ x: -6.05, z: -20, y: 0.04 }, 0, 0.05, trainA(1), 800).z > 19)
check('trainInteriorAt detects aboard', N.trainInteriorAt(-6.05, 0, trainA(1).train) === 'a')
check('trainInteriorAt platform is null', N.trainInteriorAt(-3, 0, trainA(1).train) === null)

// --- AFC gates (station.ts cabinets + interact.ts flap obstacle) ---
function concourse() {
  N.clearNavigation()
  N.addNavZone({ id: '1f-concourse', labelVi: '', labelEn: '', minX: -24.3, maxX: 7.6, minZ: -55.8, maxZ: 55.8, y0: -5.4, y1: -5.4 })
  for (const cx of [-11.4, -10.2, -9.0, -7.8, -6.6, -5.4]) N.blockAt(cx, -24.5, 0.24, 1.52, -5.4, -3.8)
}
concourse()
N.levelObstacles.push({ x: -10.8, z: -24.5, w: 0.46, d: 0.3, minY: -5.4, maxY: -3.8 }) // closed flap
check('AFC closed flap stops', near(walk({ x: -10.8, z: -22.5, y: -5.4 }, 0, -0.05, undefined, 60).z, -23.84))
check('AFC closed huge step does not tunnel', N.resolveWalkStep(-10.8, -22.5, -5.4, -10.8, -27, R, false).z > -24.0)
N.levelObstacles.pop() // gate open
check('AFC open lane passes centre', walk({ x: -10.8, z: -22.5, y: -5.4 }, 0, -0.05, undefined, 80).z < -26)
check('AFC open lane slides around cabinet corner', walk({ x: -10.5, z: -22.5, y: -5.4 }, 0, -0.05, undefined, 80).z < -26)
check('AFC cabinet body blocks', walk({ x: -10.2, z: -22.5, y: -5.4 }, 0, -0.05, undefined, 80).z > -23.6)

// --- Lift shaft, bench, info counter, column ---
platforms()
N.blockAt(0, 0, 2.85, 2.85, -0.5, 2.6)
check('lift shaft glass blocks', near(walk({ x: 0, z: -3, y: 0 }, 0, 0.05, undefined, 80).z, -1.785))
check('lift shaft huge step does not tunnel', N.resolveWalkStep(0, -3, 0, 0, 3, R, false).z < -1.7)
platforms()
N.blockAt(1.45, 34, 0.76, 2.55, -0.5, 2.6) // bench registration (shrunk in nav)
check('bench stops at seat front, no invisible wall', near(walk({ x: 3, z: 34, y: 0 }, -0.05, 0, undefined, 60).x, 2.1))
concourse()
N.blockAt(-8.4, 0, 3.7, 3.7, -5.4, -3.4) // info counter -> cylinder r1.8
const counter = walk({ x: -5.4, z: 3, y: -5.4 }, -0.035, -0.035, undefined, 80)
check('info counter is round', near(Math.hypot(counter.x + 8.4, counter.z), 2.16, 0.03), `d=${Math.hypot(counter.x + 8.4, counter.z).toFixed(2)}`)
platforms()
N.blockAt(2.4, -36, 0.34, 0.34, -0.5, 2.6) // lamp post / column
check('column blocks', walk({ x: 2.4, z: -34, y: 0 }, 0, -0.05, undefined, 60).z > -35.6)

// --- Stairs: tread heights, full flight, lateral balustrade clamp ---
function deckFlights() {
  N.clearNavigation()
  N.addNavZone({ id: '2f-platform-a', labelVi: '', labelEn: '', minX: -4.16, maxX: 4.16, minZ: -67.4, maxZ: 67.4, y0: 0, y1: 0, holes: [{ minX: -1.92, maxX: 1.92, minZ: -20.5, maxZ: -8.55 }] })
  N.addNavZone({ id: 'stair-1-a-south', labelVi: '', labelEn: '', minX: -1.78, maxX: -0.08, minZ: -20.55, maxZ: -8.45, y0: -5.4, y1: 0, slopeAxis: 'z' })
  N.addNavZone({ id: 'esc-1-a-south', labelVi: '', labelEn: '', minX: 0.08, maxX: 1.78, minZ: -20.55, maxZ: -8.45, y0: -5.4, y1: 0, slopeAxis: 'z' })
  N.addNavZone({ id: '1f-concourse', labelVi: '', labelEn: '', minX: -24.3, maxX: 7.6, minZ: -55.8, maxZ: 55.8, y0: -5.4, y1: -5.4, holes: [{ minX: -1.92, maxX: 1.92, minZ: -20.45, maxZ: -15.6 }] })
  N.blockAt(-1.87, -14.55, 0.18, 12.2, -0.5, 2.6)
  N.blockAt(1.87, -14.55, 0.18, 12.2, -0.5, 2.6)
  N.blockAt(0, -20.6, 3.94, 0.2, -0.5, 2.6)
  N.blockAt(0, -14.5, 0.14, 12.0, -0.5, 2.6)
}
deckFlights()
const stairZone = N.navZones.find(z => z.id === 'stair-1-a-south')
for (const i of [0, 1, 13, 25]) {
  const zc = -8.5 - (i + 0.5) * (12 / 26)
  const treadTop = -i * (5.4 / 26) + 0.01
  check(`stair tread ${i} feet on tread top`, near(N.sampleZoneY(stairZone, -0.95, zc), treadTop, 0.005),
    `zoneY=${N.sampleZoneY(stairZone, -0.95, zc).toFixed(3)} tread=${treadTop.toFixed(3)}`)
}
check('stair full descent reaches concourse', (() => {
  const end = walk({ x: -0.95, z: -7.8, y: 0 }, 0, -0.04, undefined, 340)
  return end.z < -21 && near(end.y, -5.4)
})())
check('stair full ascent reaches platform', (() => {
  const end = walk({ x: -0.95, z: -21.2, y: -5.4 }, 0, 0.04, undefined, 340)
  return end.z > -7.7 && near(end.y, 0)
})())
check('escalator full ascent reaches platform', (() => {
  const end = walk({ x: 0.95, z: -21.2, y: -5.4 }, 0, 0.04, undefined, 340)
  return end.z > -7.7 && near(end.y, 0)
})())
const escLeanE = walk({ x: 0.95, z: -14.5, y: -2.7 }, 0.04, 0, undefined, 60)
check('escalator body stays inside east balustrade (1.63)', escLeanE.x + R <= 1.63, `centre=${escLeanE.x.toFixed(2)}`)
const escLeanW = walk({ x: 0.95, z: -14.5, y: -2.7 }, -0.04, 0, undefined, 60)
check('escalator body stays inside west balustrade (0.27)', escLeanW.x - R >= 0.27, `centre=${escLeanW.x.toFixed(2)}`)
const crossFlight = walk({ x: -0.95, z: -14.5, y: -2.48 }, 0.04, 0, undefined, 80)
check('cannot cross stair->escalator mid-flight', crossFlight.x < -0.2, `x=${crossFlight.x.toFixed(2)}`)
check('slope grade on flight', near(N.slopeGradeAt(0.95, -14.5, -2.7, false), 5.4 / 12.1, 0.01))
check('slope grade flat is 0', N.slopeGradeAt(3, 30, 0, false) === 0)

// --- Street stair + under-stair volume block (cityStreet.ts) ---
N.clearNavigation()
N.addNavZone({ id: 'skybridge_east', labelVi: '', labelEn: '', minX: 7.4, maxX: 35.5, minZ: -16, maxZ: -12.4, y0: -5.4, y1: -5.4 })
N.addNavZone({ id: 'stair_east', labelVi: '', labelEn: '', minX: 32.8, maxX: 35.4, minZ: -12.5, maxZ: -3.2, y0: -5.4, y1: -11.2, slopeAxis: 'z' })
N.addNavZone({ id: 'sidewalk_east', labelVi: '', labelEn: '', minX: 29.5, maxX: 44.8, minZ: -68, maxZ: 42, y0: -11.2, y1: -11.2, holes: [{ minX: 33.1, maxX: 35.5, minZ: -16.4, maxZ: -3.6 }] })
N.blockAt(34.2, -8.5, 2.15, 7.2, -11.2, -8.0) // under-stair volume
check('street stair full descent (was wedged mid-flight)', (() => {
  const end = walk({ x: 34.2, z: -12.2, y: -5.4 }, 0, 0.04, undefined, 240)
  return end.z > -2.8 && near(end.y, -11.2)
})())
check('street stair full ascent', (() => {
  const end = walk({ x: 34.2, z: -3.4, y: -11.2 }, 0, -0.04, undefined, 240)
  return end.z < -12.8 && near(end.y, -5.4)
})())
check('skybridge body stays inside parapet (z=-16.05)', (() => {
  const end = walk({ x: 20, z: -14.2, y: -5.4 }, 0, -0.05, undefined, 60)
  return end.z - R >= -16.05
})(), `centre=${walk({ x: 20, z: -14.2, y: -5.4 }, 0, -0.05, undefined, 60).z.toFixed(2)}`)

// --- Step up/down limit between adjoining zones ---
N.clearNavigation()
N.addNavZone({ id: 'low', labelVi: '', labelEn: '', minX: -5, maxX: 0, minZ: -5, maxZ: 5, y0: 0, y1: 0 })
N.addNavZone({ id: 'high', labelVi: '', labelEn: '', minX: 0, maxX: 5, minZ: -5, maxZ: 5, y0: 1.0, y1: 1.0 })
check('cannot step up 1.0m', walk({ x: -1, z: 0, y: 0 }, 0.05, 0, undefined, 60).x <= 0)
N.clearNavigation()
N.addNavZone({ id: 'high', labelVi: '', labelEn: '', minX: -5, maxX: 0, minZ: -5, maxZ: 5, y0: 1.0, y1: 1.0 })
N.addNavZone({ id: 'low', labelVi: '', labelEn: '', minX: 0, maxX: 5, minZ: -5, maxZ: 5, y0: 0, y1: 0 })
check('cannot drop 1.0m', walk({ x: -1, z: 0, y: 1.0 }, 0.05, 0, undefined, 60).x <= 0)
N.clearNavigation()
N.addNavZone({ id: 'low', labelVi: '', labelEn: '', minX: -5, maxX: 0, minZ: -5, maxZ: 5, y0: 0, y1: 0 })
N.addNavZone({ id: 'curb', labelVi: '', labelEn: '', minX: 0, maxX: 5, minZ: -5, maxZ: 5, y0: 0.18, y1: 0.18 })
check('can step up a curb 0.18m', walk({ x: -1, z: 0, y: 0 }, 0.05, 0, undefined, 60).x > 1)

// --- NPC / realtime body collision ---
platforms()
const npc = { circles: [{ x: 1, y: 0, z: 0, r: 0.32 }] }
check('walking into NPC stops at body distance', near(walk({ x: 0, z: 0, y: 0 }, 0.04, 0, npc, 60).x, 0.32))
check('NPC on another floor ignored', walk({ x: 0, z: 0, y: 0 }, 0.04, 0, { circles: [{ x: 1, y: -5.4, z: 0, r: 0.32 }] }, 60).x > 2)
const shove = N.resolveWalkStep(0, 0, 0, 0, 0, R, false, { circles: [{ x: 0.1, y: 0, z: 0, r: 0.34 }] })
check('teleporting peer shove is capped', Math.hypot(shove.x, shove.z) <= 0.16, `moved=${Math.hypot(shove.x, shove.z).toFixed(2)}`)
let pressed = { x: -3.6, z: 0, y: 0 }
for (let i = 0; i < 80; i++) {
  pressed = N.resolveWalkStep(pressed.x, pressed.z, pressed.y, pressed.x - 0.04, pressed.z, R, false,
    { circles: [{ x: -2.9, y: 0, z: 0, r: 0.32 }] })
}
check('NPC + PSD squeeze never crosses PSD', pressed.x > -3.85, `x=${pressed.x.toFixed(2)}`)

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS')
process.exit(failures ? 1 : 0)
