# Landfall, the middle distance: handoff, 2026-12-17

Read first: CLAUDE.md and the memory index. Brought up to date later the same day: all four steps
and the photos are live on `main`.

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

## 4. Far flowers: live

- `flowerDrift` and `flowerLead` in `populations.ts` take a place with its height, and everything that draws flowers asks
  them. Past the home meadow (75 to 125 m from the origin) drifts run along the contours, broken and ragged, mostly one
  kind each, in clumps that fade only when smaller than a pixel. The home meadow keeps its beds.
- **The zoom sweep had been measuring the wrong ground.** Its window cannot show 5° or 60° (it stops at 8.5° and 50°), so
  those columns, and the 0.189 once noted here, compared different patches. It now fails when the page shows another zoom
  than asked, and `--all` counts flowers. Measured properly the meadow still drifts, before and after this change alike:
  up to 1.18 (green) and 1.31 (blue) at 50° against 9° at tilt -6, 1.22 on the far bank. That is open.
- Tried and left out: flowers on the standing strips (the home meadow's blue went from 1.31 to 1.42), a larger
  `FLOWER_FACE`, and the simplest flower turned to the eye.
- Still weak: pale drifts (cornflower, daisy) past about 400 m look a little like mist.

## Later the same day: live

- The meadow's colour holds better as the view zooms (`standsFor`, `seenSquare` in `populations.ts`): 14 patches within
  11%, from 25%; a hillside seen looking up is still 14% off, and the tilt -6 patch's blue 21% at 50 degrees.
- A drag is drawn for where the finger will be, and eases after a slow one (`follow.ts`). Shawn on the phone, before the
  easing: wonderful, but too sensitive to tiny movements. His word on the easing is to come.
- Reeds along the river (`reed` in the prelude); what a thing is goes by the form it is made from.
- Bark as a relief (`bark.ts`), one picture for pines and one for broad leaves.
  Shawn on the first one: not realistic enough, compare to the reference photos at mid distance. The second (ridges,
  then plates, then flakes; dark furrows; a broken outline) was set beside 337 and 202; his verdict is to come.
- Pines have the reference's proportions (337): about 1.8 to 2 times as tall as wide, trunks near 1/20 of the height;
  they were 3 to 4.5 times and 1/40. Shawn: too tall and skinny, above all in the foreground.
- The drag again. Shawn: the easing felt squishy and disconnected, the glide overzealous and choppy. Now what the finger
  came down on stays exactly under it anywhere on the screen (`turnedTo` in `follow.ts`), with no easing; a quick finger
  is drawn one frame ahead; it never snaps back. The glide is moved by the frame that draws it and fades in 325 ms, as a
  Mac's scroll about does. Even frames on the desktop; the choppiness is not measured on the phone.
- Fireflies have a body that is never too small to see, a glow, and a slower fade, green to gold.
- Open on the near trees: the fork of a broad-leaved trunk shows a stub; the leaves are still large and even.

## Also open

- Uncommitted and not ours to commit: `shot.png`, `meta/reviews/landfall-dreams.html` (37 MB). Leave the stash "Codex round 8
  as it left it"; that work is already published.
