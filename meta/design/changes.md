# A change is the thing itself, written with what differs

*Reviewed by Orin, who asked for the changes under “From the review”; steps 1 to 3 are built. 2026-12-25, for the first of four steps Shawn asked for: the same scene and the same capabilities, from a smaller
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
- (Since 27 December one that travels may have a `duration`, its length in its score: score-as-film.md.)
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
  as they are now. Settled in step 2, below: it is one rule, and `weather` means something else in the two places.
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

# Step 2: one way to change something

The world has values that can change: `src/arising/values.js` lists them, each with its unit and its range. **Any form that gives one is a
change of it.** `weather`, `moment`, `sky`, `growth`, `look`, `body` and `view` are ordinary forms of the library now: the evaluator and the
page know none of them by name. The page gets one thing, `{ change: { hour: 21, mist: 0.5 } }`, from a menu, a score or a line.

- **A change sets every value its form gives.** In the scene's file `weather { mist = 0.7 }` is made from the scene's weather, so it gives
  all seven; from the library's, with `let` above the world, it gives what is written. In a line, `weather` means the weather as it is now, so the rest stay. A `moment` gives only what is written, for the
  library gives it no date or hour.
- **One thing can change several:** `object { input hour: Number = 19; input mist: Number = 0.1 }`, given a name with `let`, is a dusk.
- **What can lie between two values goes there in its own time** (`motion.js`): the view, the day, the air and growth. The rest is so at once.
  One loop does what four did. A second change lets what the first left on its way go on. A hand on one of a kind ends that kind's way, and no other's.
- **A view may give one of its three alone** (`tilt`, say), in a line or a score; a menu's is still one the page lists.
- **Refused:** a value out of its range, in its own unit; a form that gives none; and anything else written in one, declared by its form or not, such as a `sky` with another
  `zenith`, for nothing can bring the page to that yet.
- **The answer to a line is one sentence for all of them:** “Changing: visibility 300 to 40 km, mist 0 to 0.5.”

```
Language check
- Words: none new. An error says "The change "Dusk" needs…", where it said "The weather "Dusk" needs…".
- Kinds: seven leaf kinds go. A leaf is one of ten played things, or whatever gives a value.
- Kernel: smaller. A new value that can change is one line in values.js, and one in the page's state.
- Second paths: go: a change by a leaf, by a line and by a score; four movers; two conversions of kilometres.
- Holes: closes "a form of one's own can't be a leaf". Still open: what stands (a rock's place, a colour) can't change.
```

# Step 3: anything can be touched

*Built 2026-12-25. Orin reviewed the design first, and the six changes asked for are in it.*

**`touched` says what happens when a thing is touched:** one leaf. Whatever stands may have it: a rock, a plant, a person, words, a seed.

```
part bellRock = rock { where = @N/9m; height = 1m; width = 1m; touched = bell {} }
part opener = seed { where = @20.5°/18m; touched = menu { contents = [moment { name = "Dawn"; hour = 4.8 }, …] } }
```

- **Opening is a leaf too: `menu { name; contents }`,** written as a score is. A stem grows from the ground before the thing, with a leaf for each. A
  menu in a menu grows a shoot. It takes the place of `shoot`, and a menu is what the vision calls it.
- A leaf with no name goes by the thing's. In a menu each needs one.
- **A touch still selects the thing,** so it can be reflected on, as before.
- What a thing opens into is made the first time it is touched, so a scene pays nothing for what nobody touches.
- **A line can say it:** `part b = rock { touched = bell {} }`. A keyboard finds a button for each thing that answers.
- **Refused by name:** a menu where something is played (`scores`, `playing`, a score, a line); `touched` in a population's `of`; on a
  form that draws nothing of its own; and as a change of what stands (`someone { touched = … }`), for now.
- **The seed is still a kind,** for its drawing alone. A stone that glows can't be written in the language yet.

Open: a copy of a thing answers as the first does, for no word means "this one". Nothing in the picture shows that a rock can be touched.
Touching the gap between two letters touches what is behind them.

```
Language check
- Words: `touched` and `menu`, both the vision's. `leaves` and `shoot` go.
- Kinds: `menu` for `shoot`. `seed` keeps no meaning but its looks.
- Kernel: one member read of whatever stands.
- Second paths: goes: a seed's own list. A touch, a menu, a score and a line all begin a leaf.
- Holes: closes "only a seed answers a touch". Opens those above.
```

# Step 4: plants written in the language

*Orin reviewed the design: build it, one reed first, and stop if that fails. The reed is built, as below; the rest is to come.*

## What was there

A `tree`, a `fern`, a `shrub` and a `reed` were kinds, and a tree has one of four habits. Each of the seven was a function of its own in
`src/landfall/trees.ts`, chosen by name. All seven do the same few things: count, draw random numbers, lay strands through a few places, and set pictures
of leaves.

## The reed, as built

**A plant is a form that says what it is made of.** The kernel knows one kind, `plant`, whose `contents` are drawn as two things:

- **`strand { through; starts; pace; contents }`:** a line that narrows and widens through places. What it contains bends with it in the wind.
- **`shoot { where; toward; length; starts }`:** a picture of a tuft of leaves.

`reed` is a `plant` in the library, 50 lines anyone can read. A horsetail said in one line grew with nothing about it in the kernel. What the language
gained is about no plant: `if a then b else c`, `each(n, (i) => …)`, `random(number, i, …)`, `whole`, `sqrt`, `place(bearing, distance, height)`, places that add,
and `high` and `low` of numbers as well as fields.

