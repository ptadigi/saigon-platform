import * as T from 'three'
import {
  formatMinuteOfDay,
  nextDepartures,
  sceneDayTypeAt,
  type Departure,
  type Direction
} from './schedule'
import type { TrainStatus } from './train'

// Live LED departure boards (PID on ke 2/3 + wide concourse PIDs). Canvas
// textures are redrawn only when the displayed content changes (scene
// minute or train phase), never per frame. Materials keep noAtlas so the
// batcher merges board meshes by material without baking the canvas into
// an atlas; updating the canvas + needsUpdate refreshes every board.

type StatusFn = (dir: Direction) => TrainStatus

interface Board {
  kind: 'pid' | 'concourse'
  dir?: Direction
  flip?: boolean
  canvas: HTMLCanvasElement
  texture: T.CanvasTexture
  lastKey: string
}

const boards: Board[] = []

// Canvas supersampling: the PID face is 2.15m wide, so a 1024px canvas
// is ~2.1mm/texel — at platform viewing distance the yellow LED text
// magnifies past 1:1 and its edges stair-step (19/12 screenshot).
// Drawing the same design coordinates at 2x (ctx transform in
// drawBoard) gives the texture filter real texels to reconstruct
// from; mipmaps + 16x anisotropy keep it stable at grazing angles
// down the platform instead of shimmering. Upload cost is one
// 2048x560 canvas per content change (once a scene minute), trivial.
const BOARD_SS = 2

function makeBoardMaterial(kind: Board['kind'], dir: Direction | undefined, w: number, h: number, glow: number, live: boolean, flip = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w * BOARD_SS
  canvas.height = h * BOARD_SS
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 16
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  const mat = new T.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    emissive: 0xffffff,
    emissiveIntensity: glow,
    roughness: 0.48,
    metalness: 0.05
  })
  mat.userData.screen = true
  mat.userData.noAtlas = true
  const board: Board = { kind, dir, flip, canvas, texture, lastKey: '' }
  drawBoard(board, 17 * 60 + 26, () => ({ phase: 'idle', departureAt: -Infinity, doorOpen: 0 }))
  if (live) boards.push(board)
  return mat
}

export function pidBoardMaterial(dir: Direction, live: boolean) {
  // Glow trimmed 1.45 -> 1.15: at 1.45 the yellow/green LED text sits
  // well above 1.0 HDR against a near-black panel, and that extreme
  // contrast is what TAA variance clipping rejects every jitter step,
  // so letter edges crawled. 1.15 still reads as a lit LED board in
  // daylight (screen gain floor 0.88 in materials.ts) with far less
  // temporal rejection.
  return makeBoardMaterial('pid', dir, 1024, 280, 1.15, live)
}

// Wide concourse PID photographed under the blue Gate sign (owner's
// 09/2026 Google Maps photo; V24-07): one black/orange board per gate
// line showing platform 2 Ben Thanh on the left, the clock in the
// middle and platform 3 Suoi Tien Terminal on the right. The flip
// variant swaps the halves so the back face reads correctly too.
export function concourseBoardMaterial(live: boolean, flip = false) {
  return makeBoardMaterial('concourse', undefined, 1600, 200, 1.15, live, flip)
}

function statusText(dep: Departure, now: number): string {
  if (dep.dayOffset > 0) return `Ngày mai ${formatMinuteOfDay(dep.minuteOfDay)}`
  const mins = Math.max(0, Math.ceil(dep.at - now))
  return mins <= 1 ? `Sắp đến · ${formatMinuteOfDay(dep.minuteOfDay)}` : `${mins} phút (${formatMinuteOfDay(dep.minuteOfDay)})`
}

function pidRows(dir: Direction, now: number, status: StatusFn): { dep: Departure; text: string }[] {
  const st = status(dir)
  if (st.phase !== 'idle') {
    const serving: Departure = {
      dir,
      at: st.departureAt,
      minuteOfDay: ((st.departureAt % 1440) + 1440) % 1440,
      dayOffset: 0,
      minutesUntil: st.departureAt - now
    }
    const text =
      st.phase === 'arriving'
        ? 'Tàu đang vào ga'
        : st.phase === 'dwelling'
          ? 'Đang đón khách'
          : 'Tàu đang rời ga'
    const following = nextDepartures(dir, Math.max(now, st.departureAt + 0.5), 1, sceneDayTypeAt)[0]
    return [
      { dep: serving, text },
      { dep: following, text: statusText(following, now) }
    ]
  }
  return nextDepartures(dir, now, 2, sceneDayTypeAt).map(dep => ({ dep, text: statusText(dep, now) }))
}

