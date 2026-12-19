import * as T from 'three'
import { EnvironmentNode, MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import {
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraViewMatrix,
  cameraWorldMatrix,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  diffuseColor,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  mat3,
  materialEmissive,
  materialEnvIntensity,
  materialMetalness,
  materialReference,
  materialRoughness,
  max,
  min,
  mix,
  mod,
  normalView,
  normalWorld,
  normalWorldGeometry,
  normalize,
  pmremTexture,
  positionLocal,
  positionView,
  positionViewDirection,
  positionWorld,
  pow4,
  renderGroup,
  roughness,
  select,
  sign,
  sin,
  smoothstep,
  step,
  texture,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import {
  ambientGroundU,
  ambientSkyU,
  cells,
  exteriorLampGainU,
  lampBounceU,
  nightPoolGainU,
  nose,
  origin,
  pitch,
  probeDayTintU,
  stationLampGainU,
  summerSun,
  sunDir,
  sunDirU,
  trainLength
} from './daylight'
import {
  PBR_MEAN,
  PBR_MEAN_ROUGH,
  pbrMaps,
  photoTexture,
  scuffMap,
  surfaceMap,
  type AgeMaps,
  type PbrName,
  type PhotoName
} from './textures'

/** userData.pbr contract: CC0 set name, metres per texture repeat, detail strengths. */
export type PbrSpec = {
  set: PbrName
  scale: number
  albedo?: number
  rough?: number
  normal?: number
  tint?: boolean
}

/**
 * userData.photo contract: real-photo albedo (docs/PHOTO_TEXTURES.md),
 * world-projected per dominant axis like userData.pbr. `scale` = metres per
 * texture repeat (use [x, y] when the repeat is not square), `strength`
 * blends photo colour over the material colour (1 = photo replaces it),
 * `gain` re-exposes the white-balanced photo albedo.
 */
export type PhotoSpec = {
  set: PhotoName
  scale: number | [number, number]
  strength?: number
  gain?: number
}
import { collapse, transit } from './transit'
import { puddleLevel, trackLevel, waterMargin, waterMarginTSL } from './waterline'

export const reflectionFloor = uniform(-1000).setGroup(renderGroup)
export const breeze = uniform(0).setGroup(renderGroup)

function applyReliefNormalTSL(normalIn: any, relief: any) {
  const sx = dFdx(positionView)
  const sy = dFdy(positionView)
  const rx = cross(sy, normalIn)
  const ry = cross(normalIn, sx)
  const det = dot(sx, rx)
  const invDet = sign(det).div(max(abs(det), 0.00005))
  const grad = clamp(rx.mul(dFdx(relief)).add(ry.mul(dFdy(relief))).mul(invDet), vec3(-0.35), vec3(0.35))
  return normalize(normalIn.sub(grad))
}

class RadianceOnlyEnvironmentNode extends EnvironmentNode {
  setup(builder: any): any {
    const envTex = builder.scene?.environment
    if (!envTex) return null
    const refDir: any = positionViewDirection.negate().reflect(normalView)
    const mixed: any = mix(refDir, normalView, pow4(roughness)).normalize()
    const worldDir = mixed.transformDirection(cameraWorldMatrix)
    const radiance = pmremTexture(envTex, worldDir, roughness).mul(materialEnvIntensity)
    builder.context.radiance.addAssign(radiance)
    return null
  }
}

const lod0 = float(0)
const matRef = (name: string, type: string): any => materialReference(name, type)

function stationLightPairTSL(field: T.Data3DTexture, p: any, n: any, needBack: boolean, summer: boolean) {
  const outdoors = clamp(
    smoothstep(22.2, 24.0, abs(p.x.add(8.4)))
      .add(smoothstep(68.0, 71.0, abs(p.z)))
      .add(smoothstep(8.8, 9.8, p.y))
      .add(smoothstep(11.0, 12.0, p.y.negate())),
    0,
    1
  ).toVar()
  const ny = n.y.mul(0.5).add(0.5)
  const gndCol: any = summer ? vec3(0.22, 0.18, 0.14) : ambientGroundU
  const skyCol: any = summer ? vec3(0.60, 0.70, 0.86) : ambientSkyU
  const extFront = mix(gndCol, skyCol, ny)
  const front = extFront.toVar()
  const extBack = needBack ? mix(gndCol, skyCol, ny.oneMinus()) : null
  const back = needBack ? extBack!.toVar() : null

  If(outdoors.lessThan(1), () => {
    const gridMin = vec3(origin.x, origin.y, origin.z)
    const gridSize = vec3(cells.x, cells.y, cells.z)
    const n2 = n.mul(n)
    const fx = select(n.x.greaterThanEqual(0), float(0), float(1))
    const fy = select(n.y.greaterThanEqual(0), float(2), float(3))
    const fz = select(n.z.greaterThanEqual(0), float(4), float(5))
    const qF = p.add(n.mul(0.22)).sub(gridMin).div(pitch)
    const uvF = clamp(qF, vec3(0), gridSize.sub(1)).add(0.5).div(gridSize)
    const sampleF = (face: any) =>
      texture3D(field, vec3(face.add(uvF.x).div(6), uvF.y, uvF.z)).level(lod0).rgb
    const rawF = sampleF(fx).mul(n2.x).add(sampleF(fy).mul(n2.y)).add(sampleF(fz).mul(n2.z))

    let lampBounce: any = null
    if (!summer) {
      const in2F = smoothstep(-0.8, 0.2, p.y)
        .mul(smoothstep(7.2, 5.4, p.y))
        .mul(smoothstep(69.0, 65.0, abs(p.z)))
        .mul(smoothstep(17.5, 13.5, abs(p.x.add(8.4))))
      const in1F = smoothstep(-5.8, -4.8, p.y)
        .mul(smoothstep(-1.2, -2.2, p.y))
        .mul(smoothstep(58.0, 54.0, abs(p.z)))
        .mul(smoothstep(17.5, 15.0, abs(p.x.add(8.3))))
      const interior = max(in2F, in1F)
      lampBounce = vec3(0.28, 0.22, 0.15)
        .mul(interior)
        .mul(float(0.65).add(abs(n.y).oneMinus().mul(0.2)).add(max(0, n.y.negate()).mul(0.25)))
        .mul(lampBounceU)
    }

    const radF = summer ? rawF : rawF.mul(probeDayTintU).add(lampBounce)
    front.assign(mix(radF, extFront, outdoors))
    if (needBack) {
      const qB = p.sub(n.mul(0.22)).sub(gridMin).div(pitch)
      const uvB = clamp(qB, vec3(0), gridSize.sub(1)).add(0.5).div(gridSize)
      const sampleB = (face: any) =>
        texture3D(field, vec3(face.add(uvB.x).div(6), uvB.y, uvB.z)).level(lod0).rgb
      const rawB = sampleB(float(1).sub(fx))
        .mul(n2.x)
        .add(sampleB(float(5).sub(fy)).mul(n2.y))
        .add(sampleB(float(9).sub(fz)).mul(n2.z))
      const radB = summer ? rawB : rawB.mul(probeDayTintU).add(lampBounce)
      back!.assign(mix(radB, extBack!, outdoors))
    }
  })

  if (!summer) {
    const upCatch = float(0.6).add(max(0, n.y).mul(0.4))
    // 2F canopy & 24 cluster lamp warm-white pool (|z| < 68, x in [-22.5, +5.5], y in [-0.6, +6.5])
    const canopyPoolMask = smoothstep(69.5, 65.5, abs(p.z))
      .mul(smoothstep(-23.8, -21.2, p.x))
      .mul(smoothstep(6.8, 4.2, p.x))
      .mul(smoothstep(-1.0, -0.1, p.y))
      .mul(smoothstep(7.0, 5.2, p.y))
    const canopyMod = float(0.62).add(cos(p.z.mul((Math.PI * 2) / 10)).mul(0.5).add(0.5).mul(0.38))
    const pool2F = vec3(0.32, 0.28, 0.21).mul(canopyPoolMask).mul(canopyMod)

    // 1F concourse ceiling warm/neutral pool (|z| < 56, x in [-24.5, +7.8], y in [-5.6, -1.5])
    const concoursePoolMask = smoothstep(57.5, 54.0, abs(p.z))
      .mul(smoothstep(-25.8, -23.2, p.x))
      .mul(smoothstep(9.0, 6.6, p.x))
      .mul(smoothstep(-6.0, -5.1, p.y))
      .mul(smoothstep(-1.1, -2.0, p.y))
    const concourseMod = float(0.76).add(cos(p.z.mul((Math.PI * 2) / 12)).mul(0.24))
    const pool1F = vec3(0.26, 0.23, 0.18).mul(concoursePoolMask).mul(concourseMod)

    // ~106m skybridge pool (|z + 14.2| < 3.0, x in [-69, +36], y in [-5.6, -1.8])
    const skybridgeMask = smoothstep(3.6, 2.2, abs(p.z.add(14.2)))
      .mul(smoothstep(-71.0, -67.0, p.x))
      .mul(smoothstep(38.0, 34.0, p.x))
      .mul(smoothstep(-6.0, -5.1, p.y))
      .mul(smoothstep(-1.4, -2.2, p.y))
    const skybridgeMod = float(0.72).add(cos(p.x.mul((Math.PI * 2) / 10)).mul(0.28))
    const poolBridge = vec3(0.26, 0.22, 0.16).mul(skybridgeMask).mul(skybridgeMod)

    // Ground G parking, boulevards & sidewalk stall sodium/warm pools (y in [-11.5, -5.8], |x| < 76, |z| < 90, 18m intervals)
    const groundMask = smoothstep(-12.2, -11.0, p.y)
      .mul(smoothstep(-5.3, -6.3, p.y))
      .mul(smoothstep(79.0, 73.0, abs(p.x)))
      .mul(smoothstep(94.0, 86.0, abs(p.z)))
    const lampZ = cos(p.z.mul((Math.PI * 2) / 18)).mul(0.5).add(0.5)
    const lampX = cos(p.x.mul((Math.PI * 2) / 18)).mul(0.5).add(0.5)
    const groundMod = float(0.38).add(max(lampZ, lampX).mul(0.62))
    const poolG = vec3(0.30, 0.20, 0.10).mul(groundMask).mul(groundMod)

    const nightPools = pool2F.add(max(pool1F, poolBridge)).add(poolG).mul(nightPoolGainU)
    front.addAssign(nightPools.mul(upCatch))
    if (needBack) {
      back!.addAssign(nightPools.mul(0.38))
    }
  }

  return { front: front.mul(Math.PI), back: needBack ? back!.mul(Math.PI) : null }
}

const eclipseElectricalTSL = Fn(([atStation]: [any]) => {
  const t = transit.field.x
  const out = vec3(1).toVar()
  If(t.greaterThanEqual(0), () => {
    const delay = clamp(atStation.z.sub(transit.field.w).mul(0.021), -0.53, 0.61)
    const power = smoothstep(0.52, 0.596, t.sub(delay)).mul(
      smoothstep(collapse + 0.28, collapse + 0.38, t.add(delay.mul(0.78))).oneMinus()
    )
    out.assign(mix(vec3(1), vec3(0.12, 0.16, 0.22), power))
  })
  return out
})

const flutterTSL = Fn(() => {
  const p = positionWorld
  const sway = sin(breeze.mul(1.7).add(p.x.mul(1.9)).add(p.z.mul(1.3)).add(p.y.mul(2.1)))
  const gust = cos(breeze.mul(0.85).add(p.z.mul(0.5))).mul(0.5).add(0.5)
  const amp = clamp(positionLocal.y.mul(0.03), 0, 0.045)
  return positionLocal.add(vec3(sway.mul(amp).mul(gust), 0, sway.mul(amp.mul(0.6))))
})

const undulateTSL = Fn(() => {
  const p = positionWorld
  const tail = smoothstep(-0.08, 0.14, positionLocal.z.negate())
  const wiggle = sin(breeze.mul(7.5).add(p.x.mul(4.0)).add(p.z.mul(2.5))).mul(0.026).mul(tail)
  return positionLocal.add(vec3(wiggle, 0, 0))
})

const currentTSL = Fn(() => {
  const p = positionWorld
  const bend = clamp(positionLocal.y.mul(0.28), 0, 0.12)
  const drift = sin(breeze.mul(1.35).add(p.z.mul(0.9)).add(p.x.mul(1.2))).mul(bend)
  return positionLocal.add(vec3(drift.mul(0.4), 0, drift))
})

type StationMaterialOptions = {
  field: T.Data3DTexture
  abrasions: T.Texture
  aggregate: T.Texture
  mossTex: T.Texture
  rustTex: T.Texture
  sunVec: T.Vector3
  summer: boolean
  moving: boolean
  weather?: AgeMaps
  finish: string
  organic: boolean
  aged: boolean
  floor: boolean
  hasEmissive: boolean
  clipFloor?: boolean
  reflection?: boolean
}

class StationLightingModel extends PhysicalLightingModel {
  private opts: StationMaterialOptions

  constructor(opts: StationMaterialOptions) {
    super()
    this.opts = opts
  }

  direct(lightData: any, builder: any) {
    super.direct(lightData, builder)
    const { reflectedLight, lightDirection, lightColor } = lightData
    if (this.opts.finish === 'tensile') {
      // Translucent resin-coated glass-fibre membrane: sun transmitted to the shaded underside
      const transmit = max(0, normalView.dot(lightDirection).negate())
      reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(transmit.mul(0.42)))
    }
    if (this.opts.organic) {
      // Soft tropical subsurface scatter through foliage & tensile canopy leaves
      const backScatter = max(0, dot(positionViewDirection, lightDirection.negate())).pow(2)
      reflectedLight.directDiffuse.addAssign(
        lightColor.mul(diffuseColor.rgb).mul(backScatter.mul(0.32))
      )
    }
    if (!this.opts.moving && !this.opts.weather) {
      // Dynamic shadow span for moving Hitachi Metro train on Track 2 (x = -6.3)
      const sun: any = this.opts.summer
        ? vec3(this.opts.sunVec.x, this.opts.sunVec.y, this.opts.sunVec.z)
        : sunDirU
      const a = vec3(-7.75, -0.35, nose.sub(trainLength)).sub(positionWorld).div(sun)
      const b = vec3(-4.85, 3.05, nose).sub(positionWorld).div(sun)
      const lo = min(a, b)
      const hi = max(a, b)
      const enter = max(0, max(lo.x, max(lo.y, lo.z)))
      const leave = min(hi.x, min(hi.y, hi.z))
      const shadeTrain = smoothstep(0, 0.14, leave.sub(enter)).oneMinus()
      reflectedLight.directDiffuse.mulAssign(shadeTrain)
      reflectedLight.directSpecular.mulAssign(shadeTrain)
    }
  }

  indirectSpecular(builder: any) {
    const { field, weather, organic, summer } = this.opts
    const { front: ibl, back } = stationLightPairTSL(field, positionWorld, normalWorld, organic, summer)
    builder.context.iblIrradiance.assign(weather ? ibl.mul(0.95) : ibl)
    super.indirectSpecular(builder)
    if (organic && back) {
      builder.context.reflectedLight.indirectDiffuse.addAssign(back.mul(diffuseColor.rgb).mul(0.18))
    }
    if (this.opts.finish === 'tensile') {
      const skyCol: any = summer ? vec3(0.60, 0.70, 0.86) : ambientSkyU
      const down = max(0, normalWorld.y.negate())
      builder.context.reflectedLight.indirectDiffuse.addAssign(
        skyCol.mul(diffuseColor.rgb).mul(down.mul(Math.PI * 0.55))
      )
    }
  }
}

export class StationNodeMaterial extends MeshStandardNodeMaterial {
  private source: T.MeshStandardMaterial
  private opts: StationMaterialOptions
  private cacheKey: string
  private refl: StationNodeMaterial | null = null
  private reflClipped: StationNodeMaterial | null = null
  private pavingSlope: any = null
  private surfaceRelief: any = null
  private pbrDelta: any = null
  private pbr: ReturnType<typeof pbrMaps> = null
  private photo: T.Texture | null = null

  constructor(source: T.MeshStandardMaterial, opts: StationMaterialOptions) {
    super()
    this.source = source
    this.opts = opts
    const pbrSpec = source.userData.pbr as PbrSpec | undefined
    this.pbr = pbrSpec ? pbrMaps(pbrSpec.set) : null
    const photoSpec = source.userData.photo as PhotoSpec | undefined
    this.photo = photoSpec ? photoTexture(photoSpec.set) : null
    const lampTier = source.userData.alwaysLit
      ? 'always'
      : source.userData.exteriorEmissive || source.userData.cityFacade || source.userData.billboardFace
        ? 'ext'
        : source.userData.screen
          ? 'scr'
          : 'sta'
    this.cacheKey = [
      opts.moving,
      !!opts.weather,
      opts.summer,
      opts.organic,
      !!source.userData.sway,
      !!source.userData.swim,
      opts.aged,
      opts.finish,
      opts.hasEmissive,
      !!source.userData.atlasEmissive,
      lampTier,
      !!opts.clipFloor,
      !!opts.reflection,
      // Strengths are baked into the shader as constants (defaults match
      // setupVariants), so they must be part of the program cache key:
      // specs sharing set+scale+tint+finish but differing here compile
      // different shaders and must not reuse each other's program.
      pbrSpec && this.pbr
        ? `${pbrSpec.set}:${pbrSpec.scale}:${pbrSpec.tint ? 1 : 0}:${pbrSpec.albedo ?? 0.7}:${pbrSpec.rough ?? 0.8}:${pbrSpec.normal ?? 1.0}`
        : 'nopbr',
      photoSpec && this.photo
        ? `photo:${photoSpec.set}:${JSON.stringify(photoSpec.scale)}:${photoSpec.strength ?? 1}:${photoSpec.gain ?? 1}`
        : 'nophoto',
      JSON.stringify(source.userData.tile ?? null) + String(source.userData.stagger ?? '')
    ].join('-')

    this.color.copy(source.color)
    this.roughness = source.roughness
    this.metalness = source.metalness
    this.map = source.map
    this.normalMap = source.normalMap
    this.normalScale.copy(source.normalScale)
    this.roughnessMap = source.roughnessMap
    this.metalnessMap = source.metalnessMap
    this.aoMap = source.aoMap
    this.aoMapIntensity = source.aoMapIntensity
    this.alphaTest = source.alphaTest
    this.alphaToCoverage = source.alphaToCoverage
    this.transparent = source.transparent
    this.opacity = source.opacity
    this.depthWrite = source.depthWrite
    this.depthTest = source.depthTest
    this.side = source.side
    this.vertexColors = source.vertexColors
    this.polygonOffset = source.polygonOffset
    this.polygonOffsetFactor = source.polygonOffsetFactor
    this.polygonOffsetUnits = source.polygonOffsetUnits
    this.userData = { ...source.userData }

    if (opts.weather) {
      // Abandoned 2126: never emit artificial 2026 electrical light or fallback white emissive
      this.emissive.setHex(0x000000)
      this.emissiveMap = null
      this.emissiveIntensity = 0
    } else {
      this.emissive.copy(source.emissive)
      this.emissiveMap = source.userData.atlasEmissive ? null : source.emissiveMap
      this.emissiveIntensity = source.emissiveIntensity
      const activeEmissive = !!(source.emissive.getHex() && source.emissiveIntensity > 0)
      if ((opts.hasEmissive || activeEmissive) && !source.userData.atlasEmissive) {
        const lampGain: any = source.userData.alwaysLit
          ? float(1.0)
          : source.userData.exteriorEmissive || source.userData.cityFacade || source.userData.billboardFace
            ? exteriorLampGainU
            : source.userData.screen
              ? max(float(0.88), stationLampGainU)
              : stationLampGainU
        this.emissiveNode = materialEmissive.mul(lampGain).mul(eclipseElectricalTSL(positionWorld))
      }
    }

    if (opts.weather) {
      const motion = source.userData.swim
        ? undulateTSL()
        : opts.finish === 'riverGrass'
          ? currentTSL()
          : source.userData.sway
            ? flutterTSL()
            : null
      if (motion) {
        this.positionNode = motion
        this.castShadowPositionNode = motion
      }
    }
  }

  getReflection(clipFloor: boolean) {
    if (clipFloor) {
      return (this.reflClipped ??= new StationNodeMaterial(this.source, {
        ...this.opts,
        clipFloor: true,
        reflection: true
      }))
    }
    if (!this.opts.organic) return this
    return (this.refl ??= new StationNodeMaterial(this.source, {
      ...this.opts,
      clipFloor: false,
      reflection: true
    }))
  }

  customProgramCacheKey() {
    return super.customProgramCacheKey() + '|' + this.cacheKey
  }

  setupObserver(builder: any) {
    const observer = super.setupObserver(builder)
    observer.hasNode = false
    return observer
  }

  setupEnvironment(builder: any) {
    if (this.opts.reflection && this.opts.organic) return null
    return builder.scene?.environment ? new RadianceOnlyEnvironmentNode() : null
  }

  setupLightingModel() {
    return new StationLightingModel(this.opts)
  }

  setupDiffuseColor(builder: any) {
    if (this.opts.clipFloor) {
      If(positionWorld.y.lessThan(reflectionFloor), () => {
        Discard()
      })
    }
    if (this.userData.atlasEmissive && this.source.map) {
      const sampled = matRef('map', 'texture').toVar()
      const prevColor = this.colorNode
      this.colorNode = vec4(matRef('color', 'color').mul(sampled.rgb), sampled.a)
      if (!this.opts.weather) {
        const atlasGain: any =
          this.userData.exteriorEmissive || this.userData.cityFacade || this.userData.billboardFace
            ? clamp(exteriorLampGainU, 0.0, 2.4)
            : this.userData.screen
              ? max(float(0.88), stationLampGainU)
              : stationLampGainU
        this.emissiveNode = sampled.rgb
          .mul(attribute('emissiveGain', 'float').mul(atlasGain))
          .mul(eclipseElectricalTSL(positionWorld))
      } else {
        this.emissiveNode = null
      }
      super.setupDiffuseColor(builder)
      this.colorNode = prevColor
      return
    }
    super.setupDiffuseColor(builder)
  }

  setupVariants(builder: any) {
    const { finish, floor: isFloor, aged, moving, weather, organic, abrasions, aggregate, mossTex, rustTex } =
      this.opts
    const roughVar = materialRoughness.toVar()
    const metalVar = materialMetalness.toVar()
    this.pavingSlope = null
    this.surfaceRelief = null

    if (isFloor) {
      const st = positionWorld.xz
      const tileSpec = this.source.userData.tile as [number, number] | undefined
      const tileSize = tileSpec ?? (finish === 'edge' ? [0.32, 0.45] : [0.59, 0.59])
      const stagger = this.source.userData.stagger ?? finish !== 'edge'
      const tiles = st.div(vec2(tileSize[0], tileSize[1])).toVar()
      if (stagger) {
        tiles.x.addAssign(mod(floor(tiles.y), 2).mul(0.5))
      }
      const square = floor(tiles)
      const g = fract(tiles).sub(0.5)
      const dist = float(0.5).sub(abs(g))
      const width = min(fwidth(tiles), vec2(0.28))
      const t = fract(fract(dot(square, vec2(0.06711, 0.5306))).mul(52.982))
      const grout = smoothstep(vec2(0.0035).sub(width.mul(0.5)), vec2(0.0095).add(width.mul(0.5)), dist).oneMinus()
      const bevel = smoothstep(vec2(0.002), vec2(0.019).add(width.mul(0.45)), dist)
        .oneMinus()
        .mul(smoothstep(vec2(0.024), vec2(0.097), width).oneMinus())
      const groove = max(grout.x, grout.y)
      const scuffs = texture(abrasions, st.mul(0.13)).r
      const pits = texture(aggregate, st.mul(0.52)).g
      const dirt = texture(aggregate, st.mul(0.085)).g
      const edgeDirt = smoothstep(0, 0.44, abs(abs(st.x).sub(3.3))).oneMinus()
      const walkWear = smoothstep(0.15, 1.35, abs(abs(st.x).sub(2.3))).oneMinus()
      const grain = float(0.97).add(clamp(pits.sub(0.5).mul(0.24), -0.1, 0.12))
      diffuseColor.rgb.mulAssign(
        vec3(0.97, 0.99, 1.0)
          .mul(float(0.9).add(t.mul(0.15)))
          .mul(grain)
          .mul(clamp(scuffs.mul(0.58).add(0.54), 0.54, 1.05))
      )
      diffuseColor.rgb.mulAssign(mix(0.94, 1.06, smoothstep(0.18, 0.72, dirt)))
      diffuseColor.rgb.mulAssign(float(1).sub(edgeDirt.mul(0.16)))
      diffuseColor.rgb.mulAssign(float(1).sub(groove.mul(0.68)))
      roughVar.assign(
        clamp(
          roughVar
            .sub(0.08)
            .add(t.mul(0.07))
            .sub(walkWear.mul(0.14))
            .add(groove.mul(0.34))
            .add(scuffs.oneMinus().mul(0.26)),
          0.28,
          0.94
        )
      )
      this.pavingSlope = vec3(sign(g.x).mul(bevel.x), 0, sign(g.y).mul(bevel.y)).toVar()
      this.surfaceRelief = pits.mul(0.0014).sub(groove.mul(0.0032)).toVar()
    } else if (
      aged &&
      !moving &&
      !this.source.userData.organic &&
      (!weather || !this.transparent) &&
      !this.vertexColors &&
      !this.userData.noAge
    ) {
      const absN = abs(normalWorldGeometry)
      const az = moving ? positionWorld.z.sub(nose) : positionWorld.z
      const sideUV = select(absN.x.greaterThan(0.7), vec2(az, positionWorld.y), vec2(positionWorld.x, positionWorld.y))
      const uvPaint = select(absN.y.greaterThan(0.62), vec2(positionWorld.x, az), sideUV).toVar()
      const fine = texture(aggregate, uvPaint.mul(0.72)).g
      const stains = texture(aggregate, uvPaint.mul(vec2(0.18, 0.085))).g
      const cracks = texture(abrasions, uvPaint.mul(0.36)).r
      const baseGrime = smoothstep(0.02, 0.48, abs(positionWorld.y)).oneMinus()
      diffuseColor.rgb.mulAssign(
        clamp(float(0.91).add(fine.sub(0.5).mul(0.18)).add(stains.sub(0.5).mul(0.18)), 0.7, 1.12)
      )
      diffuseColor.rgb.mulAssign(float(1).sub(baseGrime.mul(0.14).mul(stains)))
      roughVar.assign(
        clamp(roughVar.add(fine.sub(0.5).mul(0.14)).add(cracks.oneMinus().mul(0.16)), 0.08, 0.96)
      )
      this.surfaceRelief = fine.mul(0.0014).add(cracks.mul(0.0012)).toVar()
    }

    // 1F concourse suspended ceiling: white 600×600 metal tray panels + round LED downlights on a 2.4m grid
    if (finish === 'ceiling') {
      const st = positionWorld.xz
      const tiles = st.div(0.6)
      const g = fract(tiles).sub(0.5)
      const dist = float(0.5).sub(abs(g))
      const width = min(fwidth(tiles), vec2(0.3))
      const joint = smoothstep(vec2(0.004).sub(width.mul(0.5)), vec2(0.012).add(width.mul(0.5)), dist).oneMinus()
      const groove = max(joint.x, joint.y)
      diffuseColor.rgb.mulAssign(float(1).sub(groove.mul(0.42)))
      const cell = fract(st.div(2.4).add(0.5)).sub(0.5).mul(2.4)
      const r = cell.length()
      const fw = max(fwidth(r), 0.002)
      const lamp = smoothstep(float(0.085), float(0.085).sub(fw.mul(1.5)), r)
      const rim = smoothstep(float(0.105), float(0.105).sub(fw.mul(1.5)), r).sub(lamp)
      diffuseColor.rgb.mulAssign(float(1).sub(rim.mul(0.35)))
      if (!weather) {
        this.emissiveNode = vec3(1.0, 0.97, 0.9)
          .mul(lamp.mul(4.2))
          .mul(max(float(0.85), stationLampGainU))
          .mul(eclipseElectricalTSL(positionWorld))
      }
      roughVar.assign(mix(float(0.42), float(0.2), lamp))
      this.surfaceRelief = groove.mul(-0.0015).toVar()
    }

    // CC0 photogrammetry PBR detail, world-projected per dominant axis (no UV dependency, survives batching)
    const pbr = this.pbr
    if (pbr) {
      const spec = this.source.userData.pbr as PbrSpec
      const nG = normalWorldGeometry
      const absN = abs(nG)
      const topF = absN.y.greaterThan(max(absN.x, absN.z))
      const xF = absN.x.greaterThan(absN.z)
      const sY = select(nG.y.greaterThanEqual(0), float(1), float(-1))
      const sX = select(nG.x.greaterThanEqual(0), float(1), float(-1))
      const sZ = select(nG.z.greaterThanEqual(0), float(1), float(-1))
      const p = positionWorld
      const uvTop = vec2(p.x, p.z.mul(sY).negate())
      const uvX = vec2(p.z.mul(sX).negate(), p.y)
      const uvZ = vec2(p.x.mul(sZ), p.y)
      const uv = select(topF, uvTop, select(xF, uvX, uvZ)).div(spec.scale).toVar()
      const tanW = select(topF, vec3(1, 0, 0), select(xF, vec3(0, 0, sX.negate()), vec3(sZ, 0, 0))).toVar()
      const bitW = select(topF, vec3(0, 0, sY.negate()), vec3(0, 1, 0)).toVar()

      const mean = vec3(...PBR_MEAN[spec.set])
      const macro = texture(aggregate, uv.mul(0.061)).r
      const alb0 = texture(pbr.diff, uv).rgb
      const alb1 = texture(pbr.diff, uv.mul(0.37).add(vec2(0.31, 0.57))).rgb
      const detailRGB = mix(alb0, alb1, 0.32).div(mean)
      const detail = spec.tint ? detailRGB : vec3(dot(detailRGB, vec3(0.2126, 0.7152, 0.0722)))
      const strength = float(spec.albedo ?? 0.7).mul(float(0.75).add(macro.mul(0.5)))
      diffuseColor.rgb.mulAssign(mix(vec3(1), clamp(detail, vec3(0.2), vec3(2.4)), strength))

      const rTex = texture(pbr.rough, uv).r
      roughVar.assign(
        clamp(roughVar.add(rTex.sub(PBR_MEAN_ROUGH[spec.set]).mul(spec.rough ?? 0.8)), 0.04, 1.0)
      )

      const nt = texture(pbr.nor, uv).xyz.mul(2).sub(1)
      this.pbrDelta = tanW
        .mul(nt.x)
        .add(bitW.mul(nt.y))
        .mul(spec.normal ?? 1.0)
        .toVar()
    } else {
      this.pbrDelta = null
    }

    // Real-photo albedo, world-projected per dominant axis (docs/PHOTO_TEXTURES.md).
    // Runs after the PBR detail layer and before 2126 ageing, so the flooded
    // future still moss/oxidises over the photographed surface.
    if (this.photo) {
      const spec = this.source.userData.photo as PhotoSpec
      const nG = normalWorldGeometry
      const absN = abs(nG)
      const topF = absN.y.greaterThan(max(absN.x, absN.z))
      const xF = absN.x.greaterThan(absN.z)
      const sY = select(nG.y.greaterThanEqual(0), float(1), float(-1))
      const sX = select(nG.x.greaterThanEqual(0), float(1), float(-1))
      const sZ = select(nG.z.greaterThanEqual(0), float(1), float(-1))
      const p = positionWorld
      const uvTop = vec2(p.x, p.z.mul(sY).negate())
      const uvX = vec2(p.z.mul(sX).negate(), p.y)
      const uvZ = vec2(p.x.mul(sZ), p.y)
      const scale = Array.isArray(spec.scale) ? vec2(spec.scale[0], spec.scale[1]) : vec2(spec.scale, spec.scale)
      const uv = select(topF, uvTop, select(xF, uvX, uvZ)).div(scale)
      const photoCol = texture(this.photo, uv).rgb.mul(spec.gain ?? 1)
      diffuseColor.rgb.assign(mix(diffuseColor.rgb, photoCol, float(spec.strength ?? 1)))
    }

    // 2126 tropical moss, oxidation, rainwater drips, and wet rims matching waterline SDF
    if (weather && !organic) {
      const absN = abs(normalWorldGeometry)
      const qSide = select(absN.x.greaterThan(0.7), vec2(positionWorld.z, positionWorld.y), vec2(positionWorld.x, positionWorld.y))
      const q = select(absN.y.greaterThan(0.65), positionWorld.xz, qSide).toVar()
      const eSample = texture(weather.erosion, q.mul(0.16)).rgb
      const eFine = texture(weather.erosion, q.mul(0.84)).r
      const rainStreak = smoothstep(0.42, 0.86, texture(weather.erosion, q.mul(vec2(2.3, 0.14))).g)
      const mossTexSample = texture(mossTex, q.mul(0.42)).rgb
      const rustTexSample = texture(rustTex, q.mul(0.48)).rgb

      const upFace = smoothstep(0.42, 0.92, normalWorldGeometry.y)
      const lowZone = smoothstep(1.3, -0.35, positionWorld.y)
      const mossMask = smoothstep(0.48, 0.78, eSample.r.mul(0.55).add(eFine.mul(0.35)).add(upFace.mul(0.3)).add(lowZone.mul(0.2)))
      const metalBoost = smoothstep(0.16, 0.55, metalVar)
      const rustMask = smoothstep(0.48, 0.8, eSample.g.mul(0.58).add(metalBoost.mul(0.45)).add(eFine.mul(0.22)))

      const isGraphic =
        !!this.source.map &&
        !isFloor &&
        finish !== 'concrete' &&
        finish !== 'tensile' &&
        finish !== 'ballast' &&
        finish !== 'granite' &&
        finish !== 'asphalt'

      if (isFloor) {
        const sdf = waterMarginTSL(weather.bank, positionWorld.xz)
        const wetEdge = smoothstep(-0.32, 0.03, sdf)
        const dryMoss = smoothstep(0.52, 0.82, eSample.r.mul(0.55).add(eFine.mul(0.38)).sub(wetEdge.mul(0.26)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, mossTexSample.mul(0.88), dryMoss.mul(0.65)))
        diffuseColor.rgb.mulAssign(mix(1.0, 0.54, wetEdge.mul(0.82)))
        roughVar.assign(mix(roughVar, float(0.15), wetEdge.mul(0.85)))
        this.surfaceRelief = eFine
          .mul(0.0018)
          .add(dryMoss.mul(0.0042))
          .mul(float(1).sub(wetEdge.mul(0.75)))
          .toVar()
      } else if (isGraphic) {
        // Preserve readable Vietnamese signs, posters, and building facades with subtle sun fade & rain streaks
        const luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, vec3(luma).mul(0.86), 0.2))
        diffuseColor.rgb.mulAssign(mix(1.0, 0.76, rainStreak.mul(0.75)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, mossTexSample.mul(0.82), mossMask.mul(0.24)))
        roughVar.assign(clamp(roughVar.add(rainStreak.mul(0.22)).add(mossMask.mul(0.28)), 0.12, 0.96))
        this.surfaceRelief = mossMask.mul(0.0022).add(rainStreak.mul(0.0008)).toVar()
      } else {
        diffuseColor.rgb.mulAssign(0.88)
        diffuseColor.rgb.mulAssign(mix(1.0, 0.78, rainStreak.mul(0.55)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, rustTexSample.mul(0.82), rustMask.mul(0.74)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, mossTexSample.mul(0.85), mossMask.mul(0.68)))
        roughVar.assign(clamp(roughVar.add(mossMask.mul(0.32)).add(rustMask.mul(0.24)), 0.14, 0.98))
        metalVar.mulAssign(float(1).sub(rustMask.mul(0.68)).sub(mossMask.mul(0.58)))
        this.surfaceRelief = eFine.mul(0.0016).add(mossMask.mul(0.0045)).add(rustMask.mul(0.0024)).toVar()
      }
    }

    this.roughnessNode = roughVar
    this.metalnessNode = metalVar
    super.setupVariants(builder)
  }

  setupNormal() {
    let n: any = super.setupNormal()
    const viewRot: any = mat3(cameraViewMatrix)
    if (this.pavingSlope) {
      n = normalize(n.add(viewRot.mul(this.pavingSlope).mul(0.19)))
    }
    if (this.pbrDelta) {
      n = normalize(n.add(viewRot.mul(this.pbrDelta)))
    }
    if (this.surfaceRelief && !this.opts.reflection) {
      n = applyReliefNormalTSL(n, this.surfaceRelief)
    }
    return n
  }
}

