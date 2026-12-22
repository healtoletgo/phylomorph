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
| `page.ts` | the types (`Page`, `Part`, `Change`, `Weak`, `Short`), the five `STEPS`, and how problems are recorded |
| `lib.ts` | the helpers a page body calls: `change`, `table`, `svg`, `box`, `arr`, `fig`, `h3`, `link`, `fold`, `code` ... |
| `meta.ts` | the defined words (`WORDS`) and how each appears in text (`FORMS`) |
| `refs.ts` | reference pictures, each placed at the end of the section whose heading id is its key |
| `build.ts` | validate, derive (changes page, weak points page, back-links, defined words), render |
| `shore.ts` | the site's shell, shared with the home page; not content |

## Add a page

1. Write `design/pages/<id>.ts`:

```ts
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'example',
  title: 'An example',
  summary: 'One line, shown when the page has no short box.',
  short: { idea: '...', example: '...', today: '...', change: 'what has to change', now: 'where it stands' },
  weak: { grade: 2, text: 'What could be wrong.', settle: { id: 'some-change-id', label: 'what would settle it' } },
  parts: [
    { kind: 'to', id: 'ex-to', title: 'Where this is going', body: `<p>HTML here.</p>` },
    { kind: 'mid', id: 'ex-mid', body: `...` }, // no title: "To change: " + short.change
    { kind: 'from', id: 'ex-now', body: `...` }, // no title: "Today: " + short.now
  ],
};
```

2. Import it in `design/pages.ts` and put it in a group.

## Add a change

Inside a part's body (usually the `mid` part), call `change({...})`:

```ts
change({
  id: 'ex-one', title: 'Do the thing', today: 'How it is now.', to: 'How it becomes.',
  why: 'Why.', alternatives: [{ option: 'Leave it', why: 'Nothing improves.' }],
  step: 2,        // 1 Protect, 2 Clear, 3 Connect, 4 Extract, 5 Grow
  key: true,      // optional: one of the changes that matter most, shown in full
})
```

The Every change page lists it, and the build adds "Mentioned in ..." wherever another page links to its id.

## Add a weak point, or a word

- A weak point is the `weak` field of the page. Every page needs one except `overview`, `tour` and `questions`.
  `grade` is 1 (could sink the idea), 2 (could hurt people or the project) or 3 (needs work, the way is known).
- A word is a `{ term, meaning }` in `WORDS` (meta.ts); add `{ term, pattern }` to `FORMS` if running text should
  open it on first use.

## What a mistake looks like

Types catch the shape of a page (a missing field, a wrong step) on its own line. The build catches the rest, all in
one run, as `file: what is wrong. Write instead: an example`, and exits 1 without writing anything:

```
design/pages/forms.ts:43: table row 1 is "A particular flower, here: a form, given a place", a string, and a row must be a list of cells. Write instead: ['Word', 'What it comes down to'] as one list per row
design/pages/land.ts: page "land" has no weak point. Write instead: weak: { grade: 2, text: 'what could be wrong', settle: { id: 'a-change-or-section-id', label: 'what would settle it' } }, in the Page object
design/pages/water.ts: a link goes to "#wa-rivr", and nothing has that id. Write instead: a link to an id that exists, such as wa-river, wa-mid, tr-live

3 problems in the design document's content; nothing was written.
```

Unexpected failures (a missing file, a bug) are thrown with their stack.
