# The rest of the viewer: complete list (main at bf1fedfe, 26 December 2026)

Method: files read whole or in the parts named; probes in this folder (count.mjs, dead.mjs, graph.mjs, probe.mjs, time.mjs, cost.mjs). No browser was used, so nothing here was seen on a phone.
"Reading" = follows from the code named, not reproduced. "Probe" = run.

## Lines
src/arising .js/.ts: 25,299; shader strings 4,298; the rest 21,001 (the plan says 21,163). Groups are by file, with three files split by eye (viewer, draw, mountains), so each is good to about 5%.
Outside that count but used by the page: src/sound 2,330 lines in 17 files or so, src/phylomorph/body.ts 744 (fk, skinned), src/landfall/trees.ts and others.
Inside that count but never on the page: grounded, moves, flesh, bearing, turns, limbs (1,261) and ground-cover (242): the build uses them.

## Errors
E1 messages.js:72-77, 28-37. removeRefused takes lines out of `messages`, not out of `seen`; the next same message does splice(indexOf = -1, 1), which deletes the newest line. Probe.
   Path: becoming refused as out of sight -> breathing-words.js:44 message(text) -> saying.js:133 answered() adopts that keyed line -> "keep as a note" (say-field.js:113) -> the same refusal again.
   Fix: seen.delete(one.key) in removeRefused. +1 line and a test.
E2 kept.js:22-39 with saying-parts.js:40. An unreadable list reads as empty and unreadable parts are filtered; the next line added writes that back, over the original. Probe, both cases.
   Consciousness.js:208-218 does it right (refuses to write). Fix: read() gives what it could not read; write keeps those entries, and refuses when the whole is damaged. About +8.
E3 viewer.js:918-940, host.js:34-44. Each repeat of a failure rebuilds the bar with replaceChildren. After a throw in draw, `dirty` stays true and play.js:106 asks again every 120 ms; a GPU validation error can come every frame (draw.js:23). A press whose button is replaced between down and up gives that button no click: Copy and Close can't be used. Reading.
   Fix: with a bar already up, change its text only. +4.
E4 sounds.js:84-88, 159-163. When the browser stops the sound with the page still visible, `stopped` is set and nobody is told; only visibilitychange tries again. resume() that never settles is silent too. Reading; whether iOS resumes by itself is unverified.
   Fix: in onstatechange, when it stops with something sounding, message and resume; retry at the next touch. +5.
E5 eye.js:261-276, 295. The view "Moon" with moons = 0 follows an empty place in the sky. clock.js:46 outOfSight has the words. Reading. Fix: ask it before aiming. +2.
E6 instruments.js:47-52. A saved choice the list doesn't have leaves the list blank, with no word. Reading. Fix: check it is one of the options. +2.
Told too quietly (Messages only, though a failed fetch or a stale build is unexpected by the policy): mountains.js:349 motion.bin; bodies.js:239 and bodies.js:254 motion made for other ground or another build. The person then stands still for the whole visit. Fix: fail(). 0 lines.
Hang risk: viewer.js:772 awaits runtime.show with no limit; words.js:345 builds a pipeline inside it. If that never settles, saying.js:89-99 queues every later line for ever, with the field "asking". Reading. Fix: waitFor. 0 lines.

