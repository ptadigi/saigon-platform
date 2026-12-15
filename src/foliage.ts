import * as T from 'three'
import { random, rod } from './parts'
import { yieldPage } from './startup'
import { trackLevel, waterMargin } from './waterline'

const { sin, cos, PI } = Math
const tau = PI * 2

let sharedFoliageMat: T.MeshStandardMaterial | null = null

export function foliageMaterial() {
  if (sharedFoliageMat) return sharedFoliageMat
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  const rng = random(2618)

  const line = (x: number, y: number, u: number, v: number, w: number, color: string) => {
    g.lineWidth = w
    g.strokeStyle = color
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(0.62 * x + 0.38 * u, 0.38 * y + 0.62 * v, u, v)
    g.stroke()
  }

  function drawBroadleaf(fenestrated: boolean) {
    g.fillStyle = '#ebedc8'
    g.beginPath()
    g.moveTo(256, 462)
    for (const s of [-1, 1]) {
      g.moveTo(256, 462)
      if (fenestrated) {
        g.bezierCurveTo(256 + s * 68, 494, 256 + s * 155, 444, 256 + s * 234, 418)
        g.quadraticCurveTo(256 + s * 212, 344, 256 + s * 145, 294)
        g.quadraticCurveTo(256 + s * 158, 256, 256 + s * 224, 240)
        g.quadraticCurveTo(256 + s * 148, 194, 256 + s * 98, 188)
        g.quadraticCurveTo(256 + s * 56, 174, 256, 10)
      } else {
        g.bezierCurveTo(256 + s * 288, 392, 256 + s * 236, 174, 256, 8)
      }
      g.closePath()
    }
    g.fill()
    g.save()
    g.clip()
    for (const s of [1, -1]) {
      const shade = g.createLinearGradient(256, 0, 256 + s * 228, 0)
      shade.addColorStop(0, '#222d1e88')
      shade.addColorStop(0.32, s === 1 ? '#6476525e' : '#4e5f3a2a')
      shade.addColorStop(1, '#7a875414')
      g.fillStyle = shade
      g.fillRect(256, 0, s * 248, 512)
      for (let j = 0; j < 18; j++) {
        const y = 452 - j * 22
        const x = 256 + s * (50 + sin(j * 0.19) * 188)
        line(256, y, x, y - 112, 1.8, '#f5edba6c')
        for (let k = 1; k < 6; k++) {
          const px = 256 + ((x - 256) * k) / 6
          line(px, y - (112 * k) / 6, px + s * 38, y - (112 * k) / 6 - 14, 0.9, '#f3e8a752')
        }
      }
      if (fenestrated) {
        for (const [x, y] of [
          [214, 418],
          [214, 238],
          [144, 286]
        ]) {
          line(256, 456, 256 + s * x, y, 4.6, '#fafadfba')
        }
      }
    }
    for (let j = 0; j < 14000; j++) {
      g.fillStyle = rng() < 0.56 ? '#1b300e26' : '#fcfbb82c'
      g.fillRect(rng() * 512, rng() * 512, 1 + rng() ** 4 * 7, 2 + rng() ** 4 * 5)
    }
    g.restore()
    line(256, 510, 256, 18, 4.8, '#fffecd')
    line(259, 450, 259, 20, 2, '#4a582964')
  }

  // Q0: Ficus/banyan glossy leaf (top-left)
  drawBroadleaf(false)
  // Q1: Split pothos/monstera leaf (top-right)
  g.save()
  g.translate(512, 0)
  drawBroadleaf(true)
  g.restore()
  // Q2: Tropical fern frond (bottom-left)
  g.save()
  g.translate(0, 512)
  for (let j = 0; j < 26; j++) {
    const y = 446 - j * 15.8
    const w = (0.45 + 0.55 * sin(((j + 1) / 27) * PI)) * (1 - j / 32) * 230
    for (const s of [-1, 1]) {
      g.save()
      g.translate(256, y + rng() * 5)
      g.scale(s, 1)
      g.rotate(-0.32 - j * 0.018)
      const span = w * (0.84 + rng() * 0.2)
      for (let k = 0; k < 18; k++) {
        const x = (span * k) / 19
        const r = (1 - k / 22) * (0.72 + rng() * 0.45)
        line(x, 0, x + span * 0.09, -13 * r, 6.8 * r, '#cbd6a4')
        line(x, 0, x + span * 0.09, 12 * r, 6 * r, '#aab482')
      }
      line(0, 0, span, 0, 2, '#e8e9b0')
      g.restore()
    }
  }
  line(256, 510, 256, 8, 4.8, '#b4ab6d')
  g.restore()
  // Q3: Sedge / tropical river grass clump (bottom-right)
  g.save()
  g.translate(512, 512)
  for (let j = 0; j < 64; j++) {
    const x = 128 + rng() * 256
    const tip = 16 + rng() ** 1.2 * 290
    const dx = (x - 256) * 0.64 + rng() * 144 - 72
    const width = 2.4 + rng() * 5.8
    const grad = g.createLinearGradient(0, tip, 0, 510)
    grad.addColorStop(0, rng() < 0.22 ? '#fffac0' : '#e8f2cf')
    grad.addColorStop(0.5, '#bdc792')
    grad.addColorStop(1, '#393b25')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(x, 510)
    g.quadraticCurveTo(x + dx * 0.18, tip + 42, x + dx, tip)
    g.quadraticCurveTo(x + dx * 0.18 + width, tip + 46, x + width, 510)
    g.fill()
  }
  g.restore()

  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.generateMipmaps = true
  sharedFoliageMat = new T.MeshStandardMaterial({
    map,
    roughness: 0.74,
    metalness: 0.02,
    vertexColors: true,
    alphaTest: 0.34,
    side: T.DoubleSide
  })
  sharedFoliageMat.userData = { organic: true, sway: true, noAtlas: true, finish: 'foliage' }
  return sharedFoliageMat
}

