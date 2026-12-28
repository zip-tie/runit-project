// The cases tools/docs-blocks.py compares with the C: each a block with its settings, what its pins have on every pass, and what
// the model (docs/architecture/block-models.js) says comes out. Prints them as JSON.
import '../docs/architecture/block-models.js'

const PASSES = 160
const PASS_MS = 10

/** The same numbers on every run. */
const chances = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** A true / false pin that turns now and then; a number pin that takes one of `values`. */
const flag = (id, turns = 0.15, more = {}) => ({ id, type: 'B', values: [false, true], turns, ...more })
const number = (id, values, turns = 0.2, type = 'F') => ({ id, type, values, turns })
const EN = flag('en')

const fields = (set) => Object.entries(set).map(([name, value]) => `.${name} = ${+value}`).join(', ')
const struct = (name, set) => ({ code: `static ${name} st;\n  st = (${name}){${fields(set)}};`, state: '&st', size: 'sizeof st' })
const formulaState = ({ code, consts = [] }, prefix, bits) => ({
  code: [
    'static expr_t e;',
    `const uint8_t code[] = {${code.map((c) => (typeof c === 'number' ? c : `${prefix}_${c}`)).join(', ')}};`,
    `const vm_expr_k_t consts[] = {${(consts.length ? consts : [0]).map((c) => (bits ? `{.u = ${c}u}` : `{.f = ${c.toFixed(4)}f}`)).join(', ')}};`,
    `expr(&e, consts, ${consts.length}, code, sizeof code);`,
  ].join('\n  '),
  state: 'e.bytes', size: 'e.len',
})

const cases = []
const add = (name, kind, type, settings, { state, en = EN, inputs = [], outs = [], start = {}, count } = {}) => {
  const chance = chances(cases.length + 1)
  const block = RUNIT_BLOCKS.make(kind, settings, { ...start })
  const pins = [en, ...inputs]
  const now = Object.fromEntries(pins.map((pin) => [pin.id, pin.values[0]]))
  const passes = []
  const total = {}
  for (let pass = 0; pass < PASSES; pass++) {
    for (const pin of pins) if (chance() < pin.turns) now[pin.id] = pin.values[Math.floor(chance() * pin.values.length)]
    const { en: enable, ...rest } = now
    if (start.variable !== undefined) rest.variable = block.out.variable
    const did = block.run(enable, rest, 1000 + pass * PASS_MS)
    for (const [id, add] of Object.entries(count?.(did, settings) ?? {})) total[id] = (total[id] ?? 0) + add
    passes.push({ pins: pins.map((pin) => +now[pin.id]), eno: +did.eno, outs: outs.map(({ id, type }) => { const v = id in total ? total[id] : did.out[id]; return type === 'STR' ? v ?? '' : +(v ?? start[id] ?? 0) }) })
  }
  cases.push({ name, type, ...(state ?? {}), inputs, en, outs, passes })
}

