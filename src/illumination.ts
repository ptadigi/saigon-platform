import * as T from 'three'
import { CubeRenderTarget, NodeMaterial, type PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  If,
  cameraProjectionMatrix,
  cameraViewMatrix,
  distance,
  dot,
  exp,
  float,
  floor,
  fract,
  mat3,
  max,
  min,
  mix,
  normalize,
  positionGeometry,
  sin,
  smoothstep,
  step,
  uniform,
  varying,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import {
  TIME_MINUTES,
  TIME_PRESET_LIGHT,
  type TimeLightState,
  type TimeOfDay,
  applyTimeLightState,
  cloneTimeLightState,
  cloudDarkU,
  cloudLitU,
  copyTimeLightState,
  currentTimeOfDay,
  displayClock,
  displayedTimeLight,
  lerpTimeLightState,
  photoMixU,
  skyHazeU,
  skyHorizonU,
  skyRadianceTSL,
  skyZenithU,
  starGainU,
  summerPower,
  summerSun,
  sunDir,
  sunDirU,
  sunDiscColU,
  sunDiscGainU,
  timePresetState
} from './daylight'
import { isMobile } from './device'
import { breeze } from './materials'
import { sceneClock, setPresetClockMode, setRealClockMode, vnNow } from './schedule'
import { gpuReady, uploadCanvases } from './startup'
import { transit } from './transit'

const hash2TSL = Fn(([p]: [any]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)))

const valueNoiseTSL = Fn(([p]: [any]) => {
  const i = floor(p)
  const f = fract(p)
  const u = f.mul(f).mul(vec2(3).sub(f.mul(2)))
  const a = hash2TSL(i)
  const b = hash2TSL(i.add(vec2(1, 0)))
  const c = hash2TSL(i.add(vec2(0, 1)))
  const d = hash2TSL(i.add(vec2(1, 1)))
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
})

const skyFbmTSL = Fn(([p]: [any]) => {
  const q = p.toVar()
  const sum = float(0).toVar()
  let amp = 0.5
  for (let i = 0; i < 4; i++) {
    sum.addAssign(valueNoiseTSL(q).mul(amp))
    q.assign(q.mul(2.04).add(vec2(13.7, 7.3)))
    amp *= 0.5
  }
  return sum
})

