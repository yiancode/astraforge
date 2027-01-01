import * as THREE from 'three'
import { wool, type Limb } from './wool.ts'

const { sin, cos, PI, max, min, sqrt } = Math
const tau = 2 * PI
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const ease = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1)
type V = THREE.Vector3
type Section = readonly [height: number, width: number, depth: number, offset: number]
type Sample = (point: V, i: number, a: number, j: number) => void

// Rain-dark wool with a cold sheen across the nap and grazing light from the
// nearest bridge lamp. The keeper's light moves with its brass cage.
function fabric(light: V) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { handLamp: { value: light } },
    vertexShader: `
      uniform vec3 handLamp;
      attribute vec3 dye;
      attribute vec3 thread;
      varying vec3 wool, n, world, lantern;
      varying vec4 stitch;
      varying float shade;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        n = mat3(modelMatrix) * normal;
        world = p.xyz;
        lantern = mat3(modelMatrix) * (handLamp-position);
        wool = dye;
        // Concave pleats receive less skylight. Estimate the local horizon
        // from the deformed normal against the radial direction of the cut.
        vec2 outward=vec2(sin(6.2831853*thread.x),cos(6.2831853*thread.x));
        shade=thread.z>.5 ? .60+.40*smoothstep(.11,.93,abs(dot(normal.xz,outward))) : 1.;
        // Interpolate around the seam on the unit circle.
        float a=6.2831853*thread.x;
        stitch=vec4(sin(a),cos(a),thread.yz);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 wool, n, world, lantern;
      varying vec4 stitch;
      varying float shade;
      float grain(vec2 p){
        vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0887));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float burl(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f*=f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
                   mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
      }
      vec3 candle(vec3 L,vec3 N,vec3 V,float power,float sheen) {
        float r2=dot(L,L);
        vec3 dir=L*inversesqrt(.00001+r2);
        float diffuse=.05+.95*max(0.,dot(N,dir));
        float wet=pow(max(0.,dot(N,normalize(dir+V))),33.);
        float fuzz=pow(max(0.,1.-abs(dot(N,V))),2.)*max(0.,dot(dir,N)+.23);
        return vec3(1.,.465,.185)*power*(diffuse*(wool+.004)+sheen*(.013*wet+.028*fuzz))/(.108+r2);
      }
      void main(){
        vec3 N=normalize(n);
        vec3 V=normalize(cameraPosition-world);
        if(dot(N,V)<0.) N=-N;
        float dist=length(cameraPosition-world);
        float angle=atan(stitch.x,stitch.y);
        vec2 uv=vec2(angle/6.2831853+.5,stitch.z);
        vec2 px=fwidth(uv);
        float closeUp=1.-smoothstep(3.,8.,dist);
        vec3 across=dFdx(world)*dFdy(uv.y)-dFdy(world)*dFdx(uv.y);
        across*=inversesqrt(max(.0000000000001,dot(across,across)));
        float weave=1., bead=0., sheen=.68,trim=0.,occlusion=shade;
        if(stitch.w>.1 && stitch.w<.5){
          // Cloth gathers over the bent elbow, with softer ribs than the cloak.
          float gather=sin(42.*uv.y+2.4*cos(4.*angle+uv.y));
          float yarn=burl(uv*vec2(73.,56.));
          weave=.98+.15*gather+.49*(yarn-.5);
          N=normalize(N+across*(.12*gather+.22*(yarn-.5)));
          sheen=.91;
        }
        if(stitch.w>.5){
          // Long wet folds, short diagonal twill, then broken yarn fibres.
          // Suppress each band as soon as it gets finer than the pixel grid.
          float v=uv.y;
          bool coat=stitch.w<1.1;
          bool hood=stitch.w>1.1 && stitch.w<1.5;
          vec2 cloth=uv*(coat?vec2(1.,1.38):(hood?vec2(.49,.51):vec2(.96,.39)));
          vec2 footprint=px*(coat?vec2(1.,1.38):(hood?vec2(.49,.51):vec2(.96,.39)));
          float slub=burl(cloth*vec2(58.,16.));
          float nap=burl(cloth*vec2(253.,135.)+slub);
          float f=angle*11.+sin(3.*angle+v)+1.8*sin(v*3.+angle*2.)+.42*slub;
          float rib=sin(f+.46*sin(2.*f))+.48*cos(19.*angle+f-v*5.);
          float tooth=1.-smoothstep(.35,1.12,dot(footprint,vec2(142.,71.)));
          vec2 twill=cloth*vec2(178.,103.)+slub*.55;
          float chevron=abs(fract(twill.x*.1)-.5)*10.;
          float bias=sin(6.2831853*(chevron+twill.y));
          float fleck=burl(cloth*vec2(361.,231.));
          float wet=smoothstep(.24,.91,slub+.27*N.y);
          weave=.99+.13*rib+.071*cos(31.*angle-v*6.)+.31*(slub-.5)-.12*wet+
                (.84*(nap-.5)+.091*bias+.63*(fleck-.5))*tooth;
          vec2 grid=cloth*vec2(119.,71.)+slub;
          vec2 delta=fract(grid)-.5;
          delta.y*=1.11;
          float size=grain(floor(grid));
          bead=smoothstep(.83,.99,size)*(1.-smoothstep(.012,.246,length(delta)));
          bead*=closeUp*(1.-smoothstep(.56,1.2,dot(footprint,vec2(94.,61.))));
          sheen=.82+wet*.77+1.35*bead;
          // Water gathers in the turned hem. The crown is joined with
          // a narrow raised centre seam, interrupted by individual stitches.
          if(coat){
            float hem=1.-smoothstep(.16,.245,v);
            float edgeDist=abs(abs(v-.162)-.012);
            float welt=1.-smoothstep(.002,.005+min(.008,px.y),edgeDist);
            trim=.22*welt*(.62+nap);
            weave*=1.-.26*hem+.21*welt;
            sheen+=hem*.56;
            float overlap=.78-.105*cos(2.*angle)-.021*sin(5.*angle);
            occlusion*=1.-.49*smoothstep(overlap-.09,overlap+.04,v);
          } else if(hood){
            float groove=abs(angle-.03*sin(7.*v));
            float join=1.-smoothstep(.013,.049,groove);
            float seam=1.-smoothstep(.008,.026,abs(groove-.061));
            float stitchDetail=.5+.5*sin(v*287.);
            float line=smoothstep(.24,.52,v)*(1.-smoothstep(.76,.95,v));
            weave*=1.+line*(.41*seam*(1.+stitchDetail*tooth)-.39*join);
            occlusion*=.73+.27*smoothstep(.26,.61,v);
          }
          // Damp wool over the shoulders, with tiny saddle stitches
          // catching the back light on the braided mantle edge.
          float tape=1.-smoothstep(.023,.051,abs(v-.2));
          float seams=1.-smoothstep(.012,.025,abs(v-.2));
          float silk=smoothstep(.01,.61,sin(angle*99.+v*23.));
          if(stitch.w>1.5){
            weave*=1.+.28*tape+.44*silk*seams;
            sheen+=.67*tape;
            // A narrow chain of hammered bronze lozenges follows
            // the mantle. Keep the border below the hood.
            float u=abs(fract(uv.x*39.)-.5);
            float diamond=abs(u+abs(v-.324)*5.4-.351);
            float rim=abs(abs(v-.324)-.084);
            trim=(1.-smoothstep(.036,.112,diamond))*.68+
              (1.-smoothstep(.003,.013,rim));
            trim*=smoothstep(.19,.34,abs(angle))*(1.-smoothstep(.22,.64,px.x*39.+px.y*6.));
            trim*=.46+.32*silk+.44*nap;
          }
          vec3 warp=cross(across,N);
          N=normalize(N+across*(.16*cos(f)+tooth*.21*(nap-.5)+bead*.65*delta.x)
                       +warp*(.061*rib+tooth*.24*(fleck-.5)-bead*.91*delta.y));
        }
        float edge=pow(max(0.,1.-dot(N,V)),3.);
        float moon=max(0.,dot(N,normalize(vec3(-.64,1.,-.5))));
        vec3 col=wool*(.32+moon*.82+.14*N.y);
        vec3 sky=normalize(vec3(-.72,.83,.12));
        float gloss=pow(max(0.,dot(N,normalize(sky+V))),23.);
        col+=vec3(.63,.8,1.)*(.016*edge+.011*pow(moon,8.)+.014*gloss)*sheen;
        float pier=mod(-world.z-2.6,6.05);
        float bank=3.14*sign(world.x)-world.x;
        // Crossfade the two adjoining lamps without a discontinuity in
        // the middle of the bay. The last pier is at z = -32.85.
        float ahead=step(-32.86,world.z+pier-6.05);
        vec3 warm=candle(vec3(bank,1.61-world.y,pier),N,V,2.72,sheen)*(1.-smoothstep(3.2,6.05,pier));
        warm+=candle(vec3(bank,1.61-world.y,pier-6.05),N,V,2.72,sheen)*ahead*smoothstep(0.,2.85,pier);
        warm+=candle(lantern,N,V,.52,sheen);
        col=(col*occlusion+warm*(.58+.42*occlusion))*weave;
        col+=vec3(.153,.081,.031)*trim*(.41+moon+.43*edge)*weave;
        float back=pow(max(0.,dot(N,normalize(vec3(-.94,.29,.16)))),3.);
        col+=vec3(.016,.027,.046)*back*sheen*weave*occlusion;
        col+=vec3(.075,.089,.125)*bead*(.28+moon+.31*edge+gloss);
        if(stitch.w<-.5){
          vec3 r=reflect(-V,N);
          float brass=pow(max(0.,dot(r,sky)),9.)+.48*pow(max(0.,1.-abs(r.y)),11.);
          float tarnish=burl(uv*vec2(111.,94.));
          col=col*(.36+.47*tarnish)+vec3(.24,.16,.09)*brass*(.41+tarnish);
        }
        col *= .54+.46*smoothstep(.015,.31,world.y);
        if(wool.r>1.) col = wool*(.74+.41*burl(uv*vec2(23.,71.)));
        col = mix(col,vec3(.23,.32,.43),1.-exp(-.000041*dist*dist));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Indexed, closed rings share normals around the seam. Positional deformation
// leaves the fibre coordinates attached to the cloth throughout the stride.
class Costume {
  private index: number[] = []
  private dye: number[] = []
  private thread: number[] = []
  private pieces: { rows: number; angles: number[]; sample: Sample }[] = []
  ring(
    rows: number,
    count: number,
    color: (i: number, a: number) => number,
    sample: Sample,
    surface = 0,
    height?: (i: number) => number,
  ) {
    const first = this.dye.length / 3
    const angles = Array.from({ length: count }, (_, j) => (tau * j) / count)
    const tint = new THREE.Color()
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < count; j++) {
        const a = angles[j]!
        tint.setHex(color(i, a))
        if (tint.r > 0.85) tint.multiplyScalar(2.9)
        this.dye.push(tint.r, tint.g, tint.b)
        this.thread.push(j / count, height ? height(i) : i / rows, surface)
        if (i) {
          const p = first + i * count + j,
            q = first + i * count + ((j + 1) % count)
          this.index.push(p - count, q - count, p, p, q - count, q)
        }
      }
    }
    this.pieces.push({ rows, angles, sample })
  }
  sleeve(top: V, bottom: V, profile: number[], tint: number, trim?: number) {
    const axis = v(),
      right = v(),
      front = v(),
      ref = v(1, 0, 0)
    this.ring(
      profile.length,
      14,
      (i) => (trim && i === 1 ? trim : tint),
      (p, i, a) => {
        if (i === 0 && a === 0) {
          axis.subVectors(top, bottom).normalize()
          front.crossVectors(ref, axis).normalize()
          right.crossVectors(axis, front)
        }
        const r = profile[i]! * (1 + 0.066 * sin(a * 5 + i * 0.33))
        p.lerpVectors(bottom, top, i / (profile.length - 1))
          .addScaledVector(right, sin(a) * r)
          .addScaledVector(front, cos(a) * r)
      },
      profile.length >= 9 ? 0.25 : 0,
    )
  }
  attach(scene: THREE.Scene, light: V) {
    const geometry = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(this.dye.length), 3).setUsage(
      THREE.DynamicDrawUsage,
    )
    geometry.setIndex(this.index)
    geometry.setAttribute('position', pos)
    geometry.setAttribute('dye', new THREE.Float32BufferAttribute(this.dye, 3))
    geometry.setAttribute('thread', new THREE.Float32BufferAttribute(this.thread, 3))
    geometry.boundingSphere = new THREE.Sphere(v(0, 0.94, 0), 1.38)
    const mesh = new THREE.Mesh(geometry, fabric(light))
    scene.add(mesh)
    const point = v()
    return {
      mesh,
      update: () => {
        let offset = 0
        for (const part of this.pieces) {
          for (let i = 0; i < part.rows; i++) {
            for (let j = 0; j < part.angles.length; j++) {
              part.sample(point, i, part.angles[j]!, j)
              pos.setXYZ(offset++, point.x, point.y, point.z)
            }
          }
        }
        pos.needsUpdate = true
        geometry.computeVertexNormals()
      },
    }
  }
}

function wash(parent: THREE.Object3D, color: number, x: number, z: number, lit = false) {
  const geo = new THREE.CircleGeometry(1, 40)
  const attr = geo.getAttribute('position')
  const opacity = new Float32Array(attr.count * 4)
  for (let i = 0; i < attr.count; i++) opacity.set([1, 1, 1, i === 0 ? 1 : 0], 4 * i)
  geo.setAttribute('color', new THREE.BufferAttribute(opacity, 4))
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color,
    transparent: true,
    depthWrite: false,
    blending: lit ? THREE.AdditiveBlending : THREE.NormalBlending,
    opacity: lit ? 0.24 : 0.72,
  })
  const disk = new THREE.Mesh(geo, mat)
  disk.rotation.x = -PI * 0.5
  disk.scale.set(x, z, 1)
  disk.position.y = 0.013
  parent.add(disk)
  return disk
}

function handLight(suit: Costume, grip: V, source: V) {
  const bronze = 0xa17949,
    iron = 0x36251d,
    black = 0x181514,
    brass = 0xc39857
  const profile = [
    [-0.138, 0, black],
    [-0.136, 0.031, iron],
    [-0.131, 0.054, bronze],
    [-0.124, 0.074, iron],
    [-0.121, 0.087, iron],
    [-0.118, 0.091, brass],
    [-0.113, 0.093, bronze],
    [-0.107, 0.09, black],
    [-0.098, 0.072, iron],
    [-0.092, 0.076, bronze],
    [-0.086, 0.072, black],
    [-0.083, 0.068, 0xa54314],
    [-0.069, 0.068, 0xf47219],
    [-0.054, 0.067, 0xffa329],
    [-0.032, 0.069, 0xffbe51],
    [-0.015, 0.069, 0xffd273],
    [0.007, 0.069, 0xffbf41],
    [0.029, 0.07, 0xff8f16],
    [0.054, 0.071, 0xb5430c],
    [0.069, 0.071, 0x692a12],
    [0.074, 0.076, iron],
    [0.077, 0.089, black],
    [0.083, 0.098, bronze],
    [0.088, 0.097, brass],
    [0.089, 0.089, black],
    [0.093, 0.082, iron],
    [0.112, 0.055, bronze],
    [0.118, 0.042, iron],
    [0.119, 0.045, brass],
    [0.124, 0.044, bronze],
    [0.128, 0.034, black],
    [0.144, 0.033, iron],
    [0.148, 0.042, bronze],
    [0.152, 0.035, bronze],
    [0.161, 0.018, iron],
    [0.166, 0, black],
  ] as const
  // Each taper and the burnished cap share the same swinging frame.
  let pitch = 0,
    yaw = 0
  const place = (p: V, x: number, y: number, z: number) => {
    const ox = x * cos(yaw) + z * sin(yaw),
      oz = z * cos(yaw) - x * sin(yaw)
    p.set(ox, y * cos(pitch) - oz * sin(pitch), oz * cos(pitch) + y * sin(pitch)).add(source)
  }
  const cage = Array.from({ length: 6 }, () => ({ base: v(), cap: v() }))
  for (const { base, cap } of cage) suit.sleeve(cap, base, [0.006, 0.004, 0.004, 0.006], iron, bronze)
  const bail = [v(), v()]
  for (const base of bail) suit.sleeve(grip, base, [0.004, 0.003, 0.004], bronze)
  const panels = 36
  suit.ring(
    profile.length,
    panels,
    (i, a) => {
      if (i === 30 && cos(12 * a) > 0.26) return black
      if (i > 11 && i < 19) {
        // Smoke-blackened panes frame the hot centre of the wick.
        if (cos(a * 6) > 0.96) return 0x7d2d09
        if (i === 13 || i === 14 || i === 15) return cos(a * 6) < -0.89 ? 0xffe8af : 0xff9026
        if (i === 17 && sin(7 * a) > 0.2) return 0xfcb648
      }
      return profile[i]![2]
    },
    (p, i, a) => {
      const [y, r] = profile[i]!
      const facet = i >= 11 && i < 20 ? 0.866 / cos(((a + tau) % (PI / 3)) - PI / 6) : 1
      place(p, sin(a) * r * facet, y, cos(a) * r * facet)
    },
    -1,
  )
  for (const y of [-0.047, 0.038]) {
    suit.ring(
      4,
      24,
      (i) => (i === 2 ? bronze : iron),
      (p, i, a) => {
        const r = i > 0 && i < 3 ? 0.074 : 0.066
        place(p, sin(a) * r, y + 0.003 * (i - 1.5), cos(a) * r)
      },
    )
  }
  return (swing: number, turn: number) => {
    pitch = -swing
    yaw = turn
    source.copy(grip)
    source.z += 0.264 * sin(swing)
    source.y -= 0.264 * cos(swing)
    cage.forEach(({ base, cap }, i) => {
      const a = (tau * i) / 6
      place(base, sin(a) * 0.074, -0.104, cos(a) * 0.074)
      place(cap, sin(a) * 0.074, 0.087, cos(a) * 0.074)
    })
    place(bail[0]!, -0.066, 0.094, 0)
    place(bail[1]!, 0.066, 0.094, 0)
  }
}

// Additive falloff from the flame, with depth testing against cloak folds.
function bloom(parent: THREE.Object3D) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
      varying vec2 xy;
      void main(){
        xy=uv*2.-1.;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy;
        p.z+=.103;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 xy;
      void main(){
        float r=length(xy);
        float glow=exp(-r*r*6.)*.29+exp(-r*r*41.)*.22;
        gl_FragColor=vec4(1.,.44,.12,glow);
      }`,
    }),
  )
  parent.add(mesh)
  return mesh
}

