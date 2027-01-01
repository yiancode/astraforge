import { Vector3 } from 'three'

const { PI, cos, sin, min, max, sqrt } = Math
const dt = 1 / 60

export type Limb = { hip: Vector3; knee: Vector3; ankle: Vector3; shaft: Vector3 }
type Cut = (row: number, angle: number) => Vector3
type Fit = (target: Vector3, row: number, angle: number) => void

// The lining and the piping share the bottom row of the simulation. Cage
// vertices carry the bulk motion. Fine pleats stay in the cut of the fabric.
function knot(rest: Vector3, row: number, angle: number, free: number) {
  return {
    rest,
    row,
    angle,
    free,
    nx: sin(angle),
    nz: cos(angle),
    massInv: free === 0 ? 0 : free === 1 ? 0.74 : 1,
    p: rest.clone(),
    old: rest.clone(),
    offset: new Vector3(),
    target: rest.clone(),
    start: rest.clone(),
  }
}
type Knot = ReturnType<typeof knot>
type Link = { a: Knot; b: Knot; length: number; pullA: number; pullB: number }

// A leg can sweep through a thin skirt in a single frame. Keep the fabric on
// its own side of the joint even if the joint has passed the old surface.
// Project against a horizontal section of the moving thigh / calf / boot.
function contact(k: Knot, { hip, knee, ankle, shaft }: Limb) {
  const { p, nx, nz } = k
  if (p.y > hip.y + 0.11) return
  const calf = p.y < knee.y
  const high = calf ? knee : hip
  const low = calf ? ankle : knee
  const t = max(0, min(1, (p.y - low.y) / max(0.01, high.y - low.y)))
  const boot = max(0, min(1, (ankle.y + 0.224 - p.y) / 0.103))
  const x = low.x + (high.x - low.x) * t
  const z = low.z + (high.z - low.z) * t - 0.026 * boot
  // The boot shaft rises with the heel. Leave room for the upper edge
  // during toe-off and for the pleats between simulation knots.
  const padding = 0.131 + (calf ? 0.014 * t : 0.013) + 0.032 * boot
  const clearance = padding - ((p.x - x) * nx + (p.z - z) * nz)
  const height = max(0, p.y - shaft.y)
  const cuff = 0.133 - 7.2 * height * height - ((p.x - shaft.x) * nx + (p.z - shaft.z) * nz)
  const depth = max(clearance, cuff)
  if (depth > 0) {
    p.x += nx * depth
    p.z += nz * depth
  }
}

