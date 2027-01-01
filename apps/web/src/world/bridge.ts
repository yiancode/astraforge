import * as T from 'three'
import { Workshop, type Lights, sides, pi, rnd } from './atelier'
import { doorFittings, rainOak } from './ironwork'
import { jambs, stoneFront, arcadeLights } from './facade'
import { shoreline, skyline, towers } from './silhouette'

function lantern(b: Workshop, lights: Lights, x: number, z: number, h: number, scale = 1) {
  const brass = 0x735036,
    iron = 0x332a24
  const segment = (y: number, top: number, base: number, length: number, color: number) => {
    b.column(x, h + y * scale, z, top * scale, base * scale, length * scale, 20, color, b.iron)
  }
  segment(0.035, 0.112, 0.145, 0.07, iron)
  segment(0.104, 0.06, 0.115, 0.068, brass)
  segment(0.158, 0.155, 0.075, 0.047, iron)
  segment(0.14, 0.081, 0.086, 0.035, brass)
  segment(0.19, 0.164, 0.17, 0.026, brass)
  b.column(x, h + 0.355 * scale, z, 0.16 * scale, 0.136 * scale, 0.34 * scale, 8, 0xfffafa, b.glass)
  segment(0.53, 0.193, 0.185, 0.026, iron)
  segment(0.551, 0.18, 0.187, 0.014, brass)
  segment(0.602, 0.098, 0.193, 0.084, iron)
  segment(0.647, 0.095, 0.117, 0.017, 0xa67b40)
  segment(0.684, 0.041, 0.101, 0.07, iron)
  segment(0.55, 0.211, 0.212, 0.013, 0x201d1a)
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2
    b.column(
      x + 0.147 * scale * Math.sin(a),
      h + 0.354 * scale,
      z + 0.147 * scale * Math.cos(a),
      0.008 * scale,
      0.012 * scale,
      0.372 * scale,
      6,
      0x1b1711,
      b.iron,
    )
  }
  segment(0.72, 0.049, 0.061, 0.024, brass)
  b.ball(x, h + 0.765 * scale, z, 0.037 * scale, iron, 1.35)
  lights.add(x, h + 0.35 * scale, z, 1.15 * scale, 0.88, 0xffac4c)
  lights.add(x, h + 0.35 * scale, z, 3.65 * scale, 0.5, 0xff9636)
  lights.add(x, h + 0.347 * scale, z, 0.37 * scale, 1, 0xffedc2, 1.8)
}

