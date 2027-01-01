// Real Chrome, real time. All inputs are issued through Chromium's mouse/keyboard/touch devices.
// No synthetic clock, screenshots used only as artifacts, no screenshots substituted for video.
import { chromium } from 'playwright'
import { preview } from './serve.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const server = await preview()
server.unref()
const origin = 'http://127.0.0.1:' + server.address().port
const out = resolve('.local/nightfall-qa')
await mkdir(out, { recursive: true })
const engine = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-networking',
    '--disable-sync',
    '--disable-extensions',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  ],
})
const summary = { chrome: engine.version(), cases: [] }
const save = () => writeFile(out + '/report.json', JSON.stringify(summary, null, 2))
async function visit(device) {
  const mobile = device === 'Mobile'
  const viewport = mobile ? { width: 430, height: 900 } : { width: 1440, height: 840 }
  const record = { device, viewport, errors: [], phases: [], steps: [], pass: false }
  summary.cases.push(record)
  const context = await engine.newContext({
    viewport,
    hasTouch: mobile,
    isMobile: mobile,
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    recordVideo: { dir: out, size: viewport },
    serviceWorkers: 'block',
  })
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    record.errors.push('Unexpected external request')
    return route.abort()
  })
  await context.routeWebSocket('**/*', (socket) => socket.close())
  // Export only this scene's generated Web Audio mix from the isolated test.
  // A second output on each master gain feeds an in-memory encoder. Nothing
  // is captured from a microphone, other tabs or the computer's audio input.
  await context.addInitScript(() => {
    const taps = []
    const connect = AudioNode.prototype.connect
    window.finishBeds = async () => {
      return Promise.all(
        taps.map(async ({ encoder, parts, when, done }) => {
          if (encoder.state !== 'inactive') encoder.stop()
          await done
          const src = new Uint8Array(await new Blob(parts).arrayBuffer())
          let binary = ''
          for (let i = 0; i < src.length; i += 8192)
            binary += String.fromCharCode(...src.subarray(i, i + 8192))
          return { when, stream: btoa(binary) }
        }),
      )
    }
    AudioNode.prototype.connect = function (out, ...ports) {
      const result = connect.call(this, out, ...ports)
      if (out === this.context.destination && this instanceof GainNode && window.MediaRecorder) {
        const dst = this.context.createMediaStreamDestination()
        connect.call(this, dst)
        const encoder = new MediaRecorder(dst.stream, {
          mimeType: 'audio/webm;codecs=opus',
          audioBitsPerSecond: 144000,
        })
        const parts = []
        const done = new Promise((resolve) => {
          encoder.onstop = resolve
        })
        encoder.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data)
        }
        const when = Date.now()
        encoder.start(1000)
        taps.push({ encoder, parts, when, done })
      }
      return result
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const video = page.video()
  const tag = out + '/' + device
  const started = Date.now()
  const seconds = () => +((Date.now() - started) / 1000).toFixed(2)
  const step = (label) => {
    record.steps.push([label, seconds()])
    console.log(device, label, seconds())
  }
  const click = async (selector) =>
    mobile ? page.locator(selector).tap() : page.locator(selector).click()
  const shot = async (label) => page.screenshot({ path: tag + '-' + label + '.jpg', quality: 95 })
  const until = (ms) => page.waitForTimeout(ms)
  page.on('pageerror', (err) => record.errors.push(String(err.message).slice(0, 350)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') record.errors.push(msg.text().slice(0, 600))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) record.errors.push(new URL(r.url()).pathname + ' ' + r.status())
  })
  try {
    await page.goto(origin)
    await page.locator('#explore').waitFor()
    await page.locator('[data-wand-layer]').waitFor({ state: 'attached' })
    await page.evaluate(async () => {
      await document.fonts.ready
      await document.querySelector('img.backdrop').decode()
    })
    step('homepage')
    assert.equal(await page.locator('#journey[open]').count(), 0)
    assert.equal(
      await page.evaluate(
        () =>
          performance
            .getEntriesByType('resource')
            .filter((e) => e.name.includes('/crossing/') || e.name.includes('/world.')).length,
      ),
      0,
    )
    await until(580)
    await click('.scene-bar [data-pref=sound]')
    await until(840)
    await click('#explore')
    step('explore')
    await page.locator('#journey[data-running], #journey[data-failed]').waitFor()
    assert.equal(await page.locator('#journey[data-failed]').count(), 0, 'WebGL not available')
    step('start')
    await page.evaluate(() => {
      const trip = document.querySelector('#journey')
      const history = (window.tripTiming = { intervals: [], stages: [trip.dataset.place] })
      let previous = performance.now()
      function measure(now) {
        if (!trip.open) return
        if (trip.dataset.place !== history.stages.at(-1)) history.stages.push(trip.dataset.place)
        history.intervals.push(now - previous)
        previous = now
        requestAnimationFrame(measure)
      }
      requestAnimationFrame(measure)
    })
    const stage = async (name) =>
      page.locator('#journey[data-place="' + name + '"][data-running]').waitFor({ timeout: 75000 })
    await stage('bridge')
    assert.equal(await page.locator('#journey[data-approach]').count(), 1)
    const take = seconds()
    const at = async (sec, label) => {
      await until(Math.max(0, 1000 * (take + sec - seconds())))
      await shot(label)
    }
    await at(0.16, 'match')
    await at(0.87, 'arch')
    await at(1.4, 'sconce')
    await at(1.84, 'opening')
    await page.locator('#journey[data-clear]:not([data-approach])').waitFor()
    step('pier cleared')
    await at(3.54, 'bridge')
    await at(6.49, 'descent')
    await at(7.45, 'dragon')
    await at(7.94, 'glide')
    await at(8.24, 'bank')
    await at(8.71, 'ascent')
    await at(12.93, 'walk')
    await at(14.7, 'stride')
    await at(15.47, 'cloak')
    await stage('gate')
    step('gateway')
    await shot('gate')
    await at(16.79, 'lantern')
    await at(17.37, 'pass')
    await until(1250)
    await shot('threshold')
    await stage('hall')
    step('hall')
    await until(2250)
    await shot('hall')
    const stats = await page.evaluate(() => {
      const { intervals, stages } = window.tripTiming
      const sorted = intervals.slice(2).sort((a, b) => a - b)
      const canvas = document.querySelector('#journey canvas')
      return {
        stages,
        frameCount: sorted.length,
        medianMs: +sorted[Math.floor(sorted.length * 0.5)].toFixed(1),
        p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
        resolution: [canvas.width, canvas.height],
      }
    })
    Object.assign(record, stats)
    console.log('Timing', device, JSON.stringify(stats))
    assert.deepEqual(stats.stages, ['bridge', 'gate', 'hall'])
    await page.locator('#journey[data-manual]').waitFor()
    await until(1920)
    const touch = mobile ? await context.newCDPSession(page) : null
    const drag = async (x, y, x2, y2, n) => {
      if (mobile)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      else {
        await page.mouse.move(x, y)
        await page.mouse.down()
      }
      for (let i = 1; i <= n; i++) {
        const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / n)
        const a = x + (x2 - x) * u,
          b = y + (y2 - y) * u
        if (mobile)
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: a, y: b }],
          })
        else await page.mouse.move(a, b)
        await until(22)
      }
      if (mobile) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else await page.mouse.up()
    }
    step('free-look')
    const turn = mobile ? viewport.width * 0.72 : 850
    const x0 = (viewport.width - turn) * 0.5
    await drag(x0, viewport.height * 0.43, x0 + turn, viewport.height * 0.43 + 43, 75)
    await until(750)
    await shot('reverse')
    step('return')
    if (mobile) {
      const r = await page.locator('#stick').boundingBox()
      const x = r.x + r.width * 0.5,
        y = r.y + r.height * 0.5
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - 34 }],
      })
      await stage('gate')
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await page.keyboard.down('w')
      await stage('gate')
      await page.keyboard.up('w')
    }
    step('manual walk')
    await until(1080)
    await shot('looking-back')
    record.previewEnd = seconds()
    const beds = await page.evaluate(() => window.finishBeds())
    record.audio = []
    for (const [i, b] of beds.entries()) {
      if (!b.stream) continue
      const file = device + '-' + i + '.weba'
      await writeFile(resolve(out, file), Buffer.from(b.stream, 'base64'))
      record.audio.push({ file, offset: (b.when - started) / 1000 })
    }
    console.log('Sound', device, record.audio)
    assert.ok(record.audio.length >= 1)
    await click('#journey [data-pref=sound]')
    await click('#shortcut')
    await stage('hall')
    await click('[data-open=map]')
    await page.locator('#map[open]').waitFor()
    await click('#map [data-close]')
    await page.locator('#map').waitFor({ state: 'hidden' })
    await click('#leave')
    await page.locator('#journey').waitFor({ state: 'hidden' })
    await page.locator('html:not([data-crossing])').waitFor({ state: 'attached' })
    assert.equal(await page.locator('#journey canvas').count(), 0)
    step('map exit')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await click('#explore')
    await stage('bridge')
    await page.locator('#journey[data-manual]').waitFor()
    assert.equal(await page.locator('#journey[data-approach]').count(), 0)
    await click('#walk-toggle')
    await page.locator('#journey:not([data-manual])').waitFor()
    await click('#walk-toggle')
    await page.locator('#journey[data-manual]').waitFor()
    await click('#shortcut')
    await stage('hall')
    await page.keyboard.press('Escape')
    await page.locator('#journey').waitFor({ state: 'hidden' })
    await page.locator('html:not([data-crossing])').waitFor({ state: 'attached' })
    step('re-entry reduced stop skip escape')
    assert.deepEqual(record.errors, [])
    record.pass = true
  } catch (err) {
    record.errors.push(String(err).slice(0, 850))
    console.error('FAILED', device, record.errors)
    await shot('error').catch(() => {})
  } finally {
    await context.close()
    await video.saveAs(tag + '.webm')
    await video.delete()
    await save()
  }
}
try {
  for (const name of ['Desktop', 'Mobile']) await visit(name)
  if (!summary.cases.every((c) => c.pass)) process.exitCode = 1
} finally {
  await engine.close()
  server.close()
}
