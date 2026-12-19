import * as T from 'three'
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu'
import { setMaxAtlasSize } from './batch'
import { createDistantClouds } from './clouds'
import { updateBoards } from './boards'
import { displayClock, displayedTimeLight, type TimeOfDay, trainSpeed } from './daylight'
import { isMobile, pixelRatio } from './device'
import { dustMotes } from './dust'
import { createFishShoals, createWindfall } from './future'
import {
  advanceSceneTime,
  applyRealTime,
  applySceneTime,
  illuminate,
  setOverviewFogScale,
  updateRealLighting
} from './illumination'
import { createInteract } from './interact'
import { createLivingSaigon, getNpcColliders } from './life'
import { breeze, lightMaterials } from './materials'
import { buildModels } from './model'
import { type TeleportSpotId } from './nav'
import { optics } from './optics'
import { perfMonitor } from './perf'
import { buildProbes } from './probes'
import { yieldPage } from './startup'
import { loadAgeMaps, preloadTextures, skyTexture } from './textures'
import { advanceSceneClock, sceneClock, sceneNow } from './schedule'
import { createRealtime, type VisitorPose, type VisitorState } from './realtime'
import { createTikTokWindow } from './tiktokWindow'
import { passingTrain } from './train'
import { transit } from './transit'
import { StartupError, stationUI } from './ui'
import { walker } from './walk'

const params = new URLSearchParams(location.search)
const startInFuture = params.get('year') === '2126'
// ?webgl=1 forces the WebGL 2 backend; also the automatic fallback target
// when a WebGPU device is lost before the scene becomes ready (weak or
// software GPUs can die during shader compilation — seen 18/12/2026).
const forceWebGL = params.get('webgl') === '1'
const showPerf = params.get('perf') === '1'
const ui = stationUI(startInFuture)

