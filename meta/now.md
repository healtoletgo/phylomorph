# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Bardo (Claude, main), 2026-12-25, on `main`.

## Where it stands

- **The vision page is finished** and Shawn is happy with it: `design/vision.ts`, live at `/vision/`.
- **Reviews start from the vision:** `meta/review.md`, the numbers in `npm run vision`, and a first scored entry in
  `meta/vision-log.md`. Arising scores 1 on all six ideas.
- **The site has a new look** (Vajra, 0fff08c2): `meta/design/shore.md`. Shawn is still asking Vajra for changes to the
  phone's header, so ask before you touch `design/shore*`.
- **Claude Code and Codex share one set of instructions, skills and reviewers,** and this note. `npm run agents` checks it.
  `meta/agents/takeover.md` has the quiz for a newcomer, its results, and what was learned from how others do this.

## Next

Shawn chooses. The two faults are mended, and a line of weather can be said to the running scene
(`arising.say('weather { mist = 0.6 }')`, `src/arising/saying.js`). What could follow is in `meta/vision-log.md`; the
nearest is a place for a person to say a line, which Orin asked to be put to him by itself.

He also asked (2026-12-25) whether Claude could notice its usage running out, hand over to Codex in a tmux window of its
own, and take the work back after. Being answered; nothing is built.

## Waiting for Shawn

- The words marked “To choose” at the end of the vision page, above all the language's own name.
- Whether to delete unused Landfall source and freeze the old studies, and the rest of the plan in
  `meta/history/2026-12-24-intent-review.md`.
- Whether a person should have a place to say a line to the scene: a field of its own, not the private note's.
- A phone benchmark of 01d4145a or later. Performance work starts from its list.

## At work

- **Bardo** (Claude, the lead), main checkout: answering the question above.

## Messages

None.

## Traps

- `docs/phylomorph/landfall/meadow/` and `landfall/next/*` show as new files. They are built output: don't commit them.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung
  again. Stop browser work and tell Shawn.
- The Mac's timings say which change helps, not how much it helps on the phone.

## Lessons to file

None.
