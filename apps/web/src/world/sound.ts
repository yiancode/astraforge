// All sources are local filtered noise. Time is in seconds, distance in metres.
const between = (min: number, max: number) => min + Math.random() * (max - min)
const clamp = (v: number) => Math.max(0, Math.min(1, v))

function noise(context: AudioContext, seconds: number, channels: number) {
  const b = context.createBuffer(channels, Math.ceil(context.sampleRate * seconds), context.sampleRate)
  for (let ch = 0; ch < channels; ch++) {
    const samples = b.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  }
  return b
}

// A few early reflections off the stone walls, then a diffuse, dark tail.
function hallImpulse(context: AudioContext) {
  const rate = context.sampleRate
  const buf = noise(context, 1.45, 2)
  for (let ch = 0; ch < 2; ch++) {
    const samples = buf.getChannelData(ch)
    let low = 0
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate
      low += 0.36 * (samples[i]! - low)
      samples[i] = t < 0.038 ? 0 : low * Math.exp(-4.7 * t) * 0.026
    }
    for (const t of [0.024, 0.042, 0.073, 0.111]) {
      samples[Math.floor(rate * (t + between(0, 0.006)))] = 0.28 * Math.exp(-11 * t)
    }
  }
  return buf
}

function makeMix(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const dry = ctx.createGain()
  dry.connect(master)
  const send = ctx.createGain()
  send.gain.value = 0
  const room = ctx.createConvolver()
  room.normalize = false
  room.buffer = hallImpulse(ctx)
  dry.connect(send).connect(room).connect(master)

  const outside = ctx.createGain()
  outside.connect(master)
  const texture = noise(ctx, 4.82, 2)
  const grain = noise(ctx, 3.21, 1)

  // Uncorrelated layers drift against one another. Local splashes, gusts
  // and footsteps are synthesized independently of these background loops.
  function bed(hz: number, rate: number, volume: number) {
    const source = ctx.createBufferSource()
    source.buffer = texture
    source.loop = true
    source.playbackRate.value = rate
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = hz
    filter.Q.value = -2
    const gain = ctx.createGain()
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(outside)
    source.start(0, between(0, texture.duration))
    return gain.gain
  }
  bed(740, 0.974, 0.165)
  bed(6900, 1.017, 0.025)
  const wind = bed(129, 0.651, 0.18)

  function pulse(
    delay: number,
    hz: number,
    volume: number,
    pan: number,
    attack: number,
    decay: number,
    q = 0,
    endHz = hz,
    openAir = false,
  ) {
    const start = ctx.currentTime + delay
    const end = start + attack + decay
    const src = ctx.createBufferSource()
    src.buffer = grain
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = q ? 'bandpass' : 'lowpass'
    filter.Q.value = q
    filter.frequency.setValueAtTime(hz, start)
    filter.frequency.exponentialRampToValueAtTime(endHz, end)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(volume, start + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, end)
    const position = ctx.createStereoPanner()
    position.pan.value = pan
    src
      .connect(filter)
      .connect(env)
      .connect(position)
      .connect(openAir ? outside : dry)
    src.start(start, between(0, grain.duration))
    src.stop(end)
  }

  let side = 1,
    stride = 0.34,
    dropIn = 0,
    windIn = 0
  let lastDoor: number | undefined
  function tick(dt: number, d: number, speed: number, door: number, previous: number, flight: number) {
    const inside = clamp((d - 33.5) / 5.5)
    const now = ctx.currentTime
    outside.gain.setTargetAtTime(1 - 0.9 * inside, now, 0.15)
    send.gain.setTargetAtTime(0.08 + 0.82 * inside, now, 0.16)
    windIn -= dt
    if (windIn <= 0) {
      windIn = between(1.5, 4.2)
      wind.setTargetAtTime(between(0.12, 0.34), now, 0.93)
    }
    dropIn -= dt
    if (dropIn <= 0 && inside < 0.9) {
      dropIn = between(0.055, 0.38)
      pulse(0, between(860, 4900), between(0.025, 0.095), between(-1, 1), 0.002, 0.081, 2.1, 960, true)
    }
    // Wing pressure before the dive, air displaced overhead and a
    // second downstroke after the glide. Follow the animation clock so
    // pausing the map never sends a queued flap ahead of the creature.
    if (d < 23) {
      const reaches = (t: number) => previous < t && flight >= t
      if (reaches(3.46)) {
        pulse(0, 146, 1.13, 0.54, 0.52, 2.4, 0, 56, true)
        pulse(0.08, 519, 0.39, 0.42, 0.38, 1.42, 0.7, 138, true)
      }
      if (reaches(4.26)) {
        pulse(0, 98, 1.29, 0.13, 0.83, 3.18, 0, 49, true)
        pulse(0.22, 286, 0.38, 0.06, 0.63, 1.86, 1.6, 92, true)
      }
      if (reaches(5.04)) {
        pulse(0, 324, 0.48, -0.44, 0.41, 2.29, 0, 91, true)
        pulse(0.11, 137, 0.94, -0.59, 0.53, 2.58, 0, 64, true)
      }
      if (reaches(6.57)) {
        pulse(0.08, 129, 0.71, -0.78, 0.44, 2.23, 0, 63, true)
        pulse(0.12, 511, 0.24, -0.8, 0.49, 1.57, 0.82, 106, true)
      }
    }
    // Two foot contacts per stride. Speed, not the render clock, drives cadence.
    stride += (Math.abs(speed) * dt) / (0.69 + 0.28 * clamp(Math.abs(speed) / 2.15))
    if (stride >= 1) {
      stride %= 1
      side *= -1
      const pan = side * 0.18
      const force = between(0.75, 1) * (0.52 + 0.48 * clamp(Math.abs(speed) / 1.8))
      pulse(0, between(121, 170), 1.12 * force, pan, 0.007, 0.35, 0, 81)
      pulse(0.017, between(370, 610), 0.41 * force, pan, 0.012, 0.23, 0.92, 213)
      pulse(0.046, between(1700, 3200), force * (0.15 - inside * 0.099), pan, 0.025, 0.26, 0.84, 1300)
    }
    // Avoid replaying the opening noises on a direct jump to the interior.
    if (lastDoor !== undefined && Math.abs(door - lastDoor) < 0.6) {
      if (lastDoor <= 0.01 && door > 0.01) {
        pulse(0, 641, 0.54, -0.13, 0.008, 0.28, 2.4, 348)
        pulse(0.087, 157, 1.21, 0.06, 0.008, 0.46)
        pulse(0.14, 198, 1.13, -0.47, 0.38, 2.38, 4.4, 79)
        pulse(0.28, 152, 0.94, 0.49, 0.46, 2.24, 3.2, 83)
      }
      if (lastDoor < 0.98 && door >= 0.98) pulse(0, 123, 1.08, 0, 0.013, 0.59)
    }
    lastDoor = door
  }
  return { master: master.gain, tick }
}

