import { Mesh, type Object3D, type Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

const uploaded = new WeakSet<Texture>()

export function yieldPage() {
  return new Promise<void>(resolve => setTimeout(resolve, 0))
}

export async function uploadCanvases(renderer: WebGPURenderer, root: Object3D) {
  const maps = new Set<Texture>()
  root.traverse(o => {
    if (!(o instanceof Mesh)) return
    const mat = o.material as { map?: Texture | null } | undefined
    if (mat?.map) maps.add(mat.map)
  })
  let pixels = 0
  for (const map of maps) {
    if (uploaded.has(map)) continue
    uploaded.add(map)
    renderer.initTexture(map)
    const img = map.image as { width?: number; height?: number } | undefined
    const w = img?.width ?? 256
    const h = img?.height ?? 256
    pixels += w * h
    if (pixels >= 4 * 1024 * 1024) {
      pixels = 0
      await yieldPage()
    }
  }
  await gpuReady(renderer)
}

export async function gpuReady(renderer: WebGPURenderer) {
  const backend = renderer.backend as unknown as {
    device?: { queue?: { onSubmittedWorkDone?: () => Promise<void> } }
  }
  if (backend.device?.queue?.onSubmittedWorkDone) {
    await backend.device.queue.onSubmittedWorkDone()
  }
}
