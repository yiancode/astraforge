import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { doorFittings } from '../apps/web/src/world/ironwork.ts'
import { stoneFront } from '../apps/web/src/world/facade.ts'
import { createLife } from '../apps/web/src/world/life.ts'
import { Navigation, fieldOfView } from '../apps/web/src/world/input.ts'
const T = createRequire(new URL('../apps/web/package.json', import.meta.url))('three')

test('arcade rear walls are behind the piers, not obscured by the hall or floating in front', () => {
  const geometry = stoneFront()
  const uv = geometry.getAttribute('uv')
  const pos = geometry.getAttribute('position')
  const occ = geometry.getAttribute('occlusion')
  const mids = [258, 312, 367, 421, 1076, 1123, 1171, 1221, 1272]
  const bays = mids.map(() => ({ sill: Infinity, back: -Infinity }))
  for (let i = 0; i < pos.count; i++) {
    const px = uv.getX(i) * 1536
    const py = uv.getY(i) * 1024
    const z = -pos.getZ(i)
    const x = Math.abs(pos.getX(i))
    assert.ok(Number.isFinite(x + z + pos.getY(i)))
    assert.ok(occ.getX(i) > 0 && occ.getX(i) < 1.2)
    if (x < 6.28 && pos.getY(i) < 16.19) assert.ok(z < 37.97, 'backing wall projects through facade')
    const bay = bays[mids.findIndex((m) => Math.abs(m - px) < 0.03)]
    if (bay && Math.abs(py - 339) < 0.05) {
      bay.sill = Math.min(bay.sill, z)
      bay.back = Math.max(bay.back, z)
    }
  }
  for (const b of bays) assert.ok(Math.abs(b.back - b.sill - 1.62) < 0.0001)
  geometry.dispose()
})

test('real wing mesh stays framed in the bank, chest flexes, tail retains its length', () => {
  const before = globalThis.window
  globalThis.window = new EventTarget()
  try {
    const scene = new T.Scene()
    const update = createLife(scene)
    const mesh = scene.getObjectByName('Drake above the pass')
    const verts = mesh.geometry.getAttribute('position')
    const uv = mesh.geometry.getAttribute('hideCoord')
    let torso = 0
    while (torso < uv.count && uv.getZ(torso) !== 1) torso++
    assert.ok(torso < uv.count)
    const point = new T.Vector3(),
      a = new T.Vector3(),
      b = new T.Vector3()
    const m = new T.Matrix4()
    const runs = [
      360 / 800,
      390 / 844,
      430 / 900,
      0.6,
      0.82,
      1,
      1.18,
      1.36,
      1.58,
      1440 / 840,
      16 / 9,
    ].map((aspect) => ({
      nav: (() => {
        globalThis.window = new EventTarget()
        return new Navigation(new EventTarget())
      })(),
      camera: new T.PerspectiveCamera(58, aspect, 0.04, 185),
    }))
    const spans = []
    for (let frame = 1; frame <= 232; frame++) {
      const t = frame / 30
      if (t >= 2.8) {
        update(t, t * 2.15, 0, t + 2.42)
        mesh.updateMatrixWorld()
        const sample = (i, j, v) => v.fromBufferAttribute(verts, torso + i * 33 + j)
        spans.push(sample(15, 10, a).distanceTo(sample(15, 22, b)))
        for (let i = 22; i < 50; i++) {
          const length = sample(i, 0, a)
            .lerp(sample(i, 16, point), 0.5)
            .distanceTo(sample(i - 1, 0, b).lerp(sample(i - 1, 16, point), 0.5))
          assert.ok(length > 0.149 && length < 0.161, 'tail stretch ' + length)
        }
      }
      for (const { nav, camera } of runs) {
        camera.fov = nav.fov = fieldOfView(camera.aspect, t, 1)
        camera.updateProjectionMatrix()
        nav.update(1 / 30)
        if (t < 3 || t >= 6.8) continue
        camera.position.set(nav.x, 1.64, -nav.d)
        camera.rotation.set(nav.pitch, nav.yaw, 0, 'YXZ')
        camera.updateMatrixWorld()
        m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(
          mesh.matrixWorld,
        )
        for (let j = 0; j < verts.count; j++) {
          point.fromBufferAttribute(verts, j).applyMatrix4(m)
          if (!(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1))
            assert.fail(JSON.stringify({ t, aspect: camera.aspect, point }))
        }
      }
    }
    assert.ok(Math.max(...spans) - Math.min(...spans) > 0.08, 'pectoral flexion')
    for (const { nav } of runs) nav.destroy()
  } finally {
    globalThis.window = before
  }
})

test('both knockers stay on their own escutcheons as the doors open', () => {
  for (const side of [-1, 1]) {
    const hinge = new T.Group()
    hinge.position.set(side * 2.4, 0.005, -36)
    doorFittings({}, hinge, side)
    const geo = hinge.children[0].geometry
    const p = geo.getAttribute('position')
    const contact = new T.Vector3()
    for (let k = 0; k < 8; k++) {
      hinge.rotation.y = (-side * Math.PI * 0.492 * k) / 7
      hinge.updateMatrixWorld()
      for (const face of [0, 1]) {
        const pivot = new T.Vector3(side * (0.932 - 2.4), 2.116, face * 0.16).applyMatrix4(
          hinge.matrixWorld,
        )
        // Measure the radial clearance from the centre of the plate
        // around a complete turn of the torus.
        for (let i = 0; i <= 64; i++) {
          contact.fromBufferAttribute(p, i + (face * p.count) / 2).applyMatrix4(hinge.matrixWorld)
          const r = contact.distanceTo(pivot)
          assert.ok(r > 0.3 && r < 0.39, 'detached door ring')
        }
      }
    }
    geo.dispose()
    hinge.children[0].material.dispose()
  }
})
