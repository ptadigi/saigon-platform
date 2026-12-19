// Real Line 1 timetable (effective 02/12/2026) driving the trains and the
// LED departure boards at Tan Cang (L1-05). See docs/LICH_TAU.md for
// sources and for which tables are published vs derived from published
// headways. This module is pure logic (no three.js) so scripts can test it
// under node; the scene clock glue lives at the bottom.

export type Direction = 'benThanh' | 'suoiTien'
export type DayType = 'weekday' | 'friday' | 'weekend' | 'special'

export const DIRECTIONS: Direction[] = ['benThanh', 'suoiTien']

// Minutes from the terminus departure to the Tan Cang departure:
// Ben Thanh -> Tan Cang is 8 min, Suoi Tien -> Tan Cang is 21 min
// (full line ~29 min, 14 stations).
export const TAN_CANG_OFFSET: Record<Direction, number> = {
  suoiTien: 8, // departs Ben Thanh, passes Tan Cang 8 min later
  benThanh: 21 // departs Suoi Tien, passes Tan Cang 21 min later
}

const hm = (h: number, minutes: number[]) => minutes.map(m => h * 60 + m)

// Published Ben Thanh departures, Mon-Thu (minutes after midnight).
const BEN_THANH_WEEKDAY: number[] = [
  ...hm(5, [0, 15, 30, 42, 54]),
  ...hm(6, [4, 14, 24, 34, 42, 50, 58]),
  ...hm(7, [4, 10, 16, 22, 28, 34, 40, 46, 52, 58]),
  ...hm(8, [4, 10, 16, 22, 28, 34, 40, 46, 52, 58]),
  ...hm(9, [6, 14, 22, 30, 40, 50]),
  ...hm(10, [0, 10, 20, 30, 40, 50]),
  ...hm(11, [0, 10, 20, 30, 38, 46, 54]),
  ...hm(12, [2, 10, 18, 26, 34, 42, 50, 58]),
  ...hm(13, [8, 18, 28, 38, 48, 58]),
  ...hm(14, [8, 18, 28, 38, 48, 58]),
  ...hm(15, [8, 18, 28, 38, 48, 58]),
  ...hm(16, [8, 18, 28, 36, 44, 52]),
  ...hm(17, [0, 6, 12, 18, 24, 30, 36, 42, 48, 54]),
  ...hm(18, [0, 6, 12, 18, 24, 30, 36, 42, 48, 54]),
  ...hm(19, [0, 8, 16, 24, 32, 40, 50]),
  ...hm(20, [0, 10, 20, 30, 40, 50]),
  ...hm(21, [0, 10, 20, 30, 40, 50]),
  ...hm(22, [0])
]

// Friday = Mon-Thu table plus the late-evening extension to 23:00.
const FRIDAY_EXTRA = hm(22, [15, 30, 45]).concat([23 * 60])

// Weekend: published as headways only (7-8 min in the 10:07-13:02 and
// 15:10-20:40 peaks at Ben Thanh, 10 min otherwise, 12 min after 22:00,
// 05:00-23:00, 125 trips/direction). Derived table: peak steps 8/7 min.
function weekendDepartures(): number[] {
  const out = [5 * 60]
  let t = 5 * 60
  let i = 0
  const peakSteps = [8, 7]
  while (t < 23 * 60) {
    const peak = (t >= 10 * 60 + 7 && t < 13 * 60 + 2) || (t >= 15 * 60 + 10 && t < 20 * 60 + 40)
    t += t >= 22 * 60 ? 12 : peak ? peakSteps[i++ % peakSteps.length] : 10
    if (t < 23 * 60) out.push(t)
  }
  out.push(23 * 60)
  // Keep the final gap inside the published headway band.
  const gap = out[out.length - 1] - out[out.length - 2]
  if (gap < 10) {
    const shift = 10 - gap
    for (let k = out.length - 5; k < out.length - 1; k++) out[k] -= shift
  }
  return out
}

// Suoi Tien departures are not published minute-by-minute in the sources
// used; derived from the published phase (weekday peaks 06:28-09:24,
// 11:32-12:52, 16:30-19:34 at Suoi Tien) with the same trip count shape:
// 6-7 min in peaks, 8-15 min shoulders, first 05:00,
// last 22:00 (23:00 Fri/weekend).
function suoiTienWeekday(): number[] {
  const out = [5 * 60]
  let t = 5 * 60
  let i = 0
  while (t < 22 * 60) {
    let step: number
    if ((t >= 6 * 60 + 28 && t < 9 * 60 + 24) || (t >= 16 * 60 + 30 && t < 19 * 60 + 34)) {
      step = [7, 7, 6][i++ % 3]
    } else if (t < 6 * 60 + 28) {
      step = t < 5 * 60 + 30 ? 15 : t < 6 * 60 ? 12 : 10
    } else if (t < 11 * 60 + 32) {
      step = 9
    } else if (t < 12 * 60 + 52) {
      step = 8
    } else if (t < 16 * 60 + 30) {
      step = 10
    } else if (t < 20 * 60 + 30) {
      step = 8
    } else {
      step = 11
    }
    t += step
    if (t <= 22 * 60) out.push(t)
  }
  return out
}

