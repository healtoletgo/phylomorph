# No more `seed`: the first cut

*Shawn, 27 December 2026: “Let's get rid of seed.” Step 3 of [clearing-and-tour.md](clearing-and-tour.md), cut so that each part can be published by itself.
Status: built and published 27 December 2026, after Orin's review. What came out otherwise is at the end.*

## What a seed is today

Any form can already say `touched = menu { … }`, and the same plant grows before it (`layers.js`, `open`). So a `seed` is only a stone:
its own mesh, cracks, halo and grey (`seed.js`, `stone_*`, `halo_*`), a list of its own (`world.seeds`), and a name in the evaluator (`THINGS`).

## The first cut: the form `seed` goes

1. **The scene says a rock.** Its cracks and its breath are ordinary matter, as `ember`'s are, but lit by day too:
   `part opener = rock { where = @14.5°/6.9m; height = 14cm; width = 43cm; matter = …cracks… ; touched = menu { … } }`
2. **A glow is seen in the air round it, on any rock.** Today only the seed has a halo. Each rock whose matter glows gets one soft light,
   worked out in the vertex step from its own matter at a few spots of it: its colour and strength are the matter's, so nothing is said
   twice. By day an `ember` rock gives none, for its glow is 0. No word is added.
3. **A menu grows out of what is lower than its first leaf (0.3 m),** and before what is taller. A rule of size, not of kind.
4. **What the page begins (a bell, a breathing) starts at the nearest thing that stands and answers a touch,** in place of “the nearest seed”.
5. **Deleted:** `seed` in `prelude.form` and `THINGS`; `world.seeds` and all that reads it; the stone and halo shaders; the `stone` switch;
   “The seed” as a name in `answers.js`. `seed.js` becomes `menu.js`, for what is left in it is how a `menu` is drawn.

## Later cuts, each by itself

- A leaf of any plant can bear words and have `touched`; a `menu` is then a plant, and `menu.js`, `growth.js` and `choices.js` shrink.
- Whether `menu` stays as a word.

## Language check

- **Words:** none new; one goes. `seed` is then free, and chance keeps the word it has.
- **Kinds:** `THINGS` goes from five to four. **Kernel:** nothing added.
- **Second paths closed:** two sets of cracks, two stones, two ways to answer a touch. **Holes left:** only rocks and round forms have the light
  round them: a plant, skin and clothes glow with none.

## What came out otherwise

- The stone is a round form (`object` with a `radius` at each height), not a `rock`: a rock's facets broke its cracks into blots.
- Its lines are three nets of `cracks`, so that they meet. They run differently from the old stone's.
- It no longer glows steadily while its menu is open: it breathes on.
- Every rock whose matter glows now has a light round it by night. That is new to see.
- A round form was drawn with 25,000 triangles at any size, which cost 0.5 ms a frame. It is now drawn with as many as its size on the screen
  needs (`joinedFor`, `rocks.js`).
- A scene that says `seed` gets the usual message for a name that isn't there, not one of its own.

## Done when

No form is called `seed`; `git grep` finds no stone or halo of its own; the opening looks as good by day and by night; the stone still opens by press,
key and screen reader.
