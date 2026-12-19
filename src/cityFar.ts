import * as T from 'three'
import { isMobile } from './device'
import { random } from './parts'
import { groundY } from './cityStreet'

// ---------------------------------------------------------------------------
// Far city: dense 5 km-radius panorama around Tan Cang station.
//
// Geography is hand-authored in model space from public map reference
// (coordinates / relative positions only — no map tiles or imagery copied;
// see docs/DOI_CHIEU_GOOGLE_MAPS.md). Model axes: +z = NE (Thao Dien /
// across the river), -z = SW (Ben Thanh), +x = SE (Nguyen Huu Canh /
// Vinhomes / Thu Thiem), -x = NW (west Dien Bien Phu / Binh Thanh /
// Thanh Da). Real distances are radially compressed so a ~5 km radius fits
// inside the existing far plane (1400) and fog: the near field (<~450 m
// model) is untouched existing geometry, far districts sit at model radius
// ~450-985 representing roughly 1.2-5 km real (compression ~0.2-0.35).
// Building heights stay true-scale, matching the existing skyline.
//
// Everything is merged into one mesh per material (8 draw calls total):
// ground patches, river/canal water, road ribbons, night-glow ribbons/dots,
// buildings (vertex-coloured walls + roofs, canvas facade texture with an
// emissive window map for night), trees, bridge concrete, bridge cables.
// A private RNG keeps the existing near-field procedural layout unchanged.
// Density scales with device: mobile builds ~42% of the desktop blocks.
//
// District character follows the satellite reading (docs mục 10): Thao Dien
// interior is low villas/townhouses in gardens, towers only on the Vo Nguyen
// Giap / Tran Nao / Song Hanh frontages (Masteri Thao Dien + Vincom Mega
// Mall cluster, An Phu / An Khanh arterial stock); Thanh Da is dense low
// housing and old 5-storey slabs at the canal-neck entrance, greener and
// sparser toward Binh Quoi; Thu Thiem keeps a vacant grass core between the
// west-shore towers and Sala. Daytime facade glass stays blue-grey in the
// albedo; lit windows live only in the night emissive map.
// ---------------------------------------------------------------------------

type Pt = [number, number]

export type FarCityStats = {
  buildings: number
  towers: number
  trees: number
  triangles: number
  drawCalls: number
  density: number
}

const BASE_Y = groundY - 0.2 // far building base, just under near-field ground

// --- merged-geometry bucket -------------------------------------------------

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
    uvs: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ]
  ) {
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = d[0] - a[0]
    const vy = d[1] - a[1]
    const vz = d[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len
    ny /= len
    nz /= len
    const n: [number, number, number] = [nx, ny, nz]
    const i0 = this.vert(a, n, uvs[0][0], uvs[0][1], color)
    const i1 = this.vert(b, n, uvs[1][0], uvs[1][1], color)
    const i2 = this.vert(c, n, uvs[2][0], uvs[2][1], color)
    const i3 = this.vert(d, n, uvs[3][0], uvs[3][1], color)
    this.idx.push(i0, i1, i2, i0, i2, i3)
  }

  tri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    color: T.Color
  ) {
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = c[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len
    ny /= len
    nz /= len
    const n: [number, number, number] = [nx, ny, nz]
    const i0 = this.vert(a, n, 0.03, 0.97, color)
    const i1 = this.vert(b, n, 0.03, 0.97, color)
    const i2 = this.vert(c, n, 0.03, 0.97, color)
    this.idx.push(i0, i1, i2)
  }

  /** Flat horizontal quad (patch / road / water), CCW seen from above. */
  flat(cx: number, y: number, cz: number, w: number, d: number, ry: number, color: T.Color) {
    const cos = Math.cos(ry)
    const sin = Math.sin(ry)
    const corner = (lx: number, lz: number): [number, number, number] => [
      cx + lx * cos + lz * sin,
      y,
      cz - lx * sin + lz * cos
    ]
    this.quad(
      corner(-w / 2, -d / 2),
      corner(-w / 2, d / 2),
      corner(w / 2, d / 2),
      corner(w / 2, -d / 2),
      color
    )
  }

  ellipse(cx: number, y: number, cz: number, rx: number, rz: number, ry: number, color: T.Color, seg = 28) {
    const cos = Math.cos(ry)
    const sin = Math.sin(ry)
    const pt = (a: number): [number, number, number] => {
      const lx = Math.cos(a) * rx
      const lz = Math.sin(a) * rz
      return [cx + lx * cos + lz * sin, y, cz - lx * sin + lz * cos]
    }
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2
      const a1 = ((i + 1) / seg) * Math.PI * 2
      this.tri([cx, y, cz], pt(a1), pt(a0), color)
    }
  }

  /** Ribbon along a polyline at fixed height. */
  ribbon(points: Pt[], width: number, y: number, color: T.Color) {
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i]
      const [x1, z1] = points[i + 1]
      const dx = x1 - x0
      const dz = z1 - z0
      const len = Math.hypot(dx, dz) || 1
      const px = (-dz / len) * (width / 2)
      const pz = (dx / len) * (width / 2)
      // extend slightly past joints so bends have no gaps
      const ex = (dx / len) * width * 0.32
      const ez = (dz / len) * width * 0.32
      this.quad(
        [x0 - px - ex, y, z0 - pz - ez],
        [x0 + px - ex, y, z0 + pz - ez],
        [x1 + px + ex, y, z1 + pz + ez],
        [x1 - px + ex, y, z1 - pz + ez],
        color
      )
    }
  }

  /**
   * Building block: 4 facade walls (window texture, UV scaled by real size)
   * + flat roof in roof colour, or a gable roof when roofH > 0.
   * Roof/gable UVs sample a plain texel so vertex colour carries the roof.
   */
  building(
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    ry: number,
    wall: T.Color,
    roof: T.Color,
    roofH: number,
    uOff: number,
    vOff: number
  ) {
    const cos = Math.cos(ry)
    const sin = Math.sin(ry)
    const y0 = BASE_Y
    const y1 = BASE_Y + h
    const P = (lx: number, y: number, lz: number): [number, number, number] => [
      cx + lx * cos + lz * sin,
      y,
      cz - lx * sin + lz * cos
    ]
    const hw = w / 2
    const hd = d / 2
    const uW = w / 12 // texture tile = 4 window bays of ~3 m
    const uD = d / 12
    const vH = h / 12.4 // tile = 4 floors of ~3.1 m
    const face = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      e: [number, number, number],
      uSpan: number
    ) =>
      this.quad(a, b, c, e, wall, [
        [uOff, vOff],
        [uOff + uSpan, vOff],
        [uOff + uSpan, vOff + vH],
        [uOff, vOff + vH]
      ])
    // walls, wound outward
    face(P(-hw, y0, hd), P(hw, y0, hd), P(hw, y1, hd), P(-hw, y1, hd), uW)
    face(P(hw, y0, -hd), P(-hw, y0, -hd), P(-hw, y1, -hd), P(hw, y1, -hd), uW)
    face(P(hw, y0, hd), P(hw, y0, -hd), P(hw, y1, -hd), P(hw, y1, hd), uD)
    face(P(-hw, y0, -hd), P(-hw, y0, hd), P(-hw, y1, hd), P(-hw, y1, -hd), uD)
    if (roofH <= 0) {
      const plain: [number, number][] = [
        [0.03, 0.97],
        [0.03, 0.97],
        [0.03, 0.97],
        [0.03, 0.97]
      ]
      this.quad(P(-hw, y1, -hd), P(-hw, y1, hd), P(hw, y1, hd), P(hw, y1, -hd), roof, plain)
    } else {
      // gable roof, ridge along the longer axis, slight overhang
      const oh = 0.4
      if (w >= d) {
        const r0 = P(-hw - oh, y1, 0)
        const r1 = P(hw + oh, y1, 0)
        const ridgeY = y1 + roofH
        const plain: [number, number][] = [
          [0.03, 0.97],
          [0.03, 0.97],
          [0.03, 0.97],
          [0.03, 0.97]
        ]
        this.quad(
          P(-hw - oh, y1, hd + oh),
          P(hw + oh, y1, hd + oh),
          [r1[0], ridgeY, r1[2]],
          [r0[0], ridgeY, r0[2]],
          roof,
          plain
        )
        this.quad(
          P(hw + oh, y1, -hd - oh),
          P(-hw - oh, y1, -hd - oh),
          [r0[0], ridgeY, r0[2]],
          [r1[0], ridgeY, r1[2]],
          roof,
          plain
        )
        this.tri(P(-hw, y1, -hd), P(-hw, y1, hd), [r0[0], ridgeY, r0[2]], wall)
        this.tri(P(hw, y1, hd), P(hw, y1, -hd), [r1[0], ridgeY, r1[2]], wall)
      } else {
        const r0 = P(0, y1, -hd - oh)
        const r1 = P(0, y1, hd + oh)
        const ridgeY = y1 + roofH
        const plain: [number, number][] = [
          [0.03, 0.97],
          [0.03, 0.97],
          [0.03, 0.97],
          [0.03, 0.97]
        ]
        this.quad(
          P(hw + oh, y1, -hd - oh),
          P(hw + oh, y1, hd + oh),
          [r1[0], ridgeY, r1[2]],
          [r0[0], ridgeY, r0[2]],
          roof,
          plain
        )
        this.quad(
          P(-hw - oh, y1, hd + oh),
          P(-hw - oh, y1, -hd - oh),
          [r0[0], ridgeY, r0[2]],
          [r1[0], ridgeY, r1[2]],
          roof,
          plain
        )
        this.tri(P(-hw, y1, hd), P(hw, y1, hd), [r1[0], ridgeY, r1[2]], wall)
        this.tri(P(hw, y1, -hd), P(-hw, y1, -hd), [r0[0], ridgeY, r0[2]], wall)
      }
    }
  }

  /** Oriented box beam between two points (bridge decks, pylons, cables). */
  beam(a: [number, number, number], b: [number, number, number], width: number, thick: number, color: T.Color) {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz) || 1
    const ux = dx / len
    const uy = dy / len
    const uz = dz / len
    // side vector = up x u (fallback when vertical)
    let sx = -uz
    let sz = ux
    const sl = Math.hypot(sx, sz)
    if (sl < 0.01) {
      sx = 1
      sz = 0
    } else {
      sx /= sl
      sz /= sl
    }
    const hw = width / 2
    const ht = thick / 2
    // top vector = u x side
    const tx = uy * sz - uz * 0
    const ty = uz * sx - ux * sz
    const tz = ux * 0 - uy * sx
    const corner = (p: [number, number, number], s: number, t: number): [number, number, number] => [
      p[0] + sx * s * hw + tx * t * ht,
      p[1] + ty * t * ht,
      p[2] + sz * s * hw + tz * t * ht
    ]
    const plain: [number, number][] = [
      [0.03, 0.97],
      [0.03, 0.97],
      [0.03, 0.97],
      [0.03, 0.97]
    ]
    // top, bottom, two sides (ends omitted)
    this.quad(corner(a, -1, 1), corner(a, 1, 1), corner(b, 1, 1), corner(b, -1, 1), color, plain)
    this.quad(corner(a, 1, -1), corner(a, -1, -1), corner(b, -1, -1), corner(b, 1, -1), color, plain)
    this.quad(corner(a, 1, 1), corner(a, 1, -1), corner(b, 1, -1), corner(b, 1, 1), color, plain)
    this.quad(corner(a, -1, -1), corner(a, -1, 1), corner(b, -1, 1), corner(b, -1, -1), color, plain)
  }

  /** Low-poly tree: trunk box + 1-2 squashed octahedron canopies. */
  tree(x: number, z: number, h: number, trunk: T.Color, leaf: T.Color, rnd: () => number) {
    const tw = 0.32
    this.building(x, z, tw, tw, h * 0.45, 0, trunk, trunk, 0, 0.03, 0.97)
    const blobs = rnd() < 0.45 ? 2 : 1
    for (let i = 0; i < blobs; i++) {
      const cy = BASE_Y + h * (0.62 + i * 0.24)
      const r = h * (0.34 - i * 0.07) * (0.85 + rnd() * 0.4)
      const ox = x + (rnd() - 0.5) * r * 0.7
      const oz = z + (rnd() - 0.5) * r * 0.7
      const top: [number, number, number] = [ox, cy + r * 0.95, oz]
      const bot: [number, number, number] = [ox, cy - r * 0.8, oz]
      const ring: [number, number, number][] = []
      const rot = rnd() * Math.PI
      for (let k = 0; k < 6; k++) {
        const a = rot + (k / 6) * Math.PI * 2
        ring.push([ox + Math.cos(a) * r, cy + (rnd() - 0.5) * r * 0.25, oz + Math.sin(a) * r])
      }
      for (let k = 0; k < 6; k++) {
        const p0 = ring[k]
        const p1 = ring[(k + 1) % 6]
        this.tri(p0, p1, top, leaf)
        this.tri(p1, p0, bot, leaf)
      }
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
    return mesh
  }

  get triangles() {
    return this.idx.length / 3
  }
}

