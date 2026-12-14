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
import { puddleLevel, rippleUniforms, trackLevel, waterExtinction, waterSSR } from './waterline'

export function reflectionView(bank: T.DataTexture) {
  type ReflItem = {
    mesh: T.Mesh
    base: StationNodeMaterial
    refl: StationNodeMaterial
    clipped: StationNodeMaterial | null
    minY: number
  }
  let clipCache: { scene: T.Scene; items: ReflItem[]; underwater: T.Object3D[] } | undefined
  const mirror = new T.PerspectiveCamera()
  const opts = { format: T.RGBAFormat, type: T.HalfFloatType }
  const track = new T.RenderTarget(1, 1, opts)
  const puddle = track.clone()
  const trackMirror = texture(track.texture)
  const puddleMirror = texture(puddle.texture)
  void bank

  return {
    track,
    puddle,
    trackMirror,
    puddleMirror,
    draw(renderer: WebGPURenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
      if (waterSSR.value) return
      if (!clipCache || clipCache.scene !== scene) {
        const items: ReflItem[] = []
        const underwater: T.Object3D[] = []
        scene.traverse(o => {
          if (o.userData.underwater) {
            underwater.push(o)
          } else if (o instanceof T.Mesh && o.material instanceof StationNodeMaterial) {
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
            const box = o.geometry.boundingBox
            const swayPad = o.material.userData.organic ? 0.08 : 0
            const minY = o instanceof T.InstancedMesh || !box ? -Infinity : box.min.y - swayPad
            const refl = o.material.getReflection(false)
            const clipped = minY < puddleLevel ? o.material.getReflection(true) : null
            items.push({ mesh: o, base: o.material, refl, clipped, minY })
          }
        })
        clipCache = { scene, items, underwater }
      }

      const hidden: T.Object3D[] = []
      for (const o of clipCache.underwater) {
        if (o.visible) {
          o.visible = false
          hidden.push(o)
        }
      }

      mirror.copy(camera, false)
      mirror.coordinateSystem = camera.coordinateSystem
      const q = camera.quaternion
      mirror.quaternion.set(-q.x, q.y, -q.z, q.w)

      const reflectPass = (level: number, target: T.RenderTarget) => {
        if (camera.position.y <= level + 0.03) return
        mirror.position.y = 2 * level - camera.position.y
        mirror.updateMatrixWorld(true)
        reflectionFloor.value = level
        for (const item of clipCache!.items) {
          item.mesh.material = item.clipped && item.minY < level ? item.clipped : item.refl
        }
        renderer.setRenderTarget(target)
        renderer.render(scene, mirror)
      }

      try {
        reflectPass(trackLevel, track)
        reflectPass(puddleLevel, puddle)
      } finally {
        reflectionFloor.value = -1000
        for (const item of clipCache.items) item.mesh.material = item.base
        for (const o of hidden) o.visible = true
      }
    }
  }
}

