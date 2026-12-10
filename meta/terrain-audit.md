# Terrain: a deep audit, and the page as it would be written today

Orin, 2026-12-10. Scope: `src/phylomorph/terrain/` (the page, its GLSL, `language.js`, `migrate.js`; the vendored `sky/` models only where they touch the page), the terrain part of `scripts/phylomorph.ts`, `scripts/{quick,smoke,steps,shader-test,shot,browser,stars}.ts`, `tsconfig.json`, `biome.json`, `package.json`. Read only; this file is the one write.

**Architecture verdict:** DRIFTING. The core (config, renderer, levels, mesh, sky) is real and mostly one-way. But the edges have spread: the mesh owns rain, the renderer draws inside `setConfig`, the frame record is assembled from three objects that rename one another, and the sheet decides the sky's defaults a second time.
**Language verdict:** ACCRETING. There is a kernel (a land is a list of steps, and a step is an op with values and other lands), but it is typed `unknown` and validated nowhere. Two words name the other land (`with`, `lands`), `fov` has two meanings, three functions are called `resolve`, and the sky's defaults are decided twice and disagree.

Measurements: headless Chrome through `npm run shot -- --js`, desktop 1400x900 and `--phone --cpu 4`, tier 0, default land. They are listed at the end (section 5) and quoted where a claim rests on them.

---

## 1. The from-scratch design (the target)

### Modules and boundaries (the arrows point inward only)

```
terrain/
  page.ts          the page: owns Config and View, the address, the hooks, the rAF loop. Imports everything below; nothing imports it.
  config/
    language.ts    the step table (typed literal, metres) and the types derived from it: Op, Step, Land, Value
    migrate.ts     v1..v7 -> v8, pure, one function per version step; notes out
    config.ts      parse(json) -> {config, notes}; write(config) -> json. The one validator: every default and coercion is here, each with a note
    presets.ts     named values for every part kind: lands, weathers, celestials (one form: name -> value; "Custom" when none matches)
  world/           pure, no GL
    compile.ts     Land -> Passes (GLSL text + uniform values). Total: an unknown op is a note, never a throw
    scatter.ts  places.ts
  sky/             pure, no GL
    state.ts       (Sky, time, date, lat, seed) -> SkyState; the ONE defaults table the sheet reads too
    light.ts       SkyState -> {key light, weather for surfaces}; computed when the state changes, never per frame
    when.ts  journey.ts  (+ the library's models, typed at their exports)
  gpu/
    gl.ts          program, locations, target(w, h, format), FULLSCREEN (the one triangle VS), deleteProgram
    frame.ts       the Frame record and its uniform block (std140): camera basis, scale, log-depth constant, eye, centre, clock,
                   sun direction and colour, weather (vis, fogK, thunder, rain, snow, wind, day, sunVis), sea. Written once a frame.
    world.ts       survey -> places -> eye -> levels -> mesh bake -> shade (one world build, chunked over frames behind "Building...")
    passes/        cube.ts sky.ts stars.ts land.ts water.ts fall.ts veil.ts: each `draw(frame, into)`, each sets its own state in full
  renderer.ts      set(config) diffs by part and schedules work; setView; tick(t) draws when dirty or animating; hooks' reads
  ui/
    kit.ts         el, row, chip, switch, slider (one or two thumbs, linear or log), button, number field
    instrument.ts  one canvas band: a value, units per pixel, an optional period, drag, flick (glide or bearing), wheel, keys, aria
    compass.ts strip.ts tilt.ts   painters and value mappings only, on top of instrument.ts
    sheet.ts  pages/{top,sky,land,messages}.ts  picker.ts  notice.ts (the message bar and the toast: one kind, two tones)
  problems.ts      the log. `install()` is called by page.ts: no console takeover or listeners at import
```

The rules: `world/`, `sky/` and `config/` are pure and covered by node tests. `gpu/` imports `world/` and `sky/` and never `ui/`. `ui/` never imports `gpu/`; it reads the config and the renderer's state through the page's `Source` records. Only `page.ts` touches `window` hooks.

### One frame

`page` rAF(t) → `renderer.tick(t)`. Return unless dirty, falling (rain, snow, lightning) or animating. Animating means drift due: clouds, the sea, meteors or aurora, at 15 fps; never "it is night" by itself (see P4). Then:

1. `frame = frameOf(view, eye, t, sky.current, light, weather)`: one record, one uniform-block upload. There is no other clock.
2. If the sky state moved: the cube (6 faces, mips) and the ambient 3x1.
3. The sky target at k of the canvas, then a blit to the canvas (or to the veil target when wet). From Above there is no sky pass, only a black clear (P5).
4. Night: the crisp stars and the grain on the canvas. The blurred stars for the sea are drawn only when the water is drawn this frame.
5. Land, then water (the same rings, the uniform block, the band constants fixed in the shader), then fall, then the veil when wet.
6. The governor reads the timer. `glErrors` runs once a second.

No allocation: the Frame record and the uniform buffer are reused. Every location is looked up once and every sampler unit is set once, at link time.

### One config change

`ui` → `page.apply(patch)`. The config is replaced whole: a new object, and new objects only for the parts that changed. Then `renderer.set(config)` diffs each part by reference (no JSON):

| part | work |
|---|---|
| land, seed, place | a new world (behind "Building...", one frame painted first) |
| sea | a uniform; the places' heights |
| sky, time, date, lat | `sky.state` again; light and weather again; shade relight (throttled 5/s) |
| journey | the stars' eye only |
| view (setView) | nothing but dirty |

`set` only marks dirty: it **never draws** (P1). The page then tells its subscribers. The sheet refreshes only if it is open and only the rows whose part changed. Each instrument redraws only if its own inputs changed. The address is written 300 ms later.

### The config language (one kind per meaning, one word per kind)

The address format is a public contract: everything in this table that differs from v7 needs Shawn's decision (D2). Words that exist today are kept.

