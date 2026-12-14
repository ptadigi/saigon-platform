import * as T from 'three'
import { random } from './parts'

export type AgeMaps = {
  erosion: T.DataTexture
  bank: T.DataTexture
  waves: T.DataTexture
}

const cache = new Map<string, T.Texture>()

function fract(x: number) {
  return x - Math.floor(x)
}

function hash2(x: number, y: number) {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123)
}

function tileNoise(u: number, v: number, period: number) {
  const x = u * period
  const y = v * period
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const p = period
  const a = hash2(((ix % p) + p) % p, ((iy % p) + p) % p)
  const b = hash2((((ix + 1) % p) + p) % p, ((iy % p) + p) % p)
  const c = hash2(((ix % p) + p) % p, (((iy + 1) % p) + p) % p)
  const d = hash2((((ix + 1) % p) + p) % p, (((iy + 1) % p) + p) % p)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbmTile(u: number, v: number, basePeriod: number, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let p = basePeriod
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u, v, p)
    norm += amp
    amp *= 0.5
    p *= 2
  }
  return sum / norm
}

function makeDataTexture(
  key: string,
  size: number,
  fill: (x: number, y: number, u: number, v: number) => [number, number, number, number],
  srgb = false
) {
  if (cache.has(key)) return cache.get(key) as T.DataTexture
  const data = new Uint8Array(size * size * 4)
  let ptr = 0
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const [r, g, b, a] = fill(x, y, u, v)
      data[ptr++] = Math.max(0, Math.min(255, Math.round(r)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(g)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(b)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(a)))
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}

export function surfaceMap(name: 'granite' | 'concrete' | 'asphalt' | 'tensile' | 'ballast' | 'moss' | 'rust') {
  if (name === 'granite') {
    return makeDataTexture(
      'surf_granite',
      256,
      (_x, _y, u, v) => {
        const fine = fbmTile(u, v, 8, 4)
        const speck = hash2(Math.floor(u * 256), Math.floor(v * 256))
        const val = 205 + (fine - 0.5) * 34 + (speck - 0.5) * 26
        return [val * 0.98, val * 0.99, val, 255]
      },
      true
    )
  }
  if (name === 'concrete') {
    return makeDataTexture(
      'surf_concrete',
      256,
      (_x, _y, u, v) => {
        const n = fbmTile(u, v, 6, 4)
        const streak = fbmTile(u * 0.5, v * 2.0, 4, 3)
        const val = 178 + (n - 0.5) * 44 + (streak - 0.5) * 22
        return [val, val * 0.99, val * 0.96, 255]
      },
      true
    )
  }
  if (name === 'tensile') {
    return makeDataTexture(
      'surf_tensile',
      128,
      (x, y, u, v) => {
        const weave = ((x % 4 === 0 ? 1 : 0) + (y % 4 === 0 ? 1 : 0)) * 5
        const soft = fbmTile(u, v, 4, 3) * 14
        const val = 236 - weave + soft - 7
        return [val * 0.98, val * 0.99, val, 255]
      },
      true
    )
  }
  if (name === 'ballast') {
    return makeDataTexture(
      'surf_ballast',
      256,
      (_x, _y, u, v) => {
        const pebble = fbmTile(u, v, 14, 4)
        const grit = hash2(Math.floor(u * 256), Math.floor(v * 256))
        const val = 96 + pebble * 64 + (grit - 0.5) * 28
        return [val * 1.02, val * 0.98, val * 0.93, 255]
      },
      true
    )
  }
  if (name === 'moss') {
    return makeDataTexture(
      'surf_moss',
      256,
      (_x, _y, u, v) => {
        const n = fbmTile(u, v, 6, 4)
        const patch = fbmTile(u + 0.3, v + 0.7, 3, 3)
        return [68 + n * 48, 108 + patch * 68, 52 + n * 30, 255]
      },
      true
    )
  }
  if (name === 'rust') {
    return makeDataTexture(
      'surf_rust',
      256,
      (_x, _y, u, v) => {
        const n = fbmTile(u, v, 5, 4)
        return [120 + n * 75, 68 + n * 38, 42 + n * 24, 255]
      },
      true
    )
  }
  // 'asphalt' — multi-channel procedural aggregate + micro-grain
  return makeDataTexture(
    'surf_asphalt',
    256,
    (_x, _y, u, v) => {
      const f1 = fbmTile(u, v, 8, 4)
      const f2 = fbmTile(u + 0.17, v + 0.43, 16, 3)
      const speck = hash2(Math.floor(u * 256), Math.floor(v * 256))
      return [
        Math.round(f1 * 255),
        Math.round((f2 * 0.65 + speck * 0.35) * 255),
        Math.round(speck * 255),
        255
      ]
    },
    false
  )
}

