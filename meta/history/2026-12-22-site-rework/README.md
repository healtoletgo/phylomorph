# Handoff, 2026-12-22 (late): the design document, reworked around the introduction

**Start here.** Shawn found the design document (/design/, then 32 pages and about 39,500 words) overwhelming, and asked
how I would write it from scratch today, judged by radical simplicity, normalcy, elegance, usability and performance. I
answered with an essay, and he loved it ("great essay"). The essay is now the site's home page, and the document is
being reshaped around it. Read these, in order:

1. **The essay itself**, `design/intro.ts`, which is the home page (`design/home.ts` renders it). It is the canon for the
   model's words and the document's shape.
2. **The plan**, `meta/design/site-rework.md`, with the kinds orin reviewed, the model's words, the language check and
   seven phases, each marked done or not.
3. **This file**, for the state of the work and what comes next.

The Living Shore look (meta/history/2026-12-22-shore-refinement, meta/design/shore.md) is a separate thread, and its four
jobs have landed (gold is attention, the reading colours stay the hour's, the skip link). This rework changes words and
structure, not the look.

**State (start of this handoff).** Main was clean at e87377e7, pushed, and `npm run quick` passes in about 1.6 s. The design has 27 pages, 83
change cards, 19 open questions and 38,458 words. The public artifact "Phylomorph design" (slug
91090208-371e-4583-a149-f3dd0e89ef0e, shared **public**: pass shared_live "public" and artifact_title "Phylomorph design")
is at version 1797980024-aa43. To republish, run `node design/build.ts <scratch folder>`, then publish_files index.html
and live.js with base_version from get_artifact. The essay's own artifact, "Phylomorph, the introduction" (slug
612e9587-91f8-4e74-9af4-b3a7265d712c, private), is superseded by the home page. It has one comment thread left open (a
taste call, replied to twice).

## What Shawn decided

- **The shape is a language's documentation.** Introduction (the essay), Tour, Guide, Model, Library, Internals, Status,
  Decisions. Each page makes one kind of statement: vision, how it works today, decisions, or status. Mixing them on
  every page was the main cause of the overwhelm.
- **The criteria, in order:** simplicity, normalcy, elegance, expressiveness, beauty, performance. Expressiveness is
  "the smallest # of concepts with the greatest expressive power", which he relates to elegance. Never traded: the fixed
  Eye, continuity, the artist over physics, accessibility, privacy and honest errors.
- **The essay replaces the home page** ("yes to both"), and the dated four-week plan moved from the Order of work page
  to the top of `meta/backlog.md`.
- **The model, as reviewed by orin.** The person meets *form, relationship, attention*. The author writes *object,
  expression*. The machine runs *node, edge, query*. One rule: an answer stays settled until something it depends on
  changes. Everything else is derived: appearance, input, function, kind, place, field, change over time, transition,
  saved scene, edit. **Retired:** "phenomenon" (use form), and "step" for a calculation (use node, as the kernel's
  `expr.rs` already does). The glossary is `design/meta.ts`, WORDS.
- **"Menu says Kind" was a false alarm, and I have told Shawn.** Arising's "Forms and parts" lists the forms in the
  scene, which matches the model's sense. Renaming the menu "World of Forms" to "Menu" is still an open question
  (ux-names), and it is his to decide.

## Done (commits 30f96dc7 to e87377e7)

- **Phase 1, review.** orin accepted the kinds and the model words with changes, and every change was taken.
- **Phase 2, machinery (builder).** Every decision lives in `design/decisions.ts`, which holds 83 changes and 19
  questions. A page shows one with `decision('id')` from `design/decide.ts`. Risks are `{grade, text, label, page?,
  at?}`. The Weak points page lists **every** risk a page carries, worst first, so merged pages lose none.
- **Phase 3, front door.** The essay is the home page. The demo strip and older notes follow it. Its images are copied
  by `design/site.ts` into docs/phylomorph/img/intro/, which is gitignored.
- **Phase 4, model.** `design/pages/model.ts` ("The model", id model) replaced Forms and appearances. The Language tab is
  now "Model": model, language, transform. Becoming and Writing a scene use the model's words.
