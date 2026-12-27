# The leaves, made of less

Status: **Shawn said yes, 27 December 2026. Orin has reviewed it; `duration`, `fill`, `repeat = fill` and lengths by chance are built, and `breathing` is no
name the evaluator knows**: it is a score of the library. **Later that day Shawn chose Bell & Silence's rules for all of it,** over Orin's changes. Shawn asked for the special names to go (“start removing them”), and
then to look at the scores of Bell & Silence, whose meaning “was iterated on and worked out intuitively”. That overturned the first draft.

## What Bell & Silence settled

From `bellandsilence`: `src/score/time.ts`, `src/score/kinds.ts` and `DESIGN.md` (“Time”); tried by running its own layout.

| Question | There | Arising before |
|---|---|---|
| What takes time | **A silence** (and a recording). A bell, a text, an image, a breath and a heart take none: each goes on over what follows | The same for bell, breath, heart. Words and practices have lengths of their own |
| A silence's length | exact, between two times by chance, or **fill**: what is left | exact |
| A score's `duration` | **The time the whole is given.** Its silences that fill share it. Inside another score, its place there decides | none |
| `repeat` | once, *up to* n times, or as many as **fit** | n times, or `forever` |
| The end | What closes a score ends at its end: time left over goes before the closing | parts just follow one another |
| Too little time | Said (“needs at least 12 min”), and it can't be played. Nothing is shortened | – |
| Two bells in a row | A second between them | at once |
| Several things at once | – | `together` |

`[bell, silence that fills, bell]` given 600 s rings at 0 and at 600. `[bell]` alone, given 600 s, lasts no time: only a silence can take it up.

## What was wrong in the first draft

It made a silence an empty score with a `duration`, for one round. Bell & Silence says otherwise on both counts, and so does use:

- **A silence is one of the few true pieces.** It is the piece that takes time. It stays.
- **`duration` is the whole's.** That is also what Arising's library says already: “`duration` is how long a part is, whatever the part”.
  Orin accepted the draft, one round included, but was not shown Bell & Silence.
- **Time left over must be seen.** The draft left it as unwritten quiet at the end of a round. There, a person sees it as a silence that fills, and can move it.

## What is proposed instead

1. **A score can be given a time, and a silence can fill.** `score { duration = 20min; contents = [bell {}, silence { duration = fill }, bell {}] }`. Fills share
   what is left equally; what comes after the last of them ends at the end; too little time is refused, saying how much it needs.
2. **Then `repeat = fill`** (as many as fit), and a silence between two times by chance, `duration = 2min..5min`, drawn when it is begun.
3. **Then the first name goes: `breathing`.** *Done.* In Bell & Silence it is not a kind: it is a breath and a silence, `[breath {}, silence { duration = fill }]`. What
   Arising adds is the drop that lays a circle. `attending` is the same breath, with attention resting on things.

Both apps would then speak of time in one way, and a practice made in one could be played in the other.

## The rules: Bell & Silence's

Shawn, 27 December: Bell & Silence's semantics for all. `src/arising/score-laid.js` is its layout (`time.ts`), carried over. 20,000 scores made at random were laid
out by both, and every bell rang at the same time; what one refused, so did the other. Orin had changed six of these rules, and one more had changed by mistake.

1. **What must be there comes first.** Then the repeats, in turn, take whole rounds of what is left. Then the silences that fill share the rest.
   With none, the rest goes before what closes the score, which ends at its end.
2. **`repeat = 5` is up to five,** and `repeat = fill` as many as fit. Where not one fits, it is left out.
3. **In a round of a repeat nothing is left to fill:** a silence that fills takes no time there, and a repeat that fills plays once.
4. **A score inside another takes what its place gives it.** Its own `duration` is for when it is played by itself.
5. **With nothing in it that can take up time, a score ends early.** With too little time for what must be there, it is refused, saying what it needs.
6. **A bell right after a bell waits a second.**
7. **`circle` is a part beside others,** as `breath` is. The breaths beside it lay it, one share on each breath out, for as many whole breaths as
   its round has. With no breath beside it, or under one breath of time, it is refused. When its score is over the circle closes and the drop goes
   home, as a bell rings on. `breathing` is `[breath, circle, silence { duration = count * (inhale + exhale) }]`, written as before.
   **What changed:** the drop comes during the first breath in, not before it, and what follows begins after the last breath, not after the drop has gone home.
   So ten breaths last 100 s in a score, not 121.6. Shawn may want the old times: a silence before and after would give them.

