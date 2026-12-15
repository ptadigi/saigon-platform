import * as T from 'three'
import { NodeMaterial } from 'three/webgpu'
import {
  Fn,
  cameraPosition,
  dot,
  exp,
  max,
  mix,
  normalize,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
  vec4
} from 'three/tsl'
import { cloudDarkU, cloudLitU, summerSun, sunDirU, sunDiscColU } from './daylight'
import { random } from './parts'

function buildCloudAtlas() {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, w, h)

  const rnd = random(202608)
  const cw = w / 2
  const ch = h / 2

  for (let cell = 0; cell < 4; cell++) {
    const cx0 = (cell % 2) * cw
    const cy0 = Math.floor(cell / 2) * ch
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx0, cy0, cw, ch)
    ctx.clip()

    // Base bank lobes shaping a classic flat-bottom cumulus bank with billowing tops
    const lobes = 6 + (cell % 3)
    const bankHalf = cw * 0.34
    for (let i = 0; i < lobes; i++) {
      const t = lobes === 1 ? 0.5 : i / (lobes - 1)
      const lx = cx0 + cw * 0.5 + (t - 0.5) * bankHalf * 2 + (rnd() - 0.5) * 26
      const ly = cy0 + ch * (0.64 - Math.sin(t * Math.PI) * 0.16 + (rnd() - 0.5) * 0.08)
      const rad = ch * (0.16 + Math.sin(t * Math.PI) * 0.16 + rnd() * 0.08)

      const puffs = 7
      for (let p = 0; p < puffs; p++) {
        const px = lx + (rnd() - 0.5) * rad * 1.15
        const py = ly + (rnd() - 0.5) * rad * 0.65
        const pr = rad * (0.45 + rnd() * 0.65)
        const topBias = Math.max(0, Math.min(1, 1 - (py - cy0) / (ch * 0.85)))
        const g = ctx.createRadialGradient(px, py - pr * 0.14, pr * 0.05, px, py, pr)
        const highlight = Math.round(135 + topBias * 118)
        const density = Math.round(95 + (1 - Math.abs(t - 0.5)) * 130 + rnd() * 25)
        const rim = Math.round(160 + topBias * 95)
        g.addColorStop(0, `rgba(${highlight}, ${Math.min(255, density)}, ${rim}, 0.68)`)
        g.addColorStop(0.55, `rgba(${Math.round(highlight * 0.84)}, ${Math.round(density * 0.85)}, ${Math.round(rim * 0.9)}, 0.34)`)
        g.addColorStop(1, `rgba(${highlight}, ${density}, ${rim}, 0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(px, py, pr, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Soft bright top crown wisps for sunlight rim scattering
    for (let k = 0; k < 10; k++) {
      const px = cx0 + cw * (0.2 + rnd() * 0.6)
      const py = cy0 + ch * (0.26 + rnd() * 0.28)
      const pr = ch * (0.09 + rnd() * 0.11)
      const g = ctx.createRadialGradient(px, py, 0, px, py, pr)
      g.addColorStop(0, 'rgba(255, 215, 255, 0.38)')
      g.addColorStop(0.65, 'rgba(235, 185, 245, 0.14)')
      g.addColorStop(1, 'rgba(235, 185, 245, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(px, py, pr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.NoColorSpace
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function makeCloudCellGeo(cell: number, w: number, h: number) {
  const geo = new T.PlaneGeometry(w, h, 4, 2)
  const col = cell % 2
  const row = Math.floor(cell / 2)
  const u0 = col * 0.5 + 0.015
  const u1 = (col + 1) * 0.5 - 0.015
  const v0 = 1 - (row + 1) * 0.5 + 0.015
  const v1 = 1 - row * 0.5 - 0.015

  const pos = geo.attributes.position
  const uvs = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const curveBack = (x / (w * 0.5)) ** 2 * (w * 0.07)
    pos.setZ(i, -curveBack)
    const u = uvs.getX(i)
    const v = uvs.getY(i)
    uvs.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0))
  }
  geo.computeVertexNormals()
  return geo
}

export function createDistantClouds(scene: T.Scene, future: boolean) {
  const tex = buildCloudAtlas()
  const sunU: any = future ? uniform(summerSun) : normalize(sunDirU)

  const mat = new NodeMaterial()
  mat.transparent = true
  mat.depthWrite = false
  mat.depthTest = true
  mat.fog = false
  mat.side = T.DoubleSide

  mat.fragmentNode = Fn(() => {
    const c = texture(tex, uv())
    const worldDir = normalize(positionWorld.sub(cameraPosition))
    const vU = uv().x.mul(2).fract()
    const vV = uv().y.mul(2).fract()
    const edgeFade = smoothstep(0.0, 0.14, vU)
      .mul(smoothstep(1.0, 0.86, vU))
      .mul(smoothstep(0.0, 0.16, vV))
      .mul(smoothstep(1.0, 0.84, vV))
    const elevFade = smoothstep(0.005, 0.085, worldDir.y)
    const alpha = clampAlpha(c.a.mul(edgeFade).mul(elevFade).mul(future ? 0.88 : 0.92))

    const sunAlign = max(0, dot(worldDir, sunU))
    const sunAlign2 = sunAlign.mul(sunAlign)
    const sunAlign5 = sunAlign2.mul(sunAlign2).mul(sunAlign)
    const forward = sunAlign5.mul(0.85).add(exp(sunAlign.oneMinus().mul(-3.2)).mul(0.35))
    const topLit = smoothstep(0.28, 0.86, c.r)
    const rim = smoothstep(0.38, 0.95, c.b)

    if (future) {
      const darkBase = vec3(0.3, 0.4, 0.55)
      const midBody = vec3(0.68, 0.8, 0.94)
      const brightTop = vec3(1.22, 1.24, 1.28)
      const rgb = mix(darkBase, midBody, topLit)
        .add(brightTop.sub(midBody).mul(rim.mul(0.65)))
        .add(vec3(0.26, 0.28, 0.25).mul(forward).mul(rim))
      return vec4(rgb, alpha)
    }

    const baseTwilight = cloudDarkU
    const warmRose = mix(cloudDarkU, cloudLitU, 0.58)
    const goldenRim = cloudLitU
    const sunCore = cloudLitU.add(sunDiscColU.mul(0.28))
    const lit = mix(baseTwilight, warmRose, topLit.mul(0.82).add(0.15))
    const scatter = mix(goldenRim, sunCore, clampAlpha(forward))
    const rgb = lit.add(scatter.mul(rim.mul(0.55).add(forward.mul(0.45))).mul(0.72))
    return vec4(rgb, alpha)
  })()

  function clampAlpha(x: any) {
    return max(0, smoothstep(0, 1, x))
  }

  const group = new T.Group()
  group.name = future ? 'DistantClouds2126' : 'DistantClouds2026'
  group.userData.distantClouds = true
  const rnd = random(future ? 9126 : 9026)

  // Two distant cumulus rings cleanly outside Landmark 81 & Bitexco (r ~ 640m and 820m)
  const rings = [
    { count: 16, rMin: 610, rMax: 670, yMin: 64, yMax: 168, wMin: 220, wMax: 320, hMin: 80, hMax: 120 },
    { count: 14, rMin: 785, rMax: 855, yMin: 118, yMax: 265, wMin: 290, wMax: 425, hMin: 105, hMax: 160 }
  ]

  for (let ri = 0; ri < rings.length; ri++) {
    const cfg = rings[ri]
    for (let i = 0; i < cfg.count; i++) {
      const a = ((i + (rnd() - 0.5) * 0.45) / cfg.count) * Math.PI * 2 + ri * 0.2
      const rad = cfg.rMin + rnd() * (cfg.rMax - cfg.rMin)
      const y = cfg.yMin + rnd() * (cfg.yMax - cfg.yMin)
      const w = cfg.wMin + rnd() * (cfg.wMax - cfg.wMin)
      const h = cfg.hMin + rnd() * (cfg.hMax - cfg.hMin)
      const cell = (i + ri) % 4
      const mesh = new T.Mesh(makeCloudCellGeo(cell, w, h), mat)
      mesh.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad)
      mesh.lookAt(0, y * 0.35, 0)
      mesh.frustumCulled = false
      mesh.renderOrder = 1
      group.add(mesh)
    }
  }

  scene.add(group)
  return (elapsed: number) => {
    group.rotation.y = elapsed * 0.0022
  }
}
