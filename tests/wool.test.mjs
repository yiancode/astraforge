import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { wool } from '../apps/web/src/world/wool.ts'
import { travellers } from '../apps/web/src/world/walkers.ts'

const { Vector3, Scene } = createRequire(new URL('../apps/web/package.json', import.meta.url))('three')
const leg = (x) => ({
  ankle: new Vector3(x, 0.082, 0),
  shaft: new Vector3(x, 0.218, 0),
  knee: new Vector3(x, 0.52, 0),
  hip: new Vector3(x, 0.88, 0),
})
const rows = Array.from({ length: 13 }, (_, i) => i)
const cut = (i, a) => new Vector3(0.31 * Math.sin(a), 0.28 + i * 0.095, 0.24 * Math.cos(a))
const idle = () => {}
function stride(fps) {
  const legs = [leg(-0.095), leg(0.095)]
  const cloth = wool(60, 13, rows, cut, true, legs)
  const samples = []
  const p = new Vector3(),
    previous = new Vector3()
  for (let f = 0; f <= fps * 3; f++) {
    const t = f / fps
    legs[1].knee.z = -0.16 * (1 - Math.cos(t * Math.PI * 2))
    const fit = (p) => {
      p.x += 0.036 * Math.sin(t * 6)
      p.y += 0.025 * Math.cos(t * 12)
    }
    cloth.update(t, 0, Math.sin(t * 2), 1, fit)
    for (let i = 0; i < 13; i++)
      for (let j = 0; j < 60; j++) {
        cloth.sample(p, i, 0, j)
        assert.ok(p.y > 0.125, 'hem stays off the ground')
        assert.ok(p.distanceTo(legs[1].knee) > 0.078, 'moving knee stays inside the coat')
        if (i === 12) {
          const pin = cut(i, (j * Math.PI) / 30)
          fit(pin)
          assert.ok(pin.distanceTo(p) < 1e-7, 'pinned shoulder')
        }
        if (i) {
          cloth.sample(previous, i - 1, 0, j)
          assert.ok(previous.distanceTo(p) < 0.095 * 1.2, 'bounded warp stretch')
        }
        if (f % (fps / 6) === 0) samples.push(p.clone())
      }
  }
  return samples
}

test('crosswind and knee contact agree to within 1 cm at 12, 30, 60 and 120 fps', () => {
  const ref = stride(60)
  for (const fps of [12, 30, 120]) {
    const poses = stride(fps)
    assert.equal(poses.length, ref.length)
    for (let i = 0; i < ref.length; i++) assert.ok(ref[i].distanceTo(poses[i]) < 0.01)
  }
})

test('the weighted hem trails a shoulder movement, holds still on pause and resets after a seek', () => {
  const cloth = wool(60, 13, rows, cut, false, [leg(-0.095), leg(0.095)])
  const p = new Vector3()
  cloth.update(0, 0, 0, 0, idle)
  const offset = (q) => {
    q.x += 0.08
  }
  for (let i = 1; i <= 3; i++) cloth.update(i / 60, 0, 0, 0, offset)
  cloth.sample(p, 0, 0, 0)
  assert.ok(Math.abs(p.x) < 0.03)
  const frozen = p.clone()
  cloth.update(3 / 60, 1, 1, 1, idle)
  cloth.sample(p, 0, 0, 0)
  assert.deepEqual(p, frozen)
  cloth.update(9, 0, 0, 0, idle)
  cloth.sample(p, 0, 0, 0)
  assert.ok(p.distanceTo(cut(0, 0)) < 1e-7)
})

test('both costumes stay finite through the turn and stop, including low frame rates', () => {
  const scene = new Scene()
  const pose = travellers(scene)
  const actors = ['Lamp keeper', 'Travelling scholar'].map((name) => scene.getObjectByName(name))
  for (let i = 0; i <= 84; i++) {
    const t = 12 + i / 10
    pose(t, 2 * t, 0)
    for (const actor of actors) {
      const { position, thread, normal } = actor.geometry.attributes
      for (let j = 0; j < position.count; j++) {
        if (thread.getZ(j) <= 0.5) continue
        assert.ok(position.getY(j) > 0.085 && position.getY(j) < 1.89)
        assert.ok(Math.abs(position.getX(j)) < 0.75 && Math.abs(position.getZ(j)) < 0.84)
        assert.ok(Number.isFinite(normal.getX(j) + normal.getY(j) + normal.getZ(j)))
      }
    }
  }
})

test('the top of a lifted boot displaces the hem independently of the knee', () => {
  const legs = [leg(-0.095), leg(0.095)]
  const cloth = wool(60, 13, rows, cut, true, legs)
  const p = new Vector3()
  for (let i = 0; i <= 24; i++) {
    const lift = Math.min(1, i / 18)
    legs[1].shaft.set(0.095, 0.22 + 0.08 * lift, 0.29 * lift)
    cloth.update(i / 60, 0, 0, 1, idle)
    cloth.sample(p, 0, 0, 3)
    assert.ok(p.z - legs[1].shaft.z > 0.095)
  }
})
