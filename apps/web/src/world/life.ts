import * as THREE from 'three'
import { dragonLight } from './drakeMaterial.ts'
import { travellers } from './walkers.ts'

const { sin, cos, PI, max, exp } = Math
const turn = PI * 2
const smooth = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1)
const bell = (x: number) => exp(-x * x)
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
type Point = THREE.Vector3
type Surface = (p: Point, row: number, col: number) => void
type Paint = (row: number, col: number) => number

// One indexed mesh per actor. Each part shares a grid topology.
// Sample just the animated positions every frame; keep indices and dye fixed.
class Skin {
  private indices: number[] = []
  private colors: number[] = []
  private hideCoord: number[] = []
  private parts: { rows: number; cols: number; sample: Surface }[] = []

  grid(rows: number, cols: number, base: number, shade: Paint, sample: Surface, zone = 0) {
    const tint = new THREE.Color(base)
    const first = this.colors.length / 3
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const c = shade(i, j)
        this.hideCoord.push(i / rows, j / cols, zone)
        this.colors.push(c * tint.r, c * tint.g, c * tint.b)
        if (i && j) {
          const a = first + i * (cols + 1) + j
          const b = a - cols - 1
          this.indices.push(b - 1, a - 1, b, b, a - 1, a)
        }
      }
    }
    this.parts.push({ rows, cols, sample })
  }

  // Tapered bone with a perpendicular section, including the small wing fingers.
  bone(a: Point, b: Point, r: number, tip: number, tint: number) {
    const basis = v(),
      normal = v(),
      cross = v()
    this.grid(
      1,
      6,
      tint,
      (_i, j) => 0.83 + 0.27 * cos((j * turn) / 6),
      (p, i, j) => {
        if (!i && !j) {
          basis.subVectors(b, a).normalize()
          if (Math.abs(basis.y) < 0.93) normal.set(0, 1, 0)
          else normal.set(0, 0, 1)
          cross.crossVectors(basis, normal).normalize()
          normal.crossVectors(cross, basis)
        }
        const w = i ? tip : r
        p.copy(i ? b : a)
          .addScaledVector(normal, w * cos((j * turn) / 6))
          .addScaledVector(cross, w * sin((j * turn) / 6))
      },
    )
  }

  attach(parent: THREE.Object3D, radius: number) {
    const geo = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(this.colors.length), 3)
    geo.setIndex(this.indices)
    geo.setAttribute('hideCoord', new THREE.Float32BufferAttribute(this.hideCoord, 3))
    geo.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geo.boundingSphere = new THREE.Sphere(v(), radius)
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      forceSinglePass: true,
    })
    const mesh = new THREE.Mesh(geo, material)
    parent.add(mesh)
    const point = v()
    const parts = this.parts
    return {
      mesh,
      pose() {
        let k = 0
        for (let n = 0; n < parts.length; n++) {
          const { rows, cols, sample } = parts[n]!
          for (let i = 0; i <= rows; i++) {
            for (let j = 0; j <= cols; j++) {
              sample(point, i, j)
              pos.setXYZ(k++, point.x, point.y, point.z)
            }
          }
        }
        pos.needsUpdate = true
      },
    }
  }
}

// Skin a bent limb as one continuous surface. Lengthwise flexor/extensor
// bellies taper to the elbow and carpus. The bone ends keep their diameter.
// A fixed anatomical reference avoids twisting the texture near a vertical arm.
function muscle(skin: Skin, line: Point[], radii: number[], reference: Point) {
  const tangent = v(),
    across = v(),
    depth = v()
  const end = line.length - 1
  const angles = Array.from({ length: 17 }, (_, j) => {
    const a = (turn * j) / 16
    return { x: cos(a), y: sin(a), ridge: 1 + 0.069 * cos(3 * a) - 0.038 * cos(5 * a) }
  })
  const upper = line.map((_, i) => bell((i / end - 0.19) / 0.17))
  const lower = line.map((_, i) => bell((i / end - 0.66) / 0.109))
  let contract = 0,
    brace = 0,
    radius = 0,
    pull = 0
  skin.grid(
    end,
    16,
    0x403a37,
    (i, j) => (0.77 + 0.2 * sin((PI * i) / end)) * (1 + 0.13 * cos((3 * j * turn) / 16)),
    (p, i, j) => {
      if (!j) {
        tangent.subVectors(line[Math.min(end, i + 1)]!, line[max(0, i - 1)]!).normalize()
        depth.crossVectors(tangent, reference).normalize()
        across.crossVectors(depth, tangent)
        radius = radii[i]!
        pull = contract * upper[i]! + brace * lower[i]!
      }
      const { x, y, ridge } = angles[j]!
      const r = radius * ridge
      p.copy(line[i]!)
        .addScaledVector(across, r * x * (1.04 + 0.23 * pull))
        .addScaledVector(depth, r * (y * (0.87 + 0.32 * pull) + 0.09 * pull))
    },
    3,
  )
  return (flex: number, support: number) => {
    contract = flex
    brace = support
  }
}

