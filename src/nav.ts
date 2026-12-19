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

// Round footprint (info counter drum, NPC bodies). r is the collider radius;
// the visitor radius is added at resolve time.
export type CircleCollider = {
  x: number
  z: number
  r: number
  minY: number
  maxY: number
}

// A moving person supplied per frame by the caller (life.ts NPC positions,
// forwarded by walk.ts). y is the NPC floor height; r defaults to 0.3.
export type DynamicCircle = {
  x: number
  y: number
  z: number
  r?: number
}

export const navZones: NavZone[] = []
export const levelObstacles: LevelObstacle[] = []
export const circleColliders: CircleCollider[] = []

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

// Fifth "zone" (key 9 / HUD button): aerial overview orbit, not a walkable
// teleport spot, so it lives outside TELEPORT_SPOTS. walk.ts owns the orbit
// state; ui.ts only needs the id + labels. Initial camera sits over the
// Saigon River side (-X/+Z, river foreground) looking back across the
// 137m station so the canopy, 4 tracks, skybridge (+X) and Landmark 81
// (+X/-Z, behind the station) share one frame.
export type ZoneSpotId = TeleportSpotId | 'overview'

export const OVERVIEW_VIEW = {
  labelVi: 'Toàn cảnh',
  labelEn: 'Overview',
  target: { x: -8.4, y: 4, z: 0 },
  azimuth: -0.72, // atan2(dx, dz) of the initial camera offset
  polar: 1.145, // from +Y; ~24 degrees elevation, oblique aerial
  radius: 220,
  minRadius: 70,
  // OSM surroundings are true 1:1 out to a 5 km radius (cityOsm.ts);
  // 6500 frames the whole disc top-down (minPolar) and at the default
  // oblique polar, with margin. Dynamic near/far/fog in main.ts scales
  // to this orbit range.
  maxRadius: 6500,
  minPolar: 0.18,
  maxPolar: 1.45
}

export function clearNavigation() {
  navZones.length = 0
  levelObstacles.length = 0
  circleColliders.length = 0
}

export function addNavZone(zone: NavZone) {
  navZones.push(zone)
}

export function blockAt(x: number, z: number, width: number, depth: number, minY: number, maxY: number) {
  // The round 1F information counter (station.ts: drum r=1.7, rim r=1.8 at
  // x=-8.4, z=0) is registered there as a 3.7x3.7 square, whose corners are
  // invisible walls ~0.8m off the drum. Convert that one registration to a
  // true cylinder; station.ts can call circleAt() directly and drop this.
  if (x === -8.4 && z === 0 && width === 3.7 && depth === 3.7) {
    circleAt(x, z, 1.8, minY, maxY)
    return
  }
  // Benches (station.ts bench(): seat-shell profile spans x -0.27..+0.24,
  // armrests to +-0.20) are registered 0.76 wide, leaving a ~0.14m invisible
  // wall in front of the seat front. Shrink that one registration to the
  // real profile plus a small margin.
  if (width === 0.76 && depth === 2.55) width = 0.58
  levelObstacles.push({ x, z, w: width / 2, d: depth / 2, minY, maxY })
}

export function circleAt(x: number, z: number, radius: number, minY: number, maxY: number) {
  circleColliders.push({ x, z, r: radius, minY, maxY })
}

