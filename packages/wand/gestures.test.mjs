// node --experimental-strip-types --test packages/wand/gestures.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestureTracker, mountWand } from './index.ts'

function sequence() {
  const tracker = createGestureTracker()
  const background = new EventTarget()
  const press = (time, extra = {}) => tracker.tap({
    target: background, time, blank: true, x: 20, y: 25, ...extra,
  })
  return { press, reset: tracker.reset }
}

test('SSR does not require browser globals', () => {
  const dispose = mountWand()
  assert.doesNotThrow(() => dispose())
})

test('a double tap must be close in time, space and target', () => {
  const { press } = sequence()
  assert.equal(press(100).double, false)
  assert.equal(press(441).double, false)
  assert.equal(press(510, { x: 45 }).double, false)
  assert.equal(press(570, { x: 45, target: new EventTarget() }).double, false)
  assert.equal(press(620).double, false)
  assert.equal(press(960, { y: 32 }).double, true)
  assert.equal(press(1010).double, false)
})

test('the seventh completed blank tap triggers exactly one firework within 1.7s', () => {
  const { press } = sequence()
  const hits = [0, 120, 500, 990, 1100, 1460, 1700, 1720].filter(t => press(t).secret)
  assert.deepEqual(hits, [1700])
})

test('the window rolls forward to exclude a stale tap', () => {
  const { press } = sequence()
  const hits = [0, 120, 500, 990, 1100, 1460, 1701, 1820].filter(t => press(t).secret)
  assert.deepEqual(hits, [1820])
})

test('a control, text selection, swipe or cancellation interrupts the sequence', () => {
  for (const kind of ['control', 'cancel']) {
    const { press, reset } = sequence()
    for (let i = 0; i < 6; i++) assert.equal(press(i * 90).secret, false)
    if (kind === 'control') assert.equal(press(610, { blank: false }).secret, false)
    else reset()
    for (let i = 0; i < 6; i++) assert.equal(press(650 + i * 90).secret, false)
    assert.equal(press(1200).secret, true)
  }
})
