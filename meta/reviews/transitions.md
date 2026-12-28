# Ten rounds on the transitions between poses

Shawn asked for this on 28 December 2026: ten times over, take two random poses, watch the way between them, review it against
itself, and make one improvement that helps every transition. At the end, say whether it made a significant difference.

## The answer

**No.** The plain faults that can be measured are mostly gone, but the movement is as easily told from a person's as before.

The best judge here is the classifier in `tell.ts`, which `learn` ends with. It learns from some people which moves are ours, and is then asked
about people it has not seen. It was run on the code from before the rounds and on the code after them, over some 4,050 recorded moves by 68 people:

| It is right, of 100 (50 is a coin) | Before | After |
|---|---|---|
| Our usual way, which the page goes | 97 (95 to 98) | 96 (95 to 97) |
| Our way with a person's variation drawn | 86 (84 to 87) | 86 (84 to 87) |
| One real person from another, the mark to come down to | 66 | 66 |

It tries single moves between two poses, not whole ways by several, so what the rounds did to the choice of way is not in it. It also says what the
rounds made worse:

- **The hips go too far over the standing foot** (round three). Where both feet step they are 7.4 cm from where the person's were, and were 3.4
  before; where one steps, 3.7 and 2.7.
- **Feet swing too wide.** The right foot goes 0.17 of its way to the side, where people's go 0.10 and ours went 0.12.

By the twelve measures and by a critic who looked at stills:

| | Before | After |
|---|---|---|
| Things wrong with each way, by the twelve measures (60 kept-back pairs) | 2.10 | 0.45 |
| Ways with nothing wrong, of 60 | 6 | 44 |
| Feet that slide more than people's do | 82% | 0% |
| Slower than people are | 45% | 7% |
| Limbs that go through the body | 42% | 13% |
| Halts more than people do | 7% | 7% |
| Hands or trunk that stray further than people's | 12% | 10% |
| Steps that follow a recorded person, of those that could | 363 of 463 | 102 of 148 |

| Blind judge, new pairs each time | Preferred before | Preferred after | Same | Mean score, before and after |
|---|---|---|---|---|
| After round ten, 12 pairs | 10 | 1 | 1 | 2.75, 2.17 |
| With the arms mended, 12 pairs | 5 | 6 | 1 | 2.75, 2.75 |

The version in the first table came after these two, with the recorded ways and the floor mended, and **has not been judged blind**. Its
library was built anew as well, and a seed picks by place in the library, so its 60 pairs are not the same 60: before that, on
the same pairs, it was 0.58 things wrong with each, and 41 with none.

How far to trust that:

- **The measures were ours, and we worked to them.** They favour short, simple ways. The kept-back pairs guard against tuning to
  a pair, not against tuning to the measures.
- **The rounds threw out the recorded ways, and no measure noticed.** Before them, 363 of the 463 steps between poses that could follow a
  recorded person did so (60 kept-back pairs). After them, 1 of 45. Round two dropped needless poses on the way, and by mistake charged a recorded
  way for stopping at each. The measures rewarded it: short made ways have fewer faults to find. It was found only by counting. Mended,
  it was 81 of 128, and 102 of 148 with the library built anew. Never cutting across a recorded way gives 420 of 492, but wanders again: 1.08 things wrong with each, half of them too slow
  (on the tuning pairs).
- **Round two hurt the arms as well.** They made one movement of their own past the poses on the way, so somebody rising from the floor held an
  arm behind their head. That is taken out. It cost something: limbs through the body had been at 10%.
- **The judge is weak.** It looked at 20 stills of each way, which show neither speed nor sliding well. Given four real recordings beside
  our ways between the same poses, it took the recording twice of four and scored them 2.75 against 2.62. It can't
  tell a person from ours, so it can't show that ours came closer. Twelve pairs is also few.
- **The kept-back pairs are no longer quite kept back.** After the first blind review two of them were looked at, and the arms were mended by one;
  the lost recorded ways were counted on them. The next test needs new pairs.
- Nobody has yet watched the result move.

## How a round went

`node scripts/movement/review/round.ts N out.png` draws the pair of seed N as 20 moments from two sides and measures it. The twelve measures
(`review/measures.ts`) are held against 774 recorded moves by 81 people (`people.json`); “wrong” is past what 97 in 100 of theirs were.
Rounds took seeds 1 to 10, no pair twice. Changes were tuned on 60 other pairs (from seed 2000), and the end was measured on 60 kept
back (from 1000). `round.ts every 60 1000` measures those again; `--of DIR` does it for another copy of the code.

## The rounds

1. **Standing, both hands ahead → wide stance, both hands down.** The feet slid 0.79 m, a few millimetres off the floor; the arms went
   first and the stance after. *Now* feet with nowhere to go stay planted, and a step lifts, rolls and then goes. Sliding: 81% of ways to 3%.
2. **Lying, both hands ahead → on the left leg.** 8.1 s by eight poses, arms wrapped behind and through the thighs. *Now* needless poses on
   the way are dropped, and rarely seen ones cost more: 5.6 s by three. *Taken out after the blind review:* arms that made one movement
   past the poses on the way.
3. **Standing, right hand up → wide stance, right hand out.** Nothing measured was wrong, but it looked like a mannequin: no weight
   went over the standing foot. In 93 recorded steps the hips came to 11 or 12 cm from it; ours stayed 20 cm off. *Now* 11 to 12 cm.
