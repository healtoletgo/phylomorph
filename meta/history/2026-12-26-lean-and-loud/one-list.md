# One list of forms (step 1 of the changed plan)

Shawn asked for it on 26 December 2026: "yes, clear the ground and make the one list of forms". Done when one can touch or
attend to the river, a hill or one birch. No new kernel and no new shader.

## Today

- **Touch** works on five kinds (rock, words, plant, person, seed): each declares `input touched: Form` in the prelude, and
  `src/arising/touched.js` has a rule for each. The river, a hill and a wood can't have one.
- **Attention** takes `sun`, `moon`, `stars`, `flowers`, a person or a view. Not a rock, a tree or the river.
- **Becoming** takes any form with a place: the language writes that form's regions (`{ x, z, r, on }`) into the leaf, and the
  page finds which pixels are in them (`shownAs` in `becoming.js`). It knows no kind. This is the way to keep.

## The design

1. **`World.forms`: one list.** The language walks the scene once. Each part that takes up a place gives
   `{ path, within, regions, touched? }`: its path as written (`woodland.nearTree1`), the number of the form it is a part of,
   where it is, and its leaf if it has one. An object with parts is in the list too (`rocks.headland`), and so are a population,
   the river, the sea, the meadow, the ground, a range of hills and each pin that has a radius (`ground.hills.nearTop`).
   A range's regions are its pins'. Today it gives none.
2. **A leaf names a form by its number in that list:** `{ form: n }` in place of `{ shown: Region[] }`. The regions are
   written once and not in every leaf.
3. **Every form can say what a touch does.** `touched` is declared once, on `object`, which all are made from, and the five
   separate declarations go. A form inside a population still can't have its own; the population can.
4. **What a touch reaches:** of the forms whose regions hold the place touched, the smallest; if it has no `touched`, the form
   it is a part of, and so on outward. So a wood answers for its trees unless a tree answers for itself. The trunk and grass
   rules stay as they are, as a finer test for what stands.
5. **Attention rests on any form in the list:** `attending { on = [river, birchNear] }`. Where to look, and whether it is out
   of sight, is worked out by the code becoming uses (`inSight` and `view` move from `becoming.js` to `regions.js`). The light
   rests at the nearest part of it in sight, and the ring starts there.
6. **Left alone, on purpose:** a person keeps `{ person: n }`, since the light goes down their body and their drops come off
   their skin. `sun`, `moon`, `stars` and `flowers` keep their names: they have no place on the ground. Finding room keeps its
   own widths, since a trunk and not a crown is in the way. Each is a hole that remains.

## Language check

- **Words:** none new. `touched` and `on` keep their one meaning and take more forms. `forms` is a field of the evaluator's
  answer, and is not written in a scene.
- **Kinds:** every form with a place can be touched, attended to and become. Named, passed, combined and overridden as before.
- **Kernel:** a form's regions, which `regionsOf` works out from what the form says and never from its kind.
- **Second paths:** closes three (the five declarations, the regions in each leaf, attention's own list of what it takes).
  Leaves people and the sky's four.
- **Holes:** closes touch for water, land, hills, objects and populations, and attention for all that has a place. Open: the
  sky, clouds and moon can't be touched; one member of a population can't be named.

## Orin's review: change it, then build

Where these differ from the design above, these hold.

1. **A leaf names forms by path, not by number,** and may name several: numbers move when an added form is taken away.
2. **Regions are written once.** A parent holds what its parts hold. Each drawn plant and rock carries its form's path. `within` goes.
3. **The touch rule:** of the forms with `touched` that hold the point, the one whose holding region is smallest; on a tie the
   deepest path, then the last written. If something standing was touched, only it and what it is a part of can answer.
4. **The meadow, the coast and white water have no regions.** They are left out, as holes.
5. **`touched` is read before the early exits of `worldOf`,** which ranges, white water, populations and the meadow take now.
6. **Buttons go to the nearest part in sight,** and a menu grows at the point touched.

People join the list for touch, and keep `{ person: n }` in leaves. A leaf or a view with `touched` is refused with “has no place to be touched”.

## As built, and Orin's second review

Live on 26 December 2026. The second review checked what was built against the above, and amended two rules:

- **Rule 1 is not built, on purpose.** A leaf carries where its form is, since it may name a form written inside the leaf, which has no
  path in the world. Drawn things name the form that answers by its path. `World.forms` lists only the forms that answer a touch.
- **Rule 6:** a menu for what is wide grows on dry ground toward the point touched, at most 20 m away, so that it can be read.

It also mended a fault in what was live: a population's regions were scattered with another seed than its plants, so attention on one
looked at the wrong places.
