# What is left to do

One list for the whole workspace, checked against the code of `dev` on 2026-12-29 (`runit-esp` `9b4bd95`, `runit-app` `f5d00e7`).
Take an item out when it is in `dev`. A task that starts gets its own branch, and a file `tasks/<branch-slug>.md` if it has many steps.
An item under "On real boards" goes only after it was seen on hardware; when it fails, write under it what was seen.

## In progress

- [ ] **`fix/console-answer-room`** (`runit-esp`, one commit, not merged, merges with no conflict): a flood of logs on the console's UART no longer loses the
  answer to a command. Left: build the S3 and the ESP32; on r1 with every log on, fast commands over the UART all answered, and over USB as fast as on `dev`.

## Faults to fix

None known.

## Features, not started

### The canvas (`feature/canvas-parts`)

- [ ] Two devices with one address on one bus: an error at both, with what to do. Today only auto connect looks, and only while a device has no bus
- [ ] Pins read at the chip's start: as data in the descriptors, a warning on a wire, auto connect takes them last. The ESP32 boards reserve 0 and 12, not 2, 5 and 15
- [ ] Parts that are no device (LED with resistor, button, switch, knob; later a divider sensor, buzzer, relay): a pin's setting with a body. The board never gets the
  part, the project keeps it and its wires, never the pin's mode twice
  - Palette, name, turn, Delete, undo, lens and auto connect as for a device; from the part to the blocks of its pin; a guide with a template
  - Worked by hand on the simulated board; on a real one it only shows what the pin reads
  - The LED's current from its resistor and colour against the pin's limit; no resistor: a warning
  - To decide first: which parts come first; whether a wire may change a pin's mode already set, or asks

### Two chips on one board, runIT duo (`feature/board-duo`)

The canvas of all the boards is there (`runit-app/src/app/wiring/desk.ts`). Each chip stays a board of the project: an id, a program, a profile, a link between them.

- [ ] One drawing for two boards of the project: the part file names the pins of both chips, the two profiles say which chip they are of; on the desk they stand and move as one
- [ ] The link between the chips comes with the board: it is made with it and cannot be taken off
- [ ] One supply for both: the currents of the two parts add up (`supply.ts` works out one board today)
- [ ] ESP32-S31 in the descriptors and the firmware first; to decide: the chip, the wires between the two

### Packages

- [ ] A way for authors with no Python or compiler: a build service, or the compiler in the app
- [ ] Classic ESP32: built, never run (QEMU cannot). The user: only after the S3 is finished
- [ ] Later: blocks with C code of their own in packages (about 60 rows of VM interface, block numbers that do not collide, buffers, the time of a pass)
- [ ] Later: simple I2C devices described by registers instead of code
- [ ] Protection of code loaded over Bluetooth; for now only a warning, by decision

## Memory and speed, when needed

- [ ] `ESP_WIFI_STATIC_TX_BUFFER_NUM` 16 -> 8: 13.5 KB of internal RAM (measured); not tried with traffic. On the S3 `STATIC_RX_BUFFER_NUM` 16 -> 8 too: about 12.8 KB (estimate),
  not below `ESP_WIFI_RX_BA_WIN`
- [ ] `BTDM_CTRL_HLI` off (ESP32): 4.5 KB and 1.5 KB of IRAM (measured); try with two links and Wi-Fi traffic
- [ ] The ADC's 10 ms round on the board timer's task: about 2.7 KB (estimate); a slow timer callback would delay readings
- [ ] An IO block's LEVEL read takes 34 us, the device call alone 12.5 us: cause not looked into
- [ ] Smaller candidates in `sys_device`: the re-entry check, the search of the op table, the double address check of I2C XFER, the double copy of an SPI batch
- [ ] The S3 was not measured, neither the path of a command nor a pass of the VM
- [ ] Clean-up of the C code: nine points in `runit-esp/PATTERNS_REVIEW.md` (points 1, 2, 3 and 8 checked: still open)

An option under a `# default:` line in `runit.config` or `sdkconfig` goes back to the default at the next build: use menuconfig, or remove that line.
Judge a speed-up by several images: the place of the code alone moves a result.

## On real boards

Flash every board and start the app from the same state of both repos, then write the projects again.

One board:

- [ ] **LED strips:** on S3 and ESP32, a WS2812 and an RGBW SK6812 in the right colours; no flicker with Wi-Fi, Bluetooth and a flash write; two strips; dark when removed, suspended or
  its block is disabled; two blocks on one strip hand over with no flash. Seen: a WS2812 of 10 on an S3. At 5 V try a level shifter before blaming the driver
- [ ] **The four sensors** (DS18B20 one and several, DHT22, HC-SR04 with its two resistors, BME280), also with Wi-Fi and Bluetooth in use. Seen in QEMU only
- [ ] **Canvas on r1 and a devkit:** the drawn connectors pin by pin; Try each wire on a servo; touch, the lens too; simulated currents and voltages against the board's readings (motor and
  servo with load, LiPo, supply, USB-C); whether USB comes before the external input. Measure the WROVER-KIT, its drawn size is a guess