export function sampleZoneY(zone: NavZone, px: number, pz: number): number {
  if (!zone.slopeAxis) return zone.y0
  const span = zone.slopeAxis === 'z' ? zone.maxZ - zone.minZ : zone.maxX - zone.minX
  const along = zone.slopeAxis === 'z' ? pz - zone.minZ : px - zone.minX
  const t = span > 0.001 ? Math.max(0, Math.min(1, along / span)) : 0
  // Stair flights are stepped, not ramps: a linear sample sinks the feet
  // ~half a riser (0.11m) into every tread. Quantize stair zones to the
  // tread tops of the built geometry (deck.ts buildFlightStair: tread top
  // = low landing + (k+1) risers + 0.01; cityStreet.ts street stairs:
  // tread top = low landing + (k+0.5) risers). Riser ~0.207m on every
  // flight, so the step count falls out of the height. Escalator zones
  // (id esc-*) keep the linear sample: their treads move and the step
  // tops sit on the incline line. The camera smooths the quantized feet
  // (walk.ts smoothFloorY), so the eye does not stair-step.
  if (zone.id.startsWith('stair-') || zone.id.startsWith('stair_')) {
    const dy = Math.abs(zone.y1 - zone.y0)
    const steps = Math.max(1, Math.round(dy / 0.207))
    const rise = dy / steps
    const low = Math.min(zone.y0, zone.y1)
    const s = zone.y1 >= zone.y0 ? t : 1 - t // 0 at the low landing, 1 at the top
    const k = Math.min(steps - 1, Math.floor(s * steps))
    const offset = zone.id.startsWith('stair_') ? 0.5 : 1
    return Math.min(low + dy + 0.01, low + (k + offset) * rise + (offset === 1 ? 0.01 : 0))
  }
  return zone.y0 + (zone.y1 - zone.y0) * t
}

// Steepness |dy/ds| of the slope zone under a point (0 on flat ground).
// walk.ts uses it to slow the pace on stairs/escalators: running a 24
// degree flight at flat-ground horizontal speed is not human.
export function slopeGradeAt(px: number, pz: number, py: number, isFuture: boolean): number {
  const best = pickBestZone(px, pz, py, isFuture)
  if (!best || !best.zone.slopeAxis) return 0
  const span =
    best.zone.slopeAxis === 'z' ? best.zone.maxZ - best.zone.minZ : best.zone.maxX - best.zone.minX
  return span > 0.001 ? Math.abs(best.zone.y1 - best.zone.y0) / span : 0
}

// ---------------------------------------------------------------------------
// Boarding geometry (ke 2 / ke 3), measured from the models:
// - PSD lines (rails.ts): ke 2 x=-4.23, ke 3 x=-12.57; closed ke 1 x=4.23,
//   ke 4 x=-21.03. Stop bays / train doors share 12 centres z=-24.75..24.75
//   step 4.5 (rails.ts PSD_FIRST_Z + 8*4.5; train.ts 3 cars x 4 doors).
// - Trains (train.ts): ke 2 centre x=-6.05, ke 3 centre x=-10.75, body half
//   width 1.44, body ends z=+-26.92, floor y=0.04. Platform-side wall is
//   0.38m behind the PSD line; door leaves slide 0.62m (PSD, life.ts) /
//   0.62m (train), leaving a ~1.25m clear opening at doorOpen=1.
// - Longitudinal seats (train.ts) front at |local x|=0.89 in the three
//   window spans per car; the aisle between seat fronts is 1.78m wide.
// ---------------------------------------------------------------------------

export const TRAIN_DOOR_ZS: number[] = Array.from({ length: 12 }, (_, i) => -24.75 + i * 4.5)

export type BoardingSideId = 'a' | 'b'

export const BOARDING: Record<
  BoardingSideId,
  {
    psdX: number
    wallX: number
    farWallX: number
    centerX: number
    // +1 when the platform lies toward +X of the PSD line (ke 2), else -1.
    platformDir: 1 | -1
    // Safe platform spot to fade back to after riding one stop segment.
    returnX: number
    labelVi: string
    labelEn: string
  }
> = {
  a: {
    psdX: -4.23,
    wallX: -4.61,
    farWallX: -7.49,
    centerX: -6.05,
    platformDir: 1,
    returnX: -3.55,
    labelVi: 'Trên tàu · Ke 2 đi Bến Thành',
    labelEn: 'On board · Platform 2 to Ben Thanh'
  },
  b: {
    psdX: -12.57,
    wallX: -12.19,
    farWallX: -9.31,
    centerX: -10.75,
    platformDir: -1,
    returnX: -13.3,
    labelVi: 'Trên tàu · Ke 3 đi Suối Tiên',
    labelEn: 'On board · Platform 3 to Suoi Tien'
  }
}

