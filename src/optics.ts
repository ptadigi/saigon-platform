import * as T from 'three'
import { NodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  If,
  abs,
  atan,
  clamp,
  cos,
  dot,
  exp,
  float,
  fract,
  length,
  max,
  min,
  mix,
  perspectiveDepthToViewZ,
  pow,
  sRGBTransferOETF,
  screenCoordinate,
  select,
  smoothstep,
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
import { summerSun, sunDir } from './daylight'
import { gpuReady, uploadCanvases } from './startup'
import { type AgeMaps } from './textures'
import { transit } from './transit'
import { createShallowsTSL, reflectionView } from './water'
import { waterSSR } from './waterline'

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

  const blur = Array.from({ length: 4 }, () => makeTarget())
  const flooded = makeTarget(false, true)
  const present = makeTarget(false, true)
  const ruins = makeTarget(false, true)

  const px = uniform(new T.Vector2(1 / 1280, 1 / 720))
  const nearU = uniform(camera.near)
  const farU = uniform(camera.far)
  const projScale = uniform(new T.Vector2(1, 1))
  const cameraWorld = uniform(camera.matrixWorld)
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
  const motionU = uniform(0)
  const exposureU = uniform(1.06)

  const rtUV = (u: any) => vec2(u.x, u.y.oneMinus())
  const stNode = () => vec2(uv().x, uv().y.oneMinus())
  const fragCoord = () => vec2(screenCoordinate.x, viewportSize.y.sub(screenCoordinate.y))
  const noise = (p: any) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189))

  const lod0 = float(0)
  const linearZTex = texture(linearZ.texture)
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

  // Linearise scene depth once into R32F (-viewZ), identical across WebGPU & WebGL2
  const resolveZ = quad(
    Fn(() => {
      const z = texture(frame.depthTexture!, uv()).r
      const viewZ = perspectiveDepthToViewZ(z, nearU, farU)
      return vec4(clamp(viewZ.negate(), nearU, farU), 0, 0, 1)
    })()
  )

  const makeBlur = (threshold: boolean) =>
    quad(
      Fn(() => {
        const baseUV = uv()
        const tap = (offset: any) => {
          const raw = downFrame.sample(baseUV.add(offset.mul(downTexel))).level(lod0).rgb
          return threshold ? max(min(raw, vec3(8)).sub(0.78), vec3(0)) : raw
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

  const reflected = reflectionView(weather.bank)
  const dryTex = texture(frame.texture)
  const water = quad(
    createShallowsTSL({
      st: stNode(),
      point,
      readLinearZ,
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
          amount.addAssign(step(500, d).mul(0.2))
        }
        const r = u.sub(sunUV.xy).mul(vec2(px.y.div(px.x), 1))
        const l = length(r)
        const a = atan(r.y, r.x)
        const star = pow(abs(cos(a.mul(5).add(0.32))), 60).mul(exp(l.mul(-42)))
        const halo = vec3(1, 0.48, 0.12)
          .mul(exp(l.mul(-4.8)).mul(0.11).add(exp(l.mul(-22)).mul(0.44)))
          .add(vec3(1, 0.78, 0.48).mul(star).mul(2.8))
        out.assign(halo.mul(amount))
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

  const film = quad(
    Fn(() => {
      const st = stNode()
      const p = point(st)
      const lens = st.mul(2).sub(1)
      const r2 = dot(lens, lens)
      const warped = lens.mul(float(0.95).add(r2.mul(0.025)))
      const u = warped.mul(0.5).add(0.5)
      const uvRT = rtUV(u)

      const ca = warped.mul(r2).mul(float(0.00032).add(motionU.mul(0.00012)))
      const baseRGB = vec3(
        sceneHDR.sample(rtUV(u.add(ca))).level(lod0).r,
        sceneHDR.sample(uvRT).level(lod0).g,
        sceneHDR.sample(rtUV(u.sub(ca))).level(lod0).b
      )
      const bloom = blurTex[0]
        .sample(uvRT)
        .level(lod0)
        .rgb.mul(0.28)
        .add(blurTex[1].sample(uvRT).level(lod0).rgb.mul(0.24))
        .add(blurTex[2].sample(uvRT).level(lod0).rgb.mul(0.2))
        .add(blurTex[3].sample(uvRT).level(lod0).rgb.mul(0.16))

      const pixel = baseRGB.add(bloom.mul(0.22)).toVar()
      pixel.addAssign(sunlight(u).mul(mix(vec3(1), vec3(0.72, 1.18, 1.65), abandoned)))
      pixel.mulAssign(float(1).sub(float(0.16).sub(abandoned.mul(0.07)).mul(r2)))

      const tone = shoulder(pixel.mul(exposureU)).toVar()
      const luma = dot(tone, vec3(0.23, 0.69, 0.08))
      tone.assign(mix(vec3(luma), tone, mix(0.92, 1.06, abandoned)))
      const linearOut = max(tone, vec3(0))
      const depth = max(1, p.z.negate())
      const srgbOut: any = sRGBTransferOETF(linearOut)
      const encoded: any = select(toSRGB.greaterThan(0.5), srgbOut, linearOut)
      const grain = noise(fragCoord().add(fract(timeU.mul(13)).mul(243))).sub(0.5)
      const finalRGB = encoded.add(grain.mul(float(0.018).sub(luma.mul(0.009))))
      return vec4(finalRGB, depth)
    })()
  )

  const crossing = quad(
    createTimeFrontTSL(stNode(), rtUV, present.texture, ruins.texture, weather.erosion, transit.age, timeU)
  )

  function renderWorld(world: World, output: T.RenderTarget | null) {
    const after = world === future
    sunDirU.value.copy(after ? summerSun : sunDir)
    shadowTex.value = world.sun.shadow.map!.depthTexture!
    worldToSun.value.copy(world.sun.shadow.matrix)
    abandoned.value = after ? 1 : 0
    exposureU.value = after ? 0.98 : 1.06
    toSRGB.value = output === null ? 1 : 0
    ssrFlag.value = waterSSR.value ? 1 : 0
    nearU.value = camera.near
    farU.value = camera.far

    projScale.value.set(camera.projectionMatrixInverse.elements[0], camera.projectionMatrixInverse.elements[5])
    screenSun.copy(sunDirU.value).transformDirection(camera.matrixWorldInverse)
    const sunDepth = -screenSun.z
    screenSun.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5)
    screenSun.z = sunDepth

    renderer.setRenderTarget(frame)
    renderer.render(world.scene, camera)

    renderer.setRenderTarget(linearZ)
    resolveZ.render(renderer)

    if (after) {
      reflected.draw(renderer, world.scene, camera)
      renderer.setRenderTarget(flooded)
      water.render(renderer)
    }

    const radiance = after ? flooded : frame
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

  return {
    resize(width: number, height: number) {
      const dpr = renderer.getPixelRatio()
      const w = Math.max(1, Math.round(width * dpr))
      const h = Math.max(1, Math.round(height * dpr))
      frame.setSize(w, h)
      linearZ.setSize(w, h)
      flooded.setSize(w, h)
      present.setSize(w, h)
      ruins.setSize(w, h)
      px.value.set(1 / w, 1 / h)
      reflected.track.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
      reflected.puddle.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
      let bw = w
      let bh = h
      for (const rt of blur) {
        bw = Math.max(1, bw >> 1)
        bh = Math.max(1, bh >> 1)
        rt.setSize(bw, bh)
      }
    },
    async prepare(progress: (step: number) => void) {
      const passes = [resolveZ, blurFirst, blurNext, water, film, crossing]
      progress(0)
      for (let i = 0; i < passes.length; i++) {
        await renderer.compileAsync(passes[i], passes[i].camera)
        if (i === 2) progress(1)
      }
      await Promise.all([uploadCanvases(renderer, current.scene), uploadCanvases(renderer, future.scene)])
      await reflected.prepare(renderer, future.scene, camera)
      await gpuReady(renderer)
      progress(2)
    },
    draw(elapsed: number, speed: number) {
      timeU.value = elapsed
      motionU.value = speed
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
    }
  }
}