**One meaning, and fast.** Read as it stands, the form took 9.5 s for the 2,610 reeds, against 0.1 s by hand. So the evaluator reads it once with the plant's
numbers left open, and whatever depends on them is written down as a line of a program instead of worked out (`src/landfall/form/later.ts`). That is
the evaluator itself, not a compiler beside it, and tests hold the two to the same answer. The program takes 0.09 s, and opening takes as long as before. A line said to the
scene goes the same way. What can't be left open is refused by name. So is a plant with no end, one that makes more than 200,000 things, and
a size that is under 0 or no number.

**Checked:** 311,036 numbers of 400 reeds, against the old code drawing the same random numbers: the farthest apart is 0.005 mm. Which reed leans which way
has changed once, for a random number is now a function of its place.

## Changed from the design

- `draw` is `random`, `leaf` is `shoot` and `made` is `contents`, for the first of each pair had another meaning here already (Orin).
- `limb` is gone: a strand with contents is one.
- `finest`, one length, is all a form is told of its distance: the smallest worth drawing there.

## The other six, together

*Built, with Orin's changes to the words.* Shawn, 2026-12-25: every tree, shrub and fern may take a new arrangement of branches, once. So none
needed the old order of random numbers, and the broadleaf is a function that forks and calls itself.

`pine`, `broadleaf`, `whiteCedar`, `paperBirch`, `fern` and `shrub` are `plant`s in the library. The kinds `tree`, `fern` and `shrub` are gone, with
`habit` and its four names, and everything the kernel picked by them. Each of those is now a value that a plant gives:

| What the kernel picked by kind | What a plant says |
|---|---|
| bark or green blade; a reed's plume | `matter` on `strand` and `shoot`: any matter, its plant's `foliage` if it says nothing. Only what is of `foliage` turns and falls. A plant has its foliage and two more at most; a strand's lets no light by |
| which picture of leaves | `picture` on `shoot`: `"needles"`, `"leaves"`, `"sprays"` or `"small leaves"` |
| which picture of bark | `picture` on `strand`: `"pine bark"`, `"plain bark"`, `"cedar bark"` or `"birch bark"`; none: a smooth blade |
| where a shoot sits on its round tuft, for the light | `outward` on `shoot`: a place, 0 at the middle and 1 m at the outside |
| the crown, for shade and falling leaves | `width` (`crownWidth` is gone), and `crownBase`, 0 m if it says nothing |
| a cone or a round crown | `crownTaper` on `plant`, 0 to 1 |
| how thick its trunk is | `trunkWidth` on `plant`, across; 0 m if it has none. It may use `number` |
| needles on the ground under it | `needleLitter` on `plant`, 0 to 1 |
| where it may stand | `aboveWater`, as for the reed; its top is the tree line |

- **`tree` is an ordinary form now**, a plant with `stems`, a trunk, a lean and roots. What a kind of tree has on it is its `crown(i)`, so anyone
  can write a new kind: the test's palm is three lines.
- **Roots** are strands that say `spreads = true`: there from the start, and going out from the foot as the plant grows.
- **The ground's slope** is a function a plant is given where it stands, as `finest` is: `slope(bearing)`, metres up for each metre that way.
- **Places** also take `-` and `* number`. `power(a, b)` took `sqrt`'s place, and `cos` is there for angles.
- **What was shed as a tree grew** is gone from the plants. Arising never drew it. Landfall's unused shaders still have it, until they go.
- **Whose name it is.** A form's `let` is its own. Whoever makes something from the form can use it, but a name of theirs, or of their scene,
  always comes first; an inherited `let` stands only before the evaluator's own functions. Without this, `tree`'s own `tall` would have stood
  before a scene's.
- **What is called is a function.** `matter(…)` works inside anything that has a `matter` of its own. It had to be written outside before.
- **A mistake in a plant is told where it is written.** Each plant that is written is drawn once as the scene is read, and the smallest and
  largest of each population. One between them whose size makes no sense is still refused only as it is drawn.
- **The programs:** sums are written as sums and not calls, what nothing uses is left out, what only one `if` uses is worked out in it, and a
  known `each` is a loop where it can be, and is written out where a thing must know which it is. Plants that say the same in all but their
  own numbers share one program, and the library is read once. Calls in a plant go 60 deep at most.

How a shoot's brightness varies (0.9 for the cedar, 0.8 for the birch, 1 for the rest) is 1 for all.

The menu's plant is grown by hand as one touches it, so it stays as it is for now.

```
Language check
- Words: `tree` and its `stems`, `bark`, `barkPicture`, `roots`, `lean`, `sweep`, `apart`, `narrows`, and the `crown(i)` and `bole(i)` a kind of
  tree gives; a fern's `fronds`, a reed's `plume`; `plant` and its `name`, `width`, `crownBase`, `crownTaper`, `trunkWidth`, `needleLitter`, `leafFall`, `aboveWater`; `strand` and its
  `picture`, `matter`, `starts`, `pace`, `spreads` (and then neither `starts` nor `pace`); `shoot` and its `picture`, `matter`, `outward`; `slope`, `finest`; power, cos, whole, each,
  random, place. `sqrt`, `crownWidth` and `habit` are gone.
- Kinds: four kinds of thing are left (rock, person, seed, plant) of the seven there were. Strand and shoot are what a plant is drawn as.
- Kernel: reads numbers left open, and draws strands and shoots. It knows no plant by name.
- Second paths: none.
- Holes: closes "a said plant whose sizes go wrong only as it is drawn is refused with Reload the page". Open: a plant's own matters are
  two at most beside its foliage; the eight pictures are the kernel's, and nobody can write a ninth.
```
