# Reworking the site around the introduction

2026-12-22. Shawn accepted the draft introduction (`design/intro.ts`, artifact D12VbvU79stWPKUWtFuESF): "I love it.
great essay." This is the plan for moving the rest of the site into the shape that essay proposes. Nothing in the
content is dropped; it is sorted by what kind of statement it is, deduplicated, and moved.

## The problem being solved

Every page of the design today mixes three kinds of writing (the vision, a backlog of change cards with alternatives,
and a status report), the fixed-Eye idea is told on about seven pages, and six lists each claim to be what Phylomorph is
made of. The reader can't hold it, and can't tell whether it is good.

## The shape

One site, one shell, one navigation. Every page has one job.

| Section | Job | Pages | From today's pages |
|---|---|---|---|
| Introduction | What it is, the model, the bet | the site's home page | intro.ts; replaces overview and home's intro |
| Tour | What to open first, and every version | 1 | tour, home's demo strip |
| Guide | One visit, from the person's side | 4: looking and touching, thoughts, making, practices | experience, thoughts, making, practices |
| Model | The concepts, each defined once, and the language | 3: the model, writing a scene, becoming | forms, transform, language, the semantic half of evaluation, architecture's ideas |
| Library | The forms nature gives, each page in the same form | 7: painting nature (the library's idea), light, land, water, plants, views, body | the Nature group, painting, body |
| Internals | How it is worked out, and what keeps it honest | 3: how it runs (with the live kernel), using it in an app, errors and checks | approach, architecture, calculated, evaluation, runtime, drawing, performance, library, errors |
| Status | What is built, partly built, not built | 1, generated | every "Today" part |
| Decisions | Why it is the way it is, and what comes next | order of work, every decision (generated), risks (generated), findings, how it got here, sources | plan, changes, weak, questions, review, history |

A library page's form: what it is; how it is written (a line of the scene language); how it is drawn at each distance;
what it relates to; references. The form is a convention the pages follow, not a kind.

## The document's own language (the build's kinds)

Today: `Page` with `short`, `weak` and parts of kind `to` / `mid` / `from`; `change()` called inline in page bodies;
`WORDS`. The template is in the types, which is why every page reads the same.

Proposed:

| Kind | One job | Replaces |
|---|---|---|
| Page | `{ id, title, body }`: prose with one job. Its group says which section it is in | Page's short, weak and three parts |
| Decision | `{ id, question, choice, why, alternatives, state: open \| decided \| done, step }` in `decisions.ts`. A page links to one by id; the Decisions page and the order of work are generated from them | inline change cards, the open questions table |
| Risk | `{ id, text, grade, settle: decision id }` in `risks.ts`. Generated into one Risks page; the introduction quotes the worst | the per-page weak point |
| Status | `{ id, feature, state: built \| partly \| none, demo?, page }` in `status.ts`. `status('grass')` in a page renders one line; the Status page is the whole table | every "Today" part |
| Word | `{ term, meaning }`, unchanged | |

An open question and a change are the same kind (a decision) in two states, so they share one. The build keeps
checking every link, id and picture, and that every risk settles on a decision that exists.

## The model's words (from the introduction)

- Ideas: form, relationship, attention. Language: value, function, object. Machine: node, edge, question, input.
- One rule underneath: an answer stays settled until something it depends on changes.
- Derived, not basic: appearance, kind, place, field, change over time, transition, saved scene, edit.
- Retired: phenomenon (use form); step in the runtime (use node, as the kernel's code already does in `expr.rs`);
  the approach's seven ideas, the system's six and the five parts (each maps onto a row of the model).
- Still open: the basic operations; kind versus the menu's "Form".
- Criteria, in order: simplicity, normalcy, elegance, expressiveness (the fewest ideas with the most power), beauty,
  performance. Never traded: the fixed Eye, continuity, the artist over physics, accessibility, privacy, honest errors.

## Language check

- Words: decision, risk and status are new as build kinds; each names what the document already calls a change, a
  weak point and "Today". Node replaces step; phenomenon goes.
- Kinds: five (Page, Decision, Risk, Status, Word), down from Page + Part ×3 + Change + Weak + Short + Word.
- Kernel: no new kernel; the build's existing registry of changes becomes the decision list.
- Second paths: status today is written by hand on each page and again in the overview; it becomes one table. Open
  questions and changes become one kind.
- Holes: a decision can't yet say which status row it would change; add it only if the Decisions page needs it.

## Order of work

Each phase builds, passes `npm run quick`, and goes live (site and artifact). Prototype mode.

1. **Review.** orin reviews the model and the build's kinds above, before any of it is built.
2. **Machinery** (builder, mechanical). The new kinds; move every `change()` into `decisions.ts`, every weak point into
   `risks.ts`, every "Today" table into `status.ts`; generate the Status, Decisions and Risks pages. Page text otherwise
   unchanged.
3. **Front door.** The introduction becomes the home page; the demo strip becomes the Tour; overview goes.
4. **Model.** Write the three Model pages from forms, becoming, language and the semantic half of evaluation, in the
   model's words; update `WORDS`.
5. **Internals.** Merge eight pages into three, with the runtime walkthrough and live kernel as the worked example of
   How it runs. The largest deduplication.
6. **Guide and Library.** Tighten each page, library pages in their form, every page following the introduction's scene
   where it fits.
7. **Read it whole.** Word counts before and after; one fresh reader (critic or orin) on cohesion; fix forward.

Phases 4 to 6 are writing, done on the main thread; 2 is a builder's.
