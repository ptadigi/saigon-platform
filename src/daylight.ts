import * as T from 'three'
import { asin, atan, clamp, float, renderGroup, smoothstep, texture, uniform, vec2 } from 'three/tsl'

export type TimeOfDay = 'morning' | 'sunset' | 'night'

export const TIME_LABELS: Record<TimeOfDay, { timeStr: string; vi: string; en: string }> = {
  morning: { timeStr: '07:30', vi: 'Sáng · 07:30', en: 'Morning · 07:30' },
  sunset: { timeStr: '17:26', vi: 'Chiều · 17:26', en: 'Sunset · 17:26' },
  night: { timeStr: '20:30', vi: 'Tối · 20:30', en: 'Night · 20:30' }
}

export const currentTimeOfDay: { value: TimeOfDay } = { value: 'sunset' }

// Low golden-hour Saigon sunset from WSW (behind downtown District 1 / Vinhomes direction)
export const sunDir = new T.Vector3(-0.56, 0.23, -0.79).normalize()
export const solarPower = new T.Color(11.5, 7.2, 4.2)

// High tropical monsoon summer sun in 2126
export const summerSun = new T.Vector3(0.58, 0.88, 0.42).normalize()
export const summerPower = new T.Color(5.8, 5.6, 5.0)

// 3D volumetric GI probe grid covering 137.5m station, 1F concourse & Ground G plazas
export const cells = new T.Vector3(34, 14, 96)
export const origin = new T.Vector3(-33.5, -11.8, -72.0)
export const pitch = 1.5

// Modelled 3-car train length (3 x 18m cars + cab noses = 60.0m; the
// real Hitachi set is 61.5m, but nose/tail uniforms must match the model)
export const trainLength = 60.0
export const trainSpeed = 13.5
export const nose = uniform(-160).setGroup(renderGroup)

// Real-time Time-of-Day lighting, atmospheric & emissive TSL uniforms
export const sunDirU = uniform(sunDir.clone())
export const probeDayTintU = uniform(new T.Vector3(1.0, 1.0, 1.0))
export const ambientSkyU = uniform(new T.Vector3(0.62, 0.72, 0.88))
export const ambientGroundU = uniform(new T.Vector3(0.25, 0.20, 0.15))
export const lampBounceU = uniform(0.44)
export const nightPoolGainU = uniform(0.25)
export const stationLampGainU = uniform(1.0)
export const exteriorLampGainU = uniform(0.95)

export const skyZenithU = uniform(new T.Vector3(0.15, 0.34, 0.68))
export const skyHorizonU = uniform(new T.Vector3(0.86, 0.48, 0.24))
export const skyHazeU = uniform(new T.Vector3(0.76, 0.51, 0.36))
export const cloudDarkU = uniform(new T.Vector3(0.24, 0.22, 0.35))
export const cloudLitU = uniform(new T.Vector3(1.16, 0.72, 0.36))
export const sunDiscColU = uniform(new T.Vector3(1.0, 0.54, 0.16))
export const sunDiscGainU = uniform(1.0)
export const photoMixU = uniform(0.58)
export const starGainU = uniform(0.0)

export const volBeamColU = uniform(new T.Vector3(1.0, 0.55, 0.19))
export const volBeamGainU = uniform(1.0)
export const lensHaloGainU = uniform(1.0)
export const exposurePresetU = uniform(1.1)

export const TIME_PRESET_LIGHT = {
  morning: {
    sunVec: new T.Vector3(0.48, 0.46, 0.75).normalize(),
    sunCol: new T.Color(8.0, 7.8, 7.4),
    fogCol: new T.Color(0.56, 0.71, 0.88),
    fogDensity: 0.0014,
    envIntensity: 1.12
  },
  sunset: {
    sunVec: sunDir.clone(),
    sunCol: new T.Color(11.5, 7.2, 4.2),
    fogCol: new T.Color(0.76, 0.51, 0.36),
    fogDensity: 0.0018,
    envIntensity: 1.0
  },
  night: {
    sunVec: new T.Vector3(-0.32, 0.64, 0.69).normalize(),
    sunCol: new T.Color(0.42, 0.56, 0.92),
    fogCol: new T.Color(0.032, 0.045, 0.088),
    fogDensity: 0.0021,
    envIntensity: 0.26
  }
} as const

// Minutes after midnight for each preset; the HUD clock timelapses between
// these while a time-of-day transition runs (see illumination.ts).
export const TIME_MINUTES: Record<TimeOfDay, number> = {
  morning: 7 * 60 + 30,
  sunset: 17 * 60 + 26,
  night: 20 * 60 + 30
}

export function formatClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// Label follows the running clock, not the destination preset.
export function clockPeriod(minutes: number): TimeOfDay {
  return minutes < 11 * 60 ? 'morning' : minutes < 19 * 60 ? 'sunset' : 'night'
}

