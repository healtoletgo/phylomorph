# The Living Shore: the site's look (2026-12-22)

Shawn's spec (pasted 2026-12-22, "The Living Shore", prototype v8) is the canon for the look of
phylomorph.healtoletgo.com: the home page (`design/home.ts`) and the design document
(`design/build.ts`, `page.js`). This note records only how it lands in this code, and the decisions the
spec left open.

## Shape
- One module, `design/shore.ts`, describes the place once: the palette (material x dawn/dusk), the
  ocean's colour by distance below the horizon, the seeded stars, sun, moon, mountains, tree, ripples
  and shoreline. It returns the banner, the ocean layer and the CSS; home and document both call it.
- Dawn and dusk are the existing light and dark colour schemes (`data-mode=light|dark`, the same
  stored key `phylomorph-mode`, OS preference when unset). Every material is `light-dark(dawn, dusk)`;
  what only one hour shows (sun, stars, moon) is a colour that is transparent in the other. One
  mechanism, no second theme switch.
- One document scroll. The banner (sky, mountains, tree, logo once) scrolls away; below it a grid of
  ocean (27%) and land. The ocean column holds the navigation, sticky at the top, transparent, on the
  water; contrast is solved per link from the ocean's known colour (dark or light ink, small halo).
- Document: the purple header (tabs, sub-tabs, find, mode) goes. Its contents move to the ocean:
  find, then each tab as a label with its pages, the current page opened to its h2s, then Dawn/Dusk
  and Horizon. Pages still show one at a time by hash; they now scroll the window, not themselves.
  h2 sticks within its part, h3 beneath it.
- Home: the hero photo goes (the banner replaces it); title, intro, demos strip, design door and old
  notes sit on the meadow; ocean nav = Demos, Design, Dawn/Dusk, Horizon.
- Narrow screens (< 760 px): the land takes the width, the ocean is a thin strip whose shore curves out
  to the banner's sea below the horizon; "Contents" opens the same ocean as a drawer.
- Water is still for now (no animation, so no pause control); fonts stay on Google Fonts until the look
  is accepted, then self-host.

## Language check
- Words: **Dawn** and **Dusk** replace the button's "Light"/"Dark" (the spec's words; one meaning
  each: the light and dark scheme). The stored values stay `light`/`dark`, the scheme names, invisible
  to people. **Horizon**: a new button, scroll to the top of the page. **Contents**: opens the
  navigation on narrow screens (ordinary word; replaces "On this page" summary there). No other new
  UI words; material names (grass, earth, soil, water) are CSS-internal.
- Kinds: page, section, link, scheme. No new kind.
- Kernel: the colour scheme already exists; dawn/dusk reduce to it. Horizon reduces to scrolling to 0.
- Second paths: the ocean colour is decided once (shore.ts table) and read by both the CSS gradient
  and the nav-contrast script. Removed: the header's tabs and the separate in-page "On this page"
  list on wide screens become one ocean nav.
- Holes: none opened. Closed: mode toggle and navigation now live in one place on both pages.

