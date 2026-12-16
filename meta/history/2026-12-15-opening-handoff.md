# Landfall, the water and the opening: handoff, 2026-12-15 (evening)

Read first: CLAUDE.md, the memory index, `meta/backlog.md`. The handoff before this one is `2026-12-15-grass-handoff.md`;
its open items (the phone at half speed after 15 to 20 s, step 2 of the rethink) were not worked on here and still stand.

**Live: 66afe3b**, https://phylomorph.healtoletgo.com/landfall/. `main` is pushed and clean (`shot.png` is nobody's).
Every push passed `npm run quick`; the full `npm run check` was not run. **Nothing below has been measured or looked at on
the iPhone by us**; all of it was judged from desktop film and stills.

## What went live, and what Shawn said

| Commit | What | Shawn |
|---|---|---|
| 516a84a, 275070c | The water mirrors the land and shows its bed; nothing is simulated, each place has its own waves (waters.ts, waves.ts, mirror.ts) | "beautiful. I love it" |
| 65c517c, 56cacb8, 27ae52c | "Loading" at once; the world is made a little a frame and lifts out of fog; the sky last | "beautiful fog", then asked for each refinement |
| 286ced3 | The sea takes the sky's colour in the same frame, and reflects far more of it | asked for; no answer yet |
| 58eb205 | The night sky near black between the stars (`glowSeen`, output.ts: 0.014, was 0.14); the land as bright as before | asked for; no answer yet |
| 1e749bc | The fog clears bit by bit, foreground to sky | asked for; no answer yet |
| 66afe3b | The spinner and "Loading" dissolve into the fog | asked for; no answer yet |

The day and night player, the sun and moon's size and the tap that froze the page came earlier in the day (a8e22cf to 2055ca7).

## How the opening works

- **Making the world:** `setWorld(w, true)` and the generator `build` in scene.ts, run by `spine.step(8 ms)` from main.ts. It
  starts every program at once, makes the near ground (`reach` = 30 m), then the rest (`reach` = Infinity).
- **The fog:** `clearingAt(d, far)` in shaders.ts says when the clearing reaches a place, in seconds, by distance plus height in
  the view. Distance alone gave Shawn's "discrete levels": the meadow ends at 100 m and the mountains start at 5 to 9 km.
  `FOG` there holds the numbers: `rise` (overhead against the horizon), `fade` (how long a place takes), `banks` (how far
  thick fog lags), `sky` (when it begins). `FOG_PACE` in scene.ts is the overall speed; `FOG_WAITS` is where the clearing
  slows while the world past 30 m is still being made.
- **The words:** loading.ts copies the page's spinner and text onto a small canvas, the spinner mid-turn; `drawLoading` in
  scene.ts draws it over the frame, carried along a swirl for `LOADING_GOES` = 4 s, then frees the texture.
- The fog's first colour is also the page's `#loading` background (`#c0c6d2`, index.html). Change one, sample the other again.
- `cameraTo`, `hold`, `holdDensity` and the bench clear the fog at once, so tools see the plain scene.

Measured on film (desktop, warm load): the rows of the picture are half clear from 4 s at the bottom to 13 s at the top. The
longest wait between rows is about 1.2 s in the opening view and 1.7 s looking out to sea (between the water and the sky).
Nothing jumps once the loading screen is up (`smooth.py`'s 182 near 60 ms is the page itself appearing): the largest change from one frame to the next is under 1 of 255.

## Open, in order

1. **Shawn's judgement on the phone**: the opening's pace, the dissolve, the sea's reflection, the black night sky.
2. **A first visit was not filmed after 1e749bc.** The clearing slows at `FOG_WAITS` while the far world is made, so on a slow
   first load (the phone took about 11 s once) the near meadow may hang half clear. Film it with `cold`.
3. **The first picture takes about 4.5 s on a cold desktop load** (under 1 s warm). What is left is in the backlog, "The
   opening's last waits": two full sky programs compile before this sky's own.
4. The phone's half speed after 15 to 20 s, from the grass handoff. The water's cost there is unknown too.
5. Offered, not answered: an app icon; the red "last visit stopped" notice is cut off on a phone; small chop near the shore;
   the water's surface rising and falling.

## Tools: `2026-12-15-opening-tools/`

- `film.mjs` films an opening in Chrome, frame by frame. Run `npm run build` first. `F=/abs/dir; node film.mjs warm x $F/a ''
  2500,4500,6500,8500,10500,13000` writes six stills and `aall.json`. For a first visit use `cold <path to cold.js>`, which
  makes every shader compile afresh; the fourth argument is the address's hash (`'#pan=232&tilt=-5'` looks out to sea).
- With `FILMS=$F` set: `rows.py a` says when each row of the picture comes clear (even spacing is the aim), `smooth.py a` the
  largest jumps between frames, `sheet.py a b` puts two films on one sheet.
- "Continuous" needed `rows.py`. `smooth.py` already said there were no jumps while Shawn still saw levels.

## Lessons

- `npm run shot`'s `--js` runs at most 1.5 s after opening: put waits inside the code.
- `npm run quick | tail` hides a failure. Use `set -o pipefail`, or test its exit code before committing.
- In a moving picture, follow the flow back in short steps and gather along it. One big displacement with a few copies
  shows as stripes, and plain noise that isn't centred makes the whole thing jump sideways.

## Worktrees that can go, if Shawn agrees

One at 4e2686f in an older session's scratchpad (`git worktree list`), kept for the phone test in the grass handoff.

## Ledger

The only agent was one `orin` review, already in `meta/tokens.md`. The designer's row for this session is missing: it needs
Shawn's `/usage`.
