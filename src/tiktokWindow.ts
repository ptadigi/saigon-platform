import * as T from 'three'
import { displayedTimeLight } from './daylight'

// A small night-time Easter egg in the exact window Anh Thanh marked in
// image-3ad2fbfb.png: the lit top-floor, second-from-left bay of the
// terracotta five-bay/six-floor shophouse on the east frontage
// (x=46.4, z=-25.2; that bay is local x=-3.1, hence world z=-28.3).
// One transparent canvas plane sits 4cm proud of the facade bay. It is
// only faded in once the displayed lighting state is properly night, so
// the morning/sunset window remains the ordinary facade texture and the
// 2126 scene (which never receives this mesh) stays untouched.

const W = 512
const H = 440
const LOOP_SECONDS = 8

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth01 = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

type Pt = { x: number; y: number }

function limb(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, width: number) {
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.quadraticCurveTo(b.x, b.y, c.x, c.y)
  ctx.stroke()
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawFrame(ctx: CanvasRenderingContext2D, elapsed: number) {
  ctx.clearRect(0, 0, W, H)

  // Warm room light behind the silhouette. The facade window is already
  // emissive at night; this translucent wash just gives the ring light a
  // local pool to sit in without repainting the whole window flat yellow.
  const room = ctx.createLinearGradient(0, 0, 0, H)
  room.addColorStop(0, 'rgba(255, 205, 128, 0.16)')
  room.addColorStop(0.58, 'rgba(255, 171, 82, 0.08)')
  room.addColorStop(1, 'rgba(74, 34, 12, 0.20)')
  ctx.fillStyle = room
  ctx.fillRect(0, 0, W, H)

  const cycle = elapsed % LOOP_SECONDS
  // Dance for most of the loop, pause to tap/adjust the phone, then a
  // short count-in bounce before the next take.
  const adjusting = smooth01((cycle - 5.55) / 0.35) * (1 - smooth01((cycle - 6.85) / 0.35))
  const dance = 1 - adjusting
  const beat = elapsed * Math.PI * 2 * 2 // 120 BPM, two beats per second
  const sway = Math.sin(beat * 0.5) * 17 * dance
  const bounce = Math.abs(Math.sin(beat * 0.5)) * -9 * dance
  const lean = adjusting * 34

  const hip: Pt = { x: 224 + sway + lean * 0.35, y: 274 + bounce + adjusting * 7 }
  const shoulder: Pt = {
    x: hip.x + Math.sin(beat * 0.5 + 0.7) * 7 * dance + lean,
    y: 176 + bounce * 0.72 + adjusting * 13
  }
  const head: Pt = {
    x: shoulder.x + Math.sin(beat * 0.5 - 0.55) * 5 * dance + adjusting * 10,
    y: 126 + bounce * 0.55 + adjusting * 12
  }

  // Ring light + phone on a tripod, to her left from the platform view.
  const ring: Pt = { x: 402, y: 188 + Math.sin(elapsed * 2.1) * 1.5 }
  const glow = ctx.createRadialGradient(ring.x, ring.y, 8, ring.x, ring.y, 132)
  glow.addColorStop(0, 'rgba(225, 250, 255, 0.34)')
  glow.addColorStop(0.42, 'rgba(178, 235, 255, 0.13)')
  glow.addColorStop(1, 'rgba(178, 235, 255, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(ring.x - 140, ring.y - 140, 280, 300)

  ctx.strokeStyle = 'rgba(24, 14, 10, 0.94)'
  ctx.fillStyle = 'rgba(24, 14, 10, 0.96)'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Tripod first, so the dancer overlaps it naturally.
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(ring.x, ring.y + 34)
  ctx.lineTo(ring.x, 392)
  ctx.moveTo(ring.x, 326)
  ctx.lineTo(ring.x - 48, 424)
  ctx.moveTo(ring.x, 326)
  ctx.lineTo(ring.x + 50, 424)
  ctx.moveTo(ring.x, 326)
  ctx.lineTo(ring.x + 4, 428)
  ctx.stroke()

  // Long hair behind the body, lagging the hip sway.
  const hairSway = Math.sin(beat * 0.5 - 0.9) * 15 * dance - adjusting * 5
  ctx.beginPath()
  ctx.moveTo(head.x - 34, head.y - 30)
  ctx.bezierCurveTo(
    head.x - 58 + hairSway,
    head.y + 42,
    hip.x - 52 + hairSway,
    hip.y - 18,
    hip.x - 34 + hairSway * 0.7,
    hip.y + 34
  )
  ctx.bezierCurveTo(
    hip.x - 8 + hairSway * 0.4,
    hip.y + 12,
    hip.x + 18 + hairSway * 0.4,
    hip.y + 16,
    hip.x + 38 + hairSway * 0.7,
    hip.y + 30
  )
  ctx.bezierCurveTo(
    hip.x + 54 + hairSway,
    hip.y - 28,
    head.x + 58 + hairSway,
    head.y + 36,
    head.x + 34,
    head.y - 30
  )
  ctx.bezierCurveTo(head.x + 18, head.y - 52, head.x - 18, head.y - 52, head.x - 34, head.y - 30)
  ctx.closePath()
  ctx.fill()

  // Legs: alternating side steps, one foot lifting on each beat. During
  // the phone pause both feet plant and she leans toward the tripod.
  const step = Math.sin(beat * 0.5) * dance
  const liftL = Math.max(0, Math.sin(beat * 0.5)) * 24 * dance
  const liftR = Math.max(0, -Math.sin(beat * 0.5)) * 24 * dance
  const footL: Pt = { x: hip.x - 48 - step * 18 + adjusting * 12, y: 421 - liftL }
  const footR: Pt = { x: hip.x + 52 + step * 18 + adjusting * 18, y: 421 - liftR }
  const kneeL: Pt = { x: (hip.x - 24 + footL.x) / 2 - 10 - step * 7, y: 348 - liftL * 0.35 }
  const kneeR: Pt = { x: (hip.x + 24 + footR.x) / 2 + 10 + step * 7, y: 348 - liftR * 0.35 }
  limb(ctx, { x: hip.x - 23, y: hip.y + 18 }, kneeL, footL, 27)
  limb(ctx, { x: hip.x + 23, y: hip.y + 18 }, kneeR, footR, 27)
  // Shoes.
  ctx.lineWidth = 13
  ctx.beginPath()
  ctx.moveTo(footL.x - 15, footL.y)
  ctx.lineTo(footL.x + 17, footL.y - 2)
  ctx.moveTo(footR.x - 17, footR.y - 2)
  ctx.lineTo(footR.x + 15, footR.y)
  ctx.stroke()

  // Torso and a modest knee-length skirt; the silhouette reads from the
  // platform without turning the Easter egg into a pin-up.
  ctx.beginPath()
  ctx.moveTo(shoulder.x - 39, shoulder.y)
  ctx.bezierCurveTo(shoulder.x - 34, shoulder.y + 48, hip.x - 27, hip.y - 34, hip.x - 31, hip.y + 4)
  ctx.lineTo(hip.x - 58, hip.y + 62)
  ctx.quadraticCurveTo(hip.x, hip.y + 78, hip.x + 58, hip.y + 62)
  ctx.lineTo(hip.x + 31, hip.y + 4)
  ctx.bezierCurveTo(hip.x + 27, hip.y - 34, shoulder.x + 34, shoulder.y + 48, shoulder.x + 39, shoulder.y)
  ctx.quadraticCurveTo(shoulder.x, shoulder.y - 17, shoulder.x - 39, shoulder.y)
  ctx.closePath()
  ctx.fill()

  // Arms swap high/low on the beat. In the pause, the right arm reaches
  // to the phone while the left drops to her side.
  const armWave = Math.sin(beat * 0.5) * dance
  const handL: Pt = {
    x: lerp(shoulder.x - 104 - armWave * 13, shoulder.x - 58, adjusting),
    y: lerp(shoulder.y - 58 + armWave * 58, shoulder.y + 104, adjusting)
  }
  const handR: Pt = {
    x: lerp(shoulder.x + 104 - armWave * 13, ring.x - 18, adjusting),
    y: lerp(shoulder.y - 58 - armWave * 58, ring.y + 12, adjusting)
  }
  const elbowL: Pt = {
    x: lerp(shoulder.x - 76, shoulder.x - 52, adjusting),
    y: lerp(shoulder.y + 18 + armWave * 24, shoulder.y + 56, adjusting)
  }
  const elbowR: Pt = {
    x: lerp(shoulder.x + 76, shoulder.x + 82, adjusting),
    y: lerp(shoulder.y + 18 - armWave * 24, shoulder.y + 42, adjusting)
  }
  limb(ctx, { x: shoulder.x - 34, y: shoulder.y + 8 }, elbowL, handL, 23)
  limb(ctx, { x: shoulder.x + 34, y: shoulder.y + 8 }, elbowR, handR, 23)
  ctx.beginPath()
  ctx.arc(handL.x, handL.y, 13, 0, Math.PI * 2)
  ctx.arc(handR.x, handR.y, 13, 0, Math.PI * 2)
  ctx.fill()

  // Head over the hair mass, with a small bun so the profile stays lively
  // even when the arms cross in front.
  ctx.beginPath()
  ctx.arc(head.x, head.y, 31, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(head.x - 24 + hairSway * 0.25, head.y - 31, 15, 0, Math.PI * 2)
  ctx.fill()

  // Ring light itself: bright rim, dark phone in the middle, tiny camera
  // dot. Drawn after the dancer so the phone remains readable when her
  // hand reaches across to adjust it.
  ctx.save()
  ctx.shadowColor = 'rgba(190, 242, 255, 0.95)'
  ctx.shadowBlur = 24
  ctx.strokeStyle = 'rgba(238, 253, 255, 0.98)'
  ctx.lineWidth = 13
  ctx.beginPath()
  ctx.arc(ring.x, ring.y, 57, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = 'rgba(18, 20, 24, 0.97)'
  roundedRect(ctx, ring.x - 17, ring.y - 31, 34, 62, 7)
  ctx.fill()
  ctx.fillStyle = 'rgba(186, 230, 253, 0.9)'
  ctx.beginPath()
  ctx.arc(ring.x, ring.y - 20, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
  roundedRect(ctx, ring.x - 10, ring.y + 13, 20, 5, 2.5)
  ctx.fill()

  // A couple of faint notes drifting from the phone while she dances.
  if (dance > 0.35) {
    ctx.fillStyle = `rgba(255, 244, 214, ${0.34 * dance})`
    ctx.font = 'bold 30px "DejaVu Sans", sans-serif'
    const drift = (elapsed * 18) % 54
    ctx.fillText('♪', ring.x - 92, ring.y - 54 - drift)
    ctx.font = 'bold 23px "DejaVu Sans", sans-serif'
    ctx.fillText('♫', ring.x - 58, ring.y - 18 - ((elapsed * 14 + 27) % 54))
  }

  // Window mullions over the silhouette: the facade atlas bay has a
  // centre vertical and a horizontal bar at 62% of the glass height.
  ctx.fillStyle = 'rgba(43, 29, 20, 0.88)'
  ctx.fillRect(W / 2 - 4, 0, 8, H)
  ctx.fillRect(0, H * 0.62 - 4, W, 8)
  ctx.strokeStyle = 'rgba(43, 29, 20, 0.72)'
  ctx.lineWidth = 7
  ctx.strokeRect(3.5, 3.5, W - 7, H - 7)
}

export function createTikTokWindow(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  drawFrame(ctx, 0)

  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: T.FrontSide
  })
  material.userData = { noAtlas: true, noBatch: true, tiktokWindow: true }

  // Glass size inside the 3.1 x 3.22m facade bay (atlas window inset).
  const mesh = new T.Mesh(new T.PlaneGeometry(2.52, 2.16), material)
  mesh.name = 'TikTok dancer window'
  mesh.position.set(46.34, 6.61, -28.3)
  mesh.rotation.y = -Math.PI / 2 // face west, back toward the platforms
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.renderOrder = 3
  mesh.visible = false
  mesh.userData = { noBatch: true, tiktokWindow: true }
  scene.add(mesh)

  let lastDraw = -Infinity
  return (elapsed: number, eraAge: number) => {
    // starGain is 0 at morning/sunset and 1 at night, interpolated by the
    // timelapse, so she fades in as the sky actually darkens.
    const night = smooth01((displayedTimeLight.starGain - 0.35) / 0.4)
    const opacity = night * (1 - clamp01(eraAge))
    material.opacity = opacity
    mesh.visible = opacity > 0.01
    if (!mesh.visible) return
    if (elapsed - lastDraw < 1 / 30) return
    lastDraw = elapsed
    drawFrame(ctx, elapsed)
    texture.needsUpdate = true
  }
}
