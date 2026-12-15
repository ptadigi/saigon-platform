import * as T from 'three'
import { cells, origin, pitch, sunDir, summerSun } from './daylight'

// Fast analytic 3D directional irradiance volume (34x14x96 voxels x 6 cube faces)
// matching Ga Tan Cang's twin-island canopy geometry, 1F concourse, Ground G plazas, and 2126 canal bounce.
export function buildProbes(summer: boolean) {
  const nx = cells.x
  const ny = cells.y
  const nz = cells.z
  const total = nx * 6 * ny * nz * 4
  const data = new Uint16Array(total)

  const dirs: [number, number, number][] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1]
  ]

  const sun = summer ? summerSun : sunDir
  const toHalf = T.DataUtils.toHalfFloat

  const skyZenith: [number, number, number] = summer ? [0.42, 0.68, 0.96] : [0.28, 0.37, 0.56]
  const skyHorizon: [number, number, number] = summer ? [0.62, 0.78, 0.88] : [0.88, 0.50, 0.25]
  const groundBounce: [number, number, number] = summer ? [0.16, 0.28, 0.17] : [0.29, 0.22, 0.16]
  const canalBounce: [number, number, number] = [0.14, 0.36, 0.26]

  for (let z = 0; z < nz; z++) {
    const wz = origin.z + (z + 0.5) * pitch
    const nearBay = Math.abs(wz) < 69
    const signPool = Math.exp(-Math.pow((Math.abs(wz) % 16) - 8, 2) / 14)

    for (let y = 0; y < ny; y++) {
      const wy = origin.y + (y + 0.5) * pitch

      for (let x = 0; x < nx; x++) {
        const wx = origin.x + (x + 0.5) * pitch
        const underMainCanopy = nearBay && wx > -31.4 && wx < 14.6 && wy > -0.4 && wy < 9.5
        const onMainPlat = Math.abs(wx) < 4.35
        const onOppPlat = Math.abs(wx + 16.8) < 4.35
        const underConcourse = Math.abs(wz) < 57 && wx > -24.6 && wx < 8.0 && wy > -5.6 && wy < -1.5
        const underViaductG = nearBay && wx > -24.6 && wx < 8.0 && wy <= -5.6
        const underRoof = underMainCanopy && (onMainPlat || onOppPlat)
        // Torn canopy gaps in 2126 let shafts of tropical skylight straight down
        const canopyGap =
          summer &&
          ((wz > -38 && wz < -24) || (wz > -4 && wz < 12) || (wz > 26 && wz < 40))
            ? 0.68
            : 0
        const roofOcc = underConcourse
          ? summer
            ? 0.72
            : 0.82
          : underMainCanopy
            ? summer
              ? (onMainPlat || onOppPlat ? 0.55 : 0.38) - canopyGap * 0.45
              : onMainPlat || onOppPlat
                ? 0.76
                : 0.58
            : underViaductG
              ? 0.65
              : 0.15

        // Warm interior station light bleed under the 2026 canopy across both platforms
        const platDist = Math.min(Math.abs(wx), Math.abs(wx + 16.8))
        const lampBleed =
          !summer && underRoof && wy > -0.2 && wy < 6.5
            ? (0.14 + 0.08 * signPool) * Math.max(0.3, 1 - platDist * 0.07)
            : 0
        // Warm indoor bounce & open-side sky fill inside 1F concourse (!summer)
        const concourseWarm = !summer && underConcourse ? 0.16 + 0.06 * signPool : 0
        const concourseSkyEdge =
          !summer && underConcourse
            ? 0.4 + 0.6 * Math.max(Math.abs(wx + 8.3) / 16.3, Math.abs(wz) / 57)
            : 0

        for (let f = 0; f < 6; f++) {
          const [dx, dy, dz] = dirs[f]
          const sunDot = Math.max(0, dx * sun.x + dy * sun.y + dz * sun.z)
          const upFactor = Math.max(0, dy)
          const downFactor = Math.max(0, -dy)
          const westFactor = Math.max(0, -dx * 0.7 - dz * 0.7)

          let r = 0
          let g = 0
          let b = 0

          // Sky irradiance attenuated by canopy / viaduct occlusion
          const skyVis = Math.max(0.18, 1 - roofOcc * (0.3 + 0.7 * upFactor))
          const horMix = 1 - Math.abs(dy)
          r += (skyZenith[0] * upFactor + skyHorizon[0] * horMix * 0.55) * skyVis
          g += (skyZenith[1] * upFactor + skyHorizon[1] * horMix * 0.55) * skyVis
          b += (skyZenith[2] * upFactor + skyHorizon[2] * horMix * 0.55) * skyVis

          // Direct sun bounce off surrounding granite/concrete/river
          const bounceVis = summer ? 0.52 + canopyGap * 0.35 : 0.42 + westFactor * 0.32
          const bounceBase = summer && !onMainPlat && !onOppPlat && wy > -1.5 ? canalBounce : groundBounce
          r += bounceBase[0] * (0.45 + 0.55 * downFactor + 0.4 * sunDot) * bounceVis
          g += bounceBase[1] * (0.45 + 0.55 * downFactor + 0.4 * sunDot) * bounceVis
          b += bounceBase[2] * (0.45 + 0.55 * downFactor + 0.4 * sunDot) * bounceVis

          // Sunset western horizon glow penetrating under elevated canopy
          if (!summer) {
            const westGlow = westFactor * (0.35 + 0.25 * (1 - roofOcc))
            r += 0.34 * westGlow
            g += 0.17 * westGlow
            b += 0.07 * westGlow
          }

          // Warm platform LED bounce in 2026
          if (lampBleed > 0) {
            r += lampBleed * (0.95 + 0.25 * downFactor)
            g += lampBleed * (0.88 + 0.22 * downFactor)
            b += lampBleed * (0.76 + 0.18 * downFactor)
          }

          // 1F concourse warm indoor bounce & side sky fill (!summer)
          if (concourseWarm > 0) {
            r += concourseWarm * (0.96 + 0.28 * downFactor + 0.14 * upFactor)
            g += concourseWarm * (0.84 + 0.22 * downFactor + 0.11 * upFactor)
            b += concourseWarm * (0.66 + 0.16 * downFactor + 0.09 * upFactor)
            const sideFill = concourseSkyEdge * (0.14 * horMix + 0.07 * upFactor + 0.04)
            r += (skyZenith[0] * 0.72 + skyHorizon[0] * 0.28) * sideFill
            g += (skyZenith[1] * 0.82 + skyHorizon[1] * 0.24) * sideFill
            b += (skyZenith[2] * 0.96 + skyHorizon[2] * 0.16) * sideFill
          }

          // Clamp to comfortable linear HDR irradiance range
          const idx = ((z * ny + y) * (nx * 6) + f * nx + x) * 4
          data[idx] = toHalf(Math.min(2.2, r * 0.45))
          data[idx + 1] = toHalf(Math.min(2.2, g * 0.45))
          data[idx + 2] = toHalf(Math.min(2.2, b * 0.45))
          data[idx + 3] = toHalf(1.0)
        }
      }
    }
  }

  const light = new T.Data3DTexture(data, nx * 6, ny, nz)
  light.format = T.RGBAFormat
  light.type = T.HalfFloatType
  light.minFilter = T.LinearFilter
  light.magFilter = T.LinearFilter
  light.needsUpdate = true
  return light
}