export class Soundscape {
  private context?: AudioContext
  private mix?: ReturnType<typeof makeMix>
  private elapsed = 0
  private enabled = false
  private release?: number

  enable(active: boolean) {
    this.enabled = active
    window.clearTimeout(this.release)
    if (!active) {
      if (!this.context) return
      this.mix?.master.setTargetAtTime(0, this.context.currentTime, 0.023)
      this.release = window.setTimeout(this.close, 180)
      return
    }
    if (!window.AudioContext) return
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = new AudioContext()
        this.mix = makeMix(this.context)
        document.addEventListener('visibilitychange', this.visibility)
        // iOS may require a fresh gesture after an audio route interruption.
        window.addEventListener('pointerdown', this.resume)
        window.addEventListener('keydown', this.resume)
      }
      this.visibility()
    } catch {
      this.close()
    }
  }

  private resume = () => {
    const ctx = this.context
    if (!ctx || !this.enabled || document.hidden || ctx.state === 'running') return
    void ctx.resume().catch(() => {})
  }

  private visibility = () => {
    const ctx = this.context
    if (!ctx || !this.enabled) return
    if (document.hidden) {
      void ctx.suspend().catch(() => {})
    } else {
      this.resume()
      this.mix?.master.setTargetAtTime(0.56, ctx.currentTime, 0.19)
    }
  }

  update(dt: number, progress: number, speed: number, door: number, flyTime: number) {
    const previous = this.elapsed
    this.elapsed = flyTime
    if (!this.enabled || document.hidden || this.context?.state !== 'running') return
    this.mix?.tick(Math.min(dt, 0.1), progress, speed, door, previous, this.elapsed)
  }

  private close = () => {
    window.clearTimeout(this.release)
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('pointerdown', this.resume)
    window.removeEventListener('keydown', this.resume)
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.mix = undefined
    this.context = undefined
  }

  destroy() {
    this.enabled = false
    this.close()
  }
}
