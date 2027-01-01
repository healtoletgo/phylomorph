# The movement library

Shawn, 27 December 2026: import poses and movement sequences from video and from other people's motion capture, with a local
page that captures from the webcam. Out of it comes a very large library, so that the body can be asked for any pose in it
and goes there as a person would. What is repeated in many sources matters most: tai chi, yoga, karate and others.

It follows [the study](../../design/movement/study.html). Everything here is offline, in `scripts/movement/`. The language
gains no word: a pose is still `pose = "chair"`.

## What is published, and what stays on this machine

Shawn, 27 December: what is learned belongs in the repository; copies of other people's databases and videos do not. This
replaces his ruling of 4 December, which kept back everything derived from recordings.

| In the repository, and published | Only on this machine, in `refs/mocap/`, which git ignores |
|---|---|
| The tools | Downloaded databases and videos |
| For each source: what it is, its licence and credit, how to fetch it, and the SHA-256 of its files | Takes, and takes retargeted to our body |
| The library's poses, each made from many people's holds | Each person's own holds and moves |
| What was learned about movement: ranges, orders, timings, patterns of joints | Webcam recordings of anybody |

- **A published pose is made, not copied.** It is the middle of the holds of that pose from several people, with its contacts then
  solved on our body. It says how many people and sources it came from, and which.
- **A pose seen in one source only** is published only if that source's licence allows changed versions to be shared, with its
  credit and under its terms (Open Yoga Poses is CC BY-SA). Otherwise it stays here until others are found.
- **A source that forbids sharing what is derived from it, or needs a signature,** is not used for anything published, unless Shawn
  says so for that source. The library is made so that one source can be left out and the rest made again.

## One path for every source

```
BVH, AMC, …, video file ─ read ─┐
webcam ─────────────────────────┴→ take ─ retarget ─→ our body, moving ─ index ─→ library ─ route ─→ any pose
```

- **A take** is one recording, whatever it came from: where named points of a body were, at each time, y up. A point that was
  not seen is `null`, never a guess. It is the only file kind between a source and everything else, so a new source needs one
  reader and nothing more. It says how it knows its sizes: `measured` (motion capture, metres) or `estimated` (one camera,
  whose scale and travel over the floor are the model's guess).
- **Its points** are `head`, `nose`, `neck`, and, on each side, `ear`, `shoulder`, `elbow`, `wrist`, `knuckle.index`,
  `knuckle.little`, `hip`, `knee`, `ankle`, `heel` and `toe`, written as the rig writes a side: `knee.L`. Two knuckles, because one
  would lose which way the palm faces. Each reader says which of them it worked out and did not read.
- **Retarget** turns a take into turns of our own rig's bones, in two steps. First each limb goes the way the performer's went, so
  that a tall performer and a short one give the same pose. Then what touched, touches: soles, palms, seat, and hand to hand. It says
  what each limb gave up for that. It is TypeScript, and the same code runs in Node over files and in the page on the webcam.
- **Index** looks for holds, where the whole body is nearly still, and for the moves between them. A hold belongs to a pose when it
  is near that pose's real example (not near another hold that is near it, so that near ones cannot chain) and has the
  same contacts on the same sides. The example is one real hold and stays on this machine: it decides what belongs together. The pose
  that is published is the middle of all that belong. A pose counts the takes and people it was seen in.
- **Variants:** a pose that is another one a little different is its *variant* (`variantOf`): under 25° apart over the whole body, no large
  part 45° apart, hips as high to 20 cm, the same hands down, either side. The pose that most people hold leads. The page lists 463
  poses instead of 2,075, and inside one its variants by number; 0 is the pose itself. A variant is a pose too, and every way goes
  to it as before.
- **Names:** each pose has one official name, which no other has, and its `synonyms` (Sanskrit, Japanese, other English). Those of
  recorded poses are given by hand in `names.ts`, each tied to a recorded moment so that it finds its pose after a new index; where
  one no longer fits, the index stops and says which. A variant that nobody named is its pose's name and its number. The
  `description` is made from where the points are, and many poses share one: it is searched, and it is no name.
- **Route** takes the body from where it is to any pose in the library: by a made move, which
  takes its time, order, path and weight from what was learned of moves like it, and steps the feet that must move one at a time.
  Where two people or more were recorded going from the one pose to the other, it goes by the middle of
  what they did (Shawn, 28 December: “real transitions”), with the planted feet still held. What one person alone did is never
  published. Where it
  finds no believable way it says which two poses have none.

**An upper arm rolls no further than people's do.** Over the library and its takes it stays within about 90° of a middle that goes with the way the
arm points (`ROLLED`, `UPWARD` in `retarget.ts`). A camera sees depth poorly, so a straight arm often looks a little bent backwards, and to follow
that the shoulder was rolled right round. A bend that only an impossible roll would explain is now not believed, and the arm is shown straight; one
that is clearly bent, past about 75°, is still followed whatever it says.

## Names

A pose's official name is its id: "T-pose", "Chair Pose". One made by hand is called what its source calls it. A recorded one is
named by whoever looked at its picture, in plain words for what is seen, never for a named technique that its recording doesn't say.

The list shows the name alone, under the pose's **position** (Standing, Wide stance, On one leg, Squatting, Kneeling, Sitting, Lying, On all
fours, Balanced on the hands, Upside down), and all else is said under the stage. `traits.ts` tells the position, the arms and hands, and the
back from where the points are; `PLACED` in `names.ts` puts the few that a person would look for elsewhere. The filter and the search use the
same words, with what people were doing and any feeling that they acted.

