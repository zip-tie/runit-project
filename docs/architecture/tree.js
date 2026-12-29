/*
 * The tree of the architecture docs, and what every page draws from it: the sidebar, the path above the title, the link to
 * the next page and the map on the start page. A new page or section is one entry here. A plain script, no modules and no
 * fetch, so the pages also open straight from the disk.
 *
 * An entry: `title`, `href` from this folder ("page.html" or "page.html#section"), and optionally `note` (a few words for
 * the map), `planned` (does not exist yet) and `children`.
 */
(() => {
  const TREE = {
    title: 'runIT',
    href: 'index.html',
    children: [
      {
        title: 'Hardware',
        href: 'hardware/index.html',
        note: 'the ESP32 and what is wired to it',
        children: [
          { title: 'runIT R1', href: 'hardware/board-r1.html' },
          { title: 'ESP32-S3 DevKit', href: 'hardware/devkit-s3.html' },
          { title: 'ESP32 DevKit', href: 'hardware/devkit-esp32.html' },
          { title: 'ESP-WROVER-KIT v4.1', href: 'hardware/wrover-kit.html' },
        ],
      },
      {
        title: 'Firmware',
        href: 'firmware/index.html',
        note: 'runit-esp, runs on the board',
        children: [
          { title: 'Terms', href: 'firmware/words.html' },
          { title: 'Startup (app)', href: 'firmware/app.html' },
          {
            title: 'vm',
            href: 'firmware/vm.html',
            children: [
              { title: 'Objects', href: 'firmware/vm-objects.html' },
              { title: 'Accessors', href: 'firmware/vm-accessors.html' },
              { title: 'JSON', href: 'firmware/vm-json.html' },
              {
                title: 'Blocks',
                href: 'firmware/blocks.html',
                children: [
                  {
                    title: 'Flow',
                    href: 'firmware/blocks.html#flow',
                    children: [
                      { title: 'If', href: 'firmware/block-if.html' },
                      { title: 'Switch', href: 'firmware/block-switch.html' },
                      { title: 'For', href: 'firmware/block-for.html' },
                      { title: 'Iterate over', href: 'firmware/block-iterate.html' },
                    ],
                  },
                  {
                    title: 'Logic',
                    href: 'firmware/blocks.html#logic',
                    children: [
                      { title: 'Run once', href: 'firmware/block-edge.html' },
                      { title: 'On change', href: 'firmware/block-on_change.html' },
                      { title: 'Toggle', href: 'firmware/block-toggle.html' },
                      { title: 'Latch', href: 'firmware/block-latch.html' },
                      { title: 'Threshold', href: 'firmware/block-threshold.html' },
                      { title: 'Counter', href: 'firmware/block-counter.html' },
                    ],
                  },
                  {
                    title: 'Data',
                    href: 'firmware/blocks.html#data',
                    children: [
                      { title: 'Expression', href: 'firmware/block-expr.html' },
                      { title: 'Map', href: 'firmware/block-map.html' },
                      { title: 'Ramp', href: 'firmware/block-ramp.html' },
                      { title: 'Random', href: 'firmware/block-random.html' },
                      { title: 'Bit expression', href: 'firmware/block-expr_bit.html' },
                      { title: 'Set', href: 'firmware/block-set.html' },
                      { title: 'Text', href: 'firmware/block-text.html' },
                      { title: 'Increment', href: 'firmware/block-increment.html' },
                      { title: 'Clone', href: 'firmware/block-clone.html' },
                    ],
                  },
                  {
                    title: 'Time',
                    href: 'firmware/blocks.html#time',
                    children: [
                      { title: 'Every', href: 'firmware/block-periodic.html' },
                      { title: 'Timer', href: 'firmware/block-timer.html' },
                      { title: 'Clock', href: 'firmware/block-clock.html' },
                    ],
                  },
                  {
                    title: 'Device',
                    href: 'firmware/blocks.html#device',
                    children: [
                      { title: 'Sensor', href: 'firmware/block-sensor.html' },
                      { title: 'IO pin', href: 'firmware/block-io.html' },
                      { title: 'Servo', href: 'firmware/block-servo.html' },
                      { title: 'DC motor', href: 'firmware/block-dc_motor.html' },
                      { title: 'Motor', href: 'firmware/block-hbridge.html' },
                      { title: 'DRV8962 motor driver', href: 'firmware/block-drv8962.html' },
                      { title: 'LED strip', href: 'firmware/block-led_strip.html' },
                      { title: 'Power monitor', href: 'firmware/block-power_monitor.html' },
                      { title: 'LED colours', href: 'firmware/block-led_colors.html' },
                      { title: 'Regulator', href: 'firmware/block-power_vreg.html' },
                      { title: 'TPS55289 protection', href: 'firmware/block-tps55289.html' },
                      { title: 'Power mux', href: 'firmware/block-power_supply.html' },
                      { title: 'USB-PD sink', href: 'firmware/block-power_usb_pd.html' },
                    ],
                  },
                  {
                    title: 'System',
                    href: 'firmware/blocks.html#system',
                    children: [
                      { title: 'Run action', href: 'firmware/block-action.html' },
                      { title: 'On event', href: 'firmware/block-on_event.html' },
                      { title: 'Show', href: 'firmware/block-show_screen.html' },
                      { title: 'MQTT send', href: 'firmware/block-mqtt_send.html' },
                      { title: 'MQTT receive', href: 'firmware/block-mqtt_recv.html' },
                      { title: 'Bluetooth send', href: 'firmware/block-ble_send.html' },
                      { title: 'Bluetooth receive', href: 'firmware/block-ble_recv.html' },
                    ],
                  },
                ],
              },
            ],
          },
          {
            title: 'providers',
            href: 'firmware/providers.html',
            children: [
              { title: 'Console provider', href: 'firmware/provider-console.html' },
              { title: 'UART provider', href: 'firmware/provider-uart.html' },
              { title: 'Bluetooth provider', href: 'firmware/provider-bluetooth.html' },
              { title: 'MQTT provider', href: 'firmware/provider-mqtt.html' },
              { title: 'Provider interface', href: 'firmware/provider-interface.html' },
            ],
          },
          {
            title: 'sys',
            href: 'firmware/sys.html',
            children: [
              { title: 'Device registry', href: 'firmware/device-registry.html' },
              { title: 'Board and start', href: 'firmware/board-start.html' },
              { title: 'Power manager', href: 'firmware/power.html' },
              { title: 'Screens', href: 'firmware/screens.html' },
              { title: 'Events', href: 'firmware/events.html' },
              { title: 'Log', href: 'firmware/log.html' },
              { title: 'Watches', href: 'firmware/watches.html' },
              { title: 'Safe state', href: 'firmware/safe-state.html' },
              { title: 'Reactions to errors', href: 'firmware/fault-policy.html' },
              { title: 'Actions', href: 'firmware/actions.html' },
              { title: 'Updates', href: 'firmware/updates.html' },
              { title: 'Sessions', href: 'firmware/sessions.html' },
              { title: 'Between boards', href: 'firmware/boards.html' },
              { title: 'Bluetooth', href: 'firmware/bluetooth.html' },
              { title: 'Wi-Fi', href: 'firmware/wifi.html' },
              { title: 'MQTT', href: 'firmware/mqtt.html' },
            ],
          },
          {
            title: 'core',
            href: 'firmware/core.html',
            children: [
              { title: 'Ready-made tools', href: 'firmware/core-tools.html' },
              { title: 'Data matrix', href: 'firmware/data-matrix.html' },
              { title: 'Router', href: 'firmware/router.html' },
              { title: 'Errors', href: 'firmware/errors.html' },
            ],
          },
          {
            title: 'Packages',
            href: 'firmware/packages.html',
            children: [
              { title: 'Write a package', href: 'firmware/package-write.html' },
            ],
          },
          { title: 'Testing', href: 'firmware/testing.html' },
        ],
      },
      {
        title: 'Devices',
        href: 'firmware/devices.html',
        note: 'what a board can use, and the drivers',
        children: [
          {
            title: 'Contracts',
            href: 'firmware/contracts.html',
            children: [
              { title: 'Pins', href: 'firmware/contract-io.html' },
              { title: 'H-bridge', href: 'firmware/contract-hbridge.html' },
              { title: 'I2C and SPI', href: 'firmware/contract-buses.html' },
              { title: 'UART', href: 'firmware/contract-uart.html' },
              { title: 'Sensor', href: 'firmware/contract-sensor.html' },
              { title: 'Display', href: 'firmware/contract-display.html' },
              { title: 'Power', href: 'firmware/contract-power.html' },
              { title: 'Event', href: 'firmware/contract-event.html' },
            ],
          },
          {
            title: 'Devices of the chip',
            href: 'firmware/chip-devices.html',
            children: [
              { title: 'Pins', href: 'firmware/chip-devices.html#pins' },
              { title: 'I2C', href: 'firmware/chip-devices.html#i2c' },
              { title: 'SPI', href: 'firmware/chip-devices.html#spi' },
              { title: 'UART', href: 'firmware/chip-devices.html#uart' },
              { title: 'LED strip', href: 'firmware/chip-devices.html#led' },
            ],
          },
          {
            title: 'External chips',
            href: 'firmware/external-chips.html',
            children: [
              { title: 'PWM expander', href: 'firmware/external-chips.html#pwm' },
              { title: 'I/O expander', href: 'firmware/external-chips.html#io' },
              { title: 'Motor driver', href: 'firmware/external-chips.html#motor-driver' },
              { title: 'Voltage meter', href: 'firmware/external-chips.html#voltage-meter' },
              { title: 'Voltage output', href: 'firmware/external-chips.html#voltage-output' },
            ],
          },
          {
            title: 'Sensors',
            href: 'firmware/sensors.html',
            children: [
              { title: 'Climate sensor', href: 'firmware/sensors.html#climate' },
              { title: 'Humidity sensor', href: 'firmware/sensors.html#humidity' },
              { title: 'Simple humidity sensor', href: 'firmware/sensors.html#simple-humidity' },
              { title: 'Thermometers', href: 'firmware/sensors.html#thermometers' },
              { title: 'Distance sensor', href: 'firmware/sensors.html#distance' },
            ],
          },
          {
            title: 'Power chips',
            href: 'firmware/power-chips.html',
            children: [
              { title: 'USB-C power chip', href: 'firmware/power-chips.html#usb-c' },
              { title: 'Regulator', href: 'firmware/power-chips.html#regulator' },
              { title: 'Power monitor', href: 'firmware/power-chips.html#monitor' },
              { title: 'Power switch', href: 'firmware/power-chips.html#switch' },
            ],
          },
          {
            title: 'Displays',
            href: 'firmware/displays.html',
            children: [
              { title: 'Colour display', href: 'firmware/displays.html#colour-display' },
            ],
          },
          {
            title: 'Virtual devices',
            href: 'firmware/virtual-devices.html',
            children: [
              { title: 'Servo', href: 'firmware/virtual-devices.html#servo' },
              { title: 'DC motor', href: 'firmware/virtual-devices.html#dc-motor' },
              { title: 'Test device', href: 'firmware/virtual-devices.html#test-device' },
            ],
          },
          { title: 'Device interface', href: 'firmware/device-interface.html' },
        ],
      },
      {
        title: 'Software',
        href: 'software/index.html',
        note: 'runs on a computer',
        children: [
          {
            title: 'runit-app',
            href: 'software/index.html#runit-app',
            children: [
              { title: 'app', href: 'software/index.html#app' },
              { title: 'ui', href: 'software/index.html#ui' },
              { title: 'backend', href: 'software/index.html#backend' },
              { title: 'engine', href: 'software/index.html#engine' },
            ],
          },
          { title: 'SDKs', href: 'software/index.html#sdk', planned: true },
        ],
      },
    ],
  }

  const ROOT = new URL('.', document.currentScript.src)
  const urlOf = (node) => new URL(node.href, ROOT)
  const pageOf = (url) => decodeURIComponent(url.pathname).replace(/\/$/, '/index.html')
  const HERE = pageOf(location)

  /** An element with its attributes and children; text is always set as text. */
  const el = (tag, attributes = {}, ...children) => {
    const node = document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
    node.append(...children)
    return node
  }

  const linkTo = (node) => {
    const link = el('a', { href: urlOf(node).href }, node.title)
    if (node.planned) link.append(' ', el('span', { class: 'planned' }, 'planned'))
    return link
  }

  /** The entries from the root to the page that is open. */
  const pathToHere = (node = TREE) => {
    if (!node.href.includes('#') && pageOf(urlOf(node)) === HERE) return [node]
    for (const child of node.children ?? []) {
      const rest = pathToHere(child)
      if (rest.length) return [node, ...rest]
    }
    return []
  }

  /** The pages in reading order: a page, then those below it. */
  const pagesOf = (node) => [...(node.href.includes('#') ? [] : [node]), ...(node.children ?? []).flatMap(pagesOf)]

  const path = pathToHere()

  const branch = (node) => {
    const item = el('li')
    if (!node.children) {
      item.append(linkTo(node))
      return item
    }
    const list = el('ul', {}, ...node.children.map(branch))
    const toggle = el('button', { type: 'button', class: 'toggle', 'aria-label': `${node.title}: show or hide what is in it` })
    const open = (isOpen) => {
      toggle.setAttribute('aria-expanded', String(isOpen))
      list.hidden = !isOpen
    }
    toggle.addEventListener('click', () => open(list.hidden))
    open(path.length < 2 || path.includes(node) || node.href.includes('#'))
    item.append(toggle, linkTo(node), list)
    return item
  }

  const drawSidebar = () => {
    const menu = el('button', { type: 'button', class: 'menu', 'aria-expanded': 'false', 'aria-controls': 'tree' }, 'Contents')
    const tree = el('nav', { id: 'tree', 'aria-label': 'Contents' },
      el('ul', {}, el('li', {}, linkTo({ ...TREE, title: 'Overview' })), ...TREE.children.map(branch)))
    const logo = el('a', { class: 'logo', href: new URL('../index.html', ROOT).href, 'aria-label': 'runIT website' },
      el('img', { src: new URL('../assets/logo.svg', ROOT).href, alt: '', width: '22', height: '22' }), 'run', el('span', {}, 'IT'))
    const search = el('script', { src: new URL('search.js', ROOT).href })
    const side = el('header', { class: 'side' }, el('div', { class: 'head' }, logo, themeButton(), menu), tree, search)
    const showMenu = (isOpen) => {
      side.classList.toggle('open', isOpen)
      menu.setAttribute('aria-expanded', String(isOpen))
    }
    menu.addEventListener('click', () => showMenu(!side.classList.contains('open')))
    tree.addEventListener('click', (event) => { if (event.target.closest('a')) showMenu(false) })
    document.body.prepend(side)

    const mark = () => {
      const current = [...tree.querySelectorAll('a')].filter((link) => pageOf(new URL(link.href)) === HERE)
      const chosen = current.find((link) => new URL(link.href).hash === location.hash) ?? current[0]
      for (const link of tree.querySelectorAll('a')) link.removeAttribute('aria-current')
      chosen?.setAttribute('aria-current', chosen === current[0] ? 'page' : 'location')
    }
    addEventListener('hashchange', mark)
    mark()
  }

  const drawPath = (main) => {
    if (path.length < 2) return
    const crumbs = path.slice(0, -1).map((node) => el('li', {}, linkTo(node)))
    main.prepend(el('nav', { class: 'path', 'aria-label': 'Path' }, el('ol', {}, ...crumbs)))
  }

  const drawNext = (main) => {
    const pages = pagesOf(TREE)
    const next = pages[pages.indexOf(path.at(-1)) + 1]
    if (next) main.append(el('p', { class: 'next' }, 'Next: ', linkTo(next)))
  }

  /** Two levels of a layer: with all of them the columns run into each other. */
  const mapList = (nodes, levels = 2) => el('ul', {}, ...nodes.map((node) => {
    const item = el('li', {}, linkTo(node))
    if (node.children && levels > 1) item.append(mapList(node.children, levels - 1))
    return item
  }))

  /** The map: the project on top, a column for each layer, what is in it below. */
  const drawMap = (place) => {
    const layers = TREE.children.map((layer) => el('li', { class: 'layer' },
      el('a', { class: 'box', href: urlOf(layer).href }, el('strong', {}, layer.title), el('span', {}, layer.note)),
      mapList(layer.children)))
    place.append(el('div', { class: 'box root' }, el('strong', {}, TREE.title)), el('ul', { class: 'layers' }, ...layers))
  }

  /** Every heading can be linked to: one with no id gets it from its text (the same rule: tools/docs-api.py, slug). */
  const nameHeadings = (main) => {
    for (const heading of main.querySelectorAll('h2, h3, h4, summary')) {
      if (heading.id || heading.parentElement.id) continue
      const name = heading.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      let id = name
      for (let number = 2; document.getElementById(id); number++) id = `${name}-${number}`
      heading.id = id
    }
  }

  /** A link to a folded entry, or into one, opens it. */
  const openTarget = () => {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (!target) return
    for (let fold = target.closest('details'); fold; fold = fold.parentElement.closest('details')) fold.open = true
    target.scrollIntoView()
  }

  document.addEventListener('DOMContentLoaded', () => {
    const main = document.querySelector('main')
    nameHeadings(main)
    addEventListener('hashchange', openTarget)
    openTarget()
    drawSidebar()
    drawPath(main)
    drawNext(main)
    const map = document.getElementById('map')
    if (map) drawMap(map)
  })
})()
