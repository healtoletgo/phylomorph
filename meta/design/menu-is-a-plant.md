# A menu is a plant

*Shawn, 27 December 2026, on removing the forms the evaluator knows by name: yes to `menu` next. It follows [no-seed.md](no-seed.md), and is step 3
of [clearing-and-tour.md](clearing-and-tour.md). Status: accepted by Orin with changes, which are at the end and win over what
is above them. All its cuts are built.*

## Today

There are two plants. One is the language's `plant`: strands and shoots, laid out in `prelude.form`, drawn by `plants.js`. The other is a menu:
its stem, its shoots and where each leaf goes are in `growth.js`, partly written a second time in WGSL in `menu.js`. The evaluator knows `menu` by
name, in `LEAVES`. Only a menu's leaves can bear words or be touched, and touching a form can open nothing but a menu.

## What is said instead

```
let menu = plant {
  input name: Text
  input leaves: List                       // what each leaf does
  contents = [strand { through = …; contents = each(leaves, (one, i) => shoot {
    picture = "leaf"; where = …; toward = …; length = 54cm; starts = …
    text = one.name; touched = one }) }]
}
```

1. **`shoot` gets one picture more, `"leaf"`:** a single broad leaf, drawn as a menu's is today, with its veins, its unrolling and the light through it.
2. **`shoot` gets one input, `text`:** what is written on it, as in `words { text }`. `touched` it has already, for every `object` has it; today a plant
   drops it without a word.
3. **`touched` may be a plant with no `where`:** it grows there. On a form that stands, it grows from the ground before it, or out of it if it is low, as
   now. On a leaf, it grows from that leaf, which curls away while it stands. That is all that “a menu in a menu” means. Any such plant will do.
4. **Such a plant is given two things where it grows,** as every plant is given `finest`: `facing`, the bearing it faces (toward the Eye), and `toward`,
   the way it sets out: up from the ground, and from a leaf, the way the leaf went. The layout is worked out from these in the library.
5. **`each` takes a list as well as a number:** `each(list, (one, i) => …)`. And `count(list)` says how many there are, which the layout needs.
6. **`menu` stays as a word of the library,** as `fern` does. The evaluator no longer knows it: it leaves `LEAVES`, and `menuOf` and the `menu` leaf go.

## What becomes of the code

- `growth.js`: the layout (`along`, `nodeOf`, `bendAt`, `SHOOT`, `room`) moves into the library, once. What is left is time: what is open, what draws back.
- `menu.js`: the WGSL copies of that layout go. It draws a strand through any places, and a leaf at any place. It becomes `leaves.js`.
- `choices.js`: `menus` becomes the plants that have opened. A press finds a leaf by its place, whichever plant it is on.

## The cuts, each published by itself

1. **`menu` as a plant,** all of the above, for plants that open at a touch. They may have strands and `"leaf"` shoots.
2. **Plants that stand:** `text`, `touched` and `"leaf"` on a birch in the scene. Until then each is refused by name there, never dropped.
   *This is the test in clearing-and-tour.md: one line puts words and touch on a birch's leaves.*

## Language check

- **Words:** none new for a form. New: the input `text` and the picture `"leaf"`, both used elsewhere for the same thing; `count`; `each` over a list.
  `facing` is `person`'s. `toward` is `shoot`'s.
- **Kinds:** one fewer in the evaluator. **Second paths closed:** two plants, two layouts, a layout in two languages.
- **Holes left:** after cut 1, the ones cut 2 closes. After both, a rock or a person can't have words written on it.

## Changed by Orin's review (these win)

1. **Cut 0 comes first, with no new word:** `menu.js` draws a stem through the places it is given; its copy of the layout goes. (Built.)
2. **`count(list)` is enough:** `each` stays as it is. `each(count(leaves), (i) => … leaves[i] …)`.
3. **`facing` and `toward` are ordinary inputs of every `plant`,** toward the Eye and up unless written. What opens it fills them in.
4. **Time.** A plant is timed by its height, which would open all the leaves of a side shoot at once. What opens at a touch is timed by the distance
   along its strands, over its own longest. The easing, the unrolling and the seconds stay in `growth.js`: they have no words yet.
5. **Cut 1 opens only plants of strands and `"broad leaf"` shoots** (the clearer name beside `"leaves"`, a tuft). A fern is refused by name. So “any
   plant” and “two plants closed” are not true until `plants.js` and this draw the same pieces.
6. **`matter` on such a leaf or strand is drawn, or refused by name.** So are `text` and `touched` wherever they aren't drawn yet.
7. **Every shoot's `touched` is collected at evaluation in one list,** and all that reads `.menu` today reads that: the poses, the views, the
   preloading, the breathings (`eval.ts` listed, `rounds.ts`, `arising-leaves.ts`, `breathing-words.js`, `mountains.js`, `score.js`).
