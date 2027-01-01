/** A short stereo bed of filtered rain and individual stone impacts.
 * Only constructed on a user gesture while the sound preference is on. */
export function rainSound() {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  let release: number | undefined
  function end() {
    if (!context) return
    void context.close().catch(() => {})
    context = undefined
    master = undefined
  }
  function play() {
    if (!window.AudioContext) return
    try {
      clearTimeout(release)
      if (!context) {
        const audio = (context = new AudioContext())
        const rate = audio.sampleRate
        master = audio.createGain()
        master.gain.value = 0
        master.connect(audio.destination)
        const buffer = audio.createBuffer(2, rate * 9, rate)
        for (let channel = 0; channel < 2; channel++) {
          const data = buffer.getChannelData(channel)
          let low = 0,
            mid = 0
          for (let i = 0; i < data.length; i++) {
            const white = Math.random() * 2 - 1
            low += 0.017 * (white - low)
            mid += 0.24 * (white - mid)
            data[i] =
              (low * 0.96 + mid * 0.21 + white * 0.021) *
              (0.89 + 0.11 * Math.sin((2 * Math.PI * i) / data.length))
          }
          for (let n = 0; n < 840; n++) {
            const start = Math.floor(data.length * Math.random())
            const gain = 0.015 + 0.22 * Math.random() ** 9
            const decay = rate * (0.001 + 0.006 * Math.random())
            const hz = 1100 + Math.random() * 2750
            for (let i = 0; i < decay * 5; i++) {
              const k = (start + i) % data.length
              const pulse = Math.min(1, i / 16) * Math.exp(-i / decay)
              data[k] =
                data[k]! +
                gain * pulse * (0.7 * (Math.random() * 2 - 1) + 0.3 * Math.sin((2 * Math.PI * hz * i) / rate))
            }
          }
        }
        const src = audio.createBufferSource()
        src.buffer = buffer
        src.loop = true
        src.connect(master)
        src.start()
      }
      void context.resume().catch(end)
      master!.gain.setTargetAtTime(0.17, context.currentTime, 0.34)
    } catch {
      end()
    }
  }
  function stop() {
    if (!context || !master) return
    master.gain.setTargetAtTime(0, context.currentTime, 0.045)
    clearTimeout(release)
    release = window.setTimeout(end, 330)
  }
  return { play, stop, end }
}
