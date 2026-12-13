# The landscape language: the problem

Shawn, 2026-12-12: think hard about an expressive language for mountains, land, plants and water. It should be a very simple language with a simple UI, for making trees of objects, lands, features and textures, so a person can paint terrain quickly and expressively and get natural-looking land.

This page only describes the problem. It proposes no solution. Read it with meta/intention.md and the language principles (~/.claude/skills/language-design/principles.md).

## What is wanted, in Shawn's words, unpacked

- **One language** covering mountains, land, plants and water: one way of saying things, not four tools.
- **Very simple:** a kernel that fits on a page; everything else derives from it.
- **A simple UI:** the language's own shape is what you touch. It works on a phone.
- **Trees:** things are built from parts, and parts from parts (a range of hills holding hills holding rocks; a forest holding trees holding boughs). A tree can be named, reused and edited at any level.
- **Objects, lands, features, textures:** these are probably fewer kinds than four words suggest. Finding how few is part of the problem.
- **Paint:** the main gesture is a stroke or touch on the land itself, not filling in a form.
- **Expensive and expressive** (heard as "expansive" or "expressive"): big results from small gestures. One stroke can make a mountain range.
- **Natural-looking:** what comes out reads as land shaped by time, water and growth, not as noise.

## What exists today

The project already has several partial languages. They don't share a kernel.

| Area | What it has | Where |
|---|---|---|
| Land | `land = [step, …]`. A step is an op with flat values, from about 25 ops: sources (noise, cone, flat, island, path, sea, cells, gullies), filters (curve, terraces, blur, sharpen, round, detail, …) and merges (union, scatter, multiply, mask, carve, replace, warp, blend, regions). A merge takes `with: [land]`, so a land is already a tree. Values are numbers or ranges, in metres and polar places. | src/phylomorph/terrain/language.ts |
| Ground material | One word per step, from four: soil, rock, snow, grass. A scene table gives each its colour. | language.ts MATERIALS, materials.ts |
| Rivers and coast | Courses: points with a width and depth at each end, bank slope and flow. The `sea` step has a coast, beach, tide and swell. Breakwaters are courses with a negative depth. | terrain/course.ts, coast.ts |
| Water features | calm, turbulent, ripple, wave, cascade, whirlpool, wavemaker, boil: stamps at a place, folded by mean or by over. They are stored outside the land, as `water?: unknown` in the config. | water/features.ts, meta/design/water-vocabulary.md |
| Grass | One meadow at every distance, its own system. | terrain/grass.ts, meadow.glsl |
| Plants | Trees, shrubs, flowers and grasses ported as drawing code (`@ts-nocheck`). They have no words in the land language. | src/phylomorph/growth.ts, plants.ts |
| Ink | Things as drops that move, neck, merge and part. One record (`Thing`) whatever the form. | src/ink/ |
| Numbers | One number per thing, a sub-stream per part. Any periodic number may be a range. | water/ranges.ts, memory |

Already said, and already constraining: one record for every thing; every property works on every kind of thing; transitions happen in the ink; light, air and time never change shape; plain industry words.

## The seams: where the present languages don't meet

- **Water is a second language.** The land speaks in steps; the water in features stored beside the land (`water?: unknown`). A river is a land step (a course) but its whirlpool is not.
- **Plants have no words.** A forest can't be said in the land language. Grass is a global system, not a thing placed somewhere.
- **Materials are a closed list of four,** set per step. Nothing says "rock where it's steep" or "snow above the line, thinner on the sunny side".
- **Things don't respond to each other.** Grass doesn't know where the water is. Trees don't know the slope. The figure had to be taught to find dry land by hand.
- **Places are written two ways:** polar (distance, angle) in the land, and metres in x/y in the water lab.
- **The UI is per page:** Terrain's sheet, the water lab's sheet and the studies are each their own editor over their own data.

## The dimensions of the problem

### 1. The kinds of things
What kinds does a landscape need, at the fewest? Candidates people reach for: ground (height), material (what the surface is made of), water (where and how it moves), growth (plants, from moss to forest), objects (rocks, buildings, bodies), and features (named phenomena: a cascade, a cliff, a meander). Are features just objects? Is a texture a material at a small scale? Is a forest an object or a field of growth? Is a river a feature of the land or a thing of its own? Which of these collapse into one kind is the central question.

### 2. How things depend on each other
Nature is coupled. Water runs downhill and carves. Plants grow where there is water, soil and light, and not on cliffs. Snow lies above a line and in shade. Rock shows on steep slopes. Beaches form where the sea meets gentle land. So the language needs some way to say "this depends on that", read from what is already there:
- slope
- height
- wetness
- distance to water
- exposure to sun or wind
- what lies under it

The open questions:
- Is the dependence explicit (the author wires it), implicit (every thing reads the world below it), or a fixed order (land, then water, then soil, then growth)?
- How does it stay compositional, with no action at a distance a reader can't see?

### 3. Scale
The same language has to work across all of these:
- **10 km:** ranges and valleys.
- **100 m:** hills and rivers.
- **1 m:** banks, rocks, bushes.
- **1 cm:** pebbles, grass blades, ripples.

The detail shown depends on distance from the experiencer, and the 2½-D compression is already built. Do different words work at different scales, or does one word scale? How does a mountain, said once, bring its own rocks, scree and grass at the small scale without the author saying them?

