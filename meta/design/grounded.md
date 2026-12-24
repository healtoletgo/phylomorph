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
4. **The limbs reach** from the trunk to those ends. A knee or elbow is one number, its swivel round the line from root to
   end, taken part way between the two poses'. One place decides it and nothing after it chooses again.
5. **Nothing under.** The skin, carried as it is drawn, is measured against the ground: a hand or foot goes up by what would
   sink, anything else takes the body up, and the limbs are laid again.

A held pose is made once and kept. A frame of a move costs about 1 ms of CPU a person on this Mac, and the page's opening a
few tens of ms a person. `bodies.js` still lets soft flesh give way where it meets the ground (under 1 cm).

`tests/grounded.test.ts` fails for any pose or move, on flat, a 20° slope and rough ground, whose bearing parts are off the
ground or that has anything under it, and for a knee or elbow that swings faster than 250° a second.

## What it does not do
Joint limits are the poses' own, not enforced. Balance (weight over what bears) is not checked. `hovers` is made but no
pose uses it. A new pose with a new kind of support needs a new word here.

Language check
- Words: `bears`, `hovers`, `sole`, `ball`, `instep`, `palm`, `knee`, `seat`, `hips`: ordinary anatomy, one meaning each.
  No registry has them; no scene file writes them yet (they are in `bearing.ts`, beside the poses' names).
- Kinds: a stance, one per pose: what bears, or a height. Nothing else gained or lost a kind.
- Kernel: none; poses, moves and the ground's height, which the scene already has.
- Second paths: removed (the anchor table, its build script and cache, the second solve, the 2 mm clamp). The explorer
  still lays hands and toes flat on level ground in its own poses; the maker sets the ends again from the ground.
- Holes: a person can now be on any ground and can hover by asking; a scene file cannot yet say either.