function leg(skin: Skin, joints: Point[], radii: number[], side: number) {
  const axis = new THREE.CatmullRomCurve3(joints)
  const line = radii.map(() => v())
  const flex = muscle(skin, line, radii, v(0, 0, side))
  return (tuck: number, reach: number) => {
    for (let i = 0; i < line.length; i++) axis.getPoint(i / (line.length - 1), line[i]!)
    flex(tuck, reach)
  }
}

// The hand lags the shoulder on each beat. A heavy stroke before the dive
// gives way to a long, unloaded glide and a stronger climbing stroke on exit.
function stroke(t: number) {
  const cycle = t < 2.48 ? t / 2.48 : t < 4.85 ? (t - 2.48) / 2.37 : (t - 5.55) / 2.45
  if (cycle < 0 || cycle >= 1) return 0
  const amplitude = t < 2.48 ? 0.93 : t < 4.85 ? 0.79 : 1
  if (cycle < 0.37) return 0.615 * amplitude * smooth(cycle / 0.37)
  if (cycle < 0.66) return amplitude * (0.615 - 1.34 * smooth((cycle - 0.37) / 0.29))
  return -0.725 * amplitude * smooth((1 - cycle) / 0.34)
}

// An articulated spar is a continuous ring mesh. Ring tangents follow the
// neighbouring joints, avoiding the gaps between individual conical bones.
function spar(skin: Skin, points: Point[], base: number, tip: number, pigment: number) {
  const tangent = v(),
    side = v(),
    up = v()
  const last = points.length - 1
  const radius = points.map((_, i) => tip + (base - tip) * (1 - i / last) ** 1.19)
  skin.grid(
    last,
    8,
    pigment,
    (i, j) => 0.92 + 0.18 * cos((j * PI) / 4) + 0.08 * sin(i * 1.22),
    (p, i, j) => {
      if (j === 0) {
        tangent.subVectors(points[Math.min(last, i + 1)]!, points[max(0, i - 1)]!).normalize()
        up.set(0, 1, 0)
        if (Math.abs(tangent.y) > 0.973) up.set(1, 0, 0)
        side.crossVectors(tangent, up).normalize()
        up.crossVectors(side, tangent)
      }
      const a = (j * turn) / 8,
        r = radius[i]!
      p.copy(points[i]!)
        .addScaledVector(side, sin(a) * r)
        .addScaledVector(up, cos(a) * r)
    },
  )
}

