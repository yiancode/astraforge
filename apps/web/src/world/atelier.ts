import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Maps = Record<
  | 'valley'
  | 'castle'
  | 'hall'
  | 'aisle'
  | 'vault'
  | 'door'
  | 'floor'
  | 'stone'
  | 'postern'
  | 'lantern'
  | 'pillars',
  T.Texture
>
export const pi = Math.PI
export const sides = [-1, 1]
export const rnd = (v: number) => {
  const r = Math.sin(v * 78.233 + 0.1) * 43758.545
  return r - Math.floor(r)
}

export async function loadMaps(root: HTMLElement, renderer: T.WebGLRenderer, signal: AbortSignal) {
  const maps = {} as Maps
  const loader = new T.TextureLoader()
  const keys = [
    'valley',
    'castle',
    'hall',
    'aisle',
    'vault',
    'door',
    'floor',
    'stone',
    'postern',
    'lantern',
    'pillars',
  ] as const
  const done = await Promise.allSettled(
    keys.map(async (name) => {
      const texture = await loader.loadAsync(root.dataset[name] || '/crossing/' + name + '.webp')
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), name === 'floor' ? 8 : 4)
      if (['floor', 'stone', 'valley'].includes(name))
        texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping
      maps[name] = texture
    }),
  )
  if (signal.aborted || done.some((r) => r.status === 'rejected')) {
    for (const tex of Object.values(maps)) tex.dispose()
    throw Error('Incomplete environment')
  }
  return maps
}

