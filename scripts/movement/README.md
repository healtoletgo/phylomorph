# Human movement

Two things are here: the **movement library**, which brings in recordings and teaches the body to go to any pose, and, further down, the offline **grounding study** that came before it. The design is [movement-library.md](../../meta/design/movement-library.md).

## The movement library

One command, in this order. Recordings and what one person did stay in `refs/mocap/`, which git ignores. Only what was learned from them is committed, in [library/](library/).

| Command                                                                                                                               | What it does                                                                                                                                                                                                                                                                                                                                                                                                         | Time                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `node scripts/movement/movement.ts fetch cmu stances umons kyokushin hold style accad korean mpi beat signs still yoga videos webcam` | fetches sources, going on where it stopped, and checks each file against its published sum                                                                                                                                                                                                                                                                                                                           | the downloads: 27 GB in all, 9.9 of them Kyokushin and 8.6 BEAT     |
| `… read cmu stances umons hold style accad korean mpi beat signs still videos kyokushin`                                              | reads each file into a take: named points of a body over time. `read videos/Alex` reads only the files with that in their name                                                                                                                                                                                                                                                                                       | seconds; a video takes about a quarter of its length                |
| `… index`                                                                                                                             | puts every take on our body, finds the poses that people hold, and writes `library/poses.json`                                                                                                                                                                                                                                                                                                                       | 4 min                                                               |
| `… learn`                                                                                                                             | learns how people move, tries it on people left out, and writes `library/rules.json`                                                                                                                                                                                                                                                                                                                                 | 5 min                                                               |
| `… link`                                                                                                                              | finds which poses go well to which, with the weight borne and no limb whipping, and writes `library/links.json`. Run it after `index` or `learn`                                                                                                                                                                                                                                                                     | 8 min                                                               |
| `… generate`                                                                                                                          | has Kimodo go into each pose that has a way it is taught ([ways-in.ts](ways-in.ts)) and out of it, down to the floor and up from it, between 24 poses that stand for the others, and into and out of every pose from the three nearest of those, and writes the best way for each pair into `library/generated.json`, unless our own has much less wrong. It goes on from where it was stopped. Run it after `index` | 16 h the first time, then 4 min and the moves of poses that changed |
| `… show`                                                                                                                              | the page, at this machine only: poses to go to, takes to play, and the webcam                                                                                                                                                                                                                                                                                                                                        |                                                                     |

It needs Node 22.18 or newer and `uv` (which gets Python and its packages by itself).

### Where recordings come from

[sources.ts](sources.ts) lists every source, with its page, licence, the credit it asks for and its files. Nothing of theirs is in this repository. **Read a source's terms before you fetch it.**

- **CMU**: 116 takes of tai chi, yoga, karate, stretching and everyday movement. BVH.
- **Karate stances**: 12 people, three stances and a reverse punch. C3D, made from video by Theia.
- **UMONS-TAICHI**: 12 people, 13 techniques of tai chi, about 2,200 samples. C3D, 68 markers. CC BY 4.0, as published at Zenodo.
- **Kyokushin**: 37 people, 3,229 punches and kicks. C3D, 39 markers, with the joints that Vicon worked out from them.
- **HOLD**: one person lifting, carrying and pushing boxes, climbing on them, sitting on a chair, reaching, walking and running. BVH. Taken: 154 of its 276 originals, 0.5 GB, without its copies in a mirror and at four fifths the size. Most file names do not say what is done, and then neither does the take.
- **100STYLE**: one person, a hundred put-on ways to stand and to walk (angry, old, on tiptoe). BVH. Taken: standing and walking forward in each, from 11 s to 31 s, less where the file is short. Running, walking backward and sideways are not taken.
- **ACCAD**: three people, everyday movement; one of them also does martial arts. BVH.
- **Korean acted feelings**: 29 people who are no actors, seven feelings. CSV, 19 joints, without hands, toes or face. Taken: the first trial of each of four blocks, 812 of 4,060. In its files the arms have each other's names ([read-csv.ts](read-csv.ts) says how that was seen), and an arm is taken to be of the side it hangs on.
- **MPI emotional body expressions**: seated people who act feelings and tell stories. BVH. The zip that its site gives breaks off, though its size and sum are those published, so there are 287 takes of two people and not all of it. Its page shows no licence; the record of its DOI says CC BY 4.0.
- **BEAT**: 30 people who talk: the body, every finger and the face, as ARKit has it. BVH and JSON. Taken: four recordings of each, 120 of 2,508: one plain, one in conversation, and two of its seven acted feelings, in rotation. 113 are read: seven files have no frames, or stop well before they say.
- **Sign Language Mocap Archive**: one signer, the arms and every finger. JSON. Taken: every letter and number and about 280 of 2,495 words, evenly through them. The signer is a hearing person, and the archive says that it does not stand in for a Deaf-led translation.
- **Oslo standstill**: 42 people who only stand, for eight minutes twice, with a belt that follows the breath in most. Tables of 20 markers. Taken: one minute from the middle of each.
- **Open Yoga Poses**: 291 poses, fitted from photographs and refined by hand on the rig our body has. CC BY-SA 4.0. They need no `read`: `index` takes them as they are.

