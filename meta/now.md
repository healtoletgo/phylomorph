# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Codex (main), 2026-12-25, on `main`.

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
- **Move 2 prototype:** the river and selected rocks part and return in drop order. Six frames each, by saying
  `becoming { from = river; to = words { text = "home" } }` and the same with `rocks.inTheMeadow`.
  Idea 3 closer. Shadows remain. The water layer draws one river, so a source must cover all its authored knots.
  Other regions still shed drops. The library declaring its own regions remains open.
- **Done: a field at the foot of the scene, where a visitor says a line** (Shawn asked, 2026-12-25): `src/arising/say-field.js`.
- **Done: move 1,** a shape said as a formula: the mushroom by the stones, two round things (`meta/design/brought-forward.md`).
- **Done: the wild idea's test, and it passed** (`meta/vision-log.md`): a stone bends into “home” with no drops, under 2 ms.
- **Done: the third review** (`meta/vision-log.md`), and the said line opens in the sliders' sheet, as Shawn asked.
- **Done, round 3's move 1:** words stand in the scene (`src/arising/words.js`); “here” is in the far meadow.
- **Done, move 2:** a stone bends into words where it stands (`src/arising/bending.js`): seed, Becoming, Still.
- **Next:** 3, a said line may place a form.

## Waiting for Shawn

- The words marked “To choose” at the end of the vision page, above all the language's own name.
- Whether to delete unused Landfall source and freeze the old studies, and the rest of the plan in
  `meta/history/2026-12-24-intent-review.md`.
- A phone benchmark of 01d4145a or later. Performance work starts from its list.

## At work

- Whoever `npm run lead` names, in the main checkout: the loop above.

## Messages

None.

## Traps

- **Shawn, 2026-12-25: don't wake Codex; Claude goes on alone.** `npm run lead -- codex` refuses while `alone` is in `.lead.json`.
- `docs/phylomorph/landfall/meadow/` and `landfall/next/*` show as new files. They are built output: don't commit them.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung
  again. Stop browser work and tell Shawn.
- The Mac's timings say which change helps, not how much it helps on the phone.

- The first real hand-over worked, but Codex then ran out too and nobody was told. The watcher now sees a stop within a minute,
  shows a notification on the Mac and ends Claude's wait.

## Lessons to file

None.
