> The review Codex wrote on 24 December 2026, word for word. All ten findings were fixed the same day: 9 and 10 in beb17bd0, 1, 5 and 8 in 908b0a50, 4 in a1a90755, 2 and 6 in f9f8a19d, 3 and 7 in 67bb9462. What was checked is in [the handoff](2026-12-24-arising-reliability.md). Paths and line numbers are those of 42f0b976.

# Arising • Lean and Loud • 42f0b976

**Hold feature work.** Errors are ENTANGLED. Speed is DRIFTING on resume. Size is DRIFTING. The largest design defect is one fact having several owners. Displayed time changes what a score means. The viewer declares readiness before the world arrives. The monitor decides when a GPU reading expires, and that decision also changes how many frames the renderer will queue.

Read-only review of Arising with targeted checks of the scene compiler and Rust boundary. Browser probes used the local build in disposable Chrome profiles. Timing tests used Node 24.5.0 and controlled elapsed time. No claim of reproducing the original device freeze, measuring iPhone frame cost or auditing every shader. The earlier smoke test blind spot is fixed at scripts/smoke.ts:456–515. The gate checks reported problems and awaits furnishing. A normal run cannot establish what happens when a promise stays pending.

## Findings in order of user impact

Line estimates below describe implementation changes, excluding regression checks. They are planning estimates. Paths without a directory are under src/arising.

1. **Errors • A successful save can erase another note.** consciousness.js:288–297,307–321,346–364. Simulated a second tab writing a valid note and delivering its storage event after the first tab loaded. Saved through the first tab’s composer. Storage contained only the first tab’s note. The UI confirmed success. Deletion uses the same stale array. Serialize changes per world, read inside the transaction and apply a single ID-based insert or delete. A storage listener alone leaves a race. Keep the draft on conflict. Estimate −12/+30.

2. **Errors and architecture • Motion changes the meaning of authored time.** score-playing.js:114,138–142, play.js:47–49, passing.js:64–67,87–96, motion.js:59–68, attending.js:50–52, clock.js:33–35. Controlled-clock playback from noon with passing at 3600×, five seconds of silence and a final midnight moment ended at 17:00 with motion and 00:00 with Still. The expired passing overwrote the final moment. A midnight moment immediately followed by attending to stars supplied hour 12 and aim 0, so the stars were skipped only with motion. End expired parts first. Apply the authored state once and evaluate the next part against it. Only the display interpolates. Estimate −6/+15.

3. **Errors • The page declares an incomplete world ready.** mountains.js:74–92,118,276–301,415, viewer.js:346–358,709–712,740, host.js:106–110. Held only things.json pending. After 2.4 seconds Chrome reported 200 submissions, shownAt() still null, a ready message, blank status, no wait indicator and no problem. A worker that never answers also has no deadline at worker.js:6–19. Distinguish first interactive frame from visible scene completion. Track outstanding dependencies by name, expose waits after one second, bound retries and terminate abandoned workers. Keep drawing available layers. Estimate −12/+32.

4. **Errors • Stop can leave the controls locked indefinitely.** viewer.js:638–675,692–705, eye-test.js:232–243,319–326. During the same stalled load, started the benchmark and pressed Stop. Two seconds later the menu was inert, Reset disabled and the benchmark still starting. The signal is checked between rows, after setup. Even normal cancellation reaches later one-second observation loops. Let the benchmark relinquish UI ownership on cancellation. Stop waiting for shared preparation without cancelling the scene. Quarantine unfinished GPU work before resuming submissions, and offer recovery if it cannot drain. Estimate −15/+30.

5. **Errors • A saved note can prevent startup and hide the first cause.** consciousness.js:95–96,287–301,368–375, viewer.js:346–352,368–382. A synthetic note with time "2026-12-23T00:00:00Z" passes the Date check. Intl formatting then throws Invalid time value. The delayed furnishing callback touches play before initialization, replacing the visible error with a ReferenceError. The viewer never became ready. This tests malformed or migrated data. Current saves use numeric times. Normalize once at the storage boundary, isolate unreadable notes without overwriting their originals, attach callbacks after their dependencies exist. Estimate −10/+15.

