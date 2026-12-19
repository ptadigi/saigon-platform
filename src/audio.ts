import { random } from './parts'
import { transit } from './transit'

// ---------------------------------------------------------------------------
// Train acoustics state, published by train.ts every frame (one entry per
// direction) and consumed here. Defined in this module so audio does not
// import the train geometry code. Speed/acceleration are signed along the
// direction of travel; dirSign is the world-Z sign of travel (+1 Suoi
// Tien-bound on ke 3 x=-10.75, -1 Ben Thanh-bound on ke 2 x=-6.05).
// ---------------------------------------------------------------------------
export interface TrainAcousticState {
  present: boolean
  phase: 'idle' | 'arriving' | 'dwelling' | 'departing'
  x: number
  centerZ: number
  dirSign: 1 | -1
  speed: number
  acceleration: number
  doorOpen: number
  axleOffsetsZ: number[]
}

const blankAcoustics = (): TrainAcousticState => ({
  present: false,
  phase: 'idle',
  x: -8.4,
  centerZ: 0,
  dirSign: 1,
  speed: 0,
  acceleration: 0,
  doorOpen: 0,
  axleOffsetsZ: []
})

export const trainAcoustics: TrainAcousticState[] = [blankAcoustics(), blankAcoustics()]

// Rolling-noise loudness grows with speed; a dwelling train only idles
// (HVAC/compressor), it does not rumble at full volume.
export function trainSpeedFactor(speed: number): number {
  return Math.pow(Math.max(0, Math.min(1, speed / 18)), 0.7)
}

export function trainVoiceGain(speed: number, dist: number, present: boolean): number {
  if (!present) return 0
  const atten = 9 / (5 + Math.max(0, dist))
  const farFade = Math.max(0, 1 - Math.max(0, dist - 60) / 130)
  return Math.min(1.1, atten * farFade * (0.05 + 0.95 * trainSpeedFactor(speed)))
}

// Stereo pan for a source at (dx, dz) relative to the listener.
// Camera forward is (-sin yaw, -cos yaw), right is (cos yaw, -sin yaw).
export function stereoPan(dx: number, dz: number, yaw: number): number {
  const dist = Math.hypot(dx, dz)
  if (dist < 0.01) return 0
  const pan = ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist) * 0.72
  return Math.max(-0.85, Math.min(0.85, pan))
}

interface BandVoice {
  filter: BiquadFilterNode
  gain: GainNode
  baseFreq: number
  baseGain: number
}

interface TrainVoice {
  bus: GainNode
  panner: StereoPannerNode
  bands: BandVoice[]
  squeal: BandVoice
  traction: BandVoice
  prevAxleZ: number[]
  prevDoor: number
  wasPresent: boolean
}

