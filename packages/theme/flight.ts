// Reference space is 1672 × 941. The camera and the moving bank of mist live
// outside this model. The shoulder at (0, 0) is the flight path's anchor.
type Pen = CanvasRenderingContext2D
type Point = [number, number]
const { sin, cos, PI } = Math
const degree = PI / 180

// The short, forceful downstroke is followed by a slower recovery. The wrist
// folds in only on recovery, reducing drag. Both ends ease into a long glide.
function stroke(t: number) {
  const phase = (((t + 10.6) % 11.8) + 11.8) % 11.8
  const f = phase < 3.1 ? phase / 2.55 : (phase - 3.1) / 2.24
  if (f >= 1) return { lift: 0, fold: 0 }
  const ease = (v: number) => 0.5 - 0.5 * cos(PI * v)
  const lift =
    f < 0.26
      ? 36 * ease(f / 0.26)
      : f < 0.61
        ? 36 - 83 * ease((f - 0.26) / 0.35)
        : -47 + 47 * ease((f - 0.61) / 0.39)
  const strength = phase < 3.1 ? 1 : 0.79
  const fold = f < 0.54 ? 0 : sin((PI * (f - 0.54)) / 0.46) ** 2
  return { lift: lift * strength, fold: fold * strength }
}

function wing(c: Pen, t: number, yaw: number, bank: number, side: -1 | 1) {
  const near = side === 1
  const upper = stroke(t)
  const fore = stroke(t - 0.12)
  const hand = stroke(t - 0.3)
  const sweep = cos(yaw)
  const span = side * sin(yaw)

  // Orthographic projection of each bone. The roll of the whole animal is
  // opposite in the two wings, but their muscular effort is in phase.
  const bone = ([x, y]: Point, aft: number, out: number, pitch: number): Point => {
    const a = (pitch + side * bank) * degree
    return [x + aft * sweep + out * span * cos(a), y - out * sin(a)]
  }
  const shoulder: Point = [-4.6 + side * 0.6, 0.5 - side * 0.5]
  const elbow = bone(shoulder, 3.8 + 3 * upper.fold, 10 - 2 * upper.fold, 22 + upper.lift)
  const wrist = bone(elbow, -4.8 - 2 * fore.fold, 14 - 3 * fore.fold, 31 + fore.lift)
  const knuckle = bone(wrist, 14 + 2 * hand.fold, 24 - 3 * hand.fold, 23 + hand.lift)
  const tip = bone(knuckle, 28, 17, -3 + stroke(t - 0.43).lift)
  const outer = bone(wrist, 24 + 3 * hand.fold, 23, -18 + hand.lift)
  const inner = bone(wrist, 8 + 4 * hand.fold, 15, -64 + fore.lift)
  const hip: Point = [5, 3.6]
  const [wx, wy] = wrist
  const [kx, ky] = knuckle
  const [tx, ty] = tip

  c.save()
  // As the far wing turns edge-on, its folded webs disappear behind the torso.
  const incidence = Math.abs(sin((16 - bank + hand.lift) * degree))
  c.globalAlpha *= near ? 1 : 0.12 + 0.62 * incidence
  function leadingEdge() {
    c.beginPath()
    c.moveTo(...shoulder)
    c.quadraticCurveTo(elbow[0] - 2, elbow[1] + 2, ...elbow)
    c.quadraticCurveTo((wx + elbow[0]) / 2 - 0.4, (wy + elbow[1]) / 2, wx, wy)
    c.bezierCurveTo(wx + 3, wy + (ky - wy) * 0.44, kx - 8, ky + (wy - ky) * 0.25, kx, ky)
    c.quadraticCurveTo(kx + 0.46 * (tx - kx), ky + 0.3 * (ky - wy), tx, ty)
  }
  leadingEdge()
  // Three stretched webs. Their free edges bow towards the wrist between
  // each pair of rigid digits. Camber unloads as the wing changes direction.
  let previous: Point = tip
  for (const end of [outer, inner, hip]) {
    const tension = 0.39 + 0.06 * hand.fold
    const x = (previous[0] + end[0]) / 2
    const y = (previous[1] + end[1]) / 2
    c.quadraticCurveTo(x + (wx - x) * tension, y + (wy - y) * tension, ...end)
    previous = end
  }
  c.closePath()
  const light = c.createLinearGradient(...shoulder, tx, ty)
  light.addColorStop(0, 'rgba(60,80,105,0.94)')
  light.addColorStop(0.52, 'rgba(93,110,137,0.72)')
  light.addColorStop(1, 'rgba(126,141,163,0.46)')
  c.fillStyle = light
  c.fill()

  // The leading edge carries the load. The extended fingers taper into
  // translucent membrane rather than forming a continuous dark outline.
  c.fillStyle = 'rgba(52,74,101,0.72)'
  leadingEdge()
  c.quadraticCurveTo(kx + 0.46 * (tx - kx), ky + 0.3 * (ky - wy) + 1.2, kx, ky + 0.9)
  c.quadraticCurveTo(wx + 5, wy + (ky - wy) * 0.5 + 1, wx + 1.6, wy + 1.2)
  c.lineTo(elbow[0] + 1.5, elbow[1] + 0.8)
  c.lineTo(shoulder[0] + 3, shoulder[1] + 1.8)
  c.fill()
  c.beginPath()
  c.moveTo(wx - 0.2, wy + 1)
  c.lineTo(wx - 1.1, wy - 3.2)
  c.lineTo(wx + 1.8, wy)
  c.fill()
  c.fillStyle = 'rgba(52,75,103,0.50)'
  for (const end of [outer, inner]) {
    const x = (wx + end[0]) / 2 + 2
    const y = (wy + end[1]) / 2 - 2
    c.beginPath()
    c.moveTo(wx, wy)
    c.quadraticCurveTo(x, y, ...end)
    c.quadraticCurveTo(x, y + 0.9, wx, wy + 1)
    c.fill()
  }
  c.restore()
}