### 4. Painting versus describing
Two ways of authoring pull against each other:
- **Describing:** a tree of steps, as now. It can be edited precisely, named and reused, and it survives undo and sharing. It is slow to make big natural shapes this way.
- **Painting:** strokes on the land, which are fast, expressive and bodily. A stroke has to mean something that can be edited later; a stroke that bakes into pixels can't be reopened.

The problem is how a stroke becomes a word: a stroke is a place-and-shape argument to a thing. And what does a brush hold? Candidates: a whole thing ("mountains"), a modifier ("rougher", "wetter", "older"), or a material.

### 5. Where variety comes from
Natural land is never repeated, and every part differs within one character. The project says one number per thing with a sub-stream per part, and ranges on any number. What decides the character (the kind of mountain) and what decides the instance (this mountain)? How does a person change the character without losing the instance, or reroll the instance while keeping the character? (The water lab's open item, "removing an item reseeds those after it", is an early case of this.)

### 6. What makes land look natural
The reason noise alone looks false:
- **Drainage:** every slope leads to a valley.
- **Erosion and deposition:** sharp above, smooth and filled below.
- **Strata:** layers, terraces, cliffs.
- **Coherence:** the river, the green banks and the bare ridge agree.
- **History:** land is the result of a process.

Questions:
- Does the language say shapes (a cone, a ridge) or processes (uplift, rain, time)?
- Can it say both, with processes as filters on shapes?
- Are processes cheap enough to stay realtime, or do they bake when a thing changes?
- Is "natural" the default, so that the author has to work to make something unnatural?

### 7. Time and transformation
The landscape changes:
- the tide and the day;
- seasons, and growth over years;
- the dream-like transformations of meta/intention.md: land becoming ink, a thought becoming a flower, a mountain becoming a word.

Does the language describe a state, or a state over time? Can any thing in it surrender its matter to another (intention 5)? That says the kinds can't be closed boxes.

### 8. The UI as the same language
The UI is the language spoken by hand. Its parts:
- what can be pointed at;
- what can be done to it;
- what happens.

It has to show the tree without becoming a tree-view app, on a phone, in the same space as the landscape. Intention 3 says the interface is ink at the camera plane, not a separate panel world. Selecting a thing, painting where it is, opening its parts, naming it, copying it and reusing it should be the same few gestures for every kind.

### 9. Sharing and keeping
A landscape lives in an address (the whole scene in the URL), so the language's text form is small and stable. Old addresses have to keep opening as the language grows. That means versions and migration (migrate.ts already exists). Can a named thing (my granite range) be shared and reused in another landscape?

### 10. Cost
The result is drawn in the browser at 60 fps on a phone. Every word has a price on the GPU. Expressiveness that can't be drawn in realtime isn't expressiveness here. Some things can bake once (land, drainage); others run every frame (water, wind, growth). Is the line between the two visible to the author, or hidden?

## The central tensions

- **Simple kernel against natural richness:** few words, yet land that looks shaped by everything at once.
- **Painting against editing:** the stroke's immediacy against the tree's permanence.
- **Explicit against emergent:** the author's say over every part against things that respond to each other on their own.
- **Shape against process:** saying what is there, or saying what happened.
- **Character against instance:** what kind of thing it is, and which one.
- **Closed kinds against universal transformation:** a forest that is clearly a forest, and also ink that can become anything.
- **Expressive against drawable:** every word has to pay its way in frame time.

## Questions to settle before any design

1. What is the smallest set of kinds? Is "a thing that occupies a region of the land and changes what is there" one kind for ground, water, growth and objects?
2. Is the land a tree, a stack of layers, a set of fields, or a set of things that read fields?
3. How are dependencies said: by reference, by reading the world below, or by a fixed order?
4. What is a stroke, in the language's own terms?
5. Shapes, processes, or both? If both, which is the kernel and which derives?
6. Where do the existing words go? The ~25 land ops, the water features, courses, the sea, materials, grass, plants. Which stay, which merge, which become sugar? (Shawn: renames are reviewed; read the decided words first.)
7. What is the one number of a thing made of many, and how do its parts get theirs?
8. How does a landscape take part in the ink: its matter able to leave and become something else?

## What counts as success

- **A few gestures:** a person paints a valley with a river, wooded banks, a rocky ridge and snow on top, and it reads as real land.
- **The kernel fits on a page:** every word is in it or derived from it, and the kinds × forms table has no holes.
- **Every kind gets every verb:** select, paint, name, copy, reuse, transform and undo work for mountains, water, plants and objects alike.
- **Water and plants are no longer languages of their own.**
- **The address stays short;** old addresses still open.
- **Drawable:** 60 fps on Shawn's iPhone.

## A proposed answer, kept for study

[form-language/](form-language/README.md) holds Form Language 0.2 and its full handoff and research archive. It is a design worked out outside this repo that writes the whole V8 coastal scene in one nested language. Shawn has accepted its direction; its details are still provisional, so judge them against this page.

## Not in scope here

- A solution, a kernel or a UI.
- Renames of existing words.
- Choosing algorithms (erosion, scattering, growth).

Those come after Shawn reads this page. Any design that follows carries the language check, and an `orin` review before it is built.
