import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

// Real rigged human models (Quaternius Ultimate Modular Men/Women, CC0 1.0
// via Poly Pizza — see docs/PEOPLE_MODELS.md) replacing the procedural box
// people up close. A full skinned model costs ~10 draw calls / ~6k tris, so
// only the nearest people get one (LOD): everyone else keeps the existing
// instanced body. Claims are collected each frame, resolved nearest-first,
// and the caller hides its instanced body for claimed ids.
//
// All six variants share one rig; animation clips ship only in
// man-casual.glb and are retargeted onto the others by bone name.

export type PeoplePose = 'idle' | 'walk' | 'run' | 'sit' | 'crouch' | 'wave' | 'interact'

export interface PeopleClaim {
  id: string
  x: number
  y: number
  z: number
  /** Facing yaw, model forward = +Z rotated by ry (life.ts convention). */
  ry: number
  speed: number
  pose: PeoplePose
  /** Stable per-person seed: picks variant + shirt/hair tint. */
  seed: number
  scale?: number
}

const VARIANTS = [
  'man-casual',
  'woman-casual',
  'man-hoodie',
  'woman-dress',
  'man-business',
  'woman-punk'
] as const

const SHIRT_TINTS = [0xffffff, 0xdbeafe, 0xfde68a, 0xfecaca, 0xbbf7d0, 0xe9d5ff, 0xfed7aa, 0xcbd5e1]
const HAIR_TINTS = [0xffffff, 0xd8c7b8, 0xb8a08a, 0x8a6a4a, 0x5a4632]
const SKIN_NAMES = /skin/i
const HAIR_NAMES = /hair|eyebrow/i
const KEEP_NAMES = /eye|white|black|shoe|boot/i

interface Template {
  scene: T.Object3D
  height: number
}

interface PoolEntry {
  root: T.Group
  mixer: T.AnimationMixer
  actions: Map<string, T.AnimationAction>
  current: string
  bones: Map<string, T.Object3D>
  claimId: string | null
  variant: number
}

let templatesPromise: Promise<{ templates: Template[]; clips: T.AnimationClip[] }> | null = null

function loadTemplates() {
  if (!templatesPromise) {
    templatesPromise = (async () => {
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      const base = 'models/people/'
      const results = await Promise.all(
        VARIANTS.map(v => loader.loadAsync(`${base}${v}.glb`))
      )
      const clips = results[0].animations
      const templates = results.map(gltf => {
        const box = new T.Box3().setFromObject(gltf.scene)
        const height = Math.max(0.1, box.max.y - box.min.y)
        gltf.scene.traverse(obj => {
          const mesh = obj as T.SkinnedMesh
          if (mesh.isSkinnedMesh) {
            mesh.castShadow = true
            mesh.receiveShadow = false
            mesh.frustumCulled = false
          }
        })
        return { scene: gltf.scene, height }
      })
      return { templates, clips }
    })()
  }
  return templatesPromise
}

export class PeopleModels {
  private group = new T.Group()
  private pool: PoolEntry[] = []
  private templates: Template[] | null = null
  private clips: T.AnimationClip[] = []
  private assigned = new Map<string, PoolEntry>()
  private maxFull: number
  private maxDist: number

  constructor(scene: T.Scene, maxFull = 20, maxDist = 42) {
    this.group.name = 'people-models'
    this.maxFull = maxFull
    this.maxDist = maxDist
    scene.add(this.group)
    loadTemplates()
      .then(({ templates, clips }) => {
        this.templates = templates
        this.clips = clips
      })
      .catch(() => {
        // Models are an enhancement: instanced bodies keep working solo.
        this.templates = null
      })
  }

  get ready(): boolean {
    return this.templates !== null
  }