export function lightMaterials(
  model: T.Group,
  field: T.Data3DTexture,
  moving = false,
  weather?: AgeMaps
) {
  const abrasions = scuffMap()
  const aggregate = surfaceMap('noise')
  const mossTex = surfaceMap('moss')
  const rustTex = surfaceMap('rust')
  const summer = !!weather
  const sunVec = summer ? summerSun : sunDir
  const converted = new Map<T.MeshStandardMaterial, StationNodeMaterial>()

  model.traverse(o => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const m = o.material
    let nodeMat = converted.get(m)
    if (!nodeMat) {
      const finish = (m.userData.finish as string) || ''
      const floor = finish === 'floor' || finish === 'edge'
      const organic = !!m.userData.organic || (!!m.alphaTest && m.side === T.DoubleSide)
      const hasEmissive = !!(m.emissiveIntensity && m.emissive.getHex())
      const aged =
        !weather &&
        !moving &&
        !m.userData.organic &&
        !m.map &&
        !m.transparent &&
        !hasEmissive &&
        !m.vertexColors &&
        !m.userData.noAge
      nodeMat = new StationNodeMaterial(m, {
        field,
        abrasions,
        aggregate,
        mossTex,
        rustTex,
        sunVec,
        summer,
        moving,
        weather,
        finish,
        organic,
        aged,
        floor,
        hasEmissive
      })
      converted.set(m, nodeMat)
    }
    o.material = nodeMat
  })
}

// Keep unused imports referenced cleanly if needed by TSL helpers
export { exp, puddleLevel, step, trackLevel, waterMargin }
