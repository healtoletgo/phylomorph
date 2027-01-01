# Phylomorph as a library

*Design, 1 January 2027, by Mudra. Not built. Shawn asked for it that day: “Generalize phylomorph to be an actual library that websites can use. The
website has a scene, can control the view (with enough power that the movement editor and arising demo can both operate).” Orin reviewed it that day: build,
with changes, which are in this text.*

## What it is for

A website writes a scene in Phylomorph's language, gives it a canvas, and changes it as it likes. The Arising demo and the movement viewer become two
such websites: neither has a way in that others lack. That is the test of whether this is a library.

```html
<canvas id="scene"></canvas>
<script type="module">
  import { open } from 'https://phylomorph.healtoletgo.com/library/phylomorph.js';

  const scene = await open(document.querySelector('#scene'), `
    world {
      part opening = moment { date = "2026-06-21"; hour = 10 }
      part someone = person { where = @N/4m; facing = 180°; pose = "Lotus" }
    }`);
  await scene.change({ people: { someone: { pose: 'Staff' } } });
</script>
```

## The whole interface

| Word | What it does | It is now |
|---|---|---|
| `open(canvas, text, options)` | reads the scene, and answers once it shows | `createMountains`, and `start` in `host.js` |
| `scene.state()` | all that can change, as it is now: the view, the hour, the air, the style, each person, what is selected | `current()` |
| `scene.change(part, seconds?)` | brings any part of that to new values. Answers true when it is there, false if something else took over | `motion.come`, `change` |
| `scene.say(text)` | what a line does, as the line itself shows: `{changed}`; `{began}`, with `pause`, `resume`, `stop` and `at`; or `{added}`, with `remove` | `say` (`saying.js`) |
| `scene.watch(fn)` | calls `fn` before each picture with the state and what goes on; gives what ends that | each row's own timer |
| `scene.find(x, y)` | what is at a place of the canvas, and where. It changes nothing | `select`, `probe` |
| `scene.project(place)` | where on the canvas a place is, or null | `project` (`lens.js`) |
| `scene.close()` | lets all of it go | `destroy` |

`options`: `state` to open with, `messages` (below), `still`, and `made`, the address of what was worked out beforehand for a scene with a land.

- **The names in `change` are the language's** (`values.js`): `style`, not `look`; `pose`. A place is `[east, up, north]` in metres from the Eye.
- **The view is part of the state.** There is no camera object and no second way to turn. A drag is `change({pan, tilt}, 0)`.
- **What takes its own time takes no `seconds`.** A move from pose to pose is such a thing, so `seconds` with it is refused, as in the language.
- **Several scenes may be on one page.** They share the graphics device, programs and files, and no state.
- **Ready-made hands are apart.** `hands(scene)` gives the drag, scroll, pinch and keys that Arising has. A page that wants its own leaves it out.
- **Nothing outside the canvas.** The library makes no element, reads no address and listens to nothing but what it was given. Today the kernel
  reads `#volume` and `location.search`, and captions and a breathing's words add themselves to the page: those move to the demo.
- **Errors.** `open` refuses with the whole story. What fails later goes to `messages(one)`. Left out, the library shows it in a line over the
  canvas, the only thing it ever draws there. A browser with no WebGPU is such an error, with what to do.

## A person and the movement packs

**The language gets no new word.** A person already has a `pose`, and a score can give another: `someone { pose = "Staff" }`. Today the names are the
ten or so that were baked in. They become the library's. Which pack a pose is in says only which file it comes in: the library fetches that file
the first time one of its poses is named, with the moves between them. A name that no pack has is refused, with the nearest ones.

- The clips baked in the body file go, once every pose that the estuary and the tour use has its like in a pack and looks as good. `tree`, `warrior` and
  `triangle` are in no pack yet; `lotus` and `Lotus` must become one name.
- The way between two poses is the packs', through the poses between. Every pack requires Core, so any two are joined; nothing is made up.
- The other side of a pose is its written name, `"Boat, other side"`.
- The language's checker asks the packs which poses there are (`eval.ts` now refuses all but a baked round).

**A page that plays moves itself** has two things more:

```
pose: 'Staff' | Turns                  // Turns: how each joint is turned, and where the hips are
ways(from, to) → Promise<[{ by, seconds, stops, at(s) → Turns }]>
```

A scene's own time never runs back, and its scores only go forward. So a slider isn't a score: the page keeps its own clock and says
`change({ people: { someone: { pose: way.at(s) } } }, 0)`. With that the viewer needs nothing of its own:

| The viewer | How |
|---|---|
| Seek, pause, pace, loop, random | its own clock, and the line above |
| Side by side | one small scene for each of `ways` |
| Face and hands | two or three more scenes, given the same `Turns` |
| Mirror view | the canvas turned over in CSS |
| The figure | lines on the page's own canvas, through `project`, from `jointsOf(turns)` |
| Webcam | `Turns`, each picture |

- **Published:** poses, rules, and the ways learned from Kimodo. **Never published:** recordings, one person's motion, Kimodo's own clips. The build
  takes only what is marked as ours, and a test refuses the rest.

## A small scene opens quickly

Now `open` builds the whole estuary whatever is asked: the land and its grid, grass, water, 2.2 MB of things, every layer's programs. Instead
**the scene is asked what it has, and only that is fetched, built and drawn**:

- A layer is made if something in the scene is for it, and again when a line adds the first such thing. `SHOWN` becomes a table: a layer, and what
  asks for it.
- A scene that says no ground has a level one. **This is the hardest part:** 17 files read Bellstone's own numbers as they load, and a person's
  shape in each pose is worked out for one scene at a time. One body, made ready once, serves every scene instead.