// 24/12 and 31/12/2026 special service: 264 trips total (132/direction),
// 05:00-23:00, 6-min headway 17:00-19:30, 10-12 min after 22:00.
// Derived from the weekday tables: Ben Thanh peak extended through 19:xx
// plus late extension; Suoi Tien peak tightened to flat 6 min 17:00-19:30
// (regenerated below via insertions) plus the same late extension.
const LATE_SPECIAL = [22 * 60 + 12, 22 * 60 + 24, 22 * 60 + 36, 22 * 60 + 48, 23 * 60]

function specialBenThanh(): number[] {
  const base = BEN_THANH_WEEKDAY.filter(m => m < 19 * 60 || m >= 20 * 60)
  const peak19 = hm(19, [0, 6, 12, 18, 24, 30, 38, 46, 54])
  return [...base, 9 * 60 + 2, 16 * 60 + 56, ...peak19, ...LATE_SPECIAL].sort((a, b) => a - b)
}

function specialSuoiTien(): number[] {
  const base = suoiTienWeekday()
  // Insert four trips inside 17:00-19:30 at the widest gaps so the peak
  // headway tightens toward the published flat 6 minutes.
  const out = [...base]
  for (let n = 0; n < 4; n++) {
    let bestIdx = -1
    let bestGap = 0
    for (let i = 1; i < out.length; i++) {
      if (out[i - 1] >= 17 * 60 && out[i] <= 19 * 60 + 30 && out[i] - out[i - 1] > bestGap) {
        bestGap = out[i] - out[i - 1]
        bestIdx = i
      }
    }
    if (bestIdx > 0) out.splice(bestIdx, 0, Math.round((out[bestIdx - 1] + out[bestIdx]) / 2))
  }
  return [...out, ...LATE_SPECIAL].sort((a, b) => a - b)
}

const TABLES: Record<DayType, Record<Direction, number[]>> = {
  weekday: { suoiTien: BEN_THANH_WEEKDAY, benThanh: suoiTienWeekday() },
  friday: {
    suoiTien: [...BEN_THANH_WEEKDAY, ...FRIDAY_EXTRA],
    benThanh: [...suoiTienWeekday(), ...FRIDAY_EXTRA]
  },
  weekend: { suoiTien: weekendDepartures(), benThanh: weekendDepartures() },
  special: { suoiTien: specialBenThanh(), benThanh: specialSuoiTien() }
}

// Terminus departure minutes for a direction/day type.
export function terminusDepartures(dir: Direction, day: DayType): number[] {
  return TABLES[day][dir]
}

// Tan Cang departure minutes (same service day, may exceed 24:00 for the
// last Friday/weekend trips: 23:08 / 23:21).
export function tanCangDepartures(dir: Direction, day: DayType): number[] {
  return TABLES[day][dir].map(m => m + TAN_CANG_OFFSET[dir])
}

export function dayTypeOf(date: Date): DayType {
  // Special New Year service days under the 02/12/2026 timetable.
  if (date.getFullYear() === 2026 && date.getMonth() === 11 && (date.getDate() === 24 || date.getDate() === 31)) {
    return 'special'
  }
  const d = date.getDay()
  return d === 5 ? 'friday' : d === 0 || d === 6 ? 'weekend' : 'weekday'
}

export interface Departure {
  dir: Direction
  // Absolute scene minutes (dayOffset * 1440 + minute of day, where the
  // minute of day may itself exceed 1440 for after-midnight last trips).
  at: number
  minuteOfDay: number // wrapped 0..1439 for display
  dayOffset: number // 0 = today, 1 = tomorrow, -1 = yesterday's late trip
  minutesUntil: number // at - now (scene minutes, fractional)
}

// Next `count` Tan Cang departures in one direction at/after `now`
// (absolute scene minutes). `dayTypeAt` resolves the timetable for a day
// offset so after-midnight and next-morning trips use the right table.
export function nextDepartures(
  dir: Direction,
  now: number,
  count: number,
  dayTypeAt: (dayOffset: number) => DayType
): Departure[] {
  const out: Departure[] = []
  for (let off = -1; out.length < count && off <= 2; off++) {
    for (const m of tanCangDepartures(dir, dayTypeAt(off))) {
      const at = off * 1440 + m
      if (at >= now - 1e-9) {
        out.push({
          dir,
          at,
          minuteOfDay: ((m % 1440) + 1440) % 1440,
          dayOffset: off,
          minutesUntil: at - now
        })
        if (out.length >= count) break
      }
    }
  }
  return out
}

