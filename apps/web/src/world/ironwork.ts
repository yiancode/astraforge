import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Workshop } from './atelier'

// The hinge carries the fittings. The ring can be seen edge-on and from
// the hallway. The cap nails, pin and drop ring share one material and draw.
export function doorFittings(b: Workshop, hinge: T.Group, side: number) {
  // The texture is centred on the doorway, the mesh on each hinge.
  const x = side * 0.932 - hinge.position.x
  const height = 2.116
  const parts: T.BufferGeometry[] = []
  for (const face of [-1, 1]) {
    const z = face > 0 ? 0.16 : 0
    const ring = new T.TorusGeometry(0.265, 0.052, 14, 64).scale(1, 1.116, 1)
    ring.rotateX(-0.076 * face).translate(x, height, z + face * 0.114)
    parts.push(ring)
    parts.push(
      new T.CylinderGeometry(0.073, 0.073, 0.238, 22)
        .rotateZ(Math.PI * 0.5)
        .translate(x, height + 0.289, z + 0.09 * face),
    )
    for (const dx of [-0.084, 0.084])
      parts.push(
        new T.TorusGeometry(0.082, 0.027, 8, 24)
          .rotateY(Math.PI * 0.5)
          .translate(x + dx, height + 0.289, z + 0.078 * face),
      )
    for (const [y, xs] of [
      [1.002, [0.18, 0.65, 1.09, 1.56, 2.04]],
      [3.192, [0.175, 0.704, 1.082, 1.494, 1.892, 2.227]],
      [7.095, [1.523, 1.931, 2.237]],
    ] as const)
      for (const dx of xs) {
        parts.push(
          new T.SphereGeometry(0.048, 12, 8)
            .scale(1, 1.12, 0.77)
            .translate(-side * dx, y, z + 0.012 * face),
        )
      }
  }
  const bronze = new T.MeshBasicMaterial({ color: 0x9e653d })
  bronze.onBeforeCompile = (shader) => {
    shader.uniforms.pits = { value: b.maps.stone }
    const varying = 'varying vec3 ringNormal,ringPoint,ringUV;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ringNormal=mat3(modelMatrix)*normal;
      ringUV=position;
      ringPoint=(modelMatrix*vec4(position,1.)).xyz;
    `,
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D pits;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 metalUV=ringUV.xy*1.64+ringUV.z*vec2(.7,1.2);
      vec3 metal=texture2D(pits,metalUV).rgb;
      float rough=clamp(metal.g*5.,.05,1.);
      vec3 N=normalize(ringNormal+vec3(metal.r-.08,.1-metal.g,.0)*.68);
      vec3 V=normalize(cameraPosition-ringPoint);
      vec3 R=reflect(-V,N);
      float sky=smoothstep(.12,.72,R.y)*(.3+.7*smoothstep(-.5,.98,R.z));
      float ember=max(0.,dot(R,normalize(vec3(-sign(ringPoint.x)*.45,.4,-.79))));
      vec3 sun=normalize(vec3(.38,.41,.83));
      float hot=pow(max(0.,dot(N,normalize(sun+V))),54.);
      float edge=pow(1.-clamp(dot(N,V),0.,1.),4.);
      diffuseColor.rgb*= (.155+.84*rough)*(.33+.54*max(0.,N.y)+2.2*pow(ember,7.)+sky);
      diffuseColor.rgb+=vec3(.66,.51,.32)*(hot+edge*.17)+vec3(.23,.18,.14)*sky*(.53+rough);
    `,
      )
  }
  hinge.add(new T.Mesh(mergeGeometries(parts), bronze))
  for (const part of parts) part.dispose()
}

// Remove the baked flat ring under its 3D counterpart, preserve the carved
// backplate and attenuate the iron's contact shadow as it lifts off the wood.
export function rainOak(b: Workshop) {
  const mat = new T.MeshBasicMaterial({ map: b.maps.door, color: 0xe4ded7, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grit = { value: b.maps.stone }
    shader.fragmentShader =
      'uniform sampler2D grit;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p=(vMapUv-vec2(.5,0.))*vec2(4.8,7.68);
      vec2 delta=vec2(abs(p.x)-.932,(p.y-2.116)/1.116);
      vec3 albedo=texture2D(map,vMapUv).rgb;
      float radius=length(delta);
      float ring=1.-smoothstep(.065,.099,abs(radius-.265));
      ring*=1.-smoothstep(.19,.255,delta.y);
      vec3 oak=texture2D(map,vec2(vMapUv.x,.202+.34*(vMapUv.y-.269))).rgb;
      float shadow=exp(-pow(abs(length(delta+vec2(.022,.048))-.265)*12.,2.));
      albedo=mix(albedo,oak,ring)*(1.-.57*shadow);
      float pore=texture2D(grit,p*.83).g;
      float soft=.68+.32*smoothstep(.01,.45,2.4-abs(p.x));
      float lamp=pow(clamp(abs(p.x)/2.4,0.,1.),3.);
      diffuseColor.rgb*=albedo*soft*clamp(.85+pore*1.76,.72,1.48);
      diffuseColor.rgb+=vec3(.064,.027,.008)*lamp*(.33+3.*pore);
    `,
      )
  }
  return mat
}