6. **Speed and errors • Resuming a score can block the UI and terminate playback.** score.js:193–199, score-playing.js:130–142, processes.js:42–55. Ran createScorePlayer with createSilence, repeat forever and duration 0.1 s. Called step at time zero and again after advancing the clock. One update took 159 ms after 1 h, 574 ms after 2 h and 1,193 ms after 3 h. At 4 h spreading the generator as arguments threw RangeError at line 134. The process boundary catches the error and ends that process. This is an accepted stress case. The built-in recurring bell has a much longer interval. Seek directly to the current round, account for missed actions without replaying every silence, and partition upcoming work in one bounded pass. Estimate −7/+20.

7. **Errors and architecture • The monitor can go blind while drawing continues.** viewer.js:196–213,288–290,313, monitor.js:22–49,69–77. Held the return of one timing read pending after the real GPU work finished. Over 1.8 seconds there were 109 further submissions, one timing request, a blank GPU result and no explanation. gpuBusy clears only on settlement. Separately, a synthetic 1.15 s main-thread block left no diagnostic after recovery. A timer on that thread cannot run during the block. Record late ticks after recovery, distinguish missing timing from stalled rendering and retire delayed reads safely. Share timestamped samples between the renderer and widget. The widget should not own scheduling policy. Estimate −20/+30.

8. **Errors • Startup has an earlier blind spot.** index.html:326–327, host.js:1–8,100–105, instruments.js:127–129. Source trace only. If the host module or a static dependency never loads, the code responsible for showing the menu, handling errors and mounting the monitor has not run. Give the HTML a minimal independent load failure and retry path. Estimate −1/+12.

9. **Errors • The new seat fails the scene’s own rock check.** src/landfall/scenes/bellstone-estuary.form:459–461, bodies.js:63–74. Normal startup logged the warning twice. The clearance test gives −0.472 m. It checks bounding widths, so this does not establish visible mesh penetration. My earlier check filtered for failures and missed the warning. A candidate at 6° and 19.5 m clears that test by about 0.36 m. Verify framing, ground contact and the full pose sequence before adopting it. Estimate −1/+1.

10. **Size and language • The compiler recommends syntax it rejects.** src/landfall/prelude.form:407–417, src/landfall/form/eval.ts:1868–1874,2260–2264, meta/design/processes.md:67. The documented world input scores = […] failed with unknown-input. The part spelling worked. An in-memory input scores: List = [] beside views accepted both spellings and preserved all seven prelude entries with the input omitted. Estimate −0/+1.

## What to simplify

Today separate clocks and callbacks infer what the page is doing. A smaller design gives each fact one writer. The scene owns authored state, a score advances that state, the viewer interpolates, and the monitor observes dated measurements and pending operations. Keep the existing score clock, error boundary, pressure math and renderer. Remove the duplicate readiness claims, per-caller guesses at the current hour, and the second scan over due parts. Avoid introducing a general job framework.

**Totals.** Ten findings. Four observed silent failures or omissions are the lost note, incomplete scene reported ready, missing timing read and unrecorded main-thread stall. The other cases include misleading diagnostics, explicit errors and wrong results. About 84 lines of existing logic could be removed, with roughly 186 lines added for protections and corrections. This is not a net line reduction. The goal is fewer independent decisions.

## Reversible rounds

Budget about 45 minutes per commit. Split any round that needs more time.

1. Protect note writes and deletes across tabs. Verify concurrent edits and a full storage quota.
2. Isolate invalid saved notes and order viewer initialization. Verify the ISO fixture and an unreadable record.
3. Make scene readiness truthful. Hold things.json and a worker reply independently, then release each.
4. Make Stop release the benchmark. Exercise setup, row execution and teardown separately.
5. Make score semantics independent of display motion. Compare both clock fixtures with Still on and off.
6. Bound score catch-up. Repeat the four time jumps and verify final state and missed-action counts.
7. Separate timing availability from rendering policy. Hold one timestamp and verify continued drawing and a named diagnostic.
8. Add the early loading fallback. Block the entry module before application code runs.
9. Move the seat in its own scene commit and check all poses.
10. Correct the world input in its own language commit and test omitted and explicit lists.

No design decision is needed to begin. Preserve unsaved work on a stall and offer a manual reload. Never automatically discard a draft to recover the renderer.