- **Phase 5, internals.** Six pages (approach, architecture, calculated, evaluation, drawing, performance) became one,
  `design/pages/runs.ts` ("How it runs", id runs). It keeps every section that was not a duplicate, the Change something
  widget (`#calc`, driven by design/page.js), all 18 decisions and one Today table. The six old "core is N things" lists
  live only in the model's mapping table (`#mo-retired`). Internals is runs, runtime, library, errors: four pages, not
  the plan's three, because the runtime's live kernel walkthrough earns its own page. On the runtime page a calculation
  is a node, while "step" stays for the five stages of the walkthrough and for a step of colour (one in 255).

## Done after the handoff was written (same session, 2026-12-22 late)

Every step below is done, and the plan's phases are all marked done in meta/design/site-rework.md. Artifact
"Phylomorph design" is at version 1797991073-6299. What is left is Shawn's verdict on the new shape, and these
smaller things orin named that were not fixed: runs still tells the fixed Eye in several places (it is the page that
explains it, so they were left); the runtime and Using it in an app still describe who writes what alongside runs; the
leads that open each page (from the old In short) sometimes repeat the page's first paragraph; design/test.js was not
run in the page. A builder's invented quote passed the commit-msg hook once (caught and amended): the hook needs a look.

## Next, in order (as written; all done) (prototype mode; one commit each; republish the artifact after each)

1. **Phase 6, Guide and Library: half done** (two commits after 7d18e006, artifact version 1797984353-81b3). The
   Philosophy tab dissolved: the ordinary-world comparison, "what it makes possible", "it should be fun" and today's
   panels open and close Using it; felt depth and the round world went to Places and views; the drops-to-flower picture
   to Becoming; the eight criteria fold into the plan; "three ideas" is answered by the model page. The tabs are now
   Guide (experience, thoughts, making, practices) and Library (painting, light, land, water, plants, views, body), after
   Model. Every Library page opens with a form card (a plain table, by convention, not a kind). **Left:** tighten the
   Guide's four pages (about 5,500 words) and cut prose that now repeats a card or the essay. "Using it as a library"
   (Internals) shares a word with the Library tab; the plan's title for it is "Using it in an app", not yet applied.
2. **Front door cleanup.** The design document's first page becomes the essay (or a short link to it), so the overview
   page goes. Its links (#runs and others) must be re-pointed: the build names every broken link. The demo strip becomes
   the Tour. `NO_WEAK_POINT` in build.ts names overview and tour, so update it.
3. **Status kind.** `Status {id, feature, state: built|partial|none, decision?, demo?, page}`, orin-reviewed and not yet
   built. It makes one status page out of the Today tables. Build it from the plan's kinds section.
4. **Cards out.** In one pass, move every `decision()` card from the pages to the Decisions page, and leave one-line
   links on the pages. This is where the reading path shrinks most.
5. **Phase 7, read it whole.** Count words on the reading path before and after (the baseline was 39,455 total before
   the rework). Get one fresh reader (orin or critic) on cohesion, and fix forward.

## How to work on it

- Edit `design/pages/<id>.ts`. `node design/build.ts <folder>` validates everything and names each mistake with what to
  write instead. A merge always leaves broken links behind: fix them with sed across design/pages/*.ts, design/*.ts and
  **design/test.js** (the in-page self-test names tabs and pages).
- `npx biome check --write design` before quick (long tables trip the formatter).
- One picture to check: `npm run build`, then `npm run shot -- "design/index.html#<id>" --out <scratch>/x.png --size
  1400x900 --wait 1500`. Add `--js` to click something.
- New words or kinds go to orin before they are built. A page merge that only moves existing text skips it.

## Lessons

- **Merging pages loses weak points unless the build carries them.** The old one-weak-point-per-page rule would have
  dropped five of six risks. The Weak points page now lists them all.
- **Check a premise before acting on it.** "Menu says Kind" sounded like a decided rename. Reading Arising's
  index.html showed the menu already matched the model.
- **Word renames need eyes, not sed alone.** "Step" had three meanings on one page. I protected the stage and colour
  uses, then renamed the rest.
- **The word count barely falls while every fact is kept** (39,455 to 38,458). The win is a shorter reading path and
  one place for each statement, so measure the reading path, not the total.
