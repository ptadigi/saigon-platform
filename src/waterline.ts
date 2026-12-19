import * as T from 'three'
import { clamp, float, texture, uniform, vec2 } from 'three/tsl'

export const trackLevel = -0.24
export const puddleLevel = 0.012
export const waterExtinction = new T.Vector3(0.44, 0.14, 0.21)
export const waterSSR = { value: true }

export const rippleCount = 8
export const rippleSeeds = Array.from({ length: rippleCount }, () => new T.Vector4(0, 0, -100, 0))
export const rippleUniforms = rippleSeeds.map(v => uniform(v))

let nextRipple = 0

const BANK_MIN_X = -24.0
const BANK_SPAN_X = 32.0 // x in [-24, +8] covering Platform B (-16.8) and Platform A (0)
const BANK_MIN_Z = -70.0
const BANK_SPAN_Z = 140.0 // z in [-70, +70] covering 136m platforms

function fract(x: number) {
  return x - Math.floor(x)
}

function hash2(x: number, z: number) {
  return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453123)
}

function noise2(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

function fbm2(x: number, z: number) {
  return (
    noise2(x, z) * 0.56 +
    noise2(x * 2.13 + 4.7, z * 2.07 - 1.9) * 0.28 +
    noise2(x * 4.41 - 3.2, z * 4.19 + 5.1) * 0.16
  )
}

function rawPuddleSDF(x: number, z: number) {
  if (Math.abs(z) > 67.1) return -0.85

  const onPlatA = Math.abs(x) <= 4.12
  const onPlatB = Math.abs(x + 16.8) <= 4.12
  if (!onPlatA && !onPlatB) return -0.85

  const lx = onPlatA ? x : x + 16.8

  // Exclude 2F <-> 1F stairwells, escalators & elevator shafts on both platforms
  if (Math.abs(lx) < 1.95 && z > -20.6 && z < -8.4) return -0.85
  if (onPlatA && Math.abs(lx) < 1.95 && z > 8.4 && z < 20.6) return -0.85
  if (onPlatB && Math.abs(lx) < 1.05 && z > 8.4 && z < 20.6) return -0.85
  if (Math.abs(lx) < 1.5 && Math.abs(z) < 1.5) return -0.85

  const n = fbm2(x * 0.42 + 2.3, z * 0.18 - 1.4)
  const detail = noise2(x * 1.15 - 6.1, z * 0.65 + 3.4) * 0.18

  // Concentrated organic pools under torn 2126 canopy bays across 136m platforms
  const shift = onPlatA ? 0 : 0.7
  const poolS = Math.exp(-Math.pow((z + 52) / 7.5, 2) - Math.pow((lx - 0.7 + shift) / 2.2, 2)) * 0.36
  const poolA = Math.exp(-Math.pow((z + 32) / 9.5, 2) - Math.pow((lx - 0.6) / 2.4, 2)) * 0.43
  const poolB = Math.exp(-Math.pow((z - 1.5) / 7.5, 2) - Math.pow((lx + 0.9 - shift * 0.5) / 2.2, 2)) * 0.41
  const poolC = Math.exp(-Math.pow((z - 36.5) / 10.0, 2) - Math.pow((lx + 0.4) / 2.3, 2)) * 0.44
  const poolD = Math.exp(-Math.pow((z - 55.0) / 7.0, 2) - Math.pow((lx - 0.8) / 2.0, 2)) * 0.35
  const edgeDrain = 0.11 * Math.exp(-Math.pow(Math.abs(lx) - 2.45, 2) / 0.85)

  return Math.max(-1, Math.min(1, n * 0.55 + detail + poolS + poolA + poolB + poolC + poolD + edgeDrain - 0.72))
}

const BANK_SIZE = 512
const bankBytes = new Uint8Array(BANK_SIZE * BANK_SIZE * 4)
let bankBuilt = false
let bankTex: T.DataTexture | null = null

function ensureBank() {
  if (bankBuilt) return
  bankBuilt = true
  for (let iy = 0; iy < BANK_SIZE; iy++) {
    const z = BANK_MIN_Z + (iy / (BANK_SIZE - 1)) * BANK_SPAN_Z
    for (let ix = 0; ix < BANK_SIZE; ix++) {
      const x = BANK_MIN_X + (ix / (BANK_SIZE - 1)) * BANK_SPAN_X
      const sdf = rawPuddleSDF(x, z)
      const val = Math.max(0, Math.min(255, Math.round((sdf * 0.5 + 0.5) * 255)))
      const dryProximity = Math.max(0, Math.min(255, Math.round((1 - Math.min(1, Math.abs(sdf) * 2.5)) * 255)))
      const micro = Math.round(noise2(x * 0.9, z * 0.9) * 255)
      const p = (iy * BANK_SIZE + ix) * 4
      bankBytes[p] = val
      bankBytes[p + 1] = dryProximity
      bankBytes[p + 2] = micro
      bankBytes[p + 3] = 255
    }
  }
}

export function createBankTexture() {
  ensureBank()
  if (bankTex) return bankTex
  bankTex = new T.DataTexture(bankBytes, BANK_SIZE, BANK_SIZE, T.RGBAFormat, T.UnsignedByteType)
  bankTex.wrapS = T.ClampToEdgeWrapping
  bankTex.wrapT = T.ClampToEdgeWrapping
  bankTex.magFilter = T.LinearFilter
  bankTex.minFilter = T.LinearFilter
  bankTex.colorSpace = T.NoColorSpace
  bankTex.generateMipmaps = false
  bankTex.needsUpdate = true
  return bankTex
}

export function waterMargin(x: number, z: number) {
  ensureBank()
  const fx = Math.max(0, Math.min(1, (x - BANK_MIN_X) / BANK_SPAN_X)) * (BANK_SIZE - 1)
  const fz = Math.max(0, Math.min(1, (z - BANK_MIN_Z) / BANK_SPAN_Z)) * (BANK_SIZE - 1)
  const x0 = Math.floor(fx)
  const z0 = Math.floor(fz)
  const x1 = Math.min(BANK_SIZE - 1, x0 + 1)
  const z1 = Math.min(BANK_SIZE - 1, z0 + 1)
  const tx = fx - x0
  const tz = fz - z0
  const s = (ix: number, iz: number) => bankBytes[(iz * BANK_SIZE + ix) * 4] / 255
  const a = s(x0, z0) + (s(x1, z0) - s(x0, z0)) * tx
  const b = s(x0, z1) + (s(x1, z1) - s(x0, z1)) * tx
  return (a + (b - a) * tz) * 2 - 1
}

export function waterMarginTSL(bank: T.Texture, xz: any) {
  const buv = clamp(
    vec2(xz.x.sub(BANK_MIN_X).div(BANK_SPAN_X), xz.y.sub(BANK_MIN_Z).div(BANK_SPAN_Z)),
    vec2(0.001),
    vec2(0.999)
  )
  return texture(bank, buv).level(float(0)).r.mul(2).sub(1)
}

// GPU puddle wet fraction at a platform point, matching the shader mask
// smoothstep(-0.018, 0.028, margin) in water.ts. CPU effects (ripples,
// and callers that scale splash audio) should use this so a footstep on
// the dry fringe does not ripple/splash like standing water.
export function puddleWetFraction(x: number, z: number): number {
  const t = Math.max(0, Math.min(1, (waterMargin(x, z) + 0.018) / 0.046))
  return t * t * (3 - 2 * t)
}

export function splash(x: number, z: number, time: number, strength = 1) {
  const wet = puddleWetFraction(x, z)
  if (wet <= 0.01 || !Number.isFinite(time)) return
  const slot = rippleSeeds[nextRipple]
  slot.set(x, z, time, Math.max(0, Math.min(1, strength)) * wet)
  nextRipple = (nextRipple + 1) % rippleCount
}
