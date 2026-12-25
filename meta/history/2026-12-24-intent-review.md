# Arising against Shawn's intent (24 December 2026, evening)

By Bardo, at 02d62e78. The standard is the full statement in [the principles](../principles.md), restored tonight. Three
new reviewers covered what earlier reviews had not: expression, demand, and the experience itself. The recommendations
of [the first review](2026-12-24-lean-and-loud.md), [Codex's](2026-12-24-lean-and-loud-codex.md) and
[the third](2026-12-24-lean-and-loud-bardo.md) were judged again. **Where this page and an earlier one differ, this one
holds.** Nothing has been fixed yet.

**In short.** The picture is rich, and the language beneath it is sound. But the scene does not yet own the picture,
nothing in a scene can follow anything live, and the experiencer has no body. Those three matter more to the intent than
any amount of tidying, and most of the earlier plan was tidying.

**What was lost, and how.** The principles page had been shortened. It dropped "with the least specification, machinery
and computation" and "derive dependencies", and it ranked the principles, which this statement does not. Reviewers told to
judge by it could not see what it left out. So one of them proposed deleting the expression graph, and I agreed.

**Seen** = I checked it myself. **Ran** = a reviewer ran it. **Read** = from the source. **Eye** = judged from pictures.
No phone was used.

## Findings and recommendations, by what they give the experience for what they cost

### 1. What a scene says must be seen, or refused where it is written

*"Scene and score languages drive all authored appearance and behavior." "Never disguise unsupported behavior as
successful execution."*

- A red horizon on the scene's own sky compiles, and no drawing code reads it: the colours are literals in `day.rs:172`
  (seen). The meadow's own `damping` and `lean`, two patches written with care, do nothing (seen).
- Parts in the wrong place vanish (seen). A second grass and a third range's relief do too (ran).
- The land build knows `alpine`, `hills`, `coast` and `river` by name. Renaming the hills, or leaving out the river, fails
  with an internal error (ran).
- Of about 23 drawn layers, a scene reaches the look of about 7. Clouds, dawn, swell, moon, mist, stars, seed and becoming
  are decided in code (read).

**Do:** join the sky's colours to the scene. Refuse what nothing reads. Find ranges and rivers by what they are. Then bring
the hardcoded looks into the prelude, those an artist wants first: sky and dawn, clouds, swell, the light of attention.

**Why first:** each one adds expression by removing a decision from code. No new idea is needed.

### 2. A value in a scene may follow something live

*"Express relationships directly rather than encoding their consequences." "Do not introduce a fundamental concept until at
least two substantially different phenomena genuinely require it."*

- `mist = 0.5 * breath` is refused (seen). The one such relationship, the breath stirring the wind, is a line of JS
  (`mountains.js:201`).
- The third review's trial, footfalls and fireflies, was too easy: both are small lights.

**Do, as a trial:** let a value name the breath, and use it in three unlike places: the wind, the mist and the horizon. It
passes if the line of JS goes, a still scene costs nothing more, and a fourth use needs no new code. Drawing things of
light from one definition comes after, if this passes.

**Why:** it is the smallest addition that gives scores, dreams and impossible relationships at once.

### 3. The one who experiences has no body

*"The first-person perspective is fundamental." "The subjective body is itself an appearance."*

- Looking down shows grass and flowers: no torso, hands or shadow (seen). The only body belongs to someone across the
  meadow.

**Do:** design it first, with Shawn: the same body as the person's, cloned and seen from its own eyes, at any transparency.
Bodies, poses and breath exist already.

**Why:** it is the widest gap between the philosophy and the page. It is third only because it needs a design.

### 4. A thing takes part because of what it has, not what it is

*"A property works wherever its prerequisites are satisfied, regardless of the kind of thing possessing it."*

- People, the sun, the moon, the stars and the meadow's flowers can be attended to and can become. Rocks, trees and water
  can do neither (ran). The first review found this, and my plan lost it.
- Nothing can be given a glow (ran). A colour cannot be written inside the thing that wears it (seen).

**Do:** anything with a place and a look can be attended to and can become. Remove the two lists of things
(`becoming.js:159`, `attending.js:43`).

### 5. The calm parts of the experience break the spell

*"Aim for dreamlike naturalism." "Avoid unnecessary discontinuities." "Prefer meaningful continuous transformation to
arbitrary crossfades."*

- **Sunrise snaps.** Brightness goes from 67.5 to 84.3 between 5.96 and 5.99 hours: under a tenth of a second when a day
  passes in a minute (seen).
- **The sea at night is a black slab** under a bright moon, with no light on the water (seen). Birches look more lit at
  night than at dusk (eye).
- **Becoming** thins the person away in a stipple, which is a fade, among flat confetti (eye). **The breath** is a flat
  amber disc that lights nothing (seen).
- **Touching the sky** makes a white glare like a second sun (seen).

**Do:** each is one repair, judged in motion. The breath and becoming should be lit by, and give light to, what is near.

### 6. The interface shows the machine before the experience

*"Keep the experience itself primary." "Expose only the interface currently needed." "Let curiosity reveal progressively
deeper capabilities."*

- Consciousness opens on CPU and GPU figures and loading notes; Pause and Stop come below them (seen). A benchmark and a
  build number stand among the forms, and nothing at rest says there are practices (eye).
- The canvas cannot be reached from the keyboard, and the large text setting changed only the note box (ran).

**Do:** practices and thoughts first; figures one step deeper. The monitor stays live at all times, as Shawn asked.

### 7. Work follows demand, by one rule

*"Nothing is evaluated until demanded. An answer remains settled until a relevant dependency changes."*

- **Keep the expression graph.** It already does this for the sky and the light: 2,646 of 5,379 calculations are never
  reached and are dropped; when the wind changes 9 are done again, and none when all is still (ran). Most drawing bypasses
  it because it has no loops, textures or storage. Giving it those would make a second shading language.
- **The smaller mechanism:** a pass's inputs can be read from its shader's own text. A script did it for 97 entry points
  with no shader changed (seen). It does not see what comes through a pass's own buffers, such as the waves' clock; those
  must be named by hand, and a missing name refused.
- It would have caught what we found by hand: mist re-picks the meadow, 0.3 to 0.5 ms (measured; the fix is one line,
  `seasonIn`). Waves, sway and cloud shadows are made with none in view. A timer runs 8 times a second for ever.
- With land in view the picture never settles, even with no wind (read).

**Do:** the small fixes now. Then a trial on four passes, each with its inputs, whether it is wanted, and the reason it
ran. It passes if the pictures are identical, the waste stops and the code gets shorter. The reasons then answer "why did
this cost time?", which nothing answers today.

### 8. Failures that empty or strand the experience

*"Keep the last valid experience when possible." "Preserve authored work through failures and recovery."*

One missing file empties the scene. A stopped GPU leaves no record. Reset leaves practices going. A bad address strands the
visitor on a dark page. Damaged notes block saving. Details are in [the third review](2026-12-24-lean-and-loud-bardo.md).

**Do:** first in time, though not in importance. They are small, and a floor under the rest.

## The earlier recommendations, judged again

| Recommendation | Verdict | Why |
|---|---|---|
| Delete the expression graph for hand-written shaders | **Withdrawn** | "Derive dependencies automatically from expressions" |
| Footfalls and fireflies as the trial | **Replaced** by the breath in three places | Not two different phenomena |
| Leave out "one table of forms" | **Changed**: no table of kinds, but the lists of kinds must go | "Do not dispatch behavior by arbitrary categories" |
| Refuse what the language drops | Kept, and join the sky to it | Refusing alone gives the artist nothing |
| The kernel owns shared numbers | **Changed**: the scene owns them, the kernel carries them | "scene: owns authored state" |
| The scene reaches what draws by name | Kept | "One authoritative source per fact" |
| Everything that happens is a value changed for a while | Kept, after the breath trial | "score: advances authored state through time" |
| `when` works out one side; water and sway only in view | Kept | "according to actual demand" |
| Codex's ten | Fixed the same day; they stand | |
| First review: one roster, `place`, `moving()` | Mostly done; `moving()` should be derived, not kept by hand | "Derive secondary state" |
| Move the live parts out of `src/landfall`, then delete the rest | Kept, late | It gives the experience nothing by itself |
| Freeze the old studies as built pages | Only if they stand in the way | Neutral to the intent |

## What is built, and what is still a direction

| In the full statement | Today |
|---|---|
| Clone and modify; a change to an archetype reaches its clones | Built. One member inside a cloned group cannot be changed alone |
| Defaults editable, suppressible, replaceable, freezable | Editable. `omit` fails on most; freezing a thing's number is awkward |
| Scene and score drive all appearance and behavior | Partly: about 7 of 23 layers' looks |
| Authored and inferred forms behave identically | Mostly. Writing a place's height is refused |
| Relationships, not coordinates | Partly: the shore, plants by the river. Foam, groves and field rocks are coordinates |
| Dependencies derived; settled until changed | In the sky and the light. By hand elsewhere |
| CPU and GPU mean the same | In the graph. Not checked in hand-written shaders |
| Everything may transform | Six kinds of thing |
| One experiential space, interface included | A direction. Today the interface is panels |
| The subjective body | A direction |
| Explain why something appears, changes or costs time | A direction |
| Picture, controls and source are one description | A direction |
| Continuity in turns, zoom, mist and season | Built, as far as sampled. Sunrise and becoming are not |

Some design pages claim more than this: `light.ts` ("an artist can overrule any of it"), `language.ts` ("Accepted means
drawn"), `intro.ts:230`. They should say what is true.

## Order of work

1. **The floor:** finding 8, and the one-line and small fixes of 7.
2. **The spell:** sunrise, moonlight on the sea, the glare of a touch.
3. **The scene's word counts:** finding 1.
4. **Trial: the breath in three places** (2), after a language review of its word.
5. **Trial: four passes that know their inputs** (7).
6. **Anything may take part** (4), with becoming and the breath as light.
7. **Design with Shawn:** the experiencer's body (3), and the interface (6).
8. **Then** the moves and deletions.

## Not judged

Sound, frame rate and heat on a phone, the feel of a drag, a screen reader, and interrupting a becoming halfway.
