# A world that answers (2026-12-16)

Status: **a direction to play with, not a design; nothing is built or decided.** What Phylomorph would need so that an
app built on it can let a person touch the world, have it answer, and change it by saying so.

## What it would do

- **Touch anything, and it answers in itself:** it glows, grows, loosens, or sends a wave of light over the land.
- **A program can know the scene:** what is in view, what was touched, the hour, the light, the weather. That program may
  be a language model.
- **A language model can make a world and change it:** a scene is already text in a language, so a model can write one,
  and edit it while it is seen.
- **Saying so changes it:** make it night, make it windier, take that mountain away, stand on top of this one.
- **Things come and go as living things do** (Shawn, 2026-12-16): a tree added to the world grows from a seed, and one
  taken away folds its leaves, shrinks to a sprout and goes into the ground; grass grows and shrinks, and with none the
  land is bare soil. Near or far, at every scale. First trees and grass, then all plants.
- **Words are in the world,** as thoughts that arise and go, and not in a panel laid over it.
- **A real foreground:** things coming in just off camera, within arm's reach, and ink.

It stays what [intention.md](../intention.md) says: first-person experience, painted and not simulated, seen from an eye
that does not travel.

## What Landfall has today, and what is missing

Read from the code on 2026-12-16 (9006985).

| Needed | Today | Missing |
|---|---|---|
| Touch anything | A tap selects the nearest **written part** within 24 px (44 by touch): a rock, a tree, a course (`partAt`, main.ts) | What is not a written part: one stone, the water under the finger, the sky |
| It answers | The selected part is outlined in gold, for editing | Any answer in the thing itself: glow, growth, movement |
| A program knows the scene | The scene is text (Form) and its parts are a tree with paths; time, date, latitude and view can be read | One plain description of the world now |
| Saying so changes it | Time, date, latitude and view can be set; an edit to the text redraws the world | **Weather is a constant** in scene.ts. An edit arrives all at once: nothing grows or leaves gradually |
| Stand somewhere else | The opening fog, and a new place by a new eye | Leaving through the fog and arriving through it, as one act |
| Words in the world | The loading words dissolve into the fog (loading.ts) | Words as things of the scene (intention 3) |
| A near foreground | Grass, stones, trees | Flowers, anything within arm's reach, ink |

## Held against the standing rules

- **No crossfades.** Leaving one place for another is the fog, or the ink, taking it. Words go as the loading words do.
- **Every property works on every kind of thing.** A few general answers (glow, grow, loosen, send a wave), each working
  on a flower, a rock, the water and the sun; never a list of special cases.
- **One wind, one world.** "Windier" turns the one wind the grass, trees, water and clouds share, so weather has to be a
  value of the world first (backlog, section 5, item 1).
- **The eye stays put.** "Stand on that mountain" is a new place, not a walk.
- **Privacy.** Phylomorph keeps nothing a person says to it.

## Open (Shawn)

1. Which comes first: things that answer a touch, weather that can be changed, or the near foreground?
2. Do words in the world have a voice of their own, or are they the experiencer's thoughts?
