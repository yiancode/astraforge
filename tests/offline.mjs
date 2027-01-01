import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const file = pathToFileURL(resolve('.local/deliver/Astraforge-Nightfall.html')).href
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-networking',
    '--disable-sync',
    '--host-resolver-rules=MAP * ~NOTFOUND',
  ],
})
try {
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: width < 500,
      hasTouch: width < 500,
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text().slice(0, 100))
    })
    await ctx.route(/^https?:/, (route) => {
      errors.push('unexpected HTTP')
      return route.abort()
    })
    await page.goto(file)
    const frame = page.frameLocator('iframe')
    await frame.locator('[data-wand-layer]').waitFor({ state: 'attached' })
    await frame.locator('.room-blog').waitFor()
    await page.waitForTimeout(600)
    await page.screenshot({
      path: '.local/nightfall-qa/offline-' + width + '.jpg',
      quality: 90,
    })
    await frame.locator('#explore').click()
    await frame.locator('#journey[data-running]').waitFor({timeout:20000})
    await frame.locator('#shortcut').click()
    await frame.locator('#journey[data-place="hall"]').waitFor()
    await frame.locator('[data-open=map]').click()
    await frame.locator('#call').click()
    await frame.locator('.room-blog').click()
    await frame.locator('.volume').first().click()
    await frame.locator('[data-reading]').waitFor()
    await page.waitForTimeout(900)
    await frame.locator('.brand').click()
    await frame.locator('#dragon').waitFor()
    await frame.locator('.project').first().click()
    await frame.locator('.case article').waitFor()
    await frame.locator('[data-pref=mode]').click()
    await frame.locator('html[data-mode=read]').waitFor({ state: 'attached' })
    await frame.locator('.foot a').first().click()
    await frame.locator('.only-read h1, h1.only-read').first().waitFor()
    await frame.locator('[data-pref=mode]').click()
    await frame.locator('#dragon').waitFor()
    assert.deepEqual(errors, [])
    console.log('OFFLINE_PASS', width)
    await ctx.close()
  }
} finally {
  await browser.close()
}
