import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { yieldPage } from './startup'

const ATLAS_PAD = 4
let maxAtlasSize = 2048
const tempBox = new T.Box3()

function isBelowViaduct(mesh: T.Mesh): number {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const bb = mesh.geometry.boundingBox
  if (!bb) return 0
  tempBox.copy(bb).applyMatrix4(mesh.matrixWorld)
  return tempBox.max.y <= -0.26 ? 1 : 0
}

export function setMaxAtlasSize(size: number) {
  maxAtlasSize = Math.max(512, Math.min(4096, size))
}

type Rect = { x: number; y: number; w: number; h: number }
type Placement = { tex: T.CanvasTexture; x: number; y: number; w: number; h: number }
type Page = { free: Rect[]; placements: Placement[]; maxX: number; maxY: number }

const slotCache = new WeakMap<
  T.CanvasTexture,
  { atlas: T.CanvasTexture; u0: number; v0: number; us: number; vs: number }
>()

function maxRectsPack(items: { tex: T.CanvasTexture; w: number; h: number }[]) {
  const sorted = [...items].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h)
  const pages: Page[] = []

  const splitFree = (free: Rect[], p: Rect) => {
    const next: Rect[] = []
    for (const r of free) {
      if (p.x >= r.x + r.w || p.x + p.w <= r.x || p.y >= r.y + r.h || p.y + p.h <= r.y) {
        next.push(r)
        continue
      }
      if (p.x > r.x) next.push({ x: r.x, y: r.y, w: p.x - r.x, h: r.h })
      if (p.x + p.w < r.x + r.w) next.push({ x: p.x + p.w, y: r.y, w: r.x + r.w - (p.x + p.w), h: r.h })
      if (p.y > r.y) next.push({ x: r.x, y: r.y, w: r.w, h: p.y - r.y })
      if (p.y + p.h < r.y + r.h) next.push({ x: r.x, y: p.y + p.h, w: r.w, h: r.y + r.h - (p.y + p.h) })
    }
    const pruned: Rect[] = []
    for (let i = 0; i < next.length; i++) {
      const a = next[i]
      let contained = false
      for (let j = 0; j < next.length; j++) {
        if (i === j) continue
        const b = next[j]
        if (a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h) {
          contained = true
          break
        }
      }
      if (!contained) pruned.push(a)
    }
    return pruned
  }

  for (const item of sorted) {
    if (item.w + ATLAS_PAD * 2 > maxAtlasSize || item.h + ATLAS_PAD * 2 > maxAtlasSize) continue
    const pw = item.w + ATLAS_PAD * 2
    const ph = item.h + ATLAS_PAD * 2
    let bestPage: Page | null = null
    let bestRect: Rect | null = null
    let bestY = Infinity
    let bestX = Infinity
    for (const page of pages) {
      for (const r of page.free) {
        if (pw <= r.w && ph <= r.h) {
          const topY = r.y + ph
          if (topY < bestY || (topY === bestY && r.x < bestX)) {
            bestY = topY
            bestX = r.x
            bestPage = page
            bestRect = r
          }
        }
      }
    }
    if (!bestPage) {
      bestPage = { free: [{ x: 0, y: 0, w: maxAtlasSize, h: maxAtlasSize }], placements: [], maxX: 0, maxY: 0 }
      pages.push(bestPage)
      bestRect = bestPage.free[0]
    }
    const placed: Rect = { x: bestRect!.x, y: bestRect!.y, w: pw, h: ph }
    bestPage.placements.push({ tex: item.tex, x: placed.x + ATLAS_PAD, y: placed.y + ATLAS_PAD, w: item.w, h: item.h })
    if (placed.x + pw > bestPage.maxX) bestPage.maxX = placed.x + pw
    if (placed.y + ph > bestPage.maxY) bestPage.maxY = placed.y + ph
    bestPage.free = splitFree(bestPage.free, placed)
  }

  return pages.map(p => ({
    placements: p.placements,
    width: Math.min(maxAtlasSize, Math.max(16, Math.ceil(p.maxX / 16) * 16)),
    height: Math.min(maxAtlasSize, Math.max(16, Math.ceil(p.maxY / 16) * 16))
  }))
}

