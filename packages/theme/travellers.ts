/**
 * A 48-unit figure seen from behind, looking into the scene. One complete
 * stride advances .78 standing heights. The caller translates to the road
 * beneath the pelvis, scales uniformly and supplies the phase from distance.
 */
type Pen = CanvasRenderingContext2D
const { sin, cos, max, min, PI } = Math
const stride = 48 * 0.78
const stance = 0.6
const ground = 0.125
const tau = 2 * PI
const smooth = (u: number) => u * u * (3 - 2 * u)
const frac = (u: number) => u - Math.floor(u)

function falloff(c: Pen, x: number, y: number, w: number, h: number, alpha: number) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  const g = c.createRadialGradient(0, 0, 0.13, 0, 0, 1)
  g.addColorStop(0, 'rgba(8,13,19,' + alpha + ')')
  g.addColorStop(1, 'rgba(10,16,24,0)')
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

function figure(c: Pen, phase: number, variant: number, heading: number) {
  const turn = sin(heading),
    facing = cos(heading)
  const x = (side: number, depth: number) => side * facing + depth * turn
  const y = (side: number, depth: number, height: number) => ground * (side * turn - depth * facing) - height
  const beat = phase * tau
  const transfer = cos(beat - 1.45)
  const bob = 0.58 * cos(2 * beat - 3.8)
  const sway = 0.88 * transfer
  const hip = 22.7 + bob
  const fill = (color: string | CanvasGradient) => {
    c.fillStyle = color
    c.fill()
  }
  function line(ax: number, ay: number, bx: number, by: number, width: number, color: string) {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = width
    c.moveTo(ax, ay)
    c.lineTo(bx, by)
    c.stroke()
  }
  c.lineCap = 'round'

  function leg(side: number) {
    const p = frac(phase + (side === 1 ? 0 : 0.5))
    const u = max(0, (p - stance) / (1 - stance))
    // Constant reverse travel cancels forward velocity in stance. Swing
    // interpolates one full stride and matches that velocity on touchdown.
    const depth = stride * (stance * 0.5 - p + smooth(u))
    const roll = 0.13 * cos(tau * p) - 0.54 * Math.exp(-(((p - 0.645) / 0.114) ** 2))
    const lift = 3.15 * sin(PI * u) ** 2 * (1 + 0.45 * cos(PI * u))
    const anchor = roll < 0 ? 3.1 : -1.4
    const heel = lift - anchor * sin(roll)
    const z = depth + anchor * (1 - cos(roll))
    const lane = side * (1.53 + 0.34 * sin(PI * u))
    const ankle = heel + 1.52
    const hipZ = 0.75 * side * cos(beat)
    const dz = z - hipZ,
      dy = hip - ankle
    const reach = Math.hypot(dy, dz)
    const bend = Math.sqrt(max(0, 11.6 ** 2 - reach ** 2 * 0.25))
    const kneeZ = (hipZ + z) * 0.5 + (bend * dy) / reach
    const kneeH = (hip + ankle) * 0.5 + (bend * dz) / reach
    const kneeX = side * 1.88 + sway * 0.45
    const kx = x(kneeX, kneeZ),
      ky = y(kneeX, kneeZ, kneeH)
    const ax = x(lane, z),
      ay = y(lane, z, ankle)

    falloff(c, x(lane, z), y(lane, z, 0), 3.85, 1.05, 0.54 / (1 + lift))
    line(x(sway + side * 1.8, hipZ), y(sway + side * 1.8, hipZ, hip), kx, ky, 4, '#181d24')
    line(kx, ky, ax, ay, 2.63, '#141b25')
    line(kx - 0.85, ky, ax - 0.85, ay, 0.48, '#364250')
    const front = z + 3.1 * cos(roll),
      back = z - 1.4 * cos(roll)
    const bx = x(lane, back),
      by = y(lane, back, heel - 1.4 * sin(roll))
    const fx = x(lane, front),
      fy = y(lane, front, heel + 3.1 * sin(roll))
    line(bx, by - 0.72, fx, fy - 0.72, 1.98, '#11151c')
    line(ax, ay - 2.9, bx, by - 1.1, 2.36, '#171a20')
    line(bx - 0.86, by - 1.8, bx - 0.75, by - 0.52, 0.43, '#544c46')
    line(bx - 0.69, by - 0.1, bx + 0.72, by - 0.15, 0.45, '#0a1016')
  }

  // The leg further along the bridge goes behind the supporting leg.
  const far = frac(phase + 0.2) < 0.5 ? 1 : -1
  leg(far)
  leg(-far)

  // The shoulders counter-rotate against the pelvis. Project both ends of
  // each sleeve, so the arm furthest back moves further across the silhouette.
  const torso = 0.64 * sway + x(0, 0.84)
  const top = hip + 17.78
  const swing = cos(beat - 0.24)
  for (const sign of [-1, 1]) {
    const handZ = 1.1 - sign * (variant ? 4.4 : 5.1) * swing
    const shoulderZ = 0.82 - sign * 1.15 * swing
    const shoulderX = sign * (variant ? 5 : 4.56)
    const elbowZ = (handZ + shoulderZ) * 0.5 - 1.57
    const ax = torso + x(shoulderX, shoulderZ - 0.84)
    const ay = y(shoulderX, shoulderZ, top - 1.8)
    const ex = 0.44 * sway + x(sign * 6.35, elbowZ)
    const ey = y(sign * 6.35, elbowZ, top - 9.4)
    const wx = 0.18 * sway + x(sign * 7.27, handZ)
    const wy = y(sign * 7.27, handZ, top - 16.34 + (handZ - shoulderZ) ** 2 * 0.032)
    line(wx, wy, wx + sign * 0.12, wy + 1.81, 1.5, '#272024')
    line(ax, ay, ex, ey, 3.62, '#19222c')
    line(ex, ey, wx, wy, 3.04, '#151d28')
    line(ax + 1.55 * sign, ay, ex + 1.53 * sign, ey, 0.5, sign === 1 ? '#59606a' : '#3c4655')
    line(ex + 1.18 * sign, ey, wx + sign * 1.35, wy, 0.41, '#3b434b')
  }

  // Woven folds follow the shoulders; the rain-heavy fabric at the hem
  // responds later, with a small sideways gust and alternating heel kicks.
  const wind = 0.42 * sin(beat + variant * 0.8 + 0.65 * cos(beat))
  const drift = -0.45 + 0.68 * sin(beat - 1.13) + wind - 2.44 * turn
  const hem = -(variant ? 6.59 : 7.57) - bob * 0.32
  const edge = (variant ? 9.35 : 8.57) * facing + 0.6
  const hipX = sway * 0.8 - 0.83 * turn
  const left = drift - edge,
    right = drift + edge
  const ripple = 0.67 * sin(beat - 0.8)
  c.save()
  c.beginPath()
  c.moveTo(torso - 3.43, -top - 1.2)
  c.bezierCurveTo(torso - 7.1, -top - 0.4, hipX - 5, -30, left, hem - 0.24 - ripple)
  c.bezierCurveTo(left + 2, hem + 0.31 - ripple, drift - 4, hem + 1.22, drift - 0.4, hem + 0.72)
  c.bezierCurveTo(drift + 3, hem + 0.4, drift + 6, hem + 1.47 + ripple, right, hem - 0.66 + ripple)
  c.bezierCurveTo(hipX + 5, -30, torso + 6.55, -top - 0.4, torso + 3.45, -top - 1.2)
  c.closePath()
  const cloth = c.createLinearGradient(0, -top, 0, hem)
  cloth.addColorStop(0, variant ? '#364556' : '#36404b')
  cloth.addColorStop(0.16, variant ? '#202b38' : '#1e2937')
  cloth.addColorStop(0.62, variant ? '#161e2b' : '#121b26')
  cloth.addColorStop(1, variant ? '#222938' : '#1b2330')
  fill(cloth)
  c.clip()
  for (let i = -3; i <= 3; i++) {
    const f = i / 3.44
    const fold = f * edge + drift + 0.41 * sin(beat * 2 + i)
    const shoulder = torso + f * 4.5
    c.beginPath()
    c.moveTo(shoulder - 0.76, -top)
    c.bezierCurveTo(torso + f * 3.31, -35, hipX + f * 4.23, -25, fold - 1.36, hem + 2)
    c.lineTo(fold + 1.55, hem + 2)
    c.bezierCurveTo(hipX + f * 5.44, -25, torso + f * 5.71, -35, shoulder + 0.56, -top)
    fill(i % 2 ? '#060b14a8' : '#080f196e')
    c.beginPath()
    c.moveTo(shoulder + 0.51, -top + 1.2)
    c.bezierCurveTo(torso + f * 5.71, -35, hipX + f * 5.44, -25, fold + 1.55, hem + 2)
    c.strokeStyle = i === 3 ? '#aaa5986b' : '#8295ab45'
    c.lineWidth = i === 3 ? 0.64 : 0.45
    c.stroke()
  }
  c.restore()

  const headX = torso + 0.58 * turn + 0.125 * sin(beat + 0.8)
  const headY = -top - 0.19 * bob
  c.save()
  c.translate(headX, headY)
  c.rotate(0.04 * transfer)
  c.beginPath()
  c.moveTo(-4.42, 0.08)
  c.quadraticCurveTo(-0.9, -2.3, 4.1, -0.03)
  c.quadraticCurveTo(2.5, 4.1, -0.16, 5)
  c.quadraticCurveTo(-3.5, 3.7, -4.42, 0.08)
  fill('#111925')
  line(-3.65, 0.19, -0.52, 3.1, 0.47, '#354351')
  const hair = c.createLinearGradient(-2, -6.4, 0.63, -0.7)
  hair.addColorStop(0, '#9c9d91')
  hair.addColorStop(0.18, variant ? '#4c4540' : '#39383b')
  hair.addColorStop(0.52, variant ? '#2b2421' : '#131820')
  hair.addColorStop(1, '#141820')
  c.beginPath()
  c.moveTo(-2.54, -2)
  c.bezierCurveTo(-3.38, -5.79, -1.55, -7.14, 0.31, -7.14)
  c.bezierCurveTo(2.54, -7.19, 3.34, -4.59, 2.62, -2.08)
  c.lineTo(2.08, 0.08)
  c.quadraticCurveTo(0.19, 0.89, -2.14, -0.24)
  fill(hair)
  line(2.53, -3.45, 2.32, -2.08, 0.59, '#8b6f59')
  c.restore()
}

