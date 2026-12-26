# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Claude (Bardo), 2026-12-26, on `main`, handing over to a fresh session. Nothing is half done.

## The goal

**Shawn, 2026-12-26: unify, merge and simplify, aggressively.** The end is radically simpler and more expressive than today, looks as
good or better, and is much faster. The proposal, its pieces, every form and property compared, and the plan are one page: **`/forms/`**,
“Form, shape, matter” (`design/forms.ts`, drawings in `design/forms-art.ts`). In short: a form is a shape and a matter; a tiny
kernel is built beside today's; a trial with limits set first decides; then one family of forms moves at a time, and each move
deletes the old way.

## Next

**1. A lean and loud review against that page and its plan. Shawn asked for this; begin here.** Use the skill `lean-and-loud`, after
the vision and `meta/review.md`. Read-only. My reading of what he wants (say so if you read it otherwise):

- **The code against the page:** all of Arising (`src/arising/`, `src/landfall/form/`, the library and scene, `crates/arising/`,
  `scripts/arising*`). What could go now, what the new kernel makes needless, and what holds hard-won looks and must be carried over
  exactly. The page's counts (about 40,300 lines, under 12,000 aimed at) are to be tested, not trusted.
- **The plan against the code:** can the trial be decisive and small? Are its limits measurable, with which views and which
  benchmark? Is the order right? Where would two systems linger?
- **Loud:** each silent failure. Start from the page's “Found along the way”: the language accepts a thing and nothing draws it.
- Whole-project scope: split it into areas, two reviewers at a time at most. Give one ranked list, each with evidence.

**2. Then bring Shawn the result and the changed plan.** He hasn't said yes to the trial. Don't build the new kernel until he does.

**Paused:** new features, and the standing loop of 2026-12-25 (`loop-toward-the-vision` in the lessons). Its open item was the sixth
review's move 1: saying a part again is its becoming, and stays.

## What is known

- **Merging inside today's code didn't shrink it.** The four steps of `meta/design/changes.md` are live: scores drive all that happens;
  one way to change a value; anything that stands can be touched; plants are written in the language. The evaluator grew from 3,580
  to about 4,440 lines doing it.
- **Three systems say computation:** the language (`eval.ts`, with `later.ts` for what is left open), the Rust expressions
  (`crates/arising/src/expr.rs`, `lower.rs`, which write graphics programs), and about 5,400 graphics lines by hand.
- **Orin's doubts about the proposal,** said on the page: air, water and far grass don't fit “one spot, four steps”; sound has no
  matter; some spots are on the form and others in the world.
- Arising scores 1, 2, 2, 2, 2, 2 against the vision (`meta/vision-log.md`).

## Waiting for Shawn

- Whether to begin the trial, after the review.
- Three questions at the end of `/forms/`: a black sun and the day; how one knows what to touch; what a feeling is.
- A benchmark on his iPhone of a recent build. The trial can't be judged without one.
- Whether to delete the unused Landfall source and freeze old studies (`meta/history/2026-12-24-intent-review.md`).
- Words marked “To choose” at the end of `/vision/`. Whether the hour and weather one leaves are there on return.

## At work

- Nobody. The next Claude session takes the main checkout.

## Messages

None.

## Traps

- **Don't wake Codex** (Shawn, 2026-12-25). `npm run lead -- codex` refuses while `alone` is in `.lead.json`.
- What stands or appears is a **form**, never a “thing”, in words to Shawn.
- `docs/phylomorph/landfall/meadow/` and `landfall/next/*` show as new files. They are built output: don't commit them.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung again.
  Stop browser work and tell Shawn.
- The Mac's timings say which change helps, not how much it helps on the phone.

## Lessons to file

None.
