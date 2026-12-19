import * as T from 'three'
import {
  formatMinuteOfDay,
  nextDepartures,
  sceneDayTypeAt,
  type Departure,
  type Direction
} from './schedule'
import type { TrainStatus } from './train'

// Live LED departure boards (PID on ke 2/3 + concourse clocks). Canvas
// textures are redrawn only when the displayed content changes (scene
// minute or train phase), never per frame. Materials keep noAtlas so the
// batcher merges board meshes by material without baking the canvas into
// an atlas; updating the canvas + needsUpdate refreshes every board.

type StatusFn = (dir: Direction) => TrainStatus

interface Board {
  kind: 'pid' | 'clock'
  dir?: Direction
  canvas: HTMLCanvasElement
  texture: T.CanvasTexture
  lastKey: string
}

const boards: Board[] = []

function makeBoardMaterial(kind: Board['kind'], dir: Direction | undefined, w: number, h: number, glow: number, live: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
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
  const board: Board = { kind, dir, canvas, texture, lastKey: '' }
  drawBoard(board, 17 * 60 + 26, () => ({ phase: 'idle', departureAt: -Infinity, doorOpen: 0 }))
  if (live) boards.push(board)
  return mat
}

export function pidBoardMaterial(dir: Direction, live: boolean) {
  return makeBoardMaterial('pid', dir, 1024, 280, 1.45, live)
}

export function clockBoardMaterial(live: boolean) {
  return makeBoardMaterial('clock', undefined, 512, 192, 1.55, live)
}

const DEST: Record<Direction, { header: string; row: string }> = {
  benThanh: { header: 'HƯỚNG BẾN THÀNH  ·  TO BEN THANH', row: 'Ga Bến Thành' },
  suoiTien: { header: 'HƯỚNG BẾN XE SUỐI TIÊN  ·  TO SUOI TIEN', row: 'BX Suối Tiên' }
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
  const rows = pidRows(dir, now, status)
  ctx.fillStyle = '#0b1116'
  ctx.fillRect(0, 0, 1024, 280)
  ctx.fillStyle = '#0077c8'
  ctx.fillRect(0, 0, 1024, 58)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 28px "DejaVu Sans", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(DEST[dir].header, 28, 30)
  ctx.textAlign = 'right'
  ctx.font = 'bold 28px ui-monospace, Consolas, monospace'
  ctx.fillText(formatMinuteOfDay(now), 994, 30)

  rows.forEach((row, i) => {
    const y = i === 0 ? 128 : 214
    ctx.textAlign = 'left'
    ctx.fillStyle = i === 0 ? '#fbbf24' : '#cbd5e1'
    ctx.font = `bold ${i === 0 ? 46 : 34}px "DejaVu Sans", sans-serif`
    ctx.fillText(`0${i + 1}  L1  ${DEST[dir].row}`, 32, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = i === 0 ? '#4ade80' : '#94a3b8'
    ctx.font = `bold ${i === 0 ? 44 : 34}px "DejaVu Sans", sans-serif`
    ctx.fillText(row.text, 990, y)
  })

  // LED dot-matrix grille
  ctx.fillStyle = 'rgba(2, 6, 14, 0.45)'
  for (let x = 0; x < 1024; x += 5) ctx.fillRect(x, 60, 1.5, 220)
  for (let y = 60; y < 280; y += 5) ctx.fillRect(0, y, 1024, 1.5)
}

function nextSummary(dir: Direction, now: number, status: StatusFn): string {
  const st = status(dir)
  if (st.phase === 'dwelling') return 'đang đón khách'
  if (st.phase === 'arriving') return 'tàu đang vào ga'
  const dep = nextDepartures(dir, now, 1, sceneDayTypeAt)[0]
  return dep.dayOffset > 0 ? `ngày mai ${formatMinuteOfDay(dep.minuteOfDay)}` : formatMinuteOfDay(dep.minuteOfDay)
}

function drawClock(ctx: CanvasRenderingContext2D, now: number, status: StatusFn) {
  ctx.fillStyle = '#090d12'
  ctx.fillRect(0, 0, 512, 192)
  ctx.fillStyle = '#0077c8'
  ctx.fillRect(0, 0, 512, 42)
  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 20px "DejaVu Sans", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('HURC1  ·  L1-05 GA TÂN CẢNG', 256, 21)

  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 72px ui-monospace, Consolas, monospace'
  ctx.fillText(formatMinuteOfDay(now), 256, 102)

  ctx.fillStyle = '#94a3b8'
  ctx.font = 'bold 19px "DejaVu Sans", sans-serif'
  ctx.fillText(
    `Bến Thành ${nextSummary('benThanh', now, status)}  ·  Suối Tiên ${nextSummary('suoiTien', now, status)}`,
    256,
    164
  )
}

function boardKey(board: Board, now: number, status: StatusFn): string {
  const minute = Math.floor(now)
  if (board.kind === 'clock') {
    return `clock|${minute}|${status('benThanh').phase}|${status('suoiTien').phase}`
  }
  const st = status(board.dir!)
  return `pid|${board.dir}|${minute}|${st.phase}|${st.departureAt}`
}

function drawBoard(board: Board, now: number, status: StatusFn) {
  const ctx = board.canvas.getContext('2d')!
  if (board.kind === 'pid') drawPid(ctx, board.dir!, now, status)
  else drawClock(ctx, now, status)
  board.texture.needsUpdate = true
  board.lastKey = boardKey(board, now, status)
}

// Called every frame from main; redraws only boards whose content changed.
export function updateBoards(now: number, status: StatusFn): void {
  for (const board of boards) {
    if (boardKey(board, now, status) !== board.lastKey) drawBoard(board, now, status)
  }
}
