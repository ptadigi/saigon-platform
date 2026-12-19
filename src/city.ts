import * as T from 'three'
import { createHighRiseMaterials, createSaigonBillboards, createSaigonFacadeAtlas } from './cityAtlas'
import { buildFarCity } from './cityFar'
import { buildOsmCity } from './cityOsm'
import { buildCityStreets, groundY, paving, sampleDienBienPhuY, tileBox } from './cityStreet'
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
  asphaltMat.userData = {
    noAtlas: true,
    finish: 'asphalt',
    pbr: { set: 'asphalt', scale: 3.2, albedo: 0.55, rough: 0.6, normal: 0.5 }
  }

  const concreteMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    normalMap: normalMap('concrete') ?? undefined,
    color: 0xadb1b3,
    roughness: 0.82,
    metalness: 0.05
  })
  concreteMat.userData = {
    noAtlas: true,
    finish: 'concrete',
    pbr: { set: 'concrete', scale: 4.8, albedo: 0.45, rough: 0.5, normal: 0.5 }
  }

  const sidewalkMat = new T.MeshStandardMaterial({
    map: surfaceMap('concrete'),
    color: 0x9aa0a2,
    roughness: 0.85,
    metalness: 0.03
  })
  // HCMC sidewalks are interlocking brick pavers: brick PBR detail, tint keeps the warm paver variation
  sidewalkMat.userData = {
    noAtlas: true,
    finish: 'concrete',
    pbr: { set: 'brick', scale: 2.4, albedo: 0.5, rough: 0.5, normal: 0.6, tint: true }
  }

  const riverMat = new T.MeshStandardMaterial({
    color: 0x2f4f42, // muddy green-brown of the Saigon River (satellite/Street View reference)
    roughness: 0.14,
    metalness: 0.38
  })
  riverMat.userData = { noAge: true, saigonRiver: true }
  const metal = paint(0x6c7379, 0.45, 0.62)
  const silver = paint(0xc4c9ce, 0.28, 0.78)
  silver.userData = { noAtlas: true, pbr: { set: 'metal', scale: 0.9, albedo: 0, rough: 0.35, normal: 0.2 } }
  const darkSteel = paint(0x2d333a, 0.54, 0.58)
  const bridgeConcrete = paint(0xa5aaae, 0.78, 0.06)
  bridgeConcrete.userData = {
    noAtlas: true,
    pbr: { set: 'concrete', scale: 3.6, albedo: 0.5, rough: 0.5, normal: 0.35 }
  }
  const metroBlue = paint(0x0077c8, 0.4, 0.2)
  const railSteel = paint(0x6e7378, 0.34, 0.8)
  const curbMat = paint(0xbcb9b2, 0.82, 0.04)
  const laneWhite = paint(0xe8eaec, 0.68, 0.04)
  const tintRoofA = paint(0x1f4e78, 0.48, 0.45)
  const tintRoofB = paint(0x88382c, 0.54, 0.38)
  const slateRoof = paint(0x475055, 0.56, 0.42)
  // Shophouse sheet-metal roofs: corrugated rib relief, luma-only detail keeps each roof colour
  for (const roofMat of [tintRoofA, tintRoofB, slateRoof]) {
    roofMat.userData = {
      noAtlas: true,
      pbr: { set: 'corrugated', scale: 1.35, albedo: 0.45, rough: 0.55, normal: 0.85 }
    }
  }

  // Dedicated exterior emissive materials (never pooled via paint() so userData stays isolated)
  const lampGlow = new T.MeshStandardMaterial({
    color: 0xffe7b8,
    roughness: 0.24,
    metalness: 0.1,
    emissive: 0xffe7b8,
    emissiveIntensity: 2.2
  })
  lampGlow.userData = { cityLamp: true, exteriorEmissive: true }

  const carHead = new T.MeshStandardMaterial({
    color: 0xfff5db,
    roughness: 0.18,
    metalness: 0.1,
    emissive: 0xfff5db,
    emissiveIntensity: 2.6
  })
  carHead.userData = { cityLamp: true, exteriorEmissive: true }

  const carTail = new T.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.2,
    metalness: 0.1,
    emissive: 0xef4444,
    emissiveIntensity: 2.1
  })
  carTail.userData = { cityLamp: true, exteriorEmissive: true }

  const glassRail = new T.MeshStandardMaterial({
    color: 0x567a8a,
    roughness: 0.2,
    metalness: 0.55
  })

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

  // 1-3. Streets, Parallel Cau Sai Gon 1 & 2, Metro Viaduct V-Piers, Skybridge, Parking Lot & Sidewalk Commerce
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

  // 4. Binh Thanh Shophouses along West Dien Bien Phu (x < -68m) & East Blocks (x > +46m) + Thao Dien Frontage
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
          if (rnd() < 0.72) {
            const pOff = (rnd() - 0.5) * w * 0.45
            box(bg, terracottaPotMat, pOff, yB + 0.28, 0.82, 0.84, 0.22, 0.28)
            box(bg, leafBushMat, pOff, yB + 0.48, 0.82, 0.92, 0.3, 0.34)
            if (rnd() < 0.62) {
              box(bg, bougainvilleaMat, pOff + 0.12, yB + 0.64, 0.94, 0.54, 0.28, 0.28)
            }
          }
          if (near && rnd() < 0.24) {
            rod(bg, silver, -w * 0.28, yB + 1.85, 0.72, w * 0.28, yB + 1.85, 0.72, 0.016, 4)
            for (let li = 0; li < 2; li++) {
              box(bg, laundryMats[Math.floor(rnd() * laundryMats.length)], (li - 0.5) * 0.62, yB + 1.54, 0.72, 0.42, 0.58, 0.04)
            }
          }
        } else if (!isOffice) {
          box(bg, concreteMat, 0, yB + 0.14, 0.12, w + 0.12, 0.16, 0.26)
          box(bg, concreteMat, 0, yB + storyH - 0.46, 0.24, w - 0.12, 0.11, 0.46)
        }
      }
    }

    const pipeX = w * 0.5 - 0.14
    rod(bg, silver, pipeX, 0.1, 0.08, pipeX, h + 0.05, 0.08, 0.045, 6)
    if (near) {
      for (let py = 1.6; py < h; py += storyH) {
        box(bg, darkSteel, pipeX, py, 0.08, 0.12, 0.05, 0.12)
      }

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

  // East Blocks (x > +46m, facing -X toward Nguyen Huu Canh & East Sidewalk Commerce Plaza)
  {
    const frontX = 46.4
    const ry = -Math.PI / 2
    let z = -142
    while (z < 52) {
      // Break for side access alley around z = -82
      if (Math.abs(z + 82) < 6.5) {
        z += 4
        continue
      }
      const isTube = rnd() < 0.28
      const bays = isTube ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 3)
      const w = bays * bayW
      if (z < -76 && z + w > -87) {
        z += 4
        continue
      }
      const depth = isTube ? 10.5 + rnd() * 3.5 : 12 + rnd() * 4.5
      const floors = isTube ? 3 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 5)
      const style = [0, 1, 2, 4, 5, 6][Math.floor(rnd() * 6)]
      const stagger = (rnd() - 0.5) * 0.55
      buildStreetBuilding(frontX + Math.max(0, stagger), z + w * 0.5, ry, bays, depth, floors, style, z > -75 && z < 48)
      z += w + 0.75 + rnd() * 1.65
    }
    // 2nd row East behind storefront block (z = -38..+54, clear of Vinhomes Central Park towers at x >= 82, z <= -45)
    let rz = -38
    while (rz < 54) {
      const bays = 3 + Math.floor(rnd() * 3)
      const w = bays * bayW
      const depth = 12 + rnd() * 4
      const floors = 6 + Math.floor(rnd() * 6)
      const style = Math.floor(rnd() * 8)
      buildStreetBuilding(66.5 + rnd() * 2.5, rz + w * 0.5, ry, bays, depth, floors, style, false)
      rz += w + 2.4 + rnd() * 3.5
    }
  }

  // West Dien Bien Phu Shophouses (x < -68m, front wall at x = -71.6m facing +X)
  {
    const frontX = -71.6
    const ry = Math.PI / 2
    let z = -146
    while (z < 52) {
      if (Math.abs(z + 82) < 6.5) {
        z += 4
        continue
      }
      const isTube = rnd() < 0.28
      const bays = isTube ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 3)
      const w = bays * bayW
      if (z < -76 && z + w > -87) {
        z += 4
        continue
      }
      const depth = isTube ? 10.5 + rnd() * 3.5 : 12 + rnd() * 4.5
      const floors = isTube ? 3 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 5)
      const style = [0, 1, 2, 4, 5, 6][Math.floor(rnd() * 6)]
      const stagger = (rnd() - 0.5) * 0.55
      buildStreetBuilding(frontX - Math.max(0, stagger), z + w * 0.5, ry, bays, depth, floors, style, z > -75 && z < 48)
      z += w + 0.75 + rnd() * 1.65
    }
    // 2nd & 3rd Mid-Rise Binh Thanh Rows behind West Dien Bien Phu (avoiding Pearl Plaza at -125, -165)
    for (const [rowIdx, rowX, minFl, spanFl] of [
      [1, -94.0, 5, 6],
      [2, -116.0, 8, 7]
    ] as [number, number, number, number][]) {
      let rz = -132
      while (rz < 58) {
        const bays = 3 + Math.floor(rnd() * 4)
        const w = bays * bayW
        const depth = 12 + rnd() * 4.5
        const floors = minFl + Math.floor(rnd() * spanFl)
        const style = (rowIdx * 3 + Math.floor(rnd() * 8)) % 8
        buildStreetBuilding(rowX - rnd() * 3.0, rz + w * 0.5, ry, bays, depth, floors, style, false)
        rz += w + 2.6 + rnd() * 3.8
      }
    }
  }

  // Thao Dien north-bank frontage shophouses (z = +274..+355, clear of Dien Bien Phu & Metro viaduct)
  for (const [tx, tyRot] of [
    [-71.5, Math.PI / 2],
    [12.0, -Math.PI / 2],
    [34.0, -Math.PI / 2]
  ] as [number, number][]) {
    let tz = 276
    while (tz < 348) {
      const bays = 3 + Math.floor(rnd() * 3)
      const w = bays * bayW
      buildStreetBuilding(tx, tz + w * 0.5, tyRot, bays, 12, 4 + Math.floor(rnd() * 5), Math.floor(rnd() * 8), false)
      tz += w + 2.8 + rnd() * 3.5
    }
  }
  root.userData.buildingRoofs = buildingRoofs

  await yieldPage()

  // 5. Song Sai Gon (z = +115..+255m, y = -12.6m) & Eastern Vinhomes River Waterfront
  const river = box(g, riverMat, 0, -12.74, 185, 1520, 0.28, 142)
  river.userData.saigonRiver = true
  const riverEast = box(g, riverMat, 550, -12.74, -220, 410, 0.28, 700)
  riverEast.userData.saigonRiver = true

  // Concrete embankment seawalls at y = -11.0m.. -13.2m (respecting river water surface at -12.6m)
  for (const [sx, sw, sz] of [
    [-260, 400, 114.6],
    [-21.8, 12.2, 114.6],
    [170, 344, 114.6],
    [-260, 400, 255.4],
    [-21.8, 12.2, 255.4],
    [360, 720, 255.4]
  ]) {
    tileBox(g, concreteMat, sx, -12.0, sz, sw, 2.4, 2.2, 8)
  }
  // Vinhomes Central Park East riverside seawall & lush waterfront lawn (x = 315..344, z = -420..+115)
  tileBox(g, concreteMat, 343.6, -12.0, -155, 2.6, 2.4, 540, 8)
  paving(g, paint(0x3a6e32, 0.92, 0.02), 328, groundY + 0.06, -155, 28, 535, 10)

  // River cargo barges cruising Song Sai Gon at y = -12.6m (clear of bridge piers)
  for (const [bx, bz, ry] of [
    [-116, 182, 0],
    [78, 198, Math.PI],
    [412, -135, Math.PI / 2]
  ]) {
    box(g, paint(0x4b5563, 0.7, 0.35), bx, -12.25, bz, 28, 1.4, 7.2, 0, ry, 0)
    box(g, paint(0x9a3412, 0.65, 0.3), bx, -11.25, bz, 18, 0.8, 5.4, 0, ry, 0)
    box(g, paint(0xf1f5f9, 0.5, 0.1), bx - Math.cos(ry) * 10.5, -10.75, bz + Math.sin(ry) * 10.5, 4.5, 2.0, 5.6, 0, ry, 0)
  }

  await yieldPage()

  // 6. Hero Skyline: Landmark 81 (461.2m), 16 Vinhomes Towers (150-205m), Bitexco (262m), Pearl Plaza (130m), Saigon Pearl, Thao Dien
  const crownLedMat = new T.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.2,
    metalness: 0.1,
    emissive: 0x93c5fd,
    emissiveIntensity: 2.5
  })
  crownLedMat.userData = { cityLamp: true, exteriorEmissive: true }

  const vertLedMat = new T.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.2,
    metalness: 0.15,
    emissive: 0x60a5fa,
    emissiveIntensity: 1.95
  })
  vertLedMat.userData = { cityLamp: true, exteriorEmissive: true }

  const atriumGlow = new T.MeshStandardMaterial({
    color: 0xffdfa8,
    roughness: 0.3,
    metalness: 0.1,
    emissive: 0xffd080,
    emissiveIntensity: 1.35
  })
  atriumGlow.userData = { cityLamp: true, exteriorEmissive: true }

  const beaconMat = new T.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.2,
    metalness: 0.1,
    emissive: 0xef4444,
    emissiveIntensity: 2.4
  })
  beaconMat.userData = { cityLamp: true, exteriorEmissive: true, alwaysLit: true }

  const skyGardenMat = paint(0x2d5a32, 0.9, 0.02)

  // Landmark 81 (461.2m architectural height above groundY = -11.2m -> spire tip at y = +450.0m)
  // Positioned at (x = +185, y = -11.2, z = -195) in SSE/SSW Vinhomes Central Park waterfront
  {
    const lm = new T.Group()
    lm.position.set(185, groundY, -195)
    lm.rotation.y = 0.28
    lm.userData.landmarkTower = true
    g.add(lm)

    // Multi-tier Vincom Center retail podium
    const podiumL = landmarkTubeMesh(lm, landmarkMat, 0, 0, 0, 68.0, 12.5, 68.0, 3.6, 0)
    podiumL.userData.skylineTower = true
    box(lm, darkSteel, 0, 12.7, 0, 68.6, 0.45, 68.6)
    box(lm, atriumGlow, 0, 12.1, 0, 68.4, 0.4, 68.4)

    const podiumU = landmarkTubeMesh(lm, landmarkMat, 0, 12.5, 0, 58.0, 10.5, 58.0, 3.5, 2)
    podiumU.userData.skylineTower = true
    box(lm, darkSteel, 0, 23.2, 0, 58.6, 0.45, 58.6)
    box(lm, crownLedMat, 0, 23.5, 0, 58.8, 0.24, 58.8)
    box(lm, skyGardenMat, 0, 23.4, 0, 56.0, 0.22, 56.0)

    // Podium name sign on the station-facing (-x local) Vincom Center facade
    const landmarkSign = label(1024, 128, c => {
      c.fillStyle = '#0b2a4a'
      c.fillRect(0, 0, 1024, 128)
      c.fillStyle = '#f8fafc'
      c.font = 'bold 72px "DejaVu Sans", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('LANDMARK 81', 512, 68)
    })
    box(lm, landmarkSign, -34.25, 8.0, 0, 44, 5.5, 0.24, 0, -Math.PI / 2, 0)

    // Authentic 6x6 bundled square glass tubes stepping asymmetrically up to ~400m (y ~ 389m)
    const tubeFloors: number[][] = [
      [18, 29, 43, 34, 24, 15],
      [27, 48, 63, 56, 41, 22],
      [38, 61, 79, 81, 66, 35],
      [32, 53, 75, 72, 58, 28],
      [23, 39, 54, 47, 36, 20],
      [14, 25, 33, 26, 19, 12]
    ]
    const colW = 8.4
    const floorH = 4.94 // 81 * 4.94 = 400.14m -> y = +388.94m
    const tubeW = colW * 0.992

    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 6; iz++) {
        const fl = tubeFloors[ix][iz]
        const h = fl * floorH
        const ox = (ix - 2.5) * colW
        const oz = (iz - 2.5) * colW
        const shaft = landmarkTubeMesh(lm, landmarkMat, ox, 0, oz, tubeW, h, tubeW, floorH, ix * 6 + iz)
        shaft.userData.skylineTower = true
        box(lm, darkSteel, ox, h + 0.55, oz, colW * 0.99, 1.1, colW * 0.99)
        box(lm, crownLedMat, ox, h + 1.15, oz, colW * 1.0, 0.32, colW * 1.0)
        if (fl < 75) {
          box(lm, skyGardenMat, ox, h + 1.18, oz, colW * 0.78, 0.2, colW * 0.78)
        }
        // Crisp vertical LED crown accent strips along upper bundled-tube edges
        if (fl >= 36 && (ix === 1 || ix === 4 || iz === 1 || iz === 4)) {
          box(lm, vertLedMat, ox + colW * 0.49, h * 0.74, oz + colW * 0.49, 0.28, h * 0.46, 0.28)
        }
      }
    }

    // 61m tapered crown & spire peaking at 461.2m above groundY (-11.2 + 461.2 = +450.0m)
    const sx = (2 - 2.5) * colW
    const sz = (3 - 2.5) * colW
    const hApex = 81 * floorH // 400.14m
    const lanternH = 28.0
    const spireLo = landmarkTubeMesh(lm, landmarkMat, sx, hApex, sz, colW * 0.72, lanternH, colW * 0.72, floorH, 2)
    spireLo.userData.skylineTower = true
    for (let ry = hApex + 5.5; ry <= hApex + lanternH; ry += 5.5) {
      box(lm, silver, sx, ry, sz, colW * 0.74, 0.35, colW * 0.74)
    }
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        box(lm, vertLedMat, sx + cx * colW * 0.36, hApex + lanternH * 0.5, sz + cz * colW * 0.36, 0.26, lanternH, 0.26)
      }
    }
    const upperBase = hApex + lanternH // 428.14m
    const spireMidH = 16.0
    const spireHi = landmarkTubeMesh(lm, landmarkMat, sx, upperBase, sz, colW * 0.44, spireMidH, colW * 0.44, floorH, 0)
    spireHi.userData.skylineTower = true
    for (let ry = upperBase + 4.0; ry <= upperBase + spireMidH; ry += 4.0) {
      box(lm, crownLedMat, sx, ry, sz, colW * 0.46, 0.28, colW * 0.46)
    }
    const needleStart = upperBase + spireMidH // 444.14m
    const needleH = 461.2 - needleStart - 0.5 // ~16.56m tapered mast
    const needle = new T.Mesh(new T.CylinderGeometry(0.16, 1.35, needleH, 10), silver)
    needle.position.set(sx, needleStart + needleH * 0.5, sz)
    lm.add(needle)
    box(lm, vertLedMat, sx, needleStart + needleH * 0.45, sz, 0.48, needleH * 0.8, 0.48)
    // Peak aviation beacon at exact 461.2m (y = +450.0m)
    box(lm, beaconMat, sx, 461.2, sz, 0.85, 0.95, 0.85)
  }

  // 17 Vinhomes Central Park Towers (154m-185m shaft; tallest real towers 184.5m) surrounding Landmark 81 (x = +82..+310, z = -340..-45)
  const vinhomesTowers: [number, number, number, number, number, number][] = [
    [96, -72, 22, 18, 156, 0],
    [142, -64, 24, 18, 168, 1],
    [192, -62, 22, 20, 174, 4],
    [248, -74, 24, 20, 162, 3],
    [294, -95, 22, 20, 154, 0],
    [92, -134, 22, 20, 178, 1],
    [128, -148, 22, 18, 180, 4],
    [254, -146, 24, 20, 184, 0],
    [298, -172, 24, 22, 184, 3],
    [94, -212, 24, 20, 182, 2],
    [118, -264, 24, 20, 176, 1],
    [176, -288, 26, 22, 185, 0],
    [242, -268, 24, 22, 180, 4],
    [296, -242, 22, 20, 172, 3],
    [132, -326, 24, 20, 166, 5],
    [236, -328, 24, 20, 158, 1],
    [214, -108, 22, 20, 172, 2]
  ]

  // Pearl Plaza (130m), Saigon Pearl (x = +70..+125, z = -430..-360), & Thao Dien Towers (z = +320..+460)
  const metroTowers: [number, number, number, number, number, number][] = [
    ...vinhomesTowers,
    // Pearl Plaza at (-125, -165, 130m)
    [-125, -165, 32, 26, 130, 3],
    // Pearl Plaza residential tower (24 floors) behind the 32-floor office tower
    [-154, -192, 24, 20, 86, 3],
    // West Dien Bien Phu office tower (ASG Tower / CII Tower type, ~685 Dien Bien Phu)
    [-148, -96, 26, 22, 108, 1],
    // Saigon Pearl cluster (x = +70..+125, z = -430..-360)
    [76, -372, 22, 18, 128, 0],
    [116, -370, 22, 18, 132, 1],
    [78, -418, 22, 18, 130, 4],
    [118, -416, 22, 18, 135, 0],
    [98, -394, 18, 16, 122, 3],
    // Opal Tower (41 floors, Saigon Pearl phase 3B, river side)
    [140, -394, 20, 18, 138, 2],
    // Thao Dien towers north of Song Sai Gon (z = +320..+460, clear of bridges & viaduct)
    [-145, 348, 24, 20, 142, 1],
    [-98, 376, 24, 20, 152, 0],
    [-162, 428, 26, 20, 128, 3],
    [-108, 448, 24, 20, 152, 4],
    [48, 342, 24, 20, 148, 0],
    [98, 358, 26, 20, 156, 1],
    [152, 375, 24, 20, 136, 3],
    [66, 422, 24, 22, 156, 4],
    [126, 438, 26, 22, 144, 2],
    [186, 442, 24, 20, 122, 5],
    // Supporting Binh Thanh mid/high-rises flanking west corridor
    [-156, -68, 20, 18, 96, 1],
    [-168, -226, 22, 20, 118, 4],
    [-102, -258, 22, 18, 112, 0],
    [-142, 28, 20, 18, 92, 5],
    [-98, -42, 18, 18, 86, 2]
  ]

  const finMats = [concreteMat, silver, darkSteel]
  for (let i = 0; i < metroTowers.length; i++) {
    const [tx, tz, tw, td, th, matIdx] = metroTowers[i]
    const tMat = towerMats[matIdx % towerMats.length]
    const fMat = finMats[matIdx % finMats.length]
    const podium = towerMesh(g, tMat, tx, groundY, tz, tw * 1.28, 14, td * 1.28, 3.6, 4.5)
    podium.userData.skylineTower = true
    box(g, glassRail, tx, groundY + 14.2, tz, tw * 1.32, 0.42, td * 1.32)

    const tower = towerMesh(g, tMat, tx, groundY, tz, tw, th, td)
    tower.userData.skylineTower = true

    for (const sx of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        box(g, fMat, tx + sx * tw, groundY + th * 0.5 + 0.8, tz + sz * td, 1.15, th + 1.6, 1.15)
      }
      box(g, fMat, tx + sx * tw, groundY + th * 0.5, tz, 0.78, th, 0.96)
    }
    for (const sz of [-0.5, 0.5]) {
      box(g, fMat, tx, groundY + th * 0.5, tz + sz * td, 0.96, th, 0.78)
    }
    for (let ly = 24; ly < th - 6; ly += 24) {
      box(g, fMat, tx, groundY + ly, tz, tw + 0.75, 0.65, td + 0.75)
    }

    const crown = towerMesh(g, tMat, tx, groundY + th, tz, tw * 0.72, 7.5, td * 0.72, 3.6, 4.5)
    crown.userData.skylineTower = true
    box(g, darkSteel, tx, groundY + th + 7.7, tz, tw * 0.76, 0.5, td * 0.76)
    for (const cx of [-0.34, 0.34]) {
      box(g, fMat, tx + cx * tw, groundY + th + 10.6, tz, 0.85, 5.4, td * 0.7)
    }
    tileBox(g, concreteMat, tx, groundY + th + 9.8, tz, tw * 0.44, 4.6, td * 0.44, 5)
    if (i < 17 || i % 3 === 0) {
      rod(g, silver, tx, groundY + th + 12.1, tz, tx, groundY + th + 21.5, tz, 0.3, 6)
      box(g, beaconMat, tx, groundY + th + 21.8, tz, 0.65, 0.75, 0.65)
    }
  }

  // Distant Bitexco Financial Tower (262m + cantilevered helipad at 191m) in WSW District 1 at (-95, -11.2, -620)
  {
    const bx = new T.Group()
    bx.position.set(-95, groundY, -620)
    bx.rotation.y = 0.44
    g.add(bx)

    const shaftH = 244
    const cylinderGeo = new T.CylinderGeometry(10.8, 15.2, shaftH, 24, 1, false)
    const bUV = cylinderGeo.attributes.uv
    for (let i = 0; i < bUV.count; i++) {
      bUV.setXY(i, bUV.getX(i) * 0.5, bUV.getY(i) * 2.2)
    }
    const shaft = new T.Mesh(cylinderGeo, landmarkMat)
    shaft.scale.set(1, 1, 1.38)
    shaft.position.y = shaftH * 0.5
    shaft.userData.skylineTower = true
    bx.add(shaft)

    const crownH = 18
    const crownGeo = new T.CylinderGeometry(10.8, 10.8, crownH, 24, 1, false)
    const crownPos = crownGeo.attributes.position
    for (let i = 0; i < crownPos.count; i++) {
      if (crownPos.getY(i) > 0) {
        crownPos.setY(i, 9 + (crownPos.getX(i) / 10.8) * 9.0)
      }
    }
    crownGeo.computeVertexNormals()
    const crown = new T.Mesh(crownGeo, landmarkMat)
    crown.scale.set(1, 1, 1.38)
    crown.position.y = shaftH
    crown.userData.skylineTower = true
    bx.add(crown)

    // Iconic cantilevered circular helipad at 191m above groundY
    const heliY = 191
    const pad = new T.Mesh(new T.CylinderGeometry(12.2, 11.4, 1.4, 24), silver)
    pad.position.set(19.5, heliY, 0)
    bx.add(pad)
    box(bx, darkSteel, 10.5, heliY, 0, 19.5, 1.2, 9.6)
    rod(bx, silver, 10.8, heliY - 24, -3.4, 22.8, heliY - 0.6, -2.5, 0.48, 6)
    rod(bx, silver, 10.8, heliY - 24, 3.4, 22.8, heliY - 0.6, 2.5, 0.48, 6)
    box(bx, beaconMat, 9.8, 263.2, 0, 0.9, 1.0, 0.9)
  }

  // Outer District 1 / Binh Thanh / Thu Duc Horizon Skyline Ring (r = 390..570m, keeping river & road corridors clear)
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2
    const rad = 400 + rnd() * 170
    const fx = Math.cos(a) * rad
    const fz = Math.sin(a) * rad
    if (fz > 105 && fz < 275) continue
    if (fx > 335 && fz < 265) continue
    if (fx > -70 && fx < 20 && Math.abs(fz) > 80) continue
    if (fx > 30 && fx < 180 && fz < -320 && fz > -460) continue // Saigon Pearl / Opal
    if (fx > 0 && fx < 90 && fz < -400) continue // The Manor
    if (fx > -200 && fx < -90 && fz < -120 && fz > -240) continue // Pearl Plaza
    const fw = 24 + rnd() * 28
    const fd = 22 + rnd() * 26
    const fh = 55 + rnd() * 98
    const tm = towerMesh(g, towerMats[i % towerMats.length], fx, groundY, fz, fw, fh, fd)
    tm.userData.skylineTower = true
  }

  // 7. The Manor (91 Nguyen Huu Canh, opposite Saigon Pearl) — French-classical
  // cream slabs with slate mansard roofs, 25-29 floors. Previously missing
  // entirely; placed south of the modelled Nguyen Huu Canh carriageway end,
  // west (inland) of Saigon Pearl, matching the real relative position.
  for (const [mx, mz, mh] of [
    [36, -448, 92],
    [36, -502, 84]
  ] as [number, number, number][]) {
    const podium = towerMesh(g, towerMats[0], mx, groundY, mz, 26, 10, 44, 3.6, 4.5)
    podium.userData.skylineTower = true
    const slabTower = towerMesh(g, towerMats[0], mx, groundY, mz, 20, mh, 38)
    slabTower.userData.skylineTower = true
    // Mansard roof: two slate slopes meeting at a ridge along z
    for (const side of [-1, 1]) {
      box(g, slateRoof, mx + side * 4.6, groundY + mh + 2.0, mz, 11.5, 0.35, 38.6, 0, 0, -side * 0.42)
    }
    box(g, slateRoof, mx, groundY + mh + 4.15, mz, 1.2, 0.5, 38.6)
  }

  // 8. Vinhomes Central Park riverside park details (14ha park, ~1km river
  // frontage): Japanese red bridge over a pond on the east lawn strip, and
  // The Marina pontoon with a yellow Saigon Waterbus-style boat on the east
  // river bend. (The planned Tan Cang waterbus pier is not in regular
  // operation per public sources — this is the marina pontoon, not a claim
  // of an operating Tan Cang waterbus station. See docs.)
  {
    const pondMat = paint(0x2e5f5a, 0.22, 0.25)
    paving(g, pondMat, 328, groundY + 0.09, -80, 22, 36, 6)
    const bridgeRed = paint(0xb91c1c, 0.55, 0.08)
    let prevY = groundY + 0.45
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const bz = -94 + t * 28
      const by = groundY + 0.45 + Math.sin(t * Math.PI) * 1.7
      if (i > 0) {
        const slope = Math.atan2(by - prevY, 3.5)
        box(g, bridgeRed, 328, (by + prevY) * 0.5, bz - 1.75, 3.2, 0.28, 3.9, -slope, 0, 0)
        for (const side of [-1.45, 1.45]) {
          rod(g, bridgeRed, 328 + side, prevY + 0.95, bz - 3.5, 328 + side, by + 0.95, bz, 0.07, 5)
          rod(g, bridgeRed, 328 + side, prevY, bz - 3.5, 328 + side, prevY + 0.95, bz - 3.5, 0.06, 5)
        }
      }
      prevY = by
    }
    for (const [tx, tz, th] of [
      [322, -38, 6.8],
      [334, -132, 7.6],
      [322, -228, 6.2],
      [334, -300, 7.2]
    ] as [number, number, number][]) {
      woodland.tree(tx, groundY + 0.06, tz, th, true)
    }

    // Marina pontoon + gangway from the east seawall (x=343.6)
    box(g, darkSteel, 360, -12.35, -120, 16, 0.35, 46)
    box(g, concreteMat, 348, -11.85, -120, 10.5, 0.18, 2.4, 0, 0, -0.11)
    for (const [px, pz] of [
      [356, -126],
      [364, -126],
      [356, -114],
      [364, -114]
    ] as [number, number][]) {
      rod(g, silver, px, -12.2, pz, px, -9.9, pz, 0.07, 6)
    }
    box(g, metroBlue, 360, -9.8, -120, 9.5, 0.22, 15)
    // Yellow waterbus moored east of the pontoon
    const waterbusYellow = paint(0xfacc15, 0.42, 0.12)
    box(g, waterbusYellow, 374, -11.85, -120, 6.2, 1.7, 25)
    box(g, paint(0xf8fafc, 0.45, 0.1), 374, -10.05, -120, 4.8, 2.0, 17)
    box(g, glassRail, 374, -9.75, -120, 4.95, 0.85, 16.4)
    box(g, waterbusYellow, 374, -8.9, -120, 5.4, 0.28, 18.5)
  }

  woodland.finish()

  // 9. Surroundings: real OpenStreetMap geometry (roads, building
  // footprints, water, parks, rail) at true 1:1 scale out to 5 km;
  // see cityOsm.ts + scripts/osm_build.py. If the static data file
  // cannot load, fall back to the procedural far city (cityFar.ts).
  try {
    await buildOsmCity(g)
  } catch (err) {
    console.warn('OSM city data failed, using procedural far city', err)
    buildFarCity(g)
  }
}