## Straight there

Whoever goes from one pose to another goes straight there, unless they can't. So the body does: from standing to standing in one move, and
from or to the floor by way of other poses only where a limb would have to pass through the body, or the weight would have nothing to bear it.
It goes on facing the way it faced; of two poses that lie, the head stays at the same end. (Until 2026-12-29 the way was the cheapest by
many small moves, and each pose was set down in line with a foot: from Mountain to hands in prayer took eight poses and a turn of 37°.)

Where the way it chose has something wrong as it would be shown (`troubles.ts`: a limb through the body, nothing under the weight, a joint
or the trunk bent far more than at either end, the hips up and down), it is tried again by way of the few poses that people of every kind go
by when they change what they rest on, such as hands and knees, a squat or sitting (`WAYPOSTS`), and goes by one that is clearly sounder. In
180 pairs taken at random that it was not made with, 119 had something no recorded person does, and 75 have now (2026-12-29). Of the poses
that came from still pictures, the yoga ones, no way in or out was ever recorded, and most of what is left is there.

For the yoga poses the ways that are taught are tried too: `ways-in.ts` says which pose each is gone into from, as Firefly from a squat. It was
read from the descriptions of Open Yoga Poses (CC BY-SA 4.0), whose poses they are. It mends little by the count (75 to 72 of the same 180),
and most of its ways are the ones a teacher would say.

What is counted is what is broken, not what is natural. In 13 hard pairs Kimodo's best of three had three times as many things wrong as ours,
and by way of our in-between poses no fewer; yet of the three pairs looked at in pictures it went more as a person would: up from a crossed
seat by one knee, and into Wild thing by sitting back and reaching behind. So it is worth learning ways from, more than showing as it is.

NVIDIA's MotionBricks was tried on the same 13 (its weights under the NVIDIA Open Model Agreement, which Shawn accepted on 2026-12-29). It
makes a move in under a second on the processor alone, and only one for each pair. It had more wrong than Kimodo, and far from everyday poses
it loses its way: to Wild thing it lies down first. Kimodo stays the one to learn from.

**Ways learned from it** (`movement.ts generate`, 2026-12-29). Nobody was recorded going to a yoga pose, so Kimodo goes into each from the pose
it is taught from, and out again, three times each. What it made is told as a recorded way is, and judged as the page shows it. It is kept only
with none of the twelve faults that people’s own moves of the same sort (level, or up or down) are measured by, and if it does not go round about: 240 of 476. The body then rolls into
a spinal twist where our own way sat up first. Such a way begins and ends still, so in the middle of a longer one it counts as a stop. Shawn
chose that these ways are published, and the moves they were learned from are not.

**Down to the floor and up again** (2026-12-31). Shawn showed Arms overhead, leaning back → Staff: ours sat back on a chair that was not there,
and Kimodo folded, squatted and sat. The count had passed ours, so the count was wrong: people lean further on the way down, to stay over their
feet. Balance is now judged over the whole way, and moves up or down apart from level ones. Kimodo then made 544 moves between 24 poses
that stand for the others (`ON_FEET` and `LOW` in `generate.ts`), of which 202 were kept: 94 of 284 up or down, 28 of 150 near the floor, 80 of
110 on the feet. A pair with no way of its own borrows that of a similar one. Of 193 random moves, most of them up or down, those with a
fault went from 150 to 123, and the faults from 284 to 212; the weight off balance, in the middle one, from 5.6 to 3.4 cm. More limbs touch the body than
before (36 from 26), and going round about (51) and off balance (57) are still the most common.

