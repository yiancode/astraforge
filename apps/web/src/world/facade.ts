import * as T from 'three'
import type { Workshop, Lights } from './atelier'

// Metres per texel on the entrance plane. All the other bays have their
// own footprints. Only the entrance must coincide with the swinging doors.
const course = 0.02942
const front = 35.24
const smooth = T.MathUtils.smoothstep
const round = (x: number, radius: number) => Math.sqrt(Math.max(0, radius * radius - x * x))
const step = (x: number, r: number, bevel: number) => 1 - smooth(Math.abs(x), r - bevel, r)

// A pair of deep open galleries. The arch edges, intrados, sill and lit rear
// wall use separate vertices. Each side of a recess stays visible at an
// oblique angle. No camera-dependent UV shifts or flat window impostors.
const bays = [258, 312, 367, 421, 1076, 1123, 1171, 1221, 1272]
const sill = 339 * course
const spring = 384 * course
const rise = 37 * course
const back = 1.62

function wall(px: number, y: number) {
  const x = (px - 773) * course
  const a = Math.abs(x)
  const side = Math.sign(x)
  // Above the loggia the roofs step back a second time, then rise to the
  // illuminated observatory behind the western wing.
  const wing = smooth(a, 6.1, 10.45)
  const roof = smooth(y, 13.13, 15.63)
  const west = step(px - 383, 166, 87) * smooth(y, 15.42, 18.53)
  const setback = 4.28 * wing + 2.68 * roof * wing + 8.72 * west
  const turnAt = side < 0 ? 20.61 : 19.52
  const turn = Math.max(0, a - turnAt)
  const bend = side < 0 ? 1.09 : 1.46
  const dx = turn > 0 ? side * (turnAt + Math.sin(turn / bend) * bend) : x
  const corner = (1 - Math.cos(turn / bend)) * 3.42

  // The flanking round towers have a continuous stone shaft below the cone.
  // Pull the roof transition back slightly under the overhanging eaves.
  const shaft = (axis: number, width: number, start: number, peak: number) => {
    const r = width * (1 - smooth(y, start, peak) * 0.9)
    const f = step(x - axis, width + 0.36, 0.35)
    return round(x - axis, r) + f * (1.61 + 2.68 * roof)
  }
  const turrets = shaft(-19.7, 1.45, 15, 20.85) + shaft(16.64, 1.64, 20.1, 25.72)
  const drum = round(x + 11.33, 1.88) * west
  const pier = round(a - 5.39, 0.69) * (1 - smooth(y, 17.5, 22.2))
  const buttress = round(a - 8.04, 0.53) * (1 - smooth(y, 11, 13.5))
  const rib = round(a - 3.83, 0.29) * (1 - smooth(y, 6.8, 10))
  const hood = step(a - 3.32, 0.55, 0.17) * (1 - smooth(y, 4.9, 6.4))

  // The lancet sits at the back of its surround. The stone mullions
  // stand proud of the glass, even across the illuminated central bay.
  const win = Math.max(0, 1 - (0.335 + (0.665 * a) / 3.05) ** 2)
  const rim = Math.min(3.05 - a, y - 10.36, 14.78 + 4.21 * Math.sqrt(win) - y)
  const mullion = Math.min(a, Math.abs(1.23 - a), Math.abs(2.12 - a))
  const reveal = smooth(rim, -0.24, 0.095) * (0.76 - 0.19 * step(mullion, 0.117, 0.076))
  const courseLine = step(y - 9.74, 0.24, 0.19) * wing
  const relief = 0.86 * pier + 0.81 * buttress + 0.81 * rib + hood * 0.105 + courseLine * 0.17
  const depth = front + setback + corner - turrets - drum - relief + reveal
  // Retain the proportions of the distant roofs from the start of the take.
  // The same coordinate is shared wherever adjoining sections meet.
  const k = 1 + (setback - 2.68 * roof * Math.min(1, turrets * 0.27)) / front
  const shade =
    1 -
    0.24 * step(rim, 0.41, 0.32) * smooth(rim, -0.12, 0.1) -
    0.26 * step(a - 5.98, 0.42, 0.34) -
    0.22 * step(a - 8.49, 0.49, 0.42) -
    0.23 * step(a - 3.98, 0.19, 0.15) -
    0.17 * step(y - 9.47, 0.32, 0.29) * wing
  return [dx * k, y * (1 + (k - 1) * smooth(y, 0, 9)), -depth, shade] as const
}

