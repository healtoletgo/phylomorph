# Phylomorph handoff to Claude

December 5, 2026. Source is on `main` at `b2d7a45` in `healtoletgo/bell-and-silence`. The current public release is
`df94fa2f` in `healtoletgo/healtoletgo.github.io`. The five HTML files and the baked body matched the public bytes.

- [Scene](https://healtoletgo.com/phylomorph/scene.html) · [Beads leaving the heart](https://healtoletgo.com/phylomorph/scene.html?dusk&t=6700) · [Beads returning](https://healtoletgo.com/phylomorph/scene.html?dusk&t=117000)
- [Design](https://healtoletgo.com/phylomorph/) · [Technical review and rewrite proposal](https://phylomorph.healtoletgo.com/matter.html#release)
- [Ink and Light](https://healtoletgo.com/phylomorph/ink.html) · [Plant](https://healtoletgo.com/phylomorph/plant.html) · [Body](https://healtoletgo.com/phylomorph/body.html)

## What Shawn asked for

Move the ensō from the head to the heart in both directions. Review the shared library as if starting again, make the fixes
that bring the current implementation closer to release, and recreate the Ink, Plant and Body examples as live subpages of
the design. Shawn asked to see progress as it happened. The heart change, then the revised renderer and review, then all
three studies went live in separate verified iterations.

## What is running

- **The scene.** The seated figure faces a low sun. Each out-breath sends an arc of beads from the upper-left chest toward
  the ensō. The completed circle warms, then gathers into the same spot. `heartOf` places the landmark in the upper
  spine's frame, so it follows the person during pose changes. The chest light uses that landmark too. The page loops Dusk,
  Night, Onto plants, The person returns, Day and Reaching up.
- **Divide and Onto.** The core's `divide` still accepts a single drop and explicit destinations. Its whole-form variant
  samples beads by mass, preserves total mass during the transition and caps the number of beads. The scene resolves the
  target from the current frame's undivided geometry. A single-kind source is disabled in the Onto menu. Old addresses
  still work and the reader bounds numeric values and ignores unknown choices.
- **Scene and renderer.** A parent is resolved by its scene handle, even when two things use the same spec. Zoom uses
  unprojected size and `where` agrees with the last drawn frame. A scene's `destroy()` clears its observers, event
  listeners, attached controls and renderer wakeups. The renderer checks framebuffer completeness and can fall back to
  Canvas. Canvas lighting is simpler.
- **Studies.** Ink has 71 canvases covering media, palettes, verbs, app states, two-device choreography, parts, strands,
  zoom, space, motion and contrast. Plant has 11 covering the landscape, backlighting, six growth studies, wind, response
  traces and the flower interface. Body has seven covering poses and baked routes, independently styled layers, hands,
  face, body at a distance, a wrist place, a body path and attention. These are interactive design examples. The Body page
  uses the baked presets and routes from Human Form. The full Human Form explorer still owns pose solving, body sliders
  and its anatomy overlays.

## Where to work

| Path | Responsibility |
| --- | --- |
| `src/ink/index.ts` | Public library exports |
| `src/ink/scene.ts` and `gl.ts` | Layout, attachments, projection, hit testing, presentation and shared renderer |
| `src/ink/divide.ts` and `verbs.ts` | Whole-form division and operations on ink |
| `src/phylomorph/scene.ts` | Composition, raw forms, same-frame Onto, the ensō and body playback |
| `src/phylomorph/main.ts` and `page.html` | Scene controls, addresses and chapters |
| `src/phylomorph/body.ts` | Baked poses and routes, skinning, projection and the shared chest landmark |
| `src/phylomorph/nature.ts` and `sky.ts` | Plant geometry, wind, hills and the sky |
| `src/phylomorph/studies/` | Editable examples, study text and CSS |
| `docs/phylomorph/index.html` | Editable overview and technical review |
| `docs/phylomorph/{scene,ink,plant,body}.html` | Generated pages. Edit the source under `src/phylomorph` |
| `docs/phylomorph/body.bin` | Tracked body bake, fetched beside the scene and Body page |
| `scripts/phylomorph.ts` and `scripts/phylomorph-body.ts` | Build the four pages, and bake Arising's body (scripts/phylomorph-body/body.bin; the pages' own is an earlier bake), respectively |
| `tests/ink.test.ts` and `scripts/ink-light.ts` | Ink semantics, division invariants, browser rendering, teardown and context recovery |

The older visual references are [Ink and Light](../ink/ink-and-light.html),
[Vegetation in Ink](../vegetation/study.html), and the [Human Form explorer](../human-form/explorer.html).
The [Human Form handoff](../../meta/history/2026-12-05-08-46-human-form-handoff.md) covers the standalone explorer.
The [archived Phylomorph spike](../../archive/2026-12-05-codex-phylomorph/meta/2026-12-05-11-26-phylomorph-spike-handoff.md)
explains the earlier projected-field experiment.

## Fast build, check and publish

Shawn works from the public page on a phone. Keep each iteration small enough to view quickly. Check the visible change,
publish as soon as that state is usable, and share its link. Use muted Chrome.

```sh
node scripts/phylomorph.ts
npm run build
npm run check
```

The first command rebuilds the four Phylomorph HTML files. The standard build also refreshes the three older pages that
embed the same ink core. Serve `docs/` over HTTP for preview so the scene and Body page can fetch `body.bin`. Use `?t=6700`
or `?t=117000` to hold the heart departure or return. The scene also accepts
`?night&t=5040&scope=person&onto=plants&drops=1` and `?chapter=3`. Capture desktop and phone-sized views. Check the full
exit status of `npm run check` before publishing.

```sh
node scripts/phylomorph-bench.ts 390x390x3 \
  'chapter=1' \
  'night&t=5040&drops=1&scope=person&onto=plants' \
  'night&t=6040&drops=1&scope=all'
```

Commit only named files and push the source repo. Use the site publisher for the pages Shawn opens. It puts the batch in
one GitHub Pages commit. Include `body.bin` in the publish arguments if it has changed.

```sh
node scripts/publish-site.ts \
  docs/phylomorph/index.html phylomorph/index.html \
  docs/phylomorph/scene.html phylomorph/scene.html \
  docs/phylomorph/ink.html phylomorph/ink.html \
  docs/phylomorph/plant.html phylomorph/plant.html \
  docs/phylomorph/body.html phylomorph/body.html
```

Use a fresh query string to fetch the public files after Pages deploys and compare the bytes with the local builds. Keep
local paths, usernames, email addresses, mocap and the untracked `docs/human-form/body.bin` out of commits and publication.
The archived explorer HTML under `archive/2026-12-05-codex-phylomorph/docs/phylomorph-lab/` was already untracked.

## Evidence and open work

- `npm run check` passed in 22.5 seconds, including both WebGL2 and Canvas, scene teardown, resize and context recovery.
  The temporary browser smoke check saw ink on all 89 canvases at phone width. It also exercised the scene addresses, Ink
  zoom and timeline scrub, a real click on a Plant petal, and the Body pose and layer controls. Screenshots of the heart
  departure and return were inspected.
- At the `390x390x3` bench setting, Dusk took about 5.0 ms CPU and 11.5 ms through the completed draw. Person onto plants
  took 4.0/9.3 ms and Divide everything took 2.7/8.7 ms. These are headless Chrome measurements. The priority is a physical
  iPhone check in Safari and WKWebView, especially the moving grass tips, the bead trail and interaction while scrolling.
- The rewrite proposal separates pure frame evaluation from canvas presentation and input. It would give the renderer
  explicit strokes and sampled surfaces, keep body surface addresses stable as visual sampling changes with size, and
  establish completed-frame timing and cross-browser checks early. The current revision keeps the existing field renderer
  and fixes the demonstrated problems within it.
- Earlier design ideas still open include choosing poses on the ink itself, letting the breath drive Divide, and deciding
  where the ensō sits after sunset. The archived designs keep the history behind those choices.
