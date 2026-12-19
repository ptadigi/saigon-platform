import * as T from 'three'
import { random } from './parts'
import { createBankTexture } from './waterline'

export type AgeMaps = {
  erosion: T.DataTexture
  bank: T.DataTexture
  waves: T.DataTexture
}

const cache = new Map<string, T.Texture>()
const loadedImages = new Map<string, T.Texture>()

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

async function loadWebP(
  loader: T.TextureLoader,
  key: string,
  url: string,
  srgb: boolean,
  tileRepeat = true
) {
  const tex = await loader.loadAsync(url)
  tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  tex.wrapS = tileRepeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  tex.wrapT = tileRepeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  tex.needsUpdate = true
  loadedImages.set(key, tex)
  return tex
}

export async function preloadTextures() {
  const loader = new T.TextureLoader()
  // Every load is tolerant: one missing/broken file must not reject the
  // whole preload and stall boot. Consumers already fall back when a
  // texture is absent — surfaceMap() procedural, normalMap() null,
  // skyTexture() procedural panorama, posterTexture() concrete,
  // pbrMaps()/photoTexture() null (material keeps its base look).
  const tolerant = (p: Promise<T.Texture>) => p.catch(() => null)
  await Promise.all([
    tolerant(loadWebP(loader, 'granite_diff', 'textures/granite_diff.webp', true, true)),
    tolerant(loadWebP(loader, 'granite_norm', 'textures/granite_norm.webp', false, true)),
    tolerant(loadWebP(loader, 'concrete_diff', 'textures/concrete_diff.webp', true, true)),
    tolerant(loadWebP(loader, 'concrete_norm', 'textures/concrete_norm.webp', false, true)),
    tolerant(loadWebP(loader, 'asphalt_diff', 'textures/asphalt_diff.webp', true, true)),
    tolerant(loadWebP(loader, 'asphalt_norm', 'textures/asphalt_norm.webp', false, true)),
    tolerant(loadWebP(loader, 'moss_diff', 'textures/moss_diff.webp', true, true)),
    tolerant(loadWebP(loader, 'rust_diff', 'textures/rust_diff.webp', true, true)),
    tolerant(
      loadWebP(loader, 'sky_sunset', 'textures/saigon_sunset_sky.webp', true, false).then(t => {
        t.wrapS = T.RepeatWrapping
        t.wrapT = T.ClampToEdgeWrapping
        return t
      })
    ),
    tolerant(
      loadWebP(loader, 'sky_summer', 'textures/saigon_monsoon_sky.webp', true, false).then(t => {
        t.wrapS = T.RepeatWrapping
        t.wrapT = T.ClampToEdgeWrapping
        return t
      })
    ),
    tolerant(loadWebP(loader, 'poster_metro', 'station/poster_metro.webp', true, false)),
    tolerant(loadWebP(loader, 'poster_caphe', 'station/poster_caphe.webp', true, false)),
    // Real-photo textures extracted from docs/refs-tancang (see docs/PHOTO_TEXTURES.md).
    ...Object.entries(PHOTO_SOURCES).map(([name, file]) =>
      tolerant(
        loadWebP(loader, `photo_${name}`, `textures/photo/${file}`, true, PHOTO_TILE.has(name as PhotoName))
      )
    ),
    ...Object.entries(PBR_SOURCES).flatMap(([name, id]) => [
      tolerant(loadWebP(loader, `pbr_${name}_diff`, `textures/pbr/${id}_diff.webp`, true, true)),
      tolerant(loadWebP(loader, `pbr_${name}_nor`, `textures/pbr/${id}_nor_gl.webp`, false, true)),
      tolerant(loadWebP(loader, `pbr_${name}_rough`, `textures/pbr/${id}_rough.webp`, false, true))
    ])
  ])
}

/**
 * CC0 photogrammetry PBR sets from Poly Haven (polyhaven.com, CC0 1.0), 1K WebP.
 * meanLinear = average linear albedo, used to normalise albedo into a tint-preserving detail layer.
 */
const PBR_SOURCES = {
  concrete: 'concrete_wall_008',
  granite: 'granite_tile_04',
  corrugated: 'corrugated_iron',
  asphalt: 'asphalt_02',
  metal: 'metal_plate',
  porcelain: 'concrete_floor_01',
  brick: 'brick_pavement_02'
} as const


