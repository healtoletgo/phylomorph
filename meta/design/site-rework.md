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

Proposed, after orin's review (2026-12-22, accepted with changes):

| Kind | One job | Replaces |
|---|---|---|
| Group | A section of the site, with its pages in order | unchanged |
| Page | `{ id, title, summary, body }`: prose with one job. A generated page's body comes from a function | Page's short, weak and three parts; the `generated` flag |
| Decision | `{ id, question, choice?, why, alternatives, step, risks: { grade, text }[] }` in `decisions.ts`. Open means no choice yet. A page links to one by id; the Decisions page, the order of work and the risks list are generated from them | inline change cards, the open questions table, the per-page weak point |
| Status | `{ id, feature, state: built \| partial \| none, decision?, demo?, page }` in `status.ts`. `status('grass')` in a page renders one line; the Status page is the whole table. A decision is done when its status rows are built | every "Today" part |
| Word | `{ term, meaning, pattern? }` | Word and the second table, Form |

An open question and a change are the same kind (a decision) with and without a choice. A risk is part of the decision
that would settle it; a risk nothing settles yet is an open decision whose question is the risk. Weak points that today
settle on a section, not a change, become such open decisions. There is no state keyword: open, decided and done all
follow from the record itself.

## The model's words (from the introduction)

- The person meets: form, relationship, attention. The author writes: object, expression. The machine runs: node, edge,
  query. (One set of names for the three readers.)
- One rule underneath: an answer (a node's value) stays settled until something it depends on (a node it has an edge
  from) changes.
- Derived, not basic: appearance, input (a node that reads nothing), function (a named expression with parameters), kind,
  place, field, change over time, transition, saved scene, edit.
- Retired: phenomenon (use form); step in the runtime (use node, as the kernel's code already does in `expr.rs`);
  the approach's seven ideas, the system's six and the five parts (each maps onto a row of the model).
- Still open: the basic operations. (Kind versus the menu's "Form" was a false alarm, checked 2026-12-22: the menu's
  "Forms and parts" lists the forms in the scene, which is the model's sense; only the menu's name, "World of Forms",
  is odd, and the open question ux-names already proposes "Menu".)
- Criteria, in order: simplicity, normalcy, elegance, expressiveness (the fewest ideas with the most power), beauty,
  performance. Never traded: the fixed Eye, continuity, the artist over physics, accessibility, privacy, honest errors.

## Language check

- Words: decision and status are new as build kinds, naming what the document already calls a change and "Today".
  Query (the ordinary word, as in Salsa's queries) names what attention makes. Node replaces step; phenomenon goes, with
  its pattern in meta.ts.
- Kinds: five (Group, Page, Decision, Status, Word), down from Group + Page + Part ×3 + Change + Weak + Short + Word +
  Form.
- Kernel: no new kernel; the build's existing registry of changes becomes the decision list.
- Second paths: status, written on each page and again in the overview, becomes one table; open questions, changes and
  weak points become one kind; Word and Form become one.
- Holes: none known.

## Order of work

Each phase builds, passes `npm run quick`, and goes live (site and artifact). Prototype mode.

1. **Review.** Done 2026-12-22: orin accepted both with changes, all taken (above).
2. **Machinery** (builder, mechanical). The new kinds; move every `change()` into `decisions.ts`, every weak point into
   `risks.ts`, every "Today" table into `status.ts`; generate the Status, Decisions and Risks pages. Page text otherwise
   unchanged.
3. **Front door.** Done 2026-12-22: the introduction is the home page (Shawn: yes), with the demo strip and older notes
   below it; the four weeks moved to meta/backlog.md (Shawn: yes). Still to do: overview goes, once the Model pages
   exist; the demo strip becomes the Tour.
4. **Model.** Done 2026-12-22 (The model replaces Forms and appearances; Writing a scene and Becoming speak the
   model's words). Was: write the three Model pages from forms, becoming, language and the semantic half of evaluation, in the
   model's words; update `WORDS`.
5. **Internals.** Done 2026-12-22: The approach, The system, How one experience is calculated, How it runs, Drawing and
   Speed are one page, How it runs (id runs), with every non-duplicate section, all 18 decisions and one Today table.
   The function runtime stays its own page, as the worked example (its calculation steps are now nodes); Using it as a
   library and Errors and checks stay. Internals is four pages, not three. The Weak points page now lists every risk a
   page carries, not only its worst.
6. **Guide and Library.** Done 2026-12-22: Philosophy dissolved into the Guide, Becoming, Views and the plan; the
   Guide's pages reordered and in the essay's words; every Library page opens with the form card.
   **Front door** (finishing phase 3): the overview went; the document opens on the Tour, which points to the essay.
   **Machinery** (finishing phase 2): Status rows in design/status.ts with a generated Status page; decisions show as
   one line, the full cards on Every change; Page is `{ id, title, summary, body }` (no short, parts or weak box).
7. **Read it whole.** Done 2026-12-22: orin read the reading path fresh; its findings were fixed (one criteria list,
   retired words gone, stray overview sections, the runtime's words, the one-line decisions). Reading path 33,495
   words (with cards and Today sections) to 22,940.

Phases 4 to 6 are writing, done on the main thread; 2 is a builder's.