**What was left out is gone too** (2026-12-31). Shawn went on finding random moves that were horrible, and Kimodo's better. Only ways with
no fault at all had been kept, and where one was left out nobody asked if ours was worse. Films of twelve that were left out showed about
half to be better than ours, though by the count they had more wrong: a body that folds and rolls down is counted against, and one
that sits down cross-legged first is not. So a generated way is now gone unless ours has much less wrong: 753 of 1020 pairs, not 442. That
alone changed few random moves, as few pairs have a way of their own, so a borrowed way is preferred too, a little less. Crane → Crow
then stood up on the way; so not between poses that are near, nor where the hips go up and down for nothing. Of 106 random moves 53 now go by
a generated way (40 before), and 40 by way of another pose (54 before). The faults counted are as many as they were, 99 and 93:
the films are the reason for this, not the count.

**Nobody turns round for no reason** (2026-12-31). Shawn showed On hands and knees → Puppy, which turned half round. The next pose was set
down facing as the last one did, and which way a body faces was read from its hips, or once they were tipped far over from the line through
them: at that threshold it flipped. So Table → Dolphin turned by 178 degrees, and 168 of the 1020 moves that Kimodo was asked for had more than 60
of needless turn in them. Now the hips go from the one pose to the other with no turn about the vertical (`facingAs` in `route.ts`).
The 213 moves that had been asked for with another turn were made again, and 796 of the 1,020 pairs now go Kimodo's way.

**No far way round** (2026-12-31). From Garland to Seated forward bend I the body lay down on its back first, as on the straight way an arm
touches the trunk, and a stop cost the same wherever it was. A way by other poses that is over half as far again as the straight one now has
that held against it (`DETOUR` in `library.ts`). Charged from the first centimetre it took away good stops too: down from a handstand by one
foot and then the other.

**The body rests on its skin** (2026-12-31). Shawn saw the seat leave the floor. Joints had been kept at fixed heights over it, so lying on the
back the skin was 5 cm over the floor and in a shoulder stand 4 to 7 cm in it, and between two low poses the body was only ever pushed up.
Now what is lowest of the skin rests on it (`floor.ts`): in a pose always, and on the way wherever the hips are low. A seat may be pressed 3 cm
into it, as else the legs would be in the air. Of 17 moves between low poses 11 had left the floor by over 3 cm, and none does now.

**Onto the shoulders by the back** (2026-12-31). From lying to Plow the hips are 190 degrees round by rolling back and 170 by a somersault
forward, and the shorter turn was gone; Kimodo's way did it too. How far a body is rolled back is now told of any pose (`rolls.ts`): 0
upright, 90 lying, about 280 with the feet behind the head. Our own ways turn the hips by that, the back stays where it is on the floor,
and a way that goes over the head has more wrong with it than any other is let have. A body that looks up is on its back, and is
held to the floor. Between the shoulders and the feet it sits or lies on the way (`SPRINGS`), and going down to the floor and up
again counts in the time it takes and not as bobbing: Inverted tortoise → Chair had sprung to its feet in 1.7 seconds, and takes 3.6.

**Every pose joined by Kimodo** (asked for 2026-12-31). `generate` also has every pose with a name of its own gone into and out of from the
three nearest of the 24 that stand for the rest: 1,832 more moves, about 10 hours, the nearest first. It can be stopped and goes on.

## Hands on the floor

Most recordings have no points on the hands, so a hand came straight on from its forearm, and where it went through the floor its whole arm was
raised until the fingertips touched: a body in Plank stood on ten straight fingers (Shawn, 31 December). Two things lay it down now.

- **A pose is put on the body with its hands laid** (`palms.ts`): palm flat, fingers ahead, the wrist bent back as far as a wrist goes. If an arm is
  too short, the body tips a little toward its hands. A hand that hangs, holds a foot, or only reaches the floor while the feet carry the weight is
  left as it was. The stored poses are not changed.
