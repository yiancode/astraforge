import * as T from 'three'
import { type Workshop, rnd, sides } from './atelier'

// The two masonry plates have white backgrounds. Sampling
// them at a distance mixes that field into the colour of the roof, even on
// pixels that survive a simple discard. Estimate the pigment *under* the
// matte, then use MSAA coverage to keep the finials and evergreen tips.
// A coloured window is not part of the key.
export const skyline = `
  float white = min(plate.r, min(plate.g, plate.b));
  float key = smoothstep(.155, .65, white);
  float coverage = 1. - key;
  if (coverage < .21) discard;
  float spill = smoothstep(.125,.39,white);
  vec3 slate = vec3(.028,.04,.056) + .2 * (plate.rgb - vec3(white));
  plate.rgb = mix(plate.rgb, slate, spill);
  diffuseColor.a *= coverage;
`

// Relief on the gatehouse makes the towers turn away from the central
// entrance. Its opening stays on the same plane as the masonry arch.
export function towers() {
  const geometry = new T.PlaneGeometry(22.6, 18.4, 104, 64)
  const positions = geometry.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const x = Math.abs(positions.getX(i))
    const h = positions.getY(i) + 9.2
    const taper = 1 - 0.8 * T.MathUtils.smoothstep(h, 13.12, 18.4)
    const radius = 2.61 * taper
    const curve = Math.sqrt(Math.max(0, radius ** 2 - (x - 7.51) ** 2))
    const shoulder = T.MathUtils.smoothstep(x, 4, 6.1)
    const drop = T.MathUtils.smoothstep(x, 9.03, 11.3)
    positions.setZ(
      i,
      (0.36 * shoulder - curve * 0.74 + 1.45 * drop) * T.MathUtils.smoothstep(h, 1.1, 5.5),
    )
  }
  geometry.computeVertexNormals()
  return geometry
}

