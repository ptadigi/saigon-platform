import * as T from 'three'
import { isMobile } from './device'
import { random } from './parts'
import { groundY } from './cityStreet'

// ---------------------------------------------------------------------------
// Real-geometry city from OpenStreetMap (scripts/osm_build.py): roads,
// building footprints, water, parks and rail within a true 5 km radius of
// Tan Cang station, 1 model unit = 1 real metre, no radial compression.
// Static file public/data/osm-city.json.gz, fetched once at boot; the page
// never calls OSM. Data (c) OpenStreetMap contributors, ODbL 1.0 —
// attribution is shown in the guide panel and README.
//
// Model axes match the station: +z along the metro axis toward Suoi Tien
// (real bearing 81.6 deg), +x toward Nguyen Huu Canh / Vinhomes. The
// hand-built near field is kept clear in the data build, so this layer
// starts where the detailed station surroundings end.
//
// Everything merges into one mesh per material (~9 draw calls). Mobile
// LOD drops small far buildings and minor roads; ?city=low|high overrides.
// ---------------------------------------------------------------------------

export type OsmCityStats = {
  buildings: number
  roadWays: number
  triangles: number
  drawCalls: number
}

type OsmData = {
  meta: { counts: Record<string, number> }
  buildings: number[][] // [height*10, seed, area, x2,z2,...]
  roads: number[][] // [class, width*2, bridge, x2,z2,...]
  water: number[][]
  parks: number[][]
  rail: number[][]
}

const BASE_Y = groundY - 0.2

class Bucket {
  pos: number[] = []
  norm: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []

  private vert(p: [number, number, number], n: [number, number, number], u: number, v: number, c: T.Color) {
    this.pos.push(p[0], p[1], p[2])
    this.norm.push(n[0], n[1], n[2])
    this.uv.push(u, v)
    this.col.push(c.r, c.g, c.b)
    return this.pos.length / 3 - 1
  }

  quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    color: T.Color,
    uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  ) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    const n: [number, number, number] = [nx, ny, nz]
    const i0 = this.vert(a, n, uvs[0][0], uvs[0][1], color)
    const i1 = this.vert(b, n, uvs[1][0], uvs[1][1], color)
    const i2 = this.vert(c, n, uvs[2][0], uvs[2][1], color)
    const i3 = this.vert(d, n, uvs[3][0], uvs[3][1], color)
    this.idx.push(i0, i1, i2, i0, i2, i3)
  }

  tri(a: [number, number, number], b: [number, number, number], c: [number, number, number], color: T.Color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    const n: [number, number, number] = [nx, ny, nz]
    const i0 = this.vert(a, n, 0.03, 0.97, color)
    const i1 = this.vert(b, n, 0.03, 0.97, color)
    const i2 = this.vert(c, n, 0.03, 0.97, color)
    this.idx.push(i0, i1, i2)
  }

  /** Ribbon along a polyline; y may vary per point (bridge decks). */
  ribbon(pts: [number, number][], width: number, y: number | number[], color: T.Color) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i]
      const [x1, z1] = pts[i + 1]
      const dx = x1 - x0, dz = z1 - z0
      const len = Math.hypot(dx, dz) || 1
      const px = (-dz / len) * (width / 2)
      const pz = (dx / len) * (width / 2)
      const ex = (dx / len) * width * 0.3
      const ez = (dz / len) * width * 0.3
      const y0 = Array.isArray(y) ? y[i] : y
      const y1 = Array.isArray(y) ? y[i + 1] : y
      this.quad(
        [x0 - px - ex, y0, z0 - pz - ez],
        [x0 + px - ex, y0, z0 + pz - ez],
        [x1 + px + ex, y1, z1 + pz + ez],
        [x1 - px + ex, y1, z1 - pz + ez],
        color
      )
    }
  }

  /** Vertical side skirt under an elevated ribbon edge pair. */
  skirt(pts: [number, number][], width: number, yTop: number[], depth: number, color: T.Color) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i]
        const [x1, z1] = pts[i + 1]
        const dx = x1 - x0, dz = z1 - z0
        const len = Math.hypot(dx, dz) || 1
        const px = (-dz / len) * (width / 2) * side
        const pz = (dx / len) * (width / 2) * side
        this.quad(
          [x0 + px, yTop[i] - depth, z0 + pz],
          [x1 + px, yTop[i + 1] - depth, z1 + pz],
          [x1 + px, yTop[i + 1], z1 + pz],
          [x0 + px, yTop[i], z0 + pz],
          color
        )
      }
    }
  }

  /** Extruded building footprint: facade walls + triangulated flat roof. */
  building(pts: [number, number][], h: number, wall: T.Color, roof: T.Color, uOff: number, vOff: number) {
    const y0 = BASE_Y
    const y1 = BASE_Y + h
    const n = pts.length
    // signed area decides winding so walls face outward
    let area = 0
    for (let i = 0; i < n; i++) {
      const [x1, z1] = pts[i]
      const [x2, z2] = pts[(i + 1) % n]
      area += x1 * z2 - x2 * z1
    }
    const flip = area > 0
    for (let i = 0; i < n; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.4) continue
      const uSpan = len / 12
      const vH = h / 12.4
      const uvs: [number, number][] = [
        [uOff, vOff],
        [uOff + uSpan, vOff],
        [uOff + uSpan, vOff + vH],
        [uOff, vOff + vH]
      ]
      if (flip) {
        this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], wall, uvs)
      } else {
        this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], wall, uvs)
      }
    }
    for (const [i0, i1, i2] of earClip(pts)) {
      const a: [number, number, number] = [pts[i0][0], y1, pts[i0][1]]
      const b: [number, number, number] = [pts[i1][0], y1, pts[i1][1]]
      const c: [number, number, number] = [pts[i2][0], y1, pts[i2][1]]
      if (flip) this.tri(a, c, b, roof)
      else this.tri(a, b, c, roof)
    }
  }

  /** Flat triangulated polygon (water / park). */
  flatPoly(pts: [number, number][], y: number, color: T.Color) {
    let area = 0
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i]
      const [x2, z2] = pts[(i + 1) % pts.length]
      area += x1 * z2 - x2 * z1
    }
    for (const [i0, i1, i2] of earClip(pts)) {
      const a: [number, number, number] = [pts[i0][0], y, pts[i0][1]]
      const b: [number, number, number] = [pts[i1][0], y, pts[i1][1]]
      const c: [number, number, number] = [pts[i2][0], y, pts[i2][1]]
      if (area > 0) this.tri(a, c, b, color)
      else this.tri(a, b, c, color)
    }
  }

  beam(a: [number, number, number], b: [number, number, number], width: number, thick: number, color: T.Color) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz) || 1
    const ux = dx / len, uy = dy / len, uz = dz / len
    let sx = -uz, sz = ux
    const sl = Math.hypot(sx, sz)
    if (sl < 0.01) { sx = 1; sz = 0 } else { sx /= sl; sz /= sl }
    const hw = width / 2, ht = thick / 2
    const tx = uy * sz, ty = uz * sx - ux * sz, tz = -uy * sx
    const corner = (p: [number, number, number], s: number, t: number): [number, number, number] => [
      p[0] + sx * s * hw + tx * t * ht,
      p[1] + ty * t * ht,
      p[2] + sz * s * hw + tz * t * ht
    ]
    this.quad(corner(a, -1, 1), corner(a, 1, 1), corner(b, 1, 1), corner(b, -1, 1), color)
    this.quad(corner(a, 1, -1), corner(a, -1, -1), corner(b, -1, -1), corner(b, 1, -1), color)
    this.quad(corner(a, 1, 1), corner(a, 1, -1), corner(b, 1, -1), corner(b, 1, 1), color)
    this.quad(corner(a, -1, -1), corner(a, -1, 1), corner(b, -1, 1), corner(b, -1, -1), color)
  }

  tree(x: number, z: number, h: number, trunk: T.Color, leaf: T.Color, rnd: () => number) {
    const tw = 0.32
    const y0 = BASE_Y
    this.quad([x - tw / 2, y0, z + tw / 2], [x + tw / 2, y0, z + tw / 2],
      [x + tw / 2, y0 + h * 0.45, z + tw / 2], [x - tw / 2, y0 + h * 0.45, z + tw / 2], trunk)
    const cy = BASE_Y + h * 0.68
    const r = h * 0.36 * (0.85 + rnd() * 0.4)
    const top: [number, number, number] = [x, cy + r * 0.95, z]
    const bot: [number, number, number] = [x, cy - r * 0.8, z]
    const ring: [number, number, number][] = []
    const rot = rnd() * Math.PI
    for (let k = 0; k < 6; k++) {
      const a = rot + (k / 6) * Math.PI * 2
      ring.push([x + Math.cos(a) * r, cy + (rnd() - 0.5) * r * 0.25, z + Math.sin(a) * r])
    }
    for (let k = 0; k < 6; k++) {
      this.tri(ring[k], ring[(k + 1) % 6], top, leaf)
      this.tri(ring[(k + 1) % 6], ring[k], bot, leaf)
    }
  }

  build(mat: T.Material, name: string): T.Mesh {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.idx)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    const mesh = new T.Mesh(geo, mat)
    mesh.name = name
    mesh.castShadow = false
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    return mesh
  }

  get triangles() {
    return this.idx.length / 3
  }
}