// Full interpolatable lighting state for one preset: every TSL uniform plus
// the sun/fog/environment values illumination.ts applies to the scene.
export interface TimeLightState {
  sunVec: T.Vector3
  sunCol: T.Color
  fogCol: T.Color
  fogDensity: number
  envIntensity: number
  probeDayTint: T.Vector3
  ambientSky: T.Vector3
  ambientGround: T.Vector3
  skyZenith: T.Vector3
  skyHorizon: T.Vector3
  skyHaze: T.Vector3
  cloudDark: T.Vector3
  cloudLit: T.Vector3
  sunDiscCol: T.Vector3
  volBeamCol: T.Vector3
  lampBounce: number
  nightPoolGain: number
  stationLampGain: number
  exteriorLampGain: number
  sunDiscGain: number
  photoMix: number
  starGain: number
  volBeamGain: number
  lensHaloGain: number
  exposure: number
}

const v3 = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

const TIME_PRESET_UNIFORMS: Record<
  TimeOfDay,
  Omit<TimeLightState, 'sunVec' | 'sunCol' | 'fogCol' | 'fogDensity' | 'envIntensity'>
> = {
  morning: {
    probeDayTint: v3(0.95, 1.05, 1.18),
    ambientSky: v3(0.66, 0.84, 1.05),
    ambientGround: v3(0.30, 0.28, 0.24),
    skyZenith: v3(0.14, 0.44, 0.86),
    skyHorizon: v3(0.62, 0.8, 0.96),
    skyHaze: v3(0.56, 0.71, 0.88),
    cloudDark: v3(0.58, 0.66, 0.78),
    cloudLit: v3(1.22, 1.24, 1.26),
    sunDiscCol: v3(1.0, 0.94, 0.8),
    volBeamCol: v3(0.95, 0.96, 0.88),
    lampBounce: 0.14,
    nightPoolGain: 0.0,
    stationLampGain: 0.35,
    exteriorLampGain: 0.0,
    sunDiscGain: 0.82,
    photoMix: 0.15,
    starGain: 0.0,
    volBeamGain: 0.45,
    lensHaloGain: 0.55,
    exposure: 0.95
  },
  sunset: {
    probeDayTint: v3(1.1, 1.06, 1.02),
    ambientSky: v3(0.62, 0.72, 0.88),
    ambientGround: v3(0.25, 0.20, 0.15),
    skyZenith: v3(0.15, 0.34, 0.68),
    skyHorizon: v3(0.86, 0.48, 0.24),
    skyHaze: v3(0.76, 0.51, 0.36),
    cloudDark: v3(0.24, 0.22, 0.35),
    cloudLit: v3(1.16, 0.72, 0.36),
    sunDiscCol: v3(1.0, 0.54, 0.16),
    volBeamCol: v3(1.0, 0.55, 0.19),
    lampBounce: 0.44,
    nightPoolGain: 0.28,
    stationLampGain: 1.0,
    exteriorLampGain: 0.95,
    sunDiscGain: 1.0,
    photoMix: 0.58,
    starGain: 0.0,
    volBeamGain: 1.0,
    lensHaloGain: 1.0,
    exposure: 1.1
  },
  night: {
    probeDayTint: v3(0.18, 0.25, 0.42),
    ambientSky: v3(0.045, 0.068, 0.13),
    ambientGround: v3(0.034, 0.03, 0.034),
    skyZenith: v3(0.015, 0.03, 0.075),
    skyHorizon: v3(0.05, 0.07, 0.13),
    skyHaze: v3(0.032, 0.045, 0.088),
    cloudDark: v3(0.028, 0.036, 0.065),
    cloudLit: v3(0.14, 0.17, 0.26),
    sunDiscCol: v3(0.68, 0.78, 0.96),
    volBeamCol: v3(0.45, 0.62, 0.95),
    lampBounce: 1.0,
    nightPoolGain: 1.25,
    stationLampGain: 1.95,
    exteriorLampGain: 2.25,
    sunDiscGain: 0.18,
    photoMix: 0.0,
    starGain: 1.0,
    volBeamGain: 0.18,
    lensHaloGain: 0.0,
    exposure: 1.22
  }
}

const VEC_KEYS = [
  'sunVec',
  'probeDayTint',
  'ambientSky',
  'ambientGround',
  'skyZenith',
  'skyHorizon',
  'skyHaze',
  'cloudDark',
  'cloudLit',
  'sunDiscCol',
  'volBeamCol'
] as const
const COL_KEYS = ['sunCol', 'fogCol'] as const
const NUM_KEYS = [
  'fogDensity',
  'envIntensity',
  'lampBounce',
  'nightPoolGain',
  'stationLampGain',
  'exteriorLampGain',
  'sunDiscGain',
  'photoMix',
  'starGain',
  'volBeamGain',
  'lensHaloGain',
  'exposure'
] as const