| kind | v8 form | today (v7) |
|---|---|---|
| Config | `{version: 8, land, sea, seed, sky, place, view, when, journey}` | `{version: 7, land, sea, seed?, sky, camera: {place\|distance+angle, yaw, pitch, fov, time, lat, journey, date}}` |
| Land | `Step[]` (the first a source) | same |
| Step | `{op, seed?, off?, ...values, with?: Land[]}`: a discriminated union on `op`, derived from the table | `with: Step[]` on merges, `lands: Step[][]` on union |
| Value | `number \| [lo, hi]` (a range, drawn from the step's seed); a choice is a string from its list | same; the .d.ts types every default as a number |
| Sky | `{weather: Preset \| Weather, celestial: Preset \| Celestial, rays, contrails}`; `Weather` is `{cloudCover, precipitation, precipitationType, windSpeed, visibility, thunder}` | same shape, typed `unknown` |
| Place | `'centre' \| 'peak' \| 'above' \| {lake: n} \| {distance, angle}` | `string` ('lake 2' parsed by `startsWith`) or `{distance, angle}` |
| View | `{yaw, pitch, zoom}`: zoom is degrees across the shorter side | `camera.yaw/pitch/fov` (fov meaning zoom) |
| When | `{date: 'YYYY-MM-DD', time: hours, lat}` | inside `camera` |
| Journey | degrees round the loop, 0..360 | `camera.journey` |

The kernel: **a config is a record of parts; a part is a value or a preset name; a land is a list of steps; a step is an op with values and other lands.** Presets are one form for every part kind (Land, Weather, Celestial, Place): a name stands for a value, and "Custom" is shown when the value matches no name. Ranges are the one way to parameterize a value.

### The UI vocabulary

| kind | members | today's extra words to fold in |
|---|---|---|
| sheet | the column (desktop), the bottom sheet with detents (phone) | |
| page | top, detail (Sky, Land, Messages) | "drill", "deep", "pane", "more" |
| row | label + controls | |
| control | slider (one/range, linear/log), chips, switch, button, number field | value button (the Range toggle), date button + native input, moon picture |
| picker | tabs, search, a list; preset lists choose at once, step lists preview with Keep/Cancel | the `instant` flag (two behaviours in one kind) |
| instrument | compass, strip (modes time, date, journey), tilt | "chrome", "band", "ribbon", "bar" |
| notice | status ("Building..."), question ("Previewing X - Keep - Cancel", "Deleted X - Undo"), error (the toast), fatal ("Graphics lost - Reload") | message bar and toast as two kinds |
| dot | the badge on the sheet button and the back arrow (red: unseen errors, gold: newer build) | |

### The error path

Every boundary returns `{value, notes}` or throws: the address, `config.parse`, `migrate`, `compile`, GL compile, link and framebuffer checks, fetches. Inside the boundary, types make defaults unnecessary. A `?? 0` is either a type fix or a note. `problem(level, text, cause?)` is the one way in:

- `fatal`: the notice bar, with Reload.
- `error`: a toast.
- `note` and `limit`: Messages only.

A frame that throws is caught at `tick`, as it is today.

### GPU passes and targets

| when | pass | target |
|---|---|---|
| world | survey | R32F 256², read back as RED (256 KB, not 1 MB) |
| world | levels: per land segment, temp textures pooled by size | 10 × R32F (1024/512/256) |
| world | mesh heights | transform feedback into one buffer |
| world, sun | shade | 10 × RGBA8 mipped (half res on touch, levels 1-3) |
| sky change | cube faces + mips, then ambient | 128² RGBA8 cube, 3×1 RGBA16F |
| frame | sky (+ cloud target when rays) | RGBA8 at k (tier) of the canvas (+ RGBA16F) |
| frame, night | crisp stars, grain | canvas |
| frame, night, water drawn | blurred stars | RGBA16F at the sky target's size |
| frame | land, water, fall | canvas, or the veil target (RGBA8 + DEPTH24) when wet |
| frame, wet | veil | canvas |

### The checks

- **quick** (under 10 s): typecheck; lint and format **including the page**; node tests of the pure core (migrate goldens over every archived template; `compile` text goldens over every preset and template; config parse; places; scatter; when); the smoke.
- **check**: all of quick, plus every terrain program variant compiled by `shader-test` (the list exported by `gpu/`), plus a pixel-identity diff against the last commit. The diff covers presets × day/night/rain at a frozen clock, run through `shot`. It is what makes "pixel-identical" a fact rather than a hope.

---

## 2. Today against the target

Every defect is listed with file:line. Line numbers are as of commit cdacc0d.

### E. Errors swallowed, hidden or fatal (16)

- **E1** `language.js:66` and `land.ts:58,206-209`. An unknown op in a link **kills the page**. `resolve()` calls `stepParams()`, which reads `OPS[op].params` before the `if (!def)` check, so the check is never reached. Probe: `#c={"version":7,"land":[{"op":"flat"},{"op":"bogus"}],"sea":0}`. The result is "TypeError: Cannot read properties of undefined (reading 'params')": no `__ready`, an empty log, a black page. The intended note "unknown step X: passed through" can never be reached. `language.d.ts:7` hides it by typing `stepParams` as total.
- **E2** `sheet.ts:63-66` against `skystate.ts:63-66`: the celestial defaults disagree. With no `sky.celestial` the sheet shows Light pollution **6**, Aurora **off**, Meteors **off** (probed). The sky draws bortle **2**, meteors **3000/h** and aurora **0.5** (the 2026-12-10 parity fix). Moving any of those sliders writes `{bortle: 6, meteors: 0, aurora: 0, ...}`, and the night sky jumps.
- **E3** `sheet.ts:52-62` against `skystate.ts:70-99`: the weather defaults disagree. With no `sky.weather` the sheet shows Visibility **45 km** and Wind 2 m/s (the `clear` preset). The haze uses `p.visibility ?? 30`, so **30 km**. Moving any weather slider writes 45 km, and the haze changes.
- **E4** `migrate.js:67,151`: `migrateUnits(cfg, [])` and `toV3(cfg, [])` each get a fresh array, so the note "scatter: its area has no place on this land, so it is dropped" (`:45`) is lost. `migrate.d.ts:2` promises notes.
- **E5** `biome.json:12`: `"!src/phylomorph/terrain"` was the v1 page's exclusion. Since d43ea61 it excludes **the whole page** from lint and format, and `biome check src/phylomorph/terrain` processes 0 files. Probed on a scratch copy: the TS is clean; `language.js`, `migrate.js` and `language.d.ts` fail format; `migrate.js` fails lint 3 times (`:5` useArrowFunction, `:66` unused `N`, `:67` parameter reassign).
- **E6** `renderer.ts:35-42`: a place label the world lacks ('lake 2' on a land with one lake, 'peak' where none was found) puts the eye at 0,0 under that label, with no note.
- **E7** `levels.ts:222-234` `sample()`: a point outside every level returns 0 with no note. Callers add `?? 0` on top (`main.ts:144,231`).
- **E8** `message.ts:9`: `say()` returns silently when there is no `document.body`.
- **E9** `config.ts:77-79` and `when.ts:30-33`: a bad seed, date, latitude or journey is replaced by the default with no note.
- **E10** `land.ts:70-73` `num()` and `land.ts:170` `Math.max(0, indexOf)`: a non-number value becomes the default, and an unknown choice becomes the first option, silently.
- **E11** `sheet.ts:53`: an unknown weather preset name shows `clear`'s values. `skystate.ts:70` passes the unknown name on to `resolveWeather`. Neither says so.
- **E12** 81 `?? 0` / `?? ''` fallbacks in the page's TS. Most are index reads under `noUncheckedIndexedAccess` on fixed-size data, and each is a silent default. The cure is tuples and typed arrays.
- **E13** `renderer.ts:58-60`: after a restored context the land and sky are not rebuilt, and only a note says so. Say it in the notice bar with Reload.
- **E14** `index.html:1038`: `<script src="main.js">` carries no `?v=` stamp, though the other pages have one (`scripts/phylomorph.ts:146`). A cached bundle can run under a new page.
- **E15** `levels.ts:89-99`: when the land's structure changes the programs are rebuilt, and the old ones are never deleted (GPU leak).
- **E16** `sky.ts:276-283`: `cubeCost` builds a `px` it never uses (`void px`) and reads HALF_FLOAT into a fresh `Uint16Array`.

### D. Duplication (21)

- **D1** `rngOf`: `land.ts:39-48` = `scatter.ts:22-31`.
- **D2** the `(pointer: coarse)` test: `renderer.ts:31`, `shade.ts:40`, `particles.ts:28`.
- **D3** the full-screen triangle VS: `levels.ts:21`, `shade.ts:9` (a third spelling), `veil.ts:26`, `sky.ts:18`, `stars.ts:107`.
- **D4** Earth radius and curvature: `sky.ts:14`, `shade.ts:8`, `land.vert.glsl:7`, `main.ts:145,235` (the literal 6371000).
- **D5** the log-depth projection: `land.vert.glsl:83-87` = `particles.vert.glsl:13-17`. The camera basis is built in `mesh.ts:158-167` and handed out four ways: land uniforms, water uniforms, the `Fall` record, the `Veil` record. `2/log2(FAR+1)` is computed four times a frame (`mesh.ts:208,240,258,275`).
- **D6** the level pick: `land.vert.glsl:36-47` = `land.frag.glsl:16-25`.
- **D7** hash and value noise in GLSL: `land.ts:29-33` (hashM, vnoiseM), `water.frag.glsl:17-18`, `veil.frag.glsl:10-13`, `particles.vert.glsl:9`, plus the sky's.
- **D8** `encodeSrgb`: `stars.ts:90-93` = `stars.ts:121-124`.
- **D9** the "Dec 10 4:23pm" stamp: `sheet.ts:33-38` = `problems.ts:98-102`.
- **D10** the shorter way round an angle: `compass.ts:8`, `skystate.ts:111`, `main.ts:246`, `timestrip.ts:207,399`.
- **D11** easing: cubic-out at `main.ts:250` and `compass.ts:112`; in-out at `timestrip.ts:277,404`.
- **D12** flick and glide physics, three times: `compass.ts:137-153`, `timestrip.ts:429-440`, and the journey bearing at `timestrip.ts:356-368`. The drag-speed average `compass.ts:132` = `timestrip.ts:390`.
- **D13** the widest-view geometry, twice: `main.ts:113-120` (by the shorter side) and `config.ts:36-37` `widestFov` (by aspect, used by `renderer.ts:186-191`).
- **D14** `Step` declared four times (`config.ts:20`, `land.ts:13`, `landrows.ts:12`, `lands.ts:4`); `Param` twice (`language.d.ts:1`, `land.ts:49`).
- **D15** the sky defaults decided twice (E2, E3): the "copies of one table" habit.
- **D16** colours: the gold at `ui.ts:114`, the literal at `compass.ts:61` and `--acc` in `index.html`; `'#0e1620'` at `compass.ts:58,74` and `timestrip.ts:233`.
- **D17** the list of which values are lengths: `language.js:57` (LENGTHS) = `migrate.js:65` (LEN3).
- **D18** `smooth01(-0.17, 0.14, sin(sunElevation))` (day) is computed twice, at `sky.ts:257` and `sky.ts:262`.
- **D19** the float-linear filter is decided twice: `levels.ts:31-33`, `shade.ts:48`.
- **D20** inline SVG strings (`sheet.ts:90-93,470,558,611`, `toast.ts:7`, `timestrip.ts:104`), though `mark.svg` and `word.svg` are files.
- **D21** the tier's rays travel by rewriting the config: `renderer.ts:237` builds `{...sky, rays: 0}`, then `sky.ts:191` reads `r.rays` back out of it.

### X. Dead code (12)

- **X1** `renderer.ts:353-355`: `changed()`, `view()` and `draw` are exported and unused.
- **X2** `levels.ts:259`: `org()` is unused.
- **X3** `sky.ts:167-169` (`ready` getter), `sky.ts:262` (`day()`), `stars.ts:217` (`count`): all unused.
- **X4** `land.ts:26,220`: `UNSUPPORTED` is always empty.
- **X5** `language.js:63-71`: `isObj`, `isNum`, `vals`, `nameOf`, `DISTANCE` and `ANGLE` are exported and unused. The op fields `src`, `own`, `mode` and `kind` (`:54`) are never read.
- **X6** `landrows.ts:469`: the `window.__land` hook is read by nothing.
- **X7** `sheet.ts:705-706`: the returned `open` and `close` are unused.
- **X8** `sky.ts:250`: `water().t` (from `performance.now`) is overwritten at `renderer.ts:221`.
- **X9** `Wx.rain` and `Wx.pRain` hold one value: `sky.ts:252` and `weather.ts:22` both read `s.rain`.
- **X10** `biome.json:13`: the sky exclusion is redundant under line 12.
- **X11** `main.ts:77`: `let chrome = () => {}` is a placeholder reassigned at `:312` (hidden ordering).
- **X12** `sheet.ts:358-373`: the Moon slider is disabled, with `set: () => {}`. The plan's stage 3 (the coupled Moon) was never built, so the control does nothing (D3).

### T. Loose types (11)

- **T1** `config.ts:9,12`: `land: unknown` and `sky: unknown`, the language's two largest kinds. They flow untyped into `land.ts:151`, `levels.ts:82,193,207`, `landrows.ts:15-16,62,92` and `sheet.ts:18`.
- **T2** `as never` at `landrows.ts:59` and `renderer.ts:237`; `as unknown as` at `levels.ts:166`, `main.ts:19` and `landrows.ts:472`.
- **T3** `noExplicitAny` ignores at `skystate.ts:10-13` (the presets) and `sun.ts:26`.
- **T4** 301 `as` casts in the page's TS. The most are in landrows (21), levels (20), stars (18), timestrip (17), renderer (16) and land (16). Almost all are `as number` on `number[]` that should be tuples.
- **T5** `weather.ts:28-45`: `Wx` is a `Record` of 15 names, read by string index (`mesh.ts:101-105,242-243,261-283`).
- **T6** `sky.ts:246`: `water()` returns `Record<string, number>`, and `renderer.ts:250` reads `w['cover'] as number`.
- **T7** `language.d.ts`: `Op` has `[k: string]: unknown`, which hides `src`, `own`, `mode` and `kind`. `Param.def: number`, but choice defaults are strings. `stepParams` claims to be total (E1).
- **T8** `migrate.d.ts`: the result is `Record<string, unknown>`, then cast to `Raw` at `config.ts:66`.
- **T9** nine `sky/*.ts` files are `@ts-nocheck` (898 lines). They are TypeScript in name only.
- **T10** `config.ts:6`: `Where = string`. A label is any string, and lakes are parsed with `startsWith('lake')` (`renderer.ts:174`, `sheet.ts:178,185`).
- **T11** `renderer.ts:6,339`: `State.phase: string` is always `'ready'`.

### G. Hidden coupling and globals (11)

- **G1** `mesh.ts:71-72,251-285`: the land mesh owns rain, snow and the veil, and `veil.begin` decides the land's render target.
- **G2** `shade.ts:67-72` rewrites the level textures' filter and wrap, though `levels.ts:42-43` set them to NEAREST.
- **G3** `problems.ts` acts at import: it takes over console.error and console.warn (`:141-156`), adds global listeners, writes localStorage (`:74`) and starts a PerformanceObserver.
- **G4** window hooks are set from two modules: `main.ts:387-405` and `landrows.ts:469`.
- **G5** Above is a string with special behaviour in six places: `renderer.ts:177,209` and `main.ts:122,211,310,325`.
- **G6** `sky.ts:186`: `current: state.current` is a shared mutable object, mutated by `Object.assign` (`skystate.ts:142`). Every reader depends on its identity.
- **G7** three clocks besides the frame's (`renderer.ts:193`): `particles.ts:56`, `veil.ts:70` and `sky.ts:250`. The plan asked for one clock. Rain is therefore not reproducible, and no pixel diff of rain is possible.
- **G8** `smoke.ts:181` reads `archive/terrain-v1/templates.js`: a check depends on the archive.
- **G9** singletons in module state: `picker.ts:27`, `message.ts:4`, `toast.ts:5`.
- **G10** `sky/renderer.ts:269-281`: the `target`, `probe` and `rays` setters are modes set around calls (`sky.ts:124-126,135,149`).
- **G11** `levels.ts:128`: `use()` binds a VAO as a side effect, and `sky.ts:4` says the sky "leaves its state set".

### M. Modeful functions (12)

- **M1** `main.ts:61` `apply(patch, building = false)`
- **M2** `landrows.ts:75` `edit(f, then = true)`
- **M3** `renderer.ts:117` `relight(force = false)`
- **M4** `gl.ts:57` `linked(gl, b, wait = false)`
- **M5** `problems.ts:77` `problem(text, fatal = false, stack?)`; `problems.ts:33` `record(lv, text, count = true)`
- **M6** `stars.ts:190` `common(..., crisp)` and the shader's `uCrisp` branches (`:69-81`, `:98-102`): two programs in one.
- **M7** `mesh.ts:26` `header(bake, fragment, water)`: three booleans, eight combinations, four used.
- **M8** `particles.ts:45` `run(p, f, n, tone, rainMode, far)`
- **M9** `picker.ts:14` `instant`: two behaviours of one kind.
- **M10** `ui.ts:33` `clock(h, long)`
- **M11** `mesh.ts:139-157` `draw` takes 11 positional parameters.
- **M12** `sky.ts:188` `set(sky, hours, seed, date?, lat?, journey)`: six positional parameters, plus a separate `setJourney`.

### W. Words: two words for one thing, one word for two (16)

- **W1** `fov` has two jobs. It is zoom (degrees across the shorter side) in `main.ts:110` and the address's `camera.fov`. It is the drawn vertical field of view in `renderer.ts View`, `mesh.ts` and `sky.ts`. The vertical field of view has three names: `drawnFov`, `tall` (`tilt.ts:9`) and `View.fov`. Unified form: `zoom` for the first, `fov` for the second. Cost: internal S; in the address, D2.
- **W2** `resolve` has three jobs: a place (`renderer.ts:35`), ranged values (`land.ts:57`) and the sky (`skystate.ts:69`). Rename to `placeOf`, `drawRanges`, `skyStateOf`.
- **W3** `Weather` names two types: the config's weather (`skystate.ts:55`) and the surface weather (`weather.ts:8`). The frame's record is called `Wx`, `wx`, `weather` and `water()`. Unified form: `Frame` (section 1).
- **W4** `values` has three jobs: the sheet's weather five (`sheet.ts:52`), a uniform slot (`land.ts:165`) and the language's `vals`.
- **W5** one kind, five names for a place: `Where`, `Place`, `spots`, `found`, `at`. Unified form: `Place` (the config's) and `Spot` (a found point with x, y, z). The plan renamed Spot to Place in 4b, so whichever word survives, use one.
- **W6** `band` has three jobs: the sky target (`sky.ts:89`), the mesh's ring bands, and the UI's "three bands". Rename the sky target to `target`.
- **W7** one kind, three words: the plan calls compass, strip and tilt "instruments"; the code says `chrome` (`main.ts:77`) and "band". Use instrument.
- **W8** `Mark` names two types (`compass.ts:5`, `timestrip.ts:217`). `mark` is also the perf marks (`main.ts:16`) and `mark.svg`.
- **W9** two words for "the other land": `with` and `lands` (union), plus the `multi` flag. One form: `with: Land[]` (D2).
- **W10** `Tier` is the knobs (`governor.ts:6`) while `tier` is the index. Rename to `Knobs`.
- **W11** rain and snow have four words: fall (the governor knob, the `Fall` type), precipitation, particles and veil. Fall is the pass. Precipitation is the sky's word, and stays as the screen label.
- **W12** three words for one kind: preset, template and LANDS (`lands.ts`; the smoke and plan say templates). Use Preset.
- **W13** `turn` has two jobs: set the yaw (`compass.ts:6`) and the shorter way round (`skystate.ts:111`).
- **W14** `phase` is always 'ready' (T11).
- **W15** the Custom place: `placeNow` returns `''` and the row prints 'Custom' (`sheet.ts:182,214`).
- **W16** `seed` (config) is added to `seed` (step) (`config.ts:22-31`): two seeds summed under one word. The ink design decided "number" (memory); the terrain plan says Seed. Note it; no change asked.

### P. Work per frame that need not be (15), with numbers

- **P1** a **double draw**. `setConfig` draws synchronously (`renderer.ts:278`), then `tick` draws again in the same rAF. Measured with the journey driven from rAF at night: **154 frames drawn for 122 rAFs** in 2 s, 26% wasted.
- **P2** every glide step of the journey, time or date goes through all of `apply()`. `setConfig` stringifies the seeded land twice (`renderer.ts:259` → `:33`). `sheet.refresh` runs every refresher when the sheet is open, and that includes rebuilding the Messages DOM (`sheet.ts:514-532`). `chrome()` repaints three canvases. The save timer is reset. Measured: apply with a draw, 0.4-0.5 ms of CPU.
- **P3** `lightAt` (which calls the library's `celestialLights`) and `weatherOf` run on every draw (`renderer.ts:217-218`). `weatherOf` and `water()` also run on every rAF tick (`:248,252`). All of them change only on `set()`.
- **P4** a clear night with no sea redraws at 15 fps (measured: 30 frames idle in 2 s, about 3.9 ms of GPU each), because the gate is `starF` (`renderer.ts:250`). Stars are points and do not move by themselves; only meteors and aurora do. The default has meteors and aurora, so its look is unchanged. Claim to test: with meteors 0 and aurora 0, two frames 1 s apart are identical.
- **P5** from Above the sky, the band blit and the star passes are drawn and then cleared black (`renderer.ts:208-216`).
- **P6** the blurred stars for the sea are drawn on every night frame (`sky.ts:230`), whether or not water shows. Measured sky pass: 0.9 ms by day, **2.0-3.4 ms at night**. Split it with `__perf` before changing it: the water's visibility is not the survey's `seaShows`, because far land beyond the survey can be under the sea.
- **P7** uniforms that never change are set every frame: the sampler units `uS`, `uAmb`, `uCube`, `u_noise` and `uStars` (`mesh.ts:189,196,199,222-229`); `uL` in every particle run (`particles.ts:48`); the band uniforms (`mesh.ts:90-98`), 4 bands × 7 calls × 2 programs, including `uRmax` and `uFc`, which are constants.
- **P8** `particles.ts:46`: `locations(gl, p)` is called inside `run`, so a new cache is made every call and the uniform locations are asked of the driver every frame (5 runs in rain).
- **P9** allocations every frame: the `wx` spread (`renderer.ts:219-227`), `water()` twice (`sky.ts:247`), the `Fall` and `Veil` records, `mix()` arrays (`particles.ts:44`) and `starCam` (`sky.ts:228`). Measured: 0.5-0.7 ms of JS per frame on desktop, 0.7 on phone ×4.
- **P10** `look()` repaints all three instruments on any change (`main.ts:164`). A yaw change repaints the strip (about w/2 `fillRect`s) and the tilt. Measured `look` at 0.4 ms.
- **P11** `levels.ts:195-203`: the survey reads back RGBA32F 256² (1 MB) and uses only R.
- **P12** Peak bakes all 10 levels a second time (`renderer.ts:163`) after sampling 3,721 points (`:153-156`). It is the plan's design (it refines the summit), but it doubles the world build for Peak.
- **P13** a land edit stringifies the land up to four times: `renderer.ts:259` (twice), `:139` and `levels.ts:83`.
- **P14** `sheet.ts:514-532`: `fillMessages` rebuilds every message element on every problem (`onProblem`) and every refresh.
- **P15** `shade.ts:96-97`: each level's mips are regenerated on every relight (up to 5/s while time runs). That is needed. It is listed only so nobody optimises it away.

### C. Checks (5)

- **C1** the page is unlinted and unformatted (E5).
- **C2** `shader-test.ts:5-30` covers `src/ink` only. Terrain's programs (land, water, bake, particles ×2, veil, shade, levels per land, sky per weather class, stars, grain, blit, ambient) are compiled only as a side effect of the smoke loading the page.
- **C3** there are no unit tests of the page. `tests/terrain.test.ts` tests `src/phylomorph/terrain.ts`, another file. `compile`, `migrate`, `toConfig`, `places`, `scatter` and `when` are pure and untested.
- **C4** there is no pixel-identity tool, and with three clocks (G7) a dry case is the only reproducible one.
- **C5** the smoke tour rotates 8 of its 10 steps per run under the budget (seen in `npm run quick`, 7.4 s).

**Counts:** errors 16, duplication 21, dead code 12, loose types 11, hidden coupling 11, modeful functions 12, words 16, per-frame work 15, checks 5. **Total 119.**

### The language table (kinds × forms), today

| kind | name | parameterize | pass | combine | holes |
|---|---|---|---|---|---|
| Land | presets only, by display name, not from inside a config | ranges on numbers | as `with` (one) or `lands` (many) | merges | two forms for passing; a land in `with` cannot name a preset |
| Step | op | values, ranges, seed | inside a land | order | choices cannot range |
| Weather | preset name or values | | | | a preset cannot be overridden in part: an edit turns the name into all values |
| Celestial | preset name or values | | | | defaults differ between sheet and sky (E2) |
| Place | label (string) or distance/angle | | | | a custom place cannot be named; labels are untyped strings |
| View, When, Journey | | | | | inside `camera` (v7) |
| Seed | config and step | | | summed | one word, two levels |

The smallest kernel: **record of parts; value or preset name; land = steps; step = op + values + `with: Land[]`; value = number | range.** Every part kind gets the preset form.

---

## 3. The JS to TS conversion

### What the .d.ts files hide today

- `language.d.ts`
  - The table entries carry an index signature, so `src`, `own`, `mode`, `kind` and `op` (added by mutation at `language.js:54`) are invisible and `OPS.cone.params` is unchecked.
  - Choice defaults are strings, typed `number`.
  - `stepParams` is typed total and is not (E1).
  - Six exports are undeclared (X5).
  - The L-to-metres conversion runs **at import** (`language.js:55-61`), mutating the table, so the table's literal values are not the values used.
- `migrate.d.ts`
  - It hides that the module is an IIFE, made exportable by **regex surgery in the build** (`scripts/phylomorph.ts:166-173`). If the file's first or last line changes shape, the build fails at the export, far from the cause.
  - It hides the notes that are thrown away (E4).
  - It hides that the result is cast straight to `Raw` (`config.ts:66`).
- Neither file is typechecked: there is no `allowJs` or `checkJs`, and since E5, no lint either.

### language.ts

- Write the table as a literal in metres. Print today's converted values once, with `toPrecision`, so the numbers are bit-identical to what the import-time conversion makes.
- Derive every type from the table:

```ts
type Num = { kind: 'num'; label: string; def: number; min: number; max: number; step: number; polar?: 'ring' | 'sector' };
type Choice<O extends string> = { kind: 'choice'; label: string; def: O; options: readonly O[] };
type Param = Num | Choice<string>;
type OpDef = { group: 'source' | 'filter' | 'merge'; name: string; help: string; by: string; link?: string;
               seeded?: true; arity?: 'one' | 'many'; params: Record<string, Param>; defaultWith?: Land[] };

export const OPS = {
  noise: { group: 'source', name: 'noise', seeded: true, ..., params: {
    type: choice(['value', 'gradient'], 'gradient'), scale: num('scale (feature size, m)', 202.5, 15, 7500, 5), ... } },
  ...
} as const satisfies Record<string, OpDef>;

export type Op = keyof typeof OPS;
type ValueOf<P> = P extends Choice<infer O> ? O : number | readonly [number, number];
type StepOf<K extends Op> = { op: K; seed?: number; off?: true }
  & { [N in keyof (typeof OPS)[K]['params']]?: ValueOf<(typeof OPS)[K]['params'][N]> }
  & ((typeof OPS)[K] extends { group: 'merge' } ? { with: Land[] } : {});
export type Step = { [K in Op]: StepOf<K> }[Op];   // the discriminated union on op
export type Land = Step[];
export const opOf = (op: string): OpDef | undefined => (OPS as Record<string, OpDef>)[op];   // total: undefined, never a throw
```

- Today `params` is an ordered array: `land.ts` fills uniforms in params order (`land.ts:169`), and the shaders read `uV[i]` by index. Keep the order explicit: `params` as an object whose key order is the uniform order, plus a test that asserts the order equals today's.
- `with: Land[]` for every merge needs D2. Until Shawn decides, type both forms: `with: Land` on binary merges and `lands: Land[]` on union.
- `config.parse` checks a land against this type: unknown op → note and drop; wrong type → note and default. That fixes E1, E9 and E10 at the one boundary.

### migrate.ts

An ES module of pure steps over plain JSON. The old versions are only ever read, never written, so they are typed as `Json` going in and the v7 `Raw` coming out. No casts.

```ts
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Notes = string[];
const STEPS: Record<number, (c: JsonObject, notes: Notes) => JsonObject> = {
  0: fromUnits /* -> 2 */, 2: toV3, 3: toV4, 4: toV5, 5: toV6, 6: toV7 /* journey reset, today in config.ts:69 */,
};
export function migrate(c: JsonObject, notes: Notes): JsonObject { let v = version(c); while (STEPS[v]) { c = STEPS[v](c, notes); v = version(c); } return c; }
```

- One `walkLand(land, f)` replaces the five copies of the `land(list)` / `step(st)` recursion (`migrate.js:16-21,70-75,89-94,121-126` and `config.ts:24-29`).
- `LENGTHS` comes from `language.ts` (the params marked as lengths): D17.
- Notes are passed through every step (E4).
- The journey reset moves from `config.ts:69` into the v6→v7 step, where it belongs.
- Delete `migrate.d.ts`, `language.d.ts` and the build plugin (`scripts/phylomorph.ts:164-175`).

### Safety net (pixel-identical by construction)

Two golden tests, both written before the conversion and run after it:

- every archived template (`archive/terrain-v1/templates.js`, which the smoke already reads) and every preset, through the old and new `migrate` + `toConfig`, must give deep-equal JSON;
- through `compile`, they must give equal GLSL text and uniform values.

Equal text and values give equal pixels.

The nine `@ts-nocheck` sky files (T9) are a separate, later job. Type their exports only (`resolveWeather`, `resolveCelestial`, the presets, `celestialLights`, the ephemeris functions) with a hand-written `sky/types.ts`, and leave the bodies as the library wrote them. That ends T3 and the `any` at `skystate.ts:10-13` and `sun.ts:26`.

---

## 4. The ranked change list

Each batch leaves the page pixel-identical and passing `npm run quick` and `npm run check`, unless marked. **[S]** means Shawn decides. "Visible" means a user sees or does something different.

| # | change | buys | risks | size | visible |
|---|---|---|---|---|---|
| **Batch 0: make "identical" checkable** |||||
| 0.1 | one clock: `particles.ts:56` and `veil.ts:70` read the frame's clock; `sky.ts:250` `water().t` deleted (G7, X8) | reproducible rain; the plan's one clock | rain's phase shifts once (statistically the same: check one rain shot by eye) | S | rain phase only |
| 0.2 | `__clock(t)` hook: pins the clock, `step(0)` | frozen frames | none | S | no |
| 0.3 | `scripts/terrain-same.ts`: build HEAD and the tree into two folders, shot presets × {13 h, 23 h, rain} at a pinned clock, report the max pixel difference (must be 0); in `npm run check` | every later batch proved | about 20 s more in check (budget 2 min, fine) | S | no |
| **Batch 1: hygiene, nothing changes** |||||
| 1.1 | `biome.json:12-13`: drop the stale exclusions; format the two JS files and the .d.ts; fix the 3 lint errors in `migrate.js` (E5, X10, C1) | the page is checked again | none | S | no |
| 1.2 | delete dead code X1-X9, X11 | less surface | none (unused) | S | no |
| 1.3 | one `math.ts`: `rngOf`, `wrapDeg`, `mod`, easings, `R_EARTH`, `smooth01`, `TOUCH`; one `FULLSCREEN` VS in `gl.ts`; one `encodeSrgb`; one `stamp` (D1-D4, D8-D11, D18, D19) | 11 duplications gone | a moved constant's precision: diff 0 by 0.3 | S | no |
| 1.4 | `?v=` stamp on `main.js` (E14); `deleteProgram` for replaced land programs (E15) | no stale bundles; no leak | none | S | no |
| **Batch 2: errors said, not swallowed** |||||
| 2.1 | E1: `land.ts` looks up the op before `resolve`; an unknown op is "unknown step X: passed through" | a bad link no longer kills the page | none | S | only for broken links (they work now) |
| 2.2 | E4: notes through `migrate`; E6, E7, E9, E10, E11: a note at each fallback | silent fallbacks said | more notes in Messages | S | Messages only |
| 2.3 | E8: `say()` before the body queues until the body exists; E13: a restored context says Reload in the bar | | | S | the context-restore case only |
| **Batch 3: JS to TS** |||||
| 3.1 | goldens first (section 3): migrate over templates and presets; compile text and values | the conversion proved | none | S | no |
| 3.2 | `language.ts` (literal metres, derived `Step` union, total `opOf`); delete `language.d.ts` (T7, X5, D17) | the language typed | the param order: asserted by test | M | no |
| 3.3 | `migrate.ts` (an ES module, pure steps, one `walkLand`, notes); delete `migrate.d.ts` and the build plugin (T8) | no regex build hack | the goldens catch drift | M | no |
| 3.4 | `config.parse` as the one validator: `Config.land: Land`, `Config.sky: Sky`; remove `as never` (T1, T2, T10) | types end to end | a cascade of compile errors to fix (that is the point) | M | no |
| **Batch 4: the frame, cheaper (pixel-identical frames, fewer of them)** |||||
| 4.1 | `setConfig` marks dirty only and never draws (P1). The "Building..." path keeps its painted frame: `apply` already waits for a rAF | 26% fewer draws while the journey drifts | the first frame comes one rAF later (16 ms) | S | no |
| 4.2 | light and weather computed in `set()`, not per frame or tick (P3); diff parts by reference with a version counter instead of JSON (P13) | less JS per frame | none | S | no |
| 4.3 | sampler units and band constants set once at link; `locations` hoisted out of `particles.run` (P7, P8); no per-frame records (P9) | less JS per frame | none | S | no |
| 4.4 | from Above: no sky pass, keep the cube (P5) | a sky pass saved per frame from Above | the cube must still update: test the time strip from Above | S | no |
| 4.5 | `look()` repaints only the instruments whose inputs changed; the sheet refreshes only rows of changed parts (P10, P14, P2) | less work per drag and glide | a stale row: the tour checks it | M | no |
| 4.6 | survey read as RED (P11) | 1 MB → 256 KB | `readPixels` RED/FLOAT support: query `IMPLEMENTATION_COLOR_READ_FORMAT` first, fall back to RGBA | S | no |
| **Batch 5: structure (internal names, no visible change)** |||||
| 5.1 | one `Frame` record and uniform block: the camera basis, log depth, clock, weather and light (D5, T5, T6, W3, M11) | land, water, fall and veil read one block; 4 hand-offs become 1 | std140 layout bugs; diff 0 by 0.3 | M | no |
| 5.2 | the renderer orchestrates the passes; the mesh no longer owns fall and veil (G1); shade stops rewriting the level textures' state (G2) | boundaries as section 1 | | M | no |
| 5.3 | one `instrument.ts` for compass, strip and tilt: drag, flick (glide or bearing), wheel, keys, aria (D12, W7) | three copies of the input physics become one | feel must not change: same constants, tour steps | M | no |
| 5.4 | renames: `fov` → `zoom` where it means zoom (internal), `resolve` × 3, `Weather` × 2, the sky `band` → `target`, `Tier` → `Knobs`, `chrome` → instruments (W1-W6, W10, W13) | one word, one job | none (internal; the address key `fov` stays until D2) | S | no |
| 5.5 | `problems.install()` called by the page, not at import (G3); hooks only in `page.ts` (G4); the sky renderer takes `{into, probe}` as arguments, not setters (G10) | no action at a distance | | S | no |
| 5.6 | test the pure core: places, scatter, when (C3); terrain programs in `shader-test` (C2) | the core under test | about 1 s in quick | S | no |
| **Batch 6: needs Shawn** |||||
| 6.1 [S] | **D1: one sky defaults table** (E2, E3, D15). The sheet shows what is drawn: bortle 2, meteors 50/min, aurora 50%, visibility 30 km | the sheet tells the truth; touching a slider stops jumping the sky | which default is right is a look decision | S | **yes**: the sheet's numbers |
| 6.2 [S] | **D2: address v8** (section 1): `with: Land[]` for every merge, `zoom` for `fov`, `view`, `when` and `journey` out of `camera`; migrated from v7 | one form to pass lands; one meaning per word | a public contract; old links migrate | M | links read differently; behaviour the same |
| 6.3 [S] | **D3: the Moon slider**: build the plan's coupled Moon (stage 3), or remove the row (X12) | no dead control | | S/M | **yes** |
| 6.4 [S] | **D4: the night drift gate** (P4): drift only with clouds, sea, meteors or aurora. Run the claim test first | up to 15 frames/s of GPU saved on a still, clear night without meteors | if a star layer animates on its own, it freezes | S | possibly (test) |
| 6.5 [S] | **D5: blurred stars only when water is drawn** (P6); measure the split first | up to ~1-2 ms a night frame (unmeasured split) | far water beyond the survey: needs a real visibility test | M | no, if done right |
| 6.6 [S] | **D6: one notice kind** (message bar and toast; W, UI vocabulary) | one kind fewer | a words decision | S | no (same looks) |

**Order:** 0 → 1 → 2 → 3 → 4 → 5 → 6. Each batch is 2-4 commits. Every commit runs `npm run quick`, and from batch 0 on, `terrain-same` reports 0 before it is pushed.

### Claims about Shawn's decisions (meta/terrain-plan.md), tested, not dropped

- "One clock" (7d.2) is not met: G7 counts three more. Batch 0.1 meets it.
- "Kinds (9)" (stage 11): the built UI has more. Toast, page, dot, value button, number field, date button and moon picture are not in the list. Either the list grows (each kind needs its reason) or toast folds into notice (D6) and the rest are controls.
- "Every edit ... goes through apply → setConfig" (11b) is kept. But `setConfig` drawing synchronously contradicts "draw on demand" (stage 10): see P1.
- "Places centre, peak, lakes, above; a tap builds that world" is kept. Above as a string with behaviour in six places (G5) is the cost of "a place is a world", and is worth one `place.kind === 'above'` predicate.
- Peak's second bake (P12) is the plan's own design. It is listed so it stays a known cost, not a removal.

---

## 5. Measurements (headless Chrome, 2026-12-10, default land, tier 0)

| what | desktop | phone (--cpu 4) |
|---|---|---|
| marks: survey / levels / first frame | 182 / 294 / 323 ms | |
| frame ms (`__perf`, median, GPU finished), day / night / rain | 1.8-1.9 / 2.4-3.9 / 2.0 | 1.4 / 3.8 / 3.4 |
| of it, sky pass: day / night / rain | 0.9-1.0 / 2.0-3.4 / 0.8 | 1.1 / 3.3 / 1.6 |
| cube redraw | 2.3-3.8 ms | 2.8-3.9 ms |
| JS per drawn frame (`busyMs/frames`): night / rain | 0.62 / 0.52 ms | 0.72 / 0.69 ms |
| idle frames in 2 s: day / clear night / rain | 0 / 30 / 120 | 0 / 30 / 120 |
| journey driven from rAF for 2 s at night | 154 frames for 122 rAFs | |
| `apply` CPU (journey / time), `look` CPU, `sample` 1 point | 0.4 / 0.5, 0.4, 0.1 ms | |
| GPU memory (`__mem`) | 60.5 MB (shade 26.3, levels 19.8, canvas 9.0, mesh 3.5, sky 1.4) | |
| `npm run quick` | 7.4 s (limit 10 s) | |

The night numbers vary between runs (2.4 and 3.9 ms total in two runs), so use medians of three runs before claiming a night speed-up.

## Decisions (2026-12-10)
Shawn:
- Sky defaults: what is drawn now (Bortle 2, aurora 0.5, meteors on as drawn, 30 km); one source, and the sheet shows it. Superseded for the weather (Shawn, 2026-12-10, later): the default is Clear, and Clear is the greatest visibility, 300 km.
- The Moon slider: build the coupled one (dragging moves the date to the nearest day with that phase, within about half a lunar month).
- Notices: the message bar and the toast become one notice kind (error: red, stays until closed; hint: fades; question: carries its buttons), and every notice shown is also recorded in the Messages log (Shawn: "add all messages to message log as well").
Designer (no visible change, or verified by measurement first):
- Address format v8 (`with` for every merge, `zoom`, `view`/`when` out of `camera`), old versions migrated.
- A still, clear scene stops redrawing; tested against the identity check and the drift, clouds and twinkle.
- The sea's blurred stars drawn only when water is in view; measured first.
Order: batches 0, 1 and 3 (running), then 2, 4, 5, then 6 with the decisions above.