// --- geography data (model space, see header) -------------------------------

const RIVERS: { pts: Pt[]; w: number; y?: number }[] = [
  // Saigon River main reach west of the station (existing near-field band)
  { pts: [[-1010, 185], [-500, 192], [0, 185], [430, 185]], w: 150 },
  // East bend past Vinhomes / An Khanh
  { pts: [[430, 185], [478, 20], [462, -280], [428, -520]], w: 155 },
  // Thu Thiem west shore, river running south past District 1 / District 4
  { pts: [[428, -520], [438, -760], [402, -1010]], w: 140 },
  // Thanh Da loop: river wraps the peninsula on three sides
  {
    pts: [[-252, 318], [-296, 540], [-372, 792], [-548, 958], [-792, 946], [-956, 766], [-988, 520], [-906, 348]],
    w: 125
  },
  // River continuing north-east beyond the loop and west toward Binh Loi
  { y: groundY + 0.04, pts: [[-548, 958], [-428, 1010]], w: 125 },
  { y: groundY + 0.04, pts: [[-906, 348], [-1010, 292]], w: 125 }
]

const CANALS: { pts: Pt[]; w: number; y?: number }[] = [
  // Nhieu Loc - Thi Nghe canal, NW -> SE into the Saigon River at Ba Son
  { pts: [[-640, -30], [-440, -185], [-262, -332], [-92, -452], [58, -542], [152, -622]], w: 34 },
  // Rach Van Thanh joining Thi Nghe
  { pts: [[-42, -322], [38, -428], [92, -518]], w: 16 },
  // Rach Xuyen Tam (north Binh Thanh)
  { pts: [[-772, 196], [-562, 96], [-442, -52]], w: 18 },
  // Thanh Da canal cutting the peninsula neck
  { pts: [[-902, 352], [-622, 318], [-318, 352]], w: 46 },
  // Small rach running into the peninsula (gardens / ponds either side)
  { pts: [[-706, 348], [-664, 524], [-724, 706]], w: 15 }
]

