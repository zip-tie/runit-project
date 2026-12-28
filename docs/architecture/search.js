/*
 * The search above the tree: over the titles, the C symbols, the words and the texts of all pages. The index
 * (search-index.js, made by tools/docs-api.py) is a script, loaded when the field is first used, so the search also works
 * from the disk. "/" or Ctrl+K goes to the field, the arrows and Enter to a result, Escape clears it.
 */
(() => {
  const ROOT = new URL('.', document.currentScript.src)
  /** The most results shown. */
  const RESULTS = 30
  /** The letters of a text shown around what was found. */
  const AROUND = 45

  const side = document.querySelector('.side')
  const tree = document.getElementById('tree')

  const field = document.createElement('input')
  field.type = 'search'
  field.placeholder = 'Search'
  field.autocomplete = 'off'
  field.spellcheck = false
  field.setAttribute('aria-label', 'Search the docs')
  field.setAttribute('aria-keyshortcuts', '/ Control+K')
  const form = document.createElement('form')
  form.className = 'search'
  form.setAttribute('role', 'search')
  form.append(field)
  const results = document.createElement('div')
  results.className = 'results'
  results.setAttribute('aria-live', 'polite')
  results.hidden = true
  tree.before(form, results)

  let sections

  /** Each part of each page, once the index is there. */
  const load = () => new Promise((resolve, reject) => {
    if (sections) return resolve()
    const script = document.createElement('script')
    script.src = new URL('search-index.js', ROOT).href
    script.onload = () => {
      sections = globalThis.DOCS_INDEX.flatMap(([page, first, ...rest]) => [first, ...rest].map(([title, id, text]) => ({
        title, text, page: first[0], first: id === '' && title === first[0], href: new URL(id ? `${page}#${id}` : page, ROOT).href,
        lowTitle: title.toLowerCase(), lowText: text.toLowerCase(), lowPage: first[0].toLowerCase(),
      })))
      resolve()
    }
    script.onerror = reject
    document.head.append(script)
  })

  /** How well a part fits the words: 0 when one of them is nowhere in it. */
  const fit = (section, words) => {
    let sum = section.first ? 3 : 0
    for (const word of words) {
      const at = section.lowTitle.indexOf(word)
      if (section.lowTitle === word) sum += 100
      else if (at === 0) sum += 60
      else if (at > 0) sum += /[^a-z0-9]/.test(section.lowTitle[at - 1]) ? 40 : 20
      else if (section.lowText.includes(word)) sum += 5
      else if (section.lowPage.includes(word)) sum += 2
      else return 0
    }
    return sum
  }

  /** The text with the words marked. */
  const marked = (text, words) => {
    const parts = document.createDocumentFragment()
    const pattern = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi')
    let done = 0
    for (const found of text.matchAll(pattern)) {
      const mark = document.createElement('mark')
      mark.textContent = found[0]
      parts.append(text.slice(done, found.index), mark)
      done = found.index + found[0].length
    }
    parts.append(text.slice(done))
    return parts
  }

  const snippet = ({ text, lowText }, words) => {
    const at = Math.max(0, Math.min(...words.map((word) => lowText.indexOf(word)).filter((found) => found >= 0), text.length))
    const from = at === text.length || at < AROUND ? 0 : text.indexOf(' ', at - AROUND) + 1
    const part = text.slice(from, from + 3 * AROUND)
    return (from ? '… ' : '') + part + (from + part.length < text.length ? ' …' : '')
  }

  const row = (section, words) => {
    const link = document.createElement('a')
    link.href = section.href
    const title = document.createElement('strong')
    title.append(marked(section.title, words))
    link.append(title)
    if (!section.first) {
      const page = document.createElement('span')
      page.textContent = section.page
      link.append(page)
    }
    if (section.text) {
      const text = document.createElement('small')
      text.append(marked(snippet(section, words), words))
      link.append(text)
    }
    return link
  }

  const show = async () => {
    const words = field.value.toLowerCase().split(/\s+/).filter(Boolean)
    results.hidden = !words.length
    tree.classList.toggle('searched', words.length > 0)
    if (!words.length) return results.replaceChildren()
    await load()
    const found = sections.map((section) => [fit(section, words), section]).filter(([sum]) => sum).sort(([a], [b]) => b - a)
    const count = document.createElement('p')
    count.textContent = found.length ? found.length > RESULTS ? `The best ${RESULTS} of ${found.length}` : `${found.length} found` : 'Nothing found'
    results.replaceChildren(count, ...found.slice(0, RESULTS).map(([, section]) => row(section, words)))
  }

  const clear = () => {
    field.value = ''
    show()
  }

  field.addEventListener('focus', load, { once: true })
  field.addEventListener('input', show)
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    results.querySelector('a')?.click()
  })
  results.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return
    clear()
    if (side.classList.contains('open')) side.querySelector('.menu').click()
  })
  side.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && field.value) {
      clear()
      field.focus()
    }
    if (!results.hidden && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      const stops = [field, ...results.querySelectorAll('a')]
      stops[stops.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
      event.preventDefault()
    }
  })
  addEventListener('keydown', (event) => {
    const typing = event.target.closest?.('input, textarea')
    if ((event.key === '/' && !typing) || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault()
      field.focus()
      field.select()
    }
  })
})()
