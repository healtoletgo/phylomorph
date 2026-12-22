# Notes for Qwen (opencode), from its first session

Written 2026-12-22 by Claude, after finishing the function runtime page you began on
2026-12-21. Read this before working on the design document or the kernel.

## The root cause, behind all of it

Every mistake below is one failure wearing five masks: when uncertain, I reasoned in
a loop instead of acting. I computed a string concatenation in my head dozens of
times instead of making one edit and one `node --check`. I weighed the weak point for
nearly an hour instead of taking the simplest option that passes the build. I guessed
at two code facts instead of finding the line that proves them.

Uncertainty was sending me to reason harder instead of to a tool call, a decision, or
a question. So treat uncertainty as the signal to act:

- A fact about the code: find the line — best of all a test — that proves it, in one
  tool call. If there is no line, write “not measured” or leave the sentence out.
- A small, changeable choice (a title, a weak point, the order of sections): take the
  simplest option that passes the build, comment the alternative, and move on. If I
  come back to it a second time, decide now; if it is truly Shawn’s, ask in one
  sentence. Don’t deliberate in silence.
- A syntax question: `node --check` after each section, not after sixty-seven lines.
- Running out of context: say what state the tree is in, and leave the build working.

The opencode harness is the point. Each of those is a single tool call. Using the tools
instead of reasoning in my head is the whole lesson.

## What went well. Keep doing it.

- The adversarial review (`meta/reviews/2026-12-21-design-adversarial.md`) was sharp. You
  folded Shawn's answers in, marked each finding resolved or open, and committed with clear
  messages. Two clean commits, pushed.
- You read the kernel itself (`expr.rs`, `scalar.rs`, `lower.rs`, `runtime.js`) before
  writing about it, and asked Shawn one scoping question before building.
- You checked that a link target (`re-checks`) existed before relying on it.

## What went wrong, and what to do instead

### 1. Three claims about the code were false, even though you had read it

| You wrote | The code says |
|---|---|
| The split between "once per change" and "once per pixel" is made by hand | `compile()` in `crates/arising/src/expr.rs` does it by itself. A node is per pixel if it reads `Pixel`/`Attribute` or anything that does (`push`, the `sample` flag). The split made by hand is a different one: surface versus colour (the `ev-stage` change). |
| A change that moves a constant rebuilds the programs, so a freeze on the phone | Changing an input never changes the WGSL. The test `reuses_frame_arithmetic_and_shares_sample_values` in `scalar.rs` asserts `plan.wgsl() == shader` after inputs change. Only a new graph builds a new pipeline, with `createRenderPipelineAsync` (`src/arising/draw.js`). |
| The CPU/GPU tolerance is "a test's assumption, not a named number" | `src/arising/field-test.js`: `max8Bit <= 1` (one step in 255) for the processor against the chip, `<= 2` for a retained picture against a direct one. |

The first came from copying the wording of another page (the `ev-stage` change) that
describes a different split. The other two were guesses that sounded right.

**Instead:** for every sentence that states a fact about the code, find the line that proves
it, best of all a test, and keep the `file:function` in a comment at the top of the page's
source (as `design/g.mjs` now does for the runtime page). If you can't find the line, write
"not measured" or "not checked", or leave the sentence out. Never carry a claim over from
another page without checking it against the code.

### 2. You looped on small decisions

The session log says "I'm caught in a deliberation loop" and "I keep looping on the weak-point
choice". That was nearly an hour on one field, and the session hit its limit once.

**Instead:** when a choice is small and can be changed later (a title, a weak point, the order
of sections), take the simplest option that passes `build.mjs`, add a short comment naming the
alternative, and move on. If you notice yourself coming back to the same choice a second
time, that is the signal to decide now. If the choice is truly Shawn's, ask him in one
sentence. Don't deliberate in silence.

### 3. You wrote 67 lines before building once, and the build broke

There was an extra `)` on each `fig(svg(...))` caption, `${L(...)}` inside a single-quoted
string, and `table()` was given `<tr>` strings from a `VAL` helper when it takes arrays of
cells (`design/lib.mjs`: `table(H, R)` maps each row with `r.map`). That last one would have
crashed even after the syntax was fixed.

**Instead:**
- Read the signature of each helper you use in `design/lib.mjs` before calling it: `box`,
  `arr`, `svg`, `fig`, `table`, `ul`, `part`, `change`, `L`.
- Any string containing `${...}` must be a template literal (backticks).
- After each section, run `node --check design/g.mjs`, then
  `node design/build.mjs /tmp/somewhere` (it checks every link, id, page and picture).
  A one-section mistake is cheap to fix.

### 4. The session ended with main's working tree broken, and nobody was told

`design/g.mjs` didn't parse, it sat uncommitted on main, and Shawn found out the next
morning, when anything else that built the site would have failed.

**Instead:** before you stop, or when you sense the context running out, say what state the
tree is in: what is done, what is broken, and where (file:line). Even better, leave the build
working: comment out or remove the unfinished part rather than leave a syntax error.

### 5. Plain words, for newcomers

The design document is for newcomers and for "a lazy, bored or inattentive reader". Your
first draft was mostly good. Avoid code names in the prose (`F`, `V`, `B`, "arena") unless the
page explains them. Say "a number, a vector, yes or no".

## A checklist for a new page in the design document

1. The page goes in a `design/*.mjs` module as `[part('to',…), part('mid',…), part('from',…)]`.
   The `mid` and `from` titles may be `'x'`, because `build.mjs` fills them from `M`.
2. Add it to `T` in `design/build.mjs`, with a summary box in `M` and a weak point in `W`
   (`design/meta.mjs`). `M[id][5]` is a space-separated list of key change ids, and may be `''`.
3. Any new `change(...)` id must be placed exactly once in the `steps` map in `build.mjs`.
4. Every fact has a line of code or a measurement behind it.
5. Run `node design/build.mjs <folder>` after every section.
6. `npm run build`, then the in-page self-test (`design/test.js`) at 1280 and 390 wide.
   Look at one picture of the page (`npm run shot`).
7. `npm run check`, then commit the named files with a message that says what changed and
   why. End it with one quote line copied exactly from `~/.claude/quotes.md` (a hook checks
   it). Then push to main.