function drawPid(ctx: CanvasRenderingContext2D, dir: Direction, now: number, status: StatusFn) {
  // Real platform PID (W-07/W-11): black panel, orange LED text, big
  // platform number at the left, two destination/time rows and the
  // clock at the right — no blue header.
  const rows = pidRows(dir, now, status)
  ctx.fillStyle = '#050505'
  ctx.fillRect(0, 0, 1024, 280)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#e5e7eb'
  ctx.font = 'bold 120px "DejaVu Sans", sans-serif'
  ctx.fillText(dir === 'benThanh' ? '2' : '3', 62, 142)
  rows.forEach((row, i) => {
    const y = i === 0 ? 82 : 198
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fb923c'
    ctx.font = 'bold 62px "DejaVu Sans", sans-serif'
    ctx.fillText(dir === 'benThanh' ? 'Bến Thành' : 'Bến xe Suối Tiên', 140, y)
    ctx.textAlign = 'right'
    ctx.font = 'bold 58px ui-monospace, Consolas, monospace'
    const serving = status(dir).phase !== 'idle' && i === 0
    ctx.fillText(serving ? row.text : formatMinuteOfDay(row.dep.minuteOfDay), 800, y)
  })
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fdba74'
  ctx.font = 'bold 54px ui-monospace, Consolas, monospace'
  ctx.fillText(formatMinuteOfDay(now), 918, 140)
  ledGrille(ctx, 1024, 280)
}

function ledGrille(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // LED dot-matrix grille — kept very subtle. At alpha 0.45 with a
  // 5px pitch the grille period lands at ~2-3 screen pixels from
  // normal viewing distance, which is exactly the moire/crawl band.
  // Alpha 0.13 keeps a hint of LED texture up close while the mip
  // chain averages it away cleanly at distance.
  ctx.fillStyle = 'rgba(2, 6, 14, 0.13)'
  for (let x = 0; x < w; x += 5) ctx.fillRect(x, 0, 1.2, h)
  for (let y = 0; y < h; y += 5) ctx.fillRect(0, y, w, 1.2)
}

function drawConcourse(ctx: CanvasRenderingContext2D, now: number, status: StatusFn, flip: boolean) {
  // 1600x200 design matching the photographed board: "2 Ben Thanh
  // HH:MM / HH:MM | clock | Suoi Tien Terminal HH:MM / HH:MM 3".
  ctx.fillStyle = '#050505'
  ctx.fillRect(0, 0, 1600, 200)
  ctx.textBaseline = 'middle'
  const half = (dir: Direction, x0: number, numAtLeft: boolean) => {
    const rows = pidRows(dir, now, status)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#e5e7eb'
    ctx.font = 'bold 104px "DejaVu Sans", sans-serif'
    ctx.fillText(dir === 'benThanh' ? '2' : '3', numAtLeft ? x0 + 52 : x0 + 668, 102)
    rows.forEach((row, i) => {
      const y = i === 0 ? 56 : 144
      ctx.fillStyle = '#fb923c'
      ctx.font = 'bold 46px "DejaVu Sans", sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(dir === 'benThanh' ? 'Ben Thanh' : 'Suoi Tien Terminal', x0 + (numAtLeft ? 118 : 24), y)
      ctx.textAlign = 'right'
      ctx.font = 'bold 46px ui-monospace, Consolas, monospace'
      const serving = status(dir).phase !== 'idle' && i === 0
      ctx.fillText(serving ? row.text : formatMinuteOfDay(row.dep.minuteOfDay), x0 + (numAtLeft ? 696 : 602), y)
    })
  }
  if (!flip) {
    half('benThanh', 0, true)
    half('suoiTien', 880, false)
  } else {
    half('suoiTien', 0, true)
    half('benThanh', 880, false)
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fdba74'
  ctx.font = 'bold 52px ui-monospace, Consolas, monospace'
  ctx.fillText(formatMinuteOfDay(now), 800, 100)
  ledGrille(ctx, 1600, 200)
}

function boardKey(board: Board, now: number, status: StatusFn): string {
  const minute = Math.floor(now)
  if (board.kind === 'concourse') {
    return `${board.kind}|${minute}|${status('benThanh').phase}|${status('suoiTien').phase}|${status('benThanh').departureAt}|${status('suoiTien').departureAt}`
  }
  const st = status(board.dir!)
  return `pid|${board.dir}|${minute}|${st.phase}|${st.departureAt}`
}

function drawBoard(board: Board, now: number, status: StatusFn) {
  const ctx = board.canvas.getContext('2d')!
  // Design coordinates stay 1024x280 / 1600x200; the canvas backing
  // store is BOARD_SS times larger (see makeBoardMaterial).
  ctx.setTransform(BOARD_SS, 0, 0, BOARD_SS, 0, 0)
  if (board.kind === 'pid') drawPid(ctx, board.dir!, now, status)
  else drawConcourse(ctx, now, status, board.flip ?? false)
  board.texture.needsUpdate = true
  board.lastKey = boardKey(board, now, status)
}

// Called every frame from main; redraws only boards whose content changed.
export function updateBoards(now: number, status: StatusFn): void {
  for (const board of boards) {
    if (boardKey(board, now, status) !== board.lastKey) drawBoard(board, now, status)
  }
}
