# The design document's source

The document at `/design/` (and the Claude artifact) is built from TypeScript. One command builds it and checks
it:

    npm run design -- <folder>          # node design/build.ts <folder>; add --site for the site's copy

`npm run build` runs the same build into `docs/phylomorph/design/`. `npm run typecheck:design` checks the types
alone. Both are fast (about a second).

## Where things are

| File | What it holds |
|---|---|
| `pages/<id>.ts` | one page: a typed `Page` object. The file is named by the page's id |
| `pages.ts` | the groups and the order of the pages (the menu and the "Next" links) |
| `page.ts` | the types (`Page`, `Decision`, `Risk`, `Status`), the five `STEPS`, and how problems are recorded |
| `decisions.ts` | every decision: the changes, the open questions and their risks (`DECISIONS`) |
| `decide.ts` | `decision('id')`, which shows a change on a page, and `questionsTable()` |
| `lib.ts` | the helpers a page body calls: `lead`, `decisions`, `table`, `svg`, `box`, `arr`, `fig`, `h3`, `link`, `fold`, `code` ... |
| `meta.ts` | the defined words (`WORDS`), each with the pattern for how it appears in text |
| `counts.ts` | the lines and tests of Arising, counted from its sources at each build; a page or status note writes `${LINES}`, `${TESTS}` and so on in a template string |
| `refs.ts` | reference pictures, each placed at the end of the section whose heading id is its key |
| `principles.ts` | reads the five principles out of `meta/principles.md`, which is the one place they are written |
| `build.ts` | validate, derive (changes page, weak points page, back-links, defined words), render |
| `shore.ts` | the site's shell, shared with the home page; not content |

## Add a page

1. Write `design/pages/<id>.ts`:

```ts
import { decision } from '../decide.ts';
import { decisions, lead } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'example',
  title: 'An example',
  summary: 'One line, shown under the title and in the menu.',
  body: [
    lead('The idea, in one sentence.', 'An example of it.'),
    '<p>Where the design is going: vision, in HTML. Use h3 for sections; the menu lists them.</p>',
    decisions('ex-mid', decision('ex-one')), // an h3 "Decisions" holding one line for each change
  ].join(''),
};

// optional: what the Status page says under this page's rows (pictures and prose about where it stands today)
export const note: string = '<p>HTML here.</p>';
```

A page is vision and decisions only. Where it stands is data: one row for each feature in `design/status.ts`, and
the build ends the page with one line ("Today: 3 built, 1 partly, 1 not yet. Status") linking to that page's place on
the Status page. A page's `note` is exported beside it, collected by `design/pages.ts` into `NOTES`, and shown on the
Status page under the page's rows.

2. Import it in `design/pages.ts` (with its `note`, if any) and put it in a group.

## Add a change

Write it in `design/decisions.ts`, in `DECISIONS`:

```ts
{
  id: 'ex-one', page: 'example', title: 'Do the thing', today: 'How it is now.', to: 'How it becomes.',
  why: 'Why.', alternatives: [{ option: 'Leave it', why: 'Nothing improves.' }],
  step: 2,        // 1 Protect, 2 Clear, 3 Connect, 4 Extract, 5 Grow
  key: true,      // optional: one of the changes that matter most, shown in full
}
```

Then show it in the page's `decisions(...)` section (the page named by `page`) with `decision('ex-one')`
(imported from `../decide.ts`), which shows one line (title, key, decided, a link); the full card is written on the Every change page, grouped by page, at `#<id>`. A decision with `to` is a change and must be shown once; one without `to` is still
open. An open question is a decision of page `questions` with `why: 'Recommendation: <rec>. <because>'`; the Open
questions page makes its table from them. The Every change page lists the changes, and the build adds "Mentioned in
..." wherever another page links to a change's id.

## Add a weak point, or a word

- A weak point is a `risk` on the decision that would settle it: `risks: [{ grade, text, label }]`, where `label` says
  what would settle it. Put `page: '<page>'` in the
  risk when the page that carries it is not the decision's own, and `at: '<section id>'` when a section, and not the
  decision, settles it (then add an open decision `<page>-settle` to hold it). `grade` is 1 (could sink the idea), 2
  (could hurt people or the project) or 3 (needs work, the way is known). The Weak points page is made from the risks.
- A word is a `{ term, meaning }` in `WORDS` (meta.ts); add `pattern` (a regular expression) if running text should
  open it on first use.

## What a mistake looks like

Types catch the shape of a page (a missing field, a wrong step) on its own line. The build catches the rest, all in
one run, as `file: what is wrong. Write instead: an example`, and exits 1 without writing anything:

```
design/pages/forms.ts:43: table row 1 is "A particular flower, here: a form, given a place", a string, and a row must be a list of cells. Write instead: ['Word', 'What it comes down to'] as one list per row
design/pages/land.ts: page "land" has no body. Write instead: body: [lead('the idea', 'an example'), '<p>what it says</p>'].join('')
design/pages/water.ts: a link goes to "#wa-rivr", and nothing has that id. Write instead: a link to an id that exists, such as wa-river, wa-mid, tr-live

3 problems in the design document's content; nothing was written.
```

Unexpected failures (a missing file, a bug) are thrown with their stack.