async function boot() {
  const canvas = document.querySelector('canvas')!
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(61, innerWidth / innerHeight, 0.08, 1400)

  let renderer: WebGPURenderer
  try {
    renderer = new WebGPURenderer({
      canvas,
      forceWebGL,
      powerPreference: 'high-performance',
      antialias: false,
      reversedDepthBuffer: false,
      trackTimestamp: true
    })
    await renderer.init()
  } catch (error) {
    if (!forceWebGL && !sessionStorage.getItem('saigon-webgl-fallback')) {
      sessionStorage.setItem('saigon-webgl-fallback', '1')
      const retry = new URLSearchParams(location.search)
      retry.set('webgl', '1')
      location.replace(`${location.pathname}?${retry}`)
    }
    throw new StartupError('webgpu', '', error)
  }

  renderer.outputColorSpace = T.LinearSRGBColorSpace
  let lost = false
  let ready = false
  renderer.onDeviceLost = () => {
    lost = true
    // Device died before the scene ever appeared: retry once on WebGL 2
    // instead of leaving the visitor on an error screen.
    if (!ready && !forceWebGL && !sessionStorage.getItem('saigon-webgl-fallback')) {
      sessionStorage.setItem('saigon-webgl-fallback', '1')
      const retry = new URLSearchParams(location.search)
      retry.set('webgl', '1')
      location.replace(`${location.pathname}?${retry}`)
      return
    }
    ui.fail(new StartupError('lost'))
  }

  const backend = renderer.backend as unknown as {
    device?: { limits?: { maxTextureDimension2D?: number } }
  }
  const maxTexDim = backend.device?.limits?.maxTextureDimension2D ?? 2048
  setMaxAtlasSize(isMobile ? Math.min(2048, maxTexDim) : Math.min(2048, maxTexDim))

  ui.progress(6)
  await preloadTextures()
  await yieldPage()

  const sky = skyTexture(false)
  const summer = skyTexture(true)
  const probes = buildProbes(false)
  const afterlight = buildProbes(true)
  const weather = loadAgeMaps()
  ui.progress(24)
  await yieldPage()

  const { present: model, future: ruins } = await buildModels()
  ui.progress(52)
  await yieldPage()

  const fish = createFishShoals(ruins)
  fish(0)
  const leaves = createWindfall(ruins)
  leaves(0)

  lightMaterials(model, probes)
  lightMaterials(ruins, afterlight, false, weather)
  scene.add(model)
  const later = new T.Scene()
  later.add(ruins)
  ui.progress(62)
  await yieldPage()

  const filter = new PMREMGenerator(renderer)
  const sun = await illuminate(scene, renderer, sky, filter, i => ui.progress(65 + 4 * i), false)
  ui.progress(76)
  await yieldPage()
  const futureSun = await illuminate(later, renderer, summer, filter, i => ui.progress(79 + 4 * i), true)
  filter.dispose()
  ui.progress(88)
  await yieldPage()

  const drift2026 = createDistantClouds(scene, false)
  const drift2126 = createDistantClouds(later, true)
  const train = await passingTrain(scene, probes)
  const living = createLivingSaigon(scene, probes)
  const tiktokWindow = createTikTokWindow(scene)
  const initialDoors = train.update(0, sceneNow(), false)
  living(0, initialDoors)
  updateBoards(sceneNow(), train.status)
  const particles = dustMotes(scene, 0xffd7a3)
  const pollen = dustMotes(later, 0xd8f5b8)
  ui.progress(91)
  await yieldPage()

  // Anisotropy for tiling surfaces (roofs, roads, platforms — the
  // RepeatWrapping PBR/procedural maps, currently 4-8): from the aerial
  // overview these are seen at grazing angles where 4x anisotropy
  // smears/shimmers along the view direction. 16x on desktop, 8x on
  // mobile, capped by the device. ClampToEdge textures (facades, signs,
  // the batch atlas with its 2px extrude) are left alone — higher
  // anisotropy there risks atlas bleed between tiles. Done once at
  // boot, before the first frame; needsUpdate re-uploads any texture
  // the lighting compile already pushed.
  {
    const maxAniso =
      (renderer as unknown as { capabilities?: { getMaxAnisotropy?: () => number } }).capabilities
        ?.getMaxAnisotropy?.() ?? 16
    const targetAniso = Math.min(isMobile ? 8 : 16, maxAniso)
    const seen = new Set<T.Texture>()
    const slots = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'aoMap',
      'alphaMap',
      'bumpMap',
      'displacementMap',
      'lightMap'
    ] as const
    for (const root of [scene, later]) {
      root.traverse(obj => {
        const mat = (obj as T.Mesh).material as T.Material | T.Material[] | undefined
        if (!mat) return
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          for (const slot of slots) {
            const tex = (m as unknown as Record<string, unknown>)[slot] as T.Texture | null | undefined
            if (!tex || seen.has(tex)) continue
            seen.add(tex)
            if (tex.wrapS === T.RepeatWrapping && tex.anisotropy < targetAniso) {
              tex.anisotropy = targetAniso
              tex.needsUpdate = true
            }
          }
        }
      })
    }
  }

  const film = optics(renderer, camera, { scene, sun }, { scene: later, sun: futureSun }, weather)
  const perf = perfMonitor(renderer, showPerf)
  ui.bindPerf(() => perf.toggle())
  ui.syncPerf(showPerf)

  function setTimeMode(mode: TimeOfDay, instant = false) {
    applySceneTime(scene, sun, mode, instant)
    ui.syncTime(mode)
  }
  function setRealTime(instant = false) {
    applyRealTime(scene, sun, instant)
    ui.syncRealTime()
  }

  const walk = walker(canvas, camera, ui, setTimeMode)
  const interact = createInteract({ scene, camera, ui, probes })
  ui.bindEnv(setTimeMode, spot => walk.teleport(spot), () => setRealTime())
  // Default: the real Vietnam clock at real speed. Presets are personal.
  setRealTime(true)

  // Realtime visitors: full 3D person models of other people in the
  // station. Local pose broadcast 10x/s; server absent => solo fallback.
  const realtime = createRealtime(scene, later, (): VisitorState => {
    const pose = walk.getPose()
    const sitting = interact.state === 'sitting'
    const visitorPose: VisitorPose = pose.overview
      ? 'overview'
      : sitting
        ? 'sit'
        : pose.aboard
          ? 'aboard'
          : pose.crouch > 0.5
            ? 'crouch'
            : pose.speed > 2.6
              ? 'run'
              : pose.speed > 0.25
                ? 'walk'
                : 'stand'
    return {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      yaw: pose.yaw,
      pitch: pose.pitch,
      speed: pose.speed,
      pose: visitorPose,
      zone: pose.overview ? 'overview' : pose.aboard ? 'train' : pose.y < -8 ? 'street' : pose.y < -2.5 ? 'concourse' : 'platform',
      era: transit.future ? 2126 : 2026
    }
  })

  if (startInFuture) {
    transit.travel()
    transit.age.value = 1
  }
  const win = window as unknown as {
    __setEra?: (future: boolean) => void
    __setTime?: (mode: TimeOfDay) => void
    __setZone?: (spot: TeleportSpotId) => void
  }
  win.__setEra = (future: boolean) => {
    transit.future = future
    transit.triggered = true
    transit.manual = true
    transit.age.value = future ? 1 : 0
    ui.acknowledgeTravel()
    ui.display(0, transit.age.value, transit.future)
  }
  // Verify script screenshots right after __setTime: keep it instant.
  win.__setTime = (mode: TimeOfDay) => setTimeMode(mode, true)
  ;(win as unknown as { __setRealTime?: () => void }).__setRealTime = () => setRealTime(true)
  win.__setZone = (spot: TeleportSpotId) => walk.teleport(spot)

  function layout() {
    const vw = window.visualViewport?.width ?? innerWidth
    const vh = window.visualViewport?.height ?? innerHeight
    renderer.setPixelRatio(pixelRatio())
    renderer.setSize(vw, vh, false)
    camera.aspect = vw / vh
    camera.fov =
      camera.aspect < 1
        ? T.MathUtils.clamp(68 + (1 - camera.aspect) * 28, 67, 84)
        : T.MathUtils.clamp(68 - (camera.aspect - 1) * 9, 54, 67)
    camera.updateProjectionMatrix()
    film.resize(vw, vh)
  }

  layout()
  walk.step(0, 0)
  await film.prepare(i => ui.progress(92 + 3 * i))

  if (lost) return
  window.addEventListener('resize', layout)
  window.visualViewport?.addEventListener('resize', layout)

  let prev = performance.now()
  let elapsed = 0
  let dustTime = 0
  // Aerial-overview blend 0 (walking) -> 1 (orbit), eased over the
  // entry flight; drives optics quality, near/far and fog scale below.
  let ovBlend = 0
  const overviewCenter = new T.Vector3(-8.4, 4, 0)

  function frame(now: number) {
    // GPU device lost (after ready the error overlay is up): stop the
    // loop instead of rendering into a dead device every frame. The
    // pre-ready WebGL fallback in onDeviceLost is unaffected.
    if (lost) return
    const dt = Math.max(0, Math.min((now - prev) * 0.001, 0.072))
    prev = now
    if (document.hidden) {
      requestAnimationFrame(frame)
      return
    }
    elapsed += dt
    advanceSceneTime(dt)
    updateRealLighting()
    // Scene clock runs x60 from the chosen preset; timelapse sweeps and
    // instant preset jumps re-sync trains/boards instead of chasing them.
    const clockJumped = advanceSceneClock(dt, displayClock.minutes, displayClock.active)
    if (!displayClock.active) displayClock.minutes = sceneClock.minutes
    transit.advance(dt, camera.position.z)
    breeze.value = elapsed
    ui.display(elapsed, transit.age.value, transit.future)
    dustTime += dt * (transit.running ? transit.velocity.value / trainSpeed : 1)

    if (transit.age.value < 1) {
      const doors = train.update(
        dt,
        sceneNow(),
        clockJumped || displayClock.active || transit.age.value > 0.02
      )
      updateBoards(sceneNow(), train.status)
      living(elapsed, doors, walk.getPosition())
      walk.setNpcPositions([
        ...(transit.future ? [] : getNpcColliders()),
        ...realtime.colliders(transit.future ? 2126 : 2026)
      ])
      walk.setTrainState({
        benThanh: train.status('benThanh'),
        suoiTien: train.status('suoiTien')
      })
      particles(dustTime)
      drift2026(elapsed)
      tiktokWindow(elapsed, transit.age.value)
    }
    if (transit.age.value >= 1) {
      // Full 2126: NPCs are gone, but realtime peers in 2126 still collide.
      walk.setNpcPositions(realtime.colliders(2126))
    }
    if (transit.age.value > 0) {
      pollen(elapsed)
      leaves(elapsed)
      fish(elapsed)
      drift2126(elapsed)
    }
    const speed = walk.step(dt, elapsed)
    interact.update(dt)
    realtime.update(dt, transit.future ? 2126 : 2026)

    // --- Aerial overview optics -------------------------------------
    // Entry eases in over ~0.95s (matching walk.ts's camera blend);
    // exit snaps the camera back to the walking pose, so the blend
    // returns faster. While blended, near/far and fog follow the
    // orbit distance:
    // - far: walking 1400m would clip the 5km-radius city outright.
    //   Overview far = orbit distance + 6.8km (min 7.2km, max 12.5km)
    //   keeps the far edge of a 5km city in frame at any zoom the
    //   orbit allows, without pushing the depth range further than
    //   needed.
    // - near: 0.08m exists for close sign/wall inspection on foot.
    //   From orbit it only destroys depth precision (24-bit depth
    //   step at 430m is ~14cm with near=0.08 — coplanar roofs/roads
    //   z-fight; at 5km it would be metres). Overview near scales
    //   with distance (2% of orbit radius, 0.6-28m), restoring
    //   millimetre-to-centimetre depth steps across the city. Near
    //   snaps back to 0.08 the frame overview exits so close walls
    //   never clip while the blend decays. Shadow camera/frustum is
    //   untouched — near-station shadows keep their exact setup, and
    //   geometry outside the ±72m shadow box was already unshadowed.
    // - fog: absolute overview density target 0.92/(distance+3800)
    //   (~0.00023 at the default 220m orbit, ~0.00014 at 3km) so the
    //   5km edge keeps ~25% transmittance at any time of day instead
    //   of solid fog colour; converted to per-era scales here (2126
    //   base density is 0.0036 and targets 1.25x the density).
    const overview = walk.isOverview()
    film.setOverview(overview)
    ovBlend += ((overview ? 1 : 0) - ovBlend) * (1 - Math.exp(-(overview ? 3.2 : 10) * dt))
    if (ovBlend < 0.001) ovBlend = 0
    if (ovBlend > 0) {
      const camDist = camera.position.distanceTo(overviewCenter)
      const nearOv = T.MathUtils.clamp(camDist * 0.02, 0.6, 28)
      const farOv = T.MathUtils.clamp(camDist + 6800, 7200, 15000)
      camera.near = overview ? T.MathUtils.lerp(0.08, nearOv, ovBlend) : 0.08
      camera.far = T.MathUtils.lerp(1400, farOv, ovBlend)
      camera.updateProjectionMatrix()
      const fogDensityOv = 0.92 / (camDist + 3800)
      const fogScaleOv = T.MathUtils.clamp(fogDensityOv / displayedTimeLight.fogDensity, 0.04, 0.3)
      const fogScaleFutureOv = T.MathUtils.clamp((fogDensityOv * 1.25) / 0.0036, 0.03, 0.3)
      setOverviewFogScale(
        1 + (fogScaleOv - 1) * ovBlend,
        1 + (fogScaleFutureOv - 1) * ovBlend
      )
    } else if (camera.far !== 1400 || camera.near !== 0.08) {
      camera.near = 0.08
      camera.far = 1400
      camera.updateProjectionMatrix()
      setOverviewFogScale(1, 1)
    }

    perf.setFuture(transit.age.value >= 0.5)
    perf.begin(now)
    film.draw(elapsed, speed, ovBlend)
    perf.end(now)
    requestAnimationFrame(frame)
  }

  frame(prev)
  ready = true
  ui.progress(100)
  ui.ready()
  realtime.maybePromptName()
}

boot().catch(error => {
  console.error(error)
  ui.fail(error)
})
