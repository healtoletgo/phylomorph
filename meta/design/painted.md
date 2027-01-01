# The Painted look

Asked for by Shawn as cut paper, 2026-12-31, and led by him step by step to paint. On 1 January 2027 he named it: the scene is drawn **Realistic** or
**Painted**, and the other looks (Ink, Outline, Glow) are gone. The scene stays as it is; only how it is drawn changes. One can still turn and look up
and down, snow shows, clouds pass and trees sway a little. No bark and no single leaves. It is far cheaper to draw than the realistic scene.

It is **not** an image filter: it never draws the realistic picture. In this page and the code, “paper” is what is painted on, and “a sheet” is a flat
piece of the picture that lies before others.

## What it says

    look { name = "Painted"; style = "painted" }

`style` is `"realistic"` or `"painted"`; any other word is refused, and there is no default. It is a leaf of the menu "Looks", can be said as a line, and
can be in a score. The page's menu has a select, **Look**, at its top. Every label is the word itself with a capital.

## How it is made

The Eye stands in one place and only turns, so the outlines are cut from the scene itself and kept. They do change when the land
rises, or when plants grow or are added, and a person moves all the time: then what changed is cut again. What paper can't show yet
is named in the messages, never left out silently.

- **The land** is cut into sheets by distance. A sheet's edge is the highest that the land between two distances rises, at every
  bearing. Near sheets are dark and far ones pale, with other papers laid in: white where the snow lies, blue where there is water,
  and a darker paper on the sides turned from the light.
- **A tree** is asked for its rough shape: its own program is run with a coarse `finest`, and gives its shoots,
  its trunks and their largest limbs (`plant-rough.ts`). Its crown is one paper with patches of light on
  it; each trunk with its limbs is another paper, those behind darker. Grass, flowers, reeds, ferns and shrubs are left out, and not worked out
  for any picture.
- **An illustrated landscape** (Shawn, 31 December, with a picture to aim for): outline, colour, depth and light first, and grain last.
  Smooth shading looked synthetic, straight-sided pieces like a low-poly game, and flat curved patches like a drawn-on swoosh. What he wants
  lies between flat vector art and shaded 3D: natural light on the forms as they are, in broad patches with softly broken edges.
- **A crown** is masses of leaves (Shawn, 1 January, with a picture to aim for). Shoots that are near each other go together, a shoot never parted,
  sixteen masses a trunk at most (`crown-seen.ts`). They are kept as two pictures of 80 by 112, those behind the wood and those before it: how thick
  with leaves a place is, how it is turned, and how open to the light. A pixel lays dabs over that (`crown_fs`, `dabbed`): small ones in the light,
  large ones, and shade within. A dab has one tone, from its middle, and may lie over the edge, which is what makes that ragged.
  How far the shoots hang (`droop`) says how dabs fall, how fine they are and how much sky comes through. No kind of tree is named.
- **A trunk's** bark shows its marks, as far as it is pale, from Realistic's own picture (`wood_fs`).
- **The meadow** has the land's own colours, flowers and season in them: the picture that Realistic's water mirrors (`mirror.js`, `colours`), which the
  painting asks for by itself and without the mirror's outline. Strokes take theirs from a little beside them, paler (`meadowAt`).
- **Water** shows the sky (`skyAt`), before it the land's sheets, by the lines they end in, and before those the trees and rocks, from one picture of every
  direction (`painting-mirrored.js`, 2048 by 128, 13 ms, made once: still water seen by an Eye that stays turns back the same picture whatever the view). `riverAt` takes each stroke's colour from a little
  beside it. What moves the water need only move the strokes, and paints nothing anew.
  **To try:** Realistic's mirror (`mirror.js`, `plants-mirrored.js`: five layers, and a picture for each tree) from the same one picture.
- **Banks** are where the ground meets the water's level, found by halves (`bankAt`, `lipAt`), not at the nearest look outward. `ground.js` reads that level
  between its points, for both looks.
- **Rocks** are cut once into a few planes (`painting-pieces.js`). Each corner has the mean light of the
  planes that meet there, and a plane goes from that to its own in its middle, so no line shows between two.
- **Hills and mountains** have no pieces: the land's own program washes them (`rangeAt`), by how the land lies there (`facings`, closer up than for near land), under their
  own ridges (`ridged` only takes the spikes off).
