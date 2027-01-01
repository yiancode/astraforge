// Keep the 3D runtime out of the page's initial request graph.
export function connectBridge() {
  const dialog = document.querySelector<HTMLDialogElement>('#journey')!
  const root = document.documentElement
  const button = document.querySelector<HTMLButtonElement>('#explore')!
  let controller: AbortController | undefined
  let active: Promise<typeof import('./world')> | undefined
  const load = () => (active ??= import('./world'))
  const start = async () => {
    controller?.abort()
    const next = (controller = new AbortController())
    dialog.removeAttribute('data-running')
    dialog.removeAttribute('data-failed')
    dialog.removeAttribute('data-inside')
    dialog.querySelector<HTMLElement>('.journey-failed')!.hidden = true
    root.dataset.crossing = 'approach'
    dialog.removeAttribute('data-approach')
    dialog.removeAttribute('data-clear')
    if (!dialog.open) dialog.showModal()
    const fail = (err: unknown) => {
      if (next.signal.aborted) return
      next.abort()
      active = undefined
      console.error('Crossing unavailable', err)
      dialog.removeAttribute('data-running')
      dialog.setAttribute('data-failed', '')
      dialog.querySelector<HTMLElement>('.journey-failed')!.hidden = false
    }
    try {
      const engine = await load()
      if (!next.signal.aborted) await engine.startJourney(dialog, next.signal, fail)
    } catch (e) {
      fail(e)
    }
  }
  button.addEventListener('click', start)
  dialog.querySelector('#retry-trip')!.addEventListener('click', start)
  dialog.addEventListener('close', () => {
    controller?.abort()
    controller = undefined
    delete root.dataset.crossing
    dialog.removeAttribute('data-approach')
    dialog.removeAttribute('data-clear')
    dialog.removeAttribute('data-running')
    dialog.querySelector('.journey-notice')!.classList.remove('speak')
    button.focus({ preventScroll: true })
  })
  window.addEventListener('pagehide', () => {
    if (dialog.open) dialog.close()
  })
}