export function timePresetState(mode: TimeOfDay): TimeLightState {
  const light = TIME_PRESET_LIGHT[mode]
  const uni = TIME_PRESET_UNIFORMS[mode]
  const state = {
    sunVec: light.sunVec.clone(),
    sunCol: light.sunCol.clone(),
    fogCol: light.fogCol.clone(),
    fogDensity: light.fogDensity,
    envIntensity: light.envIntensity
  } as TimeLightState
  for (const k of VEC_KEYS) if (k !== 'sunVec') state[k] = uni[k].clone()
  for (const k of NUM_KEYS) if (k !== 'fogDensity' && k !== 'envIntensity') state[k] = uni[k]
  return state
}

export function cloneTimeLightState(s: TimeLightState): TimeLightState {
  const out = {} as TimeLightState
  for (const k of VEC_KEYS) out[k] = s[k].clone()
  for (const k of COL_KEYS) out[k] = s[k].clone()
  for (const k of NUM_KEYS) out[k] = s[k]
  return out
}

export function copyTimeLightState(dst: TimeLightState, src: TimeLightState): void {
  for (const k of VEC_KEYS) dst[k].copy(src[k])
  for (const k of COL_KEYS) dst[k].copy(src[k])
  for (const k of NUM_KEYS) dst[k] = src[k]
}

// e is the eased 0..1 progress. The sun sweeps an arc: direction lerps while
// its height is lifted by sin(pi*e) so sunlight visibly travels across.
export function lerpTimeLightState(
  out: TimeLightState,
  from: TimeLightState,
  to: TimeLightState,
  e: number,
  arcHeight = 0.55
): void {
  for (const k of VEC_KEYS) out[k].lerpVectors(from[k], to[k], e)
  out.sunVec.y += Math.sin(Math.PI * e) * arcHeight
  out.sunVec.normalize()
  for (const k of COL_KEYS) out[k].lerpColors(from[k], to[k], e)
  for (const k of NUM_KEYS) out[k] = from[k] + (to[k] - from[k]) * e
}

// What is on screen right now. During a timelapse transition this is the
// interpolated state; fog (illumination) and optics read it every frame
// instead of the destination preset. currentTimeOfDay holds the destination.
export const displayedTimeLight: TimeLightState = timePresetState('sunset')
export const displayClock = { minutes: TIME_MINUTES.sunset, active: false }

export function applyTimeLightState(s: TimeLightState): void {
  sunDirU.value.copy(s.sunVec)
  probeDayTintU.value.copy(s.probeDayTint)
  ambientSkyU.value.copy(s.ambientSky)
  ambientGroundU.value.copy(s.ambientGround)
  lampBounceU.value = s.lampBounce
  nightPoolGainU.value = s.nightPoolGain
  stationLampGainU.value = s.stationLampGain
  exteriorLampGainU.value = s.exteriorLampGain
  skyZenithU.value.copy(s.skyZenith)
  skyHorizonU.value.copy(s.skyHorizon)
  skyHazeU.value.copy(s.skyHaze)
  cloudDarkU.value.copy(s.cloudDark)
  cloudLitU.value.copy(s.cloudLit)
  sunDiscColU.value.copy(s.sunDiscCol)
  sunDiscGainU.value = s.sunDiscGain
  photoMixU.value = s.photoMix
  starGainU.value = s.starGain
  volBeamColU.value.copy(s.volBeamCol)
  volBeamGainU.value = s.volBeamGain
  lensHaloGainU.value = s.lensHaloGain
  exposurePresetU.value = s.exposure
}

export function setTimePresetUniforms(mode: TimeOfDay) {
  currentTimeOfDay.value = mode
  copyTimeLightState(displayedTimeLight, timePresetState(mode))
  displayClock.minutes = TIME_MINUTES[mode]
  displayClock.active = false
  applyTimeLightState(displayedTimeLight)
}

setTimePresetUniforms('sunset')

export function skyRadianceTSL(panorama: T.Texture, sun: T.Vector3, ray: any, summer: boolean) {
  const elev = asin(clamp(ray.y, -1, 1))
  const azi = atan(ray.z, ray.x).sub(Math.atan2(sun.z, sun.x))
  const lod0 = float(0)
  const u = azi.mul(0.15915494).add(0.5)
  const v = elev.mul(0.31830989).add(0.5)
  if (summer) {
    return texture(panorama, vec2(u, v)).level(lod0).rgb
  }
  const sunHeight = Math.asin(sun.y)
  const tilt = float(sunHeight - 0.04).mul(smoothstep(sunHeight, 1.55, elev).oneMinus())
  const uv = vec2(u, elev.sub(tilt).mul(0.31830989).add(0.5))
  return texture(panorama, uv).level(lod0).rgb
}