What is made of them all is one library, not for commercial use: CC BY-NC-SA 4.0, but for what is made from CC BY-SA work, which stays so ([library/LICENSES.md](library/LICENSES.md)). A recording that may not be changed or shared is refused.

- **Videos** from Wikimedia Commons: yoga, karate kata, tai chi forms. Each has its own terms.

### Bring in something new

- **A video:** add it to `videos` in `sources.ts` with its page, licence, credit, person and what it shows. Then `fetch videos` and `read videos/name`. One person, all of them in the picture, and a camera that keeps still work best.
- **BVH files:** say in `layouts.ts` which joint is which point and which way is up (`LAYOUTS`), and add a reader to `read.ts`, as `cmu` is.
- **C3D files:** say in `layouts.ts` which markers make which point (`MARKS`), and add a reader, as `umons` is.
- **Yourself:** `show`, then Webcam, then Record. The video is never saved; the points, what your face did and the time of day are kept in `refs/mocap/takes/webcam` and never go into the library.

A file that cannot be read is named with the reason, the others go on, and the command fails. Readings that no body can do, such as a leg taken for the other, are left out and counted.

### The page

It needs `fetch videos webcam` first, for its models, and `npm install` for MediaPipe itself.

- **The webcam** sees the body, every joint of the fingers, and the face. The body is looked for in every picture and hands and the face by turns, about 36 ms in all. Three models are used, and not MediaPipe's one for everything (Holistic): in Holistic the body's model is a light one, it takes 37 ms more a picture, and near to the camera it found 84 hands where the hands' own model found 108. From across a room it is the better one: 113 hands to 73, and faces that ours does not see.
- **What the camera does not see** goes back to being at ease within a second or so: an arm hangs, legs stand, fingers curl a little ([relax.ts](relax.ts)). A hand that is seen while its arm is not goes where it is seen: its place and size in the picture, beside those of the head and shoulders, say where. Its elbow goes where the library's people have theirs when a hand is there ([elbow.ts](elbow.ts)). Tried on five sources, each without its own poses, that is 2 to 5 cm off in the middle case, where an elbow that always hangs down is 8 to 12. A recording keeps only what was seen.
- **The face** is ARKit's 52 blendshapes made turns of our face's bones ([face.ts](face.ts)). How each turns them is in `library/blendshapes.json`, which [face-units.ts](face-units.ts) makes from MakeHuman's pose units (CC0).
- **Mirror view** turns over what is shown, the body and the camera's picture alike, and never what is kept.
- **Show the figure** draws lines beside the body: every bone of our body as it goes to a pose, or the points of a take or the camera, and with them our face's bones where a face was seen ([figure.ts](figure.ts)).
- **The shirt** is relaxed over the shoulders after it is moved, and the skin it covers is not drawn ([shirt.ts](shirt.ts)). Bones alone tore it there.
- **Filter** sorts poses by practice and position, and takes by practice and source.
- **Under the body** is where it comes from: each source with its page, licence and credit, and for a pose every take it is the middle of, which plays from that moment if it is on this machine.

- **Close-ups** (the magnifying glass) draw the face as in a mirror, and the hands as their own person sees them: from a little ahead of the chest, wherever the head is ([closeups.ts](page/closeups.ts)). The hands' view is in halves, one for each, and as they come together the two cameras become the halves of one, so that hands that meet are seen once.
- **Copy** puts what the page is doing on the clipboard as text: the pose or take and the moment, the view, every hand and foot joint's angle beside its range, and with the webcam where the body was seen. No picture is in it.

### What joints can do

[ranges.ts](ranges.ts) keeps the hands, forearms, feet and neck of every pose within what a very flexible person can do, by the explorer's clinical table (AAOS norms). What a hand is rolled goes to the forearm, whose two bones do that. Two of the wrongest things it found were ours, in reading: ACCAD's men have a right arm whose joints are turned half round, which had put their right hands on backward, and heads that stand up along x, which had laid them on one shoulder, and 100STYLE's arms are straight out at rest, not hanging. A third is the pose model's, for videos and the webcam: its hands lean 30 degrees to the thumb's side, which is taken out ([landmarks.ts](landmarks.ts)).

### What is in the library