// The stonework and fittings are baked into a handful of indexed static meshes.
// Texture coordinates are in metres rather than stretched to the shape of each block.
export class Workshop {
  private parts = new Map<T.Material, T.BufferGeometry[]>()
  stone: T.MeshBasicMaterial
  fluted: T.MeshBasicMaterial
  glass: T.MeshBasicMaterial
  iron = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  constructor(
    public scene: T.Scene,
    public maps: Maps,
  ) {
    this.fluted = new T.MeshBasicMaterial({ map: maps.pillars, vertexColors: true, side: T.DoubleSide })
    this.glass = new T.MeshBasicMaterial({ map: maps.lantern, vertexColors: true })
    // Dark wrought iron. The fire catches narrow edges of the brass, while the
    // pitted surfaces reflect a broad, cooler highlight from the sky.
    this.iron.onBeforeCompile = (s) => {
      const varyings = 'varying vec3 metalN,metalP;\n'
      s.vertexShader =
        varyings +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        metalN=mat3(modelMatrix)*normal;
        metalP=(modelMatrix*vec4(position,1.)).xyz;
      `,
        )
      s.uniforms.patina = { value: maps.stone }
      s.fragmentShader =
        varyings +
        'uniform sampler2D patina;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 N=normalize(metalN);
        vec3 V=normalize(cameraPosition-metalP);
        vec2 uvIron=vec2(metalP.x*.83+metalP.z*.47,metalP.y+metalP.z*.29);
        float grit=texture2D(patina,uvIron*1.37).g;
        float oxide=texture2D(patina,uvIron*.507).r;
        vec3 brushed=normalize(N+vec3(.42*(grit-.07),.65*(oxide-.07),0.));
        vec3 R=reflect(-V,brushed);
        float glint=pow(max(0.,dot(R,normalize(vec3(-.37,.55,.81)))),13.);
        float band=pow(1.-abs(R.y),8.);
        float rim=pow(1.-min(1.,abs(dot(N,V))),4.);
        diffuseColor.rgb*=.19+2.3*grit+oxide*2.6;
        diffuseColor.rgb+=vec3(.31,.225,.14)*(glint+band*.38+rim*.33)*(.56+grit*3.);
        diffuseColor.rgb+=vec3(.16,.19,.24)*pow(max(0.,R.y),4.)*(.39+oxide);
      `,
        )
    }
    this.stone = new T.MeshBasicMaterial({ map: maps.stone, vertexColors: true, side: T.DoubleSide })
  }
  add(g: T.BufferGeometry, mat: T.Material, color: number) {
    const pos = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv')
    const cols = new Float32Array(pos.count * 3)
    const c = new T.Color(color)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i)
      const indoors = z < -37
      let v = 0.71 + 0.32 * ny - 0.135 * nx + 0.08 * nz
      if (mat === this.glass) v = 1.68
      if (mat === this.fluted) v = 0.75 + nx * 0.12 + nz * 0.25
      let warmth = 0
      if (mat === this.stone) {
        const h = Math.abs(ny) > 0.7,
          f = Math.abs(nx) > Math.abs(nz)
        uv.setXY(i, (h ? x : f ? z : x) / 3.12, (h ? z : y) / 2.45)
        if (!indoors && y <= 1.15) v *= 0.58 + 0.47 * Math.max(y, 0)
        if (indoors) v *= 0.66
        const s = indoors ? Math.abs(x) - 7.6 : Math.abs(x) - 3.06
        const a = indoors ? Math.sin(((z + 38) * pi) / 6.3) : Math.sin(((z + 2.6) * pi) / 6.05)
        warmth = Math.exp(-s * s * 0.52 - a * a * 5 - (y - (indoors ? 3.6 : 1.58)) ** 2 * 0.67) * 0.85
      }
      cols[i * 3] = c.r * v * (1 + warmth * 2.9)
      cols[i * 3 + 1] = c.g * v * (1 + warmth * 0.66)
      cols[i * 3 + 2] = c.b * v * (1 - warmth * 0.42)
    }
    g.setAttribute('color', new T.BufferAttribute(cols, 3))
    const list = this.parts.get(mat) || []
    list.push(g.index ? g : g.setIndex(Array.from({ length: pos.count }, (_, i) => i)))
    this.parts.set(mat, list)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color = 0xaaaaaf,
    material: T.Material = this.stone,
    rot = 0,
  ) {
    this.add(new T.BoxGeometry(w, h, d).rotateY(rot).translate(x, y, z), material, color)
  }
  column(
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
    segments = 12,
    col = 0xd2cfcd,
    material: T.Material = this.stone,
  ) {
    const geo = new T.CylinderGeometry(top, bottom, h, segments).translate(x, y, z)
    if (material === this.stone) {
      // Keep a continuous cylindrical parametrization at every azimuth.
      const uv = geo.attributes.uv!
      this.add(geo, this.stone, col)
      for (let i = 0; i < 2 * (segments + 1); i++)
        uv.setXY(
          i,
          ((i % (segments + 1)) * Math.max(0.27, top * 1.62)) / segments,
          (y + (i <= segments ? h * 0.5 : -h * 0.5)) / 2.45,
        )
    } else this.add(geo, material, col)
  }
  ball(x: number, y: number, z: number, r: number, col: number, sy = 1) {
    this.add(new T.SphereGeometry(r, 10, 6).scale(1, sy, 1).translate(x, y, z), this.iron, col)
  }
  hoop(x: number, y: number, z: number, r: number, t: number, col: number, tilt = 0) {
    this.add(new T.TorusGeometry(r, t, 6, 42).rotateX(tilt).translate(x, y, z), this.iron, col)
  }
  // Each arch has two swept centres. A cusp at the crown gives a pointed profile.
  arch(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    thickness: number,
    depth: number,
    col: number,
  ) {
    for (const s of sides) {
      const path = new T.Shape()
      for (const a of [0, 1]) {
        for (let i = 0; i <= 24; i++) {
          const u = a ? 1 - i / 24 : i / 24,
            phi = u * pi * 0.39
          const xx = (r + thickness * a) * (1 - (1 - Math.cos(phi)) / (1 - Math.cos(pi * 0.39)))
          const yy = ((h + thickness * a) * Math.sin(phi)) / Math.sin(pi * 0.39)
          if (!a && !i) path.moveTo(s * xx, yy)
          else path.lineTo(s * xx, yy)
        }
      }
      path.closePath()
      this.add(
        new T.ExtrudeGeometry(path, { depth, bevelEnabled: false }).translate(x, y, z - depth * 0.5),
        this.stone,
        col,
      )
    }
  }
  flush() {
    for (const [m, gs] of this.parts) {
      const joined = mergeGeometries(gs, false)
      this.scene.add(new T.Mesh(joined, m))
      for (const g of gs) g.dispose()
    }
    this.parts.clear()
  }
}

// Radial falloff and a hot core on one small reused texture.
export function halos(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, opacity] of [
    [0, 1],
    [0.06, 0.91],
    [0.16, 0.5],
    [0.36, 0.19],
    [0.68, 0.044],
    [1, 0],
  ] as const) {
    g.addColorStop(at, 'rgba(255,255,255,' + opacity + ')')
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const map = new T.CanvasTexture(canvas)
  const lights: { sprite: T.Sprite; alpha: number; phase: number }[] = []
  function add(
    x: number,
    y: number,
    z: number,
    size: number,
    alpha: number,
    color = 0xff9e41,
    aspect = 1,
  ) {
    const m = new T.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      blending: T.AdditiveBlending,
      fog: false,
    })
    const sprite = new T.Sprite(m)
    sprite.scale.set(size, size * aspect, 1)
    sprite.position.set(x, y, z)
    scene.add(sprite)
    lights.push({ sprite, alpha, phase: lights.length * 53.55 })
    return sprite
  }
  return {
    add,
    update(t: number) {
      for (const { sprite, phase, alpha } of lights)
        sprite.material.opacity =
          alpha * (0.96 + 0.068 * Math.sin(phase + t * 9.2) + 0.046 * Math.sin(phase + t * 17))
    },
  }
}
export type Lights = ReturnType<typeof halos>
