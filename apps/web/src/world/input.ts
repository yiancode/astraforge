// Ground coordinates are metres. Distance d increases towards the castle (world -Z).
const nearGate = 34.55
const farGate = 38.85
const passage = 1.94
const walkSpeed = 2.15
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const ease = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}
const width = (d: number) => (d <= nearGate ? 2.46 : d >= farGate ? 6.3 : passage)
const keys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
])

// On a narrow display ease out just enough to hold both ends of the
// banking wing. The pointer hit-test uses the same vertical lens angle.
export function fieldOfView(aspect: number, flight: number, tracking = 0) {
  const home = clamp(59 + (1.48 - aspect) * 17, 56, 80)
  const sky = clamp((Math.atan2(0.439, aspect) * 360) / Math.PI, home, 92)
  // Follow the shoulders through the dive on widescreen. The extra reach
  // eases out before looking down at the keeper. Preserve portrait framing.
  const follow =
    ease((aspect - 1.02) / 0.54) * ease((flight - 2.15) / 2.62) * (1 - ease((flight - 5.84) / 2.39))
  return (
    home -
    14 * tracking * follow +
    (sky - home) * ease((flight - 1.83) / 3.49) * (1 - ease((flight - 6.8) / 3.29))
  )
}

export class Navigation {
  x = 0
  d = 0
  yaw = 0.165
  pitch = 0.132
  fov = 62 // Vertical FOV in degrees, shared with the perspective camera.
  speed = 0
  door = 0
  auto = true

