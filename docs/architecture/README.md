# The architecture docs

Plain HTML pages, shown by the website and by the app (`npm run sync` in runit-app takes them in). Nothing is loaded from the network, and a page opens
from the disk.

## A new page

Write a file with only this in it, name it in `tree.js`, and run `python tools/docs-api.py`: it puts the frame around it (title, styles, theme, scripts), makes the
parts between markers, and says what is not right.

```html
<main>
<h1>Name</h1>
<p>What it is and what it is good for, in two or three sentences.</p>
<figure class="diagram ports">...</figure>

<h2 id="how">How it works</h2>
<p>...</p>

<h2 id="reference">Reference</h2>
<!-- uses sys_log -->
<!-- /uses -->
<details class="ref">
<summary>Commands and errors</summary>
<!-- commands LOG -->
<!-- /commands -->
</details>
<details class="ref">
<summary>Functions in C</summary>
<!-- api sys/sys_log/sys_log.h: sys_log_write -->
<!-- /api -->
</details>
</main>
```

## The same on every page

| What | How |
|---|---|
| Start | one `<h1>`, then a `<p>` |
| Sections | `<h2 id="...">`; the Reference is the last one, everything in it folded |
| A link | blue; `class="term"` for a word explained in `firmware/words.html`, at its first use on a page |
| Chosen, pressed, in focus | orange (`--accent`), never for a link |
| A table | in `<div class="table">`; its first column is what the row is about. No head: names and what they mean |
| A diagram | `<figure class="diagram ports">`, boxes 58 high. Their class is the part of the firmware (`e-*`), the same everywhere; `deep` for what manages the rest of it; `outside` for what is not firmware. The list is in `firmware/index.html#colours`, which page is which in `ELEMENTS` of `tools/docs-api.py`, and that tool stops on a box of another colour |
| Steps on a diagram | `<ol data-follow="id of the figure">` (`follow.js`), not told again on the page |
| JSON beside its objects | `<div class="json">` with a `<ul class="tree">`; `python tools/docs-blocks.py` runs it through the firmware |
| A board from above | `<!-- board pcb -->` in the `<svg>` of a `<figure class="pcb">`; `node tools/docs-board.mjs` draws it from the app's part |
| Colours, sizes | in `docs.css` only, no `style` in a page; the app gives the variables its own colours |

The markers are described in `tools/docs-api.py`, the simulations of the blocks in `block-sim.js`.