export type WaterPassInputs = {
  st: any
  point: (u: any) => any
  readLinearZ: (u: any) => any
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
        const radius = age.mul(1.15)
        const band = exp(pow(dist.sub(radius), 2).mul(-18))
        const fade = exp(age.mul(-1.45)).mul(rU.w)
        const ring = cos(dist.sub(radius).mul(26)).mul(band).mul(fade).mul(0.055)
        base.addAssign(dVec.div(max(dist, 0.001)).mul(ring))
      })
    }
    return base
  })

  const screenReflection = Fn(([origin, reflected]: [any, any]) => {
    const hitColor = vec3(0).toVar()
    const hitWeight = float(0).toVar()
    If(reflected.y.greaterThan(-0.08), () => {
      const dir: any = vec3(camRotInv.mul(reflected))
      const last = float(0).toVar()
      const inFront = bool(true).toVar()
      Loop(18, ({ i }) => {
        const j = float(i).add(1)
        const t = float(0.04).add(j.mul(float(0.11).add(j.mul(0.045))))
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
          Loop(3, () => {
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
          const thickness = float(0.08).sub(origin.z.add(dir.z.mul(hi)).mul(0.015))
          If(gap.lessThan(thickness), () => {
            const edge: any = min(uv, uv.oneMinus())
            const weight = smoothstep(0.004, 0.06, min(edge.x, edge.y)).mul(
              smoothstep(thickness.mul(0.25), thickness, gap).oneMinus()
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
      const fallback = cubeTexture(stationProbe as T.CubeTexture, reflected, float(0.75)).rgb
      out.assign(mix(fallback, hitColor, hitWeight))
    })
    return out
  })

  return Fn(() => {
    const p: any = point(st).toVar()
    const delta: any = vec3(camRot.mul(p)).toVar()
    const eye: any = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz
    const bottom: any = eye.add(delta)
    const flooded = bottom.y.lessThan(trackLevel)
    const level = select(flooded, float(trackLevel), float(puddleLevel))
    const d = level.sub(eye.y).div(min(delta.y, -0.0001))
    const hit: any = eye.add(delta.mul(d))
    const xz: any = hit.xz

    // Puddle mask on main island platform (matching waterline.ts basins cleanly on GPU)
    const n1 = texture(bank, xz.mul(0.06).add(0.5)).level(lod0).r
    const n2 = texture(erosion, xz.mul(0.11)).level(lod0).g.mul(0.38)
    const basin = exp(pow(xz.y.add(32), 2).div(-95))
      .mul(0.28)
      .add(exp(pow(xz.y.sub(1.5), 2).div(-50)).mul(0.25))
      .add(exp(pow(xz.y.sub(27), 2).div(-120)).mul(0.31))
      .add(exp(pow(xz.y.add(2), 2).div(-240)).mul(0.12))
    const margin = n1.mul(0.65).add(n2).add(basin).sub(0.64)

    const stairWell = abs(xz.x).lessThan(2.0).and(xz.y.greaterThan(-20.2)).and(xz.y.lessThan(-5.6))
    const elevWell = abs(xz.x).lessThan(1.8).and(xz.y.greaterThan(7.2)).and(xz.y.lessThan(13.4))
    const onMainDeck = abs(xz.x).lessThan(4.05).and(abs(xz.y).lessThan(52))
    const onOppDeck = abs(xz.x.add(16.8)).lessThan(3.75).and(abs(xz.y).lessThan(52))
    const inChannel =
      xz.x.greaterThan(-25.8)
        .and(xz.x.lessThan(9.0))
        .and(abs(xz.y).lessThan(57))
        .and(onMainDeck.not())
        .and(onOppDeck.not())
        .and(stairWell.not())

    const inPuddle =
      bottom.y.lessThan(level)
        .and(bottom.y.greaterThan(-0.02))
        .and(abs(xz.x).lessThan(3.9))
        .and(abs(xz.y).lessThan(50))
        .and(stairWell.not())
        .and(elevWell.not())

    const wet = select(
      flooded,
      select(inChannel, float(1), float(0)),
      select(inPuddle, smoothstep(-0.02, 0.035, margin), float(0))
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
      const slope = waterSlope(xz, flooded).mul(smoothstep(8, 30, range).mul(0.8).oneMinus())
      n.assign(normalize(vec3(slope.x, 1, slope.y)))
      If(flooded, () => {
        refracted.assign(refract(ray, n, 0.751))
        const path = float(0.65).div(max(refracted.y.negate(), 0.3))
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

    const baseColor: any = dry.sample(rtUV(aoUV)).level(lod0).rgb.toVar()
    const outColor = vec4(baseColor, max(1, p.z.negate())).toVar()

    If(wet.greaterThan(0), () => {
      const reflected: any = reflect(ray, n)
      const reflection = vec3(0).toVar()
      If(ssrFlag.greaterThan(0.5), () => {
        reflection.assign(screenReflection(p.mul(d), reflected))
      }).Else(() => {
        const ruv0 = projectView(vec3(camRotInv.mul(reflected.mul(vec3(1, -1, 1)))))
        const ruv = rtUV(vec2(ruv0.x, ruv0.y.oneMinus()))
        reflection.assign(
          select(flooded, trackMirror.sample(ruv).level(lod0).rgb, puddleMirror.sample(ruv).level(lod0).rgb)
        )
      })

      const incidence = clamp(dot(n, ray.negate()), 0, 1)
      const fresnel = float(0.025).add(pow(incidence.oneMinus(), 4.5).mul(0.955))
      const sun = sampleShadow(hit.add(vec3(0, 0.02, 0)))
      const water = vec3(0).toVar()

      If(flooded, () => {
        const depth = clamp(level.sub(wetPoint.y), 0, 1.8)
        const c1 = texture(waves, wetPoint.xz.mul(0.32).add(vec2(time.mul(0.04), 0))).level(lod0).b
        const c2 = texture(waves, wetPoint.xz.mul(0.47).sub(vec2(0, time.mul(0.035)))).level(lod0).b
        const caustics = pow(min(c1, c2).mul(1.35), 3).mul(sun).mul(smoothstep(0, 0.25, depth))
        const bed = baseColor.mul(float(0.92).add(caustics))
        const trans = exp(extinction.negate().mul(depth).div(max(refracted.y.negate(), 0.3)))
        const tint = texture(erosion, xz.mul(0.12)).level(lod0).r
        const scatter = mix(vec3(0.014, 0.16, 0.19), vec3(0.025, 0.44, 0.46), sun).mul(
          mix(vec3(0.86, 1.15, 0.85), vec3(0.82, 0.9, 1.12), tint)
        )
        const transmitted = bed.mul(trans).add(scatter.mul(trans.oneMinus()).mul(float(0.75).add(caustics.mul(0.45))))
        const amount = min(0.94, float(0.05).add(fresnel.mul(0.86)))
        water.assign(mix(transmitted, reflection.mul(vec3(0.9, 1.0, 1.04)), amount))
      }).Else(() => {
        const film = mix(baseColor.mul(vec3(0.54, 0.6, 0.62)), reflection, min(0.95, float(0.28).add(fresnel.mul(0.92))))
        water.assign(mix(baseColor, film, wet))
      })

      const spec = max(dot(reflected, sunDir), 0)
      water.addAssign(
        vec3(1, 0.98, 0.9)
          .mul(sun)
          .mul(wet)
          .mul(pow(spec, 900).mul(11).add(pow(spec, 110).mul(0.55)))
      )
      water.assign(mix(water, vec3(0.27, 0.55, 0.84), exp(range.mul(range).mul(-0.000045)).oneMinus()))
      outColor.assign(vec4(water, max(1, p.z.negate().mul(d))))
    })
    return outColor
  })()
}