- **On the way a hand bends back at the wrist as it nears the floor** (`handsOver`), by how high the wrist is, and only what that leaves is made up by
  the arm. It begins before the fingertips touch, or a straight hand would bend all at once as they do.

## Packs: a few poses, and the moves between them

With all 352 poses, hardly two picked at random have a move that was made for them: what is shown is one between two others that are like
them, or our own. 1,300 more moves into and out of poses that stand for the rest changed 59 of 235 random ways, and made as many worse as
better (31 December). So a pack is small, and whole: a few poses and the links between them (`scripts/movement/packs/core.json`), each link
going one way, by a move that was made for just that one. A pose that no link leads to is gone to by way of others, the quickest way, and a
body passes through those without stopping. Nothing is borrowed and nothing is made up there: a link with no move is an error.

Core has 13 poses, from standing to lying on the back, and 49 links. Each was filmed and looked at, and those that Kimodo made badly were
taken out, as others lead there: a hop between Staff and Kneeling, legs that went through each other between Lotus and Table. Kneeling took the
place of Child (Shawn, 31 December): more opens from it, and Child is reached from Table. A way is chosen in 30 ms, not 600. `movement.ts generate Core` has Kimodo make what its links lack;
`movement.ts link Core` finds who was recorded going them (19 links). Each of those is one person's own, so they stay on this machine, to be compared
side by side.

A pack may go on from others: `"requires": ["Core"]` names the packs whose poses its links may also go to or from. The body given such a pack goes by
the links of what it requires too, and begins where that begins. Each pose belongs to one pack, and each link has one of its pack's own poses at an end.
What does not hold together is refused by name: a pack that there is not, one that no link touches, two that require one another, a pose in two packs
(`checkedPack`; Orin, 31 December). Seated stretches is the first
such pack: 23 poses and 57 links, hung from Staff, Lotus, Table and Downward-facing dog. Of 72 links tried, 15 were taken out for hops and lurches,
most of them into Heron, Half pigeon and the twists. Sitting and breath has 19 poses and 54 links, and every one Kimodo
made was kept. The breaths sit as Lotus does and are got to straight from it, so that no legs are uncrossed for a change of the hands.

A few yoga poses came with an arm inside a leg. `read-yoga.ts` puts them right as it reads them (`PUT_RIGHT`): where the wrist is instead, and
whether the arm is held as the other one is. So far these are Boat and Skull-shining breath.

Warriors and triangles has 24 poses, from Warrior I to the wide folds, with Tree, and its links join only poses that have the same leg ahead.

**Who stands wide stands on both feet** (`resting.ts`, 1 January). Yoga poses are read from pictures, and many were tipped over: a foot of Warrior I was 19 cm
up, and of Extended side angle 48. The legs are turned until both feet are down, and a trunk that leans goes with them. Whoever was recorded is moved by 6 cm at most.
And who stands with the hands on the floor no longer hangs from them: the feet are on it and the arms give.

**On the way too** (Shawn, 1 January: between Table and Staff the body rested on nothing). A fingertip on the floor counted as holding the whole body up.
Now all but the hands is on the floor at every moment of a model's move, unless one of its two poses stands on the hands (`floor.ts`). In the packs 15 moves were
more than 2 cm up, by 7 cm at most; none is now. And a move is chosen from Kimodo's three makings by whether it jumps as well (`jumps.ts`): an arm carried round
the body went to the other side in one frame where the trunk hung head down. Three moves among the Sage Marichi poses and Revolved heron → Heron still jump.

How all the other poses would be packed is a proposal, at `/poses/` (`design/movement/packs.ts`).

## On a phone at home

`movement.ts show 4748 lan` shows the page on the private network this machine is on, by its address there. There it can only be looked at:
nothing is recorded, kept or generated, and what a webcam recorded is not listed. Anyone on that network can open it. A browser gives no camera to
such a page.

In a small window the body has all of it but a bar: the slider and Loop, then Library, pace, play, random and More; going back is a caret before the title. Library and More open over the body from
below, one at a time, and the body stands in what is left. Each control is there once, and `small.ts` moves it to its place.

At an address with a pack the page is given that pack alone (`opening.ts`), under a megabyte, and All poses opens it again with the whole library. What
takes and the webcam are read with is worked out when the first of them is opened. A browser keeps what it was given, and asks only whether it
has changed.

## Seeing the whole move

