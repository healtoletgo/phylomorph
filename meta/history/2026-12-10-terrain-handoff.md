# Terrain handoff, 2026-12-10

The rewrite (terrain2) is now **the** Terrain page: `src/phylomorph/terrain/`, served at `/terrain/`; `/terrain2/` redirects (hash kept, query dropped); the first page is in `archive/terrain-v1/`. Shawn only cares about this page for now.

## Read first
- `meta/terrain-plan.md`: decisions, stage by stage (real stars, journey, strip, sheet).
- `meta/terrain-audit.md`: Orin's from-scratch design, 119 defects, batches 0 to 5 done, "Decisions" at the end.
- `meta/terrain-detail-design.md`: Orin's (Fable) progressive-detail design (footprint, scales, octave, resolved, relief), its stages, and "Decided" (Shawn's answers).
- `meta/spatial-detail-notes.md`: Shawn's notes that started the detail wave.
- Global `~/.claude/CLAUDE.md`, new section "Errors: nothing swallowed, nothing hidden" (Shawn holds it as absolute). `~/.claude/agents/builder.md` now requires builders to stop their background loops, servers and browsers before reporting.

## Checks
- `npm run quick`: the gate, a hard 10 s limit, run by the pre-push hook. Typecheck, lint, tests, and one headless Chrome: smoke over every page (errors, console, Chrome log, 404s, blank canvases, the page's Messages log), shader compile, and a terrain tour whose skipped steps go first next run.
- `npm run check`: the full check (about 60 s), not blocking. It includes `terrain-same`, a pixel-identity check over 10 views (0 pixels of tolerance; baseline in `tests/terrain-same/`). Its status goes to `.check-status`, and the pre-push warns when it is red or stale.
- Every Chrome is started on port 0, its port read by `portOf` (scripts/browser.ts). The random ports collided, and that was the identity flake.
- If the gate times out, look for leftover test Chromes and check loops first (`pgrep -f phylomorph-chrome-`). They loaded the machine to 80 today.

## What landed today (all live)
- **Messages and notices:** one log kept on the device (counted repeats with first and last time; the previous session below a divider); one toast holding many lines (errors red and pinned; one copy and one ×; the longest timeout, reset on each message; it scrolls; a handle withdraws only its own line); copy on every notice gives the full report; every notice is also logged.
- **No silent failures:** every catch reports; uniform misspellings are errors; GL errors are polled; console output is captured; NaN guards; the frame loop survives a throw.
- **The sheet:** each page carries its own header and slides whole, and it reopens at the top. The top page has Sky, Land, Messages and About. About has the brand, words, version and commit, licence and credits, and Debug: Change place, Run bench, Copy report. The eye is always at the centre.
- **Sky:** real stars, crisp (full-resolution points); the Milky Way, grain and meteor radiants turn with the sky; moonless land lit by the sky's own night light; city light on cloud undersides; one source of sky defaults; the Moon slider moves the date.
- **Journey:** a loop of about 300 ly through the Sun in the galactic plane, as the strip's third mode (date, time, journey). A flick spins it on a bearing; tap home (or Home / H) to glide back; ticks every ly, a number every 10 ly; its icon when compact.
- **Lands:** three presets in `lands.ts`: hill in the middle of mountains (default), of an ocean, of a plain.
- **Code:** no JavaScript left (language.ts, migrate.ts typed); address format v8; frame.ts, instrument.ts; a still scene draws no frames; one frame per change.
- **Detail stage 1:** `footprint` is one word, with `resolved()` in GLSL and TypeScript. The water fade by footprint was tried and dropped: it looked worse and saved nothing.
- **Detail stage 2:** four fine levels under the eye (0.49 to 0.06 m) from the land's last steps; an inner mesh band; shadows cross level edges; sub-texel blur and round are the identity.
- **Governor:** five tiers up to the device's dpr; it climbs by probing when frames hold (no timer: intervals), and steps back on misses. Off-view mesh wedges are culled (279k to 137k triangles).

## Shawn's iPhone (bench, 2026-12-10 1:17pm)
- Tier 1 (2x) holds by day.
- At night tiers 0 and 1 miss (interval p90 21 to 22 ms): the night sky is 7 ms at 2x and 3x.
- Land is 1.1 to 1.5 ms, vertex-bound, under its 3 ms budget.
- Memory is 40.6 MB.
- Climbing is not yet seen in a session: the bench pins tiers, so check Messages for "tier" moves after normal use.

## Running at handoff
- A builder making the night sky cheap at high dpr (the `starGrain` full-screen pass, split timings in the bench). Merge it, then ask Shawn for one more bench run.

## Next
- **Detail stage 3:** a `rock` op (10 cm to 1 m), baked into the fine levels. Shawn decides its name, values and look. The near ground now reads as miniature mountains (noise); rock gives it ground character.
- **Stage 4:** relief (the unresolved bumps as shading) and at most two fragment octaves, dropped first by the governor. Shawn decides how relief shades.
- **Stage 5:** colour. Shawn decides its source first.
- **Audit leftovers (M):** typed arrays for per-frame numbers, one std140 uniform block, modeful functions, a few words, shader-test tests, the `@ts-nocheck` sky files.

## Open questions for Shawn
- The default sky reads "Custom" (30 km against Clear's 45 km): make Clear 30 km, or give the default its own preset?
- Clear city nights: a broad grey-orange dome glow, which would also light the land a little, or as now?