type Road = { pts: Pt[]; w: number; glow?: boolean }
const ROADS: Road[] = [
  { pts: [[-43, -1010], [-43, -438]], w: 27, glow: true }, // Dien Bien Phu (far segment; near field already built)
  { pts: [[-43, 478], [-43, 1010]], w: 27, glow: true }, // Vo Nguyen Giap (far segment)
  { pts: [[21, -315], [92, -432], [212, -502], [338, -546]], w: 22, glow: true }, // Nguyen Huu Canh south
  { pts: [[586, -626], [732, -576], [902, -472], [1010, -402]], w: 30, glow: true }, // Mai Chi Tho east
  { pts: [[732, -576], [682, -382], [646, -166], [762, -136], [1010, -118]], w: 30, glow: true }, // Mai Chi Tho / An Khanh
  { pts: [[152, -706], [92, -622], [62, -522], [92, -432]], w: 20, glow: true }, // Ton Duc Thang
  { pts: [[-172, -62], [-332, 58], [-522, 192], [-702, 302], [-862, 346]], w: 24, glow: true }, // Xo Viet Nghe Tinh -> Kinh Thanh Da bridge
  { pts: [[-702, 302], [-862, 176], [-1010, 54]], w: 24, glow: true }, // Pham Van Dong (north-west branch)
  { pts: [[-332, 58], [-428, -164], [-528, -386]], w: 16 }, // Dinh Bo Linh
  { pts: [[-776, 382], [-742, 522], [-652, 702], [-622, 884]], w: 14 }, // Binh Quoi street
  { pts: [[-742, 522], [-560, 566], [-428, 652]], w: 11 }, // Thanh Da east branch
  { pts: [[-652, 702], [-512, 762], [-392, 868]], w: 11 }, // Binh Quoi east branch
  { pts: [[-820, 432], [-520, 432]], w: 9 }, // Cu xa Thanh Da streets
  { pts: [[-786, 502], [-500, 502]], w: 9 },
  { pts: [[-702, 402], [-702, 542]], w: 9 },
  { pts: [[-582, 402], [-582, 562]], w: 9 },
  { pts: [[-712, -182], [-402, -152], [-172, -122]], w: 18 }, // Ung Van Khiem
  { pts: [[-662, 42], [-352, 22], [-122, -8]], w: 18 }, // Nguyen Xi / Xo Viet Nghe Tinh inner
  { pts: [[122, 302], [262, 472], [432, 602], [622, 762]], w: 18, glow: true }, // Nguyen Van Huong (Thao Dien)
  { pts: [[432, 602], [702, 562], [1010, 522]], w: 22, glow: true }, // Song Hanh / An Phu
  { pts: [[8, 478], [8, 760], [60, 1010]], w: 12 }, // Song Hanh frontage, east of Vo Nguyen Giap
  // Tran Nao: Saigon Bridge east interchange, along the south Thao Dien /
  // An Khanh riverbank, south to the Mai Chi Tho junction
  { pts: [[196, 302], [380, 300], [540, 262], [606, 150], [630, 0], [646, -140]], w: 19, glow: true },
  { pts: [[606, 150], [800, 112], [1010, 78]], w: 18, glow: true }, // Luong Dinh Cua
  { pts: [[262, 472], [60, 562], [-180, 662], [-386, 786]], w: 13 }, // Xuan Thuy (Thao Dien interior)
  { pts: [[-120, 700], [-300, 860], [-430, 1010]], w: 13 }, // Quoc Huong
  // Duong so grid, An Phu - An Khanh urban area between Song Hanh and
  // Luong Dinh Cua (numbered streets carve the townhouse blocks)
  { pts: [[680, 432], [680, 132]], w: 10 },
  { pts: [[762, 432], [762, 124]], w: 10 },
  { pts: [[844, 432], [844, 116]], w: 10 },
  { pts: [[926, 432], [926, 108]], w: 10 },
  { pts: [[622, 302], [982, 282]], w: 10 },
  { pts: [[640, 212], [1000, 192]], w: 10 },
  { pts: [[-512, -562], [-62, -642], [152, -706]], w: 22, glow: true }, // Le Duan -> Ba Son bridge
  { pts: [[238, -540], [252, -700], [232, -880]], w: 14 }, // Ton Duc Thang riverfront (District 1)
  { pts: [[-432, -762], [0, -802], [302, -832]], w: 26, glow: true }, // Vo Van Kiet
  { pts: [[-162, -1010], [-122, -702], [-96, -502]], w: 20 }, // Nam Ky Khoi Nghia
  { pts: [[542, -792], [702, -762], [902, -702]], w: 24, glow: true }, // Tran Bach Dang (Thu Thiem)
  { pts: [[586, -626], [642, -762], [702, -1010]], w: 20 }, // Thu Thiem north-south spine
  { pts: [[820, -420], [852, -760]], w: 14 }, // Thu Thiem grid (Nguyen Co Thach type)
  { pts: [[640, -470], [980, -428]], w: 14 },
  { pts: [[700, -332], [942, -302]], w: 12 },
  { pts: [[-902, -402], [-602, -362], [-302, -392]], w: 18 }, // Bach Dang / Binh Thanh south
  { pts: [[262, 472], [262, 782], [402, 1010]], w: 16 } // Nguyen Van Huong north
]

type Park = { cx: number; cz: number; rx: number; rz: number; ry: number; trees: number; hex?: number }
const PARKS: Park[] = [
  { cx: -432, cz: -42, rx: 118, rz: 78, ry: 0.3, trees: 120 }, // Gia Dinh park
  { cx: -122, cz: -302, rx: 68, rz: 44, ry: -0.4, trees: 60 }, // Van Thanh
  // Thu Thiem riverside park, east of the bank line so the ellipse no
  // longer juts over the water or under the Metropole tower
  { cx: 580, cz: -762, rx: 42, rz: 188, ry: 0.16, trees: 140 },
  { cx: 178, cz: 322, rx: 96, rz: 40, ry: 0.12, trees: 0 }, // Cong vien da cau Sai Gon (east bridgehead, trees placed below)
  { cx: 332, cz: 362, rx: 88, rz: 48, ry: 0.5, trees: 70 }, // Thao Dien riverfront
  { cx: 430, cz: 322, rx: 118, rz: 34, ry: -0.08, trees: 46, hex: 0x7a9a58 }, // south Thao Dien riverside grass
  { cx: 618, cz: 304, rx: 86, rz: 40, ry: 0.1, trees: 36, hex: 0x86a05e }, // An Khanh riverbank vacant grass
  { cx: 730, cz: 405, rx: 66, rz: 46, ry: 0.2, trees: 80 }, // An Phu (clear of the named towers)
  { cx: -32, cz: -522, rx: 72, rz: 52, ry: 0.4, trees: 95 }, // Zoo / botanical gardens
  { cx: -262, cz: -722, rx: 58, rz: 44, ry: 0.1, trees: 60 }, // Tao Dan
  { cx: 302, cz: -706, rx: 52, rz: 196, ry: 0.08, trees: 110 }, // District 1 riverfront promenade green
  { cx: -652, cz: -322, rx: 88, rz: 68, ry: -0.2, trees: 85 }, // Binh Thanh south green
  { cx: 800, cz: -730, rx: 64, rz: 50, ry: 0.3, trees: 75 }, // Sala park (clear of the Sala towers)
  { cx: 812, cz: -548, rx: 118, rz: 86, ry: 0.25, trees: 42, hex: 0x7f9a5c }, // Thu Thiem vacant core grass
  { cx: 918, cz: -668, rx: 82, rz: 70, ry: 0.1, trees: 28, hex: 0x8aa065 }, // Thu Thiem east vacant plots
  { cx: -470, cz: 706, rx: 70, rz: 48, ry: 0.3, trees: 70 }, // Thanh Da east garden green
  { cx: -764, cz: 646, rx: 62, rz: 52, ry: -0.2, trees: 64 }, // Thanh Da west garden green
  { cx: -602, cz: 562, rx: 96, rz: 70, ry: 0.2, trees: 150 }, // Thanh Da green core (shrunk: housing fills around it)
  { cx: -642, cz: 832, rx: 104, rz: 72, ry: -0.1, trees: 190 }, // Binh Quoi tourist village green
  { cx: 822, cz: -262, rx: 92, rz: 62, ry: 0.2, trees: 70 } // An Khanh / Cat Lai green
]

// Ponds inside the Binh Quoi tourist-village green.
const PONDS: [number, number, number, number, number][] = [
  [-660, 852, 42, 26, 0.3],
  [-588, 792, 30, 20, -0.2],
  [-722, 762, 26, 18, 0.5]
]