function packAtlasTextures(textures: T.CanvasTexture[]) {
  // The same texture can be shared by many meshes; pack each unique
  // texture once, otherwise it is placed (and drawn) repeatedly and the
  // slot cache keeps only the last placement.
  const fresh = [...new Set(textures)].filter(t => !slotCache.has(t))
  if (!fresh.length) return
  const pages = maxRectsPack(
    fresh.map(tex => {
      const img = tex.image as HTMLCanvasElement
      return { tex, w: img.width, h: img.height }
    })
  )
  for (const page of pages) {
    const canvas = document.createElement('canvas')
    canvas.width = page.width
    canvas.height = page.height
    const ctx = canvas.getContext('2d')!
    const atlas = new T.CanvasTexture(canvas)
    atlas.colorSpace = T.SRGBColorSpace
    atlas.anisotropy = 8
    atlas.minFilter = T.LinearMipmapLinearFilter
    atlas.magFilter = T.LinearFilter
    atlas.generateMipmaps = true

    for (const p of page.placements) {
      const img = p.tex.image as HTMLCanvasElement
      ctx.drawImage(img, p.x, p.y, p.w, p.h)
      // Extrude 2px border to prevent atlas bleed
      ctx.drawImage(img, 0, 0, 1, p.h, p.x - 2, p.y, 2, p.h)
      ctx.drawImage(img, p.w - 1, 0, 1, p.h, p.x + p.w, p.y, 2, p.h)
      ctx.drawImage(img, 0, 0, p.w, 1, p.x, p.y - 2, p.w, 2)
      ctx.drawImage(img, 0, p.h - 1, p.w, 1, p.x, p.y + p.h, p.w, 2)

      // Three.js CanvasTexture flipY = true by default: v=0 is bottom of image
      const u0 = p.x / page.width
      const us = p.w / page.width
      const v0 = 1 - (p.y + p.h) / page.height
      const vs = p.h / page.height
      slotCache.set(p.tex, { atlas, u0, v0, us, vs })
    }
    atlas.needsUpdate = true
  }
}

function bakeGeometry(
  mesh: T.Mesh,
  uvSlot?: { u0: number; v0: number; us: number; vs: number },
  emissiveGain?: number,
  useColor?: boolean
) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  g.applyMatrix4(mesh.matrixWorld)

  if (!g.attributes.normal) g.computeVertexNormals()
  const count = g.attributes.position.count

  if (!g.attributes.uv) {
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2))
  } else if (uvSlot) {
    const uvAttr = g.attributes.uv
    const arr = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      arr[i * 2] = uvSlot.u0 + uvAttr.getX(i) * uvSlot.us
      arr[i * 2 + 1] = uvSlot.v0 + uvAttr.getY(i) * uvSlot.vs
    }
    g.setAttribute('uv', new T.BufferAttribute(arr, 2))
  }

  if (emissiveGain !== undefined) {
    const arr = new Float32Array(count)
    arr.fill(emissiveGain)
    g.setAttribute('emissiveGain', new T.BufferAttribute(arr, 1))
  }

  if (useColor && !g.attributes.color) {
    const arr = new Float32Array(count * 3)
    arr.fill(1)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
  }

  // Strip unused attributes so mergeGeometries never mismatches
  const allowed = new Set(['position', 'normal', 'uv'])
  if (emissiveGain !== undefined) allowed.add('emissiveGain')
  if (useColor) allowed.add('color')
  for (const key of Object.keys(g.attributes)) {
    if (!allowed.has(key)) g.deleteAttribute(key)
  }

  return g
}

