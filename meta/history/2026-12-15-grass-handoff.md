# Landfall, the grass and the rendering rethink: handoff, 2026-12-15 (afternoon)

Read first: CLAUDE.md, the memory index, `meta/backlog.md` ("The rendering rethink"), `meta/design/render-rethink.md`
(its decision note at the top). The handoff before this one is `2026-12-15-lighting-handoff.md`.

**Live: c8e0b54**, https://phylomorph.healtoletgo.com/landfall/. Shawn on the new grass (5e73e63): "beautiful, some
performance issues."

## Shawn's direction

- Never trade quality for speed (resolution, density, sharpness, animation rate). Don't offer it.
- They want the same scene an order of magnitude cheaper, and said yes to three steps (below).
- Grass is its true size at every distance, with a series of pictures at different scales, not one picture scaled.
- The distance needn't match the old look; it should look like natural grass far off. The foreground they love: keep it.
  They called the strips' foreground "fine".
- Transitions from far to near smooth, artifacts out, versions on the phone early.

## The three steps

1. **Run only the blades a view sees: done** (8c9acec). On the phone, blades at 5° went from 7.8 of 15.7 ms to 3.5 of 14.3.
2. **Keep what the land is by direction, light it every frame: not started.** The reason is now measured: a turning frame
   costs up to twice a still one (desktop, 2.6 against 5.3 ms at 5°), because `cacheGround` (scene.ts) draws four
   full-size RGBA16F textures again whenever the view changes. Nothing lit is to be stored: light has no memory.
3. **The undergrowth as Shawn's overlapping pictures: live** (5e73e63, c8e0b54; `src/landfall/strips.ts`).
   - Near: strips of side-view pictures standing on the ground, rings 4% of the distance apart, placed once a place into a
     texture (`placeProgram`), listed for the view (`stripsSeen`). They thin out blade by blade from 30 to 12 pixels tall.
   - Far, and under the strips past 8 to 20 m: `groundLayer`, pictures of the meadow lying on the ground, four scales by
     four angles, in the half-size pass (`groundVolume`). That pass finds each place from the ground cache's distance (uG3.z).
   - Pictures hold material only; light, shadow and wind are live. The undergrowth moves about twice as much in the wind as
     the old (measured with the blades left out); nobody has judged it by eye yet.
   - `LAYER_TONE` 0.75 is calibrated to the close-up colour with `landfall-zoom.ts`: worst share off 1 is 0.130, was 0.174.
   - The old marched volume stays for comparison: the part 'grass pictures' left out, or `__landfall.pictures(false)`.

## Open, in order

1. **On the phone, everything drops to about half speed after 15 to 20 s.** Cause not known. Both afternoon benches
   (5e73e63, c8e0b54) show it; 4e2686f this morning did not.
   - c8e0b54: still at 60° 7.9 ms a draw, at 5° 9.2; turning at 60° 59 fps, then 48, 20, 17 and 17 fps at 30, 15, 8 and 5°.
     The on/off pairs after that: 17 to 20 ms a draw at 60°. Every part is slower alike, and so is the loop's CPU work,
     while the fixed CPU task reads 45 ms at the start and the end.
   - Speed came back soon after a move to a new place, in both runs.
   - The desktop shows nothing building up: 48 s in one place, cost and call counts flat, old build and new.
   - An older run (d006bc5, see the perf handoff) also went 2x slower about 45 s in, so the phone's own clocks are a
     suspect. Not shown: no old build has been run beside the new one on the same warm phone.
   - **Next test:** the old build at an address of its own, both benched back to back. It was ready and not published
     (Shawn stopped for this handoff). To make it: a worktree at 4e2686f, `npm run build`, copy its
     `docs/phylomorph/landfall/` (without the .map and next/) to `docs/phylomorph/landfall-morning/`. It ran clean.
     Take it down after. If the old one slows too, it's the phone; if not, look at what 8c9acec and 5e73e63 added.
2. Step 2 above.
3. Small things in the grass: blades blunt and dark against the undergrowth near 30°; the first load spends 0.2 to 0.6 s
   placing strips (a repeat takes 11 to 47 ms, so probably the program's compile: not checked).
4. Once the pictures are accepted, remove the marched volume. The look at 60° to 5°, low sun and night was checked in
   stills only; zooming and wind were never watched in motion.
5. From before: shaders compile for 1.5 to 4.9 s on a first load; lighting step 4; the intermittent hang.
6. Offered, not answered: a "new version building / ready: reload" message read from GitHub's public Actions API. Build it
   only if Shawn says yes.

**Settled:** rocks flashing during the bench is the bench (it hides and shows each part 18 times). Shawn saw it, and the
sea drawn oddly for a moment, only while the bench ran, and is fine with that. If either happens in ordinary use it is a
real fault. Checked: the first frame after a move equals the settled one at all 20 places (desktop, clock held).

**Fixed in c8e0b54:** on a wide desktop window at the tightest zoom the blades overflowed the blade table and the page stopped.
Each part of a subcell now has a block of its own (a quarter fewer rows at 5°), and an overflow draws what fits and says so.

## The repository

- The work is on branch `worktree-agent-a200be6488a9004af`, in `.claude/worktrees/agent-a200be6488a9004af`, pushed to `main`.
  The main checkout's own `main` is behind: `git pull --ff-only` there before starting. `shot.png` there is nobody's.
- `docs/phylomorph/landfall-morning/` in that worktree is untracked on purpose (above). A second worktree at 4e2686f is in
  the session's scratchpad and can go.
- The full `npm run check` was not run; `npm run quick` passed before each push.

## Lessons

- **Time it with `2026-12-15-grass-tools/rate.js`**: 12 draws to one finish, the median of 7, builds alternated. It repeats to
  0.05 ms. One draw a frame, or a busy machine, hid 20% gains. The other tools there: `first-frame.js` (the first frame
  against the settled one), `dwell.js` (a minute in one place), `look.js` (stills; replace PIC by true or false). Run with
  `npm run shot -- landfall/index.html --phone --js "$(cat file)" --result out.json`; first-frame and dwell need
  `--timeout 200000`.
- A cheap prototype may be cheap because it draws too little: look at the picture before believing the time.
- `hold(t)` takes effect on the next frame. Two wind frames taken without waiting are the same frame.
- The Mac was slow because `fseventsd` held 24 GB after 480 days up. Shawn restarted the service, which fixed it.

## Ledger

Four agent rows today are in `meta/tokens.md` (the study, and three builders). The designer's row is in too: the session
came to about $24, $20 of it Opus.
