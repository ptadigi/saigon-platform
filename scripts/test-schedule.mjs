// Logic tests for src/schedule.ts (run: node scripts/test-schedule.mjs).
// Bundles the TS module with esbuild, then asserts timetable behaviour:
// next departures, Friday extension, weekend table, after midnight.
import { buildSync } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = join(mkdtempSync(join(tmpdir(), 'sched-')), 'schedule.mjs')
buildSync({ entryPoints: ['src/schedule.ts'], bundle: true, format: 'esm', outfile: out })
const S = await import(pathToFileURL(out).href)

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
  if (!cond) failures++
}
const fmt = S.formatMinuteOfDay
const at = (dir, now, day) => S.nextDepartures(dir, now, 2, () => day)

// Published Ben Thanh table shape
const bt = S.terminusDepartures('suoiTien', 'weekday')
check('Ben Thanh weekday first/last', bt[0] === 300 && bt[bt.length - 1] === 1320, `${bt.length} trips`)
check('Ben Thanh weekday sorted unique', bt.every((m, i) => i === 0 || m > bt[i - 1]))
const fri = S.terminusDepartures('suoiTien', 'friday')
check(
  'Friday extension 22:15-23:00',
  fri.length === bt.length + 4 && fri[fri.length - 1] === 1380 && fri.includes(22 * 60 + 15)
)
const wk = S.terminusDepartures('suoiTien', 'weekend')
check('Weekend 125 trips 05:00-23:00', wk.length === 125 && wk[0] === 300 && wk[wk.length - 1] === 1380)
const wkGaps = wk.slice(1).map((m, i) => m - wk[i])
check('Weekend headways within 7-12', wkGaps.every(g => g >= 7 && g <= 12), `min ${Math.min(...wkGaps)} max ${Math.max(...wkGaps)}`)
const wkLate = wk.filter(m => m >= 22 * 60)
check('Weekend after 22:00 headway 10-12', wkLate.slice(1).every((m, i) => m - wkLate[i] >= 10 && m - wkLate[i] <= 12), wkLate.map(fmt).join(','))
const st = S.terminusDepartures('benThanh', 'weekday')
check('Suoi Tien weekday 123 trips first/last', st.length === 123 && st[0] === 300 && st[st.length - 1] === 1320, `${st.length} trips`)
// Published daily totals cross-check: 246 / 254 / 250 / 264
for (const [day, total] of [['weekday', 246], ['friday', 254], ['weekend', 250], ['special', 264]]) {
  const sum = S.terminusDepartures('suoiTien', day).length + S.terminusDepartures('benThanh', day).length
  check(`Daily total ${day} = ${total}`, sum === total, `${sum}`)
}
const sp = S.terminusDepartures('suoiTien', 'special')
check('Special 05:00-23:00, 6-min 17:00-19:30 peak', sp[0] === 300 && sp[sp.length - 1] === 1380 &&
  sp.filter(m => m >= 17 * 60 && m <= 19 * 60 + 30).every((m, i, a) => i === 0 || m - a[i - 1] <= 8))
const spLate = sp.filter(m => m >= 22 * 60)
check('Special after 22:00 headway 10-12', spLate.slice(1).every((m, i) => m - spLate[i] >= 10 && m - spLate[i] <= 12), spLate.map(fmt).join(','))

// Tan Cang offsets: first Suoi Tien-bound 05:08, last 22:08 (23:08 Fri)
const tcST = S.tanCangDepartures('suoiTien', 'weekday')
check('Tan Cang -> Suoi Tien first/last', fmt(tcST[0]) === '05:08' && fmt(tcST[tcST.length - 1]) === '22:08')
const tcSTFri = S.tanCangDepartures('suoiTien', 'friday')
check('Tan Cang -> Suoi Tien Fri last 23:08', fmt(tcSTFri[tcSTFri.length - 1]) === '23:08')
const tcBT = S.tanCangDepartures('benThanh', 'weekday')
check('Tan Cang -> Ben Thanh first 05:21', fmt(tcBT[0]) === '05:21')

// Next departure at the sunset preset 17:26, weekday
const n1 = at('suoiTien', 17 * 60 + 26, 'weekday')
check('17:26 -> Suoi Tien next 17:26 then 17:32', fmt(n1[0].minuteOfDay) === '17:26' && fmt(n1[1].minuteOfDay) === '17:32', n1.map(d => fmt(d.minuteOfDay)).join(','))
const n2 = at('suoiTien', 17 * 60 + 27, 'weekday')
check('17:27 -> Suoi Tien next 17:32 (5 min)', fmt(n2[0].minuteOfDay) === '17:32' && Math.round(n2[0].minutesUntil) === 5)
const n3 = at('benThanh', 7 * 60 + 30, 'weekday')
check('07:30 -> Ben Thanh next exists within 10 min', n3[0].minutesUntil >= 0 && n3[0].minutesUntil <= 10, fmt(n3[0].minuteOfDay))