for (const edge_type of [0, 1, 2]) add(`edge_${edge_type}`, 'edge', 'EDGE', { edge_type }, { state: struct('vm_block_edge_data_t', { edge_type }) })
for (const mode of [0, 1]) add(`latch_${mode}`, 'latch', 'LATCH', { mode }, { state: struct('vm_block_latch_data_t', { mode }), inputs: [flag('reset')] })
add('toggle', 'toggle', 'TOGGLE', {}, { state: struct('vm_block_toggle_data_t', { flags: 0 }), inputs: [flag('reset', 0.05)] })
for (const mode of [0, 1, 2, 3, 4, 5]) {
  const set = { mode, time_base: 0, pt: 70 }
  add(`timer_${mode}`, 'timer', 'TIMER', set, { state: struct('vm_block_timer_data_t', set), en: flag('en', 0.12), inputs: [number('preset', [70, 40, 0], 0.03, 'U32'), flag('reset', 0.04)], outs: [{ id: 'elapsed', type: 'U32' }] })
}
add('periodic', 'periodic', 'PERIODIC', { period: 50, time_base: 0 }, { state: struct('vm_block_periodic_data_t', { period: 50, time_base: 0 }), en: flag('en', 0.05), inputs: [number('period', [50, 30, 0], 0.05, 'U32')] })
add('ramp', 'ramp', 'RAMP', { target: 0, up: 40, down: 90 }, { state: struct('vm_block_ramp_data_t', { target: 0, up: 40, down: 90 }), inputs: [number('target', [0, 5, -3, 20], 0.08)], outs: [{ id: 'value', type: 'F' }, { id: 'reached', type: 'B' }] })
for (const [on_at, off_at] of [[28, 25], [18, 21]]) add(`threshold_${on_at}`, 'threshold', 'THRESHOLD', { on_at, off_at }, { state: struct('vm_block_threshold_data_t', { on_at, off_at }), inputs: [number('signal', [15, 18, 20, 21, 24, 25, 26, 28, 30])] })
for (const wrap of [0, 1]) {
  const set = { pv: 3, min: 0, max: 5 }
  add(`counter_${wrap}`, 'counter', 'COUNTER', { ...set, wrap: !!wrap }, { state: struct('vm_block_counter_data_t', { ...set, flags: wrap }), inputs: [flag('up', 0.5), flag('down', 0.2), flag('reset', 0.02), flag('load', 0.02)], outs: [{ id: 'cv', type: 'I32' }, { id: 'qu', type: 'B' }, { id: 'qd', type: 'B' }] })
}
for (const dir of [0, 1]) add(`increment_${dir}`, 'increment', 'INCREMENT', { step: 2.5, dir }, { state: struct('vm_block_increment_data_t', { step: 2.5, dir }), start: { variable: 7 }, outs: [{ id: 'variable', type: 'I32', in: true }] })
add('on_change', 'on_change', 'ON_CHANGE', {}, { state: struct('vm_block_on_change_data_t', { from: 0 }), inputs: [number('value', [1, 2, 3])] })
for (const curve of [0, 1, 2, 3, 4, 5]) for (const clamp of [true, false]) {
  const set = { in_min: 0, in_max: 4095, out_min: 180, out_max: 0, clamp, curve }
  add(`map_${curve}_${+clamp}`, 'map', 'MAP', set, { state: struct('vm_block_map_data_t', set), inputs: [number('x', [0, 500, 2048, 4095, 5000, -100], 0.5)], outs: [{ id: 'y', type: 'F' }] })
}
const NUMBERS = [0, 1, 26, 30.5, -4]
for (const [name, formula] of Object.entries(RUNIT_BLOCKS.FORMULAS.float)) {
  const state = formulaState(formula, 'VM_EXPR')
  const inputs = [0, 1, 2].slice(0, formula.inputs).map((id) => number(id, NUMBERS))
  add(`expr_${name}`, 'expr', 'EXPR', { formula }, { state, inputs, outs: [{ id: 'result', type: 'F' }] })
  add(`if_${name}`, 'if', 'IF', { formula }, { state, inputs, outs: [{ id: 'yes', type: 'B' }, { id: 'no', type: 'B' }] })
}
for (const [name, formula] of Object.entries(RUNIT_BLOCKS.FORMULAS.bits)) {
  add(`bits_${name}`, 'expr_bit', 'EXPR_BIT', { formula }, { state: formulaState(formula, 'VM_BIT', true), inputs: [number(0, [0, 1, 0xF0, 0xA5, 0xFF], 0.3, 'U32')], outs: [{ id: 'result', type: 'U32' }] })
}
add('switch', 'switch', 'SWITCH', { cases: [0, 1, 5] }, {
  state: { code: 'static const struct { vm_block_switch_data_t head; int32_t value[3]; } st = {{0}, {0, 1, 5}};', state: '&st', size: 'sizeof st' },
  inputs: [number('selector', [0, 1, 5, 3, 0.6, 1.4])], outs: [0, 1, 2].map((id) => ({ id, type: 'B' })),
})
const turns = (did) => ({ turns: did.turns.length })
for (const set of [{ start: 0, end: 5, step: 1, op: 0, cmp: 0, max_turns: 100 }, { start: 10, end: 1, step: 2, op: 1, cmp: 3, max_turns: 100 }, { start: 1, end: 100, step: 2, op: 2, cmp: 1, max_turns: 5 }]) {
  const { start, end, step, ...rest } = set
  add(`for_${end}`, 'for', 'FOR', set, { state: struct('vm_for_code_t', { k_start: start, k_end: end, k_step: step, ...rest }), en: flag('en', set.max_turns < 10 ? 0 : 0.3, set.max_turns < 10 ? { values: [true] } : {}), outs: [{ id: 'index', type: 'F' }, { id: 'turns', type: 'F', body: true }], count: turns })
}
add('text', 'text', 'TEXT', { template: 'Temp: {0} °C, {1}', decimals: [1, 0] }, {
  state: { code: 'static uint8_t st[64] __attribute__((aligned(4)));\n  static const vm_block_text_slot_t slots[2] = {{.decimals = 1}, {.decimals = 0}};\n  const uint16_t size = text_state(st, slots, 2, "Temp: \\xFF \\xC2\\xB0" "C, \\xFF");', state: 'st', size: 'size' },
  inputs: [number(0, [21.46, -3, 100.04]), number(1, [7, 12], 0.2, 'I32')], outs: [{ id: 'text', type: 'STR' }],
})
add('set', 'set', 'SET', { value: 20 }, { state: struct('vm_block_set_data_t', { value: 20 }), outs: [{ id: 'destination', type: 'F', in: true, at: 1 }] })
add('action', 'action', 'ACTION', {}, { state: struct('vm_block_action_data_t', { action_id: 7 }), outs: [{ id: 'runs', c: 's_actions' }], count: (did) => ({ runs: +did.eno }) })
add('show_screen', 'show_screen', 'SHOW_SCREEN', { mode: 0 }, { state: struct('vm_block_show_screen_data_t', { id: 3, mode: 0 }), outs: [{ id: 'shows', c: 's_shows' }], count: (did) => ({ shows: +did.eno }) })
for (const mode of [1, 2]) add(`show_element_${mode}`, 'show_screen', 'SHOW_SCREEN', { mode }, { state: struct('vm_block_show_screen_data_t', { id: 3, mode }), outs: [{ id: 'visible', c: 's_visible' }] })
for (const [mode, gap] of [[0, 0], [1, 0], [1, 50]]) {
  add(`send_${mode}_${gap}`, 'send', 'MQTT_SEND', { mode, gap }, {
    state: struct('vm_message_send_data_t', { channel: 16, mode, gap_ms: gap }), inputs: [number('value', [1, 2, 3], 0.1), flag('offline', 0.1, { poke: 's_mqtt_offline' })],
    outs: [{ id: 'sent', c: 's_mqtt_tx_count' }], count: (did) => ({ sent: +did.eno }),
  })
}
add('device_change', 'device', 'HBRIDGE', { act: 'change', idle: 'coast' }, {
  state: { code: 'mk_bridge();\n  static vm_block_device_data_t st;\n  st = (vm_block_device_data_t){.device_id = BRIDGE, .dir = CMD_DIR_WRITE, .op = CONTRACT_HBRIDGE_OP_DRIVE, .idle_op = CONTRACT_HBRIDGE_OP_COAST};', state: '&st', size: 'sizeof st', after: 'rm_bridge();' },
  inputs: [number('channel', [0], 0, 'I32'), number('value', [0, 40, 80], 0.1)],
  outs: [{ id: 'sent', c: 's_drives' }, { id: 'idles', c: 's_coasts' }], count: (did) => ({ sent: +(!!did.sent && !did.sent.idle), idles: +!!did.sent?.idle }),
})
add('device_edge', 'device', 'HBRIDGE', { act: 'edge' }, {
  state: { code: 'mk_bridge();\n  static vm_block_device_data_t st;\n  st = (vm_block_device_data_t){.device_id = BRIDGE, .dir = CMD_DIR_WRITE, .op = CONTRACT_HBRIDGE_OP_COAST};', state: '&st', size: 'sizeof st', after: 'rm_bridge();' },
  outs: [{ id: 'sent', c: 's_coasts' }], count: (did) => ({ sent: +!!did.sent }),
})

const clock = RUNIT_BLOCKS.make('clock', { offset_min: 60 })
const times = [0, 1, 86399, 951782400, 1767225599, 1798761600].map((unix) => { const { out } = clock.run(true, { unix, up: 0 }); return [unix, out.time, out.hour, out.minute, out.weekday] })

process.stdout.write(JSON.stringify({ cases, times }))
