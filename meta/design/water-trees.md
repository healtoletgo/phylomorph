# The water mirrors the trees

2026-12-24 (Vajra). A design, reviewed by Orin; not built: whether to build it is put to Shawn. It follows [the water mirrors the land](water-mirror.md), and is a port of Landfall's way
(src/landfall/trees.ts, `picture` and `treePictureProgram`; src/landfall/mirror.ts, `mirrorTrees` and `treeMirrored`).

## What is wrong
The hills lie in the river, and the trees that stand on its banks do not.

## The idea, Landfall's
From the fixed Eye a tree in the water is always seen from the same side. So a small still picture of each is enough: its
colour before any light, and the share of each pixel it covers. It is lit in the frame, as the land in the water is.

## Which trees
Landfall pictures every tree tall enough to the Eye (height over distance above 0.04). In the estuary that is 130 trees and
bushes, 11 MB. But a tree shows in the water only if some water the Eye sees lies before it, low enough to turn a ray up to it.
Counted on the estuary's own heights and levels, with room for the waves: 36 (2 oaks, 13 pines, 21 bushes). The count is made
on the CPU, once, with the heights and levels the page has. **The first version pictures the 15 trees** and leaves the bushes,
which are under 2 m and could take a pine's place.

## What is stored
- **A picture of each**: 128 by 128, `rgba8unorm`, with its smaller sizes: 15 of them are **1.3 MB** (all 36 would be 3.1).
- **A short list**, one row a picture: the plant's foot, its picture's half width and height, its crown's middle and radii,
  and its number in the plants' table, where its growth is read. Under 1 kB.
- **Which stand across a bearing:** the two empty channels of the mirror's `rim` layer take the places in the short list
  (never the plants' numbers, which half floats cannot hold) of the two nearest, read without mixing.

## Who makes it, and when
The plants' layer makes the pictures, as Landfall's Trees does, for the pieces, the table and the foliage are its own. It hands
the water a texture and the rows, growth included. It is asked after all that shows, apart from the land's mirror: if it
fails, Messages says so and that the water goes on showing the land and the sky without trees.

The pictures are drawn again when the snow, the leaves out, their turning or their youth has moved a step (a sixteenth), and not
for the flowers or the growth, which only scales them. A picture and its seven smaller sizes are 8 passes, 120 for the
15. The program that makes smaller sizes is built once, where `shrink` now builds it at each call.

## In the frame
`landMirrored` takes Landfall's order of tests: a point goes on if land or a tree is ahead, so a tree against the open sky shows; the
nearer of tree and land stands before the other. It needs the water's level, which `landMirrored` does not take now. The
wider the ray's spread at the tree, the smaller the size of its picture that is read, as Landfall does: so a rough water
shows a soft tree, and never more tree than there is. A pixel with no tree across its bearing reads nothing more.

## Language check
- **Words:** `mirror`, `rim`: as now. No word a scene or a page says.
- **Kinds:** none. The pictures belong to the plants' layer. One drawing program more.
- **Kernel:** unchanged.
- **Second paths:** a shoot's opening, colour, turning and snow, and the wood's colour, are lit_cs's: that rule becomes one
  function which both call.
- **Holes:** closes "the water does not mirror the trees". Bushes, reeds, ferns, boulders, clouds and the moon stay out.

## Tried on paper and dropped
The crown and stem that a plant's shade is made of, in place of pictures: no memory, but 13 of the 15 trees are cones and would show
as eggs, bare trees as a haze, and it is not Landfall's look.

## Limits (Bardo's)
Memory 1.3 MB of 10. Time: at most 0.3 ms more in the river views on the desktop, or it stays a design. The scene opens
no later.
