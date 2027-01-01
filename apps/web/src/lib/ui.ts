import { commands } from '@astraforge/theme'
export function initUI() {
  const root = document.documentElement,
    data = root.dataset
  const cn = root.lang.startsWith('zh')
  const get = (id: string) => document.getElementById(id)!
  const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s))
  const menu = get('menu'),
    nav = get('nav'),
    input = get('query') as HTMLInputElement
  const search = get('search') as HTMLDialogElement
  const entries = all('[data-result]')
  const next: Record<string, string> = {
    read: 'explore',
    explore: 'read',
    dark: 'light',
    light: 'dark',
    on: 'off',
    off: 'on',
  }
  function toast(s: string) {
    get('notice').textContent = s
    get('notice')
      .getAnimations()
      .forEach((a) => a.cancel())
    get('notice').animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }],
      { duration: 2300 },
    )
  }
  function sync() {
    all('[data-pref]').forEach((b) => {
      const k = b.dataset.pref!
      if (k === 'mode') {
        b.setAttribute('aria-pressed', String(data.mode === 'read'))
        b.title = b.innerText
      } else
        b.setAttribute(
          'aria-checked',
          String(['light', 'off', 'on'][['theme', 'motion', 'sound'].indexOf(k)] === data[k]),
        )
    })
    all('[data-wood]').forEach((b) =>
      b.setAttribute('aria-pressed', String(data.wand === b.dataset.wood)),
    )
  }
  function set(k: string, val?: string) {
    const anchor =
      data.area === 'blog'
        ? document.elementFromPoint(innerWidth / 2, innerHeight * 0.4)?.closest('p,h2,h3,li')
        : null
    const before = anchor?.getBoundingClientRect().top
    data[k] = val ?? next[data[k]!]
    try {
      localStorage.setItem(
        'af:prefs',
        JSON.stringify(
          Object.fromEntries(
            ['mode', 'theme', 'motion', 'wand', 'sound'].map((key) => [key, data[key]]),
          ),
        ),
      )
    } catch {}
    sync()
    if (k === 'mode' && anchor && before != null)
      scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' })
  }
  sync()
  function navOpen(on: boolean) {
    menu.setAttribute('aria-expanded', String(on))
    nav.classList.toggle('opened', on)
  }
  menu.onclick = () => navOpen(!nav.classList.contains('opened'))
  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && !e.target.closest('#menu')) navOpen(false)
  })
  const filter = () => {
    const q = input.value.toLowerCase().trim().split(/\s+/)
    entries.forEach(
      (row) => (row.hidden = !q.every((w) => row.dataset.result!.toLowerCase().includes(w))),
    )
    search.querySelector('p')!.hidden = entries.some((b) => !b.hidden)
  }
  input.oninput = filter
  function open(id: string) {
    const d = get(id) as HTMLDialogElement
    if (id === 'search') {
      input.value = ''
      filter()
    }
    if (!d.open) d.showModal()
    if (id === 'search') input.focus()
  }
  all('[data-pref]').forEach((b) => (b.onclick = () => set(b.dataset.pref!)))
  all('[data-wood]').forEach((b) => (b.onclick = () => set('wand', b.dataset.wood!)))
  all('[data-open]').forEach((b) => (b.onclick = () => open(b.dataset.open!)))
  all('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog')?.close()))
  document.querySelectorAll('dialog').forEach((d) =>
    d.addEventListener('click', (e) => {
      if (e.target !== d) return
      const r = d.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        d.close()
    }),
  )
  function cast(cmd: string) {
    if (cmd === commands[0].toLowerCase()) {
      search.close()
      set('theme')
      toast(
        data.theme === 'light' ? (cn ? '启明 · 晨光' : 'Daybreak') : cn ? '启明 · 夜幕' : 'Nightfall',
      )
    } else open('search')
  }
  all('[data-cmd]').forEach((b) => (b.onclick = () => cast(b.dataset.cmd!)))
  search.onkeydown = (e) => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault()
      search.close()
      return
    }
    const rows = entries.filter((b) => !b.hidden)
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault()
      rows[0]?.click()
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const focus = [input, ...rows],
      ix = focus.indexOf(document.activeElement as HTMLElement)
    focus[(ix + focus.length + (e.key === 'ArrowDown' ? 1 : -1)) % focus.length].focus()
  }
  let typed = '',
    last = 0
  document.addEventListener('keydown', (e) => {
    if (e.isComposing || e.defaultPrevented) return
    if (e.key === 'Escape' && nav.classList.contains('opened')) {
      navOpen(false)
      menu.focus()
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (search.open) search.close()
      else {
        ;(document.querySelector('dialog[open]') as HTMLDialogElement | null)?.close()
        open('search')
      }
      return
    }
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.repeat ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return
    if (!/^[a-z]$/i.test(e.key)) {
      typed = ''
      return
    }
    typed = ((Date.now() - last > 1500 ? '' : typed) + e.key.toLowerCase()).slice(-12)
    last = Date.now()
    const found = commands.find((c) => typed.endsWith(c.toLowerCase()))
    if (found) {
      cast(found.toLowerCase())
      typed = ''
    }
  })
  window.addEventListener('astra:secret', () => toast(cn ? '你点亮了一颗隐星' : 'A hidden star awakens'))
  if (data.allowWand === 'true') import('@astraforge/wand').then(({ mountWand }) => mountWand())
}
