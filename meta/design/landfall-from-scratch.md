# Landfall, if written today (2026-12-17)

Shawn asked: reviewing the code as it is, what would a rewrite do differently, for radical simplicity, expressiveness and
speed, with the look and the feel kept or bettered? This page is a review and a proposal. Nothing here is built; what
is decided is at the end.

## Conclusion

**The eye never moves, and almost nothing in the code is built on that.** It is a general terrain engine with a fixed
eye in it. Written today, Landfall would be a machine that knows what lies in each direction, worked out once a place.

1. **Three kinds of thing drawn, not about a dozen:** surfaces (land, rock, water), pieces (every leaf, blade, petal,
   twig) and air (sky, haze, mist).
2. **One way to get coarser:** a coarse piece is summed from the fine ones it stands for, by code, never matched by eye.
3. **Plants described in Form,** by the same few words as everything else, not in TypeScript.
4. **One graph of what depends on what,** in place of hand-written keys, caches and orders.
5. **Not all at once.** About half of today's code is right and is kept. Replace the middle in four steps, each live.
   The first step is an experiment that can prove this page wrong.

**Speed, honestly:** edits can be ten times quicker or more. Frames that grass fills cannot: the earlier study
(render-rethink.md) put the limit at 2 to 4 times, because the blades do move, and I found nothing to overturn it.

## What is right, and kept

| Kept | Why |
|---|---|
| The field graph: shape hash for programs, value hash for bakes (`field.ts`) | Sound. Moving a summit leaves the shape and its GLSL identical (checked) |
| Store plus tail: coarse land baked, fine bands added by footprint | No seam by construction |
| The trees' method: one list of eye-facing pieces, sorted once, the same at every zoom | The only plant with no hand-off, so no seams to fix. It is the model for the rest |
| One frame block, one wind, one `output_`, integer hashes with named streams | Each ended a family of bugs |
| The skins: rock, snow, bark, water's light; the sky | This is the look. Port it, never redo it |
| The exact drag (`follow.ts`), one loud place for errors, the 10 s gate | They work |

## What the review found

Measured on the M2 Max, phone layout unless said. Counts are from commit 717b8dc7.

### 1. The meadow is drawn five ways, and they must be made to agree
Blades in rings (`GRASS_VS`), standing picture strips, pictures lying on the ground, a marched volume, and the ground's
own green far off. Flowers add near, far and average forms. Constants tie them together by hand (`VOL_K`, `THIN_BAND`,
`standsFor`, `hidden`). This week's brightening on zoom, the tufty middle distance and the pale far drifts were all this
one fault. The marched volume is now only the study switch's other branch, yet it is still compiled into the program.

### 2. An edit does the whole world again: 542 ms a move
Dragging the alpine summit, median of 12 moves:

| Part | ms |
|---|---|
| Evaluating the text: lays all 13,040 plants again, though no forest moved | 237 |
| Programs and bakes, 11 bakes a move | 223 |
| The frame | 83 |

The backlog has it at 178 ms on 2026-12-15. **A plain bug is in there:** the program cache holds 32 and the world needs 41, so each
move drops 20 programs and compiles them again. With room for all, compiles go from 240 to 0 and the move to 472 ms. So
the bug is a symptom: nothing knows what depends on what.

### 3. Dependencies are written by hand
`Spine` (`scene.ts`, 2,716 lines) holds its state in over a hundred fields, with some fourteen string keys (`groundKey`,
`woodKey`, `stonesKey`, `cragKey`, ...) that must each name everything their result reads. Leaving one out shows a stale
picture, silently. `boot()` in `main.ts` is one function of 1,521 lines.

