import { preview } from './serve.mjs'
import { spawn } from 'node:child_process'
import { readFile, mkdir } from 'node:fs/promises'
const server = await preview()
const origin = 'http://127.0.0.1:' + server.address().port + '/'
await mkdir('.local/gate-qa', { recursive: true })
try {
  for (const profile of ['mobile', 'desktop']) {
    const target = '.local/gate-qa/lighthouse-' + profile + '.json'
    const child = spawn(
      process.execPath,
      [
        'node_modules/lighthouse/cli/index.js',
        origin,
        '--quiet',
        '--output=json',
        '--output-path=' + target,
        '--only-categories=performance,accessibility',
        '--chrome-flags=--headless=new --disable-extensions --disable-sync --disable-background-networking --no-first-run',
        ...(profile === 'desktop' ? ['--preset=desktop'] : []),
      ],
      { stdio: 'inherit', timeout: 90000 },
    )
    const code = await new Promise((resolve) => child.once('exit', resolve))
    if (code !== 0) throw Error('Lighthouse exit ' + code)
    const r = JSON.parse(await readFile(target, 'utf8'))
    console.log(
      profile,
      r.finalDisplayedUrl,
      r.categories.performance.score,
      r.categories.accessibility.score,
    )
  }
} finally {
  server.close()
}
