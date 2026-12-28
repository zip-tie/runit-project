/*
 * The examples of the block pages, one for each block by the id of its descriptor (block_*.json): what stands on its pins and what
 * its outputs drive. block-sim.js says what a scene is made of and runs it. A plain script like tree.js.
 */
(() => {
  const { hold, onOff, slide, pick, text } = RUNIT_SIM
  const { FORMULAS, CURVES } = RUNIT_BLOCKS

  /* ---- how a value reads ---- */
  const whole = (v) => String(Math.round(v))
  const fixed = (digits, unit = '') => (v) => `${Number(v).toFixed(digits)}${unit}`
  const [celsius, percent, seconds, volts, amps] = [fixed(1, ' °C'), fixed(0, ' %'), fixed(1, ' s'), fixed(1, ' V'), fixed(2, ' A')]
  const degrees = fixed(0, '°')
  const towards = (from, to, most) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), most)
  const json = (value) => JSON.stringify(value).replaceAll('":', '": ').replaceAll(',"', ', "')

  /* ---- pictures: `html` once, `draw` on every frame ---- */

  const svg = (width, height, body, label) => `<svg viewBox="0 0 ${width} ${height}" style="max-width:${width}px" role="img" aria-label="${label}">${body}</svg>`
  /** `all`: [name, on(w) from 0 to 1, colour]. */
  const lamps = (...all) => ({
    html: svg(all.length * 96, 104, all.map(([name, , colour], i) => `<g style="--lit:${colour ?? '#ffd34d'}" transform="translate(${i * 96 + 48} 42)"><circle class="glow" r="36"/><circle class="part" r="20"/><circle class="light" r="20"/><text y="56">${name}</text></g>`).join(''), 'Lamps'),
    draw: (box, w) => box.querySelectorAll('g').forEach((g, i) => g.style.setProperty('--on', Number(all[i][1](w)))),
  })
  /** `speed(w)`: percent, a minus turns it back. */
  const motor = (name, speed, note = () => '') => ({
    html: svg(170, 150, `<circle class="part" cx="85" cy="64" r="54"/><g class="turns"><path class="blade" d="M85 64C70 40 74 20 90 18 104 26 100 46 85 64ZM85 64C113 63 129 75 123 90 109 97 94 84 85 64ZM85 64C72 89 53 96 43 84 43 68 62 62 85 64Z"/></g><circle class="hub" cx="85" cy="64" r="7"/><text x="85" y="138"></text>`, name),
    draw(box, w) {
      const now = speed(w)
      const last = box.last ?? w.now
      box.last = w.now
      box.angle = ((box.angle ?? 0) + now * 7.2 * (w.now - last) / 1000) % 360
      box.querySelector('.turns').setAttribute('transform', `rotate(${box.angle.toFixed(1)} 85 64)`)
      box.querySelector('text').textContent = [name, note(w)].filter(Boolean).join(': ')
    },
  })
  const servo = (angle, note = (w) => degrees(angle(w))) => ({
    html: svg(180, 150, '<path class="mark" d="M20 92A70 70 0 0 1 160 92"/><rect class="part" x="52" y="68" width="76" height="52" rx="5"/><g class="turns"><path class="horn" d="M84 92L87 28Q90 23 93 28L96 92Z"/></g><circle class="hub" cx="90" cy="92" r="8"/><text x="90" y="142"></text>', 'A servo'),
    draw(box, w) {
      box.querySelector('.turns').setAttribute('transform', `rotate(${(angle(w) - 90).toFixed(1)} 90 92)`)
      box.querySelector('text').textContent = note(w)
    },
  })
  const LEDS = 12
  /** `colours(w)`: [red, green, blue] of each LED, 0 to 255. */
  const strip = (colours) => ({
    html: svg(300, 50, `<rect class="part" x="1" y="6" width="298" height="34" rx="6"/>${Array.from({ length: LEDS }, (_, i) => `<rect class="led" x="${10 + i * 24}" y="15" width="16" height="16" rx="3"/>`).join('')}`, 'A strip of LEDs'),
    draw(box, w) {
      const now = colours(w)
      box.querySelectorAll('.led').forEach((led, i) => {
        const [r, g, b] = now[i] ?? [0, 0, 0]
        // A real LED looks bright already at a little current.
        const seen = (v) => Math.round(40 + 215 * Math.sqrt(v / 255))
        led.style.fill = r + g + b > 3 ? `rgb(${seen(r)} ${seen(g)} ${seen(b)})` : ''
      })
    },
  })
  /** Lines of text on a display, or messages in a window with a title. */
  const lines = (title, of, kind = 'display') => ({
    html: `<div class="sim-${kind}">${title ? `<b>${title}</b>` : ''}<pre></pre></div>`,
    draw(box, w) {
      const now = of(w).join('\n')
      const pre = box.querySelector('pre')
      if (pre.textContent !== now) pre.textContent = now
    },
  })
  const messages = (title, empty) => lines(title, (w) => (w.log.length ? w.log : [empty]), 'log')
  const tell = (w, line) => { w.log.unshift(line); w.log.length = Math.min(w.log.length, 5) }
  const bits = (...rows) => ({
    html: `<div class="sim-bits">${rows.map(([name]) => `<span>${name}</span>${'<i></i>'.repeat(8)}`).join('')}</div>`,
    draw: (box, w) => rows.forEach(([, of], row) => {
      for (let bit = 0; bit < 8; bit++) {
        const cell = box.firstChild.children[row * 9 + 8 - bit]
        const on = (of(w) >>> bit) & 1
        if (cell.textContent !== String(on)) { cell.textContent = on; cell.classList.toggle('is-on', !!on) }
      }
    }),
  })
  /** Items in a row, the one of the turn marked. */
  const cells = (name, items, at) => ({
    html: `<div class="sim-cells"><span>${name}</span><div></div></div>`,
    draw(box, w) {
      const row = box.firstChild.lastChild
      const now = items(w)
      while (row.children.length > now.length) row.lastChild.remove()
      while (row.children.length < now.length) row.append(document.createElement('i'))
      now.forEach((item, i) => {
        if (row.children[i].textContent !== String(item)) row.children[i].textContent = item
        row.children[i].classList.toggle('is-on', i === at(w))
      })
    },
  })

  const LAMP = '#ffd34d'
  const [RED, GREEN, BLUE] = ['#ff5f57', '#50d782', '#5aa9ff']
  const eno = (w) => w.eno

  /** A loop is over within one pass. Here its turns are shown one after another. */
  const TURN_MS = 450
  const looped = (w, did) => {
    if (did.turns.length || (w.en && !w.was)) Object.assign(w, { turns: did.turns, from: w.now })
    w.was = w.en
  }
  const turn = (w) => Math.min(Math.floor((w.now - (w.from ?? 0)) / TURN_MS), (w.turns?.length ?? 0) - 1)
  const showing = (w) => (w.turns && w.now - w.from < w.turns.length * TURN_MS ? turn(w) : -1)

  /* ---- a motor on a driver ---- */
  const DRIVE = { speed: 0, target: 0, way: 'drive' }
  const goesOn = (w) => {
    const rate = { drive: 220, brake: 500, coast: 28 }[w.way]
    w.speed = towards(w.speed, w.way === 'drive' ? w.target : 0, rate * w.dt)
  }
  const stops = (way) => (w, did) => {
    if (w.v.spin) Object.assign(w, { way: 'drive', target: 80 })
    if (did.sent) Object.assign(w, { way, target: 0 })
    goesOn(w)
  }
  const wayNote = (w) => (w.way === 'drive' ? percent(w.speed) : w.speed ? w.way : `${w.way}, stands`)
  const speedLane = ['Speed', (w) => w.speed, -100, 100, () => [0]]
  const motorAt = motor('Motor', (w) => w.speed, wayNote)
  const act = (kind) => ({ act: kind, idle: undefined })

  /* ---- a strip that shows what was sent last ---- */
  const hue = (at) => [0, 8, 4].map((shift) => {
    const k = (shift + (((at % 1) + 1) % 1) * 12) % 12
    return 255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  })
  const EFFECTS = [
    (at, _i, colour) => (at % 1 < 0.5 ? colour : [0, 0, 0]),
    (at, _i, colour) => colour.map((c) => c * (0.5 - 0.5 * Math.cos(at * 2 * Math.PI))),
    (at, i) => hue(i / LEDS - at),
    (at, i, colour) => ((((at * LEDS - i) % LEDS) + LEDS) % LEDS < LEDS / 4 ? colour : [0, 0, 0]),
    (at, i, colour) => {
      const head = (1 - Math.abs((((at % 1) + 1) % 1) * 2 - 1)) * (LEDS - 1)
      return colour.map((c) => c * Math.max(0, 1 - Math.abs(head - i) / 3))
    },
    (at, i, colour) => {
      const cycle = Math.floor(at)
      const chance = Math.abs(Math.sin((i + 1) * 91.7 + cycle * 47.3) * 437.5) % 1
      return colour.map((c) => (chance > 0.6 ? c * Math.sin((at % 1) * Math.PI) : 0))
    },
  ]
  const DARK = () => Array.from({ length: LEDS }, () => [0, 0, 0])
  const ledsNow = (w) => {
    const all = w.effect === undefined ? w.leds : w.leds.map((_, i) => EFFECTS[w.effect](w.phase, i, w.colour))
    return all.map((led) => led.map((c) => c * w.bright))
  }
  const STRIP = { leds: DARK(), bright: 1, phase: 0, colour: [0, 80, 255] }
  const RGB = [['red', slide('', 0, 255)], ['green', slide('', 0, 255)], ['blue', slide('', 0, 255)]]
  const rgb = (w) => [w.v.red, w.v.green, w.v.blue]
  const lit = (w, sent) => {
    if (sent?.idle) Object.assign(w, { effect: undefined, leds: DARK() })
    if (w.effect !== undefined) w.phase += w.cpm / 60 * w.dt
  }
  const ENABLED = onOff('Enabled')

  /* ---- something that draws a current ---- */
  const loadOf = (w) => ({ voltage: 12 - w.v.load * 0.2, current: w.v.load, power: (12 - w.v.load * 0.2) * w.v.load })
  const reads = (id, show, low, high) => ({
    set: act('read'), en: ENABLED, v: { en: true, load: 0.8 }, tools: [['load', slide('Load', 0, 2, 0.05, amps)]],
    outs: [[id, show]], start: { [id]: 0 }, inputs: () => ({}),
    after(w, did) { if (did.read) w.out[id] = loadOf(w)[id] },
    lanes: [['Reading', (w) => w.out[id], low, high]],
  })

  const rail = (w) => {
    const wanted = w.on ? w.set_v : 0
    w.volts = towards(w.volts, Math.min(wanted, w.limit * w.v.ohms), 60 * w.dt)
    w.current = w.volts / w.v.ohms
  }
  const RAIL = { volts: 0, current: 0, on: true, set_v: 9, limit: 2 }
  const railPicture = lines('Output', (w) => [`${w.volts.toFixed(1)} V   ${w.current.toFixed(2)} A`, w.on ? (w.current >= w.limit - 0.01 ? 'at the current limit' : 'on') : 'off'])
  const OHMS = ['ohms', slide('Load', 2, 30, 1, fixed(0, ' Ω'))]

  const oneButton = { en: hold('Press') }
  const TIME_MS = (v) => seconds(v / 1000)

  globalThis.RUNIT_SCENES = {
    /* ---- flow ---- */
    if: {
      kind: 'if', set: { formula: FORMULAS.float.hot }, start: { yes: false, no: false },
      v: { which: 'hot', temp: 24, window: false },
      tools: [['which', pick('Condition', [['hot', FORMULAS.float.hot.text], ['hot_closed', FORMULAS.float.hot_closed.text]])]],
      ins: [['temp', slide('', 15, 35, 0.5, celsius), 'temp'], ['window', onOff('Window open'), 'window']], outs: [['yes'], ['no']],
      formula: (w) => `if ${FORMULAS.float[w.v.which].text}`,
      inputs(w) { w.set.formula = FORMULAS.float[w.v.which]; return [w.v.temp, w.v.window] },
      picture: lamps(['Cooling', (w) => w.out.yes, BLUE], ['Rest', (w) => w.out.no, GREEN]),
    },
    switch: {
      kind: 'switch', set: { cases: [0, 1, 2] }, start: { 0: false, 1: false, 2: false }, v: { selector: 1 },
      ins: [['selector', pick('', [[0, '0'], [1, '1'], [2, '2'], [3, '3']])]], outs: [[0, undefined, 'Case 0'], [1, undefined, 'Case 1'], [2, undefined, 'Case 2']],
      picture: lamps(['Off', (w) => w.out[0], RED], ['Low', (w) => w.out[1], LAMP], ['High', (w) => w.out[2], GREEN]),
    },
    for: {
      kind: 'for', set: { start: 0, end: 6, step: 1, op: 0, cmp: 0, max_turns: 100 }, start: { index: 0 }, v: { start: 0, end: 6, step: 1 },
      en: hold('Run one pass'), ins: [['start', slide('', 0, 11)], ['end', slide('', 0, 12)], ['step', slide('', 1, 4)]], outs: [['index', (_, w) => (turn(w) >= 0 ? whole(w.turns[turn(w)]) : '0')]],
      enable(w) { const once = w.v.en && !w.pressed; w.pressed = w.v.en; return once },
      after: looped,
      picture: [
        strip((w) => Array.from({ length: LEDS }, (_, i) => ((w.turns ?? []).slice(0, turn(w) + 1).includes(i) ? [0, 160, 255] : [0, 0, 0]))),
        lines('', (w) => [w.turns ? `turn ${turn(w) + 1} of ${w.turns.length}` : 'not run yet'], 'note'),
      ],
    },
    iterate: {
      kind: 'iterate', set: { max_turns: 100 }, start: { index: 0, item: 0 }, v: { many: 5 },
      tools: [['many', slide('Items in the array', 0, 8)]],
      en: hold('Run one pass'), ins: [['array', text((w) => json([12, 7, 25, 18, 3, 9, 14, 6].slice(0, w.v.many)))]],
      outs: [['index', (_, w) => String(Math.max(0, turn(w)))], ['item', (_, w) => String(w.turns?.[turn(w)]?.item ?? 0)]],
      enable(w) { const once = w.v.en && !w.pressed; w.pressed = w.v.en; return once },
      inputs: (w) => ({ array: [12, 7, 25, 18, 3, 9, 14, 6].slice(0, w.v.many) }), after: looped,
      picture: [cells('Array', (w) => [12, 7, 25, 18, 3, 9, 14, 6].slice(0, w.v.many), showing),
        lines('', (w) => [`sum = ${(w.turns ?? []).slice(0, turn(w) + 1).reduce((sum, { item }) => sum + item, 0)}`], 'note')],
    },

    /* ---- logic ---- */
    edge: {
      kind: 'edge', set: { edge_type: 0 }, v: { edge_type: 0 }, world: { runs: 0, held: 0 }, tools: [['edge_type', pick('When the signal')]], ...oneButton,
      after(w, did) { w.runs += +did.eno; w.held += +w.en },
      picture: lines('', (w) => [`passes with the button on   ${w.held}`, `runs of what follows        ${w.runs}`], 'note'),
      lanes: [['Button', (w) => w.en], ['Pulse', eno]],
    },
    on_change: {
      kind: 'on_change', v: { value: 20 }, world: { runs: 0 }, ins: [['value', slide('', 0, 100, 5)]],
      after(w, did) { w.runs += +did.eno },
      picture: lines('', (w) => [`value now            ${w.v.value}`, `runs of what follows ${w.runs}`], 'note'),
      lanes: [['Value', (w) => w.v.value, 0, 100], ['Changed', eno]],
    },
    toggle: {
      kind: 'toggle', ...oneButton, ins: [['reset', hold('Reset')]],
      picture: lamps(['Lamp', eno]), lanes: [['Button', (w) => w.en], ['Lamp', eno]],
    },
    latch: {
      kind: 'latch', set: { mode: 0 }, v: { mode: 0 }, tools: [['mode', pick('Priority')]], en: hold('Alarm'), ins: [['reset', hold('Confirm')]],
      picture: lamps(['Siren', eno, RED]), lanes: [['Alarm', (w) => w.en], ['Confirm', (w) => w.v.reset], ['Siren', eno]],
    },
    threshold: {
      kind: 'threshold', set: { on_at: 28, off_at: 25 }, v: { base: 24, noisy: true, on_at: 28, off_at: 25 }, world: { signal: 24 },
      tools: [['noisy', onOff('The sensor is noisy')]],
      ins: [['base', slide('', 15, 35, 0.5, celsius), 'Signal'], ['on_at', slide('', 15, 35, 1, whole)], ['off_at', slide('', 15, 35, 1, whole)]],
      inputs(w) {
        if (w.now % 60 === 0) w.signal = w.v.base + (w.v.noisy ? (Math.random() - 0.5) * 2 : 0)
        return { signal: w.signal, on_at: w.v.on_at, off_at: w.v.off_at }
      },
      after(w, did) { w.speed = towards(w.speed ?? 0, did.eno ? 70 : 0, 90 * w.dt) },
      picture: motor('Fan', (w) => w.speed ?? 0, (w) => (w.eno ? 'on' : 'off')),
      lanes: [['Temperature', (w) => w.signal, 14, 36, (w) => [w.v.on_at, w.v.off_at]], ['Fan', eno]],
    },
    counter: {
      kind: 'counter', set: { pv: 5, min: 0, max: 8, wrap: false }, start: { cv: 0, qu: false }, v: { pv: 5, wrap: false },
      tools: [['pv', slide('Preset', 1, 8)], ['wrap', onOff('Wrap round')]],
      ins: [['up', hold('Car in')], ['down', hold('Car out')], ['reset', hold('Empty')]], outs: [['cv', whole], ['qu']],
      picture: [cells('Parking places', (w) => Array.from({ length: 8 }, (_, i) => (i < w.out.cv ? '●' : '')), () => -1), lamps(['Full', (w) => w.out.qu, RED])],
      lanes: [['Count', (w) => w.out.cv, 0, 8, (w) => [w.v.pv]], ['Reached', (w) => w.out.qu]],
    },

    /* ---- data ---- */
    expr: {
      kind: 'expr', set: { formula: FORMULAS.float.fahrenheit }, start: { result: 0 }, v: { which: 'fahrenheit', a: 21, b: 30 },
      tools: [['which', pick('Formula', ['fahrenheit', 'average', 'larger'].map((id) => [id, FORMULAS.float[id].text]))]],
      ins: [['a', slide('', 0, 100), 'a'], ['b', slide('', 0, 100), 'b']], outs: [['result', fixed(1)]],
      formula: (w) => `result = ${FORMULAS.float[w.v.which].text}`,
      inputs(w) { w.set.formula = FORMULAS.float[w.v.which]; return [w.v.a, w.v.b] },
      lanes: [['Result', (w) => w.out.result, 0, 212]],
    },
    map: {
      kind: 'map', set: { in_min: 0, in_max: 4095, out_min: 0, out_max: 180, clamp: true, curve: 0 }, start: { y: 0 }, v: { x: 1200, curve: 0 },
      tools: [['curve', pick('Curve')]], ins: [['x', slide('Knob', 0, 4095)]], outs: [['y', degrees]],
      after(w) { w.angle = towards(w.angle ?? 0, w.out.y, 400 * w.dt) },
      picture: [{
        html: svg(190, 150, '<path class="mark" d="M16 12V120H184"/><path class="curve" d=""/><circle class="dot" r="6"/><text x="100" y="142">0 to 4095</text><text x="42" y="14">180°</text>', 'The curve'),
        draw(box, w) {
          const at = (t) => `${(16 + t * 168).toFixed(1)} ${(120 - CURVES[w.v.curve](t) * 104).toFixed(1)}`
          if (box.curve !== w.v.curve) box.querySelector('.curve').setAttribute('d', `M${Array.from({ length: 41 }, (_, i) => at(i / 40)).join('L')}`)
          box.curve = w.v.curve
          box.querySelector('.dot').setAttribute('transform', `translate(${at(w.v.x / 4095)})`)
        },
      }, servo((w) => w.angle ?? 0)],
    },
    ramp: {
      kind: 'ramp', set: { target: 0, up: 25, down: 60 }, start: { value: 0, reached: false }, v: { target: 0, up: 25, down: 60 },
      ins: [['target', slide('', 0, 100, 1, percent)], ['up', slide('', 5, 100, 5)], ['down', slide('', 5, 100, 5)]], outs: [['value', percent], ['reached']],
      picture: motor('Motor', (w) => w.out.value, (w) => percent(w.out.value)),
      lanes: [['Target', (w) => w.v.target, 0, 100], ['Value', (w) => w.out.value, 0, 100], ['At target', (w) => w.out.reached]],
    },
    random: {
      kind: 'random', set: { min: 1, max: 6, whole: 1, once: 1 }, start: { y: 1 }, v: { whole: 1, once: 1 }, world: { log: [] },
      tools: [['whole', pick('Values')], ['once', pick('New value')]], en: hold('Throw'), outs: [['y', (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2))]],
      after(w, did) { if (did.eno && w.v.once) tell(w, Number.isInteger(w.out.y) ? `${w.out.y}` : w.out.y.toFixed(2)) },
      picture: messages('Last throws', 'none yet'), lanes: [['Y', (w) => w.out.y, 0, 7]],
    },
    expr_bit: {
      kind: 'expr_bit', set: { formula: FORMULAS.bits.low }, start: { result: 0 }, v: { which: 'low', a: 0xA5 },
      tools: [['which', pick('Formula', Object.entries(FORMULAS.bits).map(([id, of]) => [id, of.text]))]],
      ins: [['a', slide('', 0, 255), 'a']], outs: [['result', whole]],
      formula: (w) => `result = ${FORMULAS.bits[w.v.which].text}`,
      inputs(w) { w.set.formula = FORMULAS.bits[w.v.which]; return [w.v.a] },
      picture: bits(['a', (w) => w.v.a], ['result', (w) => w.out.result]),
    },
    set: {
      kind: 'set', set: { value: 20 }, start: { destination: 70 }, v: { value: 20, user: 70 }, tools: [['value', slide('Value', 0, 100, 5, percent)], ['user', slide('Brightness by hand', 0, 100, 1, percent)]],
      en: hold('Night'), ins: [['source', text(() => 'not wired: the constant')], ['destination', text((w) => `brightness = ${whole(w.out.destination)}`)]],
      inputs(w) { if (w.v.user !== w.user) { w.user = w.v.user; w.out.destination = w.user } return {} },
      picture: lamps(['Brightness', (w) => w.out.destination / 100]), lanes: [['Night', (w) => w.en], ['Brightness', (w) => w.out.destination, 0, 100]],
    },
    text: {
      kind: 'text', set: { template: 'Temp: {0} °C', decimals: [1] }, start: { text: '' }, v: { temp: 21.46, digits: 1 },
      tools: [['digits', pick('Decimals', [[0, '0'], [1, '1'], [2, '2']])]], ins: [['temp', slide('', 10, 40, 0.01, fixed(2)), 'temp']], outs: [['text', (v) => v || '--']],
      inputs(w) { w.set.decimals = [w.v.digits]; return [w.v.temp] },
      formula: () => 'Temp: {temp} °C', picture: lines('', (w) => ['Living room', w.out.text]),
    },
    increment: {
      kind: 'increment', set: { step: 5, dir: 0 }, start: { variable: 0 }, v: { through: 'edge', step: 5, dir: 0 },
      tools: [['through', pick('The button goes', [['edge', 'through Run once'], ['straight', 'straight to the block']])], ['dir', pick('Direction')]],
      en: hold('Volume'), ins: [['variable', text((w) => `volume = ${w.out.variable}`)], ['step', slide('', 1, 10)]],
      enable: (w) => { const once = w.helper('edge', {}, w.v.en).eno; return w.v.through === 'edge' ? once : w.v.en },
      inputs: (w) => ({ variable: w.out.variable, by: w.v.step }),
      after(w) { if (Math.abs(w.out.variable) > 9999) w.out.variable = 0 },
      picture: lines('', (w) => ['volume', String(w.out.variable)]), lanes: [['Enable', (w) => w.en], ['volume', (w) => w.out.variable, 0, 100]],
    },
    clone: {
      kind: 'clone', start: { cell: null }, v: { temp: 21, wind: false }, world: { note: 'no copy yet' },
      tools: [['temp', slide('temp', 10, 40)], ['wind', onOff('The message has wind too')]], en: hold('Keep a copy'),
      ins: [['source', text(() => 'last message')], ['cell', text(() => 'kept')]],
      inputs: (w) => ({ source: { temp: w.v.temp, hum: 48, ...(w.v.wind ? { wind: { speed: 5 } } : {}) } }),
      after(w, did) { if (did.eno && (did.built || !w.en)) w.note = 'a new tree was built'; else if (did.eno && !w.was) w.note = 'the same tree, filled again'; w.was = did.eno },
      picture: [
        lines('last message', (w) => JSON.stringify({ temp: w.v.temp, hum: 48, ...(w.v.wind ? { wind: { speed: 5 } } : {}) }, null, 2).split('\n'), 'log'),
        lines('kept', (w) => [...(w.out.cell ? JSON.stringify(w.out.cell, null, 2).split('\n') : ['empty']), '', w.note], 'log'),
      ],
    },

    /* ---- time ---- */
    periodic: {
      kind: 'periodic', set: { period: 1000, time_base: 0 }, v: { en: true, period: 1000 }, world: { runs: 0, on: false },
      en: ENABLED, ins: [['period', slide('', 200, 3000, 100, TIME_MS)]],
      after(w, did) { w.runs += +did.eno; if (did.eno) w.on = !w.on },
      picture: lamps(['Lamp', (w) => w.on]), lanes: [['Enabled', (w) => w.en], ['Tick', eno]],
    },
    timer: {
      kind: 'timer', set: { mode: 1, pt: 2000, time_base: 0 }, start: { elapsed: 0 }, v: { mode: 1, pt: 2000 }, tools: [['mode', pick('Mode')]],
      en: hold('Motion'), ins: [['pt', slide('', 0, 5000, 100, TIME_MS), 'Preset'], ['reset', hold('Reset')]], outs: [['elapsed', TIME_MS]],
      inputs: (w) => ({ preset: w.v.pt, reset: w.v.reset }),
      picture: lamps(['Light', eno]), lanes: [['Signal', (w) => w.en], ['Q', eno], ['Elapsed', (w) => w.out.elapsed / 1000, 0, 5, (w) => [w.v.pt / 1000]]],
    },
    clock: {
      kind: 'clock', set: { offset_min: 0, unit: 1 }, start: { time: 0, uptime: 0, hour: 0, minute: 0, weekday: 0 }, v: { known: true, offset_min: 60 },
      tools: [['offset_min', slide('Time zone', -720, 840, 15, (v) => `UTC ${v < 0 ? '−' : '+'}${Math.floor(Math.abs(v) / 60)}:${String(Math.abs(v) % 60).padStart(2, '0')}`)], ['known', onOff('The app has set the clock')]],
      outs: [['time', whole], ['uptime', fixed(0, ' s')], ['hour', whole], ['minute', whole], ['weekday', whole]],
      inputs: (w) => ({ unix: w.v.known ? Math.floor(Date.now() / 1000) : 0, up: w.now }),
      picture: lines('', (w) => [`${String(w.out.hour).padStart(2, '0')}:${String(w.out.minute).padStart(2, '0')}`, ['clock not set', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][w.out.weekday]]),
    },

    /* ---- devices ---- */
    sensor: {
      kind: 'device', set: act('read'), start: { value: 21 }, v: { room: 21, often: 'every' }, world: { room: 21 },
      tools: [['room', slide('The room', 10, 35, 0.5, celsius)], ['often', pick('Enable', [['pass', 'not wired'], ['every', 'Every 1 s']])]],
      en: text((w) => (w.v.often === 'pass' ? 'not wired: always on' : 'Every 1 s')), ins: [['channel', text(() => 'Temperature')]], outs: [['value', celsius]], inputs: () => ({}),
      enable: (w) => w.v.often === 'pass' || w.helper('periodic', { period: 1000 }, true).eno,
      after(w, did) { w.room = towards(w.room, w.v.room, 8 * w.dt); if (did.read) w.out.value = w.room },
      picture: lines('', (w) => ['Temperature', celsius(w.out.value)]), lanes: [['The room', (w) => w.room, 10, 35], ['Value', (w) => w.out.value, 10, 35], ['Read', eno]],
    },
    io: {
      kind: 'device', inputs: (w) => ({ value: w.v.value }), world: { pin: false, duty: 0 },
      variants: {
        set_level: {
          set: act('change'), v: { en: true, value: false }, en: ENABLED, ins: [['pin', text(() => 'GPIO 4')], ['value', onOff('High'), 'Level']],
          after(w, did) { if (did.sent) w.pin = did.sent.value }, picture: lamps(['LED on the pin', (w) => w.pin, RED]), lanes: [['Level wanted', (w) => w.v.value], ['The pin', (w) => w.pin]],
        },
        toggle: {
          set: act('edge'), ...oneButton, ins: [['pin', text(() => 'GPIO 4')]],
          after(w, did) { if (did.sent) w.pin = !w.pin }, picture: lamps(['LED on the pin', (w) => w.pin, RED]), lanes: [['Button', (w) => w.en], ['The pin', (w) => w.pin]],
        },
        get_level: {
          set: act('read'), start: { value: false }, tools: [['button', hold('The button on the pin')]], ins: [['pin', text(() => 'GPIO 0')]], outs: [['value', undefined, 'Level']],
          after(w, did) { if (did.read) w.out.value = !!w.v.button }, picture: lamps(['Lamp', (w) => w.out.value]), lanes: [['Level', (w) => w.out.value]],
        },
        set_pwm_duty: {
          set: act('change'), v: { en: true, value: 1000 }, en: ENABLED, ins: [['pin', text(() => 'GPIO 4')], ['value', slide('', 0, 4095), 'Duty']],
          after(w, did) { if (did.sent) w.duty = did.sent.value }, picture: lamps(['LED on the pin', (w) => Math.sqrt(w.duty / 4095), RED]), lanes: [['Duty', (w) => w.duty, 0, 4095]],
        },
        get_voltage: {
          set: act('read'), start: { value: 0 }, v: { knob: 1.2 }, tools: [['knob', slide('The knob on the pin', 0, 3.3, 0.01, fixed(2, ' V'))]], ins: [['pin', text(() => 'GPIO 1')]], outs: [['value', fixed(2, ' V'), 'Voltage']],
          after(w, did) { if (did.read) w.out.value = w.v.knob }, lanes: [['Voltage', (w) => w.out.value, 0, 3.3]],
        },
      },
    },
    hbridge: {
      kind: 'device', world: DRIVE, picture: motorAt,
      variants: {
        set_drive: {
          set: { act: 'change', idle: undefined }, v: { en: true, value: 60, off: undefined }, tools: [['off', pick('When disabled', [[undefined, 'Hold'], ['brake', 'Brake'], ['coast', 'Coast']])]],
          en: ENABLED, ins: [['channel', text(() => 'OUT1 + OUT2')], ['value', slide('', -100, 100, 1, percent), 'Drive']],
          inputs(w) { w.set.idle = w.v.off; return { value: w.v.value } },
          after(w, did) { if (did.sent) Object.assign(w, did.sent.idle ? { way: did.sent.idle, target: 0 } : { way: 'drive', target: did.sent.value }); goesOn(w) },
          lanes: [['Enabled', (w) => w.en], speedLane],
        },
        brake: { set: act('edge'), tools: [['spin', hold('Start the motor')]], en: hold('Stop'), ins: [['channel', text(() => 'OUT1 + OUT2')]], inputs: () => ({}), after: stops('brake'), lanes: [['Stop', (w) => w.en], speedLane] },
        coast: { set: act('edge'), tools: [['spin', hold('Start the motor')]], en: hold('Stop'), ins: [['channel', text(() => 'OUT1 + OUT2')]], inputs: () => ({}), after: stops('coast'), lanes: [['Stop', (w) => w.en], speedLane] },
        get_current: {
          set: act('read'), start: { current: 0 }, v: { load: 30 }, world: { ...DRIVE, target: 60 }, tools: [['load', slide('What the motor pulls', 0, 100, 1, percent)]],
          ins: [['channel', text(() => 'OUT1 + OUT2')]], outs: [['current', fixed(0, ' mA'), 'Current']], inputs: () => ({}),
          after(w, did) { w.target = 60 - w.v.load * 0.35; goesOn(w); if (did.read) w.out.current = 120 + w.v.load * 12 }, lanes: [['Current', (w) => w.out.current, 0, 1400]],
        },
      },
    },
    dc_motor: {
      kind: 'device', world: DRIVE, picture: motorAt,
      variants: {
        speed: {
          set: act('change'), v: { en: true, value: 60, ramp: 1500 }, tools: [['ramp', slide('Ramp up, a setting of the motor', 0, 4000, 100, TIME_MS)]],
          en: ENABLED, ins: [['value', slide('', -100, 100, 1, percent), 'Speed']],
          after(w, did) {
            if (did.sent) w.target = did.sent.value
            // Through stop, with a short pause there, when the direction changes.
            const back = w.speed * w.target < 0
            const goal = back ? 0 : w.target
            if (back) w.pause = w.now + 100
            if (!(w.speed === 0 && w.now < (w.pause ?? 0))) w.speed = towards(w.speed, goal, (Math.abs(goal) < Math.abs(w.speed) ? 500 : 100000 / Math.max(w.v.ramp, 1)) * w.dt)
          },
          lanes: [['Speed asked', (w) => w.v.value, -100, 100, () => [0]], speedLane],
        },
        stop: {
          set: act('edge'), tools: [['spin', hold('Start the motor')]], en: hold('Stop'), inputs: () => ({}),
          after(w, did) { if (w.v.spin) w.target = 80; if (did.sent) w.target = 0; w.speed = towards(w.speed, w.target, (w.target ? 200 : 80) * w.dt) }, lanes: [['Stop', (w) => w.en], speedLane],
        },
        brake: { set: act('edge'), tools: [['spin', hold('Start the motor')]], en: hold('Stop'), inputs: () => ({}), after: stops('brake'), lanes: [['Stop', (w) => w.en], speedLane] },
        coast: { set: act('edge'), tools: [['spin', hold('Start the motor')]], en: hold('Stop'), inputs: () => ({}), after: stops('coast'), lanes: [['Stop', (w) => w.en], speedLane] },
      },
    },
    servo: {
      kind: 'device', world: { angle: 90, target: 90, limp: false, trim: 0 }, picture: servo((w) => w.angle, (w) => (w.limp ? 'limp, no pulse' : degrees(w.angle))),
      variants: {
        position: {
          set: act('change'), v: { en: true, value: 40, off: undefined }, tools: [['off', pick('When disabled', [[undefined, 'Hold'], ['home', 'Go home'], ['release', 'Release']])]],
          en: ENABLED, ins: [['value', slide('', 0, 180, 1, degrees), 'Position']], inputs(w) { w.set.idle = w.v.off; return { value: w.v.value } },
          after(w, did) { if (did.sent) { w.limp = did.sent.idle === 'release'; if (!w.limp) w.target = did.sent.idle ? 90 : did.sent.value } if (!w.limp) w.angle = towards(w.angle, w.target, 300 * w.dt) },
          lanes: [['Enabled', (w) => w.en], ['Angle', (w) => w.angle, 0, 180]],
        },
        home: {
          set: act('edge'), tools: [['away', hold('Move it to 20°')]], en: hold('Go home'), inputs: () => ({}),
          after(w, did) { if (w.v.away) w.target = 20; if (did.sent) w.target = 90; w.angle = towards(w.angle, w.target, 300 * w.dt) }, lanes: [['Go home', (w) => w.en], ['Angle', (w) => w.angle, 0, 180]],
        },
        release: {
          set: act('edge'), tools: [['away', hold('Move it to 20°')], ['push', slide('Your hand on the arm', 0, 180, 1, degrees)]], v: { push: 90 }, en: hold('Release'), inputs: () => ({}),
          after(w, did) { if (w.v.away) Object.assign(w, { limp: false, target: 20 }); if (did.sent) w.limp = true; w.angle = towards(w.angle, w.limp ? w.v.push : w.target, 300 * w.dt) }, lanes: [['Release', (w) => w.en], ['Angle', (w) => w.angle, 0, 180]],
        },
        trim: {
          set: act('change'), v: { value: 0 }, tools: [['next', hold('Move it to 90°')]], ins: [['value', slide('', -30, 30, 1, degrees), 'Trim offset']],
          after(w, did) { if (did.sent) w.trim = did.sent.value; if (w.v.next) w.target = 90 + w.trim; w.angle = towards(w.angle, w.target, 300 * w.dt) }, lanes: [['Move', (w) => !!w.v.next], ['Angle', (w) => w.angle, 0, 180]],
        },
      },
    },
    led_strip: {
      kind: 'device', world: STRIP, picture: strip(ledsNow), en: ENABLED,
      variants: {
        color: { set: { act: 'change', idle: 'off' }, v: { en: true, red: 0, green: 80, blue: 255 }, ins: RGB, inputs: (w) => ({ value: rgb(w) }), after(w, did) { if (did.sent?.value) w.leds = DARK().map(() => did.sent.value); lit(w, did.sent) } },
        effect: {
          set: { act: 'change', idle: 'off' }, v: { en: true, effect: 2, speed: 30, red: 0, green: 80, blue: 255 },
          ins: [['effect', pick('', [[0, 'Blink'], [1, 'Breathe'], [2, 'Rainbow'], [3, 'Chase'], [4, 'Scanner'], [5, 'Twinkle']]), 'Effect'], ['speed', slide('', -120, 120, 1, fixed(0, ' /min')), 'Speed'], ...RGB],
          inputs: (w) => ({ value: [w.v.effect, w.v.speed, ...rgb(w)] }),
          after(w, did) { if (did.sent?.value) { const [effect, cpm, ...colour] = did.sent.value; Object.assign(w, { effect, cpm, colour }) } lit(w, did.sent) },
        },
        level: {
          set: { act: 'change', idle: 'off' }, v: { en: true, level: 60, red: 0, green: 200, blue: 60 }, ins: [['level', slide('', 0, 100, 1, percent), 'Level'], ...RGB], inputs: (w) => ({ value: [w.v.level, ...rgb(w)] }),
          after(w, did) { if (did.sent?.value) { const [level, ...colour] = did.sent.value; w.leds = DARK().map((off, i) => (i < Math.round(level / 100 * LEDS) ? colour : off)) } lit(w, did.sent) },
        },
        fill: {
          set: { act: 'change', idle: 'off' }, v: { en: true, first: 3, count: 4, red: 255, green: 120, blue: 0 }, ins: [['first', slide('', 0, 11), 'First LED'], ['count', slide('', 0, 12), 'LEDs'], ...RGB], inputs: (w) => ({ value: [w.v.first, w.v.count, ...rgb(w)] }),
          after(w, did) { if (did.sent?.value) { const [first, count, ...colour] = did.sent.value; w.leds = w.leds.map((led, i) => (i >= first && i < first + count ? colour : led)) } lit(w, did.sent) },
        },
        brightness: { set: act('change'), world: { ...STRIP, effect: 2, cpm: 20 }, v: { en: true, value: 50 }, ins: [['value', slide('', 0, 100, 1, percent), 'Brightness']], after(w, did) { if (did.sent) w.bright = did.sent.value / 100; lit(w) } },
        off: { set: act('edge'), world: { ...STRIP, effect: 2, cpm: 20 }, tools: [['again', hold('Start a rainbow')]], en: hold('Off'), inputs: () => ({}), after(w, did) { if (w.v.again) w.effect = 2; lit(w, did.sent && { idle: 'off' }) } },
      },
    },
    led_colors: {
      kind: 'device', set: { act: 'change', idle: 'off' }, world: { ...STRIP, sends: 0 }, v: { en: true, what: 'rainbow' }, en: ENABLED,
      tools: [['what', pick('The program writes', [['rainbow', 'a rainbow that moves'], ['runner', 'one light that runs'], ['still', 'nothing new']])]],
      ins: ['red', 'green', 'blue'].map((id, part) => [id, text((w) => `[${(w.arrays?.[part] ?? []).slice(0, 4).join(', ')}, …]`)]),
      inputs(w) {
        if (w.v.what !== 'still' || !w.arrays) {
          const at = w.now / 4000
          const leds = w.v.what === 'runner' ? DARK().map((off, i) => (i === Math.floor(w.now / 120) % LEDS ? [255, 90, 0] : off)) : DARK().map((_, i) => hue(i / LEDS - Math.floor(at * 60) / 60))
          w.arrays = [0, 1, 2].map((part) => leds.map((led) => Math.round(led[part])))
        }
        return { value: w.arrays }
      },
      after(w, did) { if (did.sent?.value) w.leds = w.leds.map((_, i) => did.sent.value.map((array) => array[i])); lit(w, did.sent); w.went = !!did.sent },
      picture: strip(ledsNow), lanes: [['Sent to the strip', (w) => w.went]],
    },
    power_monitor: {
      kind: 'device', ins: [['channel', text(() => 'Channel 1')]],
      variants: {
        get_voltage: reads('voltage', fixed(2, ' V'), 0, 14),
        get_current: reads('current', (v) => fixed(0, ' mA')(v * 1000), 0, 2),
        get_power: reads('power', (v) => fixed(0, ' mW')(v * 1000), 0, 25),
        set_alert: {
          set: act('change'), v: { value: 1200, load: 0.8 }, world: { log: [] }, tools: [['load', slide('Load', 0, 2, 0.05, amps)]],
          ins: [['channel', text(() => 'Channel 1')], ['value', slide('', 100, 2000, 50, fixed(0, ' mA')), 'Threshold']],
          after(w, did) {
            if (did.sent) w.limit = did.sent.value
            const over = w.v.load * 1000 > w.limit
            if (over && !w.over) tell(w, `over-current: ${Math.round(w.v.load * 1000)} mA`)
            w.over = over
          },
          picture: messages('Events', 'none yet'), lanes: [['Current', (w) => w.v.load * 1000, 0, 2000, (w) => [w.limit]]],
        },
      },
    },
    power_vreg: {
      kind: 'device', world: RAIL, picture: railPicture, lanes: [['Output', (w) => w.volts, 0, 21]],
      variants: {
        set_enable: { set: act('change'), v: { value: true, ohms: 10 }, tools: [OHMS], ins: [['value', onOff('On'), 'Output']], after(w, did) { if (did.sent) w.on = did.sent.value; rail(w) } },
        set_voltage: {
          set: act('change'), v: { en: true, value: 9, ohms: 10, off: undefined }, tools: [OHMS, ['off', pick('When disabled', [[undefined, 'Hold'], ['off', 'Switch off']])]], en: ENABLED, ins: [['value', slide('', 3, 20, 0.5, volts), 'Voltage']],
          inputs(w) { w.set.idle = w.v.off; return { value: w.v.value } },
          after(w, did) { if (did.sent) Object.assign(w, did.sent.idle ? { on: false } : { set_v: did.sent.value }); rail(w) },
        },
        set_current: { set: act('change'), v: { value: 1, ohms: 6 }, tools: [OHMS], ins: [['value', slide('', 0.2, 3, 0.1, amps), 'Current limit']], after(w, did) { if (did.sent) w.limit = did.sent.value; rail(w) } },
      },
    },
    tps55289: {
      kind: 'device', set: act('change'), v: { hiccup: true }, world: { volts: 9, off: 0 },
      tools: [['short', hold('Short the output')], ['again', hold('Switch the output on again')]], ins: [['hiccup', onOff('Hiccup restart'), 'Hiccup mode']],
      inputs: (w) => ({ value: w.v.hiccup }),
      after(w, did) {
        if (did.sent) w.hiccup = did.sent.value
        if (w.v.again) w.off = 0
        if (w.v.short && w.now >= w.off) Object.assign(w, { off: w.hiccup ? w.now + 760 : Infinity, volts: 0 })
        else if (w.now >= w.off) w.volts = towards(w.volts, 9, 40 * w.dt)
      },
      picture: lines('Output', (w) => [volts(w.volts), w.now < w.off ? (w.off === Infinity ? 'latched off' : 'off, tries again') : 'on']), lanes: [['Short', (w) => !!w.v.short], ['Output', (w) => w.volts, 0, 10]],
    },
    power_supply: {
      kind: 'device', world: { on: 0, from: 0 },
      variants: {
        select: {
          set: act('change'), v: { en: true, value: 1, off: undefined }, tools: [['off', pick('When disabled', [[undefined, 'Hold'], ['off', 'Switch off']])]], en: ENABLED, ins: [['value', pick('', [[0, 'Off'], [1, 'Source A'], [2, 'Source B']]), 'Source']],
          inputs(w) { w.set.idle = w.v.off; return { value: w.v.value } },
          after(w, did) { if (did.sent) Object.assign(w, { next: did.sent.value ?? 0, on: 0, from: w.now + 300 }); if (w.now >= w.from) w.on = w.next },
          picture: lamps(['A: battery', (w) => w.on === 1, GREEN], ['B: mains', (w) => w.on === 2, BLUE], ['Load', (w) => w.on > 0]), lanes: [['A on', (w) => w.on === 1], ['B on', (w) => w.on === 2]],
        },
        get_source: {
          set: act('read'), start: { value: 0 }, v: { is: 1 }, tools: [['is', pick('The mux is on', [[0, 'Off'], [1, 'Source A'], [2, 'Source B']])]], outs: [['value', whole, 'Source']], inputs: () => ({}),
          after(w, did) { if (did.read) w.out.value = w.v.is }, picture: lamps(['A: battery', (w) => w.out.value === 1, GREEN], ['B: mains', (w) => w.out.value === 2, BLUE]),
        },
      },
    },
    power_usb_pd: {
      kind: 'device',
      variants: {
        set_settings: {
          set: act('change'), v: { volt: 12, current: 2 }, world: { volts: 5 }, ins: [['volt', slide('', 5, 20, 1, volts), 'Voltage'], ['current', slide('', 0.5, 3, 0.5, amps), 'Current']],
          inputs: (w) => ({ value: [w.v.volt, w.v.current] }),
          after(w, did) { if (did.sent) w.asked = [5, 9, 15, 20].filter((offer) => offer <= did.sent.value[0]).at(-1); w.volts = towards(w.volts, w.asked, 40 * w.dt) },
          picture: [cells('The charger offers, in volts', () => [5, 9, 15, 20], (w) => [5, 9, 15, 20].indexOf(w.asked)), lines('Output', (w) => [volts(w.volts)])], lanes: [['Output', (w) => w.volts, 0, 21, (w) => [w.v.volt]]],
        },
        get_limits: {
          set: act('read'), start: { volt: 0, current: 0 }, v: { charger: 20 }, tools: [['charger', pick('Charger', [[9, '18 W phone'], [20, '65 W laptop']])]], outs: [['volt', volts, 'Voltage'], ['current', (v) => fixed(0, ' mA')(v * 1000), 'Current']], inputs: () => ({}),
          after(w, did) { if (did.read) Object.assign(w.out, w.v.charger === 9 ? { volt: 9, current: 2 } : { volt: 20, current: 3.25 }) },
        },
      },
    },
    drv8962: {
      kind: 'device', world: { ...DRIVE, target: 70, current: 0 }, picture: motorAt,
      variants: {
        set_current_limit: {
          set: act('change'), v: { value: 1.5 }, tools: [['block', hold('Block the motor by hand')]], ins: [['value', slide('', 0.5, 4, 0.1, amps), 'Current limit']],
          after(w, did) { if (did.sent) w.limit = did.sent.value; w.target = w.v.block ? 0 : 70; w.speed = towards(w.speed, w.target, (w.v.block ? 700 : 150) * w.dt); w.current = Math.min(w.limit, 0.4 + (70 - w.speed) / 70 * 3) },
          lanes: [['Current', (w) => w.current, 0, 4, (w) => [w.limit]]],
        },
        clear_fault: {
          set: act('edge'), v: {}, tools: [['short', hold('Short the output')], ['drive', hold('Drive again')]], en: hold('Clear'), ins: [['channel', text(() => 'OUT1 + OUT2')]], inputs: () => ({}),
          after(w, did) { if (w.v.short && !w.fault) Object.assign(w, { fault: true, way: 'brake' }); if (did.sent && !w.v.short) w.fault = false; if (w.v.drive && !w.fault) w.way = 'drive'; goesOn(w) },
          picture: [motorAt, lamps(['Fault', (w) => !!w.fault, RED])], lanes: [['Fault', (w) => !!w.fault], ['Clear', (w) => w.en], speedLane],
        },
        get_fault: {
          set: act('read'), start: { fault: 0 }, tools: [['short', hold('Short the output')], ['clear', hold('Clear the fault')]], ins: [['channel', text(() => 'OUT1 + OUT2')]], outs: [['fault', whole, 'Fault']], inputs: () => ({}),
          after(w, did) { if (w.v.short) Object.assign(w, { fault: true, way: 'brake' }); else if (w.v.clear) Object.assign(w, { fault: false, way: 'drive' }); goesOn(w); if (did.read) w.out.fault = +!!w.fault }, lanes: [['Fault', (w) => w.out.fault === 1]],
        },
      },
    },

    /* ---- system ---- */
    action: {
      kind: 'action', world: { log: [], runs: 0 }, ...oneButton, ins: [['action_id', text(() => 'Night mode'), 'Action']],
      after(w, did) { if (did.eno) { w.due = w.now + 60; w.runs += 1 } if (w.due && w.now >= w.due) { w.due = 0; tell(w, `run ${w.runs}: lamps 20 %, fan off`) } },
      picture: messages('Night mode, an action of the user', 'has not run'), lanes: [['Button', (w) => w.en], ['Queued', eno]],
    },
    on_event: {
      kind: 'receive', start: { value: 0 }, v: { filter: 'motor' }, world: { came: [] },
      tools: [['filter', pick('Event', [['motor', 'Over-current of the motor driver'], ['any', 'Any of any device']])], ['motor', hold('Overload the motor')], ['button', hold('Press the button')]],
      outs: [['value', whole]],
      inputs(w) {
        for (const id of ['motor', 'button']) { if (w.v[id] && !w[id]) w.came.push([id, id === 'motor' ? 3200 : 1]); w[id] = w.v[id] }
        const arrived = w.came.filter(([id]) => w.v.filter === 'any' || id === w.v.filter)
        w.any = w.came.length > 0
        w.came = []
        return { arrived: arrived.map(([, value]) => value) }
      },
      after(w, did) { if (did.eno) w.out.value = w.out.message },
      picture: lamps(['What follows', (w) => w.now - w.lit < 400]), lanes: [['Events of the board', (w) => w.any], ['Event', eno]],
    },
    show_screen: {
      kind: 'show_screen', start: { visible: false },
      variants: {
        screen: {
          set: { mode: 0 }, world: { screen: 'Home' }, tools: [['home', hold('Back to Home')]], en: hold('Menu'), ins: [['screen', text(() => 'Settings'), 'Screen']],
          after(w, did) { if (w.v.home) w.screen = 'Home'; if (did.eno) w.screen = 'Settings' }, picture: lines('', (w) => (w.screen === 'Home' ? ['Home', '21.5 °C'] : ['Settings', '> Wi-Fi'])), lanes: [['Menu', (w) => w.en], ['Shown', eno]],
        },
        element_on: { set: { mode: 1 }, en: onOff('Battery low'), ins: [['element', text(() => 'label "Low battery"'), 'Element']], picture: lines('', (w) => ['21.5 °C', w.out.visible ? 'Low battery' : '']), lanes: [['Battery low', (w) => w.en], ['Shown', eno]] },
        element_off: { set: { mode: 2 }, en: onOff('Connected'), ins: [['element', text(() => 'label "No Wi-Fi"'), 'Element']], picture: lines('', (w) => ['21.5 °C', w.out.visible ? 'No Wi-Fi' : '']), lanes: [['Connected', (w) => w.en], ['Shown', eno]] },
      },
    },
    ...Object.fromEntries([['mqtt_send', 'The broker is there', 'home/room'], ['ble_send', 'A phone listens', 'the phone']].map(([id, there, to]) => {
      const scene = {
        kind: 'send', v: { value: 21.5, there: true, gap: 500 }, world: { log: [] }, ins: [['value', slide('', 10, 40, 0.5, (v) => `temp = ${v}`)]],
        inputs: (w) => ({ value: w.v.value, offline: !w.v.there }), after(w, did) { if (did.eno) tell(w, json({ temp: did.message })) },
        picture: messages(`Messages to ${to}`, 'none yet'), lanes: [['Value', (w) => w.v.value, 10, 40], ['Sent', eno]],
      }
      return [id, {
        ...scene,
        variants: {
          run: { set: { mode: 0 }, tools: [['there', onOff(there)]], en: hold('Send now') },
          change: { set: { mode: 1, gap: 500 }, tools: [['gap', slide('At most every', 0, 2000, 100, TIME_MS)], ['there', onOff(there)]] },
        },
      }]
    })),
    ...Object.fromEntries([['mqtt_recv', 'to home/room/set'], ['ble_recv', 'from the phone']].map(([id, from]) => [id, {
      kind: 'receive', start: { message: '' }, v: { speed: 40, light: true }, world: { now_speed: 0 },
      tools: [['speed', slide('speed', 0, 100, 5)], ['light', onOff('light')], ['send', hold(`Send it ${from}`)]], outs: [['message', (v) => (v ? json(v) : 'none yet')]],
      inputs(w) { const once = w.v.send && !w.sending; w.sending = w.v.send; return { arrived: once ? [{ speed: w.v.speed, light: w.v.light }] : [] } },
      after(w) { w.now_speed = towards(w.now_speed, w.out.message.speed ?? 0, 100 * w.dt) },
      picture: [motor('Message.speed', (w) => w.now_speed, (w) => percent(w.out.message.speed ?? 0)), lamps(['Message.light', (w) => !!w.out.message.light])], lanes: [['Received', eno]],
    }])),
  }
})()