export function createLeafBuilder(root: T.Group, rng: () => number) {
  const palette = [0x4c7c32, 0x5c8c38, 0x3b6928, 0x6c9c42, 0x7aa444, 0x385e2a].map(c => new T.Color(c))
  const dryColor = new T.Color(0xb89648)
  const col = new T.Color()
  const p: number[] = []
  const colors: number[] = []
  const uv: number[] = []
  const ix: number[] = []
  const dir = new T.Vector3()
  const side = new T.Vector3()

  function blade(
    at: T.Vector3,
    type: 0 | 1 | 2 | 3,
    theta: number,
    length: number,
    width: number,
    tilt = 0.25,
    bend = 0.25,
    tint = rng(),
    roll = 0,
    dry = false
  ) {
    const base = p.length / 3
    const cPitch = cos(tilt)
    dir.set(cos(theta) * cPitch, sin(tilt), sin(theta) * cPitch)
    side.set(-sin(theta), 0, cos(theta)).addScaledVector(new T.Vector3(0, 1, 0), roll * 0.45).normalize()
    if (dry) col.copy(dryColor)
    else col.copy(palette[Math.floor(Math.abs(tint) * palette.length) % palette.length])
    col.multiplyScalar(0.64 + rng() * 0.56)

    const segments = type === 3 ? 1 : 2
    const qCol = type % 2
    const qRow = Math.floor(type / 2)
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const arc = length * bend * t * t
      for (const s of [-1, 1]) {
        const lat = s * width * 0.5
        p.push(
          at.x + dir.x * length * t + side.x * lat,
          at.y + dir.y * length * t + side.y * lat - arc,
          at.z + dir.z * length * t + side.z * lat
        )
        const bright = 0.72 + t * 0.42
        colors.push(col.r * bright, col.g * bright, col.b * bright)
        uv.push((qCol + 0.5 + 0.48 * s) * 0.5, 1 - (qRow + (1 - t) * 0.985) * 0.5)
      }
      if (i > 0) {
        const a = base + (i - 1) * 2
        ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }

  function finish() {
    if (!ix.length) return null
    const geometry = new T.BufferGeometry()
    geometry.setIndex(ix)
    geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, foliageMaterial())
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }

  return { blade, finish }
}