export function audioEngine() {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let cityBus: GainNode | null = null
  let canopyBus: GainNode | null = null
  let passageBus: GainNode | null = null
  let humBus: GainNode | null = null
  let noiseBuf: AudioBuffer | null = null
  let voices: TrainVoice[] = []
  let muted = false
  let nextBird = 0
  let wasFuture = false

  function addBandWind(
    f: number,
    vol: number,
    rate: number,
    drift: number,
    dest: AudioNode,
    q = 1.25
  ): BandVoice | null {
    if (!ctx || !noiseBuf) return null
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    const g = ctx.createGain()
    g.gain.value = vol
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.value = f
    filt.Q.value = q
    if (drift > 0) {
      const lfo = ctx.createOscillator()
      lfo.frequency.value = rate
      const amp = ctx.createGain()
      amp.gain.value = drift
      lfo.connect(amp).connect(filt.frequency)
      lfo.start()
    }
    src.connect(filt).connect(g).connect(dest)
    src.start(0, rate * 17)
    return { filter: filt, gain: g, baseFreq: f, baseGain: vol }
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
    g.gain.linearRampToValueAtTime(Math.min(0.95, vol), t + 0.005)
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

  // Door chime (opening, two tones up) / closing warning (three beeps),
  // panned and distance-scaled with the train that owns the doors.
  function doorTone(voice: TrainVoice, opening: boolean, dist: number) {
    if (!ctx || muted) return
    const vol = 0.16 * (7 / (5 + dist))
    if (vol < 0.004) return
    const now = ctx.currentTime
    const notes = opening
      ? [
          [880, 0],
          [1318.5, 0.16]
        ]
      : [
          [1568, 0],
          [1568, 0.22],
          [1568, 0.44]
        ]
    for (const [freq, lag] of notes) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0.0001, now + lag)
      g.gain.linearRampToValueAtTime(vol, now + lag + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + lag + (opening ? 0.34 : 0.16))
      osc.connect(g).connect(voice.panner)
      osc.start(now + lag)
      osc.stop(now + lag + 0.4)
    }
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

    // One spatial voice per direction: rolling-noise bands whose spectrum
    // and gain follow speed, plus brake squeal and VVVF traction bands.
    voices = trainAcoustics.map(() => {
      const bus = ctx!.createGain()
      bus.gain.value = 0
      const panner = ctx!.createStereoPanner()
      bus.connect(panner).connect(cityBus!)
      const bands = [
        addBandWind(92, 1.35, 0.15, 8, bus, 0.85)!,
        addBandWind(340, 0.42, 0.21, 18, bus, 0.85)!,
        addBandWind(1320, 0.11, 0.12, 40, bus, 0.85)!
      ]
      const squeal = addBandWind(2550, 0, 0.31, 0, bus, 9)!
      const traction = addBandWind(760, 0, 0.27, 0, bus, 6)!
      return { bus, panner, bands, squeal, traction, prevAxleZ: [], prevDoor: 0, wasPresent: false }
    })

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
      const w = Math.max(0, Math.min(1, water))
      impact(master, 172, 0, (0.62 - 0.22 * w) * v, 0.2, 3)
      if (w > 0.02) {
        // Multi-band water splash transient
        impact(canopyBus!, 1450, 0.01, 0.28 * w * v, 0.22, 1.4)
        impact(canopyBus!, 3800, 0.025, 0.18 * w * v, 0.16, 2.2)
      }
      const dry = v * (1 - w)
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
      if (!ctx || !cityBus || !canopyBus || !humBus || ctx.state !== 'running') return
      if (transit.future !== wasFuture) {
        wasFuture = transit.future
        triggerChime(transit.future)
      }
      const a = transit.age.value
      const fade = a * a * (3 - 2 * a)
      cityBus.gain.setTargetAtTime(1 - fade, ctx.currentTime, 0.05)
      canopyBus.gain.setTargetAtTime(fade, ctx.currentTime, 0.08)

      if (fade > 0.82 && ctx.currentTime >= nextBird) birdsong()

      // Station sign hum near the suspended PID boards
      // (x=-2.15 / -14.65, z=-40/-4/36 in station.ts anchors).
      let dHum = Infinity
      for (const sx of [-2.15, -14.65]) {
        for (const sz of [-40, -4, 36]) {
          dHum = Math.min(dHum, (z - sz) ** 2 + (x - sx) ** 2)
        }
      }
      humBus.gain.setTargetAtTime(0.001 + 0.015 / (1 + dHum * 0.2), ctx.currentTime, 0.16)

      // Trains: gain/spectrum from speed, pan/distance from the actual
      // track and body segment, mild Doppler from radial velocity.
      // The slab track is continuous welded rail, so there is no
      // clickety-clack; instead each bogie thumps as it passes the
      // listener and axles clack over the station-throat expansion
      // joints at z=+-68.
      trainAcoustics.forEach((ac, i) => {
        const voice = voices[i]
        if (!voice) return
        if (!ac.present || fade > 0.98) {
          voice.bus.gain.setTargetAtTime(0, ctx!.currentTime, 0.08)
          voice.prevAxleZ = []
          voice.prevDoor = ac.doorOpen
          voice.wasPresent = false
          return
        }
        const halfLen = 30
        const nearestZ = Math.max(ac.centerZ - halfLen, Math.min(ac.centerZ + halfLen, z))
        const dx = ac.x - x
        const dz = nearestZ - z
        const dist = Math.hypot(dx, dz)
        const sf = trainSpeedFactor(ac.speed)
        const closing = dist > 0.01 ? -(ac.dirSign * ac.speed * dz) / dist : 0
        const doppler = Math.max(0.9, Math.min(1.1, 343 / (343 - closing)))
        const spectrum = 0.72 + 0.55 * sf

        voice.panner.pan.setTargetAtTime(stereoPan(dx, dz, yaw), ctx!.currentTime, 0.05)
        voice.bus.gain.setTargetAtTime(
          trainVoiceGain(ac.speed, dist, true) * (1 - fade),
          ctx!.currentTime,
          0.08
        )
        const bandMix = [1, 0.35 + 0.65 * sf, 0.1 + 0.9 * sf]
        voice.bands.forEach((band, bi) => {
          band.filter.frequency.setTargetAtTime(band.baseFreq * spectrum * doppler, ctx!.currentTime, 0.09)
          band.gain.gain.setTargetAtTime(band.baseGain * bandMix[bi], ctx!.currentTime, 0.09)
        })
        const braking = ac.acceleration < -0.45 && ac.speed > 2.5 && ac.speed < 16
        voice.squeal.gain.gain.setTargetAtTime(
          braking ? 0.055 * Math.min(1, -ac.acceleration / 0.85) : 0,
          ctx!.currentTime,
          0.12
        )
        voice.squeal.filter.frequency.setTargetAtTime(2550 * doppler, ctx!.currentTime, 0.12)
        const motoring = ac.acceleration > 0.25 && ac.speed > 0.5
        voice.traction.gain.gain.setTargetAtTime(
          motoring ? 0.05 * Math.min(1, ac.acceleration / 0.95) : 0,
          ctx!.currentTime,
          0.12
        )
        voice.traction.filter.frequency.setTargetAtTime(
          (620 + 38 * ac.speed) * doppler,
          ctx!.currentTime,
          0.12
        )

        if (voice.wasPresent && ac.phase === 'dwelling' && fade < 0.5) {
          if (voice.prevDoor <= 0.02 && ac.doorOpen > 0.02) doorTone(voice, true, dist)
          if (voice.prevDoor >= 0.98 && ac.doorOpen < 0.98) doorTone(voice, false, dist)
        }

        const axleZ = ac.axleOffsetsZ.map(off => ac.centerZ + ac.dirSign * off)
        if (voice.wasPresent && ac.speed > 2 && fade < 0.5 && !muted) {
          axleZ.forEach((az, ai) => {
            const prev = voice.prevAxleZ[ai]
            if (prev === undefined || Math.abs(az - prev) > 2.5) return
            const crossed = (a: number, b: number, at: number) =>
              (a - at) * (b - at) < 0 || (b === at && a !== at)
            if (Math.abs(dx) < 9 && crossed(prev, az, z)) {
              impact(voice.panner, 180, dist / 343, (0.5 * sf) / (1 + dist * 0.35), 0.16, 4)
            }
            for (const joint of [-68, 68]) {
              if (crossed(prev, az, joint)) {
                const jointDist = Math.hypot(dx, joint - z)
                impact(voice.panner, 1500, jointDist / 343, (0.2 * sf) / (1 + jointDist * 0.2), 0.07, 6)
                impact(voice.panner, 240, jointDist / 343, (0.3 * sf) / (1 + jointDist * 0.2), 0.12, 5)
              }
            }
          })
        }
        voice.prevAxleZ = axleZ
        voice.prevDoor = ac.doorOpen
        voice.wasPresent = true
      })
    }
  }
}
