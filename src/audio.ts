import { nose, trainLength } from './daylight'
import { random } from './parts'
import { transit } from './transit'

export function audioEngine() {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let cityBus: GainNode | null = null
  let canopyBus: GainNode | null = null
  let passageBus: GainNode | null = null
  let trainBus: GainNode | null = null
  let panner: StereoPannerNode | null = null
  let humBus: GainNode | null = null
  let noiseBuf: AudioBuffer | null = null
  let muted = false
  let prevFront = -180
  let nextBird = 0
  let wasFuture = false

  function addBandWind(f: number, vol: number, rate: number, drift: number, dest: AudioNode) {
    if (!ctx || !noiseBuf) return
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    const g = ctx.createGain()
    g.gain.value = vol
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.value = f
    filt.Q.value = dest === trainBus ? 0.85 : 1.25
    const lfo = ctx.createOscillator()
    lfo.frequency.value = rate
    const amp = ctx.createGain()
    amp.gain.value = drift
    lfo.connect(amp).connect(filt.frequency)
    lfo.start()
    src.connect(filt).connect(g).connect(dest)
    src.start(0, rate * 17)
  }

  function impact(dest: AudioNode, cutoff: number, lag: number, vol: number, length: number, q: number) {
    if (!ctx || !noiseBuf) return
    const t = ctx.currentTime + lag
    const s = ctx.createBufferSource()
    s.buffer = noiseBuf
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = q
    filter.frequency.value = cutoff * (0.95 + Math.random() * 0.1)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.001, t + length)
    s.connect(filter).connect(g).connect(dest)
    s.start(t, Math.random() * 3.5, length + 0.02)
  }

  function triggerChime(forward: boolean) {
    if (!ctx || !passageBus || muted) return
    const now = ctx.currentTime
    const freqs = forward ? [220, 329.6, 440, 659.2] : [392, 523.25, 659.25]
    freqs.forEach((f, idx) => {
      const osc = ctx!.createOscillator()
      const g = ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, now + idx * 0.06)
      osc.frequency.exponentialRampToValueAtTime(f * (forward ? 0.94 : 1.04), now + 1.8)
      g.gain.setValueAtTime(0.0001, now + idx * 0.06)
      g.gain.linearRampToValueAtTime(0.06, now + idx * 0.06 + 0.12)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.1)
      osc.connect(g).connect(passageBus!)
      osc.start(now + idx * 0.06)
      osc.stop(now + 2.2)
    })
  }

  function birdsong() {
    if (!ctx || !canopyBus || muted) return
    const now = ctx.currentTime
    nextBird = now + 3.2 + Math.random() * 6.5
    const pan = ctx.createStereoPanner()
    pan.pan.value = Math.random() * 1.6 - 0.8
    const base = 1850 + Math.random() * 1100
    const notes = Math.random() < 0.45 ? [1, 1.18, 0.92] : [0.88, 1.12, 1.24, 0.98]
    notes.forEach((n, i) => {
      const t = now + i * 0.15
      const hz = base * n
      const osc = ctx!.createOscillator()
      const g = ctx!.createGain()
      osc.frequency.setValueAtTime(hz * 0.85, t)
      osc.frequency.exponentialRampToValueAtTime(hz * 1.08, t + 0.045)
      osc.frequency.exponentialRampToValueAtTime(hz * (i % 2 ? 0.78 : 0.98), t + 0.13)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.025, t + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
      osc.connect(g).connect(pan).connect(canopyBus!)
      osc.start(t)
      osc.stop(t + 0.15)
    })
  }

  function init() {
    if (ctx) return
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.24
    master.connect(ctx.destination)

    cityBus = ctx.createGain()
    cityBus.connect(master)
    canopyBus = ctx.createGain()
    canopyBus.gain.value = 0
    canopyBus.connect(master)
    passageBus = ctx.createGain()
    passageBus.gain.value = 1
    passageBus.connect(master)

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    const rnd = random(5101)
    for (let i = 0; i < data.length; i++) data[i] = rnd() * 2 - 1

    // 2026 Saigon evening boulevard & breeze
    addBandWind(130, 0.95, 0.06, 28, cityBus)
    addBandWind(1180, 0.055, 0.13, 210, cityBus)
    addBandWind(6400, 0.018, 0.21, 360, cityBus)

    // 2126 tropical monsoon canopy & river water wash
    addBandWind(260, 0.45, 0.075, 95, canopyBus)
    addBandWind(1480, 0.13, 0.16, 410, canopyBus)
    addBandWind(6200, 0.038, 0.24, 840, canopyBus)

    // Spatialized Hitachi Metro Line 1 train rumble
    trainBus = ctx.createGain()
    trainBus.gain.value = 0
    panner = ctx.createStereoPanner()
    trainBus.connect(panner).connect(cityBus)
    addBandWind(92, 1.35, 0.15, 8, trainBus)
    addBandWind(340, 0.42, 0.21, 18, trainBus)
    addBandWind(1320, 0.11, 0.12, 40, trainBus)

    // Subtle platform LED / transformer hum
    humBus = ctx.createGain()
    humBus.gain.value = 0
    humBus.connect(cityBus)
    for (const f of [100, 200, 300]) {
      const osc = ctx.createOscillator()
      osc.frequency.value = f
      osc.connect(humBus)
      osc.start()
    }
  }

  return {
    start() {
      init()
      if (ctx && ctx.state === 'suspended') void ctx.resume()
    },
    pause() {
      if (ctx && ctx.state === 'running') void ctx.suspend()
    },
    toggle() {
      muted = !muted
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.24, ctx.currentTime, 0.04)
      return muted
    },
    step(speed: number, tile: boolean, water: number) {
      if (!ctx || !master || muted) return
      const v = Math.min(speed, 2.6)
      impact(master, 172, 0, (1.12 - 0.4 * water) * v, 0.2, 3)
      if (water > 0.02) {
        // Multi-band water splash transient
        impact(canopyBus!, 1450, 0.01, 0.28 * water * v, 0.22, 1.4)
        impact(canopyBus!, 3800, 0.025, 0.18 * water * v, 0.16, 2.2)
      }
      const dry = v * (1 - water)
      if (dry > 0.02) {
        impact(master, 950, 0.015, 0.18 * dry, 0.12, 1)
        impact(master, tile ? 3400 : 2300, 0.075, 0.08 * dry, 0.17, 0)
        if (transit.age.value > 0.25) {
          for (let j = 0; j < 4; j++) {
            impact(canopyBus!, 2000 + Math.random() * 3500, 0.02 * j, dry * 0.05, 0.04, 1.5)
          }
        }
      }
    },
    position(x: number, z: number, yaw: number) {
      if (!ctx || !cityBus || !canopyBus || !humBus || !trainBus || !panner || ctx.state !== 'running') return
      if (transit.future !== wasFuture) {
        wasFuture = transit.future
        triggerChime(transit.future)
      }
      const a = transit.age.value
      const fade = a * a * (3 - 2 * a)
      cityBus.gain.setTargetAtTime(1 - fade, ctx.currentTime, 0.05)
      canopyBus.gain.setTargetAtTime(fade, ctx.currentTime, 0.08)

      if (fade > 0.82 && ctx.currentTime >= nextBird) birdsong()

      // Station sign hum near platform center
      const dHum = Math.min((z - 14) ** 2 + x ** 2, (z + 12) ** 2 + x ** 2)
      humBus.gain.setTargetAtTime(0.001 + 0.015 / (1 + dHum * 0.2), ctx.currentTime, 0.16)

      // Track 2 train spatial pan & joint clacks
      const to = nose.value
      const along = to - z
      const away = Math.max(-along, along - trainLength, 0)
      const dx = -6.45 - x
      const dz = Math.min(0, along) + Math.max(0, along - trainLength)
      const dist = Math.hypot(dx, dz)
      const pan = dist > 0.01 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist : 0
      panner.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, pan * 0.72)), ctx.currentTime, 0.05)
      const rumble = (10 / (6 + Math.hypot(dx, away))) * Math.max(0, 1 - away / 95)
      trainBus.gain.setTargetAtTime(rumble * (1 - fade), ctx.currentTime, 0.08)

      if (!muted && fade < 0.5 && to > prevFront && to - prevFront < 2.5) {
        for (let seam = -60; seam <= 60; seam += 20) {
          const d = Math.abs(z - seam)
          const near = to - seam
          if (d < 28 && near >= 0 && near < trainLength) {
            const base = seam + 20.5 * Math.floor(near / 20.5)
            for (const axle of [2.4, 4.3, 15.8, 17.7]) {
              if (prevFront < base + axle && to >= base + axle) {
                const v = 0.8 / (1 + 0.02 * d * d)
                impact(trainBus, 240, d / 343, 1.3 * v, 0.2, 5)
                impact(trainBus, 1850, d / 343 + 0.005, 0.16 * v, 0.09, 4)
              }
            }
          }
        }
      }
      prevFront = to
    }
  }
}