Legitimate, checked:
- host.js:62-63 catches every unhandled rejection and error, so the `void` calls (consciousness.js:87, eye.js:416, sounds.js:149) are loud.
- layers.js:135, 144; sounds.js:97; saying.js:94-97: each error reaches whoever asked.
- added.js:33-37 puts the layers back and says so if it can't. score-playing.js:36-46 ends all, then throws.
- reconnect.js, monitor.js, viewer.js GPU timing, wake lock, clipboard, update check: notes with the error's words.
- fetches: mountains.js:76-91 and instruments.js:191-197 check the status and have a time limit. reading.js and worker.js: worker error, bad message and time limit all handled.
Where errors reach a person: the failure bar (#status), "Review errors" in the menu, a mark on the Consciousness button, Messages, and the copied report.

## Speed
S1 play.js:106. A timer every 120 ms for the page's life: going(), each row, words.tell(). breathing-words.js:57 sets the button's text and :60 a class each time, changed or not; setting textContent replaces the text node. 8 a second with nothing changing. Reading. Fix: run it while something goes on, write only on change. +6.
S2 mountains.js:473-485 with touched.js:14 and choices.js:170. Each layout (up to 8 a second while pictures are drawn, which wind makes nearly always) makes a list of all 13,397 things to find the 1 that answers. 0.23 ms a time in Node on this Mac, about 100 KB of list by arithmetic, near 1 MB a second. Fix: keep the list till what stands changes. +3.
S3 eye.js:455-467, 207-256. While Orient is open, each picture writes the slider's value, aria text, transform and background, though only the wind moved. About 6 writes x 60 a second. Reading. Fix: return when the view is the same object. +2.
S4 reader.js:51-60. The first line said waits for the scene to be read: 1.0 s in Node here (see time.mjs), in a worker, so nothing stutters.
Not a finding: setView's compare costs 3.6 microseconds a call (cost.mjs).
Growth over hours: messages 500, events 36, notes by the person. Nothing found without a bound, but for plants opened from things (layers.js:77), one per thing with a menu.

## Can go now
Dead, by grep over src, scripts, tests, design:
- blade variants: mountains.js:40-72, 575-581; draw.js:477-480; blades.js addVariant, use, limitRings. About 75.
- draw.js:404-405 prepare, evict; runtime.js:56-58 sample, ambient, body. 5.
- exports only used in their own file: bodyWGSL, stageAt, svgIcon, LEAF, meteorAt, RATES, rateName, BUDGET_MS, ROCK_SHADE, validation's describe. No lines, less surface.
Duplicates (a change to one is always a change to the other):
- the scene's values, in seven places: values.js:13-31, validation.js:6-26 and 67-72, motion.js:16-31, viewer.js:105-120, scene-sheet.js:14-41, mountains.js:111-114, index.html:146-177. They already differ: wind goes to 60 m/s in the language and 25 on the slider. One table: about 120.
- icon buttons: viewer.js:865-889 and elements.js:17-32. About 20.
- the way from a bearing and a height: becoming.js:109, attending.js:13. About 10.
Not duplicates: the clock's words (eye.js:21 am/pm, orientation.js:47 spoken, scene-sheet.js:8 24-hour); the two flicks (navigation.js:110, eye.js:115).
With a yes from Shawn: day, pair, headland and mountains frozen as their last working builds: coast.js 59, field.js 144, most of runtime.js 45, branches in draw.js 35, viewer.js 55, scenes and validation 25, `wind` branches in mountains.js 25. About 390, and their Rust.
Tests: none found that tests nothing. The six-line moves tests call tests/moves.js. None covers kept.js, reconnect.js or sounds.js.

## Kinds, by name
Added while running: added.js:17, 26-28; reader.js:80, 86-90, 95-99; drawn.ts:11, 14, 25; mountains.js:506-513; words.js:343, rocks.js:681, plants.js:470.
Touched: touched.js:14, 22, 30, 33, 40; mountains.js:459-470 (water, land, sky apart).
Becoming: becoming.js:158-208 (sun, moon, stars, flowers, circle), 214 words, 261 person, 307 anything shown; leaving 445-458, 526-532, 565-573; mountains.js:222 sun and moon; lengths.js:11, 25.
Attended: attending.js:42 sun and moon, 50 stars, 55 flowers, 67 a view, 74 a person.
In the way: mountains.js:301-310, 497-501; room.js:15.
How to look at it: becoming.js:134, 163, 194, 264, 340; attending.js:48, 53, 65, 72, 88; choices.js:14; seed.js:417; bell, walking.js:161, breathing.js:243; within.frame. 16.
Changed in a score: any value of the world by one way. Of a form only the pose, by name: motion.js:91, 100; score-playing.js:21-23, 157; saying.js:104; owners.js:11; bodies.js:219.
Kept, said again, removed: one way already (kept.js, said-lines.js, saying-parts.js).

## Carry over exactly
- Drag, the spot under the finger: navigation.js:9-29. Which wheel is a mouse's: 38-42, 203. Flick: 4, 107-137. Pinch about its middle: 168-173. Zoom stops: 33-36; zoom-strip.js:53-59.
- Orient's drag and flick: eye.js:105-151.
- A person always wins: owners.js:15-42; viewer.js:231-235; motion.js:52-55, 111-115.
- How values travel: motion.js:16-31.
- Breath: breathing.js:43-76, 153-213; breath-sound.js:35-75. Bell: bell.js step; bell-sound.js:30-54 (given 90 s ahead). iPhone's silent switch and first touch: sounds.js:13-62.
- Score: score.js:113-159, 161-204; score-playing.js:131-226.
- People: playback.ts, bodies.js:145-173, follows.js:30-41, all of grounded.ts and moves.ts.
- What a touch finds: touched.js:8-11, 40-48. Room for what is said: room.js:59-78, 94-118.
- Becoming: becoming.js:33-71, 381-408, 554-577; regions.js:42-50.
- One picture ahead only with room: viewer.js:267-269, 309-317.
- Lost GPU, once a minute: reconnect.js. Seconds counted awake: messages.js:111-126.
