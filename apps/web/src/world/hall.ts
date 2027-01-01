import * as T from 'three'
import { type Workshop, type Lights, rnd, sides, pi } from './atelier'
import { hallWalls } from './hallWalls'

function ceiling(b: Workshop) {
  // The atlas is mapped to a stone vault rather than to a flat sky.
  const g = new T.PlaneGeometry(18.3, 19.6, 42, 42)
  const p = g.attributes.position!
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getY(i)
    // Carry the last course over the recessed glass behind the rose.
    p.setXYZ(
      i,
      x,
      15.12 + 3.6 * (1 - Math.max((x * x) / 84, (z * z) / 97)),
      z - 47.48 + Math.min(0, z) * 0.044,
    )
  }
  const ceiling = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ map: b.maps.vault, color: 0xc9cadc, side: T.DoubleSide }),
  )
  b.scene.add(ceiling)
}

export function hall(b: Workshop, lights: Lights) {
  const room = b.scene
  const hearth = hallWalls(b)
  lights.add(0, 1.34, -56.45, 7.5, 0.49, 0xff8a2b)
  lights.add(0, 1.13, -56.31, 3, 0.6, 0xffae38)
  lights.add(0, 11.5, -56.3, 14, 0.21, 0x699bd9)
  ceiling(b)
  for (const s of sides) {
    lights.add(s * 5.01, 6.95, -56.3, 3.5, 0.48)
    // Three masonry bays, stepped bases, clustered pilasters, archivolts.
    for (let j = 0; j < 3; j++) {
      const z = -41.24 - j * 6.34
      for (const p of sides) {
        lights.add(s * 8.73, 8.6, z + p * 2.31, 3.51, 0.38)
      }
      lights.add(s * 8.35, 10.8, z, 7.3, 0.136, 0x9cbeff)
    }
    for (let j = 0; j < 4; j++) {
      const z = -38.27 - 6.15 * j,
        x = s * 7.89
      b.column(x, 4.52, z, 0.575, 0.637, 7.92, 32, 0xdcc7bc, b.fluted)
      for (const [y, t, f, h] of [
        [0.19, 0.89, 0.95, 0.38],
        [0.43, 0.775, 0.86, 0.16],
        [0.66, 0.63, 0.72, 0.42],
        [0.87, 0.71, 0.72, 0.12],
        [1, 0.64, 0.72, 0.13],
        [8.4, 0.72, 0.61, 0.18],
        [8.66, 0.78, 0.7, 0.37],
        [8.86, 0.85, 0.8, 0.135],
        [9.06, 0.92, 0.84, 0.27],
      ] as const) {
        b.column(x, y, z, t, f, h, 12, 0xffdfbd)
      }
      for (const y of [1.04, 8.37, 8.88]) {
        b.column(x, y, z, 0.67, 0.67, 0.048, 16, 0x855c32, b.iron)
      }
    }
  }
  for (const z of [-38.62, -44.43, -50.58, -56.72]) {
    b.arch(0, 9.14, z, 7.08, 6.42, 0.52, 0.79, 0xd1c5bd)
    b.arch(0, 9.14, z, 7.57, 6.92, 0.65, 0.44, 0xa8a09c)
    for (const s of sides) b.arch(0, 9.14, z + s * 0.365, 7.21, 6.52, 0.126, 0.189, 0xefd0a3)
  }
  // Cut brass meridian and survey lines set into the polished floor.
  for (const r of [2.92, 3.05, 3.66, 3.7]) {
    b.hoop(0, 0.006, -48.55, r, 0.013, 0x9c784b, pi / 2)
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * pi) / 24
    b.box(
      Math.sin(a) * 3.34,
      0.007,
      -48.55 + Math.cos(a) * 3.34,
      i % 4 ? 0.018 : 0.045,
      0.016,
      i % 4 ? 0.09 : 0.45,
      0xc4a874,
      b.iron,
      a,
    )
  }
  // Orrery over the fireplace end. The walkway stays clear below it.
  const planetarium = new T.Group()
  planetarium.position.set(0, 4.75, -53.85)
  const alloy = new T.MeshStandardMaterial({
    color: 0xe6b36e,
    emissive: 0x4d2107,
    roughness: 0.29,
    metalness: 0.42,
  })
  const glow = new T.MeshBasicMaterial({ color: 0xffdc89 })
  room.add(planetarium)
  for (let i = 0; i < 5; i++) {
    const r = 1.08 + i * 0.176
    const band = new T.Mesh(new T.TorusGeometry(r, i === 4 ? 0.034 : 0.017, 6, 100), alloy)
    band.rotation.set(0.23 + i * 0.55, i * 1.97, i * 3.3)
    planetarium.add(band)
    const satellite = new T.Mesh(new T.SphereGeometry(i === 4 ? 0.098 : 0.07, 12, 8), glow)
    satellite.position.x = r
    band.add(satellite)
  }
  const sun = new T.Mesh(new T.SphereGeometry(0.26, 32, 24), glow)
  planetarium.add(sun)
  const flare = lights.add(0, 4.75, -53.46, 3, 0.87, 0xffb451)
  const directions = new T.DirectionalLight(0xffdb95, 2.8)
  directions.position.set(3, 7, 1)
  room.add(directions)
  // Instance the candles and sparks, so adding a candle doesn't add a draw call.
  const n = 88
  const wax = new T.InstancedMesh(
    new T.CylinderGeometry(0.031, 0.037, 1, 7),
    new T.MeshBasicMaterial({ color: 0xecc595 }),
    n,
  )
  const flames = new T.InstancedMesh(
    new T.SphereGeometry(0.027, 6, 5),
    new T.MeshBasicMaterial({ color: 0xffedaa }),
    n,
  )
  const haze = new T.InstancedMesh(
    new T.PlaneGeometry(0.84, 0.94),
    new T.MeshBasicMaterial({
      color: 0xff8d26,
      transparent: true,
      map: flare.material.map,
      opacity: 0.51,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
    n,
  )
  for (const m of [wax, flames, haze]) {
    m.frustumCulled = false
    room.add(m)
  }
  const w = new T.Object3D()
  const candles = Array.from({ length: n }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (0.9 + 5.88 * rnd(i)),
    y: 4.55 + 7.3 * rnd(i + 103),
    z: -40.45 - 14.36 * rnd(i + 22),
    h: 0.17 + 0.29 * rnd(i + 29),
  }))
  return (t: number, cam: T.PerspectiveCamera) => {
    hearth(t)
    planetarium.rotation.y = t * 0.177
    planetarium.rotation.z = 0.31 * Math.sin(t * 0.32)
    for (let i = 0; i < 5; i++) planetarium.children[i]!.rotation.z = t * (i % 2 ? 0.24 : -0.18) + i * 2.7
    const level = 0.12 * Math.sin(t * 0.79)
    planetarium.position.y = flare.position.y = 4.75 + level
    for (let i = 0; i < n; i++) {
      const c = candles[i]!
      w.position.set(c.x, c.y + Math.sin(i * 4.13 + 0.77 * t) * 0.135, c.z)
      w.rotation.set(0, 0, 0.052 * Math.cos(t + c.x))
      w.scale.set(1, c.h, 1)
      w.updateMatrix()
      wax.setMatrixAt(i, w.matrix)
      w.position.y += 0.07 + c.h * 0.5
      w.scale.set(1, 2.25 + 0.37 * Math.sin(8 * t + i), 1)
      w.updateMatrix()
      flames.setMatrixAt(i, w.matrix)
      w.quaternion.copy(cam.quaternion)
      w.scale.setScalar(0.91 + 0.16 * Math.sin(5 * t + i))
      w.updateMatrix()
      haze.setMatrixAt(i, w.matrix)
    }
    for (const m of [wax, flames, haze]) m.instanceMatrix.needsUpdate = true
  }
}
