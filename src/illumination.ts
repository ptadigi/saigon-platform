import * as T from 'three'
import { CubeRenderTarget, NodeMaterial, type PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import {
  Fn,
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
  uniform,
  varying,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import { skyRadianceTSL, solarPower, summerPower, summerSun, sunDir } from './daylight'
import { isMobile } from './device'
import { breeze } from './materials'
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
  const sunNode = uniform(sunVec)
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
    const zenith = vec3(0.15, 0.34, 0.68)
    const twilightHorizon = vec3(0.86, 0.48, 0.24)
    const cleanGradient = mix(twilightHorizon, zenith, smoothstep(0.02, 0.55, ray.y))
    const photoBlend = mix(cleanGradient, hdr.mul(1.15), 0.58)
    const sunsetCloudCol = mix(
      vec3(0.42, 0.32, 0.44),
      vec3(1.18, 0.66, 0.32),
      exp(d.mul(-2.88)).mul(0.75).add(0.22)
    )
    const skyWithClouds = mix(photoBlend, sunsetCloudCol, wisp.mul(0.76).mul(smoothstep(0.03, 0.16, ray.y)))
    const photoSunset = mix(vec3(0.76, 0.51, 0.36), skyWithClouds, horizonFade)
    const sunDisc = vec3(1.0, 0.54, 0.16).mul(
      float(0.032).div(d.mul(d).add(0.011)).add(smoothstep(0.009, 0.016, d).oneMinus().mul(24))
    )
    const scatter = vec3(1.0, 0.52, 0.2).mul(0.24).mul(exp(d.mul(-2.5)))
    return vec4(min(photoSunset.add(sunDisc).add(scatter), vec3(24)), 1)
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

export async function illuminate(
  scene: T.Scene,
  renderer: WebGPURenderer,
  panorama: T.Texture,
  filter: PMREMGenerator,
  progress: (step: number) => void,
  future = false
) {
  const dusk = new T.Color(0.76, 0.51, 0.36)
  const night = new T.Color(0.04, 0.08, 0.11)
  if (future) dusk.setRGB(0.27, 0.55, 0.84)
  const fog = (scene.fog = new T.FogExp2(dusk, future ? 0.0036 : 0.0032))

  scene.onBeforeRender = () => {
    const fade = future ? 0 : transit.field.value.y
    fog.color.lerpColors(dusk, night, fade)
    fog.density = future ? 0.0036 : 0.0032 + 0.002 * fade
  }

  const sun = new T.DirectionalLight(future ? summerPower : solarPower, 1)
  sun.position.copy(future ? summerSun : sunDir).multiplyScalar(120)
  sun.castShadow = true
  const { shadow } = sun
  const isWebGPU = !!(renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend
  const w = isMobile || !isWebGPU ? 2048 : 4096
  shadow.mapSize.set(w, w / 2)
  Object.assign(shadow.camera, { left: -46, right: 46, bottom: -32, top: 32, near: 2, far: 240 })
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias = 0.015
  shadow.bias = -0.0002
  shadow.radius = 1.6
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
  scene.environmentIntensity = 0.86
  await gpuReady(renderer)
  cube.dispose()
  return sun
}
