# Handoff, 2026-12-23 (evening): Lean and loud, and Arising 773 lines smaller

**Start here:** this file, then the audit page (https://claude.ai/artifact/6N3pUJw7Gd62iT6McbwYY3), then the
afternoon handoff (2026-12-23-benchmark) for the grass items still open.

## What is new

- **Lean and loud**, a code audit: small code that fails loudly. The skill is `~/.claude/skills/lean-and-loud/SKILL.md`,
  run by Orin; Orin's and Riven's code rules now point to it. It looks through three lenses: Errors (nothing fails
  silently), Speed (fast in everyday use, every finding measured) and Size (radically less code). The definition page
  is https://claude.ai/artifact/2W6xQ4pDgCXUtNfAtS4fDv.
- **The audit of Arising** found the code already lean but its failures quiet. Shawn decided this is a prototype, so
  shrinking comes first.
- **Done, all on main** (full check passes, 13.7 s). Arising went from 16,067 to 15,294 lines:
  - Rounds 1–8: deletions; one world interface (`setMoons`, `observe`, `eye()` on all five classes); `gpu.js`; one
    lens projection as an Arena expression; renames (`runtime`, View, `status`, consciousness.js); errors repeat as
    ×N, Messages keeps 500, frames stop on device loss, Rust panics reach the failure bar; a GPU timing ring; the
    update check every 60 s; indexed blades.
  - The shrink passes removed 943 lines, mostly code only its own tests built: the per-pixel grass walk and
    `Arena::fold`.
- **The grass mean** (earlier today): 6736b5ab drops the wind walk under drawn blades; 23212655 sets the height
  weights by reach. The zoom sweep's worst share went from 0.246 to 0.121, and it still fails at --tol 0.08.
- **The quote check** now runs in this repo (`.githooks/commit-msg`). Before it, 6223f7e7 went in with an unsourced
  quote.

## Next, in order

1. **A phone run** of `?eye&benchmark` on the latest build. Desktop timings swing 1–3 ms between identical runs (an
   alternating A/B found no slowdown), so the speed rounds (the timing ring, indexed blades, listing buffers, the
   grass walk dropped under blades) are proven only on the phone.
2. **Grass colour by zoom:** the mean is still 7–12% darker than the blades (`node scripts/arising-zoom.ts --size
   390x844 --dpr 3`).
3. **Judgment calls the shrink left**, all small: `Value::B` and bool inputs used only by `When`; `Plan::stats` and
   `sample_ops`, used only by the design page and tests; `sample_parts` and `filtered.rs`'s `supersampled`, used
   only by tests; the typed rule per field, which still matches label strings.
4. **One priority ladder everywhere** (Shawn's decision is pending): Orin, Riven and Lyra still rank things
   differently from the skill.
5. The rest of the afternoon handoff's Next list: redraw only what wind moves; finding where rays hit the land.

## Desktop benchmark

`/private/tmp/claude-501/s/209431959280/scratchpad/bench.sh <name> [repo]` is a scratch script, not committed. It
runs `npm run shot -- 'arising/index.html?eye' --js '…window.arising.benchmark()…return x.summary'` and prints the
summary. If it is useful, it could become `npm run bench`.

## Lessons

- **The plan's rounds grew the code.** Error messages, rings and index buffers cost lines. Only shrink passes aimed
  at code that only its own tests build gave large cuts (−289, −588).
- **Desktop GPU numbers lie under load.** Compare by alternating old and new builds in one sitting.
- **Check that the hook runs where you commit.** A repo with its own hooks path skipped the global one.
