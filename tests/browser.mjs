// With the built site served on loopback: BASE_URL=http://127.0.0.1:43771 node tests/browser.mjs
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

import { preview } from './serve.mjs'
const server = process.env.BASE_URL ? null : await preview()
server?.unref()
const base = new URL(process.env.BASE_URL ?? 'http://127.0.0.1:' + server.address().port)
assert.match(
  base.href,
  /^http:\/\/127\.0\.0\.1:\d+\/$/,
  'BASE_URL must be an HTTP loopback origin with a port',
)
const out = fileURLToPath(new URL('../.local/nightfall-qa/regression/', import.meta.url))
await mkdir(out, { recursive: true })
const devices = {
  Desktop: { viewport: { width: 1440, height: 940 } },
  Mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
}
const report = { started: new Date().toISOString(), base: base.origin, devices, checks: [] }
const save = () => writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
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
report.chrome = browser.version()

// Each scenario gets fresh localStorage and an empty browser profile. Never follow a product link.
async function check(device, name, path, scenario, options = {}) {
  const start = Date.now()
  const item = { device, name, path, errors: [], images: [], viewportChecks: [] }
  report.checks.push(item)
  let context, page
  async function photo(label, fullPage = false) {
    const exact = label === 'Reference'
    const file = 'Astraforge-' + device + (label ? '-' + label : '') + (exact ? '.png' : '.jpg')
    if (label === 'Commands' || label === 'Map') {
      await page.evaluate(() =>
        Promise.allSettled(
          document
            .querySelector('dialog[open]')
            .getAnimations()
            .map((a) => a.finished),
        ),
      )
    }
    const format = exact ? { type: 'png' } : { type: 'jpeg', quality: 96 }
    await page.screenshot({ path: join(out, file), ...format, fullPage, timeout: 6000 })
    item.images.push(file)
  }
  async function layout() {
    const result = await page.evaluate(() => ({
      route: location.pathname,
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      height: innerHeight,
      client: document.documentElement.clientWidth,
      brokenImages: Array.from(document.images)
        .filter((i) => i.currentSrc && i.complete && !i.naturalWidth)
        .map((i) => i.getAttribute('src')),
    }))
    item.viewportChecks.push(result)
    assert.equal(
      result.width,
      (options.viewport ?? devices[device].viewport).width,
      'Check viewport meta tag',
    )
    assert.ok(result.scroll <= result.client + 1, 'Horizontal overflow: ' + JSON.stringify(result))
    assert.deepEqual(result.brokenImages, [], 'Broken images')
  }
  try {
    context = await browser.newContext({
      ...devices[device],
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      serviceWorkers: 'block',
      colorScheme: 'dark',
      reducedMotion: 'no-preference',
      ...options,
    })
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin === base.origin && !url.username && !url.password) return route.continue()
      item.errors.push('Blocked non-local request: ' + url.origin)
      await route.abort('blockedbyclient')
    })
    await context.routeWebSocket('**/*', (socket) => {
      item.errors.push('Blocked WebSocket')
      return socket.close()
    })
    page = await context.newPage()
    page.setDefaultNavigationTimeout(6500)
    page.setDefaultTimeout(3000)
    page.on('pageerror', (error) => item.errors.push(error.message))
    page.on('response', (res) => {
      if (res.status() >= 400) item.errors.push(res.status() + ' ' + new URL(res.url()).pathname)
    })
    page.on('requestfailed', (req) => {
      const failure = req.failure()?.errorText
      if (failure && !failure.includes('ERR_ABORTED'))
        item.errors.push(failure + ' ' + new URL(req.url()).pathname)
    })
    const response = await page.goto(new URL(path, base).href, { waitUntil: 'load' })
    assert.equal(response?.status(), 200, path)
    const choose = async (selector) => {
      const control = page.locator(selector).first()
      if (device === 'Mobile') await control.tap()
      else await control.click()
    }
    const ready = async () => {
      await page.locator('#main').waitFor({ state: 'visible' })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.images]
            .filter(
              (i) => i.loading !== 'lazy' || (i.clientWidth && i.getBoundingClientRect().top < innerHeight),
            )
            .map((i) => i.decode().catch(() => {})),
        )
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
    }
    const expectRoute = async (target) => {
      await page.waitForURL((url) => url.origin === base.origin && url.pathname === target, {
        waitUntil: 'load',
      })
      await ready()
    }
    await scenario({ page, choose, expectRoute, photo, ready, layout, item })
    if (options.javaScriptEnabled !== false) await layout()
    if (item.errors.length) throw Error('Page or resource errors')
  } catch (error) {
    item.errors.push(String(error.message || error).slice(0, 1200))
    if (page && !page.isClosed()) await photo('Failure-' + name).catch(() => {})
  } finally {
    await context?.close().catch((error) => item.errors.push(error.message))
    item.ms = Date.now() - start
    item.ok = !item.errors.length
    console.log(item.ok ? 'PASS' : 'FAIL', device, name, item.ms + 'ms', item.errors.join(' | '))
    await save()
  }
}

