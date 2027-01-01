import type * as THREE from 'three'

// hideCoord is attached to the undeformed skin: along its length, around
// the section, then tissue (horn/spar, hide, wing membrane, or flexor).
const varyings = `
  varying vec3 drakeP;
  varying vec3 drakeN;
  varying vec3 drakeHide;
  varying vec3 drakeLocal;
`

const functions = `
  float drakeHash(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031, .0994, .0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }

  float drakeNoise(vec2 p) {
    vec2 f = fract(p);
    vec2 i = floor(p);
    f = f*f*(3. - 2.*f);
    return mix(
      mix(drakeHash(i), drakeHash(i + vec2(1., 0.)), f.x),
      mix(drakeHash(i + vec2(0., 1.)), drakeHash(i + 1.), f.x),
      f.y);
  }

  vec3 drakeUnit(vec3 x) {
    return x * inversesqrt(max(dot(x, x), 1.e-16));
  }

  // Attenuate detail before it becomes a subpixel shimmer, in the
  // half-resolution reflection as well as the primary camera.
  float drakeBand(float pixel) {
    return 1. - smoothstep(.28, .77, pixel);
  }

  float drakeLine(float phase, float radius, float pixel) {
    float d = abs(fract(phase + .5) - .5);
    float aa = max(.005, pixel * .57);
    return (1. - smoothstep(radius - aa, radius + aa, d)) * drakeBand(pixel);
  }
`

