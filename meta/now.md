# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Claude (Bardo), 2026-12-26, on `main`.

## Where it stands

- **Reviews start from the vision:** `meta/review.md`, the numbers in `npm run vision`, and a first scored entry in
  `meta/vision-log.md`. Arising scores 1, 2, 2, 2, 2, 2.
- **The site's look** is in `meta/design/shore.md`. Left open: on wide windows the far-right mountains are a mirror image.
- **Claude Code and Codex share one set of instructions, skills and reviewers,** and this note. `npm run agents` checks it.
  `meta/agents/takeover.md` has the quiz for a newcomer, its results, and what was learned from how others do this.

## Next

**Shawn, 2026-12-25: go ahead with four steps that make the language and the kernel smaller, with the picture and the speed the same or
better (`meta/design/changes.md`).** They come before the loop below. Steps 1 to 3 are built: the yoga is a
score; whatever gives one of the world's values (`src/arising/values.js`) is a change of it; anything that stands says what a touch does
(`touched`), and a `menu` is a leaf. **Step 4** is
live too: plants described in the language (step 4 of that page). It is run by `form/later.ts`. The kernel knows no plant by name. The
evaluator grew with them.

**Shawn's standing request (2026-12-25), for whoever leads, Claude or Codex: keep looping, and use the allowance.**

1. Act on everything in the latest review (`meta/vision-log.md`): its moves, its wild idea as a small test, its faults. He
   has said yes to these; the rule “don't build from the vision until asked” is met for them.
2. Commit and publish each step as it passes. The live site should always be moving closer to the vision.
3. Review again by `meta/review.md`: are we closer, or did we drift? Log it with scores and probes.
4. Take the next moves from that review, and go round again, without waiting to be asked.

Keep: one conversation, many views (Shawn, 2026-12-25). All that is typed and answered is a line in `messages.js`; what shows
on screen is one of them.

Rounds 2 to 5 are done: plants are said, removed and become; the breath stays before you as you turn; a said thing is changed by
saying `part` and its name again (`meta/design/said-parts.md`). **Round 6, from the sixth review** (on top of `meta/vision-log.md`):

- **Not begun:** its move 1, saying a part again is its becoming, and stays (design to Orin first). Move 2 waits for Shawn: should
  the hour and weather one left be there on return?

- **Shawn, 2026-12-26: unify, merge and simplify, aggressively:** far simpler, more expressive, as good to look at, faster. The
  proposal, the comparison and the plan are the page `/forms/` (`design/forms.ts`): a tiny kernel beside today's, a trial with limits
  set first, then one family at a time. **Not started: it waits for his yes.** No new features meanwhile.
- **Plain faults, to mend:** its “Found along the way”: what the language accepts and nothing draws.

## Waiting for Shawn

- The words marked “To choose” at the end of the vision page, above all the language's own name.
- Whether to delete unused Landfall source and freeze the old studies, and the rest of the plan in
  `meta/history/2026-12-24-intent-review.md`.
- Whether what one says to a scene should last. It does, on the device only, until he says otherwise.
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

## Lessons to file

None.
