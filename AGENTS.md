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

## Delegate by role

Shawn authorizes delegation on this project. Keep one-file fixes and other work
that takes a few tool calls in the lead session. Give a scoped implementation to
a **builder** on GPT-6.2 Sol at medium effort. Use a **runner** on GPT-6 Luna at
high effort for bounded mechanical work, a **critic** on GPT-6.1 Terra at medium
effort for visual evidence, and a **designer** or **reviewer** on GPT-6.3 Astra at
high effort for structural decisions or consequential reviews.

Give each agent a fresh brief with the decision already made, its files or
worktree, the definition of done, and the verification command. Use about six
tool calls and 40 words back for a fix, or about 15 calls and 80 words back for a
prototype. Ask for partial findings when the budget runs out. Parallelize work
that can finish independently. The lead integrates, checks, and publishes.

The profiles and setup are in [`meta/codex/`](meta/codex/README.md). When the
named profiles are unavailable, use the corresponding built-in agent with the
same explicit model and effort. For usage totals, run
`python3 meta/codex/workflow.py report --by-agent` once the local hook is active.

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
