# Naturalistic rendering, first round (2026-12-24)

Shawn's aim: make the machinery disappear, without losing speed, simplicity or the world's own character. What was found,
what changed, what was tried and dropped, and what is left. Costs are GPU milliseconds a picture on Shawn's Mac at
1179 x 2013. Nothing here has been measured on the iPhone.

| What looked made | Cause | Now |
|---|---|---|
| Mountains tiled in polygons | the rock's shading was cut in cells of 60 and 13 m, each tilted as one flat tile; not the mesh | gullies down the slope at four sizes, beds across them, broken blocks only under 3 m (`land.wgsl`, `gulliesAt`, `landRock`) |
| Snow laid on in blobs | it had a noise of its own | it lies in the rock's own gullies; in winter the season's snow does too |
| Distance only grey | one extinction for all three colours | each colour has its own, by the clear air's scattering (`light.rs`, `aerial`), for the land and all that stands on it |
| Lime crowns, neon oaks | too little shade within a crown; leaf colours too pure | shoots shade one another; the colours of two leaves (`plants-wgsl.js`, `lit_cs`) |
| Low sun did not come through grass | half the sun at most | 0.9 of it, one rule for blades, far mean and far flowers |
| Meadow like brushed carpet | every blade about as tall | clumps 0.45 m across, and one blade in fourteen straw |
| Boulders dimpled in a grid, lichen with stairs | three sizes of noise on the same axes | each lies its own way |

**Cost.** Wide pan 5.30 before and 5.32 after with the blades, 4.62 and 4.64 without. The dearest views: the bank before
a low sun, 4.34 to 4.56, and the sea cliff, 3.13 to 3.25. No pass, store or loop was added.

**Held to.** The mountains keep their colour from 57 to 4 degrees, and moved no more from one picture to the next in a slow
pan than before (measured after the rock, not again since). The meadow keeps its colour from 50 to 4 degrees to
about 8 percent on the whole, 26 at the worst, over 16 patches (sun and shade, June and January); before the blades' taper
was counted in what they hide (`grass.rs`, `HIDES`) it was 16 and 51, the far grass too bright. The worst was the flowers on
sunlit hills at evening: too far to draw, they were lit as if they lay flat (`land.rs`, `flowers_face`); now it is 7 and 20.
Where the drawn blades end, the same ground drawn with them and as the mean alone is within 6 percent in light and 5 in hue,
June and January, noon and low sun, and the detail falls away by steps. The CPU's means follow
the land's (`land.rs`).

**Not physical, on purpose.** The mist is taken from the far place's height alone, not along the path. The air's light is
the horizon's, whatever the distance. Clear air is as clear as before (300 km).

**Tried and dropped.** An unrolled hash for the noise: no faster. A yellower light through the grass: up to 0.6 ms in the
land's shader, for little to see. Tufts of three that lean together: not visible.

**Left.**
- In winter the hills over the river are the colour of straw, near and far alike: their grass stands over the snow, as the
  meadow's at the Eye does.
- A sunlit cedar close by is still flat: its shoots differ too little from each other.
- The far pines have much the same outline.
