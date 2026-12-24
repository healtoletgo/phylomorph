# The layers of the picture

2026-12-24 (Dakini). Item 6 of [Vajra's review](../history/2026-12-24-lean-and-loud.md). Built 2026-12-24 (src/arising/layers.js). Nothing one sees changed.

## What is wrong

`furnish()` in mountains.js makes 19 layers and one for each seed, and nearly each is made in its own way: `createMist(context, amount)`, `createMoons(context, current)`, `createClouds(context, { weather })`, `createNight(context, { amounts, still })`. How the scene is now goes by five names. Layers reach one another through variables that are empty until later. A new layer is written in four places.

## The design

**One way to make a layer:** `create(context, scene)`. A seed takes its stone as well: `createSeed(context, scene, stone)`. Each layer names what it uses in its own signature, `createMist(context, { state })`, so what it depends on can be read there.

- **`context`** is light.js's `LayerContext`, unchanged: the graphics half.
- **`scene`** is made once in `furnish()`, before any layer:

| Field | What |
|---|---|
| `things` | things.json and its files, as loaded |
| `river` | `store` and `levels`, worked out from the shape as baked |
| `land` | the grid's `layout` and `heights`, the Eye's height: what plants are laid by. (A layer that only asks about the land has `setLand`) |
| `bodies` | the people's bodies |
| `state()` | the scene as it is now: weather, date and hour, latitude, moons, snow, look, body layers. Not where one looks |
| `clock()`, `wind`, `still()` | the clock in seconds; the wind's own, which breathing adds to (a seed also rests while it is held); whether to keep still |
| `sounds`, `breathSound`, `volume` | what plays sound |
| `far(way)` | metres to the land or the sea along a way |
| `load(name)` | a file of the scene, unpacked |
| `fail` | the page's one place for errors |
| `layer(name)` | another layer, once it is made |

The world's one number (`estuary.meadow.seed`) is not in it: the five layers that use it import it from shape.js, and a `seed` stays the stone.

`amountsOf` (how much cloud a weather makes) is asked by night and clouds themselves, of `state()`.

**A layer asks for another when it uses it.** `layer(name)` throws, with the name, when it is not made. Only four need it: attending and the bell ask for attention, the bell for water, within for people. Whoever may ask early does not use it: mountains.js reads the record of what is made, `made.water?.touch(...)`, as today.

**The circle through becoming is broken with data.** `bodies` holds for each person how much of them has `left` (0 at first) and whether they are `stopped` (false at first). Becoming writes both; people, within and the bodies read them. Who is stopped follows from what goes on and what comes next, so one function works it out for everyone, after every change to either. People write `left` to the GPU as they are drawn, when every layer has prepared, so that the skin is never a picture late. `people.leave`, `becoming.stops` and the functions that carried them go. The sun and the moon are not bodies: becoming's `left(name)` stays, for them alone.

**One list**, in layers.js. Each row is a group:

```
const SHOWN = [[createMist, createPlants], [createWater], [createNight, createMoons, createClouds],
  [createRocks], [createStones], [createPeople]];   // and one for each seed
const AFTER = [createWithin, createAttending, createBell, createAttention, createWalking,
  createFalling, createAirborne, createBecoming, createBreathing, createLook];
```

- A group is added, in order, when all of it is made. Groups do not wait for one another. That is `inOrder`, as today.
- All of `SHOWN` asks for its programs at once; `shownAt` is set when all of it has been added.
- Then the water's mirror and all of `AFTER` ask at once. `AFTER` is one group, so what is within a body and the light of a touch come when all of it is made, some of them later than today; the final order is today's.
- The mirror is no layer. It stays a step of its own, and a failure in it goes to `fail` and does not stop the scene. A failure in a layer goes to whoever waits on `furnished`. Both as today.

**What follows from it:**
- `kinds()` is every layer that has a `begin`, by its name, which is the leaf's word (processes.js, kindOf); null until all are made, as today. The heart draws nothing and is no layer; it is added beside them. `passing` is added in play.js.
- `runtime.seeds` stays a list, since all seeds have one name. `within()` stays.
- eye-test.js keeps its own choice of what to time; the rest is worked out from `runtime.layerNames()`.
- `view()[17]` is `clockIn(view)`, beside `sunUp` in light.js: the clock as this picture has it, where `clock()` is now.

## In what order

1. `clockIn`; `scene`; the list, with layers not yet changed wrapped in it; the mirror's step.
2. The layers one after another to `create(context, scene)`, first those nobody else holds.
3. `bodies` with `left` and `stopped`; `layer(name)`; `kinds`; eye-test.js.

Done when: `npm run check` passes with its 'opening' step; the opening, a dusk and a night view match those from before; the scene opens no later than before (`shownAt`, three runs each); a mistake in a layer's name is refused by name.

## Language check

- **Words:** none new but `clockIn`. `context` is light.js's; `scene` and `state` are those of processes.md; `layer` is draw.js's (the body's `layers` are read only as `state().layers`). `place` was proposed and is refused: in the scene's language it is a spot on the ground.
- **Kinds:** a layer is one kind; a layer that has `begin` is also a kind of process.
- **Kernel:** unchanged.
- **Second paths:** closed are five names for the state, functions handed from layer to layer, and `kinds` written by hand.
- **Holes:** plants are told the land when made, and rocks the river's levels; the others have `setLand`. Left as it is.

Orin's first review (2026-12-24) sent this back: one lookup that throws would have failed in the first pictures, the scene's things did not belong in the graphics context, and layers would have shown before those they lie under. This is the second version, which Orin approved with four changes; they are in.