**What Arising adds, and nothing there has:** `together`, `circle`, words and practices with lengths of their own; and a score with no `duration` anywhere, in which
what fills has no end (`forever` is another name for `fill`). What is left out, cut short or never reached is told in the messages, and by the build.

## Reusing a score, there and here

| | Bell & Silence | Arising |
|---|---|---|
| Using one from the library | an instance that follows its original | the same: `sit` |
| Changing something on it | only that is its own; the rest follows the original | the same: `sit { duration = 5min }` |
| One made from another, and so on | any depth | the same |
| Undoing a change | Restore | take the line out |
| Changing a part inside | by hand; the list then becomes a copy, whose parts still follow the library's | give the part a name (`part rest = …`) or an `input`; the list stays shared. Otherwise write the list again |
| Adding a part to an inherited list | insert it; the list then becomes a copy | `contents = [contents, bell {}]`: all it had, and a bell. The list stays shared. A list in a list is read in its place |

## `attending` is a score too

*Built, 27 December, after Orin's review.* An attending was three things at once: a breath that is led, a time, and a light that rests on each form in turn. The first two were parts
already. So there is one new part, `attention { on = river }`, and `attending` is a score of the library, written as before:

`[breath {…}, each(count(on), (i) => [attention { on = on[i] }, silence { duration = breaths * (inhale + exhale) }])]`

1. **`attention` is a part beside others:** it takes no time, and rests until the next one, or until its score is over. So the light can stay while a bell rings, or rest for `2min..5min`, or go
   round while a circle is laid.
2. **It follows the scene's one breath,** led or the person's own, so it needs no breath beside it.
3. **What is out of sight keeps its time.** The breath goes on with no light, and the page says why. This is judged when its turn comes, not at the press. With everything out of
   sight an attending still begins, as a breath; before, it did not begin.
4. **A selection takes the light, and the breath goes on.** An attending used to end.
5. **The breath says which it is,** of the whole: “2 of 15”; with no end, only “2”. A breath led with no light and no drop is still only heard.
6. **While attention rests, a bell neither lights nor turns the view.** In general: a part that only uses the light leaves it to one that needs it.
7. Two that rest at once, in `together`, are refused: there is one light.

## `walking` is a score too

*Built, 27 December, after Orin's review.* The part is `footprints { interval }`, which goes on beside others, as a heart does, and `walking` is
`[footprints { interval = interval }, silence { duration = count * interval }]`, written as before. The first draft had one `footfall`, repeated by its score. But each would have had to
know where the last one fell, and lost count in a nested score or while the page slept.

1. **Where and when each falls follows from its number,** along the way one looked as it began. So a pause, a repeat and a page that slept change nothing.
2. **A step on water or in a rock is not laid, and keeps its time.** With none to lay, the page says so once.
3. **They go out by themselves,** after their score is over, as a bell rings on. Let go early, they are put out.
4. **At most 120 are laid,** some 80 m; past that they could hardly be seen, and the page says so. The view is of the middle of the first twelve.
5. **What it cannot say:** steps between `1s..2s`, and two walks at once, as with the breath. `count = 2.5` is three steps, the third cut short of its time.

## What stays

`score`, `silence`, `bell`, `breath`, `heart`, `attention`, `circle` and `footprints` are the pieces. `becoming` is the one transformation. `passing` has a rate and no end, which
`moment` has not. Of the practices, none is known by name any more: `breathing`, `attending` and `walking` are scores that anyone could have written.