  private makeEntry(variant: number, seed: number): PoolEntry {
    const template = this.templates![variant]
    const root = new T.Group()
    const model = cloneSkinned(template.scene)
    const targetH = 1.7
    model.scale.setScalar(targetH / template.height)
    // Per-person tint: shirt-ish materials get a colour wash, hair/skin vary
    // subtly. Materials are cloned so tints never leak between people.
    const shirt = new T.Color(SHIRT_TINTS[Math.abs(seed) % SHIRT_TINTS.length])
    const hair = new T.Color(HAIR_TINTS[Math.abs(seed >> 3) % HAIR_TINTS.length])
    model.traverse(obj => {
      const mesh = obj as T.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const cloned = mats.map(m => {
        const c = (m as T.MeshStandardMaterial).clone()
        const name = c.name || ''
        if (HAIR_NAMES.test(name)) c.color.multiply(hair)
        else if (!SKIN_NAMES.test(name) && !KEEP_NAMES.test(name)) c.color.multiply(shirt)
        c.roughness = Math.max(c.roughness ?? 0.8, 0.75)
        return c
      })
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]
    })
    root.add(model)
    root.visible = false
    this.group.add(root)
    const mixer = new T.AnimationMixer(model)
    const actions = new Map<string, T.AnimationAction>()
    for (const clip of this.clips) actions.set(clip.name, mixer.clipAction(clip))
    const bones = new Map<string, T.Object3D>()
    model.traverse(obj => {
      if (obj.name) bones.set(obj.name, obj)
    })
    return { root, mixer, actions, current: '', bones, claimId: null, variant }
  }

  /**
   * Resolve this frame's claims nearest-first around (cx, cy, cz).
   * Returns the set of claim ids that got a full model (caller hides its
   * instanced body for those). Call update(dt) after positioning claims.
   */
  resolve(claims: PeopleClaim[], cx: number, cy: number, cz: number): Set<string> {
    const claimed = new Set<string>()
    if (!this.templates) return claimed
    const sorted = claims
      .map(c => ({ c, d: Math.hypot(c.x - cx, c.y - cy, c.z - cz) }))
      .filter(e => e.d <= this.maxDist)
      .sort((a, b) => a.d - b.d)
      .slice(0, this.maxFull)

    const wanted = new Map(sorted.map(e => [e.c.id, e.c]))
    // Release entries whose person left / moved out of range.
    for (const [id, entry] of [...this.assigned]) {
      if (!wanted.has(id)) {
        entry.claimId = null
        entry.root.visible = false
        this.assigned.delete(id)
      }
    }
    for (const { c } of sorted) {
      let entry = this.assigned.get(c.id)
      if (!entry) {
        const variant = Math.abs(c.seed) % VARIANTS.length
        entry =
          this.pool.find(e => e.claimId === null && e.variant === variant) ??
          (this.pool.length < this.maxFull * 2 ? this.makeEntry(variant, c.seed) : undefined)
        if (!entry) continue
        if (!this.pool.includes(entry)) this.pool.push(entry)
        entry.claimId = c.id
        this.assigned.set(c.id, entry)
      }
      this.place(entry, c)
      claimed.add(c.id)
    }
    return claimed
  }

  private place(entry: PoolEntry, c: PeopleClaim) {
    const sit = c.pose === 'sit'
    const crouch = c.pose === 'crouch'
    entry.root.visible = true
    entry.root.position.set(c.x, c.y + (sit ? -0.42 : crouch ? -0.3 : 0), c.z)
    entry.root.rotation.set(0, c.ry, 0)
    entry.root.scale.setScalar(c.scale ?? 1)
    const clip =
      c.pose === 'walk'
        ? 'Walk'
        : c.pose === 'run'
          ? 'Run'
          : c.pose === 'wave'
            ? 'Wave'
            : c.pose === 'interact'
              ? 'Interact'
              : 'Idle'
    if (entry.current !== clip) {
      const next = entry.actions.get(clip)
      const prev = entry.actions.get(entry.current)
      if (next) {
        next.reset().fadeIn(0.18).play()
        prev?.fadeOut(0.18)
        entry.current = clip
      }
    }
    const action = entry.actions.get(entry.current)
    if (action && (clip === 'Walk' || clip === 'Run')) {
      // Match stride to ground speed so feet don't skate.
      action.timeScale = T.MathUtils.clamp(c.speed / (clip === 'Run' ? 3.2 : 1.35), 0.55, 1.7)
    } else if (action) {
      action.timeScale = 1
    }
    entry.root.userData.pose = c.pose
  }

  update(dt: number) {
    if (!this.templates) return
    for (const entry of this.assigned.values()) {
      entry.mixer.update(dt)
      // No sit/crouch clip in the pack: fold the legs procedurally after
      // the mixer writes the idle pose.
      const pose = entry.root.userData.pose as PeoplePose
      if (pose === 'sit' || pose === 'crouch') {
        const thigh = pose === 'sit' ? -1.45 : -1.9
        const shin = pose === 'sit' ? 1.4 : 2.0
        for (const side of ['L', 'R']) {
          const upper = entry.bones.get(`UpperLeg.${side}`)
          const lower = entry.bones.get(`LowerLeg.${side}`)
          if (upper) upper.rotation.x += thigh
          if (lower) lower.rotation.x += shin
        }
      }
    }
  }
}
