/*
 * What the blocks of a program do, for the simulations on their pages (block-sim.js): the C of runit-esp/components/vm/vm_blocks
 * said again in JavaScript, and compared with it pass by pass by tools/docs-blocks.py. No drawing here.
 *
 *   const timer = RUNIT_BLOCKS.make('timer', { mode: 0, pt: 500 })
 *   timer.run(true, { reset: false }, now)      one pass at `now` ms: { eno, out, ... }
 *
 * The settings and pins have the ids of the block's descriptor (block_*.json). An output a pass does not write keeps its value.
 * A plain script like tree.js, so it also runs from the disk.
 */
(() => {
  const f32 = Math.fround
  /** What a unit of time is in ms, by the number of the unit. */
  const UNIT_MS = [1, 1000, 60000, 3600000]
  const held = (value, low, high) => Math.min(high, Math.max(low, value))
  const roundAway = (value) => Math.sign(value) * Math.round(Math.abs(value))
  const setOr = (value, setting) => (value === undefined ? setting : value)

  /** The formulas' own machine: a code is a list of names, those of vm_expr_core.h, and what stands behind IN and K. */
  const FLOAT_OPS = {
    ADD: (a, b) => a + b, SUB: (a, b) => a - b, MUL: (a, b) => a * b, DIV: (a, b) => a / b,
    MIN: Math.min, MAX: Math.max, HYPOT: Math.hypot,
    LT: (a, b) => +(a < b), LE: (a, b) => +(a <= b), GT: (a, b) => +(a > b), GE: (a, b) => +(a >= b), EQ: (a, b) => +(a === b), NE: (a, b) => +(a !== b),
    AND: (a, b) => +(a !== 0 && b !== 0), OR: (a, b) => +(a !== 0 || b !== 0),
  }
  const BIT_OPS = {
    AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b,
    SHL: (a, b) => (b < 32 ? a << b : 0), SHR: (a, b) => (b < 32 ? a >>> b : 0),
  }
  /** The formulas of the pages: how each reads, and its code. */
  const FORMULAS = {
    float: {
      hot: { text: 'temp > 28', inputs: 1, code: ['IN', 0, 'K', 0, 'GT'], consts: [28] },
      hot_closed: { text: 'temp > 28 and window == 0', inputs: 2, code: ['IN', 0, 'K', 0, 'GT', 'IN', 1, 'K', 1, 'EQ', 'AND'], consts: [28, 0] },
      fahrenheit: { text: 'a * 1.8 + 32', inputs: 1, code: ['IN', 0, 'K', 0, 'MUL', 'K', 1, 'ADD'], consts: [1.8, 32] },
      average: { text: '(a + b) / 2', inputs: 2, code: ['IN', 0, 'IN', 1, 'ADD', 'K', 0, 'DIV'], consts: [2] },
      larger: { text: 'max(a, b)', inputs: 2, code: ['IN', 0, 'IN', 1, 'MAX'] },
    },
    bits: {
      low: { text: 'a & 15', inputs: 1, code: ['IN', 0, 'K', 0, 'AND'], consts: [15] },
      right: { text: 'a >> 4', inputs: 1, code: ['IN', 0, 'K', 0, 'SHR'], consts: [4] },
      flip: { text: 'a ^ 255', inputs: 1, code: ['IN', 0, 'K', 0, 'XOR'], consts: [255] },
      raise: { text: 'a | 1', inputs: 1, code: ['IN', 0, 'K', 0, 'OR'], consts: [1] },
    },
  }
  const formula = ({ code, consts = [] }, inputs, ops, asNumber) => {
    const stack = []
    for (let at = 0; at < code.length; at++) {
      if (code[at] === 'IN') stack.push(asNumber(Number(inputs[code[++at]])))
      else if (code[at] === 'K') stack.push(asNumber(consts[code[++at]]))
      else {
        const [b, a] = [stack.pop(), stack.pop()]
        stack.push(asNumber(ops[code[at]](a, b)))
      }
    }
    return stack[0]
  }

  const CURVES = [
    (t) => t,
    (t) => Math.log10(1 + 9 * t),
    (t) => (10 ** t - 1) / 9,
    (t) => t * t,
    Math.sqrt,
    (t) => t * t * (3 - 2 * t),
  ]

  /** Runs once each time the enable turns on, also on the first pass. */
  const rises = (s, en, first) => {
    const rose = en && (first || !s.before)
    s.before = en
    return rose
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

  /** A block that talks to a device. `act`: change (a setting), edge (an action) or read. What goes to the device is `sent`. */
  const device = (s, set, en, value, first, idles) => {
    const rose = rises(s, en, first)
    if (first) s.again = true
    if (!en) {
      const idle = s.sent !== undefined && !s.idled && set.idle
      if (idle) { s.idled = true; s.sent = undefined }
      return { eno: false, ...(idle ? { sent: { idle } } : {}) }
    }
    s.idled = false
    if (set.act === 'read') return { eno: true, read: true }
    if (set.act === 'edge') {
      if (rose) s.sent = value ?? true
      return { eno: rose, ...(rose ? { sent: { value } } : {}) }
    }
    const goes = s.again || s.sent === undefined || !same(s.sent, value)
    if (goes) { s.sent = value; s.again = false }
    return { eno: true, ...(goes ? { sent: { value } } : {}) }
  }

  /** (state, settings, enable, inputs, now in ms, outputs so far, whether it is the first pass) => what the pass did */
  const MODELS = {
    edge(s, { edge_type = 0 }, en) {
      const rising = s.before === false && en
      const falling = s.before === true && !en
      s.before = en
      return { eno: [rising, falling, rising || falling][edge_type] }
    },

    latch(s, { mode = 0 }, en, { reset = false }) {
      s.on = mode === 1 ? !reset && (en || !!s.on) : en || (!!s.on && !reset)
      return { eno: s.on }
    },

    toggle(s, _set, en, { reset = false }) {
      const pressed = s.before === false && en
      s.on = !reset && !!s.on !== pressed
      s.before = en
      return { eno: s.on }
    },

    threshold(s, set, en, { signal, on_at, off_at }) {
      const [on, off] = [setOr(on_at, set.on_at), setOr(off_at, set.off_at)]
      if (!en) return { eno: (s.on = false) }
      const limit = s.on ? off : on
      s.on = on >= off ? signal >= limit : signal <= limit
      return { eno: s.on }
    },

    on_change(s, _set, en, { value }) {
      if (!en) return { eno: false }
      const look = JSON.stringify(value)
      const changed = s.look !== undefined && s.look !== look
      s.look = look
      return { eno: changed }
    },

    counter(s, set, en, { up = false, down = false, reset = false, load = false, pv }, _now, out) {
      const { min = 0, max = 2147483647, wrap = false } = set
      const preset = setOr(pv, setOr(set.pv, 10))
      const step = +(up && !s.up) - +(down && !s.down)
      Object.assign(s, { up, down })
      if (!en) return { eno: false }
      let cv = held(out.cv ?? 0, min, max)
      if (reset) cv = min
      else if (load) cv = held(preset, min, max)
      else {
        cv += step
        if (cv > max) cv = wrap ? min : max
        if (cv < min) cv = wrap ? max : min
      }
      return { eno: true, out: { cv, qu: cv >= preset, qd: cv <= min } }
    },

    increment(_s, { step = 1, dir = 0 }, en, { variable, by }) {
      if (!en) return { eno: false }
      const change = roundAway(setOr(by, step)) * (dir === 1 ? -1 : 1)
      return { eno: true, out: { variable: held(variable + change, -2147483648, 2147483647) } }
    },

    expr: (_s, set, en, inputs) => (en ? { eno: true, out: { result: formula(set.formula, inputs, FLOAT_OPS, f32) } } : { eno: false }),
    expr_bit: (_s, set, en, inputs) => (en ? { eno: true, out: { result: formula(set.formula, inputs, BIT_OPS, (n) => n >>> 0) } } : { eno: false }),

    if(_s, set, en, inputs) {
      const yes = en && formula(set.formula, inputs, FLOAT_OPS, f32) !== 0
      return { eno: en, out: { yes, no: en && !yes } }
    },

    switch(_s, { cases }, en, { selector }) {
      const value = typeof selector === 'string' ? selector : roundAway(selector)
      const taken = en ? cases.indexOf(value) : -1
      return { eno: taken >= 0, out: Object.fromEntries(cases.map((_, i) => [i, i === taken])) }
    },

    for(_s, set, en, { start, end, step }) {
      if (!en) return { eno: false, turns: [] }
      const { op = 0, cmp = 0, max_turns = 100 } = set
      const [last, by] = [setOr(end, setOr(set.end, 10)), setOr(step, setOr(set.step, 1))]
      const goes = [(i) => i < last, (i) => i <= last, (i) => i > last, (i) => i >= last][cmp]
      const next = [(i) => i + by, (i) => i - by, (i) => i * by, (i) => i / by][op]
      const turns = []
      let capped = false
      for (let i = setOr(start, setOr(set.start, 0)); goes(i); i = f32(next(i))) {
        if (turns.length >= max_turns) { capped = true; break }
        turns.push(i)
      }
      return { eno: !capped, turns, capped, out: turns.length ? { index: turns.at(-1) } : {} }
    },

    iterate(_s, { max_turns = 100 }, en, { array }) {
      const turns = en ? array.slice(0, max_turns).map((item, index) => ({ index, item })) : []
      return { eno: turns.length > 0 && array.length <= max_turns, turns, capped: en && array.length > max_turns, out: turns.length ? turns.at(-1) : {} }
    },

    map(_s, set, en, { x }) {
      if (!en) return { eno: false }
      const { in_min = 0, in_max = 100, out_min = 0, out_max = 100, clamp = true, curve = 0 } = set
      let t = (x - in_min) / (in_max - in_min)
      if (clamp || curve !== 0) t = held(t, 0, 1)
      return { eno: true, out: { y: out_min + CURVES[curve](t) * (out_max - out_min) } }
    },

    ramp(s, set, en, inputs, now, out, first) {
      if (!en || first) s.last = now
      if (!en) return { eno: false }
      const target = f32(setOr(inputs.target, set.target))
      const shown = f32(out.value ?? 0)
      if (shown !== s.value) s.value = shown
      const rate = target > s.value ? setOr(inputs.up, setOr(set.up, 10)) : setOr(inputs.down, setOr(set.down, 10))
      const step = f32(Math.max(rate, 0) * f32((now - s.last) / 1000))
      const far = f32(target - s.value)
      const next = step >= Math.abs(far) ? target : f32(s.value + Math.sign(far) * step)
      if (next !== s.value || step === 0 || next === target) s.last = now
      s.value = next
      return { eno: true, out: { value: next, reached: next === target } }
    },

    random(s, { min = 0, max = 100, whole = 0, once = 0 }, en, _inputs, _now, _out, first, chance = Math.random) {
      const rose = rises(s, en, first)
      if (!en || (once && !rose)) return { eno: false }
      const low = Math.ceil(min)
      return { eno: true, out: { y: whole ? low + Math.floor(chance() * (Math.floor(max) - low + 1)) : min + (max - min) * chance() } }
    },

    set(_s, { value }, en, { source }) {
      return en ? { eno: true, out: { destination: setOr(source, value) } } : { eno: false }
    },

    /** A new tree only when the shape is another one; else the copy it has is filled again. */
    clone(s, _set, en, { source }) {
      if (!en) return { eno: false }
      const shapeOf = (v) => (v !== null && typeof v === 'object' ? Object.entries(v).map(([k, of]) => [k, shapeOf(of)]) : typeof v)
      const shape = JSON.stringify(shapeOf(source))
      const built = shape !== s.shape
      s.shape = shape
      return { eno: true, built, out: { cell: structuredClone(source) } }
    },

    /** `{0}` in the text is input 0, shown with so many decimals. */
    text(_s, { template, decimals = [] }, en, inputs) {
      if (!en) return { eno: false }
      const shown = (v, i) => (v === undefined ? '--' : typeof v === 'number' ? v.toFixed(decimals[i] ?? 0) : String(v))
      return { eno: true, out: { text: template.replace(/\{(\d)\}/g, (_, i) => shown(inputs[i], i)) } }
    },

    periodic(s, set, en, { period }, now) {
      const every = setOr(period, set.period) * UNIT_MS[set.time_base ?? 0]
      if (!en || every === 0) { s.next = undefined; return { eno: false } }
      if (s.next === undefined) { s.next = now + every; return { eno: true } }
      if (now < s.next) return { eno: false }
      s.next += every
      if (s.next <= now) s.next += (Math.floor((now - s.next) / every) + 1) * every
      return { eno: true }
    },

    timer(s, set, en, { preset, reset = false }, now, _out, first) {
      const { mode = 0, time_base = 0 } = set
      const pt = setOr(preset, set.pt)
      const unit = UNIT_MS[time_base]
      const over = () => now - s.start >= pt * unit
      const passed = () => (over() ? pt : Math.floor((now - s.start) / unit))
      const start = () => Object.assign(s, { running: true, start: now })
      let [q, elapsed] = [false, 0]
      if (reset) s.running = false
      else if (mode % 3 === 0) {
        if (!en) s.running = false
        else if (!s.running) start()
        else elapsed = passed()
        q = en && elapsed >= pt
      } else if (mode % 3 === 1) {
        if (en) { s.running = false; q = true }
        else if (!first && s.before) { start(); q = pt > 0 }
        else if (s.running) { elapsed = passed(); q = !over(); s.running = q }
        else elapsed = pt
      } else if (!first && !s.before && en && !s.running) { start(); q = pt > 0 }
      else if (s.running) { elapsed = passed(); q = !over(); s.running = q }
      s.before = en
      return { eno: mode >= 3 ? !q : q, out: { elapsed } }
    },

    /** `inputs.unix`: the clock of the board in seconds, 0 when nobody has set it; `inputs.up`: ms since its start. */
    clock(_s, { offset_min = 0, unit = 1 }, en, { unix, up }) {
      if (!en) return { eno: false }
      const time = unix ? unix + offset_min * 60 : 0
      const of = (value) => (time > 0 ? Math.floor(value) : 0)
      return {
        eno: unix > 0,
        out: { time, uptime: Math.floor(up / UNIT_MS[unit]), hour: of((time / 3600) % 24), minute: of((time / 60) % 60), weekday: of(((Math.floor(time / 86400) + 3) % 7) + 1) },
      }
    },

    action(s, _set, en, _inputs, _now, _out, first) {
      return { eno: rises(s, en, first) }
    },

    /** `mode`: 0 shows a screen, 1 shows an element while on, 2 hides it while on. */
    show_screen(s, { mode = 0 }, en, _inputs, _now, _out, first) {
      if (mode === 0) return { eno: rises(s, en, first), out: {} }
      const asked = first || s.before !== en
      s.before = en
      return { eno: asked, out: { visible: en === (mode === 1) } }
    },

    /** `mode`: 0 when run, 1 also when the value changes. `inputs.offline`: nobody takes it: the first is lost, the second waits.
     *  `gap`: the least ms between two messages of a changing value. */
    send(s, { mode = 0, gap = 0 }, en, { value, offline = false }, now, _out, first) {
      const rose = rises(s, en, first)
      if (mode === 0) return rose && !offline ? { eno: true, message: value } : { eno: false }
      if (!en) return { eno: false }
      if (rose) s.due = true
      else if (now - s.tried < gap) return { eno: false }
      if (!s.due && same(s.sent, value)) return { eno: false }
      const goes = !offline
      s.tried = now
      if (goes) Object.assign(s, { due: false, sent: value })
      return { eno: goes, ...(goes ? { message: value } : {}) }
    },

    /** `inputs.arrived`: the messages, or the events, that came since the last pass. */
    receive(_s, _set, en, { arrived }) {
      return en && arrived.length ? { eno: true, out: { message: arrived.at(-1) } } : { eno: false }
    },

    /** All blocks of a device: see `device`. */
    device: (s, set, en, inputs, _now, _out, first) => device(s, set, en, inputs.value, first),
  }

  /** A block of a kind with its settings, which may be changed while it runs. */
  const make = (kind, settings = {}, outputs = {}) => {
    const block = {
      settings, out: outputs, state: {}, first: true,
      run(en, inputs = {}, now = 0) {
        const did = MODELS[kind](block.state, block.settings, en, inputs, now, block.out, block.first)
        block.first = false
        Object.assign(block.out, did.out)
        return { ...did, out: block.out }
      },
    }
    return block
  }

  globalThis.RUNIT_BLOCKS = { make, UNIT_MS, CURVES, FORMULAS }
})()
