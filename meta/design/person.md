# Another person

Shawn, 2026-12-23: "introduce the human form that we had in some previous demos, bringing it in to Arising in a way that is philosophically appropriate ... This is not a human representing yourself. It's just another human ... so we can see them. Don't bother animating them." (Tulku)

## What it is

Someone else is in the meadow, sitting, looking at the same mountain. They are not the experiencer: the Eye never moves to them, they carry no light of their own and no label, and in this scene nothing in the interface refers to them (that is this scene's choice, not a rule: nothing here is outside the experience). They appear as everything else appears: on the ground, in the same sun, wind-worn grass and haze, casting a shadow.

They are "a person and no one in particular" (docs/ink/human-form.html): the Human Form body, which has a quiet, faceless head. They are clothed. They keep still.

## How it is said

```
part someone = person { where = @10.5°/15.5m; facing = 50°; pose = "lotus"; age = 45 }
```

with, in the prelude:

```
// A person: where they are, the bearing they face, how they hold themselves and their age in years.
// They keep still. pose: "standing", "seated", "warrior", "triangle", "dog", "reach", "supine" or "lotus".
let person = object {
  input where: Place
  input facing: Angle = 0°
  input pose: Text = "standing"
  input age: Number = 30
  input skin: Matter = skinMatter
  input clothes: Matter = clothesMatter
}
```

## How it is made

- The body is the Human Form's own: MakeHuman's, CC0 (docs/phylomorph/body.bin), read, aged, posed and skinned by src/phylomorph/body.ts unchanged, at build. The page is given the finished surface, not the rig.
- Each corner also carries which of 64 ways of the sky the body leaves open to it, so its own shade follows the sun and the sky without a ray at run time.
- `src/arising/people.js` draws them as a solid layer with the light every layer shares. Grass is pressed down where they are, as it is round a small rock.

## Language check

- Words: `person` (the canon's and body.ts's word), `pose` and `age` (body.ts), `facing` (a bearing, as every way in the scene is), `skin` and `clothes` (body.ts's layers, each a matter).
- Kinds: one new form in the prelude, a part of the world. It can be named, passed and overridden as any object. A person takes no `number`, as nothing about them is drawn by one, and age is 1 to 90: both refused by name.
- Kernel: unchanged. An object with inputs, read by eval.ts beside rock and tree.
- Second paths: none. The body's shape has one source, body.bin.
- Holes:
  - A person cannot be the `of` of a population: `scale` has no meaning for one, and all would share a pose, an age and a bearing. Refused by name.
  - Pose names are Text, checked against body.bin's own list at build.
  - They cannot transform (intention 5), breathe or move: the page has a baked surface. The way back is body.bin, which has the rig.
  - The experiencer's own body, and a second experiencer (intention 10), are other work.

Reviewed by Orin on 2026-12-24: approved with changes, all taken above.
