import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'

const cube = new T.BoxGeometry(1, 1, 1)
const sphere = new T.SphereGeometry(1, 12, 8)
const shapes = new Map<string, T.BufferGeometry>()
const finishes = new Map<string, T.MeshStandardMaterial>()
const axis = new T.Vector3(0, 1, 0)
const v = new T.Vector3()

export const signFaceDepth = { polygonOffset: true, polygonOffsetUnits: -4 }

export function box(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const m = new T.Mesh(cube, mat)
  m.position.set(x, y, z)
  m.scale.set(width, height, depth)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}

export function slab(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  radius: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const key = [w.toFixed(3), h.toFixed(3), d.toFixed(3), radius.toFixed(3)].join('/')
  if (!shapes.has(key)) {
    shapes.set(key, radius <= 0.02 ? chamferBox(w, h, d, radius) : new RoundedBoxGeometry(w, h, d, 1, radius))
  }
  const m = new T.Mesh(shapes.get(key)!, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}

// Crisp 45° chamfered box: same silhouette & edge highlight as a 1-segment RoundedBox
// at millimetre radii, but 44 triangles instead of 108.
function chamferBox(w: number, h: number, d: number, r: number): T.BufferGeometry {
  const hw = w / 2
  const hh = h / 2
  const hd = d / 2
  const rr = Math.min(r, hw * 0.45, hh * 0.45, hd * 0.45)
  const pts: T.Vector3[] = []
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push(new T.Vector3(sx * hw, sy * (hh - rr), sz * (hd - rr)))
        pts.push(new T.Vector3(sx * (hw - rr), sy * hh, sz * (hd - rr)))
        pts.push(new T.Vector3(sx * (hw - rr), sy * (hh - rr), sz * hd))
      }
  const g = new ConvexGeometry(pts)
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i))
    const ay = Math.abs(nor.getY(i))
    const az = Math.abs(nor.getZ(i))
    let u: number
    let vv: number
    if (ax >= ay && ax >= az) {
      u = pos.getZ(i) / d + 0.5
      vv = pos.getY(i) / h + 0.5
    } else if (ay >= az) {
      u = pos.getX(i) / w + 0.5
      vv = pos.getZ(i) / d + 0.5
    } else {
      u = pos.getX(i) / w + 0.5
      vv = pos.getY(i) / h + 0.5
    }
    uv[i * 2] = u
    uv[i * 2 + 1] = vv
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}

export function rod(
  parent: T.Object3D,
  mat: T.Material,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  radius: number,
  sides = 8
) {
  const key = 'r' + sides
  if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(1, 1, 1, sides))
  const m = new T.Mesh(shapes.get(key)!, mat)
  v.set(x2 - x1, y2 - y1, z2 - z1)
  const len = Math.max(0.0001, v.length())
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)
  m.scale.set(radius, len, radius)
  m.quaternion.setFromUnitVectors(axis, v.normalize())
  parent.add(m)
  return m
}

export function tube(
  parent: T.Object3D,
  mat: T.Material,
  points: T.Vector3[],
  radius: number,
  tubularSegments = 18,
  radialSegments = 8
) {
  const curve = new T.CatmullRomCurve3(points)
  const geom = new T.TubeGeometry(curve, tubularSegments, radius, radialSegments, false)
  const m = new T.Mesh(geom, mat)
  parent.add(m)
  return m
}

export function ball(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number
) {
  const m = new T.Mesh(sphere, mat)
  m.position.set(x, y, z)
  m.scale.set(rx, ry, rz)
  parent.add(m)
  return m
}

export function paint(
  color: T.ColorRepresentation,
  roughness = 0.65,
  metalness = 0.1,
  emissiveIntensity = 0
) {
  const k = [new T.Color(color).getHex(), roughness, metalness, emissiveIntensity].join('/')
  if (!finishes.has(k)) {
    finishes.set(
      k,
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive: emissiveIntensity > 0 ? color : 0x000000,
        emissiveIntensity
      })
    )
  }
  return finishes.get(k)!
}

export function label(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  glow = 0
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshStandardMaterial({
    map,
    emissiveMap: glow ? map : null,
    emissive: 0xffffff,
    emissiveIntensity: glow,
    roughness: 0.48,
    metalness: 0.05
  })
}

import { blockAt } from './nav'

export const obstacles: { x: number; z: number; w: number; d: number }[] = []

export function block(x: number, z: number, width: number, depth: number) {
  obstacles.push({ x, z, w: width / 2, d: depth / 2 })
  blockAt(x, z, width, depth, -0.5, 2.6)
}

export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}
