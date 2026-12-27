# Grounded: a body is made on the ground it is given

Shawn, 2026-12-24: poses and body animations are, by construction, grounded on the earth, flat or not, unless a pose asks
to hover. Feet and hands are the anchors and the motion is relative to them; nothing goes under the earth.

## What was wrong
The body was made in the air from the explorer's poses and routes, then moved onto the ground by a second solve from a
baked table of anchors, then clamped. A part counted as down when it happened to be low and still, so a tilted sole or a
hand on its way could be centimetres up, and two solves chose where an elbow pointed, frame by frame.

## How it is made now (`src/arising/grounded.ts`)
The maker is given a move (two poses and how far between them) and the ground (a height for any spot). There is no other
input it could float a body from.

1. **A pose says what bears it** (`bearing.ts`): `bears` a list of `sole`, `ball`, `instep`, `palm`, `knee` (each `.L` or
   `.R`), `seat`, `hips`; or `hovers` so many metres. A pose with neither is refused by name.
2. **Set down once.** Each held pose's feet and hands get a place on the ground, chained from the pose before, so what
   stays down does not move. A sole or palm is turned to lie along the slope; the height is found from the skin's own shape.
3. **Between poses** what bears in both stays planted; what moves goes over the ground and comes down onto it, one foot and
   then the other. The trunk follows, settling on the seat or hips when the pose says so.
   A hand may lie on a knee (`rests`, in `bearing.ts`): it goes where that knee goes, down to the ground with it in the
   lotus, and further up the thigh if the arm is too short. The explorer's default body sits with its knees 30 cm up and
   its hands on them; our knees were brought down, and the hands had stayed in the air.
4. **The limbs reach** from the trunk to those ends. A knee or elbow is one number, its swivel round the line from root to
   end, taken part way between the two poses'. One place decides it and nothing after it chooses again.
5. **Nothing under.** The skin, carried as it is drawn, is measured against the ground: a hand or foot goes up by what would
   sink, anything else takes the body up, and the limbs are laid again.

## Sitting down and standing up (Shawn, 27 December 2026)
The Human Form's own ways between sitting and standing swung round a quarter turn on the seat, and from the triangle down to the lotus one
leg folded behind. Now, between standing and a seat, a way is played without its turn, and sitting down is standing up backwards
(`wayOf`, `moves.ts`). The yoga goes back from the triangle through the warrior to standing, and sits from there. A test refuses more
than 6° of turn. Ways between a seat and any other pose than standing are as they were, turn and all.

## Never through themselves (Shawn, 27 December 2026)
The solver knew the ground and not the body: both arms went through the legs as they sat or stood, and a thigh through the chest from
the dog to the fold. Now the body is sixteen rounded bars about its bones, as thick as its skin (`apart.ts`), and two that no joint joins may
be no nearer than 70 % of their thickness: the rest is flesh that gives. For each move the whole way is looked at first, eight moments a
second, and each limb takes the way that meets least, goes least aside and turns least (`clears.ts`): legs, then arms. What bears
stays where it is. If that still touches once smoothed, it is chosen again with more room. A held pose is eased the same way.
The build refuses a round where one part is more than 3 cm deeper in another than flesh gives, and names the poses and the parts; the tests allow
1.5 cm, on all three grounds. The bars are rough: fingers, and folds within one limb, are not looked at. The breath, laid on by the page
after, is not either: it moves an arm 2 cm at most. A foot set down is now worked out once, which paid for most of the time this takes.

## Breathing (Shawn, 27 December 2026: their chest should rise and fall)
The one breath moves them, as in the Human Form explorer. The skin and clothes swell over the chest, ribs and belly by the explorer's
own shapes, near its deepest (`deep`, `scripts/phylomorph-body/bake.js`): the chest comes about 25 mm forward. Its natural depth, which was baked before,
moved it 4 mm, and nobody saw it. The upper back opens, the collarbones rise and the head follows (`breathes.ts`), on the page, after the
moves are played. A hand on a knee or on the ground stays there; any other arm hangs from its shoulder. Lying or on the hands, the joints
are still and only the skin swells. The breath's shapes in `body.bin` were rewritten from the explorer's data, not by a whole new bake.

## Solved when the scene is built, played on the page