// Locate bare sky through hit testing so that a repositioned label never receives seven clicks.
async function skyPoint(page) {
  await page.locator('[data-wand-layer] canvas').waitFor({ state: 'attached' })
  return page.evaluate(() => {
    const sky = document.querySelector('.landscape[data-sky]') || document.querySelector('[data-sky]')
    if (!sky) throw Error('Missing sky')
    const rect = sky.getBoundingClientRect()
    for (let y = Math.max(125, rect.top + 8); y < Math.min(innerHeight - 20, rect.bottom); y += 26) {
      for (const f of [0.9, 0.8, 0.65, 0.5, 0.4, 0.2, 0.08]) {
        const x = Math.round(innerWidth * f)
        const el = document.elementFromPoint(x, y)
        if (
          el &&
          sky.contains(el) &&
          el.matches('[data-sky],div,section,main') &&
          !el.closest('a,button,[role=button],input,[data-reading]') &&
          !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())
        )
          return { x, y: Math.round(y) }
      }
    }
    throw Error('No clickable blank sky')
  })
}

// Labels now appear on hover and keyboard focus. Hit-test real link targets at rest.
async function checkRooms(page, item) {
  const view = await page.locator('a.room').evaluateAll((links) => ({
    width: innerWidth,
    height: innerHeight,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    rooms: links.map((a) => {
      const { left, top, right, bottom, width, height } = a.getBoundingClientRect()
      const hit = document.elementFromPoint(left + width / 2, top + height / 2)
      return { path: a.pathname, left, top, right, bottom, width, height, reachable: a.contains(hit) }
    }),
  }))
  ;(item.roomChecks ??= []).push(view)
  assert.equal(view.overflow, false, 'Horizontal overflow at ' + view.width)
  assert.deepEqual(view.rooms.map((r) => r.path).sort(), ['/about/', '/blog/', '/contact/', '/works/'])
  for (const [i, r] of view.rooms.entries()) {
    const where = r.path + ' at ' + view.width + 'px'
    assert.ok(r.width >= 40 && r.height >= 40, 'Small target ' + where)
    assert.ok(r.reachable, 'Obstructed ' + where)
    assert.ok(
      r.left >= 0 && r.right <= view.width && r.top >= 0 && r.bottom <= view.height,
      'Clipped ' + where,
    )
    for (const other of view.rooms.slice(0, i)) {
      assert.ok(
        r.left >= other.right || other.left >= r.right || r.top >= other.bottom || other.top >= r.bottom,
        where + ' overlaps ' + other.path,
      )
    }
  }
}

// These rectangles are in art coordinates. Map them into the real canvas and clip
// to the visible part of the photograph, including the two different phone crops.
const views = {
  desktop: {
    size: [1672, 941],
    zones: {
      rain: [530, 417, 968, 587],
      fog: [555, 270, 782, 385],
      lantern: [155, 250, 207, 320],
      walkers: [1264, 590, 1366, 661],
      dragon: [469, 139, 1070, 266],
    },
  },
  mobile: {
    size: [898, 1751],
    zones: {
      rain: [280, 590, 610, 760],
      fog: [254, 478, 503, 560],
      lantern: [103, 473, 151, 539],
      walkers: [666, 745, 761, 828],
      dragon: [252, 241, 575, 425],
    },
  },
}

