# What says the scene

Shawn, 2026-12-23: drive V8 (Bellstone Estuary since 2026-12-24) from an authored source, not from values in code, and say what I think of it. (Tulku)

## In short

The scene already has a real language, and it is better than JSON would be. What was wrong is that the Eye did not read it: it read `bellstone-estuary.json`, a copy made from it once on 19 December, and a good deal of what one sees is said by neither. So:

- **`src/landfall/scenes/bellstone-estuary.form` is the source.** People and programs write that.
- **JSON is what it compiles to** (`bellstone-estuary.json`, `things.json`), made on every build, never edited.
- What is still said in code moves into the scene or the prelude, a piece at a time, each with no change to the picture.

## What it looks like

As it is authored:

```
part birchNear = birch { where = @226°/13.5m; height = 13m; crownWidth = 6m; crownBase = 5.6m }
part birchHillside = population {
  of = birch; where = within(@106°/62m, 16m); spacing = 8m; scale = 0.7..1.1 }
```

The same birch as JSON (what the Eye loads), and there are 556,000 pieces of plant behind lines like the second:

```
{ "kind": "tree", "x": -9.71, "z": 9.38, "height": 13, "crownWidth": 6, "crownBase": 5.6,
  "habit": "paper birch", "stems": 3, "number": 1840226071, "written": true }
```

The Form has units, bearings from the Eye, names, defaults, comments, one thing made from another, and errors that say what to write instead. JSON has none of them. A page that edits the scene should write Form; `print.ts` already does.

## Who says what today

| Said by | What |
|---|---|
| The scene (bellstone-estuary.form) | the coast, the ground and its summits, the river, the sea's level, every rock, tree, shrub and reed, the meadow's edge, the whitewater, the 20 views |
| The prelude | what each kind of thing takes, and its defaults |
| Code until step 2, now the scene | the weather, the Eye's height over the ground, the day, hour and latitude it opens at |
| The scene, but nothing listens | the sea's and sky's colours in bellstone-estuary.json's `materials` (things.json carries the water's) |
| Code, and should be the prelude's | what a kind looks like: leaf, bark, flower, grass, soil and stone colours; which flowers grow; each habit's girth, lean and roots; seeds and fireflies |
| Code, and right there | how light, air, water and wind work; how a shape is drawn; what the GPU can hold |

## Step 1: one source (no new words)

`npm run arising` makes `bellstone-estuary.json` from the scene each time. Re-deriving it gave the file in use exactly, so the picture is the same.

## Step 2: the weather and the opening

```
world {
  eyeHeight = 1.7m
  latitude = 40°
  part opening = moment { date = "2026-06-21"; hour = 10 }
  part weather = weather {
    cumulus = 0.28; windSpeed = 7.33m/s; windFrom = 81.5°; windGust = 0.75; visibility = 300km }
```

The first of `views` is where the Eye looks when it opens, as before.

### Language check

- Words: `windSpeed`, `windFrom`, `windGust`, `visibility`, `cumulus`: the ones Arising's data already had. `moment`: a day and its hour. `latitude` is the world's, as it is where and not when. `eyeHeight`, over the ground, beside `groundAtEye`; it replaces `eyeClearance`.
- Kinds: two forms in the prelude, `weather` and `moment`, each a part of the world; and a type, `Speed`, for the `m/s` the language could already write.
- Kernel: unchanged but for that type.
- Second paths: Arising's weather is now said once. Bedrock's copy (air.ts) and Landfall's (scene.ts) stay, as both are frozen. The kernel still has its own 1.7 (radial.rs); the page refuses to open when it and the scene differ.
- Holes: `moment()` in clock.js is an older, wider use of the word (eye.js already calls it `perspective`), and `eyeHeight` in blades.js means a height above the sea. Both to be renamed when Bardo is out of those files.

Reviewed by Orin on 2026-12-23: approved with changes, all taken above but the two renames.

## Step 3: what a kind looks like

A kind's look is a matter, and `matter` is already a word: a rock takes one, a tree does not. Give `tree`, `shrub`, `reed` and `grass` theirs (`leaf`, `bark`), and `grass` its `flowers`, with today's numbers as the prelude's defaults. A matter is only colour, roughness and what light it lets by, so a trunk's girth, lean and bark relief need inputs of their own. This is the largest hole: one cannot write a red maple today without editing a shader. It waits for step 2 and its own review.

The design, for Shawn to read before any of it is built: [plant-looks.md](plant-looks.md).

## What I think

- The language is good. Places as bearings from the Eye are the right idea: they say the scene as one sees it.
- Its weak point is the last step: things are authored as shapes and placed well, but their looks are code. Step 3 matters most.
- Two names are off. `habit` should go: once looks are inputs, a `birch` is a tree with a birch's, as the scene already says it. And the scene is one flat file of 480 lines: `part` groups help, but the 53 `fieldRock`s are positions traced from the V8 pictures, not authored; a `population` with a number would say them in two lines, at the price of moving them.
- An edit needs a build (about 5 seconds). The evaluator is plain TypeScript and Landfall ran it in the page, so the Eye could read the Form live. That would make the scene something to play with, and is worth more than any editor of JSON.
