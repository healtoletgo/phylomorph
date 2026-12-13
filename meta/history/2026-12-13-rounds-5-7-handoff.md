# Landfall handoff, 2026-12-13 (fourth session): grass, rounds 5, 6 and 7

Read the 2026-12-13 Landfall handoff first, then `meta/design/engine-audit.md`, `meta/design/water-bands.md` (round 5's design) and `meta/design/round6-review.md`.

## Live

- **Grass (cf3e6e0, 118556d).**
  - A blade's rank is (its index + its own number) over a cell's most blades, so zooming never reshuffles which blades exist.
  - Blades grow in and thin out by narrowing to zero width. Shawn loved this dissolve.
  - A blade is seen by its length on screen (`bladeSeen`: whole at 12 px, gone at 6). Before, every blade was cut at a 6.6 cm footprint, 63 m at the default view.
  - Height is the blade's own number, no longer its rank. Shawn's verdict: "fine I guess".
- **Round 7 (129748f):** rocks are instances read from a texture, with no cap. Each rock's mesh depth is set by the footprint at maximum zoom. A rock under a pixel is culled. The grass reads its stones from a mask.
- **Round 5 (bc5ca83, 25eeec6, 354ba98):**
  - `flow` is baked in the levels' RGBA32F, using `discharge` (a trench input).
  - Ripples move with the flow in two layers whose weights' squares sum to 1. This is not a crossfade.
  - The horizon simulation is deleted.
  - Simulated tiles (`terrain/sim.ts`, 256² at 0.1 m) run at the rapids and the wakes.
  - Foam comes from the bands' slope and from fast flow.
  - The mouth's level may fall at most 5% toward its downstream neighbour, so there is no wall.
- **Round 6 (38880cb, d32cabc, 8c4d935):**
  - compile.ts runs STAGES, and each catalog prototype lowers its own part (`landfall/lower.ts`).
  - Orin's fixes are in: the recipe settings are back in lower.ts, the dead `reach*` inputs are gone, the pins are on world, and silent drops get notes.
  - A snapshot test of v8.form, compared to 9 significant figures, guards the compiled world.
- **Cost:** about 10–12 ms on the phone profile (budget 16.7).

## Open

1. **Watch it move.** Nobody has seen the water's motion, the stirring (`STIR` = 3, tuned by eye), the foam or max-zoom shimmer. Ask Shawn.
2. **Decisions for Shawn from Orin's round 6 review:**
   - renames;
   - slope is two types (ratio and Angle);
   - `number` has four defaults;
   - a scene without `coastalTerrain` or `clearSky` gets no ground sea, noise, material or default sky (no note for the sky and material yet).
3. **STAGES is a fixed pipeline over a shared mutable `Lowered`.** The next step to a real graph is named outputs with put/need, then a topological sort.
4. **`detailReach`** stays as a lower.ts constant: a fade by distance, against one LOD.
5. **Rocks** that are culled don't hand their coverage to the land's roughness yet.
6. **Caustics** keep a `depth < 1.5` gate, and glints are unchanged.
7. **Older open items** (the previous handoff): the far silhouette is faceted; the headland; the address; sky colours; selection S4; real-pointer drags; `pin`'s eye-centred read; the dawn phone view.
8. **`npm test`** has 2 old terrain failures, which the gate doesn't run.

## Lessons

- **Snapshot tests of floats** must round: ARM and x86 differ in the last place. Round 6's deploy failed on exactly that.
- **Commit quotes:**
  - 129748f's Patrul Rinpoche line is unverified;
  - 25eeec6's is Lao Tzu, not Buddhist;
  - 354ba98's Heart Sutra line isn't Conze's wording;
  - 38880cb's is marked as a paraphrase.

  All are pushed and not rewritten. Briefs now say: no quote rather than a paraphrase.
