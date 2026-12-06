# Phylomorph handoff: matter and form

2026-12-06. Branch `plant-look` in `healtoletgo/bell-and-silence`, pushed and not merged to `main`. The design page is live
at https://healtoletgo.com/phylomorph/ and its source is `docs/phylomorph/index.html`. Sections 1–9 are the design. Below
"The record of the first pass" is history.

## What Shawn is asking for, precisely

Three studies were each beautiful in their own way:

- **Mercury ink and light.** Ink that flows, necks, merges and splits; light that glows with soft edges.
- **Vegetation.** 2½-D plants with light through leaves, crisp veins, growth and wind.
- **The shaded human body.** Skeleton, skin, clothes, breath and natural motion. Much of its detail shows only in shadow.

They are to be **one thing**. Petals grow from a person's back like butterfly wings. Arms grow into a plant until the person
becomes one. A body dissolves into drops. Drops stream from the chest and go elsewhere.

**Unify by union, not by intersection.** The earlier attempts kept only what the three shared, called it ink, and everything
looked like plain ink. Instead, take each study apart into one universal set of primitives. Make every capability work on
every thing. Rebuild each study from those primitives, matched to its original picture with nothing approximated. Use one
small vocabulary for what you see, how you think about it, and what the code calls.

His acceptance test for "the body is ink": when the body dissolves, there is no frame where the mesh fades while ink appears.
The mesh looks exactly as it does today. Where ink leaves it, its edge necks like mercury.

## Words decided by Shawn (2026-12-05/06)

- **Matter**: what a thing is made of, meaning its properties. The code's `Material` becomes `Matter`.
- **Form**: what organizes matter. It has a **skeleton** (its bones), the movers that turn and grow them, and how its matter
  holds together (merge moves from matter to the form). The forms are **ink** (surface tension), **plant** (growth) and
  **body** (anatomy).
  - Ink is one form, not the substance.
  - "Form" is Aristotle's sense: what makes a thing what it is. The modelled shape is the surface and is always called
    *shape*, never form.
- **Matter changes form by shares.** A share is per drop, per bone. Parting moves mass from one surface to another
  (split/join, mass conserved).
- **"Subtle body"** is the image used to explain a form, not a word in the code. In the yogic tradition it already means
  nadis, meridians and chakras.
- **Colour has two kinds.**
  - A *colour* is lit: darker at night, shaded by light.
  - A *contrast colour* comes from the palette, swaps with light and dark mode, and is not lit. Objects never use it; only
    marks that carry meaning may.
- **The other properties of matter:**
  - opacity, which is plain alpha;
  - translucency, which shows what is behind, blurred and tinted through the matter's thickness;
  - glow, with its own colour and strength;
  - outline, explicit and drawn only when asked for;
  - lit, from shaded to flat.
- **What plants add to matter:** thickness, back face, pattern, relief and sheen.
  - Age is a mover that patterns read.
  - Veins are bones carrying their own thicker matter. Meridians and vessels are the same thing.
- **Not taken yet:** fuzz and iridescence. They need an original to match first.

orin reviewed the matter/form draft and rated it **accreting**. Its technical changes were all taken (see below). On the
words, orin preferred ink as the substance with "rigs" organizing it. Shawn chose matter and form.

Renames still owed, to free the word "form":

- the **still form** (the reduced-motion version, `src/ink/frame.ts`, `primitives.ts`, `docs/ink/core.html`) becomes the
  **still version**;
- the old docs' "three forms of drops" become "ways to give a surface";
- `lit`'s comment in `src/ink/material.ts` should say "models its shape";
- proposed: the palette colour named `ink` becomes `contrast`, because it clashes with the ink form.

Check `docs/ink/*.html` for recorded word decisions before any rename. "number" over "seed" was decided there.

## The kernel

A thing is a **form** (skeleton of **bones**, **movers**, merge) holding **matter** shaped into a **surface**, seen by
**light**, at a **depth**, with its shape fixed by its **number**. Leaf, head and ensō are functions that return things.

