import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lightMaterials } from './materials'
import { random } from './parts'
import { circleColliders, levelObstacles, type LevelObstacle } from './nav'
import { PeopleModels, type PeopleClaim } from './peopleModels'
import { lastDeparture, nextDepartures, sceneDayTypeAt, sceneNow, type Direction } from './schedule'

export function sampleDienBienPhuY(z: number): number {
  if (z <= 45) return -11.2
  if (z < 115) return -11.2 + 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 45)) / 70))
  if (z <= 255) return -4.2
  if (z < 325) return -4.2 - 7.0 * (0.5 - 0.5 * Math.cos((Math.PI * (z - 255)) / 70))
  return -11.2
}

const PSD_FIRST_Z = -60.75
const PSD_STEP_Z = 4.5
const PSD_STOP_START_IDX = 8
const PSD_BAYS = 12
const PSD_LEAVES = PSD_BAYS * 4 // 12 bays x 2 edges x 2 leaves = 48

// ---------------------------------------------------------------------------
// People physics helpers (pure, unit-tested in scripts/test-physics-people.mjs)
// Geometry anchors: deck.ts flights z=+-8.5 (2F y=0) .. +-20.5 (1F y=-5.4),
// 26 treads; G stairs z=+-36 (1F) .. +-46 (G y=-11.2), 28 treads; escalator
// anchors in station.ts INTERACT_ANCHORS (all three belts travel toward +Z,
// interact.ts carries the visitor at 0.5 m/s horizontally).
// ---------------------------------------------------------------------------

/** Escalator belt speed, horizontal component (matches interact.ts carry). */
export const ESC_BELT_HORIZ_SPEED = 0.5
/** Speed along the escalator slope for a passenger standing on the belt. */
export const ESC_RIDE_SPEED = (ESC_BELT_HORIZ_SPEED * Math.hypot(12, 5.4)) / 12 // ~0.548
export const STAIR_SPEED = 0.85 // along slope, 2F<->1F flights
export const G_STAIR_SPEED = 0.8 // along slope, 1F<->G flights
export const TRAIN_FLOOR_Y = 0.04 // train.ts floor deck surface

/**
 * Centre X of the escalator that actually travels in the requested
 * direction, or null when that flight has no escalator running that way
 * (passenger must take the stairs). South flights carry UP (1F->2F, +Z),
 * the north Platform A flight carries DOWN (2F->1F, +Z), Platform B north
 * has stairs only. Riding the wrong way was the old behaviour for half of
 * all journeys.
 */
export function escalatorFor(dir: Direction, side: -1 | 1, goingUp: boolean): number | null {
  if (side < 0) return goingUp ? (dir === 'benThanh' ? 0.95 : -15.85) : null
  return !goingUp && dir === 'benThanh' ? -0.95 : null
}

/** Stair centre X per platform/end (deck.ts buildFlightStair calls). */
export function stairFor(dir: Direction, side: -1 | 1): number {
  if (dir === 'benThanh') return side < 0 ? -0.95 : 0.95
  return side < 0 ? -17.75 : -16.8
}

const smooth01 = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/**
 * Feet height on a stair flight at world z, phase-aligned to the treads:
 * tread i top is yTop - i*rise (+1cm lip), and the body rises smoothly
 * across each tread run instead of floating/sinking against the slope line.
 * Returns null outside the 2F<->1F and 1F<->G flight footprints.
 */
export function stairSurfaceY(z: number): number | null {
  const az = Math.abs(z)
  if (az >= 8.5 && az <= 20.5) {
    const run = 12 / 26
    const rise = 5.4 / 26
    const d = az - 8.5
    const i = Math.min(25, Math.floor(d / run))
    return -rise * (i + smooth01((d / run - i - 0.7) / 0.3)) + 0.01
  }
  if (az >= 36 && az <= 46) {
    const run = 10 / 28
    const rise = 5.8 / 28
    const d = az - 36
    const i = Math.min(27, Math.floor(d / run))
    return -5.4 - rise * (i + smooth01((d / run - i - 0.7) / 0.3)) + 0.01
  }
  return null
}

/** Feet height on an escalator flight: tread tops sit 1.5cm under the slope line. */
export function escalatorSurfaceY(z: number): number | null {
  const az = Math.abs(z)
  if (az < 8.5 || az > 20.5) return null
  return -5.4 * ((az - 8.5) / 12) - 0.015
}

/** Clear half-width of a PSD/train door opening at a doorOpen fraction. */
export function doorClearHalf(doorOpen: number): number {
  return 0.62 * Math.max(0, Math.min(1, doorOpen))
}

/** A body of `radius` fits through the door gap without clipping the leaves. */
export function doorPassable(doorOpen: number, radius = 0.32): boolean {
  return doorClearHalf(doorOpen) >= radius + 0.03
}

export interface QueueSlotPos {
  x: number
  z: number
}

/** Two-column PSD queue slots; rows step back from the PSD line. */
export function queueSlotPosition(dir: Direction, doorZ: number, slot: number): QueueSlotPos {
  const col = slot % 2
  const row = Math.floor(slot / 2)
  const queueX = dir === 'benThanh' ? -3.35 : -13.35
  const away = dir === 'benThanh' ? 1 : -1
  return { x: queueX + away * row * 0.62, z: doorZ + (col ? 0.38 : -0.38) }
}

// Crosswalk (Nguyen Huu Canh, z=-14.2): two-stage crossing via the median
// refuge island (cityStreet.ts). One stage per signal cycle keeps the pace
// at a brisk walk instead of the old 2.5 m/s average / 3.8 m/s peak dash
// across all four lanes inside one 8s red phase.
export interface CrosswalkPose {
  x: number
  y: number
  z: number
  dirX: 1 | -1
  moving: boolean
  /** Instantaneous ground speed m/s (for stride / model timeScale). */
  speed: number
  /** Distance travelled within the current stage, metres. */
  travelled: number
}

const CROSS_WEST_X = 13.1
const CROSS_MEDIAN_X = 21.5
const CROSS_EAST_X = 29.9
const CROSS_STAGE_SECONDS = 6.8 // inside the 8s vehicle-red phase, with buffer

export function crosswalkPose(
  startWest: boolean,
  slot: number,
  cycleIdx: number,
  walkPhase: number // 0..1 across the vehicle-red phase, 0 while vehicles move
): CrosswalkPose {
  // Opposite streams are never on the same segment in the same cycle
  // (stages are offset), so slots spread across the full zebra width;
  // the two groups wait in separate columns on the refuge island.
  const laneZ = () => -15.72 + slot * 0.51 + (startWest ? -0.15 : 0.15)
  const medianX = startWest ? CROSS_MEDIAN_X - 0.28 : CROSS_MEDIAN_X + 0.28
  const stops = [CROSS_WEST_X, medianX, CROSS_EAST_X, medianX]
  const stage0 = startWest ? 0 : 2
  const stage = (((stage0 + cycleIdx) % 4) + 4) % 4
  const from = stops[stage]
  const to = stops[(stage + 1) % 4]
  const dirX = (to > from ? 1 : -1) as 1 | -1
  const len = Math.abs(to - from)
  // Trapezoidal pace: ease over the first/last 15%, peak = avg / 0.85.
  const t = Math.max(0, Math.min(1, walkPhase))
  const ease = 0.15
  const prof = (u: number) =>
    u < ease ? (u * u) / (2 * ease * (1 - ease)) : u > 1 - ease ? 1 - ((1 - u) * (1 - u)) / (2 * ease * (1 - ease)) : (u - ease / 2) / (1 - ease)
  const dProf = (u: number) =>
    u < ease ? u / (ease * (1 - ease)) : u > 1 - ease ? (1 - u) / (ease * (1 - ease)) : 1 / (1 - ease)
  const moving = walkPhase > 0.001 && walkPhase < 0.999
  const travelled = len * prof(t)
  const x = from + dirX * travelled
  // Feet height: sidewalk paving +0.06, asphalt/zebra ~+0.02, refuge top +0.10
  // (all relative to groundY=-11.2), blended across the kerb ramps.
  const ground = -11.2
  let y = ground + 0.02
  if (x < 14 || x > 29.2) y = ground + 0.06
  if (Math.abs(x - CROSS_MEDIAN_X) < 0.6) y = ground + 0.1
  const kerbBlend = Math.min(smooth01((14.4 - x) / 0.8), smooth01((x - 28.8) / 0.8))
  if (x >= 13.6 && x <= 29.6) y = ground + 0.02 + 0.04 * Math.max(0, Math.min(1, kerbBlend))
  if (Math.abs(x - CROSS_MEDIAN_X) < 0.9) {
    y = Math.max(y, ground + 0.02 + 0.08 * smooth01((0.9 - Math.abs(x - CROSS_MEDIAN_X)) / 0.5))
  }
  return {
    x,
    y,
    z: laneZ(),
    dirX,
    moving,
    speed: moving ? (len * dProf(t)) / CROSS_STAGE_SECONDS : 0,
    travelled
  }
}

/**
 * Push a body circle out of static obstacle AABBs / cylinders (the same
 * colliders nav.ts resolves the visitor against). AFC flap obstacles are
 * skipped: they only open for the visitor (interact.ts), and NPCs tap
 * through on their own card — blocking them here would strand every
 * passenger at a closed flap. The flap visual is interact.ts's to open.
 */
export function pushOutOfObstacles(
  x: number,
  z: number,
  floorY: number,
  radius: number,
  obstacles: readonly LevelObstacle[] = levelObstacles
): [number, number] {
  for (const b of obstacles) {
    if (floorY + 1.5 < b.minY || floorY + 0.15 > b.maxY) continue
    // interact.ts AFC flap wings: w=0.46 d=0.30 at lane centres, z=+-24.5.
    if (b.w === 0.46 && b.d === 0.3 && Math.abs(Math.abs(b.z) - 24.5) < 0.01) continue
    const dx = x - b.x
    if (Math.abs(dx) >= b.w + radius) continue
    const dz = z - b.z
    if (Math.abs(dz) >= b.d + radius) continue
    const px = b.w + radius - Math.abs(dx)
    const pz = b.d + radius - Math.abs(dz)
    if (px < pz) x += dx >= 0 ? px : -px
    else z += dz >= 0 ? pz : -pz
  }
  for (const c of circleColliders) {
    if (floorY + 1.5 < c.minY || floorY + 0.15 > c.maxY) continue
    const dx = x - c.x
    const dz = z - c.z
    const rr = c.r + radius
    const d2 = dx * dx + dz * dz
    if (d2 >= rr * rr) continue
    const d = Math.sqrt(d2)
    if (d < 1e-4) x += rr
    else {
      x = c.x + (dx / d) * rr
      z = c.z + (dz / d) * rr
    }
  }
  return [x, z]
}

export interface PsdLine {
  psdX: number
  wallX: number
  doorOpen: number
}

/**
 * Keep a body on its own side of a PSD line (and the train wall behind it)
 * unless it is inside a door gap that is open wide enough for the body.
 * `prevX` decides which side the body belongs to, so separation/visitor
 * pushes can never shove a queued passenger through the glass onto the
 * track, and a boarder in the gap is centred instead of clipped by a leaf.
 */
export function clampPsdLine(
  x: number,
  z: number,
  prevX: number,
  radius: number,
  line: PsdLine,
  doorZs: readonly number[]
): [number, number] {
  const side = prevX >= line.psdX ? 1 : -1 // +1: platform A side of ke2, -1: track/B side
  for (const planeX of [line.psdX, line.wallX]) {
    const dist = (x - planeX) * side
    if (dist >= radius) continue // clear of the plane on the home side
    // Nearest door gap: inside it and open enough -> centre in the gap.
    let nearest = Infinity
    for (const dz of doorZs) nearest = Math.min(nearest, Math.abs(z - dz))
    const clear = doorClearHalf(line.doorOpen)
    if (clear > radius && nearest <= clear - radius + 0.18) {
      const dz = doorZs.reduce((best, c) => (Math.abs(z - c) < Math.abs(z - best) ? c : best), doorZs[0])
      const lim = clear - radius
      z = dz + Math.max(-lim, Math.min(lim, z - dz))
      continue
    }
    x = planeX + side * radius
  }
  return [x, z]
}

// ---------------------------------------------------------------------------
// NPC collision export (for the visitor-collision lane). Positions are the
// live, separation-resolved NPC feet positions, refreshed every living()
// call; entries are pooled and reused, so read them after living() runs and
// do not retain entry objects across frames expecting stable identity of
// *which* NPC an index refers to. Radius is the NPC body radius in metres.
// ---------------------------------------------------------------------------
export interface NpcCollider {
  position: T.Vector3
  radius: number
}

const NPC_COLLIDER_RADIUS = 0.32
const npcColliderPool: NpcCollider[] = Array.from({ length: 76 }, () => ({
  position: new T.Vector3(0, -500, 0),
  radius: NPC_COLLIDER_RADIUS
}))
const npcColliders: NpcCollider[] = []

export function getNpcColliders(): readonly NpcCollider[] {
  return npcColliders
}

// Visitor (camera) feet position so NPCs steer around the visitor. Pass
// null to clear. The coordinator may instead pass the position as the
// optional third argument of the living() update call each frame.
let npcVisitorPos: T.Vector3 | null = null
export function setNpcVisitorPosition(pos: { x: number; y: number; z: number } | null): void {
  if (!pos) {
    npcVisitorPos = null
    return
  }
  if (!npcVisitorPos) npcVisitorPos = new T.Vector3()
  npcVisitorPos.set(pos.x, pos.y, pos.z)
}

export interface LivingSaigonUpdate {
  (
    elapsed: number,
    doors: { doorOpenA: number; doorOpenB: number },
    visitor?: { x: number; y: number; z: number } | null
  ): void
  setVisitorPosition: typeof setNpcVisitorPosition
  getColliders: typeof getNpcColliders
}

// Converts an already-smoothed indexed (or raw) BufferGeometry into a merge-ready
// non-indexed mesh with interpolated smooth normals, zero UVs bloat, and vertex color tinting.
function makePart(
  geo: T.BufferGeometry,
  hex: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): T.BufferGeometry {
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  if (x || y || z || rx || ry || rz || sx !== 1 || sy !== 1 || sz !== 1) {
    const m = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
      new T.Vector3(sx, sy, sz)
    )
    g.applyMatrix4(m)
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
  }
  const c = new T.Color(hex)
  const count = g.attributes.position.count
  const cols = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r
    cols[i * 3 + 1] = c.g
    cols[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new T.BufferAttribute(cols, 3))
  geo.dispose()
  return g
}

function mergeParts(parts: T.BufferGeometry[]): T.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!merged) return new T.BoxGeometry(0.1, 0.1, 0.1)
  return merged
}

type RingSpec = {
  y: number
  rx: number
  rz: number
  ox?: number
  oz?: number
  zBiasBack?: number
}

// Smooth elliptical cross-section loft with welded indices before computeVertexNormals()
function loftRings(rings: RingSpec[], radialSegs = 12, capBottom = true, capTop = true): T.BufferGeometry {
  const pos: number[] = []
  const ix: number[] = []
  const rowCount = rings.length

  for (let r = 0; r < rowCount; r++) {
    const ring = rings[r]
    const ox = ring.ox ?? 0
    const oz = ring.oz ?? 0
    const zBack = ring.zBiasBack ?? 1
    for (let s = 0; s < radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2
      const cs = Math.cos(a)
      const sn = Math.sin(a)
      const scaleZ = sn < 0 ? zBack : 1
      pos.push(ox + cs * ring.rx, ring.y, oz + sn * ring.rz * scaleZ)
    }
  }

  for (let r = 0; r < rowCount - 1; r++) {
    const base0 = r * radialSegs
    const base1 = (r + 1) * radialSegs
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(base0 + s, base1 + s, base0 + n)
      ix.push(base0 + n, base1 + s, base1 + n)
    }
  }

  if (capBottom && rings[0].rx > 0.001) {
    const botIdx = pos.length / 3
    pos.push(rings[0].ox ?? 0, rings[0].y, rings[0].oz ?? 0)
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(botIdx, s, n)
    }
  }

  if (capTop && rings[rowCount - 1].rx > 0.001) {
    const topIdx = pos.length / 3
    const last = rings[rowCount - 1]
    pos.push(last.ox ?? 0, last.y, last.oz ?? 0)
    const topBase = (rowCount - 1) * radialSegs
    for (let s = 0; s < radialSegs; s++) {
      const n = (s + 1) % radialSegs
      ix.push(topIdx, topBase + n, topBase + s)
    }
  }

  const g = new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

