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

- Nothing is known of the iPhone.
- The clouds, the water, the person, the breath of the stone and shadows stand still. One can't turn or zoom.
- The kept pictures cost a whole drawing, and about 60 MB at the A14's size. The hour or the season changing means drawing them again.

## What the Galaxy A14 says (build 13cfb935, 1080 × 2050, 78°)

| | ms | screens a second |
|---|---|---|
| All drawn, as now | 496 | 2 |
| Moved | 8.4, of which the map of the push 4.3 | 79 |
| Moved, the nearest grass drawn | 15.8 | 53 |

Keeping the three pictures took 1.2 s. While one turned the finished picture, single pieces of the next held the chip 23 to 89 ms (flowers 54, blades 46, rocks
38, trees 23 to 89), and past its edge the filler was 5 times coarser: Shawn felt the one and saw the other. Now all that stands is cut into up to 8 bands, a turn has one screen's pieces
ahead of it and not two, the picture made while turning is 1.4 times as wide and high and aimed ahead, and the filler is twice as sharp.

## Next: patches (not built)

The Eye never moves, so the world round it can be kept in patches of directions, as a map keeps tiles, at the screen's own sharpness: turning looks them up, and only
those never seen are drawn, the ones ahead first.

- At 60° on the A14 a patch of 1024² spans 33°: about 33 of them for all within 50° of level, 4 MB each for one picture and three times that with the wind's three.
  Only the nearest can be held.
- All patches must be of one moment, or grass and clouds break at their edges, as clouds still do at the filler's. So what moves has to move by itself on top: wind (done, above),
  then clouds, water, people.
- For the wind's three pictures alpha should be how much of what is behind comes through. Clouds and a selection's light can't be laid over exactly without it.
- Zooming needs finer patches.
