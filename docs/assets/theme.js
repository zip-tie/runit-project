/*
 * The dark and the light theme of the website and the docs: the system's until the reader presses the button, then theirs, kept
 * in the browser. Loaded in the head, before the page is drawn; the colours are in the styles, under `data-theme`.
 */
(() => {
  const KEY = 'runit.site.theme'
  const root = document.documentElement
  const system = matchMedia('(prefers-color-scheme: light)')
  const buttons = []

  // Pages opened straight from the disk may have no storage.
  const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
  const keep = (theme) => { try { localStorage.setItem(KEY, theme) } catch { /* it holds for this page */ } }

  const ICONS = {
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    dark: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  }

  const label = (button) => {
    const other = root.dataset.theme === 'light' ? 'dark' : 'light'
    button.title = `${other === 'light' ? 'Light' : 'Dark'} theme`
    button.setAttribute('aria-label', button.title)
    button.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${ICONS[other]}</svg>`
  }

  const show = (theme) => {
    root.dataset.theme = theme
    buttons.forEach(label)
  }

  const follow = () => show(read() ?? (system.matches ? 'light' : 'dark'))
  system.addEventListener('change', follow)
  addEventListener('storage', (event) => { if (event.key === KEY) follow() })
  follow()

  /** The button that changes to the other theme. */
  window.themeButton = () => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'theme'
    button.addEventListener('click', () => {
      const theme = root.dataset.theme === 'light' ? 'dark' : 'light'
      keep(theme)
      show(theme)
    })
    buttons.push(button)
    label(button)
    return button
  }
})()