8. **A leaf with no name keeps its own error.** A leaf that has `touched` and no `text` is refused: a screen reader would have nothing to say.
9. **Buttons are kept by plant and shoot,** not by what the leaf does. Before cut 2: a birch is one button, and its leaf is found by place.
10. **A `touched` plant that has a `where` is refused.** `LOW` is measured from the plant's lowest leaf.

A birch's own small leaves are too small to read, so cut 2's test puts a `"broad leaf"` on the birch.

## Cut 1, as built

- **A place answers for its parts:** `p.bearing`, `p.distance` and `p.height`, for the layout needs to know which way `toward` goes. Orin accepted it with
  changes: no height, and no bearing at no distance, are refused and never 0. The bearing of a place whose numbers are still open is refused by name.
- **It is laid out facing south and turned whole toward the Eye** (`openingOf` in `eval.ts`), so a written `facing` is refused for now.
- **What grows from a shoot's own leaf goes the way that leaf went,** which on the inner side is back over the first stem. It used to go on outward. No
  scene has a menu three deep.
- **It cost lines:** the evaluator grew by 240, `growth.js` and `menu.js` shrank by 17.
- **A plant is read one way** (`piecesFrom`): what opens is run through the same program as what stands, with a pen that lays it out. A broad leaf is
  `pen.leaf(…, k)`, where `k` is its place in a list of texts and touches. A loop that needs `leaves[i]` is written out leaf by leaf by itself.
- **Compared:** the buttons over the stone's menu and Places are within 12 pixels of where they were, all but one (15). A plant with a leaning
  stem and two leaves, typed into the page, opened, and a menu grew from its leaf. It reads by night, and by day at a phone's size, in Chrome.

## Cut 2, as built

- **A `"broad leaf"` grows on any plant that stands,** with `text` and `touched`. `paperBirch { …; contents = [contents, strand { …; contents =
  [shoot { picture = "broad leaf"; text = "Breathe"; touched = breathing {}; … }] }] }`, typed into the page, does it.
- **Its limb holds it.** Where it starts is carried by the same `carry` that moves the branches (`HELD_WGSL`, `plants-wgsl.js`), not by a wind of its
  own; only its flutter is its own. It opens when the plant has grown to it, and rolls up as the plant's own leaves fall. It still turns its face to the Eye.
- **A definition can include what it replaces.** `contents = [contents, …]`, `height = 2 * height`. The rule was: a name inside its own definition means
  the one outside. Now, with none outside, it means the one it replaces; with neither it is a loop, as before. Orin accepted it with changes: it is told by where
  it is written, never by what happens to be being worked out, and a function that calls itself is still a function that calls itself. One of his went too
  far: in the body of another form a name means the finished thing, or `river { touched = attending { on = [river] } }` would break. Outside still wins:
  under a scene's own `let h = 7`, `h = 2 * h` is 14.
- **Refused by name:** a plant growing from such a leaf; a broad leaf in a population; `matter`, `outward` or `starts` on one.
- **Known faults:** a press finds a leaf where it is with no wind, and through what stands before it. The crown's own shade doesn't fall on it. A
  menu that stands by itself needs `facing`, `height` and `name` written.
- **Looked at:** three leaves on a birch by day, in 24 m/s of wind and at 45% grown, in Chrome. Not by night, nor on a phone.
- **“Less code than before” is not met.** The two layouts and the second reading are gone, but what replaced them says more and is longer.

## Where cut 1 began

- **Evaluator** (`eval.ts`): `piecesFrom` gives the pen numbers only, so `text` and `touched` go in a table beside `matters`, with an index in
  `pen.shoot`. `toward` is a place: three open numbers put together as `slope` is, in `madeOf`. `touchedIn`, `menuOf`, `givenBy` and `LEAVES` change.
- **Growth** (`growth.js`): `lineOf`, `nodeOf`, `along` and `bendAt` are the layout to move into `prelude.form`. `createGrowth` keeps the time.
- **Drawing** (`menu.js`): a stem already takes any line of 29 places with their widths; a leaf already takes any place.
- **To compare:** with motion reduced, open the stone's menu and then Places, before and after. Cut 0 left 8 pixels more than 8 levels apart.

## Done when

The evaluator has no `menu`; no layout is in JavaScript or WGSL; the stone's menu looks and answers as it does now, by day, by night and on a phone; a
plant other than `menu`, typed into the page, opens at a touch; and, after cut 2, there is less code than before, counted without tests.
