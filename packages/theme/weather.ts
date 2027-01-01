type Pen = CanvasRenderingContext2D
const { sin, cos, floor, max, min, PI } = Math
const clamp = (v: number) => max(0, min(1, v))
const curve = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const hash = (n: number) => {
  const v = sin(n * 0.217 + 8.44) * 3914.1879
  return v - floor(v)
}

// Generate textured, feathered banks of mist once. Each octave has its own
// wind shear. No pixels are sampled or displaced from the background plate.
function mistTile(seed: number) {
  const tile = document.createElement('canvas')
  const w = (tile.width = 384),
    h = (tile.height = 128)
  const ctx = tile.getContext('2d')!
  const raster = ctx.createImageData(w, h)
  const density = new Float32Array(w * h)
  for (let size = 64; size >= 2; size /= 2) {
    const row = 1 + w / size
    const heights = Float32Array.from(
      { length: row * (1 + h / size) },
      (_, i) => hash(seed + i + size * 315) - 0.5,
    )
    for (let y = 0; y < h; y++) {
      const v = curve((y % size) / size)
      for (let x = 0; x < w; x++) {
        const i = floor(y / size) * row + floor(x / size)
        const u = curve((x % size) / size)
        const top = heights[i]! * (1 - u) + heights[i + 1]! * u
        const bottom = heights[i + row]! * (1 - u) + heights[i + row + 1]! * u
        density[x + w * y] = density[x + w * y]! + (top + (bottom - top) * v) * Math.sqrt(size / 64)
      }
    }
  }
  for (let i = 0; i < density.length; i++) {
    const x = (i % w) / w - 0.5,
      y = floor(i / w) / h - 0.5
    const n = density[i]!
    const d = curve(1 - 3.92 * (x * x + (y + 0.08 * n) ** 2))
    const k = i * 4
    raster.data[k] = 178 + 22 * n
    raster.data[k + 1] = 194 + 18 * n
    raster.data[k + 2] = 213 + 12 * n
    raster.data[k + 3] = 255 * d * curve(0.43 + 0.75 * n)
  }
  ctx.putImageData(raster, 0, 0)
  return tile
}

export function atmosphere() {
  const wisps = [mistTile(827), mistTile(975), mistTile(219)]
  return (c: Pen, t: number, mobile: boolean) => {
    c.save()
    const bank = (
      x: number,
      y: number,
      w: number,
      h: number,
      speed: number,
      alpha: number,
      offset: number,
      tilt = 0,
    ) => {
      for (let i = 0; i < 3; i++) {
        const v = ((t * speed) / w + offset + i / 3) % 1
        const r = (i + 2) * 0.25
        c.save()
        c.translate(x + w * (v - 0.5), y + sin(v * PI * 2 + offset * 7) * h * 0.077)
        c.rotate(tilt)
        c.globalAlpha = alpha * sin(PI * v) ** 2
        c.drawImage(wisps[i]!, (-w * r) / 2, (-h * r) / 2, w * r, h * r)
        c.restore()
      }
    }
    if (mobile) {
      bank(416, 516, 640, 190, 13, 0.42, 0.32, 0.13)
      bank(388, 576, 620, 107, 17, 0.27, 0.87, -0.1)
      bank(356, 852, 500, 68, 7, 0.21, 0.38)
      bank(483, 363, 770, 148, 21, 0.61, 0.26, -0.12)
      bank(365, 297, 505, 139, 14, 0.42, 0.83, 0.16)
      bank(559, 702, 462, 91, 8, 0.2, 0.31, -0.12)
    } else {
      bank(699, 320, 749, 158, 13, 0.43, 0.34, 0.14)
      bank(660, 374, 645, 91, 17, 0.3, 0.71, -0.16)
      bank(529, 727, 493, 53, 7, 0.22, 0.38)
      bank(870, 219, 744, 122, 21, 0.59, 0.26, -0.06)
      bank(758, 146, 549, 141, 14, 0.4, 0.83, 0.16)
      bank(1050, 510, 522, 114, 8, 0.23, 0.31, -0.1)
    }
    // Warm air rising out of the chimney and turning downwind.
    const stack = mobile ? [753, 513] : [1337, 303]
    for (let i = 0; i < 7; i++) {
      const p = (0.135 * t + i / 7) % 1
      const w = 37 + p * 100
      c.globalAlpha = 0.45 * curve(p * 8) * curve(1.6 - 1.63 * p)
      c.drawImage(
        wisps[i % 3]!,
        stack[0]! + p * p * 83 + sin(t + p * 11) * 4 - w * 0.5,
        stack[1]! - 103 * p - w * 0.3,
        w,
        w * 0.62,
      )
    }
    c.restore()
  }
}