function hasClampedUVs(g: T.BufferGeometry) {
  const uv = g.attributes.uv
  if (!uv) return false
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    if (u < -0.002 || u > 1.002 || v < -0.002 || v > 1.002) return false
  }
  return true
}

function isAtlasCandidate(mat: T.Material, geo: T.BufferGeometry): mat is T.MeshStandardMaterial {
  if (!(mat instanceof T.MeshStandardMaterial)) return false
  if (!(mat.map instanceof T.CanvasTexture)) return false
  if (mat.transparent || mat.alphaTest || mat.vertexColors || mat.userData.noAtlas || mat.userData.organic) return false
  if (mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.aoMap || mat.alphaMap) return false
  const img = mat.map.image as HTMLCanvasElement
  if (!img || img.width > 1024 || img.height > 1024) return false
  return hasClampedUVs(geo)
}

// Fallback when mergeGeometries returns null (attribute mismatch etc.):
// keep the original meshes, with their original material/geometry, as
// passthrough clones in world space instead of dropping them silently.
function addPassthroughFallback(out: T.Group, meshes: T.Mesh[], context: string) {
  console.warn(
    `[batch] mergeGeometries returned null for ${context} group of ${meshes.length} mesh(es); keeping original meshes unbatched`
  )
  for (const m of meshes) {
    const clone = new T.Mesh(m.geometry, m.material)
    clone.applyMatrix4(m.matrixWorld)
    clone.castShadow = m.castShadow
    clone.receiveShadow = m.receiveShadow
    clone.renderOrder = m.renderOrder
    clone.userData = { ...m.userData }
    out.add(clone)
  }
}

