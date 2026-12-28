# Performance that is free (plan, 28 December 2026)

Shawn's aim: butter-smooth animation of photorealistic, dreamlike scenes on a low-end Samsung Galaxy (the A14 5G), and so on everything better.
Nothing here is built unless it says so. **Measured** numbers name their device; all others are estimates, to be replaced as each step is measured.

## The idea

The Eye never walks: it only looks round. So the world is **drawn once, kept, and moved**. A screen never draws the world. It looks the world up, lights it and moves it.

| When | What is done | How often |
|---|---|---|
| Compiling the scene | everything that is the same for everyone: land, plants, what can be seen, which program each part needs | once |
| On the phone, behind | patches of the world, painted at the screen's own sharpness | once each, then saved |
| Every screen | look up, light, move | always, and always the same small cost |

Then richness costs painting time and not smoothness. A pixel painted once can have ten times the work spent on it: softer shadows, light that bounces, more leaves. That is
how it becomes more beautiful and faster together.

## The target

The A14's screen shows 90 pictures a second (the benchmark's median gap is 11 ms). Sixty doesn't divide into ninety evenly and would judder, so the aim is every
one of the 90: **under 11 ms, always, on a warm phone.** With room to spare for heat, that is 7 to 8 ms of the chip's time.

| Every screen, A14 | Now | Aim |
|---|---|---|
| The world drawn whole | 496 ms (measured) | never |
| Kept world looked up, the wind on it | 8.4 ms (measured, one view, not turning) | 3.5 |
| Water and touches | about 33 (measured, as part of the whole) | 1.5 |
| Clouds | too small to measure in the benchmark's view | 0.5 |
| People | about 20 (measured, with their shade on the ground) | 1.5 |
| **In all** | | **7** |

Three rules keep it so:

1. **The screen comes first.** Painting gets only the time left over, in pieces of at most 4 ms.
2. **When the phone is hot, painting slows down.** The screens don't, and nothing gets less sharp.
3. **What isn't painted yet shows softer, then sharp.** Never empty, never a wait.

## The steps

Each ends with one press of the benchmark on the A14. If a step misses its number, we stop and change the plan, not the number.

### 0. Prove it, before building it
Four unknowns can sink this, so the benchmark times each alone, with throwaway code:
- looking up patches in three layers while turning (pass: under 5 ms);
- compressing a patch on the phone's chip, and how it looks beside the original (pass: nobody can tell them apart);
- one person drawn alone over a kept world (pass: under 3 ms);
- lighting a kept patch anew (pass: under 3 ms a screen).

### 1. Compile more, send less
- Lay the plants when the scene is compiled. 6,786 of 9,594 are hidden behind hills (measured): leave them out, unless a line of the user's own could uncover them.
- The land's shape and the flower beds too.
- Of 62 programs built at opening (measured), only those the first view needs come first. Menus, practices and the rest follow, before they can be touched.
- **Done when** all that shows is there in 6 s on the A14 (17.4 measured), and the picture is the same.

### 2. Patches
- Directions are cut into patches of 1024 pixels, about 33° at the A14's sharpness. About 35 cover all within 50° of level. Those in view first, then those ahead of the turn, then the rest.
- Three layers, as in the wind's test: land and sky; grass; leaves. A patch without grass has no grass layer. A patch of pure sky never loads anything about grass.
- Alpha says how much of what is behind comes through: clouds and a selection's light need that to be exact.
- All patches are of one moment, so nothing breaks where they meet. The wind moves them from there.
- **Done when** turning at any speed over painted patches stays under 11 ms, with no seam, and Shawn says it is smooth.

### 3. What moves, moves by itself
- **Wind:** loops of two lengths laid over each other, in place of working out the push for each screen (4.3 of the 8.4 ms, measured).
- **Water:** small painted animations of the tilt of the surface, laid at a place. Ripples, standing waves and whirlpools loop; a touch plays once and weakens. Tilts add. The kept
  reflection bends by the sum. Painted, never simulated.
- **Clouds:** kept, slid along, and painted again a little at a time.
- **People:** drawn live over the kept world, at every screen. Their shade falls only on the ground near them, and is no longer asked for at every place on the land.
- **Done when** the whole table above holds together, 7 to 8 ms, for ten minutes on a warm phone.

### 4. Kept between visits
- Patches are compressed: about 400 MB would be about 100. Then saved on the phone (Shawn agreed, 28 December), under the exact scene, build and settings they were painted for.
  Anything that differs is painted again. If the phone refuses the room, the messages say so and the patches are painted as on a first visit.
- **Done when** a second visit opens sharp in 3 s.

### 5. Paint and light apart
- A patch keeps its colour, which way it faces, how far it is and what shades it. The hour, the weather and the moon then only relight it.
- Shadows are the hard part: they really move. First try: the shadow map as now, looked up when relighting, and soft shade from the sky painted in once.
- **Done when** dragging the sun runs as smoothly as turning, by day and by night.

### 6. Zoom, and more richness
- Finer patches as one goes closer, as a map does.
- Then the time saved is spent: Shawn chooses on what. Far grass as painted tufts comes last, and only if it can't be told from blades side by side.

## What stays slow, honestly

- The first visit: the world must be painted once. All round is about 15 screens' worth, 8 s of the A14's whole time, so perhaps 20 s behind a scene that already moves.
- A line that changes the land or the season paints again what it changes.
- Zooming fast into a place never seen shows it soft first.

## What is deliberately not done

Lower sharpness, thinner grass, fewer pictures a second, or a stored picture in place of a scene that isn't ready.
