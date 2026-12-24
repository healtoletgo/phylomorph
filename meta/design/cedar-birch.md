# White cedar and paper birch

Shawn, 2026-12-23: the two trees common round their home in Ottawa, each true to its kind. They stand in the V8 scene, in the Eye.

## What each is

**White cedar** (Thuja occidentalis). A narrow, dense cone or column, 8 to 14 m high and about a third as wide, leafy nearly to the ground, its tip sometimes forked. Its limbs are short; they dip and then turn up at the end. The foliage is not needles: flat fans of tiny overlapping scales, branching in one plane like a pressed fern, yellow green, bronze within. The trunk flares widely at the foot, often leans or curves, and often parts into two or three near the ground. Its bark is grey over red brown, in long narrow strips that run up the trunk, cross at a slant and fray.

**Paper birch** (Betula papyrifera). Slim, often two to four stems from one root leaning apart, 12 to 18 m high, with an airy oval crown that begins high up. Bark chalk white, with short dark lines across it (never along), curls peeling sideways that show orange pink beneath, black chevrons where a limb leaves, and black, rough at the foot. The limbs are thin, dark and rising; the twigs fine and drooping. Leaves small, egg shaped, pointed and toothed, a light green that lets the sun through.

## How it is said

`habit` on `tree` takes two more values: `"white cedar"` and `"paper birch"`. A tree gets `stems: Number = 1`, the word `shrub` and `reed` already have, for how many rise from its root; every habit can take it.

```
part cedarA = tree { where = @N.2/18m; height = 10m; crownWidth = 3.2m; crownBase = 0.5m; habit = "white cedar"; stems = 2 }
```

What a habit is, is gathered in one table in trees.ts, read everywhere that now asks `habit === 'pine'`: how it grows (`grow`), its trunk's girth, which leaf pictures, which bark, and the shader's number for its colours. A fifth tree is then one row, one way of growing, and its pictures.

## Language check

- Words: two values of `habit` (the common names, as `"pine"` is one). `stems` is reused with the meaning it has on shrub and reed. No new form, kind or verb.
- Kinds: only `tree`. A `population` of either works as it does for any tree.
- Kernel: unchanged.
- Second paths: `habit === 'pine'` is asked in six places today (trees.ts, ground-cover.ts, the shader's `crown.w`); the table replaces them.
- Holes: closes "a tree with several stems". `"deciduous"` is a class where the others are species: it stays, because old scenes say it.

## Open

- Landfall (frozen) reads the same scene file and the same trees.ts, but has its own shader and 8 leaf pictures. The new trees must not break it: they are placed only in the Eye, or Landfall draws them with the leaves and bark it has. Proposed: the Eye adds them from its own list, so the frozen page keeps its picture.
