import type * as T from 'three'
import {
  Fn,
  abs,
  exp,
  float,
  length,
  max,
  min,
  mix,
  sRGBTransferOETF,
  sin,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4
} from 'three/tsl'

// Depth-aware radial time-front sweeping from Landmark 81 & Saigon horizon down Ga Tan Cang platform
export function createTimeFrontTSL(
  st: any,
  rtUV: (u: any) => any,
  present: T.Texture,
  ruins: T.Texture,
  erosion: T.Texture,
  age: any,
  time: any
) {
  return Fn(() => {
    const a = texture(present, rtUV(st))
    const b = texture(ruins, rtUV(st))
    const q = st.sub(0.5)
    const u = q.mul(vec2(1.78, 1))
    const terrain = max(0, min(a.a, b.a))
    const farField = exp(terrain.mul(-0.117)).oneMinus()
    const d = length(u)
    const local = texture(erosion, u.mul(0.59).add(vec2(time.mul(0.04), time.mul(0.012)))).r
    const edge = texture(erosion, u.mul(2.8).sub(vec2(time.mul(0.02), time.mul(0.1)))).r
    const travel = mix(float(-0.28), float(1.31), age)
    const span = farField
      .oneMinus()
      .mul(0.72)
      .add(d.mul(0.18))
      .add(local.sub(0.5).mul(0.22))
      .add(edge.sub(0.5).mul(0.085))
      .add(0.045)
    const x = travel.sub(span)
    const f = smoothstep(-0.145, 0.145, x)
    const glow = exp(abs(x).mul(-16))
    const rim = exp(abs(x).mul(-66))
    const shift = vec2(0.5).sub(st).mul(glow.mul(0.041).add(rim.mul(0.018))).mul(local.add(0.8))
    const before = texture(present, rtUV(st.add(shift))).rgb
    const after = texture(ruins, rtUV(st.sub(shift))).rgb
    const c = mix(before, after, f).toVar()
    c.r.assign(mix(c.r, a.r, glow.mul(0.43).mul(f.oneMinus())))
    c.b.assign(mix(c.b, b.b, glow.mul(0.43).mul(f)))
    c.addAssign(vec3(1, 0.68, 0.27).mul(glow.mul(0.41).add(rim.mul(0.51))).mul(float(0.22).add(edge.mul(0.8))))
    c.addAssign(vec3(0.055, 0.081, 0.093).mul(sin(age.mul(Math.PI))).mul(local.add(0.65)))
    const srgb: any = sRGBTransferOETF(max(c, vec3(0)))
    return vec4(srgb, 1)
  })()
}
