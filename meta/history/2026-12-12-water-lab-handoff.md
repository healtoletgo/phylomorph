# Handoff, 2026-12-12: the water lab, and its rewrite at /water2/

## Where things stand

### /water/ is live and working
Shawn is broadly happy with:
- the primitives: the paper's names, plus wavemaker, boil and calm;
- selection: the most specific pick, gold handles, the hover pulse, the shoreline outlines, Duplicate and the placement preview;
- the UI.

What it has:
- stamps drive the wave simulation;
- wind forces it, swell comes in from the world's edge, and Calm damps;
- the person, with a real shadow and a reflection;
- Still the water;
- smaller clouds, a 3× sun, and footprint-filtered normals.

Main is pushed and clean.

### The rewrite is decided
The plan is meta/design/water-lab-rewrite.md, read to the end: the model, the machine, Orin's review, and "Decided".
- It is built at /water2/ in six stages. Shawn switches /water/ to it only when he says so.
- Memory: water2-rewrite.md.

### Stage 1 was started, then stopped by Shawn, and is not done
The builder was stopped early. It left **no commits**: only a few uncommitted edits in the worktree .claude/worktrees/agent-aad2999b401623fc3 (branch worktree-agent-aad2999b401623fc3).
- Treat them as scratch. Look at them, then remove the worktree. Don't merge them.

**To resume:** start stage 1 afresh with a builder. The brief to reuse is everything under "Stages" on the rewrite page, plus this scope:
1. **The land language:** courses gain width and depth at each end ([a, b]), bank `slope` and `flow`; the rounding comes from the meeting widths, only between courses that share a place, replacing `fillet`; one Catmull-Rom curve is sampled once into a polyline texture. Terrain stays pixel-identical (terrain-same, with no re-record). Add tests for taper, depth at both ends, joined-only rounding, and parallel courses not fusing.
2. **/water2/:** the same shell as /water/ (sheet, compass, time strip, person, Still the water, +); Terrain's config as the scene, plus water features; no old-address translation.
3. **Courses as curves:** drawn by clicks, places dragged, snapping makes a confluence, ends at the world's edge run off it, a one-place course is a pool. "Start from" scenes: Straight, Y, L, Pool, Harbour.
4. **Pages from the schema** (language.ts num/metres params), with the agreed words: Height, Swirl, Upwelling, Damping, scale; Blend and Order at the bottom.
5. **One shape kernel** (a point with a radius, or a curve with a width) for the pick, handles and outlines. Reuse /water/'s selection code through a shared module.

Keep it to one builder at a time on this stage, since it is big (about 80 calls). The full check and terrain-same must pass. Squash on merge, with a full message, a sourced quote and the ledger row.

### Uncommitted in main
meta/tokens.md has the designer's session row (Opus $86.28; session total $126.14). It is committed with this handoff.

## How Shawn wants work done (learned today)

- **Commit messages tell the story.** This is a global rule in ~/.claude/CLAUDE.md.
  - Say what changed and why.
  - The ledger row goes in the same commit as the work.
  - End with a Buddhist quote whose source is certain. Range across the canons; modern teachers rarely. If unsure of a translator's exact words, write "my rendering" or "in substance".
  - I misattributed twice today and corrected both in later commits.
- **Never silence a check's output** (memory: checks-never-silenced). A hidden typecheck failure, and a blank lint tail, each slipped once.
- **Squash builder branches** (`git merge --squash`) and write the message yourself.
- **The smoke budget (7.5 s) is tight when builders run alongside a push.** Push when the machine is quiet, and keep to about two builders at once.
- **Shawn's screenshots carry the page's copied report** (config, camera, messages): use the config to reproduce. To shoot a scene, build the address from basins.ts helpers. The camera is set via `window.__cam` in --js.

## Known open items in /water/ (fold into the rewrite unless Shawn asks)

- An address's time and date seem not to be applied in headless shots: they always come out Mar 21 at dusk. Shawn's pages are right, so it is probably the shot path. Check.
- The person's reflection is faint and blocky at its edge (a half-size target).
- Small steps along the far horizon where the world disc meets the sky.
- Fine stripes along swell crests.
- Mounds where a fast current crosses rising ground (the pump term).
- The pan clamp (0–20 m) is wrong against a 25 m default target.
- Silent `?? 0` defaults at main.ts:319, 910–913 and 1940.