export function createTropicalWoodland(root: T.Group, seed = 91834) {
  const rng = random(seed)
  const range = (a: number, b: number) => a + (b - a) * rng()
  const barkMat = new T.MeshStandardMaterial({ color: 0x4b402f, roughness: 0.94, metalness: 0.02 })
  barkMat.userData = { organic: true, sway: false, finish: 'bark' }
  const { blade, finish } = createLeafBuilder(root, rng)

  function limb(points: T.Vector3[], r0: number, r1: number, sides = 6) {
    for (let i = 0; i < points.length - 1; i++) {
      const t = i / (points.length - 1)
      const r = r0 + (r1 - r0) * t
      rod(root, barkMat, points[i].x, points[i].y, points[i].z, points[i + 1].x, points[i + 1].y, points[i + 1].z, r, sides)
    }
  }

  function cluster(center: T.Vector3, size: number, cards = 8) {
    for (let i = 0; i < cards; i++) {
      const a = i * 2.399 + rng() * 0.8
      const r = size * 0.28 * Math.sqrt(i / cards)
      const at = new T.Vector3(center.x + cos(a) * r, center.y + range(-0.18, 0.26) * size, center.z + sin(a) * r)
      const type: 0 | 1 | 2 = rng() < 0.72 ? 0 : 1
      blade(
        at,
        type,
        a + range(-0.7, 0.7),
        size * range(0.55, 0.95),
        size * range(0.42, 0.72),
        range(-0.35, 0.55),
        range(0.18, 0.42),
        rng(),
        range(-0.6, 0.6)
      )
    }
  }

  function tree(x: number, y: number, z: number, height: number, sparse = false) {
    const stem: T.Vector3[] = []
    const slope = range(-0.11, 0.11)
    const wave = rng() * tau
    const radius = height * range(0.018, 0.036)
    for (let i = 0; i <= 5; i++) {
      const t = i / 5
      stem.push(
        new T.Vector3(
          x + height * t * (slope + 0.045 * sin(wave + i * 1.4)),
          y + height * t * 0.84,
          z + t * height * 0.06 * cos(wave + i)
        )
      )
    }
    limb(stem, radius, radius * 0.16, sparse ? 5 : 7)
    const boughs = sparse ? 6 : 11
    const w = range(0.22, 0.38) * height
    for (let i = 0; i < boughs; i++) {
      const t = i / boughs
      const start = stem[2 + Math.floor(t * 3)]
      const angle = wave + i * 2.399
      const r = w * range(0.7, 1.2) * (1 - t * 0.45)
      const end = start.clone().add(new T.Vector3(r * cos(angle), height * range(0.11, 0.25), r * sin(angle)))
      const mid = start.clone().lerp(end, 0.54)
      mid.y -= 0.04 * height
      limb([start, mid, end], radius * (0.52 - t * 0.22), radius * 0.07, 4)
      cluster(end, height * range(0.22, 0.34), sparse ? 5 : 8)
    }
    cluster(stem[5], height * 0.3, sparse ? 6 : 9)
  }

  function vine(points: T.Vector3[]) {
    limb(points, 0.036, 0.012, 4)
  }

  return { tree, cluster, vine, limb, blade, finish }
}

