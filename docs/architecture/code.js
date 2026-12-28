/*
 * Colours the C code and the JSON of a page: every <pre> but a .plain one, and the code of the reference tables. It works on the text and leaves the
 * links inside as they are. A plain script like tree.js, so it also runs from the disk.
 */
(() => {
  const CONTROL = 'break case continue default do else for goto if return switch while'
  const KEYWORD = 'const enum extern inline sizeof static struct typedef union volatile true false NULL _Static_assert __attribute__'
  const TYPE = 'bool char double float int long short signed unsigned void'
  const words = (list) => new Set(list.split(' '))
  const control = words(CONTROL), keyword = words(KEYWORD), type = words(TYPE)

  /** Comments, strings, directives, numbers and names, in the order they are looked for. */
  const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(#\s*\w+)|(\b\d\w*)|([A-Za-z_]\w*)/g

  const kindOf = (name, after) => {
    if (control.has(name)) return 'control'
    if (keyword.has(name)) return 'keyword'
    if (type.has(name) || /_[tfhe]$/.test(name)) return 'type'
    if (/^[A-Z][A-Z0-9_]+$/.test(name)) return 'constant'
    return /^\s*\(/.test(after) ? 'function' : 'name'
  }

  const tokensOf = (text) => [...text.matchAll(TOKEN)].map((match) => {
    const [whole, comment, string, directive, number, name] = match
    const end = match.index + whole.length
    const kind = comment ? 'comment' : string ? 'string' : directive ? 'control' : number ? 'number' : kindOf(name, text.slice(end))
    return { start: match.index, end, kind }
  })

  const colour = (code) => {
    const tokens = tokensOf(code.textContent)
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
    const texts = []
    while (walker.nextNode()) texts.push(walker.currentNode)
    let at = 0
    for (const node of texts) {
      const from = at, text = node.data, parts = document.createDocumentFragment()
      at += text.length
      let done = 0
      for (const token of tokens) {
        const start = Math.max(token.start - from, done), end = Math.min(token.end - from, text.length)
        if (end <= start) continue
        const span = document.createElement('span')
        span.className = `c-${token.kind}`
        span.textContent = text.slice(start, end)
        parts.append(text.slice(done, start), span)
        done = end
      }
      parts.append(text.slice(done))
      node.replaceWith(parts)
    }
  }

  document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('pre:not(.plain) code, .api td:first-child code').forEach(colour))
})()
