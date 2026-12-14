# Landfall grass: handoff, 2026-12-14

Read first: this project's CLAUDE.md (the new standing rule "Seamless hand-offs"), the memory index, and `one-meadow-at-every-distance.md` and `seamless-handoffs.md` in memory. The previous handoff is `2026-12-13-landfall-next-handoff.md`.

## What happened today

- **The rewrite is the only Landfall** (cb610f6). `src/landfall/` serves `/landfall/`, `/landfall/next/` redirects with the hash kept, and the first Landfall and its tests are in `archive/landfall-v1/`.
- **iPhone:** no hang. The water tiles take one step a frame of the frame's own time, capped at 1/30 s, with implicit damping (5b255ab).
- **Benchmark:** About → Debug → Run benchmark, about 55 s.
  - Stages: every view, the meadow at 60/30/15/8/5°, then 5° with the blades, the volume and the rocks each left out, two turns, a day, and a drag.
  - Results go to the messages, and Copy report carries them, together with the frame intervals.
  - Hooks: `window.__landfall.bench()`, `Spine.off`, `fr_meadow.w`.
  - Hidden-tab time no longer counts as a frame.
- **Messages:** a drag's rebuild lines are held and counted, so they no longer flood the log.
- **Grass, in order:**
  1. Five rounds painted strokes flat on the ground and all failed: hatching, stripes, scratches.
  2. **The method that worked:** a blade volume in the ground's shader. Each pixel marches through a tile baked from our own blades, using two tile sizes, per-2 m-cell rotation and world variation. Shawn: "the best one we've seen so far", and the look to keep (b74bc49).
  3. The geometry blades end at a fixed 30 m, thinning by rank over 18–30 m. This took 5° zoom on Shawn's phone from 8 fps to about 60 headless (b1ca759).
  4. The hand-offs were made continuous: the step count and the blades' end (42d6641). The seam check is `scripts/landfall-seams.ts`.
  5. One blade light, `bladeShade`, serves both the geometry blades and the volume, so far tips light like near ones (1d22c70).
  6. The midground is dense: the survivors widen, the width cap is gone, the far tiles carry about 3× the blades, and anisotropic filtering is on (2b763f9).
  7. Far hills: cover is judged on the pixel's own slope, the clump mottle is gone, and the volume keeps its blade strokes at distance. Tips are brighter (2c6035b).
- **Shawn's last words on it:** foreground and midground he likes. Next: real blades further out, and the far texture consistent with the zoomed-out mid grass, which 2c6035b addressed.

## Open, in order

1. **The per-place blade table.** It computes each blade's root, height, alive flag, tone and so on once per place instead of in every vertex every frame. It's needed before blades can reach about 150 m (without it: 35 fps at 5–8° headless).
   - It failed to draw twice. The bake is fine (590k slots, about 100 ms, a read-back shows alive blades), but nothing draws.
   - The patch is `scratchpad/roundB/table-wip.patch`. It no longer applies to main, and it also assigns texture units per program, because units ran out at 17.
   - Debug it on its own, in fix mode: one blade, then one cell.
2. **Shawn's phone benchmark on 2c6035b** has not been run.
3. **Volume contrast:** the mid band's contrast fell (0.063 to 0.036 at 30 m), and at 5° the far grass is flatter than before. The same filtering and coverage question stands behind both.
4. **Speed:** the meadow view at 60° on the phone was about 40–51 fps once the volume landed. Measure again, and trim the volume's steps where that changes nothing visible.
5. **Drags:** 104–116 ms a move on the phone (check 46, stores 35). The target is under 50.
6. From the previous handoff: the mouth's sliver, the water's mirror of the land, stars and moon, cloud shadows on blades, weather inputs, trees, and trimming the sky copy.

## Lessons

- **Judge looks by eye against the reference; numbers only check.** A coarse band yardstick (mean, contrast, detail, direction) passed scratches and lime.
- **A flat texture on the ground cannot show standing blades**; foreshortening squashes it into streaks. Volume, not paint.
- **A line that moves with zoom is a hard threshold on footprint.** Shawn's rule now covers it: every hand-off must match on both sides.
- **Builders' screenshots:** `cameraTo(yaw, pitch, fov)` in `shot --js` does change the zoom. The builder that said it didn't was wrong.
- **Use one builder per job.** A resumed builder can hand back its old report before working the new message; check the branch before starting a second.
- **After a `--no-commit` merge, never plain-rebase.** It drops the merge commit and its ledger rows (see the memory `rebase-flattens-merges`).
- **Commit quotes:** several today were paraphrases or unsourced (b74bc49 had none of the required lines; 671969a, b1ca759 and 42d6641 have wording that isn't the named translator's; 740a112 is a misattributed popular line). Use only words you can cite exactly, or no quote.