// Existing near-field footprints the far city must not fill over.
const KEEP_CLEAR_RECTS: [number, number, number, number][] = [
  [-185, 365, -365, 118], // station, Vinhomes, Saigon Pearl / Manor approach
  [-218, 238, 252, 508], // Thao Dien frontage + towers already built
  [-218, -58, 502, 692], // Masteri Thao Dien + Vincom Mega Mall cluster (built below)
  [-72, -14, -435, 1010], // Dien Bien Phu / Vo Nguyen Giap corridor (road list also covers)
  [6, 38, -335, 118] // Nguyen Huu Canh carriageway
]
const KEEP_CLEAR_CIRCLES: [number, number, number][] = [
  [-95, -620, 52], // Bitexco (existing)
  [-125, -165, 58], // Pearl Plaza
  [-154, -192, 46],
  [-148, -96, 44]
]

function distToSegment(x: number, z: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const len2 = dx * dx + dz * dz || 1
  let t = ((x - a[0]) * dx + (z - a[1]) * dz) / len2
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t))
}

function distToPolyline(x: number, z: number, pts: Pt[]): number {
  let best = Infinity
  for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, distToSegment(x, z, pts[i], pts[i + 1]))
  return best
}

function inPark(x: number, z: number, pad = 0): boolean {
  for (const p of PARKS) {
    const dx = x - p.cx
    const dz = z - p.cz
    const cos = Math.cos(-p.ry)
    const sin = Math.sin(-p.ry)
    const lx = dx * cos - dz * sin
    const lz = dx * sin + dz * cos
    const rx = p.rx + pad
    const rz = p.rz + pad
    if ((lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) < 1) return true
  }
  return false
}

function isClear(x: number, z: number, margin = 7): boolean {
  if (Math.hypot(x, z) > 988) return false
  for (const [x0, x1, z0, z1] of KEEP_CLEAR_RECTS) {
    if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return false
  }
  for (const [cx, cz, r] of KEEP_CLEAR_CIRCLES) {
    if (Math.hypot(x - cx, z - cz) < r + margin) return false
  }
  for (const river of RIVERS) if (distToPolyline(x, z, river.pts) < river.w / 2 + margin) return false
  for (const canal of CANALS) if (distToPolyline(x, z, canal.pts) < canal.w / 2 + margin) return false
  for (const road of ROADS) if (distToPolyline(x, z, road.pts) < road.w / 2 + margin) return false
  if (inPark(x, z, 4)) return false
  return true
}

// Park trees must not sprout through carriageways, canals, ponds or the
// two cable-stayed decks that cross riverside parks.
const BRIDGE_LINES: [Pt, Pt, number][] = [
  [[214, -506], [710, -666], 16], // Thu Thiem bridge + approach ramps
  [[25, -678], [669, -820], 18] // Ba Son bridge + approach ramps
]
function onRoadOrWater(x: number, z: number): boolean {
  for (const road of ROADS) if (distToPolyline(x, z, road.pts) < road.w / 2 + 2.5) return true
  for (const canal of CANALS) if (distToPolyline(x, z, canal.pts) < canal.w / 2 + 2) return true
  for (const river of RIVERS) if (distToPolyline(x, z, river.pts) < river.w / 2 + 2) return true
  for (const [cx, cz, rx] of PONDS) if (Math.hypot(x - cx, z - cz) < rx * 0.82) return true
  for (const [a, b, pad] of BRIDGE_LINES) if (distToSegment(x, z, a, b) < pad) return true
  return false
}

// Hand-built clusters a bank tree must not sprout inside (the road
// corridor rect stays plantable: street trees belong on its sidewalks)
function inHandBuiltCluster(x: number, z: number): boolean {
  for (const [x0, x1, z0, z1] of [KEEP_CLEAR_RECTS[1], KEEP_CLEAR_RECTS[2]]) {
    if (x > x0 && x < x1 && z > z0 && z < z1) return true
  }
  return false
}

// --- facade textures ---------------------------------------------------------

function facadeTextures(rnd: () => number): { map: T.CanvasTexture; emissiveMap: T.CanvasTexture } {
  const S = 256
  const day = document.createElement('canvas')
  day.width = S
  day.height = S
  const night = document.createElement('canvas')
  night.width = S
  night.height = S
  const dc = day.getContext('2d')!
  const nc = night.getContext('2d')!
  dc.fillStyle = '#d7dbdc'
  dc.fillRect(0, 0, S, S)
  nc.fillStyle = '#000000'
  nc.fillRect(0, 0, S, S)
  // plain texel sampled by roofs (top-left corner, degenerate UV)
  dc.fillStyle = '#f4f4f2'
  dc.fillRect(0, 0, 14, 14)
  const cols = 4
  const rows = 4
  const cw = S / cols
  const ch = S / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue // keep plain corner clean-ish
      const x = c * cw + cw * 0.22
      const y = r * ch + ch * 0.2
      const w = cw * 0.56
      const h = ch * 0.58
      const lit = rnd()
      dc.fillStyle = lit < 0.42 ? '#5d6d76' : lit < 0.62 ? '#7d8b90' : '#46545e'
      dc.fillRect(x, y, w, h)
      dc.fillStyle = 'rgba(255,255,255,0.35)'
      dc.fillRect(x, y, w, 3)
      if (lit < 0.46) {
        // warm / cool lit window for the night emissive map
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
    // 16x: facades are seen at grazing angles from the aerial overview.
    // This texture repeats (UV > 1), so batch.ts keeps it out of the atlas
    // and no atlas padding/bleed concern applies.
    tex.anisotropy = 16
    return tex
  }
  return { map: mk(day), emissiveMap: mk(night) }
}

// --- palettes ----------------------------------------------------------------

const WALLS = [0xf2ead8, 0xe8e2d4, 0xdfe5e6, 0xf0d9a8, 0xe6c9b8, 0xc9d6dd, 0xd8cfc0, 0xe9eef0, 0xdcc7a0, 0xc4cdd2]
const ROOFS = [0x9a3b2e, 0xb0503c, 0x8a4438, 0x6b7178, 0x565d63, 0x33566e, 0x2c4a63, 0x3f6350, 0x9aa0a2, 0x7a4a3a]
const TOWER_WALLS = [0xb9c9d4, 0xd7dde0, 0xc7d3da, 0xe3ddcf, 0xaebfca, 0xd0d8dc]
const LEAVES = [0x3e7a34, 0x4c8a3a, 0x356b2e, 0x5b9a44, 0x2f6128]

function pick(rnd: () => number, hexes: number[], jitter = 0.07): T.Color {
  const c = new T.Color(hexes[Math.floor(rnd() * hexes.length)])
  const j = 1 - jitter / 2 + rnd() * jitter
  c.multiplyScalar(j)
  return c
}

// --- zones -------------------------------------------------------------------

type ZoneKind = 'denseLow' | 'villa' | 'thanhDa' | 'thuThiem' | 'district1' | 'anKhanh' | 'anPhu' | 'sparseLow'
type Zone = {
  name: string
  cx: number
  cz: number
  halfW: number
  halfD: number
  angle: number
  kind: ZoneKind
  fill: number
}