2,109 poses, each with its other side. 1,831 are what people held, 1,172 of them two people or more, in tai chi, karate, stretching, everyday movement, talking, signing, put-on ways to stand and acted feelings; 433 were held in more than one of the sources. 278 are yoga poses with their names. A feeling is said to be `acted`, as nobody knows what was felt. A recorded pose is the middle of what people held and is named by what the body does. `people` says how many held it, and none means that it was made by hand.

Each pose says what it was made from. `takes` names every recording that it is the middle of, and the seconds into each at which it was held; a pose made by hand has a `page` instead, that of its own file. `fromOf` in [library.ts](library.ts) gives the page, licence and credit of a take. A file with a pose that cannot say is refused.

To go to a pose, `traveller` in [library.ts](library.ts) takes any pose the body is in and gives the way: which poses it goes by, how long it takes and the body at each moment. It uses nothing of Node, so a page can use it. To choose the way takes up to a second (`choose`), and to lay it out little (`by`): the page has a worker choose ([page/worker.ts](page/worker.ts)), and says so meanwhile. The server works out how each pose stands ([stood.ts](stood.ts)), as that took a page most of a second.

A way goes by as few poses as will do. Where people were recorded going from one pose to the next, the body goes as they did (`went` in `links.json`): of the steps that could, about two in three do. Nobody was recorded going to the yoga poses, which came from still pictures: into those and out of them, and between 24 poses that stand for the others, a way that NVIDIA's Kimodo generated is gone, unless our own has much less wrong with it (`LIKED` in [library.ts](library.ts); `library/generated.json`). Where a way is known only between two poses like these, it is borrowed: its middle is kept, and what these poses differ by is there at its ends. That comes first between poses that are far apart, unless the hips would go up and down for nothing (`LENT`, `APART`, `NEEDLESS`); elsewhere only where the usual way has something wrong. Everywhere else the way is made: feet with nowhere to go stay planted, the hips go over the standing foot, each arm has its own time ([arms.ts](arms.ts)), and limbs are carried round the body ([clear.ts](clear.ts)).

`node scripts/movement/review/round.ts N out.png` draws the way between two random poses as 20 moments from two sides, and holds it against 801 recorded moves, those that go up or down apart from the others; `round.ts every 60 2000` measures 60 of them. What ten rounds of that brought, and what they did not, is in [the review](../../meta/reviews/transitions.md).

### How well it moves

`learn` compares our moves with those of people whose recordings the rules were not learned from. Over 2,503 moves ours are 5.4° from the person, all through the move, and two people doing the same are 12.2° apart. The plainest way, all parts together at one speed, is as near (5.6°), but its feet slide. Our time is off by 1.30 times, in the middle case.

`rules.json` holds how everybody goes, and under `sources` how the people of each source do, because the arts differ: over the same way tai chi takes about twice as long as karate, and strays about half as far. A pose is gone to as the people of its source go. Every source counts the same in what everybody does, and every person in it, but for a source of fewer than six people: each of them counts as one of six, so that one person's way of walking is no match for twelve people's. Of nobody are more than 120 takes learned from.

How many jobs run at once is said in one place, [at-once.ts](at-once.ts), and changes nothing in what comes out.

A move begins when the body stirs and ends when it is still. Before, it began once the body had left, and so ours set off at full speed.

To try one change, `node scripts/movement/review/judge.ts` asks the same classifier in 15 seconds, about moves that the last `learn` kept on this machine (`drawn` for ways with variation, `kept-back` for the people that no change is tried on).

### No two moves are the same

The page goes the usual way, without this. Give `traveller.to` a seed, and it draws one of the many ways a person might go: the same way each time for the same seed. Without a seed it is the usual way. What is drawn was learned ([variation.ts](variation.ts), `variation` in the rules):

- **time:** how much one person's moves differ in pace.
- **timing:** how far each part is ahead of where it usually is, or behind; `shared` is how much of that all parts have in common.
- **aside:** how far each part goes to the side of its straight way, `least` and `slope` times how far it goes. The `place` is of the trunk's middle, halfway from the hips to the neck, because people's hips and chest go to opposite sides of it.
- **harmonics:** how large the finer waves of both are beside the first. A body already drifts a little as a move begins and ends. That is told apart from the waves, or it would be learned as a tremble all through the move.
- **spread:** how uneven it is. Some whole moves stray far more than others, and some parts of a move.

Hands that bear the body and hands that are together stay so. A drawn way that would whip a knee, a foot or an elbow round is drawn again. As a check, `learn` learns the rules once more from the moves it drew, and says how near the same numbers they are.

Kicks and punches are never held, so they are not poses. They are learned from as moves, and can be played as takes.

`read kyokushin` says that five of its 1,411 files could not be read, and ends as failed. Their makers left the joints out of them. The other 1,406 are read.

### Can it be told from a person?