// Position based dynamics on a closed cylinder. Keep the warp taut under
// gravity, permit bias shear at the knee, and resist buckling over two rows.
export function wool(
  count: number,
  rows: number,
  controlRows: number[],
  cut: Cut,
  keeper: boolean,
  legs: Limb[] = [],
) {
  const cape = legs.length === 0
  const columns = count / 3
  const rings = controlRows.length
  const nodes: Knot[] = []
  const links: Link[] = []
  const rest = Array.from({ length: rows * count }, (_, i) =>
    cut(Math.floor(i / count), (2 * PI * (i % count)) / count),
  )
  const at = (i: number, j: number) => nodes[i * columns + ((j + columns) % columns)]!
  const link = (a: Knot, b: Knot, strength: number) => {
    const sum = a.massInv + b.massInv
    if (!sum) return
    links.push({
      a,
      b,
      length: a.rest.distanceTo(b.rest),
      pullA: (strength * a.massInv) / sum,
      pullB: (strength * b.massInv) / sum,
    })
  }
  for (let i = 0; i < rings; i++) {
    const row = controlRows[i]!
    for (let j = 0; j < columns; j++)
      nodes.push(knot(rest[row * count + 3 * j]!, row, (2 * PI * j) / columns, 1 - i / (rings - 1)))
  }
  for (let i = rings - 2; i >= 0; i--) {
    for (let j = 0; j < columns; j++) {
      const k = at(i, j)
      link(k, at(i + 1, j), 0.98)
      link(k, at(i, j + 1), 0.76)
      link(k, at(i + 1, j + 1), 0.23)
      link(k, at(i + 1, j - 1), 0.23)
      link(k, at(i, j + 2), 0.15)
      if (i + 2 < rings) link(k, at(i + 2, j), 0.34)
    }
  }
  // Precompute a periodic quadratic spline for each render vertex. The
  // control mesh has one third as many columns as the visible surface.
  const weights = rest.map((_, vertex) => {
    const row = Math.floor(vertex / count)
    const u = (vertex % count) / 3
    const j = Math.round(u)
    const x = u - j
    let i = 0
    while (i + 1 < rings && controlRows[i + 1]! <= row) i++
    const top = min(i + 1, rings - 1)
    const y = max(0, (row - controlRows[i]!) / max(1, controlRows[top]! - controlRows[i]!))
    const left = 0.5 * (0.5 - x) ** 2
    const right = 0.5 * (0.5 + x) ** 2
    const center = 1 - left - right
    return {
      a: at(i, j - 1).offset,
      b: at(i, j).offset,
      c: at(i, j + 1).offset,
      d: at(top, j - 1).offset,
      e: at(top, j).offset,
      f: at(top, j + 1).offset,
      l: left * (1 - y),
      m: center * (1 - y),
      r: right * (1 - y),
      l2: left * y,
      m2: center * y,
      r2: right * y,
    }
  })
  const limb = (): Limb => ({
    hip: new Vector3(),
    knee: new Vector3(),
    ankle: new Vector3(),
    shaft: new Vector3(),
  })
  const start = legs.map(limb)
  const colliders = legs.map(limb)
  const joints = ['ankle', 'knee', 'hip', 'shaft'] as const
  const inertia = keeper ? 0.921 : 0.894
  const sail = keeper ? 1 : 1.38
  let last = -1,
    clock = 0,
    heading = 0
  const anchor = new Vector3()
  function update(time: number, yaw: number, breeze: number, pace: number, fit: Fit) {
    if (time === last) return
    const reset = last < 0 || time < last || time - last > 0.2
    for (const k of nodes) {
      k.start.copy(k.target)
      fit(k.target.copy(k.rest), k.row, k.angle)
      if (reset) k.old.copy(k.p.copy(k.target))
    }
    if (reset) {
      clock = time
      for (const k of nodes) for (const leg of legs) contact(k, leg)
      for (const k of nodes) k.old.copy(k.p)
    }
    // A fixed clock and interpolated anchors keep the cloth weight stable
    // through 12 fps stalls, high-refresh displays, paused and reduced motion.
    const turn = reset ? 0 : max(-1.8, min(1.8, (yaw - heading) / (time - last)))
    while (clock + dt <= time + 1e-8) {
      clock += dt
      const t = min(1, (clock - last) / (time - last))
      for (let i = 0; i < legs.length; i++)
        for (const j of joints) colliders[i]![j].lerpVectors(start[i]![j], legs[i]![j], t)
      for (const k of nodes) {
        const { p, old, free, nx, nz } = k
        anchor.lerpVectors(k.start, k.target, t)
        if (!free) {
          old.copy(p)
          p.copy(anchor)
          continue
        }
        const wind = breeze * 3.75 + 1.47 * sin(5.18 * clock + 2.3 * nz - 5 * free)
        const pressure = (0.48 + 0.52 * Math.abs(nx)) * free * sail
        const flutter = sin(10.27 * clock - free * 6.1 + nx * 2.6) * free * free
        // Denser wool conforms to the shoulders. Towards the hem, air
        // pressure and contact with the boots overcome its shape memory.
        const spring = cape ? 340 + 720 * (1 - free) : 34 + 640 * (1 - free) ** 3
        const damping = cape ? 0.82 : inertia - 0.13 * (1 - free)
        const fx = pressure * (wind + nx * flutter) - turn * p.z * 10
        const fz = pressure * (1.45 * pace + 0.51 * wind + nz * flutter) + turn * p.x * 10
        const fy = -9.81 + pressure * (0.56 * Math.abs(wind) + 1.82 * flutter)
        const vx = (p.x - old.x) * damping + dt * dt * (fx + spring * (anchor.x - p.x))
        const vy = (p.y - old.y) * damping + dt * dt * (fy + spring * (anchor.y - p.y))
        const vz = (p.z - old.z) * damping + dt * dt * (fz + spring * (anchor.z - p.z))
        old.copy(p)
        p.set(p.x + vx, p.y + vy, p.z + vz)
      }
      for (let pass = 0; pass < 3; pass++) {
        for (const { a, b, length, pullA, pullB } of links) {
          const x = a.p.x - b.p.x,
            y = a.p.y - b.p.y,
            z = a.p.z - b.p.z
          const factor = 1 - length / sqrt(1e-12 + x * x + y * y + z * z)
          const da = factor * pullA,
            db = factor * pullB
          a.p.x -= x * da
          a.p.y -= y * da
          a.p.z -= z * da
          b.p.x += x * db
          b.p.y += y * db
          b.p.z += z * db
        }
        if (!cape)
          for (const k of nodes) {
            if (!k.free) continue
            for (const leg of colliders) contact(k, leg)
            k.p.y = max(0.132, k.p.y)
          }
      }
    }
    const alpha = min(1, max(0, (time - clock) / dt))
    for (const k of nodes) {
      if (k.free) k.offset.lerpVectors(k.old, k.p, alpha)
      else k.offset.copy(k.target)
      k.offset.sub(k.rest)
    }
    for (let i = 0; i < legs.length; i++) for (const j of joints) start[i]![j].copy(legs[i]![j])
    last = time
    heading = yaw
  }
  function sample(p: Vector3, i: number, _: number, j: number) {
    const index = i * count + j
    const s = weights[index]!
    p.copy(rest[index]!)
      .addScaledVector(s.a, s.l)
      .addScaledVector(s.b, s.m)
      .addScaledVector(s.c, s.r)
      .addScaledVector(s.d, s.l2)
      .addScaledVector(s.e, s.m2)
      .addScaledVector(s.f, s.r2)
  }
  return { update, sample }
}