/** Ear clipping for simple polygons (footprints, water, parks). */
function earClip(pts: [number, number][]): [number, number, number][] {
  const n = pts.length
  if (n < 3) return []
  let area = 0
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % n]
    area += x1 * z2 - x2 * z1
  }
  const sign = area >= 0 ? 1 : -1
  const idx = pts.map((_, i) => i)
  const tris: [number, number, number][] = []
  const cross = (a: number, b: number, c: number) =>
    (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) -
    (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0])
  const inTri = (p: number, a: number, b: number, c: number) => {
    const d1 = cross(a, b, p) * sign
    const d2 = cross(b, c, p) * sign
    const d3 = cross(c, a, p) * sign
    return d1 > 0 && d2 > 0 && d3 > 0
  }
  let guard = n * n * 2 + 10
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length]
      const b = idx[i]
      const c = idx[(i + 1) % idx.length]
      if (cross(a, b, c) * sign <= 0) continue
      let ear = true
      for (const p of idx) {
        if (p !== a && p !== b && p !== c && inTri(p, a, b, c)) {
          ear = false
          break
        }
      }
      if (ear) {
        tris.push([a, b, c])
        idx.splice(i, 1)
        clipped = true
        break
      }
    }
    if (!clipped) break
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]])
  else if (idx.length > 3) {
    // Degenerate/self-touching polygon: fan fallback so the roof still shows.
    for (let i = 1; i < idx.length - 1; i++) tris.push([idx[0], idx[i], idx[i + 1]])
  }
  return tris
}

function facadeTextures(rnd: () => number): { map: T.CanvasTexture; emissiveMap: T.CanvasTexture } {
  const S = 256
  const day = document.createElement('canvas')
  day.width = S; day.height = S
  const night = document.createElement('canvas')
  night.width = S; night.height = S
  const dc = day.getContext('2d')!
  const nc = night.getContext('2d')!
  dc.fillStyle = '#e9edee'
  dc.fillRect(0, 0, S, S)
  nc.fillStyle = '#000000'
  nc.fillRect(0, 0, S, S)
  dc.fillStyle = '#f4f4f2'
  dc.fillRect(0, 0, 14, 14)
  const cols = 4, rows = 4
  const cw = S / cols, ch = S / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue
      const x = c * cw + cw * 0.22
      const y = r * ch + ch * 0.2
      const w = cw * 0.56
      const h = ch * 0.58
      const lit = rnd()
      dc.fillStyle = lit < 0.34 ? '#8fa8b5' : lit < 0.58 ? '#aebfc7' : lit < 0.8 ? '#728b99' : '#5d7484'
      dc.fillRect(x, y, w, h)
      dc.fillStyle = 'rgba(255,255,255,0.35)'
      dc.fillRect(x, y, w, 3)
      if (lit < 0.3) {
        nc.fillStyle = rnd() < 0.78 ? '#ffb45e' : '#bcd8ff'
        nc.globalAlpha = 0.55 + rnd() * 0.45
        nc.fillRect(x, y, w, h)
        nc.globalAlpha = 1
      }
    }
  }
  const mk = (canvas: HTMLCanvasElement) => {
    const tex = new T.CanvasTexture(canvas)
    tex.wrapS = T.RepeatWrapping
    tex.wrapT = T.RepeatWrapping
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 16
    return tex
  }
  return { map: mk(day), emissiveMap: mk(night) }
}

const WALLS = [0xf2ead8, 0xe8e2d4, 0xdfe5e6, 0xf0d9a8, 0xe6c9b8, 0xc9d6dd, 0xd8cfc0, 0xe9eef0, 0xdcc7a0, 0xc4cdd2]
const ROOFS = [0x9a3b2e, 0xb0503c, 0xa85a3c, 0x8a4438, 0xc06a4a, 0x6b7178, 0x565d63, 0x7d8489, 0x33566e, 0x2c4a63, 0x46657a, 0x3f6350, 0x527a5c, 0x9aa0a2, 0xb8b0a0, 0xd8d2c4, 0x7a4a3a, 0x8c6a4a]
const TOWER_WALLS = [0xd6e2e8, 0xeef1f2, 0xe2ebef, 0xf2ecdd, 0xc9d9e2, 0xe8edef]
const LEAVES = [0x3e7a34, 0x4c8a3a, 0x356b2e, 0x5b9a44, 0x2f6128]

function pickSeed(seed: number, hexes: number[]): T.Color {
  const c = new T.Color(hexes[Math.abs(seed) % hexes.length])
  c.multiplyScalar(0.94 + ((seed * 7919) % 100) / 100 * 0.12)
  return c
}