// Compositing the entire small silhouette at once keeps it opaque within
// itself during a distance fade, and gives us a real source for reflections.
let layer: Pen | null = null
export function drawTraveller(ctx: Pen, phase: number, variant: number, heading: number): void {
  if (!layer && ctx.canvas.ownerDocument) {
    const tile = ctx.canvas.ownerDocument.createElement('canvas')
    tile.width = 128
    tile.height = 224
    layer = tile.getContext('2d')
  }
  ctx.save()
  falloff(ctx, 0, 0.08, 9, 1.66, 0.34)
  if (!layer) {
    figure(ctx, phase, variant, heading)
  } else {
    layer.setTransform(4, 0, 0, 4, 64, 208)
    layer.clearRect(-16, -52, 32, 56)
    figure(layer, phase, variant, heading)
    const alpha = ctx.globalAlpha
    ctx.save()
    ctx.scale(1, -1)
    for (let i = 0; i < 9; i++) {
      const dy = 0.29 + i * 1.67
      const h = 1.48 + 0.25 * cos(i * 4.2)
      const dx = 0.57 * sin(phase * tau + i * 1.87)
      ctx.globalAlpha = alpha * 0.27 * (1 - i / 9) ** 1.4
      ctx.drawImage(layer.canvas, 0, 208 - 4 * (dy + h), 128, 4 * h, -16 + dx, -dy - h, 32, h)
    }
    ctx.restore()
    ctx.drawImage(layer.canvas, -16, -52, 32, 56)
  }
  ctx.restore()
}
