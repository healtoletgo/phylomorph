# Landfall lighting handoff, 2026-12-15 (afternoon)

Everything is pushed; `main` was at 513d989 before this file. Start at `meta/backlog.md`, then `meta/design/lighting.md`.

## Done this session
- **Codex's eight commits reviewed.** Kept, with one fix (c7c07a9): `rockSlope` 32° to 52°, as the true slope had turned the near hills to rock. Also the bald disc under the eye. The "Rolling grass hills" dome stays a cliff (Shawn likes it).
- **Land shadows and one light sum** (922b9c3): `src/landfall/shadow.ts`, `SHADOW` and `lightOn()` in shaders.ts. Benched on the phone: no slower as a whole.
- **Cloud shadows** (5731659): read inside `shadowAt()`; the map slides with the wind between makes; cumulus 0.12 to 0.28.
- **Night like Hollywood midnight** (9bbac2a): `NIGHT_GLOW`, `NIGHT_FLOOR`, `MOONLIGHT` in sky/sun.ts; `glowSeen()` in output.ts; `byNight()` in shaders.ts (colour fades by each place's own brightness).
- **The trail tells a stall from a closed tab** (513d989), and the report gives the shader compile time.

## Waiting on Shawn
- The look on the phone: full moon (June 30, 12:30 am), no moon (June 15, 12:30 am), cloud shadows near noon, and whether 0.28 is too cloudy.
- A phone bench of the cloud shadows and night (desktop cost is level; the phone is not measured).
- The next stop report, if any: it now says "the page itself ran on" (GPU or browser stopped giving frames) or "nothing of the page ran".
- `/usage` for this session: only its first part ($3.47) is in meta/tokens.md.

## Next, in order
1. The slow first load of a new build on the phone (about 11 s): read "ms compiling" in his next report, then compile in parallel.
2. Lighting step 4: a linear cube, SH ambient, AO per place. It fixes the navy-blue shaded rock by day.
3. The warm phone's sustained frame: the meadow's volume is about half of a still frame at 60°.
4. Lights on the land (lamps, fires): needs a design; `byNight()` is ready.

## Good to know
- Throttling is part of the target: never ask for a cool phone; compare the same bench lines between runs.
- Moon dates for checks: 2026-06-30 full, 2026-06-15 none. Sun overhead: `__when({time: 12, lat: 23.4})`.
- The moon casts land shadows, not cloud shadows.
- A black page in a shot: read `window.__messages`.
- `shot.png` in the root is untracked, left from an earlier session; nobody has claimed it.