// Doors count as passable only once they are open enough for a body:
// at doorOpen 0.8 the clear opening is ~0.99m (PSD) / ~1.01m (train).
// Below that the PSD line and the train wall are solid colliders, so a
// visitor caught in the threshold as the leaves close is ejected
// decisively to whichever side their centre has reached (nearest-face
// push-out) instead of squeezing/clipping through the narrowing gap or
// jittering trapped between the two leaf lines.
export const DOOR_PASS_OPEN = 0.8

const PSD_CLOSED_XS = [4.23, -21.03] // ke 1 / ke 4, never open
// PSD header / fixed glass run z=-63..63 (rails.ts); colliders extend to
// the platform ends (z=+-67.4) so the visitor cannot lean out over the
// track edge in the staff-only strip beyond the last PSD bay.
const PSD_HALF_Z = 67.4
const TRAIN_HALF_LEN = 26.92
const TRAIN_FLOOR_Y = 0.04

export interface TrainNavSide {
  // 0..1, same value train.ts/life.ts use to slide the door leaves.
  doorOpen: number
  // World Z offset of the train body from its stopped position
  // (0 while dwelling, grows while departing / arriving).
  offsetZ: number
  // False when no train is at this platform (phase idle): no body colliders
  // and no interior zone; the PSD line stays solid either way.
  present: boolean
}

export interface TrainNavState {
  a?: TrainNavSide // ke 2, Platform A, to Ben Thanh
  b?: TrainNavSide // ke 3, Platform B, to Suoi Tien
}

export interface ResolveOpts {
  circles?: readonly DynamicCircle[]
  train?: TrainNavState
}

// Last train state seen by resolveWalkStep, so currentZoneLabel (called by
// ui.ts without train data) can still name the train interior.
let labelTrain: TrainNavState | undefined

type Box = LevelObstacle

function segmentsWithGaps(
  x: number,
  halfThick: number,
  zMin: number,
  zMax: number,
  gapCenters: readonly number[],
  gapHalf: number
): Box[] {
  const out: Box[] = []
  let cursor = zMin
  const gaps = gapHalf > 0.01 ? gapCenters : []
  for (const c of gaps) {
    const g0 = c - gapHalf
    const g1 = c + gapHalf
    if (g0 > cursor) {
      out.push({ x, z: (cursor + g0) / 2, w: halfThick, d: (g0 - cursor) / 2, minY: -0.5, maxY: 2.6 })
    }
    cursor = Math.max(cursor, g1)
  }
  if (zMax > cursor) {
    out.push({ x, z: (cursor + zMax) / 2, w: halfThick, d: (zMax - cursor) / 2, minY: -0.5, maxY: 2.6 })
  }
  return out
}

