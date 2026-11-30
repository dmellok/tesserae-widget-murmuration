# murmuration

A full-bleed **starling murmuration at dusk** for
[Tesserae](https://github.com/dmellok/tesserae) e-ink panels. Hundreds to
thousands of small birds wheel in a folding, pouring cloud over a low horizon
of scrub and bare trees, a reedbed or a line of pylons, under a big sky. The picture is
in the density: dark folds where the cloud turns over on itself, pale veils
where it opens out, stragglers trailing off the edges.

![Murmuration](screenshots/lg.png)

## Persistent, but alive

The scene is fully deterministic, with no stored state and no simulation:

- The **seed** option fixes its identity: the flock's habits, where the trees
  stand, where the sun sits.
- The flock is a rolled, twisting sheet of birds strung along a snaking spine,
  with a smaller cloud circling it. The main cloud always keeps a massed body;
  ribbons are tails off it, and in a wide cell it roams most of the width. Every bird's place is a **closed-form
  function of wall-clock time** (served by `server.py`, so the flock follows
  the render host's clock). A still needs no warm-up, and every refresh finds
  the same flock a little further through its turn.

Same seed and same minute give the same picture, pixel for pixel.

## Live movement

On a display driven by a browser (Tesserae's live mode, `?live=1`), the same
flock flies: the cloud stretches, folds and pours, and each bird beats its
wings along its own heading. It is the still set in motion, drawn from the
same state function with the clock running continuously and faster (0.6
flock-minutes per second), so the `motion` option sets the pace here too. A
data refresh does not make the birds jump.

Only the bird layer is redrawn, at most 30 times a second; sky and land are
painted once. `vast` is the heaviest setting, so pick `medium` or `large` on a
small computer.

Everywhere else (a frame sent to an e-ink panel, a preview) the widget is a
still. Viewers who ask for reduced motion get the still as well.

## Palettes

Ten schemes, each a whole sky, land and bird picture:

`dusk` (default, warm gradient sky) · `ember` · `dawn` · `mist` · `bluehour` ·
`night` (pale birds under a moon and stars) · `sepia` · `ink` (paper and black
ink, 1-bit friendly) · `gray` · `bwry` (black/white/red/yellow tag panels)

`ink` and `bwry` are flat by design; turn `gradients` off to flatten any other
palette for panels that dither gradients badly. With flat fills the sun is a
larger disc going down behind the far ridge, and `ink` draws that ridge as an
outline with a little hatching instead of a grey.

## Sizes

The cell is filled at any shape. On a large panel the birds are small chevrons
flying nose first; as the cell shrinks they become dashes and then specks, and
the flock reads as a cloud. Very wide cells let the flock run long, tall cells
let it stand on end.

## Options (per cell)

| Option      | Default    | Meaning                                                             |
| ----------- | ---------- | ------------------------------------------------------------------- |
| `palette`   | `dusk`     | One of the ten schemes above.                                       |
| `flock`     | `medium`   | Bird count: `small` 900 / `medium` 2,200 / `large` 4,200 / `vast` 7,000. |
| `horizon`   | `treeline` | `treeline` (scrub, fence and bare trees) / `reeds` / `wires` (pylons) / `none` (open land with a fence). |
| `motion`    | `gentle`   | Pace: `calm` / `gentle` / `lively`. Match your refresh rate; in live mode it sets the flying pace. |
| `seed`      | `""`       | Scene identity. Same seed = same flock and land.                    |
| `gradients` | `true`     | Off = flat sky, no glow or cloud bars, solid birds.                 |
| `sun`       | `true`     | Sun (moon at night) low over the horizon; the local hour lifts it a little towards midday. |

A `tile` fragment (240×240) is declared for small canvas placements.

## License

AGPL-3.0 — see [LICENSE](LICENSE).
