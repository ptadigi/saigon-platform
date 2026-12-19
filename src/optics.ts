import * as T from 'three'
import { NodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  If,
  Loop,
  abs,
  atan,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  inverseSqrt,
  length,
  mat2,
  max,
  min,
  mix,
  normalize,
  perspectiveDepthToViewZ,
  pow,
  round,
  sRGBTransferOETF,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  viewportSize
} from 'three/tsl'
import { createTimeFrontTSL } from './chronology'
import { isMobile } from './device'
import {
  displayedTimeLight,
  exposurePresetU,
  lensHaloGainU,
  nose,
  summerSun,
  sunDir,
  trainLength,
  volBeamColU,
  volBeamGainU
} from './daylight'
import { gpuReady, uploadCanvases } from './startup'
import { type AgeMaps } from './textures'
import { transit } from './transit'
import { createShallowsTSL, reflectionView } from './water'
import { waterSSR } from './waterline'

// Halton(2,3) jitter sequence, all 16 points in both modes. Walking
// originally used only the first 8; the 19/12 platform screenshot
// showed railing/glass edges still crawling, and with the lower
// walking alpha below the accumulation window (~16 frames) now covers
// a full 16-point cycle in the station too, not just the overview.
const HALTON: [number, number][] = [
  [0.5, 1 / 3],
  [0.25, 2 / 3],
  [0.75, 1 / 9],
  [0.125, 4 / 9],
  [0.625, 7 / 9],
  [0.375, 2 / 9],
  [0.875, 5 / 9],
  [0.0625, 8 / 9],
  [0.5625, 1 / 27],
  [0.3125, 10 / 27],
  [0.8125, 19 / 27],
  [0.1875, 4 / 27],
  [0.6875, 13 / 27],
  [0.4375, 22 / 27],
  [0.9375, 7 / 27],
  [0.03125, 16 / 27]
]

// Station centre the overview orbit targets (nav.ts OVERVIEW_VIEW.target);
// used only as a distance proxy for TAA reset thresholds.
const OVERVIEW_CENTER = new T.Vector3(-8.4, 4, 0)

function makeTarget(depthBuffer = false, alpha = false) {
  return new T.RenderTarget(1, 1, {
    depthBuffer,
    samples: 0,
    format: alpha ? T.RGBAFormat : T.RGBAFormat,
    type: T.HalfFloatType
  })
}

type World = { scene: T.Scene; sun: T.DirectionalLight }