const ZONES: Zone[] = [
  { name: 'Binh Thanh west', cx: -580, cz: -160, halfW: 410, halfD: 275, angle: 0.1, kind: 'denseLow', fill: 0.86 },
  { name: 'South Binh Thanh / Thi Nghe', cx: -330, cz: -560, halfW: 430, halfD: 150, angle: -0.06, kind: 'denseLow', fill: 0.84 },
  { name: 'District 1 + south fringe', cx: -170, cz: -800, halfW: 560, halfD: 185, angle: -0.04, kind: 'district1', fill: 0.82 },
  { name: 'Thu Thiem peninsula', cx: 712, cz: -660, halfW: 272, halfD: 332, angle: 0.34, kind: 'thuThiem', fill: 0.5 },
  // An Khanh / An Phu meet around the Duong so grid (z ~200) instead of
  // leaving the Song Hanh - Luong Dinh Cua band empty
  { name: 'An Khanh', cx: 748, cz: -40, halfW: 248, halfD: 270, angle: 0.06, kind: 'anKhanh', fill: 0.62 },
  { name: 'Thao Dien villas', cx: 120, cz: 660, halfW: 380, halfD: 300, angle: 0.38, kind: 'villa', fill: 0.7 },
  { name: 'An Phu towers', cx: 712, cz: 470, halfW: 282, halfD: 270, angle: -0.12, kind: 'anPhu', fill: 0.66 },
  // Thanh Da: dense housing at the canal-neck entrance (cu xa slabs +
  // townhouses), sparser garden housing toward Binh Quoi in the north
  { name: 'Thanh Da south', cx: -610, cz: 470, halfW: 310, halfD: 150, angle: 0.18, kind: 'thanhDa', fill: 0.8 },
  { name: 'Binh Quoi north', cx: -650, cz: 800, halfW: 290, halfD: 170, angle: 0.18, kind: 'thanhDa', fill: 0.45 },
  { name: 'Hiep Binh far bank', cx: -782, cz: 868, halfW: 212, halfD: 122, angle: 0.1, kind: 'sparseLow', fill: 0.55 },
  { name: 'North Binh Thanh strip', cx: -712, cz: 292, halfW: 272, halfD: 58, angle: 0, kind: 'sparseLow', fill: 0.6 }
]

// Named-height towers (public heights, positions approximated in model space).
// Empire 88 (333 m) is NOT built, so Thu Thiem caps at existing ~150 m stock.
const NAMED_TOWERS: [number, number, number, number][] = [
  // District 1 skyline around the existing Bitexco
  [126, -646, 240, 30], // Saigon Marina IFC
  [66, -662, 206, 28], // Vietcombank Tower
  [102, -692, 195, 26], // IFC One Saigon
  [-166, -706, 194, 30], // Saigon Centre 2
  [-36, -696, 165, 26], // Saigon Times Square
  [-216, -646, 145, 24], // Saigon Trade Center
  [36, -626, 112, 24],
  [86, -618, 122, 24],
  [-286, -706, 118, 26],
  [-116, -762, 104, 24],
  // Thu Thiem existing stock (Metropole / Empire City residences / Sala)
  [522, -722, 148, 26],
  [562, -792, 138, 26],
  [602, -832, 124, 24],
  [502, -562, 108, 24],
  [722, -682, 96, 24],
  [782, -642, 86, 22],
  [662, -882, 128, 26],
  [562, -662, 118, 24],
  // An Khanh along Mai Chi Tho (Sun Avenue / Cantavil type)
  [622, -192, 118, 26],
  [702, -176, 108, 24],
  [782, -162, 98, 24],
  [562, -262, 94, 22],
  [672, 198, 102, 24], // Paris Hoang Kim type, Tran Nao / Luong Dinh Cua corner
  // An Phu / Thao Dien east frontage (Lumiere / Masteri An Phu twin /
  // Estella Heights / Vista / Gateway type, 28-45 floors)
  [622, 522, 148, 26],
  [682, 472, 134, 24],
  [762, 542, 118, 24],
  [562, 602, 108, 22],
  [842, 472, 104, 22],
  [462, 462, 96, 22],
  // Binh Thanh canal-side towers
  [-302, -362, 104, 24],
  [-382, -262, 94, 22],
  [-522, -122, 88, 22],
  [-242, -452, 96, 22]
]

function zoneBlock(
  kind: ZoneKind,
  rnd: () => number,
  x: number,
  z: number
): { h: number; w: number; d: number; tower: boolean; gable: number; slab?: boolean } {
  const r = rnd()
  switch (kind) {
    case 'denseLow': {
      // Binh Thanh interior is townhouses; towers hug the canal / arterials
      if (r < 0.025) return { h: 48 + rnd() * 58, w: 17 + rnd() * 8, d: 15 + rnd() * 7, tower: true, gable: 0 }
      if (r < 0.15) return { h: 24 + rnd() * 22, w: 13 + rnd() * 6, d: 12 + rnd() * 6, tower: false, gable: 0.15 }
      return { h: 6.5 + rnd() * 13, w: 8.5 + rnd() * 5, d: 9 + rnd() * 6, tower: false, gable: 0.58 }
    }
    case 'villa': {
      // Thao Dien interior: villas / townhouses in gardens. Mid-rise only
      // near the south frontage (Tran Nao) or the An Phu side; the tall
      // stock sits in the named Masteri / An Phu clusters, not scattered.
      const frontage = x > 360 || z < 520
      if (frontage && r < 0.035) return { h: 48 + rnd() * 62, w: 16 + rnd() * 8, d: 15 + rnd() * 7, tower: true, gable: 0 }
      if (r < 0.14) return { h: 15 + rnd() * 13, w: 12 + rnd() * 6, d: 11 + rnd() * 6, tower: false, gable: 0.3 }
      return { h: 6 + rnd() * 7.5, w: 10.5 + rnd() * 6.5, d: 11 + rnd() * 7, tower: false, gable: 0.78 }
    }
    case 'thanhDa': {
      // Cu xa Thanh Da: old 5-storey slabs at the entrance (south), dense
      // low houses behind them, garden houses toward Binh Quoi (north)
      if (z < 520 && r < 0.34)
        return { h: 15 + rnd() * 4, w: 26 + rnd() * 12, d: 11 + rnd() * 3, tower: false, gable: 0.06, slab: true }
      if (r < 0.12) return { h: 13 + rnd() * 7, w: 11 + rnd() * 5, d: 10 + rnd() * 5, tower: false, gable: 0.25 }
      return { h: 5.5 + rnd() * 8, w: 8 + rnd() * 5, d: 9 + rnd() * 6, tower: false, gable: 0.66 }
    }
    case 'thuThiem': {
      const shore = Math.max(0, 1 - Math.max(0, x - 470) / 380) // taller near west shore
      if (r < 0.1 + shore * 0.16)
        return { h: 58 + rnd() * (52 + shore * 48), w: 18 + rnd() * 9, d: 16 + rnd() * 8, tower: true, gable: 0 }
      if (r < 0.42) return { h: 18 + rnd() * 26, w: 14 + rnd() * 8, d: 12 + rnd() * 7, tower: false, gable: 0.08 }
      return { h: 7 + rnd() * 11, w: 9 + rnd() * 6, d: 10 + rnd() * 7, tower: false, gable: 0.4 }
    }
    case 'district1': {
      const core = Math.exp(-(((x + 40) / 300) ** 2 + ((z + 690) / 210) ** 2))
      if (r < 0.06 + core * 0.3)
        return { h: 55 + rnd() * (60 + core * 95), w: 17 + rnd() * 10, d: 15 + rnd() * 8, tower: true, gable: 0 }
      if (r < 0.34) return { h: 22 + rnd() * 30, w: 13 + rnd() * 7, d: 12 + rnd() * 6, tower: false, gable: 0.06 }
      return { h: 7 + rnd() * 14, w: 8.5 + rnd() * 5.5, d: 9 + rnd() * 6, tower: false, gable: 0.45 }
    }
    case 'anKhanh': {
      // Towers on the Tran Nao (west) and Mai Chi Tho (south) frontages;
      // the Duong so interior is townhouses / villas
      const arterial = x < 700 || z < -120
      if (r < (arterial ? 0.14 : 0.05))
        return { h: 52 + rnd() * 66, w: 17 + rnd() * 8, d: 15 + rnd() * 7, tower: true, gable: 0 }
      if (r < 0.38) return { h: 18 + rnd() * 24, w: 13 + rnd() * 7, d: 12 + rnd() * 6, tower: false, gable: 0.12 }
      return { h: 6.5 + rnd() * 12, w: 8.5 + rnd() * 5.5, d: 9 + rnd() * 6, tower: false, gable: 0.5 }
    }
    case 'anPhu': {
      // Towers along the Song Hanh / Vo Nguyen Giap spine (south of the
      // zone); villa streets behind them stay low
      const spine = z < 590
      if (r < (spine ? 0.15 : 0.05))
        return { h: 58 + rnd() * 80, w: 17 + rnd() * 9, d: 15 + rnd() * 8, tower: true, gable: 0 }
      if (r < 0.38) return { h: 18 + rnd() * 26, w: 13 + rnd() * 7, d: 12 + rnd() * 6, tower: false, gable: 0.14 }
      return { h: 6.5 + rnd() * 10.5, w: 9.5 + rnd() * 6, d: 10.5 + rnd() * 7, tower: false, gable: 0.6 }
    }
    case 'sparseLow': {
      if (r < 0.1) return { h: 20 + rnd() * 26, w: 13 + rnd() * 6, d: 12 + rnd() * 6, tower: false, gable: 0.15 }
      return { h: 6 + rnd() * 11, w: 8.5 + rnd() * 5.5, d: 9 + rnd() * 6, tower: false, gable: 0.62 }
    }
  }
}

