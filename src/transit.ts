import { MathUtils, Vector4 } from 'three'
import { renderGroup, uniform } from 'three/tsl'
import { nose, trainSpeed } from './daylight'

export const reveal = 3.2
export const collapse = 10.6
export const duration = 12.2

function smoothstep(x: number, a: number, b: number) {
  const t = MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export const transit = {
  running: false,
  triggered: false,
  railSeconds: 0,
  seconds: -1,
  impactZ: 0,
  future: false,
  manual: false,
  age: uniform(0),
  travel() {
    this.future = !this.future
    this.triggered = true
    this.manual = true
  },
  field: uniform(new Vector4(-1, 0, 0, 0)).setGroup(renderGroup),
  velocity: uniform(trainSpeed),
  restart() {
    this.future = false
    this.manual = false
    this.age.value = 0
    this.railSeconds = 0
    this.triggered = false
    this.seconds = -1
    this.running = true
  },
  advance(dt: number, z: number) {
    if (!this.triggered && this.running && nose.value >= z + 6 && this.railSeconds > 0 && !this.manual) {
      // Manual T press is primary; natural passing train stays running in 2026 unless T is pressed
      this.impactZ = z
    } else if (this.seconds >= 0) {
      if (!this.manual && this.seconds < collapse - 0.1 && this.seconds + dt >= collapse - 0.1) {
        this.future = true
      }
      this.seconds += dt
      if (this.seconds > duration) this.seconds = -1
    }
    this.age.value = MathUtils.clamp(this.age.value + (this.future ? 1 : -1) * dt / 2.4, 0, 1)
    if (this.age.value === 1) this.seconds = -1
    const t = this.seconds
    const rate = t >= 0 ? 1 - smoothstep(t, 0.05, 1.12) + smoothstep(t, collapse, collapse + 0.66) : 1
    if (this.running) this.railSeconds += dt * rate
    // Only the era-transit sequence drives this uniform; otherwise
    // train.ts owns it with the real train speed (dust/audio logic).
    if (t >= 0) this.velocity.value = this.running ? trainSpeed * rate : 0
    else if (!this.running) this.velocity.value = 0
    const night = t >= 0 ? smoothstep(t, 0.47, 1.3) * (1 - smoothstep(t, collapse - 0.08, collapse + 0.74)) : 0
    const size = t >= 0 ? smoothstep(t, reveal, reveal + 0.9) * (1 - smoothstep(t, 10.94, collapse)) : 0
    const ring = Math.max(0, t - reveal - 0.89)
    this.field.value.set(t, night, size * (1 + 0.12 * Math.sin(ring * 4.6) * Math.exp(-ring * 1.57)), this.impactZ)
  }
}

export function tremor(t: number, hit: number) {
  const u = t - hit
  return u >= 0 ? Math.exp(-4.1 * u) * Math.sin(22 * u) : 0
}
