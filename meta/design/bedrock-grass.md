# Grass in Bedrock: painted behaviour, not simulated (designer, 2026-12-18)

Shawn, 2026-12-18: implement grass in Bedrock with Landfall's look. Grass moves in the wind, and
**that behaviour is painted, not simulated**: by default grass blows and waves, but a painted region
may make it laid down, less responsive, or unaffected in the lee of a stone; a strong wind with grass
that does not move is allowed, "because it's a dream". The same must hold for water.

Built on: meta/design/flows-and-media.md (Orin-reviewed, Shawn's decisions of 2026-12-15): one kind
of brush, a painted `Field`; bound to a flow it changes the cause, bound to a thing it changes that
thing's response; `damping` is the one response word on every moved thing. This page adds what grass
needs beyond that, and how Bedrock draws it.

## The language: a grass stand's painted inputs

A grass stand (`grass` in the prelude) is drawn from its inputs, each a field painted over the ground:

| input | dimension | meaning | default |
|---|---|---|---|
| `where` | Number (share) | how much of the ground this stand covers (decided: a share, not a length) | 1 |
| `height` | Range | blade heights (as now) | 29cm..81cm |
| `damping` | Number (share) | the share of the wind's push this grass does not take (decided word) | 0 |
| `lean` | Number (share) | how far the grass lies at rest, before any wind: 0 upright, 1 flat (**new**) | 0 |

A blade's pose is **its rest lean, plus the wind's push times (1 − damping)**. Nothing else; no
simulation state. Precisely *(Orin)*, from Landfall's pose (populations.ts:620-645):
- rest = mix(own droop along its facing, flat, `lean`);
- tilt = rest·facing + push·wind·(1 − damping), its length capped at flat;
- flutter × (1 − damping) too, or the dream gale still flutters;
- Landfall's hidden stiffness `1 − 0.63·rush` is lowered as `damping = 0.63·rush`, not a second damping.
So:
- default grass: `lean = 0, damping = 0`, it blows;
- less responsive grass: `damping = 0.6`;
- grass unaffected in the lee of a stone, the wind unchanged elsewhere: `damping = disc(stone, 3m)`;
- a lee that calms everything the wind crosses (grass, water, smoke): the wind times a region, on
  `world.wind` (flows-and-media; a later step here);
- laid-down grass: `lean = 0.9` in the region, `damping = 0.7` (it lies and barely stirs);
- the dream: a gale, and `damping = 1` everywhere: nothing moves.

**Which way laid grass lies:** each blade along its own facing (tangled, like lodged grass), so `lean`
needs no direction now. Combed grass lying one way would need a direction field; not added until asked.

**The wind's response is not a language word** *(Orin)*: `bend` is taken (`whitewater.bend`, a
Length). The constant stays internal, named after flows-and-media's word: `GRASS_PUSH` (Landfall's
`GRASS_LEAN`), so `lean` has one job: the rest pose. Combed grass, later, widens `lean` to a vector
field; it is not a new word.

Lowering (flows-and-media, kernel 5): `where`, `damping`, `lean` hold no time, so they bake once per
place into Bedrock's store beside the land; the wind reads time, so it is evaluated per frame, never
baked. The fixed eye makes "once per place" once per bake.

## Drawing: static once, motion per frame (the perceptual field's experiment 2)

What is persistent (baked per place): where grass is, each blade's identity (one number per blade,
a sub-stream per part), root, height, facing, colour, the painted `where`/`damping`/`lean`.
What is per frame: the wind (one function, Landfall's `wind(xz, above, footprint, out unresolved)`
ported to WGSL), and each blade's pose from it.

By distance, Landfall's representations, ported (the look Shawn approved, 5e73e63 and after):
1. **Near: geometry blades** (Landfall: to ~30 m, tufts of three, thinned by rank, a blade appears by
   widening from zero). In Bedrock: an instanced blade pass after the full-screen pass; the blade
   table is baked once per bake (the eye never moves). The full-screen pass writes depth from the land
   response so a near ridge hides blades behind it.
