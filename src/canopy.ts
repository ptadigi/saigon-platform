import * as T from 'three'
import { blockAt } from './nav'
import { block, box, label, paint, rod, slab, tube } from './parts'
import { photoTexture, surfaceMap } from './textures'

const archWhite = paint(0xf2f4f6, 0.38, 0.28)
const trimSteel = paint(0xd4dae0, 0.34, 0.58)
trimSteel.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.35, normal: 0.2 } }
const darkIron = paint(0x303740, 0.52, 0.56)
const metroBlue = paint(0x0077c8, 0.38, 0.22)
const warmLamp = paint(0xfff5e0, 0.32, 0.08, 2.2)
const uplightGlow = paint(0xffeed6, 0.25, 0.06, 1.85)
const cableMat = paint(0x282f36, 0.65, 0.3)

const CANOPY_MIN_X = -31.4
const CANOPY_MAX_X = 14.6
const CANOPY_MID_X = -8.4
const CANOPY_HALF_W = 23.0 // 46.0m total width
const CANOPY_MIN_Z = -68.75
const CANOPY_MAX_Z = 68.75 // 137.5m total length

function upperArchY(x: number) {
  const u = (x - CANOPY_MID_X) / CANOPY_HALF_W
  return 9.3 - 2.4 * u * u // 9.30m apex -> 6.90m eaves
}

function lowerArchY(x: number) {
  const u = (x - CANOPY_MID_X) / CANOPY_HALF_W
  return 8.4 - 2.2 * u * u // 8.40m apex -> 6.20m eaves
}

// Membrane surface offsets, shared by the panel geometry and the seam cords
// so the cords sit flush on the membrane instead of floating above the sag.
const MEMBRANE_LIFT = 0.09
const MEMBRANE_SAG = 0.07
const MEMBRANE_BULGE = 0.05

function makeTensileMat() {
  // Real-photo membrane (W-06 aerial, docs/photo-lane1.md). The extracted
  // panel photo contains one broad diagonal valley-shadow band across its
  // middle (the large-module shadow visible in W-06); tiling it verbatim on
  // every 5.75m x 8m panel would repeat that band ~144 times and grey the
  // roof. Sample only the clean lower strip of the photo (v 0.03..0.37,
  // mean albedo ~232/255) so the top face stays bright white; the panel
  // divisions themselves are modelled as seam cords (buildMembraneSeams).
  // Falls back to the procedural tensile weave when the photo is absent.
  const raw = photoTexture('membrane')
  let photo: T.Texture | undefined
  if (raw) {
    photo = raw.clone()
    photo.repeat.set(1, 0.34)
    photo.offset.set(0, 0.03)
    photo.needsUpdate = true
  }
  const m = new T.MeshStandardMaterial({
    map: photo ?? surfaceMap('tensile'),
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0.04,
    emissive: 0xffe4c4,
    emissiveMap: photo,
    emissiveIntensity: 0.1,
    side: T.DoubleSide
  })
  m.userData.finish = 'tensile'
  return m
}

function makeColumnPlaqueMat() {
  return label(256, 512, ctx => {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 256, 512)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(10, 10, 236, 118)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px "DejaVu Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('L1 · 05', 128, 68)

    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(10, 136, 236, 366)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    ctx.fillText('GA TÂN CẢNG', 128, 200)
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
    ctx.fillText('TAN CANG STATION', 128, 240)
    ctx.fillStyle = '#0077c8'
    ctx.fillRect(36, 276, 184, 4)
    ctx.fillStyle = '#334155'
    ctx.font = 'bold 22px "DejaVu Sans", sans-serif'
    ctx.fillText('TUYẾN SỐ 1', 128, 326)
    ctx.font = '18px "DejaVu Sans", sans-serif'
    ctx.fillText('Bến Thành ⇄ Suối Tiên', 128, 366)
    ctx.fillStyle = '#eab308'
    ctx.fillRect(28, 412, 200, 62)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 18px "DejaVu Sans", sans-serif'
    ctx.fillText('KHU VỰC CHỜ TÀU', 128, 444)
  }, 0.25)
}

