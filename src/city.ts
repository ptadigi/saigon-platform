import * as T from 'three'
import { createHighRiseMaterials, createSaigonBillboards, createSaigonFacadeAtlas } from './cityAtlas'
import { addVehicle, buildCityStreets, groundY, paving, tileBox, type VehiclePalette } from './cityStreet'
import { createTropicalWoodland, foliageMaterial } from './foliage'
import { box, label, paint, random, rod } from './parts'
import { yieldPage } from './startup'
import { normalMap, surfaceMap } from './textures'

function towerMesh(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  yBase: number,
  z: number,
  w: number,
  h: number,
  d: number,
  floorH = 3.6,
  bayW = 4.5
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const px = (pos.getX(i) + 0.5) * w
    const py = (pos.getY(i) + 0.5) * h
    const pz = (pos.getZ(i) + 0.5) * d
    if (ny > 0.5) {
      uv.setXY(i, px / (w || 1), pz / (d || 1))
    } else if (nx > 0.5) {
      uv.setXY(i, pz / Math.max(4, bayW * 4), py / (floorH * 16))
    } else {
      uv.setXY(i, px / Math.max(4, bayW * 4), py / (floorH * 16))
    }
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, yBase + h / 2, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function landmarkTubeMesh(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  yBase: number,
  z: number,
  w: number,
  h: number,
  d: number,
  floorH: number,
  variantIdx: number
) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const uv = geo.attributes.uv
  const norm = geo.attributes.normal
  const rows = h / floorH
  const vSpan = rows / 32
  const v0 = ((variantIdx * 5) % 16) / 32
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const uLocal = uv.getX(i)
    const vLocal = uv.getY(i)
    if (ny > 0.5) {
      uv.setXY(i, 0.02 + uLocal * 0.21, 0.02)
    } else {
      const faceVariant = (nx > 0.5 ? variantIdx : variantIdx + 1) % 4
      const u0 = faceVariant * 0.25
      uv.setXY(i, u0 + uLocal * 0.25, v0 + vLocal * vSpan)
    }
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(x, yBase + h / 2, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

export async function buildCity(root: T.Group) {
  const g = new T.Group()
  g.name = 'Saigon Panorama'
  root.add(g)

  const rnd = random(8715)

  const asphaltMat = new T.MeshStandardMaterial({
    map: surfaceMap('asphalt'),
    normalMap: normalMap('asphalt') ?? undefined,
    color: 0x82878c,
    roughness: 0.86,
    metalness: 0.04
  })
  asphaltMat.userData = { noAtlas: true, finish: 'asphalt' }

  const concreteMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0xadb1b3,
    roughness: 0.82,
    metalness: 0.05
  })
  concreteMat.userData = { noAtlas: true, finish: 'concrete' }

  const sidewalkMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    color: 0x9aa0a2,
    roughness: 0.85,
    metalness: 0.03
  })
  sidewalkMat.userData = { noAtlas: true, finish: 'concrete' }

  const riverMat = new T.MeshStandardMaterial({
    color: 0x1e4a52,
    roughness: 0.16,
    metalness: 0.32
  })
  const earthMat = paint(0x303b31, 0.95, 0.02)
  const metal = paint(0x6c7379, 0.45, 0.62)
  const silver = paint(0xc4c9ce, 0.28, 0.78)
  const darkSteel = paint(0x2d333a, 0.54, 0.58)
  const bridgeConcrete = paint(0xa5aaae, 0.78, 0.06)
  const metroBlue = paint(0x0077c8, 0.4, 0.2)
  const railSteel = paint(0x6e7378, 0.34, 0.8)
  const curbMat = paint(0xbcb9b2, 0.82, 0.04)
  const laneWhite = paint(0xe8eaec, 0.68, 0.04)
  const yellowDash = paint(0xfacc15, 0.68, 0.04)
  const tintRoofA = paint(0x1f4e78, 0.48, 0.45)
  const tintRoofB = paint(0x88382c, 0.54, 0.38)
  const slateRoof = paint(0x475055, 0.56, 0.42)
  const lampGlow = paint(0xffe7b8, 0.24, 0.1, 2.2)
  const carHead = paint(0xfff5db, 0.18, 0.1, 2.6)
  const carTail = paint(0xef4444, 0.2, 0.1, 2.1)
  const glassRail = new T.MeshStandardMaterial({
    color: 0x567a8a,
    roughness: 0.2,
    metalness: 0.55
  })

  lampGlow.userData.cityLamp = true
  carHead.userData.cityLamp = true
  carTail.userData.cityLamp = true

  const { bay: facadeBay, wallPaints } = createSaigonFacadeAtlas(random(322))
  const { towerMats, landmarkMat } = createHighRiseMaterials(random(6142))
  const { mats: billboardMats, highwaySignMat, projectingSign, storeSign } = createSaigonBillboards()
  const woodland = createTropicalWoodland(g, 99187)
  const leafMat = foliageMaterial()
  const barkMat = new T.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.92, metalness: 0.02 })
  barkMat.userData = { organic: true, sway: false, finish: 'bark' }

  const acGrille = label(240, 164, ctx => {
    ctx.fillStyle = '#c8c6bd'
    ctx.fillRect(0, 0, 240, 164)
    ctx.fillStyle = '#3c4042'
    ctx.beginPath()
    ctx.arc(86, 82, 70, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#9aa0a4'
    ctx.lineWidth = 2
    for (let r = 10; r < 72; r += 7) {
      ctx.beginPath()
      ctx.arc(86, 82, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = '#1d4ed8'
    ctx.fillRect(184, 24, 38, 10)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(184, 42, 38, 18)
  })

  // 1-3. Streets, Intersections, Crosswalks, Traffic Signals, EVN Network, Viaduct Extension, Concourse & Skybridge
  buildCityStreets(g, {
    concreteMat,
    asphaltMat,
    sidewalkMat,
    silver,
    metal,
    darkSteel,
    bridgeConcrete,
    metroBlue,
    railSteel,
    curbMat,
    laneWhite,
    lampGlow,
    carHead,
    carTail,
    glassRail,
    highwaySignMat,
    billboardMats,
    woodland,
    leafMat,
    barkMat,
    rnd
  })

  await yieldPage()

  // 4. High-Craft Near-Field Binh Thanh Shophouses, Tube Houses & Apartments (x_front = +26.6m East, -43.6m West)
  const storyH = 3.22
  const bayW = 3.1
  let boardIdx = 0
  let shopIdx = 0
  const buildingRoofs: { x: number; y: number; z: number; size: number }[] = []

  const bougainvilleaMat = paint(0xdb2777, 0.82, 0.02)
  const terracottaPotMat = paint(0x7c2d12, 0.85, 0.05)
  const leafBushMat = paint(0x15803d, 0.82, 0.02)
  const copperPipeMat = paint(0xd1d5db, 0.45, 0.35)
  const laundryMats = [
    paint(0xf8fafc, 0.78, 0.02),
    paint(0x38bdf8, 0.78, 0.02),
    paint(0xfde047, 0.78, 0.02)
  ]

  function buildStreetBuilding(
    bx: number,
    bz: number,
    ry: number,
    bays: number,
    depth: number,
    floors: number,
    style: number,
    near: boolean
  ) {
    const bg = new T.Group()
    bg.position.set(bx, groundY, bz)
    bg.rotation.y = ry
    g.add(bg)

    const w = bays * bayW
    const h = floors * storyH
    const isOffice = style === 3 || style === 6 || style === 7
    const across = Math.max(2, Math.round(depth / bayW))
    const sideBayW = depth / across

    // 1:1 Tiled rear blind wall + per-bay front & side masonry/window envelopes (zero stretched facade boxes)
    facadeBay(bg, style, 7, 0, h * 0.5, -depth, w, h, Math.PI)
    box(bg, wallPaints[style], 0, 0.04, -depth * 0.5, w, 0.08, depth)
    const roofSlab = tileBox(bg, concreteMat, 0, h + 0.16, -depth * 0.5, w + 0.24, 0.32, depth + 0.24, 5)
    if (near) {
      roofSlab.userData.buildingRoof = true
      roofSlab.userData.roofSize = Math.min(w, depth)
      buildingRoofs.push({
        x: bx - Math.sin(ry) * depth * 0.48,
        y: groundY + h + 0.34,
        z: bz - Math.cos(ry) * depth * 0.48,
        size: Math.min(w, depth)
      })
      box(bg, wallPaints[style], 0, h + 0.48, 0.02, w + 0.12, 0.38, 0.16)
      box(bg, darkSteel, 0, h + 0.7, 0.02, w + 0.18, 0.07, 0.2)
    }

    // Full-height 3D structural pilasters on modern/commercial styles
    if (isOffice && near) {
      for (let col = 0; col <= bays; col++) {
        const cx = (col - bays * 0.5) * bayW
        box(bg, wallPaints[style], cx, h * 0.5, 0.08, 0.22, h + 0.12, 0.26)
      }
    }

    if (!near) {
      for (const sEdge of [-1, 1] as const) {
        facadeBay(bg, style, 7, sEdge * w * 0.5, h * 0.5, -depth * 0.5, depth, h, sEdge * (Math.PI / 2))
      }
    }

    for (let fl = 0; fl < floors; fl++) {
      const yB = fl * storyH
      const yMid = yB + storyH * 0.5
      const hasBalcony = fl > 0 && !isOffice && rnd() < (near ? 0.52 : 0.35)

      for (let b = 0; b < bays; b++) {
        const px = (b - (bays - 1) * 0.5) * bayW
        const variant =
          fl === 0
            ? rnd() < 0.65
              ? 5
              : 6
            : isOffice
              ? rnd() < 0.78
                ? Math.floor(rnd() * 3)
                : 3
              : rnd() < 0.14
                ? 4
                : Math.floor(rnd() * 4)
        facadeBay(bg, style, variant, px, yMid, 0.02, bayW, storyH, 0)
      }

      // Tile Left/Right side walls 1:1 per floor and per depth bay on near buildings only
      if (near) {
        for (const sEdge of [-1, 1] as const) {
          const sx = sEdge * w * 0.5
          for (let sb = 0; sb < across; sb++) {
            const sz = -(sb + 0.5) * sideBayW
            const sVar = sb === 0 && fl > 0 ? Math.floor(rnd() * 4) : sb === 1 && rnd() < 0.35 ? 4 : 7
            facadeBay(bg, style, sVar, sx, yMid, sz, sideBayW, storyH, sEdge * (Math.PI / 2))
          }
        }
      }

      if (fl > 0) {
        if (hasBalcony) {
          box(bg, concreteMat, 0, yB + 0.08, 0.56, w - 0.1, 0.16, 1.08)
          box(bg, darkSteel, 0, yB + 0.165, 1.08, w - 0.1, 0.03, 0.08)
          if (near) {
            for (const bxEnd of [-w * 0.5 + 0.07, w * 0.5 - 0.07]) {
              box(bg, wallPaints[style], bxEnd, yB + storyH * 0.45, 0.54, 0.14, storyH * 0.88, 1.06)
            }
          }
          if (style === 0 || style === 1) {
            box(bg, glassRail, 0, yB + 0.62, 1.06, w - 0.24, 0.84, 0.04)
            rod(bg, silver, -w * 0.5 + 0.1, yB + 1.06, 1.06, w * 0.5 - 0.1, yB + 1.06, 1.06, 0.026, 6)
          } else {
            rod(bg, silver, -w * 0.5 + 0.08, yB + 1.06, 1.08, w * 0.5 - 0.08, yB + 1.06, 1.08, 0.025, 6)
            rod(bg, darkSteel, -w * 0.5 + 0.08, yB + 0.58, 1.08, w * 0.5 - 0.08, yB + 0.58, 1.08, 0.016, 5)
            const stepR = near ? 0.45 : 0.85
            for (let rx = -w * 0.5 + 0.16; rx <= w * 0.5 - 0.16; rx += stepR) {
              rod(bg, darkSteel, rx, yB + 0.16, 1.08, rx, yB + 1.06, 1.08, 0.014, 4)
            }
          }
          // Balcony planter troughs with green foliage & vibrant magenta Saigon bougainvillea (Hoa giay)
          if (rnd() < 0.72) {
            const pOff = (rnd() - 0.5) * w * 0.45
            box(bg, terracottaPotMat, pOff, yB + 0.28, 0.82, 0.84, 0.22, 0.28)
            box(bg, leafBushMat, pOff, yB + 0.48, 0.82, 0.92, 0.3, 0.34)
            if (rnd() < 0.62) {
              box(bg, bougainvilleaMat, pOff + 0.12, yB + 0.64, 0.94, 0.54, 0.28, 0.28)
            }
          }
          if (near && rnd() < 0.24) {
            // Balcony laundry bar & drying shirts
            rod(bg, silver, -w * 0.28, yB + 1.85, 0.72, w * 0.28, yB + 1.85, 0.72, 0.016, 4)
            for (let li = 0; li < 2; li++) {
              box(bg, laundryMats[Math.floor(rnd() * laundryMats.length)], (li - 0.5) * 0.62, yB + 1.54, 0.72, 0.42, 0.58, 0.04)
            }
          }
        } else if (!isOffice) {
          // Projecting concrete floor spandrel ledge & sun-hood canopy (O vang) above windows
          box(bg, concreteMat, 0, yB + 0.14, 0.12, w + 0.12, 0.16, 0.26)
          box(bg, concreteMat, 0, yB + storyH - 0.46, 0.24, w - 0.12, 0.11, 0.46)
        }
      }
    }

    // Corner rainwater PVC downpipe + wall anchor clamps
    const pipeX = w * 0.5 - 0.14
    rod(bg, silver, pipeX, 0.1, 0.08, pipeX, h + 0.05, 0.08, 0.045, 6)
    if (near) {
      for (let py = 1.6; py < h; py += storyH) {
        box(bg, darkSteel, pipeX, py, 0.08, 0.12, 0.05, 0.12)
      }

      // Ground-floor Vietnamese horizontal shopfront fascia (storeSign), striped awnings & vertical blade signs
      const awningMat = paint(rnd() < 0.35 ? 0x0284c7 : rnd() < 0.7 ? 0xb91c1c : 0x15803d, 0.72, 0.08)
      const si = shopIdx++
      if (rnd() < 0.88) {
        box(bg, darkSteel, 0, 3.04, 0.14, w * 0.94, 0.72, 0.18)
        storeSign(bg, si, 0, 3.04, 0.24, w * 0.9, 0.66, 0)
      }
      if (rnd() < 0.78) {
        box(bg, awningMat, 0, 2.38, 0.74, w * 0.92, 0.08, 1.44, 0.28, 0, 0)
        for (const sx of [-w * 0.42, w * 0.42]) {
          rod(bg, metal, sx, 2.18, 0.04, sx, 2.26, 1.38, 0.024, 5)
        }
      }
      if (rnd() < 0.64) {
        const sideSign = (rnd() < 0.5 ? -1 : 1) * (w * 0.45)
        const anchorY = Math.min(h - 1.2, 5.2 + (si % 2) * 1.4)
        for (const dy of [-1.45, 1.45]) {
          box(bg, metal, sideSign, anchorY + dy, 0.24, 0.09, 0.09, 0.48)
        }
        box(bg, darkSteel, sideSign, anchorY, 0.74, 0.1, 3.85, 0.96)
        for (const face of [-1, 1]) {
          projectingSign(bg, si, sideSign + face * 0.058, anchorY, 0.74, 0.88, 3.72, (face * Math.PI) / 2)
        }
      }
    }

    // Outdoor AC condenser units + fan grille + curved 3D refrigerant conduit pipe
    if (near) {
      for (let k = 0; k < Math.min(2, bays); k++) {
        if (rnd() < 0.68) {
          const ax = (k - 0.5) * bayW * 0.9
          const ay = (1.3 + Math.floor(rnd() * (floors - 1))) * storyH - 0.35
          box(bg, paint(0xbac0c4, 0.6, 0.2), ax, ay, 0.26, 0.82, 0.56, 0.36)
          box(bg, acGrille, ax, ay, 0.45, 0.78, 0.52, 0.02)
          rod(bg, copperPipeMat, ax + 0.38, ay - 0.05, 0.26, ax + 0.54, ay + 0.92, 0.06, 0.028, 5)
        }
      }
    }

    // Rooftop stairwell core, Son Ha / Dai Thanh stainless water tank, solar water heater, tin/gable roof & billboard
    const px = (rnd() - 0.5) * w * 0.35
    const pz = -depth * 0.55
    tileBox(bg, concreteMat, px, h + 1.15, pz, Math.min(4.0, w * 0.44), 2.0, 3.4, 4)

    if (rnd() < 0.84) {
      const tx = -px * 0.7
      const tz = -depth * 0.36
      for (const s of [-0.55, 0.55]) {
        box(bg, metroBlue, tx + s, h + 0.72, tz, 0.08, 0.95, 0.85)
      }
      rod(bg, silver, tx - 0.85, h + 1.38, tz, tx + 0.85, h + 1.38, tz, 0.52, 10)
    }

    if (near && rnd() < 0.62) {
      const sx = px * 0.4 + 1.0
      const sz = -depth * 0.28
      box(bg, darkSteel, sx, h + 0.55, sz, 1.4, 0.75, 0.08)
      rod(bg, silver, sx - 0.75, h + 1.1, sz - 0.35, sx + 0.75, h + 1.1, sz - 0.35, 0.22, 8)
      box(bg, paint(0x0f172a, 0.22, 0.55), sx, h + 0.68, sz + 0.22, 1.35, 0.06, 1.15, 0.48, 0, 0)
    }

    if (bays <= 2 && rnd() < 0.45) {
      // Pitched terracotta/slate tube-house eave roof with overhanging canopy soffit
      for (const rs of [-1, 1]) {
        const eave = box(bg, rs < 0 ? tintRoofB : slateRoof, 0, h + 0.92, rs * depth * 0.24 - depth * 0.5, w + 0.5, 0.14, depth * 0.54, rs * 0.36, 0, 0)
        eave.userData.tinRoof = true
      }
    } else if (rnd() < 0.58) {
      const shed = box(bg, rnd() < 0.5 ? tintRoofA : tintRoofB, 0, h + 1.52, -depth * 0.36, w * 0.68, 0.1, depth * 0.48, 0.14, 0, 0)
      shed.userData.tinRoof = true
      for (const sx of [-w * 0.28, w * 0.28]) {
        rod(bg, metal, sx, h + 0.35, -depth * 0.16, sx, h + 1.48, -depth * 0.16, 0.05, 5)
      }
    }

    if (near && rnd() < 0.65) {
      rod(bg, silver, -w * 0.35, h + 0.3, -depth * 0.68, -w * 0.35, h + 3.0, -depth * 0.68, 0.035, 5)
      box(bg, silver, -w * 0.35, h + 2.65, -depth * 0.68, 0.85, 0.03, 0.03)
    }

    // Large rooftop steel-truss billboard + gooseneck floodlights on wider blocks
    if (bays >= 3 && rnd() < 0.6) {
      const bw = Math.min(8.6, w * 0.86)
      const bh = bw * 0.27
      const by = h + bh * 0.5 + 0.65
      for (const kx of [-0.42, 0, 0.42]) {
        box(bg, darkSteel, kx * bw, h + bh * 0.5 + 0.35, -0.4, 0.1, bh + 0.7, 0.1)
        rod(bg, darkSteel, kx * bw, h + bh + 0.4, -0.4, kx * bw, h + 0.3, -2.0, 0.05, 4)
        rod(bg, silver, kx * bw, h + bh + 0.75, -0.35, kx * bw, h + bh + 0.98, 0.45, 0.028, 5)
        box(bg, darkSteel, kx * bw, h + bh + 0.94, 0.52, 0.36, 0.08, 0.18, -0.35, 0, 0)
        box(bg, lampGlow, kx * bw, h + bh + 0.89, 0.52, 0.28, 0.04, 0.12, -0.35, 0, 0)
      }
      box(bg, darkSteel, 0, by, -0.32, bw + 0.12, bh + 0.12, 0.16)
      const face = box(bg, billboardMats[boardIdx++ % billboardMats.length], 0, by, -0.22, bw, bh, 0.02)
      face.userData.billboardFace = true
    }

    if (near && rnd() < 0.45) {
      const rx = bx - Math.sin(ry) * depth * 0.48
      const rz = bz - Math.cos(ry) * depth * 0.48
      box(bg, terracottaPotMat, 0, h + 0.4, -depth * 0.48, 1.3, 0.22, 1.3)
      woodland.tree(rx, h + groundY + 0.48, rz, 1.5 + rnd() * 1.2, true)
    }

    if (!near) {
      bg.traverse(o => {
        if (o instanceof T.Mesh) o.castShadow = false
      })
    }
  }

  // Frontline East & West frontage rows (cleanly broken around z = -24, z = +44 cross-streets & East skybridge plaza z = -19..-8)
  for (const side of [1, -1] as const) {
    const frontX = side > 0 ? 26.6 : -43.6
    const ry = side > 0 ? -Math.PI / 2 : Math.PI / 2
    let z = -138
    while (z < 96) {
      if (Math.abs(z + 24) < 8.5 || Math.abs(z - 44) < 8.5) {
        z += 4
        continue
      }
      if (side > 0 && z > -20 && z < -7.5) {
        z += 4
        continue
      }
      const isTube = rnd() < 0.28
      const bays = isTube ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 3)
      const w = bays * bayW
      if ((z < -31.5 && z + w > -31.5) || (z < 36.5 && z + w > 36.5) || (side > 0 && z < -18.5 && z + w > -18.5)) {
        z += 3
        continue
      }
      const depth = isTube ? 10.5 + rnd() * 3.5 : 12 + rnd() * 5
      const floors = isTube ? 3 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 5)
      const style = [0, 1, 2, 4, 5, 6][Math.floor(rnd() * 6)]
      const stagger = (rnd() - 0.5) * 0.65
      buildStreetBuilding(frontX + side * stagger, z + w * 0.5, ry, bays, depth, floors, style, Math.abs(z) < 92)
      z += w + 0.65 + rnd() * 1.85
    }

    // Second & Third Mid-Rise Binh Thanh Rows behind frontage avenue
    for (const [rowIdx, rowX, minFl, spanFl] of [
      [1, side > 0 ? 48.0 : -65.0, 5, 6],
      [2, side > 0 ? 70.0 : -87.0, 8, 7]
    ] as [number, number, number, number][]) {
      let rz = -148
      while (rz < 104) {
        if (Math.abs(rz + 24) < 8.5 || Math.abs(rz - 44) < 8.5) {
          rz += 5
          continue
        }
        const bays = 3 + Math.floor(rnd() * 4)
        const w = bays * bayW
        if ((rz < -31 && rz + w > -31) || (rz < 37 && rz + w > 37)) {
          rz += 4
          continue
        }
        const depth = 13 + rnd() * 5
        const floors = minFl + Math.floor(rnd() * spanFl)
        const style = (rowIdx * 3 + Math.floor(rnd() * 8)) % 8
        buildStreetBuilding(rowX + side * (rnd() * 3.5), rz + w * 0.5, ry, bays, depth, floors, style, false)
        rz += w + 2.6 + rnd() * 4.0
      }
    }
  }

  // Flanking Cross-Street Canyon Shophouses facing z = -24 & z = +44 roads
  for (const cz of [-24, 44]) {
    for (const ewSide of [-1, 1] as const) {
      for (const faceZ of [-1, 1] as const) {
        const edgeZ = cz + faceZ * 9.0
        const ry = faceZ > 0 ? Math.PI : 0
        for (const cx of ewSide > 0 ? [45, 61, 77] : [-58, -74, -90]) {
          const bays = 3 + Math.floor(rnd() * 2)
          const floors = 4 + Math.floor(rnd() * 5)
          const style = Math.floor(rnd() * 8)
          buildStreetBuilding(cx, edgeZ, ry, bays, 12, floors, style, Math.abs(cx) < 65)
        }
      }
    }
  }
  root.userData.buildingRoofs = buildingRoofs

  await yieldPage()

  // 5. Saigon River (z = +116 .. +310) & Upgraded Twin-Deck Cau Sai Gon Bridge (z = +134)
  paving(g, earthMat, -20, groundY - 0.7, 215, 760, 185, 20)
  const river = box(g, riverMat, -20, groundY - 0.48, 212, 740, 0.28, 178)
  river.userData.saigonRiver = true
  for (const bankZ of [120, 298]) {
    tileBox(g, concreteMat, -20, groundY + 1.2, bankZ, 720, 3.6, 3.2, 8)
  }
  for (const [bx, bz] of [[-58, 182], [66, 205]]) {
    box(g, paint(0x4b5563, 0.7, 0.35), bx, groundY + 0.35, bz, 28, 1.4, 7.2)
    box(g, paint(0x9a3412, 0.65, 0.3), bx, groundY + 1.35, bz, 18, 0.8, 5.4)
    box(g, paint(0xf1f5f9, 0.5, 0.1), bx - 10.5, groundY + 1.85, bz, 4.5, 2.0, 5.6)
  }

  // Cau Sai Gon Bridge anchored to groundY = -7.8 with central Jersey median, lane stripes, arches & live bridge vehicles
  const bridgeZ = 134
  const deckMidY = -2.8
  tileBox(g, bridgeConcrete, -20, deckMidY, bridgeZ, 440, 1.35, 24, 12)
  paving(g, asphaltMat, -20, deckMidY + 0.72, bridgeZ, 440, 21, 8)
  box(g, curbMat, -20, deckMidY + 1.15, bridgeZ, 440, 0.88, 0.65)
  for (let x = -210; x <= 185; x += 12) {
    for (const s of [-5.2, 5.2]) {
      box(g, laneWhite, x, deckMidY + 0.74, bridgeZ + s, 4.2, 0.02, 0.14)
    }
  }
  box(g, yellowDash, -20, deckMidY + 0.74, bridgeZ + 0.6, 440, 0.02, 0.12)
  box(g, yellowDash, -20, deckMidY + 0.74, bridgeZ - 0.6, 440, 0.02, 0.12)
  for (const s of [-1, 1]) {
    box(g, bridgeConcrete, -20, deckMidY + 1.25, bridgeZ + s * 11.4, 440, 1.1, 0.55)
  }
  for (let px = -210; px <= 190; px += 34) {
    tileBox(g, concreteMat, px, (deckMidY - 0.7 + groundY) * 0.5, bridgeZ, 2.8, deckMidY - groundY - 0.5, 20.5, 6)
    tileBox(g, concreteMat, px, deckMidY - 1.25, bridgeZ, 4.4, 1.2, 22.5, 6)
  }
  for (const s of [-1, 1]) {
    for (let x = -92; x < 70; x += 6) {
      const u0 = ((x + 11) / 81) * Math.PI
      const u1 = ((x + 17) / 81) * Math.PI
      const h0 = Math.max(0, Math.sin(u0)) * 7.8 + deckMidY + 1.0
      const h1 = Math.max(0, Math.sin(u1)) * 7.8 + deckMidY + 1.0
      rod(g, silver, x, h0, bridgeZ + s * 10.6, x + 6, h1, bridgeZ + s * 10.6, 0.14, 6)
      rod(g, silver, x, deckMidY + 1.0, bridgeZ + s * 10.6, x, h0, bridgeZ + s * 10.6, 0.08, 5)
    }
  }
  for (let lx = -190; lx <= 170; lx += 18) {
    rod(g, silver, lx, deckMidY + 1.1, bridgeZ, lx, deckMidY + 5.2, bridgeZ, 0.1, 6)
    box(g, lampGlow, lx, deckMidY + 5.28, bridgeZ, 0.45, 0.2, 1.6)
  }
  // Vehicles crossing Cau Sai Gon Bridge deck
  {
    const darkGlass = paint(0x142029, 0.12, 0.65)
    const tireMat = paint(0x181b1f, 0.82, 0.08)
    const rimMat = paint(0xbec6ce, 0.28, 0.82)
    const bMat = (c: number): VehiclePalette => ({
      bodyMat: paint(c, 0.28, 0.48),
      darkGlass,
      tireMat,
      rimMat,
      chromeMat: silver,
      headLamp: carHead,
      tailLamp: carTail
    })
    addVehicle(g, -42, deckMidY + 0.74, bridgeZ - 3.6, Math.PI / 2, 'bus', bMat(0x15803d))
    addVehicle(g, 8, deckMidY + 0.74, bridgeZ - 7.4, Math.PI / 2, 'sedan', bMat(0xd8dde2))
    addVehicle(g, -18, deckMidY + 0.74, bridgeZ + 3.6, -Math.PI / 2, 'truck', bMat(0x0284c7))
    addVehicle(g, 28, deckMidY + 0.74, bridgeZ + 7.4, -Math.PI / 2, 'sedan', bMat(0x1e293b))
  }

  await yieldPage()

  // 6. Hero Skyline: Landmark 81 (Atkins 6x6), Bitexco, Vinhomes Towers with 3D Exoskeleton Fins & Horizon Ring
  const crownLedMat = paint(0xbae6fd, 0.2, 0.1, 1.85)
  crownLedMat.userData.cityLamp = true
  const vertLedMat = paint(0x93c5fd, 0.2, 0.15, 1.4)
  vertLedMat.userData.cityLamp = true
  const atriumGlow = paint(0xffdfa8, 0.3, 0.1, 1.4)
  atriumGlow.userData.cityLamp = true
  const beaconMat = paint(0xef4444, 0.2, 0.1, 2.2)
  beaconMat.userData.cityLamp = true
  const skyGardenMat = paint(0x2d5a32, 0.9, 0.02)

  // Landmark 81 (6x6 bundled bamboo tubes anchored to groundY = -7.8)
  {
    const lm = new T.Group()
    lm.position.set(-168, groundY, -155)
    lm.rotation.y = 0.36
    lm.userData.landmarkTower = true
    g.add(lm)

    const podiumL = landmarkTubeMesh(lm, landmarkMat, 0, 0, 0, 43.0, 7.0, 43.0, 2.8, 0)
    podiumL.userData.skylineTower = true
    box(lm, darkSteel, 0, 7.15, 0, 43.4, 0.35, 43.4)
    box(lm, silver, 0, 3.6, 0, 43.3, 0.18, 43.3)
    box(lm, atriumGlow, 0, 6.8, 0, 43.25, 0.28, 43.25)

    const podiumU = landmarkTubeMesh(lm, landmarkMat, 0, 7.0, 0, 36.5, 5.5, 36.5, 2.75, 2)
    podiumU.userData.skylineTower = true
    box(lm, darkSteel, 0, 12.65, 0, 36.9, 0.35, 36.9)
    box(lm, crownLedMat, 0, 12.9, 0, 37.0, 0.18, 37.0)
    box(lm, skyGardenMat, 0, 12.8, 0, 35.4, 0.2, 35.4)

    const tubeFloors: number[][] = [
      [18, 29, 43, 34, 24, 15],
      [27, 48, 63, 56, 41, 22],
      [38, 61, 79, 81, 66, 35],
      [32, 53, 75, 72, 58, 28],
      [23, 39, 54, 47, 36, 20],
      [14, 25, 33, 26, 19, 12]
    ]
    const colW = 5.2
    const floorH = 2.73
    const tubeW = colW * 0.992

    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 6; iz++) {
        const fl = tubeFloors[ix][iz]
        const h = fl * floorH
        const ox = (ix - 2.5) * colW
        const oz = (iz - 2.5) * colW
        const shaft = landmarkTubeMesh(lm, landmarkMat, ox, 0, oz, tubeW, h, tubeW, floorH, ix * 6 + iz)
        shaft.userData.skylineTower = true
        box(lm, darkSteel, ox, h + 0.42, oz, colW * 0.99, 0.85, colW * 0.99)
        box(lm, crownLedMat, ox, h + 0.86, oz, colW * 0.995, 0.22, colW * 0.995)
        if (fl < 75) {
          box(lm, skyGardenMat, ox, h + 0.88, oz, colW * 0.76, 0.16, colW * 0.76)
        }
        if (fl >= 38 && (ix === 1 || ix === 4 || iz === 1 || iz === 4)) {
          box(lm, vertLedMat, ox + colW * 0.49, h * 0.78, oz + colW * 0.49, 0.18, h * 0.36, 0.18)
        }
      }
    }

    const sx = (2 - 2.5) * colW
    const sz = (3 - 2.5) * colW
    const hApex = 81 * floorH
    const spireLo = landmarkTubeMesh(lm, landmarkMat, sx, hApex, sz, colW * 0.76, 27.37, colW * 0.76, floorH, 2)
    spireLo.userData.skylineTower = true
    for (let ry = hApex + 4.5; ry <= 248.5; ry += 4.5) {
      box(lm, silver, sx, ry, sz, colW * 0.78, 0.28, colW * 0.78)
    }
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        box(lm, vertLedMat, sx + cx * colW * 0.38, hApex + 13.7, sz + cz * colW * 0.38, 0.18, 27.4, 0.18)
      }
    }
    const spireHi = landmarkTubeMesh(lm, landmarkMat, sx, 248.5, sz, colW * 0.48, 18.0, colW * 0.48, floorH, 0)
    spireHi.userData.skylineTower = true
    for (let ry = 252.5; ry <= 266.5; ry += 4.5) {
      box(lm, silver, sx, ry, sz, colW * 0.5, 0.24, colW * 0.5)
    }
    box(lm, darkSteel, sx, 266.6, sz, colW * 0.5, 0.32, colW * 0.5)
    rod(lm, silver, sx, 266.5, sz, sx, 272.5, sz, 0.34, 8)
    box(lm, beaconMat, sx, 272.7, sz, 0.75, 0.85, 0.75)
  }

  // Bitexco Financial Tower
  {
    const bx = new T.Group()
    bx.position.set(-82, groundY, -285)
    bx.rotation.y = 0.52
    g.add(bx)

    const cylinderGeo = new T.CylinderGeometry(6.8, 9.6, 162, 24, 1, false)
    const bUV = cylinderGeo.attributes.uv
    for (let i = 0; i < bUV.count; i++) {
      bUV.setXY(i, bUV.getX(i) * 0.5, bUV.getY(i) * 1.85)
    }
    const shaft = new T.Mesh(cylinderGeo, landmarkMat)
    shaft.scale.set(1, 1, 1.36)
    shaft.position.y = 81
    shaft.userData.skylineTower = true
    bx.add(shaft)

    const crownGeo = new T.CylinderGeometry(6.8, 6.8, 12, 24, 1, false)
    const crownPos = crownGeo.attributes.position
    for (let i = 0; i < crownPos.count; i++) {
      if (crownPos.getY(i) > 0) {
        crownPos.setY(i, 6 + (crownPos.getX(i) / 6.8) * 5.2)
      }
    }
    crownGeo.computeVertexNormals()
    const crown = new T.Mesh(crownGeo, landmarkMat)
    crown.scale.set(1, 1, 1.36)
    crown.position.y = 162
    crown.userData.skylineTower = true
    bx.add(crown)

    const pad = new T.Mesh(new T.CylinderGeometry(7.4, 6.8, 1.0, 20), silver)
    pad.position.set(12.2, 118, 0)
    bx.add(pad)
    box(bx, darkSteel, 6.2, 118, 0, 12.2, 0.9, 6.2)
    rod(bx, silver, 6.8, 102, -2.1, 14.5, 117.5, -1.6, 0.34, 6)
    rod(bx, silver, 6.8, 102, 2.1, 14.5, 117.5, 1.6, 0.34, 6)
  }

  // Mid-Range Vinhomes Central Park, Binh Thanh & Thao Dien High-Rises with 3D Exoskeleton Fins & Open Crown Pergolas
  const midTowers: [number, number, number, number, number, number][] = [
    [-116, -68, 18, 16, 86, 0],
    [-128, -212, 18, 18, 98, 1],
    [-216, -116, 20, 18, 94, 4],
    [-224, -192, 20, 18, 108, 3],
    [-152, -42, 18, 16, 82, 5],
    [-102, -176, 19, 18, 90, 1],
    [-92, 64, 18, 18, 72, 0],
    [-142, 84, 22, 18, 84, 3],
    [-168, 225, 24, 20, 82, 1],
    [-96, 255, 22, 20, 74, 2],
    [82, -118, 18, 18, 66, 3],
    [94, -56, 20, 18, 56, 0],
    [86, 48, 20, 18, 62, 5],
    [78, 98, 20, 18, 68, 2],
    [118, 232, 24, 22, 86, 0],
    [68, 265, 22, 20, 76, 3],
    [146, -182, 24, 20, 78, 1],
    [-46, -220, 22, 20, 92, 4],
    [38, -225, 22, 20, 76, 2],
    [-18, -275, 26, 22, 104, 1],
    [62, -268, 24, 22, 82, 3],
    [-128, -248, 24, 20, 96, 2],
    [76, -148, 18, 16, 48, 2],
    [118, -112, 20, 18, 64, 0],
    [152, -74, 22, 20, 58, 1],
    [126, -18, 18, 18, 44, 3],
    [164, 24, 22, 18, 62, 4],
    [112, 64, 20, 18, 52, 2],
    [148, -135, 20, 20, 56, 5],
    [98, 14, 16, 16, 36, 1],
    [138, 72, 20, 18, 46, 0],
    [88, -86, 16, 16, 38, 2]
  ]
  const finMats = [concreteMat, silver, darkSteel]
  for (let i = 0; i < midTowers.length; i++) {
    const [tx, tz, tw, td, th, matIdx] = midTowers[i]
    const tMat = towerMats[matIdx % towerMats.length]
    const fMat = finMats[matIdx % finMats.length]
    const podium = towerMesh(g, tMat, tx, groundY, tz, tw * 1.28, 11, td * 1.28, 3.6, 4.5)
    podium.userData.skylineTower = true
    box(g, glassRail, tx, groundY + 11.2, tz, tw * 1.32, 0.36, td * 1.32)

    const tower = towerMesh(g, tMat, tx, groundY, tz, tw, th, td)
    tower.userData.skylineTower = true

    // 3D Vertical Exoskeleton Corner Piers & Mid-Facade Fins + Periodic Horizontal Sky-Loggia Collars
    for (const sx of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        box(g, fMat, tx + sx * tw, groundY + th * 0.5 + 0.6, tz + sz * td, 1.05, th + 1.2, 1.05)
      }
      box(g, fMat, tx + sx * tw, groundY + th * 0.5, tz, 0.72, th, 0.9)
    }
    for (const sz of [-0.5, 0.5]) {
      box(g, fMat, tx, groundY + th * 0.5, tz + sz * td, 0.9, th, 0.72)
    }
    for (let ly = 16; ly < th - 4; ly += 16) {
      box(g, fMat, tx, groundY + ly, tz, tw + 0.65, 0.55, td + 0.65)
    }

    // Stepped crown + open sculptural crown frame + penthouse + aviation beacon
    const crown = towerMesh(g, tMat, tx, groundY + th, tz, tw * 0.72, 6.5, td * 0.72, 3.6, 4.5)
    crown.userData.skylineTower = true
    box(g, darkSteel, tx, groundY + th + 6.7, tz, tw * 0.76, 0.45, td * 0.76)
    for (const cx of [-0.34, 0.34]) {
      box(g, fMat, tx + cx * tw, groundY + th + 9.2, tz, 0.75, 4.8, td * 0.7)
    }
    tileBox(g, concreteMat, tx, groundY + th + 8.6, tz, tw * 0.44, 4.2, td * 0.44, 5)
    if (i % 5 < 2) {
      rod(g, silver, tx, groundY + th + 10.7, tz, tx, groundY + th + 19.5, tz, 0.28, 6)
      box(g, beaconMat, tx, groundY + th + 19.7, tz, 0.55, 0.65, 0.55)
    }
  }

  // 360-degree outer metropolitan skyline ring (r = 285..470m)
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2
    const rad = 295 + rnd() * 165
    const fx = -20 + Math.cos(a) * rad
    const fz = Math.sin(a) * rad
    const fw = 22 + rnd() * 26
    const fd = 20 + rnd() * 24
    const fh = 34 + rnd() * 78
    const tm = towerMesh(g, towerMats[i % towerMats.length], fx, groundY, fz, fw, fh, fd)
    tm.userData.skylineTower = true
  }

  woodland.finish()
}