function skyDome(panorama: T.Texture, future: boolean) {
  const sunVec = future ? summerSun : sunDir
  const sunNode: any = future ? uniform(sunVec) : normalize(sunDirU)
  const dir = varying(positionGeometry, 'vSkyDir')
  const material = new NodeMaterial()
  material.side = T.BackSide
  material.depthWrite = false
  material.fog = false
  material.vertexNode = Fn(() => {
    const viewDir = mat3(cameraViewMatrix).mul(positionGeometry)
    const p = cameraProjectionMatrix.mul(vec4(viewDir, 1))
    return vec4(p.xy, p.w.mul(0.9999), p.w)
  })()

  material.fragmentNode = Fn(() => {
    const ray = normalize(dir)
    const d = distance(ray, sunNode)
    const hdr = max(skyRadianceTSL(panorama, sunVec, ray, future), vec3(0))
    const planeUV = ray.xz.div(max(ray.y, 0.02).add(0.09)).mul(1.35)
    const drift = vec2(breeze.mul(0.008), breeze.mul(0.003))
    const cloudVal = skyFbmTSL(planeUV.add(drift))
    const detailVal = skyFbmTSL(planeUV.mul(2.4).sub(drift.mul(1.3)))
    const wisp = smoothstep(0.46, 0.78, cloudVal.mul(0.72).add(detailVal.mul(0.28)))

    if (future) {
      const panCloud = smoothstep(0.46, 0.9, hdr.r.div(max(0.001, hdr.b)))
      const clear = mix(vec3(0.11, 0.42, 0.96), vec3(0.03, 0.19, 0.68), smoothstep(0.02, 0.72, ray.y))
      const blue = clear.mul(float(0.68).add(min(2, hdr.b).mul(1.1)))
      const cumulusTint = mix(vec3(0.52, 0.66, 0.84), vec3(1.18, 1.2, 1.24), smoothstep(0.45, 0.82, cloudVal))
      const skyBase = mix(blue, hdr.mul(vec3(1.35, 1.48, 1.65)), panCloud)
      const horizonFade = smoothstep(-0.02, 0.06, ray.y)
      const cloudsMixed = mix(skyBase, cumulusTint, wisp.mul(0.68).mul(horizonFade))
      const mistyBase = vec3(0.27, 0.55, 0.84)
      const finalSky = mix(mistyBase, cloudsMixed, smoothstep(-0.04, 0.035, ray.y))
      const sunDisc = vec3(1.0, 0.96, 0.86).mul(
        float(0.0042).div(d.mul(d).add(0.0018)).add(smoothstep(0.008, 0.014, d).oneMinus().mul(22))
      )
      return vec4(min(finalSky.add(sunDisc), vec3(24)), 1)
    }

    const horizonFade = smoothstep(-0.045, 0.035, ray.y)
    const cleanGradient = mix(skyHorizonU, skyZenithU, smoothstep(0.02, 0.55, ray.y))
    const photoBlend = mix(cleanGradient, hdr.mul(1.15), photoMixU)
    const sunsetCloudCol = mix(
      cloudDarkU,
      cloudLitU,
      exp(d.mul(-2.88)).mul(0.75).add(0.22)
    )
    const skyWithClouds = mix(photoBlend, sunsetCloudCol, wisp.mul(0.76).mul(smoothstep(0.03, 0.16, ray.y)))
    const photoSunset = mix(skyHazeU, skyWithClouds, horizonFade)
    const sunCoreGlow = float(0.032).div(d.mul(d).add(0.011)).add(smoothstep(0.009, 0.016, d).oneMinus().mul(24))
    const mieScatter = exp(d.mul(-2.5)).mul(0.24)
    const sunDisc = sunDiscColU.mul(sunDiscGainU).mul(sunCoreGlow.add(mieScatter))

    const stars = vec3(0).toVar()
    If(ray.y.greaterThan(0.06).and(starGainU.greaterThan(0.001)), () => {
      const starPlane = ray.xz.div(ray.y.add(0.38))
      const layer1 = starPlane.mul(135)
      const cell1 = floor(layer1)
      const f1 = fract(layer1)
      const on1 = step(0.966, hash2TSL(cell1))
      const pos1 = vec2(hash2TSL(cell1.add(vec2(19.3, 47.1))), hash2TSL(cell1.add(vec2(83.7, 11.9)))).mul(0.56).add(0.22)
      const spot1 = smoothstep(0.14, 0.018, distance(f1, pos1)).mul(on1)
      const tint1 = mix(vec3(0.76, 0.87, 1.0), vec3(1.0, 0.93, 0.80), hash2TSL(cell1.add(vec2(5.1, 9.7))))
      const mag1 = float(0.7).add(hash2TSL(cell1.add(vec2(13.1, 29.3))).mul(1.8))

      const layer2 = starPlane.mul(235).add(vec2(41.2, 17.8))
      const cell2 = floor(layer2)
      const f2 = fract(layer2)
      const on2 = step(0.96, hash2TSL(cell2))
      const pos2 = vec2(hash2TSL(cell2.add(vec2(27.9, 61.3))), hash2TSL(cell2.add(vec2(73.1, 33.7)))).mul(0.56).add(0.22)
      const spot2 = smoothstep(0.17, 0.025, distance(f2, pos2)).mul(on2)
      const mag2 = float(0.35).add(hash2TSL(cell2.add(vec2(3.7, 19.1))).mul(0.75))

      const cloudMask = smoothstep(0.32, 0.72, wisp).oneMinus()
      const skyMask = smoothstep(0.06, 0.22, ray.y).mul(smoothstep(0.025, 0.11, d))
      stars.assign(
        tint1.mul(spot1.mul(mag1).add(spot2.mul(mag2))).mul(cloudMask).mul(skyMask).mul(starGainU)
      )
    })

    return vec4(min(photoSunset.add(sunDisc).add(stars), vec3(24)), 1)
  })()

  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 24), material)
  sky.frustumCulled = false
  sky.renderOrder = 1000
  return sky
}

function reflectionTarget() {
  const target = new CubeRenderTarget(256, {
    type: T.HalfFloatType,
    minFilter: T.LinearMipmapLinearFilter,
    colorSpace: T.LinearSRGBColorSpace,
    depthBuffer: false,
    generateMipmaps: false
  })
  target.texture.isPMREMTexture = true
  target.texture.mipmapsAutoUpdate = false
  const levels: { width: number; height: number }[] = []
  for (let size = target.width; size >= 8; size >>= 1) {
    levels.push({ width: size, height: size })
  }
  target.texture.mipmaps = levels as unknown as T.CompressedTextureMipmap[]
  return target
}