export function optics(
  renderer: WebGPURenderer,
  camera: T.PerspectiveCamera,
  current: World,
  future: World,
  weather: AgeMaps
) {
  const frame = makeTarget(true, true)
  frame.depthTexture = new T.DepthTexture(1, 1, T.FloatType)

  const linearZ = new T.RenderTarget(1, 1, {
    depthBuffer: false,
    samples: 0,
    format: T.RedFormat,
    type: T.FloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter
  })

  // Half-resolution Horizon SSAO target storing [ao, linearZ]
  const aoRT = new T.RenderTarget(1, 1, {
    depthBuffer: false,
    samples: 0,
    format: T.RGBAFormat,
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter
  })

  // Quarter-resolution Volumetric Sunlight Shafts target storing [beamRGB, linearZ]
  const rays = new T.RenderTarget(1, 1, {
    depthBuffer: false,
    samples: 0,
    format: T.RGBAFormat,
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter
  })

  const taaHistory = [makeTarget(), makeTarget()]
  for (const rt of taaHistory) {
    rt.texture.minFilter = T.LinearFilter
    rt.texture.magFilter = T.LinearFilter
  }

  const blur = Array.from({ length: 4 }, () => makeTarget())
  const flooded = makeTarget(false, true)
  const present = makeTarget(false, true)
  const ruins = makeTarget(false, true)

  const px = uniform(new T.Vector2(1 / 1280, 1 / 720))
  const aoRes = uniform(new T.Vector2(640, 360))
  const aoPx = uniform(new T.Vector2(1 / 640, 1 / 360))
  const raysRes = uniform(new T.Vector2(320, 180))
  const raysPx = uniform(new T.Vector2(1 / 320, 1 / 180))
  const nearU = uniform(camera.near)
  const farU = uniform(camera.far)
  const projScale = uniform(new T.Vector2(1, 1))
  const jitterNDC = uniform(new T.Vector2(0, 0))
  const taaResetU = uniform(1)
  const cameraWorld = uniform(camera.matrixWorld)
  const previousView = uniform(new T.Matrix4())
  const sunDirU = uniform(sunDir.clone())
  const shadowTex = texture(current.sun.shadow.map!.depthTexture!)
  const worldToSun = uniform(current.sun.shadow.matrix.clone())
  const abandoned = uniform(0)
  const toSRGB = uniform(1)
  const ssrFlag = uniform(1)

  const downTexel = uniform(new T.Vector2())
  const downFrame = texture(frame.texture)

  const screenSun = new T.Vector3()
  const sunUV = uniform(screenSun)
  const timeU = uniform(0)
  const deltaU = uniform(0.016)
  const motionU = uniform(0)
  const exposureU = uniform(1.06)
  // 0 = walking (every look parameter at its tuned value), 1 = aerial
  // overview. Blended by main.ts over the entry flight so TAA strength,
  // grain and chromatic aberration ease across instead of popping.
  const overviewU = uniform(0)
  // 4-tap box resolve offset (uv) for the overview supersample; zero
  // while walking / at native resolution, where the film pass keeps its
  // single tap exactly as before.
  const resolvePx = uniform(new T.Vector2(0, 0))
  // Volumetric shafts are a near-camera (first 40m) effect; from the
  // overview they only veil the city, so the pass is skipped and the
  // stale quarter-res target is multiplied out.
  const beamGainU = uniform(1)

  const rtUV = (u: any) => vec2(u.x, u.y.oneMinus())
  const stNode = () => vec2(uv().x, uv().y.oneMinus())
  const fragCoord = () => vec2(screenCoordinate.x, viewportSize.y.sub(screenCoordinate.y))
  const noise = (p: any) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189))

  const lod0 = float(0)
  const linearZTex = texture(linearZ.texture)
  const aoTex = texture(aoRT.texture)
  const raysTex = texture(rays.texture)
  const taaCurTex = texture(frame.texture)
  const taaHistTex = texture(taaHistory[0].texture)

  const readLinearZ = (u: any) => linearZTex.sample(rtUV(u)).level(lod0).r

  const point = Fn(([u]: [any]) => {
    const d = readLinearZ(u)
    return vec3(u.mul(2).sub(1).mul(projScale).mul(d), d.negate())
  })

  function quad(fragmentNode: any) {
    const material = new NodeMaterial()
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    material.fragmentNode = fragmentNode
    return new QuadMesh(material)
  }

  // 1. Linearise scene depth once into R32F (-viewZ)
  const resolveZ = quad(
    Fn(() => {
      const z = texture(frame.depthTexture!, uv()).r
      const viewZ = perspectiveDepthToViewZ(z, nearU, farU)
      return vec4(clamp(viewZ.negate(), nearU, farU), 0, 0, 1)
    })()
  )

  // 2. Half-Resolution 16-Tap Horizon SSAO Pass storing [ao, linearZ]
  const ambientOcclusion = Fn(([u, p]: [any, any]) => {
    const out = float(1).toVar()
    const pz = p.z.negate()
    If(pz.lessThanEqual(46), () => {
      const tapDelta = (ox: any, oy: any) => {
        const uvOff = clamp(u.add(vec2(ox, oy).mul(px)), vec2(0.001), vec2(0.999))
        const z = readLinearZ(uvOff)
        return vec3(uvOff.mul(2).sub(1).mul(projScale).mul(z).sub(p.xy), pz.sub(z))
      }
      const a = tapDelta(1, 0)
      const b = tapDelta(-1, 0).negate()
      const c = tapDelta(0, 1)
      const d = tapDelta(0, -1).negate()
      const dx = select(abs(a.z).lessThan(abs(b.z)), a, b)
      const dy = select(abs(c.z).lessThan(abs(d.z)), c, d)
      const normal = normalize(cross(dx, dy))

      const angle = noise(fragCoord()).mul(6.283185)
      const dir = vec2(cos(angle), sin(angle)).toVar()
      const occ = float(0).toVar()
      const rScaled = min(96, float(0.42).div(max(pz, 0.3).mul(px.y))).mul(1 / 100)
      const turn = mat2(-0.73737, 0.67549, -0.67549, -0.73737)
      Loop(10, ({ i }) => {
        const t = float(i).add(0.5)
        const off = round(dir.mul(float(1.5).add(rScaled.mul(t).mul(t))))
        const v = tapDelta(off.x, off.y)
        const dist2 = dot(v, v)
        const horizon = max(0, dot(normal, v).mul(inverseSqrt(max(dist2, 1e-8))).sub(0.085))
        occ.addAssign(horizon.mul(max(0, float(1).sub(dist2.mul(2.4)))))
        dir.assign(turn.mul(dir))
      })
      out.assign(clamp(float(1).sub(occ.mul(0.205)), 0.32, 1))
    })
    return out
  })

  const aoPass = quad(
    Fn(() => {
      const aoCell = floor(stNode().mul(aoRes))
      const u = clamp(aoCell.mul(2).add(0.5).mul(px), vec2(0.0005), vec2(0.9995))
      const p = point(u)
      const ao = ambientOcclusion(u, p)
      return vec4(ao, p.z.negate(), 0, 1)
    })()
  )

  const sampleBilateralAO = Fn(([u, pz]: [any, any]) => {
    const f = clamp(u, vec2(0.001), vec2(0.999)).mul(aoRes).sub(0.25)
    const base = floor(f)
    const frac = clamp(f.sub(base), vec2(0), vec2(1))
    const invDepth = float(1).div(max(pz, 0.15))
    const sumAO = float(0.0002).toVar()
    const sumW = float(0.0002).toVar()
    const accum = (ox: number, oy: number, sw: any) => {
      const su = clamp(base.add(vec2(ox, oy)).add(0.5).mul(aoPx), vec2(0.001), vec2(0.999))
      const s = aoTex.sample(rtUV(su)).level(lod0)
      const dz = abs(s.g.sub(pz)).mul(invDepth)
      const w = sw.div(float(0.002).add(dz.mul(dz).mul(160)))
      sumAO.addAssign(s.r.mul(w))
      sumW.addAssign(w)
    }
    const fx = frac.x
    const fy = frac.y
    const ifx = fx.oneMinus()
    const ify = fy.oneMinus()
    accum(0, 0, ifx.mul(ify))
    accum(1, 0, fx.mul(ify))
    accum(0, 1, ifx.mul(fy))
    accum(1, 1, fx.mul(fy))
    // 3x3 bilateral denoise ring: the half-res AO pass rotates its
    // horizon taps by per-pixel noise, which printed a checkerboard
    // stipple on the platform floor next to walls (19/12 screenshot)
    // — and because contact AO is applied in the film pass AFTER
    // TAA, that stipple never temporally accumulates away. Averaging
    // the neighbouring AO cells with the same depth weighting removes
    // the checkerboard while keeping the contact shadow edge; nine
    // extra taps of a half-res target in the film pass is cheap.
    accum(-1, 0, float(0.5))
    accum(2, 0, float(0.5))
    accum(0, -1, float(0.5))
    accum(0, 2, float(0.5))
    accum(-1, -1, float(0.25))
    accum(2, -1, float(0.25))
    accum(-1, 2, float(0.25))
    accum(2, 2, float(0.25))
    return sumAO.div(sumW)
  })

  const contact = (pixel: any, u: any, p: any) => {
    const luma = dot(pixel, vec3(0.33))
    const out = pixel.toVar()
    const pz = p.z.negate()
    If(luma.lessThan(1.15).and(pz.lessThanEqual(46)), () => {
      const ao = sampleBilateralAO(u, pz)
      out.assign(pixel.mul(mix(ao, 1, smoothstep(0.42, 1.15, luma))))
    })
    return out
  }

  // 3. Quarter-Resolution 14-Step Volumetric Sunlight Shafts Pass
  const volume = quad(
    Fn(() => {
      const rayCell = floor(stNode().mul(raysRes))
      const u = clamp(rayCell.mul(4).add(0.5).mul(px), vec2(0.0005), vec2(0.9995))
      const p = point(u)
      const worldEnd = cameraWorld.mul(vec4(p, 1)).xyz
      const eyeW = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz
      const deltaW = worldEnd.sub(eyeW)
      const totalLen = length(deltaW)
      const d = min(40, totalLen)
      const worldDir = deltaW.div(max(totalLen, 0.0001))
      const stepWorld = worldDir.mul(d.div(14))
      const wPos = eyeW.add(stepWorld.mul(noise(fragCoord()).add(0.15))).toVar()
      const lit = float(0).toVar()
      Loop(14, () => {
        const sc = worldToSun.mul(vec4(wPos, 1)).xyz
        const inBounds = min(sc.x, sc.y).greaterThan(0.005).and(max(sc.x, sc.y).lessThan(0.995))
        const sampleLit = shadowTex.sample(vec2(sc.x, sc.y.oneMinus())).compare(sc.z)
        lit.addAssign(select(inBounds, float(sampleLit as any), float(1)))
        wPos.addAssign(stepWorld)
      })
      const cosTheta = clamp(dot(worldDir, sunDirU), -1, 1)
      const phase = float(1).div(float(0.075).add(max(0, float(1).sub(cosTheta))))
      const fogAmount = lit.div(14).mul(d).mul(float(0.00038).add(phase.mul(0.00034)))
      const presentBeam = volBeamColU.mul(volBeamGainU)
      const beamCol = mix(presentBeam, vec3(0.92, 0.98, 0.89), abandoned).mul(fogAmount)
      return vec4(beamCol, p.z.negate())
    })()
  )

  const sampleBilateralVolume = Fn(([u, pz]: [any, any]) => {
    const f = clamp(u, vec2(0.001), vec2(0.999)).mul(raysRes).sub(0.125)
    const base = floor(f)
    const frac = clamp(f.sub(base), vec2(0), vec2(1))
    const invDepth = float(1).div(max(pz, 0.5))
    const sumRGB = vec3(0).toVar()
    const sumW = float(0).toVar()
    const accum = (ox: number, oy: number, sw: any) => {
      const su = clamp(base.add(vec2(ox, oy)).add(0.5).mul(raysPx), vec2(0.001), vec2(0.999))
      const s = raysTex.sample(rtUV(su)).level(lod0)
      const dz = abs(s.a.sub(pz)).mul(invDepth)
      const w = sw.div(float(0.004).add(dz.mul(dz).mul(110)))
      sumRGB.addAssign(s.rgb.mul(w))
      sumW.addAssign(w)
    }
    const fx = frac.x
    const fy = frac.y
    const ifx = fx.oneMinus()
    const ify = fy.oneMinus()
    accum(0, 0, ifx.mul(ify))
    accum(1, 0, fx.mul(ify))
    accum(0, 1, ifx.mul(fy))
    accum(1, 1, fx.mul(fy))
    return sumRGB.div(max(sumW, 0.0001))
  })

  // 4. Bloom Downsample Passes
  const makeBlur = (threshold: boolean) =>
    quad(
      Fn(() => {
        const baseUV = uv()
        const tap = (offset: any) => {
          const raw = downFrame.sample(baseUV.add(offset.mul(downTexel))).level(lod0).rgb
          // Threshold 0.95 (was 0.78): the bright sky and the LED panel
          // both sat above 0.78, so bloom bled a shimmering halo over
          // the thin roof-truss members and board edges in the 19/12
          // screenshot. Genuine highlights (sun, lamps) still bloom.
          return threshold ? max(min(raw, vec3(8)).sub(0.95), vec3(0)) : raw
        }
        const total = tap(vec2(0)).mul(4).toVar()
        for (const [dx, dy] of [
          [1, -1],
          [1, 1],
          [-1, -1],
          [-1, 1]
        ]) {
          total.addAssign(tap(vec2(dx * 0.95, dy * 0.95)).mul(2).add(tap(vec2(dx * 2.1, dy * 2.1))))
        }
        return vec4(total.div(16), 1)
      })()
    )

  const blurFirst = makeBlur(true)
  const blurNext = makeBlur(false)

  // 5. Flooded Water & Ground Reflection Composite (2126)
  const reflected = reflectionView(weather.bank)
  const dryTex = texture(frame.texture)
  const water = quad(
    createShallowsTSL({
      st: stNode(),
      point,
      readLinearZ,
      contact,
      rtUV,
      cameraWorld,
      projScale,
      sunDir: sunDirU,
      shadowTex,
      worldToSun,
      time: timeU,
      erosion: weather.erosion,
      bank: weather.bank,
      waves: weather.waves,
      trackMirror: reflected.trackMirror,
      puddleMirror: reflected.puddleMirror,
      stationProbe: future.scene.environment!,
      dry: dryTex,
      ssrFlag
    })
  )

  // 6. Halton-8 Temporal Anti-Aliasing with YCoCg Variance Clipping & Moving Train Reprojection
  const tonemapTAA = (c: any) => c.div(max(c.r, max(c.g, c.b)).add(1))
  const untonemapTAA = (c: any) => c.div(max(float(1).sub(max(c.r, max(c.g, c.b))), 0.001))
  const toYCoCg = (c: any) =>
    vec3(c.r.mul(0.25).add(c.g.mul(0.5)).add(c.b.mul(0.25)), c.r.sub(c.b).mul(0.5), c.g.mul(0.5).sub(c.r.add(c.b).mul(0.25)))
  const fromYCoCg = (c: any) =>
    vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z))

  const taaPass = quad(
    Fn(() => {
      const u = stNode()
      const loadCur = (uvPos: any) =>
        clamp(taaCurTex.sample(rtUV(clamp(uvPos, vec2(0.001), vec2(0.999)))).level(lod0).rgb, vec3(0), vec3(64))
      const centerRaw = loadCur(u)
      const out = centerRaw.toVar()

      If(taaResetU.lessThan(0.5), () => {
        const m1 = vec3(0).toVar()
        const m2 = vec3(0).toVar()
        const bestD = float(1e9).toVar()
        const bestOff = vec2(0).toVar()

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tapU = clamp(u.add(vec2(ox, oy).mul(px)), vec2(0.001), vec2(0.999))
            const d = readLinearZ(tapU)
            If(d.lessThan(bestD), () => {
              bestD.assign(d)
              bestOff.assign(vec2(ox, oy))
            })
            const cYCC = toYCoCg(tonemapTAA(loadCur(tapU)))
            m1.addAssign(cYCC)
            m2.addAssign(cYCC.mul(cYCC))
          }
        }

        const mean = m1.div(9)
        const sigma = sqrt(max(m2.div(9).sub(mean.mul(mean)), vec3(1e-6)))
        // 1.9 sigma walking (1.25 originally, then 1.6): even 1.6
        // rejected history on the high-contrast glass/steel railing
        // edges and floor shadow penumbras in the 19/12 platform
        // screenshot, so those edges crawled instead of accumulating.
        // Reprojection is exact for the static station, so the wider
        // box costs little ghosting at walking speed. Overview 2.2:
        // distant roofs/window grids are sub-pixel, so the current frame
        // alternates between two colours as jitter moves; a tight box
        // clips the accumulated average back toward whichever colour
        // this frame sampled and the edge shimmers instead of settling.
        // Reprojection is exact for the static city, so the wider box
        // costs little ghosting on a slow orbit.
        // 2.05 walking: thin dark truss members against bright sky (and
        // yellow LED text on black) alternate between two colours per
        // jitter step; at 1.9 the box still clipped the accumulated
        // average toward the current sample and those edges crawled
        // in the 19/12 PID screenshot. Reprojection is exact for the
        // static station, so the wider box costs little ghosting.
        const sigmaK = mix(float(2.05), float(2.2), overviewU)
        const cMin = mean.sub(sigma.mul(sigmaK))
        const cMax = mean.add(sigma.mul(sigmaK))

        const dilatedU = u.add(bestOff.mul(px))
        const ndcUnj = dilatedU.mul(2).sub(1).sub(jitterNDC)
        const pView = vec3(ndcUnj.mul(projScale).mul(bestD), bestD.negate())
        const world = cameraWorld.mul(vec4(pView, 1)).xyz.toVar()

        const onCar = abandoned
          .lessThan(0.5)
          .and(abs(world.x.add(6.45)).lessThan(1.65))
          .and(world.z.lessThan(nose))
          .and(world.z.greaterThan(nose.sub(trainLength)))
          .and(world.y.greaterThan(-0.9))
          .and(world.y.lessThan(3.9))
        If(onCar, () => {
          world.z.subAssign(transit.velocity.mul(deltaU))
        })

        const before = previousView.mul(vec4(world, 1))
        const prevUVHit = before.xy.div(max(before.w, 0.0001)).mul(0.5).add(0.5)
        const jitterUV = jitterNDC.mul(0.5)
        const vel = dilatedU.sub(jitterUV).sub(prevUVHit)
        const histUV = u.sub(vel)
        const inBounds = histUV.x
          .greaterThan(0)
          .and(histUV.y.greaterThan(0))
          .and(histUV.x.lessThan(1))
          .and(histUV.y.lessThan(1))
          .and(before.w.greaterThan(0.01))

        If(inBounds, () => {
          const histRGB = clamp(taaHistTex.sample(rtUV(histUV)).level(lod0).rgb, vec3(0), vec3(64))
          const histYCC = clamp(toYCoCg(tonemapTAA(histRGB)), cMin, cMax)
          const curYCC = toYCoCg(tonemapTAA(centerRaw))
          const motionPx = length(vel.div(px))
          // Walking: alpha 0.06 still / 0.18 moving (was 0.09/0.24 —
          // ~11 effective samples left railing edges aliased in the
          // 19/12 screenshot; ~16 samples over the Halton-16 cycle
          // settles them, and sign text gets sharper, not softer,
          // because accumulation is exact when still). Overview:
          // 0.045 still (~22-frame
          // accumulation over the Halton-16 cycle) rising only to 0.20
          // with a gentler slope, so a slow orbit (edge motion well
          // under 1px/frame) keeps most of the accumulation instead of
          // dropping to ~4 effective samples and crawling.
          // Alpha still 0.05 walking (~20 effective samples over
          // more than a full Halton-16 cycle): sub-pixel truss
          // members need the longer window to settle instead of
          // crawling; sign text sharpens rather than softens
          // because accumulation is exact when still. Gentler
          // motion slope keeps most of that accumulation during a
          // slow pan/look-around, which is when the crawl showed.
          const alphaStill = mix(float(0.05), float(0.045), overviewU)
          const alphaMove = mix(float(0.15), float(0.2), overviewU)
          const alphaSlope = mix(float(0.12), float(0.12), overviewU)
          const alpha = mix(alphaStill, alphaMove, clamp(motionPx.mul(alphaSlope), 0, 1))
          const blended = mix(histYCC, curYCC, alpha)
          out.assign(max(vec3(0), untonemapTAA(fromYCoCg(blended))))
        })
      })

      return vec4(out, 1)
    })()
  )

  const sceneHDR = texture(frame.texture)
  const blurTex = blur.map(rt => texture(rt.texture))

  const sunlight = Fn(([u]: [any]) => {
    const out = vec3(0).toVar()
    If(
      sunUV.z.greaterThanEqual(0.01).and(max(abs(sunUV.x.sub(0.5)), abs(sunUV.y.sub(0.5))).lessThanEqual(0.49)),
      () => {
        const amount = float(0).toVar()
        for (let i = 0; i < 5; i++) {
          const tap = vec2(Math.cos(i * 1.257) * 0.004, Math.sin(i * 1.257) * 0.004)
          const d = readLinearZ(sunUV.xy.add(tap))
          // Sky test relative to the far plane (was a fixed 1150m when
          // far was always 1400): in the overview far rises past 7km,
          // and a fixed threshold would count distant city blocks in
          // front of the sun as open sky.
          amount.addAssign(step(farU.mul(0.9), d).mul(0.2))
        }
        const r = u.sub(sunUV.xy).mul(vec2(px.y.div(px.x), 1))
        const l = length(r)
        const a = atan(r.y, r.x)
        const star = pow(max(abs(cos(a.mul(5).add(0.32))), 0.0001), 60).mul(exp(l.mul(-42)))
        const halo = vec3(1, 0.48, 0.12)
          .mul(exp(l.mul(-4.8)).mul(0.11).add(exp(l.mul(-22)).mul(0.44)))
          .add(vec3(1, 0.78, 0.48).mul(star).mul(2.8))
        out.assign(halo.mul(amount).mul(mix(lensHaloGainU, float(1.0), abandoned)))
      }
    )
    return out
  })

  const shoulder = Fn(([xIn]: [any]) => {
    const x0 = max(xIn.sub(0.004), vec3(0))
    const y = dot(x0, vec3(0.24, 0.68, 0.08))
    const x = mix(x0, vec3(y), smoothstep(1, 4, y).mul(0.09))
    const f = x.mul(x.mul(2.46).add(0.04)).div(x.mul(x.mul(2.43).add(0.76)).add(0.147))
    return clamp(f, 0, 1)
  })

  // 7. Final Cinematic Film Grade & ACES Pass
  const film = quad(
    Fn(() => {
      const st = stNode()
      const lens = st.mul(2).sub(1)
      const r2 = dot(lens, lens)
      const warped = lens.mul(float(0.95).add(r2.mul(0.025)))
      const u = warped.mul(0.5).add(0.5)
      const p = point(u)
      const uvRT = rtUV(u)

      // Chromatic aberration is cut to 30% in the overview and 50%
      // walking: at the frame corners the full amount offsets
      // channels by ~1.6px at 2560 wide, which on railing/glass edges
      // (19/12 screenshot) reads as coloured aliasing, not lens
      // character.
      const ca = warped
        .mul(r2)
        .mul(float(0.00032).add(motionU.mul(0.00012)))
        // 0.35 walking: coloured fringing on the PID board edge and
        // truss members read as aliasing in the 19/12 screenshot.
        .mul(mix(float(0.35), float(0.3), overviewU))
      const tapRGB = (o: any) =>
        vec3(
          sceneHDR.sample(rtUV(u.add(ca).add(o))).level(lod0).r,
          sceneHDR.sample(rtUV(u.add(o))).level(lod0).g,
          sceneHDR.sample(rtUV(u.sub(ca).add(o))).level(lod0).b
        )
      const baseRGB = tapRGB(vec2(0)).toVar()
      // Overview supersample resolve: a 2x2 box over one canvas pixel.
      // Bilinear downscale alone undersamples the 1.25x target and
      // throws away much of the extra resolution; the box is the
      // correct reconstruction for the scale factor resize() chose.
      If(resolvePx.x.greaterThan(0), () => {
        baseRGB.assign(
          tapRGB(resolvePx)
            .add(tapRGB(vec2(resolvePx.x.negate(), resolvePx.y)))
            .add(tapRGB(vec2(resolvePx.x, resolvePx.y.negate())))
            .add(tapRGB(resolvePx.negate()))
            .mul(0.25)
        )
      })

      If(abandoned.lessThan(0.5), () => {
        baseRGB.assign(contact(baseRGB, u, p))
      })

      const bloom = blurTex[0]
        .sample(uvRT)
        .level(lod0)
        .rgb.mul(0.26)
        .add(blurTex[1].sample(uvRT).level(lod0).rgb.mul(0.23))
        .add(blurTex[2].sample(uvRT).level(lod0).rgb.mul(0.19))
        .add(blurTex[3].sample(uvRT).level(lod0).rgb.mul(0.15))

      const beam = sampleBilateralVolume(u, p.z.negate()).mul(beamGainU)
      const pixel = baseRGB.add(bloom.mul(0.19)).add(beam).toVar()
      pixel.addAssign(sunlight(u).mul(mix(vec3(1), vec3(0.72, 1.18, 1.65), abandoned)))
      pixel.mulAssign(float(1).sub(float(0.16).sub(abandoned.mul(0.07)).mul(r2)))

      const tone = shoulder(pixel.mul(exposureU)).toVar()
      const luma = dot(tone, vec3(0.23, 0.69, 0.08))
      tone.assign(mix(vec3(luma), tone, mix(0.93, 1.06, abandoned)))
      const linearOut = max(tone, vec3(0))
      const depth = max(1, p.z.negate())
      const srgbOut: any = sRGBTransferOETF(linearOut)
      const encoded: any = select(toSRGB.greaterThan(0.5), srgbOut, linearOut)
      const grain = noise(fragCoord().add(fract(timeU.mul(13)).mul(243))).sub(0.5)
      // Grain at 0.0035 walking (was 0.016, then 0.008/0.005): the animated
      // noise itself read as floor/wall shimmer on large flat
      // surfaces in the 19/12 screenshot. Halved again in the
      // overview, where animated noise over a mostly-static distant
      // city is the most visible temporal artefact left once TAA
      // converges.
      const finalRGB = encoded.add(
        grain.mul(float(0.0035).sub(luma.mul(0.0018))).mul(mix(float(1), float(0.5), overviewU))
      )
      return vec4(finalRGB, depth)
    })()
  )

  const crossing = quad(
    createTimeFrontTSL(stNode(), rtUV, present.texture, ruins.texture, weather.erosion, transit.age, timeU)
  )

  let taaIndex = 0
  let taaFrame = 0
  let taaLastEra = -1
  const previous = new T.Matrix4()
  const lastCamPos = new T.Vector3(999, 999, 999)
  const lastCamQuat = new T.Quaternion()
  // Set by draw()/setOverview() from main.ts (walk.ts owns the mode).
  let overviewOn = false

  function renderWorld(world: World, output: T.RenderTarget | null) {
    const after = world === future
    const singleEra = output === null
    const eraId = after ? 1 : 0
    // TAA history reset on camera jumps. The walking thresholds
    // (1.2m / quat dot 0.992) are absolute, which silently disabled
    // TAA in the overview: at the 220m orbit radius any orbit faster
    // than ~19°/s — and the whole 0.95s entry flight — moves the
    // camera more than 1.2m per frame, so history reset every frame
    // and the aerial view was a single jittered sample (the reported
    // răng cưa). Overview thresholds scale with orbit distance
    // (~9% of radius per frame ≈ 5°/frame at any radius): reprojection
    // + variance clipping handle real orbit motion, and only a true
    // teleport-scale jump still resets.
    const camDist = camera.position.distanceTo(OVERVIEW_CENTER)
    const jumpLimit = overviewOn ? Math.max(2.5, camDist * 0.09) : 1.2
    const quatLimit = overviewOn ? 0.9 : 0.992
    const camMoved =
      camera.position.distanceTo(lastCamPos) > jumpLimit ||
      Math.abs(camera.quaternion.dot(lastCamQuat)) < quatLimit
    const resetTAA = !singleEra || taaLastEra !== eraId || camMoved
    beamGainU.value = overviewOn ? 0 : 1

    // 2026 sun direction is the animated timelapse state, not the destination preset
    sunDirU.value.copy(after ? summerSun : displayedTimeLight.sunVec)
    shadowTex.value = world.sun.shadow.map!.depthTexture!
    worldToSun.value.copy(world.sun.shadow.matrix)
    abandoned.value = after ? 1 : 0
    exposureU.value = after ? 0.98 : exposurePresetU.value
    toSRGB.value = output === null ? 1 : 0
    ssrFlag.value = waterSSR.value ? 1 : 0
    nearU.value = camera.near
    farU.value = camera.far

    const pe = camera.projectionMatrix.elements
    projScale.value.set(camera.projectionMatrixInverse.elements[0], camera.projectionMatrixInverse.elements[5])
    screenSun.copy(sunDirU.value).transformDirection(camera.matrixWorldInverse)
    const sunDepth = -screenSun.z
    screenSun.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5)
    screenSun.z = sunDepth

    let jx = 0
    let jy = 0
    if (singleEra) {
      const [hx, hy] = HALTON[taaFrame & 15]
      // 0.9x jitter amplitude: full-pixel jitter makes sub-pixel
      // truss members and LED letter strokes blink between frames,
      // and variance clipping then rejects the history that would
      // settle them. 0.9 keeps nearly all sub-pixel coverage with
      // visibly less temporal variance (jitterNDC below carries the
      // same scaled value, so reprojection stays exact).
      jx = (hx - 0.5) * 2 * px.value.x * 0.9
      jy = (hy - 0.5) * 2 * px.value.y * 0.9
      pe[8] = -jx
      pe[9] = -jy
      taaFrame++
    }
    jitterNDC.value.set(jx, jy)

    renderer.setRenderTarget(frame)
    renderer.render(world.scene, camera)
    pe[8] = 0
    pe[9] = 0

    renderer.setRenderTarget(linearZ)
    resolveZ.render(renderer)

    renderer.setRenderTarget(aoRT)
    aoPass.render(renderer)

    if (after) {
      reflected.draw(renderer, world.scene, camera)
      renderer.setRenderTarget(flooded)
      water.render(renderer)
    }

    // Skipped in the overview (beamGainU = 0 above): the shafts only
    // integrate the first 40m in front of the camera, so from orbit
    // height they are a veil over empty air. Saves the quarter-res
    // 14-tap shadow pass, part-offsetting the overview supersample.
    if (!overviewOn) {
      renderer.setRenderTarget(rays)
      volume.render(renderer)
    }

    const rawRadiance = after ? flooded : frame
    let radiance = rawRadiance
    if (singleEra) {
      const histSrc = taaHistory[taaIndex]
      const histDst = taaHistory[1 - taaIndex]
      taaCurTex.value = rawRadiance.texture
      taaHistTex.value = histSrc.texture
      taaResetU.value = resetTAA ? 1 : 0
      renderer.setRenderTarget(histDst)
      taaPass.render(renderer)
      taaIndex = 1 - taaIndex
      taaLastEra = eraId
      radiance = histDst
    } else {
      taaLastEra = -1
    }

    sceneHDR.value = radiance.texture

    let src = radiance
    for (const rt of blur) {
      downTexel.value.set(1 / src.width, 1 / src.height)
      downFrame.value = src.texture
      renderer.setRenderTarget(rt)
      ;(src === radiance ? blurFirst : blurNext).render(renderer)
      src = rt
    }

    renderer.setRenderTarget(output)
    film.render(renderer)
  }

  function resize(width: number, height: number) {
    const dpr = renderer.getPixelRatio()
    const canvasW = Math.max(1, Math.round(width * dpr))
    const canvasH = Math.max(1, Math.round(height * dpr))
    let w = canvasW
    let h = canvasH
    // Cap total render-target pixels on desktop: a large display at
    // DPR 2 would otherwise allocate e.g. 5120x2880 for every full-res
    // target in the chain. Desktop WebGPU supersamples 1.25x over the
    // canvas (2400x1350 on a 1080p screen, 3200x1800 at 1440p) up to
    // a 3840x2160 pixel cap, in the station and the overview alike.
    // Scale both axes by the same factor so the aspect ratio is
    // preserved. Mobile keeps its existing behaviour in both modes
    // (DPR already <= 1.5; the TAA/AO changes are the free part of
    // the fix there). The WebGL 2 fallback keeps the ~2560x1440 cap
    // (same reasoning as its 2048 shadow map in illumination.ts).
    const isWebGPU = !!(renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend
    // Desktop WebGPU now supersamples 1.25x in BOTH modes: the 19/12
    // platform screenshot showed glass/steel railing edges and floor
    // shadow penumbras still aliased at native resolution even with
    // TAA, because thin geometry and specular highlights are
    // under-sampled per frame. The box resolve below reconstructs
    // the canvas pixel correctly. Cost is +56% shaded pixels on
    // desktop WebGPU only; mobile and the WebGL 2 fallback keep the
    // walking budget (their GPUs already failed WebGPU init/compile
    // or are thermally limited) and rely on the TAA/AO fixes above.
    const overviewBudget = isWebGPU
    if (!isMobile) {
      if (overviewBudget) {
        w = Math.round(w * 1.25)
        h = Math.round(h * 1.25)
      }
      const maxPixels = overviewBudget ? 3840 * 2160 : 2560 * 1440
      if (w * h > maxPixels) {
        const scale = Math.sqrt(maxPixels / (w * h))
        w = Math.max(1, Math.floor(w * scale))
        h = Math.max(1, Math.floor(h * scale))
      }
    }
    // Box-resolve only when the target really is larger than the
    // canvas (overview supersample); at or below native the film
    // pass keeps its single bilinear tap.
    const resolveScale = w / canvasW
    if (resolveScale > 1.04) resolvePx.value.set(0.25 / canvasW, 0.25 / canvasH)
    else resolvePx.value.set(0, 0)
    frame.setSize(w, h)
    linearZ.setSize(w, h)
    flooded.setSize(w, h)
    present.setSize(w, h)
    ruins.setSize(w, h)
    for (const rt of taaHistory) rt.setSize(w, h)
    taaLastEra = -1
    px.value.set(1 / w, 1 / h)

    const aoW = Math.max(1, Math.ceil(w / 2))
    const aoH = Math.max(1, Math.ceil(h / 2))
    aoRT.setSize(aoW, aoH)
    aoRes.value.set(aoW, aoH)
    aoPx.value.set(1 / aoW, 1 / aoH)

    const raysW = Math.max(1, Math.ceil(w / 4))
    const raysH = Math.max(1, Math.ceil(h / 4))
    rays.setSize(raysW, raysH)
    raysRes.value.set(raysW, raysH)
    raysPx.value.set(1 / raysW, 1 / raysH)

    reflected.track.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
    reflected.puddle.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
    let bw = w
    let bh = h
    for (const rt of blur) {
      bw = Math.max(1, bw >> 1)
      bh = Math.max(1, bh >> 1)
      rt.setSize(bw, bh)
    }
  }

  return {
    resize,
    // Mode switch from main.ts. The render-target budget is now the
    // same in both modes (desktop WebGPU supersamples everywhere,
    // mobile/WebGL keep their cap), so toggling no longer reallocates
    // the chain or resets TAA history — the entry flight keeps its
    // accumulation and loses the resize hitch.
    setOverview(on: boolean) {
      overviewOn = on
    },
    async prepare(progress: (step: number) => void) {
      const passes = [resolveZ, aoPass, volume, blurFirst, blurNext, water, taaPass, film, crossing]
      progress(0)
      for (let i = 0; i < passes.length; i++) {
        await renderer.compileAsync(passes[i], passes[i].camera)
        if (i === 4) progress(1)
      }
      await Promise.all([uploadCanvases(renderer, current.scene), uploadCanvases(renderer, future.scene)])
      await reflected.prepare(renderer, future.scene, camera)
      previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      previousView.value.copy(previous)
      lastCamPos.copy(camera.position)
      lastCamQuat.copy(camera.quaternion)
      await gpuReady(renderer)
      progress(2)
    },
    // overviewBlend eases 0 (walking) -> 1 (aerial) in main.ts over the
    // entry flight; the boolean mode itself arrives via setOverview().
    draw(elapsed: number, speed: number, overviewBlend = 0) {
      const nextDelta = Math.max(0.001, elapsed - timeU.value)
      deltaU.value = Math.min(nextDelta, 0.05)
      timeU.value = elapsed
      motionU.value = speed
      overviewU.value = overviewBlend
      const a = transit.age.value
      if (a <= 0) {
        renderWorld(current, null)
      } else if (a >= 1) {
        renderWorld(future, null)
      } else {
        renderWorld(current, present)
        renderWorld(future, ruins)
        renderer.setRenderTarget(null)
        crossing.render(renderer)
      }
      previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      previousView.value.copy(previous)
      lastCamPos.copy(camera.position)
      lastCamQuat.copy(camera.quaternion)
    }
  }
}
