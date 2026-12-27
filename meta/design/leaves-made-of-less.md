# The leaves, made of less

Status: **Shawn said yes, 27 December 2026. Orin has reviewed it; `duration`, `fill`, `repeat = fill` and lengths by chance are built, and `breathing` is no
name the evaluator knows**: it is a score of the library. Shawn asked for the special names to go (“start removing them”), and
then to look at the scores of Bell & Silence, whose meaning “was iterated on and worked out intuitively”. That overturned the first draft.

## What Bell & Silence settled

From `bellandsilence`: `src/score/time.ts`, `src/score/kinds.ts` and `DESIGN.md` (“Time”); tried by running its own layout.

| Question | There | Arising now |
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

## The rules, as Orin settled them

1. `fill` is a value of its own, for a silence's `duration` and a score's `repeat`. `silence {}` says nothing, and is refused.
2. A score's `duration` is for all its rounds. With nothing in it that fills, or too little time, it is refused with what it needs. In `repeat = n`,
   what fills shares each round's time (in Bell & Silence it gets nothing, which here would be a silent nothing).
3. A nested score keeps a `duration` of its own. One without, that has something to fill in it, fills as one silence would.
4. `repeat = 5` is five. `repeat = fill` takes at least one round, then as many as fit, before silences share the rest. With no such silence,
   the rest is quiet after its last round.
5. What fills needs a time from around it. With `together`, each part has all of it. `passing`, `heart` and `breath` end with a score that has a time;
   a bell rings on.
6. `2min..5min` is drawn anew each round, from one seed for each playing. Whether it fits is checked with the silences at their longest. A score's
   own `duration` may be drawn too.
7. **`circle` is a part beside others,** as `breath` is. The breaths beside it lay it, one share on each breath out, for as many whole breaths as
   its round has. With no breath beside it, or under one breath of time, it is refused. When its score is over the circle closes and the drop goes
   home, as a bell rings on. `breathing` is `[breath, circle, silence { duration = count * (inhale + exhale) }]`, written as before.
   **What changed:** the drop comes during the first breath in, not before it, and what follows begins after the last breath, not after the drop has gone home.
   So ten breaths last 100 s in a score, not 121.6. Shawn may want the old times: a silence before and after would give them.
8. Two bells in a row sound at once: write the second between them.

## What stays

`score`, `silence`, `bell`, `breath` and `heart` are the pieces. `becoming` is the one transformation. `passing` has a rate and no end, which `moment` has not.
`walking` could be a repeated score, once one footprint is a thing.
