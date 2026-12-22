# The content's treatments, down to few (proposal, 2026-12-22)

Job 3 of the shore-refinement handoff. Decided by Shawn: most distinctions become type, space and a fine
rule; one or two keep colour. This page is the inventory and the proposal, for orin and then Shawn.

## Inventory (counts are in the built document)

| Treatment | Where | Count | Today |
|---|---|---|---|
| `.short` In short / For example / Today | top of a page (build.ts summaryBox) | 28 | earth panel, labels in a column |
| `.weak` weak point | under the summary | 27 | warn fill + 6px warn bar |
| `.weaks` | the Weak points page | 4 lists | 6px warn bar per item |
| `.part.mid` "To change" section | each page's middle part | 29 | the whole section on an earth panel |
| `.change` / `.change.key` | each change (lib.ts change) | 47 / 36 | grassLit card |
| `.ft` Today / Change to | inside a key change | 36 | Today on warn fill, Change to on good fill |
| `.tag` yes / part / none | status words in "Today" tables (build.ts tagStatusWords) | 37 / 18 / 40 | pills: good, earth+link, warn |
| `K` diagram fills good / half / soft / open / bad | `box()` in lib.ts | 39 / 19 / 17 / 16 / 7 | good fill; earth+link; earth+link; dashed warn; warn |
| `.k` legend chips | architecture | 3 | the diagram fills as chips |
| `.next` | end of each page | 31 | link-coloured pill (its words are invisible: `.land a` overrides its colour) |
| `.say` | thoughts | 1 | 4px link-coloured bar |
| `blockquote` | quotes | 6 | 2px botanical bar, italic |
| `.aside` | overview | 1 | rules above and below |
| `details > summary` | folded parts of changes | 95 | bold, link colour |
| `.live`, `.calc` | live examples, the calculator | 4, 1 | link-coloured border, earth fill |
| `pre`, inline `code` | code | 11, many | soil panel; earth chip |
| `.bar` | charts | 7 | earth track |

Colour now carries six jobs at once: warn means *weak point*, *today* (in `.ft`), *not built* and *problem*;
earth means *summary*, *to change*, *partly built*, *code*, *chart track* and *live box*; the link colour marks
links, summaries, quotes, live boxes and *partly built*.

## Proposal

**Keep colour for two meanings only:**
1. **warn = a weakness or problem.** The weak point (`.weak`, `.weaks`) and a diagram's `bad`: a 2px warn
   rule and the label in warn; no fill.
2. **good = built.** Status, one language in tables, legend and diagrams: *built* is good-coloured
   (text in tables, fill in diagrams); *partly built* is plain ink (no colour); *not built* is dashed
   (a dashed underline in tables, a dashed outline in diagrams, in ink, not warn). `.k` chips follow.

**Everything else becomes type, space and a fine rule:**
3. `.short`: no panel. The three labels in small caps sans in the left column as now, a fine rule below.
4. `.part.mid`: no panel. A section like the other two.
5. `.change`: no card. A fine rule above, the step at the right in small caps; key changes differ only by
   being unfolded.
6. `.ft`: two columns with small-caps labels *Today* / *Change to* and a fine rule between; no fills
   (*today* is not a weakness).
7. `.next`: a plain link, "Next: Nature →", at the reading size (also fixes its invisible words).
8. `.say` takes blockquote's form; blockquote's rule is `--rule`, not botanical. One quote form.
9. `details > summary`: ink, semibold, a disclosure mark; not the link colour (it is a control, not a link).
10. `.live`, `.calc`: a fine rule border, no fill. `pre` stays a soil panel (code is another medium);
    inline code stays a chip but in grassLit, not earth. `.bar` keeps its track (a chart).

## Language check

- **Words:** none new. Status words (built, partly, not built), the part kinds (to, mid, from), short,
  weak and change keep their names and meanings; only their look changes.
- **Kinds:** the Page type, Part kinds, Change and Weak are untouched. Classes stay one per kind;
  `.k.soft` and `.k.half` / `K.soft` and `K.half` already draw the same (two words, one look): fold `soft`
  into `half`? It is used 17 times in diagrams with the meaning "not status, just a grouping" — so the
  proposal is the reverse: `soft` means *a grouping*, drawn plain; `half` means *partly built*, also plain
  by point 2. That leaves two words with one look but two meanings, which is honest.
- **Kernel:** reduces to existing tokens: `--ink`, `--ink2`, `--rule`, `--warn`, `--good`, the surface.
  `--earth`, `--warnBg`, `--goodBg` leave the content (earth stays for the earth callout pairs' contrast
  check only if still used; otherwise retired from READING).
- **Second paths:** closes three: warn's four jobs to one, earth's six to none, the link colour's five to
  links only. Status was drawn three ways (pills, chips, fills); now one rule in three media.
- **Holes:** none opened. Status in prose (outside tables) still has no form; it did not before either.

## After orin's review (2026-12-22): the proposal as it now stands

Orin approved points 3-10 and changed the colour rules. Folded in:

- **good = built, only.** About 8 diagram boxes used `good` for "the result" (approach.ts:40, forms.ts:37,
  transform.ts:87, painting.ts:51, language.ts:41, experience.ts:133,135): they become plain boxes.
- **`K.soft` is deleted**; its 17 uses become plain (`''`): drawn plain it was a second name for nothing.
- **Partly built in a diagram** is a good-coloured outline with no fill (half of built's mark); a plain box
  says nothing about status. In tables, "Partly" is plain ink: the word carries it.
- **Status tags split from judgement** (text.ts:7-11): "Weak." and "Unsafe." become warn (a weakness);
  Strong / Works / Yes become plain bold; "Smooth" (land.ts:113) was tagged by mistake and leaves the list.
- **Dashed is for diagram outlines only.** In tables "None" and "Not built" are plain ink; no dashed
  underline beside `.term`'s dotted one.
- **The link colour for links only:** `.term`'s dotted underline goes ink2; `.word`'s border and the
  calculator's buttons take `--rule`.
- **The two hard-coded oranges:** `[data-step].lit` (the step a diagram is showing) is attention, so gold;
  `.calc li[data-w]` (rows worked out again) becomes bold ink on a fine left rule.
- Leftovers of the `.mid` panel (`.mid table{--rule}`, `.mid code`) are deleted.
