/** A progressive pointer enhancement. No imports, globals at module load or input interception. */
type Wood = 'walnut' | 'ink' | 'crystal'
type Point = { x: number; y: number }
type Tap = Point & { time: number; blank: boolean; target: EventTarget | null }

const palettes = {
  walnut: ['#21130d', '#804220', '#d9a865', '#ffd18a'],
  ink: ['#0d1824', '#2b495a', '#90b4c1', '#99d9ff'],
  crystal: ['#15444b', '#46afae', '#d1fff3', '#74ffdd'],
} as const

/** Call on completed taps only. A cancellation must also break the blank sequence. */
export function createGestureTracker() {
  let last: Tap | undefined
  const stamps: number[] = []
  function reset() {
    last = undefined
    stamps.length = 0
  }
  function tap(current: Tap) {
    if (last && current.time < last.time) reset()
    const double = !!last && last.target === current.target &&
      current.time - last.time <= 340 && Math.hypot(current.x - last.x, current.y - last.y) <= 24
    last = double ? undefined : current
    if (!current.blank) stamps.length = 0
    else {
      while (stamps.length && current.time - stamps[0]! > 1700) stamps.shift()
      stamps.push(current.time)
    }
    const secret = stamps.length === 7
    if (secret) reset()
    return { double, secret }
  }
  return { tap, reset }
}

