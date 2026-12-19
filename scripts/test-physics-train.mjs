// Logic tests for train physics / door-PSD alignment / train audio gain /
// puddle wet fraction (run: node scripts/test-physics-train.mjs).
// Bundles the TS modules with esbuild, then asserts the motion profile
// stays inside metro limits and the state machine honours stop -> doors
// -> depart ordering in both directions.
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const outdir = mkdtempSync(join(tmpdir(), 'train-physics-'))
buildSync({
  entryPoints: ['src/train.ts', 'src/audio.ts', 'src/waterline.ts'],
  bundle: true,
  format: 'esm',
  outdir,
  logLevel: 'silent'
})
const T = await import(pathToFileURL(join(outdir, 'train.js')).href)
const A = await import(pathToFileURL(join(outdir, 'audio.js')).href)
const W = await import(pathToFileURL(join(outdir, 'waterline.js')).href)

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
  if (!cond) failures++
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps
const P = T.TRAIN_PHYSICS

// --- Profile limits -------------------------------------------------------
check('entry speed is metro-plausible (<=72 km/h)', P.entrySpeed <= 20 && P.entrySpeed > 10, `${P.entrySpeed.toFixed(2)} m/s`)
check('exit speed below cap', P.exitSpeed <= P.maxSpeed, `${P.exitSpeed.toFixed(2)} m/s`)
check('accel/brake/jerk caps sane', P.maxAccel <= 1.0 && P.maxBrake <= 0.9 && P.maxJerk <= 0.7,
  `a=${P.maxAccel} b=${P.maxBrake} j=${P.maxJerk}`)

let maxSpeed = 0
let maxAccel = 0
let maxBrake = 0
let maxJerk = 0
let prevA = null
let monotoneArrive = true
let prevTravel = -Infinity
for (let t = 0; t <= P.arriveSeconds; t += 0.01) {
  const s = T.arrivalStateAt(t)
  maxSpeed = Math.max(maxSpeed, s.speed)
  maxBrake = Math.max(maxBrake, -s.acceleration)
  if (prevA !== null) maxJerk = Math.max(maxJerk, Math.abs(s.acceleration - prevA) / 0.01)
  prevA = s.acceleration
  if (s.travel < prevTravel - 1e-9) monotoneArrive = false
  prevTravel = s.travel
}
prevA = null
for (let t = 0; t <= P.departSeconds; t += 0.01) {
  const s = T.departureStateAt(t)
  maxSpeed = Math.max(maxSpeed, s.speed)
  maxAccel = Math.max(maxAccel, s.acceleration)
  if (prevA !== null) maxJerk = Math.max(maxJerk, Math.abs(s.acceleration - prevA) / 0.01)
  prevA = s.acceleration
}
check('profile never exceeds speed cap', maxSpeed <= P.maxSpeed + 1e-9, `${maxSpeed.toFixed(2)} m/s`)
check('profile accel within cap', maxAccel <= P.maxAccel + 1e-9, `${maxAccel.toFixed(3)} m/s^2`)
check('profile braking within cap', maxBrake <= P.maxBrake + 1e-9, `${maxBrake.toFixed(3)} m/s^2`)
check('profile jerk within cap (no giật)', maxJerk <= P.maxJerk + 0.02, `${maxJerk.toFixed(3)} m/s^3`)
check('arrival travel monotone', monotoneArrive)

const a0 = T.arrivalStateAt(0)
const a1 = T.arrivalStateAt(P.arriveSeconds)
check('arrival starts at -190 m at entry speed', near(a0.travel, -190, 1e-6) && near(a0.speed, P.entrySpeed, 1e-6))
check('arrival stops exactly at PSD point, speed 0, accel 0',
  near(a1.travel, 0, 1e-6) && near(a1.speed, 0, 1e-6) && near(a1.acceleration, 0, 1e-6),
  `travel=${a1.travel.toFixed(6)} v=${a1.speed.toFixed(6)} a=${a1.acceleration.toFixed(6)}`)
const d0 = T.departureStateAt(0)
const d1 = T.departureStateAt(P.departSeconds)
check('departure starts stopped at PSD point', near(d0.travel, 0) && near(d0.speed, 0) && near(d0.acceleration, 0))
check('departure despawns at +190 m', near(d1.travel, 190, 1e-6), `${d1.travel.toFixed(4)} m`)