### 4. Every phenomenon brings its own machine
41 programs. Each plant part, stone, rock, strip and blade has its own placement, culling, growth, level of detail and
light. The sun is applied in three styles (`shade`, `bladeShade`, the trees' own). The water's mirror needs a fourth
drawing of the land and a picture of each of 224 trees.

### 5. The language stops where the interesting part starts
- A `tree` has five inputs. What makes it a pine is about 180 lines of TypeScript, chosen by a word, `habit`.
- A tree cannot write its `matter`. Its colours, the tree line, how deep a reed stands, the weather and the wind are
  constants in TypeScript.
- `worldOf` tells kinds apart by which members they happen to have: `tuftWidth` means grass, `relief` a range, `of` a
  population. There are 65 tests on a kind or habit in the code.
- The sky is 10,000 lines, a third of everything, and the scene can ask it for two colours and the air's tint.

### 6. Work is done on the wrong clock
- 876,000 plant pieces are built in JavaScript at each opening: 1.2 s, 80 bytes each, 70 MB, with wood stored twice.
- 71% of the plants (6,786 of 9,565) are hidden by land for good and are still evaluated, placed and tested.
- The blades are listed again for every turn, though what stands in a direction never changes.
- 19 field functions are written twice, in TypeScript and in GLSL, and a probe exists to catch them disagreeing.

### 7. The measuring does not measure
`npm run cost` reports that leaving parts out makes frames slower (most of its savings are negative). It cannot see a
change under about 1.5 ms. The page's own bench, switching a part on and off, is sound: use that.

## The design

### The eye comes first
Space is kept by direction. Around the eye are some hundred sectors. Each holds what stands in it, nearest first, with
everything hidden for good left out. Turning picks sectors; zooming picks how deep to read each. Neither lists, sorts,
bakes or uploads anything. The order needed for soft edges is free, because from a fixed eye it never changes.

### Three kinds drawn
- **Surface:** land, rocks and water. A height or shape, a skin, and for water its waves.
- **Piece:** a small thing facing the eye, with a place, a way it points, a size, a matter, its limb and its number. A
  blade, a needle shoot, a leaf, a petal, a seed, a stretch of bark, a firefly. One program, one record of about 32 bytes.
- **Air:** sky, haze, mist.

All three meet one light function: matter, normal, what the light passed through, in; colour, out. A new plant is then
data. A new look for light reaches everything at once.

### Coarser by summing, not by matching
Pieces form a tree: shoot, bough, crown; blade, tuft, patch. A parent's colour, coverage and spread of normals are
**worked out from its children by the same light function**. The view reads down each branch until a piece is about a
pixel or two. Brightness then holds at every zoom by construction. No crossfade: children part from their parent's place
and gather into it.

This is the largest simplification and **the main risk**. Averages of lit, overlapping blades are not exact: how blades
hide each other changes with the angle. The experiment below tests exactly that.

### One graph
Each thing made says its inputs and how to make it. The system works out order, reuse, freeing, stepping and the keys.
Each belongs to one clock:

| Clock | What is made on it |
|---|---|
| Edit | only what reads the edited value |
| Place | land stores, pieces by sector, what is hidden, the mirror |
| Light (the sun has moved) | shadows, the air's colours |
| View | which sectors, how deep |
| Frame | wind, waves, clouds, the picture |

### Form describes things down to the leaf
`population` already says "many of one thing, where, how far apart, how varied". Let its `where` be a place **on a thing**
as well as on the land, and it also says limbs on a trunk, shoots on a limb, petals round a head and blades in a meadow:

```
let pine = tree {
  part trunk = strand { length = height; width = height / 22; matter = pineBark }
  part limbs = population {
    of = strand { length = 0.27 * height; width = 9cm; matter = pineBark
      part shoots = population { of = leaf { length = 35cm; matter = needles }; where = along(self); spacing = 12cm }
    }
    where = along(trunk, 0.3..1); spacing = 40cm; scale = 0.7..1.2
  }
}
```

(A sketch: the grammar is not settled.) The weather, the wind, the tree line and fireflies become ordinary values of the
scene. `habit`, `thingForms`, the sniffing in `worldOf` and the 65 kind tests go.

### The GPU makes the world (WebGPU)
Compute shaders grow the pieces, cull them and write the draw counts. The field functions are then written once. Pieces
need not cross from JavaScript. Safari has WebGPU from iOS 26, Chrome on desktop and most Android phones, Firefox on
Windows and recent Macs but not yet on Android ([status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)).
**One renderer, not two:** a device without it would keep today's Landfall, frozen. This is Shawn's to decide.

## What it should come to

Estimates, to be proved, apart from today's column.

| | Today | Rewritten |
|---|---|---|
| Code, without the sky | about 22,000 lines | 8,000 to 10,000 |
| Programs, without the sky | 41 | about 12 |
| Ways the meadow is drawn | 5 | 1 |
| A new plant | TypeScript, GLSL and a kind | a form in the scene |
| Moving a summit | 542 ms | under 33 ms |
| Opening, this Mac | 2.4 s | under 1 s |
| Frame, grass filling the view | 5 to 6 ms a draw | 2 to 3 |
| Turning | a listing, the ground again at each pixel | no more than a still frame |

## Order: an experiment, then four steps

**The experiment (one session): the meadow as summed pieces.** "Rolling grass hills" only, on its own page in WebGPU.
It tests the two riskiest claims at once: summing, and WebGPU on the iPhone.

| | Go on | Stop |
|---|---|---|
| Mean colour from 5 to 50 degrees | within 4% with no fitted constant | over 8% |
| Near grass beside today's, Shawn looking | as good or better | anything lost |
| iPhone, warm, still and turning | 60 fps | under today's |

If summing fails, grass keeps its own drawing for far off, and the rest of the plan still stands. If WebGPU fails, the
design fits WebGL 2 with the pieces made in a worker.

1. **The graph.** Replaces the keys and caches under today's renderer. No pixel changes. Moving a summit gets quick.
2. **Pieces.** Trees first (nearly there), then flowers, stones, reeds and grass. Delete each old way as it is replaced.
3. **Plants in Form.** The TypeScript pine becomes a form that grows the same tree.
4. **Surfaces and the mirror.** The land's skin kept by direction; the mirror drawn from the same pieces.

**A rule for every step: it ends with fewer ways of drawing than it began.** That is the lesson of the last week: each
quick improvement added a way and left the old one in.

## What I would not do

- **Keep the finished picture and redraw a slice at a time.** The fastest by far, and already refused for its look.
- **Throw everything away.** The looks took hundreds of small judgments. They live in the skins, which port as text.
- **Make one mechanism draw everything.** Land and water are surfaces; forcing them into pieces would cost both.
- **Simulate** water, growth or light. Nothing in the look needs it.

## Shawn's directions, tested

- *"One representation at every zoom"*: right, and the trees prove it. The meadow never got it, and pays every week.
- *Rapid prototypes, fewest tokens*: good for finding the look, and the cause of most of finding 1. Pair it with the
  rule above.
- *Radical speed*: the edits and the opening, yes. The frame is mostly moving grass at full quality; expect 2 times.

## Language check

- **Words:** `strand` (a tapering length of wood or stem) and `leaf` (one flat piece) are new; `strand` is already the
  code's own word. `population`, `where`, `spacing`, `scale`, `matter` are reused. `along` is a new function giving
  places on a thing.
- **Kinds:** `tree`, `shrub`, `fern`, `reed` and flowers stop being kinds the engine knows, and become forms. Each can
  be named, passed, overridden and nested, as now.
- **Kernel:** it grows by one thing: a place can be on a form, not only on the land. Shawn: yes.
- **Second paths closed:** `habit`; grass as its own form beside `population`; colours in code beside `matter`.
- **Holes:** what `where` means on a thing that is itself growing or swaying is open.
- **Review:** not yet seen by Orin. It must be before step 3.

## Shawn's answers (2026-12-17)

1. WebGPU only, with today's version kept for older devices? **Not answered.** He asked which iOS his phone has. His
   pasted reports say iOS 27.2.1, in Chrome 159. Whether WebGPU works there is for the experiment to show.
2. May a place be on a thing, not only on the land? **Yes.**
3. Run the meadow experiment? **Yes.** Codex takes it: meta/history/2026-12-17-simplify-handoff.md.
