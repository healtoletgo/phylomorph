# Working on Phylomorph

Read `CLAUDE.md` for the repository map and standing conventions. Landfall lives in
`src/landfall/` and is the active demo. Use `meta/backlog.md` for open work and
`meta/design/lighting.md` for the approved lighting sequence and performance goals.

## Taking over a session

1. Check `git status`, `git worktree list`, and recent commits. Inspect the diffs in
   any worktree with unfinished work. Keep untracked captures and unrelated edits.
2. Read the latest relevant `meta/history/` handoff and the backlog. When Shawn
   asks you to take over from Claude, check the recent project-specific transcripts
   under `~/.claude/projects/` and any relevant builder transcripts. Use Git and
   check output to verify what landed, since the written notes can lag the session.
3. Treat ordinary work as a prototype. Use existing scripts for fast checks and
   captures. Shawn will say when he wants production work.

## Check and publish Landfall

- Run `npm run quick` before publishing. It includes the headless Chrome smoke
  test. Use `npm run shot -- landfall/index.html` for desktop and phone-width
  captures. Phone-width desktop captures check layout and appearance.
- Shawn reviews deployed prototypes and can run the benchmark on his iPhone.
  Use headless desktop checks during development and give him the deployed build
  ID for a device comparison.
- Commit the intended files and use `git push origin main`. The push runs the
  repository's quick check and triggers GitHub Pages. Tool permissions can differ
  by command. In the December 15 handoff, `gh api` and `git ls-remote` failed in
  the sandbox while the approved `git push` succeeded.
- Report the pushed commit and link Shawn to
  `https://phylomorph.healtoletgo.com/landfall/`. A successful push is the handoff
  for rapid iteration. Shawn will check the deployment, so skip monitoring Pages
  unless he asks. The demo's gold refresh indicator checks `built.txt` on the site.

## Lighting checks

- Hold the camera bearing, tilt, date, and time while sweeping zoom. Compare the
  same surfaces in each frame. Shawn reported that snow has good light and shade
  at the widest view and goes flat as soon as he zooms in.
- Preserve contrast across levels of detail. Check the ground normal, the rock
  and snow mix, and the light before and after the output transform to locate the
  change. The shared shading and the terrain cast-shadow pass are separate steps
  in `meta/design/lighting.md`. Keep frame cost at or below the baseline.