export async function batchScene(root: T.Group) {
  root.updateMatrixWorld(true)
  const out = new T.Group()

  const canvasTexs: T.CanvasTexture[] = []
  const regularMeshes: T.Mesh[] = []
  const atlasMeshes: T.Mesh[] = []
  const passthrough: T.Object3D[] = []

  root.traverseVisible(o => {
    if (o instanceof T.InstancedMesh) {
      const clone = o.clone()
      clone.applyMatrix4(o.matrixWorld)
      clone.userData = { ...o.userData }
      passthrough.push(clone)
      return
    }
    if (!(o instanceof T.Mesh)) return
    const mat = o.material
    if (!(mat instanceof T.MeshStandardMaterial) || Array.isArray(mat) || mat.userData.noBatch || o.userData.noBatch) {
      const clone = new T.Mesh(o.geometry, o.material)
      clone.applyMatrix4(o.matrixWorld)
      clone.castShadow = o.castShadow
      clone.receiveShadow = o.receiveShadow
      clone.renderOrder = o.renderOrder
      clone.userData = { ...o.userData }
      passthrough.push(clone)
      return
    }

    if (isAtlasCandidate(mat, o.geometry)) {
      canvasTexs.push(mat.map as T.CanvasTexture)
      atlasMeshes.push(o)
      return
    }
    regularMeshes.push(o)
  })

  if (canvasTexs.length) {
    packAtlasTextures(canvasTexs)
  }

  // Group atlas meshes by atlas texture + polygonOffset + side + userData finish + shadow + hasEmissive
  const atlasGroups = new Map<
    string,
    {
      mat: T.MeshStandardMaterial
      items: { mesh: T.Mesh; slot: { u0: number; v0: number; us: number; vs: number }; gain: number }[]
      castShadow: boolean
    }
  >()

  for (const m of atlasMeshes) {
    const mat = m.material as T.MeshStandardMaterial
    const slot = slotCache.get(mat.map as T.CanvasTexture)
    if (!slot) {
      regularMeshes.push(m)
      continue
    }
    const hasEm = !!(mat.emissive && mat.emissive.getHex() && mat.emissiveIntensity > 0)
    const isExt = mat.userData.exteriorEmissive || mat.userData.cityFacade || mat.userData.billboardFace ? 1 : 0
    const key = [
      slot.atlas.uuid,
      mat.polygonOffset ? mat.polygonOffsetUnits : 0,
      mat.side,
      mat.userData.finish || '',
      m.castShadow ? 1 : 0,
      hasEm ? 1 : 0,
      isExt,
      mat.userData.screen ? 1 : 0,
      isBelowViaduct(m)
    ].join('|')
    let grp = atlasGroups.get(key)
    if (!grp) {
      const atlasMat = new T.MeshStandardMaterial({
        map: slot.atlas,
        emissiveMap: hasEm ? slot.atlas : null,
        emissive: hasEm ? 0xffffff : 0x000000,
        emissiveIntensity: hasEm ? 1 : 0,
        roughness: mat.roughness,
        metalness: mat.metalness,
        side: mat.side,
        polygonOffset: mat.polygonOffset,
        polygonOffsetFactor: mat.polygonOffsetFactor,
        polygonOffsetUnits: mat.polygonOffsetUnits
      })
      atlasMat.userData = { ...mat.userData, atlasEmissive: hasEm }
      grp = { mat: atlasMat, items: [], castShadow: m.castShadow }
      atlasGroups.set(key, grp)
    }
    const gain = hasEm ? mat.emissiveIntensity : 0
    grp.items.push({ mesh: m, slot, gain })
  }

  for (const grp of atlasGroups.values()) {
    const geos = grp.items.map(it => bakeGeometry(it.mesh, it.slot, it.gain, false))
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (merged) {
      const batch = new T.Mesh(merged, grp.mat)
      batch.castShadow = grp.castShadow
      batch.receiveShadow = true
      out.add(batch)
    } else {
      addPassthroughFallback(
        out,
        grp.items.map(it => it.mesh),
        'atlas'
      )
    }
  }

  await yieldPage()

  // Group regular meshes by material uuid + shadow flag + sub-viaduct height bound
  const regGroups = new Map<string, { mat: T.MeshStandardMaterial; meshes: T.Mesh[]; castShadow: boolean; receiveShadow: boolean; hasVertexColor: boolean }>()
  for (const m of regularMeshes) {
    const mat = m.material as T.MeshStandardMaterial
    const hasCol = !!m.geometry.attributes.color || mat.vertexColors
    const key = [mat.uuid, m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, m.renderOrder, isBelowViaduct(m)].join('|')
    let grp = regGroups.get(key)
    if (!grp) {
      grp = {
        mat,
        meshes: [],
        castShadow: m.castShadow,
        receiveShadow: m.receiveShadow,
        hasVertexColor: hasCol
      }
      regGroups.set(key, grp)
    } else if (hasCol) {
      grp.hasVertexColor = true
    }
    grp.meshes.push(m)
  }

  let step = 0
  for (const grp of regGroups.values()) {
    if (grp.meshes.length === 1 && !grp.hasVertexColor) {
      const m = grp.meshes[0]
      const g = bakeGeometry(m, undefined, undefined, false)
      const single = new T.Mesh(g, grp.mat)
      single.castShadow = grp.castShadow
      single.receiveShadow = grp.receiveShadow
      single.renderOrder = m.renderOrder
      out.add(single)
    } else {
      const geos = grp.meshes.map(m => bakeGeometry(m, undefined, undefined, grp.hasVertexColor))
      const merged = mergeGeometries(geos, false)
      for (const g of geos) g.dispose()
      if (merged) {
        const batch = new T.Mesh(merged, grp.mat)
        batch.castShadow = grp.castShadow
        batch.receiveShadow = grp.receiveShadow
        batch.renderOrder = grp.meshes[0].renderOrder
        out.add(batch)
      } else {
        addPassthroughFallback(out, grp.meshes, 'regular')
      }
    }
    if (++step % 20 === 0) await yieldPage()
  }

  for (const p of passthrough) out.add(p)
  return out
}
