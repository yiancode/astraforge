import * as T from 'three'
import { pi, rnd, type Maps } from './atelier'

const skyVertex = `
 varying vec3 ray;
 void main(){
   ray=position;
   gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
 }
`

export function atmosphere(scene: T.Scene, textures: Maps) {
  const time = { value: 0 }
  const sky = new T.Mesh(
    new T.SphereGeometry(125, 64, 40),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { land: { value: textures.valley }, time },
      vertexShader: skyVertex,
      fragmentShader: `
      varying vec3 ray;
      uniform sampler2D land;
      uniform float time;
      float hashSky(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1321,.1503,.1213));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float cloud(vec2 v){
        vec2 a=floor(v), r=fract(v);r*=r*(3.-2.*r);
        return mix(mix(hashSky(a),hashSky(a+vec2(1.,0.)),r.x),
                   mix(hashSky(a+vec2(0.,1.)),hashSky(a+1.),r.x),r.y);
      }
      void main(){
        vec3 p=normalize(ray);
        float x=acos(clamp(dot(p,vec3(-.98889,0.,-.1484)),-1.,1.))/3.14159265;
        float rise=asin(p.y);
        float y=.408+rise*.562;
        float shift=.007*sin(time*.13)*smoothstep(.61,.9,y);
        float wave=(sin(y*300.-time*1.43+x*5.)+sin(y*429.+time*1.8+x*9.))*.0015*(1.-smoothstep(.14,.38,y));
        vec3 c=texture2D(land,vec2(x+shift,clamp(y+wave,.001,.999))).rgb;
        // The landscape plate stops below the zenith. Continue into an
        // unbounded moving cloud ceiling, viewed in world coordinates.
        if(y>.716){
          vec2 q=vec2(2.8,4.5)*p.xz/max(.26,p.y)+vec2(1.47-time*.042,5.96);
          mat2 spin=mat2(1.72,-1.27,1.27,1.72);
          float low=cloud(q);
          q=spin*q+low*.37;
          float m=low*.48+.27*cloud(q)+.145*cloud(spin*q)+.074*cloud(spin*spin*q)+.031*cloud(spin*spin*spin*q);
          float light=exp(-3.4*length(p.xz-vec2(-.12,-.65)));
          vec3 cloudCol=mix(vec3(.026,.045,.073),vec3(.141,.179,.233),smoothstep(.17,.84,m));
          cloudCol+=vec3(.49,.407,.34)*light*smoothstep(.34,.84,m);
          c=mix(c,cloudCol,smoothstep(.716,1.002,y));
        }
        c=mix(c,vec3(.012,.026,.04),1.-smoothstep(-.12,.11,y));
        c+=vec3(.016,.024,.031)*exp(-abs(y-.38)*18.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = -50
  scene.add(sky)
  const count = 1750
  const seed = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    seed[6 * i] = seed[6 * i + 3] = rnd(i)
    seed[6 * i + 1] = seed[6 * i + 4] = rnd(i + 111111)
    seed[6 * i + 2] = 0
    seed[6 * i + 5] = 1
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(seed, 3))
  const rain = new T.LineSegments(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time },
      vertexShader: `
      uniform float time;
      varying float a;
      void main(){
        float r=position.x;
        vec3 p=vec3(r*20.-10.,fract(position.y*7.+r*11.)*10.,position.y*20.-10.);
        p.x+=sin(time*.45)*.66;
        p.z+=floor(cameraPosition.z/20.+.5)*20.;
        p.z+=20.*floor((cameraPosition.z-p.z)/20.+.5);
        p.y=mod(p.y-time*(8.+r*2.),10.);
        p.x-=p.y*.086;
        p+=vec3(-.016, .18,.005)*position.z;
        a=(.14-.089*position.z)*smoothstep(.3,1.8,distance(p,cameraPosition))*
          (1.-smoothstep(7.,10.,distance(p,cameraPosition)))*smoothstep(-35.2,-34.,p.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying float a;void main(){gl_FragColor=vec4(.82,.89,.99,a);}`,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)
  const fog = document.createElement('canvas')
  fog.width = 256
  fog.height = 128
  const pen = fog.getContext('2d')!
  for (let i = 0; i < 115; i++) {
    const x = 34 + 188 * rnd(i),
      y = 38 + 52 * rnd(i + 89),
      rad = 12 + 25 * rnd(i + 323)
    const grad = pen.createRadialGradient(x, y, 0, x, y, rad)
    grad.addColorStop(0, 'rgba(185,202,226,.15)')
    grad.addColorStop(1, 'rgba(173,194,218,0)')
    pen.fillStyle = grad
    pen.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  const map = new T.CanvasTexture(fog)
  const wisps = Array.from({ length: 19 }, (_, i) => {
    const high = i < 6
    const cloud = new T.Mesh(
      new T.PlaneGeometry(high ? 35 : 27, high ? 9 : 7),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: high ? 0.32 : 0.49,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    cloud.position.set(
      (i % 2 ? 1 : -1) * (i < 6 ? i * 7 : 16 + rnd(i) * 22),
      high ? 13 + rnd(i) * 8 : -2 + rnd(i) * 6,
      -29 + rnd(i + 8) * (high ? 11 : 57),
    )
    // The roof-level fog bank belongs behind the pass. Render it before
    // the drake so its planes cannot slice the wings. A distance field on
    // the skin itself handles emergence, with rain and lake mist in front.
    if (high) cloud.renderOrder = -6
    cloud.rotation.y = high ? 0.03 : i % 2 ? -0.94 : 1.2
    scene.add(cloud)
    return cloud
  })
  return (t: number, camera: T.PerspectiveCamera) => {
    sky.position.copy(camera.position)
    time.value = t
    rain.visible = camera.position.z > -38
    for (let i = 0; i < wisps.length; i++) {
      const u = (t * 0.046 + i * 0.37) % 1
      const cloud = wisps[i]!
      cloud.position.x = (i % 2 ? 1 : -1) * (i < 6 ? i * 7 : 16 + rnd(i) * 22) + u * 13 - 6
      cloud.material.opacity = (i < 6 ? 0.38 : 0.51) * Math.sin(u * pi)
    }
  }
}

// A second, vertically mirrored camera gives the wet stones an actual view-dependent
// reflection of the architecture, doors, lamps, and passing figures.
export function wetFloor(scene: T.Scene, renderer: T.WebGLRenderer, textures: Maps) {
  const rt = new T.WebGLRenderTarget(512, 320, { depthBuffer: true })
  const mirror = new T.PerspectiveCamera()
  const mat = new T.ShaderMaterial({
    uniforms: {
      slate: { value: textures.floor },
      reflected: { value: rt.texture },
      time: { value: 0 },
      opening: { value: 0 },
    },
    vertexShader: `
      varying vec3 world;
      varying vec4 clip;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        clip=projectionMatrix * viewMatrix * vec4(world,1.);
        gl_Position=clip;
      }`,
    fragmentShader: `
      varying vec3 world;
      varying vec4 clip;
      uniform float time,opening;
      uniform sampler2D slate,reflected;
      float hash(vec2 p){return fract(52.98221*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){
        vec2 st=world.xz;
        float d=-world.z;
        float indoor=smoothstep(34.9,39.8,d);
        vec2 uv=st*.225+vec2(.45,.11);
        vec3 rock=texture2D(slate,uv).rgb;
        vec3 coarse=texture2D(slate,uv.yx*.61).rgb;
        float height=dot(rock,vec3(.36,.53,.11));
        float edge=smoothstep(.009,.041,height);
        float damp=smoothstep(.021,.105,coarse.r*.77+height*.49);
        vec2 coord=.5+.5*clip.xy/clip.w;
        vec2 distort=vec2(rock.g-coarse.r,rock.b-.075);
        vec2 cell=st*3.;
        float q=fract(time*1.75+hash(floor(cell)));
        float ring=length(fract(cell)-.5)-q*.45;
        float ripple=max(0.,1.-abs(ring)*28.)*(1.-q)*step(.77,hash(floor(cell)+2.7))*(1.-smoothstep(34.4,35.4,d));
        vec2 refuv=vec2(coord.x,1.-coord.y)+distort*vec2(.14,.36)+vec2(.001,.003)*ripple;
        vec3 refl=texture2D(reflected,clamp(refuv,.003,.997)).rgb;
        float f=1.-normalize(cameraPosition-world).y;
        float shine=.33+1.25*pow(f,2.5);
        float mist=exp(-.017*distance(world,cameraPosition));
        float pool=exp(-.57*pow(max(0.,2.95-abs(st.x)),2.)-.62*pow(abs(mod(d+.425,6.05)-3.025),2.));
        float fade=1.-.75*smoothstep(2.38,3.,abs(st.x))*(1.-indoor);
        vec3 base=rock*mix(vec3(.51,.67,.81),vec3(.34,.25,.196),indoor);
        base+=vec3(.30,.112,.016)*pool*edge*(1.-indoor);
        // The cone follows the actual angular opening of the two leaves.
        // Raised stones catch the moving light before their damp joints do.
        float radius=2.38*(1.-cos(1.545*opening))*(1.+.047*max(0.,36.-d));
        float gap=1.-smoothstep(max(0.,radius-.15),radius+.23+abs(d-36.)*.10,abs(st.x));
        float archShadow=smoothstep(33.,36.2,d)*(1.-smoothstep(38.,42.,d));
        base*=1.-.43*archShadow;
        base+=vec3(.124,.057,.016)*opening*exp(-abs(d-36.)*.4)*edge*(.15+.85*gap)*(.52+2.7*height);
        base+=vec3(.05,.02,.003)*indoor*edge*exp(-abs(d-54.)*.51);
        vec3 color=base*fade+refl*shine*edge*(.16+.95*damp)*mix(1.,.72,indoor)*(1.-.22*archShadow);
        float gloss=smoothstep(.021,.109,coarse.r+height*.26);
        float strip=exp(-pow(abs(abs(st.x)-1.7)*4.,2.));
        float light=pow(max(0.,cos((d-1.7)*1.04)*.45+.55),2.);
        color+=vec3(.195,.094,.022)*strip*light*edge*gloss*(1.-indoor);
        color+=vec3(.15,.069,.018)*indoor*edge*gloss*exp(-st.x*st.x*.84)*smoothstep(42.,54.,d);
        color+=ripple*edge*.088;
        color=mix(vec3(.10,.124,.15),color,.78+.22*mist);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
  const floor = new T.Group()
  const plane = (w: number, depth: number, z: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, depth), mat)
    mesh.rotation.x = -pi * 0.5
    mesh.position.z = z
    floor.add(mesh)
  }
  plane(5.92, 42, -17)
  plane(18.25, 19.25, -47.625)
  scene.add(floor)
  return {
    render(cam: T.PerspectiveCamera, t: number, door: number, w: number, h: number) {
      mat.uniforms.time!.value = t
      mat.uniforms.opening!.value = door
      const scale = Math.min(0.5, 590 / Math.max(w, h))
      rt.setSize(Math.max(96, Math.floor(w * scale)), Math.max(96, Math.floor(h * scale)))
      mirror.copy(cam)
      mirror.position.y *= -1
      mirror.rotation.set(-cam.rotation.x, cam.rotation.y, -cam.rotation.z, 'YXZ')
      floor.visible = false
      renderer.setRenderTarget(rt)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(null)
      floor.visible = true
    },
    destroy() {
      rt.dispose()
    },
  }
}