function buildColumnWithTreeStruts(
  root: T.Group,
  colX: number,
  z: number,
  bayIndex: number,
  isPlatA: boolean,
  plaqueMat: T.Material
) {
  if (isPlatA) {
    block(colX, z, 0.56, 0.56)
  } else {
    blockAt(colX, z, 0.56, 0.56, -0.5, 2.6)
  }

  // Bolted baseplate, 6 anchor bolts, radial gusset fins & cylindrical white tubular steel column
  box(root, darkIron, colX, 0.02, z, 0.56, 0.04, 0.56)
  for (let bi = 0; bi < 6; bi++) {
    const a = (bi / 6) * Math.PI * 2
    const bolt = rod(root, trimSteel, colX + Math.cos(a) * 0.22, 0.04, z + Math.sin(a) * 0.22, colX + Math.cos(a) * 0.22, 0.075, z + Math.sin(a) * 0.22, 0.018, 5)
    bolt.castShadow = false
  }
  box(root, darkIron, colX, 0.14, z, 0.52, 0.22, 0.03)
  box(root, darkIron, colX, 0.14, z, 0.03, 0.22, 0.52)
  rod(root, darkIron, colX, 0.04, z, colX, 0.36, z, 0.22, 12)
  rod(root, archWhite, colX, 0.36, z, colX, 4.05, z, 0.19, 14)

  // Spherical/cast-steel branched tree node collar at y = 4.05m
  rod(root, darkIron, colX, 3.92, z, colX, 4.18, z, 0.23, 12)

  // 4-way branched pipe tree struts up to lower arched space-truss chords
  const yLow = lowerArchY(colX)
  const yOut = lowerArchY(colX + 2.6)
  const yIn = lowerArchY(colX - 2.6)
  rod(root, archWhite, colX, 4.05, z, colX + 2.6, yOut, z, 0.095, 8)
  rod(root, archWhite, colX, 4.05, z, colX - 2.6, yIn, z, 0.095, 8)
  rod(root, archWhite, colX, 4.05, z, colX, yLow, z + 3.4, 0.095, 8)
  rod(root, archWhite, colX, 4.05, z, colX, yLow, z - 3.4, 0.095, 8)

  // Rainwater downpipe with hopper box on alternating bays
  if (bayIndex % 2 === 0) {
    const inward = colX === 2.4 || colX === -14.4 ? -1 : 1
    const pipeX = colX + inward * 0.22
    rod(root, trimSteel, pipeX, 0.05, z, pipeX, yLow - 0.15, z, 0.036, 8)
    box(root, darkIron, pipeX, yLow - 0.15, z, 0.14, 0.14, 0.14)
    for (const cy of [1.2, 2.8, 4.4]) {
      rod(root, darkIron, pipeX, cy, z, pipeX, cy + 0.04, z, 0.052, 8)
    }
  }

  // Station column plaque on odd bays facing inboard platform walkway
  if (bayIndex % 2 === 1 && bayIndex >= 1 && bayIndex <= 15) {
    const faceSign = colX === 2.4 || colX === -14.4 ? -1 : 1
    const px = colX + faceSign * 0.23
    // Plaque clamps in light steel — real platform columns are plain
    // grey/white with only a low dark base, no black mid-shaft bands (P1-3).
    rod(root, trimSteel, colX, 1.24, z, colX, 1.29, z, 0.21, 12)
    rod(root, trimSteel, colX, 2.26, z, colX, 2.31, z, 0.21, 12)
    slab(root, darkIron, px, 1.78, z, 0.08, 1.06, 0.42, 0.02)
    box(root, metroBlue, px + faceSign * 0.01, 2.32, z, 0.09, 0.06, 0.44)
    const face = box(root, plaqueMat, px + faceSign * 0.046, 1.78, z, 0.38, 0.98, 0.01, 0, faceSign > 0 ? Math.PI / 2 : -Math.PI / 2, 0)
    Object.assign(face.material, { polygonOffset: true, polygonOffsetUnits: -4 })
  }
}

