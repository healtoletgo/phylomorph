# The design site's code: a technical review (2026-12-22)

Scope: `design/*.ts` (renamed from .mjs in b187d2b5), `page.js`, `live.js`. Asked by Shawn: can it be
simpler, more normal, more elegant, more robust, faster; are errors handled and explained; why did Qwen
find it so hard to edit (`meta/agents/qwen.md`), and how can agents regenerate the site more easily.

**Conclusion.** The output is good and the build checks a lot (links, ids, pictures, every change in a
step). What makes it hard is that the content is written as code, its parts are decided in several files
by position, and the build edits its own HTML with regular expressions. Each of those turns a small
content edit into a puzzle, and when it goes wrong, the message doesn't say what to change. All of it can
be fixed inside TypeScript, and strict types then give the error messages for free (Qwen's `table()` row
shape would have been a type error on its own line).

## Findings, worst first

1. **One page is decided in four places, by position.** A page needs an entry in `T` (build.ts, a nested
   array `[group,[[id,title,summary,body]]]`), a summary tuple in `M` (meta.ts, six positions: idea,
   example, today, heading for changes, heading for today, key change ids as a space-separated string),
   a weak point tuple in `W` (`[grade,text,link,label]`), and its changes listed by id in `steps`
   (build.ts, space-separated strings). Nothing in any one place says what goes where.
   *Unified:* a page is one typed object, `{id, group, title, summary, short:{idea,example,today},
   weak?:{grade,text,settle:{id,label}}, parts}`; a change carries its own `step`. One ordered list of
   pages. Everything else (the changes page, the weak-points page, the menu) is derived.
2. **The build rewrites its own HTML with regexes.** It finds "part k" by counting `</section>`, fills
   `'x'` placeholder headings, inserts step tags, back-links and status tags, all by pattern on strings.
   A slight change of markup silently stops a rule from matching. *Unified:* parts are data
   (`{kind:'to'|'mid'|'from', id, title, body}`); later material is appended to the data before
   rendering; back-links and step tags are rendered by the change's own template. The one honest text
   pass (glossary terms) stays, isolated in one function.
3. **Prose is built by `+` chains of strings and template literals.** Mixing `'...'`, backticks and
   `+` across 1,000-character lines is where Qwen's syntax broke (an extra `)`, `${}` inside quotes).
   *Unified:* one template literal per part body, formatted by biome as ordinary multi-line code;
   diagrams become named functions above the page, not inline expressions.
4. **Errors say what failed, not what to write.** `Error('no part 1 in '+id)`, `Error('no such change:
   '+id)`, `Error(JSON.stringify({dup,bad,gone}))`, and the first one stops the build. *Unified:* the build
   collects every problem, then prints each as `file: what is wrong. Write instead: …` (naming the page,
   the id, and an example of the right shape), and exits 1. Types catch shape errors before it runs.
5. **Swallowed errors.** The mode script stores a `localStorage` failure in `dataset.modeError` and never
   shows it; `show()` turns a malformed hash into `null` with `catch{}`. Both should be told (a note).
   `page.js` watches `data-theme`, which nothing sets.
6. **Not normal code.** One-letter names for module-level tables (`T`, `M`, `W`, `B`, `K`, `L`), lines over
   1,000 characters, biome not run on `design/`. For a person or an agent, an edit needs a unique
   `old_string`, and a 1,000-character line makes every edit a whole-line rewrite.
7. **Copies of one table.** The mode reader script is copied in home.ts and build.ts; `logo()` and the
   fonts link are repeated; the CSS variables are defined separately in `style.css` and `home.css`.
8. **Speed is fine.** The build takes about 1 s and the page is one 650 KB file. Nothing to fix.

## The shape proposed

- `design/pages.ts`: the ordered list of pages (imports each page module). One place.
- `design/page.ts` (types): `Page`, `Part`, `Change`, `Weak`, and the helpers with typed parameters
  (`table(head: string[], rows: string[][])`, `figure(svg, caption)`, `change({...})`).
- One page module per page (or per group), each exporting a `Page` object.
- `design/build.ts`: validate (collect all problems, actionable messages), derive (changes page, weak
  points, menu, back-links), render (through the shared site shell, `design/shore.ts`).
- `design/README.md`: how to add a page, a change, a weak point, a word; the one command that builds
  and checks (`npm run design`), and what its errors look like.
- Considered and rejected: page prose in Markdown files. Easier to type into, but it would add a second
  file kind and a directive mini-language for figures and changes, and lose the typecheck. Shawn asked
  for TypeScript.

## Order

1. Strict types on the content files, output byte-identical (running).
2. The redesign's site shell (`shore.ts`), so the build and home page render through one place.
3. This restructure, output equivalent, in a worktree, reviewed by orin for the model's words.

## After the restructure (merged 2026-12-22): orin's follow-ups

Orin: MERGE WITH FOLLOW-UPS (findings 1 and 4 done; 2 partly; 3 not). To do, in order:
1. Silent no-ops in build.ts: the `<!--WEAK3-->` and `<!--back:id-->` replacements, `if (weakPage)` /
   `if (changesPage)`, and live.js's `'KERNEL/'` replacement must record a problem when nothing matched.
2. Kernel: `Part.body: string | ((doc) => string)`. Then the changes page, the weak-points page and the
   overview's three weak points are ordinary parts; `generated`, `<!--WEAK3-->` and `PLAIN` go.
3. `{kind:'mid', changes: Change[]}` instead of `change()` filling a module-level list and the build
   finding changes by searching the HTML.
4. `title` required on every part; drop `Short.change` and `Short.now`. One word for the present:
   `today` (part kind `from` → `today`).
5. `weak: Weak | null` required (drop `NO_WEAK_POINT`); `GRAVE: Record<Grade, string>`; lib.ts names
   (`B`, `K`, `L`, `txt`, `arr`, `mid` → `centered`), `key` → `featured`; drop `rows()`.
6. Page bodies: one template literal per part (127 `+` chains remain in design/pages).
(Orin's note that `modeError` is never shown is out of date: shore-client.ts shows it in the note.)
