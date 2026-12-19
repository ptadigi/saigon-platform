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
// Animation clips ship only in man-casual.glb. The men share its rest pose
// exactly, but the women do not: their shoulder/arm rest orientations differ,
// so applying the men's absolute local rotations put women's elbows up behind
// the back with wrists crossed behind them (reported 2026-12-19). Clips are
// therefore retargeted per variant at load: each quaternion track is offset
// by (variant rest * source rest^-1), which reproduces the source pose in the
// variant's own bone frames. Leg/foot tracks are exempt: both rigs share the
// leg local-axis convention, and offsetting them swings knees across the body
// (verified numerically against wrist/knee world positions for every clip).
// The pool is deliberately
// everyday metro passengers only: natural black/brown hair and ordinary
// clothes. The former woman-punk variant (purple mohawk, revealing outfit)
// was removed on 2026-12-19 as unsuitable for a Vietnamese metro station;
// its slot is a second woman-casual variant with different tints.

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

interface VariantDef {
  file: string
  /** Forced tints for repeat-file variants so they read as another person. */
  shirt?: number
  hair?: number
}

const VARIANTS: VariantDef[] = [
  { file: 'man-casual' },
  { file: 'woman-casual' },
  { file: 'man-hoodie' },
  { file: 'woman-dress' },
  { file: 'man-business' },
  // Second everyday woman (same CC0 file, black hair + different outfit wash)
  // replacing the removed punk variant; no extra download.
  { file: 'woman-casual', shirt: 0xbfdbfe, hair: 0x17110d }
]

const SHIRT_TINTS = [0xffffff, 0xdbeafe, 0xfde68a, 0xfecaca, 0xbbf7d0, 0xe9d5ff, 0xfed7aa, 0xcbd5e1]
// Natural hair only (black / dark brown / brown), set absolutely rather than
// multiplied so blond/red base hair in the source models never shows.
const HAIR_COLORS = [0x17110d, 0x241812, 0x332016, 0x45301f, 0x1f1a17]
const SKIN_NAMES = /skin/i
const HAIR_NAMES = /hair|eyebrow/i
const KEEP_NAMES = /eye|white|black|shoe|boot/i

interface Template {
  scene: T.Object3D
  height: number
  /** Clips retargeted from the source rig onto this variant's rest pose. */
  clips: T.AnimationClip[]
}

// Leg/foot bones share one local-axis convention across both rigs; offsetting
// their tracks breaks knee direction, so they keep the source rotations.
const LEG_TRACK = /^(UpperLeg|LowerLeg|Foot|PT)/

function restQuaternions(scene: T.Object3D): Map<string, T.Quaternion> {
  const rest = new Map<string, T.Quaternion>()
  scene.traverse(obj => {
    if (obj.name) rest.set(obj.name, obj.quaternion.clone())
  })
  return rest
}

function retargetClips(
  clips: T.AnimationClip[],
  sourceRest: Map<string, T.Quaternion>,
  targetRest: Map<string, T.Quaternion>
): T.AnimationClip[] {
  return clips.map(clip => {
    const tracks = clip.tracks.map(track => {
      if (!track.name.endsWith('.quaternion')) return track.clone()
      const bone = track.name.slice(0, -'.quaternion'.length)
      const source = sourceRest.get(bone)
      const target = targetRest.get(bone)
      if (!source || !target || LEG_TRACK.test(bone)) return track.clone()
      const offset = target.clone().multiply(source.clone().invert())
      if (offset.angleTo(new T.Quaternion()) < 1e-4) return track.clone()
      const values = new Float32Array(track.values)
      const q = new T.Quaternion()
      for (let i = 0; i < values.length; i += 4) {
        q.fromArray(values, i).premultiply(offset).toArray(values, i)
      }
      return new T.QuaternionKeyframeTrack(track.name, track.times.slice(), values)
    })
    return new T.AnimationClip(clip.name, clip.duration, tracks)
  })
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

let templatesPromise: Promise<{ templates: Template[] }> | null = null

function loadTemplates() {
  if (!templatesPromise) {
    templatesPromise = (async () => {
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      const base = 'models/people/'
      // Repeat-file variants share one download/template.
      const files = [...new Set(VARIANTS.map(v => v.file))]
      const loaded = await Promise.all(files.map(f => loader.loadAsync(`${base}${f}.glb`)))
      const byFile = new Map(files.map((f, i) => [f, loaded[i]]))
      const results = VARIANTS.map(v => byFile.get(v.file)!)
      const sourceClips = results[0].animations
      const sourceRest = restQuaternions(results[0].scene)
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
        return {
          scene: gltf.scene,
          height,
          clips: retargetClips(sourceClips, sourceRest, restQuaternions(gltf.scene))
        }
      })
      return { templates }
    })()
  }
  return templatesPromise
}