// After last train: next is tomorrow 05:08
const late = S.nextDepartures('suoiTien', 22 * 60 + 30, 1, off => (off === 0 ? 'weekday' : 'weekday'))[0]
check('22:30 weekday -> tomorrow 05:08', late.dayOffset === 1 && fmt(late.minuteOfDay) === '05:08', fmt(late.minuteOfDay))
// Friday late: 22:30 still has 22:38 (22:30+8) same day
const lateFri = at('suoiTien', 22 * 60 + 30, 'friday')[0]
check('22:30 Friday -> 22:38 same day', lateFri.dayOffset === 0 && fmt(lateFri.minuteOfDay) === '22:38')
// After midnight: Friday's 23:21 Ben Thanh-bound is still "today" at 00:10 Sat
const afterMid = S.nextDepartures('benThanh', 10, 1, off => (off < 0 ? 'friday' : 'weekend'))[0]
check('00:10 after Friday -> 05:21 weekend (23:21 already gone)', fmt(afterMid.minuteOfDay) === '05:21', fmt(afterMid.minuteOfDay))
const beforeMid = S.nextDepartures('benThanh', 23 * 60 + 15, 1, off => (off === 0 ? 'friday' : 'weekend'))[0]
check('23:15 Friday -> Ben Thanh 23:21', fmt(beforeMid.minuteOfDay) === '23:21' && beforeMid.dayOffset === 0)
// Weekend next at 20:30 within peak headway
const wkNext = at('suoiTien', 20 * 60 + 30, 'weekend')[0]
check('20:30 weekend -> next within 11 min', wkNext.minutesUntil >= 0 && wkNext.minutesUntil <= 11, fmt(wkNext.minuteOfDay))

// Day type mapping (2026-12-18 is a Friday)
check('dayTypeOf Friday', S.dayTypeOf(new Date(2026, 11, 18)) === 'friday')
check('dayTypeOf Saturday', S.dayTypeOf(new Date(2026, 11, 19)) === 'weekend')
check('dayTypeOf Monday', S.dayTypeOf(new Date(2026, 11, 21)) === 'weekday')
check('dayTypeOf 24/12/2026 special', S.dayTypeOf(new Date(2026, 11, 24)) === 'special')
check('dayTypeOf 31/12/2026 special', S.dayTypeOf(new Date(2026, 11, 31)) === 'special')
check('dayTypeOf 24/12/2027 not special', S.dayTypeOf(new Date(2027, 11, 24)) !== 'special')

// Real clock is the default: minutes track Asia/Ho_Chi_Minh wall time.
check('scene clock defaults to real mode', S.sceneClock.mode === 'real')
const vn = S.vnNow(new Date('2026-12-19T11:20:30Z')) // 18:20:30 in Vietnam
check('vnNow converts to Vietnam time', Math.abs(vn.minutes - (18 * 60 + 20.5)) < 0.01, `${vn.minutes}`)
check('vnNow date is VN calendar day', vn.date.getFullYear() === 2026 && vn.date.getMonth() === 11 && vn.date.getDate() === 19)
const vnLate = S.vnNow(new Date('2026-12-19T17:30:00Z')) // 00:30 next day VN
check('vnNow crosses VN midnight', vnLate.date.getDate() === 20 && Math.abs(vnLate.minutes - 30) < 0.01)
S.setRealClockMode()
S.advanceSceneClock(0.016, S.sceneClock.minutes, false)
check('real clock stays on VN now', Math.abs(S.sceneClock.minutes - S.vnNow().minutes) < 0.1)

// Preset clock x60 + midnight wrap (personal Sáng/Chiều/Tối mode)
S.setPresetClockMode()
S.sceneClock.minutes = 23 * 60 + 59.5
S.sceneClock.dayOffset = 0
const jumped = S.advanceSceneClock(1, 23 * 60 + 59.5, false)
check('preset clock x60 wraps midnight', !jumped && S.sceneClock.minutes < 1 && S.sceneClock.dayOffset === 1, `${S.sceneClock.minutes}`)
const jump2 = S.advanceSceneClock(0.016, 7 * 60 + 30, false)
check('preset clock jump detected', jump2 && S.sceneClock.minutes === 450)

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS')
process.exit(failures ? 1 : 0)