async function plateInfo(page, item) {
  const result = await page.locator('img.backdrop').evaluate(async (img) => {
    await img.decode()
    const image = img.getBoundingClientRect()
    const canvas = document.querySelector('#dragon').getBoundingClientRect()
    return {
      url: new URL(img.currentSrc).pathname,
      width: img.naturalWidth,
      height: img.naturalHeight,
      registration: Math.max(
        ...['left', 'top', 'width', 'height'].map((k) => Math.abs(image[k] - canvas[k])),
      ),
      screen: [innerWidth, innerHeight],
    }
  })
  item.plate = result
  const [width, height] = views[item.device.toLowerCase()].size
  assert.ok(result.width >= width * 0.9 && result.height >= height * 0.9, 'Low resolution plate')
  assert.ok(Math.abs(((result.width / result.height) * height) / width - 1) < 0.02, 'Wrong source aspect')
  assert.ok(result.registration <= 1, 'Picture and effects are misaligned')
}

// Sample a handful of separated instants in one browser call. Read only the
// alpha plane. No scripted clock, injected pixels or synthetic rendering.
async function motionSamples(page, item, still = false) {
  const samples = await page.locator('#dragon').evaluate(
    async (canvas, { size, zones, still }) => {
      const ctx = canvas.getContext('2d')
      const r = canvas.getBoundingClientRect()
      const clip = canvas.closest('.gate').getBoundingClientRect()
      const sx = canvas.width / r.width,
        sy = canvas.height / r.height
      const probes = Object.entries(zones).map(([name, [x0, y0, x1, y1]]) => {
        const x = Math.ceil(Math.max((canvas.width * x0) / size[0], (Math.max(0, clip.left) - r.left) * sx))
        const y = Math.ceil(Math.max((canvas.height * y0) / size[1], (Math.max(0, clip.top) - r.top) * sy))
        const w =
          Math.floor(
            Math.min((canvas.width * x1) / size[0], (Math.min(innerWidth, clip.right) - r.left) * sx),
          ) - x
        const h =
          Math.floor(
            Math.min((canvas.height * y1) / size[1], (Math.min(innerHeight, clip.bottom) - r.top) * sy),
          ) - y
        if (!(w > 0 && h > 0)) throw Error(name + ' is outside the viewport')
        return { name, x, y, w, h, changed: 0, delta: 0, peak: 0, frames: 0 }
      })
      for (const delay of still ? [0, 180, 320] : [0, 180, 290, 450]) {
        if (delay) await new Promise((done) => setTimeout(done, delay))
        for (const p of probes) {
          const pixels = ctx.getImageData(p.x, p.y, p.w, p.h).data
          let changed = 0,
            delta = 0
          for (let i = 3; i < pixels.length; i += 4) {
            p.peak = Math.max(p.peak, pixels[i])
            if (!p.last) continue
            const d = Math.abs(pixels[i] - p.last[i])
            if (d) changed++
            delta += d
          }
          if (changed) p.frames++
          p.changed += changed
          p.delta += delta
          p.last = pixels
        }
      }
      return probes.map(({ last, ...stats }) => stats)
    },
    { ...views[item.device.toLowerCase()], still },
  )
  ;(item.motion ??= []).push({ still, samples })
  for (const sample of samples) {
    if (still) assert.equal(sample.changed, 0, sample.name + ' moved while paused')
    else {
      assert.ok(
        sample.frames >= 2 && sample.changed >= 8 && sample.delta >= 30,
        'No sustained motion in ' + sample.name + ' region',
      )
      if (sample.name === 'walkers') assert.ok(sample.peak > 135, 'Travellers missing from bridge')
    }
  }
}

async function validateWand({ page, photo, item }, mobile) {
  const { x, y } = (item.sky = await skyPoint(page))
  const pen = page.locator('[data-wand-layer] svg')
  if (mobile) {
    await page.touchscreen.tap(x, y)
    await page.waitForFunction(
      ({ x, y }) => {
        const c = document.querySelector('[data-wand-layer] canvas')
        const d = c.width / innerWidth
        const pixels = c.getContext('2d').getImageData((x - 42) * d, (y - 42) * d, 84 * d, 84 * d).data
        return pixels.some((channel, i) => i % 4 === 3 && channel > 5)
      },
      { x, y },
    )
    assert.equal(await pen.isVisible(), false, 'No permanent wand on touch')
    return
  }
  await page.mouse.move(x, y)
  await pen.waitFor({ state: 'visible' })
  await photo('Wand')
  await page.evaluate(() => {
    window.__secrets = 0
    addEventListener('astra:secret', () => window.__secrets++)
  })
  for (let i = 0; i < 6; i++) await page.mouse.click(x, y)
  assert.equal(await page.evaluate(() => window.__secrets), 0)
  await page.mouse.click(x, y)
  assert.equal(await page.evaluate(() => window.__secrets), 1)
  await page.waitForTimeout(280)
  await photo('Fireworks')
}