// Tapered span. All membranes share these same moving points with their spars.
// No triangles connect opposite sides of the body.
function wing(skin: Skin, side: number) {
  const root = v()
  const elbow = v(),
    wrist = v(),
    thumb = v(),
    hook = v()
  const pigment = 0x302c29
  const radii = [
    0.268, 0.294, 0.287, 0.255, 0.224, 0.189, 0.151, 0.128, 0.109, 0.104, 0.121, 0.114, 0.127, 0.131,
    0.116, 0.095, 0.074, 0.069, 0.064, 0.073, 0.079,
  ]
  const armPath = radii.map(() => v())
  const leading = Array.from({ length: 11 }, () => v())
  const flex = muscle(skin, armPath, radii, v(-1, 0, 0))
  spar(skin, leading, 0.065, 0.114, pigment)
  skin.bone(wrist, thumb, 0.073, 0.03, pigment)
  skin.bone(thumb, hook, 0.03, 0, pigment)
  const reachByFinger = [2.891, 2.027, 1.01, -0.07, -1.28, -2.45]
  const sweepByFinger = [2.275, 3.019, 3.38, 3.197, 2.82, 2.09]
  const fingers = Array.from({ length: 6 }, () => Array.from({ length: 11 }, () => v()))
  const hind = fingers[5]!
  const web = 0x60483f
  let load = 0,
    time = 0
  for (let j = 0; j < fingers.length; ++j) {
    const sparPoints = fingers[j]!
    spar(skin, sparPoints, j === 0 ? 0.069 : 0.032, 0.007, pigment)
    if (!j) continue
    const prev = fingers[j - 1]!
    const edge = j === 1 ? 0.185 : j === 5 ? 0.15 : 0.107 + 0.024 * sin(j * 2.135)
    const pleat = 0.79 + 0.15 * cos(j * 2.3 + 0.49 * side)
    // The free edge scoops inward, with fine nicks on the last third. Each
    // rib takes a load before its membrane and carries it toward the tips.
    skin.grid(
      10,
      18,
      web,
      (i, k) => {
        const f = k / 18
        const seam = sin(f * PI)
        const thin = (i / 10) ** 1.7
        return (
          pleat *
          (0.28 + 0.74 * seam) *
          (0.41 + 1.46 * thin) *
          (1 + 0.135 * sin(k * 2.68 + j * 3.11) + 0.067 * sin(k * 1.48 + i * 0.7))
        )
      },
      (p, i, k) => {
        const u = i / 10,
          f = k / 18,
          seam = sin(PI * f)
        p.lerpVectors(prev[i]!, sparPoints[i]!, f)
        const nicks = (k + 3 * j + side) % 11 === 0 ? 0.024 : 0.004 * sin(7 * k + j)
        p.lerp(wrist, u * u * seam * (edge + u * u * u * nicks))
        const flutter = sin(time * 8.2 - j * 1.17 - 3 * u + 5.2 * f + side)
        p.y += seam * u * ((0.45 + load) * (1 - u) + 0.063 + 0.049 * u * flutter)
      },
      2,
    )
  }
  // The leading web and inner wing meet on the same arm, including the
  // flexing elbow. Keep the web attached as the arm moves through it.
  skin.grid(
    10,
    4,
    web,
    (_i, j) => 0.32 + 0.27 * sin((j * PI) / 4),
    (p, i, j) => {
      p.lerpVectors(leading[i]!, armPath[20 - 2 * i]!, j / 4)
      p.y += 0.045 * sin((j * PI) / 4) * sin((i * PI) / 10)
    },
    2,
  )
  skin.grid(
    10,
    8,
    web,
    (_i, j) => 0.43 + 0.26 * sin((j * PI) / 8) + 0.08 * cos(j * 2.6),
    (p, i, j) => {
      const f = j / 8
      p.lerpVectors(armPath[20 - 2 * i]!, hind[i]!, f)
      p.y += (0.112 + 0.14 * load) * (i / 10) * sin(PI * f)
    },
    2,
  )
  // The pectoral contracts just before a power stroke. Bracing against
  // the air at the bottom of the dive also loads the otherwise level wing.
  const force = { push: 0, lift: 0 }
  return (t: number, shoulder: Point, hip: Point) => {
    time = t
    const upper = stroke(t)
    const lower = stroke(t - 0.136)
    const hand = stroke(t - 0.31)
    const tip = stroke(t - 0.51)
    const fold = max(0, lower - tip)
    const brake = bell((t - 5.08 + 0.095 * side) / 0.39)
    const change = stroke(t - 0.12) - stroke(t + 0.32)
    force.push = Math.min(1, max(0, change) + 0.81 * brake)
    force.lift = Math.min(1, max(0, -change) * 1.74)
    flex(force.push + 0.48 * force.lift, 0.6 * fold + 0.49 * brake)
    const gust = 0.056 * sin(1.56 * t + side * 0.78) - 0.16 * bell((t - 5.69) / 0.69)
    load = (tip - upper) * 0.142 + brake * 0.099
    root.copy(shoulder)
    root.x += 0.095 * force.lift - 0.112 * force.push
    root.y += 0.103 + 0.127 * upper - 0.071 * force.push
    root.z += side * (0.263 + 0.061 * force.push)
    const arm = 0.19 + upper + gust + 0.129 * brake
    const fore = 0.073 + lower + gust
    elbow.set(root.x + 0.4 + fold * 0.17, root.y + 1.13 * sin(arm), root.z + side * 1.13 * cos(arm))
    wrist.set(
      elbow.x - 1.03 - fold * 0.17,
      elbow.y + 1.38 * sin(fore),
      elbow.z + side * 1.38 * cos(fore),
    )
    for (let i = 0; i < leading.length; ++i) {
      const f = i / 10
      leading[i]!.lerpVectors(wrist, root, f)
      leading[i]!.x += (0.129 - 0.076 * force.push) * sin(f * PI)
      leading[i]!.y += (0.12 + 0.105 * brake) * sin(f * PI)
    }
    for (let i = 0; i < armPath.length; ++i) {
      const f = i / 10
      const p = armPath[i]!
      if (i <= 10) p.lerpVectors(root, elbow, f)
      else p.lerpVectors(elbow, wrist, f - 1)
      p.x -= 0.075 * Math.abs(sin(f * PI))
      p.y += 0.12 * sin(f * PI * 0.5) + 0.067 * sin(f * PI)
      p.x -= 0.093 * bell((i - 10) / 1.56)
    }
    thumb.set(wrist.x - 0.152, wrist.y + 0.11, wrist.z + side * 0.124)
    hook.set(thumb.x - 0.025, thumb.y + 0.08, thumb.z + side * 0.136)
    // Fan from the carpus. A loaded hand flexes posteriorly as it twists
    // through the air, but the roots are pinned to the wrist and the hip.
    for (let j = 0; j < fingers.length; j++) {
      const rib = fingers[j]!
      const reach = reachByFinger[j]!
      const sweep = sweepByFinger[j]!
      for (let i = 0; i <= 10; i++) {
        const u = i / 10,
          bow = 4 * u * (1 - u)
        const a = 0.076 + hand * (1 - u) + tip * u - 0.172 * u - 0.139 * u * u * u + gust
        const q = rib[i]!
        if (j === 5) {
          q.set(
            wrist.x * (1 - u) + hip.x * u + 0.112 * bow,
            wrist.y * (1 - u) + hip.y * u + 0.125 * bow,
            wrist.z * (1 - u) + (hip.z + side * 0.161) * u,
          )
          continue
        }
        const span = reach * (reach < 0 ? 1 : cos(a)) * (1 - 0.055 * fold)
        const trailing = j / 5
        q.set(
          wrist.x +
            u * (sweep + fold * (1 - trailing)) -
            bow * (j === 0 ? 0.608 : 0.135 + 0.078 * sin(PI * u)),
          wrist.y + u * (max(0.22, reach) * sin(a) - 0.53 * trailing) + (0.167 + 0.08 * load) * bow,
          wrist.z + side * (u * span + bow * 0.108),
        )
      }
    }
    return force
  }
}