// Timelapse time-of-day transition: pressing 1/2/3, L or a HUD button sweeps
// every lighting uniform, the sun arc, fog and the HUD clock from the state
// currently on screen to the destination preset over ~4.5s (smoothstep)
// instead of snapping. currentTimeOfDay holds the destination from the first
// frame (HUD aria-pressed + L cycling follow it); displayedTimeLight holds
// what is actually rendered, so interrupting mid-sweep re-aims from the
// visible state with no jump.
export const TIME_TRANSITION_SECONDS = 4.5

let presentScene: T.Scene | undefined
let presentSun: T.DirectionalLight | undefined
let appliedOnce = false

// Aerial-overview fog scales, driven per frame by main.ts from the
// orbit distance. The walking densities (0.0014 morning / 0.0018
// sunset / 0.0021 night, 0.0036 in 2126) are tuned for eye-level depth
// cueing: FogExp2 transmittance exp(-(d*density)^2) is already 0.14 at
// 1km and ~0 at 2km, so from the overview the whole 5km city would be
// solid fog colour. main.ts targets an absolute overview density
// (~0.92/(orbit distance+3800), i.e. ~0.00023 at the default 220m
// orbit) so the far edge of the city keeps ~25% transmittance at any
// time of day — aerial perspective without a hard horizon cut — and
// passes the per-era scale that reaches it (2126 targets 1.25x the
// density, keeping its mistier air).
let overviewFogScale = 1
let overviewFogScaleFuture = 1
export function setOverviewFogScale(scale: number, futureScale: number): void {
  overviewFogScale = Math.min(1, Math.max(0.03, scale))
  overviewFogScaleFuture = Math.min(1, Math.max(0.03, futureScale))
}
let transition:
  | {
      from: TimeLightState
      to: TimeLightState
      fromMinutes: number
      toMinutes: number
      elapsed: number
      toReal?: boolean
    }
  | undefined

// Lighting for an arbitrary minute of day: interpolate between the three
// preset anchors (07:30 morning, 17:26 sunset, 20:30 night, wrapping
// through midnight). Used by real-clock mode so 09:00, 18:40 or 23:15 all
// look like themselves instead of snapping to the nearest preset.
export function timeLightStateAt(minutes: number): TimeLightState {
  const anchors: [number, TimeOfDay][] = [
    [TIME_MINUTES.morning, 'morning'],
    [TIME_MINUTES.sunset, 'sunset'],
    [TIME_MINUTES.night, 'night'],
    [TIME_MINUTES.morning + 1440, 'morning']
  ]
  let m = ((minutes % 1440) + 1440) % 1440
  if (m < TIME_MINUTES.morning) m += 1440
  for (let i = 0; i < anchors.length - 1; i++) {
    const [t0, mode0] = anchors[i]
    const [t1, mode1] = anchors[i + 1]
    if (m >= t0 && m <= t1) {
      const out = timePresetState(mode0)
      lerpTimeLightState(out, timePresetState(mode0), timePresetState(mode1), (m - t0) / (t1 - t0), 0)
      return out
    }
  }
  return timePresetState('night')
}

function writeDisplayedTime(): void {
  if (!presentScene || !presentSun) return
  applyTimeLightState(displayedTimeLight)
  presentSun.position.copy(displayedTimeLight.sunVec).multiplyScalar(120)
  presentSun.color.copy(displayedTimeLight.sunCol)
  presentScene.environmentIntensity = displayedTimeLight.envIntensity
  if (presentScene.fog instanceof T.FogExp2) {
    presentScene.fog.color.copy(displayedTimeLight.fogCol)
    presentScene.fog.density = displayedTimeLight.fogDensity * overviewFogScale
  }
}

export function applySceneTime(
  scene: T.Scene,
  sun: T.DirectionalLight,
  mode: TimeOfDay,
  instant = false
): void {
  presentScene = scene
  presentSun = sun
  // A preset is personal: it changes lighting/clock/trains on this screen
  // only (realtime peers keep seeing this visitor's 3D model normally).
  const wasReal = sceneClock.mode === 'real'
  setPresetClockMode()
  if (instant || !appliedOnce) {
    // Boot and the verify script (__setTime) apply immediately.
    appliedOnce = true
    transition = undefined
    currentTimeOfDay.value = mode
    copyTimeLightState(displayedTimeLight, timePresetState(mode))
    displayClock.minutes = TIME_MINUTES[mode]
    displayClock.active = false
    writeDisplayedTime()
    sun.shadow.needsUpdate = true
    return
  }
  if (!wasReal && mode === currentTimeOfDay.value && !transition?.toReal) return // already there
  // The clock always timelapses forward. Interrupting a sweep that
  // already crossed midnight leaves displayClock.minutes >= 1440: bank
  // those whole days into the scene calendar (sceneClock.dayOffset,
  // which the x60 clock and the timetable share) so minutes stay
  // in-day and the date does not slip back.
  let fromMinutes = displayClock.minutes
  const sweptDays = Math.floor(fromMinutes / 1440)
  if (sweptDays > 0) {
    sceneClock.dayOffset += sweptDays
    fromMinutes -= sweptDays * 1440
    displayClock.minutes = fromMinutes
    sceneClock.minutes = fromMinutes
  }
  // A destination earlier than the displayed time is tomorrow's
  // occurrence: night 20:30 -> morning 07:30 sweeps forward through
  // midnight (07:30 + 1440) instead of running the clock backwards.
  let toMinutes = TIME_MINUTES[mode]
  while (toMinutes < fromMinutes) toMinutes += 1440
  transition = {
    from: cloneTimeLightState(displayedTimeLight),
    to: timePresetState(mode),
    fromMinutes,
    toMinutes,
    elapsed: 0
  }
  currentTimeOfDay.value = mode
  displayClock.active = true
}