The solver is too slow for a phone, so `npm run arising` runs it on the real land (`scripts/arising-motion.ts`) and keeps
the moments of the round that a blend needs: the solved round is looked at 15 times a second, and split until the blend
of the kept moments is within 3 mm (`src/arising/playback.ts`). The page reads and blends; it has no solver. The pose a
person opens in is in `people.bin`; the rest is `motion.bin`, fetched after. If it does not come, or was made for another
person, round, body or ground, the page says so and they keep the opening pose. A person still, out of view or past 150 m
is not worked out.

| One person, this Mac (Node) | solved on the page | played |
|---|---|---|
| a frame, mean (worst) | 1.1 ms flat, 1.6 rough (7.5) | 0.004 ms (0.005) |
| left to collect, a frame | not measured | 36 kB |
| set-up as the page opens | 45 ms | 1.5 ms |
| `npm run arising`, the person, land or solver changed | 3.3 to 3.9 s | 8.9 to 10.5 s |
| `npm run arising`, only the rest of the scene changed | 3.3 to 3.9 s | 3.7 s |
| `npm run arising`, nothing changed | 0.3 s | 0.4 s |

The worst frame is the slowest at the best of its four times round: single slow ones, up to 2.5 ms, were never the same frame
twice, and most had no collection in them, so they were the machine's.

`motion.bin` is 104 kB gzipped, and `people.bin` 135 kB less than it was (the page no longer needs the explorer's clips).
That is over what the quick check allows, the once, when what it is solved from changes: build first. Solving
stretches of the round beside each other would bring it down.

## What is measured
`npm run test:grounded` (about 8 s) fails, on flat, a 20° slope and rough ground, for a bearing part off the ground, for
anything more than 2 cm into it, and for a knee or elbow that swings faster than 250° a second; the moves are checked as
played, between the moments kept, and lifting a palm, a foot or a knee by 3 cm has to fail. Held poses are checked as
solved. Flesh may be 1 cm off the ground where it bears (1.8 cm on rough ground).

## What is not reached
What a pose cannot reach is said, by the build and in the page's messages, over 1 cm: on the scene's ground, nothing; on a
40° slope the dog's feet float 30 cm. No stance is narrowed or shortened to make up for it. Of the 90 moves
between two of the ten poses, ten make a joint jump (over 0.4 m in a tenth of a second), as a leg folds so tight that its
knee has no one way to point: fold to warrior, triangle or lotus; cobra to warrior, triangle or tree; lotus to or from
dog or plank. The build refuses a round with one and
names the two poses. Rocks and water are not part
of the ground: the page says when a person stands in either.

## What it does not do
Joint limits are the poses' own, not enforced; a stance that hovers is refused below 0 or if not a number. Balance (weight over what bears) is not checked. `hovers` is made but no
pose uses it. A new pose with a new kind of support needs a new word here.

Language check
- Words: `rests` (what lies on another part of the body, where `bears` is on the ground), `bears`, `hovers`, `sole`, `ball`, `instep`, `palm`, `knee`, `seat`, `hips`: ordinary anatomy, one meaning each.
  No registry has them; no scene file writes them yet (they are in `bearing.ts`, beside the poses' names).
- Kinds: a stance, one per pose: what bears, or a height. Nothing else gained or lost a kind.
- Kernel: none; poses, moves and the ground's height, which the scene already has.
- Second paths: removed (the anchor table, its build script and cache, the second solve, the 2 mm clamp). The explorer
  still lays hands and toes flat on level ground in its own poses; the maker sets the ends again from the ground.
- Holes: a person can now be on any ground and can hover by asking; a scene file cannot yet say either.

## At rest (2026-12-27)

The Human Form's lotus was held up, not rested in: the chest behind the hips, the shoulders raised, the hands past the
knees on straight arms. `src/arising/settles.ts` lets it down once, when the body is read, and eases that into the ways to
and from it. The two sides differ a little. The clothes are made in `scripts/arising-clothes.ts`: free of the skin, drawn
over its hollows, a few folds, an edge with thickness. Both are baked; the page does nothing more.

The light on a person has two parts that were missing: the sunlight the ground gives back (`returned`, light.wgsl), and
their own colour where their body hides the sky. Lips, ears, cheeks, nose, fingers and heels share one number, how much
blood shows. The scene's own breath is 44% in and 56% out; its depth is as Shawn accepted it.