function buildSpaceTrussArch(root: T.Group, z: number) {
  const steps = 16
  const upperPts: T.Vector3[] = []
  const lowerPts: T.Vector3[] = []
  for (let i = 0; i <= steps; i++) {
    const x = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, i / steps)
    upperPts.push(new T.Vector3(x, upperArchY(x), z))
    if (i > 0 && i < steps) {
      lowerPts.push(new T.Vector3(x, lowerArchY(x), z))
    } else {
      lowerPts.push(new T.Vector3(x, upperArchY(x) - 0.16, z))
    }
  }

  const upperChord = tube(root, archWhite, upperPts, 0.115, 24, 8)
  upperChord.castShadow = true
  const lowerChord = tube(root, trimSteel, lowerPts, 0.075, 20, 6)
  lowerChord.castShadow = true

  // Diagonal & vertical tubular web struts connecting upper and lower arched chords
  for (let i = 0; i < steps; i++) {
    const u0 = upperPts[i]
    const u1 = upperPts[i + 1]
    const l0 = lowerPts[i]
    const l1 = lowerPts[i + 1]
    rod(root, trimSteel, l0.x, l0.y, z, u0.x, u0.y, z, 0.032, 6)
    rod(root, trimSteel, l0.x, l0.y, z, u1.x, u1.y, z, 0.028, 6)
    rod(root, trimSteel, u0.x, u0.y, z, l1.x, l1.y, z, 0.028, 6)
  }
  rod(root, trimSteel, lowerPts[steps].x, lowerPts[steps].y, z, upperPts[steps].x, upperPts[steps].y, z, 0.032, 6)
}

function buildMembraneBay(
  root: T.Group,
  z0: number,
  z1: number,
  bayIndex: number,
  tensileMat: T.Material
) {
  const segCount = 8
  const zLen = z1 - z0
  const zMid = (z0 + z1) * 0.5
  const segsZ = 4

  for (let p = 0; p < segCount; p++) {
    const xA = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, p / segCount)
    const xB = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, (p + 1) / segCount)
    const panelGeo = new T.BufferGeometry()
    const verts: number[] = []
    const uvs: number[] = []
    const indices: number[] = []

    for (let iz = 0; iz <= segsZ; iz++) {
      const tz = iz / segsZ
      const pz = z0 + tz * zLen
      const sag = Math.sin(tz * Math.PI) * MEMBRANE_SAG
      for (let ix = 0; ix <= 3; ix++) {
        const tx = ix / 3
        const px = T.MathUtils.lerp(xA, xB, tx)
        const py = upperArchY(px) + MEMBRANE_LIFT + Math.sin(tx * Math.PI) * MEMBRANE_BULGE - sag
        verts.push(px, py, pz)
        uvs.push(tx, tz)
      }
    }
    for (let iz = 0; iz < segsZ; iz++) {
      for (let ix = 0; ix < 3; ix++) {
        const a = iz * 4 + ix
        const b = a + 1
        const c = a + 4
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
    panelGeo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    panelGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    panelGeo.setIndex(indices)
    panelGeo.computeVertexNormals()

    const panel = new T.Mesh(panelGeo, tensileMat)
    panel.castShadow = true
    panel.receiveShadow = true
    const center = new T.Vector3((xA + xB) * 0.5, upperArchY((xA + xB) * 0.5) + 0.04, zMid)
    panel.userData.roofPanel = { bayIndex, segIndex: p, center }
    panel.userData.bayIndex = bayIndex
    panel.userData.segIndex = p
    panel.userData.center = center
    root.add(panel)
  }

  // Stainless wind-bracing X-cables across inner truss bays
  for (const cx of [-16.8, -8.4, 0.0]) {
    const xa = cx - 2.6
    const xb = cx + 2.6
    const ya = lowerArchY(xa)
    const yb = lowerArchY(xb)
    rod(root, trimSteel, xa, ya, z0, xb, yb, z1, 0.016, 6)
    rod(root, trimSteel, xb, yb, z0, xa, ya, z1, 0.016, 6)
  }
}