// "Giờ thật": timelapse back to the real Vietnam clock, then follow it at
// real speed (updateRealLighting). Instant at boot / verify hooks.
export function applyRealTime(scene: T.Scene, sun: T.DirectionalLight, instant = false): void {
  presentScene = scene
  presentSun = sun
  const now = vnNow()
  if (instant || !appliedOnce) {
    appliedOnce = true
    transition = undefined
    setRealClockMode()
    copyTimeLightState(displayedTimeLight, timeLightStateAt(now.minutes))
    displayClock.minutes = now.minutes
    displayClock.active = false
    currentTimeOfDay.value =
      now.minutes < 11 * 60 ? 'morning' : now.minutes < 19 * 60 ? 'sunset' : 'night'
    writeDisplayedTime()
    sun.shadow.needsUpdate = true
    return
  }
  if (sceneClock.mode === 'real' && !transition) return
  let fromMinutes = displayClock.minutes
  const sweptDays = Math.floor(fromMinutes / 1440)
  if (sweptDays > 0) fromMinutes -= sweptDays * 1440
  let toMinutes = now.minutes
  while (toMinutes < fromMinutes) toMinutes += 1440
  transition = {
    from: cloneTimeLightState(displayedTimeLight),
    to: timeLightStateAt(now.minutes),
    fromMinutes,
    toMinutes,
    elapsed: 0,
    toReal: true
  }
  displayClock.active = true
}

let lastRealShadowAt = 0
// Per-frame in real mode (no transition): lighting + HUD clock track the
// real Vietnam clock continuously; the shadow map refreshes at most every
// 20 s as the sun creeps (it is manual-update for performance).
export function updateRealLighting(): void {
  if (sceneClock.mode !== 'real' || transition || !presentSun) return
  const now = vnNow()
  copyTimeLightState(displayedTimeLight, timeLightStateAt(now.minutes))
  displayClock.minutes = now.minutes
  currentTimeOfDay.value =
    now.minutes < 11 * 60 ? 'morning' : now.minutes < 19 * 60 ? 'sunset' : 'night'
  writeDisplayedTime()
  if (performance.now() - lastRealShadowAt > 20_000) {
    lastRealShadowAt = performance.now()
    presentSun.shadow.needsUpdate = true
  }
}

// Called once per frame from main.ts. Shadow maps are manual
// (autoUpdate=false), so flag needsUpdate every frame while the sun sweeps;
// once settled the shadow map goes back to updating only on demand.
export function advanceSceneTime(dt: number): void {
  if (!transition || !presentSun) return
  transition.elapsed += dt
  const t = Math.min(1, transition.elapsed / TIME_TRANSITION_SECONDS)
  const e = t * t * (3 - 2 * t) // smoothstep
  lerpTimeLightState(displayedTimeLight, transition.from, transition.to, e)
  displayClock.minutes =
    transition.fromMinutes + (transition.toMinutes - transition.fromMinutes) * e
  writeDisplayedTime()
  presentSun.shadow.needsUpdate = true
  if (t >= 1) {
    const toReal = transition.toReal
    copyTimeLightState(displayedTimeLight, transition.to)
    if (toReal) {
      // Landed back on the real clock: re-anchor date/minutes to Vietnam
      // now (the sweep may have crossed midnight on paper only).
      setRealClockMode()
      displayClock.minutes = sceneClock.minutes
      displayClock.active = false
      transition = undefined
      writeDisplayedTime()
      presentSun.shadow.needsUpdate = true
      return
    }
    // Land on the new day: unwrap whole days swept past midnight into
    // sceneClock.dayOffset and set both clocks together, so the HUD
    // clock, the x60 scene clock and the timetable all agree on the
    // date. (Leaving sceneClock.minutes >= 1440 would also wrap in
    // advanceSceneClock, but normalising only the display clock here
    // would make that wrap double-count the day.)
    const sweptDays = Math.floor(transition.toMinutes / 1440)
    if (sweptDays > 0) sceneClock.dayOffset += sweptDays
    displayClock.minutes = transition.toMinutes - sweptDays * 1440
    sceneClock.minutes = displayClock.minutes
    displayClock.active = false
    transition = undefined
    writeDisplayedTime()
    presentSun.shadow.needsUpdate = true
  }
}

