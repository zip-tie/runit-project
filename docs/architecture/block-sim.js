/*
 * The simulation on the page of a block: `<figure class="sim" data-block="timer"></figure>`. It draws the block as the app does,
 * with something real on its pins, and runs it as the board does: a pass every 10 ms. What a block does is in block-models.js, the
 * examples are in block-scenes.js, the names of the pins and settings in the page itself (`#block-names`, made by
 * tools/docs-api.py from the block's descriptor).
 *
 * A scene:
 *   kind, set        the model and its settings; the tools and pins of the same id change them
 *   v                what the tools and the pins have at the start
 *   tools            controls above the block: its settings, and what is not a pin
 *   en, ins          the control of the enable, and [id, control] for each input; no control: `text(w)`
 *   outs             [id, how to show it]
 *   enable(w), inputs(w)   what the block gets, when it is not simply the values of those controls
 *   after(w, did)    what follows from a pass: the lamp, the motor, the room
 *   picture          what the outputs do (block-scenes.js, `pictures`)
 *   lanes            [name, value(w), low, high, marks(w)] over time; without low and high it is true / false
 *   variants         a scene for each operation of a device block, over the one it is in
 *
 * What is said of one operation alone stands in the caption in `<span data-for="brake coast">`.
 *
 * `w` is the world: v (the controls), out, eno, now, dt (seconds a pass), and what `after` keeps in it.
 * A plain script like tree.js, so it also runs from the disk.
 */