function body(c: Pen, t: number) {
  const tip = (f: number): Point => [
    2 + 37 * f,
    3.1 + 10 * f ** 1.55 + f * (2.7 * sin(2.1 * t - 4 * f) + 0.07 * stroke(t - f * 0.85).lift),
  ]
  c.fillStyle = '#495e79'
  c.beginPath()
  c.moveTo(1, 1.2)
  for (let i = 1; i <= 18; i++) {
    const [x, y] = tip(i / 18)
    c.lineTo(x, y - 1.6 * (1 - i / 18))
  }
  for (let i = 17; i >= 0; i--) {
    const [x, y] = tip(i / 18)
    c.lineTo(x, y + 1.6 * (1 - i / 18))
  }
  c.fill()

  // A low brow, two swept horns, an arched neck and legs folded under the hip.
  c.beginPath()
  c.moveTo(-29, 4.5)
  c.lineTo(-27.7, 2.2)
  c.lineTo(-25.8, 1.6)
  c.lineTo(-24.2, -0.1)
  c.lineTo(-22.6, -0.2)
  c.lineTo(-20, -3.5)
  c.lineTo(-20.9, -0.5)
  c.lineTo(-16.6, -2.4)
  c.lineTo(-18.9, -0.1)
  c.quadraticCurveTo(-14, -0.6, -10.5, 0.7)
  c.lineTo(-8, -2.4)
  c.lineTo(-8.1, -0.4)
  c.quadraticCurveTo(-2, -4.1, 5.9, 2.1)
  c.lineTo(7.5, 4.3)
  c.lineTo(0.3, 5.5)
  c.lineTo(-0.5, 6.6)
  c.lineTo(2.5, 8.3)
  c.lineTo(-1.4, 7.8)
  c.lineTo(-3, 6.2)
  c.lineTo(-4.6, 6.5)
  c.lineTo(-3, 8.9)
  c.lineTo(-6.9, 7.3)
  c.lineTo(-7.6, 5.6)
  c.bezierCurveTo(-12, 6.4, -14.4, 2.1, -20.9, 3.2)
  c.lineTo(-23.6, 3.4)
  c.lineTo(-27, 4.8)
  c.fill()
}

/** Draw one pose, preserving the caller's transform and atmospheric opacity. */
export function drawFlight(ctx: CanvasRenderingContext2D, t: number, u: number): void {
  const bank = 16 + 7 * sin(5 * (u - 0.38)) + 2.5 * sin(1.34 * t)
  const yaw = (24 + 11 * sin(4 * (u - 0.38)) + 2 * sin(0.75 * t)) * degree
  const effort = stroke(t - 0.25).lift
  ctx.save()
  ctx.translate(0, 0.035 * effort + 0.6 * sin(t * 1.56))
  ctx.rotate(0.029 * sin(t * 1.91) - effort * 0.001)
  wing(ctx, t, yaw, bank, -1)
  body(ctx, t)
  wing(ctx, t, yaw, bank, 1)
  ctx.restore()
}
