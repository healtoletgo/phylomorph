# The Living Shore: the site's look (redesigned 2026-12-25)

The canon is Shawn's brief of 2026-12-25 and its three reference paintings, kept in `meta/design/shore-art/` (`brief.yaml`,
`references/`). This note records how it lands in the code, and what was decided on the way. The look before it (scenery
drawn in SVG, a glass pane under the contents, 2026-12-22) is in git before this change.

## Shape
- A painted coast at the top of every page. It scrolls away with the page at the page's own speed. Below it a quiet sea
  holds the navigation, and the meadow becomes the paper that the words are on.
- `design/shore.ts` is the one place: `PALETTE` (each colour at dawn and dusk), `SEASON_COLOURS` (the paper, which is all a
  season changes besides its painting), the contrast checks that stop a build, `FRAME`, and `shell()`, which every page
  renders through. `shore.css` is the layout, the type scale and what stays at the top; `shore-client.ts` the behaviour.
- `--coast` is one number for the painting, the water, the foam and the text. `--unit` is the size of one of the painting's
  pixels: it is chosen so the whole tree always shows and the painting reaches both edges, so a very wide window gets a
  taller landscape and not a cropped tree. The landscape is tallest on the home page (`landscape: 'tall'`) and lowest on the
  design document.
- The paintings: `docs/phylomorph/img/shore/`, one for each season and hour, all in one frame, so the tree, the coast and the
  horizon stay put when the season changes. Only the one on show is loaded; the next is ready before the page changes to it.
  They dissolve at the foot by transparency, so one file serves any paper. `shore-art/make.sh` makes them.
- Under 900 px there is no sea (Shawn, 2026-12-25: with no water beside the page, a shore there made no sense). The paper
  takes the width, and a second set of paintings (`-inland`) carries the meadow across, with the Sun setting behind its crest
  or the Moon over it, both whole. The round Contents button opens the navigation over the same water.

## Rules
- Gold (`--current`) is only the current place, in the contents. Focus on light paper is teal, where gold is too faint.
- No glass, shadow or rounded panel. Callouts are a flat tint of their role's colour with a rule at the left.
- Prose keeps to 34em; figures and tables may take the column (1050 px at most). Titles, prose, rules and figures share
  one left edge.
- Source Serif 4 for reading and headings, Source Sans 3 for navigation, labels and captions.

## What stays at the top
- The page's title in a small band, then the heading, then the subheading, with one rule under the lowest (Shawn, 2026-12-25).
  A title on one line shrinks into the band; a longer one leaves with the page and appears there on one line.
- Landing on any heading measures what will be above it, once (`go` in shore-client.ts).

## Kept from before
- Dawn and Dusk are the light and dark schemes (`data-mode`, the system's choice until the button is used); the seasons are
  `data-season`, summer by default. Each button shows the state it is in and says what a press changes it to.
- Every state of the contents is a page; Top; "/" goes to the search; an over-drag at the top shows sky.
- Any failure in a page is shown in its note.

## Lost on purpose
- The Sun setting and the Moon rising when the hour changes: the painting changes at once. To have it back, the Sun and the
  Moon would have to be painted apart from their skies.

## Language check
- No new word on any page. In the code: `art` and `landscape` (tall, middle, low) on `Shell`; `paper`, `sea`, `current` and
  `focus` in the palette replace grass, ocean, attend and gold. `--bg`, `--dim`, `--violet`, `--coral` and `--dusk` stay as
  the names the drawings use.
