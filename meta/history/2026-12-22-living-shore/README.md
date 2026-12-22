# Handoff, 2026-12-22: the Living Shore (the site's redesign)

**State.** Live on phylomorph.healtoletgo.com (home and /design/) and in the public artifact
"Phylomorph design" (91090208-371e-4583-a149-f3dd0e89ef0e; republish after each change:
`node design/build.ts <folder>`, then publish its index.html and live.js). Main is clean, `npm run quick`
passes, design/test.js passed 11/11 early in the day (about 100 s, by its own waits; not rerun since).

**What exists.** Shawn's spec "The Living Shore" (its decisions, and every later round, in
meta/design/shore.md). `design/shore.ts` describes the world once (palette at dawn and dusk, ocean
colour by depth, mountains, the headland, tree, water, reflections, the bank) and renders both pages
through `shell()`; `shore-client.ts` is its browser half (hour toggle, Top, the phone's drawer, the
glass pane's width animation, the over-drag colour); `shore.css` its layout. The design document is one
file per page (`design/pages/<id>.ts`); `design/page.js` shows a page by its hash and sets the menu's
state; `design/README.md` says how to edit it.

**Shawn decided (all live).**
- Hours: Dawn and Dusk. The Sun sets and the Moon rises over 1.8 s (`HOUR_S` in shore.ts); every colour,
  the glass pane's included, fades in that time; the Sun's glow stays until it is down (`--sun-glow`).
- Sun and Moon stand a set number of banner heights out to sea from the shore (`SUN`, `MOON`), so they
  sit right against the land at any width. On the phone the tree is mirrored to face them.
- Seasons: a corner button steps spring, summer, fall, winter (`SEASON_COLOURS`, `data-season`,
  always written); eight schemes with the hours. Winter: snow on land and page, bare tree, lower snow
  on the mountains. Open: Orin's proposal to rename data-mode light/dark to data-hour dawn/dusk (ask Shawn).
- Phone (under 760px): no sea at all, the land edge to edge, the Sun over the land; contents in a
  sea-glass drawer that starts hidden, opened by a sea-glass button.
- The contents pane is frosted sea glass (this reverses the spec's "no panel"): one ink per hour, little
  padding, as wide as its words, its width animated and centred, water on every side of it.
- The menu: every state is a page. Overview is the top of the tree (its pages and sections, then each
  part's name); any other part's page shows that part under "‹ Contents", a link to the overview.
  Three levels told apart by size, weight and an indented rule.
- Grass: less saturated, a little yellow, lighter. Over-dragging the top shows sky.
- The shore: a small headland (`HEADLAND` 39 of the banner's 300 units) whose turf ends in a sharp lip
  just past a warm earth face, undercut a little; the face stands on the horizon. The beach comes out
  from under it as about 8px of sand right to the water's edge (no grass on the water side) and widens
  toward us over 360px (it tapers to almost nothing at the cliff's foot); the wet sand and foam appear only from halfway down that (`bank()`).
- Rejected today: water wrapping round the foot of the cliff (Shawn: not what he meant); a cliff
  twice the size with a rounded bullnose; a bluff; a lump of earth. His sketch is at
  /tmp/996A7DD5-F7C6-487B-B556-68590AC91933.jpeg (temporary): a rounded headland, an ochre face,
  a bright beach widening downward. Bar: "at least as good as mine", not a copy.

**Next, in order.**
1. Shawn's verdict on the headland, the tapered beach, the hour fade and the new menu. Not yet seen
   by me: the new menu in the phone's drawer.
2. Orin's follow-ups on the restructure, at the end of meta/reviews/2026-12-22-design-site-code.md
   (silent no-ops first: they break the error rule).
3. The pre-push hook warns that the last full check (`npm run check`, the smoke) failed; not looked at.
4. Self-host the fonts once Shawn accepts the look; water animation is undecided (none now).

**How to look.** `npm run shot -- design/index.html --out /abs.png --size 1300x700 --dpr 2 --wait 2600
--js "document.documentElement.dataset.mode='light'"`: headless starts at dusk and the hour change takes
1.8 to 2.2 s, so wait 2600 for the settled state. `--js` is the body of an async function, so to catch a
moment of the change, `await` inside it (shot then waits another 500 ms before the picture). Judge with
a half-scale crop at both hours and on the phone (`--phone`). The shore at 1300px is at x≈351, the
banner 250px tall.

**Lessons.**
- A merge whose branch reformatted files can silently take the branch's older copy of files main
  changed since. After merging a reformatting branch, diff the merged result against main.
- Read Shawn's words about the shore literally and change only what he names; when a sentence
  could mean two shapes, ask with a one-line sketch before drawing (three rounds were spent here).
- Python slice edits on shore.ts deleted neighbouring code twice; tsc caught both. Prefer Edit with
  exact text.