export function stoneFront() {
  const pos: number[] = [],
    uv: number[] = [],
    light: number[] = [],
    index: number[] = []
  const sample = (px: number, y: number, recess = 0, atlasX = px, atlasY = y, ao = 1) => {
    const [x, h, z, shade] = wall(px, y)
    pos.push(x * (1 + recess / front), h + ((h - 1.64) * recess) / front, z - recess)
    uv.push(atlasX / 1536, atlasY / (1024 * course))
    light.push(shade * ao)
  }
  const patch = (cols: number, rows: number, fn: (i: number, j: number) => void) => {
    for (let j = 0; j <= rows; ++j)
      for (let i = 0; i <= cols; ++i) {
        const k = pos.length / 3
        fn(i, j)
        if (i && j) index.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
      }
  }
  const edge = (i: number) =>
    i === 0 ? 0 : i === bays.length ? 1536 : i === 4 ? 773 : (bays[i - 1]! + bays[i]!) / 2
  const top = 1024 * course
  // Each run shares the vertical courses at the arch spring and sill.
  // Narrow mouldings have their own samples to retain the bevel at the gate.
  const levels = (a: number, b: number, n: number) =>
    Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n)
  const heights = [
    ...levels(0, sill, 42),
    ...levels(sill, spring, 8),
    ...levels(spring, spring + rise, 7),
    ...levels(spring + rise, 19.7, 45),
    ...levels(19.7, top, 36),
    top,
  ]
  for (let i = 0; i < bays.length; ++i) {
    const mid = bays[i]!,
      r = i < 4 ? 19 : 17
    const l = mid - r,
      h = mid + r
    for (const [a, b] of [
      [edge(i), l],
      [h, edge(i + 1)],
    ] as const) {
      const n = Math.ceil((b - a) / (b > 550 && a < 995 ? 2.6 : 5))
      patch(n, heights.length - 1, (u, v) => sample(a + ((b - a) * u) / n, heights[v]!))
    }
    const n = 24
    const x = (j: number) => mid + r * Math.sin((j / n - 0.5) * Math.PI)
    const cap = (j: number) =>
      spring +
      (rise * Math.sqrt(Math.max(0, 1 - (0.34 + 0.66 * Math.abs((x(j) - mid) / r)) ** 2))) / 0.940426
    patch(n, 42, (u, v) => sample(x(u), heights[v]!))
    patch(n, heights.length - 1 - 50, (u, v) => {
      const y = heights[50 + v]!
      sample(x(u), y + (cap(u) - spring) * (1 - smooth(y, spring, spring + rise * 2.3)))
    })
    // Return the masonry around all four sides of the recess. Sample
    // adjacent stones for the interior, not the chandelier behind them.
    for (const side of [-1, 1])
      patch(4, 8, (u, v) => {
        const t = u / 4
        sample(
          mid + side * r,
          sill + ((spring - sill) * v) / 8,
          t * back,
          mid + side * (r + 5 * t),
          sill + ((spring - sill) * v) / 8,
          0.81 - 0.56 * t,
        )
      })
    for (const upper of [true, false])
      patch(n, 4, (u, v) => {
        const y = upper ? cap(u) : sill
        sample(
          x(u),
          y,
          (back * v) / 4,
          x(u),
          y + (upper ? 0.052 : -0.049) * v,
          (upper ? 0.6 : 1.1) - 0.085 * v,
        )
      })
    patch(n, 12, (u, v) => {
      const y = sill + ((cap(u) - sill) * v) / 12
      sample(x(u), y, back, x(u), y, 0.52 + 0.45 * Math.sin((Math.PI * v) / 12))
    })
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('occlusion', new T.Float32BufferAttribute(light, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// Keep the near stone shafts and projecting ledges at full resolution.
// The paired clustered piers carry the archivolts above the passage.
export function jambs(b: Workshop) {
  for (const side of [-1, 1]) {
    b.box(side * 3.14, 2.47, -35.63, 1.44, 4.96, 0.73, 0x898482)
    for (const [dx, r, z] of [
      [0.15, 0.149, -35.13],
      [0.4, 0.128, -35.065],
      [0.67, 0.15, -35.018],
      [0.94, 0.171, -34.96],
      [1.19, 0.122, -35.03],
    ] as const) {
      const x = side * (2.4 + dx)
      b.column(x, 2.52, z, r * 0.95, r, 4.87, 20, 0xbcbab3, b.fluted)
      for (const y of [1.28, 3.68]) {
        b.column(x, y, z, r * 1.13, r * 1.17, 0.086, 16, 0xd7caba)
        b.column(x, y + 0.057, z, r * 1.1, r * 1.1, 0.021, 16, 0x79513b, b.iron)
      }
      for (const [y, scale, ht] of [
        [0.16, 1.27, 0.33],
        [0.38, 1.18, 0.12],
        [0.5, 1.1, 0.09],
        [0.57, 1.06, 0.041],
        [4.71, 1.075, 0.085],
        [4.84, 1.19, 0.18],
        [4.99, 1.32, 0.132],
      ] as const)
        b.column(x, y, z, r * scale, r * (scale + 0.08), ht, 14, 0xc1b6a5)
    }
    for (const y of [0.06, 0.285, 4.98, 5.12])
      b.box(3.19 * side, y, -35.16, 1.53, 0.107, 0.65, 0xb8ada2)
  }
  for (const [r, d] of [
    [2.4, 0.12],
    [2.55, 0.19],
    [2.73, 0.265],
    [2.955, 0.31],
    [3.215, 0.35],
    [3.46, 0.27],
  ] as const)
    b.arch(0, 4.96, -35.2, r, 2.72 + r - 2.4, 0.096, d * 1.61, 0xcfc1af)
}

// Thin hanging lamps on the gallery side of the arches: visible through
// the bays, hidden by a pier as the eye crosses its sight line.
export function arcadeLights(b: Workshop, lights: Lights) {
  for (const i of [1, 2, 4, 6, 7, 8]) {
    const [x, y, z] = wall(bays[i]!, spring - 0.335)
    const dx = x * 1.012
    b.column(dx, y + 0.58, z - 0.39, 0.014, 0.014, 1.21, 5, 0x2e251f, b.iron)
    b.column(dx, y, z - 0.39, 0.21, 0.139, 0.09, 10, 0xb38143, b.iron)
    for (const s of [-1, 0, 1])
      b.column(dx + s * 0.138, y + 0.126, z - 0.39, 0.032, 0.036, 0.134, 6, 0xffebac, b.glass)
    lights.add(dx, y + 0.12, z - 0.29, 1.94, 0.61, 0xff9635)
    lights.add(dx, y + 0.12, z - 0.27, 0.66, 0.94, 0xffcf7b)
  }
}
