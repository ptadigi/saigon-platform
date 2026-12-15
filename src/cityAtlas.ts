import * as T from 'three'

const WALL_PALETTE = [
  '#dad4c9', // 0 Vinhomes ivory limestone
  '#e6e1d7', // 1 Modern off-white plaster
  '#d2ab84', // 2 Thao Dien warm stucco
  '#7e93a4', // 3 Sapphire curtain wall spandrel
  '#6e6056', // 4 Warm bronze commercial glass
  '#dbc598', // 5 Dien Bien Phu heritage cream
  '#b4b7b2', // 6 Concrete chung cu slab
  '#565e66'  // 7 Dark loft steel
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

  const tileW = [32, 32, 16, 32, 32, 18, 24, 32][style]
  const tileH = [16, 16, 12, 32, 32, 10, 24, 16][style]

  for (let y = 0; y < 256; y += tileH) {
    ctx.fillStyle = 'rgba(22, 18, 18, 0.24)'
    ctx.fillRect(0, y, 256, 1)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.fillRect(0, y + 1, 256, 1)
    for (let x = 0; x < 256; x += tileW) {
      ctx.fillStyle = 'rgba(20, 16, 16, 0.18)'
      ctx.fillRect(x, y, 1, tileH)
      if (rnd() < 0.45) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.045)'
        ctx.fillRect(x + 1, y + 1, tileW - 1, tileH - 1)
      }
    }
  }

  // Architectural tie-hole grain on cast concrete slabs
  for (let ty = 24; ty < 256; ty += 64) {
    for (let tx = 16; tx < 256; tx += 64) {
      ctx.fillStyle = 'rgba(20, 18, 16, 0.32)'
      ctx.beginPath()
      ctx.arc(tx, ty, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Tropical rain runoff streaks along top & sill
  const drip = ctx.createLinearGradient(0, 0, 0, 256)
  drip.addColorStop(0, 'rgba(24, 20, 16, 0.38)')
  drip.addColorStop(0.18, 'rgba(24, 20, 16, 0.05)')
  drip.addColorStop(0.8, 'rgba(24, 20, 16, 0)')
  drip.addColorStop(1, 'rgba(32, 22, 14, 0.24)')
  ctx.fillStyle = drip
  ctx.fillRect(0, 0, 256, 256)

  for (let i = 0; i < 32; i++) {
    const sx = rnd() * 256
    const sh = 20 + rnd() ** 2 * 104
    const grad = ctx.createLinearGradient(sx, 0, sx, sh)
    grad.addColorStop(0, 'rgba(36, 30, 22, 0.25)')
    grad.addColorStop(1, 'rgba(36, 30, 22, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(sx, 0, 1 + rnd() * 7, sh)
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
  if (variant === 7) return // solid weathered masonry wall bay

  const isStore = variant === 6
  const isLouver = variant === 5
  const isOffice = style === 3 || style === 4 || style === 7
  const x = isStore ? 10 : isOffice ? 6 : 26
  const y = isStore ? 24 : isOffice ? 26 : 36
  const w = 256 - 2 * x
  const h = isStore ? 206 : isOffice ? 196 : 168
  const frameCol = isOffice ? '#2a333c' : style === 2 || style === 5 ? '#5b4636' : '#8d969c'
  const lit = !isLouver && rnd() < (isStore ? 0.55 : 0.17)

  // Deep window reveal shadow & sill
  c.fillStyle = 'rgba(24, 18, 14, 0.32)'
  c.fillRect(x - 3, y + h + 2, w + 6, 12)
  c.fillStyle = '#47433e'
  c.fillRect(x - 2, y - 2, w + 4, 8)
  c.fillStyle = frameCol
  c.fillRect(x, y, w, h)
  c.fillStyle = '#141a1f'
  c.fillRect(x + 4, y + 4, w - 8, h - 8)

  if (isLouver) {
    c.fillStyle = '#6c7276'
    c.fillRect(x + 6, y + 6, w - 12, h - 12)
    for (let ly = y + 10; ly < y + h - 8; ly += 8) {
      c.fillStyle = '#a4abb0'
      c.fillRect(x + 8, ly, w - 16, 3)
      c.fillStyle = '#2c3236'
      c.fillRect(x + 8, ly + 3, w - 16, 2)
    }
    orm.fillStyle = '#ffb038'
    orm.fillRect(x + 6, y + 6, w - 12, h - 12)
    return
  }

  const panes = isStore ? 3 : isOffice ? 3 : 2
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

    // ORM: smooth metallic glass reflectance (G ~ 30 -> rough 0.12, B ~ 195 -> metal 0.76)
    orm.fillStyle = '#ff1ec4'
    orm.fillRect(px, y + 6, pw, h - 12)

    if (lit) {
      light.fillStyle = isStore ? '#ffb868' : isOffice ? '#ffe5b0' : '#ff9f4d'
      light.fillRect(px, y + 6, pw, h - 12)
      light.fillStyle = '#fff5dc'
      light.fillRect(px + 4, y + 14, pw - 8, 5)
    }

    // Interior curtain / blind detail & sunset sky reflection band
    if (!lit && rnd() < 0.65) {
      const blindDrop = (0.35 + rnd() * 0.55) * (h - 12)
      c.fillStyle = 'rgba(218, 214, 204, 0.28)'
      c.fillRect(px, y + 6, pw, blindDrop)
      for (let by = y + 8; by < y + 6 + blindDrop; by += 5) {
        c.fillStyle = 'rgba(18, 22, 26, 0.22)'
        c.fillRect(px, by, pw, 1)
      }
    }
    // Skyline sunset reflection band near glass bottom
    c.fillStyle = 'rgba(255, 168, 96, 0.14)'
    c.fillRect(px, y + h * 0.52, pw, h * 0.18)

    // Window mullion divider
    if (k > 0) {
      c.fillStyle = frameCol
      c.fillRect(px - 4, y + 4, 4, h - 8)
      orm.fillStyle = '#ff5888'
      orm.fillRect(px - 4, y + 4, 4, h - 8)
    }
  }

  // Horizontal transom bar
  const barY = y + h * (isStore ? 0.24 : isOffice ? 0.3 : 0.62)
  c.fillStyle = frameCol
  c.fillRect(x + 4, barY, w - 8, 5)
  orm.fillStyle = '#ff6870'
  orm.fillRect(x + 4, barY, w - 8, 5)
}

export function createSaigonFacadeAtlas(rnd: () => number) {
  const albedo = makeCanvas(2048, 2048)
  const orm = makeCanvas(2048, 2048)
  const light = makeCanvas(2048, 2048)

  // Default ORM = matte wall (rough ~ 0.85 -> G=217, metal ~ 0.04 -> B=10)
  orm.fillStyle = '#ffd90a'
  orm.fillRect(0, 0, 2048, 2048)
  light.fillStyle = '#000000'
  light.fillRect(0, 0, 2048, 2048)

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      albedo.save()
      orm.save()
      light.save()
      albedo.translate(col * 256, row * 256)
      orm.translate(col * 256, row * 256)
      light.translate(col * 256, row * 256)
      paintTileWall(albedo, rnd, col)
      paintBayWindow(albedo, orm, light, rnd, col, row)
      albedo.restore()
      orm.restore()
      light.restore()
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
    emissiveIntensity: 0.72
  })
  mat.userData = { noAtlas: true, cityFacade: true }

  const wallBox = new T.BoxGeometry(1, 1, 1)

  // Apply atlas sub-tile UVs to a quad plane or box face
  function applyTileUV(geo: T.BufferGeometry, style: number, variant: number) {
    const u0 = style / 8 + 0.002
    const u1 = (style + 1) / 8 - 0.002
    const v0 = 1 - (variant + 1) / 8 + 0.002
    const v1 = 1 - variant / 8 - 0.002
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i)
      const v = uv.getY(i)
      uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0))
    }
    return geo
  }

  const quadPool = new Map<string, T.BufferGeometry>()
  function getBayPlane(style: number, variant: number) {
    const k = `${style}/${variant}`
    let g = quadPool.get(k)
    if (!g) {
      g = applyTileUV(new T.PlaneGeometry(1, 1), style, variant)
      quadPool.set(k, g)
    }
    return g
  }

  const wallPool = new Map<number, T.BufferGeometry>()
  function getSideWallBox(style: number) {
    let g = wallPool.get(style)
    if (!g) {
      g = applyTileUV(wallBox.clone(), style, 7)
      wallPool.set(style, g)
    }
    return g
  }

  function bay(
    parent: T.Group,
    style: number,
    variant: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry = 0
  ) {
    const m = new T.Mesh(getBayPlane(style, variant), mat)
    m.position.set(x, y, z)
    m.rotation.y = ry
    m.scale.set(w, h, 1)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  function solidBox(
    parent: T.Group,
    style: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number
  ) {
    const m = new T.Mesh(getSideWallBox(style), mat)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  return { mat, bay, solidBox }
}

export function createHighRiseMaterials(rnd: () => number) {
  const styles = [
    { wall: '#d6d0c5', glassA: '#29485e', glassB: '#5d86a1', mullion: '#e7e4db', lit: '#ffdca4', cols: 8 },
    { wall: '#4b555f', glassA: '#233b4d', glassB: '#4f7690', mullion: '#b4c2cc', lit: '#ffe5b8', cols: 10 },
    { wall: '#9a8c7e', glassA: '#3d3935', glassB: '#736c63', mullion: '#cdc7bc', lit: '#ffcb85', cols: 7 },
    { wall: '#c6c9c4', glassA: '#254a4f', glassB: '#4a7f84', mullion: '#dcded8', lit: '#fff0c8', cols: 9 }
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
      const mech = r === 7
      for (let k = 0; k < s.cols; k++) {
        const x = k * colW
        if (mech) {
          c.fillStyle = '#2d343b'
          c.fillRect(x + 2, y + 6, colW - 4, rowH - 12)
          continue
        }
        const lit = rnd() < 0.14
        const grad = c.createLinearGradient(0, y + 6, 0, y + rowH - 6)
        grad.addColorStop(0, lit ? '#eab875' : s.glassA)
        grad.addColorStop(1, lit ? '#70512c' : s.glassB)
        c.fillStyle = grad
        c.fillRect(x + 4, y + 7, colW - 8, rowH - 14)

        // Glazed specular reflection in ORM (smooth & metallic)
        orm.fillStyle = '#ff22be'
        orm.fillRect(x + 4, y + 7, colW - 8, rowH - 14)

        if (lit) {
          light.fillStyle = s.lit
          light.fillRect(x + 6, y + 9, colW - 12, rowH - 18)
        }
        // Central vertical mullion
        c.fillStyle = s.mullion
        c.fillRect(x + colW * 0.5 - 1, y + 7, 2, rowH - 14)
      }
      // Slab spandrel shadow
      c.fillStyle = 'rgba(16, 20, 24, 0.34)'
      c.fillRect(0, y, 768, 5)
      c.fillStyle = s.mullion
      c.fillRect(0, y + 5, 768, 2)
    }

    const mat = new T.MeshStandardMaterial({
      map: makeTex(c, true, true),
      roughnessMap: makeTex(orm, false, true),
      metalnessMap: makeTex(orm, false, true),
      roughness: 1,
      metalness: 1,
      emissive: 0xffffff,
      emissiveMap: makeTex(light, true, true),
      emissiveIntensity: 0.65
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

      // Subtle sunset horizon reflection sheen across curtain panes
      lm.fillStyle = `rgba(255, 208, 152, ${(0.09 + rnd() * 0.08).toFixed(3)})`
      lm.fillRect(x + 1.5, y + rh * 0.34, rw - 3, rh * 0.28)

      // Brushed metallic Low-E glass ORM (roughness ~0.14, metalness ~0.86)
      lmOrm.fillStyle = '#ff24dc'
      lmOrm.fillRect(x + 1.5, y + 3.5, rw - 3, rh - 5.5)

      // Delicate twilight interior glints on ~6% of individual narrow panes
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

      // Fine brushed-silver intermediate mullions
      lm.fillStyle = '#b8cddb'
      lm.fillRect(x - 0.8, y, 1.6, rh)
      lmOrm.fillStyle = '#ff8268'
      lmOrm.fillRect(x - 0.8, y, 1.6, rh)
    }

    // Dark slate floor spandrel + bright silver horizontal transom sill line
    lm.fillStyle = '#203546'
    lm.fillRect(0, y, 1024, 5)
    lm.fillStyle = '#b8cddb'
    lm.fillRect(0, y + 5, 1024, 1.5)
    lmOrm.fillStyle = '#ff8268'
    lmOrm.fillRect(0, y, 1024, 6.5)
  }

  // Dark-anodized structural bundle reveal seams at every 6-panel tube boundary (u = 0, 0.25, 0.5, 0.75, 1.0)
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

export function createSaigonBillboards() {
  const mats = BILLBOARD_COPY.map(([title, sub, badge, bg, fg]) => {
    const c = makeCanvas(512, 160)
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 160)

    // Badge card
    c.fillStyle = fg
    c.fillRect(366, 20, 126, 72)
    c.fillStyle = bg
    c.font = 'bold 24px "DejaVu Sans", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(badge, 429, 56, 114)

    // Title & sub
    c.fillStyle = fg
    c.textAlign = 'left'
    c.font = 'bold 34px "DejaVu Sans", sans-serif'
    c.fillText(title, 22, 58, 328)
    c.font = '20px "DejaVu Sans", sans-serif'
    c.fillText(sub, 22, 118, 464)

    // Corrugated panel joints + top luminaire shade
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

  return { mats, highwaySignMat }
}