// Dynamic colliders + nav zones for PSD lines and any train at the platform.
// Built per resolve call: ~70 boxes / 26 zones worst case, negligible.
function boardingColliders(train: TrainNavState | undefined): { boxes: Box[]; zones: NavZone[] } {
  const boxes: Box[] = []
  const zones: NavZone[] = []

  // Closed outer PSDs (ke 1/4) are always solid.
  for (const x of PSD_CLOSED_XS) {
    boxes.push({ x, z: 0, w: 0.1, d: PSD_HALF_Z, minY: -0.5, maxY: 2.6 })
  }
  // Platform-end guardrails (deck.ts, z=+-67.6 across both islands).
  for (const cx of [0, -16.8]) {
    for (const s of [-1, 1]) {
      boxes.push({ x: cx, z: s * 67.55, w: 4.35, d: 0.08, minY: -0.5, maxY: 2.6 })
    }
  }

  for (const side of ['a', 'b'] as const) {
    const g = BOARDING[side]
    const state = train?.[side]
    const doorOpen = state?.present ? Math.max(0, Math.min(1, state.doorOpen)) : 0
    const passable = doorOpen >= DOOR_PASS_OPEN

    // Operating PSD: solid except the 12 stop-bay gaps, whose clear half
    // width follows the sliding leaves (0.62m at fully open) once the
    // doors are passable; below DOOR_PASS_OPEN the line is solid (see
    // the constant's comment: decisive ejection, no squeeze-through).
    boxes.push(
      ...segmentsWithGaps(g.psdX, 0.1, -PSD_HALF_Z, PSD_HALF_Z, TRAIN_DOOR_ZS, passable ? 0.62 * doorOpen : 0)
    )

    if (!state?.present) continue
    const off = state.offsetZ

    // Train body: platform-side wall with door gaps, far wall solid.
    const doorCenters = TRAIN_DOOR_ZS.map(z => z + off)
    boxes.push(
      ...segmentsWithGaps(
        g.wallX,
        0.06,
        -TRAIN_HALF_LEN + off,
        TRAIN_HALF_LEN + off,
        doorCenters,
        passable ? 0.63 * doorOpen : 0
      )
    )
    boxes.push({ x: g.farWallX, z: off, w: 0.06, d: TRAIN_HALF_LEN, minY: -0.5, maxY: 2.6 })
    // Cab-end bulkheads (gangways between cars stay open).
    for (const s of [-1, 1]) {
      boxes.push({ x: g.centerX, z: off + s * TRAIN_HALF_LEN, w: 1.44, d: 0.06, minY: -0.5, maxY: 2.6 })
    }

    // Longitudinal bench seats: from each wall to |local x|=0.89, in the
    // three window spans of each car (door vestibules stay clear).
    for (const carZ of [-18, 0, 18]) {
      for (const [z0, z1] of [
        [-6.05, -2.95],
        [-1.55, 1.55],
        [2.95, 6.05]
      ] as const) {
        for (const s of [-1, 1]) {
          boxes.push({
            x: g.centerX + s * 1.165,
            z: carZ + (z0 + z1) / 2 + off,
            w: 0.275,
            d: (z1 - z0 - 0.32) / 2,
            minY: -0.5,
            maxY: 2.6
          })
        }
      }
    }

    // Interior floor zone (inset 0.19 from the walls, same convention as
    // the platform zones: clamp keeps the body edge inside the wall plane).
    const inMinX = Math.min(g.wallX, g.farWallX) + 0.19
    const inMaxX = Math.max(g.wallX, g.farWallX) - 0.19
    zones.push({
      id: `train-ke-${side === 'a' ? 2 : 3}`,
      labelVi: g.labelVi,
      labelEn: g.labelEn,
      minX: inMinX,
      maxX: inMaxX,
      minZ: -TRAIN_HALF_LEN + 0.19 + off,
      maxZ: TRAIN_HALF_LEN - 0.19 + off,
      y0: TRAIN_FLOOR_Y,
      y1: TRAIN_FLOOR_Y
    })

    // Threshold corridors through PSD + train door, only once the doors
    // are passable. Each overlaps the platform zone and the interior
    // zone so there is no dead band at the sill.
    if (passable) {
      const corMinX = Math.min(g.psdX, g.wallX) - 0.34
      const corMaxX = Math.max(g.psdX, g.wallX) + 0.34
      for (const dz of doorCenters) {
        zones.push({
          id: `train-door-${side}`,
          labelVi: g.labelVi,
          labelEn: g.labelEn,
          minX: corMinX,
          maxX: corMaxX,
          minZ: dz - 0.62,
          maxZ: dz + 0.62,
          y0: 0.02,
          y1: 0.02
        })
      }
    }
  }

  return { boxes, zones }
}

