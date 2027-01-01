import { sky } from './dragon'
import { rainSound } from './rain-sound'
import { drawTraveller } from './travellers'
import { atmosphere, rain, firelight } from './weather'

type Pen = CanvasRenderingContext2D

// Project the two companions along the causeway. Their angular size and
// screen velocity both decrease with distance. They vanish into the gate
// instead of teleporting back onto the bridge at the end of a short loop.
function causeway(c: Pen, seconds: number, phone: boolean) {
  const duration = phone ? 51 : 48
  if (seconds >= duration) return
  const z = 1 / (1 + seconds * 0.039)
  const progress = (1 - z) / (1 - 1 / (1 + duration * 0.039))
  const centre = (phone ? 715 : 1295) + (phone ? 81 : 91) * progress
  const height = (phone ? 56 : 48) * z
  const y = (phone ? 820 : 653) - (phone ? 70 : 54) * progress
  const heading = (phone ? 0.124 : 0.2) + 0.063 * Math.sin(Math.PI * progress)
  for (let k = 0; k < 2; k++) {
    const cadence = k === 0 ? 0.692 : 0.711
    const phase = seconds * cadence + k * 0.38
    c.save()
    const side = (k - 0.5) * height * 0.52
    c.translate(centre + side + 0.68 * Math.sin(seconds * 0.73 + k), y + (k - 0.5) * 1.15)
    const scale = (height * (k === 0 ? 1.023 : 0.975)) / 48
    c.scale(scale, scale)
    c.globalAlpha = Math.min(1, (duration - seconds) * 0.57) * (0.88 + 0.12 * z)
    drawTraveller(c, phase, k, heading)
    c.restore()
  }
}

export function mountArrival(canvas: HTMLCanvasElement, portrait: MediaQueryList) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const c = ctx
  const root = document.documentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const audio = rainSound()
  const clouds = atmosphere(),
    drops = rain(),
    flight = sky()
  let now = 0,
    last = -1,
    frame = 0
  let entered = 0
  let audioUnlocked = false,
    onscreen = true,
    stopped = false
  const active = () => !stopped && onscreen && !document.hidden && root.dataset.mode !== 'read' && root.dataset.crossing !== 'bridge'
  const paused = () => reduced.matches || root.dataset.motion === 'off'
  const render = () => {
    const phone = portrait.matches
    const w = phone ? 898 : 1672,
      h = phone ? 1751 : 941
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    firelight(c, now, phone)
    flight.render(c, now, phone)
    clouds(c, now, phone)
    causeway(c, now - entered, phone)
    drops(c, now, phone)
  }
  function animate(ms: number) {
    if (!active() || paused()) return
    if (last < 0 || ms - last >= 1000 / 30 - 0.9) {
      const delta = last < 0 ? 0 : ms - last
      now += Math.min(0.12, delta * 0.001)
      last = ms
      render()
    }
    frame = requestAnimationFrame(animate)
  }
  function muted() {
    return !active() || root.dataset.sound !== 'on'
  }
  function playOnGesture() {
    if (muted() || audioUnlocked) return
    audioUnlocked = true
    audio.play()
  }
  function sync() {
    cancelAnimationFrame(frame)
    last = -1
    if (root.dataset.sound !== 'on') audioUnlocked = false
    if (muted()) audio.stop()
    else if (audioUnlocked) audio.play()
    if (!active()) return
    render()
    if (!paused()) frame = requestAnimationFrame(animate)
  }
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const scale = Math.min(
      2.5,
      Math.max(1.25, devicePixelRatio || 1),
      Math.sqrt(2350000 / (canvas.clientWidth * canvas.clientHeight)),
    )
    canvas.width = Math.round(canvas.clientWidth * scale)
    canvas.height = Math.round(canvas.clientHeight * scale)
    sync()
  }
  function call() {
    if (!active() || paused()) return
    flight.call(now)
    if (now - entered > 52) entered = now
  }
  const visibility = new IntersectionObserver((entries) => {
    const inView = entries.some((entry) => entry.isIntersecting)
    if (inView === onscreen) return
    onscreen = inView
    if (inView && now - entered > 52) entered = now
    sync()
  })
  const layout = new ResizeObserver(resize)
  const prefs = new MutationObserver(sync)
  layout.observe(canvas)
  visibility.observe(canvas.closest('.gate')!)
  prefs.observe(root, { attributes: true, attributeFilter: ['data-motion', 'data-mode', 'data-sound','data-crossing'] })
  reduced.addEventListener('change', sync)
  portrait.addEventListener('change', resize)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('click', playOnGesture)
  window.addEventListener('astra:dragon', call)
  window.addEventListener('astra:secret', call)
  resize()
  return () => {
    stopped = true
    window.removeEventListener('click', playOnGesture)
    audio.end()
    cancelAnimationFrame(frame)
    visibility.disconnect()
    layout.disconnect()
    prefs.disconnect()
    reduced.removeEventListener('change', sync)
    portrait.removeEventListener('change', resize)
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('astra:dragon', call)
    window.removeEventListener('astra:secret', call)
  }
}