export async function buildStationOvergrowth(root: T.Group) {
  const rng = random(832177)
  const range = (a: number, b: number) => a + (b - a) * rng()
  const { blade, finish } = createLeafBuilder(root, rng)
  const woody = new T.MeshStandardMaterial({ color: 0x4b4029, roughness: 0.94, metalness: 0.02 })
  woody.userData = { organic: true, sway: false, finish: 'bark' }

  const leaf = (at: T.Vector3, size: number, theta: number, tint: number) => {
    const h = size * range(0.74, 1.32)
    blade(at, rng() < 0.72 ? 0 : 1, theta, h, h * range(0.75, 1.0), range(-0.95, 0.16), 0.28, tint, range(-0.75, 0.75))
  }

  function vineStrand(x: number, y: number, z: number, len: number, size = 0.13, spread = 0.065) {
    const n = Math.ceil(len / 0.085)
    let prev = new T.Vector3(x, y, z)
    const phase = rng() * tau
    const lean = range(-0.16, 0.16)
    const tint = rng()
    for (let j = 1; j <= n; j++) {
      const t = j / n
      const next = new T.Vector3(x + lean * len * t + spread * sin(t * 7 + phase), y - len * t, z + spread * cos(t * 8 + phase))
      if (j % 3 === 0 || j === n) {
        rod(root, woody, prev.x, prev.y, prev.z, next.x, next.y, next.z, 0.005 * (1.2 - t * 0.75), 4)
        prev = next
      }
      if (rng() < 0.1) continue
      const a = phase + j * 2.35
      const h = size * (1.22 - t * 0.58)
      leaf(next, h, a, tint + rng() * 0.24)
      if (rng() < 0.4) leaf(next, h * 0.84, a + 2.6, tint + rng() * 0.28)
    }
  }

  function rosette(x: number, y: number, z: number, h: number, fern = false) {
    const tint = rng()
    const n = fern ? 10 : 12
    const at = new T.Vector3(x, y, z)
    for (let k = 0; k < n; k++) {
      const angle = k * 2.399 + z * 0.4 + rng() * 0.25
      const l = h * range(0.76, 1.38)
      blade(at, fern ? 2 : 1, angle, l, l * (fern ? 0.46 : 0.34), 0.52 + (0.85 * k) / n, range(0.18, 0.38), tint + rng() * 0.18, range(-0.6, 0.6))
    }
  }

  function grassTuft(x: number, y: number, z: number, h: number) {
    const a0 = rng() * tau
    const tint = rng()
    const dry = rng() < 0.06
    for (let i = 0; i < 3; i++) {
      const at = new T.Vector3(x + range(-0.05, 0.05), y - 0.024, z + range(-0.05, 0.05))
      blade(at, 3, a0 + i * 2.09, h * range(0.72, 1.25), Math.min(0.5, h) * range(0.72, 1.15), range(0.96, 1.5), 0.02, tint + i * 0.04, 0, dry)
    }
  }

  // 1. Aerial hanging liana curtains along 137.5m canopy eaves & torn skylight bays
  for (const eaveX of [-31.0, 14.2]) {
    for (let j = 0; j < 34; j++) {
      const z = range(-66, 66)
      const count = Math.floor(range(2, 4))
      for (let c = 0; c < count; c++) {
        vineStrand(eaveX + range(-0.35, 0.35), 6.85, z + range(-0.5, 0.5), range(1.1, 3.2), range(0.1, 0.17))
      }
    }
  }
  for (const platCX of [0.0, -16.8]) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 26; j++) {
        const z = range(-64, 64)
        vineStrand(platCX + side * range(3.6, 4.1), 7.1, z, range(1.2, 3.1), range(0.09, 0.16))
      }
      // Torn skylight shafts pouring roots around torn roof bays (matching probes.ts & future.ts)
      for (const bayZ of [-36, -28, -4, 4, 36, 44]) {
        for (let c = 0; c < 4; c++) {
          vineStrand(platCX + side * range(1.4, 3.1), 7.6, bayZ + range(-2.5, 2.5), range(1.6, 3.4), range(0.11, 0.18))
        }
      }
      // Platform edge cracks & PSD coping moss + wild grass skirts (136m)
      for (let i = 0; i < 820; i++) {
        const z = range(-66.5, 66.5)
        const x = platCX + side * range(3.58, 4.1)
        const m = waterMargin(x, z)
        if (m > 0.12) continue
        const h = Math.max(0.08, 0.24 + 0.16 * sin(z * 1.4) + 0.12 * sin(z * 3.5)) * (m > -0.1 ? 0.55 : 0.85)
        grassTuft(x, 0, z, h * range(0.55, 1.35))
        if (i % 6 === 0) rosette(x, 0, z, h * range(0.65, 1.35), i % 12 === 0)
      }
    }
  }

  // Outer track viaduct parapet sedges (x = +9.6, -26.4)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 720; i++) {
      const z = range(-78, 78)
      const x = side > 0 ? range(9.1, 9.75) : range(-26.55, -25.85)
      const h = range(0.14, 0.72) + Math.max(0, sin(z * 0.85)) * 0.38
      grassTuft(x, trackLevel - 0.1, z, h)
      if (i % 7 === 0) rosette(x, trackLevel - 0.08, z, Math.min(0.8, h * 0.9), true)
    }
  }

  await yieldPage()

  // 2. Puddle-rim fringes & tile expansion joint weeds across 136m Platforms A & B
  for (const [platCX, isPlatA] of [
    [0.0, true],
    [-16.8, false]
  ] as [number, boolean][]) {
    const count = isPlatA ? 2400 : 1600
    for (let i = 0; i < count; i++) {
      const lx = range(-4.05, 4.05)
      const x = platCX + lx
      const z = range(-66.5, 66.5)
      const m = waterMargin(x, z)
      if (m > 0.015 || m < -0.34) continue
      if (Math.abs(lx) < 1.95 && z > -20.6 && z < -8.4) continue
      if (isPlatA && Math.abs(lx) < 1.95 && z > 8.4 && z < 20.6) continue
      if (!isPlatA && Math.abs(lx) < 1.05 && z > 8.4 && z < 20.6) continue
      if (Math.abs(lx) < 1.5 && Math.abs(z) < 1.5) continue
      const h = range(0.075, 0.2) * (0.85 + 0.3 * sin(z * 4.2))
      grassTuft(x, 0, z, h)
      if (i % 7 === 0) rosette(x, 0, z, h * 1.15, i % 14 === 0)
    }
  }

  // 3. Banyan climbing vines spiraling up cylindrical columns (x in [-19.2, -14.4, -2.4, +2.4], z = -64..+64 step 8)
  const colXs = [-19.2, -14.4, -2.4, 2.4]
  for (let z = -64; z <= 64; z += 8) {
    for (let ci = 0; ci < colXs.length; ci++) {
      // Spiral dense vines on alternating bays so platform stays organic yet clean
      if ((Math.abs(z / 8) + ci) % 2 !== 0) continue
      const cx = colXs[ci]
      for (let j = 0; j < 3; j++) {
        const phase = rng() * tau
        let prev = new T.Vector3(cx, 0, z)
        for (let k = 1; k <= 34; k++) {
          const t = k / 34
          const legY = t * 4.12
          const theta = phase + t * 5.8 + 0.28 * sin(11 * t + j)
          const r = 0.205 + 0.026 * sin(t * 15 + j) ** 2
          const next = new T.Vector3(cx + r * cos(theta), legY, z + r * sin(theta))
          rod(root, woody, prev.x, prev.y, prev.z, next.x, next.y, next.z, 0.011 * (1.5 - t * 0.75), 5)
          if (rng() < 0.82) {
            leaf(next, range(0.068, 0.165), theta + range(-1.1, 1.1), j * 0.22 + rng() * 0.3)
          }
          prev = next
        }
        // Surface root tendrils creeping out across granite platform tiles
        let rp = new T.Vector3(cx + 0.24 * cos(phase), 0.045, z + 0.24 * sin(phase))
        const rootLen = range(0.45, 1.35)
        for (let k = 1; k <= 10; k++) {
          const t = k / 10
          const a = phase + 0.14 * sin(k * 0.9)
          const nx = cx + (0.24 + rootLen * t) * cos(a)
          const nz = z + (0.24 + rootLen * t) * sin(a)
          const ny = 0.01 + 0.04 * (1 - t) ** 3
          rod(root, woody, rp.x, rp.y, rp.z, nx, ny, nz, 0.024 * (1 - t) + 0.005, 5)
          if (rng() < 0.5) grassTuft(nx, 0, nz, range(0.09, 0.24))
          rp = new T.Vector3(nx, ny, nz)
        }
      }
      rosette(cx + range(-0.28, 0.28), 0, z + range(-0.35, 0.35), range(0.26, 0.58), rng() < 0.5)
    }
  }

  // 4. 1F Concourse portal & pier overgrowth (y = -5.4m)
  for (const [px, pz] of [
    [7.4, -15.8],
    [7.4, -12.6],
    [-24.1, -15.8],
    [-24.1, -12.6],
    [4.8, -16],
    [-5.8, -16],
    [-11.8, 16],
    [-21.8, 16]
  ]) {
    vineStrand(px + range(-0.2, 0.2), -2.35, pz + range(-0.2, 0.2), range(1.1, 2.2), range(0.09, 0.14))
    rosette(px + range(-0.3, 0.3), -5.38, pz + range(-0.3, 0.3), range(0.24, 0.45), true)
  }

  await yieldPage()
  finish()
}

