# Handoff, 2026-12-22 (evening): the Living Shore, refinement by subtraction

**Start here.** Shawn asked for four changes, all decided, to be done in this session in order. Their
source is an outside review, condensed with Shawn's decisions in
meta/reviews/2026-12-22-independent-site-review.md: read it first. The state of the site and
everything decided before is in the previous handoff, meta/history/2026-12-22-living-shore/README.md
(read its "Shawn decided", "How to look" and "Lessons"), and in meta/design/shore.md.

**State.** Live on phylomorph.healtoletgo.com (home and /design/) and in the public artifact
"Phylomorph design" (slug 91090208-371e-4583-a149-f3dd0e89ef0e, shared public; republish after each
change: `node design/build.ts <folder>`, then publish_files index.html and live.js, base_version
from get_artifact). Main clean, `npm run quick` passes. Eight colour schemes: four seasons
(`SEASON_COLOURS` in design/shore.ts, `data-season`) by two hours (PALETTE's [dawn, dusk],
`data-mode` light/dark).

**The direction** (the review's line, Shawn agreed): "subtraction, consistency and optical refinement
rather than invention". The landscape may change a great deal; the interface very little.

## The four jobs, in order (prototype mode; one commit each; republish each)

1. **Gold is attention.** One colour for "where your attention is": the current menu item (now only
   bold, design/style.css and shore.css `.sea-nav a[aria-current]`), the current section in the menu
   (`aria-current=location`), keyboard focus rings (now white or ink outlines), and the active state of
   the corner controls. Nothing else gold: not headings, links, rules or the wordmark. The app's gold is
   `--gold: #f5cf8d` (src/arising/viewer.css:4; thoughts.css uses #ffdaaa). At dawn it must read as a
   pigment on light glass and at dusk as a light, but in both it should **glow photographically**,
   like Shawn's selection reference (Shawn, 2026-12-22): meta/design/selection/
   phylomorph-selection-style-guide.png (look at it, half scale) and its spec,
   phylomorph-selection-affordances.yaml lines ~170-186. Its recipe, the "composite line": a
   champagne-white luminous core `#FFF4CC`, a pale gold body `#FFD478`, a restrained amber bloom
   `#FFB521`, and an adaptive dark hairline `#18130B` so it holds on bright and dark backgrounds
   ("white core and dark hairline provide complementary contrast"). On the site that suggests a
   glowing gold mark beside the current item, or text with a layered glow (text-shadow core, body and
   bloom), not a flat gold fill; the focus ring as a glowing line, not an outline. The current item's
   words must still read at least 4.5:1 on the glass at both hours (the hairline is what keeps the
   glow legible at dawn). The colours as palette entries, the same in every season.
2. **The interface's colours do not change with the season.** Today `SEASON_COLOURS` also changes
   ink, ink2, link, rule, botanical, good and goodBg (fall browns the text). Remove those: in every
   season the text, links, rules, callouts and glass use the hour's colours only. What changes by
   season: the scene (sky, sea, haze, hills, tree, snow) and the page's surface (`grass`, `grassLit`,
   kept: Shawn wants a white page in winter). Then check reading contrast of ink on each season's surface
   at both hours (eight pairs; body text at least 7:1 is the aim, 4.5:1 the floor). If a season's
   surface fails with the hour's ink, adjust the surface, not the ink.
3. **Fewer treatments in the content.** Inventory every boxed or coloured kind in design/style.css
   (`.change`, `.weak`, `.weaks`, `.ft`, `.k`, `.tag`, `.next`, `.bar`, the earth callouts, summaries,
   details) and where each is used in design/pages/*.ts. Propose to Shawn, in one short list, which
   become type, space and a fine rule, and which keep colour (one or two at most). This changes kinds
   in the document's language: write the language check and have orin review the proposal before
   building (the language-design skill). Then build it.
4. **A rhythm pass.** One type scale (the review proposes: page title 34–40px, section heading 24–28,
   body 17–18, navigation 13–14, captions 12–13; line height 1.6–1.7), one vertical spacing rhythm for
   headings, paragraphs, figures, captions, tables and breaks, and a measure of 65–75 characters at
   desktop (measure it in a shot; the column may be too wide). Keep Alegreya and Alegreya Sans (decided:
   the typeface change was not taken). One corner radius and one hairline width across glass, boxes,
   pictures and controls.

After all four, the eight-state composite at 1300px plus the phone at dawn and dusk, judged at half
scale; Shawn's verdict.

## Still open from before (after the four jobs)

- Orin's proposal to rename `data-mode` light/dark to `data-hour` dawn/dusk (with `phylomorph-hour`),
  so one axis has one set of words; it resets a stored hour once. Ask Shawn as its own change.
- Not yet seen: the new menu in the phone's drawer; the seasons on the phone.
- Orin's restructure follow-ups, meta/reviews/2026-12-22-design-site-code.md (silent no-ops first).
- The pre-push warning that the last full check failed; not looked at.
- Self-hosted fonts once Shawn accepts the look.
- At the end of the session, ask Shawn for /usage and log the designer's row in meta/tokens.md.

## How to look

`npm run shot -- design/index.html --out /abs.png --size 1300x700 --dpr 2 --wait 2600 --js
"document.documentElement.dataset.mode='light';document.documentElement.dataset.season='fall'"`.
Headless starts at dusk; the hour change takes about 2 s, so wait 2600. `--js` is the body of an async
function (await inside it to catch a moment of a change). Compose the eight states into one grid with
PIL in the scratchpad and look at it at half scale; open full-scale crops only to judge a detail.

## Lessons from today

- Read Shawn's words literally and change only what he names; when a sentence could mean two shapes,
  ask with a one-line sketch first.
- Python slice edits on shore.ts deleted neighbouring code; prefer Edit with exact text.
- Run the quick check to a log and echo its exit code; biome's format errors are fixed with
  `npx biome format --write <file>`.

## Done this session (2026-12-22, later)

All four jobs live, one commit each, artifact republished each time:
1. Gold is attention: PALETTE goldCore/gold/goldBloom/goldLine; `--attend-line` (the current page's and
   section's mark; a section's lights the stem) and `--attend-ring` (every focus, the open search and drawer,
   a pressed calculator button, a diagram's lit step), shore.css top. Focus judged by forcing the style
   (headless gives no keyboard focus): Shawn should Tab through it once.
2. Seasons change only the scene and grass/grassLit; checkContrast runs every reading pair in every season
   (body ink 8.5:1 fall dawn to 13.8:1 winter dawn).
3. Content treatments: colour only for warn (weakness) and good (built); the rest type, space and fine
   rules. Proposal, language check and orin's review: meta/reviews/2026-12-22-content-treatments.md.
   Left: `--violet` still fills illustration shapes in a few diagrams (pictures, not status).
4. Rhythm: measure 29em (70 characters, was 88), the scale in shore.css's comment, spacing in body em
   (style.css's top comment), `--radius` 10px and `--fine` everywhere (phone screenshots keep 18px: they
   depict phones).

Note: `npm run quick` does not rebuild docs/; run `npm run build` before a shot.
Shawn's verdict on the eight-state composite and the phone is still to come.