## After orin's review (2026-12-22)
- Dawn/Dusk kept, with the reason orin asked for: "Light" is already a page of the document ("Light and
  sky"), and the hours are the design's own words for the two illuminations. They are two buttons with
  `aria-pressed`, so each names itself and the selected one is shown; no button names a target.
- Horizon renamed Top (Shawn, 2026-12-22). The hour moved to the banner's top right as one sun/moon toggle beside a GitHub icon; both scroll away with the banner (Shawn).
- One mode reader (shore.ts `MODE_FIRST`); its storage failure is shown in the page's note; `data-theme`
  is gone. The nav is called "Contents" on every width (its aria-label and the narrow-screen button).
- Found while building: the world's `.coast` collided with the reference strip's `.coast`; the world's
  grid is now `.shore`. A page-wide error handler shows any script failure in the note.
- Search (Shawn, 2026-12-22): the field is "Search" (was "Find a section"), and results read as in
  mkdocs: page › section, the heading, and a snippet with the words marked, over every page.
- The navigation re-roots (Shawn): an open page shows only its part (its label, its pages, the open
  page's sections); "‹ Contents" at the top shows every part again, without leaving the page. No new
  word: the navigation is already called Contents. Not reviewed by orin before building (a small
  view change with no new word); the restructure's merge review covers it.
  Changed (Shawn, 2026-12-22): every state of the menu is a page. The first part, Overview, is the
  top of the tree: on its pages the menu shows its pages and sections, then every other part's name;
  "‹ Contents" is a link to the overview, not a button that changed the menu and left the page. This
  removes a form (a menu state with no page), so no orin review.
- The hours change by motion (Shawn): the Sun sets below the horizon, reddening, and the Moon rises; at
  dawn the reverse. Search is an icon in the banner's corner that opens into a field; "/" anywhere goes up
  to it; on the home page it opens the design with ?q=.
- Paper cut (Shawn, 2026-12-22): the banner is lower (clamp(170px,21vw,250px)); the tallest range is gone
  (the second tier and a pale distant ridge remain); each land layer and the tree cast a soft paper shadow
  on what is behind (feDropShadow, light from the sea side); the tree is three stacked foliage layers and a
  rounded trunk; the dusk rim lines (which read as outlines) are gone.
- Round of 2026-12-22 (Shawn): a phone has no sea; the land runs edge to edge with the Sun and Moon over
  it, and the contents open from the round button. The bank on wider screens has bands of uneven width
  (each edge its own phase) and the meadow lies on the sand as a sheet of paper. The contents show three
  levels: the part as a serif heading, its pages, and the open page's sections on a thin stem; the ink's
  halo is a soft wide glow instead of a tight fringe. An over-drag at the top shows the sky (html is
  zenith; past the page's middle it is grass).
- Sea glass (Shawn, 2026-12-22, reversing "no panel"): the per-line ink that switched dark and light as the
  page scrolled read as weird; the contents now lie on a rounded pane of frosted glass over the water (blur,
  tinted white at dawn and night-blue at dusk), with one ink per hour. The JS that sampled the ocean under
  each line is gone. The dawn grass is lighter, yellower and less saturated (#C0D488), the dusk grass a
  touch greyer.
- Sun and Moon against the land (Shawn, 2026-12-22): they were placed as a share of the sea's width, so
  they wandered as the window changed and on a phone stood on the tree's dark side. Now they stand a set
  number of banner heights out to sea from the shore (Sun 0.5, Moon 0.85 and 0.36 down), the same as the
  land's scale, and their paths on the water are strips centred under them. On a phone (no sea) they stand
  inland of the tree, and the tree turns to face them.
- A headland at the shore (Shawn, 2026-12-22, from his sketch): the land ran flat to sea level and met the
  top-down beach abruptly. Now a grassy headland (HEADLAND, 78 of the banner's 300) rises at the shore to a
  rounded nose over the sea, and under it an undercut earth face (the callouts' earth, lit from the sea,
  with a darker band and its shaded side) goes down to the waterline; the near meadow rises in front of the
  face's right side. The beach down the side is wider and brighter (about 42px; it reaches 24px under the
  land's padding): it comes out from under the face and over its first 360px (APPROACH) widens out toward
  the sea; the wet sand and foam appear only lower down. On a phone the face's place is plain hill. (Two earlier tries, a lump of earth laid on the land and a
  low bluff with a sliver of sand, read as stuck on and as too slight.)
- Four seasons (Shawn, 2026-12-22): spring, summer (the old look), fall, winter, by a corner button
  beside the hour's that steps through them in order; with the two hours, eight colour schemes.
  `SEASON_COLOURS` in shore.ts holds only what each season changes from summer. Fall: a gold meadow, an
  orange tree, warmer light. Spring: fresher greens and blossom on the tree's lit side. Winter: snow
  on the land and the page, a bare tree (its boughs are always drawn, inside the crown), the snow
  further down the mountains, a paler sky. Orin approved it with fixes, all taken: the season is
  always written (`data-season`, summer by default); the hour and season buttons share one form (the
  aria-label names the state shown, one icon per state; aria-pressed is gone); the leaves and the
  lower snow change at once, with no fade (no alpha soaks). Orin's fourth point, renaming data-mode
  light/dark to data-hour dawn/dusk to match the words the page shows, is put to Shawn as its own change.