function buildFloodedWaterHyacinths(root: T.Group, floodY: number, rnd: () => number) {
  const p: number[] = []
  const rgb: number[] = []
  const ix: number[] = []
  const uv: number[] = []
  const col = new T.Color()

  const addLeafPad = (x: number, z: number, r: number, hueHex: number) => {
    const y = floodY + 0.015 + rnd() * 0.02
    const n = 7
    const cIdx = p.length / 3
    col.setHex(hueHex).multiplyScalar(0.85 + rnd() * 0.3)
    p.push(x, y + 0.04, z)
    rgb.push(col.r * 1.1, col.g * 1.1, col.b * 1.1)
    uv.push(1.2, 0.02)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2
      const rad = r * (0.82 + rnd() * 0.35)
      p.push(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad)
      rgb.push(col.r, col.g, col.b)
      uv.push(0.6, 0.04)
      if (i > 0) ix.push(cIdx, cIdx + i, cIdx + i + 1)
    }
  }

  const addBloom = (x: number, z: number, h: number) => {
    const y = floodY + 0.03
    const violet = rnd() < 0.7 ? 0x9d7ae6 : 0xb799f4
    col.setHex(violet)
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + rnd() * 0.4
      const dx = Math.cos(a) * h * 0.35
      const dz = Math.sin(a) * h * 0.35
      const base = p.length / 3
      p.push(x, y, z, x + dx - dz * 0.35, y + h, z + dz + dx * 0.35, x + dx + dz * 0.35, y + h, z + dz - dx * 0.35)
      for (let v = 0; v < 3; v++) {
        rgb.push(col.r, col.g, col.b)
        uv.push(0.5, 0.06)
      }
      ix.push(base, base + 1, base + 2)
    }
  }

  const zones: [number, number, number, number, number][] = [
    [-23, 8, -42, 42, 75], // Flooded Ground G Parking Lot
    [14.5, 28.5, -90, 88, 52], // Flooded Nguyen Huu Canh
    [30, 44, -64, 40, 42], // Flooded East Sidewalk Commerce Plaza
    [-57, -30, -90, 46, 56], // Flooded Dien Bien Phu south of Cau Sai Gon ramp
    [-70, -58.5, -62, 50, 26] // Flooded West Sidewalk
  ]
  const greens = [0x4c822c, 0x5c9632, 0x3b722a, 0x6ba23a, 0x7aa442]

  for (const [x0, x1, z0, z1, clusters] of zones) {
    for (let c = 0; c < clusters; c++) {
      const cx = x0 + rnd() * (x1 - x0)
      const cz = z0 + rnd() * (z1 - z0)
      const pads = 5 + Math.floor(rnd() * 8)
      for (let k = 0; k < pads; k++) {
        const px = cx + (rnd() - 0.5) * 2.2
        const pz = cz + (rnd() - 0.5) * 2.2
        const r = 0.14 + rnd() * 0.22
        addLeafPad(px, pz, r, greens[Math.floor(rnd() * greens.length)])
        if (rnd() < 0.28) addBloom(px, pz, 0.18 + rnd() * 0.14)
      }
    }
  }

  const geo = new T.BufferGeometry()
  geo.setIndex(ix)
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({
    roughness: 0.58,
    metalness: 0.02,
    vertexColors: true,
    side: T.DoubleSide
  })
  mat.userData = { organic: true, sway: true, noAtlas: true, finish: 'pond' }
  const mesh = new T.Mesh(geo, mat)
  mesh.receiveShadow = true
  root.add(mesh)
}