// --- bridges -----------------------------------------------------------------

function cableStayed(
  concrete: Bucket,
  cables: Bucket,
  glow: Bucket,
  a: Pt,
  b: Pt,
  deckY: number,
  pylonAt: number, // 0..1 along a->b
  pylonH: number,
  lean: number, // metres the pylon top leans toward b (Ba Son signature)
  deckW: number
) {
  const dirX = b[0] - a[0]
  const dirZ = b[1] - a[1]
  const len = Math.hypot(dirX, dirZ)
  const ux = dirX / len
  const uz = dirZ / len
  const ground = BASE_Y
  // approach ramps + main deck
  const ramp = 130
  const a0: Pt = [a[0] - ux * ramp, a[1] - uz * ramp]
  const b0: Pt = [b[0] + ux * ramp, b[1] + uz * ramp]
  concrete.beam([a0[0], ground + 0.4, a0[1]], [a[0], deckY, a[1]], deckW, 1.6, new T.Color(0x9aa0a4))
  concrete.beam([a[0], deckY, a[1]], [b[0], deckY, b[1]], deckW, 1.8, new T.Color(0xa8adb1))
  concrete.beam([b[0], deckY, b[1]], [b0[0], ground + 0.4, b0[1]], deckW, 1.6, new T.Color(0x9aa0a4))
  // piers
  for (const t of [0.18, 0.82]) {
    const px = a[0] + dirX * t
    const pz = a[1] + dirZ * t
    concrete.beam([px, ground - 2, pz], [px, deckY - 0.8, pz], deckW * 0.55, 3.2, new T.Color(0x8d9296))
  }
  // pylon (leaning for Ba Son)
  const px = a[0] + dirX * pylonAt
  const pz = a[1] + dirZ * pylonAt
  const top: [number, number, number] = [px + ux * lean, deckY + pylonH, pz + uz * lean]
  concrete.beam([px, ground - 2, pz], top, 4.6, 3.4, new T.Color(0xb4b9bd))
  // fan cables both sides of deck
  const cableCol = new T.Color(0xd8dee2)
  const sideX = -uz
  const sideZ = ux
  for (let i = 1; i <= 9; i++) {
    const t = i / 10
    const anchorY = deckY + pylonH * (0.32 + 0.66 * t)
    const anchor: [number, number, number] = [
      px + ux * lean * ((anchorY - deckY) / pylonH),
      anchorY,
      pz + uz * lean * ((anchorY - deckY) / pylonH)
    ]
    for (const sgn of [1, -1]) {
      const reach = sgn * (0.1 + 0.36 * t) * len
      const dxp = px + ux * reach
      const dzp = pz + uz * reach
      if (dxp < Math.min(a[0], b[0]) - 40 || dxp > Math.max(a[0], b[0]) + 40) continue
      for (const side of [-1, 1]) {
        cables.beam(
          anchor,
          [dxp + sideX * side * (deckW / 2 - 0.6), deckY + 0.6, dzp + sideZ * side * (deckW / 2 - 0.6)],
          0.22,
          0.22,
          cableCol
        )
      }
    }
  }
  // deck edge light strips (night glow)
  for (const side of [-1, 1]) {
    const ox = sideX * side * (deckW / 2 - 0.5)
    const oz = sideZ * side * (deckW / 2 - 0.5)
    glow.ribbon(
      [
        [a[0] + ox, a[1] + oz],
        [b[0] + ox, b[1] + oz]
      ],
      0.55,
      deckY + 1.05,
      new T.Color(0xffd9a0)
    )
  }
}

// --- main build ----------------------------------------------------------------

