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
export const solarPower = new T.Color(14.5, 8.6, 4.6)

// High tropical monsoon summer sun in 2126
export const summerSun = new T.Vector3(0.58, 0.88, 0.42).normalize()
export const summerPower = new T.Color(5.8, 5.6, 5.0)

// 3D volumetric GI probe grid covering 137.5m station, 1F concourse & Ground G plazas
export const cells = new T.Vector3(34, 14, 96)
export const origin = new T.Vector3(-33.5, -11.8, -72.0)
export const pitch = 1.5

// Hitachi HCMC Metro Line 1 (3-car 61.5m EMU train)
export const trainLength = 61.5
export const trainSpeed = 13.5
export const nose = uniform(-160).setGroup(renderGroup)

// Real-time Time-of-Day lighting, atmospheric & emissive TSL uniforms
export const sunDirU = uniform(sunDir.clone())
export const probeDayTintU = uniform(new T.Vector3(1.0, 1.0, 1.0))
export const ambientSkyU = uniform(new T.Vector3(0.48, 0.58, 0.74))
export const ambientGroundU = uniform(new T.Vector3(0.16, 0.12, 0.09))
export const lampBounceU = uniform(0.28)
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
export const exposurePresetU = uniform(1.06)

export const TIME_PRESET_LIGHT = {
  morning: {
    sunVec: new T.Vector3(0.48, 0.46, 0.75).normalize(),
    sunCol: new T.Color(9.2, 8.9, 8.2),
    fogCol: new T.Color(0.56, 0.71, 0.88),
    fogDensity: 0.0014,
    envIntensity: 1.04
  },
  sunset: {
    sunVec: sunDir.clone(),
    sunCol: new T.Color(14.5, 8.6, 4.6),
    fogCol: new T.Color(0.76, 0.51, 0.36),
    fogDensity: 0.0018,
    envIntensity: 0.86
  },
  night: {
    sunVec: new T.Vector3(-0.32, 0.64, 0.69).normalize(),
    sunCol: new T.Color(0.42, 0.56, 0.92),
    fogCol: new T.Color(0.032, 0.045, 0.088),
    fogDensity: 0.0021,
    envIntensity: 0.26
  }
} as const

export function setTimePresetUniforms(mode: TimeOfDay) {
  currentTimeOfDay.value = mode
  const cfg = TIME_PRESET_LIGHT[mode]
  sunDirU.value.copy(cfg.sunVec)

  if (mode === 'morning') {
    probeDayTintU.value.set(0.95, 1.05, 1.18)
    ambientSkyU.value.set(0.58, 0.76, 0.98)
    ambientGroundU.value.set(0.24, 0.22, 0.19)
    lampBounceU.value = 0.06
    nightPoolGainU.value = 0.0
    stationLampGainU.value = 0.35
    exteriorLampGainU.value = 0.0

    skyZenithU.value.set(0.14, 0.44, 0.86)
    skyHorizonU.value.set(0.62, 0.80, 0.96)
    skyHazeU.value.set(0.56, 0.71, 0.88)
    cloudDarkU.value.set(0.58, 0.66, 0.78)
    cloudLitU.value.set(1.22, 1.24, 1.26)
    sunDiscColU.value.set(1.0, 0.94, 0.80)
    sunDiscGainU.value = 0.82
    photoMixU.value = 0.15
    starGainU.value = 0.0

    volBeamColU.value.set(0.95, 0.96, 0.88)
    volBeamGainU.value = 0.45
    lensHaloGainU.value = 0.55
    exposurePresetU.value = 0.92
  } else if (mode === 'sunset') {
    probeDayTintU.value.set(1.0, 1.0, 1.0)
    ambientSkyU.value.set(0.48, 0.58, 0.74)
    ambientGroundU.value.set(0.16, 0.12, 0.09)
    lampBounceU.value = 0.28
    nightPoolGainU.value = 0.28
    stationLampGainU.value = 1.0
    exteriorLampGainU.value = 0.95

    skyZenithU.value.set(0.15, 0.34, 0.68)
    skyHorizonU.value.set(0.86, 0.48, 0.24)
    skyHazeU.value.set(0.76, 0.51, 0.36)
    cloudDarkU.value.set(0.24, 0.22, 0.35)
    cloudLitU.value.set(1.16, 0.72, 0.36)
    sunDiscColU.value.set(1.0, 0.54, 0.16)
    sunDiscGainU.value = 1.0
    photoMixU.value = 0.58
    starGainU.value = 0.0

    volBeamColU.value.set(1.0, 0.55, 0.19)
    volBeamGainU.value = 1.0
    lensHaloGainU.value = 1.0
    exposurePresetU.value = 1.06
  } else {
    probeDayTintU.value.set(0.18, 0.25, 0.42)
    ambientSkyU.value.set(0.032, 0.052, 0.11)
    ambientGroundU.value.set(0.025, 0.022, 0.026)
    lampBounceU.value = 0.92
    nightPoolGainU.value = 1.25
    stationLampGainU.value = 1.95
    exteriorLampGainU.value = 2.25

    skyZenithU.value.set(0.015, 0.030, 0.075)
    skyHorizonU.value.set(0.050, 0.070, 0.130)
    skyHazeU.value.set(0.032, 0.045, 0.088)
    cloudDarkU.value.set(0.028, 0.036, 0.065)
    cloudLitU.value.set(0.14, 0.17, 0.26)
    sunDiscColU.value.set(0.68, 0.78, 0.96)
    sunDiscGainU.value = 0.18
    photoMixU.value = 0.0
    starGainU.value = 1.0

    volBeamColU.value.set(0.45, 0.62, 0.95)
    volBeamGainU.value = 0.18
    lensHaloGainU.value = 0.0
    exposurePresetU.value = 1.22
  }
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