- [ ] **Auto connect on an ESP32-DevKitC** with an INA3221, a display and a servo: the buses work on its pins and the board still starts (GPIO 2, 5, 15)
- [ ] **Live view on a WROVER:** the picture itself, with a widget dragged and the stored project running
- [ ] **The smaller stacks and RAM changes** with a joined Wi-Fi, MQTT, a Bluetooth client, a second board, a large program and flash writes. Merged; the notes do not say that they were tried so
- [ ] **Live parameters:** with the live view on, a changed setting works at once and the program goes on (a counting Timer too); one that needs a load ends the view. Seen in QEMU only
- [ ] **When disabled of the DC motor and Servo blocks:** the motor stops and the servo is released. Seen in QEMU only
- [ ] **Xbox gamepad:** RT / LT both ways, also with another window in front and the app minimized; a click elsewhere lets go of keys and pointer only
- [ ] **Stop on link loss over Bluetooth:** minutes of control with no safe state by itself; the app killed while driving stops the board within about 1 s
- [ ] **Bluetooth send and receive with a phone** (nRF Connect, Framing off): a value and a folder arrive whole; JSON written gives one pulse of Received and `Message.<field>`; not
  subscribed: Sent stays off, no error; over the MTU: an error on the block, nothing sent; the app stays usable
- [ ] **Two Bluetooth channels in one service,** the first removed: the phone still finds the second

Two boards (r1 GPIO17 RX to the DevKit's TX GPIO43, r1 GPIO18 TX to its RX GPIO44; the DevKit's USB then takes no client). Only one hop is right: app -> A -> B works,
app -> A -> B -> C is refused. A board takes one Bluetooth client at a time.

- [ ] **UART link to a WROVER:** commands both ways, and the link back after a restart of either. Seen over Bluetooth only
- [ ] **UART link at 921600:** long bursts both ways, also with Wi-Fi and flash writes, and no `UART_EV_OVERFLOW`. The receive threshold is 16 on every port; seen in host tests and QEMU only,
  which has no real UART
- [ ] **Values on another board's screens:** a linked board with no screens gets none and the toolbar names it; after a Write there and a new run they show. Seen in unit tests only
- [ ] **Slow Bluetooth client, cause not known:** at a 75 ms interval and 30 commands a second, while the boards send each other 300, between 300 and 4 are answered. At 52.5 ms always
  300. Find what differs between a good and a bad run
- [ ] **The ESP32's Bluetooth controller asserts now and then** (`llc.c` line 135, 2 in 105 starts, two links made in one moment); the board restarts and recovers. Report it to
  Espressif, or do not advertise while connecting (ESP32 only)

## Done, or done another way

So that nobody plans it again. All of it is in `dev`; `main` is behind it.

| Was planned | What became of it |
|---|---|
| Packages: format, loader, seven drivers moved, library in the app, update of the firmware over any link (S1-S6) | Done, seen on r1 over USB and Bluetooth |
| A block for a package's device | Another way: a table of data in the package run by one block of the VM, no C. That replaced the VM's interface for this case |
| A contract for measured values, exact pulses for sensors | Done: one contract, one block, four sensors |
| Classic ESP32 packages next | Put off by the user: S3 first |
| The behaviour of a package's chip in the simulator | Done: an image of its own (`sim_<id>.c`) that only a simulated board takes |
| A page with instructions for each device and block | Done: the guide of a package, the pages of `docs/architecture` |
| Memory review, 33 KB freed on the ESP32 | Done (`refactor/free-internal-ram`); three items left above |
| Screen commands off the router's task, the console waits for events, shorter session path | Done; PING with the project running 23.9 -> 1.9 ms (median) |
| Console losing bytes, two speeds chosen at the start, GPIO pin lock, a third off a pass of the VM | Done |
| Live parameters: a setting changed in the running program | Done for what keeps the size of a block's state, sent by itself while the live view or the debug is on; the rest needs a load |
| When disabled of two blocks, a JSON list of one value, a boolean sent alone | Done |
| A UART port at 921600 losing bytes of a burst | Done: a receive threshold of 16; to be seen on boards |
| The simulated board's last command waiting for the next one | Done: the app sends something empty after it |
| A chip for the VM in Connections | Not wanted: the live view works over every usual connection |
| Hot code in IRAM (PING 541 -> 222 us) | Left out: takes 15 to 22 KB of the 29 KB of free IRAM |
| Faster COBS and CRC, higher priority of the console's TX, jump tables in the evaluator | Dropped: no clear gain |
| Merging tasks or their stacks further | Dropped: it breaks a rule of the design; `ipc0` must not be smaller |
| An assembly sheet of the wires; a button that puts parts beside their pins | Not wanted; left for now |
