# Painted waves: one stir, on everything (2026-12-26)

Status: **step 1 built, 26 December, on Shawn's yes; Orin's changes to the design are in it.** It takes the place of the wind and current halves of
`flows-and-media.md` (2026-12-15), which was never built.

## What Shawn asked

- Waves in grass and ripples in water are one thing. One paints a swirl on grass as on water.
- **Painted, not simulated,** on both, as the paper our water is based on does it (Peytavie et al. 2019, *Procedural Riverscapes*). Rapids and
  standing waves too: "I know it's unrealistic, but this is a dream. Let's support everything on everything."
- Where the waves are and what they do is worked out once and shared. Each kind of thing draws them its own way.
- Several kinds of scattered plants may share the same ground, and the waves cross all of them.

## The idea

**A stir** is a painted place where things move. At a spot it says two things, whatever lies there:
1. **a flow**, metres a second: which way, and how fast, things are carried there;
2. **a slope**, of a surface it raises: where the crests are.

And how much it **calms** what was moving there already. What lies there answers in its own way:

| | the flow | the slope |
|---|---|---|
| water | carries the ripples, as the river's current does | tilts the surface, as its waves do |
| grass, flowers | leans them, as the wind does | leans them down the wave's face, so a crest shows as a band |
| trees, shrubs, reeds | sways them, as the wind does | the same |

It isn't in the wind or in the current: it is where it is painted, and what lies there answers. (December's design bound a swirl to one of the two. A
swirl over a shore moves both sides, by Shawn's yes.) The wind and the river's current stay as they are; stirs are added to them.

## In the language

One form with every property, and the names are made of it, as `birch` is of `broadleaf`:

`stir` is in `src/language/prelude.form`, with what each input means: `where`, `radius`, `turnSpeed`, `spreadSpeed`, `waveHeight`,
`waveLength`, `waveSpeed`, `facing`, `rings`, `turbulence`, `damping`. `swirl`, `boil`, `ripples`, `standingWave`, `rapids` and `calm` are each one
line made from it.

`part whirl = swirl { where = @NE/40m; radius = 6m; turnSpeed = 6m/s }`. Where two overlap, their flows and slopes add, and each takes its share
of what is left of the motion that was there. The day's wind and a person's line change none of them.

**`damping`** on a form (on grass today, and drawn by nothing) keeps its one meaning: the share of all that moves it that a thing doesn't take. It goes to the
river, the ocean and the plants too. So a stir over a shore moves both, and damping keeps one still.

## Built so

- **One function,** `stirredAt(place, footprint)` (`crates/arising/src/stirs.wgsl`): the flow, the slope, the share left of what moved there, and the
  variance of what a pixel can't see. It knows no reader. `src/arising/stirs.js` gives it the list (32 at most), at one binding for every program.
- **Grass and flowers** lean by `grass::lean`: wind × share left + flow, less the slope. A field shows its waves by their sheen, so the light on
  the grass sees the slope 2.5 times as steep (`SHEEN`). The blades and the far mean read the same numbers, through the whole hand-off.
- **Plants** sway by `pushAt` (`light.wgsl`). **Water** adds the flow to its current and the slope to its surface.
- **The hollow of a swirl** follows from how fast it turns (v²/gr), and its arms are carried round, so that grass in it is never still.
- **A touch is a stir too** (26 December, Shawn: “make water and grass work the same”): a band of rings that runs out for 7 seconds, over water, grass and what
  stands there alike (`createTouches`, `stirs.js`). The water had its own; that is gone. Its rings are longer than they were, a tenth of the distance from
  crest to crest and not 3%: shorter than a blade, a wave doesn't show in grass. The bell's rings on the shore go the same way.
- `whitewater` stays foam painted on the water. Foam follows the river's own current, not a stir's.

Not moved by a stir yet: falling leaves, airborne seeds, mist and clouds.

## Steps, each published by itself

1. **Done:** `stir` and its names, on grass (near and far), flowers, plants and water, and typed on the page.
2. Left for now (Shawn, 26 December): `damping` on all that moves: grass has it and nothing draws it; river, ocean and plants get it.
3. Scattered plants as one kind: grass and flowers as populations, several on the same ground, their colours from the language. In the way:
   far flowers are mixed inside the grass's share of the ground, `flower_shapes.wgsl` bends its stems by numbers of its own, and `eval.ts` refuses a
   flower outside grass.

## Language check

- **Words:** `stir`, new: a place where things are moved. `swirl`, `boil`, `ripples`, `standingWave`, `rapids`, `calm`: ordinary words, each one line made
  of `stir`. `facing`, `damping` and `turbulence` are the words we had. `vortex`, `source` and `uniform`, designed in December, aren't needed.
- **Kinds:** none new. A stir is an object with a place, so it is named, carried, typed and removed as any form is. It can't be in a population yet.
- **Kernel:** two fields, a flow and a slope, summed over a list.
- **Second paths:** a rock's own standing waves in the river stay worked out from the rock.
- **Holes:** a stir is a disc: no stroke, and no painted `Field`, yet. It can't follow a season or an hour.
- **For Shawn:** in river speech whitewater means rapids, and here it is foam. Should it be called `foam`?