// The vector origin (10, 18) is the hotspot. The handle can move without moving the tip.
function drawing(material: Wood) {
  const [shadow, wood, grain, light] = palettes[material]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="130" height="36" viewBox="0 0 130 36" fill="none" style="overflow:visible;display:block;width:130px;height:36px">
  <defs>
    <linearGradient id="aw-shaft" x2="0" y2="1">
      <stop stop-color="${shadow}"/><stop offset=".28" stop-color="${grain}"/>
      <stop offset=".48" stop-color="${wood}"/><stop offset=".8" stop-color="${shadow}"/>
      <stop offset="1" stop-color="${wood}"/>
    </linearGradient>
    <linearGradient id="aw-brass" x2="0" y2="1">
      <stop stop-color="#573820"/><stop offset=".16" stop-color="#dea766"/>
      <stop offset=".25" stop-color="#fff4c6"/><stop offset=".38" stop-color="#d39b56"/>
      <stop offset=".65" stop-color="#684020"/><stop offset=".83" stop-color="#332114"/>
      <stop offset="1" stop-color="#be8741"/>
    </linearGradient>
    <radialGradient id="aw-glimmer"><stop stop-color="#fff"/><stop offset=".15" stop-color="${light}" stop-opacity=".94"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
  </defs>
  <g stroke="#35250d" stroke-width=".45" stroke-linejoin="round">
    <path d="M10 18Q14 16.8 23 16.65L76 14.8 80 13.3Q87 12 95 13.65Q103 15 111 13.5Q119 13 119 18Q119 23 111 22.5Q103 21 95 22.35Q87 24 80 22.7L76 21.2 23 19.35Q14 19.2 10 18Z" fill="url(#aw-shaft)"/>
    <g stroke="${grain}" opacity=".54">
      <path d="M23 17.3Q32 16.8 45 17T70 16.2M39 18Q52 18.8 56 18.2T72 17.4M57 19Q66 18 75 19.2M85 14Q98 16.3 105 15.3M84 19Q92 17.2 94 18.2T109 19M90 20.5Q100 19.4 108 20.3"/>
    </g>
    <g fill="url(#aw-brass)">
      <path d="M10 18 20 16.5 16 17.8 22 19.45ZM21 16.5H22V19.5H21Z"/>
      <path d="M58 16Q65 16 68 14.8H73V21.2H68Q65 20 58 20L67 18Z"/>
      <path d="M74 14H77V22H74ZM78 13H81V23H78ZM82 12Q86 11 86 13V23Q86 25 82 24Z"/>
      <path d="M108 13.6H109V22.4H108ZM110 13H112V23H110ZM113 12.6Q121 12 121 18T113 23.4Z"/>
    </g>
    <path d="M89 13.1Q93 17 89 22.9M91 13.1Q95 17 91 22.9M106 13.9Q102 17 106 22.1" stroke="#dfb86c" opacity=".8"/>
    <path d="M94 18 98 17.2 99 14.3 100 17.2 104 18 100 18.8 99 21.7 98 18.8Z" fill="#edc289"/>
    <path d="M114.5 18 117 15.5 119.5 18 117 20.5Z" fill="${light}"/>
    <path d="M114.5 18 117 15.5 117 18Z" fill="white"/>
  </g>
  <circle cx="10" cy="18" r="12" fill="url(#aw-glimmer)"/>
  <path fill="#fffce4" d="M10 10 10.6 17.5 17 18 10.6 18.5 10 26 9.4 18.5 3 18 9.4 17.5Z"/>
  </svg>`
}

const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
const tau = 2 * Math.PI
const isControl = 'a, button, summary, label, [role="button"], [role="link"], [role="menuitem"], [tabindex]:not([tabindex="-1"]), [draggable="true"], [onclick]'
const nativeArea = 'input, textarea, select, option, iframe, video, audio, [contenteditable]:not([contenteditable="false"]), [data-no-wand], dialog, [role="dialog"], pre, code'
const textArea = 'p, h1, h2, h3, h4, h5, h6, blockquote, figcaption, [data-reading], [data-selectable]'

function isBlank(el: Element) {
  if (el.closest(isControl + ', ' + nativeArea + ', ' + textArea)) return false
  if (!el.matches('[data-sky], html, body, main, section, article, aside, header, footer, div, figure')) return false
  return !Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent?.trim())
}

type Mote = Point & {
  kind: 'dust' | 'star' | 'ring' | 'comet' | 'tail' | 'shard'
  birth: number; life: number; vx: number; vy: number; radius: number; color: string
}
function particles(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  const sparks: Mote[] = []
  function clear() {
    if (!sparks.length) return
    sparks.length = 0
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
  }
  function resize() {
    // Limit the backing store even on high-density displays.
    const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(4e6 / Math.max(1, innerWidth * innerHeight)))
    canvas.width = Math.max(1, Math.round(innerWidth * ratio))
    canvas.height = Math.max(1, Math.round(innerHeight * ratio))
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0)
    sparks.length = 0
  }
  function add(kind: Mote['kind'], p: Point, time: number, life: number, radius: number, color: string, vx = 0, vy = 0) {
    if (!ctx) return
    if (sparks.length === 200) sparks.shift()
    sparks.push({ x: p.x, y: p.y, birth: time, life, kind, radius, color, vx, vy })
  }
  function burst(p: Point, time: number, color: string, grand = false) {
    const count = grand ? 46 : 11
    if (grand) add('ring', p, time, 800, 120, color)
    for (let i = 0; i < count; i++) {
      const a = (i + Math.random() * .5) * tau / count
      const reach = grand ? 55 + Math.random() * 115 : 14 + Math.random() * 27
      add(grand ? 'comet' : i % 3 ? 'dust' : 'star', p, time, (grand ? 1000 : 410) * (.7 + Math.random() * .5),
        i % 3 ? .55 + Math.random() * .75 : 2 + Math.random() * 1.45, i % 3 ? color : '#fff4cb',
        Math.cos(a) * reach, Math.sin(a) * reach - reach * .32)
    }
  }
  function draw(time: number) {
    if (!ctx || !sparks.length) return false
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const m = sparks[i]!
      const t = (time - m.birth) / m.life
      if (t >= 1) {
        sparks[i] = sparks[sparks.length - 1]!
        sparks.pop()
        continue
      }
      if (t < 0) continue
      const ease = t * (2 - t)
      const x = m.x + m.vx * ease
      const y = m.y + m.vy * ease + (m.kind === 'comet' ? 86 : m.kind === 'ring' ? 0 : 14) * t * t
      const r = Math.max(.1, m.radius * (1 - t * .85))
      ctx.globalAlpha = (1 - t) * (m.kind === 'ring' ? .6 : 1)
      ctx.fillStyle = ctx.strokeStyle = m.color
      ctx.beginPath()
      if (m.kind === 'tail') {
        ctx.globalAlpha = (1 - t) * .47
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(m.x + m.vx, m.y + m.vy)
        ctx.lineWidth = r
        ctx.stroke()
        continue
      }
      if (m.kind === 'ring') {
        ctx.arc(x, y, ease * m.radius, 0, tau)
        ctx.lineWidth = .85
        ctx.stroke()
        continue
      }
      if (m.kind === 'comet') {
        ctx.moveTo(x - m.vx * .09 * (1 - t), y - (m.vy * (1 - t) + 84 * t) * .09)
        ctx.lineTo(x, y)
        ctx.lineWidth = .85
        ctx.stroke()
        ctx.beginPath()
      }
      if (m.kind === 'star' || (m.kind === 'comet' && m.radius > 2)) {
        for (let k = 0; k < 8; k++) {
          const radius = k % 2 ? r * .28 : r
          ctx.lineTo(x + Math.cos(k * tau / 8) * radius, y + Math.sin(k * tau / 8) * radius)
        }
      } else if (m.kind === 'shard') {
        ctx.moveTo(x + r, y - 1.7 * r)
        ctx.lineTo(x + .66 * r, y + .4 * r)
        ctx.lineTo(x - r, y + 1.7 * r)
        ctx.lineTo(x - .66 * r, y - .4 * r)
      } else ctx.arc(x, y, r, 0, tau)
      ctx.fill()
    }
    return sparks.length > 0
  }
  return { add, burst, clear, resize, draw }
}

/** A very short resonant wooden tap. Audio is created only in a user gesture. */
function sound() {
  let context: AudioContext | undefined
  function play() {
    if (!window.AudioContext) return
    try {
      const c = context ??= new AudioContext()
      if (c.state === 'suspended') void c.resume().catch(() => {})
      const oscillator = c.createOscillator()
      const volume = c.createGain()
      const t = c.currentTime
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(1380, t)
      oscillator.frequency.exponentialRampToValueAtTime(470, t + .07)
      volume.gain.setValueAtTime(.0001, t)
      volume.gain.exponentialRampToValueAtTime(.032, t + .002)
      volume.gain.exponentialRampToValueAtTime(.0001, t + .09)
      oscillator.connect(volume).connect(c.destination)
      oscillator.start(t)
      oscillator.stop(t + .1)
    } catch { /* Sound is optional even when the preference is on. */ }
  }
  function close() {
    if (context) void context.close().catch(() => {})
    context = undefined
  }
  return { play, close }
}

let unmount: (() => void) | undefined

/** Mount one overlay per document after the body exists. The returned function is idempotent. */
export function mountWand(): () => void {
  if (typeof document === 'undefined' || !document.body) return () => {}
  unmount?.()
  const root = document.documentElement
  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  layer.dataset.wandLayer = ''
  layer.style.cssText = 'pointer-events:none;position:fixed;inset:0;z-index:2147483646;overflow:hidden;contain:strict'
  const style = document.createElement('style')
  style.textContent = `
    [data-wand-layer], [data-wand-layer] * { pointer-events:none!important }
    html[data-wand-active],html[data-wand-active] body,html[data-wand-active] body * { cursor:none!important }
  `
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
  const pen = document.createElement('div')
  pen.style.cssText = 'position:absolute;left:0;top:0;width:130px;height:36px;transform-origin:0 0;visibility:hidden;filter:drop-shadow(1px 2px 2px #14090077)'
  layer.append(style, canvas, pen)
  document.body.append(layer)

  const fx = particles(canvas)
  const gestures = createGestureTracker()
  const audio = sound()
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
  const listeners = new AbortController()
  const opts = { capture: true, passive: true, signal: listeners.signal }
  let material: Wood = 'walnut'
  let enabled = false
  let visible = false
  let interactive = false
  let quiet = false
  let raf = 0
  let idleTimer = 0
  let activity = 0
  let lastFrame = 0
  let lastDust = 0
  let lastTap = -Infinity
  let direction = 38
  let sway = 0
  let point: Point = { x: 0, y: 0 }
  let press: (Tap & { id: number; touch: boolean }) | undefined

  const color = () => palettes[material][3]
  function schedule() {
    if (!raf && enabled && !document.hidden) raf = requestAnimationFrame(render)
  }
  function hide() {
    visible = false
    pen.style.visibility = 'hidden'
    root.removeAttribute('data-wand-active')
    clearTimeout(idleTimer)
  }
  function cancel() {
    press = undefined
    gestures.reset()
  }
  function pause() {
    hide()
    cancel()
    cancelAnimationFrame(raf)
    raf = 0
    lastTap = -Infinity
    fx.clear()
  }
  function configure() {
    const { wand, sound, motion, mode } = root.dataset
    const active = mode !== 'read' && wand !== 'off' && motion !== 'off' && !reduced.matches && !root.hasAttribute('data-crossing')
    if (sound !== 'on' || !active) audio.close()
    const selection = wand === 'ink' || wand === 'crystal' ? wand : 'walnut'
    if (!pen.firstChild || selection !== material) {
      material = selection
      pen.innerHTML = drawing(material)
    }
    if (enabled !== active) {
      enabled = active
      if (enabled) fx.resize()
      else {
        pause()
        canvas.width = canvas.height = 1
      }
    }
    layer.hidden = !enabled
  }

  function baseAngle() {
    const angle = point.y > innerHeight - 94 ? -38 : 38
    return point.x > innerWidth - 110 ? 180 - angle : angle
  }
  function render(now: number) {
    raf = 0
    const dt = clamp(now - lastFrame, 1, 50)
    lastFrame = now
    const busy = fx.draw(now)
    if (!visible) {
      if (busy) schedule()
      return
    }
    const idle = Math.max(0, now - activity)
    const drift = clamp((idle - 8000) / 500, 0, 1)
    const dock = clamp((idle - 20000) / 920, 0, 1)
    const docking = dock * dock * (3 - 2 * dock)
    const left = point.x < innerWidth / 2
    const px = point.x + ((left ? 9 : innerWidth - 9) - point.x) * docking
    const py = point.y + (clamp(point.y, 20, innerHeight - 106) - point.y) * docking
    if (dock > 0) root.removeAttribute('data-wand-active')

    // Dampen the shaft independently of the pointer hotspot.
    sway *= Math.exp(-dt / 105)
    const goal = dock > 0 ? (left ? 86 : 94) : baseAngle() + sway
    const delta = ((goal - direction + 540) % 360 + 360) % 360 - 180
    direction += delta * (1 - Math.exp(-dt / 74))
    const hover = drift * (1 - docking) * Math.sin((idle - 8000) * .0026)
    const tapping = clamp((now - lastTap) / 305, 0, 1)
    const tap = Math.sin(tapping * Math.PI * 2) * Math.pow(1 - tapping, 1.35)
    const lift = interactive ? 6 : 0
    const angle = direction + (Math.cos(direction * Math.PI / 180) > 0 ? 1 : -1) * (4 * hover - lift - 17 * tap)
    const scale = (quiet ? .55 : .91) * (1 - .2 * docking - .14 * tap)
    pen.style.transform = `translate3d(${px}px,${py}px,0) rotate(${angle}deg) scale(${scale}) translate(-10px,-18px)`
    pen.style.opacity = String((quiet ? .52 : 1) * (1 - .6 * docking))
    pen.style.visibility = 'visible'

    // No permanent animation loop. Wake after 8s, dock at 20s and stop painting.
    if (busy || Math.abs(delta) > .1 || Math.abs(sway) > .1 || tapping < 1 || (idle >= 8000 && dock < 1)) {
      schedule()
    } else if (idle < 8000 && !idleTimer) {
      idleTimer = window.setTimeout(() => { idleTimer = 0; schedule() }, 8001 - idle)
    }
  }
  function aim(e: PointerEvent, target: Element) {
    if (e.pointerType !== 'mouse' || target.closest(nativeArea)) {
      hide()
      return
    }
    interactive = !!target.closest(isControl)
    quiet = !!target.closest('[data-reading]')
    if ((!interactive && target.closest(textArea)) || (e.buttons && !press)) {
      hide()
      return
    }
    const now = performance.now()
    const dx = e.clientX - point.x
    const dy = e.clientY - point.y
    const distance = Math.hypot(dx, dy)
    point = { x: e.clientX, y: e.clientY }
    if (!visible || now - activity > 20000) {
      direction = baseAngle()
      sway = 0
      visible = true
      root.setAttribute('data-wand-active', '')
    } else {
      const radians = direction * Math.PI / 180
      sway = clamp(sway + (dx * Math.sin(radians) - dy * Math.cos(radians)) * .24, -18, 18)
      if (distance > 8 && distance < 120 && !quiet && now - activity < 50) {
        fx.add('tail', point, now, 150, .88, color(), -dx, -dy)
      }
      if (distance > 3 && distance < 120 && now - lastDust > (quiet ? 145 : 25)) {
        lastDust = now
        fx.add(material === 'crystal' ? 'shard' : 'dust', point, now, quiet ? 180 : 400, quiet ? .48 : .65 + Math.random() * .6,
          color(), (Math.random() - .5) * 8, -Math.random() * 12)
      }
    }
    activity = now
    clearTimeout(idleTimer)
    idleTimer = 0
    schedule()
  }
  function pulse(p: Point, now: number) {
    lastTap = now
    fx.burst(p, now, color())
    if (root.dataset.sound === 'on') audio.play()
    schedule()
  }
  function celebrate(p: Point) {
    const now = performance.now()
    const size = Math.min(180, innerWidth * .24)
    fx.burst(p, now, '#ffda88', true)
    fx.burst({ x: clamp(p.x - size, 40, innerWidth - 40), y: Math.max(45, p.y - 80) }, now + 125, '#91e9dc', true)
    fx.burst({ x: clamp(p.x + size, 40, innerWidth - 40), y: Math.max(60, p.y - 35) }, now + 245, '#f4ae54', true)
    schedule()
  }
  function down(e: PointerEvent) {
    const target = e.target
    if (!enabled || !(target instanceof Element) || !e.isPrimary || e.button !== 0 ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || target.closest(nativeArea) ||
        (!target.closest(isControl) && target.closest(textArea))) {
      cancel()
      hide()
      return
    }
    const touch = e.pointerType !== 'mouse'
    press = {
      time: e.timeStamp, x: e.clientX, y: e.clientY, id: e.pointerId, target, touch,
      blank: isBlank(target) && document.getSelection()?.isCollapsed !== false,
    }
    aim(e, target)
    // Touch feedback waits until a confirmed tap to avoid firing on scroll.
    if (!touch) pulse(press, performance.now())
  }
  function move(e: PointerEvent) {
    if (!enabled || !e.isPrimary || !(e.target instanceof Element)) return
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > (press.touch ? 11 : 7)) cancel()
    aim(e, e.target)
  }
  function up(e: PointerEvent) {
    const start = press
    press = undefined
    if (!start || !enabled || start.id !== e.pointerId || !e.isPrimary || e.button !== 0 ||
        start.target !== e.target || e.timeStamp - start.time > 520 ||
        Math.hypot(e.clientX - start.x, e.clientY - start.y) > (start.touch ? 11 : 7)) {
      cancel()
      return
    }
    const p = { x: e.clientX, y: e.clientY }
    const now = performance.now()
    if (start.touch) pulse(p, now)
    const result = gestures.tap({ ...start, ...p, time: e.timeStamp })
    if (result.double) {
      fx.add('ring', p, now, 540, 66, color())
      fx.add('ring', p, now + 65, 550, 50, '#ffffdc')
    } else fx.add('ring', p, now, 300, 23, color())
    schedule()
    if (result.secret) {
      celebrate(p)
      window.dispatchEvent(new CustomEvent('astra:secret', { detail: p }))
    }
  }

  const observer = new MutationObserver(configure)
  observer.observe(root, { attributes: true, attributeFilter: ['data-wand', 'data-sound', 'data-mode', 'data-motion','data-crossing'] })
  reduced.addEventListener('change', configure, opts)
  window.addEventListener('pointerdown', down, opts)
  window.addEventListener('pointermove', move, opts)
  window.addEventListener('pointerup', up, opts)
  window.addEventListener('pointercancel', pause, opts)
  window.addEventListener('pointerout', e => { if (!e.relatedTarget && e.pointerType === 'mouse') pause() }, opts)
  window.addEventListener('keydown', pause, opts)
  window.addEventListener('blur', pause, { signal: listeners.signal })
  window.addEventListener('scroll', pause, opts)
  window.addEventListener('resize', () => { pause(); if (enabled) fx.resize() }, opts)
  window.addEventListener('pagehide', pause, opts)
  document.addEventListener('visibilitychange', pause, opts)
  window.addEventListener('astra:celebrate', e => {
    if (!enabled || document.hidden) return
    const p = (e as CustomEvent<Point>).detail
    celebrate(p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : { x: innerWidth / 2, y: innerHeight * .45 })
  }, opts)
  configure()

  const dispose = () => {
    if (unmount !== dispose) return
    unmount = undefined
    listeners.abort()
    observer.disconnect()
    pause()
    audio.close()
    layer.remove()
  }
  unmount = dispose
  return dispose
}
