# How close Arising is to the vision

One entry a review, newest first, written as [`review.md`](review.md) says. Scores run from 0 to 4. A score that changes
has a probe that shows why. Probes are kept word for word, so that the next review can run them again.

## 2026-12-27 · c3ec9c4b · the seventh entry, with a lean and loud

**The 26th came closer; the 27th mostly polished. More can be said, but it is neither smaller nor faster.** By Bardo, who led that work,
so not a fresh pair of eyes. Scores 1, 2, 2, 2, 2, 2 (before: the same).

- 1, opening: the clearing reads at once, person first, stone second. All of it is still the world. The guided breath no longer opens
  it, and “So are you” is only in the tour. A 2: something of one's own body or mind is there unasked.
- 2, said: “make it rain”, “rain” and “hello” are answered as in the third entry. A person can't be added live. A 3: as before.
- 3, becoming: `ground.hills`, refused last time, begins; but the hill stays, and gold beads spell “home” before it. `sky` is refused.
- 4, meeting: “birch” said at 14 m stands behind the pine, half hidden, untold.
- 5, language: **a lantern stands accepted for the first time,** round and glowing, but only by knowing `high([…])`: the error says “Check the
  arguments of high”. `ember`, written for the scene's stones, worked on a new rock at the first try. Refused: on words, and on bark.
- 6, work: 60 pictures a second, 0 with motion reduced, 1.2 s, 81 programs, 6.2 MB. Low wind no longer stops the picture.

| Number | bf1fedfe | 56f5cd91 (26th) | c3ec9c4b (27th) |
|---|---|---|---|
| Picture, turning at 78°, blades off, this Mac, ms (2 or 3 runs each, in turn) | 4.95 to 4.98 | 5.47 | 5.79 to 5.97 |
| A day's light, ms | 4.65 to 4.92 | 5.18, 5.31 | 5.70 to 5.73 |
| `eval.ts`, lines | 3,304 | | 4,206 |
| Kinds the evaluator lists | 20 | | 22: `stir` and `breath` |
| Graphics lines by hand | 5,395 | | 5,645 |
| Words, estuary + library | 3,207 + 5,154 | | 3,684 + 5,668 |

**About 17% slower, and the cause isn't found:** `rocks` rose from 0.1 to 0.4 ms on the 27th; the 26th's half millisecond is unplaced.
**The growth:** 15,861 lines was mostly the language being copied in from Landfall. Written new, source, scripts and tests: 5,010 added and 2,489
removed on the 26th; 3,457 and 1,049 on the 27th (tour 1,261, person 1,112, bar 824, breath and clearing 260 added). `npm run vision` now counts all of
`src/language`, so its 7,514 can't be held against 4,442.

**In the way:** a matter is said once and drawn by each kind for itself. `PAINTED` (`eval.ts:2852`) lists who can take one; words, a round form and
the seed have paths of their own, and the seed has cracks of its own (`seed.js:260`) beside the language's `cracks`.

