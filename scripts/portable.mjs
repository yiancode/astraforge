// Pack the trusted Astro build as one preview file, without a web server.
// The iframe gives each route a fresh lifecycle. The parent only changes the hash.
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
const root = resolve('apps/web/dist')
const files = await readdir(root, { recursive: true })
const html = {},
  assets = {}
const types = {
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.js': 'text/javascript',
}
for (const f of files) {
  const type = types[extname(f)]
  if (type)
    assets['/' + f] =
      'data:' +
      type +
      ';base64,' +
      (await readFile(resolve(root, f))).toString('base64')
}
for (const f of files.filter(
  (f) => f.startsWith('_astro/') && f.endsWith('.js'),
)) {
  const js = (await readFile(resolve(root, f), 'utf8')).replace(
    /"\.\/([\w.-]+\.js)"/g,
    (_, key) => {
      if (!assets['/_astro/' + key]) throw Error(key)
      return JSON.stringify(assets['/_astro/' + key])
    },
  )
  assets['/' + f] =
    'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}
for (const f of files.filter((f) => f.endsWith('index.html'))) {
  const route = '/' + f.slice(0, -'index.html'.length)
  const original = await readFile(resolve(root, f), 'utf8')
  // Let the parent handle local navigation after the book-opening delay.
  html[route] = original
    .replaceAll('location.assign(', 'parent.location.assign(')
    .replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '')
}
const literal = (obj) => JSON.stringify(obj).replaceAll('<', '\\u003c')
const wrapper = `<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>铸星书院 · Astraforge</title>
<style>html,body,iframe{width:100%;height:100%;border:0;margin:0;display:block;background:#080e15}body{overflow:hidden}</style>
<iframe title="铸星书院"></iframe>
<script>
const pages=${literal(html)}, assets=${literal(assets)}
const frame=document.querySelector('iframe')
function show(){
 const route=location.hash.slice(1)
 const view=Object.hasOwn(pages,route)?pages[route]:pages['/']
 const wrapperURL=location.href.split('#')[0].replaceAll('"','&quot;')
 const local=view.replace(/(href|src|srcset)="(\\/[^"]*)"/g, (match,attr,url)=>{
   if(url.endsWith('.xml')&&assets[url])return 'download="rss.xml" href="'+assets[url]+'"'
   if(assets[url])return attr+'="'+assets[url]+'"'
   if(Object.hasOwn(pages,url))return 'target="_parent" href="'+wrapperURL+'#'+url+'"'
   return match
 }).replaceAll('<a href="https://','<a target="_blank" rel="noopener noreferrer" href="https://')
 const textures=Object.entries(assets).filter(([key])=>key.startsWith('/crossing/')).map(([key,value])=>{
   const name=key.split('/').pop().split('.')[0]
   return ' data-'+name+'="'+value+'"'
 }).join('')
 frame.srcdoc=local.replace('id="journey"','id="journey"'+textures)
}
frame.onload=()=>{
 const doc=frame.contentDocument
 if(!doc)return
 document.title=doc.title
 doc.addEventListener('click',event=>{
   const href=event.target.closest('a')?.getAttribute('href')
   if(href?.startsWith('#')){
     event.preventDefault()
     doc.getElementById(href.slice(1))?.scrollIntoView()
   }
 })
}
addEventListener('hashchange',show)
show()
</script></html>`
await mkdir('.local/deliver', { recursive: true })
await writeFile('.local/deliver/Astraforge-Nightfall.html', wrapper)
console.log(
  'Offline routes',
  Object.keys(html).length,
  'assets',
  Object.keys(assets).length,
)