function buildPurlinsAndServices(root: T.Group) {
  const firePipe = paint(0xb91c1c, 0.52, 0.34)

  // Longitudinal tubular purlins under the membrane (W-06/V24-02 show a
  // smooth membrane top with only flush panel seams — no ribs on top).
  // Purlin tops stay below the sagged membrane (lift - sag = +0.02).
  const purlinCount = 14
  for (let i = 1; i < purlinCount; i++) {
    const px = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, i / purlinCount)
    const py = upperArchY(px) - 0.05
    const isSpine = Math.abs(px - CANOPY_MID_X) < 1.8
    rod(root, trimSteel, px, py, CANOPY_MIN_Z, px, py, CANOPY_MAX_Z, isSpine ? 0.06 : 0.045, 8)
  }

  // Eave fascia + longitudinal rainwater gutter channel just inside each
  // eave (dark shadow line under the membrane edge in W-06/V24-02). Interior
  // downpipes on the column lines already drain the roof; no exterior
  // downspouts are visible on the facade in the references, so none added.
  for (const side of [-1, 1] as const) {
    const eaveX = side < 0 ? CANOPY_MIN_X : CANOPY_MAX_X
    const eaveY = upperArchY(eaveX)
    rod(root, archWhite, eaveX, eaveY + 0.05, CANOPY_MIN_Z, eaveX, eaveY + 0.05, CANOPY_MAX_Z, 0.07, 8)
    box(root, darkIron, eaveX - side * 0.24, eaveY - 0.12, 0, 0.34, 0.16, CANOPY_MAX_Z - CANOPY_MIN_Z)
    box(root, trimSteel, eaveX - side * 0.42, eaveY - 0.02, 0, 0.04, 0.2, CANOPY_MAX_Z - CANOPY_MIN_Z)
  }

  // Lower longitudinal chord tie-beams along the 4 column lines
  for (const cx of [-19.2, -14.4, -2.4, 2.4]) {
    const ly = lowerArchY(cx)
    rod(root, trimSteel, cx, ly, CANOPY_MIN_Z + 1.0, cx, ly, CANOPY_MAX_Z - 1.0, 0.072, 8)
  }

  // End eave edge beams at z = -68.75 and +68.75. The gable ends stay open
  // (hông hở, V24-02): no infill wall, just the edge beam plus a dark trim
  // cord under the membrane edge for the shadow line seen in the photos.
  for (const ez of [CANOPY_MIN_Z, CANOPY_MAX_Z]) {
    const pts: T.Vector3[] = []
    const trimPts: T.Vector3[] = []
    for (let i = 0; i <= 12; i++) {
      const px = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, i / 12)
      pts.push(new T.Vector3(px, upperArchY(px) + 0.05, ez))
      trimPts.push(new T.Vector3(px, upperArchY(px) - 0.07, ez - Math.sign(ez) * 0.05))
    }
    tube(root, archWhite, pts, 0.085, 22, 8)
    tube(root, darkIron, trimPts, 0.035, 22, 6)
  }

  // Perforated overhead cable trays & linear LED uplights washing the white glass-fibre membrane canopy along Platform A & B
  for (const platCX of [0.0, -16.8]) {
    for (const s of [-1, 1]) {
      const tx = platCX + s * 1.95
      const ty = 5.45
      for (const rOff of [-0.18, 0.18]) {
        box(root, darkIron, tx + rOff, ty, 0, 0.02, 0.09, 130)
      }
      rod(root, darkIron, tx - 0.1, ty, -65, tx - 0.1, ty, 65, 0.022, 6)
      rod(root, trimSteel, tx - 0.03, ty, -65, tx - 0.03, ty, 65, 0.018, 6)
      rod(root, cableMat, tx + 0.04, ty, -65, tx + 0.04, ty, 65, 0.016, 6)
      rod(root, firePipe, tx + 0.11, ty, -65, tx + 0.11, ty, 65, 0.024, 6)

      // Linear LED uplight bars at truss heights pointing onto the glass-fibre membrane
      const lx = platCX + s * 2.5
      const ly = lowerArchY(lx) - 0.25
      for (let z = -60; z <= 60; z += 8) {
        box(root, darkIron, lx, ly, z, 0.2, 0.07, 5.4)
        box(root, uplightGlow, lx, ly + 0.045, z, 0.14, 0.02, 5.2)
        box(root, warmLamp, lx, ly - 0.045, z, 0.12, 0.02, 5.2)
      }
    }
  }

  // 24 Platform Cluster Lamp Posts (published count): 6 z positions x 2 sides
  // x 2 island platforms = 24, each with a 3-head cluster + CCTV camera.
  const lampZs = [-60, -44, -36, 36, 44, 60]
  for (const [platCX, isPlatA] of [
    [0.0, true],
    [-16.8, false]
  ] as [number, boolean][]) {
    for (const lz of lampZs) {
      for (const s of [-1, 1]) {
        const px = platCX + s * 2.4
        if (isPlatA) block(px, lz, 0.34, 0.34)
        else blockAt(px, lz, 0.34, 0.34, -0.5, 2.6)

        rod(root, darkIron, px, 0, lz, px, 0.22, lz, 0.12, 10)
        rod(root, trimSteel, px, 0.22, lz, px, 3.65, lz, 0.065, 10)
        box(root, darkIron, px, 3.68, lz, 0.22, 0.1, 0.22)
        // 3-head directional LED lamp cluster
        for (const [ox, oz] of [
          [s * 0.26, 0],
          [0, 0.26],
          [0, -0.26]
        ]) {
          rod(root, trimSteel, px, 3.68, lz, px + ox, 3.82, lz + oz, 0.022, 6)
          box(root, darkIron, px + ox, 3.85, lz + oz, 0.2, 0.07, 0.2)
          box(root, warmLamp, px + ox, 3.81, lz + oz, 0.16, 0.02, 0.16)
        }
        // CCTV camera under the cluster hub, aimed along the platform
        rod(root, trimSteel, px, 3.6, lz, px, 3.48, lz + 0.1, 0.018, 6)
        box(root, darkIron, px, 3.44, lz + 0.16, 0.09, 0.09, 0.24)
        box(root, cableMat, px, 3.44, lz + 0.29, 0.06, 0.06, 0.02)
      }
    }
  }
}