- **One brush** (`brushed`) goes over every colour: few, broad, opaque dabs of one tone (`painted` in `painting-tooth.js`). In the
  tile they all run along x, and each material says which way that is on it (Shawn, 1 January: one diagonal everywhere looked like a filter): up
  a crown and a little round it, down a mountain as it falls (`downhill`, the nearest two of eight ways), along the meadow over its rises, short and
  crossing on rocks. On crowns they stay fainter than the broad folds of light. Soft,
  even strokes looked like felt (Shawn). The same dabs move the edge between light and shade, which is firm. On crowns and rocks they lie
  on the form itself, with the lines of the bristles (`bristlesAt`). They must go a whole number of times round, or a seam shows.
- **Distance**: the farther, the paler, plainer and nearer to one violet (`rangeAt`), with less grain (`plainer`).
- **Ground**: a soft dark lies close under each form (`under_fs`), and a few tufts stand by near rocks (`tuftsBy`). Those few blades are
  asked for; no others are.
- **The paper itself** is one tile of brush strokes and grain (`painting-tooth.js`), fixed to the directions one looks in.
- **Shadows on the ground** (Shawn, 31 December) are the scene's own map of them (`shadow.js`, `groundPast`), asked for each place on the
  near land by how far off it is (`facings`, last number). Paper asks for whole shapes (`encode`, `plain`): no gaps in a crown.
- **The air** is the scene's own (`visibility`).
- **Rocks** have the outline that the scene's own have. **People** are the scene's own shapes, with the strokes laid on them.
- **The ground hides the foot of a rock** (`painting-ground.js`, Shawn, 1 January): the land's sheets hide only what is behind a whole sheet, and a hill is often
  the front of one. So each rock has a line, at 32 places across it, under which the ground is before it. Tufts grow where they can be seen.
- **Its depth is how far off what shows is,** as the realistic picture's is (`offAt`, and `clipOf` for what stands). So whatever reads that works in
  both looks with no code of this one's: the ring of light from a touch, and what a press finds. The painted water is lit as all else is.
- Each stands between the land's sheets by its distance. Every shape is closed and flat.
- **The wind** bends a tree's sheet from its foot.
- **A form stands before a sheet or behind it,** and is never sliced by it: the line of the highest sheet before it hides it (`overLand`), and not the
  picture's depth.
- **The sky, the clouds, the moon and the stars** are the scene’s own, with nothing laid over them: a photographic sky over painted ground (Shawn, 1 January).

The hour, the season, the snow line and the weather change the papers' colours as they change the scene's.

## Language check

- **Words:** `style` is `realistic` or `painted`, one word for each everywhere. Orin reviewed both on 1 January.
- **Kinds:** none new. It is a `look`, so it is named, listed in a menu, said, and put in a score as every look is.
- **Kernel:** nothing. `look` sets the one word that says how the whole picture is drawn.
- **Second paths:** none for whoever writes. Inside, it is drawn in place of the realistic picture.
- **Holes:** a form cannot have a look of its own, as before. Practices and words stay drawn as they are, over the paper.

## Where this stands (2026-12-31)

Orin reviewed it: build it, once it says that outlines change; colours come from each form's own matter, and one cutter serves every
form. Built as a prototype:

- `painting-cut.js` cuts the land's 11 sheets, their water and their far woods, a few milliseconds at a time.
- `painting.js` takes the larger trees' numbers, lays rocks flat in small pictures, and cuts again what changes. A cut that has begun is finished first.
- Level land is one sheet to the horizon (`ground.js`, `isLevel`).
- `painting-wgsl.js` is how it looks: a program each for the land, for trees and rocks, and for people.
- `paintedDrawing` in `draw.js` draws the sky, then the paper; nothing else of the scene is drawn.

## Shortcuts that stand against the principle (Shawn asked for these to be named, 31 December)

A look should ask the scene, and only what is asked be worked out ([economy](../principles.md)). Each picture nearly keeps to
that; opening does not. The list is public, at `/painted/#hacks` (`design/painted.ts`): the detailed scene is built whole and set aside
(854,042 pieces of plants); which trees to ask is read from the detailed plants' table;
`isTree` stands in for “too fine to show”; `UNDER_PAINTING` knows layers by name; rocks are traced from full detail, and people drawn in it; the
distances in `ENDS` are fixed.

Trees are now asked at a coarse size, as all should be (`roughly`, in `plant-shapes.ts`). **Proposal, not built, and Orin's to review
first:** the look says the finest size it needs when the scene opens, and every form answers at that size.