/**
 * Real-photo albedo textures extracted from the 49 reference photos in
 * docs/refs-tancang/ (perspective-corrected, white-balanced, seamless where
 * tiled). Provenance per texture: docs/PHOTO_TEXTURES.md.
 * Discrete panels (signs, PSD/AFC faces) are used as material `map` via
 * photoTexture(); tiling surfaces go through userData.photo world projection
 * in materials.ts. Missing files are tolerated (fallback material stays).
 */
const PHOTO_SOURCES = {
  facade_band: 'facade_band.webp',
  facade_glass: 'facade_glass.webp',
  entrance_sign: 'entrance_sign.webp',
  membrane: 'membrane.webp',
  skybridge_roof: 'skybridge_roof.webp',
  psd_panel: 'psd_panel.webp',
  psd_door: 'psd_door.webp',
  afc_front: 'afc_front.webp',
  afc_side: 'afc_side.webp',
  info_counter: 'info_counter.webp',
  gate_sign: 'gate_sign.webp',
  floor_platform: 'floor_platform.webp',
  floor_concourse: 'floor_concourse.webp',
  floor_plaza: 'floor_plaza.webp',
  column_clad: 'column_clad.webp',
  tactile: 'tactile.webp'
} as const

export type PhotoName = keyof typeof PHOTO_SOURCES

const PHOTO_TILE = new Set<PhotoName>([
  'facade_band',
  'facade_glass',
  'membrane',
  'skybridge_roof',
  'psd_panel',
  'afc_side',
  'floor_platform',
  'floor_concourse',
  'floor_plaza',
  'column_clad',
  'tactile'
])

export function photoTexture(name: PhotoName): T.Texture | null {
  return loadedImages.get(`photo_${name}`) ?? null
}

export type PbrName = keyof typeof PBR_SOURCES

export const PBR_MEAN: Record<PbrName, [number, number, number]> = {
  concrete: [0.271, 0.241, 0.163],
  granite: [0.166, 0.129, 0.091],
  corrugated: [0.409, 0.457, 0.434],
  asphalt: [0.102, 0.101, 0.088],
  metal: [0.044, 0.028, 0.008],
  porcelain: [0.185, 0.149, 0.099],
  brick: [0.077, 0.063, 0.05]
}

export const PBR_MEAN_ROUGH: Record<PbrName, number> = {
  concrete: 0.737,
  granite: 0.77,
  corrugated: 0.702,
  asphalt: 0.77,
  metal: 0.589,
  porcelain: 0.525,
  brick: 0.88
}

export function pbrMaps(name: PbrName) {
  const diff = loadedImages.get(`pbr_${name}_diff`)
  const nor = loadedImages.get(`pbr_${name}_nor`)
  const rough = loadedImages.get(`pbr_${name}_rough`)
  if (!diff || !nor || !rough) return null
  return { diff, nor, rough }
}

export function posterTexture(name: 'metro' | 'caphe'): T.Texture {
  const tex = loadedImages.get(name === 'metro' ? 'poster_metro' : 'poster_caphe')
  if (tex) return tex
  return surfaceMap('concrete')
}

export function normalMap(name: 'granite' | 'concrete' | 'asphalt'): T.Texture | null {
  return loadedImages.get(`${name}_norm`) ?? null
}

export function skyTexture(future: boolean): T.Texture {
  const key = future ? 'sky_summer' : 'sky_sunset'
  return loadedImages.get(key) ?? createSkyPanorama(future)
}