// Numeric integration of speed matches analytic distance (no drift).
let integral = 0
for (let t = 0; t < P.arriveSeconds; t += 0.001) integral += T.arrivalStateAt(t + 0.0005).speed * 0.001
check('arrival distance integrates to 190 m', Math.abs(integral - 190) < 0.05, `${integral.toFixed(3)} m`)

// --- Doors ----------------------------------------------------------------
check('doors closed at dwell start/end', T.doorOpenAt(0) === 0 && T.doorOpenAt(P.dwellSeconds) === 0)
check('doors fully open mid-dwell', T.doorOpenAt(P.dwellSeconds / 2) === 1)
let maxDoorRate = 0
for (let t = 0; t < P.dwellSeconds; t += 0.01) {
  maxDoorRate = Math.max(maxDoorRate, Math.abs(T.doorOpenAt(t + 0.01) - T.doorOpenAt(t)) / 0.01)
}
check('door leaf peak speed plausible (<=0.65 m/s)', maxDoorRate * 0.62 <= 0.65, `${(maxDoorRate * 0.62).toFixed(2)} m/s`)

// Door centres match PSD stop bays (rails.ts: first -60.75, step 4.5,
// stop bays start index 8, 12 bays) for both directions (symmetric set).
const psdCentres = Array.from({ length: 12 }, (_, k) => -60.75 + (8 + k) * 4.5)
check('12 train doors align with PSD bays',
  T.TRAIN_DOOR_CENTRES_Z.length === 12 &&
    T.TRAIN_DOOR_CENTRES_Z.every((z, i) => near(z, psdCentres[i], 1e-9)),
  T.TRAIN_DOOR_CENTRES_Z.join(','))
check('door set symmetric (Ben Thanh turn keeps alignment)',
  T.TRAIN_DOOR_CENTRES_Z.every(z => T.TRAIN_DOOR_CENTRES_Z.includes(-z)))

// Opposite tracks cannot intersect: centre distance vs body widths.
const trackGap = Math.abs(T.TRAIN_TRACKS.suoiTien.x - T.TRAIN_TRACKS.benThanh.x)
check('two directions cannot xuyên nhau', trackGap > 2 * T.TRAIN_BODY_HALF_WIDTH + 1,
  `centres ${trackGap.toFixed(2)} m, body half-width ${T.TRAIN_BODY_HALF_WIDTH} m`)
check('axle offsets inside body, 12 axles',
  T.TRAIN_AXLE_OFFSETS_Z.length === 12 && T.TRAIN_AXLE_OFFSETS_Z.every(z => Math.abs(z) < 27))

// --- State machine ----------------------------------------------------------
function runCycle(mode, spawnNow, departureAt, dt = 1 / 60) {
  const m = T.createTrainMotionState()
  const log = []
  let now = spawnNow
  for (let i = 0; i < 60 * 180; i++) {
    T.stepTrainMotion(m, dt, now, departureAt, mode)
    log.push({ ...m })
    if (m.phase === 'idle' && log.length > 1) break
    now += mode === 'real' ? dt / 60 : dt // preset clock: 1 scene-min per real second
  }
  return log
}

// Real clock: spawn exactly one arrive+dwell before the minute, dwell
// must end (departure starts) on the scheduled minute.
{
  const dep = 17 * 60 + 32
  const leadMin = (P.arriveSeconds + P.dwellSeconds) / 60
  const log = runCycle('real', dep - leadMin, dep)
  const phases = [...new Set(log.map(s => s.phase))]
  check('real cycle phase order', phases.join('>') === 'arriving>dwelling>departing>idle', phases.join('>'))
  check('doors never open while moving',
    log.every(s => s.phase === 'dwelling' || s.doorOpen === 0))
  check('train stopped while doors open',
    log.every(s => s.doorOpen === 0 || (s.speed === 0 && s.travel === 0)))
  const firstDeparting = log.findIndex(s => s.phase === 'departing')
  check('doors fully closed before departing',
    firstDeparting > 0 && log[firstDeparting].doorOpen === 0 && log[firstDeparting - 1].doorOpen < 0.02)
  const departStartSec = firstDeparting / 60
  check('dwell ends on scheduled minute (real clock)',
    Math.abs(departStartSec - (P.arriveSeconds + P.dwellSeconds)) < 0.1,
    `${departStartSec.toFixed(2)} s after spawn`)
  check('cycle ends idle at +190 m', log[log.length - 1].phase === 'idle' && near(log[log.length - 1].travel, 190))
}

