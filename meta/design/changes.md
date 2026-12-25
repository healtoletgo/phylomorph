# A change is the thing itself, written with what differs

*Reviewed by Orin, who asked for the changes under “From the review”; step 1 is built. 2026-12-25, for the first of four steps Shawn asked for: the same scene and the same capabilities, from a smaller
language and a more general kernel. The look and the performance stay as they are or get better.*

## The four steps

1. **Scores are the only way things happen over time.** The yoga is a score. (This page.)
2. **One way to change something.** The seven leaves that only set values (`moment`, `weather`, `growth`, `sky`, `look`, `body`, and a
   person's pose from step 1) become one mechanism, and typing a line uses it too.
3. **Anything can respond to touch.** `seed` and `shoot` stop being kinds.
4. **Plants are described in the language.** The kernel stops knowing trees, ferns, shrubs, reeds and four habits by name.

Each step deletes more than it adds, the old way included, and is compared with the picture before it.

## Now

`person` has `poses`, a list of names, and `hold`, one time for them all. The build solves the whole round on the person's own
ground, seconds of work, and the page plays it on a clock of the bodies' own (`bodies.js`). No score plays it, so it can't be
paused, stopped, seen in the conversation, or have a bell in it.

## Proposed

A person has one `pose`, the one they are in:

```
part someone = person { where = @6°/19.5m; facing = 265°; pose = "lotus"; age = 45 }
```

A score changes it. What it plays is the thing's own name and what differs, as `weather { mist = 0.7 }` already is:

```
let keep = (shape, time) => score { contents = [someone { pose = shape }, silence { duration = time }] }
let yoga = score { name = "Yoga"; repeat = forever; contents = [keep("lotus", 16.4s), keep("standing", 10.9s), …] }
playing = [yoga, breathing { name = "Three breaths"; count = 3 }]
```

- **A thing written from one that stands in the world is a change of that thing**, in a list of leaves and in a line you say. One
  written from a library form is a new thing; another like one that stands is a part: `part rock4 = rock3 { where = … }`. In this step
  only a person's `pose` may differ; any other member is refused by name.
- **A change is true at once and has no length**, like every state (processes.md, Time). The body comes to it by the way it knows,
  and is held there till the next change. So `duration` runs from the change, and includes the way there.
- **The body follows.** It goes on round its solved round to the next place with that pose, never backwards and never by a jump. If it
  is behind (it was stopped for a becoming, its moves had not come, movement was off) it doesn't rest at the poses it passes, till
  it has caught up. Pausing or stopping the score lets it finish the move it is on and stay in that pose. Begun again, it
  goes on round to the first.
- **The build gathers the round** from the changes of that person in the scene's scores, in the order they are written, once round. It
  is solved as now. The solver's own rest at each pose is what a hand needs to settle, 1.2 s; the rest of the holding is the score's.
- **Limits, refused with what to write:** a pose that isn't in the longest score they have; a score that gives them less time than the
  way takes (the build rehearses it, and says how much it needs); a pose the body doesn't have.
- **A pose has an owner**, as the hour has. Say `someone { pose = "fold" }` and they fold, and their yoga ends, for you took the pose.
- **Conversation.** Yoga is a row there, with its pose, Pause and Stop. Saying something takes the breath, the light and the view from
  what no one began, so the opening breath ends; the yoga needs none of them and goes on. Escape stops the newest that is yours.
- With movement off, and in a benchmark, the yoga is played all the same, and the body stays where it is till movement returns.

## From the review

- Their breath goes by how long they have lived, and not by where they are in the round, or it would stop in every pose.
- `weather { mist = 0.7 }` in a seed gives all seven values of a weather, the scene's for those left out; said in a line, it keeps them
  as they are now. **Step 2 has to settle which of the two a change means.** If only what is written, "Fair" needs its values.
- Open: a pose is reached only by going round, so “tree” from sitting passes ten poses. Moves solved for each pair would close it.

## Goes

`poses` and `hold` in the prelude, the evaluator and the page; the bodies' own clock for them (`lost`, `due`, `hold`).

## Not in this step

`walking { count; interval }` and `breathing { count; inhale; exhale }` are also small scores with a clock inside. A walk could be
`score { repeat = 12; contents = [step {}, silence { duration = 1.2s }] }`. They kept `count` on purpose (processes.md, Second
paths), because it shapes what is drawn: where the steps end, and each breath's share of the circle. Orin: the walk later, once a
step can know where the last one ended; the breathing not as it stands.

```
Language check
- Words: `pose` (a person's input), the vision's own word. `poses` and `hold` go. No new kind, form or verb.
- Kinds: a leaf may now be a thing of the world with other values. It can be named by a let, made by a function, put in
  any score, repeated, and listed.
- Kernel: nothing grows. Overriding a form is already there; only what a leaf may be widens.
- Second paths: one goes (a person's own list with its own clock, beside scores).
- Holes: closes "no leaf plays a pose". Opens: only `pose` can differ, and only of a person, until step 2.
```
