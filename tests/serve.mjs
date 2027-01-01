import http from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname, join } from 'node:path'
const dist = await realpath(fileURLToPath(new URL('../apps/web/dist', import.meta.url)))
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.woff2': 'font/woff2',
}
export function preview(port = 0) {
  const server = http.createServer(async (req, res) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method) || !/^127\.0\.0\.1:\d+$/.test(req.headers.host))
        throw Error()
      const path = new URL(req.url, 'http://127.0.0.1').pathname
      if (!/^[\w./-]+$/.test(path) || path.includes('..')) throw Error()
      const file = await realpath(join(dist, path, path.endsWith('/') ? 'index.html' : ''))
      const type = types[extname(file)]
      if (!file.startsWith(dist + '/') || !type) throw Error()
      const data = await readFile(file)
      res.writeHead(200, {
        'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
        'Cache-Control': 'no-cache',
      })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await preview(43771)
  console.log('http://127.0.0.1:43771/')
}
