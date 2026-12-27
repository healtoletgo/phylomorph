# Glow, lines, matter on top, halo (2026-12-26)

Status: **part 1 is built**, 26 December: sums on matters, `spot.where`, `spot.breath`, `noiseAt` and `cracks`. Part 2, a matter's parts by name, too.
Orin's review is at the end; where it differs from what is above it, it holds. Shawn said yes to all seven steps of the plan in order; this is the second. It serves the vision's “every property on every form”.

## Today

- A matter is `matter(color, roughness, transmission)`. On a rock, a person's skin and clothes, and a plant's wood and leaves it may be a function of the spot,
  `(spot) => matter(…)`, which the language writes as graphics code (`lookOf`, `painted.ts`). The ground, water, grass, flowers and words take plain ones.
- Glow is three pieces of code by hand: the seed's cracks (`seed.js`), the meridians and chakras (`within.js`), the breath's drops. No scene can say any of it.
- Another matter on top (`steeper`, `higher`) is drawn on the ground alone, and refused elsewhere.

## The change

1. **`glow`, the fourth part of a matter,** none unless said: `matter(color, roughness, transmission, glow)`, a colour: light the spot gives off. It is added after the eye
   has set itself to the scene, as the seed's is, so it shines as much at midnight as at noon. `gold * 2` is brighter.
2. **`spot.where`, the place of the spot on its form,** from its foot, as the form was made: a person's in the pose they rest in, a plant's before the wind, so what
   is on a form moves with it.
   **`spot.breath`,** 0 to 1, the slow breath the seed has now, beside `spot.season`.
3. **`grain(where, size)`,** one new primitive: 0 to 1, smooth, uneven, about `size` from one hill to the next. Lines are where it crosses the middle, and are the library's, not the kernel's:

        // 1 on a net of lines so wide, about `size` apart, 0 off them; from far off, as bright as they are on the whole
        let lines = (spot, size, width) => …
        let gold = color(0.8, 0.15, 80°, 1)
        part stone = rock { …; matter = (spot) => matter(basalt.color, 0.9, 0, gold * lines(spot, 20cm, 6mm) * (0.3 + spot.breath)) }

4. **`lying(under, over, share)`:** the matter `over` on `under`, by a share 0 to 1: the colour, transmission and glow of both. `steeper` and `higher` are this with a share worked out from
   the slope or the height, so what is said for the ground works on a rock: `steeper(stone, moss, 30°, 0.2)`.
   On a form, `higher` counts from the sea, as on the ground, and is refused until a spot knows that.
5. **A halo is not said.** Whatever glows has one, from its glow: soft light in the air round it. That is the drawing's, and is built last, once for all, in place of the seed's.

## In steps, each published

- a. Glow, `spot.where`, `spot.breath`, `grain`, `lines`, `lying`, on what already takes the spot: rocks, skin, clothes, wood, leaves.
- b. The seed's stone becomes a rock with this matter, and its own code goes.
- c. The same functions on grass, flowers, words and the ground, whose programs are written once from the scene. Water with step 5 of the plan.
- d. The halo. e. Meridians: lines along a path given on a body.

## Language check

- **Words:** `glow` (the vision's), `grain`, `lines`, `lying`; `where` and `breath` on the spot. `noise` is taken: a field over the ground.
- **Kinds:** none new. A function of the spot can be named, passed and combined.
- **Kernel:** one primitive (`grain`) and one part of a matter. `lines` is the library's.
- **Second paths:** closes the seed's own cracks, and the ground's own layers in c. Opens none.
- **Holes:** glow lights nothing round it; `higher` on a form; the sky and mist, which have no spot; a rock's roughness stays one for all of it.

## Glow, built 26 December

On rocks, wood, leaves, skin and clothes, by the function of the spot that they have: `basalt { glow = cracks(spot, 50cm, 2cm) * gold }`. Seen by night and by day on
the first three. A form that can't glow yet refuses it by name. **Not there yet:** a glowing tree's picture in the water is unlit; a fallen leaf doesn't glow; a leaf's
glow over about 0.8 is dulled a little, for it is added before the eye's exposure.

## After Orin's review (“change first, then build”)

1. **A matter with named parts,** `matter { color = …; roughness = 0.9; glow = … }`, so that `basalt { glow = … }` changes one part, and not a fourth number in a row.
   Every `matter(…)` would move first, in a change of its own with the same pictures. *Built*, on Shawn's yes.
2. **No `lying`.** Matters add, subtract and scale, so the library's `between(stone, moss, share)` mixes them. *Built.* Two of different roughness are refused by name.
3. **`steeper` and `higher` stay the ground's** until its program is written from the scene. They then need `spot.slope` and `spot.elevation`, and must take functions.
4. **`noiseAt(where, size, seed)`,** not `grain`, and with a seed, so that no two rocks crack alike; **`cracks`,** not `lines`, which is kept for a path. *Built*, with an even
   width: how far a spot is from the noise's middle, over how steep it is there. The wood's spots are as if it stood upright, so what is on it moves with it. A leaf
   has no `where`: it is painted a leaf at a time.
5. **The halo is worked out from glow unless the scene says otherwise:** one amount, for the air.
6. **Glow's unit:** 1 is the screen's white, after the eye has set itself. It may be over 1, never under 0.
7. **The seed:** its glow steadies as its plant grows, so its matter needs how far it is open; its cracks also have a soft light round them.
8. **Later, for meridians, veins and travelling light:** the nearest point on a path, how far off and how far along, and a clock that runs. Neither changes `glow`.