export async function reclaimCityFor2126(root: T.Group) {
  const rnd = random(212677)
  const floodedStreet = new T.Group()
  floodedStreet.name = 'Saigon Flooded Streets'
  root.add(floodedStreet)

  const canalMat = new T.MeshStandardMaterial({
    color: 0x16443d,
    roughness: 0.16,
    metalness: 0.28
  })
  canalMat.userData.saigonRiver = true
  // Submerge lower boulevard roads & intersections (y = -5.6m), well below concourse (-4.65m) and elevated track (-1.55m)
  paving(floodedStreet, canalMat, -20, groundY + 2.2, 15, 760, 760, 16)

  const woodland = createTropicalWoodland(floodedStreet, 212688)
  const rooftops: { x: number; y: number; z: number }[] = []
  const shophouseRoofs: { x: number; y: number; z: number; size: number }[] = [
    ...((root.userData.buildingRoofs as { x: number; y: number; z: number; size: number }[] | undefined) ?? [])
  ]
  const deadTrim = paint(0x3a4046, 0.78, 0.32)
  const tmpBox = new T.Box3()

  root.traverse(o => {
    if (o instanceof T.Mesh) {
      if (o.userData.cityLamp || (o.material as T.Material | undefined)?.userData?.cityLamp) {
        o.material = deadTrim
      }
      if (o.userData.billboardFace && rnd() < 0.45) {
        o.visible = false
        return
      }
      if (o.userData.tinRoof && rnd() < 0.4) {
        o.rotation.z += (rnd() - 0.5) * 0.14
        o.position.y -= 0.12
      }
      if (shophouseRoofs.length === 0 && o.userData.buildingRoof) {
        tmpBox.setFromObject(o)
        shophouseRoofs.push({
          x: (tmpBox.min.x + tmpBox.max.x) * 0.5,
          y: tmpBox.max.y,
          z: (tmpBox.min.z + tmpBox.max.z) * 0.5,
          size: Number(o.userData.roofSize ?? 4)
        })
      }
      if (o.userData.skylineTower && o.scale.y > 40 && o.scale.y < 160 && rnd() < 0.48) {
        const wp = o.getWorldPosition(new T.Vector3())
        rooftops.push({ x: wp.x, y: wp.y + o.scale.y * 0.5, z: wp.z })
      }
    }
  })

  for (const rt of shophouseRoofs) {
    if (rnd() < 0.62) {
      const jx = (rnd() - 0.5) * Math.max(1.2, rt.size * 0.32)
      const jz = (rnd() - 0.5) * Math.max(1.2, rt.size * 0.32)
      woodland.tree(rt.x + jx, rt.y, rt.z + jz, 3.6 + rnd() * 4.4, rnd() < 0.5)
    }
  }
  for (const rt of rooftops.slice(0, 18)) {
    woodland.tree(rt.x, rt.y, rt.z, 5.5 + rnd() * 6.5, true)
  }
  for (let z = -165; z <= 165; z += 18) {
    if (Math.abs(z) < 55) continue
    for (const sx of [8.2, -24.5]) {
      woodland.tree(sx, -0.95, z + range(-3, 3), 5.0 + rnd() * 4.5, true)
    }
  }
  woodland.finish()
  await yieldPage()

  function range(a: number, b: number) {
    return a + (b - a) * rnd()
  }
}