4. **Standing, right hand up → on the right leg.** Everything moved at once. In 637 recorded moves of the hands, each hand moved for part of the
   time and they peaked apart. *Now* each arm has its own time, and the one with further to go sets off first.
5. **On the left leg → standing, both hands out.** The hip was wrung: the knee of a nearly straight leg had been read up to 180° wrong.
   *Now* knees bend the way the foot points; legs more than 60° out went from 381 to 210 of 4,312.
6. **On the left leg → Seated Forward Bend.** Down to the floor on one leg, hands in the air. *Now* a way that takes great strength costs more:
   it squats, sits and folds.
7. **Standing, right hand down → knees bent, left hand close.** No fault to see but slowness. The round went to limbs that pass
   through the body: arms are carried round it. 27% of tuning ways to 18%.
8. **Lying → on the right leg.** Convincing, but the shins brushed through each other. *Now* legs are parted. To 15%.
9. **Left foot ahead, bent knee → bent forward, both hands close.** Read well; the left arm swung wide. Recorded hands bowed 0.23 of
   their way to the side, ours 0.29. *Now* 0.22. The first try jolted at both ends, so it is eased in.
10. **Standing, right hand out → on the right leg, knee high.** Sound. The time went to the worst jolts of the tuning set: knees were
    being corrected in the middle of a move, and are now corrected in the pose. Ways past people's jolt: 8% to 3%.

After the rounds, the tests found fingers and toes up to 9 cm under the floor midway: a last correction came after the floor was
checked. The floor is now checked last. Poses are put right as they are read, and a move begins just in its pose.

## What is still wrong

From both blind reviews, for old and new alike:

1. **The body does not join in.** An arm or a leg moves while the pelvis, trunk, head and other leg stay nearly frozen.
2. **Changes of stance are not real steps.** The weight does not visibly go first.
3. **Actions come one after another,** as between keyframes, or go by a neutral pose and out again.

These are about how the parts of a body go together. Mending one limb at a time does not reach them, and none of the twelve measures sees them.
That is why the numbers got better and the look did not.

## What to do instead

**Let the judge that works choose the work.** It names what gives us away, the furthest off first, and it was here all along. The twelve measures
stay as an alarm for plain faults, no longer as the aim.

1. **Make it quick.** It takes five minutes now, most of it learning. Tried alone on some 1,000 moves it should answer in about a minute.
   The usual way is what is judged, as that is what the page goes.
2. **Each round takes the first thing on its list,** not a random pair. One cause, one change, at most about 20 tool calls.
3. **Keep it only if it helps:** the number comes down by more than its own uncertainty, or the thing itself comes nearer to people's with the number no
   higher; the hips and joints come no further from the recorded person; and no more recorded ways are lost. Otherwise it is taken out the
   same round.
4. **Stop after two rounds in a row that gain nothing,** or after six.
5. **Shawn looks at the start and at the end:** twenty unlabelled pairs of moving films, a recording beside ours. No number replaces that.

The first three, from what it says now: the hips and the feet that the rounds made worse; the head, chest and hips, which are less smooth than
people's; and following a recorded person for whole passages in place of one step at a time, with the first step too, which is always a made one now.

## Four rounds with that judge, the same day

Shawn said yes to this, and it was done as above but for the last point: nobody has looked yet. `node scripts/movement/review/judge.ts` makes some 2,500
recorded moves again, from the same start to the same end, and asks the classifier; it takes 15 seconds. Near 100% right says little of whether it
was harder, so it also gives how sure it was, from 0 (cannot tell) to 1 (certain). It asks about half of the people, and only the end
asked about the other half.

1. **The hips. Kept.** In 376 recorded moves of one step the hips went 0.04 to 0.2 of the way to the standing foot, more for a longer step. Round
   three of the ten had taken 0.45.
2. **Livelier starts and arrivals. Taken out.** People seemed to set off and arrive faster than we do. At every amount the judge was as sure or
   surer, and the limbs came further from the person's: some of that speed was the trembling of recordings.
3. **Lower steps. Taken out.** The feet's path came nearer to people's, but feet were seen to slide in 17% of ways, where none did.
4. **Calmer variation. Kept.** What is drawn at random had finer waves than people's movement shows. The page does not use it now.

Two rounds in a row had gained nothing, which was where to stop; the fourth had been tried along with the end of the third. On the 28 people
kept back:

| | Right, of 100 | How sure | Hips from the person's, one step | both step |
|---|---|---|---|---|
| Usual way, before the ten rounds | 96 | 0.85 | 2.4 cm | 3.1 cm |
| Usual way, after them | 95 | 0.80 | 3.7 cm | 7.9 cm |
| Usual way, now | 96 | 0.83 | 2.2 cm | 3.9 cm |
| Drawn at random, as it was | 85 | 0.47 | 2.6 cm | 3.8 cm |
| Drawn at random, now | 82 | 0.42 | 2.6 cm | 3.9 cm |

**What this shows is that the usual way cannot look like a person.** It is the middle of what many people do, and nobody moves like the middle: its hips
go in a dead straight line. How a person strays from it can hardly be told beforehand from the move (a sixth of it for the hips, a twentieth
for the limbs), so no better rule for the usual way will bring it in. Drawing a way at random does. It counts for some ten times as much as anything
else that was tried.

So the next step is Shawn's to choose: the page has gone the usual way since they asked for random variation to be turned off. As it was then
it jerked more than people do. It is calmer now, and still a little more.