(() => {
  const PASS_MS = 10
  /** What a chart shows, in ms. */
  const WINDOW = 10000
  /** A pulse lasts one pass; its light is left on this long, or nobody would see it. */
  const SEEN_MS = 160
  const SVG = 'http://www.w3.org/2000/svg'

  const el = (tag, attributes = {}, ...children) => {
    const node = document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(name, value)
    node.append(...children.filter((child) => child !== undefined))
    return node
  }

  /* ---- controls: each is a function of the world, its id and its name; it returns its element ---- */

  /** On while it is pressed. */
  const hold = (label) => (w, id) => {
    const button = el('button', { type: 'button', class: 'sim-press', 'aria-pressed': 'false' }, label)
    const put = (on) => { w.v[id] = on; button.setAttribute('aria-pressed', String(on)) }
    button.addEventListener('pointerdown', (event) => { button.setPointerCapture(event.pointerId); put(true) })
    for (const type of ['pointerup', 'pointercancel', 'blur']) button.addEventListener(type, () => put(false))
    button.addEventListener('keydown', (event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); put(true) } })
    button.addEventListener('keyup', () => put(false))
    w.v[id] ??= false
    return button
  }

  const onOff = (label) => (w, id) => {
    const button = el('button', { type: 'button', class: 'sim-switch', role: 'switch', 'aria-checked': String(!!w.v[id]) }, el('i'), label)
    button.addEventListener('click', () => { w.v[id] = !w.v[id]; button.setAttribute('aria-checked', String(w.v[id])) })
    w.v[id] ??= false
    return button
  }

  const slide = (label, min, max, step = 1, show = (v) => String(v)) => (w, id) => {
    const range = el('input', { type: 'range', min, max, step, value: w.v[id], 'aria-label': label })
    const now = el('output', {}, show(w.v[id]))
    range.addEventListener('input', () => { w.v[id] = Number(range.value); now.textContent = show(w.v[id]) })
    return el('label', { class: 'sim-slide' }, el('span', {}, label), range, now)
  }

  /** `options`: [[value, label], ...], or the id of a setting whose options the descriptor has. */
  const pick = (label, options) => (w, id) => {
    const all = Array.isArray(options) ? options : w.names.options[options ?? id].map((name, value) => [value, name])
    const buttons = all.map(([value, name]) => {
      const button = el('button', { type: 'button', 'aria-pressed': String(w.v[id] === value) }, name)
      button.addEventListener('click', () => {
        w.v[id] = value
        buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)))
        w.picked?.(id)
      })
      return button
    })
    return el('div', { class: 'sim-pick', role: 'group', 'aria-label': label }, el('span', {}, label), ...buttons)
  }

  /** What stands on a pin and is no control. */
  const text = (of) => (w) => {
    const shown = el('span', { class: 'sim-text' })
    w.draws.push(() => { const now = of(w); if (shown.textContent !== now) shown.textContent = now })
    return shown
  }

  /* ---- the chart ---- */

  const lane = (w, [name, value, low, high, marks]) => {
    const isFlag = low === undefined
    const height = isFlag ? 34 : 70
    const drawing = document.createElementNS(SVG, 'svg')
    drawing.setAttribute('viewBox', `0 0 1000 ${height}`)
    drawing.setAttribute('preserveAspectRatio', 'none')
    drawing.setAttribute('aria-hidden', 'true')
    const path = (kind) => {
      const node = document.createElementNS(SVG, 'path')
      node.setAttribute('class', kind)
      drawing.append(node)
      return node
    }
    const [lines, line] = [path('sim-mark'), path(isFlag ? 'sim-flag' : 'sim-number')]
    const points = []
    let isNew = true
    const y = (v) => (isFlag ? (v ? 6 : height - 5) : height - 5 - (Math.min(high, Math.max(low, v)) - low) / (high - low) * (height - 11))
    const now = el('output')
    return {
      parts: [el('span', {}, name), drawing, now],
      record() {
        const v = isFlag ? !!value(w) : value(w)
        const last = points.at(-1)
        if (last && last[1] === v) { last[2] = w.now; return }
        // A step stays a step: the old value lasts until the pass before.
        points.push([w.now, v, w.now])
        while (points.length > 1 && points[1][0] < w.now - WINDOW) { points.shift(); isNew = false }
      },
      draw() {
        const x = (t) => Math.max(0, 1000 - (w.now - t) / WINDOW * 1000).toFixed(1)
        // Before the start it was as it is at first; a pulse of the first pass came out of nothing.
        const [first] = points
        const pulsed = isFlag && isNew && points.length > 1 && first[1] && first[0] === first[2]
        const all = [...(pulsed ? [[first[0], false, first[0]]] : []), ...points].map(([from, v, to], i) => `${isNew && i === 0 ? 0 : x(from)} ${y(v).toFixed(1)}H${x(to)}`)
        line.setAttribute('d', all.length ? `M${isFlag ? all.map((p, i) => (i ? `H${p.split(' ')[0]}V${p.split(' ')[1]}` : p)).join('') : all.join('L')}` : '')
        lines.setAttribute('d', (marks?.(w) ?? []).filter(Number.isFinite).map((v) => `M0 ${y(v).toFixed(1)}H1000`).join(''))
        const v = points.at(-1)?.[1]
        now.textContent = isFlag || v === undefined ? '' : String(Math.round(v * 10) / 10)
      },
    }
  }

  /* ---- the figure ---- */

  const build = (figure, names, base, chosen) => {
    const caption = figure.querySelector('figcaption')
    const parts = caption ? [...caption.querySelectorAll('[data-for]')] : []
    const variants = base.variants && Object.keys(base.variants)
    const variant = variants && (chosen ?? variants[0])
    const scene = variant ? { ...base, ...base.variants[variant] } : base
    for (const part of parts) part.hidden = !part.dataset.for.split(' ').includes(variant)
    // A block with one operation has no choice of it.
    const pins = { ...names.pins, ...(variant ? names.variants?.[variant] : Object.values(names.variants ?? {})[0])?.pins }
    const w = { names, now: 1000, dt: PASS_MS / 1000, eno: false, lit: -SEEN_MS, draws: [], ...structuredClone({ v: scene.v ?? {}, ...scene.world }) }
    const block = RUNIT_BLOCKS.make(scene.kind, { ...scene.set }, { ...structuredClone(scene.start ?? {}) })
    Object.assign(w, { out: block.out, set: block.settings })
    w.helper = (() => { const made = {}; return (kind, set, en, inputs) => (made[kind] ??= RUNIT_BLOCKS.make(kind, set)).run(en, inputs, w.now) })()

    const settings = el('div', { class: 'sim-tools' })
    if (variants) {
      w.v.variant = variant
      settings.append(pick('Operation', variants.map((id) => [id, names.variants?.[id]?.alias ?? id]))(w, 'variant'))
      w.picked = (id) => { if (id === 'variant') build(figure, names, base, w.v.variant) }
    }
    for (const [id, control] of scene.tools ?? []) settings.append(control(w, id))

    // The block, a row for each pair of pins; its enable and enable-out are the first.
    const board = el('div', { class: `sim-board cat-${names.category}` })
    const rows = Math.max(scene.ins?.length ?? 0, scene.outs?.length ?? 0)
    const wires = []
    const wire = (side, isOn) => { const node = el('i', { class: `sim-wire is-${side}` }); wires.push([node, isOn]); return node }
    const place = (node, column, row) => { node.style.gridArea = `${row} / ${column}`; board.append(node) }
    const frame = el('div', { class: 'sim-block' })
    frame.style.gridArea = `1 / 2 / ${rows + 3} / 3`
    board.append(frame)
    const title = el('strong', { class: 'sim-title' }, names.alias)
    if (variant) title.append(el('em', {}, names.variants?.[variant]?.alias ?? variant))
    place(title, 2, 1)

    const isTrue = (v) => typeof v === 'boolean' && v
    const pinRow = (row, input, output) => {
      if (input) {
        const [id, name, control, value] = input
        place(el('div', { class: 'sim-in' }, control ? control(w, id) : el('span', { class: 'sim-text' }, 'not wired: always on'), wire('in', () => isTrue(value()))), 1, row)
        input = name
      }
      if (output) {
        const [name, show, value, isPulse] = output
        const now = el('output', { class: 'sim-now' })
        if (isPulse) now.append(el('i', { class: 'sim-light' }))
        w.draws.push(() => {
          if (isPulse) now.firstChild.classList.toggle('is-on', value())
          else { const shown = show ? show(value(), w) : String(value()); if (now.textContent !== shown) now.textContent = shown }
        })
        place(el('div', { class: 'sim-out' }, wire('out', () => isTrue(value())), now), 3, row)
        output = name
      }
      place(el('div', { class: 'sim-pins' }, el('span', {}, input ?? ''), el('span', {}, output ?? '')), 2, row)
    }
    const flag = (value) => (value ? 'on' : 'off')
    pinRow(2, ['en', names.enable, scene.en, () => w.en], [names.eno, undefined, () => w.now - w.lit < SEEN_MS, true])
    for (let i = 0; i < rows; i++) {
      const [input, output] = [scene.ins?.[i], scene.outs?.[i]]
      pinRow(i + 3,
        input && [input[0], input[2] ?? pins[input[0]] ?? '', input[1], () => w.v[input[0]]],
        output && [output[2] ?? pins[output[0]] ?? '', output[1] ?? (typeof w.out[output[0]] === 'boolean' ? flag : undefined), () => w.out[output[0]] ?? 0])
    }
    if (scene.formula) {
      const line = el('code', { class: 'sim-formula' })
      frame.append(line)
      w.draws.push(() => { const shown = scene.formula(w); if (line.textContent !== shown) line.textContent = shown })
    }
    const pictures = [scene.picture ?? []].flat().map((picture) => {
      const box = el('div', { class: 'sim-picture' })
      box.innerHTML = picture.html
      w.draws.push(() => picture.draw(box, w))
      return box
    })
    const shown = el('div', { class: 'sim-pictures' }, ...pictures)
    const lanes = (scene.lanes ?? []).map((of) => lane(w, of))
    const chart = el('div', { class: 'sim-chart', role: 'img', 'aria-label': 'The last ten seconds' }, ...lanes.flatMap((one) => one.parts))

    figure.replaceChildren(...(settings.children.length ? [settings] : []), el('div', { class: 'sim-row' }, board, ...(pictures.length ? [shown] : [])), ...(lanes.length ? [chart] : []), ...(caption ? [caption] : []))

    const pass = () => {
      w.now += PASS_MS
      for (const id of Object.keys(block.settings)) if (id in w.v && !(scene.ins ?? []).some(([pin]) => pin === id)) block.settings[id] = w.v[id]
      w.en = scene.enable ? scene.enable(w) : scene.en ? !!w.v.en : true
      const did = block.run(w.en, scene.inputs ? scene.inputs(w) : Object.fromEntries((scene.ins ?? []).map(([id]) => [id, w.v[id]])), w.now)
      w.eno = did.eno
      if (did.eno) w.lit = w.now
      scene.after?.(w, did)
      for (const one of lanes) one.record()
    }
    const draw = () => {
      for (const one of w.draws) one()
      for (const [node, isOn] of wires) node.classList.toggle('is-on', isOn())
      for (const one of lanes) one.draw()
    }

    // It runs only while it is seen; what was lost meanwhile is not caught up.
    figure.stop?.()
    let [frameId, before, left, seen] = [0, performance.now(), 0, true]
    const step = (now) => {
      left += Math.min(100, now - before)
      before = now
      for (; left >= PASS_MS; left -= PASS_MS) pass()
      draw()
      frameId = seen ? requestAnimationFrame(step) : 0
    }
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      if (seen && !frameId) { before = performance.now(); frameId = requestAnimationFrame(step) }
    })
    watch.observe(figure)
    frameId = requestAnimationFrame(step)
    figure.stop = () => { watch.disconnect(); cancelAnimationFrame(frameId) }
  }

  globalThis.RUNIT_SIM = { hold, onOff, slide, pick, text }

  addEventListener('DOMContentLoaded', () => {
    const names = document.getElementById('block-names')
    for (const figure of document.querySelectorAll('figure.sim')) {
      const scene = globalThis.RUNIT_SCENES?.[figure.dataset.block]
      if (scene && names) build(figure, JSON.parse(names.textContent), scene)
    }
  })
})()
