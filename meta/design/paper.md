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
cut paper), so that paper has one meaning. The menu has a select, **Look**, at its top (Shawn, 1 January), with every look there is.

## How it is made

The Eye stands in one place and only turns, so the outlines are cut from the scene itself and kept. They do change when the land
rises, or when plants grow or are added, and a person moves all the time: then what changed is cut again. What paper can't show yet
is named in the messages, never left out silently.

- **The land** is cut into sheets by distance. A sheet's edge is the highest that the land between two distances rises, at every
  bearing. Near sheets are dark and far ones pale, with other papers laid in: white where the snow lies, blue where there is water,
  and a darker paper on the sides turned from the light.
- **A tree** is asked for its rough shape: its own program is run with a coarse `finest`, and gives a crown's volume (its reach at 20
  heights and 24 ways round), its trunks and their largest limbs (`plant-rough.ts`). Its crown is one paper with patches of light on
  it; each trunk with its limbs is another paper, those behind darker. Grass, flowers, reeds, ferns and shrubs are left out, and not worked out
  for any picture.
- **An illustrated landscape** (Shawn, 31 December, with a picture to aim for): outline, colour, depth and light first, and grain last.
  Smooth shading looked synthetic, straight-sided pieces like a low-poly game, and flat curved patches like a drawn-on swoosh. What he wants
  lies between flat vector art and shaded 3D: natural light on the forms as they are, in broad patches with softly broken edges.
- **A crown** is one paper (`crownLine`), lit as a round form: which way it faces comes from how far to its side a pixel is and how its
  outline widens there, with a few broad swellings fixed to the crown (`crown_fs`).
- **Rocks** are cut once into a few planes (`paper-pieces.js`). Each corner has the mean light of the
  planes that meet there, and a plane goes from that to its own in its middle, so no line shows between two.
- **Hills and mountains** have no pieces: the land's own program washes them (`rangeAt`), by how the land lies there (`facings`, closer up than for near land), under their
  own ridges (`ridged` only takes the spikes off).
- **One brush** (`brushed`) goes over every colour: few, broad, opaque dabs of one tone (`painted` in `paper-tooth.js`). In the
  tile they all run along x, and each material says which way that is on it (Shawn, 1 January: one diagonal everywhere looked like a filter): up
  a crown and a little round it, down a mountain as it falls (`downhill`, the nearest two of eight ways), along the meadow over its rises, short and
  crossing on rocks. On crowns they stay fainter than the broad folds of light. Soft,
  even strokes looked like felt (Shawn). The same dabs move the edge between light and shade, which is firm. On crowns and rocks they lie
  on the form itself, with the lines of the bristles (`bristlesAt`). They must go a whole number of times round, or a seam shows.
- **Distance**: the farther, the paler, plainer and nearer to one violet (`rangeAt`), with less grain (`plainer`).
- **Ground**: a soft dark lies close under each form (`under_fs`), and a few tufts stand by near rocks (`tuftsBy`). Those few blades are
  asked for; no others are.
- **The paper itself** is one tile of brush strokes and grain (`paper-tooth.js`), fixed to the directions one looks in.
- **Shadows on the ground** (Shawn, 31 December) are the scene's own map of them (`shadow.js`, `groundPast`), asked for each place on the
  near land by how far off it is (`facings`, last number). Paper asks for whole shapes (`encode`, `plain`): no gaps in a crown.
- **The air** is the scene's own (`visibility`).
- **Rocks and people** have the outline that the scene's own have.
- **The ground hides the foot of a rock** (`paper-ground.js`, Shawn, 1 January): the land's sheets hide only what is behind a whole sheet, and a hill is often
  the front of one. So each rock has a line, at 32 places across it, under which the ground is before it. Tufts grow where they can be seen.
- **A touch's ring of light** (`ringOver`): the picture's depth is only the order of the sheets, so each paper lights itself, by where it really is and as
  round as its form is; `reached` says how far off a pressed form is.
- Each stands between the land's sheets by its distance. Every shape is closed and flat.
- **The wind** bends a tree's sheet from its foot.
- **A sheet has one depth.** A form stands before it or behind it, and is never sliced by it.
- **The sky, the clouds, the moon and the stars** are the scene's own, under a thin pale wash by day.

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

- `paper-cut.js` cuts the land's 11 sheets, their water and their far woods, a few milliseconds at a time.
- `paper.js` takes the larger trees' numbers, lays rocks and people flat in small pictures, and cuts again what changes.
- `paper-wgsl.js` is how it looks: a program each for the land, for trees, and for rocks and people.
- `paperDrawing` in `draw.js` draws the sky, then the paper; nothing else of the scene is drawn.

## Shortcuts that stand against the principle (Shawn asked for these to be named, 31 December)

A look should ask the scene, and only what is asked be worked out ([economy](../principles.md)). Each picture nearly keeps to
that; opening does not. The list is public, at `/paper/#hacks` (`design/paper.ts`): the detailed scene is built whole and set aside
(854,042 pieces of plants); which trees to ask is read from the detailed plants' table;
`isTree` stands in for “too fine to show”; `UNDER_PAPER` knows layers by name; rocks and people are traced from full detail; the
distances in `ENDS` are fixed.

Trees are now asked at a coarse size, as all should be (`roughly`, in `plant-shapes.ts`). **Proposal, not built, and Orin's to review
first:** the look says the finest size it needs when the scene opens, and every form answers at that size.