// Endpoints include time, position, tangent in metres per second, and bank.
// Cubic Hermite joins keep velocity continuous through the dive and pull-out.
type FlightKey = [number, number, number, number, number, number, number, number]
const arc: FlightKey[] = [
  [0, -11, 26.1, -39.6, 8.6, -0.75, 5.27, 0.08],
  [1.3, 1.3, 24.1, -32, 9, -2.46, 4.36, 0.16],
  [2.7, 9.4, 19.4, -25, 0.72, -4.12, 4.51, 0.72],
  [4, 5.9, 14.8, -20.7, -5.97, -2.63, 2.67, 0.18],
  [5.1, -1.15, 12.95, -18.92, -6.65, -0.17, 0.61, 0.203],
  [6.2, -8.4, 14.2, -20.7, -6.29, 2.18, -3.28, -0.19],
  [7.7, -16, 18, -27.55, -3.85, 2.69, -5.42, -0.31],
  [10.8, -21.2, 25.6, -49.64, 0.65, 1.74, -8.03, 0.173],
]
function traverse(position: Point, angles: THREE.Euler, t: number, beat: number) {
  let n = 0
  while (n < arc.length - 2 && arc[n + 1]![0] < t) n++
  const a = arc[n]!,
    b = arc[n + 1]!
  const dt = b[0] - a[0],
    u = (t - a[0]) / dt,
    end = u * u * (3 - 2 * u)
  const v0 = u * (1 - u) ** 2,
    v1 = u * u * (u - 1)
  const slope = (6 * u * (1 - u)) / dt
  const axis = (i: number) => a[i]! + (b[i]! - a[i]!) * end + dt * (v0 * a[i + 3]! + v1 * b[i + 3]!)
  const rate = (i: number) =>
    (b[i]! - a[i]!) * slope + (3 * u * u - 4 * u + 1) * a[i + 3]! + (3 * u * u - 2 * u) * b[i + 3]!
  const x = rate(1),
    y = rate(2),
    z = rate(3)
  position.set(axis(1), axis(2) - 0.224 * beat, axis(3))
  const roll =
    a[7] + (b[7] - a[7]) * end + 0.034 * sin(2.08 * t) + 0.221 * exp(-(((t - 5.87) / 0.62) ** 2))
  const yaw = Math.atan2(z, -x)
  const tilt = -Math.atan2(y, Math.hypot(x, z)) * 0.82 + 0.055 * beat
  angles.set(roll, yaw, tilt, 'YZX')
}
function dragon(scene: THREE.Scene) {
  const skin = new Skin()
  const left = wing(skin, -1),
    right = wing(skin, 1)
  // Long, articulated neck, deep sternum and tapering tail. Axial sections
  // are [longitudinal distance, height, vertical radius, horizontal radius].
  const trunk: [number, number, number, number][] = [
    [-3.17, -0.056, 0.006, 0.045],
    [-3.104, -0.016, 0.091, 0.133],
    [-2.942, -0.032, 0.082, 0.146],
    [-2.787, -0.014, 0.146, 0.198],
    [-2.617, 0.011, 0.216, 0.228],
    [-2.479, 0.015, 0.222, 0.213],
    [-2.334, -0.022, 0.181, 0.161],
    [-2.185, -0.074, 0.164, 0.141],
    [-1.991, -0.092, 0.168, 0.151],
    [-1.791, -0.066, 0.172, 0.164],
    [-1.588, -0.017, 0.196, 0.173],
    [-1.384, 0.035, 0.229, 0.21],
    [-1.162, 0.069, 0.268, 0.239],
    [-0.96, 0.096, 0.323, 0.283],
    [-0.71, 0.065, 0.394, 0.374],
    [-0.49, 0.011, 0.445, 0.421],
    [-0.212, -0.025, 0.463, 0.419],
    [0.14, -0.073, 0.413, 0.344],
    [0.417, -0.086, 0.341, 0.263],
    [0.634, -0.057, 0.293, 0.24],
    [0.868, -0.04, 0.239, 0.226],
    [1.03, -0.046, 0.208, 0.197],
  ]
  const tail = trunk.length - 1
  for (let i = 1; i <= 28; i++) {
    const u = i / 28
    const r = 0.013 + 0.183 * (1 - u) ** 1.27 + 0.031 * exp(-(((u - 0.9) / 0.052) ** 2))
    trunk.push([1.03 + 4.32 * u, -0.046 - 0.6 * u + 0.2 * u * u, 1.11 * r, r])
  }
  // Heavier nape, with a gradual taper into the shoulder girdle.
  for (let i = 3; i < 17; i++) {
    const strength = 1 + 0.225 * exp(-(((i - 8) / 4.3) ** 2))
    trunk[i]![2] *= strength
    trunk[i]![3] *= strength
  }
  const centers = trunk.map(([x, y]) => v(x, y, 0))
  const spines = trunk.map(() => v())
  const tailLink = trunk.map(([x, y], i) =>
    i > tail ? Math.hypot(x - trunk[i - 1]![0], y - trunk[i - 1]![1]) : 0,
  )
  // Rest-space weights define paired breast muscles with a narrow keel,
  // a shoulder blade on each side, and an opposing oblique down the flank.
  // Skin, bony plates and crest read a single deformed set of sections.
  const rings = trunk.map(([x, , h, w], i) =>
    Array.from({ length: 32 }, (_, j) => {
      const a = (j * turn) / 32,
        y = cos(a),
        z = sin(a)
      const crease = 1 + 0.016 * cos(a * 8) * sin(i * 2.721)
      const chest = bell((x + 0.44 - 0.19 * y) / 0.57)
      const keel = chest * bell((y + 1) / 0.075)
      const pec = chest * bell((y + 0.62) / 0.51) * (1 - 0.68 * keel)
      const scapula = bell((x + 0.41 - 0.28 * y) / 0.48) * bell((y - 0.46) / 0.45)
      const flank = bell((x - 0.23 + 0.26 * y) / 0.41) * bell((y + 0.19) / 0.68)
      const throat = bell((x + 1.92) / 0.52) * bell((y + 0.73) / 0.49)
      const base = 0.082 * pec + 0.034 * keel + 0.064 * scapula - 0.021 * flank
      return {
        y,
        z,
        pec,
        scapula,
        flank,
        throat,
        height: h * crease + base,
        width: w * crease + base,
        point: v(),
      }
    }),
  )
  const up = v(),
    lateral = v(),
    along = v()
  const section = (p: Point, i: number, j: number, t: number) => {
    p.lerpVectors(rings[i]![j]!.point, rings[i]![(j + 1) % 32]!.point, t)
  }
  const nextSection = v()
  const headBasis = new THREE.Quaternion()
  const jawBasis = new THREE.Quaternion()
  const hinge = v(0, 0, 1)
  const jawAxis = v()
  const tint = 0x333133
  skin.grid(
    trunk.length - 1,
    32,
    tint,
    (i, j) => {
      const a = (j * turn) / 32
      return 0.91 + 0.37 * cos(a) + 0.079 * sin(i * 2.43 + (j * PI) / 4)
    },
    (p, i, j) => p.copy(rings[i]![j % 32]!.point),
    1,
  )
  // Individual overlapping scutes on the flanks and along the belly.
  // Plates straddle adjacent moving cross sections rather than hovering
  // over the skin. Each has a convex shoulder and a pointed free end.
  for (let i = 6; i < 37; i++) {
    const ring = trunk[i]!
    const length = trunk[i + 1]![0] - ring[0]
    const taper = 1 - 0.62 * max(0, (i - 18) / 19)
    const count = i > 24 ? 5 : 9
    for (let k = 0; k < count; ++k) {
      if (i % 2 === 1 && (k === 0 || k === 1 || k === count - 1)) continue
      const belly = k === 0
      const base = PI + (k * turn) / count
      const ridge = belly ? 0.028 : 0.037
      const links = Array.from({ length: 20 }, (_, index) => {
        const u = Math.floor(index / 5) / 3,
          side = (index % 5) * 0.5 - 1
        const radial = 1 - 0.75 * u * u
        const q = 0.016 + u * (0.987 - 0.26 * side * side)
        const a = base + side * radial * (PI / count) * 1.21
        const plate = taper * (-0.019 + (0.019 + ridge * radial) * (1 - side * side) * sin(u * 2.83))
        const col = (a / turn) * 32
        const j = Math.floor(col)
        return {
          j: j % 32,
          t: col - j,
          q,
          offset: v(length * u * 0.096, cos(a) * plate, sin(a) * plate),
        }
      })
      skin.grid(
        3,
        4,
        belly ? 0x665548 : 0x3f3938,
        (m, n) => 0.55 + 0.17 * m + 0.145 * sin((n * PI) / 4),
        (p, m, n) => {
          const { j, t, q, offset } = links[m * 5 + n]!
          section(p, i, j, t)
          section(nextSection, i + 1, j, t)
          p.lerp(nextSection, q).add(offset)
        },
      )
    }
  }
  // Curved spines with a broad bony root taper into the caudal ridge.
  for (let i = 5; i < 45; ++i) {
    const thick = 0.109 * (1 - i / 48)
    skin.grid(
      5,
      7,
      0x41372e,
      (u, j) => 0.61 + 0.082 * u + 0.1 * cos((j * turn) / 7),
      (p, u, j) => {
        const t = u / 5,
          a = (j * turn) / 7
        const r = thick * (1 - t) ** 1.18
        p.lerpVectors(centers[i]!, spines[i]!, t)
        p.y += trunk[i]![2] * 0.71 * (1 - t)
        p.x += cos(a) * r - 0.071 * sin(t * PI)
        p.z += sin(a) * r * 0.59
      },
    )
    if (i < 30)
      skin.grid(
        3,
        3,
        tint,
        () => 0.88,
        (p, y, x) => {
          p.lerpVectors(centers[i]!, spines[i]!, y / 3).lerp(centers[i + 1]!, x / 3)
        },
      )
  }
  const skull: { point: Point; offset: Point; jaw: boolean }[] = []
  const head = (x: number, y: number, z: number, jaw = false) => {
    const point = v()
    skull.push({ point, offset: v(x, y, z), jaw })
    return point
  }
  const oval = (
    at: Point,
    w: number,
    h: number,
    d: number,
    tint: number,
    rotation?: THREE.Quaternion,
  ) => {
    skin.grid(
      6,
      9,
      tint,
      (_i, j) => 0.96 + 0.11 * cos((j * turn) / 9),
      (p, i, j) => {
        const lon = (j * turn) / 9,
          lat = (i / 6 - 0.5) * PI
        p.set(w * cos(lon) * cos(lat), h * sin(lat), d * sin(lon) * cos(lat))
        if (rotation) p.applyQuaternion(rotation)
        p.add(at)
      },
    )
  }
  const jawData = [
    [-0.551, -0.115, 0.014, 0.048],
    [-0.516, -0.15, 0.035, 0.095],
    [-0.421, -0.16, 0.054, 0.132],
    [-0.238, -0.17, 0.053, 0.159],
    [-0.073, -0.163, 0.094, 0.168],
    [0.08, -0.101, 0.106, 0.158],
    [0.146, -0.081, 0.042, 0.107],
  ] as const
  const jawRings = jawData.map(([x, y, h, w]) => ({ point: head(x, y, 0, true), h, w }))
  skin.grid(
    jawRings.length - 1,
    12,
    0x423936,
    (_i, j) => 0.73 - 0.19 * cos((j * turn) / 12),
    (p, i, j) => {
      const q = jawRings[i]!,
        a = (j * turn) / 12
      p.set(0, q.h * cos(a), q.w * sin(a))
        .applyQuaternion(jawBasis)
        .add(q.point)
    },
  )
  // Dark palate and a tongue carried by the mandible keep the sky from
  // showing through the back of the throat when the jaws open in the dive.
  oval(head(-0.117, -0.114, 0), 0.184, 0.095, 0.142, 0x301c1d, headBasis)
  oval(head(-0.275, -0.128, 0, true), 0.211, 0.037, 0.098, 0x733e35, jawBasis)
  const limbs = [-1, 1].map((side) => {
    // Paired brow ridges, recessed eyes, nostrils and swept crown horns.
    oval(head(-0.137, 0.019, side * 0.211), 0.096, 0.061, 0.031, 0x191715, headBasis)
    oval(head(-0.147, 0.021, side * 0.236), 0.047, 0.036, 0.017, 0xe69e44, headBasis)
    oval(head(-0.154, 0.019, 0.251 * side), 0.009, 0.028, 0.006, 0x171716, headBasis)
    oval(head(-0.164, 0.032, 0.255 * side), 0.009, 0.008, 0.004, 0xf2ddac, headBasis)
    oval(head(-0.489, 0.041, side * 0.095), 0.049, 0.023, 0.024, 0x211e1b, headBasis)
    // The lower teeth follow the mandible, opposite the larger upper canines.
    for (let i = 0; i < 4; i++) {
      const x = -0.462 + 0.066 * i,
        z = side * (0.103 + i * 0.013)
      skin.bone(
        head(x, -0.134, z, true),
        head(x + 0.016, -0.069 + 0.009 * sin(3.37 * i), z, true),
        0.017,
        0,
        0xb8a082,
      )
    }
    const horns = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8
      return head(
        0.082 + 0.66 * t,
        0.097 + 0.304 * t + 0.09 * sin(t * turn),
        side * (0.113 + 0.192 * t + 0.067 * sin(t * PI)),
      )
    })
    spar(skin, horns, 0.106, 0.004, 0x594738)
    for (let i = 0; i < 5; i++) {
      const x = -0.474 + 0.059 * i
      const z = side * (0.102 + i * 0.012)
      skin.bone(
        head(x, -0.094, z),
        head(x + 0.018, -0.151 - 0.05 * (1 - (i % 2)), z),
        0.019,
        0,
        0xb9a78d,
      )
    }
    skin.bone(centers[5]!, head(0.493, 0.033, side * 0.363), 0.081, 0, tint)
    skin.bone(centers[5]!, head(0.417, -0.152, side * 0.244), 0.057, 0, tint)
    skin.bone(
      head(-0.236, 0.062, 0.17 * side),
      head(0.087, 0.164, 0.205 * side),
      0.039,
      0.061,
      0x57473c,
    )
    skin.bone(centers[6]!, head(0.194, -0.289, 0.097 * side), 0.082, 0, tint)
    const rear = v(0.62, -0.113, 0.137 * side),
      knee = v(),
      heel = v(),
      foot = v()
    const haunch = leg(
      skin,
      [rear, knee, heel, foot],
      [0.204, 0.224, 0.214, 0.176, 0.136, 0.141, 0.128, 0.091, 0.074, 0.068, 0.062, 0.069, 0.079],
      side,
    )
    oval(foot, 0.109, 0.087, 0.084, tint)
    const claws = Array.from({ length: 3 }, () => {
      const joint = v(),
        nail = v()
      skin.bone(foot, joint, 0.047, 0.029, tint)
      skin.bone(joint, nail, 0.032, 0, 0x99836a)
      return { joint, nail }
    })
    const chest = v(-0.612, -0.063, 0.196 * side),
      elbow = v(),
      wrist = v(),
      palm = v()
    const foreleg = leg(
      skin,
      [chest, elbow, wrist, palm],
      [0.181, 0.204, 0.183, 0.143, 0.118, 0.119, 0.102, 0.081, 0.074, 0.069, 0.068, 0.068, 0.072],
      side,
    )
    oval(palm, 0.097, 0.078, 0.098, tint)
    oval(wrist, 0.092, 0.086, 0.089, tint)
    const hooks = Array.from({ length: 3 }, () => {
      const claw = v(),
        end = v(),
        knuckle = v()
      skin.bone(palm, claw, 0.045, 0.033, tint)
      skin.bone(claw, knuckle, 0.036, 0.023, 0x76614a)
      skin.bone(knuckle, end, 0.024, 0, 0xa38967)
      return { claw, knuckle, end }
    })
    return (t: number, push: number) => {
      const hang =
        0.049 * sin(2.03 * t + side) +
        0.041 * stroke(t - 0.28) -
        0.132 * exp(-(((t - 5.1) / 0.63) ** 2))
      const reach = bell((t - 4.94 + 0.099 * side) / 0.66)
      const tuck = bell((t - 5.61 - 0.124 * side) / 0.43)
      const trail = stroke(t - 0.44 + 0.06 * side)
      rear.copy(centers[19]!)
      rear.z += 0.177 * side
      rear.y -= 0.063
      knee.set(0.36 + 0.13 * tuck, -0.397 + hang, 0.31 * side)
      heel.set(0.97 + 0.09 * tuck, -0.38 + hang + 0.093 * trail, 0.242 * side)
      foot.set(1.15 + 0.127 * reach, -0.584 + hang + 0.148 * trail, (0.21 + 0.072 * reach) * side)
      chest.copy(centers[15]!)
      chest.x -= 0.128 + 0.068 * push
      chest.y -= 0.135
      chest.z += (0.253 + 0.069 * push) * side
      elbow.set(-0.122 - 0.141 * reach, -0.348 + hang, (0.31 + 0.125 * reach) * side)
      wrist.set(-0.39 - 0.32 * reach, -0.629 + hang + 0.11 * tuck, (0.29 + 0.154 * reach) * side)
      palm.set(-0.28 - 0.51 * reach, -0.713 + hang - 0.059 * reach, (0.242 + 0.122 * reach) * side)
      haunch(tuck + 0.28 * push, reach)
      foreleg(1 - reach, reach)
      for (let i = 0; i < 3; ++i) {
        const { joint, nail } = claws[i]!
        joint.set(foot.x + 0.138, foot.y - 0.113 + i * 0.064, foot.z + (i - 1) * 0.069 * side)
        nail.set(joint.x + 0.051 - 0.048 * tuck, joint.y - 0.111, joint.z)
        const hook = hooks[i]!
        hook.claw.set(
          palm.x + 0.128 - i * 0.089,
          palm.y - 0.069 - i * 0.023,
          palm.z + side * (i - 1) * 0.073,
        )
        hook.knuckle.set(hook.claw.x + 0.031, hook.claw.y - 0.068, hook.claw.z - 0.007 * side)
        hook.end.set(hook.claw.x + 0.008, hook.claw.y - 0.132, hook.claw.z - 0.018 * side)
      }
    }
  })

  const actor = skin.attach(scene, 7.4)
  const { mesh } = actor
  const gaze = new THREE.Euler(0, 0, 0, 'YZX')
  const skullPivot = v()
  const caudal = v(),
    previous = v()
  mesh.name = 'Drake above the pass'
  mesh.scale.setScalar(1.078)
  dragonLight(mesh.material)
  // Draw between the high cloud bank and the rain, including in the reflection.
  mesh.renderOrder = -4
  return (seconds: number, progress: number) => {
    const t = seconds % 37
    const opacity = smooth((t - 0.2) / 1.65) * smooth((10.8 - t) / 3.1) * smooth((29 - progress) / 6)
    mesh.visible = opacity > 0.001
    if (!mesh.visible) return
    const beat = stroke(t - 0.218)
    mesh.material.opacity = opacity
    traverse(mesh.position, mesh.rotation, t, beat)
    const jawAngle = 0.023 + 0.432 * bell((t - 5.03) / 0.51)
    const neckTurn = 0.33 * exp(-(((t - 4.71) / 0.93) ** 2))
    const dive = exp(-(((t - 5.09) / 0.72) ** 2))
    // The head sights the bridge before the wings level. Counter-bank
    // only the skull, fading that orientation along the flexible nape.
    gaze.set(-0.53 * mesh.rotation.x, 0.61 * neckTurn, 0.132 * dive - 0.081 * beat)
    headBasis.setFromEuler(gaze)
    jawBasis.setFromAxisAngle(hinge, jawAngle).premultiply(headBasis)
    const brace = bell((t - 5.18) / 0.37)
    const inhale = bell((t - 4.71) / 0.33)
    const throat = bell((t - 5.08) / 0.28)
    for (let i = 0; i < centers.length; i++) {
      const row = trunk[i]!,
        joint = centers[i]!
      const u = max(0, (i - tail) / 28)
      const neck = smooth((15 - i) / 10)
      const wave = 1.81 * t - 5.58 * u + 1.22
      const bow = 4 * neck * (1 - neck)
      const lag = stroke(t - 0.19 - 0.4 * neck)
      const rib = bell((row[0] + 0.22) / 0.69)
      joint.set(
        row[0] - 0.045 * rib * brace,
        row[1] +
          neck * (0.108 * sin(t * 1.77) + 0.13 * lag - 0.276 * dive) +
          bow * (0.137 * brace - 0.107 * beat) +
          rib * (0.079 * inhale - 0.067 * brace),
        neck * (0.113 * sin(t * 1.32) + neckTurn) + 0.145 * bow * sin(t * 2.31 - neck),
      )
      // Propagate the pitch and yaw impulse down the vertebrae with lag.
      // Integrate directions, not offsets: no stretching as the tail turns.
      if (i >= tail) {
        caudal.set(
          row[0],
          row[1] + u * (0.51 * sin(wave) + 0.57 * stroke(t - 1.11 * u) - 0.41 * dive * u),
          0.82 * u * sin(wave - 1.86) - 0.65 * u * u,
        )
        if (i > tail) {
          joint
            .subVectors(caudal, previous)
            .setLength(tailLink[i]!)
            .add(centers[i - 1]!)
        }
        previous.copy(caudal)
      }
    }
    skullPivot.copy(centers[4]!)
    for (let i = 0; i <= 9; i++) {
      caudal
        .set(trunk[i]![0] - trunk[4]![0], trunk[i]![1] - trunk[4]![1], 0)
        .applyQuaternion(headBasis)
        .add(skullPivot)
      centers[i]!.lerp(caudal, smooth((10 - i) / 4))
    }
    const leftForce = left(t - 0.038, centers[15]!, centers[tail]!)
    const rightForce = right(t + 0.038, centers[15]!, centers[tail]!)
    for (let i = 0; i < rings.length; i++) {
      const center = centers[i]!
      const prev = max(0, i - 1),
        next = Math.min(rings.length - 1, i + 1)
      along.subVectors(centers[next]!, centers[prev]!)
      if (i < tail) along.y -= trunk[next]![1] - trunk[prev]![1]
      along.normalize()
      up.set(0, 1, 0)
      lateral.crossVectors(along, up).normalize()
      up.crossVectors(lateral, along)
      // Rotate all skull vertices around the same pivot as eyes and horns.
      if (i <= 6) {
        up.set(0, 1, 0).applyQuaternion(headBasis)
        lateral.set(0, 0, 1).applyQuaternion(headBasis)
      }
      for (const r of rings[i]!) {
        const { push, lift } = r.z < 0 ? leftForce : rightForce
        const pull = r.pec * push,
          raise = r.scapula * lift
        const expand = 0.119 * pull + 0.096 * raise + 0.057 * r.throat * throat
        const ribs = (0.034 * inhale - 0.029 * push) * r.flank
        r.point
          .copy(center)
          .addScaledVector(up, r.y * (r.height + expand + ribs))
          .addScaledVector(lateral, r.z * (r.width + expand + 1.25 * ribs))
        r.point.x += 0.092 * (raise - pull)
      }
      const u = max(0, (i - tail) / 28)
      const height = (0.069 + (i % 2) * 0.053 + 0.152 * smooth((15 - i) / 10)) * (1 - u)
      spines[i]!.copy(rings[i]![0]!.point)
        .addScaledVector(up, height)
        .addScaledVector(along, 0.152 - 0.061 * u)
    }
    jawAxis.set(0, -0.091, 0).applyQuaternion(headBasis).add(skullPivot)
    for (const { point, offset, jaw } of skull) {
      point.copy(offset)
      if (jaw) {
        point.y += 0.091
        point.applyQuaternion(jawBasis).add(jawAxis)
      } else {
        point.applyQuaternion(headBasis).add(skullPivot)
      }
    }
    limbs[0]!(t, leftForce.push)
    limbs[1]!(t, rightForce.push)
    actor.pose()
    mesh.geometry.computeVertexNormals()
  }
}

export function createLife(scene: THREE.Scene) {
  const walk = travellers(scene)
  const fly = dragon(scene)
  return (t: number, progress: number, x: number, elapsed: number) => {
    walk(0.36 * t + 0.64 * elapsed, progress, x)
    fly(t, progress)
  }
}
