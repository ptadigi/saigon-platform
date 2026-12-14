import * as T from 'three'
import { random } from './parts'

export function dustMotes(scene: T.Scene, colorHex: number) {
  const count = 220
  const positions = new Float32Array(count * 3)
  const phases = new Float32Array(count)
  const rnd = random(colorHex)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rnd() - 0.5) * 18
    positions[i * 3 + 1] = 0.35 + rnd() * 4.4
    positions[i * 3 + 2] = (rnd() - 0.5) * 90
    phases[i] = rnd() * Math.PI * 2
  }
  const geo = new T.BufferGeometry()
  const posAttr = new T.BufferAttribute(positions, 3)
  geo.setAttribute('position', posAttr)
  const mat = new T.PointsMaterial({
    color: colorHex,
    size: 0.038,
    transparent: true,
    opacity: 0.52,
    depthWrite: false
  })
  const pts = new T.Points(geo, mat)
  pts.frustumCulled = false
  scene.add(pts)

  const base = positions.slice()
  return (t: number) => {
    for (let i = 0; i < count; i++) {
      const p = phases[i]
      positions[i * 3] = base[i * 3] + Math.sin(t * 0.45 + p) * 0.25
      positions[i * 3 + 1] = base[i * 3 + 1] + Math.cos(t * 0.32 + p) * 0.14
      positions[i * 3 + 2] = base[i * 3 + 2] + Math.sin(t * 0.28 + p * 1.3) * 0.22
    }
    posAttr.needsUpdate = true
  }
}