// Past departure is never served (stale ghost train regression).
{
  const m = T.createTrainMotionState()
  T.stepTrainMotion(m, 0.016, 1000, 999, 'preset')
  check('past departure not served', m.phase === 'idle')
  const m2 = T.createTrainMotionState()
  T.stepTrainMotion(m2, 0.016, 1000, 999.9, 'real')
  check('past departure not served (real)', m2.phase === 'idle')
}

// Far-future departure does not spawn early.
{
  const m = T.createTrainMotionState()
  T.stepTrainMotion(m, 0.016, 1000, 1030, 'preset')
  check('no early spawn beyond lead', m.phase === 'idle')
}

// Preset boot with departure at hand: at platform, doors closed, then open.
{
  const m = T.createTrainMotionState()
  T.stepTrainMotion(m, 0, 1046, 1046, 'preset')
  check('preset boot spawns dwelling with doors closed',
    m.phase === 'dwelling' && m.doorOpen === 0 && m.travel === 0)
  T.stepTrainMotion(m, P.doorSeconds, 1046, 1046, 'preset')
  check('doors open after stop (preset boot)', m.doorOpen === 1)
}

// Large dt carries leftover across phases instead of losing time.
{
  const m = T.createTrainMotionState()
  T.stepTrainMotion(m, 0, 0, 12, 'preset')
  T.stepTrainMotion(m, P.arriveSeconds + P.dwellSeconds + 1, 0, 12, 'preset')
  check('large dt lands 1 s into departing',
    m.phase === 'departing' && Math.abs(m.phaseTime - 1) < 1e-9 && m.doorOpen === 0,
    `${m.phase} t=${m.phaseTime}`)
  const m2 = T.createTrainMotionState()
  T.stepTrainMotion(m2, 0, 0, 12, 'preset')
  T.stepTrainMotion(m2, 10000, 0, 12, 'preset')
  check('huge dt ends idle, no hang', m2.phase === 'idle')
}

// --- Audio gain/pan ---------------------------------------------------------
check('dwelling train is quiet, moving train is loud',
  A.trainVoiceGain(0, 4, true) < 0.08 && A.trainVoiceGain(18, 4, true) > 0.8,
  `idle=${A.trainVoiceGain(0, 4, true).toFixed(3)} fast=${A.trainVoiceGain(18, 4, true).toFixed(3)}`)
check('gain grows with speed, falls with distance',
  A.trainVoiceGain(5, 10, true) < A.trainVoiceGain(15, 10, true) &&
    A.trainVoiceGain(15, 5, true) > A.trainVoiceGain(15, 60, true))
check('absent train silent', A.trainVoiceGain(18, 4, false) === 0)
check('pan: source to the right pans right at yaw 0', A.stereoPan(5, 0, 0) > 0.5)
check('pan: source ahead centres', Math.abs(A.stereoPan(0, -10, 0)) < 1e-9)
check('pan bounded', Math.abs(A.stereoPan(-100, 1, 2.2)) <= 0.85)

// --- Puddle wet fraction / splash -------------------------------------------
check('wet fraction bounded', [0, -16.8, 3, -20].every(x => {
  const f = W.puddleWetFraction(x, 0)
  return f >= 0 && f <= 1
}))
check('dry track area has no puddle wetness', W.puddleWetFraction(-8.4, 0) === 0)
check('stairwell excluded from puddles', W.puddleWetFraction(0, -14) === 0)
{
  const before = W.rippleSeeds.map(v => v.w)
  W.splash(-8.4, 0, 100, 1) // dry: must not consume a ripple slot
  check('splash on dry ground is a no-op', W.rippleSeeds.every((v, i) => v.w === before[i]))
}

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS')
process.exit(failures ? 1 : 0)