export async function illuminate(
  scene: T.Scene,
  renderer: WebGPURenderer,
  panorama: T.Texture,
  filter: PMREMGenerator,
  progress: (step: number) => void,
  future = false
) {
  const initCfg = TIME_PRESET_LIGHT[currentTimeOfDay.value]
  const dusk = future ? new T.Color(0.27, 0.55, 0.84) : initCfg.fogCol.clone()
  const night = new T.Color(0.04, 0.08, 0.11)
  const fog = (scene.fog = new T.FogExp2(dusk, future ? 0.0036 : initCfg.fogDensity))

  scene.onBeforeRender = () => {
    if (future) {
      fog.color.copy(dusk)
      fog.density = 0.0036 * overviewFogScaleFuture
      return
    }
    const fade = transit.field.value.y
    fog.color.lerpColors(displayedTimeLight.fogCol, night, fade)
    fog.density = (displayedTimeLight.fogDensity + 0.002 * fade) * overviewFogScale
  }

  if (!future) presentScene = scene
  const sun = new T.DirectionalLight(future ? summerPower : initCfg.sunCol, 1)
  if (!future) presentSun = sun
  sun.position.copy(future ? summerSun : initCfg.sunVec).multiplyScalar(120)
  sun.castShadow = true
  const { shadow } = sun
  const isWebGPU = !!(renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend
  const w = isMobile || !isWebGPU ? 2048 : 4096
  shadow.mapSize.set(w, w)
  Object.assign(shadow.camera, { left: -72, right: 72, bottom: -48, top: 48, near: 2, far: 300 })
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias = 0.05
  shadow.bias = -0.00035
  // PCF radius is in shadow-map texels (Three r187 removed PCFSoft; its PCF
  // is a 5-tap Vogel disk + hardware compare). The 144m ortho span makes one
  // texel ~3.5cm at 4096 / ~7cm at 2048. Radius 7 spread the five taps so
  // far apart that penumbras broke into stippled dither that shimmered
  // under TAA jitter (screenshot 19/12); radius 3 still showed stipple
  // in the floor shadow next to the stair wall in the later platform
  // screenshot, because Three's PCF rotates the Vogel disk per pixel.
  // Radius 2.5/2 keeps a ~9-14cm soft edge — still well past the old
  // hard 1.6-texel cut — with taps dense enough to stay smooth, and
  // the stronger walking TAA + desktop supersample in optics.ts now
  // carry the rest of the edge quality. Square map halves the vertical
  // texel size so horizontal wall bands resolve cleanly; the map only
  // re-renders on timelapse, so the extra texels cost memory, not
  // frame time.
  shadow.radius = w >= 4096 ? 2.5 : 2
  shadow.autoUpdate = false
  shadow.needsUpdate = true

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  scene.add(sun, sun.target, skyDome(panorama, future))

  // Capture sunlit station environment into 256px PMREM cubemap matching reflectionTarget size
  const cube = new CubeRenderTarget(256, { type: T.HalfFloatType })
  const capture = new T.CubeCamera(0.1, 420, cube)
  capture.position.set(0, 1.6, 8.0)

  const radiance = reflectionTarget()
  renderer.initRenderTarget(radiance)
  scene.environment = radiance.texture
  scene.environmentIntensity = 0

  progress(0)
  await filter.compileCubemapShader()
  await Promise.all([renderer.compileAsync(scene, capture.children[0] as T.Camera), uploadCanvases(renderer, scene)])
  progress(1)
  capture.update(renderer, scene)
  await gpuReady(renderer)
  progress(2)
  filter.fromCubemap(cube.texture, radiance)
  scene.environmentIntensity = future ? 0.86 : TIME_PRESET_LIGHT[currentTimeOfDay.value].envIntensity
  await gpuReady(renderer)
  cube.dispose()
  return sun
}