`learn` ends with a blind test ([tell.ts](tell.ts), [tell.py](tell.py)). Each of a person's moves is made again by us, from the same start to the same end. Both are turned into the same numbers: when each part moves, how round its path is, how smooth it goes, where the weight is, what the feet do. A classifier learns from some people which moves are ours, and is then asked about people it has not seen. 50% right means that it cannot tell.

On 28 December 2026 it was right 87 times in 100 (85 to 89), and 98 times for the usual way, without a seed. It tells one real person from another 68 times in 100, so that is the mark to come down to. By source it is 73 for the videos, 80 to 91 for the rest and 89 for tai chi, whose moves were made smoother that day. The five collections that came in that day did not change it: tried in the same way without them it is 84 (81 to 87), and karate and tai chi are as near to people in degrees with them as without. A few points either way are only which moves were tried. The feet tell there too: a foot that comes down is on the floor for 69% of a person's move and 9% of ours, as when it leaves and lands is not learned yet. The day before, giving our moves the very strays of the person they are compared with, in place of drawn ones, was still told 87 times in 100 when drawn ones were told 92 times, so most of what is left is in how the body carries a move out and not in how it varies. What tells most is how round the ways are, and that ours are less smooth than people are. The list under it says what gives us away, the furthest off first. As a check of the test itself, people's own moves are called ours at random, and it is right about 50 times in 100.

These numbers judge. A rule may be learned to mend what they show, but from the recordings, never by trying values until the classifier is fooled.

## The grounding study

[Read the illustrated study](https://phylomorph.healtoletgo.com/movement/) · [Report source](../../design/movement/study.html) · [Measurements](results/)

These are offline experiments. The site build needs only the report and two Eye pictures. None of these tools runs in the viewer. The reference measurements use Phylomorph at `afde87a1` on 27 December 2026. Changes to the current rig or solver may change them.

### Try it

From the repository root, with Node 22.18 or newer, run

```sh
node scripts/movement/probe.mjs
```

No download is needed. The probe reads the project's body and [15 converted frames](results/rows.json), sets each on both soles in memory and runs the existing solver at three ages on flat ground and an 8% cross slope. It prints CSV for the native standing control and 90 pose trials. It never edits a scene. A pass is the collision check alone. Check floating supports, skin heights and the largest change of knee or elbow angle separately. The two foot columns sample skin within 14 cm of each ankle. The study shows why even these measurements can miss a pair of hands coming apart.

The pose rows use the body file's root position in metres and its packed parent-relative rotations in moving-bone order. The two-sole assumption is a stress test. Do not promote these rows to the live catalogue without checking their actual supports and appearance.

### Reproduce the source analysis

Python 3.10+ with the standard library and Node suffice. The remaining scripts are for the **original research inputs**. They check the exact 27 December study archive by SHA-256. The archive, third-party recordings and personal video stay outside the repository. The ZIP is needed only for these source comparisons. Keep the inputs local. No script fetches them.

From the repository root, choose the local paths and work in a fresh output directory. Inventory and reach refuse to overwrite an earlier CSV.

```sh
tools="$PWD/scripts/movement"
bundle="$HOME/Downloads/Phylomorph-agent-handoff.zip"
take="$HOME/Downloads/144_30.bvh"
cd "$(mktemp -d)"
python3 "$tools/inventory.py" "$bundle"
python3 "$tools/screen.py" "$bundle" > rows.json
python3 "$tools/reach.py" "$bundle"
python3 "$tools/verify.py" "$bundle" "$take"
```

- **inventory.py** reads the 291 pose files, checks the first skin of each source GLB, counts video rights notes and writes poses.csv and takes.csv. The contact groups describe names, not load.
- **screen.py** converts the 15 selected source poses to the current rig. Compare the parsed JSON with results/rows.json. The trial omits rest-axis corrections. It removes the original heading for a still pose only.
- **reach.py** writes reach.csv. Each of three takes by one person is predicted from the other two. Distances are in shin lengths. The comparison is exploratory.
- **verify.py** additionally needs the [pinned CMU take](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/data/144/144_30.bvh). It checks the digest, reads that specific BVH hierarchy and compares positions with 1,240 sparse frames. It is intentionally limited to this fixture.

### Sources and credit of the study

[Open Yoga Poses](https://github.com/syntithenai/open-yoga-poses/tree/36b699fb4c7b05d707094539077a7270bc07f11e), © Steve Ryan and Open Yoga Poses contributors. The catalogue extract, converted pose samples and derived pose measurements here are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changes include selection, coordinate conversion, mapping to the Phylomorph rig, packing and grounding. See [upstream attribution](https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/ATTRIBUTION.md).

The motion data used in this project was obtained from [mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217. BVH conversion by Bruce Hahne. The inventory links to the exact source files. Only measurements and source references are included.
