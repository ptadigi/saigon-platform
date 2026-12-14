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
  if (Math.abs(x) < 1.95 && z > -20.5 && z < -7.0) return -0.85
  if (Math.abs(x) < 1.75 && z > 7.4 && z < 13.0) return -0.85
  if (Math.abs(x) > 3.92 || Math.abs(z) > 51.0) return -0.85

  const n = fbm2(x * 0.42 + 2.3, z * 0.18 - 1.4)
  const detail = noise2(x * 1.15 - 6.1, z * 0.65 + 3.4) * 0.18

  // Concentrated organic pools under torn roof bays (~28% deck coverage)
  const poolA = Math.exp(-Math.pow((z + 32) / 9.0, 2) - Math.pow((x - 0.6) / 2.4, 2)) * 0.42
  const poolB = Math.exp(-Math.pow((z - 1.0) / 7.5, 2) - Math.pow((x + 0.9) / 2.2, 2)) * 0.40
  const poolC = Math.exp(-Math.pow((z - 25.5) / 10.5, 2) - Math.pow((x + 0.4) / 2.3, 2)) * 0.44
  const poolD = Math.exp(-Math.pow((z - 39.0) / 7.0, 2) - Math.pow((x - 0.8) / 1.9, 2)) * 0.34
  const edgeDrain = 0.11 * Math.exp(-Math.pow(Math.abs(x) - 2.35, 2) / 0.85)

  return Math.max(-1, Math.min(1, n * 0.55 + detail + poolA + poolB + poolC + poolD + edgeDrain - 0.72))
}

const BANK_SIZE = 256
const bankBytes = new Uint8Array(BANK_SIZE * BANK_SIZE * 4)
let bankBuilt = false
let bankTex: T.DataTexture | null = null

function ensureBank() {
  if (bankBuilt) return
  bankBuilt = true
  for (let iy = 0; iy < BANK_SIZE; iy++) {
    const z = (iy / (BANK_SIZE - 1) - 0.5) * 112
    for (let ix = 0; ix < BANK_SIZE; ix++) {
      const x = (ix / (BANK_SIZE - 1) - 0.5) * 16
      const sdf = rawPuddleSDF(x, z)
      const val = Math.max(0, Math.min(255, Math.round((sdf * 0.5 + 0.5) * 255)))
      // Also store distance to dry/wet transition magnitude in .g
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
  const fx = Math.max(0, Math.min(1, x / 16 + 0.5)) * (BANK_SIZE - 1)
  const fz = Math.max(0, Math.min(1, z / 112 + 0.5)) * (BANK_SIZE - 1)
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
  const buv = clamp(vec2(xz.x.div(16).add(0.5), xz.y.div(112).add(0.5)), vec2(0.002), vec2(0.998))
  return texture(bank, buv).level(float(0)).r.mul(2).sub(1)
}

export function splash(x: number, z: number, time: number, strength = 1) {
  const slot = rippleSeeds[nextRipple]
  slot.set(x, z, time, strength)
  nextRipple = (nextRipple + 1) % rippleCount
}