// Most recent departure at/before `now` (for "train just left" states).
export function lastDeparture(
  dir: Direction,
  now: number,
  dayTypeAt: (dayOffset: number) => DayType
): Departure | undefined {
  let best: Departure | undefined
  for (let off = -1; off <= 0; off++) {
    for (const m of tanCangDepartures(dir, dayTypeAt(off))) {
      const at = off * 1440 + m
      if (at <= now && (!best || at > best.at)) {
        best = {
          dir,
          at,
          minuteOfDay: ((m % 1440) + 1440) % 1440,
          dayOffset: off,
          minutesUntil: at - now
        }
      }
    }
  }
  return best
}

export function formatMinuteOfDay(minuteOfDay: number): string {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Scene clock, two modes (docs/REALTIME.md):
//  - 'real' (default): the station clock IS the real Vietnam clock
//    (Asia/Ho_Chi_Minh) at real speed. Trains/boards follow the real
//    timetable at the real time, identical for every visitor.
//  - 'preset': visitor pressed Morning/Sunset/Night — lighting, HUD clock,
//    trains and boards follow that chosen time on THEIR screen only,
//    running x60 from the preset so departures arrive in reasonable time.
//    Other visitors (and their 3D person models) are unaffected.
// "Giờ thật" returns to real mode.
// ---------------------------------------------------------------------------

export const SCENE_CLOCK_RATE = 60 // preset mode: scene seconds per real second
export type ClockMode = 'real' | 'preset'

const vnFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})

export interface VnNow { date: Date; minutes: number }

// Real Vietnam wall clock right now. `date` is a local Date carrying the
// VN calendar fields so dayTypeOf() reads the VN weekday/special days.
export function vnNow(at: Date = new Date()): VnNow {
  const parts: Record<string, number> = {}
  for (const part of vnFormat.formatToParts(at)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  const date = new Date(parts.year, parts.month - 1, parts.day)
  const minutes =
    (parts.hour % 24) * 60 + parts.minute + (parts.second + at.getMilliseconds() / 1000) / 60
  return { date, minutes }
}

const bootVn = vnNow()
export const sceneClock = {
  mode: 'real' as ClockMode,
  minutes: bootVn.minutes, // within current scene day, wraps at 1440
  dayOffset: 0,
  baseDate: bootVn.date
}

export function sceneDayTypeAt(dayOffset: number): DayType {
  const d = new Date(sceneClock.baseDate)
  d.setDate(d.getDate() + sceneClock.dayOffset + dayOffset)
  return dayTypeOf(d)
}

export function sceneNow(): number {
  return sceneClock.minutes
}

// Back to the real clock: re-anchor the calendar to today in Vietnam so a
// preset excursion that swept past midnight cannot skew the date.
export function setRealClockMode(): void {
  const now = vnNow()
  sceneClock.mode = 'real'
  sceneClock.baseDate = now.date
  sceneClock.dayOffset = 0
  sceneClock.minutes = now.minutes
}

export function setPresetClockMode(): void {
  sceneClock.mode = 'preset'
}

// Advance the scene clock by real dt seconds. Returns true when the clock
// jumped (preset change / timelapse sweep / tab slept) so trains and
// boards re-sync instead of chasing departures that were swept past.
export function advanceSceneClock(dt: number, displayMinutes: number, transitioning: boolean): boolean {
  if (transitioning) {
    sceneClock.minutes = ((displayMinutes % 1440) + 1440) % 1440
    return true
  }
  if (sceneClock.mode === 'real') {
    const now = vnNow()
    const jumped =
      Math.abs(now.minutes - sceneClock.minutes) > 2 ||
      now.date.getTime() !== sceneClock.baseDate.getTime()
    sceneClock.baseDate = now.date
    sceneClock.dayOffset = 0
    sceneClock.minutes = now.minutes
    return jumped
  }
  const drift = Math.abs(displayMinutes - sceneClock.minutes)
  if (drift > 1.5 && drift < 1440 - 1.5) {
    // Instant preset jump (boot / verify hook / button after a pause).
    sceneClock.minutes = displayMinutes
    return true
  }
  sceneClock.minutes += dt * (SCENE_CLOCK_RATE / 60)
  while (sceneClock.minutes >= 1440) {
    sceneClock.minutes -= 1440
    sceneClock.dayOffset += 1
  }
  return false
}