- The look says what it asks of each form (Bardo's list at `/painted/#hacks`), so a painted scene builds no detailed one.
- **Aim:** one person on level ground shows within 1 s of a warm load on this Mac. (Tried below: about 0.25 s in headless Chrome.)
- **Until people come from packs, Bellstone's pictures stay the same to the pixel,** with the clock held.

## The Eye stays where it is

The principles never trade the fixed Eye, and the movement viewer goes round a body, looks from above and shows a face close by. Both hold (Orin's
answer): **things are brought to the Eye.** A person's `where` and `facing`, and the world's `eyeHeight`, can change like any other value. To go round
someone is to turn them; to come close is to bring them close. On level ground that looks the same as moving the Eye, but for one thing: the sun
falls on them from another side as they turn. On a land it is refused as yet, as their moves are solved for the ground they stand on.

**Tried, 1 January** (`src/arising/level.js`, and `arising/level-trial.html`): one person from the Core pack on level ground, drawn by Arising's own
renderer. Round them, from above and a face close by all work with the Eye where it is.

- **It opens in 0.2 to 0.3 s**, from the page's start to the first picture done (0.19 to 0.28 s, seven times of eight; once 0.7 s). Headless Chrome on this Mac, files
  from this Mac, a new browser each time. No phone and no slow line has been tried. 
- **Nothing stops the renderer from running with no river, meadow, rocks or trees.** `createMountains` is what can't: the trial does without it.
- **Poses by name work** (`src/arising/packed.ts`): a scene names poses, and the smallest pack that has them is brought, 60 KB for Core, 125 KB for the largest, and the body's
  measures beside it. Another pose is gone to from wherever the body is. A name that no pack has is refused with the three most like it. What is written for a page has no
  recorded person's way in it (`scripts/movement/pack-files.ts`, and a test).
- **The scene is its own text.** A world that says no ground, sea, sky, weather or opening has the library's (`world` in `prelude.form`): level ground without grass, on a fair
  summer morning. That needed no case in the evaluator: a part that a scene writes takes the place of the library's, and Bellstone, which writes all of them, compiles to the very
  same bytes. Its people have one body, made once (`scripts/arising-body.ts`, 0.5 MB), in place of Bellstone's 3.2 MB. What the trial can't draw yet, such as a
  rock, is refused by name.
- **Not right yet:** flesh is as in standing, so clothes crease wrongly in some poses. Only a person of 30 is drawn; another age is refused.
- **Bare ground is what its soil says.** The turf in it was a colour in the kernel, so that every scene had it. Now a soil may be a range of colours, as leaves and bark
  are, and goes from one to the other in patches. `ground` has earth to low turf, as Bellstone did; the library's level ground has earth alone.
- **The Eye's height is a value** and no longer a constant of the programs: the last number of the land's grid, which they read already. Raised while a
  scene is open, it gives the picture of one that opened there. The whole grid is made again for it, 12 ms on this Mac, so looking up and down by dragging needs less than that on
  a phone: on level ground nothing but what hides what depends on it. (So it is now: `seenFrom`, 0.13 ms, and the very same numbers.)

## Order

1. **One person on level ground**, given `Turns` by a slider: the interface where it is hardest, with the trial above.
2. **Packs and `ways`**, for a person in any scene. It is done when the moves that are baked for a scene's people are gone, and packs are the only source
   of a pose (out: `moves.ts`, `follows.js`, `motion.bin`, and the refusal in `eval.ts` of a pose outside the round). Two things are missing for that. Bellstone's yoga goes
   through the tree, the warrior and the triangle, which no pack that is built has. And packs are for level ground, where Bellstone's goes from 36 cm under the
   person's feet to 8 cm over them within 1.2 m, and the baked moves are laid on it (`grounded.ts`). Until then there are two sources, behind one function (`goes` in `bodies.js`).
3. **The Arising demo** on the library, with nothing of its own.
4. **The movement viewer** on it. **Done for the picture, 1 January,** before step 3, as Shawn asked for it first: its own renderer is deleted (`gl.ts`, `floor.ts` and the painted copy).
   Every view of it is a scene (`page/stage.ts`): the body, the face, each hand, each way side by side, and the body on `/poses/`. It brings the library by its address, as any website would,
   and uses `change` and `project` and nothing else. Still to come: its packs and ways through the library's `ways`; and a phone on this network can't open it, as a browser gives
   WebGPU only to https. The site (step 5) is the way for phones.
5. **The site**: a page with the example above running, the reference made from the code's own comments, and the movement viewer. There it has
   poses, packs, moves, side by side and the styles; not the sources' takes, recordings or generating.
   **The viewer is there, 1 January,** at `/movement/viewer/` (`design/viewer.ts`): the movement library's own page, which reads Arising's published packs (`page/files.ts`).
   Side by side is off for a move with one way, and that is most of them, as ways that people were recorded going are not published.

Each step is published by itself. `draw.js`, `mountains.js` and `layers.js` are Bardo's until the change of looks is on main.

## Language check

- **Words:** none new in the scene's language. In JavaScript: `open`, `state`, `change`, `say`, `watch`, `find`, `project`, `close`, `ways`, `hands`, and the kind
  `Turns`. `begin`, `add` and `touched` were in the first draft: one verb, `say`, does for the first two.
- **Kinds:** a scene, its state, and something going on. People are named in `poses` by their part's name, no longer by number.
- **Kernel:** it does not grow. `open` is what the page does now.
- **Second paths closed:** two renderers, two sets of poses, two ways to control a view, and two copies of the painted look.
- **Holes:** rocks, plants and words can be added while a scene runs, and people can't. Step 3 must close it, or every kind doesn't get every verb.