// A broken, planted waterline on both shores. The exposed slate, moss and
// branches all come from the same small margin of the original gatehouse.
// The banks have depth so that vegetation actually passes in front of the
// foundations when seen obliquely. One draw call for both banks and all firs.
export function shoreline(b: Workshop) {
  const points: number[] = [],
    coords: number[] = [],
    colors: number[] = [],
    triangles: number[] = []
  type Sample = (u: number, v: number) => void
  const patch = (n: number, m: number, sample: Sample) => {
    const offset = points.length / 3
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        sample(i / n, j / m)
        if (!i || !j) continue
        const d = offset + j * (n + 1) + i
        triangles.push(d - n - 2, d - 1, d, d - n - 2, d, d - n - 1)
      }
  }
  function vertex(x: number, y: number, z: number, u: number, v: number, l: number) {
    points.push(x, y, z)
    coords.push(u, v)
    colors.push(l * 0.69, l * 0.81, l * 0.9)
  }
  for (const castle of [false, true])
    for (const side of sides) {
      const front = castle ? 1 : -1
      const baseZ = castle ? -36.2 : -0.36
      const centre = (castle ? 24 : 11.3) + side * 0.62
      const width = centre + (castle ? 16 : 13)
      const seed = (castle ? 952 : 713) + side * 225
      const crown = (x: number) => Math.exp(-(((x - centre) / (castle ? 6.8 : 5.2)) ** 2))
      const height = (x: number) => {
        const broken =
          0.3 * Math.sin(x * 1.36 + seed) + 0.147 * Math.cos(x * 2.64) + 0.063 * Math.sin(x * 4.8)
        const h = (castle ? 0.99 : 1.63) + crown(x) * ((castle ? 3.94 : 3.76) + side * 0.72)
        return (
          h * T.MathUtils.smoothstep(x, 4.8, 8) +
          broken -
          14.8 * T.MathUtils.smoothstep(x, centre + 4.6, width) ** 2
        )
      }
      const azimuth = (x: number) =>
        1.53 +
        0.47 * Math.cos(x * 0.83) +
        1.4 * crown(x) -
        6.2 * T.MathUtils.smoothstep(x, centre + 1, width)
      // Follow two profiles: fractured overhangs at the rim and a wider,
      // darker skirt running below the lake. Avoid a repeating UV scale.
      const count = castle ? 247 : 133
      patch(count, 22, (u, v) => {
        const x = 3.4 + (width - 3.4) * u
        const k = Math.round(u * count) + seed
        const r = rnd(k + Math.round(v * 22) * 197)
        const y = T.MathUtils.lerp(-15, height(x) + 0.098 * (rnd(k) - 0.5), 1 - (1 - v) ** 2)
        const slope = T.MathUtils.smoothstep(1 - v, 0, 0.52)
        const lip = slope * (1.6 + 0.37 * Math.sin(x * 1.83)) + (r - 0.55) * 0.083
        const edge = T.MathUtils.smoothstep(y, -4, 2)
        const glow = (0.37 + 0.57 * edge) * (0.74 + 0.18 * r + 0.075 * Math.cos(x * 3))
        // UVs outside the atlas select the world-space cliff material.
        vertex(side * x, y, baseZ + front * (azimuth(x) + lip), 2, v, glow)
      })
      // Each tree is two intersecting sections, with a bend and unequal
      // branch spans. Duplicate only the unobstructed half of the spruce.
      for (let i = 0; i < 29; i++) {
        const k = seed + i * 51
        const x = centre + (rnd(k) * 2 - 1) * (castle ? 9.5 : 6.14) + 1.84
        const near = rnd(k + 4)
        const z = baseZ + front * (azimuth(x) - 1.87 + near * 1.88)
        const y = height(x) - 2.3
        const h = (3.66 + 5.85 * rnd(k + 3)) * (0.64 + 0.41 * crown(x))
        const w = h * (0.137 + 0.083 * rnd(k + 7))
        const l = (0.53 + 0.39 * rnd(k + 1)) * (0.64 + 0.36 * near)
        const lean = (0.5 - rnd(k + 2)) * 0.124
        for (let plane = 0; plane < 2; plane++) {
          const a = 0.31 * (rnd(k + 19) - 0.5) + side * front * (0.28 + plane * 1.51)
          patch(2, 5, (u, v) => {
            const edge = u * 2 - 1
            const dx = edge * w * (0.19 + 0.81 * T.MathUtils.smoothstep(v, 0, 0.52)) + v * h * lean
            const ty = v + (1 - v) * edge * 0.026
            vertex(
              side * x + Math.cos(a) * dx,
              y + h * v - 2.03 * (1 - v) ** 3,
              z + Math.sin(a) * dx,
              (63.6 - Math.abs(edge) * 61.9) / 1254,
              (365 + 395 * ty) / 1254,
              l * (0.55 + 0.51 * v),
            )
          })
        }
      }
    }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const material = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    map: b.maps.postern,
    vertexColors: true,
    alphaToCoverage: true,
  })
  material.onBeforeCompile = (shader) => {
    const rockVarying = `varying vec3 bluffPos; varying vec3 bluffNormal;\n`
    shader.vertexShader =
      rockVarying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      bluffPos = position;
      bluffNormal = normal;
    `,
      )
    shader.fragmentShader =
      rockVarying +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec4 plate;
      if (vMapUv.x > 1.5) {
        // Project the mossy slate found at the foot of the gatehouse
        // in three directions so steep and sloping faces keep their grain.
        vec3 pRock = bluffPos * .423 + vec3(1.6,.26,1.4);
        vec3 nRock = normalize(bluffNormal + vec3(.00001));
        vec3 wtRock = abs(nRock);
        wtRock *= wtRock;
        wtRock /= max(.00001,wtRock.x+wtRock.y+wtRock.z);
        vec3 tileRock = abs(fract(pRock*.5)*2.-1.);
        vec2 spanRock = vec2(.197,.22);
        plate = texture2D(map,vec2(.013,.019) + spanRock*tileRock.xy)*wtRock.z;
        plate += texture2D(map,vec2(.982,.022) - vec2(.194,-.204)*tileRock.zy)*wtRock.x;
        plate += texture2D(map,vec2(.012,.044) + spanRock*tileRock.xz)*wtRock.y;
        vec2 grainRock = abs(fract((bluffPos.xy + vec2(.52,.24)*bluffPos.z)*.495)*2.-1.);
        vec3 flecks = texture2D(map, vec2(.017,.012) + vec2(.17,.25)*grainRock).rgb;
        plate.rgb = mix(plate.rgb, flecks, .24) * (.77+.23*abs(nRock.y));
        float crownRock = smoothstep(.805,.978,vMapUv.y);
        vec3 leavesRock = texture2D(map,vec2(.016,.176) + vec2(.145,.104)*grainRock).rgb;
        plate.rgb = mix(plate.rgb, leavesRock, .51*crownRock);
        plate.rgb += vec3(.005,.008,.01);
      } else {
        plate = texture2D(map,vMapUv);
        ${skyline}
      }
      diffuseColor.rgb *= plate.rgb;
    `,
      )
  }
  b.scene.add(new T.Mesh(geometry, material))
}