// Membrane panel seams, flush cords following the membrane surface (same
// trimSteel material as the purlins, so batching merges them: no new draws).
// W-06/V24-02: longitudinal seams divide the 46m width into 8 strips (the
// modelled panel divisions, centre seam most visible in V24-02); transverse
// seams repeat at each 8m bay, with a heavier module joint every 32m
// (z = -32/0/+32) matching the three broad valley shadows in W-06. These are
// membrane panel joints, not structural arches — they do not prove the arch
// count (see docs/KIEM_CHUNG_ANH_THAT.md, P1-2 kept at 17).
function buildMembraneSeams(root: T.Group) {
  const baySpans: [number, number][] = [[CANOPY_MIN_Z, -64]]
  for (let b = 0; b < 16; b++) baySpans.push([-64 + b * 8, -56 + b * 8])
  baySpans.push([64, CANOPY_MAX_Z])

  // Longitudinal seams at the 7 interior panel boundaries, dipping with the
  // per-bay membrane sag so they never float above the surface.
  for (let p = 1; p < 8; p++) {
    const px = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, p / 8)
    for (const [z0, z1] of baySpans) {
      const pts: T.Vector3[] = []
      for (let iz = 0; iz <= 4; iz++) {
        const tz = iz / 4
        const py = upperArchY(px) + MEMBRANE_LIFT - Math.sin(tz * Math.PI) * MEMBRANE_SAG + 0.008
        pts.push(new T.Vector3(px, py, z0 + tz * (z1 - z0)))
      }
      tube(root, trimSteel, pts, 0.02, 4, 5)
    }
  }

  // Transverse seams at each bay boundary (sag = 0 there), rising over the
  // per-panel bulge; module joints at z = -32/0/+32 are heavier.
  for (let z = -64; z <= 64; z += 8) {
    const pts: T.Vector3[] = []
    for (let i = 0; i <= 16; i++) {
      const px = T.MathUtils.lerp(CANOPY_MIN_X, CANOPY_MAX_X, i / 16)
      const bulge = i % 2 === 1 ? MEMBRANE_BULGE : 0
      pts.push(new T.Vector3(px, upperArchY(px) + MEMBRANE_LIFT + bulge + 0.008, z))
    }
    const isModuleJoint = z === -32 || z === 0 || z === 32
    tube(root, trimSteel, pts, isModuleJoint ? 0.038 : 0.02, 32, 5)
  }
}

