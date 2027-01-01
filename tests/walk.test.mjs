import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Navigation, fieldOfView } from '../apps/web/src/world/input.ts'

function walk(callback) {
  const old = globalThis.window
  globalThis.window = new EventTarget()
  const nav = new Navigation(new EventTarget())
  function advance(seconds, rate = 60) {
    for (let i = 0; i < seconds * rate; i++) {
      nav.update(1 / rate)
      assert.ok(nav.d >= -1.2 && nav.d <= 52)
      if (nav.d > 34.55 && nav.d < 38.85) assert.ok(Math.abs(nav.x) <= 1.94)
      if (nav.d > 35.55) assert.ok(nav.door >= 0.99)
    }
  }
  try {
    callback(nav, advance)
  } finally {
    nav.destroy()
    if (old) globalThis.window = old
    else delete globalThis.window
  }
}
for (const rate of [12, 30, 60, 120]) {
  test('walk through both leaves at ' + rate + ' fps', () =>
    walk((nav, advance) => {
      advance(25, rate)
      assert.equal(nav.auto, false)
      assert.ok(Math.abs(nav.d - 42) < 0.09)
      assert.equal(nav.door, 1)
      nav.aim(0, -1)
      advance(24, rate)
      assert.equal(nav.d, -1.2)
      assert.equal(nav.door, 0)
    }),
  )
}
test('manual steering cannot clip through the parapet or closed wall', () =>
  walk((nav, advance) => {
    nav.yaw = 0
    nav.aim(1, 1)
    advance(34)
    assert.equal(nav.x, 2.46)
    assert.equal(nav.d, 34.55)
    nav.tour()
    advance(8)
    assert.ok(nav.d > 41)
  }))
test('stop, resume, turn back and re-enter from a side aisle', () =>
  walk((nav, advance) => {
    advance(3)
    nav.stop()
    const d = nav.d
    advance(2)
    assert.equal(nav.d, d)
    nav.skip()
    nav.aim(1, 0)
    advance(5)
    assert.equal(nav.x, 6.3)
    nav.yaw = Math.PI
    nav.tour()
    advance(7)
    assert.ok(nav.d > 41.9 && Math.abs(nav.x) < 0.1 && Math.abs(nav.yaw) < 0.01)
  }))

test('follow the pass, lower the gaze to the keeper and clear the threshold', () => {
  for (const fov of [56, 76])
    walk((nav, advance) => {
      nav.fov = fov
      advance(5)
      assert.ok(nav.pitch > 0.78 && nav.pitch < 1)
      assert.ok(Math.abs(nav.yaw) < 0.18)
      advance(1.5)
      assert.ok(nav.yaw > 0.5 && nav.pitch > 0.78)
      advance(7.5)
      assert.ok(nav.d > 28 && nav.d < 29.5)
      assert.ok(nav.yaw > 0.64 && nav.pitch < -0.14)
      advance(4.5)
      assert.ok(Math.abs(nav.yaw) < 0.04 && nav.pitch > 0.14)
    })
})
test('pausing before the flyby does not replay the tracking movement later', () =>
  walk((nav, advance) => {
    advance(1)
    nav.stop()
    advance(10)
    nav.tour()
    advance(4)
    assert.ok(nav.pitch < 0.15 && Math.abs(nav.yaw) < 0.1)
  }))

test('the narrow lens clears the wing and returns to the same focal length', () => {
  for (const aspect of [360 / 800, 390 / 844, 430 / 900, 768 / 1024, 1440 / 840]) {
    const base = fieldOfView(aspect, 0)
    assert.equal(fieldOfView(aspect, 12), base)
    let last = base
    for (let i = 0; i <= 720; i++) {
      const t = i / 60
      const fov = fieldOfView(aspect, t)
      assert.ok(fov >= base && fov <= 92)
      assert.ok(Math.abs(fov - last) < 0.12)
      if (t >= 5.36 && t <= 6.7) assert.ok(aspect * Math.tan((fov * Math.PI) / 360) >= 0.438)
      if (aspect > 1) assert.equal(fov, base)
      last = fov
    }
  }
})
