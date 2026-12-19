import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import {
  Break,
  Fn,
  If,
  Loop,
  abs,
  bool,
  clamp,
  cos,
  cubeTexture,
  dot,
  exp,
  float,
  length,
  mat3,
  max,
  min,
  mix,
  normalize,
  pow,
  reflect,
  refract,
  select,
  smoothstep,
  texture,
  transpose,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import { StationNodeMaterial, reflectionFloor } from './materials'
import { puddleLevel, rippleUniforms, trackLevel, waterExtinction, waterMarginTSL, waterSSR } from './waterline'

export function reflectionView(bank: T.DataTexture) {
  type ReflItem = {
    mesh: T.Mesh
    base: StationNodeMaterial
    refl: StationNodeMaterial
    clipped: StationNodeMaterial | null
    minY: number
    maxY: number
  }
  let clipCache: { scene: T.Scene; items: ReflItem[]; underwater: T.Object3D[] } | undefined
  const mirror = new T.PerspectiveCamera()
  const opts = { format: T.RGBAFormat, type: T.HalfFloatType }
  const track = new T.RenderTarget(1, 1, opts)
  const puddle = track.clone()
  const trackMirror = texture(track.texture)
  const puddleMirror = texture(puddle.texture)
  void bank

  function ensureCache(scene: T.Scene) {
    if (clipCache && clipCache.scene === scene) return clipCache
    scene.updateMatrixWorld(true)
    const items: ReflItem[] = []
    const underwater: T.Object3D[] = []
    const worldBox = new T.Box3()
    scene.traverse(o => {
      const isUnderwater =
        o.userData.underwater ||
        (o instanceof T.Mesh && (o.material.userData?.underwater || o.userData.saigonRiver))
      if (isUnderwater) {
        underwater.push(o)
      } else if (o instanceof T.Mesh && o.material instanceof StationNodeMaterial) {
        let minY = -Infinity
        let maxY = Infinity
        if (!(o instanceof T.InstancedMesh)) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
          const box = o.geometry.boundingBox
          if (box) {
            worldBox.copy(box).applyMatrix4(o.matrixWorld)
            const swayPad = o.material.userData.organic ? 0.12 : 0
            minY = worldBox.min.y - swayPad
            maxY = worldBox.max.y + swayPad
          }
        }
        const refl = o.material.getReflection(false)
        const clipped = minY < puddleLevel ? o.material.getReflection(true) : null
        items.push({ mesh: o, base: o.material, refl, clipped, minY, maxY })
      }
    })
    clipCache = { scene, items, underwater }
    return clipCache
  }

  return {
    track,
    puddle,
    trackMirror,
    puddleMirror,
    async prepare(renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
      const cache = ensureCache(scene)
      try {
        for (const item of cache.items) {
          item.mesh.material = item.clipped ?? item.refl
        }
        await renderer.compileAsync(scene, camera)
      } finally {
        for (const item of cache.items) item.mesh.material = item.base
      }
    },
    draw(renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
      if (waterSSR.value) return
      const cache = ensureCache(scene)

      const hidden: T.Object3D[] = []
      for (const o of cache.underwater) {
        if (o.visible) {
          o.visible = false
          hidden.push(o)
        }
      }

      mirror.copy(camera, false)
      mirror.coordinateSystem = camera.coordinateSystem
      ;(mirror as unknown as { _reversedDepth: boolean })._reversedDepth = (
        camera as unknown as { _reversedDepth: boolean }
      )._reversedDepth
      const q = camera.quaternion
      mirror.quaternion.set(-q.x, q.y, -q.z, q.w)

      const reflectPass = (level: number, target: T.RenderTarget) => {
        if (camera.position.y <= level + 0.03) return
        mirror.position.y = 2 * level - camera.position.y
        mirror.updateMatrixWorld(true)
        reflectionFloor.value = level
        const submergedHidden: T.Mesh[] = []
        try {
          for (const item of cache.items) {
            if (item.maxY <= level) {
              if (item.mesh.visible) {
                item.mesh.visible = false
                submergedHidden.push(item.mesh)
              }
            } else {
              item.mesh.material = item.clipped && item.minY < level ? item.clipped : item.refl
            }
          }
          renderer.setRenderTarget(target)
          renderer.render(scene, mirror)
        } finally {
          for (const m of submergedHidden) m.visible = true
        }
      }

      try {
        reflectPass(trackLevel, track)
        reflectPass(puddleLevel, puddle)
      } finally {
        reflectionFloor.value = -1000
        for (const item of cache.items) item.mesh.material = item.base
        for (const o of hidden) o.visible = true
      }
    }
  }
}