// Extrudes a 2D side silhouette defined in [forwardZ, upY] coordinates along +/-X
function extrudeSideProfile(pts: [number, number][], width: number, bevel = 0.04, bevelSegs = 1): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  const g = new T.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: Math.min(1, bevelSegs),
    curveSegments: 2
  })
  g.translate(0, 0, -width * 0.5)
  g.rotateY(-Math.PI * 0.5)
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function buildPsdFrameGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.BoxGeometry(0.056, 0.14, 0.88), 0xcfd5da, 0, 0.07, 0))
  parts.push(makePart(new T.BoxGeometry(0.056, 0.11, 0.88), 0xcfd5da, 0, 1.165, 0))
  parts.push(makePart(new T.BoxGeometry(0.044, 1.06, 0.042), 0x64748b, 0, 0.62, 0.42))
  parts.push(makePart(new T.BoxGeometry(0.032, 0.09, 0.82), 0x0077c8, 0, 0.66, 0.01))
  parts.push(makePart(new T.BoxGeometry(0.036, 0.96, 0.03), 0xf2b705, 0, 0.62, -0.415))
  parts.push(makePart(new T.BoxGeometry(0.046, 1.08, 0.018), 0x181c20, 0, 0.62, -0.435))
  return mergeParts(parts)
}

// ---------------------------------------------------------------------------
// Sculpted Saigon Vehicles (Extruded Aerodynamic Silhouettes + Contoured Parts)
// ---------------------------------------------------------------------------

function buildCarBodyGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const hull = extrudeSideProfile(
    [
      [-2.14, 0.28],
      [-2.16, 0.62],
      [-2.02, 0.86],
      [-1.58, 0.92],
      [-1.08, 1.38],
      [-0.45, 1.44],
      [0.32, 1.42],
      [0.98, 0.94],
      [1.82, 0.82],
      [2.12, 0.64],
      [2.16, 0.3],
      [1.68, 0.26],
      [1.56, 0.62],
      [1.04, 0.62],
      [0.92, 0.26],
      [-0.92, 0.26],
      [-1.04, 0.62],
      [-1.56, 0.62],
      [-1.68, 0.26]
    ],
    1.62,
    0.085,
    1
  )
  parts.push(makePart(hull, 0xffffff))

  for (const sx of [-0.94, 0.94]) {
    const mirror = new T.SphereGeometry(0.068, 6, 4)
    parts.push(makePart(mirror, 0xf1f5f9, sx, 0.94, 0.72, 0, 0, 0, 1.25, 0.78, 0.95))
  }
  return mergeParts(parts)
}

function buildCarTrimGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const glass = extrudeSideProfile(
    [
      [-1.56, 0.94],
      [-1.07, 1.34],
      [-0.44, 1.4],
      [0.3, 1.38],
      [0.94, 0.94]
    ],
    1.54,
    0.025,
    1
  )
  parts.push(makePart(glass, 0x162430))
  parts.push(makePart(new T.BoxGeometry(1.74, 0.14, 0.08), 0x1b2026, 0, 0.48, 2.18))
  parts.push(makePart(new T.BoxGeometry(1.48, 0.14, 0.08), 0x1b2026, 0, 0.36, -2.18))
  parts.push(makePart(new T.BoxGeometry(1.24, 0.22, 0.05), 0x11161b, 0, 0.56, 2.17))

  for (const wz of [-1.3, 1.3]) {
    for (const sx of [-0.81, 0.81]) {
      parts.push(makePart(new T.CylinderGeometry(0.32, 0.32, 0.23, 9), 0x181b1f, sx, 0.32, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.2, 0.2, 0.245, 6), 0xcbd5e1, sx, 0.32, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

function buildBusGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const shell = extrudeSideProfile(
    [
      [-4.65, 0.42],
      [-4.72, 2.66],
      [-4.52, 2.76],
      [4.28, 2.76],
      [4.62, 2.52],
      [4.74, 1.48],
      [4.74, 0.52],
      [4.42, 0.4],
      [3.56, 0.4],
      [3.42, 0.86],
      [2.68, 0.86],
      [2.54, 0.4],
      [-2.54, 0.4],
      [-2.68, 0.86],
      [-3.42, 0.86],
      [-3.56, 0.4]
    ],
    2.24,
    0.09,
    1
  )
  parts.push(makePart(shell, 0x15803d))
  parts.push(makePart(new T.BoxGeometry(2.44, 0.2, 9.38), 0xf8fafc, 0, 0.94, 0))
  parts.push(makePart(new T.BoxGeometry(2.45, 0.08, 9.38), 0x0077c8, 0, 1.07, 0))

  const frontGlass = extrudeSideProfile(
    [
      [4.42, 2.48],
      [4.68, 2.38],
      [4.77, 1.45],
      [4.77, 1.24],
      [4.35, 1.24]
    ],
    2.18,
    0.02,
    1
  )
  parts.push(makePart(frontGlass, 0x13202b))
  parts.push(makePart(new T.BoxGeometry(2.43, 0.98, 8.2), 0x13202b, 0, 1.98, 0.08))
  for (let mz = -3.4; mz <= 3.6; mz += 1.4) {
    parts.push(makePart(new T.BoxGeometry(2.44, 1.0, 0.07), 0x15803d, 0, 1.98, mz))
  }

  const hvac = extrudeSideProfile(
    [
      [-1.65, 2.78],
      [-1.4, 3.04],
      [1.8, 3.04],
      [2.05, 2.78]
    ],
    1.56,
    0.05,
    1
  )
  parts.push(makePart(hvac, 0xf1f5f9))
  parts.push(makePart(new T.BoxGeometry(1.18, 0.17, 0.04), 0xfef08a, 0, 2.52, 4.74))
  parts.push(makePart(new T.BoxGeometry(1.56, 0.26, 0.05), 0x1c2128, 0, 0.56, 4.78))

  for (const sx of [-1.22, 1.22]) {
    const out = Math.sign(sx)
    parts.push(makePart(new T.CylinderGeometry(0.02, 0.02, 0.42, 5), 0x2a313a, sx + out * 0.14, 2.18, 4.65, 0, 0, Math.PI * 0.45))
    parts.push(makePart(new T.BoxGeometry(0.06, 0.28, 0.14), 0x1e242b, sx + out * 0.3, 2.12, 4.75))
  }
  for (const wz of [-3.05, 3.05]) {
    for (const sx of [-1.05, 1.05]) {
      parts.push(makePart(new T.CylinderGeometry(0.42, 0.42, 0.28, 10), 0x181b1f, sx, 0.42, wz, 0, 0, Math.PI / 2))
      parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.3, 8), 0xcbd5e1, sx, 0.42, wz, 0, 0, Math.PI / 2))
    }
  }
  return mergeParts(parts)
}

// Tinted layer (ONLY curved scooter body panels + rider's windbreaker jacket)
function buildMotoBodyGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const fairing = extrudeSideProfile(
    [
      [-0.78, 0.56],
      [-0.36, 0.72],
      [0.06, 0.66],
      [0.24, 0.36],
      [0.36, 0.42],
      [0.54, 0.88],
      [0.44, 0.96],
      [0.32, 0.84],
      [0.14, 0.32],
      [-0.12, 0.32],
      [-0.72, 0.48]
    ],
    0.3,
    0.038,
    1
  )
  parts.push(makePart(fairing, 0xffffff))

  const fender = extrudeSideProfile(
    [
      [0.34, 0.42],
      [0.56, 0.48],
      [0.68, 0.36],
      [0.48, 0.41],
      [0.34, 0.37]
    ],
    0.15,
    0.015,
    1
  )
  parts.push(makePart(fender, 0xffffff))

  const torso = loftRings(
    [
      { y: -0.02, rx: 0.14, rz: 0.1 },
      { y: 0.18, rx: 0.16, rz: 0.11, oz: 0.014 },
      { y: 0.38, rx: 0.18, rz: 0.115, oz: 0.02 },
      { y: 0.52, rx: 0.075, rz: 0.07 }
    ],
    8
  )
  parts.push(makePart(torso, 0xffffff, 0, 0.8, -0.14, 0.22, 0, 0))

  for (const s of [-1, 1]) {
    const sx = s * 0.17
    parts.push(makePart(new T.CylinderGeometry(0.044, 0.036, 0.24, 6), 0xffffff, sx, 1.15, -0.01, -0.45, 0, s * 0.12))
    parts.push(makePart(new T.CylinderGeometry(0.036, 0.028, 0.24, 6), 0xf4f6f8, s * 0.23, 1.03, 0.18, -1.08, s * 0.18, 0))
  }
  return mergeParts(parts)
}

// Untinted true-color scooter hardware, saddle, wheels, jeans, hands & helmeted rider head
function buildMotoTrimGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.11, 9), 0x181b1f, 0, 0.24, 0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.24, 0.24, 0.11, 9), 0x181b1f, 0, 0.24, -0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.15, 0.15, 0.12, 7), 0xc4ccd4, 0, 0.24, 0.54, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.15, 0.15, 0.12, 7), 0xc4ccd4, 0, 0.24, -0.54, 0, 0, Math.PI / 2))

  const saddle = extrudeSideProfile(
    [
      [-0.66, 0.76],
      [-0.24, 0.82],
      [0.06, 0.74],
      [0.08, 0.68],
      [-0.68, 0.68]
    ],
    0.25,
    0.025,
    1
  )
  parts.push(makePart(saddle, 0x20242a))
  parts.push(makePart(new T.CylinderGeometry(0.024, 0.024, 0.62, 5), 0xc4ccd4, -0.07, 0.56, 0.48, -0.24, 0, 0))
  parts.push(makePart(new T.CylinderGeometry(0.024, 0.024, 0.62, 5), 0xc4ccd4, 0.07, 0.56, 0.48, -0.24, 0, 0))
  parts.push(makePart(new T.CylinderGeometry(0.018, 0.018, 0.62, 5), 0x9aa4ae, 0, 0.96, 0.34, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.CylinderGeometry(0.044, 0.044, 0.58, 6), 0x4b5563, 0.18, 0.32, -0.36, Math.PI / 2 + 0.16, 0, 0))
  parts.push(makePart(new T.SphereGeometry(0.045, 5, 4), 0x22262b, -0.22, 1.04, 0.31, 0, 0, 0, 1.3, 0.75, 0.6))
  parts.push(makePart(new T.SphereGeometry(0.045, 5, 4), 0x22262b, 0.22, 1.04, 0.31, 0, 0, 0, 1.3, 0.75, 0.6))

  for (const s of [-1, 1]) {
    parts.push(makePart(new T.CylinderGeometry(0.068, 0.052, 0.36, 6), 0x1e293b, s * 0.13, 0.74, -0.03, -1.25, s * 0.12, 0))
    parts.push(makePart(new T.CylinderGeometry(0.05, 0.038, 0.36, 6), 0x1e293b, s * 0.16, 0.54, 0.16, 0.16, 0, 0))
    parts.push(makePart(new T.SphereGeometry(0.055, 6, 4), 0x262b33, s * 0.16, 0.36, 0.19, 0, 0, 0, 0.85, 0.65, 1.55))
    parts.push(makePart(new T.SphereGeometry(0.036, 5, 4), 0xdcb092, s * 0.27, 0.96, 0.33))
  }

  parts.push(makePart(new T.CylinderGeometry(0.046, 0.052, 0.12, 6), 0xdcb092, 0, 1.32, -0.02))
  parts.push(makePart(new T.SphereGeometry(0.088, 8, 6), 0xe2b496, 0, 1.43, 0.02, 0, 0, 0, 0.92, 1.04, 1.02))
  parts.push(makePart(new T.SphereGeometry(0.118, 9, 7), 0xf1f5f9, 0, 1.48, -0.01, -0.08, 0, 0, 0.98, 1.04, 1.08))
  parts.push(makePart(new T.CylinderGeometry(0.114, 0.114, 0.075, 8, 1, false, -0.95, 1.9), 0x141d26, 0, 1.46, 0.02))
  return mergeParts(parts)
}

function buildSignalHousingGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.CylinderGeometry(0.11, 0.13, 5.7, 8), 0xc4c9ce, 0, 2.85, 0))
  parts.push(makePart(new T.CylinderGeometry(0.07, 0.09, 6.2, 8), 0xc4c9ce, 3.0, 5.5, 0, 0, 0, Math.PI / 2))
  parts.push(makePart(new T.BoxGeometry(0.28, 0.62, 0.26), 0x1e242b, 0.22, 3.85, 0))
  for (const ox of [1.8, 5.0]) {
    parts.push(makePart(new T.BoxGeometry(0.36, 0.96, 0.26), 0x1e242b, ox, 5.1, 0))
  }
  return mergeParts(parts)
}

// ---------------------------------------------------------------------------
// Sculpted 4-Joint Articulated Humans (Lofted Anatomies — Zero Lego Cubes!)
// ---------------------------------------------------------------------------

function buildHeadBaseParts(skinHex: number): T.BufferGeometry[] {
  const parts: T.BufferGeometry[] = []
  const neck = loftRings(
    [
      { y: 1.36, rx: 0.056, rz: 0.056 },
      { y: 1.49, rx: 0.046, rz: 0.051, oz: 0.008 }
    ],
    7
  )
  parts.push(makePart(neck, skinHex))
  const cranium = new T.SphereGeometry(0.092, 9, 7)
  parts.push(makePart(cranium, skinHex, 0, 1.565, 0.012, -0.06, 0, 0, 0.92, 1.12, 1.06))
  const chin = new T.SphereGeometry(0.056, 7, 5)
  parts.push(makePart(chin, skinHex, 0, 1.49, 0.046, 0.18, 0, 0, 0.98, 1.05, 0.96))
  for (const sx of [-0.084, 0.084]) {
    parts.push(makePart(new T.SphereGeometry(0.022, 5, 4), skinHex, sx, 1.545, -0.006, 0, 0, 0, 0.55, 1.2, 0.8))
  }
  return parts
}

function buildPersonHeadGeometry(kind: 'short' | 'long' | 'cap'): T.BufferGeometry {
  const skinHex = kind === 'long' ? 0xebbfa5 : 0xdcb092
  const parts = buildHeadBaseParts(skinHex)
  const hairHex = 0x1b1e23

  if (kind === 'short') {
    parts.push(makePart(new T.SphereGeometry(0.095, 9, 7), hairHex, 0, 1.59, -0.005, -0.1, 0, 0, 0.95, 0.98, 1.08))
    parts.push(makePart(new T.SphereGeometry(0.072, 7, 5), hairHex, 0, 1.635, 0.028, 0.14, 0, 0, 1.12, 0.72, 1.04))
  } else if (kind === 'long') {
    parts.push(makePart(new T.SphereGeometry(0.096, 9, 7), hairHex, 0, 1.585, -0.008, -0.08, 0, 0, 0.98, 1.02, 1.08))
    const ponytail = loftRings(
      [
        { y: 1.32, rx: 0.036, rz: 0.032 },
        { y: 1.43, rx: 0.054, rz: 0.046, oz: -0.01 },
        { y: 1.54, rx: 0.048, rz: 0.044 }
      ],
      6
    )
    parts.push(makePart(ponytail, hairHex, 0, 0, -0.095, 0.16, 0, 0))
  } else {
    parts.push(makePart(new T.SphereGeometry(0.092, 8, 6), hairHex, 0, 1.575, -0.012, 0, 0, 0, 0.94, 0.94, 1.0))
    parts.push(makePart(new T.SphereGeometry(0.102, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.54), 0x334155, 0, 1.585, 0.005, -0.08, 0, 0, 0.96, 0.98, 1.08))
    const brim = new T.CylinderGeometry(0.105, 0.112, 0.016, 8, 1, false, -0.9, 1.8)
    parts.push(makePart(brim, 0x1e293b, 0, 1.595, 0.072, 0.12, 0, 0, 1, 1, 1.25))
  }
  return mergeParts(parts)
}

