import * as T from 'three'
import { asin, atan, clamp, float, renderGroup, smoothstep, texture, uniform, vec2 } from 'three/tsl'

// Low golden-hour Saigon sunset from WSW (behind Landmark 81 & Vinhomes Central Park)
export const sunDir = new T.Vector3(-0.68, 0.23, -0.69).normalize()
export const solarPower = new T.Color(14.5, 8.6, 4.6)

// High tropical monsoon summer sun in 2126
export const summerSun = new T.Vector3(0.58, 0.88, 0.42).normalize()
export const summerPower = new T.Color(5.8, 5.6, 5.0)

// 3D volumetric GI probe grid covering both island platforms & 4 tracks
export const cells = new T.Vector3(36, 12, 112)
export const origin = new T.Vector3(-25.0, -1.5, -56.0)
export const pitch = 1.05

// Hitachi HCMC Metro Line 1 (3-car 61.5m EMU train)
export const trainLength = 61.5
export const trainSpeed = 13.5
export const nose = uniform(-160).setGroup(renderGroup)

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
