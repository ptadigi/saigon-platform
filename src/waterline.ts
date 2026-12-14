import * as T from 'three'
import { uniform } from 'three/tsl'

export const trackLevel = -0.26
export const puddleLevel = 0.014
export const waterExtinction = new T.Vector3(0.42, 0.14, 0.19)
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

// Smooth organic SDF for platform rainwater puddles in 2126.
// Positive means submerged under puddle; <= 0 means dry granite.
export function waterMargin(x: number, z: number) {
  // Keep central stairs (-19..-6) and elevator (7..13) dry
  if (Math.abs(x) < 2.0 && z > -20 && z < -5.5) return -1
  if (Math.abs(x) < 1.8 && z > 7.2 && z < 13.5) return -1
  if (Math.abs(x) > 3.9 || Math.abs(z) > 51) return -1

  const n1 = noise2(x * 0.34 + 3.1, z * 0.14 - 1.7)
  const n2 = noise2(x * 0.72 - 5.4, z * 0.36 + 2.9) * 0.45
  // Natural puddle basins concentrated near central and outer bays
  const basin =
    Math.exp(-((z + 32) * (z + 32)) / 95) * 0.28 +
    Math.exp(-((z - 1.5) * (z - 1.5)) / 50) * 0.25 +
    Math.exp(-((z - 27) * (z - 27)) / 120) * 0.31 +
    Math.exp(-((z + 2) * (z + 2)) / 240) * 0.12
  const edgeBias = 0.08 * Math.exp(-Math.pow(Math.abs(x) - 2.1, 2) / 1.4)
  return n1 * 0.65 + n2 + basin + edgeBias - 0.66
}

export function splash(x: number, z: number, time: number, strength = 1) {
  const slot = rippleSeeds[nextRipple]
  slot.set(x, z, time, strength)
  nextRipple = (nextRipple + 1) % rippleCount
}
