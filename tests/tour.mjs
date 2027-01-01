// Capture the real, uninterrupted Chrome timeline. The mobile camera stays untouched.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { preview } from './serve.mjs'

const dir = fileURLToPath(new URL('../.local/gate-capture/', import.meta.url))
await mkdir(dir, { recursive: true })
const server = await preview()
server.unref()
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-networking',
    '--disable-sync',
    '--disable-extensions',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  ],
})

async function capture(device, viewport, duration) {
  const mobile = device === 'Mobile'
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    recordVideo: { dir, size: viewport },
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  })
  const errors = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin && !url.username && !url.password) return route.continue()
    errors.push('Non-local request blocked')
    return route.abort()
  })
  await context.routeWebSocket('**/*', (socket) => socket.close())
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.status() + ' ' + new URL(res.url()).pathname)
  })
  const video = page.video()
  const start = performance.now()
  await page.goto(origin, { waitUntil: 'load' })
  await page.locator('[data-wand-layer]').waitFor({ state: 'attached' })
  await page.locator('#dragon').waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('img.backdrop').decode()
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  const ready = performance.now()
  const until = (ms) => page.waitForTimeout(Math.max(0, ms - (performance.now() - ready)))
  console.log(device, 'ready after navigation in', Math.round(ready - start), 'ms')

  if (!mobile) {
    await until(12000)
    // One small, smooth hand gesture in the sky, then allow the scene to breathe.
    const wake = page.locator('#wake')
    const r = await wake.boundingBox()
    assert.ok(r, 'Missing wake control')
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2
    await page.evaluate(() => {
      window.__wakeEvents = 0
      addEventListener('astra:dragon', () => window.__wakeEvents++)
    })
    const arc = async (x1, y1, x2, y2, lift, steps) => {
      for (let i = 0; i <= steps; i++) {
        const k = (1 - Math.cos((Math.PI * i) / steps)) * 0.5
        await page.mouse.move(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k - Math.sin(k * Math.PI) * lift)
      }
    }
    await arc(x - 196, y + 53, x, y, 28, 34)
    await wake.click()
    assert.equal(await page.evaluate(() => window.__wakeEvents), 1, 'Wake control did not activate')
    await page.waitForTimeout(240)
    await arc(x, y, x - 252, -4, 16, 30)
    await page.mouse.move(-2, -2)
  }
  await until(duration)
  assert.equal(page.url(), origin + '/')
  assert.equal(await page.evaluate(() => scrollY), 0)
  assert.deepEqual(errors, [])
  await context.close()
  const out = join(dir, 'Astraforge-' + device + '.webm')
  await video.saveAs(out)
  await video.delete()
  console.log('Saved', out)
}

try {
  await capture('Desktop', { width: 1600, height: 900 }, 20000)
  await capture('Mobile', { width: 390, height: 844 }, 11000)
} finally {
  await browser.close()
  server.close()
}