function glow(c: Pen, x: number, y: number, r: number, s: number, a: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(r, s)
  c.globalAlpha = clamp(a)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}
const widescreen: [number, number, number][] = [
  [1038, 610, 27],
  [1184, 618, 13],
  [1281, 557, 17],
  [1382, 597, 8],
  [1165, 552, 16],
  [1146, 234, 16],
  [1147, 286, 19],
  [1255, 324, 16],
  [907, 441, 15],
  [1009, 443, 13],
  [842, 458, 14],
  [1214, 484, 23],
  [1288, 466, 65],
  [1399, 473, 21],
  [1437, 463, 18],
  [1354, 514, 24],
]
const handset: [number, number, number][] = [
  [508, 782, 26],
  [633, 778, 16],
  [717, 714, 15],
  [762, 729, 11],
  [803, 738, 9],
  [639, 458, 19],
  [716, 533, 16],
  [417, 637, 17],
  [462, 622, 15],
  [535, 624, 11],
  [677, 650, 17],
  [721, 640, 56],
  [796, 644, 21],
  [638, 498, 16],
  [636, 709, 14],
  [761, 675, 15],
]

export function firelight(c: Pen, t: number, phone: boolean) {
  const x = phone ? 127 : 182,
    y = phone ? 508 : 286
  const breeze = sin(2.9 * t) + 0.35 * sin(10.2 * t + 0.72) + 0.24 * cos(16.4 * t)
  const f = 0.56 + 0.16 * sin(5 * t) + 0.19 * sin(8.7 * t) + 0.1 * sin(21 * t + 0.6) + 0.045 * sin(36 * t)
  c.save()
  // Amber spill on the stone, glass, and brass hood, not just a blinking bulb.
  c.globalCompositeOperation = 'lighter'
  glow(c, x - 95, y - 16, 169, 189, 0.022 + 0.092 * f, '#ed8529')
  glow(c, x, y, 106, 107, 0.028 + 0.093 * f, '#ff9235')
  glow(c, x, y - 4, 30, 54, 0.14 + 0.18 * f, '#ffc65b')
  c.globalCompositeOperation = 'source-over'
  c.save()
  c.translate(x, y)
  c.scale(phone ? 0.93 : 1, phone ? 0.95 : 1)
  glow(c, 0, -6, 25, 28, 0.88, '#f98b17')
  const b = 3.5 * breeze,
    tip = -10 - 12 * f - 2.2 * sin(t * 16.3)
  c.beginPath()
  c.moveTo(-6, 10)
  c.bezierCurveTo(-13, 0, 3 + b, -6, b, tip)
  c.bezierCurveTo(b + 4, tip + 6, 3, 2, 8 + b * 0.6, -5)
  c.bezierCurveTo(11, 1, 7, 9, 4, 11)
  c.closePath()
  const fire = c.createLinearGradient(0, tip, 0, 12)
  fire.addColorStop(0, '#ffd373bf')
  fire.addColorStop(0.57, '#fff3a7')
  fire.addColorStop(0.78, '#fffef2')
  fire.addColorStop(1, '#ffcb60')
  c.fillStyle = fire
  c.fill()
  c.restore()
  c.globalCompositeOperation = 'lighter'
  let i = 0
  for (const [xx, yy, r] of phone ? handset : widescreen) {
    const pulse =
      0.44 +
      0.23 * sin(t * (0.72 + (i % 3)) + i * 4) +
      0.14 * cos(3 * t + i) +
      0.16 * sin(t * ((i % 2) + 4.1) + i * 71)
    glow(c, xx, yy, r, r * 1.22, pulse * (i === 0 ? 0.33 : 0.2), '#ff992d')
    i++
  }
  const rx = phone ? 512 : 1040,
    ry = phone ? 949 : 771
  for (let j = 0; j < 17; j++) {
    const k = j / 17
    glow(
      c,
      rx + hash(j) * 14 - 6,
      ry + k * (phone ? 167 : 131),
      6 + hash(j + 11) * 15,
      2.2,
      (1 - k) * (0.19 + 0.15 * sin(t * 6 + j * 4) + f * 0.11),
      '#ffbc60',
    )
  }
  c.restore()
}