function bridge(b: Workshop, lights: Lights) {
  for (const side of sides) {
    for (let i = 0; i < 40; i++) {
      const z = 3.55 - i
      const x = side * 3.15
      const tint = new T.Color(0xaab7c8).multiplyScalar(0.81 + rnd(i + side) * 0.33).getHex()
      b.box(x, 0.418, z, 0.52, 0.91, 1.002, tint)
      b.box(x, 0.905 + rnd(i) * 0.014, z, 0.565, 0.116, 0.995, tint)
      b.box(x, 0.814, z, 0.55, 0.048, 0.998, 0x717b82)
      b.box(x, 0.07, z, 0.62, 0.17, 1.002, 0x6b737a)
      // Hewn copings, with slightly different levels and projecting edges.
      b.box(x, 1.004 + rnd(24 + i) * 0.011, z, 0.53, 0.095, 0.988, 0xbec6cc)
    }
    for (let i = 0; i < 6; i++) {
      const z = -2.6 - 6.05 * i
      const x = 3.14 * side
      b.box(x, 0.552, z, 0.69, 1.155, 0.72, 0xb1afae)
      for (const [y, w, h] of [
        [0.17, 0.74, 0.34],
        [0.99, 0.73, 0.078],
        [1.07, 0.797, 0.08],
        [1.15, 0.756, 0.095],
        [1.224, 0.71, 0.063],
      ] as const) {
        b.box(x, y, z, w, h, w, 0xc7c5c0)
      }
      lantern(b, lights, x, z, 1.255, 1.04)
    }
    // The threshold of the gatehouse behind the starting point.
    b.box(side * 4.21, 3, 1.23, 2.84, 6.45, 4.5)
    for (const z of [-0.86, 0.92, 3.23]) {
      b.column(side * 2.82, 1.8, z, 0.21, 0.235, 3.62, 10)
      b.column(side * 2.82, 0.24, z, 0.32, 0.38, 0.49, 10)
      b.column(side * 2.82, 3.48, z, 0.35, 0.26, 0.28, 10)
    }
    lantern(b, lights, side * 2.625, -0.94, 1.54, 1.52)
  }
  for (const z of [-0.86, 1, 3.2]) {
    b.arch(0, 3.55, z, 2.62, 2.5, 0.46, 0.4, 0xbcb5a8)
  }
  b.arch(0, 3.55, 1.1, 2.78, 2.77, 2.64, 4.19, 0x928477)
  b.box(0, 7.64, 1.2, 11.1, 3, 4.42)
  b.box(0, 2.9, 3.82, 11.1, 6.4, 0.7)
  const gatehouse = new T.MeshBasicMaterial({
    map: b.maps.postern,
    color: 0xb2c2cf,
    side: T.DoubleSide,
    alphaToCoverage: true,
  })
  gatehouse.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec4 plate=texture2D(map,vMapUv);
      if (vMapUv.y > .64 || abs(vMapUv.x-.5) > .418){
        ${skyline}
      }
      vec2 p=(vMapUv-vec2(.5,.052))*vec2(22.6,18.4);
      if(abs(p.x)<2.62 && p.y<3.56+2.54*sqrt(max(0.,1.-pow(.34+.66*abs(p.x)/2.62,2.)))/.94)discard;
      diffuseColor.rgb*=plate.rgb*(.9+smoothstep(.06,.67,plate.r-plate.b));
    `,
    )
  }
  const ridge = new T.Mesh(towers(), gatehouse)
  ridge.position.set(0, 8.243, -1.13)
  b.scene.add(ridge)
  for (const s of sides) lights.add(s * 4.19, 4.28, -1.45, 3, 0.67)
  // A sheltered oak postern on the reverse side of the starting arch.
  const back = new T.Mesh(
    new T.PlaneGeometry(3.25, 4.48),
    new T.MeshBasicMaterial({ map: b.maps.door, color: 0x928076, side: T.DoubleSide }),
  )
  back.position.set(0, 2.22, 3.448)
  b.scene.add(back)
  b.box(0, 4.55, 3.35, 3.72, 0.23, 0.38)
  for (const side of sides) b.box(side * 1.74, 2.22, 3.35, 0.24, 4.5, 0.38)
}

// Project a carved facade onto a stepped relief. The recess is a real cutout;
// the door and tunnel are separate geometry and can be viewed from either side.
function elevation(b: Workshop, lights: Lights) {
  const map = b.maps.castle
  const facade = stoneFront()
  const front = new T.MeshBasicMaterial({
    map,
    side: T.DoubleSide,
    color: 0xc5d4e1,
    alphaToCoverage: true,
  })
  front.onBeforeCompile = (s) => {
    s.uniforms.masonry = { value: b.maps.stone }
    const pass = 'varying float vShade; varying vec3 vStoneN; varying vec3 vStoneP;\n'
    s.vertexShader =
      pass +
      'attribute float occlusion;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShade = occlusion;
        vStoneN = normal;
        vStoneP = position;
      `,
      )
    s.fragmentShader = pass + 'uniform sampler2D masonry;\n' + s.fragmentShader
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec4 plate = texture2D(map,vMapUv);
      vec2 p=vec2(vMapUv.x*1536.-773., vMapUv.y*1024.)*.02942;
      float x=abs(p.x);
      if (p.y>12.6 && (x>3.98 || p.y>19.)){
        ${skyline}
      }
      if (x<2.396 && p.y < 4.96+2.72*sqrt(max(0.,1.-pow(.34+.66*x/2.40,2.)))/.940426) discard;
      // The lanterns now stand clear of the wall. Keep the falloff in the
      // original stone, removing only the glass and the obsolete bracket.
      vec2 q=vec2((p.x<0.?5.25:5.34)-x,p.y-4.96);
      float lamp=(1.-smoothstep(.39,.51,abs(q.x)))*(1.-smoothstep(1.14,1.4,abs(q.y)));
      if(lamp>0.) {
        vec3 face=texture2D(map,vec2(vMapUv.x,(p.y+2.7)/30.126)).rgb;
        plate.rgb=mix(plate.rgb,face*(vec3(.65)+vec3(1.64,.73,.26)*exp(-abs(q.y)*1.65)),lamp);
      }
      float light=smoothstep(.08,.6,plate.r-plate.b);
      float shadow=1.-.31*smoothstep(18.7,22.,x);
      vec3 grain=texture2D(masonry,p*vec2(.28,.37)).rgb;
      float detail=smoothstep(.085,.25,grain.r);
      float ridge=(.81+grain.g*1.79+detail*.11);
      float weight=(1.-smoothstep(.08,.47,plate.r))*(1.-smoothstep(4.3,13.5,x))*(1.-smoothstep(7.,16.,p.y));
      // Use a smaller second course at the scale seen while passing the
      // last lamp. Key it out over the stained glass and the upper spires.
      float fleck=texture2D(masonry,p*vec2(.94,.82)+vec2(.7,.1)).g;
      float stone=(1.-smoothstep(.052,.30,plate.r-plate.b))*(1.-smoothstep(6.,13.,p.y));
      float grainLight=clamp(.734+fleck*2.63,.72,1.57);
      // Resolve mortar in metres on the piers: the texture cannot stretch
      // across the large changes in depth alongside the porch.
      vec2 chipUV=(vStoneP.xy+vStoneP.z*vec2(.77,.04))*vec2(.46,.53);
      float chip=texture2D(masonry,chipUV).r;
      float nearWall=1.-smoothstep(3.,15.,distance(vStoneP,cameraPosition));
      grainLight *= mix(1.,clamp(.59+3.84*chip,.6,1.76),.82*nearWall);
      vec3 N=normalize(vStoneN+vec3(0.,0.,.00001));
      vec3 V=normalize(cameraPosition-vStoneP);
      float sky=max(0.,dot(N,normalize(vec3(-.65,.7,.53))));
      float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
      float carve=mix(vShade*(.76+.48*sky),1.,light);
      float reach=exp(-abs(vStoneP.z+35.)*.057);
      vec3 film=vec3(.029,.043,.058)*rim*reach*clamp(fleck*4.9,.1,1.);
      diffuseColor.rgb*=plate.rgb*(.79+light*.88)*shadow*mix(1.,ridge,weight*.78)*mix(1.,grainLight,.81*stone)*carve;
      diffuseColor.rgb+=film+vec3(.043,.063,.08)*(1.-reach);
      diffuseColor.rgb+=vec3(.14,.068,.012)*exp(-length(q*vec2(1.64,1.08))*1.61);

    `,
    )
  }
  b.scene.add(new T.Mesh(facade, front))
  // The footing must leave a clear sightline for the reflected camera
  // below the paving. The front returns end below the lip of the sill.
  for (const side of sides) {
    b.box(side * 15.8, -5.525, -40.2, 13.4, 11, 10, 0x93a1b5)
    b.box(side * 6.03, -5.53, -36.64, 6.15, 11, 2.88, 0x93a1b5)
  }
  shoreline(b)
  jambs(b)
  arcadeLights(b, lights)
  // Solid flanking wings turn the corner around the lake.
  for (const s of sides) {
    const x = 2.4 * s
    b.box(3.18 * s, 4.26, -36.9, 1.57, 8.65, 2.59, 0x968674)
    for (let i = 0; i < 12; i++) {
      b.box(x + s * 0.175, 0.215 + i * 0.435, -36.66, 0.33, 0.425, 2.66, 0x86817b)
    }
    const xx = s * (s < 0 ? 5.25 : 5.34)
    // A projecting wrought-iron bracket, lantern and rain cap.
    b.box(xx, 4.18, -34.093, 0.156, 0.13, 1.27, 0x4d362a, b.iron)
    b.column(xx, 4.202, -33.62, 0.287, 0.18, 0.117, 20, 0x4d362a, b.iron)
    b.box(xx, 4.24, -34.66, 0.29, 1.01, 0.24, 0x674123, b.iron)
    b.add(
      new T.CylinderGeometry(0.041, 0.058, 1.07, 8).rotateX(1.098).translate(xx, 3.946, -34.076),
      b.iron,
      0x473227,
    )
    lantern(b, lights, xx, -33.62, 4.235, 2.04)
    lights.add(xx, 4.96, -33.17, 3.45, 0.36, 0xffb85e)
    lights.add(s * 1.14, 13, -35, 8.9, 0.16)
    b.box(s * 4.41, 8.07, -38.04, 3.74, 16.25, 0.115, 0x8e8274)
  }
  b.arch(0, 4.96, -36.77, 2.4, 2.72, 1.73, 2.55, 0x948b7d)
  b.box(0, 11.9, -37.42, 6.4, 8.46, 0.92, 0x938274)
  b.box(0, 13.6, -37.94, 10.85, 6.2, 0.23, 0x6e6662)
  b.arch(0, 4.96, -38.13, 2.4, 2.72, 0.36, 0.5, 0xe8cc99)
}

function gate(b: Workshop, lights: Lights) {
  const leaves = sides.map((s) => {
    const hinge = new T.Group()
    hinge.position.set(s * 2.4, 0.005, -36)
    b.scene.add(hinge)
    const shape = new T.Shape()
    shape.moveTo(0, 0)
    shape.lineTo(0, 4.96)
    for (let i = 0; i <= 42; i++) {
      const f = i / 42
      const x = -s * 2.4 * f
      const y = 4.96 + (2.72 * Math.sqrt(Math.max(0, 1 - (1 - 0.66 * f) ** 2))) / 0.940426
      shape.lineTo(x, y)
    }
    shape.lineTo(-s * 2.4, 0)
    shape.closePath()
    const oak = new T.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false })
    const p = oak.attributes.position!,
      uv = oak.attributes.uv!
    for (let j = 0; j < uv.count; j++) {
      const face = Math.abs(oak.attributes.normal!.getZ(j)) > 0.5
      // Give the 16 cm edge its own longitudinal grain instead of
      // dragging a single texel across the entire thickness of the door.
      const u = face ? 0.5 + (s * 2.4 + p.getX(j)) / 4.8 : 0.071 + p.getZ(j) / 4.8
      uv.setXY(j, u, p.getY(j) / 7.68)
    }
    const mat = rainOak(b)
    doorFittings(b, hinge, s)
    const panel = new T.Mesh(oak, mat)
    hinge.add(panel)
    // Fine copper inlay catches the last light as the hinge turns.
    const edge = new T.Mesh(
      new T.BoxGeometry(0.015, 7.5, 0.171),
      new T.MeshBasicMaterial({ color: 0x845035 }),
    )
    edge.position.set(-s * 2.386, 3.78, 0.081)
    hinge.add(edge)
    return { hinge, s }
  })
  const crack = lights.add(0, 2.35, -35.77, 0.54, 0, 0xffb459, 13)
  const welcome = lights.add(0, 2.25, -36.48, 7, 0, 0xff9f48)
  return (opening: number) => {
    for (const { hinge, s } of leaves) hinge.rotation.y = -s * pi * 0.492 * opening
    crack.material.opacity = opening === 0 ? 0.026 : Math.pow(1 - opening, 6) * 0.77
    welcome.material.opacity = Math.sin(pi * opening) * 0.35
  }
}

export function buildBridge(b: Workshop, lights: Lights) {
  bridge(b, lights)
  elevation(b, lights)
  return gate(b, lights)
}