function buildPersonTorsoGeometry(): T.BufferGeometry {
  const body = loftRings(
    [
      { y: 0.81, rx: 0.146, rz: 0.102, oz: -0.004, zBiasBack: 1.08 },
      { y: 0.95, rx: 0.132, rz: 0.094, oz: 0.004 },
      { y: 1.13, rx: 0.158, rz: 0.108, oz: 0.016, zBiasBack: 0.96 },
      { y: 1.3, rx: 0.178, rz: 0.106, oz: 0.014 },
      { y: 1.4, rx: 0.068, rz: 0.064, oz: 0.0 }
    ],
    9
  )
  return makePart(body, 0xffffff)
}

// Upper arm pivoting at shoulder (0, 0, 0) down to elbow at (0, -0.25, 0)
function buildPersonUpperArmGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.SphereGeometry(0.048, 5, 3), 0xffffff, 0, 0, 0))
  const sleeve = loftRings(
    [
      { y: -0.25, rx: 0.038, rz: 0.038 },
      { y: -0.14, rx: 0.044, rz: 0.044 },
      { y: -0.01, rx: 0.048, rz: 0.047 }
    ],
    7
  )
  parts.push(makePart(sleeve, 0xffffff))
  return mergeParts(parts)
}

// Forearm + sculpted bare hand pivoting at elbow (0, 0, 0)
function buildPersonForearmGeometry(skinHex = 0xdcb092): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const arm = loftRings(
    [
      { y: -0.24, rx: 0.027, rz: 0.025 },
      { y: -0.11, rx: 0.034, rz: 0.033 },
      { y: 0, rx: 0.037, rz: 0.036 }
    ],
    7
  )
  parts.push(makePart(arm, skinHex))
  parts.push(makePart(new T.SphereGeometry(0.035, 5, 3), skinHex, 0, 0, 0))
  parts.push(makePart(new T.SphereGeometry(0.038, 6, 5), skinHex, 0, -0.285, 0.008, 0.1, 0, 0, 0.56, 1.38, 0.92))
  return mergeParts(parts)
}

// Upper trouser thigh pivoting at hip (0, 0, 0) down to knee at (0, -0.39, 0)
function buildPersonThighGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  parts.push(makePart(new T.SphereGeometry(0.068, 5, 3), 0xffffff, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 1.04))
  const thigh = loftRings(
    [
      { y: -0.39, rx: 0.049, rz: 0.05 },
      { y: -0.2, rx: 0.061, rz: 0.064, oz: 0.006 },
      { y: 0, rx: 0.068, rz: 0.071 }
    ],
    7
  )
  parts.push(makePart(thigh, 0xffffff))
  return mergeParts(parts)
}

// Lower calf + sculpted sneaker pivoting at knee (0, 0, 0) down to sole y = -0.45
function buildPersonShinGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const shin = loftRings(
    [
      { y: -0.37, rx: 0.039, rz: 0.04 },
      { y: -0.18, rx: 0.046, rz: 0.05, oz: -0.007 },
      { y: 0, rx: 0.048, rz: 0.049 }
    ],
    7
  )
  parts.push(makePart(shin, 0xffffff))
  parts.push(makePart(new T.SphereGeometry(0.049, 5, 3), 0xffffff, 0, 0, 0))
  const upper = extrudeSideProfile(
    [
      [-0.075, -0.428],
      [-0.065, -0.365],
      [0.015, -0.365],
      [0.145, -0.4],
      [0.155, -0.428]
    ],
    0.088,
    0.012,
    1
  )
  parts.push(makePart(upper, 0x1e242c, 0, 0, 0.012))
  parts.push(makePart(new T.BoxGeometry(0.105, 0.022, 0.245), 0xe2e8f0, 0, -0.439, 0.048))
  return mergeParts(parts)
}

function buildBackpackGeometry(): T.BufferGeometry {
  const pack = extrudeSideProfile(
    [
      [-0.14, -0.2],
      [-0.16, 0.14],
      [-0.08, 0.21],
      [0.01, 0.18],
      [0.01, -0.2]
    ],
    0.22,
    0.03,
    1
  )
  return makePart(pack, 0xffffff, 0, 0.02, -0.115)
}

function buildNonLaGeometry(): T.BufferGeometry {
  const cone = new T.ConeGeometry(0.215, 0.155, 14, 1, true)
  const parts: T.BufferGeometry[] = [
    makePart(cone, 0xe8d5a8, 0, 1.66, 0.01, -0.05, 0, 0),
    makePart(new T.ConeGeometry(0.205, 0.148, 14), 0xd4be8b, 0, 1.652, 0.01, -0.05, 0, 0)
  ]
  return mergeParts(parts)
}

function makeInstMat(opts: T.MeshStandardMaterialParameters, alwaysLit = false) {
  const m = new T.MeshStandardMaterial(opts)
  m.userData = { noAge: true, ...(alwaysLit ? { alwaysLit: true } : {}) }
  return m
}

function detectAviationBeacons(scene: T.Scene): { x: number; y: number; z: number; size: number; phase: number }[] {
  const beacons: { x: number; y: number; z: number; size: number; phase: number }[] = [
    { x: 185, y: 450, z: -195, size: 1.55, phase: 0.0 },
    { x: -95, y: 252, z: -620, size: 1.55, phase: 0.7 }
  ]

  const addUnique = (x: number, y: number, z: number, size: number) => {
    for (const b of beacons) {
      if ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < 25) return
    }
    if (beacons.length < 20) {
      beacons.push({ x, y, z, size, phase: beacons.length * 0.43 })
    }
  }

  const clusters: { sx: number; sy: number; sz: number; maxY: number; n: number }[] = []
  const tmpV = new T.Vector3()
  scene.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material as T.MeshStandardMaterial | undefined
    if (!mat || !(mat instanceof T.MeshStandardMaterial)) return
    const isRedEmissive =
      mat.emissiveIntensity > 1.0 && mat.emissive.r > 0.6 && mat.emissive.g < 0.35 && mat.emissive.b < 0.35
    if (!isRedEmissive) return
    const pos = o.geometry.attributes.position
    if (!pos) return
    o.updateMatrixWorld()
    for (let i = 0; i < pos.count; i++) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld)
      const py = tmpV.y
      if (py < 18) continue
      const px = tmpV.x
      const pz = tmpV.z
      let matched = false
      for (const c of clusters) {
        const cx = c.sx / c.n
        const cy = c.sy / c.n
        const cz = c.sz / c.n
        if ((px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2 < 16) {
          c.sx += px
          c.sy += py
          c.sz += pz
          if (py > c.maxY) c.maxY = py
          c.n++
          matched = true
          break
        }
      }
      if (!matched && clusters.length < 24) {
        clusters.push({ sx: px, sy: py, sz: pz, maxY: py, n: 1 })
      }
    }
  })

  for (const c of clusters) {
    const cx = c.sx / c.n
    const cy = c.maxY + 0.15
    const cz = c.sz / c.n
    const size = cy > 150 ? 1.45 : cy > 55 ? 0.95 : 0.65
    addUnique(cx, cy, cz, size)
  }

  const fallbackTowers: [number, number, number, number][] = [
    [135, 198, -110, 1.1],
    [155, 175, -245, 1.05],
    [225, 188, -165, 1.1],
    [118, 156, -185, 1.0],
    [95, 128, -58, 0.9],
    [-116, 100, -68, 0.9],
    [-128, 112, -212, 0.95],
    [-216, 108, -116, 0.95],
    [-64, 34, 88, 0.65],
    [-64, 34, -92, 0.65]
  ]
  for (const [fx, fy, fz, fs] of fallbackTowers) {
    if (beacons.length >= 18) break
    addUnique(fx, fy, fz, fs)
  }

  return beacons
}

type LaneVehicle = {
  road: 'dbp' | 'nhc'
  laneX: number
  dir: -1 | 1
  kind: 'car' | 'bus' | 'moto'
  typeSlot: number
  z: number
  vMax: number
  speed: number
  halfLen: number
  lampStart: number
}

// Purposeful station-passenger agent: waypoint journey through AFC gates,
// escalator/stairs, PSD queue, boarding/alighting. See createLivingSaigon.
type Waypoint = {
  x: number
  y: number
  z: number
  sp?: number // speed override for the leg ending at this waypoint
  pause?: number // seconds to stand here on arrival (AFC card tap)
  tag?: 'afc' | 'esc' | 'stair' | 'queue' | 'board' | 'alight' | 'exit'
}

type AgentState = {
  mode: 'hidden' | 'walk' | 'queue' | 'board'
  dir: Direction
  doorZ: number
  slot: number
  path: Waypoint[]
  wp: number
  pauseT: number
  respawnAt: number
  boardAt: number // elapsed time to start boarding (queue mode), -1 = waiting
  stride: number
  strideAmp: number
  gazeYaw: number
  gazeW: number
  /** Render lift onto the tread surface while on a stair/escalator flight. */
  surfaceLift: number
}

type PersonSpec = {
  zone: 'journey' | 'skybridge' | 'crosswalk' | 'vendor'
  agent?: AgentState
  headKind: 'short' | 'long' | 'cap'
  headSlot: number
  hasNonLa: boolean
  nonLaSlot: number
  bagSlot: number
  x: number
  y: number
  z: number
  x0: number
  z0: number
  x1: number
  z1: number
  speed: number
  phase: number
  ry: number
  scale: number
  boardSide?: 1 | -1
  boardDoor?: 'benThanh' | 'suoiTien'
  crossStartDir?: 1 | -1
}

