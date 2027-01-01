import * as T from 'three'
import { portico } from './portico'
import { Navigation, fieldOfView } from './input'
import { Soundscape } from './sound'
import { createLife } from './life'
import { Workshop, loadMaps, halos } from './atelier'
import { buildBridge } from './bridge'
import { hall } from './hall'
import { atmosphere, wetFloor } from './weather'

function release(scene: T.Scene, retained: T.Texture[] = []) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  scene.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.Sprite) {
      obj.geometry.dispose()
      if (obj instanceof T.InstancedMesh) obj.dispose()
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
    }
  })
  for (const m of materials) {
    if ('map' in m && m.map instanceof T.Texture) textures.add(m.map)
    m.dispose()
  }
  for (const texture of textures) if (!retained.includes(texture)) texture.dispose()
}

export async function startJourney(
  dialog: HTMLDialogElement,
  signal: AbortSignal,
  fail: (e: unknown) => void,
) {
  const root = document.documentElement
  const cn = root.lang.startsWith('zh')
  const el = (selector: string) => dialog.querySelector<HTMLElement>(selector)!
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const canvas = renderer.domElement
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(58, 1, 0.04, 185)
  const sound = new Soundscape()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const muted = () => root.dataset.sound !== 'on'
  const still = () => root.dataset.motion === 'off' || reduced.matches
  const opts = { signal }
  const nav = new Navigation(canvas)
  if (still()) nav.stop()
  let raf = 0,
    started = false,
    floor: ReturnType<typeof wetFloor> | undefined
  const audio = new MutationObserver(() => sound.enable(!muted()))
  audio.observe(root, { attributes: true, attributeFilter: ['data-sound'] })
  sound.enable(!muted())
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf)
      nav.destroy()
      audio.disconnect()
      sound.destroy()
      release(scene)
      floor?.destroy()
      renderer.dispose()
      canvas.remove()
      renderer.forceContextLoss()
    },
    { once: true },
  )
  canvas.addEventListener('webglcontextlost', () => fail(Error('WebGL context lost')), opts)
  canvas.tabIndex = 0
  canvas.setAttribute(
    'aria-label',
    cn
      ? '石桥与城堡。拖动环顾，点地面行走，空格停下，Esc 返回。'
      : 'Drag to look around. Click to walk. Space to stop, Escape to return.',
  )
  el('.journey-view').replaceChildren(canvas)
  const maps = await loadMaps(dialog, renderer, signal)
  if (signal.aborted) return
  signal.addEventListener('abort', () => Object.values(maps).forEach((m) => m.dispose()), {
    once: true,
  })
  scene.background = new T.Color(0x5c6b7c)
  scene.fog = new T.FogExp2(0x8b9fb3, 0.0086)
  scene.add(new T.HemisphereLight(0xfff5db, 0x504334, 1.68))
  const batch = new Workshop(scene, maps),
    light = halos(scene)
  const clouds = atmosphere(scene, maps)
  floor = wetFloor(scene, renderer, maps)
  const door = buildBridge(batch, light)
  const interior = hall(batch, light)
  const life = createLife(scene)
  batch.flush()
  const toggle = el('#walk-toggle'),
    skip = el('#shortcut')
  const stick = el('#stick'),
    disk = el('#stick i')
  const map = document.querySelector<HTMLDialogElement>('#map')!
  let greeted = false,
    oldPhase = '',
    oldAuto: boolean | undefined
  const stage = () => {
    const inside = nav.d > 38.85
    const phase = inside ? 'hall' : nav.d > 28 ? 'gate' : 'bridge'
    if (phase !== oldPhase) {
      oldPhase = phase
      const names = cn
        ? { bridge: '跨湖石桥', gate: '书院大门', hall: '星穹大厅' }
        : { bridge: 'Lake Bridge', gate: 'The Gate', hall: 'Star Hall' }
      el('.journey-place strong').textContent = names[phase]
      dialog.toggleAttribute('data-inside', inside)
      dialog.dataset.place = phase
      if (inside && !greeted) {
        greeted = true
        el('.journey-notice').classList.add('speak')
      }
      oldAuto = undefined
    }
    if (oldAuto !== nav.auto) {
      dialog.toggleAttribute('data-manual', !nav.auto)
      el('#walk-toggle span').textContent = nav.auto
        ? cn
          ? '停下'
          : 'Pause'
        : inside
          ? cn
            ? '书院地图'
            : 'Open map'
          : cn
            ? '自动行走'
            : 'Auto walk'
      oldAuto = nav.auto
    }
  }
  toggle.addEventListener(
    'click',
    () => {
      if (nav.auto) nav.stop()
      else if (nav.d > 38.85) map.showModal()
      else nav.tour()
      if (!map.open) canvas.focus({ preventScroll: true })
    },
    opts,
  )
  skip.addEventListener(
    'click',
    () => {
      nav.skip()
      canvas.focus({ preventScroll: true })
    },
    opts,
  )
  let joystick = -1
  const steer = (e: PointerEvent) => {
    if (joystick !== e.pointerId) return
    const box = stick.getBoundingClientRect()
    const x = e.clientX - box.left - box.width * 0.5,
      y = e.clientY - box.top - box.height * 0.5
    const offset = Math.min(box.width * 0.34, Math.hypot(x, y))
    const k = offset / Math.max(1, Math.hypot(x, y))
    disk.style.transform = 'translate(' + x * k + 'px,' + y * k + 'px)'
    nav.aim((x * k) / (box.width * 0.34), (-y * k) / (box.width * 0.34))
  }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      e.preventDefault()
      joystick = e.pointerId
      stick.setPointerCapture(joystick)
      nav.stop()
      steer(e)
    },
    opts,
  )
  stick.addEventListener('pointermove', steer, opts)
  const reset = () => {
    joystick = -1
    disk.style.transform = ''
    nav.aim(0, 0)
  }
  reset()
  for (const name of ['pointercancel', 'lostpointercapture', 'pointerup'])
    stick.addEventListener(name, reset, opts)
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyM' && !map.open) map.showModal()
    },
    opts,
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      last = 0
    },
    opts,
  )
  reduced.addEventListener(
    'change',
    () => {
      if (still()) nav.stop()
    },
    opts,
  )
  let last = 0,
    elapsed = 0,
    step = 0,
    scale = 1,
    measure = 0,
    frames = 0
  let w = 1,
    h = 1
  let entrance: ReturnType<typeof portico> | undefined
  let openingTime = 0,
    flightTime = 0,
    tracking = 0
  const resize = () => {
    w = canvas.clientWidth || innerWidth
    h = canvas.clientHeight || innerHeight
    cam.aspect = w / h
    cam.fov = nav.fov = fieldOfView(cam.aspect, flightTime, tracking)
    cam.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(1980000 / (w * h))) * scale)
    renderer.setSize(w, h, false)
    entrance?.size()
  }
  const layout = new ResizeObserver(resize)
  layout.observe(canvas)
  signal.addEventListener('abort', () => layout.disconnect(), { once: true })
  resize()
  // The arch is rendered over the distant environment using exactly the
  // same camera. It can retire as soon as the camera passes the pier.
  const retire = () => {
    if (!entrance) return
    release(entrance.bay, Object.values(maps))
    entrance.dispose()
    entrance = undefined
  }
  signal.addEventListener('abort', retire, { once: true })
  if (!still() && nav.auto) {
    entrance = portico(maps, cam)
    dialog.setAttribute('data-approach', '')
  }
  const tick = (now: number) => {
    if (signal.aborted) return
    try {
      const dt = last ? Math.max(0, Math.min((now - last) * 0.001, 0.17)) : 0
      last = now
      if (!document.hidden && !map.open) {
        const animate = !still()
        if (started && animate) elapsed += dt
        if (entrance && (!animate || nav.d > 3)) {
          retire()
        }
        if (entrance && started) openingTime += dt
        const travelling = !entrance || openingTime >= 2.42
        if (started && travelling) nav.update(dt)
        if (animate && travelling) flightTime += dt
        const follow = animate && nav.auto && nav.d < 20 ? 1 : 0
        tracking += (follow - tracking) * (1 - Math.exp(-dt * 3.5))
        const lens = fieldOfView(cam.aspect, flightTime, tracking)
        if (cam.fov !== lens) {
          cam.fov = nav.fov = lens
          cam.updateProjectionMatrix()
        }
        if (!entrance || openingTime > 2.16) {
          if (!dialog.hasAttribute('data-clear')) {
            dialog.setAttribute('data-clear', '')
            root.dataset.crossing = 'bridge'
          }
        }
        if (started && elapsed > 1 && scale > 0.63) {
          frames++
          measure += dt
          if (measure > 1.6) {
            if (frames / measure < 24) {
              scale *= 0.8
              resize()
            }
            frames = measure = 0
          }
        }
        // Match the foot contact interval of the bridge foley. Half a
        // stride from side to side, a much smaller dip on each landing.
        step += (nav.speed * dt * Math.PI * 2) / (0.69 + 0.28 * Math.min(1, nav.speed / 2.15))
        const bob = animate ? Math.min(1, nav.speed / 2.1) : 0
        cam.position.set(
          nav.x + 0.024 * bob * Math.sin(0.5 * step),
          1.64 + 0.012 * bob * Math.sin(step + 0.4),
          -nav.d,
        )
        cam.rotation.set(
          nav.pitch + 0.00084 * bob * Math.sin(step),
          nav.yaw,
          0.00137 * bob * Math.sin(0.5 * step),
          'YXZ',
        )
        if (entrance && openingTime < 3.18) entrance.camera(openingTime)
        else if (entrance) retire()
        if (!entrance && dialog.hasAttribute('data-approach')) dialog.removeAttribute('data-approach')
        // Keep the skyline free of type during the bank, including on short screens.
        const skyward = animate && flightTime > 1.83 && flightTime < 8.4 && nav.d < 20
        if (dialog.hasAttribute('data-skyward') !== skyward)
          dialog.toggleAttribute('data-skyward', skyward)
        stage()
        const sideStep = entrance ? 0.96 * Math.sin(Math.PI * Math.min(1, openingTime / 3.08)) : 0
        sound.update(dt, nav.d, Math.hypot(nav.speed, sideStep), nav.door, flightTime)
        light.update(elapsed)
        door(nav.door)
        clouds(elapsed, cam)
        life(flightTime, nav.d, nav.x, elapsed)
        interior(elapsed, cam)
        floor!.render(cam, elapsed, nav.door, w, h)
        renderer.render(scene, cam)
        entrance?.draw(renderer)
        if (!started) {
          started = true
          dialog.setAttribute('data-running', '')
          canvas.focus({ preventScroll: true })
          last = 0
        }
      }
      raf = requestAnimationFrame(tick)
    } catch (err) {
      fail(err)
    }
  }
  raf = requestAnimationFrame(tick)
}