As a move is picked, the stage comes as near as it can and still see all that the body goes through on it, and then stands still (`page/looking.ts`;
Vesper, 1 January). A hand that comes nearer or goes off says how far until the next move, and the address has that as a third number of `look`. The
marks on the slider are the poses that the body goes by. The body's shadow falls on the floor in both looks. No control leaves the bar or moves
along it when it has nothing to do: it waits, pale, so that a second press of Random is a press of Random.

## Once, or again and again

What plays, a move, several side by side or a take, goes once and stays at its end, and Play has it go from the beginning. Loop has it start again by
itself (Shawn, 1 January). Loop and *Go on by itself* both say what comes at the end, so each turns the other off. One clock says all of this
(`clocking.ts`).

In a pack, what is picked while the body is on its way from A to B begins at B: the body finishes that way, goes on through B without a stop, and
the slider is then of the way from B. A pick that the body has not set off on gives place to the next (`keeping.ts`). With all the poses it still
turns from where it is, as the way is chosen from there.

## Painted

The page is drawn by Arising's own library (`library.md`, step 4; Shawn, 1 January), and has no renderer of its own. It opens in the Painted look (`painted.md`);
with the box off (`off=painted` in the address) it is Realistic. The sky is the real one in both.

## Side by side, and what a model generates

The way to a pose has a beginning, a middle and an end, so the page shows it with the same button, slider and clock as a take. *Side by
side* shows several ways between the last two poses on one clock: the usual one, the same with a seed, and what a model generated. Each begins
exactly in the first pose, not where the body happened to be.

NVIDIA's Kimodo runs on this computer (`kimodo.ts`, `kimodo.py`): it is told where the joints are in the two poses, on its own skeleton, and
makes what is between, with no words. A clip of its is a take whose `generated` names the model, the seed, the two poses, and how far it was
from them; `fitted.ts` puts it on our body and makes that up. Three rules:

- **`index` and `learn` never read these takes.** What people do is learned from people. What Kimodo taught is below, by hand and by name.
- **They stay on this computer.** Only the ways that `generate` learned from its own moves are in the library (below).
- **The model fills the time that it is given,** and waits when it has too much, so the waits are cut.

It needs, in `refs/mocap/kimodo/`: `src` (github.com/nv-tlabs/kimodo at e1c219c), `weights/Kimodo-SOMA-RP-v1.2` (Hugging Face, revision
0e3c890, under the NVIDIA Open Model License, which Shawn accepted on 2026-12-29), `soma.json` (its skeleton's joints at rest) and `env` (Python 3.12
with PyTorch 2.9.1: the newest has lost a part that Kimodo uses; `installed.txt` lists the rest).

### What Kimodo taught

Shawn asked for its habits in the big moves (2026-12-29). They are rules with a few numbers, measured in 45 clips that go up from the floor or
down to it, and 26 long steps; none of its clips is in them. Small moves are as they were.

- **Getting up, the body folds** (`rising.ts`): the trunk leans 28 to 38 degrees ahead and the hips go back, so that the weight is over the
  feet. Ours leaned back by 2 to 9. The three recorded people who get up cleanly lean 28 to 41. Going down it is six tenths of that.
- **A hand that bears the body stays** until the feet have the weight, or it is out of the arm's reach. It is let go early where the next pose is
  far from the hand.
- **A long step rises** (`LONG_LIFTS` in `route.ts`): 18 cm into Warrior II. Kimodo lifts 25 there, and recorded people 7 in steps as long, but
  most of those are martial artists, who glide.

## Commands

`node scripts/movement/movement.ts fetch | read | retarget | index | show`. `show` opens the page: the library, the body going
to any pose in it, and the webcam: the body, its fingers and its face, with what is not seen at ease.

Every pose and take says where it is from, in the page and in its file: the recordings, their pages, licences and credits. A
recording of the webcam has its time instead, and is private.

## What says it works

- A known pose goes through take and fit and comes back: joint directions within a few degrees.
- The same recording read from two formats gives the same take.
- A recorded take fitted, against its own points: the error in degrees for each limb, in numbers, for each source.
- Video against motion capture: how far apart the same pose is from the two kinds of source.
- For ways between random pairs of poses: no joint jumps, a planted foot does not slide, nothing goes through the floor, and speeds
  and accelerations stay in the range the recordings show.
- Contacts, in centimetres: what touched in the take and does not on our body.


## What people's movement teaches