export function buildCanalLotusAndHyacinths(root: T.Group) {
  const rng = random(91147)
  const range = (a: number, b: number) => a + (b - a) * rng()
  const p: number[] = []
  const rgb: number[] = []
  const ix: number[] = []
  const uv: number[] = []
  const color = new T.Color()

  function vertex(x: number, y: number, z: number, c: number, v = 1, sway = 0, thickness = 0.95) {
    color.setHex(c)
    rgb.push(color.r * v, color.g * v, color.b * v)
    p.push(x, y, z)
    uv.push(thickness, sway)
    return p.length / 3 - 1
  }

  const strips = new Map<number, { x: number; z: number; r: number }[]>()
  function pad(x: number, z: number, r: number) {
    const strip = Math.floor(z * 2)
    for (let i = strip - 1; i <= strip + 1; i++) {
      const neighbours = strips.get(i)
      if (!neighbours) continue
      for (const other of neighbours) {
        r = Math.min(r, (Math.hypot(other.x - x, other.z - z) - other.r) * 0.96)
      }
    }
    if (r < 0.036) return 0
    if (!strips.has(strip)) strips.set(strip, [])
    strips.get(strip)!.push({ x, z, r })

    const origin = tau * rng()
    const y = trackLevel + range(0.005, 0.015)
    const hue = [0x588a28, 0x6ca134, 0x387a34, 0x628e30, 0x347438, 0x8ca02c][Math.floor(6 * rng())]
    const core = vertex(x, y, z, 0xa2bc4e, 0.88, 0, 1.6)
    const n = r > 0.08 ? 28 : 14
    const split = range(0.02, 0.075)
    const oval = range(0.82, 0.98)

    for (let i = 0; i <= n; i++) {
      const a = origin + (split + (i / n) * (2 - 2 * split)) * PI
      const torn = rng() < 0.03
      const w = r * (torn ? 0.84 : range(0.96, 1.02))
      const edge = y + r * (0.048 + 0.024 * sin(5 * a) + 0.044 * cos(3 * a))
      const u = cos(a) * w
      const v = sin(a) * w * oval
      const j = vertex(x + 0.62 * u, y + r * (i % 3 ? 0.004 : -0.018), z + 0.62 * v, hue, i % 3 ? 0.68 : 1.05)
      vertex(x + u, edge, z + v, torn ? 0x926824 : hue, range(0.84, 1.32), 0, 0.56)
      if (i > 0) ix.push(core, j, j - 2, j - 2, j, j - 1, j - 1, j, j + 1)
    }
    return r
  }

  function bloom(x: number, y: number, z: number, r: number, violetHyacinth: boolean, petals: number) {
    const tint = violetHyacinth ? (rng() > 0.3 ? 0x9d7ae6 : 0xb799f4) : rng() > 0.45 ? 0xfff8ea : 0xff9ec2
    const wave = 0.05
    for (let i = 0; i < petals; i++) {
      const a = i * 2.4
      const inner = i / petals
      const dx = cos(a) * r
      const dz = sin(a) * r
      const w = violetHyacinth ? 0.24 : 0.22
      const b = 1 - 0.46 * inner
      const h = r * (violetHyacinth ? 0.55 + 0.75 * inner : 0.34 + 0.65 * inner)
      const c = vertex(x, y, z, violetHyacinth ? 0xf6cf3c : 0xffb910, 0.85, wave)
      for (const s of [-1, 1]) {
        vertex(x + dx * b * 0.52 + dz * w * s, y + h * 0.36, z + dz * b * 0.52 - dx * w * s, tint, 0.88, wave)
      }
      vertex(x + dx * b * 0.66, y + h * 0.25, z + dz * b * 0.66, tint, 0.65, wave)
      vertex(x + dx * b, y + h, z + dz * b, tint, 1.4, wave, 0.36)
      ix.push(c, c + 1, c + 3, c, c + 3, c + 2, c + 1, c + 4, c + 3, c + 3, c + 4, c + 2)
    }
    const coreH = y + r * (violetHyacinth ? 0.72 : 0.62)
    const id = vertex(x, coreH, z, 0xffdc26, 1.42, wave)
    for (let i = 0; i <= 6; i++) {
      const a = (i * tau) / 6
      const j = vertex(x + 0.28 * r * cos(a), y + 0.14 * r, z + 0.28 * r * sin(a), 0xeea010, 0.95, wave)
      if (i > 0) ix.push(id, j, j - 1)
    }
  }

  function inTrackChannel(u: number, r: number) {
    const eastOuter = u > 4.42 + r && u < 9.5 - r
    const centerTwo = u > -12.3 + r && u < -4.42 - r
    const westOuter = u > -26.3 + r && u < -21.25 - r
    return eastOuter || centerTwo || westOuter
  }

  function colony(x: number, z: number, count: number, wide: boolean) {
    // Avoid colliding with derelict train on Track 2 (x in [-7.8, -4.3], z in [-12, +15.5])
    if (x < -4.3 && x > -7.8 && z > -12 && z < 15.5) return
    const centre = pad(x, z, 0.115)
    if (centre > 0.068) bloom(x, trackLevel + 0.02, z, centre * range(0.7, 1.04), rng() < 0.55, 14)
    const phase = rng() * tau
    for (let k = 1; k <= count; k++) {
      const t = Math.sqrt(k)
      const a = phase + k * 2.399 + range(-0.28, 0.28)
      const u = x + 0.16 * cos(a) * t * (wide ? 1 : 0.65)
      const v = z + 0.22 * sin(a) * t
      const r = range(0.055, 0.155) * (1 - (k / count) * 0.55)
      if (!inTrackChannel(u, r)) continue
      if (u < -4.25 && u > -7.9 && v > -12 && v < 15.5) continue
      const size = pad(u, v, r)
      if (size > 0.054 && k > 3 && rng() > 0.88) {
        bloom(u, trackLevel + 0.018, v, size * 0.66, rng() < 0.65, 11)
      }
    }
  }

  for (let z = -66; z <= 66; z += range(2.4, 4.4)) {
    colony(range(6.8, 8.8), z, 18, true)
    colony(range(4.8, 5.6), z + 1.1, 12, false)
    colony(-range(4.8, 5.6), z + 0.8, 12, false)
    colony(-range(7.8, 11.4), z + 1.4, 16, true)
    colony(-range(22.0, 25.4), z + 0.9, 16, true)
  }

  const g = new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({
    roughness: 0.56,
    metalness: 0.02,
    vertexColors: true,
    side: T.DoubleSide
  })
  mat.userData = { organic: true, sway: true, noAtlas: true, finish: 'pond' }
  const mesh = new T.Mesh(g, mat)
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
}
