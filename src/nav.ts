export type NavHole = {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export type NavZone = {
  id: string
  labelVi: string
  labelEn: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  y0: number
  y1: number
  slopeAxis?: 'x' | 'z'
  holes?: NavHole[]
}

export type LevelObstacle = {
  x: number
  z: number
  w: number
  d: number
  minY: number
  maxY: number
}

export const navZones: NavZone[] = []
export const levelObstacles: LevelObstacle[] = []

export type TeleportSpotId = 'platform' | 'concourse' | 'skybridge' | 'street'

export const TELEPORT_SPOTS: Record<
  TeleportSpotId,
  { id: TeleportSpotId; labelVi: string; labelEn: string; x: number; y: number; z: number; yaw: number; pitch: number }
> = {
  platform: {
    id: 'platform',
    labelVi: 'Ke ga 2F',
    labelEn: '2F Platform',
    x: 2.15,
    y: 0,
    z: 27.5,
    yaw: 0.42,
    pitch: 0.03
  },
  concourse: {
    id: 'concourse',
    labelVi: 'Sảnh vé 1F',
    labelEn: '1F Concourse',
    x: -6.2,
    y: -5.4,
    z: -22.5,
    yaw: 0.15,
    pitch: -0.02
  },
  skybridge: {
    id: 'skybridge',
    labelVi: 'Cầu bộ hành',
    labelEn: 'Skybridge',
    x: 21.0,
    y: -5.4,
    z: -14.2,
    yaw: -0.55,
    pitch: -0.08
  },
  street: {
    id: 'street',
    labelVi: 'Đường phố G',
    labelEn: 'Ground G',
    x: 32.8,
    y: -11.2,
    z: -4.0,
    yaw: 0.32,
    pitch: 0.04
  }
}

export function clearNavigation() {
  navZones.length = 0
  levelObstacles.length = 0
}

export function addNavZone(zone: NavZone) {
  navZones.push(zone)
}

export function blockAt(x: number, z: number, width: number, depth: number, minY: number, maxY: number) {
  levelObstacles.push({ x, z, w: width / 2, d: depth / 2, minY, maxY })
}

export function sampleZoneY(zone: NavZone, px: number, pz: number): number {
  if (zone.slopeAxis === 'z') {
    const span = zone.maxZ - zone.minZ
    const t = span > 0.001 ? Math.max(0, Math.min(1, (pz - zone.minZ) / span)) : 0
    return zone.y0 + (zone.y1 - zone.y0) * t
  }
  if (zone.slopeAxis === 'x') {
    const span = zone.maxX - zone.minX
    const t = span > 0.001 ? Math.max(0, Math.min(1, (px - zone.minX) / span)) : 0
    return zone.y0 + (zone.y1 - zone.y0) * t
  }
  return zone.y0
}

function insideZone(zone: NavZone, px: number, pz: number, margin = 0): boolean {
  if (px < zone.minX + margin || px > zone.maxX - margin || pz < zone.minZ + margin || pz > zone.maxZ - margin) {
    return false
  }
  if (zone.holes) {
    for (const h of zone.holes) {
      if (px > h.minX - margin && px < h.maxX + margin && pz > h.minZ - margin && pz < h.maxZ + margin) {
        return false
      }
    }
  }
  return true
}

function pickBestZone(px: number, pz: number, refY: number, isFuture: boolean): { zone: NavZone; y: number } | null {
  let best: { zone: NavZone; y: number; dy: number } | null = null
  for (const z of navZones) {
    if (isFuture && Math.min(z.y0, z.y1) < -6.2) continue
    if (!insideZone(z, px, pz, 0)) continue
    const y = sampleZoneY(z, px, pz)
    const dy = Math.abs(y - refY)
    if (dy <= 1.15 && (!best || dy < best.dy)) {
      best = { zone: z, y, dy }
    }
  }
  return best ? { zone: best.zone, y: best.y } : null
}

function clampToZone(zone: NavZone, px: number, pz: number, radius: number): [number, number] {
  let x = Math.max(zone.minX + radius * 0.5, Math.min(zone.maxX - radius * 0.5, px))
  let z = Math.max(zone.minZ + radius * 0.5, Math.min(zone.maxZ - radius * 0.5, pz))
  if (zone.holes) {
    for (const h of zone.holes) {
      if (x > h.minX - radius * 0.5 && x < h.maxX + radius * 0.5 && z > h.minZ - radius * 0.5 && z < h.maxZ + radius * 0.5) {
        const dxL = Math.abs(x - (h.minX - radius * 0.5))
        const dxR = Math.abs(h.maxX + radius * 0.5 - x)
        const dzB = Math.abs(z - (h.minZ - radius * 0.5))
        const dzT = Math.abs(h.maxZ + radius * 0.5 - z)
        const m = Math.min(dxL, dxR, dzB, dzT)
        if (m === dxL) x = h.minX - radius * 0.5
        else if (m === dxR) x = h.maxX + radius * 0.5
        else if (m === dzB) z = h.minZ - radius * 0.5
        else z = h.maxZ + radius * 0.5
      }
    }
  }
  return [x, z]
}

export function resolveWalkStep(
  prevX: number,
  prevZ: number,
  prevY: number,
  nextX: number,
  nextZ: number,
  radius: number,
  isFuture: boolean
): { x: number; y: number; z: number } {
  let x = nextX
  let z = nextZ
  let match = pickBestZone(x, z, prevY, isFuture)

  if (!match) {
    const tryX = pickBestZone(x, prevZ, prevY, isFuture)
    const tryZ = pickBestZone(prevX, z, prevY, isFuture)
    if (tryX) {
      z = prevZ
      match = tryX
    } else if (tryZ) {
      x = prevX
      match = tryZ
    } else {
      const anchor = pickBestZone(prevX, prevZ, prevY, isFuture)
      if (anchor) {
        const [cx, cz] = clampToZone(anchor.zone, x, z, radius)
        x = cx
        z = cz
        match = pickBestZone(x, z, prevY, isFuture) ?? { zone: anchor.zone, y: sampleZoneY(anchor.zone, x, z) }
      } else {
        x = prevX
        z = prevZ
      }
    }
  }

  let floorY = match ? match.y : prevY
  for (const b of levelObstacles) {
    if (floorY + 1.5 < b.minY || floorY + 0.15 > b.maxY) continue
    const dx = x - b.x
    const dz = z - b.z
    const px = b.w + radius - Math.abs(dx)
    const pz = b.d + radius - Math.abs(dz)
    if (px > 0 && pz > 0) {
      if (px < pz) x += dx >= 0 ? px : -px
      else z += dz >= 0 ? pz : -pz
    }
  }

  const afterObs = pickBestZone(x, z, floorY, isFuture)
  if (afterObs) floorY = afterObs.y
  else if (match) {
    const [cx, cz] = clampToZone(match.zone, x, z, radius)
    x = cx
    z = cz
    floorY = sampleZoneY(match.zone, x, z)
  }

  return { x, y: floorY, z }
}

export function currentZoneLabel(px: number, pz: number, py: number, isFuture: boolean, lang: 'vi' | 'en'): string {
  const best = pickBestZone(px, pz, py, isFuture)
  if (!best) return lang === 'en' ? 'Ga Tan Cang' : 'Ga Tân Cảng'
  return lang === 'en' ? best.zone.labelEn : best.zone.labelVi
}
