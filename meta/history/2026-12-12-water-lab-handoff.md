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

### Stage 1 is running
A builder in a worktree is doing it: course width and depth at each end, slope and flow, rounding from the widths, one polyline texture, and /water2/ with schema-driven pages. On merge:
- check that terrain-same is identical and the full check passes;
- look at its shots;
- squash it into one commit with a full message and a sourced quote (builders write "QUOTE: none");
- add the ledger row in the same commit.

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