- **Drop, stroke and mesh** are three ways to give a surface. Each writes into the one ink buffer: its distance to its
  edge, thickness, normal and depth.
- **Bones** stay pivots with a rotation, as `docs/phylomorph/kernel.html` decided. Paths are laid in their frames, and a
  free drop has a place but no bone.
- **Growth** goes into cross-section, orientation, back face, pattern, relief, sheen and per-surface distance.
  `docs/phylomorph/kernel.html` has the full inventory of the originals' capabilities with their states. Its order of work
  still applies.

## Why the body's edges look wrong, and the fix (design section 7)

**Cause.** `contourOf` in `src/ink/gl.ts` (about line 952) and `drawMeshField` (about line 1226) work from a jump-flood
distance to the mesh's silhouette. When `Mesh.release > 0`, the whole edge recedes by a `retreat` guessed from the
bounding box. The silhouette shrinks and softens everywhere, not only where ink leaves. `uMesh` switches between 0, 1 and
2 (drops, mesh, fluid).

**Fix, as orin corrected it:**

1. **One join law: the ink's own field**, each share over distance squared with the edge where the sum passes 1. Do not
   use a smooth minimum of distances, which would be a second law. The mesh writes a field from its signed distance.
2. **Each bead leaving takes its share out of that field** where it left: a negative kernel of its own mass. The existing
   sum then makes the neck form, thin and snap. Mass is conserved.
3. **Seed the jump-flood at steps in depth as well as at the silhouette**, so an arm in front of the chest doesn't melt
   into it.
4. **Normal.** Use the mesh's normal where the mesh dominates and blend toward the field's slope at a neck. A bead uses
   its own dome.
5. **Depth.** A bead takes the mesh's depth at the place it left.
6. **Speed.** Run the jump-flood at half resolution, cropped to the body: about 8–9 passes. Measure it with
   `node scripts/phylomorph-bench.ts`.

Sampling the drops from the mesh is in `src/ink/divide.ts` (`sampleMesh`, `released`). The scene's use of it is in
`src/phylomorph/scene.ts`.

**Still to prove on the reference rig** (`node scripts/reference.ts`):

- that shadow cast by depth matches the explorer's shading (nose, chin, collarbone);
- that turning drops by shares of rotation holds at the elbow, where the explorer skins with dual quaternions.

## Suggested order

1. orin reviews the words and properties added since its pass: matter and form, the two colour kinds, sheen, relief, and
   the palette rename.
2. Build the one-edge fix. Shawn sees the body dissolve with crisp edges and mercury necks.
3. Do the renames (still version, `Material` → `Matter`, merge onto the form, palette `ink` → `contrast`).
4. One skeleton of bones shared by plants and the body. Plants currently bend their own paths.
5. Light reads every surface (shadow walk, light from behind, rim). Then the body's shading works on leaves and ink, and the
   leaf's light-through works on skin.
6. Replace the hand-drawn SVG columns in design section 5 (ensō, leaf, head) with live canvases from the library, each built
   from the step before. The page then proves the claim.

After each step, publish and compare beside the originals in every style, by day and by night.

## Working with Shawn

- **Fast loop, frequent publishing.** He watches from his phone.
- **Publish without asking.** `.claude/settings.local.json` allows `git push` and `node scripts/publish-site.ts`:
  `node scripts/publish-site.ts docs/phylomorph/index.html phylomorph/index.html`. Then fetch the public URL with a fresh
  query string to confirm.
- **Previewing.** Chrome through the extension couldn't reach a local server this session. Headless Chrome screenshots of
  `file://` pages work: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --screenshot=...`.
  Headless won't go narrower than about 500px.
- **Adversarial reviews challenge his ideas too.** Give orin the design, not the reasoning.
- **Not mine to touch.** `docs/phylomorph/HANDOFF.md` has uncommitted edits from Codex. The untracked
  `docs/human-form/body.bin` and `archive/.../phylomorph-lab/` must stay out of commits.
- **Memory.** Notes for this project: `generalize-by-phenomenon`, `port-the-look`, `every-axis-every-thing` and
  `check-every-style`.
