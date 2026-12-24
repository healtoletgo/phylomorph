# Arising reliability handoff · 24 December 2026

Shawn asked to apply all ten findings from the Lean and Loud review of 42f0b976 and publish small verified increments. Check git log and status before resuming. Leave unrelated Landfall captures alone. Each push runs quick. Shawn checks Pages. No stored opening picture, fabricated measurements or automatic reload over a draft.

## Checkpoints

- Findings 9 and 10. Moved the seat to 6° at 19.5 m. Full startup log clear of rock warnings, visible in 390×844 at 3× and 1688×780, 13 grounding tests passed. Added the documented world scores input. In-memory compilation with no scores, scores and part scores yielded seven prelude entries plus 0, 1 and 1 local entries respectively.

## Remaining at first checkpoint

- 1 and 5. Serialize note inserts and deletions across tabs, preserve invalid rows and drafts. An ISO time passed validation then crashed the timeline, followed by a second exception in the early furnishing callback.
- 3 and 8. Cover entry script failure and stalled assets or plant workers. Holding things.json used to show ready despite no people. Keep controls usable and distinguish first frame from scene completion.
- 4. Stop must release the benchmark even during setup or a pending GPU wait. Keep late work away from subsequent frames.
- 7. A missing timing result disabled further samples silently. Report delayed ticks after recovery. Scheduling must be independent of the widget.
- 2 and 6. Scores must use authored time even with motion. Check noon → passing 3600× → silence 5 s → midnight, and midnight → attending to stars. A repeating 0.1 s silence took 1193 ms to catch up after 3 h and overflowed the argument stack after 4 h.

The original device freeze has no confirmed single cause. The review probes use disposable Chrome profiles and a controlled score clock. The review itself is [2026-12-24-lean-and-loud-codex.md](2026-12-24-lean-and-loud-codex.md).

### Notes and entry recovery

- beb17bd0 is the scene and language checkpoint. Findings 1, 5 and 8 follow. Browser probe read the ISO fixture, preserved a malformed row and another writer’s note on save and delete, then kept the draft when a quota failure was injected. Writes use a per-world Web Lock with a three-second wait limit. Browsers without locks can read but cannot safely write. A missing host module returned an error with a working Reload control.
- Next are benchmark cancellation, readiness, GPU timing and score playback. Viewer now hooks furnishing after play exists. The benchmark worker changed eye-test.js and the score worker owns playback. Do not stage either until integrated.

### Benchmark

- 908b0a50 contains the note and module fixes. Finding 4 follows. Stop now releases controls during setup and while waiting for GPU work. The renderer waits for an interrupted run to restore its switches and drain before drawing. A hung GPU remains visible in diagnostics, with manual reload available.
- In Chrome, holding things.json and pressing Stop restored the menu and Reset by the 52 ms check. Holding a timed read during a row produced zero new submissions during quarantine and 37 after release. Abort fixtures covered setup, animation frame, observation and probe. The entry code must leave the monitor stage alone after a successful auto-run.

### Score playback, readiness and GPU timing (Bardo, taking over from Codex in the evening)

- Codex stopped at 17:37 on its usage limit with findings 2, 3, 6 and 7 uncommitted. All ten findings are now in.
- 2 and 6. The gate had refused the score work for unbounded steps; the rewrite after that was never checked. It holds: up to 2,000 parts a round and four hours asleep, no step over 1 ms (Node). tests/score-day.test.js plays both midnight fixtures through play.js, in motion and still, and the four-hour sleep. On a1a90755 it fails as the review said: 17:00 for midnight, the stars told 12, and the stack overflowing.
- 3. In Chrome: things.json held gives "Still waiting for things.json", 290 pictures drawn and no "ready" until it came; a 503 is named in the problems; four plant workers that never answer are ended at 30 s and named, with the menu usable.
- 7. One timing read held: 181 further pictures, 24 reads, the wait named, and a 1.45 s block told afterwards.
- `waitFor` counts seconds the page was awake, not the clock: a phone locked during a load would have come back to a false "Timed out".
- Still open: the freeze on the phone that began this has no confirmed cause, and none of it has been tried on the phone.
