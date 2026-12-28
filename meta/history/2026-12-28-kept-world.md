# A kept world that the wind only moves (28 December 2026)

Shawn: turning a finished picture faster is not radical; the point of Phylomorph is radical performance. A picture takes the Galaxy A14 about 490 ms and a screen
has 16. Tuning gives two or three times. So: what has not changed is not drawn again.

## The test: `/arising/wind.html`

One view, still. Three ways to show it, each timed when the page opens: drawn anew every screen, as Arising does; kept and moved; the same with the grass and
flowers of the nearest metres drawn anew.

- **Three pictures are kept,** each hiding the one before: land and sky with what is hard; grass and flowers; trees and all that is blended. What a tree
  uncovers is there, behind it (`keep` in `draw.js`).
- **Every screen, a small map** (a sixth of the screen each way) works out from the scene's own wind how far each patch has been pushed since it was drawn: the
  grass by its height over the ground, a tree by its trunk's sway and its limbs' (`swayed.js`). It is smoothed, or trees that cross would tear.
- **One pass** then puts the three together, each pixel from where it was: five samples and a load.

## What the Mac says

| 1400 × 1800 | ms |
|---|---|
| All drawn, as now | 7.6 to 7.9 |
| Moved | 0.21 to 0.30 |
| Moved, the nearest grass drawn | 0.28 to 0.32 |

- About 25 times less. With the wind as it was when they were drawn, it is the same as the drawn picture to 0.15 of 255.
- A second later grass and trees look alike in the crops I compared. Pixel by pixel it is hardly nearer to the drawn picture than one that isn't moved: every blade flutters
  in its own time, and here a patch goes together. Whether that shows in motion is for Shawn to judge.

Arising's own benchmark times it too, before its other rows (`moved-test.js`), so one press on a phone tells all.

## Not there yet

- Nothing is known of the A14 or the iPhone. The Mac's ratio needn't hold: this pass is all memory, and the drawn picture is much arithmetic.
- The clouds, the water, the person, the breath of the stone and shadows stand still. One can't turn or zoom.
- The kept pictures cost a whole drawing, and about 60 MB at the A14's size. The hour or the season changing means drawing them again.