export function createLivingSaigon(scene: T.Scene, probes: T.Data3DTexture): LivingSaigonUpdate {
  const group = new T.Group()
  group.name = 'Living Saigon Layer'
  scene.add(group)
  // Real rigged models for the nearest passengers (LOD over instanced).
  const coarsePointer =
    typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const peopleModels = new PeopleModels(scene, coarsePointer ? 12 : 20, 42)

  const rnd = random(202605)

  // -------------------------------------------------------------------------
  // 1. Synced PSDs on operating ke 2/3 (48 leaves) & amber warning LEDs
  // -------------------------------------------------------------------------
  const psdGlassMat = makeInstMat({
    color: 0xa2d6e8,
    roughness: 0.09,
    metalness: 0.16,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  })
  const psdFrameMat = makeInstMat({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.56,
    vertexColors: true
  })
  const amberLedMat = makeInstMat(
    {
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.4,
      roughness: 0.2,
      metalness: 0.1
    },
    true
  )

  const psdGlassMesh = new T.InstancedMesh(new T.BoxGeometry(0.024, 0.94, 0.82), psdGlassMat, PSD_LEAVES)
  const psdFrameMesh = new T.InstancedMesh(buildPsdFrameGeometry(), psdFrameMat, PSD_LEAVES)
  const amberLedMesh = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.09, 0.12), amberLedMat, PSD_LEAVES + 4)

  // -------------------------------------------------------------------------
  // 2. Multi-Lane Flowing Traffic (~72 sculpted vehicles)
  // -------------------------------------------------------------------------
  const CAR_COUNT = 36
  const BUS_COUNT = 8
  const MOTO_COUNT = 28
  const LAMP_COUNT = (CAR_COUNT + BUS_COUNT) * 2 + MOTO_COUNT // 116

  const carBodyMat = makeInstMat({ color: 0xffffff, roughness: 0.24, metalness: 0.5, vertexColors: true })
  const carTrimMat = makeInstMat({ color: 0xffffff, roughness: 0.36, metalness: 0.44, vertexColors: true })
  const busMat = makeInstMat({ color: 0xffffff, roughness: 0.3, metalness: 0.26, vertexColors: true })
  const motoBodyMat = makeInstMat({ color: 0xffffff, roughness: 0.32, metalness: 0.36, vertexColors: true })
  const motoTrimMat = makeInstMat({ color: 0xffffff, roughness: 0.46, metalness: 0.28, vertexColors: true })
  const headLampMat = makeInstMat(
    { color: 0xfff5d8, emissive: 0xfff5d8, emissiveIntensity: 4.0, roughness: 0.16, metalness: 0.08 },
    true
  )
  const tailLampMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.4, roughness: 0.18, metalness: 0.08 },
    true
  )

  const carBodyMesh = new T.InstancedMesh(buildCarBodyGeometry(), carBodyMat, CAR_COUNT)
  const carTrimMesh = new T.InstancedMesh(buildCarTrimGeometry(), carTrimMat, CAR_COUNT)
  const busMesh = new T.InstancedMesh(buildBusGeometry(), busMat, BUS_COUNT)
  const motoBodyMesh = new T.InstancedMesh(buildMotoBodyGeometry(), motoBodyMat, MOTO_COUNT)
  const motoTrimMesh = new T.InstancedMesh(buildMotoTrimGeometry(), motoTrimMat, MOTO_COUNT)
  const headLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.24, 0.11, 0.05), headLampMat, LAMP_COUNT)
  const tailLampMesh = new T.InstancedMesh(new T.BoxGeometry(0.26, 0.11, 0.05), tailLampMat, LAMP_COUNT)

  // -------------------------------------------------------------------------
  // 3. Signal Heads, Walk/Don't-Walk Icons & Aviation Obstruction Beacons
  // -------------------------------------------------------------------------
  const signalHousingMat = makeInstMat({ color: 0xffffff, roughness: 0.42, metalness: 0.56, vertexColors: true })
  const redLedMat = makeInstMat(
    { color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 4.0, roughness: 0.18, metalness: 0.08 },
    true
  )
  const greenLedMat = makeInstMat(
    { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 3.8, roughness: 0.18, metalness: 0.08 },
    true
  )

  const beacons = detectAviationBeacons(scene)
  const RED_LED_COUNT = 4 + 2 + beacons.length
  const signalHousingMesh = new T.InstancedMesh(buildSignalHousingGeometry(), signalHousingMat, 2)
  const redLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), redLedMat, RED_LED_COUNT)
  const greenLedMesh = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), greenLedMat, 6)

  // -------------------------------------------------------------------------
  // 4. Sculpted 4-Joint Articulated Humans (76 people) + Backpacks + Non La
  // -------------------------------------------------------------------------
  const PEOPLE_COUNT = 76
  const MAX_HEAD_SHORT = 38
  const MAX_HEAD_LONG = 28
  const MAX_HEAD_CAP = 20
  const BAG_COUNT = 34
  const NONLA_COUNT = 8

  const personClothMat = makeInstMat({ color: 0xffffff, roughness: 0.76, metalness: 0.04, vertexColors: true })
  const personSkinMat = makeInstMat({ color: 0xffffff, roughness: 0.64, metalness: 0.04, vertexColors: true })
  const personBagMat = makeInstMat({ color: 0xffffff, roughness: 0.68, metalness: 0.08, vertexColors: true })

  const personHeadShortMesh = new T.InstancedMesh(buildPersonHeadGeometry('short'), personSkinMat, MAX_HEAD_SHORT)
  const personHeadLongMesh = new T.InstancedMesh(buildPersonHeadGeometry('long'), personSkinMat, MAX_HEAD_LONG)
  const personHeadCapMesh = new T.InstancedMesh(buildPersonHeadGeometry('cap'), personSkinMat, MAX_HEAD_CAP)
  const personTorsoMesh = new T.InstancedMesh(buildPersonTorsoGeometry(), personClothMat, PEOPLE_COUNT)
  const personUpperArmLMesh = new T.InstancedMesh(buildPersonUpperArmGeometry(), personClothMat, PEOPLE_COUNT)
  const personUpperArmRMesh = new T.InstancedMesh(buildPersonUpperArmGeometry(), personClothMat, PEOPLE_COUNT)
  const personForearmLMesh = new T.InstancedMesh(buildPersonForearmGeometry(), personSkinMat, PEOPLE_COUNT)
  const personForearmRMesh = new T.InstancedMesh(buildPersonForearmGeometry(), personSkinMat, PEOPLE_COUNT)
  const personThighLMesh = new T.InstancedMesh(buildPersonThighGeometry(), personClothMat, PEOPLE_COUNT)
  const personThighRMesh = new T.InstancedMesh(buildPersonThighGeometry(), personClothMat, PEOPLE_COUNT)
  const personShinLMesh = new T.InstancedMesh(buildPersonShinGeometry(), personClothMat, PEOPLE_COUNT)
  const personShinRMesh = new T.InstancedMesh(buildPersonShinGeometry(), personClothMat, PEOPLE_COUNT)
  const personBagMesh = new T.InstancedMesh(buildBackpackGeometry(), personBagMat, BAG_COUNT)
  const personNonLaMesh = new T.InstancedMesh(buildNonLaGeometry(), personClothMat, NONLA_COUNT)

  const allMeshes: T.InstancedMesh[] = [
    psdGlassMesh,
    psdFrameMesh,
    amberLedMesh,
    carBodyMesh,
    carTrimMesh,
    busMesh,
    motoBodyMesh,
    motoTrimMesh,
    headLampMesh,
    tailLampMesh,
    signalHousingMesh,
    redLedMesh,
    greenLedMesh,
    personHeadShortMesh,
    personHeadLongMesh,
    personHeadCapMesh,
    personTorsoMesh,
    personUpperArmLMesh,
    personUpperArmRMesh,
    personForearmLMesh,
    personForearmRMesh,
    personThighLMesh,
    personThighRMesh,
    personShinLMesh,
    personShinRMesh,
    personBagMesh,
    personNonLaMesh
  ]

  for (const m of allMeshes) {
    m.castShadow = false
    m.receiveShadow = true
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(m)
  }

  // Park unused cap/head/nonLa slots cleanly offscreen
  const parkOffscreen = (inst: T.InstancedMesh, start: number) => {
    const zMat = new T.Matrix4().makeScale(0.0001, 0.0001, 0.0001).setPosition(0, -500, 0)
    for (let k = start; k < inst.count; k++) inst.setMatrixAt(k, zMat)
  }

  // -------------------------------------------------------------------------
  // Populate Vehicles & Colors (48 Dien Bien Phu + 24 Nguyen Huu Canh = 72)
  // -------------------------------------------------------------------------
  const vehicles: LaneVehicle[] = []
  let carSlot = 0
  let busSlot = 0
  let motoSlot = 0
  let lampCursor = 0

  const carColors = [
    0xf1f5f9, // Pearl white
    0xcbd5e1, // Metallic silver
    0x334155, // Graphite SUV
    0x1e293b, // Midnight black
    0xfacc15, // Vinasun yellow taxi
    0x14b8a6, // Xanh SM teal EV
    0x881337, // Deep burgundy
    0x1d4ed8 // Sapphire blue
  ]
  const riderColors = [
    0x15803d, // Grab emerald windbreaker
    0x0369a1, // Steel blue hoodie
    0x334155, // Charcoal commuter jacket
    0x991b1b, // Burgundy scooter + jacket
    0xd6d3d1, // Sand beige jacket
    0x475569, // Slate windbreaker
    0xb45309, // Muted amber trim
    0xf1f5f9 // Crisp pearl scooter
  ]

  const registerVehicle = (
    road: 'dbp' | 'nhc',
    laneX: number,
    dir: -1 | 1,
    kind: 'car' | 'bus' | 'moto',
    z: number,
    vMax: number,
    colorSeed: number
  ) => {
    let typeSlot = 0
    if (kind === 'car') {
      typeSlot = carSlot++
      carBodyMesh.setColorAt(typeSlot, new T.Color(carColors[colorSeed % carColors.length]))
    } else if (kind === 'bus') {
      typeSlot = busSlot++
    } else {
      typeSlot = motoSlot++
      motoBodyMesh.setColorAt(typeSlot, new T.Color(riderColors[colorSeed % riderColors.length]))
    }
    const lampsForVeh = kind === 'moto' ? 1 : 2
    const lampStart = lampCursor
    lampCursor += lampsForVeh
    const halfLen = kind === 'bus' ? 4.8 : kind === 'car' ? 2.25 : 0.9
    vehicles.push({ road, laneX, dir, kind, typeSlot, z, vMax, speed: vMax * 0.8, halfLen, lampStart })
  }

  const dbpLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: -54.5, dir: -1, speed: 11.4, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car', 'moto'] },
    { x: -50.2, dir: -1, speed: 13.4, kinds: ['car', 'car', 'moto', 'car', 'bus', 'car', 'car', 'moto'] },
    { x: -45.8, dir: -1, speed: 15.6, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -39.5, dir: 1, speed: 15.8, kinds: ['car', 'car', 'car', 'car', 'car', 'car', 'car', 'car'] },
    { x: -35.2, dir: 1, speed: 13.6, kinds: ['car', 'bus', 'car', 'car', 'moto', 'car', 'car', 'moto'] },
    { x: -31.0, dir: 1, speed: 11.6, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto', 'moto', 'car'] }
  ]
  for (let li = 0; li < dbpLanes.length; li++) {
    const lane = dbpLanes[li]
    const n = lane.kinds.length
    for (let vi = 0; vi < n; vi++) {
      const z = -250 + ((vi + 0.35 + rnd() * 0.3) / n) * 500
      registerVehicle('dbp', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, li * 13 + vi)
    }
  }

  const nhcLanes: { x: number; dir: -1 | 1; speed: number; kinds: ('car' | 'bus' | 'moto')[] }[] = [
    { x: 16.0, dir: -1, speed: 11.2, kinds: ['moto', 'bus', 'moto', 'car', 'moto', 'moto'] },
    { x: 19.2, dir: -1, speed: 13.5, kinds: ['car', 'car', 'car', 'moto', 'car', 'car'] },
    { x: 23.8, dir: 1, speed: 13.8, kinds: ['car', 'car', 'car', 'car', 'moto', 'car'] },
    { x: 27.0, dir: 1, speed: 11.5, kinds: ['moto', 'moto', 'bus', 'moto', 'car', 'moto'] }
  ]
  const nhcGroups: LaneVehicle[][] = []
  for (let li = 0; li < nhcLanes.length; li++) {
    const lane = nhcLanes[li]
    const n = lane.kinds.length
    const grp: LaneVehicle[] = []
    for (let vi = 0; vi < n; vi++) {
      const z = -195 + ((vi + 0.4 + rnd() * 0.2) / n) * 360
      registerVehicle('nhc', lane.x, lane.dir, lane.kinds[vi], z, lane.speed, 100 + li * 11 + vi)
      grp.push(vehicles[vehicles.length - 1])
    }
    nhcGroups.push(grp)
  }

  if (carBodyMesh.instanceColor) carBodyMesh.instanceColor.needsUpdate = true
  if (motoBodyMesh.instanceColor) motoBodyMesh.instanceColor.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 2 Static Traffic Signal Masts
  // -------------------------------------------------------------------------
  const dummy = new T.Object3D()
  dummy.rotation.order = 'YXZ'
  dummy.position.set(14.2, -11.2, -14.2)
  dummy.rotation.set(0, 0, 0)
  dummy.scale.set(1, 1, 1)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(0, dummy.matrix)
  dummy.position.set(28.8, -11.2, -14.2)
  dummy.rotation.set(0, Math.PI, 0)
  dummy.updateMatrix()
  signalHousingMesh.setMatrixAt(1, dummy.matrix)
  signalHousingMesh.instanceMatrix.needsUpdate = true

  // -------------------------------------------------------------------------
  // Populate 76 Articulated People across All Station Zones & Street Plazas
  // -------------------------------------------------------------------------
  const people: PersonSpec[] = []
  // Natural Vietnamese commuter wardrobe (muted realistic linens, polos, jackets, denim, chinos)
  const shirtPalette = [
    0xeef2f6, // Crisp off-white office shirt
    0xcbd5e1, // Dove grey polo
    0x274c77, // Muted navy blazer/shirt
    0x3a5a40, // Sage olive jacket
    0x1e3a5f, // Deep slate indigo
    0xd6b89c, // Warm beige linen
    0x8b3a3a, // Muted wine blouse
    0x4a6b82, // Dusty steel blue
    0x6b705c, // Stone moss shirt
    0xb56547, // Terracotta pastel tee
    0x1f7a8c // Hurc metro aqua shirt
  ]
  const pantsPalette = [0x1e293b, 0x2f3b4c, 0x262930, 0x3b4252, 0x4b4a45, 0x374151]
  const bagPalette = [0x1e293b, 0x334155, 0x451a03, 0x1e3a5f, 0x3f3f46]

  let shortCount = 0
  let longCount = 0
  let capCount = 0
  let bagCursor = 0
  let nonLaCursor = 0

  const addPerson = (
    spec: Omit<PersonSpec, 'headKind' | 'headSlot' | 'hasNonLa' | 'nonLaSlot' | 'bagSlot'>,
    preferHat = false
  ) => {
    const idx = people.length
    if (idx >= PEOPLE_COUNT) return

    let headKind: 'short' | 'long' | 'cap' = 'short'
    let headSlot = 0
    if ((preferHat || idx % 5 === 4) && capCount < MAX_HEAD_CAP) {
      headKind = 'cap'
      headSlot = capCount++
    } else if (idx % 3 === 1 && longCount < MAX_HEAD_LONG) {
      headKind = 'long'
      headSlot = longCount++
    } else if (shortCount < MAX_HEAD_SHORT) {
      headKind = 'short'
      headSlot = shortCount++
    } else if (longCount < MAX_HEAD_LONG) {
      headKind = 'long'
      headSlot = longCount++
    } else {
      headKind = 'cap'
      headSlot = capCount++
    }

    const hasNonLa = preferHat && nonLaCursor < NONLA_COUNT
    const nonLaSlot = hasNonLa ? nonLaCursor++ : -1
    const wantBag = !hasNonLa && bagCursor < BAG_COUNT && (spec.zone === 'journey' || spec.zone === 'skybridge') && idx % 2 === 0
    const bagSlot = wantBag ? bagCursor++ : -1

    people.push({ ...spec, headKind, headSlot, hasNonLa, nonLaSlot, bagSlot })

    const shirt = new T.Color(shirtPalette[(idx * 5 + Math.floor(rnd() * 3)) % shirtPalette.length])
    const pants = new T.Color(pantsPalette[(idx * 3 + Math.floor(rnd() * 3)) % pantsPalette.length])
    personTorsoMesh.setColorAt(idx, shirt)
    personUpperArmLMesh.setColorAt(idx, shirt)
    personUpperArmRMesh.setColorAt(idx, shirt)
    personThighLMesh.setColorAt(idx, pants)
    personThighRMesh.setColorAt(idx, pants)
    personShinLMesh.setColorAt(idx, pants)
    personShinRMesh.setColorAt(idx, pants)
    if (bagSlot >= 0) {
      personBagMesh.setColorAt(bagSlot, new T.Color(bagPalette[bagSlot % bagPalette.length]))
    }
    if (nonLaSlot >= 0) {
      personNonLaMesh.setColorAt(nonLaSlot, new T.Color(0xffffff))
    }
  }

  // -------------------------------------------------------------------------
  // Purposeful station passengers (42 of the 76 instanced people). Each one
  // runs a full journey driven by the real timetable (schedule.ts, scene
  // clock x60): enter from the 1F<->G stairs, tap through an AFC lane, ride
  // the escalator (or walk the stairs) to ke 2 (Ben Thanh) / ke 3 (Suoi
  // Tien), queue in two columns at a PSD door, board when the doors open
  // and vanish inside the train. Alighters appear at the train doors on
  // the same door-open event and walk the reverse route out of the station.
  // Spawn density follows the scheduled headway; outside service hours no
  // new passengers spawn and the station thins out as journeys complete.
  // Geometry anchors (deck.ts/station.ts): PSD ke 2 x=-4.23, ke 3 x=-12.57,
  // 12 door bays z=-24.75..24.75 step 4.5 (aligned with train doors); AFC
  // banks z=+-24.5, lanes x=-10.8..-6.0; paid area between the banks;
  // vertical circulation flights z=+-8.5 (2F) .. +-20.5 (1F).
  // -------------------------------------------------------------------------
  const JOURNEY_COUNT = 42
  const DOOR_ZS = Array.from({ length: PSD_BAYS }, (_, k) => PSD_FIRST_Z + (PSD_STOP_START_IDX + k) * PSD_STEP_Z)
  const AFC_LANES = [-10.8, -9.6, -8.4, -7.2, -6.0]
  const PLAT: Record<Direction, { queueX: number; laneX: number; psdX: number; insideX: number; faceYaw: number }> = {
    // ke 2, Platform A, train centre x=-6.05, doors face -X
    benThanh: { queueX: -3.35, laneX: -2.55, psdX: -4.23, insideX: -5.65, faceYaw: -Math.PI * 0.5 },
    // ke 3, Platform B, train centre x=-10.75, doors face +X
    suoiTien: { queueX: -13.35, laneX: -14.05, psdX: -12.57, insideX: -11.25, faceYaw: Math.PI * 0.5 }
  }
  // Flight choice: escalator only when the belt actually travels the way
  // the passenger is going (escalatorFor); otherwise the stairs. The lane
  // offset keeps right on the flight so up/down streams pass instead of
  // meeting head-on at the centreline (and leaves the escalator's left
  // side free for anyone walking past a standing rider).
  const flightLane = (
    dir: Direction,
    side: -1 | 1,
    goingUp: boolean
  ): { x: number; esc: boolean } => {
    const escX = rnd() < 0.65 ? escalatorFor(dir, side, goingUp) : null
    const centre = escX ?? stairFor(dir, side)
    const travelSign = goingUp ? -side : side // dz sign along the flight
    return { x: centre - travelSign * 0.26, esc: escX !== null } // keep right
  }
  const queueSlotPos = queueSlotPosition

  // Timetable density: target concurrent journey passengers from the real
  // headway at the current scene minute (cached per scene minute).
  const density = {
    minute: -1,
    target: 24,
    active: true,
    nextIn: { benThanh: 99, suoiTien: 99 } as Record<Direction, number>,
    dirActive: { benThanh: true, suoiTien: true } as Record<Direction, boolean>
  }
  const refreshDensity = () => {
    const now = sceneNow()
    const minute = Math.floor(now)
    if (minute === density.minute) return
    density.minute = minute
    let headway = 99
    let anyActive = false
    let soonest = 99
    for (const dir of ['benThanh', 'suoiTien'] as Direction[]) {
      const next = nextDepartures(dir, now, 2, sceneDayTypeAt)
      const last = lastDeparture(dir, now, sceneDayTypeAt)
      const recentLast = last !== undefined && now - last.at < 15
      const active = (next[0].dayOffset === 0 && next[0].minutesUntil <= 40) || recentLast
      density.dirActive[dir] = active
      density.nextIn[dir] = next[0].minutesUntil
      if (active) {
        anyActive = true
        soonest = Math.min(soonest, next[0].minutesUntil)
        if (next.length > 1 && next[1].dayOffset === 0) headway = Math.min(headway, next[1].at - next[0].at)
      }
    }
    density.active = anyActive
    if (!anyActive) {
      density.target = 0 // outside service: station empties as journeys end
      return
    }
    let target = headway <= 6.5 ? 40 : headway <= 8.5 ? 34 : headway <= 11 ? 27 : 20
    if (now < 6 * 60 || now > 21.5 * 60) target = Math.round(target * 0.6) // early/late shoulder
    if (soonest > 25) target = Math.min(target, 5) // long before first train
    density.target = target
  }

  const doorLoad = (dir: Direction, doorZ: number): number => {
    let n = 0
    for (const p of people) {
      const a = p.agent
      if (a && a.mode !== 'hidden' && a.dir === dir && a.doorZ === doorZ && a.mode !== 'board') n++
    }
    return n
  }
  const pickDoor = (dir: Direction, side: -1 | 1): { doorZ: number; slot: number } => {
    let best = DOOR_ZS[0]
    let bestScore = Infinity
    for (const dz of DOOR_ZS) {
      // Least crowded door, mildly preferring doors near the circulation
      // core. Two queue rows max (slot 0..3): a third row would stand in
      // the walking lane / bench line behind the queue.
      const load = doorLoad(dir, dz)
      const score = load * 2 + (load >= 4 ? 100 : 0) + Math.abs(dz - side * 10) / 16 + rnd() * 0.8
      if (score < bestScore) {
        bestScore = score
        best = dz
      }
    }
    return { doorZ: best, slot: Math.min(3, doorLoad(dir, best)) }
  }

  const entryPath = (dir: Direction, doorZ: number, slot: number): Waypoint[] => {
    const side: -1 | 1 = rnd() < 0.5 ? -1 : 1
    // AFC lanes are directional for NPCs (entry 0..2, exit 3..4) so nobody
    // meets head-on inside a 0.96m flap-gate lane.
    const lane = AFC_LANES[Math.floor(rnd() * 3)]
    const flight = flightLane(dir, side, true)
    // G stair keep-right lane, clear of the centre handrail (x=-3.8) and
    // the side balustrades (x=-5.2/-2.4); small jitter within the lane.
    const gLane = -3.8 + side * 0.72 + (rnd() - 0.5) * 0.24 // keep right going up
    const jit = (rnd() - 0.5) * 0.8
    const slotPos = queueSlotPos(dir, doorZ, slot)
    return [
      { x: gLane, y: -11.18, z: side * 48.6 }, // G plaza, clear of the stair foot
      { x: gLane, y: -11.18, z: side * 46.6 },
      { x: gLane, y: -11.2, z: side * 46.0 }, // stair #5/#6 foot
      // Land exactly at the stair head (z=36, concourse slab hole edge)
      // before walking flat: rising straight to z=35 cut through the slab
      // edge and left heads poking out of the floor (screenshot 19/12).
      { x: gLane, y: -5.4, z: side * 36.0, tag: 'stair', sp: G_STAIR_SPEED },
      { x: gLane, y: -5.4, z: side * 35.0 },
      { x: -4.6 + jit * 0.5, y: -5.4, z: side * 31.0 },
      { x: lane, y: -5.4, z: side * 27.4, pause: 0.55 + rnd() * 0.5, tag: 'afc' }, // tap card
      { x: lane, y: -5.4, z: side * 24.5, sp: 0.95 }, // through the flap gate
      { x: lane, y: -5.4, z: side * 22.1 },
      { x: flight.x, y: -5.4, z: side * 21.9 },
      { x: flight.x, y: -5.4, z: side * 20.3 },
      {
        x: flight.x,
        y: 0,
        z: side * 8.6,
        tag: flight.esc ? 'esc' : 'stair',
        sp: flight.esc ? ESC_RIDE_SPEED : STAIR_SPEED
      },
      { x: PLAT[dir].laneX, y: 0, z: side * 7.3 },
      { x: PLAT[dir].laneX, y: 0, z: doorZ },
      { x: slotPos.x, y: 0, z: slotPos.z, tag: 'queue', sp: 0.9 }
    ]
  }

  const exitPath = (dir: Direction, doorZ: number): Waypoint[] => {
    const side: -1 | 1 = rnd() < 0.82 ? (doorZ >= 0 ? 1 : -1) : doorZ >= 0 ? -1 : 1
    const lane = AFC_LANES[3 + Math.floor(rnd() * 2)] // exit lanes, see entryPath
    const flight = flightLane(dir, side, false)
    const gLane = -3.8 - side * 0.72 + (rnd() - 0.5) * 0.24 // keep right going down
    const jit = (rnd() - 0.5) * 0.8
    const outOff = (rnd() < 0.5 ? -1 : 1) * (0.85 + rnd() * 0.3) // step clear of the queue columns
    const away = dir === 'benThanh' ? 1 : -1
    return [
      { x: PLAT[dir].insideX, y: TRAIN_FLOOR_Y, z: doorZ }, // inside the train, at the door
      // Straight out through the train door + PSD gap on the door axis
      // first: the old diagonal to the walking lane clipped the PSD leaf.
      { x: PLAT[dir].psdX + away * 0.55, y: 0, z: doorZ, sp: 1.3, tag: 'alight' },
      { x: PLAT[dir].laneX, y: 0, z: doorZ + outOff, sp: 1.35 },
      { x: PLAT[dir].laneX, y: 0, z: side * 7.3 },
      { x: flight.x, y: 0, z: side * 8.6 },
      {
        x: flight.x,
        y: -5.4,
        z: side * 20.3,
        tag: flight.esc ? 'esc' : 'stair',
        sp: flight.esc ? ESC_RIDE_SPEED : STAIR_SPEED
      },
      { x: flight.x, y: -5.4, z: side * 21.9 },
      { x: lane, y: -5.4, z: side * 22.1 },
      { x: lane, y: -5.4, z: side * 23.5, pause: 0.45 + rnd() * 0.4, tag: 'afc' }, // tap out
      { x: lane, y: -5.4, z: side * 24.5, sp: 0.95 },
      { x: lane, y: -5.4, z: side * 27.6 },
      { x: -4.4 + jit * 0.5, y: -5.4, z: side * 31.5 },
      { x: gLane, y: -5.4, z: side * 35.2 },
      // Flat to the stair head first, then descend inside the slab hole;
      // sinking straight from z=35.2 clipped heads through the slab edge.
      { x: gLane, y: -5.4, z: side * 36.0 },
      { x: gLane, y: -11.2, z: side * 46.0, tag: 'stair', sp: G_STAIR_SPEED },
      { x: gLane, y: -11.18, z: side * 48.6, tag: 'exit' } // G plaza
    ]
  }

  const newAgent = (dir: Direction, doorZ: number, slot: number, path: Waypoint[]): AgentState => ({
    mode: 'walk',
    dir,
    doorZ,
    slot,
    path,
    wp: 1,
    pauseT: 0,
    respawnAt: 0,
    boardAt: -1,
    stride: rnd() * Math.PI * 2,
    strideAmp: 0,
    gazeYaw: 0,
    gazeW: 0,
    surfaceLift: 0
  })

  const startEntry = (p: PersonSpec) => {
    refreshDensity()
    const dirs = (['benThanh', 'suoiTien'] as Direction[]).filter(d => density.dirActive[d])
    const dir = dirs.length
      ? dirs.reduce((a, b) => (doorLoadTotal(a) + rnd() * 4 <= doorLoadTotal(b) + rnd() * 4 ? a : b))
      : 'benThanh'
    const side: -1 | 1 = rnd() < 0.5 ? -1 : 1
    const { doorZ, slot } = pickDoor(dir, side)
    const path = entryPath(dir, doorZ, slot)
    p.agent = newAgent(dir, doorZ, slot, path)
    p.x = path[0].x
    p.y = path[0].y
    p.z = path[0].z
    p.ry = Math.atan2(path[1].x - path[0].x, path[1].z - path[0].z)
  }
  const doorLoadTotal = (dir: Direction): number => {
    let n = 0
    for (const p of people) if (p.agent && p.agent.mode !== 'hidden' && p.agent.dir === dir) n++
    return n
  }

  const startExit = (p: PersonSpec, dir: Direction, doorZ: number, stagger: number) => {
    const path = exitPath(dir, doorZ)
    p.agent = newAgent(dir, doorZ, 0, path)
    p.agent.pauseT = stagger
    p.x = path[0].x
    p.y = path[0].y
    p.z = path[0].z
    p.ry = PLAT[dir].faceYaw + Math.PI // facing out of the train
  }

  const hideAgent = (p: PersonSpec, elapsed: number) => {
    if (!p.agent) return
    p.agent.mode = 'hidden'
    p.agent.boardAt = -1
    p.agent.respawnAt = elapsed + 3 + rnd() * 14
    p.y = -500
  }

  // Place an agent part-way along its path (boot seeding / clock-jump reseed
  // so the station is already alive instead of filling from the stairs).
  const placeAlongPath = (p: PersonSpec, frac: number) => {
    const a = p.agent!
    const path = a.path
    let total = 0
    const segLens: number[] = []
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z)
      segLens.push(l)
      total += l
    }
    let remain = total * Math.max(0, Math.min(0.999, frac))
    for (let i = 1; i < path.length; i++) {
      if (remain <= segLens[i - 1] || i === path.length - 1) {
        const t = segLens[i - 1] > 0.001 ? remain / segLens[i - 1] : 0
        p.x = path[i - 1].x + (path[i].x - path[i - 1].x) * t
        p.y = path[i - 1].y + (path[i].y - path[i - 1].y) * t
        p.z = path[i - 1].z + (path[i].z - path[i - 1].z) * t
        a.wp = i
        p.ry = Math.atan2(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
        // Seed the tread lift so a mid-flight spawn does not sink/float
        // while the lift eases in.
        if (path[i].tag === 'esc') a.surfaceLift = (escalatorSurfaceY(p.z) ?? p.y) - p.y
        else if (path[i].tag === 'stair') a.surfaceLift = (stairSurfaceY(p.z) ?? p.y) - p.y
        if (path[i].tag === 'queue' && t > 0.85) {
          a.mode = 'queue'
          p.x = path[i].x
          p.z = path[i].z
          p.ry = PLAT[a.dir].faceYaw
        }
        return
      }
      remain -= segLens[i - 1]
    }
  }

  let journeySeeded = false
  const seedJourney = (elapsed: number) => {
    refreshDensity()
    const journey = people.filter(p => p.zone === 'journey')
    const nSeed = Math.min(journey.length, Math.max(0, density.target))
    journey.forEach((p, i) => {
      if (i >= nSeed) {
        p.agent = newAgent('benThanh', DOOR_ZS[0], 0, [])
        hideAgent(p, elapsed)
        p.agent.respawnAt = elapsed + 1 + i * 0.8
        return
      }
      const role = i % 5
      // Stratified fractions: random placement seeded people on top of
      // each other on flights / in the walking lane.
      const spread = ((i * 37) % 71) / 71
      if (role <= 1) {
        startEntry(p) // already queueing at their slot
        placeAlongPath(p, 0.999)
      } else if (role === 2) {
        const dir: Direction = rnd() < 0.5 ? 'benThanh' : 'suoiTien'
        startExit(p, dir, DOOR_ZS[Math.floor(rnd() * DOOR_ZS.length)], 0)
        placeAlongPath(p, 0.18 + spread * 0.62) // mid exit route
      } else {
        startEntry(p)
        placeAlongPath(p, 0.08 + spread * 0.72) // en route in
      }
    })
    journeySeeded = true
  }

  for (let i = 0; i < JOURNEY_COUNT; i++) {
    addPerson({
      zone: 'journey',
      x: 0,
      y: -500,
      z: 0,
      x0: 0,
      z0: 0,
      x1: 0,
      z1: 0,
      speed: 1.12 + rnd() * 0.3,
      phase: rnd() * Math.PI * 2,
      ry: 0,
      scale: 0.95 + rnd() * 0.1
    })
  }

  // Per-frame render scratch for all people (journey + ambient), filled by
  // the behaviour pass, separation-resolved, then written to instances.
  const rX = new Float32Array(PEOPLE_COUNT)
  const rY = new Float32Array(PEOPLE_COUNT)
  const rZ = new Float32Array(PEOPLE_COUNT)
  const rRy = new Float32Array(PEOPLE_COUNT)
  const rStrideAmp = new Float32Array(PEOPLE_COUNT)
  const rStridePhase = new Float32Array(PEOPLE_COUNT)
  const rGazeYaw = new Float32Array(PEOPLE_COUNT)
  const rGazeW = new Float32Array(PEOPLE_COUNT)
  const rVisible = new Uint8Array(PEOPLE_COUNT)
  const rSpeed = new Float32Array(PEOPLE_COUNT) // actual ground speed, for rigged-model stride
  const rFlight = new Uint8Array(PEOPLE_COUNT) // on a stair/escalator flight this frame
  const rPrevX = new Float32Array(PEOPLE_COUNT) // last frame render X (PSD side memory)
  const rPrevZ = new Float32Array(PEOPLE_COUNT)
  let prevDoorA = 0
  let prevDoorB = 0
  let spawnTimer = 0
  let prevSceneMin = -1
  let lastReseedAt = -10

  // ~106m Skybridge Strollers (8 people: y = -5.4m, z in [-15.1, -13.3])
  for (let i = 0; i < 8; i++) {
    const isEastSpan = i < 4
    const sz = -14.2 + (i % 2 === 0 ? -0.65 : 0.65) // keep-right lane for first leg
    const x0 = isEastSpan ? 10.5 : -62.5
    const x1 = isEastSpan ? 31.8 : -27.5
    addPerson({
      zone: 'skybridge',
      x: x0 + ((i % 4) / 4) * (x1 - x0),
      y: -5.4,
      z: sz,
      x0,
      z0: sz,
      x1,
      z1: sz,
      speed: 1.3, // equal pace: faster strollers caught and passed through slower ones
      // Phase doubles as the ping-pong time offset (phase*3.7s): space the
      // four strollers on each span a quarter cycle apart so dwell turns
      // at the ends never coincide.
      phase: ((i % 4) / 4) * ((Math.abs(x1 - x0) / 1.3 + 1.4) * 2) / 3.7,
      ry: i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.96 + rnd() * 0.09
    })
  }

  // Ground G Nguyen Huu Canh zebra crosswalk pedestrians (14 people,
  // two-stage crossing via the median refuge; pose is parametric in the
  // update pass via crosswalkPose, these are seed values only)
  for (let i = 0; i < 14; i++) {
    const startWest = i < 7
    addPerson({
      zone: 'crosswalk',
      x: startWest ? 13.1 : 29.9,
      y: -11.14,
      z: -14.2,
      x0: 13.1,
      z0: -14.2,
      x1: 29.9,
      z1: -14.2,
      speed: 1.3,
      phase: rnd() * Math.PI * 2,
      ry: startWest ? Math.PI * 0.5 : -Math.PI * 0.5,
      scale: 0.95 + rnd() * 0.09,
      crossStartDir: startWest ? 1 : -1
    })
  }

  // Ground G Sidewalk Vendors & Patrons (12 people: vendors wearing traditional Non La!)
  const vendorSpots: [number, number, number, boolean, boolean][] = [
    [37.4, -22.8, -Math.PI * 0.5, false, true],
    [36.4, -23.6, Math.PI * 0.44, false, false],
    [35.2, -27.2, Math.PI * 0.55, false, false],
    [38.8, -26.2, -Math.PI * 0.25, true, false],
    [37.3, 6.5, -Math.PI * 0.48, false, true],
    [35.6, 4.4, Math.PI * 0.38, false, false],
    [35.8, -21.2, Math.PI * 0.62, false, false],
    [37.4, 2.5, 0, true, false],
    [37.5, 15.8, -Math.PI * 0.5, false, true],
    [36.5, 13.5, Math.PI * 0.46, false, false],
    [39.2, 16.5, Math.PI, true, false],
    [33.2, -18.0, 0, true, false]
  ]
  for (const [vx, vz, vry, walks, isVendor] of vendorSpots) {
    addPerson(
      {
        zone: 'vendor',
        x: vx,
        y: -11.14,
        z: vz,
        x0: vx,
        z0: walks ? Math.max(-31, vz - 5.5) : vz,
        x1: vx,
        z1: walks ? Math.min(19, vz + 5.5) : vz,
        speed: walks ? 0.95 + rnd() * 0.3 : 0,
        phase: rnd() * Math.PI * 2,
        ry: vry,
        scale: 0.96 + rnd() * 0.08
      },
      isVendor
    )
  }

  seedJourney(0)

  parkOffscreen(personHeadShortMesh, shortCount)
  parkOffscreen(personHeadLongMesh, longCount)
  parkOffscreen(personHeadCapMesh, capCount)
  parkOffscreen(personBagMesh, bagCursor)
  parkOffscreen(personNonLaMesh, nonLaCursor)

  for (const inst of [
    personTorsoMesh,
    personUpperArmLMesh,
    personUpperArmRMesh,
    personThighLMesh,
    personThighRMesh,
    personShinLMesh,
    personShinRMesh,
    personBagMesh,
    personNonLaMesh
  ]) {
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }

  // -------------------------------------------------------------------------
  // Traffic Simulation Helpers (Nguyen Huu Canh signal queue + pre-warm)
  // -------------------------------------------------------------------------
  const NHC_MIN = -195
  const NHC_MAX = 165
  const NHC_SPAN = NHC_MAX - NHC_MIN

  function stepNhcTraffic(dt: number, sigT: number) {
    const redPhase = sigT >= 16
    const amberPhase = sigT >= 13 && sigT < 16

    for (const lane of nhcGroups) {
      const dir = lane[0].dir
      lane.sort((a, b) => (b.z - a.z) * dir)

      for (let i = 0; i < lane.length; i++) {
        const v = lane[i]
        const ahead = lane[(i - 1 + lane.length) % lane.length]
        let centerDist = (ahead.z - v.z) * dir
        if (centerDist <= 0) centerDist += NHC_SPAN
        let effectiveGap = centerDist - (v.halfLen + ahead.halfLen)

        if (redPhase || amberPhase) {
          const stopLine = dir > 0 ? -19.5 : -8.8
          const frontZ = v.z + dir * v.halfLen
          const distToStop = (stopLine - frontZ) * dir
          if (redPhase && distToStop >= -1.2 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          } else if (amberPhase && distToStop > 8.5 && distToStop < 52) {
            effectiveGap = Math.min(effectiveGap, Math.max(0, distToStop))
          }
        }

        const minStopGap = 2.4
        const desiredClear = minStopGap + v.vMax * 0.85
        const targetSpeed =
          effectiveGap <= minStopGap
            ? 0
            : v.vMax * Math.min(1, Math.max(0, (effectiveGap - minStopGap) / desiredClear))

        const accel = targetSpeed >= v.speed ? 4.4 : 7.6
        if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * dt)
        else v.speed = Math.max(targetSpeed, v.speed - accel * dt)

        if (effectiveGap < 1.2 && v.speed > 0) v.speed = 0

        v.z += dir * v.speed * dt
        if (v.z > NHC_MAX) v.z -= NHC_SPAN
        else if (v.z < NHC_MIN) v.z += NHC_SPAN
      }
    }
  }

  for (let w = 0; w < 200; w++) {
    const warmSigT = (((w * 0.1 - 20) % 24) + 24) % 24
    stepNhcTraffic(0.1, warmSigT)
  }

  let prevElapsed = 0
  const vehMat = new T.Matrix4()
  const lampLocal = new T.Matrix4()
  const lampWorld = new T.Matrix4()
  const personRoot = new T.Matrix4()
  const headMat = new T.Matrix4()
  const jointA = new T.Matrix4()
  const jointB = new T.Matrix4()
  const worldA = new T.Matrix4()
  const worldB = new T.Matrix4()
  const localRot = new T.Matrix4()
  const tmpEuler = new T.Euler(0, 0, 0, 'YXZ')
  const tmpPos = new T.Vector3()
  const tmpScale = new T.Vector3()
  const idQuat = new T.Quaternion()

  const update = (
    elapsed: number,
    doors: { doorOpenA: number; doorOpenB: number },
    visitor?: { x: number; y: number; z: number } | null
  ) => {
    const rawDt = elapsed - prevElapsed
    prevElapsed = elapsed
    if (rawDt > 0) {
      if (rawDt <= 0.25) {
        const sigTNow = ((elapsed % 24) + 24) % 24
        stepNhcTraffic(rawDt, sigTNow)
      } else {
        const simSpan = Math.min(24, rawDt)
        const steps = Math.max(1, Math.round(simSpan / 0.1))
        const stepDt = simSpan / steps
        const tBase = elapsed - simSpan
        for (let s = 1; s <= steps; s++) {
          const st = (((tBase + s * stepDt) % 24) + 24) % 24
          stepNhcTraffic(stepDt, st)
        }
      }
    }

    const sigT = ((elapsed % 24) + 24) % 24
    const isVehGreen = sigT < 13
    const isVehAmber = sigT >= 13 && sigT < 16
    const isVehRed = sigT >= 16

    // -----------------------------------------------------------------------
    // A. Synced PSD leaves on operating ke 2/3 & amber warning LEDs
    // -----------------------------------------------------------------------
    const movingA = doors.doorOpenA > 0.01 && doors.doorOpenA < 0.99
    const movingB = doors.doorOpenB > 0.01 && doors.doorOpenB < 0.99
    const flashOn = Math.sin(elapsed * 22) > -0.2

    let leafIdx = 0
    for (let k = 0; k < PSD_BAYS; k++) {
      const bayZ = PSD_FIRST_Z + (PSD_STOP_START_IDX + k) * PSD_STEP_Z
      for (const side of [0, 1] as const) {
        // Operating edges only: ke 2 (Platform A inner, to Ben Thanh) and
        // ke 3 (Platform B inner, to Suoi Tien); ke 1/4 leaves stay static.
        const xEdge = side === 0 ? -4.23 : -12.57
        const openVal = side === 0 ? doors.doorOpenA : doors.doorOpenB
        const isMoving = side === 0 ? movingA : movingB
        const slide = 0.62 * openVal

        for (const dir of [-1, 1] as const) {
          const lz = bayZ + dir * (0.45 + slide)
          const ry = dir > 0 ? 0 : Math.PI

          dummy.position.set(xEdge, 0.62, lz)
          dummy.rotation.set(0, ry, 0)
          dummy.scale.set(1, 1, 1)
          dummy.updateMatrix()
          psdGlassMesh.setMatrixAt(leafIdx, dummy.matrix)

          dummy.position.set(xEdge, 0, lz)
          dummy.updateMatrix()
          psdFrameMesh.setMatrixAt(leafIdx, dummy.matrix)

          if (isMoving && flashOn) {
            dummy.position.set(xEdge, 1.26, bayZ + dir * 0.95)
          } else {
            dummy.position.set(0, -500, 0)
          }
          dummy.rotation.set(0, 0, 0)
          dummy.scale.set(0.45, 0.4, 0.85)
          dummy.updateMatrix()
          amberLedMesh.setMatrixAt(leafIdx, dummy.matrix)

          leafIdx++
        }
      }
    }
    psdGlassMesh.instanceMatrix.needsUpdate = true
    psdFrameMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // B. Flowing Traffic (Dien Bien Phu continuous + Nguyen Huu Canh signalized)
    // -----------------------------------------------------------------------
    for (const v of vehicles) {
      let z = v.z
      let y = -11.2
      let pitch = 0

      if (v.road === 'dbp') {
        const raw = v.z + v.dir * v.vMax * elapsed + 250
        z = ((raw % 500) + 500) % 500 - 250
        y = sampleDienBienPhuY(z)
        const forwardSlope = sampleDienBienPhuY(z + 0.5 * v.dir) - sampleDienBienPhuY(z - 0.5 * v.dir)
        pitch = Math.atan2(forwardSlope, 1.0)
      }

      dummy.position.set(v.laneX, y, z)
      dummy.rotation.set(-pitch, v.dir > 0 ? 0 : Math.PI, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      vehMat.copy(dummy.matrix)

      if (v.kind === 'car') {
        carBodyMesh.setMatrixAt(v.typeSlot, vehMat)
        carTrimMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.66 : 0.66
          lampLocal.makeTranslation(sx, 0.56, 2.16)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.64, -2.16)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else if (v.kind === 'bus') {
        busMesh.setMatrixAt(v.typeSlot, vehMat)
        for (let s = 0; s < 2; s++) {
          const sx = s === 0 ? -0.88 : 0.88
          lampLocal.makeTranslation(sx, 0.68, 4.74)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          headLampMesh.setMatrixAt(v.lampStart + s, lampWorld)

          lampLocal.makeTranslation(sx, 0.88, -4.74)
          lampWorld.multiplyMatrices(vehMat, lampLocal)
          tailLampMesh.setMatrixAt(v.lampStart + s, lampWorld)
        }
      } else {
        motoBodyMesh.setMatrixAt(v.typeSlot, vehMat)
        motoTrimMesh.setMatrixAt(v.typeSlot, vehMat)
        lampLocal.compose(tmpPos.set(0, 0.92, 0.52), idQuat, tmpScale.set(0.55, 0.85, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        headLampMesh.setMatrixAt(v.lampStart, lampWorld)

        lampLocal.compose(tmpPos.set(0, 0.72, -0.7), idQuat, tmpScale.set(0.48, 0.75, 0.8))
        lampWorld.multiplyMatrices(vehMat, lampLocal)
        tailLampMesh.setMatrixAt(v.lampStart, lampWorld)
      }
    }

    carBodyMesh.instanceMatrix.needsUpdate = true
    carTrimMesh.instanceMatrix.needsUpdate = true
    busMesh.instanceMatrix.needsUpdate = true
    motoBodyMesh.instanceMatrix.needsUpdate = true
    motoTrimMesh.instanceMatrix.needsUpdate = true
    headLampMesh.instanceMatrix.needsUpdate = true
    tailLampMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // C. Signal Heads, Pedestrian Walk/Don't-Walk LEDs & Aviation Beacons
    // -----------------------------------------------------------------------
    const signalHeads: [number, number][] = [
      [16.0, 1],
      [19.2, 1],
      [23.8, -1],
      [27.0, -1]
    ]
    for (let i = 0; i < 4; i++) {
      const [sx, faceZ] = signalHeads[i]
      const lz = -14.2 + faceZ * 0.14

      dummy.position.set(sx, isVehRed ? -11.2 + 5.4 : -500, lz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.78, 0.78, 0.55)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.set(sx, isVehAmber ? -11.2 + 5.1 : -500, lz)
      dummy.updateMatrix()
      amberLedMesh.setMatrixAt(PSD_LEAVES + i, dummy.matrix)

      dummy.position.set(sx, isVehGreen ? -11.2 + 4.8 : -500, lz)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(i, dummy.matrix)
    }

    const walkBlink = sigT < 22 || Math.sin(elapsed * 16) > 0
    for (let p = 0; p < 2; p++) {
      const px = p === 0 ? 14.56 : 28.44
      dummy.position.set(px, !isVehRed ? -11.2 + 3.98 : -500, -14.2)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(0.55, 0.75, 0.75)
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(4 + p, dummy.matrix)

      dummy.position.set(px, isVehRed && walkBlink ? -11.2 + 3.72 : -500, -14.2)
      dummy.updateMatrix()
      greenLedMesh.setMatrixAt(4 + p, dummy.matrix)
    }

    for (let b = 0; b < beacons.length; b++) {
      const bk = beacons[b]
      const pulse = Math.sin(elapsed * 3.1 + bk.phase)
      const lit = pulse > -0.15
      const s = lit ? bk.size * (0.85 + 0.25 * Math.max(0, pulse)) : 0
      dummy.position.set(bk.x, lit ? bk.y : -500, bk.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(Math.max(0.1, s))
      dummy.updateMatrix()
      redLedMesh.setMatrixAt(6 + b, dummy.matrix)
    }

    amberLedMesh.instanceMatrix.needsUpdate = true
    redLedMesh.instanceMatrix.needsUpdate = true
    greenLedMesh.instanceMatrix.needsUpdate = true

    // -----------------------------------------------------------------------
    // D. People: purposeful station passengers + ambient skybridge /
    // crosswalk / vendor life, separation steering, articulated rendering
    // -----------------------------------------------------------------------
    const dt = rawDt > 0 ? Math.min(rawDt, 0.05) : 0
    if (visitor !== undefined) setNpcVisitorPosition(visitor)
    refreshDensity()
    if (!journeySeeded) seedJourney(elapsed)

    // Scene-clock jump (preset / timelapse sweep): reseed the passenger
    // population to the new time's density instead of leaving a stale crowd.
    const nowMin = sceneNow()
    if (prevSceneMin >= 0 && elapsed - lastReseedAt > 0.8) {
      let dMin = nowMin - prevSceneMin
      if (dMin < -720) dMin += 1440
      if (Math.abs(dMin - dt) > 3) {
        seedJourney(elapsed)
        lastReseedAt = elapsed
      }
    }
    prevSceneMin = nowMin

    const angDiff = (a: number, b: number) => {
      let d = (a - b) % (Math.PI * 2)
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      return d
    }
    const angLerp = (a: number, b: number, t: number) => a + angDiff(b, a) * Math.min(1, Math.max(0, t))
    const doorFor = (dir: Direction) => (dir === 'benThanh' ? doors.doorOpenA : doors.doorOpenB)

    // Door-open event per direction: alighters step out first, queued
    // passengers board after them, staggered by queue slot.
    const onDoorsOpen = (dir: Direction) => {
      const want = Math.max(2, Math.min(7, Math.round(density.target * 0.16)))
      const doorOrder = [...DOOR_ZS].sort(() => rnd() - 0.5)
      let spawned = 0
      for (const p of people) {
        if (spawned >= want) break
        if (p.zone === 'journey' && p.agent?.mode === 'hidden') {
          startExit(p, dir, doorOrder[spawned % doorOrder.length], spawned * 0.16)
          spawned++
        }
      }
      for (const p of people) {
        const a = p.agent
        if (a && a.mode === 'queue' && a.dir === dir) {
          a.boardAt = elapsed + 1.15 + Math.min(a.slot, 6) * 0.22 + rnd() * 0.15
        }
      }
    }
    if (prevDoorA <= 0.55 && doors.doorOpenA > 0.55) onDoorsOpen('benThanh')
    if (prevDoorB <= 0.55 && doors.doorOpenB > 0.55) onDoorsOpen('suoiTien')
    prevDoorA = doors.doorOpenA
    prevDoorB = doors.doorOpenB

    // Entrant spawner: fills toward the timetable density target, reserving
    // pool headroom for the next train's alighters. No spawns off-service,
    // so the station thins out naturally after the last train.
    spawnTimer -= dt
    if (spawnTimer <= 0) {
      spawnTimer = 0.9
      if (density.active) {
        let active = 0
        for (const p of people) if (p.agent && p.agent.mode !== 'hidden') active++
        if (active < density.target * 0.8) {
          const free = people.find(
            p => p.zone === 'journey' && p.agent?.mode === 'hidden' && p.agent.respawnAt <= elapsed
          )
          if (free) startEntry(free)
        }
      }
    }

    const cycleIdx = Math.floor(elapsed / 24)
    const walkPhase = isVehRed ? Math.min(1, Math.max(0, (sigT - 16) / 6.8)) : 0

    // Ambient people (skybridge / crosswalk / vendors): existing routes,
    // written into the shared render arrays so separation applies to all.
    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      if (p.zone === 'journey') continue
      let px = p.x
      let py = p.y
      let pz = p.z
      let strideAmp = 0
      let stridePhase = p.phase
      let groundSpeed = 0
      if (p.zone === 'crosswalk') {
        const slot = (i - JOURNEY_COUNT - 8) % 7
        const pose = crosswalkPose((p.crossStartDir ?? 1) > 0, slot, cycleIdx, walkPhase)
        px = pose.x
        py = pose.y
        pz = pose.z
        groundSpeed = pose.speed
        // Face the crossing direction, turning smoothly at the refuge/curb.
        p.ry = angLerp(p.ry, pose.dirX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, dt * 3.5)
        if (pose.moving) {
          strideAmp = 0.46
          stridePhase = p.phase + pose.travelled * 4.6 + cycleIdx * 37.0
        }
      } else if (p.speed > 0) {
        const dx = p.x1 - p.x0
        const dz = p.z1 - p.z0
        const dist = Math.hypot(dx, dz)
        if (dist > 0.1) {
          // Ping-pong with a dwell at each end: no instant velocity/yaw
          // reversal, stride eases in and out of the turn.
          const tripDur = dist / p.speed
          const dwell = 1.4
          const cycle = (tripDur + dwell) * 2
          const u = (elapsed + p.phase * 3.7) % cycle
          let tLin: number
          let dirSign: 1 | -1
          let legT: number // seconds into the current leg, -1 while dwelling
          if (u < tripDur) {
            legT = u
            dirSign = 1
            tLin = u / tripDur
          } else if (u < tripDur + dwell) {
            legT = -1
            dirSign = -1
            tLin = 1
          } else if (u < tripDur * 2 + dwell) {
            legT = u - tripDur - dwell
            dirSign = -1
            tLin = 1 - legT / tripDur
          } else {
            legT = -1
            dirSign = 1
            tLin = 0
          }
          px = p.x0 + dx * tLin
          pz = p.z0 + dz * tLin
          // Keep-right lane offset, shifting sides during the end dwell so
          // opposite streams pass instead of meeting head-on on one line.
          const laneOff = -0.32 * dirSign // keep right
          if (p.zone === 'skybridge') {
            p.z += (-14.2 + laneOff * 2 - p.z) * Math.min(1, dt * 0.9)
            pz = p.z
          } else {
            p.x += (p.x0 + laneOff - p.x) * Math.min(1, dt * 0.9)
            px = p.x
          }
          p.ry = angLerp(p.ry, Math.atan2(dx * dirSign, dz * dirSign), dt * 3.2)
          if (legT >= 0) {
            const easeIn = Math.min(1, legT / 0.8, (tripDur - legT) / 0.8)
            strideAmp = 0.46 * Math.max(0, easeIn)
            groundSpeed = p.speed * Math.max(0, easeIn)
            const travelled =
              dirSign > 0 && legT >= 0 ? legT * p.speed : dist + Math.max(0, legT) * p.speed
            stridePhase =
              p.phase + travelled * 4.6 + Math.floor((elapsed + p.phase * 3.7) / cycle) * dist * 2 * 4.6
          }
        }
      }
      rX[i] = px
      rY[i] = py
      rZ[i] = pz
      rRy[i] = p.ry
      rStrideAmp[i] = strideAmp
      rStridePhase[i] = stridePhase
      rSpeed[i] = groundSpeed
      rFlight[i] = 0
      rGazeW[i] = 0
      rVisible[i] = 1
    }

    // Journey passengers: waypoint steering with queueing, boarding and
    // gaze behaviour (watch the approaching train, then the doors).
    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      if (p.zone !== 'journey' || !p.agent) continue
      const a = p.agent
      if (a.mode === 'hidden') {
        rVisible[i] = 0
        rX[i] = 0
        rY[i] = -500
        rZ[i] = 0
        rStrideAmp[i] = 0
        rSpeed[i] = 0
        rFlight[i] = 0
        rGazeW[i] = 0
        continue
      }
      const door = doorFor(a.dir)
      const plat = PLAT[a.dir]
      const away = a.dir === 'benThanh' ? 1 : -1 // platform side of the PSD
      let groundSpeed = 0

      if (a.mode === 'queue') {
        // Compact the queue: if a front slot is empty (boarder left, or a
        // late arrival took a back slot), shuffle forward into it.
        let occupiedBelow = 0
        for (const q of people) {
          const qa = q.agent
          if (
            qa &&
            q !== p &&
            qa.dir === a.dir &&
            qa.doorZ === a.doorZ &&
            (qa.mode === 'queue' || (qa.mode === 'walk' && qa.path[qa.wp]?.tag === 'queue')) &&
            qa.slot < a.slot
          ) {
            occupiedBelow++
          }
        }
        if (occupiedBelow < a.slot) {
          a.slot = occupiedBelow
          const sp = queueSlotPos(a.dir, a.doorZ, a.slot)
          a.mode = 'walk'
          a.path = [{ x: sp.x, y: 0, z: sp.z, tag: 'queue', sp: 1.0 }]
          a.wp = 0
        } else if (a.boardAt > 0 && elapsed >= a.boardAt && doorPassable(door)) {
          // Board: straight through the PSD/train door gap on the door
          // axis, feet stepping up to the train floor (y=0.04).
          a.mode = 'board'
          a.boardAt = -1
          a.path = [
            { x: plat.psdX + away * 0.18, y: 0, z: a.doorZ, sp: 1.3 },
            { x: plat.insideX, y: TRAIN_FLOOR_Y, z: a.doorZ, sp: 1.3, tag: 'board' }
          ]
          a.wp = 0
          // Queue shuffles one slot forward behind the boarder (including
          // people still walking to their slot, so slots never duplicate).
          for (const q of people) {
            const qa = q.agent
            if (
              qa &&
              qa.dir === a.dir &&
              qa.doorZ === a.doorZ &&
              qa.slot > a.slot &&
              (qa.mode === 'queue' || (qa.mode === 'walk' && qa.path[qa.wp]?.tag === 'queue'))
            ) {
              qa.slot--
              const sp = queueSlotPos(qa.dir, qa.doorZ, qa.slot)
              qa.mode = 'walk'
              qa.path = [{ x: sp.x, y: 0, z: sp.z, tag: 'queue', sp: 1.0 }]
              qa.wp = 0
            }
          }
        } else {
          if (door < 0.2) a.boardAt = -1 // missed this train; wait for next
          else if (a.boardAt < 0 && doorPassable(door)) {
            // Arrived at the queue while the doors are already open.
            a.boardAt = elapsed + 0.35 + a.slot * 0.22
          }
          // Spring back to the queue slot (separation/visitor may displace)
          const home = queueSlotPos(a.dir, a.doorZ, a.slot)
          p.x += (home.x - p.x) * Math.min(1, dt * 1.4)
          p.z += (home.z - p.z) * Math.min(1, dt * 1.4)
          a.strideAmp += (0 - a.strideAmp) * Math.min(1, dt * 6)
          const approaching = door < 0.1 && density.nextIn[a.dir] > 0.2 && density.nextIn[a.dir] < 9.5
          if (approaching) {
            // Turn head (and shoulders a little) toward the incoming train:
            // Ben Thanh-bound arrives from +Z, Suoi Tien-bound from -Z.
            const lookZ = p.z + (a.dir === 'benThanh' ? 30 : -30)
            a.gazeYaw = Math.atan2(plat.psdX - p.x, lookZ - p.z)
            a.gazeW += (0.9 - a.gazeW) * Math.min(1, dt * 3)
            const shoulder = plat.faceYaw + Math.max(-0.5, Math.min(0.5, angDiff(a.gazeYaw, plat.faceYaw))) * 0.45
            p.ry = angLerp(p.ry, shoulder, dt * 2.2)
          } else if (door > 0.1) {
            a.gazeYaw = Math.atan2(plat.psdX - p.x, a.doorZ - p.z)
            a.gazeW += (0.85 - a.gazeW) * Math.min(1, dt * 3)
            p.ry = angLerp(p.ry, plat.faceYaw, dt * 3)
          } else {
            // Idle waiting: gentle look along the platform / at the PID
            a.gazeYaw = plat.faceYaw + Math.sin(elapsed * 0.32 + p.phase * 2.1) * 0.75
            a.gazeW += (0.35 - a.gazeW) * Math.min(1, dt * 2)
            p.ry = angLerp(p.ry, plat.faceYaw + Math.sin(elapsed * 0.21 + p.phase) * 0.14, dt * 1.6)
          }
        }
      }

      if (a.mode === 'walk' || a.mode === 'board') {
        const target0 = a.path[a.wp]
        const crossedPsd = away * (p.x - plat.psdX) < 0
        const insideTrain = away * (p.x - (plat.psdX - away * 0.38)) < -0.1
        if (a.mode === 'board' && !doorPassable(door) && !insideTrain) {
          // Doors closing on a boarder who has not reached the train:
          // step back to the queue slot instead of clipping the leaves.
          const home = queueSlotPos(a.dir, a.doorZ, a.slot)
          a.mode = 'walk'
          a.boardAt = -1
          a.path = [{ x: home.x, y: 0, z: home.z, tag: 'queue', sp: 0.9 }]
          a.wp = 0
        } else if (target0?.tag === 'alight' && !doorPassable(door) && crossedPsd) {
          // Alighter still inside / in the doorway as the doors close:
          // they stay on the train rather than walking through the PSD.
          if (insideTrain || a.pauseT > 0) {
            hideAgent(p, elapsed)
          } else {
            // In the PSD gap: hurry clear onto the platform.
            a.pauseT = 0
          }
        }
      }

      if (a.mode === 'walk' || a.mode === 'board') {
        if (a.pauseT > 0) {
          a.pauseT -= dt
          a.strideAmp += (0 - a.strideAmp) * Math.min(1, dt * 6)
        } else if (dt > 0 && a.wp < a.path.length) {
          const target = a.path[a.wp]
          const dx = target.x - p.x
          const dy = target.y - p.y
          const dz = target.z - p.z
          const dist = Math.hypot(dx, dy, dz)
          let sp = target.sp ?? p.speed
          const horiz = Math.hypot(dx, dz)
          let mx = horiz > 0.01 ? dx / horiz : 0
          let mz = horiz > 0.01 ? dz / horiz : 0
          const onFlightSeg = target.tag === 'esc' || target.tag === 'stair'
          // Slow down behind someone directly ahead (AFC lane, door, queue,
          // flight). On an escalator the belt sets the floor speed: a
          // standing rider cannot go slower than the belt.
          if (horiz > 0.01) {
            const floorSp = target.tag === 'esc' ? ESC_RIDE_SPEED : 0.22
            for (let j = 0; j < people.length; j++) {
              if (j === i) continue
              const q = people[j]
              const qx = q.zone === 'journey' ? q.x : rX[j]
              const qy = q.zone === 'journey' ? q.y : rY[j]
              const qz = q.zone === 'journey' ? q.z : rZ[j]
              if (Math.abs(qy - p.y) > 1.2) continue
              const ox = qx - p.x
              const oz = qz - p.z
              const od = Math.hypot(ox, oz)
              if (od > 0.01 && od < 0.62 && (ox * mx + oz * mz) / od > 0.72) {
                sp = Math.min(sp, floorSp)
                break
              }
              // Head-on / blocked ahead: sidestep right instead of grinding
              // to a frozen face-off (separation alone equilibrates).
              if (
                od > 0.01 &&
                od < 0.95 &&
                (ox * mx + oz * mz) / od > 0.55 &&
                !onFlightSeg &&
                target.tag !== 'board' &&
                target.tag !== 'alight' &&
                target.tag !== 'afc'
              ) {
                const perpX = -mz
                const perpZ = mx
                mx += perpX * 0.6
                mz += perpZ * 0.6
                const ml = Math.hypot(mx, mz) || 1
                mx /= ml
                mz /= ml
              }
            }
            // The visitor is a person too: slow and sidestep rather than
            // walking through them (separation alone shoved NPCs sideways
            // into PSD glass / cabinets).
            if (npcVisitorPos && Math.abs(npcVisitorPos.y - p.y) < 1.6 && !onFlightSeg) {
              const ox = npcVisitorPos.x - p.x
              const oz = npcVisitorPos.z - p.z
              const od = Math.hypot(ox, oz)
              if (od > 0.01 && od < 1.15 && (ox * mx + oz * mz) / od > 0.45) {
                sp = Math.min(sp, od < 0.65 ? 0.18 : 0.55)
                const sideSign = mx * oz - mz * ox >= 0 ? 1 : -1
                const perpX = -mz * sideSign
                const perpZ = mx * sideSign
                mx += perpX * 0.55
                mz += perpZ * 0.55
                const ml = Math.hypot(mx, mz) || 1
                mx /= ml
                mz /= ml
              }
            }
            // Steer around static obstacles ahead (columns, benches,
            // cabinets, counters) instead of grinding into them; the
            // post-separation clamp is the hard guarantee.
            if (!onFlightSeg && target.tag !== 'board' && target.tag !== 'alight') {
              for (const b of levelObstacles) {
                if (p.y + 1.5 < b.minY || p.y + 0.15 > b.maxY) continue
                if (b.w === 0.46 && b.d === 0.3 && Math.abs(Math.abs(b.z) - 24.5) < 0.01) continue
                const ox = b.x - p.x
                const oz = b.z - p.z
                const reach = Math.max(b.w, b.d) + 0.85
                const od2 = ox * ox + oz * oz
                if (od2 > reach * reach || od2 < 0.0001) continue
                const od = Math.sqrt(od2)
                const ahead = (ox * mx + oz * mz) / od
                if (ahead < 0.35) continue
                // Closest point on the box to the body.
                const cx = Math.max(b.x - b.w, Math.min(b.x + b.w, p.x))
                const cz = Math.max(b.z - b.d, Math.min(b.z + b.d, p.z))
                const gap = Math.hypot(p.x - cx, p.z - cz)
                if (gap > 0.72) continue
                const sideSign = mx * oz - mz * ox >= 0 ? -1 : 1
                const wgt = (0.72 - gap) * 1.6
                const perpX = -mz * sideSign
                const perpZ = mx * sideSign
                mx += perpX * wgt
                mz += perpZ * wgt
                const ml = Math.hypot(mx, mz) || 1
                mx /= ml
                mz /= ml
              }
            }
          }
          const step = Math.min(dist, sp * dt)
          if (dist > 0.001) {
            if (onFlightSeg || target.tag === 'board' || target.tag === 'alight') {
              // Flights and door thresholds: exact waypoint line, no steering.
              p.x += (dx / dist) * step
              p.z += (dz / dist) * step
            } else {
              const horizStep = Math.min(horiz, step * (horiz / dist))
              p.x += mx * horizStep
              p.z += mz * horizStep
            }
            p.y += (dy / dist) * step
          }
          groundSpeed = dt > 0 ? step / dt : 0
          // Stride phase from ground distance; on stairs one step per tread.
          if (target.tag === 'stair') {
            const run = Math.abs(p.z) > 30 ? 10 / 28 : 12 / 26
            a.stride += (step * (12 / Math.hypot(12, 5.4)) / run) * Math.PI
          } else {
            a.stride += step * 4.6
          }
          const ampTarget = target.tag === 'esc' ? 0 : target.tag === 'stair' ? 0.4 : 0.46
          a.strideAmp += (ampTarget - a.strideAmp) * Math.min(1, dt * 5)
          if (horiz > 0.05) p.ry = angLerp(p.ry, Math.atan2(dx, dz), dt * 7)
          a.gazeYaw = p.ry
          a.gazeW += (0.08 - a.gazeW) * Math.min(1, dt * 3)
          const arriveR =
            target.tag === 'esc' || target.tag === 'stair' || target.tag === 'queue' || target.tag === 'board' || target.tag === 'alight'
              ? 0.03
              : 0.1
          if (step >= dist - 1e-4 || dist < arriveR) {
            if (step >= dist - 1e-4) {
              p.x = target.x
              p.y = target.y
              p.z = target.z
            }
            if (target.pause) a.pauseT = target.pause
            a.wp++
            if (target.tag === 'queue') {
              a.mode = 'queue'
              // Keep a pending boardAt: queue members who shuffled forward
              // during boarding still catch this train on reaching the slot.
              if (doorFor(a.dir) < 0.2) a.boardAt = -1
            } else if (target.tag === 'board' || target.tag === 'exit') {
              hideAgent(p, elapsed)
            } else if (a.wp >= a.path.length) {
              hideAgent(p, elapsed) // safety: path exhausted
            }
          }
        }
      }

      // Feet on the treads: render height follows the actual tread surface
      // (stairSurfaceY / escalatorSurfaceY), not the floor-to-floor slope
      // line. The old constant +0.11 lift floated escalator riders ~12cm
      // above the treads and still sank stair walkers at tread edges.
      const segTag = a.path[a.wp]?.tag
      const onFlight = segTag === 'esc' || segTag === 'stair'
      let liftTarget = 0
      if (segTag === 'esc') liftTarget = (escalatorSurfaceY(p.z) ?? p.y) - p.y
      else if (segTag === 'stair') liftTarget = (stairSurfaceY(p.z) ?? p.y) - p.y
      a.surfaceLift += (liftTarget - a.surfaceLift) * Math.min(1, dt * 10)
      if (Math.abs(a.surfaceLift - liftTarget) < 0.002) a.surfaceLift = liftTarget
      rVisible[i] = (a.mode as AgentState['mode']) === 'hidden' ? 0 : 1
      rX[i] = p.x
      rY[i] = p.y + a.surfaceLift
      rZ[i] = p.z
      rRy[i] = p.ry
      rStrideAmp[i] = a.strideAmp
      rStridePhase[i] = a.stride
      rSpeed[i] = a.mode === 'queue' ? 0 : groundSpeed
      rFlight[i] = onFlight ? 1 : 0
      rGazeYaw[i] = a.gazeYaw
      rGazeW[i] = a.gazeW
    }

    // Separation: nobody walks through anybody else. Relaxation passes
    // over same-floor pairs (push capped by dt so the shove speed does not
    // depend on frame rate), plus a keep-clear bubble around the visitor.
    // On a flight only the lateral component applies: a z-push would speed
    // a standing escalator rider past the belt or shove them backwards.
    const sepCap = Math.min(0.09, 2.6 * dt)
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < people.length; i++) {
        if (!rVisible[i]) continue
        for (let j = i + 1; j < people.length; j++) {
          if (!rVisible[j] || Math.abs(rY[i] - rY[j]) > 1.3) continue
          let dx = rX[j] - rX[i]
          let dz = rZ[j] - rZ[i]
          let dist = Math.hypot(dx, dz)
          const qiMode = people[i].agent?.mode
          const qjMode = people[j].agent?.mode
          const minDist =
            (qiMode === 'queue') !== (qjMode === 'queue') ? 0.48 : 0.58
          if (dist >= minDist) continue
          if (dist < 0.001) {
            dx = Math.sin(people[i].phase * 7 + j)
            dz = Math.cos(people[i].phase * 7 + j)
            dist = 1
          }
          const qi = qiMode === 'queue' ? 0.35 : 1
          const qj = qjMode === 'queue' ? 0.35 : 1
          const push = Math.min(sepCap, ((minDist - dist) * 0.5) / Math.max(qi, qj))
          const nx = dx / dist
          const nz = dz / dist
          rX[i] -= nx * push * qi
          if (!rFlight[i]) rZ[i] -= nz * push * qi
          rX[j] += nx * push * qj
          if (!rFlight[j]) rZ[j] += nz * push * qj
        }
      }
    }
    if (npcVisitorPos) {
      const visCap = Math.min(0.07, 2.2 * dt)
      for (let i = 0; i < people.length; i++) {
        if (!rVisible[i] || Math.abs(rY[i] - npcVisitorPos.y) > 1.6) continue
        const dx = rX[i] - npcVisitorPos.x
        const dz = rZ[i] - npcVisitorPos.z
        const dist = Math.hypot(dx, dz)
        const keepClear = 0.95
        if (dist < keepClear && dist > 0.001) {
          const push = Math.min(visCap, keepClear - dist)
          rX[i] += (dx / dist) * push
          if (!rFlight[i]) rZ[i] += (dz / dist) * push
        }
      }
    }

    // Hard collision clamp for every visible body: static obstacles
    // (columns, benches, AFC cabinets, glass barriers, elevator shafts,
    // carts/tables...), PSD + train-wall planes, stair-well holes, and
    // zone edges (skybridge parapets, crosswalk kerbs). Separation and
    // the visitor bubble above can propose a position; this disposes.
    const psdLines: PsdLine[] = [
      { psdX: -4.23, wallX: -4.61, doorOpen: doors.doorOpenA },
      { psdX: -12.57, wallX: -12.19, doorOpen: doors.doorOpenB },
      { psdX: 4.23, wallX: 4.23, doorOpen: 0 }, // ke 1, closed
      { psdX: -21.03, wallX: -21.03, doorOpen: 0 } // ke 4, closed
    ]
    const wellHoles: [number, number, number, number][] = [
      // [minX, maxX, minZ, maxZ] platform slab holes (deck.ts)
      [-1.92, 1.92, 8.55, 20.5],
      [-1.92, 1.92, -20.5, -8.55],
      [-18.72, -14.88, -20.5, -8.55],
      [-17.72, -15.88, 8.55, 20.5],
      [-1.42, 1.42, -1.42, 1.42],
      [-18.22, -15.38, -1.42, 1.42]
    ]
    for (let i = 0; i < people.length; i++) {
      if (!rVisible[i]) continue
      const p = people[i]
      const prevX = rPrevX[i] === 0 && rPrevZ[i] === 0 ? rX[i] : rPrevX[i]
      const prevZ = rPrevX[i] === 0 && rPrevZ[i] === 0 ? rZ[i] : rPrevZ[i]
      if (!rFlight[i]) {
        ;[rX[i], rZ[i]] = pushOutOfObstacles(rX[i], rZ[i], rY[i], NPC_COLLIDER_RADIUS)
        ;[rX[i], rZ[i]] = pushOutOfObstacles(rX[i], rZ[i], rY[i], NPC_COLLIDER_RADIUS)
      }
      if (Math.abs(rY[i]) < 1.6) {
        for (const line of psdLines) {
          ;[rX[i], rZ[i]] = clampPsdLine(rX[i], rZ[i], prevX, NPC_COLLIDER_RADIUS, line, DOOR_ZS)
        }
        // Stair/elevator well holes: never be pushed over the void. Agents
        // legitimately entering/leaving a flight are exempt (rFlight, or
        // their target waypoint is the flight head inside the hole).
        const target = p.agent?.path[p.agent.wp]
        const headingToFlight =
          !!target && Math.abs(target.y) < 0.01 && Math.abs(Math.abs(target.z) - 8.6) < 0.01
        if (!rFlight[i] && !headingToFlight && Math.abs(rY[i]) < 0.6) {
          for (const [hx0, hx1, hz0, hz1] of wellHoles) {
            const m = 0.18
            if (rX[i] > hx0 - m && rX[i] < hx1 + m && rZ[i] > hz0 - m && rZ[i] < hz1 + m) {
              const wasInside =
                prevX > hx0 - m && prevX < hx1 + m && prevZ > hz0 - m && prevZ < hz1 + m
              if (!wasInside) {
                // Push back out the side we came from.
                const dxL = Math.abs(rX[i] - (hx0 - m))
                const dxR = Math.abs(hx1 + m - rX[i])
                const dzB = Math.abs(rZ[i] - (hz0 - m))
                const dzT = Math.abs(hz1 + m - rZ[i])
                const mm = Math.min(dxL, dxR, dzB, dzT)
                if (mm === dxL) rX[i] = hx0 - m
                else if (mm === dxR) rX[i] = hx1 + m
                else if (mm === dzB) rZ[i] = hz0 - m
                else rZ[i] = hz1 + m
              }
            }
          }
        }
      }
      if (p.zone === 'skybridge') {
        // Parapets at z=-14.2+-1.85; keep the body inside the deck.
        rZ[i] = Math.max(-15.62, Math.min(-12.78, rZ[i]))
      } else if (p.zone === 'crosswalk') {
        // Stay inside the zebra band (z=-16.2..-12.2) while crossing.
        if (rX[i] > 13.6 && rX[i] < 29.6) rZ[i] = Math.max(-15.95, Math.min(-12.45, rZ[i]))
      }
      rPrevX[i] = rX[i]
      rPrevZ[i] = rZ[i]
    }

    // Write separation/clamp back into journey agents so they steer from
    // the resolved position next frame instead of snapping back.
    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      if (p.zone === 'journey' && rVisible[i]) {
        p.x = rX[i]
        p.z = rZ[i]
        // On a flight, pushes must not shove a passenger sideways off the
        // treads into the balustrade: keep them within their lane (flight
        // half-width 0.78, lane offset 0.26, body radius 0.32). The G
        // stair is wider (half-width 1.4, lane offset 0.72).
        const a = p.agent
        const target = a?.path[a.wp]
        if (target && (target.tag === 'esc' || target.tag === 'stair')) {
          const lim = Math.abs(p.z) > 30 ? 0.34 : 0.18
          p.x = Math.max(target.x - lim, Math.min(target.x + lim, p.x))
          rX[i] = p.x
          rPrevX[i] = p.x
        }
      }
    }
    // Full rigged models for the nearest visible passengers; the write
    // loop below hides the instanced body of anyone claimed.
    let claimedPeople: Set<string> = new Set()
    if (peopleModels.ready && npcVisitorPos) {
      const claims: PeopleClaim[] = []
      for (let i = 0; i < people.length; i++) {
        if (!rVisible[i]) continue
        const walking = rStrideAmp[i] > 0.01
        claims.push({
          id: `npc-${i}`,
          x: rX[i],
          y: rY[i],
          z: rZ[i],
          ry: rRy[i],
          speed: Math.max(0.2, rSpeed[i]),
          pose: walking ? 'walk' : 'idle',
          seed: i * 7 + 3,
          scale: people[i].scale
        })
      }
      claimedPeople = peopleModels.resolve(
        claims,
        npcVisitorPos.x,
        npcVisitorPos.y,
        npcVisitorPos.z
      )
      peopleModels.update(dt)
    }

    // Publish colliders for the visitor-collision lane.
    npcColliders.length = 0
    for (let i = 0; i < people.length; i++) {
      if (!rVisible[i]) continue
      const c = npcColliderPool[npcColliders.length]
      c.position.set(rX[i], rY[i], rZ[i])
      npcColliders.push(c)
    }

    for (let i = 0; i < people.length; i++) {
      const p = people[i]
      const px = rX[i]
      const py = rY[i]
      const pz = rZ[i]
      const ry = rRy[i]
      const strideAmp = rStrideAmp[i]
      const stridePhase = rStridePhase[i]
      const walking = strideAmp > 0.01
      const bob = walking
        ? Math.abs(Math.sin(stridePhase)) * 0.028
        : Math.sin(elapsed * 1.7 + p.phase) * 0.0035
      const hipRoll = walking ? Math.cos(stridePhase) * 0.025 : Math.sin(elapsed * 0.6 + p.phase) * 0.018

      dummy.position.set(px, py + bob, pz)
      dummy.rotation.set(walking ? 0.04 : 0.015, ry, hipRoll)
      dummy.scale.setScalar(rVisible[i] && !claimedPeople.has(`npc-${i}`) ? p.scale : 0.0001)
      dummy.updateMatrix()
      personRoot.copy(dummy.matrix)

      personTorsoMesh.setMatrixAt(i, personRoot)

      // Head gaze: journey passengers look at the train/doors/PID; ambient
      // people keep the gentle glance-around.
      const headLookY =
        rGazeW[i] > 0.01
          ? Math.max(-1.15, Math.min(1.15, angDiff(rGazeYaw[i], ry))) * rGazeW[i] +
            0.03 * Math.sin(elapsed * 0.9 + p.phase)
          : walking
            ? 0.03 * Math.sin(stridePhase * 0.5)
            : 0.2 * Math.sin(elapsed * 0.55 + p.phase)
      const headTiltX = walking ? 0 : 0.04 * Math.cos(elapsed * 0.8 + p.phase)
      localRot.makeRotationFromEuler(tmpEuler.set(headTiltX, headLookY, -hipRoll * 0.6))
      headMat.multiplyMatrices(personRoot, localRot)

      if (p.headKind === 'short') personHeadShortMesh.setMatrixAt(p.headSlot, headMat)
      else if (p.headKind === 'long') personHeadLongMesh.setMatrixAt(p.headSlot, headMat)
      else personHeadCapMesh.setMatrixAt(p.headSlot, headMat)

      if (p.hasNonLa) personNonLaMesh.setMatrixAt(p.nonLaSlot, headMat)
      if (p.bagSlot >= 0) personBagMesh.setMatrixAt(p.bagSlot, personRoot)

      // 4-Joint Kinematics (Three.js +X rotation swings limb backward, -X forward!)
      const sL = walking ? Math.sin(stridePhase) : 0
      const thighAngleL = walking ? -strideAmp * sL : -0.04
      const thighAngleR = walking ? strideAmp * sL : 0.05
      const kneeFlexL = walking
        ? Math.max(0.05, 0.52 * strideAmp * (0.55 + 0.45 * Math.cos(stridePhase - 0.75)))
        : 0.04
      const kneeFlexR = walking
        ? Math.max(0.05, 0.52 * strideAmp * (0.55 - 0.45 * Math.cos(stridePhase - 0.75)))
        : 0.09

      // Arms swing opposite to legs with natural forward elbow bend (-elbowFlex around X)
      const upperArmL = walking ? strideAmp * 0.62 * sL : -0.06 + 0.03 * Math.sin(elapsed * 0.9 + p.phase)
      const upperArmR = walking ? -strideAmp * 0.62 * sL : 0.04 - 0.03 * Math.sin(elapsed * 0.9 + p.phase)
      const elbowBendL = walking ? Math.max(0.22, 0.36 - upperArmL * 0.45) : 0.36 + (i % 3) * 0.08
      const elbowBendR = walking ? Math.max(0.22, 0.36 - upperArmR * 0.45) : 0.42 - (i % 2) * 0.1

      // Left Upper Arm -> Forearm
      jointA.makeRotationFromEuler(tmpEuler.set(upperArmL, 0, -0.06)).setPosition(0.172, 1.335, 0.005)
      worldA.multiplyMatrices(personRoot, jointA)
      personUpperArmLMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(-elbowBendL, 0, 0.04)).setPosition(0, -0.25, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personForearmLMesh.setMatrixAt(i, worldB)

      // Right Upper Arm -> Forearm
      jointA.makeRotationFromEuler(tmpEuler.set(upperArmR, 0, 0.06)).setPosition(-0.172, 1.335, 0.005)
      worldA.multiplyMatrices(personRoot, jointA)
      personUpperArmRMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(-elbowBendR, 0, -0.04)).setPosition(0, -0.25, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personForearmRMesh.setMatrixAt(i, worldB)

      // Left Thigh -> Knee/Shin/Sneaker
      jointA.makeRotationFromEuler(tmpEuler.set(thighAngleL, 0, 0)).setPosition(0.088, 0.84, 0)
      worldA.multiplyMatrices(personRoot, jointA)
      personThighLMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(kneeFlexL, 0, 0)).setPosition(0, -0.39, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personShinLMesh.setMatrixAt(i, worldB)

      // Right Thigh -> Knee/Shin/Sneaker
      jointA.makeRotationFromEuler(tmpEuler.set(thighAngleR, 0, 0)).setPosition(-0.088, 0.84, 0)
      worldA.multiplyMatrices(personRoot, jointA)
      personThighRMesh.setMatrixAt(i, worldA)

      jointB.makeRotationFromEuler(tmpEuler.set(kneeFlexR, 0, 0)).setPosition(0, -0.39, 0)
      worldB.multiplyMatrices(worldA, jointB)
      personShinRMesh.setMatrixAt(i, worldB)
    }

    personHeadShortMesh.instanceMatrix.needsUpdate = true
    personHeadLongMesh.instanceMatrix.needsUpdate = true
    personHeadCapMesh.instanceMatrix.needsUpdate = true
    personTorsoMesh.instanceMatrix.needsUpdate = true
    personUpperArmLMesh.instanceMatrix.needsUpdate = true
    personUpperArmRMesh.instanceMatrix.needsUpdate = true
    personForearmLMesh.instanceMatrix.needsUpdate = true
    personForearmRMesh.instanceMatrix.needsUpdate = true
    personThighLMesh.instanceMatrix.needsUpdate = true
    personThighRMesh.instanceMatrix.needsUpdate = true
    personShinLMesh.instanceMatrix.needsUpdate = true
    personShinRMesh.instanceMatrix.needsUpdate = true
    personBagMesh.instanceMatrix.needsUpdate = true
    personNonLaMesh.instanceMatrix.needsUpdate = true
  }

  update(0, { doorOpenA: 0, doorOpenB: 0 })
  lightMaterials(group, probes, true)

  return Object.assign(update, {
    setVisitorPosition: setNpcVisitorPosition,
    getColliders: getNpcColliders
  })
}
