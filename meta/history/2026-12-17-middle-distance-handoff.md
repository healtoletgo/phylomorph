# Landfall, the middle distance: handoff, 2026-12-17

Read first: CLAUDE.md and the memory index. **Live: d7edd9ae** (`main`). Nothing below is pushed or live.

## What Shawn asked for

1. "do the river bank, then reshape hills, grow forests, and give far flowers shape." Pictures after each step.
2. "there are 6 more images in Downloads that we should pull in as reference photos for V8 scenes." **Not started.**

The near meadow, river, coast and 20 viewpoints were to stay where they are, and the mountains improbable.

## The six photos

In `~/Downloads`, all dated 2026-12-17 07:08 to 07:09. Going by their names, they are the six tiles missing from the
16-view sheet; nobody has opened them yet:

`225-SW-River-Mouth.png`, `247.5-WSW-Sweeping-Coast.png`, `270-W-Open-Ocean.png`, `292.5-WNW-Rocky-Headland.png`,
`315-NW-Coastal-Hill.png`, `337.5-NNW-Woodland-Refuge.png`

They belong in `meta/refs/landscape/`, beside the first ten (named like `202-ssw-solitary-tree.png`) and
`contact-sheet.png`. So `225-sw-river-mouth.png`, `247-wsw-sweeping-coast.png`, and so on. Shawn has said reference photos
can be committed. Afterwards, update the memory note `reference-photos-contact-sheet`, which says only ten are there.

## 1. River bank: built, needs finishing and publishing

Local branch **`landfall-bank`**, one commit on d7edd9ae, not pushed. Its work copy is
`/private/tmp/claude-501/s/658510888025/scratchpad/bank`, which a cleanup can remove; the branch is safe in the repo.

**What it does.** Shrubs and stones line both banks, and the rushes are taller. New words in the scene language:
`population` (many of one rock, tree, fern or shrub wherever a field is over 0), `shrub`, `within` (near a place or a
course's edge) and `low` (the partner of `high`). `grove` and the `woodland` form are gone; groves are populations.

**To finish:**

- `npm run quick` **fails** on line length only, at last run: `src/landfall/lay.ts:2`, `src/landfall/prelude.form:159`,
  `src/landfall/trees.ts:604`, each 122 characters (limit 120). Run it again after wrapping.
- **The commit message's quote is an unsourced paraphrase.** Amend it before pushing. Meant instead: "Whatever is
  dependently co-arisen, that is explained to be emptiness." Nagarjuna, Mulamadhyamakakarika 24:18, tr. Jay Garfield.
- The same message says two dropped groves were "high in the mountains"; check that, or say only that no tree ever stood in
  them (`alpineGrove`, `easternGrove`).
- Then push, confirm the deploy, and remove the work copy.

**Checked:** orin reviewed the design and then the diff. Its four defects and the small points were fixed; a fresh review of
those fixes was not done. Probes of 12 bad inputs give the right line, except that the missing-`spacing` fix was probed
before its last edit (`help` for a wrong property name). Good by eye at 10:00, 20:00, 23:48 and with trees at 0.4 growth.
Frame cost over two views: 6.8 and 7.5 ms before, 7.6 and 7.9 ms after. Both orin runs are in `meta/tokens.md` on the branch.

**Still visible:** the near shore at the bend is a fairly clean edge; a few bank stones look blocky.

**Tell Shawn** (orin asked for this): the groves' ovals became circles, and per-tree variation of crown shape within a grove
is gone.

## 2. Hills: a promising trial, not committed

The trial is only in the scratchpad (`hills.txt`, `hills.py`, work copy `hill`), so it is repeated here. In
`src/landfall/scenes/v8.form`:

- remove the pins `control05`, `east`, `easternShoulder`, `northeastHill`, `foothills`, `valleyHill`;
- lower `control04` from 14.35m to 9.5m and `control02` from 7.35m to 5m (both 100 m from the eye);
- `masses = high([alpine.relief, hills.relief])`;
- add, before `part eye`:

```
    part hills = range {
      from = 15°
      to = 150°
      level = seaLevel
      near = 480m
      far = 2800m
      saddle = @E/420m/18m
      saddleRadius = 170m
      number = 7
      spacing = 420m
      evenness = 0.45
      massRadius = 420m..900m
      massHeight = 0.25..0.7
      reachIn = 500m
      reachOut = 1100m
      smoothing = 45m
      gullyScale = 230m
      gullyDepth = 0.15
      roundRadius = 14m
      power = 1.05
      contrast = 1
      edge = 300m
      ridgeRadius = 420m
      ridgeFalloff = 1
      part northTop = pin { where = @NNE.75/1800m/260m; radius = 700m }
      part middleTop = pin { where = @ENE.2/1150m/215m; radius = 420m }
      part eastTop = pin { where = @E.35/760m/142m; radius = 300m }
      part valleyTop = pin { where = @ESE.5/1250m/150m; radius = 420m }
    }
```

**Result:** grassy, no page warnings, folds and several ridges to the north-east and south-east, and the dark rock hill is
gone. But the ENE to E hill still reads as one big dome that hides the mountains behind it, and the scene now has low ground
before it. Next: lower or split `middleTop` so ridges overlap, then compare with tiles 067, 090, 112 and 135. An earlier trial
(summits 96 to 190 m, deeper gullies) was all cliffs: keep slopes under about 45°. The seven near control points matter to the
near meadow, so look at that too. Not yet checked: the 20 viewpoints, frame cost, where the trees on the old hills now stand.

## 3. Forests on the far slopes: not started

Use `population`: thick in hollows, thinning to single trees at the edges. The obstacle is cost. One pine measured:

| Distance | Pieces | Time to make |
|---|---|---|
| 150 m | 2,434 | 3.35 ms |
| 400 m | 1,076 | 1.18 ms |
| 800 m | 717 | 0.83 ms |
| 1,500 m and beyond | 651 | 0.77 ms |

So a thousand far trees is about 650,000 pieces and 0.8 s of making. Two savings to try: make far trees with fewer pieces
(they stop getting simpler past about 1 km), and don't make trees hidden behind nearer land. Earlier, 489 of 612 trees were
hidden yet still made; the test is `Trees.hide`, whose horizon in scene.ts reaches only 1,024 m (`GRASS_REACH`). Any simpler
far tree must match the near one where they meet. Measure opening time as well as frame cost.

## 4. Far flowers: not started

They are smudged patches; they should be drifts that follow the land. The code is in `src/landfall/populations.ts`; its
covers, heads, strips and the water's mirror must agree. Run `scripts/landfall-zoom.ts` on this change: it last gave 0.189
against its 0.08 limit, before round 8.

## Also open

- The full check and the iPhone have not been run on any of this, nor on what went live today.
- Uncommitted and not ours to commit: `shot.png`, `meta/reviews/landfall-dreams.html` (37 MB). Leave the stash "Codex round 8
  as it left it"; that work is already published.
- Useful scripts in `/private/tmp/claude-501/s/658510888025/scratchpad`, if it survives: `views.sh` (several views in one
  go), `go.sh` (lint, types, tests, build), `perr.mts` (the bad-input probes), `count.mts` (the table above).
