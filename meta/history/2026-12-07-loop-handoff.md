# Handoff, 2026-12-07 night: the perf, visual and backlog loop

Start here. Before this: 2026-12-07-land-evening-handoff.md. The live list is meta/backlog.md: loop rules at the top, a
section per critique, measurements at the bottom.

## How the loop runs
- Shawn: "simple >> normal >> elegant >> visually spectacular >> performant"; realtime zoom, pan and animate; no gates.
- Builders (Sonnet) work in scratchpad worktrees (wt-cpu, wt-gpu, wt-look), at most two heavy jobs at once. Each one
  ships itself with `zsh scripts/ship-worktree.sh <wt> <msg>` and confirms with `git log origin/main -3`.
- Briefs say: never `git stash`, never rebase with --autostash (the sandbox refuses it). If a push is rejected, run the
  ship script once more, then stop.
- Critics (the `critic` agent, Sonnet) take one contact sheet across every style, by day and by night. The designer
  judges each finding before it goes on the backlog.
- Design changes go through orin twice: before building, and after (as built against as reviewed).

## What changed today (about 160 commits)
- **Perf:**
  - CPU per sun step 138 to 0.4 ms;
  - the ridge shadow baked on the GPU;
  - half resolution while moving;
  - GPU sway;
  - the air march's steps scale with the ray's length;
  - `invalidateFramebuffer` on the field buffers;
  - the cost tool names draws by program and reports sun, turn, eye zoom and overview zoom frames.
  
  Now about 24-33 ms GPU at full resolution, desktop and phone.
- **One light (design: 2026-12-07-one-light-one-pass-design.md):** light = key x vis x reach + ambient x open x
  colour, read from values, never from kinds. Drops and meshes share the deck shadow, the ridge shadow and the sky dome,
  each at its own point. Gloss works by Fresnel. Part 2 (one field pass) was measured slower and dropped.
- **Look:**
  - the sea in view, a bay coast, grass, a sunlit sea, a sun disc and halo;
  - night: the eye's adaptation, the sun's glow gated below the horizon, clouds lit only by the moon, airglow;
  - cumulus with form, overcast conserving light, smooth land edges (MSAA), the range's colour streaks, phone framing.
- **Diagnostics:** `debug=N` in the hash shows one light term as the pixel's colour (About lists the terms).

## Later the same night (after Shawn's intention, meta/intention.md)
- The eye is one value, `Eye = {at, up}` (design: 2026-12-07-the-eye-design.md, orin twice); `#eye=x,z` moves it.
- Sun disc at its own level; tone a hue-keeping Reinhard shoulder; cumulus with form at a low sun and white rims at noon.
- Fixed: dotted cloud edges (a quad-splitting `continue`); night ghost grass and flat night (a power lift); overcast
  (no direct key, a grey dome, the sea mirrors the clouds); the range's comb fans; ghost leaves and a continuous glass
  path; the sunset sky seam (the planet-shadow test, one formula now); the phone's white block (a zero normal).
- `shot --phone` gives real phone pictures.
- Lesson, in memory: a hard edge on screen is a branch or threshold; find the one whose boundary matches its shape.
- The backlog is groomed to one open list.

## Open at the start of the evening (superseded: see meta/backlog.md's open list)
1. Dusk clouds: the far side brownish, not blue-grey; edges hard.
2. The sun disc is near white: the tone step's path to white.
3. Morning at 0.1: dim, no gold rake.
4. A thin dark strip at the far right of the shore.
5. Overview: a disc on black. Asked Shawn whether it should have a sky and horizon; no answer yet.
6. The rewrite review's point 5 (light in exposed units, not physical radiance): Shawn's decision, not started.

## Lessons
- Toggling suspects one at a time wasted rounds three times. A `debug=N` view of each term found the band in one.
- "Picture unchanged" checks miss losses from a step before. orin's after-build review caught the lost sharp curve.
- The cost tool's labels had drifted, and a whole perf round chased the wrong draw. Name programs at creation.
- A builder's "fix" that adds a branch by kind is a defect, even when the picture is right. Send it back.
