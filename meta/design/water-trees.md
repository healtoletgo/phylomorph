# The water mirrors the trees

2026-12-24 (Vajra). Built, inside the limits below, once Shawn had said yes. It follows [the water mirrors the land](water-mirror.md), and is a port of Landfall's way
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
on the CPU, once, with the heights and levels the page has. The bushes are
left out: they are under 2 m and could take a tree's place.

**Of the 15 trees, 3 are pictured.** The other 12, pines, stand behind land that hides them from the Eye, and so from the water
too: a ray from the water to a treetop runs below the Eye's own line to it, so what is in the way of one is in the way of the
other, along one bearing; for rays the waves turn aside it is measured: with all 15 pictured, nine views round the water are the same to the pixel.

## What is stored
- **A picture of each**: 128 by 128, `rgba8unorm`, with its smaller sizes: 87 kB each, **0.26 MB** for the 3.
- **A short list**, one row a picture: the plant's foot, its picture's half width and height, its crown's middle and radii,
  and how tall it has grown, written when that changes. Under 1 kB.
- **Which stand across a bearing:** the two empty channels of the mirror's `rim` layer take the places in the short list
  (never the plants' numbers, which half floats cannot hold) of the two nearest, read without mixing.

## Who makes it, and when
The plants' layer makes the pictures, as Landfall's Trees does, for the pieces, the table and the foliage are its own. It hands
the water a texture and the rows, growth included. It is asked after all that shows, apart from the land's mirror: if it
fails, Messages says so and that the water goes on showing the land and the sky without trees.

The pictures are drawn again when the snow, the leaves out, their turning or their youth has moved a step (a sixteenth), and not
for the flowers or the growth, which only scales them. A picture and its seven smaller sizes are 8 passes, 24 for the
3: about 0.3 ms, in the picture where a step falls. The program that makes smaller sizes is built once, where `shrink` now builds it at each call.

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
The crown and stem that a plant's shade is made of, in place of pictures: no memory, but pines are cones and would show
as eggs, bare trees as a haze, and it is not Landfall's look.

## Limits, and what it came to
At most 10 MB, and 0.3 ms a picture on the desktop. Memory: 0.26 MB. Time, before and after, at the phone's size (ms, the
fastest of 15): the river 4.11 and 4.16, the river close by 5.57 and 5.79, the sea 3.48 and 3.52, the open sea 2.71 and 2.77. The
scene opens no later. Not measured on the iPhone.