async function selectText(page) {
  const text = page
    .locator('[data-reading] .prose p:visible')
    .filter({ hasText: /[\u4e00-\u9fff]{4}/ })
    .first()
  await text.scrollIntoViewIfNeeded()
  const { x, y, width } = await text.evaluate((p) => {
    const range = document.createRange()
    range.selectNodeContents(p)
    const r = Array.from(range.getClientRects()).find((r) => r.width > 64)
    if (!r) throw Error('No selectable line')
    return { x: r.x + 1, y: r.y + r.height / 2, width: Math.min(r.width - 3, 160) }
  })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + width, y, { steps: 8 })
  await page.mouse.up()
  const length = await page.evaluate(() => getSelection()?.toString().trim().length)
  assert.ok(length > 1, 'Article text must remain selectable')
}

try {
  // Preserve unaltered first impressions before touching a control, setting a preference, or moving the pointer.
  for (const device of Object.keys(devices)) {
    await check(device, 'Home', '/', async ({ page, ready, photo, item }) => {
      await ready()
      await page.waitForTimeout(240)
      await photo('')
      await photo('Full', true)
      await checkRooms(page, item)
      assert.equal(await page.locator('html').getAttribute('data-sound'), 'off')
    })
  }
  const [width, height] = views.desktop.size
  await check(
    'Desktop',
    'Reference',
    '/',
    async ({ page, ready, photo, item }) => {
      await ready()
      await page.waitForTimeout(180)
      await photo('Reference')
      await plateInfo(page, item)
      assert.deepEqual(item.plate.screen, [width, height])
      await checkRooms(page, item)
    },
    { viewport: { width, height } },
  )
  for (const device of Object.keys(devices)) {
    const mobile = device === 'Mobile'
    const run = (...args) => check(device, ...args)
    await run('GateMotion', '/', async ({ page, ready, item, choose, photo }) => {
      await ready()
      await plateInfo(page, item)
      await motionSamples(page, item)
      await page.evaluate(() => {
        window.__wakeEvents = 0
        addEventListener('astra:dragon', () => window.__wakeEvents++)
      })
      await choose('#wake')
      assert.equal(await page.evaluate(() => window.__wakeEvents), 1, 'Wake control did not activate')
      if (!mobile) await page.mouse.move(-1, -1)
      await page.waitForTimeout(500)
      await photo('Flight')
    })
    await run('Pause', '/', async ({ page, ready, item, choose }) => {
      const toggle = async (mode) => {
        await choose('[data-open=preferences]')
        await choose('#preferences [data-pref=motion]')
        await page.locator('html[data-motion=' + mode + ']').waitFor({ state: 'attached' })
        await choose('#preferences [data-close]')
        await page.waitForTimeout(240)
      }
      await ready()
      await toggle('off')
      await motionSamples(page, item, true)
      await page.reload()
      await ready()
      assert.equal(await page.locator('html').getAttribute('data-motion'), 'off')
      await motionSamples(page, item, true)
      await toggle('on')
      await motionSamples(page, item)
    })
    await run('RainSound', '/', async ({ page, ready, choose }) => {
      await ready()
      // Observe actual Web Audio lifecycle without replacing the mixer or its output.
      await page.evaluate(() => {
        const createSource = AudioContext.prototype.createBufferSource
        window.rainSources = []
        AudioContext.prototype.createBufferSource = function () {
          const source = createSource.call(this)
          window.rainSources.push(source)
          return source
        }
      })
      const sound = '.scene-bar [data-pref="sound"]'
      await choose(sound)
      await page.waitForFunction(() =>
        window.rainSources.some((s) => s.loop && s.context.state === 'running'),
      )
      await choose(sound)
      await page.waitForFunction(() =>
        window.rainSources.filter((s) => s.loop).every((s) => s.context.state === 'closed'),
      )
      assert.equal(await page.locator(sound).getAttribute('aria-checked'), 'false')
    })
    await run('Wand', '/', (state) => validateWand(state, mobile))
    await run('Language', '/', async ({ page, choose, photo, expectRoute, layout }) => {
      if (mobile) {
        await choose('#menu')
        await page.locator('#menu[aria-expanded=true]').waitFor()
        await page.locator('#nav a.mobile-only').waitFor()
        await photo('Menu')
      }
      await choose(mobile ? '#nav a.mobile-only' : 'a.lang')
      await expectRoute('/en/')
      assert.equal(await page.locator('html').getAttribute('lang'), 'en')
      await layout()
      if (mobile) await choose('#menu')
      await choose(mobile ? '#nav a.mobile-only' : 'a.lang')
      await expectRoute('/')
    })
    await run('Map', '/', async ({ page, choose, photo, layout, expectRoute }) => {
      await choose('#explore')
      await choose('[data-open=map]')
      await page.locator('#map[open]').waitFor()
      await photo('Map')
      await layout()
      await page.evaluate(() =>
        addEventListener(
          'astra:dragon',
          () => {
            window.__flight = true
          },
          { once: true },
        ),
      )
      await choose('#call')
      await page.locator('#map').waitFor({ state: 'hidden' })
      assert.equal(await page.evaluate(() => window.__flight), true)
      const dragon = () =>
        page.locator('#dragon').evaluate((c) => {
          const rgba = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
          let weight = 0
          for (let i = 3; i < rgba.length; i += 4) weight += rgba[i] * i
          return weight
        })
      const first = await dragon()
      assert.ok(first > 0, 'Empty dragon canvas')
      await page.waitForTimeout(480)
      assert.notEqual(await dragon(), first, 'Dragon should move')
      await photo('Dragon')
      await choose('.room-works')
      await expectRoute('/works/')
    })
    await run('News', '/', async ({ page, choose, photo }) => {
      const paper = page.locator('#paper')
      await paper.scrollIntoViewIfNeeded()
      const first = await paper.innerText()
      await photo('News')
      await choose('[data-news-next]')
      await page.waitForFunction((before) => document.querySelector('#paper').innerText !== before, first)
      await choose('[data-news-prev]')
      await page.waitForFunction((before) => document.querySelector('#paper').innerText === before, first)
    })
    await run('Search', '/', async ({ page, choose, photo, layout }) => {
      if (mobile) await choose('[data-open=search]')
      else await page.keyboard.press('Control+k')
      await page.locator('#query:focus').waitFor()
      await photo('Commands')
      await layout()
      await page.locator('#query').fill('VideoMaker')
      await page.locator('#search a[href="/works/videomaker/"]').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('#search').waitFor({ state: 'hidden' })
      if (mobile) return
      await page.keyboard.type('daybreak')
      await page.locator('html[data-theme=light]').waitFor({ state: 'attached' })
      await page.keyboard.type('summon')
      await page.locator('#query:focus').waitFor()
      await page.keyboard.type('daybreak')
      assert.equal(
        await page.locator('html').getAttribute('data-theme'),
        'light',
        'Typing in search must not cast a spell',
      )
      await page.reload()
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
    })
    await run('Preferences', '/', async ({ page, choose, photo, ready }) => {
      await choose('[data-open=preferences]')
      await choose('[data-wood=crystal]')
      await page.locator('[data-wood=crystal][aria-pressed=true]').waitFor()
      await choose('#preferences [data-close]')
      await choose('[data-pref=mode]')
      await page.locator('html[data-mode=read]').waitFor({ state: 'attached' })
      await page.reload()
      await ready()
      assert.equal(await page.locator('html').getAttribute('data-mode'), 'read')
      assert.equal(await page.locator('html').getAttribute('data-wand'), 'crystal')
      assert.equal(await page.locator('.landscape').isVisible(), false)
      await photo('Read')
      await choose('[data-pref=mode]')
      await page.locator('html[data-mode=explore]').waitFor({ state: 'attached' })
    })
    await run('Blog', '/blog/', async ({ page, choose, photo, ready, layout, expectRoute }) => {
      await ready()
      await photo('Blog')
      await layout()
      const volumes = page.locator('.volume:visible')
      assert.equal(await volumes.count(), 2)
      await page.locator('[data-journal] input').fill('zz-unmatched-zz')
      assert.equal(await volumes.count(), 0)
      await choose('[data-journal] [type=reset]')
      await volumes.first().waitFor()
      assert.equal(await volumes.count(), 2)
      await choose('.volume[href="/blog/three-shots/"]')
      await expectRoute('/blog/three-shots/')
      await page.locator('[data-reading]').first().waitFor()
      await page.waitForTimeout(850)
      await photo('Article')
      if (!mobile) await selectText(page)
    })
    for (const [label, slug] of Object.entries({
      Works: 'works',
      SoloSaaS: 'works/solosaas',
      SoloGEO: 'works/sologeo',
      VideoMaker: 'works/videomaker',
      About: 'about',
      Contact: 'contact',
      FirstTool: 'blog/first-tool',
    })) {
      await run(label, '/' + slug + '/', async ({ page, ready, photo }) => {
        await ready()
        await page.locator('#main h1').first().waitFor()
        await page.waitForTimeout(label === 'FirstTool' ? 850 : 280)
        await photo(label)
      })
    }
    await run('ReadingHistory', '/blog/three-shots/', async ({ page, choose }) => {
      await page.evaluate(() =>
        window.scrollTo(0, document.querySelector('.prose').getBoundingClientRect().top + 450),
      )
      await page.waitForFunction(() => Number(localStorage.getItem('astra:reading:zh:three-shots')) >= 5)
      await page.goto(new URL('/about/', base).href)
      await page.goto(new URL('/blog/three-shots/', base).href)
      await choose('.resume')
      await page.waitForFunction(() => scrollY > 340)
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
      await page.locator('.stamp:visible').waitFor()
    })
    await run('BlogFilters', '/blog/', async ({ page, choose }) => {
      for (const key of ['tags', 'series', 'category', 'month']) {
        await page.locator('[data-journal] select[name=' + key + ']').selectOption({ index: 1 })
        assert.equal(await page.locator('.volume:visible').count(), key === 'month' ? 2 : 1)
        await choose('[data-journal] [type=reset]')
        await page.waitForFunction(
          () => document.querySelectorAll('[data-journal] article:not([hidden])').length === 2,
        )
      }
    })
    await run('English', '/en/', async ({ page, layout, ready }) => {
      for (const slug of [
        'blog',
        'blog/first-tool',
        'blog/three-shots',
        'works',
        'works/solosaas',
        'works/sologeo',
        'works/videomaker',
        'about',
        'contact',
      ]) {
        await page.goto(new URL('/en/' + slug + '/', base).href)
        await ready()
        assert.equal(await page.locator('html').getAttribute('lang'), 'en')
        assert.equal(await page.locator('a.lang').getAttribute('href'), '/' + slug + '/')
        await layout()
      }
    })
    await run('Widths', '/', async ({ page, ready, item }) => {
      for (const width of mobile ? [320, 360, 430, 600, 768] : [901, 1024, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 })
        await ready()
        await checkRooms(page, item)
      }
      await page.setViewportSize(devices[device].viewport)
    })
    await run(
      'ReducedMotion',
      '/',
      async ({ page, photo, item, ready }) => {
        await ready()
        const { x, y } = await skyPoint(page)
        if (mobile) await page.touchscreen.tap(x, y)
        else await page.mouse.move(x, y)
        await page.locator('[data-wand-layer]').waitFor({ state: 'hidden' })
        assert.equal(await page.locator('html[data-wand-active]').count(), 0)
        await motionSamples(page, item, true)
        await photo('Reduced')
      },
      { reducedMotion: 'reduce' },
    )
  }
  await check(
    'Desktop',
    'NoJS',
    '/',
    async ({ page, choose }) => {
      for (const slug of ['about', 'works', 'blog', 'contact'])
        await page.locator('#nav a[href="/' + slug + '/"]').waitFor()
      await choose('#nav a[href="/blog/"]')
      await page.waitForURL(base.origin + '/blog/')
      await choose('.volume[href="/blog/first-tool/"]')
      await page.waitForURL(base.origin + '/blog/first-tool/')
      await page.locator('[data-reading] p').first().waitFor()
    },
    { javaScriptEnabled: false },
  )
} finally {
  await browser.close()
  server?.close()
  report.finished = new Date().toISOString()
  report.failed = report.checks.filter((c) => !c.ok).map((c) => c.device + '/' + c.name)
  report.passed = report.checks.length - report.failed.length
  await save()
  console.log('Passed', report.passed, '/', report.checks.length, 'Failures:', report.failed, out)
  if (report.failed.length) process.exitCode = 1
}