const ptsOf = (arr: number[], from: number): [number, number][] => {
  const pts: [number, number][] = []
  for (let i = from; i + 1 < arr.length; i += 2) pts.push([arr[i] / 2, arr[i + 1] / 2])
  return pts
}

async function fetchData(url = 'data/osm-city.json.gz'): Promise<OsmData> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`osm data ${res.status}`)
  // Servers may already send Content-Encoding: gzip (fetch decodes), or
  // serve the .gz as a plain file (we decompress). Sniff the magic bytes.
  const buf = await res.arrayBuffer()
  const bytes = new Uint8Array(buf)
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
    return JSON.parse(await new Response(stream).text()) as OsmData
  }
  return JSON.parse(new TextDecoder().decode(buf)) as OsmData
}

export async function buildOsmCity(parent: T.Group): Promise<OsmCityStats> {
  const data = await fetchData()
  // Near layer (0-300 m standardisation first): real OSM footprints and
  // alleys inside the hand-built rect, minus exclusion rects around the
  // station / main roads / landmark towers (scripts/osm_near_build.py).
  // Optional: the far city still builds if this file is missing.
  try {
    const near = await fetchData('data/osm-near.json.gz')
    data.buildings.push(...near.buildings)
    data.roads.push(...near.roads)
    data.parks.push(...near.parks)
    data.water.push(...near.water)
  } catch { /* near layer optional */ }
  const rnd = random(20261219)
  const params = new URLSearchParams(location.search)
  const cityParam = params.get('city')
  const low = cityParam === 'low' || (cityParam !== 'high' && isMobile)

  const ground = new Bucket()
  const water = new Bucket()
  const parks = new Bucket()
  const roads = new Bucket()
  const glow = new Bucket()
  const buildings = new Bucket()
  const trees = new Bucket()
  const concrete = new Bucket()
  const cables = new Bucket()

  // Urban ground patchwork under everything: per-cell tones (residential
  // warm concrete, grey yards, green plots, bare earth) so the aerial
  // view reads as city blocks, not an empty sand disc. Radius layers:
  // fine 16 m cells inside 700 m (above the hand-field paving), 64 m
  // cells out to 5.25 km. Deterministic hash per cell, no imagery copied.
  const GROUND_TONES = [0x7e7a6e, 0x8a8574, 0x74705f, 0x918876, 0x6d7563,
    0x5f7052, 0x857662, 0x7a7d74, 0x97907e, 0x6b7065]
  const cellHash = (i: number, j: number) => {
    let h = (i * 374761393 + j * 668265263) | 0
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) >>> 0) / 4294967295
  }
  const inRiver = (x: number, z: number) =>
    (z > 104 && z < 266 && x > -420 && x < 450) || (x > 336 && z > -590 && z < 130)
  const patchGrid = (cell: number, radius: number, y: number) => {
    const n = Math.ceil(radius / cell)
    for (let i = -n; i < n; i++) {
      for (let j = -n; j < n; j++) {
        const cx = (i + 0.5) * cell
        const cz = (j + 0.5) * cell
        if (Math.hypot(cx, cz) > radius) continue
        if (y > groundY - 0.1 && inRiver(cx, cz)) continue
        const r = cellHash(i, j)
        const tone = GROUND_TONES[Math.floor(r * GROUND_TONES.length)]
        const col = new T.Color(tone).multiplyScalar(0.92 + cellHash(j, i) * 0.16)
        const x0 = i * cell, z0 = j * cell
        ground.quad([x0, y, z0], [x0, y, z0 + cell],
          [x0 + cell, y, z0 + cell], [x0 + cell, y, z0], col)
      }
    }
  }
  patchGrid(low ? 96 : 64, 5250, groundY - 0.62)
  patchGrid(16, 1150, groundY - 0.015)

  const waterCol = new T.Color(0x2f4f42)
  for (const w of data.water) {
    const pts = ptsOf(w, 0)
    if (pts.length >= 3) water.flatPoly(pts, groundY - 1.35, waterCol)
  }
  const PARK_TONES = [0x4e7d3e, 0x598a44, 0x43703a, 0x63944c, 0x527f46]
  const parkPolys: [number, number][][] = []
  let parkSeed = 0
  for (const p of data.parks) {
    const pts = ptsOf(p, 0)
    if (pts.length >= 3) {
      parks.flatPoly(pts, groundY - 0.12, pickSeed(parkSeed++ * 7, PARK_TONES))
      parkPolys.push(pts)
    }
  }

  // Roads: sidewalk underlay + median on major roads, asphalt ribbon,
  // night glow lines, elevated decks + piers/pylons on bridges.
  const asphalt = new T.Color(0x3c4045)
  const sidewalk = new T.Color(0x9aa0a2)
  const median = new T.Color(0x5d7d4e)
  const glowCol = new T.Color(0xffc98a)
  const deckCol = new T.Color(0xa8adb1)
  let roadWays = 0
  for (const r of data.roads) {
    const [cls, width2, bridge] = r
    const width = width2 / 2
    const pts = ptsOf(r, 3)
    if (pts.length < 2) continue
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length
    const mz = pts.reduce((s, p) => s + p[1], 0) / pts.length
    const dist = Math.hypot(mx, mz)
    if (low && cls >= 6 && dist > 2400) continue
    if (low && cls === 5 && dist > 3800) continue
    if (!low && cls === 7 && dist > 3200) continue
    roadWays++
    if (bridge) {
      // Deck height ramps up from the banks; named cable-stayed bridges
      // get a pylon + fan cables at the longest span point.
      const deckY = groundY + (bridge === 2 ? 11 : 7)
      // OSM splits bridges into many ways, so the deck stays at constant
      // height per way instead of ramping at every segment joint.
      const ys = pts.map(() => deckY)
      concrete.ribbon(pts, width + 1.2, ys, deckCol)
      concrete.skirt(pts, width + 1.2, ys, 1.6, deckCol)
      roads.ribbon(pts, width, ys.map(y => y + 0.06), asphalt)
      // piers every ~70 m where the deck is high
      let acc = 0
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        if (acc > 70 && ys[i] > groundY + 4) {
          acc = 0
          concrete.beam([pts[i][0], groundY - 2, pts[i][1]], [pts[i][0], ys[i] - 1.2, pts[i][1]],
            Math.min(width * 0.5, 9), 3, new T.Color(0x8d9296))
        }
      }
      const segLen = pts.reduce((s, p, i) => i === 0 ? 0 :
        s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]), 0)
      if (bridge === 2 && segLen > 170) {
        const mid = pts[Math.floor(pts.length / 2)]
        const top: [number, number, number] = [mid[0], deckY + 62, mid[1]]
        concrete.beam([mid[0], groundY - 2, mid[1]], top, 4.2, 3.2, new T.Color(0xb4b9bd))
        const cableCol = new T.Color(0xd8dee2)
        for (let i = 1; i <= 8; i++) {
          const t = i / 9
          const anchor: [number, number, number] = [mid[0], deckY + 62 * (0.3 + 0.68 * t), mid[1]]
          for (const sgn of [1, -1]) {
            const j = Math.max(0, Math.min(pts.length - 1,
              Math.floor(pts.length / 2) + sgn * Math.round(t * pts.length * 0.42)))
            cables.beam(anchor, [pts[j][0], ys[j] + 0.6, pts[j][1]], 0.22, 0.22, cableCol)
          }
        }
      }
      glow.ribbon(pts, 0.7, ys.map(y => y + 1.0), glowCol)
      continue
    }
    if (cls <= 3) {
      roads.ribbon(pts, width + 5.5, groundY - 0.06, sidewalk)
      if (width >= 13) roads.ribbon(pts, 1.8, groundY + 0.045, median)
    } else if (cls <= 5) {
      roads.ribbon(pts, width + 2.4, groundY - 0.06, sidewalk)
    }
    roads.ribbon(pts, width, groundY + 0.03, asphalt)
    if (cls <= 3) {
      for (const side of [-1, 1]) {
        const off = side * (width / 2 - 1.4)
        const line = pts.map((p, i) => {
          const q = pts[Math.min(i + 1, pts.length - 1)]
          const s = pts[Math.max(i - 1, 0)]
          const dx = q[0] - s[0], dz = q[1] - s[1]
          const len = Math.hypot(dx, dz) || 1
          return [p[0] + (-dz / len) * off, p[1] + (dx / len) * off] as [number, number]
        })
        glow.ribbon(line, 0.7, groundY + 0.07, glowCol)
      }
    }
  }

  // Metro / rail viaducts.
  for (const r of data.rail) {
    const pts = ptsOf(r, 0)
    if (pts.length < 2) continue
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length
    const mz = pts.reduce((s, p) => s + p[1], 0) / pts.length
    if (Math.hypot(mx, mz) < 420) continue // near-field viaduct already built
    const ys = pts.map(() => groundY + 11.5)
    concrete.ribbon(pts, 9.5, ys, deckCol)
    concrete.skirt(pts, 9.5, ys, 1.8, deckCol)
    let acc = 0
    for (let i = 1; i < pts.length; i++) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      if (acc > 42) {
        acc = 0
        concrete.beam([pts[i][0], groundY - 0.5, pts[i][1]], [pts[i][0], groundY + 10, pts[i][1]],
          2.2, 2.2, new T.Color(0x9aa0a4))
      }
    }
  }

  // Buildings: true footprints, height from OSM tags where present.
  let buildingCount = 0
  for (const b of data.buildings) {
    const h = b[0] / 10
    const seed = b[1]
    const area = b[2]
    const pts = ptsOf(b, 3)
    if (pts.length < 3) continue
    {
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
      const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length
      const dist = Math.hypot(cx, cz)
      if (low) {
        if (area < 55 && dist > 1700) continue
        if (area < 95 && dist > 2900) continue
        if (area < 150 && dist > 4000) continue
      } else {
        if (area < 40 && dist > 2600) continue
        if (area < 70 && dist > 4000) continue
      }
    }
    {
      // Courtyard apron: slightly expanded footprint pad in yard tones,
      // so gaps between houses read as yards/alleys, not bare ground.
      const cx = pts.reduce((s2, p2) => s2 + p2[0], 0) / pts.length
      const cz = pts.reduce((s2, p2) => s2 + p2[1], 0) / pts.length
      const dist = Math.hypot(cx, cz)
      if (dist < (low ? 800 : 1400)) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (const [px, pz] of pts) {
          minX = Math.min(minX, px); maxX = Math.max(maxX, px)
          minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz)
        }
        const pad = 1.6
        const yard = pickSeed(seed * 17 + 3,
          [0xa8a294, 0x9a9584, 0x8f8a7c, 0x7d8471, 0x96876f, 0xb0a890])
        const ay = dist < 750 ? groundY - 0.008 : groundY - 0.5
        ground.quad([minX - pad, ay, minZ - pad], [minX - pad, ay, maxZ + pad],
          [maxX + pad, ay, maxZ + pad], [maxX + pad, ay, minZ - pad], yard)
      }
    }
    const tower = h >= 45
    const wall = pickSeed(seed, tower ? TOWER_WALLS : WALLS)
    const roof = pickSeed(seed * 31 + 7, tower ? [0x8b9297, 0x6e767d, 0xa7adb1] : ROOFS)
    buildings.building(pts, h, wall, roof, (seed % 4) * 0.25, ((seed >> 2) % 4) * 0.25)
    buildingCount++
  }

  // --- Near-layer density infill (0-300 m first, then 300 m-1 km) ---
  // OSM tags only ~160 buildings inside the near rect while satellite
  // reference shows dense shophouse fabric (Tan Cang quarter, Binh
  // Thanh). Fill residential blocks procedurally along the real OSM
  // alley network: jittered parcels that keep clear of real footprints,
  // roads, the station/main-road/landmark exclusion rects and the river.
  {
    const EXCLUDE: [number, number, number, number][] = [
      [-38, 38, -100, 100], [-22, 4, -570, 370], [-64, -22, -360, 500],
      [6, 38, -340, 130], [38, 82, -60, 70], [-132, -64, -155, 70],
      [78, 350, -450, 80], [-205, -88, -245, -115], [25, 190, -470, -310],
      [-5, 95, -500, -390], [-400, 430, 108, 262], [340, 430, -570, 120]
    ]
    const excluded = (x: number, z: number) =>
      EXCLUDE.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)
    // Spatial hash of real building centroids + road segments near field.
    const cell = 24
    const hash = new Map<string, [number, number][]>()
    const put = (x: number, z: number) => {
      const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`
      const arr = hash.get(k)
      if (arr) arr.push([x, z]); else hash.set(k, [[x, z]])
    }
    for (const b of data.buildings) {
      const pts = ptsOf(b, 3)
      if (pts.length < 3) continue
      const cx = pts.reduce((s2, p2) => s2 + p2[0], 0) / pts.length
      const cz = pts.reduce((s2, p2) => s2 + p2[1], 0) / pts.length
      if (Math.hypot(cx, cz) < 1500) put(cx, cz)
    }
    for (const r of data.roads) {
      const pts = ptsOf(r, 3)
      for (let i = 0; i < pts.length; i++) {
        if (Math.hypot(pts[i][0], pts[i][1]) < 1500) put(pts[i][0], pts[i][1])
        if (i > 0) {
          const [ax, az] = pts[i - 1]
          const [bx, bz] = pts[i]
          const steps = Math.floor(Math.hypot(bx - ax, bz - az) / 12)
          for (let k = 1; k < steps; k++) {
            const x = ax + (bx - ax) * k / steps
            const z = az + (bz - az) * k / steps
            if (Math.hypot(x, z) < 1500) put(x, z)
          }
        }
      }
    }
    const clearOf = (x: number, z: number, rad: number) => {
      const ci = Math.floor(x / cell), cj = Math.floor(z / cell)
      for (let i = ci - 1; i <= ci + 1; i++) {
        for (let j = cj - 1; j <= cj + 1; j++) {
          const arr = hash.get(`${i},${j}`)
          if (!arr) continue
          for (const [hx, hz] of arr) {
            if (Math.hypot(hx - x, hz - z) < rad) return false
          }
        }
      }
      return true
    }
    // Residential zones from satellite reference: dense shophouse fabric
    // north/west of the station (Tan Cang, Binh Thanh), sparser villas on
    // the Vinhomes edge and Thao Dien bank. [x0,x1,z0,z1,spacing,density]
    const ZONES: [number, number, number, number, number, number][] = [
      [-330, -130, -430, 100, 10.5, 0.92],   // Tan Cang / Binh Thanh west
      [-330, -70, -560, -150, 11.5, 0.85],   // north-west toward Pearl
      [-300, -70, 262, 430, 12, 0.7],        // Thao Dien bank west
      [40, 330, 262, 430, 13, 0.55],         // Thao Dien bank east
      [90, 310, -60, 100, 17, 0.4],          // Vinhomes villa edge (sparse)
      [-330, -140, -700, -430, 13, 0.75],    // 300 m-1 km west layer
      // 300 m-1.2 km ring: Binh Thanh / Tan Cang shophouse fabric north
      // and west (OSM tags only ~30 buildings per 200 m cell here while
      // satellite reference is dense housing), sparser toward the river.
      [-950, -330, -750, 120, 12.5, 0.88],   // Binh Thanh north-west
      [-700, -330, 120, 430, 14, 0.6],       // north-east toward river
      [-330, -70, -950, -560, 12.5, 0.85],   // west toward Van Thanh
      [-950, -500, -1200, -750, 15, 0.7]     // far west layer edge
    ]
    const cap = low ? 1700 : 4300
    let placed = 0
    for (const [x0, x1, z0, z1, spacing, density] of ZONES) {
      for (let gx = x0; gx < x1 && placed < cap; gx += spacing) {
        for (let gz = z0; gz < z1 && placed < cap; gz += spacing * 1.25) {
          if (rnd() > density) continue
          const x = gx + (rnd() - 0.5) * spacing * 0.55
          const z = gz + (rnd() - 0.5) * spacing * 0.55
          if (excluded(x, z) || inRiver(x, z)) continue
          if (!clearOf(x, z, 9.5)) continue
          const w = 5.5 + rnd() * 3.5
          const d = 9 + rnd() * 7
          const rot = (rnd() - 0.5) * 0.22 + (rnd() < 0.24 ? Math.PI / 2 : 0)
          const cos = Math.cos(rot), sin = Math.sin(rot)
          const corner = (lx: number, lz: number): [number, number] =>
            [x + lx * cos - lz * sin, z + lx * sin + lz * cos]
          const pts: [number, number][] = [
            corner(-w / 2, -d / 2), corner(w / 2, -d / 2),
            corner(w / 2, d / 2), corner(-w / 2, d / 2)
          ]
          const seed = Math.floor(rnd() * 997)
          const h = 6.5 + rnd() * rnd() * 15
          buildings.building(pts, h, pickSeed(seed, WALLS),
            pickSeed(seed * 31 + 7, ROOFS), (seed % 4) * 0.25, ((seed >> 2) % 4) * 0.25)
          placed++
          buildingCount++
          // Yard tree beside roughly every third house.
          if (rnd() < 0.34) {
            const tx = x + (rnd() - 0.5) * 14
            const tz = z + (rnd() - 0.5) * 14
            if (!excluded(tx, tz) && clearOf(tx, tz, 5)) {
              trees.tree(tx, tz, 5.5 + rnd() * 5,
                new T.Color(0x5b4636), pickSeed(seed * 13, LEAVES), rnd)
            }
          }
        }
      }
    }
    parent.userData.osmInfillHouses = placed
  }

  // Trees in parks (point-in-polygon scatter) and along major roads.
  const trunk = new T.Color(0x5b4636)
  const treeCap = low ? 3400 : 7500
  let treeCount = 0
  const inPoly = (x: number, z: number, pts: [number, number][]) => {
    let inside = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i]
      const [xj, zj] = pts[j]
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
    }
    return inside
  }
  const pathCol = new T.Color(0xb8b0a0)
  for (const pts of parkPolys) {
    if (treeCount >= treeCap) break
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const [x, z] of pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
    }
    const area = (maxX - minX) * (maxZ - minZ)
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2
    const distC = Math.hypot(cx, cz)
    // Walking paths through larger parks: two crossing ribbons sampled
    // inside the polygon so they never spill onto streets.
    if (area > 6000 && distC < 1600) {
      for (const ang of [0.4, 1.9]) {
        const dx = Math.cos(ang), dz = Math.sin(ang)
        const span = Math.hypot(maxX - minX, maxZ - minZ) / 2
        let run: [number, number][] = []
        const flush = () => {
          if (run.length > 1) parks.ribbon(run, 3.2, groundY - 0.04, pathCol)
          run = []
        }
        for (let t = -span; t <= span; t += 8) {
          const x = cx + dx * t, z = cz + dz * t
          if (inPoly(x, z, pts)) run.push([x, z]); else flush()
        }
        flush()
      }
    }
    // Dense multi-layer canopy: one tree per ~260 m2 near the station,
    // thinning with distance; per-park count (the old loop broke after
    // the first park because it tested the global treeCount).
    const density = distC < 700 ? 260 : distC < 1600 ? 520 : 1100
    const want = Math.min(low ? 260 : 520, Math.round(area / density))
    let placedHere = 0
    for (let i = 0; i < want * 3 && placedHere < want && treeCount < treeCap; i++) {
      const x = minX + rnd() * (maxX - minX)
      const z = minZ + rnd() * (maxZ - minZ)
      if (!inPoly(x, z, pts)) continue
      const h = 6.5 + rnd() * 6.5
      trees.tree(x, z, h, trunk, pickSeed(treeCount * 13, LEAVES), rnd)
      treeCount++
      placedHere++
      // Under-storey shrub/small tree beside roughly half the canopy trees.
      if (rnd() < 0.5 && treeCount < treeCap) {
        const sx = x + (rnd() - 0.5) * 7
        const sz = z + (rnd() - 0.5) * 7
        if (inPoly(sx, sz, pts)) {
          trees.tree(sx, sz, 3 + rnd() * 2.5, trunk,
            pickSeed(treeCount * 17, LEAVES), rnd)
          treeCount++
        }
      }
    }
  }

  const { map, emissiveMap } = facadeTextures(rnd)
  const buildingMat = new T.MeshStandardMaterial({
    map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.4,
    vertexColors: true, roughness: 0.86, metalness: 0.04
  })
  buildingMat.userData = { exteriorEmissive: true, cityFacade: true, noAtlas: true, farCity: 'buildings' }
  const groundMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 })
  groundMat.userData = { noAtlas: true, farCity: 'ground' }
  const waterMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.34 })
  waterMat.userData = { noAge: true, saigonRiver: true, noAtlas: true, farCity: 'water' }
  const parkMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
  parkMat.userData = { organic: true, noAtlas: true, farCity: 'ground' }
  const roadMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 })
  roadMat.userData = { noAtlas: true, farCity: 'roads' }
  const glowMat = new T.MeshStandardMaterial({
    vertexColors: true, color: 0xffe2b0, emissive: 0xffbe78,
    emissiveIntensity: 0.85, roughness: 0.5, metalness: 0
  })
  glowMat.userData = { exteriorEmissive: true, cityLamp: true, noAtlas: true, farCity: 'glow' }
  const treeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  treeMat.userData = { organic: true, sway: false, noAtlas: true, farCity: 'trees' }
  const concreteMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 })
  concreteMat.userData = { noAtlas: true, farCity: 'bridges' }
  const cableMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.55 })
  cableMat.userData = { noAtlas: true, farCity: 'cables' }

  const meshes: [Bucket, T.Material, string][] = [
    [ground, groundMat, 'OSM city ground'],
    [water, waterMat, 'OSM city water'],
    [parks, parkMat, 'OSM city parks'],
    [roads, roadMat, 'OSM city roads'],
    [buildings, buildingMat, 'OSM city buildings'],
    [trees, treeMat, 'OSM city trees'],
    [concrete, concreteMat, 'OSM bridges and viaducts'],
    [cables, cableMat, 'OSM bridge cables'],
    [glow, glowMat, 'OSM city night glow']
  ]
  let triangles = 0
  for (const [bucket, mat, name] of meshes) {
    if (bucket.triangles === 0) continue
    const mesh = bucket.build(mat, name)
    mesh.userData.farCity = mat.userData.farCity
    if (name === 'OSM city water') {
      mesh.userData.saigonRiver = true
      mesh.receiveShadow = false
    }
    if (name === 'OSM city trees' || name === 'OSM city night glow') mesh.receiveShadow = false
    parent.add(mesh)
    triangles += bucket.triangles
  }

  const stats: OsmCityStats = {
    buildings: buildingCount,
    roadWays,
    triangles,
    drawCalls: meshes.length
  }
  parent.userData.osmCityStats = stats
  return stats
}