export function scuffMap() {
  return makeDataTexture(
    'scuff_map',
    256,
    (_x, _y, u, v) => {
      const streak = fbmTile(u * 0.4, v * 2.2, 6, 4)
      const wear = fbmTile(u, v, 10, 3)
      const val = Math.max(0.25, Math.min(1, 0.55 + (streak - 0.5) * 0.7 + (wear - 0.5) * 0.35))
      const byte = Math.round(val * 255)
      return [byte, byte, byte, 255]
    },
    false
  )
}

export function loadAgeMaps(): AgeMaps {
  const erosion = makeDataTexture(
    'age_erosion',
    256,
    (_x, _y, u, v) => {
      const r = fbmTile(u, v, 5, 4)
      const g = fbmTile(u + 0.31, v + 0.19, 10, 4)
      const b = fbmTile(u + 0.67, v + 0.53, 18, 3)
      return [r * 255, g * 255, b * 255, 255]
    },
    false
  )

  const bank = makeDataTexture(
    'age_bank',
    256,
    (_x, _y, u, v) => {
      const n1 = fbmTile(u, v, 4, 4)
      const n2 = fbmTile(u + 0.5, v + 0.25, 8, 3)
      const n3 = fbmTile(u + 0.13, v + 0.71, 16, 3)
      return [n1 * 255, n2 * 255, n3 * 255, 255]
    },
    false
  )

  const waves = makeDataTexture(
    'age_waves',
    256,
    (x, y, u, v) => {
      // Smooth derivative of multi-frequency wave height for crisp ripple normals
      const eps = 1 / 256
      const h = (uu: number, vv: number) =>
        fbmTile(uu, vv, 6, 3) * 0.55 +
        Math.sin((uu * 4 + vv * 2) * Math.PI * 2) * 0.08 +
        Math.cos((uu * 3 - vv * 5) * Math.PI * 2) * 0.06
      const dhx = (h(u + eps, v) - h(u - eps, v)) * 22
      const dhy = (h(u, v + eps) - h(u, v - eps)) * 22
      const nx = Math.max(0, Math.min(255, (0.5 + dhx * 0.5) * 255))
      const ny = Math.max(0, Math.min(255, (0.5 + dhy * 0.5) * 255))
      const heightByte = Math.round(h((x + 0.5) / 256, (y + 0.5) / 256) * 255)
      return [nx, ny, heightByte, 255]
    },
    false
  )

  return { erosion, bank, waves }
}

export function createSkyPanorama(summer: boolean) {
  const key = summer ? 'sky_summer' : 'sky_sunset'
  if (cache.has(key)) return cache.get(key) as T.CanvasTexture
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 0, h)
  if (summer) {
    grad.addColorStop(0.0, '#0c3b8e')
    grad.addColorStop(0.28, '#1e69c4')
    grad.addColorStop(0.49, '#73bae8')
    grad.addColorStop(0.55, '#a8daf4')
    grad.addColorStop(1.0, '#1e4234')
  } else {
    grad.addColorStop(0.0, '#152d5c')
    grad.addColorStop(0.24, '#36588c')
    grad.addColorStop(0.41, '#8b686a')
    grad.addColorStop(0.48, '#e38342')
    grad.addColorStop(0.52, '#ffbe6b')
    grad.addColorStop(0.62, '#44322a')
    grad.addColorStop(1.0, '#181412')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Soft Saigon river-delta clouds along upper hemisphere
  const rnd = random(summer ? 8102 : 2026)
  for (let i = 0; i < 65; i++) {
    const cx = rnd() * w
    const cy = (0.14 + rnd() * 0.34) * h
    const rx = 38 + rnd() * 110
    const ry = 8 + rnd() * 22
    const cloud = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx)
    if (summer) {
      cloud.addColorStop(0, 'rgba(255,255,255,0.68)')
      cloud.addColorStop(0.5, 'rgba(225,244,255,0.28)')
      cloud.addColorStop(1, 'rgba(255,255,255,0)')
    } else {
      const warm = cy > h * 0.36
      cloud.addColorStop(0, warm ? 'rgba(255,196,120,0.48)' : 'rgba(235,172,135,0.25)')
      cloud.addColorStop(0.6, 'rgba(180,108,82,0.12)')
      cloud.addColorStop(1, 'rgba(255,160,100,0)')
    }
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, ry / rx)
    ctx.fillStyle = cloud
    ctx.beginPath()
    ctx.arc(0, 0, rx, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}
