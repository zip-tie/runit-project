/*
 * Follows a list of steps on a diagram: a bar above it shows one step at a time, what the step is about stays lit and a dot
 * goes its way. The texts are those of the list on the page, which itself is hidden (docs.css):
 *
 *   <ol data-follow="run-diagram" data-title="...">          the id of the figure, the text before the first step
 *     <li data-show="app bluetooth" data-way="M0 0H10">      the parts lit (data-part in the drawing), the way of the dot;
 *                                                             its .bytes and .whole get lines of their own in the bar
 *
 * Several lists may follow one figure: the bar then has a choice of them, each by its data-name.
 *
 * A plain script like tree.js, so it also runs from the disk.
 */
(() => {
  const SVG = 'http://www.w3.org/2000/svg'
  /** How fast the dot goes, in units of the drawing a second. */
  const SPEED = 420
  /** The room left around the end of a way, in pixels: about a box of the drawing. */
  const MARGIN = 80
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  const button = (label, onClick) => {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = label
    element.addEventListener('click', onClick)
    return element
  }

  const setUp = (figure, lists) => {
    const drawing = figure.querySelector('svg')
    const parts = [...drawing.children].filter((part) => !part.matches('defs, title, .board, .where'))
    const dot = document.createElementNS(SVG, 'circle')
    dot.setAttribute('class', 'dot')
    dot.setAttribute('r', '8')
    drawing.append(dot)

    const bar = document.createElement('div')
    bar.className = 'follow'

    let list = lists[0]
    let steps = [...list.children]
    let at = -1
    let frame = 0

    /** Scrolls so that the end of the way is on the screen, below the bar. */
    const bringIntoView = (end) => {
      const on = new DOMPoint(end.x, end.y).matrixTransform(drawing.getScreenCTM())
      const behavior = still.matches ? 'auto' : 'smooth'
      const top = bar.getBoundingClientRect().height + parseFloat(getComputedStyle(bar).top) + MARGIN
      const bottom = innerHeight - MARGIN
      if (on.y < top) scrollBy({ top: on.y - top, behavior })
      else if (on.y > bottom) scrollBy({ top: on.y - bottom, behavior })
      const box = figure.getBoundingClientRect()
      figure.scrollBy({ left: on.x - box.left - box.width / 2, behavior })
    }

    const move = (way) => {
      cancelAnimationFrame(frame)
      const path = document.createElementNS(SVG, 'path')
      path.setAttribute('d', way)
      const length = path.getTotalLength()
      const put = (distance) => {
        const point = path.getPointAtLength(distance)
        dot.setAttribute('cx', point.x)
        dot.setAttribute('cy', point.y)
      }
      bringIntoView(path.getPointAtLength(length))
      if (still.matches) return put(length)
      put(0)
      let start
      const step = (now) => {
        start ??= now
        const distance = Math.min((now - start) / 1000 * SPEED, length)
        put(distance)
        if (distance < length) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }

    const text = document.createElement('div')
    text.className = 'text'
    const data = document.createElement('div')
    data.className = 'data'
    text.setAttribute('aria-live', 'polite')
    const count = document.createElement('span')
    const show = (next) => {
      at = next
      const step = steps[at]
      const lit = new Set(step?.dataset.show.split(' '))
      figure.classList.toggle('following', Boolean(step))
      bar.classList.toggle('open', Boolean(step))
      for (const part of parts) part.classList.toggle('lit', lit.has(part.dataset.part))
      if (step) {
        text.innerHTML = step.innerHTML
        const bytes = text.querySelector('.bytes')
        data.replaceChildren(...text.querySelectorAll('.bytes, .whole'))
        const read = bytes?.querySelector('.read')
        if (read) bytes.scrollLeft = read.offsetLeft - bytes.offsetLeft
        move(step.dataset.way)
      } else {
        cancelAnimationFrame(frame)
        text.textContent = list.dataset.title
        data.replaceChildren()
      }
      choices.forEach((choice, i) => choice.setAttribute('aria-pressed', String(lists[i] === list)))
      count.textContent = step ? `${at + 1} / ${steps.length}` : ''
      back.disabled = !step
      close.disabled = !step
      forward.textContent = step ? 'Next' : 'Start'
      forward.disabled = at === steps.length - 1
    }
    const choices = lists.map((each) => button(each.dataset.name, () => {
      list = each
      steps = [...list.children]
      show(-1)
    }))
    const back = button('Back', () => show(at - 1))
    const forward = button('Start', () => show(at + 1))
    const close = button('Show all', () => show(-1))

    const buttons = document.createElement('div')
    buttons.className = 'buttons'
    buttons.append(count, back, forward, close)
    const choice = document.createElement('div')
    choice.className = 'buttons'
    if (choices.length > 1) choice.append(...choices)
    bar.append(choice, buttons, text, data)
    const frameOfBoth = document.createElement('div')
    figure.replaceWith(frameOfBoth)
    frameOfBoth.append(bar, figure)
    show(-1)
  }

  document.addEventListener('DOMContentLoaded', () => {
    const lists = [...document.querySelectorAll('[data-follow]')]
    for (const id of new Set(lists.map((list) => list.dataset.follow))) {
      setUp(document.getElementById(id), lists.filter((list) => list.dataset.follow === id))
    }
  })
})()
