# Design: one light, one field pass (2026-12-07)

Shawn asked what a rewrite from scratch would change. This page covers the two answers he chose: build them as steps,
with no rewrite. orin reviews it before it is built.

## Why

Nearly every visual bug in today's loop was one meaning with two paths, or one path that forgot a case:
- the sky fill was added on top of the flat ambient (d43081a, dfc3d70, cd20776);
- the ambient's tint was applied twice to land things (590308d);
- glossy drops skipped the sky fill (6a8af56);
- the ground and the drops read the cloud deck differently (c85b173);
- the sun's glow had no below-horizon gate, which its other glow had (1b5132d).

Each fix added a branch on what kind of thing is being lit. FS_INK holds about 375 lines of lighting, decided by flags:
- `meshed` / `mvis` (mesh or drops);
- `uMat.x` (glossy);
- `uAP.w` and `uRad.x` (lit by a sky or not);
- `uAC.w` (has an ambient colour).

Separately, every field binds its own framebuffer twice: once to sum its drops into the field buffer, then once to ink
them into the target. A glow field also mipmaps the whole field texture. On a tile-based GPU (every iPhone, every
Apple-silicon Mac), each switch stores and reloads the whole target. In the overview, skipping the small fields as a
group cuts the frame from 36 to 17 ms, while skipping any one of them saves nothing.

## 1. One light

There is one function for the light reaching a point:

    light(P, N, V, surface) = key(P) * vis(P) * reach(N, surface)  +  ambient(N) * open(P) * colour

- **key**: the sun or moon's colour and strength through the air, as today (`lightFromAir`, transmittance).
- **vis**: everything that hides the key from P, multiplied: ridge shadow, ink shadow (`ksh`), cloud deck (`cs`).
  One helper, called by every thing.
- **reach**: how the surface takes the key, read from its values, never from its kind:
  - facing: the cosine, wrapped by `translucency`. Wrapped light is light entering the body, so a translucent leaf or
    blade wraps and opaque ground turns sharply. This replaces the `meshed` switch between the two curves, and no
    new axis is needed (orin 1);
  - light through from behind (`SSS_BEHIND` x `translucency`);
  - gloss (`sheen`).
- **ambient**: the light from the whole sky above, by the normal: the dome's colour times the deck's give-back
  (c85b173).
  - A page with no sky (Ink, Plant, Body) passes a flat dome: its ambient colour and amount, the same in every
    direction. So `uAmb` and the sky fill become one term, and `skyW` and `uAC.w` go.
- **open**: how much of the sky P sees (ao, openness by the normal).
- **surface** is a view of `Drawn`, not a kind. It is defined once: `drawnOf(m)` plus the colour `surfaceOf` resolves.
  `light()` reads `colour`, `translucency` and `sheen` by their existing names (docs/ink/core.html, section 13).
  - Water and the no-sky pages have their own values of it, not branches.

What goes: `meshed` as a light switch, the `uMat.x<=0.` and `mvis<0.` tests, `skyW`, the `uAC.w` second tint, and the
sheen line multiplied by `0.`.

What stays: the mesh and the drops still reach the shader by different routes, but both call `light()` with a surface.
Exposure, tone and night vision are unchanged.

Steps, each shipped alone and checked against the contact sheet of every style, by day and by night:
1. `vis()` as one helper. Every caller uses it; the picture doesn't change.
2. `ambient()`, with the flat dome for pages with no sky. `uAmb` is folded in, and `skyW` and `uAC.w` are removed.
   This step comes before reach, because the two fills and the two tints were the source of most bugs (orin 7).
3. `reach()` from the surface's values. The kind branches are removed, and water moves to its values. The Ink, Plant
   and Body pages change where their opaque drops used to wrap: check them.
4. Delete the dead lines; FS_INK's light is read top to bottom in one place.

## 2. One field pass

Part 2 is independent of Part 1, and the two ship and are measured separately (orin 5). Before building it, a
builder confirms the cause by counting framebuffer binds and measuring. Build it only if the overview frame moves.

A field stays what it is: one thing's drops summed so they merge only with each other, then inked in depth order. Only
where the field lives changes.