export function buildFarCity(parent: T.Group): FarCityStats {
  const rnd = random(20261219)
  const params = new URLSearchParams(location.search)
  const cityParam = params.get('city')
  const density = cityParam === 'low' ? 0.42 : cityParam === 'high' ? 1 : isMobile ? 0.42 : 1

  const ground = new Bucket()
  const water = new Bucket()
  const roads = new Bucket()
  const glow = new Bucket()
  const buildings = new Bucket()
  const trees = new Bucket()
  const bridgeConcrete = new Bucket()
  const bridgeCables = new Bucket()

  // Ground: base disc + district tints + parks (all below near-field ground
  // top where they overlap it, so the station area is visually untouched).
  ground.ellipse(0, groundY - 1.8, 0, 1015, 1015, 0, new T.Color(0x767f6e), 56)
  const patches: [number, number, number, number, number, number][] = [
    // cx, cz, w, d, ry, colour
    [-580, -160, 410, 275, 0.1, 0x8b8d84], // Binh Thanh
    [-170, -800, 500, 200, -0.04, 0x93938c], // District 1 / south
    [712, -660, 272, 332, 0.34, 0x8fa07c], // Thu Thiem land over the east water rect
    [748, -108, 248, 222, 0.06, 0x8b9484], // An Khanh land
    [196, 628, 452, 332, 0.42, 0x7f9570], // Thao Dien
    [712, 512, 282, 252, -0.12, 0x84976f], // An Phu
    [-782, 868, 212, 122, 0.1, 0x7d9070] // Hiep Binh
  ]
  for (const [cx, cz, w, d, ry, hex] of patches) {
    ground.ellipse(cx, groundY - 0.27, cz, w, d, ry, new T.Color(hex), 36)
  }
  ground.ellipse(-622, groundY - 0.26, 622, 338, 308, 0.18, new T.Color(0x74955f), 40) // Thanh Da green
  // Urban tint over the dense south of the peninsula (cu xa + townhouses),
  // garden tint over Thao Dien; distinct heights avoid coplanar fighting
  ground.ellipse(-620, groundY - 0.24, 480, 250, 150, 0.18, new T.Color(0x8b9078), 36)
  ground.ellipse(110, groundY - 0.23, 710, 300, 250, 0.38, new T.Color(0x7c9468), 36)
  ground.ellipse(780, groundY - 0.22, 40, 220, 170, 0.06, new T.Color(0x8b9480), 36) // An Khanh Duong so blocks
  for (let i = 0; i < PARKS.length; i++) {
    const p = PARKS[i]
    // Descending micro-offsets: overlapping park ellipses must not fight,
    // and every park stays below the road ribbons (groundY + 0.03)
    ground.ellipse(p.cx, groundY + 0.02 - i * 0.0015, p.cz, p.rx, p.rz, p.ry, new T.Color(p.hex ?? 0x4e7d3e), 26)
  }

  // Water: river + canals above far ground, still below near-field banks.
  const waterCol = new T.Color(0x2f4f42)
  const canalCol = new T.Color(0x39584a)
  for (const river of RIVERS) water.ribbon(river.pts, river.w, river.y ?? groundY - 1.35, waterCol)
  for (const canal of CANALS) water.ribbon(canal.pts, canal.w, canal.y ?? groundY + 0.05, canalCol)
  for (const [cx, cz, rx, rz, ry] of PONDS) water.ellipse(cx, groundY + 0.045, cz, rx, rz, ry, canalCol, 24)

  // Roads + night glow centre/edge lines and streetlight dots.
  const asphalt = new T.Color(0x3c4045)
  const glowCol = new T.Color(0xffc98a)
  for (const road of ROADS) {
    roads.ribbon(road.pts, road.w, groundY + 0.03, asphalt)
    if (!road.glow) continue
    // twin light lines near the carriageway edges
    for (const side of [-1, 1]) {
      const off = side * (road.w / 2 - 1.6)
      const pts: Pt[] = road.pts.map((p, i) => {
        const q = road.pts[Math.min(i + 1, road.pts.length - 1)]
        const r = road.pts[Math.max(i - 1, 0)]
        const dx = q[0] - r[0]
        const dz = q[1] - r[1]
        const len = Math.hypot(dx, dz) || 1
        return [p[0] + (-dz / len) * off, p[1] + (dx / len) * off] as Pt
      })
      glow.ribbon(pts, 0.7, groundY + 0.06, glowCol)
    }
    // streetlight dots every ~30 m, kept out of the near-field core
    for (let i = 0; i < road.pts.length - 1; i++) {
      const [x0, z0] = road.pts[i]
      const [x1, z1] = road.pts[i + 1]
      const len = Math.hypot(x1 - x0, z1 - z0)
      const steps = Math.floor(len / 30)
      for (let s = 0; s <= steps; s++) {
        const t = steps === 0 ? 0 : s / steps
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        if (Math.hypot(x, z) < 400) continue
        glow.flat(x, groundY + 0.07, z, 2.6, 2.6, 0, glowCol)
      }
    }
  }

  // Buildings: rotated jittered grids per district.
  let buildingCount = 0
  let towerCount = 0
  const spacing = 14 / Math.sqrt(density)
  for (const zone of ZONES) {
    const cos = Math.cos(zone.angle)
    const sin = Math.sin(zone.angle)
    for (let u = -zone.halfW; u <= zone.halfW; u += spacing) {
      for (let v = -zone.halfD; v <= zone.halfD; v += spacing) {
        if (rnd() > zone.fill) continue
        const ju = u + (rnd() - 0.5) * spacing * 0.52
        const jv = v + (rnd() - 0.5) * spacing * 0.52
        const x = zone.cx + ju * cos - jv * sin
        const z = zone.cz + ju * sin + jv * cos
        if (!isClear(x, z)) continue
        // East of here the An Phu zone owns the blocks; the villa grid
        // would double-build the same plots
        if (zone.kind === 'villa' && x > 480) continue
        const blk = zoneBlock(zone.kind, rnd, x, z)
        const ry = zone.angle + (rnd() - 0.5) * 0.22 + (rnd() < 0.18 ? Math.PI / 2 : 0)
        const wall = blk.tower
          ? pick(rnd, TOWER_WALLS, 0.05)
          : blk.slab
            ? pick(rnd, [0xd8cfb8, 0xcbbfa5, 0xbfae94, 0xd3c6ae], 0.06) // weathered cu xa concrete
            : pick(rnd, WALLS)
        const roof = blk.tower
          ? pick(rnd, [0x8b9297, 0x6e767d, 0xa7adb1], 0.05)
          : blk.slab
            ? pick(rnd, [0x7a7268, 0x8a8074, 0x6e6a62], 0.05)
            : pick(rnd, ROOFS)
        const roofH = rnd() < blk.gable ? 1.7 + rnd() * 1.5 : 0
        buildings.building(x, z, blk.w, blk.d, blk.h, ry, wall, roof, roofH, Math.floor(rnd() * 4) * 0.25, Math.floor(rnd() * 4) * 0.25)
        buildingCount++
        if (blk.tower) {
          towerCount++
          // crown block
          buildings.building(
            x,
            z,
            blk.w * 0.62,
            blk.d * 0.62,
            blk.h + 4 + rnd() * 5,
            ry,
            wall,
            roof,
            0,
            0,
            0
          )
        } else if (roofH === 0 && rnd() < 0.34) {
          // rooftop stair / water-tank block, reads from the overview
          const rw = Math.min(blk.w, blk.d) * (0.32 + rnd() * 0.25)
          buildings.building(
            x + (rnd() - 0.5) * blk.w * 0.3,
            z + (rnd() - 0.5) * blk.d * 0.3,
            rw,
            rw * (0.8 + rnd() * 0.5),
            blk.h + 1.8 + rnd() * 1.4,
            ry,
            wall.clone().multiplyScalar(0.92),
            roof,
            rnd() < 0.5 ? 0.9 : 0,
            0.03,
            0.97
          )
        }
      }
    }
  }

  // Named towers at true heights.
  for (const [x, z, h, w] of NAMED_TOWERS) {
    const ry = rnd() * 0.9 - 0.45
    const wall = pick(rnd, TOWER_WALLS, 0.04)
    const roof = new T.Color(0x7d848a)
    buildings.building(x, z, w, w * 0.82, h, ry, wall, roof, 0, 0, 0)
    buildings.building(x, z, w * 0.58, w * 0.5, h + 6, ry, wall, roof, 0, 0, 0)
    buildingCount++
    towerCount++
  }

  // Masteri Thao Dien + Vincom Mega Mall Thao Dien: five 41-45 storey
  // towers on the north side of Vo Nguyen Giap with the low, wide mall
  // block in front of them (same buildings bucket, no extra draw call).
  {
    const mallWall = new T.Color(0xe8e2d4)
    const mallRoof = new T.Color(0x9aa0a2)
    buildings.building(-104, 548, 62, 104, 20, 0.06, mallWall, mallRoof, 0, 0.25, 0)
    buildings.building(-104, 548, 44, 78, 24.5, 0.06, mallWall, mallRoof, 0, 0.03, 0.97)
    buildingCount++
    const masteri: [number, number, number][] = [
      [-176, 560, 136], // T1
      [-176, 618, 144], // T2
      [-138, 666, 140], // T3
      [-184, 674, 148], // T4
      [-104, 650, 142] // T5, beside the mall / An Phu station side
    ]
    for (const [x, z, h] of masteri) {
      const wall = pick(rnd, TOWER_WALLS, 0.04)
      const roof = new T.Color(0x7d848a)
      buildings.building(x, z, 28, 23, h, 0.06, wall, roof, 0, 0, 0)
      buildings.building(x, z, 16, 14, h + 6, 0.06, wall, roof, 0, 0, 0)
      buildingCount++
      towerCount++
    }
  }

  // Bridges: Thu Thiem (2008, Nguyen Huu Canh -> Mai Chi Tho) and
  // Ba Son (2022, Ton Duc Thang -> Thu Thiem, 113 m leaning pylon).
  cableStayed(bridgeConcrete, bridgeCables, glow, [338, -546], [586, -626], groundY + 9, 0.52, 82, 0, 21)
  cableStayed(bridgeConcrete, bridgeCables, glow, [152, -706], [542, -792], groundY + 9, 0.42, 113, 26, 24)
  // Kinh Thanh Da bridge (only road access to the peninsula)
  bridgeConcrete.beam([-888, groundY + 0.4, 348], [-848, groundY + 5.5, 352], 13, 1.4, new T.Color(0x9aa0a4))
  bridgeConcrete.beam([-848, groundY + 5.5, 352], [-812, groundY + 5.5, 364], 13, 1.4, new T.Color(0xa8adb1))
  bridgeConcrete.beam([-812, groundY + 5.5, 364], [-776, groundY + 0.4, 382], 13, 1.4, new T.Color(0x9aa0a4))

  // Small road bridges where far roads cross canals (Thi Nghe / Xuyen Tam).
  for (const [cx, cz, dx, dz, w] of [
    [-43, -486, 0, -1, 27],
    [-482, -156, 1, 0.1, 18],
    [-472, 4, 1, -0.1, 18],
    [-800, 150, -0.79, -0.62, 24], // Pham Van Dong over Rach Xuyen Tam
    [-438, -188, -0.4, -1, 16] // Dinh Bo Linh over the Thi Nghe canal
  ] as [number, number, number, number, number][]) {
    const ll = Math.hypot(dx, dz)
    const ux = dx / ll
    const uz = dz / ll
    bridgeConcrete.beam(
      [cx - ux * 34, groundY + 0.3, cz - uz * 34],
      [cx - ux * 16, groundY + 2.4, cz - uz * 16],
      w,
      1.1,
      new T.Color(0x9aa0a4)
    )
    bridgeConcrete.beam(
      [cx - ux * 16, groundY + 2.4, cz - uz * 16],
      [cx + ux * 16, groundY + 2.4, cz + uz * 16],
      w,
      1.1,
      new T.Color(0xa8adb1)
    )
    bridgeConcrete.beam(
      [cx + ux * 16, groundY + 2.4, cz + uz * 16],
      [cx + ux * 34, groundY + 0.3, cz + uz * 34],
      w,
      1.1,
      new T.Color(0x9aa0a4)
    )
  }

  // Trees: parks, riverbanks, canal banks, road sides, scattered in districts.
  let treeCount = 0
  const trunk = new T.Color(0x5b4636)
  const treeDensity = Math.pow(density, 0.7)
  const addTree = (x: number, z: number, h: number) => {
    trees.tree(x, z, h, trunk, pick(rnd, LEAVES, 0.16), rnd)
    treeCount++
  }
  for (const p of PARKS) {
    const n = Math.round(p.trees * treeDensity)
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2
      const rr = Math.sqrt(rnd()) * 0.92
      const lx = Math.cos(a) * p.rx * rr
      const lz = Math.sin(a) * p.rz * rr
      const cos = Math.cos(p.ry)
      const sin = Math.sin(p.ry)
      const tx = p.cx + lx * cos + lz * sin
      const tz = p.cz - lx * sin + lz * cos
      if (onRoadOrWater(tx, tz)) continue
      addTree(tx, tz, 6.5 + rnd() * 6)
    }
  }
  // Cong vien da cau Sai Gon: lawn + shade trees on the east bridgehead,
  // kept off Tran Nao and clear of the near-field Thao Dien towers
  {
    const n = Math.round(95 * treeDensity)
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2
      const rr = Math.sqrt(rnd()) * 0.9
      const tx = 178 + Math.cos(a) * 96 * rr
      const tz = 322 + Math.sin(a) * 40 * rr
      if (onRoadOrWater(tx, tz)) continue
      addTree(tx, tz, 6.5 + rnd() * 6)
    }
    // Street trees in front of the Vincom Mega Mall block
    for (let z = 508; z <= 688; z += 18) {
      if (rnd() > treeDensity) continue
      addTree(-58 + (rnd() - 0.5) * 4, z + (rnd() - 0.5) * 6, 6 + rnd() * 4)
    }
  }
  const bankTrees = (pts: Pt[], halfW: number, step: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i]
      const [x1, z1] = pts[i + 1]
      const len = Math.hypot(x1 - x0, z1 - z0)
      const steps = Math.floor(len / step)
      for (let s = 0; s <= steps; s++) {
        if (rnd() > treeDensity) continue
        const t = steps === 0 ? 0 : s / steps
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        if (Math.hypot(x, z) < 395) continue // near banks already planted
        const dx = x1 - x0
        const dz = z1 - z0
        const ll = Math.hypot(dx, dz) || 1
        for (const side of [-1, 1]) {
          if (rnd() < 0.3) continue
          const off = side * (halfW + 5 + rnd() * 9)
          const tx = x + (-dz / ll) * off
          const tz = z + (dx / ll) * off
          if (Math.hypot(tx, tz) > 985) continue
          if (inPark(tx, tz) || inHandBuiltCluster(tx, tz) || onRoadOrWater(tx, tz)) continue
          addTree(tx, tz, 6 + rnd() * 6.5)
        }
      }
    }
  }
  for (const river of RIVERS) bankTrees(river.pts, river.w / 2, 26)
  for (const canal of CANALS) bankTrees(canal.pts, canal.w / 2, 22)
  for (const road of ROADS) if (road.glow) bankTrees(road.pts, road.w / 2 + 2, 34)
  // scattered street trees inside districts (accept test keeps them off roads)
  const scatter = Math.round(1150 * treeDensity)
  for (let i = 0; i < scatter; i++) {
    const zone = ZONES[Math.floor(rnd() * ZONES.length)]
    const x = zone.cx + (rnd() - 0.5) * zone.halfW * 2
    const z = zone.cz + (rnd() - 0.5) * zone.halfD * 2
    if (!isClear(x, z, 2)) continue
    addTree(x, z, 5.5 + rnd() * 5.5)
  }
  // Garden trees: Thao Dien villas and the Thanh Da peninsula read from
  // above as canopy first, roofs second
  const gardenScatter: [number, number, number, number, number][] = [
    // attempts, x0, x1, z0, z1
    [420, -420, 460, 300, 980], // Thao Dien
    [300, -940, -300, 360, 960] // Thanh Da / Binh Quoi
  ]
  for (const [attempts, x0, x1, z0, z1] of gardenScatter) {
    const n = Math.round(attempts * treeDensity)
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0)
      const z = z0 + rnd() * (z1 - z0)
      if (!isClear(x, z, 2)) continue
      addTree(x, z, 7 + rnd() * 6)
    }
  }

  // Materials. exteriorEmissive routes night gain through the existing
  // daylight system (0 by day, 2.25 at night) and 2126 kills emissive.
  const { map, emissiveMap } = facadeTextures(rnd)
  const buildingMat = new T.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04
  })
  buildingMat.userData = { exteriorEmissive: true, cityFacade: true, noAtlas: true, farCity: 'buildings' }

  const groundMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 })
  groundMat.userData = { noAtlas: true, farCity: 'ground' }
  const waterMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.34
  })
  waterMat.userData = { noAge: true, saigonRiver: true, noAtlas: true, farCity: 'water' }
  const roadMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 })
  roadMat.userData = { noAtlas: true, farCity: 'roads' }
  const glowMat = new T.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffe2b0,
    emissive: 0xffbe78,
    emissiveIntensity: 0.85,
    roughness: 0.5,
    metalness: 0
  })
  glowMat.userData = { exteriorEmissive: true, cityLamp: true, noAtlas: true, farCity: 'glow' }
  const treeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  treeMat.userData = { organic: true, sway: false, noAtlas: true, farCity: 'trees' }
  const concreteMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 })
  concreteMat.userData = { noAtlas: true, farCity: 'bridges' }
  const cableMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.55 })
  cableMat.userData = { noAtlas: true, farCity: 'cables' }

  const meshes: [Bucket, T.Material, string][] = [
    [ground, groundMat, 'Far city ground'],
    [water, waterMat, 'Far city river'],
    [roads, roadMat, 'Far city roads'],
    [buildings, buildingMat, 'Far city buildings'],
    [trees, treeMat, 'Far city trees'],
    [bridgeConcrete, concreteMat, 'Far bridges'],
    [bridgeCables, cableMat, 'Far bridge cables'],
    [glow, glowMat, 'Far city night glow']
  ]
  let triangles = 0
  for (const [bucket, mat, name] of meshes) {
    const mesh = bucket.build(mat, name)
    mesh.userData.farCity = mat.userData.farCity
    if (name === 'Far city river') {
      mesh.userData.saigonRiver = true
      mesh.receiveShadow = false
    }
    if (name === 'Far city trees' || name === 'Far city night glow') mesh.receiveShadow = false
    parent.add(mesh)
    triangles += bucket.triangles
  }

  const stats: FarCityStats = {
    buildings: buildingCount,
    towers: towerCount,
    trees: treeCount,
    triangles,
    drawCalls: meshes.length,
    density
  }
  parent.userData.farCityStats = stats
  return stats
}
