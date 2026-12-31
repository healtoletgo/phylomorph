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
line, and can be in a score, as the others can. The comment on `look` in the library reads "ink" (washes of ink) and "paper" (sheets of
cut paper), so that paper has one meaning. The panel Forms has a select, **Look**, beside Snow, with every look there is.

## How it is made

The Eye stands in one place and only turns, so the outlines are cut from the scene itself and kept. They do change when the land
rises, or when plants grow or are added, and a person moves all the time: then what changed is cut again. What paper can't show yet
is named in the messages, never left out silently.

- **The land** is cut into sheets by distance. A sheet's edge is the highest that the land between two distances rises, at every
  bearing. Near sheets are dark and far ones pale, with other papers laid in: white where the snow lies, blue where there is water, a
  bed in its flowers' colour, and a darker paper on the sides turned from the light.
- **Trees, rocks and people** are sheets with the outline that the scene's own have, smoothed as scissors would cut them. They stand
  between the land's sheets by their distance.
- **Every shape is closed and flat** (Shawn, 31 December): no blades of grass, no leaves, one colour to a canopy. Rocks and mountains
  have two, for a coarse shadow across them.
- **The wind** bends a tree's sheet from its foot.
- **Shadow** falls from each sheet on what lies close behind it, tight, and away from the light. It never falls on the sky.
- **A sheet has one depth.** A form stands before it or behind it, and is never sliced by it.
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

Orin reviewed it: build it, once it says that outlines change; colours come from each form's own matter, and one cutter serves every
form. Built as a prototype:

- `paper-cut.js` cuts the land's 18 sheets, their water and their far woods, a few milliseconds at a time.
- `paper.js` lays the larger trees, rocks and people flat in small pictures, and cuts again what changes. People are cut each picture.
- `paper-wgsl.js` is how it looks: one program for the land and one for every sheet that stands by itself.
- `paperDrawing` in `draw.js` draws the sky, then the paper; nothing else of the scene is drawn.
