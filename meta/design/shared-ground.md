# Shared ground: a flower grows in a population, as a tree does (2026-12-26)

Status: **built, 26 December, with all of Orin's changes.** Step 3 of `painted-waves.md`; Shawn asked for “multiple kinds of scatter plants in the same space”.
It brings the vision's one language closer: a flower stops being a thing that only grass can hold.

## Today

`population { of = reed; where = …; spacing = … }` scatters trees, reeds and rocks. `of = poppy` is refused: a flower lives only in the list `flowers`
of a `grass`, where the code decides what grows where, one kind leading at each place.

## The change

A flower may be what a population is of. Nothing else in the language changes.

    part poppies = population { of = poppy; where = within(@N/18m, 6m); spacing = 25cm }
    part flax = population { of = cornflower; where = within(@20°/20m, 7m); spacing = 40cm; edge = 3m }

- `where` and `edge` mean what they do for a tree. `spacing` is how thick they grow on the whole: they stand by the grass's tufts, not on a grid. `scale` is of
  their width. They may overlap one another; the wild ones take what they leave.
- Flowers stand among the grass, a little over it, and take its height. A population of which none would grow is refused when the scene is built, as are ones that
  together ask for more than a flower to each tuft (208 a square metre), with their names and the place.
- `grass { flowers }` stays: the wild mixture that grows by itself over the whole meadow, in drifts. A population is one kind where you put it.
- All colours are the flower's own, from the language. A patch can be touched, attended to and become something, as any form with a place. One can be typed on the page,
  changed and taken away, as a stir can.

## Built so

- The scene's compiler works out how whole each population is at each point of the ground's map (`bed-map.ts`; a worker does it again, `flower-beds.ts`, when a line adds one), kept after the grass's own cover in
  the same picture: 4 populations at most (`beds.ts`). What kind each is, and how thick they grow, are numbers beside the stirs'
  (`stirs.js`, `setBeds`), so one can come and go with no graphics program built, and a sparse one isn't rounded away.
- One function (`floweringAt`, `meadow.wgsl`) says what flowers at a place: how thick, and which kind for a tuft's own number. The flowers drawn near, the colour of those too
  small to draw, and the mirror in the water all ask it. So they thin, sway, lie in snow and answer stirs as the meadow's do.
- No new graphics program and no new list of positions.

## Language check

- **Words:** none new.
- **Kinds:** none new. Population's `of` takes one kind more. Persons, seeds and stirs are still written one by one.
- **Kernel:** `flowers` in grass and a population of flowers both reduce to: a share of the tufts at a place, for each kind.
- **Second paths:** two ways to have flowers: the wild mixture and a placed one. Later the mixture could be populations whose `where` is noise.
- **Holes:** a single flower (`part one = poppy { where = … }`) is still refused. Grass itself is not in a population. No flower without grass.