  private canvas: HTMLCanvasElement
  private events = new AbortController()
  private held = new Set<string>()
  private pointer: { id: number; x: number; y: number; moved: boolean } | null = null
  private target: { x: number; d: number } | null = null
  private stickX = 0
  private stickY = 0
  private vx = 0
  private vd = 0
  // The pass runs on the actor clock, not the visitor's travelled distance.
  // Resuming after a pause must never make the eye chase an empty sky.
  private flight = 0
  private opening = false
  private swing = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const options = { signal: this.events.signal }
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          event.altKey ||
          event.metaKey ||
          event.ctrlKey ||
          event.isComposing ||
          event.defaultPrevented
        )
          return
        const el = event.target instanceof Element ? event.target : null
        if (el?.closest('input,textarea,select,[contenteditable=true]')) return
        if (event.code === 'Space' && !el?.closest('button,a,[role=button]')) {
          event.preventDefault()
          this.stop()
        } else if (keys.has(event.code)) {
          event.preventDefault()
          this.takeControl()
          this.held.add(event.code)
        }
      },
      options,
    )
    window.addEventListener('keyup', (e) => this.held.delete(e.code), options)
    window.addEventListener('blur', () => this.release(), options)
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 || this.pointer) return
        e.preventDefault()
        this.takeControl()
        canvas.setPointerCapture(e.pointerId)
        this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
      },
      options,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const p = this.pointer
        if (!p || e.pointerId !== p.id) return
        const dx = e.clientX - p.x
        const dy = e.clientY - p.y
        if (!p.moved && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 6 : 3)) return
        p.moved = true
        const turn = Math.PI / clamp(canvas.clientWidth * 0.72, 240, 850)
        this.yaw -= dx * turn
        this.pitch = clamp(this.pitch - dy * Math.min(turn, 0.005), -1.22, 1.28)
        p.x = e.clientX
        p.y = e.clientY
      },
      options,
    )
    canvas.addEventListener(
      'pointerup',
      (e) => {
        if (this.pointer?.id !== e.pointerId) return
        if (!this.pointer.moved) this.walkTo(e.clientX, e.clientY)
        this.pointer = null
      },
      options,
    )
    const cancel = (e: PointerEvent) => {
      if (this.pointer?.id === e.pointerId) this.pointer = null
    }
    canvas.addEventListener('pointercancel', cancel, options)
    canvas.addEventListener('lostpointercapture', cancel, options)
  }

  private takeControl() {
    this.auto = false
    this.target = null
  }

  private release() {
    this.held.clear()
    this.stickX = this.stickY = this.vx = this.vd = this.speed = 0
    if (this.pointer && this.canvas.hasPointerCapture(this.pointer.id))
      this.canvas.releasePointerCapture(this.pointer.id)
    this.pointer = null
  }

  stop() {
    this.takeControl()
    this.release()
  }

  destroy() {
    this.events.abort()
    this.stop()
  }

  tour() {
    this.stop()
    this.auto = true
  }

  skip() {
    this.stop()
    this.d = 40
    this.x = this.yaw = 0
    this.pitch = 0.18
    this.door = this.swing = 1
    this.opening = true
  }

  aim(x: number, y: number) {
    this.stickX = clamp(x, -1, 1)
    this.stickY = clamp(y, -1, 1)
    if (this.stickX || this.stickY) this.takeControl()
  }

  private walkTo(px: number, py: number) {
    // Project a ray through the pointer, first pitching it up, then turning about Y.
    const rect = this.canvas.getBoundingClientRect()
    const unit = (2 * Math.tan((this.fov * Math.PI) / 360)) / rect.height
    const right = (px - rect.left - rect.width / 2) * unit
    const up = (rect.top + rect.height / 2 - py) * unit
    const vertical = up * Math.cos(this.pitch) + Math.sin(this.pitch)
    const forward = Math.cos(this.pitch) - up * Math.sin(this.pitch)
    const dx = right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)
    const dd = right * Math.sin(this.yaw) + forward * Math.cos(this.yaw)
    const gate = (36 - this.d) / dd
    const hitY = 1.64 + gate * vertical
    if (gate > 0 && Math.abs(this.x + gate * dx) < 2.4 && hitY >= 0 && hitY < 6) {
      this.target = { x: 0, d: dd > 0 ? 40 : 33 }
    } else if (vertical < -0.001) {
      const distance = -1.64 / vertical
      const d = clamp(this.d + dd * distance, -1.2, 52)
      const x = clamp(this.x + dx * distance, -width(d), width(d))
      this.target = { x, d }
    }
  }

  update(dt: number) {
    // Split long frames so an inactive tab cannot step through a closed door.
    let left = clamp(dt, 0, 0.2)
    while (left > 0) {
      const step = Math.min(left, 1 / 30)
      this.flight += step
      this.move(step)
      left -= step
    }
  }

  private move(dt: number) {
    if (this.d >= 30.5) this.opening = true
    if (this.d < 28) this.opening = false
    this.swing = clamp(this.swing + (this.opening ? dt : -dt) / 2.2, 0, 1)
    this.door = ease(this.swing)

    let vx = 0,
      vd = 0
    if (this.auto || this.target) {
      let x = this.target?.x ?? 0
      let d = this.target?.d ?? 42
      // When starting beside a wall, walk to the mouth of the passage first.
      // A straight line to the destination could otherwise cross a corner.
      if (this.d <= nearGate && d > nearGate && Math.abs(this.x) > 1.5) {
        x = 0
        d = nearGate
      } else if (this.d >= farGate && d < farGate && Math.abs(this.x) > 1.5) {
        x = 0
        d = farGate
      } else if (Math.abs(x) > passage) {
        if (this.d < farGate && d >= farGate) {
          x = 0
          d = farGate + 0.12
        } else if (this.d > nearGate && d <= nearGate) {
          x = 0
          d = nearGate - 0.12
        }
      }
      const distance = Math.hypot(x - this.x, d - this.d)
      let rate = Math.min(this.auto ? 1.6 : 3.5, walkSpeed / Math.max(0.01, distance))
      if (this.auto) {
        const angle = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw))
        const d0 = this.d
        const t = this.flight
        // Pick up the silhouette to the right, follow the bank across the
        // skylight, then let the keeper's lantern lead the eye to the doors.
        const pass = ease((t - 0.64) / 3.55) * (1 - ease((t - 5.78) / 3.88))
        const narrow = ease((this.fov - 63) / 12)
        const widePan = -0.426 + 1.06 * ease((t - 3.47) / 2.94)
        const tightPan =
          -0.523 +
          1.424 * ease((t - 3.74) / 2.85) +
          0.119 * ease((t - 5.04) / 0.67) * (1 - ease((t - 5.91) / 1.08))
        const turn = widePan + (tightPan - widePan) * narrow
        const keeper = ease((d0 - 23.5) / 5.35) * (1 - ease((d0 - 29.55) / 3.47))
        const lead = 0.165 * (1 - ease(d0 / 5.68)) + pass * turn + (0.732 + 0.092 * narrow) * keeper
        this.yaw = angle - clamp((angle - lead) * 4, -2.25, 2.25) * dt
        const gaze =
          0.093 +
          0.039 * (1 - ease(d0 / 4)) +
          0.086 * ease((56 - this.fov) / 14) * Math.exp(-(((t - 4.96) / 0.58) ** 2)) +
          pass * (0.687 + 0.208 * ease((t - 3.71) / 2.13) - 0.046 * narrow) -
          (0.381 - 0.075 * narrow) * ease((d0 - 18.67) / 6.83) * (1 - ease((d0 - 29.35) / 3.14)) +
          0.093 * ease((d0 - 29.7) / 3.3) +
          0.092 * ease((d0 - 36) / 5.3)
        this.pitch += (gaze - this.pitch) * (1 - Math.exp(-3.4 * dt))
        rate *= 1 - ease((Math.abs(angle) - 0.92) / 0.92)
        // A few shorter steps as we pass the lamp. Leave the centre lane
        // free so the keeper can take a final step to the parapet.
        rate *= 1 - 0.364 * ease((d0 - 25) / 3.6) * (1 - ease((d0 - 31.25) / 4.26))
        if (d0 >= 0 && d0 < 33 && Math.abs(this.x) < 1.2) {
          const line =
            -0.36 * ease(d0 / 7) +
            0.61 * ease((d0 - 7) / 11) -
            0.68 * ease((d0 - 19.5) / 8.85) +
            0.43 * ease((d0 - 28.35) / 4.42)
          vx = clamp((line - this.x) * 1.15, -0.28, 0.28)
        }
      }
      if (!vx) vx = (x - this.x) * rate
      vd = (d - this.d) * rate
      if (distance < 0.025 && (!this.auto || Math.abs(this.yaw) < 0.03)) this.takeControl()
    } else {
      const k = this.held
      this.yaw += (Number(k.has('ArrowLeft')) - Number(k.has('ArrowRight'))) * dt * 1.74
      const right = this.stickX + Number(k.has('KeyD')) - Number(k.has('KeyA'))
      const straight =
        this.stickY +
        Number(k.has('KeyW') || k.has('ArrowUp')) -
        Number(k.has('KeyS') || k.has('ArrowDown'))
      const rate = walkSpeed / Math.max(1, Math.hypot(right, straight))
      vx = rate * (right * Math.cos(this.yaw) - straight * Math.sin(this.yaw))
      vd = rate * (straight * Math.cos(this.yaw) + right * Math.sin(this.yaw))
    }
    const response = 1 - Math.exp(-(this.auto ? 4 : 12) * dt)
    this.vx += (vx - this.vx) * response
    this.vd += (vd - this.vd) * response
    const limit = width(this.d)
    const x = clamp(this.x + this.vx * dt, -limit, limit)
    let d = clamp(this.d + this.vd * dt, -1.2, 52)
    if (Math.abs(x) > passage) {
      if (this.d <= nearGate) d = Math.min(d, nearGate)
      if (this.d >= farGate) d = Math.max(d, farGate)
    }
    if (this.door < 0.99 && this.d < 36) d = Math.min(d, 35.55)
    this.speed = Math.hypot(x - this.x, d - this.d) / dt
    this.x = x
    this.d = d
  }
}
