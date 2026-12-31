# The scene in cut paper

Asked for by Shawn, 2026-12-31. The scene as sheets of coloured paper laid one over another, each with a little shadow on those
behind it, under the same photorealistic sky. One can still turn and look up and down. Snow shows on the mountains, the clouds
pass, and trees sway a little. No bark, no single leaves, no shading of round things. It is to have the look and feel of Bell &
Silence, and to be far cheaper to draw than the scene as it is.

It is **not** an image filter. Ink, Outline and Glow read the finished picture and redraw it, so they cost the whole picture and
more. This one never draws that picture.

## What it says

    look { name = "Paper"; style = "paper" }

`style` has four words now: `none`, `ink`, `outline`, `glow`. This adds a fifth. It is a leaf of the menu "Looks", can be said as a
line, and can be in a score, as the others can. The comment on `look` in the library then reads: "paper" (sheets of cut paper).

## How it is made

The Eye stands in one place and only turns, so what each thing hides, and the line of its edge, never change. They are cut once from
the scene itself:

- **The land** is cut into sheets by distance. A sheet's edge is the highest that the land between two distances rises, at every
  bearing. It is one colour, made paler by the air the further it is, with other papers laid in: white where the snow lies, blue where
  there is water.
- **Trees, rocks and people** are sheets with the outline that the scene's own have, smoothed as scissors would cut them. They stand
  between the land's sheets by their distance.
- **The wind** bends a tree's sheet from its foot, and the grass cut into the edge of the near sheets.
- **Shadow** falls from each sheet on whatever lies behind it, away from the light, and further the more air there is between them.
- **The sky, the clouds, the moon and the stars** are the scene's own, unchanged.

The hour, the season, the snow line and the weather change the papers' colours as they change the scene's.

## Language check

- **Words:** one new value, `paper`, for `style`. It means the scene made of cut sheets. The library's comment on "ink" says "washes
  on paper", which there is only what the ink lies on; no word of the language is spelled `paper` today, and a paper birch is a plant.
- **Kinds:** none new. It is a `look`, so it is named, listed in a menu, said, and put in a score as every look is.
- **Kernel:** nothing. `look` sets the one word that says how the whole picture is drawn.
- **Second paths:** none for whoever writes. Inside, the first three are drawn over the finished picture and this one in place of it.
- **Holes:** a form cannot have a look of its own, as before. Practices and words stay drawn as they are, over the paper.

## Where this stands (2026-12-31)

Designed, not built. Orin is reviewing the word; nothing is to be built before that answer. Found in the code, for whoever builds it:

- **The land needs no mesh.** At a pixel's bearing and height above the horizon, go through the sheets from the nearest until one's edge is
  above it. The edges are one small texture (bearing by sheet), from the heights that `setGrid` in `draw.js` is given (`columns` round,
  `rings` out, `radial.js`). The shadow is the same texture read a little aside. The edge can be smoothed exactly, by the pixel's size.
- **Trees:** `TREE_PICTURE_WGSL` (`plants-wgsl.js`) already pictures a tree from the Eye with the share of each pixel it covers, for the
  water. Blurred and cut at a half, that is its outline. 13,069 plants stand there, but only some 300 are over 2.6 degrees high, so
  the far woods should be cut into the land's sheets as a fringe.
- **Rocks** (326) and **people** can be drawn from their own meshes in flat colours.
- **Where it goes:** `drawing` in `draw.js` must not make the land, the grass, the plants or the water at all when the look is paper. If it is
  put in as the other looks are (`under` and `over`, `look.js`), it costs the whole picture and nothing is gained.
- **The sky** is in the same program as the land (`fs`, `mountains.rs`): the paper is drawn first with its depth, and the sky only where none is.
- **To check:** its cost beside the scene as it is, by day and by night, looking up, down and all round; the Galaxy is the one that matters.
