# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Claude (Bardo), 2026-12-25, on `main`.

## Where it stands

- **The vision page is finished** and Shawn is happy with it: `design/vision.ts`, live at `/vision/`.
- **Reviews start from the vision:** `meta/review.md`, the numbers in `npm run vision`, and a first scored entry in
  `meta/vision-log.md`. Arising scores 1, 2, 2, 1, 2, 2.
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

Rounds 2 and 3 are done, and so is the fourth review; what they left open is in `meta/vision-log.md`. Keep: one conversation,
many views (Shawn, 2026-12-25). All that is typed and answered is a line in `messages.js`; what shows on screen is one of them.

Round 4, from the fourth review:

- **Done, round 4's move 1:** a said line becomes a part of the scene, with a name, kept on the device (`meta/design/said-parts.md`).
  Plants and people can't be added yet.
- **Done, move 2:** the build says so when the scene places a plant or words in water or in a rock, and where it is clear near
  by (`scripts/arising-meetings.ts`); a said line's answer says it too (`src/arising/room.js`).
- **Done, move 3:** the scene opens with three breaths, `playing = [breathing { … }]` (`meta/design/opening-score.md`). Nothing
  sounds before the first touch. The person's yoga isn't a score yet: no leaf plays a pose.
- **Done, the faults:** a becoming's answer says what becomes what; over four stones say that they go as drops. A refused line
  kept as a note stays in the history as that note, so that was left.
- **The wild idea works:** with the letters hidden, midwinter's noon sun writes “here I am” on the snow. Long grass hides it.
  Not built: how a scene says that a thing is only its shadow is a question for Orin.
- **Next:** the fifth review, by a fresh reviewer (`meta/review.md`), logged with scores; then its moves.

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
