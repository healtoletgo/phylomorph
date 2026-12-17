# Landfall, the middle distance: handoff, 2026-12-17

Read first: CLAUDE.md and the memory index. Brought up to date later the same day: steps 1 to 3
and the photos are live on `main`; step 4, the far flowers, is next.

## What Shawn asked for

1. "do the river bank, then reshape hills, grow forests, and give far flowers shape." Pictures after each step.
2. "there are 6 more images in Downloads that we should pull in as reference photos for V8 scenes." Done: `meta/refs/landscape/` has all sixteen.

The near meadow, river, coast and 20 viewpoints were to stay where they are, and the mountains improbable.

## 1 to 3: river bank, hills, forests: live

- **Bank.** Shrubs and stones by `population`. Still visible: the near shore at the bend is a fairly clean edge, and a few
  bank stones look blocky.
- **Hills.** `hills`, a second `range` in `v8.form`. A range's crest runs to its saddle at the lowest summit's height, so
  a near saddle is a wall: keep it far. The mountains had ended at east in a cut face that the old dome hid; `edge` and
  `to` of `alpine` bring them down instead.
- **Forests.** Four populations (`northForest`, `middleForest`, `easternForest`, `valleyForest`): 8,756 plants, of which
  6,767 far ones are behind nearer land and are not made. A far pine is about 330 pieces or fewer, from 650; those nearer
  than 157 m are the same to the last number. The making stops for the page every 6 ms.
- **Measured** (M2 Max): frame 8.2 ms before the hills, 9.8 to 10.3 ms now on the desktop, 6.6 to 7.1 ms on the phone
  layout; opening 1.55 s to 1.9 s; its longest freeze 0.7 s to 0.47 s. What the 0.47 s is has not been looked into.
- **Not run on the iPhone.** A shadow that a far, hidden tree would throw over its ridge at low sun is no longer drawn.

## 4. Far flowers: not started

They are smudged patches; they should be drifts that follow the land. The code is in `src/landfall/populations.ts`; its
covers, heads, strips and the water's mirror must agree. Run `scripts/landfall-zoom.ts` on this change: it last gave 0.189
against its 0.08 limit, before round 8.

## Also open

- Uncommitted and not ours to commit: `shot.png`, `meta/reviews/landfall-dreams.html` (37 MB). Leave the stash "Codex round 8
  as it left it"; that work is already published.
