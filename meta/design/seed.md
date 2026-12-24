# A seed that opens

Shawn, 2026-12-23: "maybe a glowing rock on the ground or something that if you hit it [opens] up into a plant with leaves, translucent leaves that show through the sun ... and then you can interact with those things, and then they would grow out". From the early demos: docs/vegetation/study.html ("An organic interface") and docs/ink/guide.html (leaves that unroll, tip last). (Tulku)

## What it is

A smooth stone lies in the grass near the other person and glows, brighter and dimmer at the pace of a slow breath. Press it and a shoot comes up out of it. Leaves unroll from the stem, base first and tip last, each with its name in it, and the sun shows through them. Press a leaf:

- a **view** turns your gaze there. A quiet button, Back to the leaves, brings it back; so does Escape;
- a **moment** lets the day run on, always forward, to its hour, so the light moves through the leaves as it goes. A new date is taken at once, before the day runs. What a moment leaves out (its date or its hour) stays as it is;
- a **growth** lets everything living grow, or draw back, to its share (brought-forward.md);
- a **shoot** makes the stem grow on, with leaves of its own above. The leaves below stay, folded a little, and still do what they do. Press an open shoot and what grew from it draws back; press another and that one grows instead.

Press the stone again, or Escape while you look at the plant, and all of it draws back the way it came, and your gaze returns to where it was.

- A drag, a pinch or a key stops any turn at once.
- A press reaches at least 22 points to either side of a leaf's midrib, however small it is drawn. A leaf under the pointer holds still.
- Each leaf and the stone is also a real button, laid over it: seen when it has focus, saying whether it is open, and gone from the order while its leaf is.
- With Still on, or reduced motion asked for: no growth, no turn, a steady glow; each is simply there.

This is intention 3 (one experiential space): the interface is a plant in the meadow. It is lit by the same sun, moved by the same wind and hidden by what stands before it. The names are drawn in the leaf. Nothing is only here: a leaf's view must be one of the scene's `views`, which the page's Scene & view control lists, and the Time and Date controls reach every moment.

## How it is said

```
let summit = view { name = "Single summit"; pan = 26°; tilt = 14°; fov = 24° }
...
part opener = seed {
  where = @16.5°/11.5m
  leaves = [
    shoot { name = "Places"; leaves = [summit, river, sea, woods, someone] },
    shoot { name = "The day"; leaves = [
      moment { name = "Dawn"; hour = 5 }, ...] },
    shoot { name = "The year"; leaves = [
      moment { name = "Midwinter"; date = "2026-12-21" }, ...] }
  ]
}
```

Prelude:

```
// A seed: a stone on the ground that glows, and when pressed grows a stem with these leaves.
let seed = object { input where: Place; input leaves: List }
// A shoot: a leaf that grows more leaves. The other leaves are what they give: a view, or a moment.
let shoot = object { input name: Text; input leaves: List }
```

and `moment` may have a `name`, which a leaf needs. A leaf may leave out its `date` or its `hour`; the scene's `opening` needs both.

## Language check

- Words: `seed` and `shoot`, plant words from the demos' own guide (seed, stem, bud, leaf). A random seed is a `number` in this language, so the word is free. `leaves` is the list. There is no `action`, `link` or `button`: a leaf is the thing it gives.
- Kinds: `view` and `moment` are used as they are. A leaf is one of a few kinds, each with one stated effect; another needs its own.
- Kernel: unchanged; objects with inputs.
- Second paths: a view used both in `views` and on a leaf is written once with `let`.
- Holes: weather cannot be a leaf until the page can change it as it runs. A leaf with no name, a `leaves` list that is empty, or one holding anything else, is refused with what to write.

Reviewed by Orin on 2026-12-24: approved with changes, all taken above.