Shawn, 27 December: that it looks human can be more than his judgement. Many recordings show general truths of how people move, and
these both drive our made movements and measure them. Each one below is a question put to the recordings, not a fact taken as known. It
is kept only if it holds in people it was not learned from, and it is kept as a range, by kind of movement, since tai chi and a karate
strike do not move alike.

- **Time:** how long a move takes for how far it goes, and how its speed rises and falls.
- **Order:** which part starts first (eyes and head, hips, trunk, arm, hand), and by how much.
- **Together:** which joints turn together, and so how few patterns make most poses and moves.
- **Path:** how much a hand's or foot's way curves, and how it slows where it curves.
- **Weight:** where the body's centre is over the feet, and that it goes over one before the other lifts.
- **Steps:** how high, how long and how fast a foot goes, and that a planted one stays.
- **Stillness:** how much a person who holds a pose still sways and breathes.
- **Smoothness:** how much the movement jerks, for its length and size.

**To drive:** a made move takes its time, order, path and weight from what was learned for a move like it.

**To measure:** leave some people out of all the learning. Make the moves they made, from the same start to the same end, and
compare ours with theirs on each truth. Two real people differ too: how far apart they are is the yardstick, and ours is good when
it is no further from a person than another person is. Then try to tell ours from theirs with a small classifier that sees neither names nor
sources. Near half right means that it cannot. A measure that drives a move cannot be the only one that judges it, so some are kept
for judging alone. Recorded moves go through the same retargeting first, or it would learn to spot our body and not our movement.

Numbers find what is wrong and where. Shawn still says whether it is beautiful.

## The open collections, 28 December

Shawn brought a list of open movement data to mine. Each licence is read at the data's own record, not taken from the list. Five are in:
HOLD, 100STYLE, ACCAD, Korean acted feelings and what is whole of the MPI's. `scripts/movement/README.md` says what was taken of each and
what is wrong with them. They bring what was missing, everyday movement and feelings: 355 poses that are not tai chi or yoga became 954.

- **A feeling is acted,** and a take says so.
- **One performer is not an art.** HOLD and 100STYLE are a person each, and count for one of six.
- **What was not recorded did not keep still.** The Korean recordings have no hands, and taught at first that hands never stray.
- **Seated people** without the seat they sat on give hardly a pose: 1 from the MPI's 287 takes. Their moves are learned from.

## How people vary, measured on 27 December

From 7,941 moves by 76 people. The numbers are in `rules.json`, and `scripts/movement/README.md` says how they are used.

- **How far the hips stray goes with how far they go,** and hardly with how long it takes.
- **The finer a wave of it is, the smaller,** by much the same steps in every joint: about a third, a sixth, a twelfth of the first in tai chi.
- **It is uneven.** Some moves go nearly straight and others wander, so one middling amount for all looks made.
- **People linger on the way and do not go back.**
- **The arts differ in all of it:** pace, order, steps and strays. So each has rules of its own.
- **Hips and chest go to opposite sides** (by 0.2 to 0.6 of 1), so that what strays least is halfway up the trunk, in all four
  sources. The day before, this was thought too weak for a rule. A move now strays about there, and the head swings less.
- **A person drifts as a move begins and ends.** Learned as waves, that made ours tremble all through. Both were mended on
  28 December. In tai chi the jerk of the hands, chest and head was 1.6 to 1.8 above people's, as a logarithm, and is 0.6 to 0.8.

## Orin's review, 27 December

Accepted with seven changes, all taken above: contacts after directions, two knuckles, `measured` or `estimated`, the words
`retarget` and `index` (`fit` was taken, `find` did two jobs), ids beside names, a route that can fail, and `refs/mocap/`. Changed since, by Shawn's
ruling on what is published: a published pose is the middle of many holds, where the review had one real example. To come back to
Orin: that, and words for hand to hand and for lying on the back, which `bearing.ts` lacks.

Reviewed again the same day, for variation: accepted with the words `variation`, `timing`, `shared`, `aside` with `least` and `slope`,
`harmonics`, `spread`, and `passes` as an option beside `seed`. One pace for each source became rules for each source, as they differ in
all of it. Still to change, from the same review: hands together leaves `on` (which is what is down) for a word of its own; `people: 0`
becomes a missing `held`; `Signs` becomes `Features`; and the two functions named `told` become `classify` and `describe`.
