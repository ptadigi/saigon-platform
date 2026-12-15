import * as T from 'three'
import { paint, signFaceDepth } from './parts'

const WALL_PALETTE = [
  '#dad4c9', // 0 Vinhomes ivory limestone
  '#e6e1d7', // 1 Modern off-white plaster
  '#d4a96a', // 2 Thao Dien warm yellow ochre stucco
  '#6f8699', // 3 Sapphire commercial spandrel
  '#8c5848', // 4 Terracotta Saigon brick plaster
  '#d8ceb8', // 5 Dien Bien Phu heritage cream
  '#aeb2ad', // 6 Concrete chung cu precast slab
  '#525a63'  // 7 Dark loft brushed steel
]

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}

function makeTex(ctx: CanvasRenderingContext2D, srgb = true, repeat = false) {
  const t = new T.CanvasTexture(ctx.canvas)
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  t.wrapS = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  t.anisotropy = 8
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function paintTileWall(ctx: CanvasRenderingContext2D, rnd: () => number, style: number) {
  const base = WALL_PALETTE[style]
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 256, 256)

  const tileW = [32, 32, 16, 32, 12, 18, 32, 24][style]
  const tileH = [16, 24, 10, 32, 8, 12, 32, 16][style]

  for (let y = 0; y < 256; y += tileH) {
    ctx.fillStyle = 'rgba(22, 18, 18, 0.24)'
    ctx.fillRect(0, y, 256, 1)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.fillRect(0, y + 1, 256, 1)
    const stag = style === 4 && (y / tileH) % 2 ? -tileW * 0.5 : 0
    for (let x = stag; x < 256; x += tileW) {
      ctx.fillStyle = 'rgba(20, 16, 16, 0.18)'
      ctx.fillRect(x, y, 1, tileH)
      if (rnd() < 0.45) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.048)' : 'rgba(255,255,255,0.045)'
        ctx.fillRect(x + 1, y + 1, tileW - 1, tileH - 1)
      }
    }
  }

  // Architectural formwork tie-hole recesses on cast concrete/stucco panels
  for (let ty = 24; ty < 256; ty += 64) {
    for (let tx = 16; tx < 256; tx += 64) {
      ctx.fillStyle = 'rgba(20, 18, 16, 0.32)'
      ctx.beginPath()
      ctx.arc(tx, ty, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Tropical rain runoff streaks along slab eaves & sills
  const drip = ctx.createLinearGradient(0, 0, 0, 256)
  drip.addColorStop(0, 'rgba(24, 20, 16, 0.4)')
  drip.addColorStop(0.18, 'rgba(24, 20, 16, 0.05)')
  drip.addColorStop(0.8, 'rgba(24, 20, 16, 0)')
  drip.addColorStop(1, 'rgba(32, 22, 14, 0.26)')
  ctx.fillStyle = drip
  ctx.fillRect(0, 0, 256, 256)

  for (let i = 0; i < 36; i++) {
    const sx = rnd() * 256
    const sh = 18 + rnd() ** 2 * 112
    const grad = ctx.createLinearGradient(sx, 0, sx, sh)
    grad.addColorStop(0, 'rgba(36, 30, 22, 0.26)')
    grad.addColorStop(1, 'rgba(36, 30, 22, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(sx, 0, 1 + rnd() * 8, sh)
  }
}

function paintBayWindow(
  c: CanvasRenderingContext2D,
  orm: CanvasRenderingContext2D,
  light: CanvasRenderingContext2D,
  rnd: () => number,
  style: number,
  variant: number
) {
  if (variant === 7) return // Pure 1:1 weathered masonry/concrete blind bay

  const isOffice = style === 3 || style === 6 || style === 7
  const frameCol = isOffice ? '#2a333c' : style === 2 || style === 4 ? '#5a4334' : '#8d969c'

  // Variant 6: Ground-floor corrugated steel roller shutter (Cua cuon sat) + electric meter box
  if (variant === 6) {
    const x = 18
    const y = 30
    const w = 220
    const h = 224
    c.fillStyle = '#25292e'
    c.fillRect(x - 4, y - 4, w + 8, h + 6)
    // Top shutter drum hood housing
    c.fillStyle = '#474f57'
    c.fillRect(x - 2, y - 6, w + 4, 26)
    c.fillStyle = '#a8b0b8'
    c.fillRect(x, y - 3, w, 4)

    // Corrugated horizontal slats
    c.fillStyle = style === 2 || style === 4 ? '#788490' : '#96a0a8'
    c.fillRect(x, y + 20, w, h - 22)
    for (let ry = y + 24; ry < y + h - 4; ry += 9) {
      c.fillStyle = 'rgba(255,255,255,0.22)'
      c.fillRect(x + 2, ry, w - 4, 3)
      c.fillStyle = 'rgba(14,18,22,0.42)'
      c.fillRect(x + 2, ry + 5, w - 4, 2)
    }
    // Central handle bar + padlock clasp
    c.fillStyle = '#cbd5e1'
    c.fillRect(x + w * 0.5 - 24, y + h - 26, 48, 8)
    c.fillStyle = '#1e293b'
    c.fillRect(x + w * 0.5 - 6, y + h - 18, 12, 10)
    // Side column electric meter box & threshold step
    c.fillStyle = '#d1d5db'
    c.fillRect(4, 96, 12, 26)
    c.fillStyle = '#ef4444'
    c.fillRect(7, 102, 6, 8)
    c.fillStyle = '#7b7f82'
    c.fillRect(x - 6, y + h - 4, w + 12, 6)

    orm.fillStyle = '#ff6c96'
    orm.fillRect(x, y + 20, w, h - 22)
    return
  }

  // Variant 5: Active open Saigon glazed storefront (Mat tien cua tiem sang den)
  if (variant === 5) {
    const x = 12
    const y = 26
    const w = 232
    const h = 224
    c.fillStyle = '#1e242a'
    c.fillRect(x - 4, y - 4, w + 8, h + 6)
    c.fillStyle = frameCol
    c.fillRect(x, y, w, h)

    // Warm sunlit shop interior display wall + counter silhouette
    const shopGrad = c.createLinearGradient(0, y + 8, 0, y + h - 8)
    shopGrad.addColorStop(0, '#fff2d2')
    shopGrad.addColorStop(0.28, '#f0b86b')
    shopGrad.addColorStop(0.68, '#8c5d33')
    shopGrad.addColorStop(1, '#312319')
    c.fillStyle = shopGrad
    c.fillRect(x + 6, y + 8, w - 12, h - 14)

    // Interior goods display shelves & backlit tube strips
    for (let sy = y + 54; sy <= y + 146; sy += 30) {
      c.fillStyle = '#4a3525'
      c.fillRect(x + 16, sy, w - 82, 6)
      for (let bx = x + 22; bx < x + w - 76; bx += 16) {
        c.fillStyle = rnd() < 0.5 ? '#dc2626' : '#f59e0b'
        c.fillRect(bx, sy - 14, 10, 14)
      }
    }
    // Shop interior counter desk & glass entrance door leaf
    c.fillStyle = '#5c4033'
    c.fillRect(x + 14, y + 166, w - 92, 46)
    c.fillStyle = frameCol
    c.fillRect(x + w - 66, y + 8, 5, h - 14)
    c.fillRect(x + w - 36, y + 8, 3, h - 14)
    c.fillStyle = '#e2e8f0'
    c.fillRect(x + w - 42, y + h * 0.52, 4, 24)
    c.fillRect(x + w - 31, y + h * 0.52, 4, 24)

    // Glass specular reflection diagonal + tiled granite threshold
    c.fillStyle = 'rgba(255, 224, 178, 0.22)'
    c.fillRect(x + 8, y + h * 0.45, w - 16, h * 0.24)
    c.fillStyle = '#cbd5e1'
    c.fillRect(x - 6, y + h - 6, w + 12, 8)

    orm.fillStyle = '#ff1ec6'
    orm.fillRect(x + 6, y + 8, w - 12, h - 14)
    light.fillStyle = '#ffbe73'
    light.fillRect(x + 8, y + 10, w - 16, h - 18)
    light.fillStyle = '#fff9e6'
    light.fillRect(x + 20, y + 16, w - 96, 8)
    light.fillRect(x + 20, y + 34, w - 96, 6)
    return
  }

  // Variant 4: Saigon breeze-block / concrete louver screen & stairwell casement (Gach bong gio / lam chan nang)
  if (variant === 4) {
    const x = 36
    const y = 34
    const w = 184
    const h = 176
    c.fillStyle = '#181e22'
    c.fillRect(x - 3, y - 3, w + 6, h + 6)
    c.fillStyle = WALL_PALETTE[style]
    c.fillRect(x, y, w, h)
    c.fillStyle = '#20262a'
    for (let gy = y + 6; gy < y + h - 16; gy += 28) {
      for (let gx = x + 6; gx < x + w - 16; gx += 28) {
        c.fillRect(gx + 2, gy + 2, 18, 18)
        c.fillStyle = '#d4cfc4'
        c.fillRect(gx + 8, gy + 2, 5, 18)
        c.fillRect(gx + 2, gy + 8, 18, 5)
        c.fillStyle = '#20262a'
      }
    }
    if (rnd() < 0.22) {
      light.fillStyle = '#ffae52'
      light.fillRect(x + 8, y + 8, w - 16, h - 16)
    }
    orm.fillStyle = '#ffb838'
    orm.fillRect(x, y, w, h)
    return
  }

  // Variants 0..3: Residential & commercial multi-pane windows with shutters/blinds, sills & drips
  const x = isOffice ? 8 : 24
  const y = isOffice ? 26 : 34
  const w = 256 - 2 * x
  const h = isOffice ? 196 : 172
  const lit = rnd() < 0.2

  // Deep reveal shadow, lintel ledge & sill runoff stains
  c.fillStyle = 'rgba(24, 18, 14, 0.36)'
  c.fillRect(x - 3, y + h + 2, w + 6, 12)
  c.fillStyle = '#47433e'
  c.fillRect(x - 2, y - 2, w + 4, 8)
  c.fillStyle = frameCol
  c.fillRect(x, y, w, h)
  c.fillStyle = '#141a1f'
  c.fillRect(x + 4, y + 4, w - 8, h - 8)
  c.fillStyle = '#cecfc7'
  c.fillRect(x - 2, y + h - 1, w + 4, 3)

  for (const cornerX of [x, x + w - 5]) {
    const drip = c.createLinearGradient(0, y + h + 3, 0, 256)
    drip.addColorStop(0, 'rgba(38, 28, 18, 0.45)')
    drip.addColorStop(1, 'rgba(38, 28, 18, 0)')
    c.fillStyle = drip
    c.fillRect(cornerX, y + h + 3, 5, 256 - y - h)
  }

  const panes = isOffice ? 3 : 2
  const span = (w - 8) / panes
  const glassGrad = c.createLinearGradient(0, y + 6, 0, y + h - 6)
  if (lit) {
    glassGrad.addColorStop(0, '#ffd9a0')
    glassGrad.addColorStop(0.45, '#e8a864')
    glassGrad.addColorStop(1, '#58412b')
  } else {
    glassGrad.addColorStop(0, style === 3 ? '#2c4c63' : style === 4 ? '#4b453e' : '#2d4554')
    glassGrad.addColorStop(0.52, style === 3 ? '#5e88a3' : style === 4 ? '#7c756c' : '#567485')
    glassGrad.addColorStop(1, '#18242b')
  }

  for (let k = 0; k < panes; k++) {
    const px = x + 6 + k * span
    const pw = span - 5
    c.fillStyle = glassGrad
    c.fillRect(px, y + 6, pw, h - 12)

    orm.fillStyle = '#ff20c4'
    orm.fillRect(px, y + 6, pw, h - 12)

    if (lit) {
      light.fillStyle = isOffice ? '#ffe5b0' : '#ff9f4d'
      light.fillRect(px, y + 6, pw, h - 12)
      light.fillStyle = '#fff5dc'
      light.fillRect(px + 4, y + 14, pw - 8, 5)
    } else if (rnd() < 0.65) {
      const blindDrop = (0.32 + rnd() * 0.56) * (h - 12)
      c.fillStyle = 'rgba(218, 214, 204, 0.28)'
      c.fillRect(px, y + 6, pw, blindDrop)
      for (let by = y + 8; by < y + 6 + blindDrop; by += 5) {
        c.fillStyle = 'rgba(18, 22, 26, 0.22)'
        c.fillRect(px, by, pw, 1)
      }
    }

    // Irregular opposite-skyline silhouette reflection in lower glass
    for (let sx = 0; sx < pw; sx += 14) {
      const rise = (0.14 + rnd() * 0.26) * (h - 12)
      c.fillStyle = 'rgba(22, 33, 38, 0.28)'
      c.fillRect(px + sx, y + h - 6 - rise, Math.min(14, pw - sx), rise)
    }
    c.fillStyle = 'rgba(255, 174, 102, 0.16)'
    c.fillRect(px, y + h * 0.5, pw, h * 0.16)

    if (k > 0) {
      c.fillStyle = frameCol
      c.fillRect(px - 4, y + 4, 4, h - 8)
      orm.fillStyle = '#ff5888'
      orm.fillRect(px - 4, y + 4, 4, h - 8)
    }
  }

  const barY = y + h * (isOffice ? 0.3 : 0.62)
  c.fillStyle = frameCol
  c.fillRect(x + 4, barY, w - 8, 5)
  orm.fillStyle = '#ff6870'
  orm.fillRect(x + 4, barY, w - 8, 5)
}

function makeDecalHelper(mat: T.MeshStandardMaterial, cols: number, rows: number) {
  const pool = new Map<number, T.BufferGeometry>()
  function getGeo(index: number) {
    const idx = ((index % (cols * rows)) + cols * rows) % (cols * rows)
    let g = pool.get(idx)
    if (!g) {
      g = new T.PlaneGeometry(1, 1)
      const col = idx % cols
      const row = Math.floor(idx / cols)
      const u0 = (col + 0.005) / cols
      const u1 = (col + 0.995) / cols
      const v0 = 1 - (row + 0.995) / rows
      const v1 = 1 - (row + 0.005) / rows
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
      }
      pool.set(idx, g)
    }
    return g
  }

  return (
    parent: T.Object3D,
    index: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry = 0
  ) => {
    const m = new T.Mesh(getGeo(index), mat)
    m.position.set(x, y, z)
    m.rotation.y = ry
    m.scale.set(w, h, 1)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
}

export function createSaigonFacadeAtlas(rnd: () => number) {
  const albedo = makeCanvas(2048, 2048)
  const orm = makeCanvas(1024, 1024)
  const light = makeCanvas(1024, 1024)

  orm.fillStyle = '#ffd90a'
  orm.fillRect(0, 0, 1024, 1024)
  light.fillStyle = '#000000'
  light.fillRect(0, 0, 1024, 1024)
  orm.scale(0.5, 0.5)
  light.scale(0.5, 0.5)

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      for (const ctx of [albedo, orm, light]) {
        ctx.save()
        ctx.translate(col * 256, row * 256)
        ctx.beginPath()
        ctx.rect(0, 0, 256, 256)
        ctx.clip()
      }
      paintTileWall(albedo, rnd, col)
      paintBayWindow(albedo, orm, light, rnd, col, row)
      for (const ctx of [albedo, orm, light]) ctx.restore()
    }
  }

  const map = makeTex(albedo, true)
  const packed = makeTex(orm, false)
  const emissiveMap = makeTex(light, true)

  const mat = new T.MeshStandardMaterial({
    map,
    roughnessMap: packed,
    metalnessMap: packed,
    roughness: 1,
    metalness: 1,
    emissive: 0xffffff,
    emissiveMap,
    emissiveIntensity: 0.78
  })
  mat.userData = { noAtlas: true, cityFacade: true }

  const drawBay = makeDecalHelper(mat, 8, 8)
  const bay = (
    parent: T.Group,
    style: number,
    variant: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry = 0
  ) => drawBay(parent, variant * 8 + style, x, y, z, w, h, ry)

  const wallPaints = WALL_PALETTE.map(hex => paint(hex, 0.85, 0.04))

  return { mat, bay, wallPaints }
}

export function createHighRiseMaterials(rnd: () => number) {
  const styles = [
    { wall: '#dad3c7', glassA: '#24455b', glassB: '#5a849f', mullion: '#e9e6dc', lit: '#ffdca4', cols: 8 },
    { wall: '#384654', glassA: '#1d3a4f', glassB: '#4c7592', mullion: '#9eb4c4', lit: '#ffe5b8', cols: 10 },
    { wall: '#9e8d7b', glassA: '#3d3731', glassB: '#736a5f', mullion: '#d6cfc4', lit: '#ffcb85', cols: 7 },
    { wall: '#bcc6c2', glassA: '#1f494f', glassB: '#477c82', mullion: '#dce4e0', lit: '#fff0c8', cols: 9 },
    { wall: '#cfc9be', glassA: '#2f3d46', glassB: '#627987', mullion: '#edeae2', lit: '#ffd89e', cols: 8 },
    { wall: '#2e353d', glassA: '#1c2a36', glassB: '#496375', mullion: '#8e9aa6', lit: '#e0f2fe', cols: 11 }
  ]

  const towerMats = styles.map(s => {
    const c = makeCanvas(768, 1024)
    const orm = makeCanvas(768, 1024)
    const light = makeCanvas(768, 1024)
    orm.fillStyle = '#ffcf12'
    orm.fillRect(0, 0, 768, 1024)
    light.fillStyle = '#000000'
    light.fillRect(0, 0, 768, 1024)

    c.fillStyle = s.wall
    c.fillRect(0, 0, 768, 1024)
    const rows = 16
    const rowH = 1024 / rows
    const colW = 768 / s.cols

    for (let r = 0; r < rows; r++) {
      const y = r * rowH
      const mech = r === 7 || r === 15
      for (let k = 0; k < s.cols; k++) {
        const x = k * colW
        if (mech) {
          c.fillStyle = '#252c33'
          c.fillRect(x + 2, y + 6, colW - 4, rowH - 12)
          for (let ly = y + 10; ly < y + rowH - 8; ly += 6) {
            c.fillStyle = '#475569'
            c.fillRect(x + 4, ly, colW - 8, 2)
          }
          continue
        }
        const lit = rnd() < 0.16
        const grad = c.createLinearGradient(0, y + 6, 0, y + rowH - 6)
        grad.addColorStop(0, lit ? '#eab875' : s.glassA)
        grad.addColorStop(1, lit ? '#70512c' : s.glassB)
        c.fillStyle = grad
        c.fillRect(x + 4, y + 7, colW - 8, rowH - 14)

        orm.fillStyle = '#ff22be'
        orm.fillRect(x + 4, y + 7, colW - 8, rowH - 14)

        if (lit) {
          light.fillStyle = s.lit
          light.fillRect(x + 6, y + 9, colW - 12, rowH - 18)
        }
        // Double vertical sub-mullions
        c.fillStyle = s.mullion
        c.fillRect(x + colW * 0.5 - 1, y + 7, 2, rowH - 14)
        c.fillRect(x + colW * 0.25 - 0.5, y + 7, 1, rowH - 14)
        c.fillRect(x + colW * 0.75 - 0.5, y + 7, 1, rowH - 14)
      }
      c.fillStyle = 'rgba(16, 20, 24, 0.36)'
      c.fillRect(0, y, 768, 6)
      c.fillStyle = s.mullion
      c.fillRect(0, y + 6, 768, 2)
    }

    const mat = new T.MeshStandardMaterial({
      map: makeTex(c, true, true),
      roughnessMap: makeTex(orm, false, true),
      metalnessMap: makeTex(orm, false, true),
      roughness: 1,
      metalness: 1,
      emissive: 0xffffff,
      emissiveMap: makeTex(light, true, true),
      emissiveIntensity: 0.68
    })
    mat.userData = { noAtlas: true, cityFacade: true }
    return mat
  })

  // Dedicated Landmark 81 Low-E silver-sapphire curtain wall atlas (4 tube-face variants x 6 panels, 32 floors)
  const lm = makeCanvas(1024, 1024)
  const lmOrm = makeCanvas(1024, 1024)
  const lmLight = makeCanvas(1024, 1024)
  lm.fillStyle = '#25445c'
  lm.fillRect(0, 0, 1024, 1024)
  lmOrm.fillStyle = '#ff24dc'
  lmOrm.fillRect(0, 0, 1024, 1024)
  lmLight.fillStyle = '#000000'
  lmLight.fillRect(0, 0, 1024, 1024)

  const lmRows = 32
  const lmCols = 24
  const rw = 1024 / lmCols
  const rh = 1024 / lmRows
  for (let r = 0; r < lmRows; r++) {
    const y = r * rh
    const mech = r === 10 || r === 26
    for (let k = 0; k < lmCols; k++) {
      const x = k * rw
      if (mech) {
        lm.fillStyle = '#15202b'
        lm.fillRect(x + 1, y + 3, rw - 2, rh - 6)
        lm.fillStyle = '#273847'
        for (let ly = 5; ly < rh - 5; ly += 4) {
          lm.fillRect(x + 2, y + ly, rw - 4, 1.5)
        }
        lmOrm.fillStyle = '#ff9268'
        lmOrm.fillRect(x, y, rw, rh)
        continue
      }

      const tint = (rnd() - 0.5) * 0.16
      const g = lm.createLinearGradient(0, y + 3, 0, y + rh - 2)
      g.addColorStop(0, tint > 0 ? '#396485' : '#315774')
      g.addColorStop(0.58, tint > 0 ? '#6e9ebb' : '#6593b0')
      g.addColorStop(1, '#8eb8d1')
      lm.fillStyle = g
      lm.fillRect(x + 1.5, y + 3.5, rw - 3, rh - 5.5)

      lm.fillStyle = `rgba(255, 208, 152, ${(0.09 + rnd() * 0.08).toFixed(3)})`
      lm.fillRect(x + 1.5, y + rh * 0.34, rw - 3, rh * 0.28)

      lmOrm.fillStyle = '#ff24dc'
      lmOrm.fillRect(x + 1.5, y + 3.5, rw - 3, rh - 5.5)

      if (rnd() < 0.06) {
        const col = rnd() < 0.55 ? '#d6f0ff' : '#ffe4b5'
        lm.fillStyle = col
        lm.globalAlpha = 0.26
        lm.fillRect(x + 2.5, y + 5, rw - 5, rh - 8)
        lm.globalAlpha = 1
        lmLight.fillStyle = col
        lmLight.fillRect(x + 2.5, y + 5, rw - 5, rh - 8)
        lmLight.fillStyle = '#000000'
        for (let by = 7; by < rh - 5; by += 5) {
          lmLight.fillRect(x + 2, y + by, rw - 4, 2)
        }
      }

      lm.fillStyle = '#b8cddb'
      lm.fillRect(x - 0.8, y, 1.6, rh)
      lmOrm.fillStyle = '#ff8268'
      lmOrm.fillRect(x - 0.8, y, 1.6, rh)
    }

    lm.fillStyle = '#203546'
    lm.fillRect(0, y, 1024, 5)
    lm.fillStyle = '#b8cddb'
    lm.fillRect(0, y + 5, 1024, 1.5)
    lmOrm.fillStyle = '#ff8268'
    lmOrm.fillRect(0, y, 1024, 6.5)
  }

  for (let v = 0; v < 4; v++) {
    const bx0 = v * 256
    const bx1 = bx0 + 256
    lm.fillStyle = '#172533'
    lm.fillRect(bx0, 0, 3, 1024)
    lm.fillRect(bx1 - 3, 0, 3, 1024)
    lm.fillStyle = '#c7d9e6'
    lm.fillRect(bx0 + 3, 0, 1.5, 1024)
    lm.fillRect(bx1 - 4.5, 0, 1.5, 1024)
    lmOrm.fillStyle = '#ff8268'
    lmOrm.fillRect(bx0, 0, 5, 1024)
    lmOrm.fillRect(bx1 - 5, 0, 5, 1024)
  }

  const landmarkMat = new T.MeshStandardMaterial({
    map: makeTex(lm, true, true),
    roughnessMap: makeTex(lmOrm, false, true),
    metalnessMap: makeTex(lmOrm, false, true),
    roughness: 1,
    metalness: 1,
    emissive: 0xffffff,
    emissiveMap: makeTex(lmLight, true, true),
    emissiveIntensity: 0.36
  })
  landmarkMat.userData = { noAtlas: true, cityFacade: true }

  return { towerMats, landmarkMat }
}

const BILLBOARD_COPY = [
  ['TRUNG NGUYÊN', 'CÀ PHÊ NĂNG LƯỢNG · SÀI GÒN', 'L1-05', '#1d1410', '#f4c44e'],
  ['VINHOMES CENTRAL PARK', 'ĐÔ THỊ VEN SÔNG SÀI GÒN', 'BÌNH THẠNH', '#0e3c68', '#f8fafc'],
  ['LONG CHÂU', 'NHÀ THUỐC CHÍNH HÃNG 24/7', 'AN TÂM', '#0b4f8c', '#ffffff'],
  ['METRO TP.HCM', 'TUYẾN BẾN THÀNH – SUỐI TIÊN', 'L1', '#0077c8', '#ffffff'],
  ['PHỞ XƯA SÀI GÒN', 'HƯƠNG VỊ TRUYỀN THỐNG VIỆT', '1965', '#7f1d1d', '#fef3c7'],
  ['VIETCOMBANK', 'CHUNG NIỀM TIN · VỮNG TƯƠNG LAI', 'Q.1', '#065f46', '#ecfdf5'],
  ['THẢO ĐIỀN PLAZA', 'ẨM THỰC · MUA SẮM · NGHỈ DƯỠNG', 'GA L1-06', '#27272a', '#fde047'],
  ['ĐIỆN BIÊN PHỦ', 'CỬA NGÕ KẾT NỐI ĐÔNG SÀI GÒN', 'TP. THỦ ĐỨC', '#1e3a8a', '#f8fafc']
]

const BLADE_SIGNS: [string[], string, string, string][] = [
  [['KHÁCH', 'SẠN'], '24H', '#0f4c81', '#fef9c3'],
  [['NHÀ', 'THUỐC'], '+', '#0b4f8c', '#ffffff'],
  [['CÀ PHÊ', 'PHIN'], '☕', '#422006', '#fde68a'],
  [['PHỞ', 'BÒ'], '1965', '#881337', '#fff1f2'],
  [['NHA', 'KHOA'], '+', '#0369a1', '#f8fafc'],
  [['VCB', 'BANK'], 'ATM', '#065f46', '#ecfdf5'],
  [['TRÀ', 'SỮA'], 'L1', '#b45309', '#fffbeb'],
  [['CƠM', 'TẤM'], 'SÀI GÒN', '#9a3412', '#fef3c7'],
  [['BÁNH', 'MÌ'], 'NÓNG', '#78350f', '#fde047'],
  [['SIÊU', 'THỊ'], '24/7', '#1e3a8a', '#e0f2fe'],
  [['SPA', 'CLINIC'], '★', '#581c87', '#fae8ff'],
  [['VĂN', 'PHÒNG'], 'Q.BT', '#1e293b', '#f1f5f9']
]

const STORE_SIGNS: [string, string, string, string][] = [
  ['NHÀ THUỐC LONG CHÂU', 'Tư vấn dược sĩ 24/7 · 482 Điện Biên Phủ', '#0b4f8c', '#ffffff'],
  ['TRUNG NGUYÊN LEGEND', 'Cà phê Năng lượng · Không gian Sáng tạo', '#1d1410', '#f4c44e'],
  ['PHỞ XƯA BÌNH THẠNH', 'Gia truyền Hà Nội – Sài Gòn · Mở cửa 06:00', '#7f1d1d', '#fef3c7'],
  ['VIETCOMBANK TÂN CẢNG', 'Phòng Giao dịch · ATM & Digibank 24/7', '#065f46', '#ecfdf5'],
  ['SIÊU THỊ MINI 24H', 'Thực phẩm tươi sạch · Tiện lợi Ga Tân Cảng', '#0369a1', '#ffffff'],
  ['NHA KHOA QUỐC TẾ', 'Thẩm mỹ · Cấy ghép Implant · Tư vấn miễn phí', '#1e3a8a', '#f8fafc'],
  ['CƠM TẤM SÀI GÒN', 'Sườn bì chả nướng than · Phục vụ cả ngày', '#9a3412', '#fef3c7'],
  ['KHÁCH SẠN RIVERSIDE', 'Phòng nghỉ view Landmark 81 · Cách ga 1 phút', '#1f2937', '#fde68a'],
  ['BÁNH MÌ & CÀ PHÊ SỮA ĐÁ', 'Mang đi nhanh chóng cho hành khách Metro', '#451a03', '#fde047'],
  ['ĐIỆN MÁY DI ĐỘNG', 'Phụ kiện · Sửa chữa · Thanh toán VietQR', '#0f172a', '#38bdf8'],
  ['TRÀ SỮA ĐÀI LOAN', 'Trà Oolong · Topping Trân châu Hoàng kim', '#9f1239', '#fff1f2'],
  ['VĂN PHÒNG TÂN CẢNG', 'Dịch vụ Logistics & Bất động sản Bình Thạnh', '#1e293b', '#e2e8f0']
]

export function createSaigonBillboards() {
  const mats = BILLBOARD_COPY.map(([title, sub, badge, bg, fg]) => {
    const c = makeCanvas(512, 160)
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 160)

    c.fillStyle = fg
    c.fillRect(366, 20, 126, 72)
    c.fillStyle = bg
    c.font = 'bold 24px "DejaVu Sans", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(badge, 429, 56, 114)

    c.fillStyle = fg
    c.textAlign = 'left'
    c.font = 'bold 34px "DejaVu Sans", sans-serif'
    c.fillText(title, 22, 58, 328)
    c.font = '20px "DejaVu Sans", sans-serif'
    c.fillText(sub, 22, 118, 464)

    for (let x = 128; x < 512; x += 128) {
      c.fillStyle = 'rgba(0,0,0,0.22)'
      c.fillRect(x, 0, 2, 160)
      c.fillStyle = 'rgba(255,255,255,0.16)'
      c.fillRect(x + 2, 0, 1, 160)
    }
    const g = c.createLinearGradient(0, 0, 0, 160)
    g.addColorStop(0, 'rgba(255, 240, 200, 0.14)')
    g.addColorStop(0.65, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.25)')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 160)

    const map = makeTex(c, true, false)
    const m = new T.MeshStandardMaterial({
      ...signFaceDepth,
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: 0.28,
      roughness: 0.56,
      metalness: 0.08
    })
    m.userData = { billboardFace: true }
    return m
  })

  // Dedicated 12-column vertical Saigon blade sign atlas (1536x512 -> 128x512 per panel)
  const blade = makeCanvas(1536, 512)
  BLADE_SIGNS.forEach(([words, badge, bg, fg], idx) => {
    const ox = idx * 128
    blade.save()
    blade.translate(ox, 0)
    blade.fillStyle = bg
    blade.fillRect(0, 0, 128, 512)
    blade.fillStyle = fg
    blade.fillRect(8, 10, 112, 74)
    blade.fillStyle = bg
    blade.font = 'bold 28px "DejaVu Sans", sans-serif'
    blade.textAlign = 'center'
    blade.textBaseline = 'middle'
    blade.fillText(badge, 64, 48, 100)

    blade.strokeStyle = fg
    blade.lineWidth = 3
    blade.strokeRect(8, 96, 112, 404)
    blade.fillStyle = fg
    const wordStep = 340 / Math.max(words.length, 1)
    blade.font = `bold ${words.length <= 2 ? 34 : 28}px "DejaVu Sans", sans-serif`
    words.forEach((w, wi) => {
      blade.fillText(w, 64, 150 + (wi + 0.32) * wordStep, 102)
    })
    blade.fillStyle = fg
    blade.globalAlpha = 0.72
    blade.fillRect(26, 444, 76, 4)
    blade.font = 'bold 18px "DejaVu Sans", sans-serif'
    blade.fillText('L1·05', 64, 474, 96)
    blade.globalAlpha = 1
    blade.restore()
  })
  const bladeTex = makeTex(blade, true, false)
  const bladeMat = new T.MeshStandardMaterial({
    ...signFaceDepth,
    map: bladeTex,
    emissive: 0xffffff,
    emissiveMap: bladeTex,
    emissiveIntensity: 0.42,
    roughness: 0.45,
    metalness: 0.1
  })
  bladeMat.userData = { noAtlas: true, billboardFace: true }
  const projectingSign = makeDecalHelper(bladeMat, 12, 1)

  // Dedicated 2x6 horizontal Vietnamese shopfront sign atlas (2048x1024 -> 1024x170 per panel)
  const store = makeCanvas(2048, 1024)
  STORE_SIGNS.forEach(([name, sub, bg, fg], idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    store.save()
    store.translate(col * 1024, row * 170)
    store.fillStyle = bg
    store.fillRect(0, 0, 1024, 170)
    store.strokeStyle = fg
    store.lineWidth = 4
    store.strokeRect(10, 10, 1004, 150)

    store.fillStyle = fg
    store.textAlign = 'left'
    store.textBaseline = 'middle'
    store.font = 'bold 58px "DejaVu Sans", sans-serif'
    store.fillText(name, 34, 68, 790)
    store.font = 'bold 28px "DejaVu Sans", sans-serif'
    store.globalAlpha = 0.88
    store.fillText(sub, 36, 124, 820)
    store.globalAlpha = 1

    store.fillStyle = fg
    store.fillRect(862, 24, 134, 122)
    store.fillStyle = bg
    store.textAlign = 'center'
    store.font = 'bold 34px "DejaVu Sans", sans-serif'
    store.fillText('L1·05', 929, 68)
    store.font = 'bold 22px "DejaVu Sans", sans-serif'
    store.fillText('OPEN', 929, 114)

    for (let sx = 256; sx < 1024; sx += 256) {
      store.fillStyle = 'rgba(0,0,0,0.22)'
      store.fillRect(sx, 0, 2, 170)
    }
    store.restore()
  })
  const storeTex = makeTex(store, true, false)
  const storeMat = new T.MeshStandardMaterial({
    ...signFaceDepth,
    map: storeTex,
    emissive: 0xffffff,
    emissiveMap: storeTex,
    emissiveIntensity: 0.34,
    roughness: 0.48,
    metalness: 0.08
  })
  storeMat.userData = { noAtlas: true, billboardFace: true }
  const storeSign = makeDecalHelper(storeMat, 2, 6)

  // Highway gantry sign on Vo Nguyen Giap / Dien Bien Phu
  const hg = makeCanvas(512, 140)
  hg.fillStyle = '#046a38'
  hg.fillRect(0, 0, 512, 140)
  hg.strokeStyle = '#ffffff'
  hg.lineWidth = 6
  hg.strokeRect(8, 8, 496, 124)
  hg.fillStyle = '#ffffff'
  hg.font = 'bold 26px "DejaVu Sans", sans-serif'
  hg.textBaseline = 'middle'
  hg.textAlign = 'left'
  hg.fillText('↑  QUẬN 1 · BẾN THÀNH', 28, 46)
  hg.fillText('↗  CẦU SÀI GÒN · TP. THỦ ĐỨC', 28, 96)
  const hgMap = makeTex(hg, true, false)
  const highwaySignMat = new T.MeshStandardMaterial({
    map: hgMap,
    emissive: 0xffffff,
    emissiveMap: hgMap,
    emissiveIntensity: 0.18,
    roughness: 0.48,
    metalness: 0.08
  })

  return { mats, highwaySignMat, projectingSign, storeSign }
}
