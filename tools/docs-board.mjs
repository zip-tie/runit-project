/*
 * The drawing of a board in the architecture docs, made from the part the app shows on its canvas (runit-app/src/app/wiring/parts/), so
 * both show the same board: `<!-- board pcb -->` ... `<!-- /board -->` in an <svg> of a page, in mm. What is written round it is the page's.
 *
 *     node tools/docs-board.mjs [--check]
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { connectorSvg, pieceSvg, plateSvg } from '../runit-app/src/app/wiring/pieces.ts'

const PAGES = new URL('../docs/architecture/', import.meta.url)
const PARTS = new URL('../runit-app/src/app/wiring/parts/', import.meta.url)
const MARKED = /(<!-- board (\w+) -->\n)[\s\S]*?(<!-- \/board -->)/g

const boardSvg = (name) => {
  const { size, pcb, drawing, connectors } = JSON.parse(readFileSync(new URL(`part_board_${name}.json`, PARTS), 'utf8'))
  const pieces = drawing.map((item) => {
    if (typeof item === 'string') return item
    const { is, at, ...options } = item
    return pieceSvg(is, at, options)
  })
  const sockets = connectors.map(({ shape, side, x, y, dx, dy, pins }) => {
    const at = pins.map((_, i) => ({ x: x + i * dx, y: y + i * dy }))
    const metal = shape === 'header' ? at.map((p) => `<circle class="part-gold" cx="${+p.x.toFixed(2)}" cy="${+p.y.toFixed(2)}" r="0.5"/>`).join('') : ''
    return connectorSvg({ shape, side, at }) + metal
  })
  return [...(pcb ? [plateSvg(pcb, size.w, size.h)] : []), ...pieces, ...sockets].join('\n') + '\n'
}

const check = process.argv.includes('--check')
const stale = readdirSync(PAGES, { recursive: true }).filter((name) => name.endsWith('.html')).filter((name) => {
  const page = new URL(name.replaceAll('\\', '/'), PAGES)
  const text = readFileSync(page, 'utf8')
  const made = text.replace(MARKED, (_, open, board, close) => open + boardSvg(board) + close)
  if (made !== text && !check) writeFileSync(page, made)
  return made !== text
})
if (check && stale.length > 0) {
  console.error(`docs-board: not as the app draws it, run node tools/docs-board.mjs: ${stale.join(', ')}`)
  process.exit(1)
}
console.log(`docs-board: ${stale.length > 0 ? `written: ${stale.join(', ')}` : 'up to date'}`)
