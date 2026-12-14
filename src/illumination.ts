import * as T from 'three'
import { CubeRenderTarget, NodeMaterial, type PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  cameraProjectionMatrix,
  cameraViewMatrix,
  distance,
  exp,
  float,
  mat3,
  max,
  min,
  mix,
  normalize,
  positionGeometry,
  smoothstep,
  uniform,
  varying,
  vec3,
  vec4
} from 'three/tsl'
import { skyRadianceTSL, solarPower, summerPower, summerSun, sunDir } from './daylight'
import { isMobile } from './device'
import { gpuReady, uploadCanvases } from './startup'
import { transit } from './transit'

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
    if (future) {
      const clouds = smoothstep(0.55, 0.92, hdr.r.div(max(0.001, hdr.b)))
      const clear = mix(vec3(0.14, 0.45, 0.98), vec3(0.03, 0.19, 0.68), smoothstep(0.02, 0.72, ray.y))
      const blue = clear.mul(float(0.75).add(min(1.8, hdr.b).mul(0.9)))
      const sky = mix(blue, hdr.mul(vec3(1.55, 1.65, 1.82)), clouds).add(
        vec3(1.0, 0.95, 0.84).mul(float(0.0045).div(d.mul(d).add(0.002)).add(smoothstep(0.008, 0.013, d).oneMinus().mul(22)))
      )
      return vec4(min(sky, vec3(28)), 1)
    }
    const zenith = vec3(0.16, 0.34, 0.72)
    const high = mix(zenith, hdr.mul(vec3(0.55, 0.62, 0.78)), 0.65)
    const horizon = mix(vec3(0.96, 0.50, 0.21), vec3(0.28, 0.48, 0.82), smoothstep(0.015, 0.48, ray.y))
    const base = mix(horizon, high, smoothstep(0.22, 0.58, ray.y))
    const sunHalo = vec3(1.0, 0.48, 0.11).mul(
      float(0.042).div(d.mul(d).add(0.012)).add(smoothstep(0.009, 0.015, d).oneMinus().mul(26))
    )
    const glow = vec3(1.0, 0.54, 0.19).mul(min(vec3(0.55), hdr.mul(0.28))).mul(exp(d.mul(-2.8)))
    const sky = base.add(sunHalo).add(glow)
    return vec4(min(sky, vec3(28)), 1)
  })()

  const sky = new T.Mesh(new T.SphereGeometry(1, 40, 20), material)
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
  const dusk = new T.Color(0.76, 0.53, 0.38)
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

  // Capture sunlit station environment into PMREM cubemap for metallic & glass reflections
  const cube = new CubeRenderTarget(128, { type: T.HalfFloatType })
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