- **Today:** each field gets its own frame in the field buffer, so there are 2 binds per field.
- **New:** the field buffer becomes an atlas, holding all of a frame's fields, each in its own box. After this line
  the page says "field buffer" (orin 3). The binds become:
  1. one bind: sum every field into its box;
  2. one mipmap, if any field glows;
  3. one bind: ink every field, back to front, each reading its own box.

  The binds per frame go from 2N to 2, whatever N is.
- **Layout:** each field's box is its screen box, as now (`boxOf`, `worldBoxOf`). Boxes are placed in the field
  buffer by a shelf packer, and the ink step reads each field at its offset.
  - If the boxes don't fit, every box is scaled down by one factor until they do. This is the same code with a smaller
    number, never a second path (orin 2). The buffer is capped at `MAX_TEXTURE_SIZE`, and the frame logs when it scales.
- **Glow:** today each glow field mipmaps the whole field texture. Now there is one mipmap per frame, for every glow
  field at once. Each box is padded by a gutter as wide as the glow's coarsest level, and its reads are clamped to the
  box, so no glow bleeds into a neighbour (orin 4).
- **Order:** the ink step draws the fields back to front, in today's order, so the ink shadow and anything else that
  reads what is already drawn sees the same picture as now (orin 6).

Measure the turn, eye zoom and overview zoom frames with `npm run cost -- --quick` before and after.

## Language check
- **Words:**
  - "ambient" keeps its one meaning: the light from the whole sky, by the normal. It is the word in the About
    diagnostics.
  - "sky fill" (code comments only) is retired into it.
  - "surface" is the view of `Drawn` and colour that `light()` reads. It is not a new kind, and its fields keep their
    existing names.
  - "atlas" is used once, to describe the field buffer. Elsewhere the page says "field buffer".
  - "key", "field" and "vis" (visibility) are unchanged.
- **Kinds:** none added. Mesh, drops and water stop being kinds to the light; they become values.
- **Kernel:** light = key x visibility x reach + ambient x openness. Every lit thing reduces to it, and a page with no
  sky is the flat-dome case.
- **Second paths closed:** the two fills, the two tints, the two cloud-deck readings and the two glow gates.
- **Second paths left:** the mesh and the drops still have separate vertex routes into the shader (not a light matter).
- **Holes closed:** every property works on every thing (the gloss and the sky fill were both drop-or-mesh only).

orin reviewed this page (build with changes); its seven changes are applied above.

Not in scope: lighting in exposed units instead of physical radiance (the rewrite review's point 5). That is a
separate decision for Shawn.

## Outcome of Part 2 (the same day)
Not built: it was measured and dropped, as the design's measure-first rule says.
- cf19983 added `invalidateFramebuffer` on the field and relief buffers, so the tiles are no longer stored. That alone
  took the phone overview zoom from about 38 ms to 26-28.
- The atlas was then built as designed, and the pictures matched. It was slower: overview zoom 39-57 ms, and the ink
  pass doubled.
  - In the overview, the fields' screen boxes are large and overlap: the land mesh and the resident world each cover
    most of the screen. So packing them apart made the field buffer five times the old one (648x1856).
- The attempt is kept in the session scratchpad as atlas-attempt.patch. One field buffer reused per field, with its
  contents invalidated after use, is the simpler design and stays.

## Outcome of Part 1
Built in 5f37ddd, fc9baad, af3a1b6, 7ae168a, 20a056d, 52952df, 5b32554, d4ce6f6, 774ff59 and efb73e8. orin's
after-build review found reach had lost the sharp curve for opaque things. It also found two key routes, and
`meshed`/`mvis` still driving light. All three were fixed in 774ff59 and efb73e8. What stays, and why:
- `sky` remains a branch in ambient(). A flat dome made a table would run the sky lookup on every page with no sky.
  The branch is on a page-wide uniform, not on a thing's kind.
- The ink ray shadow is skipped where a thing has its own horizon shadow, so each thing gets one shadow.
- The MSAA ground path (0b2e5ca) is a second mesh route, kept because it fixed the stair-stepped edges.
