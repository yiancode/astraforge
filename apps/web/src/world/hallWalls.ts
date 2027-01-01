import * as T from 'three'
import { type Workshop, pi, sides } from './atelier'

const rise = T.MathUtils.smoothstep
const strip = (v: number, a: number, b: number, bevel: number) =>
  rise(v, a - bevel, a) * (1 - rise(v, b, b + bevel))

// Coordinates in the hall and aisle plates are measured from the upper left.
// One continuous indexed surface closes the reveals, even when looking up
// from a side aisle. Closely spaced cuts are reserved for the mouldings.
function relief(
  half: number,
  height: number,
  widthM: number,
  heightM: number,
  cuts: number[],
  rows: number[],
  sample: (x: number, y: number) => [depth: number, exposure: number],
) {
  const xAxis = [...new Set([0, half, ...cuts].flatMap((x) => [x, -x]))].sort((a, b) => a - b)
  const yAxis = [0, ...rows, height]
  const xyz: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const stride = xAxis.length
  for (const y of yAxis) {
    for (const x of xAxis) {
      const i = xyz.length / 3
      const [depth, ao] = sample(Math.abs(x), y)
      const u = 0.5 + x / (2 * half),
        v = 1 - y / height
      const edge = rise(half - Math.abs(x), 0, 20)
      const light = ao * (0.53 + 0.47 * rise(v, 0, 0.041)) * (0.68 + 0.32 * edge)
      xyz.push((u - 0.5) * widthM, v * heightM, depth * edge)
      uv.push(u, v)
      colors.push(light, light, light)
      if (i >= stride && i % stride !== 0) {
        indices.push(i - stride - 1, i - 1, i, i - stride - 1, i, i - stride)
      }
    }
  }
  // Bake the local horizon in four directions. The same shelf casts a deeper
  // shade into a narrow book slot than it does over a wide panel. Lighting
  // is attached to the stone in both the main and the reflection pass.
  for (let i = 0; i < xyz.length; i += 3) {
    const col = (i / 3) % stride
    let occlusion = 0
    for (const step of [-stride, -1, 1, stride]) {
      let horizon = 0
      for (let k = 1; k <= 5; k++) {
        if (Math.abs(step) === 1 && (col + k * step < 0 || col + k * step >= stride)) break
        const j = i + 3 * step * k
        if (j < 0 || j >= xyz.length) break
        const distance = Math.abs(xyz[j]! - xyz[i]!) + Math.abs(xyz[j + 1]! - xyz[i + 1]!)
        if (distance >= 0.76) break
        const height = Math.max(0, xyz[j + 2]! - xyz[i + 2]!)
        horizon = Math.max(horizon, (height / (distance + height)) * (1 - distance / 0.76))
      }
      occlusion += horizon * (step === -stride ? 0.25 : 0.16)
    }
    const tint = colors[i]! * (1 - occlusion)
    colors[i] = colors[i + 1] = colors[i + 2] = tint
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  return g
}

function eastEnd() {
  return relief(
    627,
    1254,
    18.3,
    16.99,
    [
      3, 9, 28, 43, 50, 56, 77, 91, 95, 104, 112, 120, 129, 144, 149, 154, 162, 173, 183, 193, 201, 209, 216,
      225, 231, 239, 251, 265, 273, 284, 292, 306, 326, 347, 366, 386, 395, 403, 430, 487, 549, 579, 588, 596,
      610,
    ],
    [
      23, 55, 80, 97, 117, 138, 148, 166, 190, 214, 236, 263, 290, 312, 336, 358, 376, 389, 403, 424, 445,
      460, 483, 506, 534, 566, 629, 711, 760, 791, 797, 806, 815, 822, 829, 843, 881, 893, 899, 904, 912, 920,
      928, 960, 977, 988, 995, 1007, 1019, 1034, 1054, 1065, 1080, 1112, 1154, 1189, 1205, 1214, 1220, 1227,
      1233, 1240, 1245,
    ],
    (x, y) => {
      // Stone tracery stands clear of the glazing. The rose and the lancets
      // share the same recess, but the vertical members end below the rose.
      const arch = 384 - Math.sqrt(Math.max(0, 399 ** 2 - (120 + x) ** 2))
      const opening = strip(y, arch + 8, 797, 16) * (1 - rise(x, 265, 286))
      const rose = Math.hypot(x, y - 263)
      const ring = strip(rose, 117, 122, 13) + strip(rose, 191, 197, 12)
      const bars = Math.min(x, Math.abs(x - 50), Math.abs(x - 95), Math.abs(x - 147), Math.abs(x - 213))
      const mullion = rise(y, 430, 540) * (1 - rise(bars, 1, 9))
      const ribs = Math.max(ring, mullion)
      const pier = strip(x, 325, 366, 35) * (1 - rise(y, 908, 933))
      const tapestry = strip(x, 403, 580, 10) * strip(y, 389, 870, 15)
      const sill = strip(y, 812, 822, 9) * (1 - rise(x, 274, 292))
      let depth = opening * (-0.43 + 0.31 * ribs) + 0.35 * pier + 0.18 * sill
      depth += tapestry * (0.2 + 0.041 * Math.sin(x * 0.079))
      let light = 1 - 0.22 * opening * (1 - ribs) * (1 - rise(rose, 190, 218)) * rise(rose, 145, 191)
      light -= 0.12 * strip(x, 288, 312, 18) * (1 - rise(y, 890, 925))

      // The mantel projects toward the viewer while both cheeks run back to
      // the firebrick. The foot of the hearth returns to the room floor.
      const mantel = strip(x, 0, 224, 14) * strip(y, 902, 1243, 8)
      const jamb = strip(x, 177, 211, 12) * strip(y, 917, 1234, 9)
      const crown = 994 + 0.24 * x + 0.0011 * x * x + 0.012 * Math.max(0, x - 117) ** 2
      const firebox = (1 - rise(x, 106, 149)) * strip(y, crown + 23, 1213, 22)
      const lip = strip(y, 902, 910, 7) + strip(y, 1232, 1239, 6)
      depth += mantel * (0.54 + 0.21 * lip - 1.32 * firebox) + 0.22 * jamb
      light -= mantel * (0.14 * strip(y, 914, 921, 10) + 0.1 * strip(x, 149, 163, 12))
      return [depth, light]
    },
  )
}

function aisle() {
  return relief(
    512,
    1536,
    6.34,
    16,
    [
      40, 63, 70, 79, 89, 97, 131, 164, 178, 185, 198, 211, 225, 236, 249, 265, 272, 280, 297, 330, 357, 367,
      376, 407, 445, 461, 475, 490,
    ],
    [
      61, 104, 138, 165, 202, 235, 264, 292, 318, 346, 370, 395, 433, 489, 572, 624, 709, 821, 879, 894, 901,
      910, 926, 985, 1002, 1021, 1055, 1078, 1085, 1094, 1104, 1117, 1132, 1141, 1159, 1166, 1174, 1238, 1246,
      1255, 1320, 1327, 1335, 1397, 1405, 1414, 1420, 1433, 1497, 1511,
    ],
    (x, y) => {
      const crown = 122 + 0.57 * x + 0.0047 * x * x
      const reveal = strip(y, crown, 1094, 36) * (1 - rise(x, 178, 222))
      const bar = strip(x, 77, 81, 11) * rise(y, 303, 403)
      const outer = strip(x, 239, 256, 21) * (1 - rise(y, 862, 932))
      const sill = strip(y, 1121, 1141, 17) * (1 - rise(x, 218, 241))
      const casework = strip(x, 255, 490, 23) * strip(y, 903, 1418, 21)
      const rack = Math.max(strip(x, 285, 355, 11), strip(x, 380, 460, 13))
      const shelf = Math.min(...[1085, 1166, 1246, 1327, 1406].map((h) => Math.abs(y - h)))
      const books = rise(y, 988, 1021) * rack * rise(shelf, 0, 8)
      const cove = strip(x, 300, 434, 31) * strip(y, 262, 584, 46)
      const depth =
        reveal * (-0.52 + 0.32 * bar) +
        0.14 * outer +
        0.19 * sill +
        casework * (0.39 - 0.17 * books) +
        0.14 * cove
      const light = 0.98 - 0.15 * reveal * rise(x, 126, 178) - 0.11 * casework * books
      return [depth, light]
    },
  )
}

export function hallWalls(b: Workshop) {
  const hearth = new T.MeshBasicMaterial({ map: b.maps.hall, color: 0xfff9ee, vertexColors: true })
  const flame = { value: 0 }
  hearth.onBeforeCompile = (shader) => {
    shader.uniforms.firelight = flame
    shader.fragmentShader =
      'uniform float firelight;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 hearth = (vMapUv - vec2(.5, .091)) * vec2(6., 7.6);
      float reach = max(0., 1. - dot(hearth, hearth));
      diffuseColor.rgb *= 1. + firelight * reach * vec3(1., .71, .26);
      `,
      )
  }
  const end = new T.Mesh(eastEnd(), hearth)
  end.position.set(0, -0.016, -57)
  b.scene.add(end)

  // Reuse the one carved section on both sides. Keep a single moon in the
  // building by sampling the opposite lancet behind the other panes.
  const bay = aisle()
  const moonlit = new T.MeshBasicMaterial({ map: b.maps.aisle, color: 0xf3e4d9, vertexColors: true })
  const overcast = moonlit.clone()
  overcast.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      if (vMapUv.x > .585 && vMapUv.x < .678 && vMapUv.y > .578 && vMapUv.y < .778) {
        vec2 uvSky = vec2(1. - vMapUv.x, vMapUv.y);
        float sky = smoothstep(.578,.66,uvSky.y) * (1. - smoothstep(.72,.778,uvSky.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * texture2D(map,uvSky).rgb, sky);
      }
      `,
    )
  }
  const back = overcast.clone()
  back.color.set(0xb8aba2)
  back.onBeforeCompile = overcast.onBeforeCompile
  const wall = (mat: T.Material, x: number, z: number, yaw: number, w: number, h: number, depth: number) => {
    const mesh = new T.Mesh(bay, mat)
    mesh.position.set(x, -0.016, z)
    mesh.scale.set(w / 6.34, h / 16, depth)
    mesh.rotation.y = yaw
    b.scene.add(mesh)
  }
  for (const s of sides) {
    wall(back, s * 5.98, -38.23, pi, 6.24, 16.45, 0.26)
    for (let j = 0; j < 3; j++) {
      const windows = s === -1 && j === 1 ? moonlit : overcast
      wall(windows, s * 8.96, -41.24 - j * 6.34, -s * pi * 0.5, 6.34, 16, 1)
    }
  }
  return (t: number) => {
    flame.value = 0.13 * Math.sin(t * 8.3) + 0.09 * Math.sin(t * 14.1 + 0.42) + 0.04 * Math.sin(t * 23)
  }
}