function rainAperture(phone: boolean) {
  const m = new Path2D()
  if (phone) {
    m.moveTo(99, 1570)
    m.lineTo(121, 573)
    m.bezierCurveTo(72, 94, 399, 111, 466, 106)
    m.bezierCurveTo(751, 113, 844, 340, 823, 541)
    m.lineTo(810, 1620)
  } else {
    m.moveTo(335, 902)
    m.lineTo(280, 377)
    m.bezierCurveTo(292, 218, 382, 81, 575, -2)
    m.lineTo(1184, -2)
    m.bezierCurveTo(1429, 135, 1495, 335, 1486, 398)
    m.lineTo(1524, 920)
  }
  m.closePath()
  return m
}

// Terminal velocity, edge blur and shutter length vary with depth. Wet stone
// receives flattened splash rings, with the larger impacts close to the camera.
export function rain() {
  const aperture = [rainAperture(false), rainAperture(true)]
  const drops = Array.from({ length: 1792 }, (_, i) => ({
    x: hash(i * 41),
    y: hash(i * 123 + 53),
    drift: hash(i * 57),
    length: hash(i * 133),
  }))
  return (c: Pen, t: number, phone: boolean) => {
    const w = phone ? 898 : 1672,
      h = phone ? 1620 : 920
    c.save()
    c.clip(aperture[phone ? 1 : 0]!)
    c.strokeStyle = '#deedff'
    const gust = 12 * sin(t * 0.81) + 4 * cos(t * 1.75)
    for (let layer = 0; layer < 4; layer++) {
      const z = [0.52, 1, 1.65, 2.4][layer]!
      const speed = 630 * z
      const length = speed / 54
      const n = [880, 564, 240, 108][layer]!
      c.lineWidth = [0.6, 0.82, 1.03, 1.55][layer]!
      for (let batch = 0; batch < 4; batch++) {
        c.beginPath()
        c.globalAlpha = [0.17, 0.19, 0.18, 0.096][layer]! * (0.48 + batch * 0.17)
        for (let i = batch; i < n; i += 4) {
          const d = drops[i + layer * 365]!
          const fall = speed * t * (0.82 + d.drift * 0.39)
          const y = ((h * d.y + fall) % (h + 24)) - 8
          const lean = 0.116 + 0.072 * d.drift + 0.033 * sin(t * 1.05)
          const x = (d.x * w + h * layer + (0.12 + 0.032 * d.drift) * fall + gust * z + w) % w
          const l = length * (0.53 + 0.71 * d.length)
          c.moveTo(x, y)
          c.lineTo(x - l * lean, y - l)
        }
        c.stroke()
      }
    }
    for (let i = 0; i < 62; i++) {
      const seconds = t * (0.89 + hash(i) * 0.52) + hash(i + 201)
      const a = seconds % 1,
        impact = i + floor(seconds) * 132
      const depth = hash(impact * 51)
      const x = phone ? 143 + hash(impact + 97) * 646 : 413 + hash(impact + 97) * 1025
      const y = phone ? 985 + depth * 578 : 819 + depth * 94
      const radius = (0.5 + 12 * a) * (0.65 + depth * 0.85)
      c.lineWidth = 0.65 + depth * 0.46
      c.globalAlpha = 0.28 * (1 - a) ** 1.9
      c.beginPath()
      c.ellipse(x, y, radius, radius * (0.1 + depth * 0.12), 0, 0, 2 * PI)
      if (a < 0.26) {
        c.moveTo(x - 1, y - 1)
        c.lineTo(x - 3, y - 2.9)
        c.moveTo(x, y - 2)
        c.lineTo(x + 2, y - 5)
      }
      c.stroke()
    }
    c.restore()
  }
}