export type WaterPassInputs = {
  st: any
  point: (u: any) => any
  readLinearZ: (u: any) => any
  contact: (pixel: any, u: any, p: any) => any
  rtUV: (u: any) => any
  cameraWorld: any
  projScale: any
  sunDir: any
  shadowTex: any
  worldToSun: any
  time: any
  erosion: T.Texture
  bank: T.Texture
  waves: T.Texture
  trackMirror: any
  puddleMirror: any
  stationProbe: T.Texture
  dry: any
  ssrFlag: any
}

export function createShallowsTSL(inp: WaterPassInputs) {
  const {
    st,
    point,
    readLinearZ,
    contact,
    rtUV,
    cameraWorld,
    projScale,
    sunDir,
    shadowTex,
    worldToSun,
    time,
    erosion,
    bank,
    waves,
    trackMirror,
    puddleMirror,
    stationProbe,
    dry,
    ssrFlag
  } = inp

  const lod0 = float(0)
  const extinction = vec3(waterExtinction.x, waterExtinction.y, waterExtinction.z)
  const camRot: any = mat3(cameraWorld)
  const camRotInv: any = transpose(camRot)
  const invProjHalf = vec2(0.5).div(projScale)

  const projectView = (v: any) => v.xy.mul(invProjHalf).div(max(v.z.negate(), 0.001)).add(0.5)
  const projectSSR = (v: any) => v.xy.mul(invProjHalf).div(v.z.negate()).add(0.5)

  const sampleShadow = (worldPos: any) => {
    const sc = worldToSun.mul(vec4(worldPos, 1)).xyz
    const inBounds = min(sc.x, sc.y).greaterThan(0.01).and(max(sc.x, sc.y).lessThan(0.99))
    const raw = shadowTex.sample(vec2(sc.x, sc.y.oneMinus())).compare(sc.z)
    return select(inBounds, raw, float(1))
  }

  const waterSlope = Fn(([xz, isCanal]: [any, any]) => {
    const t = time
    const w1 = texture(waves, xz.mul(0.24).add(vec2(t.mul(0.035), t.mul(0.018)))).level(lod0).xy.sub(0.5)
    const w2 = texture(waves, xz.mul(0.53).sub(vec2(t.mul(0.022), t.mul(0.041)))).level(lod0).xy.sub(0.5)
    const base = w1.mul(0.048).add(w2.mul(0.032)).mul(select(isCanal, float(1.1), float(0.45))).toVar()

    // Add interactive expanding concentric ring ripples from player footsteps
    for (const rU of rippleUniforms) {
      const age = t.sub(rU.z)
      If(age.greaterThan(0).and(age.lessThan(2.6)), () => {
        const dVec = xz.sub(rU.xy)
        const dist = length(dVec)
        const radius = age.mul(0.55)
        const band = exp(pow(dist.sub(radius), 2).mul(-18))
        const fade = exp(age.mul(-1.45)).mul(rU.w)
        const ring = cos(dist.sub(radius).mul(26)).mul(band).mul(fade).mul(0.04)
        base.addAssign(dVec.div(max(dist, 0.001)).mul(ring))
      })
    }
    return base
  })

  const screenReflection = Fn(([origin, reflected]: [any, any]) => {
    const hitColor = vec3(0).toVar()
    const hitWeight = float(0).toVar()
    // Reject downward-tilted reflected rays (<= 0.002) so waves never self-intersect the water plane floor depth
    If(reflected.y.greaterThan(0.002), () => {
      const dir: any = vec3(camRotInv.mul(reflected))
      const last = float(0).toVar()
      const inFront = bool(true).toVar()
      Loop(40, ({ i }) => {
        const j = float(i).add(1)
        const t = float(0.018).add(j.mul(float(0.042).add(j.mul(float(0.011).add(j.mul(0.00062))))))
        const q = origin.add(dir.mul(t))
        If(q.z.greaterThanEqual(-0.05), () => {
          Break()
        })
        const uv = projectSSR(q).toVar()
        If(uv.x.lessThan(0).or(uv.y.lessThan(0)).or(uv.x.greaterThan(1)).or(uv.y.greaterThan(1)), () => {
          Break()
        })
        const gap = readLinearZ(uv).negate().sub(q.z).toVar()
        If(inFront.and(gap.greaterThanEqual(0)), () => {
          const lo = last.toVar()
          const hi = t.toVar()
          Loop(5, () => {
            const mid = lo.add(hi).mul(0.5)
            const sPos = origin.add(dir.mul(mid))
            const sUV = projectSSR(sPos)
            const dz = readLinearZ(sUV).negate().sub(sPos.z)
            If(dz.greaterThanEqual(0), () => {
              hi.assign(mid)
              uv.assign(sUV)
              gap.assign(dz)
            }).Else(() => {
              lo.assign(mid)
            })
          })
          const thickness = float(0.042).sub(origin.z.add(dir.z.mul(hi)).mul(0.012))
          If(gap.lessThan(thickness), () => {
            const edge: any = min(uv, uv.oneMinus())
            const weight = smoothstep(0.003, 0.054, min(edge.x, edge.y)).mul(
              smoothstep(thickness.mul(0.24), thickness, gap).oneMinus()
            )
            hitColor.assign(dry.sample(rtUV(uv)).level(lod0).rgb)
            hitWeight.assign(weight)
            Break()
          })
        })
        inFront.assign(gap.lessThan(0))
        last.assign(t)
      })
    })
    const out = hitColor.toVar()
    If(hitWeight.lessThan(1), () => {
      const fallback = cubeTexture(stationProbe as T.CubeTexture, reflected, float(0.9)).rgb
      out.assign(mix(fallback, hitColor, hitWeight))
    })
    return out
  })

  return Fn(() => {
    const cityFloodLevel = -7.85
    const p: any = point(st).toVar()
    const delta: any = vec3(camRot.mul(p)).toVar()
    const eye: any = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz
    const bottom: any = eye.add(delta)
    const flooded = bottom.y.lessThan(trackLevel)
    const inCityFlood = eye.y.greaterThan(cityFloodLevel + 0.12).and(bottom.y.lessThan(cityFloodLevel - 0.02))
    const level = select(inCityFlood, float(cityFloodLevel), select(flooded, float(trackLevel), float(puddleLevel)))
    const isDeep = flooded.or(inCityFlood)
    const d = level.sub(eye.y).div(min(delta.y, -0.0001))
    const hit: any = eye.add(delta.mul(d))
    const xz: any = hit.xz

    // Unified CPU/GPU puddle SDF matching waterline.ts identically
    const puddleMargin = waterMarginTSL(bank, xz)

    const wellAS = abs(xz.x).lessThan(1.95).and(xz.y.greaterThan(-20.6)).and(xz.y.lessThan(-8.4))
    const wellAN = abs(xz.x).lessThan(1.95).and(xz.y.greaterThan(8.4)).and(xz.y.lessThan(20.6))
    const elevA = abs(xz.x).lessThan(1.5).and(abs(xz.y).lessThan(1.5))
    const wellBS = abs(xz.x.add(16.8)).lessThan(1.95).and(xz.y.greaterThan(-20.6)).and(xz.y.lessThan(-8.4))
    const wellBN = abs(xz.x.add(16.8)).lessThan(1.05).and(xz.y.greaterThan(8.4)).and(xz.y.lessThan(20.6))
    const elevB = abs(xz.x.add(16.8)).lessThan(1.5).and(abs(xz.y).lessThan(1.5))
    const anyWell = wellAS.or(wellAN).or(elevA).or(wellBS).or(wellBN).or(elevB)

    const onMainDeck = abs(xz.x).lessThan(4.35).and(abs(xz.y).lessThan(68.0))
    const onOppDeck = abs(xz.x.add(16.8)).lessThan(4.35).and(abs(xz.y).lessThan(68.0))
    const inChannel =
      eye.y.greaterThan(trackLevel)
        .and(bottom.y.greaterThan(-1.42))
        .and(abs(xz.x.add(8.4)).lessThan(21.0))
        .and(xz.x.greaterThan(-26.85))
        .and(xz.x.lessThan(10.05))
        .and(abs(xz.y).lessThan(138.0))
        .and(onMainDeck.not())
        .and(onOppDeck.not())
        .and(anyWell.not())

    const onPlatAPuddle = abs(xz.x).lessThan(4.12).and(abs(xz.y).lessThan(67.1))
    const onPlatBPuddle = abs(xz.x.add(16.8)).lessThan(4.12).and(abs(xz.y).lessThan(67.1))
    const inPuddle =
      eye.y.greaterThan(-0.2)
        .and(bottom.y.lessThan(level))
        .and(bottom.y.greaterThan(-0.014))
        .and(onPlatAPuddle.or(onPlatBPuddle))
        .and(anyWell.not())

    const wet = select(
      inCityFlood,
      float(1),
      select(flooded, select(inChannel, float(1), float(0)), select(inPuddle, smoothstep(-0.018, 0.028, puddleMargin), float(0)))
    ).toVar()

    const aoUV: any = st.toVar()
    const ray: any = vec3(0).toVar()
    const range = float(0).toVar()
    const n: any = vec3(0, 1, 0).toVar()
    const refracted: any = vec3(0, -1, 0).toVar()
    const wetPoint: any = bottom.toVar()

    If(wet.greaterThan(0), () => {
      ray.assign(normalize(delta))
      range.assign(length(eye.sub(hit)))
      const slope = waterSlope(xz, isDeep).mul(smoothstep(7, 28, range).mul(0.82).oneMinus())
      n.assign(normalize(vec3(slope.x, 1, slope.y)))
      If(isDeep, () => {
        refracted.assign(refract(ray, n, 0.751))
        const depthBelow = clamp(level.sub(bottom.y), 0.15, 3.4)
        const path = depthBelow.div(max(refracted.y.negate(), 0.3))
        const bent = mix(
          st,
          projectView(vec3(camRotInv.mul(hit.add(refracted.mul(path)).sub(eye)))),
          0.22
        ).add(slope.mul(0.1))
        const inside = min(bent.x, bent.y).greaterThan(0.002).and(max(bent.x, bent.y).lessThan(0.998))
        If(inside, () => {
          const candView: any = point(bent)
          const camVec: any = camRot.mul(candView)
          const candWorld = eye.add(camVec)
          If(candWorld.y.lessThan(level), () => {
            aoUV.assign(bent)
            wetPoint.assign(candWorld)
          })
        })
      })
    })

    const rawDry: any = dry.sample(rtUV(aoUV)).level(lod0).rgb
    const baseColor: any = contact(rawDry, aoUV, point(aoUV)).toVar()
    const outColor = vec4(baseColor, max(1, p.z.negate())).toVar()

    If(wet.greaterThan(0), () => {
      const reflected: any = reflect(ray, n)
      const reflection = vec3(0).toVar()
      If(ssrFlag.greaterThan(0.5).or(inCityFlood), () => {
        reflection.assign(screenReflection(p.mul(d), reflected))
      }).Else(() => {
        const ruv0 = projectView(vec3(camRotInv.mul(reflected.mul(vec3(1, -1, 1)))))
        const ruv = rtUV(vec2(ruv0.x, ruv0.y.oneMinus()))
        reflection.assign(
          select(flooded, trackMirror.sample(ruv).level(lod0).rgb, puddleMirror.sample(ruv).level(lod0).rgb)
        )
      })

      const incidence = clamp(dot(n, ray.negate()), 0, 1)
      const fresnel = float(0.024).add(pow(incidence.oneMinus(), 4.8).mul(0.956))
      const sun = sampleShadow(hit.add(vec3(0, 0.02, 0)))
      const water = vec3(0).toVar()

      If(isDeep, () => {
        const depth = clamp(level.sub(wetPoint.y), 0, 3.6)
        const c1 = texture(waves, wetPoint.xz.mul(0.32).add(vec2(time.mul(0.04), 0))).level(lod0).b
        const c2 = texture(waves, wetPoint.xz.mul(0.47).sub(vec2(0, time.mul(0.035)))).level(lod0).b
        const caustics = pow(min(c1, c2).mul(1.38), 3).mul(sun).mul(smoothstep(0, 0.25, depth))
        const bed = baseColor.mul(float(0.92).add(caustics))
        const trans = exp(extinction.negate().mul(depth).div(max(refracted.y.negate(), 0.3)))
        const tint = texture(erosion, xz.mul(0.12)).level(lod0).r
        const scatter = mix(vec3(0.012, 0.16, 0.19), vec3(0.02, 0.46, 0.48), sun).mul(
          mix(vec3(0.86, 1.15, 0.85), vec3(0.82, 0.9, 1.12), tint)
        )
        const transmitted = bed.mul(trans).add(scatter.mul(trans.oneMinus()).mul(float(0.75).add(caustics.mul(0.45))))
        const amount = min(0.94, float(0.05).add(fresnel.mul(0.86)))
        water.assign(mix(transmitted, reflection.mul(vec3(0.9, 1.0, 1.04)), amount))
      }).Else(() => {
        // True dielectric Fresnel on shallow platform puddles: dark wet stone when looking down, crisp mirror at grazing angles
        const film = mix(
          baseColor.mul(vec3(0.48, 0.54, 0.56)),
          reflection,
          clamp(float(0.035).add(fresnel.mul(0.92)), 0, 0.94)
        )
        water.assign(mix(baseColor, film, wet))
      })

      const spec = max(dot(reflected, sunDir), 0)
      water.addAssign(
        vec3(1, 0.98, 0.9)
          .mul(sun)
          .mul(wet)
          .mul(pow(spec, 950).mul(12).add(pow(spec, 120).mul(0.55)))
      )
      water.assign(mix(water, vec3(0.27, 0.55, 0.84), exp(range.mul(range).mul(-0.00004)).oneMinus()))
      outColor.assign(vec4(water, max(1, p.z.negate().mul(d))))
    })
    return outColor
  })()
}