function traveller(scene: THREE.Scene, keeper: boolean) {
  const suit = new Costume()
  const side = keeper ? -1 : 1
  const size = keeper ? 1.018 : 0.951
  const speed = keeper ? 1.19 : 1.205
  const stride = keeper ? 1.31 : 1.232
  const outer = keeper ? 0x332c2c : 0x212933
  const woven = keeper ? 0x473830 : 0x303c45
  const piping = keeper ? 0x886042 : 0x564c3d
  const leather = 0x31241c
  const lamp = v(0, -100, 0)
  const grip = v()
  const carry = keeper ? handLight(suit, grip, lamp) : null
  let gait = 0,
    bob = 0,
    sway = 0,
    swing = 0,
    breath = 0,
    glance = 0,
    headTurn = 0,
    wind = 0
  // Distance is integrated analytically so a delayed frame can still locate
  // the exact heel strike on the bend. The last two footholds straddle the
  // resting pose even when the frame rate changes during deceleration.
  const start = keeper ? 11.79 : 15.5
  const end = keeper ? 31.49 : 34.02
  const path = new THREE.CatmullRomCurve3([
    v(0.64 * side, 0, -start),
    v(0.45 * side, 0, -(start + 4.2)),
    v(0.67 * side, 0, -end + 6.18),
    v(1.06 * side, 0, -end + 3.47),
    v(1.65 * side, 0, -end + 1.23),
    v(2.269 * side, 0, -end),
  ])
  const length = path.getLength()
  const tangent = v()
  const easeOut = keeper ? 1.93 : 1.71
  const braking = length / speed - easeOut * 0.5
  const arrival = braking + easeOut
  const cycle = stride / speed
  const offset = (keeper ? 0.05 : 0.55) - arrival / cycle
  const progressAt = (time: number) => {
    const slow = min(1, max(0, (time - braking) / easeOut))
    const d = speed * (min(time, braking) + easeOut * slow * (1 - slow * slow * (1 - 0.5 * slow)))
    return max(0, min(1, d / length))
  }
  const heading = (time: number) => {
    path.getTangentAt(progressAt(time), tangent)
    const pivot = ease((time - braking - 0.27) / (easeOut + 0.16))
    return -Math.atan2(tangent.x, -tangent.z) - side * pivot * (keeper ? 0.63 : 0.43)
  }
  function landing(time: number, sign: number) {
    const f = progressAt(time)
    const yaw = heading(time) - sign * 0.075
    const point = path.getPointAt(f)
    if (time < 0) point.addScaledVector(path.getTangentAt(0), speed * time)
    const settle = ease((time - braking - 0.27) / easeOut)
    const dx = sign * (0.081 + 0.027 * settle)
    const dz = sign * side * 0.085 * settle
    point.x += size * (cos(yaw) * dx + sin(yaw) * dz)
    point.z += size * (-sin(yaw) * dx + cos(yaw) * dz)
    return { point, yaw }
  }
  const rootPoint = v()
  let rootAngle = 0,
    rest = 0,
    load = 0,
    twist = 0,
    lean = 0,
    adjust = 0,
    hinge = 0
  const boots: Section[] = [
    [0, 0, 0, 0],
    [0.002, 0.051, 0.141, -0.053],
    [0.026, 0.059, 0.141, -0.053],
    [0.06, 0.061, 0.131, -0.05],
    [0.087, 0.054, 0.11, -0.039],
    [0.117, 0.056, 0.08, -0.01],
    [0.132, 0.061, 0.078, 0],
    [0.145, 0.052, 0.066, 0],
    [0.172, 0.065, 0.073, 0],
    [0.194, 0.06, 0.068, 0],
    [0.235, 0.069, 0.079, 0],
    [0.26, 0.059, 0.072, 0],
  ]
  const limbs: Limb[] = []
  const soles = new THREE.Group()
  const washShadows = [wash(soles, 0x0b0908, 0.149, 0.246), wash(soles, 0x0b0908, 0.149, 0.246)]
  const legs = [-1, 1].map((sign) => {
    const hip = v(),
      knee = v(),
      ankle = v(),
      shaft = v(),
      toe = v()
    limbs.push({ hip, knee, ankle, shaft })
    const toeShadow = washShadows[sign > 0 ? 1 : 0]!
    suit.sleeve(hip, knee, [0.067, 0.073, 0.091, 0.095], 0x1e2224)
    suit.sleeve(knee, ankle, [0.05, 0.052, 0.058, 0.056, 0.066, 0.072, 0.069, 0.063, 0.066], 0x241b16)
    suit.ring(
      boots.length,
      16,
      (i) => (i < 3 ? 0x171416 : leather),
      (p, i, a) => {
        const [y, w, d, z] = boots[i]!
        const dz = z + cos(a) * d
        const dx = sin(a) * w,
          off = dz * toe.x + y * toe.z
        p.set(
          sole.x + cos(strideYaw) * dx + sin(strideYaw) * off,
          toe.y + y * toe.x - dz * toe.z,
          sole.z - sin(strideYaw) * dx + cos(strideYaw) * off,
        )
      },
    )
    const shoulder = v(),
      elbow = v(),
      wrist = v(),
      palm = v()
    // The sole is anchored in world space until toe-off. During the swing
    // only, interpolate between two consecutive footprints, not body axes.
    const footprint = (i: number) => landing((i - (sign > 0 ? 0.5 : 0) - offset + 0.294) * cycle, sign)
    const firstStep = Math.floor(offset)
    const lastStep = Math.floor(offset + arrival / cycle + 0.5) + 1
    const steps = Array.from({ length: lastStep - firstStep + 1 }, (_, i) => footprint(i + firstStep))
    let strideYaw = 0
    const sole = v()
    const holding = keeper && sign > 0
    const buckle = !keeper && sign < 0
    const thumb = v(),
      base = v()
    suit.sleeve(shoulder, elbow, [0.08, 0.083, 0.073, 0.089, 0.087, 0.082, 0.09, 0.095, 0.089, 0.08], outer)
    suit.sleeve(
      elbow,
      wrist,
      [0.052, 0.059, 0.059, 0.055, 0.065, 0.073, 0.08, 0.075, 0.077, 0.084, 0.073, 0.08, 0.079, 0.085],
      outer,
      leather,
    )
    suit.sleeve(wrist, palm, [0.03, 0.044, 0.045, 0.039, 0.032], leather)
    suit.sleeve(base, thumb, [0.011, 0.014, 0.017, 0.017], leather)
    const fingers = Array.from({ length: 4 }, () => {
      const first = v(),
        joint = v(),
        tip = v()
      suit.sleeve(first, joint, [0.011, 0.012, 0.011], leather)
      suit.sleeve(joint, tip, [0.005, 0.009, 0.01], leather)
      return { first, joint, tip }
    })
    return (phase: number, pace: number) => {
      const step = phase + (sign > 0 ? 0.5 : 0)
      const index = Math.floor(step)
      const f = step - index
      const a = steps[index - firstStep]!,
        b = steps[index - firstStep + 1]!
      const u = max(0, (f - 0.597) / 0.403)
      const blend = ease(ease(u) * 0.36 + 0.64 * u)
      sole
        .lerpVectors(a.point, b.point, blend)
        .sub(rootPoint)
        .multiplyScalar(1 / size)
      const ca = cos(rootAngle),
        sa = sin(rootAngle)
      strideYaw = a.yaw + (b.yaw - a.yaw) * blend - rootAngle
      const x = sole.x * ca - sole.z * sa + sign * 0.019 * sin(PI * u) ** 2
      const dz = sole.x * sa + sole.z * ca
      const push = ease((f - 0.432) / 0.213) * (1 - ease((f - 0.688) / 0.232))
      const heel = 1 - ease(f / 0.084) + ease((f - 0.84) / 0.16)
      const strideScale = min(1, (a.point.distanceTo(b.point) / stride) * 1.13)
      const tilt = 0.165 * heel * pace - 0.622 * push * strideScale
      const pivot = tilt > 0 ? 0.088 : -0.194
      const floor = sin(tilt) * pivot
      const lift = max(0, floor) + strideScale * 0.076 * sin(PI * u) ** 2
      const arc = pivot * (1 - cos(tilt))
      sole.set(x + arc * sin(strideYaw), lift, dz + arc * cos(strideYaw))
      toe.set(cos(tilt), lift, sin(tilt))
      ankle.set(
        sole.x + sin(strideYaw) * 0.096 * toe.z,
        0.096 * toe.x + lift,
        sole.z + cos(strideYaw) * 0.096 * toe.z,
      )
      shaft.set(
        sole.x + sin(strideYaw) * 0.217 * toe.z,
        0.217 * toe.x + lift,
        sole.z + cos(strideYaw) * 0.217 * toe.z,
      )
      hip.set(sway + sign * 0.092, 0.885 + bob + sign * 0.011 * load, sign * 0.024 * twist)
      const dy = hip.y - ankle.y
      const reach = hip.distanceTo(ankle)
      const bend = sqrt(max(0.00016, 0.416 ** 2 - 0.25 * reach ** 2)) / reach
      knee.lerpVectors(hip, ankle, 0.5)
      knee.z -= dy * bend
      knee.y -= (ankle.z - hip.z) * bend
      knee.x += sign * 0.018
      toeShadow.position.set(sole.x, 0.009, sole.z - 0.035)
      toeShadow.rotation.z = strideYaw
      toeShadow.material.opacity = 0.81 * (1 - ease(lift / 0.105))

      // Counter-rotate the shoulder girdle over the loaded hip. The lantern
      // arm shortens its pendulum and takes the load as the keeper turns.
      const pitch = (holding ? 0.17 : 0.386) * sign * swing
      const liftArm = holding ? hinge : 0
      const fetch = buckle ? adjust : 0
      const upper = 0.102 - pitch - 0.784 * liftArm - 0.265 * fetch
      const lower = upper - 0.37 - 0.79 * liftArm - 0.09 * pace * (1 + sign * swing)
      const spread = sign * (0.074 + (holding ? 0.023 : 0) + 0.009 * wind)
      shoulder.set(
        0.74 * sway + sign * 0.195,
        1.407 + bob + breath - sign * 0.014 * load,
        lean - sign * 0.036 * swing,
      )
      elbow.set(shoulder.x + spread, shoulder.y - 0.289 * cos(upper), shoulder.z + 0.289 * sin(upper))
      wrist.set(
        elbow.x + sign * (holding ? 0.069 : 0.018),
        elbow.y - 0.252 * cos(lower),
        elbow.z + 0.252 * sin(lower),
      )
      if (buckle) {
        wrist.x += (-0.149 - wrist.x) * fetch
        wrist.y += (1.296 + breath - wrist.y) * fetch
        wrist.z += (-0.197 - wrist.z) * fetch
      }
      const hand = lower * 0.49 - 0.13 - fetch * 1.68
      const hc = cos(hand),
        hs = sin(hand)
      palm.set(wrist.x - sign * 0.017 * fetch, wrist.y - 0.075 * hc, wrist.z + 0.075 * hs)
      base.lerpVectors(wrist, palm, 0.53)
      base.x -= sign * 0.028
      thumb.set(base.x - sign * 0.014, base.y - hc * 0.053 + hs * 0.023, base.z + hs * 0.053 + hc * 0.023)
      if (holding) grip.copy(palm)
      fingers.forEach(({ first, joint, tip }, j) => {
        const span = 0.021 * (j - 1.5)
        const close = holding ? 0.034 : 0.016
        first.set(palm.x, palm.y + span * hs + 0.018 * hc, palm.z + span * hc - 0.018 * hs)
        joint.set(first.x - 0.011 * sign, first.y - 0.047 * hc, first.z + 0.047 * hs)
        tip.set(
          joint.x - sign * close,
          joint.y - (holding ? -0.019 : 0.022) * hc,
          joint.z + (holding ? -0.019 : 0.022) * hs,
        )
      })
    }
  })

  // The lower hem is lined and heavier than the mantle. Pleats gather high
  // behind the collar, spread over each shoulder and trail the hips in wind.
  const coat: Section[] = [
    [0.234, 0.239, 0.181, 0.07],
    [0.176, 0.291, 0.214, 0.107],
    [0.202, 0.339, 0.249, 0.125],
    [0.179, 0.356, 0.257, 0.129],
    [0.19, 0.358, 0.26, 0.13],
    [0.202, 0.36, 0.262, 0.13],
    [0.218, 0.357, 0.259, 0.128],
    [0.233, 0.355, 0.26, 0.125],
    [0.27, 0.349, 0.256, 0.119],
    [0.39, 0.326, 0.25, 0.109],
    [0.447, 0.319, 0.244, 0.104],
    [0.52, 0.313, 0.239, 0.101],
    [0.66, 0.303, 0.227, 0.084],
    [0.79, 0.279, 0.207, 0.068],
    [0.851, 0.271, 0.2, 0.057],
    [0.915, 0.267, 0.193, 0.044],
    [1.01, 0.253, 0.182, 0.032],
    [1.039, 0.251, 0.181, 0.027],
    [1.088, 0.243, 0.18, 0.022],
    [1.15, 0.241, 0.177, 0.018],
    [1.25, 0.238, 0.173, 0.011],
    [1.36, 0.256, 0.159, 0],
    [1.416, 0.265, 0.152, -0.014],
    [1.47, 0.222, 0.14, -0.026],
    [1.512, 0.123, 0.11, -0.038],
    [1.52, 0, 0, -0.04],
  ]
  const skirt = wool(
    84,
    coat.length,
    [4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22],
    (i, a) => {
      const [y, w, d, z] = coat[i]!
      const hem = max(0, 1 - (max(0.205, y) - 0.205) / 1.21)
      // Fan the folds from the two shoulder seams, breaking the pitch at
      // the waist. Tighter gathers near the spine disappear in the lining.
      const fan = a + 0.148 * sin(2 * a + 0.53) * (1 - hem) + 0.082 * sin(4 * y + 2 * a)
      const ridge = sin(fan * 8 + 0.77 * cos(3 * a) + 0.3 * y)
      const valley = 0.069 * sin(13 * fan - 2.08 * y) + 0.061 * sin(5 * fan + 1)
      const fold = 1 + (0.123 * ridge + valley + 0.035 * sin(19 * a - 1.9 * y)) * (0.69 + 0.43 * hem)
      const scallop = 0.013 * ridge + 0.019 * sin(3 * a - 0.4) + 0.009 * cos(5 * a)
      return v(
        sin(a) * w * fold * (keeper ? 1.015 : 0.957),
        y + (keeper ? 0.119 : 0.077) * hem ** 1.56 + scallop * hem * hem,
        z + cos(a) * d * fold - 0.104 * hem * max(0, -cos(a)) ** 2,
      )
    },
    keeper,
    limbs,
  )
  const fitSkirt = (p: V, _: number, a: number) => {
    const shoulder = ease((p.y - 0.89) / 0.53)
    const hip = (1 - shoulder) * ease((p.y - 0.24) / 0.6)
    const shoulderTwist = -0.18 * swing * shoulder
    p.z += p.x * (0.21 * twist * hip + shoulderTwist) + lean * shoulder
    p.y += bob + breath * shoulder + p.x * load * (0.105 * hip - 0.067 * shoulder)
    p.x += sway * (1 - 0.27 * shoulder) + 0.013 * sin(2 * a) * hip * twist
  }
  suit.ring(
    coat.length,
    84,
    (i, a) => {
      if (i < 4) return 0x171718
      if (i === 5) return keeper ? 0x66472d : 0x454a46
      if (i === 7 && keeper) return 0x43332c
      if (cos(a * 3 + 0.15) > 0.997) return 0x181719
      return outer
    },
    skirt.sample,
    1,
    (i) => coat[i]![0] / 1.46,
  )
  const mantle: Section[] = [
    [1.253, 0.251, 0.183, 0.012],
    [1.239, 0.279, 0.201, 0.016],
    [1.224, 0.304, 0.213, 0.015],
    [1.236, 0.306, 0.219, 0.016],
    [1.243, 0.305, 0.216, 0.016],
    [1.273, 0.302, 0.213, 0.014],
    [1.3, 0.311, 0.211, 0.011],
    [1.323, 0.305, 0.212, 0.009],
    [1.355, 0.31, 0.202, 0.004],
    [1.387, 0.308, 0.201, -0.003],
    [1.408, 0.304, 0.19, -0.011],
    [1.461, 0.272, 0.181, -0.018],
    [1.492, 0.228, 0.154, -0.027],
    [1.52, 0.166, 0.132, -0.021],
    [1.535, 0, 0, -0.042],
  ]
  const cape = wool(
    72,
    mantle.length,
    [3, 5, 6, 7, 8, 9, 10, 11],
    (i, a) => {
      const [y, w, d, z] = mantle[i]!
      const hem = max(0, (1.516 - y) / 0.296)
      const fold =
        1 +
        0.066 * sin(8 * a + 0.61 + hem * 0.71) +
        0.04 * sin(13 * a - 1.65 + 1.27 * y) +
        0.022 * sin(21 * a + 0.4)
      const curve = keeper
        ? 0.055 * cos(2 * a) + 0.014 * sin(a * 4) + 0.076
        : 0.087 * cos(2 * a - 0.3) + 0.027 * sin(a * 3) - 0.008
      return v(
        sin(a) * w * fold * (keeper ? 1.066 : 1.015),
        y - hem * (curve + 0.021 * sin(5 * a)),
        z + cos(a) * d * fold + 0.054 * hem * max(0, cos(a)),
      )
    },
    keeper,
  )
  const fitCape = (p: V, i: number, a: number) => {
    const hem = max(0, (1.516 - mantle[i]![0]) / 0.296)
    const rise = keeper ? hinge * max(0, sin(a)) : adjust * max(0, -sin(a))
    p.y += bob + breath - 0.06 * p.x * load + hem * (0.056 * rise - 0.026 * swing * sin(a))
    p.z += lean - p.x * 0.197 * swing - hem * rise * 0.102
    p.x += 0.74 * sway
  }
  suit.ring(mantle.length, 72, (i) => (i === 3 ? piping : i < 2 ? leather : woven), cape.sample, 2)
  const hood: Section[] = [
    [1.241, 0, 0, 0.245],
    [1.266, 0.051, 0.03, 0.239],
    [1.297, 0.083, 0.043, 0.222],
    [1.333, 0.108, 0.051, 0.208],
    [1.355, 0.127, 0.069, 0.183],
    [1.383, 0.134, 0.081, 0.155],
    [1.421, 0.188, 0.128, 0.114],
    [1.45, 0.169, 0.163, 0.068],
    [1.463, 0.187, 0.205, 0.041],
    [1.482, 0.157, 0.178, 0.021],
    [1.502, 0.166, 0.201, 0.012],
    [1.531, 0.143, 0.192, -0.005],
    [1.551, 0.133, 0.191, -0.014],
    [1.58, 0.139, 0.184, -0.021],
    [1.613, 0.127, 0.167, -0.032],
    [1.651, 0.121, 0.168, -0.041],
    [1.682, 0.112, 0.154, -0.051],
    [1.718, 0.101, 0.13, -0.052],
    [1.75, 0.078, 0.098, -0.042],
    [1.772, 0.052, 0.072, -0.023],
    [1.785, 0.023, 0.039, -0.004],
    [1.79, 0, 0, 0.019],
  ]
  suit.ring(
    hood.length,
    60,
    (i, a) => {
      if (cos(a) < -0.605 && i >= 10 && i <= 17) return 0x0e100f
      if (i === 7 || i === 9 || i === 11 || i === 5) return 0x1c191b
      return i === 2 || i === 10 || i === 13 ? outer : woven
    },
    (p, i, a) => {
      const [y, w, d, z] = hood[i]!
      const free = ease((y - 1.41) / 0.25)
      const fold =
        1 +
        (1 - free * 0.62) *
          (0.115 * sin(6 * a + y * 21) + 0.074 * sin(9 * a - 0.45) + 0.046 * sin(a * 2 + y * 32))
      const opening = ease((-cos(a) - 0.56) / 0.16) * ease((i - 10) / 2) * (1 - ease((i - 16) / 2))
      const x = sin(a) * w * fold
      const dz = z + cos(a) * d * fold + 0.074 * opening + 0.047 * glance * free
      const tuck = (1 - free) * (0.025 * sin(a * 2 + 0.8) + 0.017 * sin(a * 4 - y * 15)) * ease(i / 5)
      const angle = headTurn * free
      const line = 0.018 * sin(a * 2 + 0.6) * free * ease((1.797 - y) / 0.12)
      const crown = ease((y - 1.52) / 0.27)
      const hoodTail = (keeper ? 0.058 : 0.024) * ease((1.442 - y) / 0.18)
      p.set(
        sway * (0.76 - free * 0.24) +
          x * cos(angle) +
          dz * sin(angle) +
          line * 0.42 +
          hoodTail * (wind * 0.26 + 0.19 * swing),
        y +
          tuck +
          bob * (1 - 0.26 * crown) +
          breath +
          free * (glance * -dz * 0.56 + 0.004 * wind) +
          line -
          hoodTail -
          0.042 * x * load,
        dz * cos(angle) -
          x * sin(angle) -
          swing * x * 0.15 +
          lean +
          (keeper ? 0.013 : -0.028) * crown +
          0.42 * hoodTail,
      )
    },
    1.25,
  )

  // A slim, burnished dispatch satchel distinguishes the smaller traveller.
  // The strap follows the upper back; the pouch trails the owner's hip.
  if (!keeper) {
    const russet = 0x52331e,
      brass = 0xc79755
    const strap: Section[] = [
      [0.899, 0.195, 0.25, 0.05],
      [0.978, 0.162, 0.218, 0.05],
      [1.054, 0.105, 0.224, 0.05],
      [1.122, 0.051, 0.217, 0.05],
      [1.166, 0.018, 0.245, 0.05],
      [1.215, -0.018, 0.259, 0.05],
      [1.278, -0.062, 0.257, 0.05],
      [1.339, -0.107, 0.225, 0.05],
      [1.397, -0.143, 0.188, 0.05],
      [1.439, -0.171, 0.157, 0.05],
      [1.472, -0.184, 0.095, 0.05],
      [1.511, -0.178, 0.024, 0.05],
      [1.469, -0.162, -0.116, 0.05],
      [1.366, -0.127, -0.19, 0.05],
      [1.261, -0.087, -0.074, 0.05],
    ]
    suit.ring(
      strap.length,
      10,
      (i) => (i === 7 || i === 8 ? 0x53341e : russet),
      (p, i, a) => {
        const [y, x, z, w] = strap[i]!
        p.set(
          x + sway * 0.74 + w * 0.5 * sin(a),
          y + bob + 0.014 * sin(a) - 0.06 * x * load,
          z + 0.009 * cos(a) - x * swing * 0.19 + lean * ease((y - 0.89) / 0.48),
        )
      },
    )
    const pouch: Section[] = [
      [-0.12, 0, 0, 0],
      [-0.118, 0.124, 0.044, 0],
      [-0.11, 0.143, 0.058, 0],
      [-0.095, 0.153, 0.061, 0],
      [0.001, 0.154, 0.062, 0],
      [0.005, 0.157, 0.067, 0],
      [0.014, 0.158, 0.068, 0],
      [0.086, 0.157, 0.066, 0],
      [0.104, 0.147, 0.06, 0],
      [0.114, 0.116, 0.036, 0],
      [0.118, 0, 0, 0],
    ]
    const bevel = (value: number) => Math.sign(value) * Math.abs(value) ** 0.51
    suit.ring(
      pouch.length,
      32,
      (i, a) => {
        if (cos(a) > 0.985) return leather
        return i === 5 || i === 2 ? leather : russet
      },
      (p, i, a) => {
        const [y, w, d] = pouch[i]!
        const u = w * bevel(sin(a)),
          z = d * bevel(cos(a))
        p.set(
          0.18 + 0.61 * sway + u * 0.87 + z * 0.5,
          0.91 + bob + y + u * (0.106 + 0.069 * swing),
          0.217 + 0.038 * swing + z * 0.87 - u * 0.5,
        )
      },
    )
    // Two worn straps fold over the leather flap, fixed by brass clasps.
    for (const side of [-1, 1]) {
      const bands = [
        [-0.086, 0.006, 0.061],
        [-0.077, 0.014, 0.064],
        [-0.045, 0.014, 0.066],
        [-0.038, 0.022, 0.069],
        [-0.028, 0.021, 0.072],
        [-0.017, 0.022, 0.07],
        [-0.011, 0.015, 0.071],
        [0.039, 0.015, 0.072],
        [0.092, 0.016, 0.069],
        [0.11, 0.016, 0.05],
        [0.121, 0.016, 0.011],
      ] as const
      suit.ring(
        bands.length,
        12,
        (i) => (i === 3 || i === 5 ? brass : 0x342117),
        (p, i, a) => {
          const [y, w, relief] = bands[i]!
          const u = side * 0.085 + w * sin(a),
            z = relief + (i === 3 || i === 5 ? 0.009 : 0.005) * cos(a)
          p.set(
            0.18 + 0.61 * sway + u * 0.87 + z * 0.5,
            0.91 + bob + y + u * (0.106 + 0.069 * swing),
            0.217 + 0.038 * swing + z * 0.87 - u * 0.5,
          )
        },
      )
    }
  }

  const actor = suit.attach(scene, lamp)
  const { mesh } = actor
  mesh.add(soles)
  mesh.name = keeper ? 'Lamp keeper' : 'Travelling scholar'
  mesh.scale.setScalar(size)
  const shade = wash(mesh, 0x06090c, 0.59, 0.82)
  const glow = keeper ? bloom(mesh) : null
  const pool = keeper ? wash(mesh, 0xff9641, 0.73, 0.89, true) : null
  return (t: number, progress: number, viewerX: number) => {
    const slow = ease((t - braking) / easeOut)
    const pace = 1 - slow
    const phase = offset + min(t, arrival) / cycle
    gait = phase * tau
    const id = keeper ? 0 : 1.72
    wind = sin(t * 1.59 + id) * 0.58 + 0.42 * sin(2.37 * t + id)
    rest = ease((t - braking - 0.51) / 1.52)
    const weight = (0.024 * side + 0.013 * sin(0.79 * t + id)) * rest
    load = -sin(gait - 0.22) * pace
    twist = cos(gait - 0.28) * pace
    bob = -0.024 * cos(gait * 2 - 0.42) * pace + 0.004 * sin(1.7 * t) * rest
    sway = (keeper ? 0.039 : 0.043) * load + weight
    swing = (0.94 * cos(gait - 0.4) + 0.06 * cos(3 * gait - 0.68)) * pace + 0.046 * sin(t * 1.88 + id) * rest
    hinge = ease((t - braking - 0.58) / 1.67) * (0.946 + 0.041 * sin(1.36 * t))
    adjust = ease((t - braking - 0.13) / 1.42) * (0.936 + 0.034 * sin(t * 1.12))
    lean = -0.042 * pace - 0.028 * rest + 0.007 * wind
    breath = 0.008 * sin(t * 2.09 + id)
    glance = ease((t - 2.81 - id * 0.3) / 1.6) * (1 - ease((t - 5.5 - id * 0.4) / 1.58))
    headTurn = -side * (0.204 * rest + 0.039 * sin(t * 1.04 + id)) + 0.34 * glance * sin((t - 4.58) * 0.93)
    path.getPointAt(progressAt(t), mesh.position)
    mesh.rotation.y = heading(t)
    rootPoint.copy(mesh.position)
    rootAngle = mesh.rotation.y
    // Give a free-roaming visitor room to pass along the outer parapet.
    // At the mouth of the arch visitors normally stay in the centre lane.
    const lateral = side * (viewerX - mesh.position.x)
    const gap = progress + mesh.position.z
    const near = ease((2.8 - Math.abs(gap)) / 1.88)
    const inside = near * ease((lateral + 1.34) / 0.93) * ease((viewerX * side - 0.61) / 0.8)
    mesh.position.x -= side * inside * 0.87
    mesh.position.z += 0.38 * inside
    mesh.rotation.y += side * inside * 0.27
    legs[0]!(phase, pace)
    legs[1]!(phase, pace)
    // Both figures cross the same gusts at slightly different times.
    const breeze =
      0.68 * sin(1.97 * t + 0.213 * mesh.position.z) +
      0.36 * sin(3.88 * t + 0.51 * mesh.position.x) +
      0.19 * wind
    skirt.update(t, mesh.rotation.y, breeze, pace, fitSkirt)
    cape.update(t, mesh.rotation.y, breeze, pace, fitCape)
    shade.position.x = sway
    shade.position.z = 0.12
    if (carry && glow && pool) {
      carry(
        -0.218 * cos(gait - 1.13) * pace + 0.047 * wind - 0.049 * sin(PI * hinge),
        0.075 * wind + 0.14 * swing,
      )
      glow.position.copy(lamp)
      pool.position.set(lamp.x, 0.016, lamp.z)
      pool.material.opacity = 0.206 + 0.014 * cos(t * 13.8) + 0.007 * sin(t * 8.3)
    }
    actor.update()
  }
}

export function travellers(scene: THREE.Scene) {
  const keeper = traveller(scene, true)
  const scholar = traveller(scene, false)
  return (t: number, progress: number, x = 0) => {
    const time = max(0, t)
    keeper(time, progress, x)
    scholar(time, progress, x)
  }
}
