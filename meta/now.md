# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Bardo (Claude, main), 2026-12-25, on `main`.

## Where it stands

- **The vision page is finished** and Shawn is happy with it: `design/vision.ts`, live at `/vision/`.
- **Reviews start from the vision:** `meta/review.md`, the numbers in `npm run vision`, and a first scored entry in
  `meta/vision-log.md`, the second entry. Arising scores 1, 1, 1, 1, 2, 2.
- **The site has a new look,** with seasons and hours that change (Vajra, ff1836e7): `meta/design/shore.md`. Vajra is done
  and holds no files. Left open: on wide windows the far-right mountains are a mirror image.
- **Claude Code and Codex share one set of instructions, skills and reviewers,** and this note. `npm run agents` checks it.
  `meta/agents/takeover.md` has the quiz for a newcomer, its results, and what was learned from how others do this.

## Next

**Shawn's standing request (2026-12-25), for whoever leads, Claude or Codex: keep looping, and use the allowance.**

1. Act on everything in the latest review (`meta/vision-log.md`): its moves, its wild idea as a small test, its faults. He
   has said yes to these; the rule “don't build from the vision until asked” is met for them.
2. Commit and publish each step as it passes. The live site should always be moving closer to the vision.
3. Review again by `meta/review.md`: are we closer, or did we drift? Log it with scores and probes.
4. Take the next moves from that review, and go round again, without waiting to be asked.

Round 1 is finished: every move, fault and the wild idea of the first review.

Round 2, from the second review (its moves are in `meta/vision-log.md`):

- **Done: move 3.** `arising.say` takes any leaf a seed may have. It doesn't tell yet what is in view: a next step.
- **Next: move 2, a becoming takes from its source.** Now a form only sheds drops and stays whole (`shownAs` in
  `src/arising/becoming.js`, `grows: true`). What leaves must be gone from the thing itself, in the order its drops go, and
  come back with them. No fade, no alpha. Begin with rocks and the river; what lies behind must be drawn already. Judge it
  by a film strip of six moments, not by the count of pairs.
- **Then move 1, a form gives its shape as a formula that the page compiles:** one mushroom by the stones, in about ten lines
  of the estuary, with no name for it in the evaluator. New words go through Orin.
- Then the third review, by someone who didn't write the code, and round again.

## Waiting for Shawn

- The words marked “To choose” at the end of the vision page, above all the language's own name.
- Whether to delete unused Landfall source and freeze the old studies, and the rest of the plan in
  `meta/history/2026-12-24-intent-review.md`.
- Whether a person should have a place to say a line to the scene: a field of its own, not the private note's.
- A phone benchmark of 01d4145a or later. Performance work starts from its list.

## At work

- Whoever `npm run lead` names, in the main checkout: the loop above.

## Messages

None.

## Traps

- `docs/phylomorph/landfall/meadow/` and `landfall/next/*` show as new files. They are built output: don't commit them.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung
  again. Stop browser work and tell Shawn.
- The Mac's timings say which change helps, not how much it helps on the phone.

- Handing over was tried with a pretend limit only. The first real one: check that Codex began (`npm run lead`), and that
  Claude Code's own “Continuing automatically” finds the lead given back.

## Lessons to file

None.