/** Rotate a bone by `angle` around a world-space axis, in parent space. */
function foldBone(bone: T.Object3D, worldAxis: T.Vector3, angle: number) {
  if (!bone.parent) return
  bone.updateWorldMatrix(true, false)
  const parentQ = new T.Quaternion()
  bone.parent.getWorldQuaternion(parentQ)
  const worldQ = new T.Quaternion().setFromAxisAngle(worldAxis, angle)
  const local = parentQ.clone().invert().multiply(worldQ).multiply(parentQ)
  bone.quaternion.premultiply(local)
}

export class PeopleModels {
  private group = new T.Group()
  private pool: PoolEntry[] = []
  private templates: Template[] | null = null
  private assigned = new Map<string, PoolEntry>()
  private maxFull: number
  private maxDist: number

  constructor(scene: T.Scene, maxFull = 20, maxDist = 42) {
    this.group.name = 'people-models'
    this.maxFull = maxFull
    this.maxDist = maxDist
    scene.add(this.group)
    loadTemplates()
      .then(({ templates }) => {
        this.templates = templates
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
    const def = VARIANTS[variant]
    const shirt = new T.Color(def.shirt ?? SHIRT_TINTS[Math.abs(seed) % SHIRT_TINTS.length])
    const hair = new T.Color(def.hair ?? HAIR_COLORS[Math.abs(seed >> 3) % HAIR_COLORS.length])
    model.traverse(obj => {
      const mesh = obj as T.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      const isHead = /head/i.test(mesh.name || '')
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const cloned = mats.map(m => {
        const c = (m as T.MeshStandardMaterial).clone()
        const name = c.name || ''
        // Hair materials are named Hair/Hair_Blond/Eyebrows, except
        // woman-casual whose head hair uses the generic "Red" material
        // (Red on feet is shoes and must stay). Force natural colour.
        if (HAIR_NAMES.test(name) || (isHead && /^red$/i.test(name))) c.color.copy(hair)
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
    for (const clip of template.clips) actions.set(clip.name, mixer.clipAction(clip))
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
              : sit || crouch
                ? // Symmetric neutral base so the procedural leg fold below
                  // bends both knees evenly instead of the Idle stagger.
                  'Idle_Neutral'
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
      // the mixer writes the neutral pose. GLTFLoader sanitizes bone names
      // (UpperLeg.L -> UpperLegL), and the fold must rotate around the
      // person's own sideways axis: Euler x on these bones splays the knees
      // sideways because their local axes are rotated.
      const pose = entry.root.userData.pose as PeoplePose
      if (pose === 'sit' || pose === 'crouch') {
        const thigh = pose === 'sit' ? -1.45 : -1.9
        const shin = pose === 'sit' ? 1.4 : 2.0
        const axis = new T.Vector3(1, 0, 0).applyQuaternion(entry.root.quaternion)
        for (const side of ['L', 'R']) {
          const upper = entry.bones.get(`UpperLeg${side}`)
          const lower = entry.bones.get(`LowerLeg${side}`)
          if (upper) foldBone(upper, axis, thigh)
          if (lower) foldBone(lower, axis, shin)
        }
      }
    }
  }
}