2. **Middle and far: the land's own pages** carry grass as ground matter (the stand's share and tone,
   and `lean`, which has no time: all in the cached colour). The frame adds the wind's motion per
   pixel as a modulation of that cached colour. *(Orin)* The modulation is the blades' own pose
   function averaged over the footprint, plus `unresolved`, never a fitted sheen: one pose, so the
   hand-off holds by construction. Static colour × moving modulation, so the colour atlas stays
   valid while grass moves.
3. Landfall's middle band (side-view strips, 0.7 to 600 m) is not in the first revision; it is the
   next step if the hand-off from blades to pages shows.

**Hand-off (blades → pages):** Landfall matched it by one population: the blades draw the share they
keep, the ground draws the dropped share of the same tile, with one tone. Same rule here, measured
by bands either side of the hand-off (mean colour, contrast, motion), not by eye alone.

## Steps (each published when it passes quick)

1. Fields: `Field` carries Number as well as Length, with one pointwise operator (`+ - *`) and
   `smoothstep`, `disc` (flows-and-media kernel 1-3, the part grass needs). `grass` gets `damping`
   and `lean`; `where` becomes a share. bedrock-land.ts bakes every stand's fields into the store
   (*(Orin)* every stand drawn: close eval's `meadow ??=` hole), failing loudly on values outside
   0..1 or a time field bound to them.
2. The wind in WGSL; grass as ground matter in the pages; the per-pixel sheen with damping and lean.
3. Geometry blades near, ported from Landfall, posed by lean + bend × (1 − damping); depth from the
   full-screen pass.
4. Measure the hand-off; paint three patches in the scene to show the language: a still lee by a
   stone (damping), a laid-down patch (lean), a stiff patch (damping 0.6).

## Language check
- Words: `damping` (decided, flows-and-media; now on grass), `where` (existing; becomes a share, as
  decided), `lean` (**new**: rest pose, one meaning). No word for the wind's push (internal
  `GRASS_PUSH`). Orin's review (2026-12-18): KERNEL, built with the five changes marked *(Orin)*. Field dimension Number, `smoothstep`, `disc`: decided
  in flows-and-media, not yet built.
- Kinds: `Field` widened (Number); no new kind. A stand is an ordinary object; every input a field.
- Kernel: pose = rest(lean) + push·wind × (1 − damping), flutter × (1 − damping); far grass is the same pose averaged.
- Second paths: none new; "lean" stops meaning two things.
- Holes closed: grass response not paintable; only water had `damping`; `where` as a signed length.
  Left open: `world.wind` as a painted field (lee, whirl), a direction for `lean`.

## Method change: blades are pages (designer, 2026-12-19)

Six rounds on the blades' reach and density (30 m; to wherever seen; a table baked for one zoom; rebuilt
for the view; built ahead) each added a mechanism beside the land's pages, and the last (44d03459) still
hitches (desktop p99 84-116 ms while panning zoomed), caps at 2M blades (~1.4x ahead at the tightest zoom)
and holds ~226 MiB. Shawn: "pages of beautiful grass blades suddenly pop over low res stuff; too slow, too
choppy." By the five-rounds rule, the method changes.

**The blades become part of Bedrock's one level-of-detail engine** (memory: one LOD engine; the perceptual
field's pyramid): a land page (`Key = [period, x, y]`, TILE 128 px, four levels an octave) also owns the
blades that root in its footprint, generated at that page's pixel size: a steady count per pixel (blades
seen by on-screen length, whole 12 px, gone 6 px, as now), so a page holds about the same number of blades
at every level, and the blades' memory is bounded by the pool, not by area x density.
- **One request, one budget.** Blade pages are requested by the same window and made under the same
  predictive time budget as responses and colours; evicted by the same LRU; the near, not yet made, draws
  from the level above (coarser page's blades) exactly as the land falls back to the coarse level.
- **One population.** A blade's identity, place and rank come from its ground cell's hash, so a finer
  page's blades are a superset of the coarser page's over the same ground; a blade widens in from zero by
  its rank against the footprint (spatial, never a time fade). A page is requested one level finer than
  the view needs, so when it arrives its extra blades are still near zero width and widen with zoom: the
  arrival does not show.
- **Per frame**, as now: one pose pass over the blades of the pages drawn, one indirect draw.
This replaces the global blade table and its view-following rebuild (59629c9a, 6cd5d5cf, 44d03459).
No new words: page, level, budget and rank are the engine's own.