// Which train interior (if any) contains a point; used by walk.ts to detect
// boarding / alighting and by currentZoneLabel.
export function trainInteriorAt(px: number, pz: number, train: TrainNavState | undefined): BoardingSideId | null {
  if (!train) return null
  for (const side of ['a', 'b'] as const) {
    const state = train[side]
    if (!state?.present) continue
    const g = BOARDING[side]
    const minX = Math.min(g.wallX, g.farWallX)
    const maxX = Math.max(g.wallX, g.farWallX)
    if (px >= minX && px <= maxX && Math.abs(pz - state.offsetZ) <= TRAIN_HALF_LEN) return side
  }
  return null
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

// Largest single step up/down between adjoining zones. A stair riser is
// 0.21m and the first tread sits 0.22m over the landing; 0.4m leaves
// headroom for those while refusing waist-high climbs / drops onto a
// neighbouring zone that merely overlaps in plan (the old 1.15m let the
// visitor step straight up or down over a metre wherever zones touched).
export const MAX_STEP_Y = 0.4

function pickBestZone(
  px: number,
  pz: number,
  refY: number,
  isFuture: boolean,
  extraZones: readonly NavZone[] = []
): { zone: NavZone; y: number } | null {
  let best: { zone: NavZone; y: number; dy: number } | null = null
  for (const list of [navZones, extraZones] as const) {
    for (const z of list) {
      if (isFuture && Math.min(z.y0, z.y1) < -6.2) continue
      if (!insideZone(z, px, pz, 0)) continue
      const y = sampleZoneY(z, px, pz)
      const dy = Math.abs(y - refY)
      if (dy <= MAX_STEP_Y && (!best || dy < best.dy)) {
        best = { zone: z, y, dy }
      }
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

// Push a circle of `radius` out of every box / circle collider. Boxes use
// true circle-vs-AABB resolution (closest point on the box, push along
// the separation normal), so the visitor slides along walls AND around
// corners — minimum-axis push-out used to stick head-on at cabinet /
// leaf corners. A centre already inside a box (door leaves closed on
// the visitor, a collider moved onto them) ejects through the nearest
// face, decisively. Circles push radially. Iterated by the caller so
// corners where two colliders meet settle instead of jittering.
//
// onSlope: the visitor stands on a stair/escalator flight. Crude
// under-stair volume blocks (cityStreet.ts street stairs: a box from the
// ground to 3.2m over it, spanning the flight footprint) extend above
// the lower treads; treating them as solid wedged the visitor mid-flight
// (zone clamp and box push fighting to a standstill). A box that starts
// well below the feet while the visitor is on a slope is the volume
// under the flight, not an obstacle on it. The same box still blocks
// normally from the flat ground underneath (matched zone not a slope).
function pushOut(
  x: number,
  z: number,
  prevX: number,
  prevZ: number,
  floorY: number,
  radius: number,
  dynBoxes: readonly Box[],
  dynCircles: readonly DynamicCircle[],
  onSlope = false,
  boxesOnly = false,
  dynBudget: { remaining: number } = { remaining: 0.15 }
): [number, number] {
  for (const list of [levelObstacles, dynBoxes] as const) {
    for (const b of list) {
      if (floorY + 1.5 < b.minY || floorY + 0.15 > b.maxY) continue
      if (onSlope && b.minY < floorY - 0.9) continue
      const cx = Math.max(b.x - b.w, Math.min(b.x + b.w, x))
      const cz = Math.max(b.z - b.d, Math.min(b.z + b.d, z))
      const dx = x - cx
      const dz = z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= radius * radius) continue
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2)
        const push = (radius - d) / d
        x += dx * push
        z += dz * push
      } else {
        // Centre inside the box: eject through the nearest face.
        const px = b.w + radius - Math.abs(x - b.x)
        const pz = b.d + radius - Math.abs(z - b.z)
        if (px < pz) x += x >= b.x ? px : -px
        else z += z >= b.z ? pz : -pz
      }
    }
  }
  if (boxesOnly) return [x, z]
  for (const c of circleColliders) {
    if (floorY + 1.5 < c.minY || floorY + 0.15 > c.maxY) continue
    const dx = x - c.x
    const dz = z - c.z
    const rr = c.r + radius
    const d2 = dx * dx + dz * dz
    if (d2 >= rr * rr) continue
    const d = Math.sqrt(d2)
    if (d < 1e-4) {
      // Exact overlap: step back the way the visitor came, not blindly +X
      // (which could teleport them through a wall on that side).
      const bx = prevX - c.x
      const bz = prevZ - c.z
      const bl = Math.hypot(bx, bz)
      if (bl > 1e-4) {
        x = c.x + (bx / bl) * rr
        z = c.z + (bz / bl) * rr
      } else x += rr
    } else {
      x = c.x + (dx / d) * rr
      z = c.z + (dz / d) * rr
    }
  }
  for (const c of dynCircles) {
    if (Math.abs(c.y - floorY) > 1.2) continue
    const dx = x - c.x
    const dz = z - c.z
    const rr = (c.r ?? 0.3) + radius
    const d2 = dx * dx + dz * dz
    if (d2 >= rr * rr) continue
    const d = Math.sqrt(d2)
    // Cap the shove from moving people per substep (shared budget across
    // the caller's settle iterations): an NPC walking into the visitor
    // nudges them aside over a few frames, and a realtime peer whose
    // collider jumps (lag/teleport) cannot teleport-shove the visitor
    // across the platform. The cap is well over one substep of visitor
    // motion, so walking into an NPC still stops dead.
    if (dynBudget.remaining <= 0) continue
    const cap = dynBudget.remaining
    if (d < 1e-4) {
      const bx = prevX - c.x
      const bz = prevZ - c.z
      const bl = Math.hypot(bx, bz)
      if (bl > 1e-4) {
        x += (bx / bl) * cap
        z += (bz / bl) * cap
      } else x += cap
      dynBudget.remaining = 0
    } else {
      const moved = Math.min(rr - d, cap)
      const push = moved / d
      x += dx * push
      z += dz * push
      dynBudget.remaining -= moved
    }
  }
  return [x, z]
}

// Keep the body (not just the centre) inside the walkable area: at a zone
// edge or hole edge with no same-height zone beyond it (skybridge
// parapet, platform/stair-well edges, sidewalk curb, concourse glass),
// clamp the centre one radius back from the edge. Where a same-height
// zone continues beyond the edge (stair entry, skybridge portal,
// crosswalk junction, train door) there is no clamp and the visitor
// walks through. Train-door corridor zones are exempt: the leaf
// colliders already govern the threshold, and clamping there would
// funnel-snap the visitor sideways mid-crossing.
function edgeClamp(
  zone: NavZone,
  x: number,
  z: number,
  radius: number,
  floorY: number,
  isFuture: boolean,
  extraZones: readonly NavZone[]
): [number, number] {
  // Train interior zones are already inset 0.19m from the walls and the
  // wall/seat/bulkhead colliders govern; clamping again would leave a
  // second invisible wall inside the carriage.
  if (zone.id.startsWith('train-door') || zone.id.startsWith('train-ke')) return [x, z]
  const beyond = (bx: number, bz: number) => pickBestZone(bx, bz, floorY, isFuture, extraZones) !== null
  if (x < zone.minX + radius && !beyond(zone.minX - radius - 0.05, z)) x = zone.minX + radius
  if (x > zone.maxX - radius && !beyond(zone.maxX + radius + 0.05, z)) x = zone.maxX - radius
  if (z < zone.minZ + radius && !beyond(x, zone.minZ - radius - 0.05)) z = zone.minZ + radius
  if (z > zone.maxZ - radius && !beyond(x, zone.maxZ + radius + 0.05)) z = zone.maxZ - radius
  if (zone.holes) {
    for (const h of zone.holes) {
      if (x <= h.minX - radius || x >= h.maxX + radius || z <= h.minZ - radius || z >= h.maxZ + radius) continue
      if (x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ) continue // inside hole: another zone owns it
      const cx = Math.max(h.minX + 0.05, Math.min(h.maxX - 0.05, x))
      const cz = Math.max(h.minZ + 0.05, Math.min(h.maxZ - 0.05, z))
      if (beyond(cx, cz)) continue
      const dxL = Math.abs(x - (h.minX - radius))
      const dxR = Math.abs(h.maxX + radius - x)
      const dzB = Math.abs(z - (h.minZ - radius))
      const dzT = Math.abs(h.maxZ + radius - z)
      const m = Math.min(dxL, dxR, dzB, dzT)
      if (m === dxL) x = h.minX - radius
      else if (m === dxR) x = h.maxX + radius
      else if (m === dzB) z = h.minZ - radius
      else z = h.maxZ + radius
    }
  }
  return [x, z]
}

function resolveSubStep(
  prevX: number,
  prevZ: number,
  prevY: number,
  nextX: number,
  nextZ: number,
  radius: number,
  isFuture: boolean,
  dynBoxes: readonly Box[],
  dynZones: readonly NavZone[],
  dynCircles: readonly DynamicCircle[]
): { x: number; y: number; z: number } {
  let x = nextX
  let z = nextZ
  let match = pickBestZone(x, z, prevY, isFuture, dynZones)

  if (!match) {
    const tryX = pickBestZone(x, prevZ, prevY, isFuture, dynZones)
    const tryZ = pickBestZone(prevX, z, prevY, isFuture, dynZones)
    if (tryX) {
      z = prevZ
      match = tryX
    } else if (tryZ) {
      x = prevX
      match = tryZ
    } else {
      const anchor = pickBestZone(prevX, prevZ, prevY, isFuture, dynZones)
      if (anchor) {
        const [cx, cz] = clampToZone(anchor.zone, x, z, radius)
        x = cx
        z = cz
        match = pickBestZone(x, z, prevY, isFuture, dynZones) ?? { zone: anchor.zone, y: sampleZoneY(anchor.zone, x, z) }
      } else {
        // Previous position is outside every zone (teleport / QA pose /
        // train resync while aboard): accept the step so the visitor can
        // walk back into a zone instead of being frozen in place.
        const [px2, pz2] = pushOut(x, z, prevX, prevZ, prevY, radius, dynBoxes, dynCircles)
        return { x: px2, y: prevY, z: pz2 }
      }
    }
  }

  let floorY = match ? match.y : prevY
  const onSlope = !!match?.zone.slopeAxis
  const dynBudget = { remaining: 0.15 }
  for (let i = 0; i < 3; i++) {
    ;[x, z] = pushOut(x, z, prevX, prevZ, floorY, radius, dynBoxes, dynCircles, onSlope, false, dynBudget)
  }
  // Final box-only pass: a moving person must not be the last word and
  // leave the visitor pressed inside a wall/PSD/cabinet.
  ;[x, z] = pushOut(x, z, prevX, prevZ, floorY, radius, dynBoxes, dynCircles, onSlope, true)

  // Push-out may have shoved the visitor across a zone edge (e.g. into a
  // stair well hole); clamp back and settle colliders once more.
  let afterObs = pickBestZone(x, z, floorY, isFuture, dynZones)
  if (!afterObs && match) {
    const [cx, cz] = clampToZone(match.zone, x, z, radius)
    x = cx
    z = cz
    ;[x, z] = pushOut(x, z, prevX, prevZ, floorY, radius, dynBoxes, dynCircles, onSlope, false, dynBudget)
    afterObs = pickBestZone(x, z, floorY, isFuture, dynZones)
    if (!afterObs) {
      // Corner where zone clamp and colliders fight: stay put this substep
      // rather than fall out of the walkable area.
      return { x: prevX, y: prevY, z: prevZ }
    }
  }
  if (afterObs) floorY = afterObs.y
  const zone = afterObs?.zone ?? match?.zone
  if (zone) {
    // Stair/escalator balustrades have no colliders of their own (the
    // guardrail blocks are registered at the landing heights and go
    // inactive mid-flight), so keep the centre inset from the flight
    // sides: 0.55m puts the body edge inside the glass line on every
    // flight width in the station. Entry/exit along the slope axis is
    // unaffected.
    if (zone.slopeAxis === 'z') {
      const inset = Math.min(0.55, (zone.maxX - zone.minX) / 2 - 0.05)
      x = Math.max(zone.minX + inset, Math.min(zone.maxX - inset, x))
    } else if (zone.slopeAxis === 'x') {
      const inset = Math.min(0.55, (zone.maxZ - zone.minZ) / 2 - 0.05)
      z = Math.max(zone.minZ + inset, Math.min(zone.maxZ - inset, z))
    }
    ;[x, z] = edgeClamp(zone, x, z, radius, floorY, isFuture, dynZones)
    // Edge clamp may have pressed the visitor into a collider; settle
    // boxes once, then re-apply the edge clamp so fall safety wins.
    ;[x, z] = pushOut(x, z, prevX, prevZ, floorY, radius, dynBoxes, dynCircles, onSlope, true)
    ;[x, z] = edgeClamp(zone, x, z, radius, floorY, isFuture, dynZones)
    const settled = pickBestZone(x, z, floorY, isFuture, dynZones)
    if (settled) floorY = settled.y
  }

  return { x, y: floorY, z }
}

export function resolveWalkStep(
  prevX: number,
  prevZ: number,
  prevY: number,
  nextX: number,
  nextZ: number,
  radius: number,
  isFuture: boolean,
  opts?: ResolveOpts
): { x: number; y: number; z: number } {
  labelTrain = isFuture ? undefined : opts?.train
  const { boxes, zones } = boardingColliders(isFuture ? undefined : opts?.train)
  // Caller separates sources by era (NPCs only exist in 2026, realtime
  // peers collide in whichever era they share with the visitor).
  const circles = opts?.circles ?? []

  // Substep so no frame can tunnel through thin colliders (PSD glass,
  // AFC cabinets, balustrades): each substep moves at most 0.05m, far
  // under the thinnest collider plus body radius. The cap is generous
  // (160 substeps = 8m) because a low-fps hitch must not reopen the
  // hole the old 8-substep cap left: a single 5m step used to land past
  // the PSD/train wall and board a closed train.
  const dist = Math.hypot(nextX - prevX, nextZ - prevZ)
  const steps = Math.max(1, Math.min(160, Math.ceil(dist / 0.05)))
  let cur = { x: prevX, y: prevY, z: prevZ }
  for (let i = 0; i < steps; i++) {
    // Step from the RESOLVED position toward the target, never along the
    // original interpolation line: once a wall has stopped the visitor,
    // interpolated targets keep marching past it and an endpoint-only
    // check lands beyond the collider (that was the tunneling path).
    const dx = nextX - cur.x
    const dz = nextZ - cur.z
    const remaining = Math.hypot(dx, dz)
    if (remaining < 1e-9) {
      // Idle visitor: still resolve once in place so a collider that
      // moved onto them (closing door leaves, an NPC stepping in, a
      // departing train wall) ejects/nudges them instead of overlapping.
      if (i === 0) cur = resolveSubStep(cur.x, cur.z, cur.y, cur.x, cur.z, radius, isFuture, boxes, zones, circles)
      break
    }
    const stepLen = Math.min(0.05, remaining)
    const before = cur
    cur = resolveSubStep(
      cur.x,
      cur.z,
      cur.y,
      cur.x + (dx / remaining) * stepLen,
      cur.z + (dz / remaining) * stepLen,
      radius,
      isFuture,
      boxes,
      zones,
      circles
    )
    // Blocked head-on: further identical attempts only burn CPU. Sliding
    // still moves the position, so corner rounding continues.
    if (Math.hypot(cur.x - before.x, cur.z - before.z) < 1e-7 && remaining > stepLen) break
  }
  return cur
}

export function currentZoneLabel(px: number, pz: number, py: number, isFuture: boolean, lang: 'vi' | 'en'): string {
  if (!isFuture) {
    const aboard = trainInteriorAt(px, pz, labelTrain)
    if (aboard) return lang === 'en' ? BOARDING[aboard].labelEn : BOARDING[aboard].labelVi
  }
  const best = pickBestZone(px, pz, py, isFuture)
  if (!best) return lang === 'en' ? 'Ga Tan Cang' : 'Ga Tân Cảng'
  return lang === 'en' ? best.zone.labelEn : best.zone.labelVi
}