// Exterior inclined V-columns (P1-3): pairs of large white shafts splaying
// from a shared ground plinth outside each facade up to the canopy eaves, as seen in
// V24-03 / W-09 / W-06 (4 pairs per side). archWhite/darkIron are already batched
// materials, so this adds triangles only (~1K), no new draw calls.
function buildExteriorInclinedColumns(root: T.Group) {
  const groundY = -11.2
  for (const side of [-1, 1] as const) {
    const eaveX = side < 0 ? CANOPY_MIN_X : CANOPY_MAX_X
    const baseX = eaveX - side * 2.9 // plinth outside the facade, inside the eave line
    const topX = eaveX - side * 1.1
    const topY = lowerArchY(topX)
    for (const z of [-56, -24, 8, 40]) {
      box(root, darkIron, baseX, groundY + 0.18, z, 1.5, 0.36, 1.5)
      for (const dz of [-8, 8]) {
        rod(root, archWhite, baseX, groundY + 0.3, z, topX, topY, z + dz, 0.42, 12)
        // Short connector from the shaft head up to the eave gutter line
        rod(root, archWhite, topX, topY, z + dz, eaveX - side * 0.24, upperArchY(eaveX) - 0.12, z + dz, 0.12, 8)
      }
    }
  }
}

export function buildCanopy(root: T.Group) {
  const tensileMat = makeTensileMat()
  const plaqueMat = makeColumnPlaqueMat()

  const colXs: [number, boolean][] = [
    [-19.2, false],
    [-14.4, false],
    [-2.4, true],
    [2.4, true]
  ]

  // 17 structural space-truss arch bays at z = -64, -56, ..., +64
  for (let i = 0; i < 17; i++) {
    const z = -64 + i * 8
    for (const [cx, isPlatA] of colXs) {
      buildColumnWithTreeStruts(root, cx, z, i, isPlatA, plaqueMat)
    }
    buildSpaceTrussArch(root, z)
  }

  // Continuous resin-coated glass-fibre membrane (Japanese origin, per VnExpress) covering
  // all 137.5m x 46.0m in 17 structural bay zones (bay count estimated from photos, see
  // docs/KIEM_CHUNG_ANH_THAT.md P1-2 — membrane panel seams do not prove the arch count)
  buildMembraneBay(root, CANOPY_MIN_Z, -64, 0, tensileMat)
  for (let b = 0; b < 16; b++) {
    const z0 = -64 + b * 8
    buildMembraneBay(root, z0, z0 + 8, b, tensileMat)
  }
  buildMembraneBay(root, 64, CANOPY_MAX_Z, 16, tensileMat)

  buildMembraneSeams(root)
  buildExteriorInclinedColumns(root)
  buildPurlinsAndServices(root)
}