**Moves:** 1, no more `seed` (step 3 of the clearing plan): touch, words and growth for any form. Lifts 5 and 2; removes most of `seed.js`,
`growth.js` and `choices.js`, 1,075 lines. First proof: words and touch on a birch's leaves, in one line. Risk: old and new both stay. 2, saying
a part again is its becoming, and stays (the sixth entry's first move, not taken). Lifts 2 and 3. 3, find the 17%, before more is drawn.

**Wild idea, tried, and it works:** you have a body. `part me = person { where = @0°/20cm; facing = 0°; pose = "lotus" }` in the scene, then
look down: your own crossed legs, in the grass, with no new code. Lifts 1. Not tried: the head and shadow in other views, or the one breath
in your own chest. An hour: does a stranger looking down say “that's me”?

**Stop:** the orientation bar, the person's cloth and joints, more cuts of the tour.

**Craft.** Errors DRIFTING, Speed DRIFTING, Size ENTANGLED. Mended since the 26th: added things lost, vanishing messages, the failure bar,
and things said but not drawn, where tried. Still open: sound that stops untold (`sounds.js:84`); motion that fails is only a message
(`mountains.js:331`); the Breathe button's text is written 8 times a second, changed or not (`breathing-words.js:57`). Seen: the aurora ends in
flat, level hems, at the tour's height.

**Probes new here:** `part r = rock { where = @12°/9m; height = 1m; width = 1.4m; matter = ember }`: glows. `part w = words { text = "home"; where =
@5°/9m; matter = rockMatter { glow = 0.8 } }`: refused. `part bb = paperBirch { where = @N/14m; bark = ember }`: refused, roughness. `part lamp =
object { let where = @348°/7m; let height = 60cm; let radius = (y) => high([2cm, 20cm * (1 - y / height)]); let matter = rockMatter { glow = 0.8 } }`:
accepted; not seen in a picture. Not checked: an iPhone, sound, the sliders, the tour but for one moment, a reload.

## 2026-12-26 · bf1fedfe · numbers only

**Not scored: a lean and loud review of the code and of the plan at `/forms/`, not of the experience.** It is
[in the history](history/2026-12-26-lean-and-loud/README.md). Pairs accepted 3 of 5; 3,207 + 5,154 words; 20 names; evaluator 4,442
lines (it was 3,580: plants are now said in the language); opens in 1.1 s; 83 programs; 6.2 MB; 60 pictures a second, 0 with motion
reduced. **In the way:** each mechanism handles each kind of form again, and 27 things said are dropped without a word.

## 2026-12-25 · 03da12b7 · the sixth entry

**Closer: plants join, become and can be said again. But nothing that happens lasts, and a calm evening stops the picture.** By a
fresh Orin. Scores 1, 2, 2, 2, 2, 2 (before: the same).

- 1, opening: the breath now turns with you. Without its caption it is an orange ball, then a ring, over the mountains for some
  40 s. A 2: a stranger calls it breath.
- 2, said: I lived there for 16 lines: dusk, mist, a birch for Anna, her name, stars, dawn, a stone where it stood. `windSpeed =
  1m/s` froze the picture: 1,036 errors, while `say` went on answering. With 3 m/s it played, but the birch was back by dawn. A 3:
  that wish ends as wished.
- 3, becoming: a birch goes, shadow too, and returns within 18 s. `ground.hills` and `sky` are refused. A 3: a hill goes, and what
  became stays.
- 4, meeting: a bare birch stands, last time's test for a 3. But “Anna” at its foot is cut by the trunk, untold. A 3: trees count
  as in the way.
- 5, language: a cone nobody prepared stood, said live. A lantern still wants `max` and `sqrt`; the errors don't offer `high`. A 3:
  as before.
- 6, work: 60 pictures a second, 0 with motion reduced, 1.0 s, 83 programs, 6.3 MB; evaluator 3,580. Adding now holds a picture
  0.14 s at most, not 1.4.

**In the way:** change is split in two. `becoming` transforms, then undoes itself (`becoming.js:546`). `part b = words { … }` turns
a birch into a word for good, but in one cut.

**Moves:** 1, saying a part again is its becoming, and stays. Lifts 2 and 3; removes the going home. Done when `part b = words {
text = "Anna" }` is followed by eye from the birch, and stands after a reload. 2, the evening lasts too: only parts are kept, not
hour or weather (what lasts is Shawn's to settle). Done when one returns to one's own dusk. 3, the breath ends when anything is
said. Done when no ball covers the answer. **Wild idea:** in dreams, text changes when you look away. Let a said thing become while
out of view. An hour: does a stranger, turning back, call it a dream or a fault? **Stop:** more kinds that can be said; polishing
the ball. Astonishing: aurora and stars over the misted birch. To come back for tomorrow: nothing yet.

**Faults:** wind under 1.2 m/s goes negative on the in-breath (`breathing.js:165`, `mountains.js:209`); `room` leaves out plants
(`mountains.js:454`); a becoming turns the view unasked, untold; “Write let … outside it”, then `let` is refused (`eval.ts:2470`);
a said form with `input where` is told “declared twice” (`eval.ts:617`); no line removes a thing; “in other words” doesn't say whose.

**Probes new here:** `weather { windSpeed = 1m/s }` during the breath. `part b = words { text = "birch"; height = 3m }` over a birch.
`object { let where = @12°/9m; let height = 2m; let radius = (y) => 0.3m * (1 - y / height) + 0.02m; let matter = mossStone }`:
stands. `breathing { count = 0 }`: refused. Not checked: a real phone, sound, bench, a reload, Remove.

## 2026-12-25 · 23607f4d · the fifth entry

**Slightly closer: said things now join, last and become. The opening gained an animated guide, not a body.** By a fresh
Orin. Scores 1, 2, 2, 2, 2, 2 (before: 1, 2, 2, 1, 2, 2).

- 1, opening: a flat orange ball covers “here”, and only a caption says it is breath. Turn away and the ball stays behind
  while the caption follows. A 2: it stays with you, and reads without the caption.
- 2, said: a memory is named, stands after a reload and becomes stars. It can't be changed. A 3: an unprepared wish works,
  and a said thing can be changed.
- 3, becoming: a birch still makes gold beads; `goneFrom` knows only rocks, words and the river. A 3: a tree goes too, with
  its shadow.
- 4, meeting (1 → 2): “in rock” is answered “in something round”. A 3: a bare birch stands. Today it is refused for height,
  then crownWidth, then crownBase.
- 5, language: a lantern is still refused, for want of `max`. A 3: it can be written from the errors alone.
- 6, work: 60 pictures a second, 0 with motion reduced, 1.1 s, 83 programs, 6.3 MB. Evaluator 3,526 to 3,580 lines. **“A line
  takes 0.2 s” (3c93c7f7) isn't what one sees:** adding froze the picture 0.6 to 1.4 s.

**In the way:** only words and rocks can change while it runs, so plants can't be said or leave.

**Moves:** 1, plants take the path rocks take, both ways, first with sizes in the prelude. Done when `part b = paperBirch {}`
stands, and `becoming { from = b; to = stars }` leaves neither tree nor shadow. 2, a form may belong to the view, the breath
first. Done when, after `view { pan = 100° }`, the breath is still before you with no visible caption, and screen readers still
hear it. 3, said things can be changed. Done when “remember” becomes “we swam here” in place, under the same name, after a
reload too. **Wild idea:** draw no breath; grass and light lean with it. Yes if a stranger, untold, breathes along. **Stop:**
building to a review's wording; more features for words. Four rounds in, no agent has lived in the scene.

**Faults:** errors from added things reach the caller without `help` (`saying.js:161`); `processes.js:151` still says “becoming
began.” beside the new answer; `npm run vision -- --try` accepts a birch in the river, for it never runs the meeting check;
words placed half lost in grass, and the answer didn't say so; “rain” is asked if it means “plain”; `matter = matter(…)` in a said
line: “a matter cannot be called”.

**Probes new here:** `view { pan = 100°; tilt = 0°; fov = 50° }` during the opening breath: the caption only. `part b = paperBirch {
where = @N/14m }`: refused for three sizes in turn. `memory { text = "changed" }`: adds a second, “in other words”. `part second =
words { text = "again" }`, timing pictures: a gap of 1.4 s. Not checked: a phone, sound, `npm run bench`, the snow shadow, Remove.

## 2026-12-25 · d2a40e60 · the fourth entry

**Closer, in what can be said and in one becoming. Ideas 1, 4 and 6 stand still.** Two rounds went to one kind of thing:
words. By a fresh Orin. Scores 1, 2, 2, 1, 2, 2 (before: 1, 1, 2, 1, 2, 2).

- 1, opening: “here” comes from the mind, but reads as grey signage behind a pine. Nothing comes from the body. A line of
  code still lies over the picture. A 2: something from the body arises unasked, written in the scene.
- 2, said (1 → 2): a memory is placed by saying it, and the answer says where. A 3: “make it rain” gets a useful answer;
  what was said can be named, changed and removed.
- 3, becoming: three stones nobody paired became one solid “home”. Eleven became gold beads, as did a birch. A 3: a tree
  goes too, with its shadow.
- 4, meeting: a birch in mid-river or inside the mushroom is accepted without a word. So are words through the mushroom. A
  2: they settle beside, or you are told.
- 5, language: a lantern is still refused, for want of `max`. A 3: it can be written from the errors alone.
- 6, work: 60 pictures a second, 0 with motion reduced, 1.1 s, 6.3 MB. Worse: programs 78 to 83, graphics lines 5,122 to
  5,398, the evaluator 3,334 to 3,526.

**In the way:** a said thing never joins the scene. It has no name, can't become, and goes on reload.

**Moves:** 1, a said line becomes a part of the scene: `part memory = words { … }` survives a reload, `becoming { from =
memory; to = stars }` takes it, and `mushroom { where = @N/6m }` stands by the same path. 2, one check of what is already
there, for everything placed. 3, something from the body at the opening, from a leaf that exists; done when a stranger names
it from ten seconds of it. **Wild idea:** a word that is only a shadow, which a low sun writes on the grass. **Stop:**
features for words alone, bending for rocks alone, polishing the field.

**Faults:** words with no room left stand on others; a person or a rock isn't counted as in the way; words said after a
`view` stand where one was looking before; over four stones, bending turns to drops untold; “make it rain” is answered “A
document is lets, then one final expression”; “becoming began.” doesn't say what becomes what; keeping a note takes the
refused line out of the history.

**Probes new here:** on a phone, “open”, “listen”, then “we swam here”: the third lands on the first. `words { text = "in
rock"; where = @38°/13m }`: no warning. `becoming { from = rocks.inTheMeadow; to = words { text = "home" } }`: solid letters;
the same from `rocks.byTheRiver` and `ottawa.birchNear`: gold beads. `becoming { from = thought; to = stars }` and `rock {
where = @N/12m }`: refused.

## 2026-12-25 · 4a29a38e · the third entry

**Slightly closer, in becoming and in what can be said. The opening has drifted:** its one new thing is a line of code over
the picture. By a fresh Orin. Scores 1, 1, 2, 1, 2, 2 (before: 1, 1, 1, 1, 2, 2).

- 1, opening: everything comes from the world. Not astonishing, by day or night. A 2: one thing from the mind and one from
  the body arise unasked, written in the scene.
- 2, said: `moment` and `view` work now. “make it rain”, “rain”, “hello” and “make it night” are refused with no line to
  write instead. `words` can't be said. A 2: a memory is placed by saying it, and the answer tells where it is.
- 3, becoming: the river leaves its bed bare. The mushroom goes, but its shadow stays; a tree stays whole. A 3: a tree and
  the sea leave too, with their shadows, and one sees which part becomes which.
- 4, meeting: a birch in mid-river or inside a rock is accepted without a word. A 2: it settles beside, or you are told.
- 5, language: a new form (a lantern) took three tries: no `max`, `min` or `sqrt` for plain numbers, and one wrong advice.
- 6, work: 60 pictures a second, 0 with motion reduced, 78 programs, 6.3 MB, 1.0 s.

**In the way:** a leaf can be said but not placed, a form placed but not said, and words are neither, so no thought can stand
at the opening, and a becoming has no real word to arrive at.

**Moves:** 1, words stand in the scene (`words` with a `where`), in its light and depth. 2, bend a stone into that word, its
shadow with it. 3, a said line may place a form, and the answer says where. **Wild idea:** a word was there all along: the
Eye is fixed, so the flowers can be sown to spell one from it. **Stop:** region rules for what may become, counting pairs,
polishing the field before it can answer “make it rain”.

## 2026-12-25 · since the second entry

**All three moves are made, in their smallest forms, and the wild idea is tried.** Bardo's account, not a review: no scores.

- Move 3: `say` takes any leaf, and a visitor has a field to say it in.
- Move 2 (Codex): the river and the rocks part as their drops leave, and gather as they return. Other things still shed drops.
- Move 1 (Codex, then Bardo): an object with a height and a radius, which may be a formula, is a round thing that stands
  there. The scene's mushroom is two of them. It can be carried, and it can become: `becoming { from = rocks.byTheStones; to =
  words { text = "cap" } }` takes the mushroom away and brings it back. The two old mushroom probes still ask for a form
  that isn't written there.

**The wild idea, tried for an hour: yes.** One compiled program bends a stone into the word “home”, with no drops and no
fade. The stone stretches to the word's box, and the letters come out of it from left to right. At 1179 × 2556 on this Mac,
eight moments took 0.5 to 1.6 ms each; the test asked for under 3. The program builds in 0.2 s, and the word's distances
are worked out from the browser's own letters in 19 ms. In every moment one can see which stone becomes which letter. Not
tried: a phone, a source that isn't already a formula (a tree, the river), the scene's own light and depth.

## 2026-12-25 · d477f0f3 · the second entry

**Slightly closer: in the language and at rest, not in becoming.** Move 3 of the first round served its number more than the
vision. What a visitor opens is still a landscape with an app around it. (Orin's review; Bardo checked the hills, the count
and what stays of the river.)

| Idea | Score | Why |
|---|---|---|
| 1. You are the still point | 1 | By day and by night the opening shows only the world: nothing from the body or the mind. |
| 2. Other voices share it with you | 1 | Only weather can be said. The scene can't tell what is in view. |
| 3. Anything can become anything | 1 | The river stays whole while gold beads spell “home”: a form sheds drops and loses nothing. |
| 4. Say only what matters | 1 | The impossible birch is refused. A birch in the river, or in a rock, is accepted without a word. |
| 5. One tiny language says everything | 1 → 2 | A birch with a bed of ferns and a size, placed twice, worked at the first try. A mushroom still can't be written. |
| 6. Almost no work shows it | 1 → 2 | Motion reduced: 0 pictures at rest, 1 for a change of mist. Untouched, still 60 a second. |

| Number | Before | Now |
|---|---|---|
| Pairs nobody prepared that the language accepts (it was called “can become one another”, which it never measured) | 0 of 5 | 3 of 5 |
| Words that say the estuary (three stones and a leaf more) | 2,974 | 3,028 |
| Lines of the evaluator and parser (worse: regions, and carrying) | 3,158 | 3,334 |
| Names of things in the evaluator's lists | 30 | 30 |
| Graphics lines written by hand | 5,122 | 5,122 |

**Probes**

- All the earlier ones, word for word: the three lines said, the birch and `sun { matter = black }` answer as logged. Both
  mushrooms are still refused.
- `becoming { from = ground.hills; to = words { text = "home" } }`: accepted, and it was the sea that became “home”. Anything
  with a `level` was taken for the sea. Mended: it is refused.
- `arising.say('moment { hour = 21 }')`: “Only weather can be said”
- `arising.say('weather { rain = 0.8 }')`: refused, there is no such input
- `part b = paperBirch { where = @SSW.10111736/42.953m; … }`, in the middle of the river: accepted without a word

**In the way:** still `worldOf` in `src/landfall/form/eval.ts`: a slot for each kind and a drawing by hand for each. Round 1
went around it, and each step added a list of its own of what counts.

**Moves**

1. **A form may give its shape as a formula, and the page compiles it.** Smallest proof: one mushroom by the stones, in ten
   lines of the estuary, with no name for it in the evaluator. Lifts 5, opens 3 and 4.
2. **A becoming takes from its source.** What leaves is gone from it, in the order its drops go. First rocks and the river.
   Each form of the library says where it is, in place of guesses from the names of its inputs. Lifts 3.
3. **`say` takes any leaf the seed can play,** and answers with what changed and what is in view. Lifts 2.

**Wild idea:** no drops. Stone and word are both formulas, and one compiled program bends the first into the second. An
hour's test: stone to “home” at the phone's size. Yes if it takes under 3 ms and a stranger can follow it.

**Stop:** counting accepted pairs as progress; adding leaves to Becoming; adding cases to what may be carried or become.

**Not checked:** a phone, sound, motion beyond stills, `npm run bench`.

## 2026-12-25 · since the first entry

**The first move is made, in its smallest form.** Bardo's own account, not a review: only idea 2 is scored again.

| Idea | Score | Why |
|---|---|---|
| 2. Other voices share it with you | 0 → 1 | A line of weather can be said to the running scene, and it answers. By a call only: no agent lives in the page, and a person has nowhere to say it. |

**Probes** (in the page's console, or `npm run shot -- 'arising/index.html?eye' --js '…'`)

- `await arising.say('weather { mist = 0.9; windSpeed = weather.windSpeed * 2 }')`: changes both, and says from what to what
- `await arising.say('weather { fog = 0.6 }')`: refused, naming the inputs there are
- `await arising.say('view { pan = 3°; tilt = 0°; fov = 20° }')`: refused, “Only weather can be said to a scene so far”

Two of the first entry's probes are now answered as they should be: the birch whose crown starts above its top is refused,
with a height to write, and `sun { matter = black }` says that a sun has no inputs and is written by its name alone.

The first line takes 0.35 s, for the language is fetched then; the next 0.2 ms. Both faults under “Craft” are mended, and
pictures drawn with motion reduced went from 60 a second to 0.

**Moves 2 and 3 are made too, in their smallest forms.** They aren't scored here; the second review does that.

- Move 3: `becoming { from = river; to = words { text = "home" } }`. Anything the build can tell the place of may take part.
  The drops start from the points of it in the picture, so no kind needs code of its own. Pairs nobody prepared: 0 → 3 of 5.
- Move 2: `let stones = object { input where: Place; … }`, put in two places. Everything in it goes along.

**The wild idea, tried for an hour: no, but it points somewhere.** A rock and a mushroom, each a formula of 45 steps, drawn by
marching rays at the phone's size (1179 × 2556) on this Mac, with a list of what each tile of the screen can see:

| | 2 things | 40 things |
|---|---|---|
| One program that reads the formulas as data | 10 ms | 15 ms |
| The same formulas compiled into a program | 1.4 to 3 ms | 1.3 ms |

Reading them at each pixel costs 7 to 11 times as much, so it can't draw the scene. But compiling both took under 0.2 s, a
program is needed for each formula and not for each thing, and forty things cost no more than two. So a new kind of thing
could be a formula in the scene's language that the page compiles, with no code of its own. Not tried: a phone, thin things
such as grass and leaves, shadows, and standing in the scene's own light.

## 2026-12-25 · 1f85c727 · the first entry

**The picture is there. The language, the agent and becoming mostly are not.** Reviewed by Orin; the claims marked ✓ were
checked again by Bardo.

| Idea | Score | Why |
|---|---|---|
| 1. You are the still point | 1 | Everything at the opening comes from the world. Nothing comes from the body or the mind until the seed is pressed. |
| 2. Other voices share it with you | 0 | The evaluator isn't in the page, so nothing can be said to a running scene. |
| 3. Anything can become anything | 1 | Only people and six named things can take part. None of the five pairs nobody prepared is accepted ✓. |
| 4. Say only what matters | 1 | Mistakes are refused with words that say what to write ✓, but some nonsense passes. |
| 5. One tiny language says everything | 1 | A mushroom can't be made, except as a renamed shrub. |
| 6. Almost no work shows it | 1 | Changing the hour rebuilds no land, but with motion reduced it still draws 60 pictures a second ✓. |

| Number (`npm run vision`) | Value |
|---|---|
| Pairs nobody prepared that can become one another | 0 of 5 |
| Words that say the estuary, and its library | 2,974 + 1,458 |
| Names of things in four of the evaluator's lists | 30 |
| Lines of the evaluator and parser | 3,158 |
| Graphics lines written by hand | 5,122 |
| Opening it from disk, until everything stands | 1.0 s |
| Graphics programs built at each opening | 78 |
| Loaded to open it | 6.2 MB |
| Pictures drawn a second, untouched / motion reduced | 60 / 60 |

**Probes** (`npm run vision -- --try`)

- `part m = mushroom { where = @N/30m }`: refused, not defined ✓
- `let mushroom = object { input where: Place; height = 10cm }` and `part m = mushroom { where = @N/30m }`: refused ✓
- `part s = sun { matter = black }`: refused, “Its inputs are (none)”, which doesn't say what to write ✓
- `part b = paperBirch { where = @N/30m; height = 30m; crownWidth = 9m; crownBase = 40m }`, a crown that starts above the
  top of its tree: accepted without a word ✓

**In the way:** `worldOf` (`src/landfall/form/eval.ts:2237`) turns the language into a fixed record when the page is built,
with a place for each kind of thing, each drawn by code of its own. So nothing can be said live, put together freely, or
become something that isn't listed.

**Moves suggested, none taken yet** (they are Shawn's to choose)

1. **Run the evaluator in the page.** Smallest proof: one `weather` line said to the running scene, which answers with what
   changed or with the error. Lifts 2 and 4.
2. **Let a placed object be its parts.** Smallest proof: three rocks as one form, placed twice. Lifts 5 and 4.
3. **Let a becoming take its drops from where a form shows in the picture,** in place of a list of things. Smallest proof:
   the river becomes “home”. Lifts 3.

**Wild idea:** one general graphics program that reads expressions as data, simplified for each tile of the screen, in
place of 78 programs. An hour's test: a rock and a mushroom as formulas, timed at the phone's size.

**Stop:** adding kinds of leaf, pairs of becomings and habits of trees.

**Craft:** Reduce motion doesn't stop the wind from asking for pictures: `moving` never asks `still()`
(`src/arising/mountains.js:443`) ✓. A second meadow is read and never drawn, without a word (`eval.ts:2357`).

**Not checked:** a phone, sound, and motion beyond still pictures.
