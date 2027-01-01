import * as T from 'three'
import { Workshop, halos, type Maps } from './atelier'

// A side bay of the gatehouse, at the eye of the visitor. The camera rounds
// the reveal of the pier, looking along the length of the bridge as it clears
// the last lamp. Both views share the same moving perspective camera.
const inset = 1.68
const eye = 1.64
const start = -2.35
const depth = 2.01
const ease = T.MathUtils.smootherstep

export function portico(maps: Maps, camera: T.PerspectiveCamera) {
  const bay = new T.Scene()
  const stone = new Workshop(bay, maps)
  const lights = halos(bay)
  const art = document.querySelector<HTMLImageElement>('.film-frame .backdrop')!
  const weather = document.querySelector<HTMLCanvasElement>('#dragon')!
  const sky = new T.Texture(art)
  sky.wrapT = T.MirroredRepeatWrapping
  sky.colorSpace = T.SRGBColorSpace
  sky.needsUpdate = true
  const overlay = new T.CanvasTexture(weather)
  overlay.wrapT = T.MirroredRepeatWrapping
  overlay.generateMipmaps = false
  overlay.minFilter = T.LinearFilter
  overlay.colorSpace = T.SRGBColorSpace
  const projection = new T.Matrix4()
  const crop = new T.Vector4()
  const push = { value: 0 }
  const portrait = { value: art.naturalHeight > art.naturalWidth ? 1 : 0 }
  const stamp = new T.ShaderMaterial({
    uniforms: {
      image: { value: sky },
      weather: { value: overlay },
      crop: { value: crop },
      projection: { value: projection },
      push,
      portrait,
    },
    vertexShader: `
      varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 pos;
      uniform mat4 projection;
      uniform sampler2D image,weather;
      uniform vec4 crop;
      uniform float push,portrait;
      void main() {
        // In the starting pose every ray reproduces the exact home pixel.
        // Intersect a separate foreground plane at the near jamb. The
        // join stays in the forest, clear of the paved road and the towers.
        vec4 axis = projection * vec4(pos-cameraPosition,0.);
        vec4 eyePoint = projection * vec4(cameraPosition,1.);
        vec2 ray=axis.xy/max(.001,axis.w);
        vec2 origin=eyePoint.xy-ray*eyePoint.w;
        vec2 skyline=ray+origin/16.;
        vec2 uv=(.5+.5*skyline*(1.-.072*push))*crop.xy+crop.zw;
        float nearSide=1.-smoothstep(.184,.428,uv.x);
        float curve=smoothstep(.64,.993,uv.y)*(.31+.69*portrait);
        float jamb=max(nearSide,curve*(1.-smoothstep(.16,.58,uv.x)));
        vec2 closeUV=(.5+.5*(ray+origin/3.72)*(1.-.116*push))*crop.xy+crop.zw;
        // Stop sampling the close plane once its edge has left the
        // frustum. Limit disparity before the two ray fields can fold.
        vec2 sep=closeUV-uv;
        uv+=jamb*sep/(1.+length(sep)*17.);
        vec3 land=texture2D(image,uv).rgb;
        vec4 layer=texture2D(weather,uv);
        vec3 col=mix(land,layer.rgb,layer.a);
        col*=1.-.4*push*(1.-smoothstep(0.,.1,uv.y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  const opening = new T.Mesh(new T.PlaneGeometry(36, 18), stamp)
  const pier = new T.Group()
  bay.add(opening, pier)
  // The pier is local to this opening: all positions below are relative to
  // its left rear edge. Deep returns and projecting stone catch the firelight.
  const iron = 0x301d12
  const gilding = 0xa46933
  const ash = 0x655d56
  stone.box(0.485, 2.34, 0.205, 0.97, 5, 0.41, ash)
  for (const s of [0, 1]) {
    const x = 0.085 + 0.8 * s
    stone.column(x, 2.12, 0.4, 0.094, 0.106, 4.38, 16, 0x977359)
    stone.column(x, 2.12, 0.413, 0.072, 0.077, 4.39, 16, 0x936645, stone.fluted)
    for (const y of [0.15, 0.53, 0.615, 2.78, 2.88, 3.0]) {
      stone.column(x, y, 0.4, 0.119, 0.123, 0.05, 16, 0x90806a)
    }
  }
  const relief = new T.Mesh(
    new T.PlaneGeometry(0.643, 2.16),
    new T.MeshBasicMaterial({
      map: maps.pillars,
      color: 0x8e7055,
    }),
  )
  relief.position.set(0.485, 1.68, 0.415)
  pier.add(relief)
  // Brass escutcheon, mounting arm and dark iron crown.
  const x = 0.496,
    z = 0.652
  stone.box(x, 1.768, 0.451, 0.183, 0.745, 0.068, iron, stone.iron)
  for (const y of [1.432, 2.103]) {
    stone.ball(x, y, 0.487, 0.026, gilding)
    stone.box(x, y, 0.569, 0.033, 0.041, 0.185, 0x402617, stone.iron)
  }
  for (const [y, r, R, h, material] of [
    [1.395, 0.098, 0.048, 0.056, iron],
    [1.44, 0.147, 0.1, 0.045, gilding],
    [1.475, 0.137, 0.152, 0.033, iron],
    [1.504, 0.123, 0.132, 0.026, gilding],
    [1.955, 0.169, 0.148, 0.041, iron],
    [1.988, 0.157, 0.175, 0.021, gilding],
    [2.05, 0.069, 0.164, 0.114, 0x452b18],
    [2.122, 0.049, 0.083, 0.037, gilding],
    [2.149, 0.034, 0.058, 0.024, iron],
  ] as const)
    stone.column(x, y, z, r, R, h, 32, material, stone.iron)
  stone.ball(x, 2.192, z, 0.036, 0xb57033, 1.38)
  stone.ball(x, 1.344, z, 0.034, iron, 1.14)
  // A single flame behind the panes. Reconstruct the ray through the
  // cylinder; the wick stays inside as the glass turns past the viewer.
  const wick = { value: 0 }
  const chimney = new T.Mesh(
    new T.CylinderGeometry(0.146, 0.117, 0.434, 32, 1, true),
    new T.ShaderMaterial({
      uniforms: { wick, patina: { value: maps.stone } },
      vertexShader: `
        varying vec3 pane,eyeRay;varying vec2 tex;
        void main(){
          pane=position;
          vec4 p=modelMatrix*vec4(position,1.);
          eyeRay=cameraPosition-p.xyz;
          tex=uv;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader: `
        uniform sampler2D patina;
        uniform float wick;
        varying vec3 pane,eyeRay;varying vec2 tex;
        void main(){
          vec3 v=normalize(eyeRay);
          vec3 p=pane-v*dot(v.xz,pane.xz)/max(.01,dot(v.xz,v.xz));
          float j=texture2D(patina,tex*vec2(1.41,.59)).g;
          float soot=texture2D(patina,tex*vec2(.54,.31)).r;
          float t=wick;
          float y=(p.y+.116)*3.55;
          float r=dot(p.xz,vec2(v.z,-v.x))*6.;
          r+=y*(.046*sin(7.*y-12.*t)+.091*sin(8.6*t))+.092*(j-.1);
          float flame=length(vec2(r*(1.+1.95*max(0.,y)),(y-.39)*.84));
          float corona=exp(-3.55*length(vec2(r,(y-.39)*.91)));
          vec3 n=normalize(vec3(pane.x,-.009,pane.z));
          float rim=1.-max(0.,dot(n,v));
          vec3 ref=reflect(-v,n);
          float sky=pow(max(0.,dot(ref,normalize(vec3(.43,.26,.85)))),19.);
          float glow=exp(-5.5*flame);
          vec3 amber=vec3(1.,.304,.041);
          float spec=pow(max(.0,dot(ref,normalize(vec3(-.53,.14,.7)))),39.);
          vec3 col=vec3(.018,.012,.007)+amber*(.13*rim+.021+.71*corona+3.1*glow);
          col+=vec3(.117,.097,.068)*spec;
          col*=.63+1.55*j+1.85*soot;
          col*=.74+.26*smoothstep(0.,.14,min(tex.y,1.-tex.y));
          col+=vec3(1.,.72,.285)*(1.-smoothstep(.063,.232,flame));
          col+=vec3(.38,.52,.69)*(.43*sky+.38*pow(rim,5.))*(.4+2.9*j);
          col*=.42+.58*smoothstep(.0,.15,min(tex.y,1.-tex.y));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  chimney.position.set(x, 1.721, z)
  pier.add(chimney)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4
    const rod = new T.Mesh(
      new T.CylinderGeometry(0.008, 0.009, 0.45, 8),
      new T.MeshBasicMaterial({ color: 0x2a160c }),
    )
    rod.position.set(x + 0.132 * Math.sin(a), 1.72, z + 0.132 * Math.cos(a))
    rod.rotation.order = 'YXZ'
    rod.rotation.y = a
    rod.rotation.x = 0.066
    pier.add(rod)
  }
  const fire = lights.add(x, 1.71, z + 0.14, 0.56, 0.5, 0xff9f29, 1.24)
  const flare = lights.add(x, 1.71, z + 0.13, 1.49, 0.19, 0xed852d)
  stone.flush()
  // Move the batches together without altering the lighting on the bridge.
  for (const child of [...bay.children]) if (child !== pier && child !== opening) pier.add(child)
  // Resolve the nearby masonry separately so it goes out of focus while
  // the eye stays on the far shore. This pass lasts only until we clear it.
  const target = new T.WebGLRenderTarget(1, 1)
  target.texture.colorSpace = T.SRGBColorSpace
  const aperture = { value: 0 }
  const pixel = new T.Vector2()
  const lens = new T.Scene()
  const optics = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { frame: { value: target.texture }, aperture, pixel: { value: pixel } },
    vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D frame;
      uniform float aperture;
      uniform vec2 pixel;
      void main(){
        vec4 sum=texture2D(frame,st);
        if(aperture>.01){
          // Fibonacci disk, slightly elongated along the tracking direction.
          vec2 d = vec2(1.,0.);
          mat2 golden = mat2(-.73737,.67549,-.67549,-.73737);
          for(int i=1; i<=23;i++){
             d=golden*d;
             vec2 offset=pixel*d*sqrt(float(i)/23.)*aperture;
             sum+=texture2D(frame,st+offset);
          }
          sum/=24.;
        }
        if(sum.a<.001)discard;
        gl_FragColor=vec4(sum.rgb/sum.a,sum.a);
        #include <colorspace_fragment>
      }`,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), optics)
  screen.frustumCulled = false
  lens.add(screen)
  const size2 = new T.Vector2()
  let direction = 0,
    lastRefresh = -1
  const size = () => {
    const rect = art.getBoundingClientRect()
    portrait.value = art.naturalHeight > art.naturalWidth ? 1 : 0
    const width = innerWidth,
      height = innerHeight
    crop.set(
      width / rect.width,
      height / rect.height,
      -rect.left / rect.width,
      1 - (height - rect.top) / rect.height,
    )
    const horizontal = Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)
    direction = horizontal * 0.7
    const edge = start + depth * Math.tan(horizontal - direction) + 0.004
    pier.position.set(edge, 0, inset - depth)
    opening.position.set(edge - 18, eye, inset - depth)
    const origin = camera.clone()
    origin.position.set(start, eye, inset)
    origin.rotation.set(0, direction, 0, 'YXZ')
    origin.updateMatrixWorld()
    projection.multiplyMatrices(origin.projectionMatrix, origin.matrixWorldInverse)
  }
  size()
  return {
    size,
    bay,
    camera(t: number) {
      // Walk forward out of the side bay, round the lamp and straighten
      // up. The last half stride overlaps the bridge's acceleration.
      const move = ease(t, 0.11, 3.1)
      const forward = 0.266 * ease(t, -0.16, 1.5) + 0.734 * ease(t, 1.22, 3.18)
      const shift = Math.sin(Math.PI * move)
      camera.position.x += start * (1 - move) + 0.014 * Math.sin(t * 4.9) * shift
      camera.position.y += 0.012 * Math.sin(t * 10.9) * shift - 0.021 * shift
      camera.position.z += inset * (1 - forward)
      camera.rotation.y = T.MathUtils.lerp(direction, camera.rotation.y, ease(t, 0.04, 3.11))
      camera.rotation.x = camera.rotation.x * ease(t, 0.94, 3.08) - 0.044 * shift
      camera.rotation.z += 0.006 * shift * Math.cos(2.58 * t)
      wick.value = t
      push.value = ease(t, -0.11, 1.57)
      aperture.value = ease(t, 0.68, 1.52) * (1 - ease(t, 1.7, 2.57))
      if (t - lastRefresh > 1 / 27 && t < 2.2) {
        overlay.needsUpdate = true
        lastRefresh = t
      }
      lights.update(t)
      // Keep soft glints facing the eye as the visitor passes the glass.
      const facing = Math.atan2(
        camera.position.x - pier.position.x - x,
        Math.max(0.07, camera.position.z - pier.position.z - z),
      )
      for (const s of [flare, fire]) {
        s.position.set(x + 0.159 * Math.sin(facing), 1.715, z + 0.159 * Math.cos(facing))
        s.material.opacity *= 1 - ease(t, 1.66, 2.09)
      }
    },
    draw(renderer: T.WebGLRenderer) {
      renderer.getDrawingBufferSize(size2)
      target.setSize(size2.x, size2.y)
      pixel.set(0.0049 / camera.aspect, 0.0034)
      renderer.autoClear = false
      renderer.clearDepth()
      pier.visible = false
      renderer.render(bay, camera)
      pier.visible = true
      opening.visible = false
      renderer.setRenderTarget(target)
      renderer.setClearAlpha(0)
      renderer.clear()
      renderer.render(bay, camera)
      renderer.setRenderTarget(null)
      renderer.setClearAlpha(1)
      opening.visible = true
      renderer.render(lens, camera)
      renderer.autoClear = true
    },
    dispose() {
      sky.dispose()
      target.dispose()
      optics.dispose()
      screen.geometry.dispose()
      overlay.dispose()
    },
  }
}