export async function reclaimCityFor2126(root: T.Group) {
  const rnd = random(212677)
  const floodedStreet = new T.Group()
  floodedStreet.name = 'Saigon Flooded Streets'
  root.add(floodedStreet)

  // River surge surface sits at y = -7.85m (rendered in water.ts with live waves/SSR reflections), submerging -8.35m parking roofs cleanly
  const floodY = -7.81
  buildFloodedWaterHyacinths(floodedStreet, floodY, rnd)

  // Far city in 2126: vertex-coloured merged buckets skip the per-material
  // moss ageing in materials.ts, so tint them mossy grey-green here and kill
  // window/road emissive (the generic traverse below then leaves them be).
  // Flood water itself stays near-field; far districts read as drowned,
  // unlit, overgrown silhouettes. See docs/DOI_CHIEU_GOOGLE_MAPS.md.
  const farTints: Record<string, number> = {
    buildings: 0x8f9a8c,
    ground: 0x77856e,
    roads: 0x6d7a6e,
    trees: 0x9db08e,
    bridges: 0x7e8a80,
    cables: 0x7e8a80,
    glow: 0x4a524e
  }
  root.traverse(o => {
    if (o instanceof T.Mesh && typeof o.userData.farCity === 'string') {
      const tint = farTints[o.userData.farCity]
      if (tint === undefined) return
      const m = o.material
      if (m instanceof T.MeshStandardMaterial) {
        const dead = m.clone()
        dead.color.setHex(tint)
        dead.emissiveIntensity = 0
        dead.emissiveMap = null
        dead.emissive.setHex(0x000000)
        dead.userData = { ...m.userData, exteriorEmissive: false }
        o.material = dead
      }
    }
  })

  const woodland = createTropicalWoodland(floodedStreet, 212688)
  const rooftops: { x: number; y: number; z: number }[] = []
  const shophouseRoofs: { x: number; y: number; z: number; size: number }[] = [
    ...((root.userData.buildingRoofs as { x: number; y: number; z: number; size: number }[] | undefined) ?? [])
  ]
  const clonedDeadMats = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
  const tmpBox = new T.Box3()

  // Turn off exteriorEmissive, cityFacade, billboardFace & cityLamp emissive intensities in 2126
  root.traverse(o => {
    if (o instanceof T.Mesh) {
      const m = o.material
      if (m instanceof T.MeshStandardMaterial) {
        const ud = m.userData ?? {}
        const isCityEmissive =
          !!ud.exteriorEmissive ||
          !!ud.cityFacade ||
          !!ud.billboardFace ||
          !!ud.cityLamp ||
          (!ud.organic && (m.emissiveIntensity > 0 || m.emissive.getHex() !== 0))
        if (isCityEmissive && !ud.organic) {
          let dead = clonedDeadMats.get(m)
          if (!dead) {
            dead = m.clone()
            dead.emissiveIntensity = 0
            dead.emissiveMap = null
            dead.emissive.setHex(0x000000)
            if (!dead.map && (ud.cityLamp || ud.exteriorEmissive)) {
              dead.color.setHex(0x464e54)
            }
            dead.userData = { ...ud, exteriorEmissive: false }
            clonedDeadMats.set(m, dead)
          }
          o.material = dead
        }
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
      if (o.userData.skylineTower && o.scale.y > 40 && o.scale.y < 210 && rnd() < 0.48) {
        const wp = o.getWorldPosition(new T.Vector3())
        rooftops.push({ x: wp.x, y: wp.y + o.scale.y * 0.5, z: wp.z })
      }
    }
  })

  for (const rt of shophouseRoofs) {
    if (rnd() < 0.34) {
      const jx = (rnd() - 0.5) * Math.max(1.2, rt.size * 0.32)
      const jz = (rnd() - 0.5) * Math.max(1.2, rt.size * 0.32)
      woodland.tree(rt.x + jx, rt.y, rt.z + jz, 3.6 + rnd() * 4.4, rnd() < 0.5)
    }
  }
  for (const rt of rooftops.slice(0, 14)) {
    woodland.tree(rt.x, rt.y, rt.z, 5.5 + rnd() * 6.5, true)
  }

  // Overgrown trees on Metro viaduct shoulders (4-track north apron z=72..106 vs 2-track river/south viaduct)
  for (let z = -200; z <= 250; z += 30) {
    if (z > -104 && z < 72) continue
    if (z > 106 && z < 122) continue
    const isFourTrackNorth = z >= 72 && z <= 106
    const shoulders = isFourTrackNorth ? [8.2, -24.8] : [-2.8, -14.0]
    const treeY = isFourTrackNorth ? -0.54 : -1.22
    for (const sx of shoulders) {
      woodland.tree(sx, treeY, z + range(-3, 3), 4.8 + rnd() * 4.2, true)
    }
  }

  // Trees & shrubs reclaiming the elevated Cau Sai Gon 1 & 2 bridge deck (above flood)
  for (let z = 105; z <= 265; z += 32) {
    const by = sampleDienBienPhuY(z) + 0.04
    woodland.tree(-52 + range(-3, 3), by, z + range(-4, 4), 4.4 + rnd() * 3.8, true)
    woodland.tree(-35 + range(-3, 3), by, z + range(-4, 4), 4.4 + rnd() * 3.8, true)
  }

  woodland.finish()
  await yieldPage()

  function range(a: number, b: number) {
    return a + (b - a) * rnd()
  }
}