const light = `
  vec3 viewDr = drakeUnit(cameraPosition - drakeP);
  vec3 normalDr = drakeUnit(drakeN);
  if (dot(viewDr, normalDr) < 0.) normalDr = -normalDr;

  // Recover the tangent frame after the dragon bends, including the
  // mirrored wing. Guard the collapsed triangles right at the wrist.
  vec2 uvDr = drakeHide.xy;
  vec2 sxDr = dFdx(uvDr), syDr = dFdy(uvDr);
  vec2 pxDr = fwidth(uvDr);
  vec3 dxDr = dFdx(drakeP), dyDr = dFdy(drakeP);
  float handDr = sign(sxDr.x * syDr.y - syDr.x * sxDr.y);
  vec3 tangentDr = handDr * drakeUnit(dxDr * syDr.y - dyDr * sxDr.y);
  vec3 acrossDr = handDr * drakeUnit(dyDr * sxDr.x - dxDr * syDr.x);
  vec3 sunDr = normalize(vec3(-.38, .865, -.46));
  float skyDr = dot(normalDr, sunDr);
  float edgeDr = 1. - clamp(dot(normalDr, viewDr), 0., 1.);
  float rimDr = edgeDr * edgeDr * edgeDr;
  vec3 baseDr = vColor.rgb;
  vec3 transmittedDr = vec3(0.);
  vec2 tiltDr = vec2(0.);
  float wetDr = .57;

  if (drakeHide.z > 2.5) {
    // Elongated, staggered scales ride on the flexing skin. A softer sheen
    // covers the taut part of each muscle and dies away at the joints.
    vec2 fibresDr = uvDr * vec2(11., 17.);
    float tensionDr = sin(6.283185 * (uvDr.y + .21 * uvDr.x));
    fibresDr.y += 1.07 * tensionDr;
    float ridgeDr = drakeNoise(fibresDr * vec2(.32, .51));
    float gritDr = drakeNoise(fibresDr + ridgeDr);
    float scalesDr = drakeLine(fibresDr.x + .47*ridgeDr - .28*gritDr, .096, pxDr.x*11.);
    float strandDr = drakeLine(fibresDr.y + .36*gritDr, .089, pxDr.y*18.);
    baseDr *= (.85 + .42*ridgeDr + .27*gritDr) * (1. - .41*scalesDr - .33*strandDr);
    tiltDr = vec2(.14*(gritDr-.5)-.11*scalesDr, .21*(ridgeDr-.5)-.12*strandDr);
    wetDr = (.61 + .31*ridgeDr) * (1. - .42*scalesDr);
  } else if (drakeHide.z > 1.5) {
    // A tendon fans out from either spar. Fine tributaries change
    // direction with the local pull, and waxy folds cross the thin edge.
    // Keep the web opaque: the opposite wing cannot bleed through it.
    float span = min(uvDr.y, 1. - uvDr.y);
    float pull = smoothstep(.06, .89, uvDr.x);
    float midDr = drakeNoise(uvDr * vec2(14., 5.));
    float grainDr = drakeNoise(uvDr * vec2(59., 32.) + 2. * midDr);
    float fibreDr = drakeNoise(uvDr * vec2(21., 56.) + 3. * midDr);
    float sweepDr = span * (1.67 + .73 * pull) - uvDr.x * 1.62;
    float channelDr = sweepDr + .55 * span * span + .12 * midDr + .032 * grainDr;
    float wDr = 2.1 * pxDr.x + 3.1 * pxDr.y;
    float veinDr = drakeLine(channelDr, .023, wDr);
    float forkDr = drakeLine(3.1 * channelDr + uvDr.x * 2.2 + .25 * fibreDr, .033, wDr*3.1);
    float capillaryDr = drakeLine(uvDr.y*4.7 + 3.2*pull + .54*midDr + grainDr*.11,.038,4.7*pxDr.y+3.4*pxDr.x);
    float veinsDr = (veinDr*.64 + forkDr*.45) * (1. - smoothstep(.17,.53,span))+.21*capillaryDr;
    float translucentDr = smoothstep(.015, .34, span) * (.27 + .73 * pull);
    float webDr = (.49 + .61 * midDr + .34 * grainDr + .19 * fibreDr);
    float trimDr = smoothstep(.967, .999, uvDr.x);
    webDr *= (1. - veinsDr) * (1. - .4 * trimDr);
    baseDr *= vec3(.76,.66,.62) * webDr;
    float lampDr = .23 + .77 * max(-skyDr, 0.);
    transmittedDr = (vColor.rgb * vec3(.58,.43,.32) + vec3(.084,.038,.019))
      * translucentDr * lampDr * webDr * (.6+.4*webDr);
    tiltDr = vec2(grainDr - .5, fibreDr - .5) *
      vec2(.13,.24) * drakeBand(max(27.*pxDr.x,34.*pxDr.y));
    wetDr = .21 + .19*grainDr;
  } else if (drakeHide.z > .5) {
    // Two offset lattices give overlapping hexagonal scutes. A tilted
    // plane on each scute catches the skylight just ahead of the seam.
    vec2 qDr = uvDr * vec2(68., 21.);
    float mottledDr = drakeNoise(qDr * vec2(.47,.5));
    qDr += .25 * (mottledDr - .5);
    vec2 pitchDr = vec2(1.73205,1.);
    vec2 aDr = (fract(qDr/pitchDr + .5)-.5)*pitchDr;
    vec2 bDr = (fract(qDr/pitchDr)-.5)*pitchDr;
    vec2 cellDr = dot(aDr,aDr) < dot(bDr,bDr) ? aDr : bDr;
    vec2 idDr = floor(2.*(qDr-cellDr)/pitchDr + .5);
    float dyeDr = drakeHash(vec2(idDr.x,mod(idDr.y,42.)));
    float widthDr = max(pxDr.x*68., pxDr.y*21.);
    float detailDr = drakeBand(widthDr);
    float distDr = max(2.*abs(cellDr.y), dot(abs(cellDr),vec2(1.73205,1.)));
    float bevelDr = smoothstep(.46,.77,distDr) * (1.-smoothstep(.77,1.,distDr));
    float jointDr = smoothstep(.68,.96,distDr);
    float hideDr = 1.14 + .42*(dyeDr-.5) + .56*bevelDr - .94*jointDr;
    vec2 facetDr = vec2(.53*cellDr.x-.12,.71*cellDr.y) * (1.+.38*bevelDr);
    // Broad chevron-shaped shields along the throat and belly.
    float bellyDr = abs(uvDr.y-.5);
    float shieldDr = (1.-smoothstep(.079,.16,bellyDr)) *
      smoothstep(.096,.17,uvDr.x) * (1.-smoothstep(.45,.69,uvDr.x));
    float bandDr = uvDr.x*49. + 3.7*bellyDr + .09*mottledDr;
    float footprintDr = 49.*pxDr.x + 3.7*pxDr.y;
    float plateDr = 1. + .43*drakeLine(bandDr-.18,.10,footprintDr)
      - .71*drakeLine(bandDr,.068,footprintDr);
    baseDr *= mix(vec3(mix(.94,hideDr,detailDr)), vec3(1.9,1.54,1.22)*plateDr, shieldDr);
    baseDr *= .92 + .72*mottledDr;
    tiltDr = mix(facetDr*detailDr, vec2(.27,.06)*sin(6.283185*bandDr) *
      drakeBand(footprintDr), shieldDr);
    wetDr = mix(.72, (1.-.87*jointDr)*(.74+.62*dyeDr), detailDr);
  } else {
    float striaeDr = drakeNoise(uvDr*vec2(4.,14.));
    float ringsDr = drakeLine(8.*uvDr.x + .31*striaeDr, .068, pxDr.x*8.);
    baseDr *= (.80 + .42*striaeDr - .37*ringsDr);
    tiltDr = vec2(-.13*ringsDr, .21*(striaeDr-.5)) * drakeBand(pxDr.y*12.);
  }

  vec3 facetNDr = drakeUnit(normalDr + tangentDr * tiltDr.x + acrossDr * tiltDr.y);
  float litDr = max(0., dot(facetNDr, sunDr));
  float glintDr = clamp(dot(facetNDr,drakeUnit(viewDr+sunDr)),0.,1.);
  float ambientDr = .46 + .18*facetNDr.y;
  vec3 coatDr = baseDr * (ambientDr + .91*litDr) + transmittedDr;
  coatDr += vec3(.97,.925,.83) * wetDr *
    (.054*pow(glintDr,9.) + .36*pow(glintDr,52.));
  coatDr += vec3(.115,.128,.144) * rimDr *
    (.21 + .79*smoothstep(-.32,.84,skyDr)) * (.58+.52*wetDr);
  // Soft blue fill from the open lake skims the chest plates. Warm
  // upward bounce from the door is weaker on the recessed scale seams.
  vec3 lakeDr=normalize(vec3(-.78,-.38,.48));
  float lakeDotDr = max(0.,dot(facetNDr,lakeDr));
  float reflectedDr = max(0.,dot(facetNDr,drakeUnit(lakeDr+viewDr)));
  if(drakeHide.z < 1.5 || drakeHide.z > 2.5){
    coatDr += vec3(.031,.049,.067)*wetDr*(.57*lakeDotDr+.67*pow(reflectedDr,17.));
    coatDr += vec3(.053,.039,.024)*pow(max(0.,dot(facetNDr,normalize(vec3(.14,-.94,-.44)))),5.) * wetDr;
  }
  // Soft contact beneath the moving shoulder and haunch. Local coordinates
  // let the occlusion follow the bank in the lake reflection as well.
  vec3 localDr = vec3(drakeLocal.x, drakeLocal.y, abs(drakeLocal.z));
  vec3 underDr = (localDr - vec3(-.41, -.09, .48)) * vec3(1.71, 3.1, 2.34);
  vec3 hipDr = (localDr - vec3(.60, -.27, .26)) * vec3(2.7, 4., 3.5);
  float occlusionDr = 1. - smoothstep(.09, 1., min(dot(underDr,underDr), dot(hipDr,hipDr)));
  coatDr *= 1. - .47 * occlusionDr;
  coatDr+=vec3(.008,.004,.0015)*max(0.,-facetNDr.y);
  // Only the far ends of the flight disappear into the cloud bank.
  float farDr = smoothstep(17.,35.,distance(drakeP,cameraPosition));
  float mistDr = drakeNoise(vec2(drakeP.x*.20 + drakeP.z*.057, drakeP.y*.53));
  diffuseColor.rgb = mix(coatDr,vec3(.31,.365,.418),farDr*(.09+.56*mistDr));
`

export function dragonLight(material: THREE.MeshBasicMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 hideCoord;\n' +
      varyings +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          drakeP = (modelMatrix * vec4(position,1.)).xyz;
          drakeN = mat3(modelMatrix) * normal;
          drakeHide = hideCoord;
          drakeLocal = position;
        `,
      )
    shader.fragmentShader =
      varyings + functions + shader.fragmentShader.replace('#include <color_fragment>', light)
  }
}
