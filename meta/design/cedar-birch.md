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

`height` is the tallest stem's, `crownWidth` all their crowns together. Stems are made in `treeOf`, so every habit can have several.

What a habit is, is gathered in one table in trees.ts (`HABIT`): how it grows, its girth, lean, roots, crown and needles, its leaf pictures, and its number in the shader, where the colours and the bark are looked up by that number. A fifth tree is one row, one way of growing, and its pictures.

## Language check

- Words: two values of `habit` (the common names, as `"pine"` is one). `stems` is reused with the meaning it has on shrub and reed. No new form, kind or verb.
- Kinds: only `tree`. A `population` of either works as it does for any tree.
- Kernel: unchanged.
- Second paths: `habit === 'pine'` was asked in nine places (Orin's count); the table replaces them. The trees are said in `v8.form` with everything else that stands there. Landfall read that file too, so its last build was frozen first.
- Holes: closes "a tree with several stems".

## Open, for Shawn

- `habit` means a plant's form of growth, and a paper birch is deciduous too, so the four values are not of one sort. Orin recommends `species`, with a real species for `"deciduous"` (seven uses, all in v8.form).
