# Design

How the Hangin' page looks, and the rules that keep it that way. Colours and sizes live in
`web/src/index.css`; the map has its own file, `web/src/map.css`.

## The idea

The satellite map comes first, so the rest of the page borrows its dark sea colours. One
colour is live: the air-quality colour of the hour you picked. When the air changes, the
page changes with it.

## Colour

| Name | Dark | Light | Used for |
|---|---|---|---|
| `--bg` | `#050f14` | `#f1f5f6` | page |
| `--band` | `#0c232d` | `#e0eaed` | every second section below the air section |
| `--surface` | `#0a1a21` | `#ffffff` | controls, tables |
| `--ink`, `--ink-2`, `--muted` | `#eef6f7`, `#b3c6cc`, `#8aa0a8` | `#07161c`, `#36484f`, `#52656d` | headings, text, notes |
| `--sky` | `#6fd3ff` | `#0b6e99` | predictions and links, nothing else |
| `--air` | the picked hour's level | same | set in `Air.jsx` |

- Below the air section, full-width sections alternate `--bg` (white in light mode) and `--band`. The footer closes
  the page in deep sea blue in both themes: maker link to the portfolio, case study, sources.
- `--cat-*` holds the six air levels. The light set is darker so the words stay readable.
- Dark mode mixes 10% of `--air` into the air section. Light mode uses a fixed cool
  `#e0eaed`, because the yellow level turned the tint cream.
- Text contrast is at least 4.5:1 on every level, in both themes.

## Type

Mona Sans for everything outside the map. Headlines are extra wide (`font-stretch: 125%`)
and heavy (800). Body text is normal width. The map keeps Inter.

## Motion

- The headline is blown in from the left once on load, word by word.
- Thin wind lines run behind it. They move faster when the measured wind is stronger and bend
  around the mouse. They are `--ink-2`, and thin out where small text sits on top.
- The chart draws itself once, the first time it is seen. Picking another city or hour moves
  the line, the handle and the score to the new value instead of swapping them.
- Section headings drift in and the bars fill as they are scrolled into view (browsers without
  scroll timelines show them finished).
- A theme switch spreads from its button.
- The specks are a picture of the data: one speck is 0.1 µg/m³, and they drift at the
  measured wind speed.
- With "reduce motion" on, all of it stays still: values jump straight to the end.

## The map stays as it is

Its rules moved to `map.css` unchanged, together with the colours they used. Before changing
shared styles, compare the map section with the live site.

## Not used here

Small labels above headings, gradient text, glass panels outside the map, glow, cards inside
cards, numbered sections, emoji, pill buttons, cream backgrounds.