export function surfaceMap(
  name: 'granite' | 'concrete' | 'asphalt' | 'tensile' | 'ballast' | 'moss' | 'rust' | 'noise'
) {
  if (name === 'granite' && loadedImages.has('granite_diff')) return loadedImages.get('granite_diff')!
  if (name === 'concrete' && loadedImages.has('concrete_diff')) return loadedImages.get('concrete_diff')!
  if (name === 'asphalt' && loadedImages.has('asphalt_diff')) return loadedImages.get('asphalt_diff')!
  if (name === 'moss' && loadedImages.has('moss_diff')) return loadedImages.get('moss_diff')!
  if (name === 'rust' && loadedImages.has('rust_diff')) return loadedImages.get('rust_diff')!

  if (name === 'tensile') {
    return makeDataTexture(
      'surf_tensile',
      256,
      (x, y, u, v) => {
        const weave = ((x % 4 === 0 ? 1 : 0) + (y % 4 === 0 ? 1 : 0)) * 5
        const soft = fbmTile(u, v, 6, 3) * 14
        const seam = x < 4 || x > 251 || y < 4 || y > 251 ? 16 : 0
        const val = 238 - weave - seam + soft - 7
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
        const val = 92 + pebble * 68 + (grit - 0.5) * 32
        return [val * 1.02, val * 0.98, val * 0.93, 255]
      },
      true
    )
  }
  if (name === 'granite' || name === 'concrete') {
    return makeDataTexture(
      'surf_fallback_' + name,
      256,
      (_x, _y, u, v) => {
        const val = 192 + (fbmTile(u, v, 8, 4) - 0.5) * 32
        return [val, val, val, 255]
      },
      true
    )
  }
  if (name === 'moss') {
    return makeDataTexture(
      'surf_moss_fb',
      256,
      (_x, _y, u, v) => {
        const n = fbmTile(u, v, 6, 4)
        return [58 + n * 44, 102 + n * 64, 46 + n * 28, 255]
      },
      true
    )
  }
  if (name === 'rust') {
    return makeDataTexture(
      'surf_rust_fb',
      256,
      (_x, _y, u, v) => {
        const n = fbmTile(u, v, 6, 4)
        return [122 + n * 68, 66 + n * 34, 40 + n * 20, 255]
      },
      true
    )
  }
  // 'noise' / 'asphalt' scalar data channels for fine weathering grain
  return makeDataTexture(
    'surf_scalar_noise',
    512,
    (_x, _y, u, v) => {
      const f1 = fbmTile(u, v, 8, 4)
      const f2 = fbmTile(u + 0.17, v + 0.43, 18, 4)
      const speck = hash2(Math.floor(u * 512), Math.floor(v * 512))
      return [
        Math.round(f1 * 255),
        Math.round((f2 * 0.72 + speck * 0.28) * 255),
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
      const val = Math.max(0.32, Math.min(1, 0.58 + (streak - 0.5) * 0.6 + (wear - 0.5) * 0.3))
      const byte = Math.round(val * 255)
      return [byte, byte, byte, 255]
    },
    false
  )
}

export function loadAgeMaps(): AgeMaps {
  const erosion = makeDataTexture(
    'age_erosion_512',
    512,
    (_x, _y, u, v) => {
      const r = fbmTile(u, v, 6, 5)
      const g = fbmTile(u + 0.31, v + 0.19, 14, 4)
      const b = fbmTile(u + 0.67, v + 0.53, 24, 4)
      return [r * 255, g * 255, b * 255, 255]
    },
    false
  )

  const bank = createBankTexture()

  const waves = makeDataTexture(
    'age_waves_512',
    512,
    (x, y, u, v) => {
      const eps = 1 / 512
      const h = (uu: number, vv: number) =>
        fbmTile(uu, vv, 8, 4) * 0.56 +
        Math.sin((uu * 4 + vv * 2) * Math.PI * 2) * 0.08 +
        Math.cos((uu * 3 - vv * 5) * Math.PI * 2) * 0.06
      const dhx = (h(u + eps, v) - h(u - eps, v)) * 28
      const dhy = (h(u, v + eps) - h(u, v - eps)) * 28
      const nx = Math.max(0, Math.min(255, (0.5 + dhx * 0.5) * 255))
      const ny = Math.max(0, Math.min(255, (0.5 + dhy * 0.5) * 255))
      const heightByte = Math.round(h((x + 0.5) / 512, (y + 0.5) / 512) * 255)
      return [nx, ny, heightByte, 255]
    },
    false
  )

  return { erosion, bank, waves }
}

export function createSkyPanorama(summer: boolean) {
  const key = summer ? 'sky_summer' : 'sky_sunset'
  if (loadedImages.has(key)) return loadedImages.get(key)!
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
    grad.addColorStop(0.35, '#2b7cd4')
    grad.addColorStop(0.5, '#8ecceb')
    grad.addColorStop(1.0, '#1e4234')
  } else {
    grad.addColorStop(0.0, '#1a2d5e')
    grad.addColorStop(0.32, '#4a5588')
    grad.addColorStop(0.47, '#e38342')
    grad.addColorStop(0.51, '#ffbe6b')
    grad.addColorStop(1.0, '#181412')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const rnd = random(summer ? 8102 : 2026)
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = summer ? 'rgba(255,255,255,0.22)' : 'rgba(255,190,120,0.2)'
    ctx.beginPath()
    ctx.ellipse(rnd() * w, (0.15 + rnd() * 0.3) * h, 60 + rnd() * 80, 12 + rnd() * 14, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  cache.set(key, tex)
  return tex
}
