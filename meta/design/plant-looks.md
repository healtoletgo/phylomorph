# What a kind looks like

Step 3 of [scene-source.md](scene-source.md), 2026-12-24 (Dakini). **Shawn said yes to all four choices below. All four
steps are built; what differs from this page as first approved is under "As built".**

## In short

A rock in the scene says what it is made of, and the page draws it so. A tree cannot: its colours are tables in the drawing code. This gives plants, flowers and soil the same word rocks have, `matter`. Then this is a red maple, written above the world, and nobody opens a shader:

```
let redMaple = broadleaf {
  height = 11m; crownWidth = 9m; crownBase = 2.6m
  autumn = matter(color(0.50, 0.17, 27°, 1)..color(0.58, 0.18, 38°, 1), 0.8,
    color(0.48, 0.16, 27°, 1)..color(0.56, 0.17, 38°, 1)) }
part mapleByTheRiver = redMaple { where = @171°/46m }
```

The picture does not change when this is built, but for one thing: falling leaves have autumn colours of their own today, a little unlike those on the tree they fall from. They would take the tree's. Every other default is the number in the code today.

Orin reviewed this on 2026-12-24 and approved it with changes; they are in.

## What Shawn decided (yes to each, 2026-12-24)

1. **Kinds of tree get names.** The scene would say `pine { … }`, `whiteCedar { … }`, `paperBirch { … }`, `broadleaf { … }` instead of `tree { habit = "paper birch" … }`. I recommend it: a birch's colours and its way of growing then arrive together. `habit` stays underneath. It says how a tree grows, and also which leaf shapes and bark pattern it is drawn with.
2. **Two trees of a kind differ a little in colour.** Today each lies somewhere between two colours. I recommend writing that as a range, `one colour..another`. It lets a range hold colours, for everything that has a number of its own, rocks too. It is a small growth of the language itself.
3. **Flowers become a list on the grass**, each kind with its petals. Their order matters, since neighbours in the list grow mingled, as they do in the meadow today. I recommend it. The flowers that people and lights turn into would come from the same list; today they have a second one.
4. **Left out for now:** how thick a trunk is, how far it leans, its roots, the pattern of its bark. Nothing in Bellstone Estuary asks for them, and each needs a shape and not a colour.

## The words

Every look is a `Matter`: a colour, a roughness and what light it lets by.

| On | Input | Replaces, in code |
|---|---|---|
| `tree`, `shrub`, `fern`, `reed` | `foliage`: its leaves, needles or fronds | `LEAF`; a reed's green, in `lit_cs` |
| `tree`, `shrub` | `bark` | `WOOD` |
| `tree`, `shrub`, `reed` | `autumn`: what the foliage turns to; its own foliage, if it does not turn | `TURNED`; falling.js's own two colours |
| `tree`, `shrub` | `leafFall`: the share it sheds, 0 (evergreen) to 1 (bare) | `turningOf`, and the list of shedding trees in falling.js |
| `reed` | `plume` | `LEAF`, row 3 |
| `grass` | `matter`, which it has | `MEADOW_ROOT` and `MEADOW_TIP` (blades.wgsl, and again in grass.rs), which ignore it today |
| `grass` | `flowers`: a list of `flower` | `SPECIES`, `PETAL`, `MIDDLE`, `PETALS`, `WIDE`, `CUP`, `ACROSS`, `INNER`; becoming.js's own `PETALS` |
| `ground` | `soil`, `pebbles` | the same two colours, written in land.wgsl, land.rs and stones.js |

`foliage`, not `leaf`: a `leaf` is already what the seed's stem opens into.

```
let tree = object {
  input where: Place
  input height: Length
  input crownWidth: Length
  input crownBase: Length
  input stems: Number = 1
  input habit: Text        // how it grows: "pine", "broadleaf", "white cedar" or "paper birch"
  input foliage: Matter
  input bark: Matter
  input autumn: Matter = foliage   // the same: it does not turn
  input leafFall: Number = 0       // the share it sheds: 0 evergreen, 1 bare
}
let paperBirch = tree {
  habit = "paper birch"
  foliage = matter(color(0.465, 0.089, 134°, 1)..color(0.508, 0.091, 129°, 1), 0.8, color(0.581, 0.125, 124°, 1))
  bark = matter(color(0.866, 0.003, 40°, 1)..color(0.902, 0.002, 345°, 1), 0.9, 0)
  autumn = matter(color(0.704, 0.135, 91°, 1)..color(0.754, 0.141, 95°, 1), 0.8,
    color(0.680, 0.130, 91°, 1)..color(0.728, 0.136, 95°, 1))   // nine tenths of its colours
  leafFall = 1
}
let flower = object {
  input petalCount: Number        // a whole number, 1 to 10
  input petalWidth: Number        // a share of a petal's length
  input cup: Angle                // how far they stand up: 0° flat, 90° upright
  input width: Length             // across the whole flower
  input middleWidth: Number       // a share of the flower's
  input petals: Matter
  input middle: Matter
}
let poppy = flower { petalCount = 4; petalWidth = 1.25; cup = 31.5°; width = 8.9cm; middleWidth = 0.17
  petals = matter(color(0.630, 0.197, 35°, 1), 0.8, 0); middle = matter(color(0.256, 0.014, 326°, 1), 0.8, 0) }
```

`tree` loses its default habit, so that no tree is a birch in a pine's colours by omission: a bare `tree` must say all three. The scene's `tree { … }` lines become `pine { … }`, and its seven `habit = "deciduous"` become `broadleaf { … }` (a birch is deciduous too, so the word was wrong).

## How it is worked out

- **A range of colours.** `a..b` takes two numbers of one unit today. It would also take two colours. Whatever has a number of its own draws its place between them, mixed in linear light: a plant, a rock, a flower. Autumn varies by shoot as well, as now. "The smaller end first" holds for numbers only. Land, water, sky and people have no such number, so they refuse a range of colours, as `scale` and `massHeight` do, and say what to write instead.
- **Light through a leaf.** `transmission` is the share of the light behind that comes through. A leaf lets some colours by more than others, so it may be a colour, whose red, green and blue are each that share; a number is the same share of all three. It is the light itself, not a share of the leaf's colour. It may be a range, as the colour may.
- **Grass.** A blade is darker at its root and lighter at its tip than `matter`, by the ratios today's three colours have. One matter then moves the blades and the far meadow together; if they moved apart there would be a seam. `landfall-zoom.ts` measures Landfall's meadow, not this one, so the seam is checked in pictures at several zooms.
- **Falling leaves** take `autumn` from their tree, and fall from those with `leafFall` over 0.
- **Flowers.** An empty list is a meadow without any, and needs its own path, since the kind is a remainder by their number. With more than about ten kinds the last ones would hardly appear; the noise that places them has to be spread over the list's length first. The size of the whole meadow's flowers is worked out from the list.
- **What a matter says and nothing reads.** No plant's roughness is read today, and grass and petals let light by at one fixed rate. That rate moves into their matters. Roughness is written down as unread, not made to look as if it works.
- **What is selected is named** by its kind in touched.js, by `habit`. A red maple would read "Tree" until a thing can carry its own name.
- **What stays code:** how a look is drawn. That is lichen, moss and rust on bark, a birch's black marks and the pink under its paper, needles, turf and moss on the ground, last year's straw, seed heads, the light seed's own stem and leaves (seed.js), a reed's straw foot, the darker pebbles, snow, wetness, and how the seasons move.
- **Cost on the graphics card:** none expected. The tables become a small list the scene fills, read once per piece, as now. The benchmark is run before and after.

## As built

Step 1, 2026-12-24. Different from the page Orin approved:

- **A reed has no `leafFall`.** Its stems and leaves dry and stand all winter, and its blades have no chance of their own to fall by. It can be given one when a scene wants a bare reed.
- **Two more names in the prelude**, since two kinds share each: `needleMatter` (the pine and the fern) and `barkMatter` (broad leaves and the shrub), named as `grassMatter` and `rockMatter` are.
- **A matter is written above the world**, as the scene's `mossStone` is: within the world, and within anything that has a `matter`, that word is its own. It was so before. The message now says it.
- **`leafFall` between 0 and 1** is the share of the shoots that fall, each by its own chance. The others stay, and turn if there is an `autumn`.
- **Falling leaves** still fall from trees and not from shrubs, as before. They have all the colours of their kind's autumn, where one tree has about half of them.
- **`Colors` is a kind of value, and a type**: `a..b` between two colours. The page said there was no new kind; this is one. An input may be `Colors`, and a `Range` still means numbers.
- **Where a plant is in its range** is by its place in the list of plants, as before, not by its `number`: one more tree far off changes the others a little. To go by the number would recolour the scene once, and is Shawn's to decide.
- **What nothing reads is refused:** light through bark or through a reed's stems, light of more than one colour through a rock, a transmission outside 0 to 1.
- The page has each way of looking once (7 of them, for 13,069 plants) and each plant's number among them: `src/arising/plant-looks.js`.

Measured on the desktop at the phone's size: the plants cost the same as before (0.5 ms looking over the river, 1.0 to 1.3 before the grove), with the same 59 programs, and the scene is worked out in the same time. June, October, January and May, near and far, are the same picture as before, to within what two runs of one build differ by.

Step 2, the same day: the ground's `soil` and `pebbles` are the only place either is said (Landfall's own page, which is frozen, keeps its two in its shaders); the far ground, the kernel's own mean of it and the stones underfoot read them. Two more names in the prelude, `soilMatter` and `pebbleMatter`, as within `ground` the word `matter` is the ground's own. Each takes one matter, and light through it or a layer on it is refused. Their roughness is not read. No picture changed.

Steps 3 and 4, the same day (Bardo, taking over from Dakini): `flower` and the grass's `flowers`, and the blades from the grass's `matter`. The five flowers are in the prelude. Different from the page:

- **Light through a petal, a flower's middle or a blade is one share**, not a colour: the light on the meadow has one number for it. A colour there is refused. The five flowers and the grass say 0.9, the rate the code had, so `grassMatter` went from 0.2, which nothing read, to 0.9.
- **At most 12 kinds of flower.** With more, the patches of each are finer than a far pixel, and would shimmer: the far colour takes no account of how much a pixel covers. Twelve were tried.
- **How much of the ground the far flowers cover** follows from the petals and middles in the list, scaled to what was measured for these five. How large one must be to be drawn goes by the mean width, so a list of very unlike sizes loses its small ones late and its large ones early. How far petals stand up is not counted in what the far ones cover, nor in how they take the light, which was fitted to these five.
- **Where a flower is between two colours** is by a number of its own, not by its place in the list of plants.
- **The blade's root and tip** are the grass's colour times two fixed ratios. The far mean, the blades and the flowers' stems read the same two.
- **The flowers that people and lights turn into** take their petals and colours from the list, each kind as often as another. Theirs were a paler blue, pink and violet of their own, and no poppies; now there is red among them. Their middle is still one gold for all, and their size does not follow `width`: both are drawn in `becoming.js`, where a flower is a drop first.
- **A layer on the grass's matter, a petal or a middle is refused.** A meadow with no flowers says so when one is asked to become them or attend to them.

Measured on the desktop at the phone's size: wide 5.7 ms, the mountain 5.7, the grass close by 3.3, before and after. In twelve views at most 105 of 308,000 pixels differ, at the edges of petals. Tried and looked at: red grass with two flowers, one of them in a range of colours; no flowers; one kind; twelve kinds.

## In what order

Each step is published on its own, with the same picture before and after.

1. (Built.) Colours in ranges and in transmission; `foliage`, `bark`, `autumn`, `leafFall`, `plume`; the four kinds of tree.
2. (Built.) `soil` and `pebbles`, each said once.
3. (Built.) `flower`, and `flowers` on the grass.
4. (Built.) The blades follow the grass's `matter`.

Done when: no colour of a plant, flower or soil is left in the drawing code but those named under "What stays code"; a `redMaple` written in the scene turns red in October, in the crown and on the ground; and a mistake in any of these is refused at the build, with its line and what to write.

## Language check

- **Words:** new are `foliage`, `bark`, `autumn`, `leafFall`, `plume`, `soil`, `pebbles`, `flower` and its `petalCount`, `petalWidth`, `petals`, `cup`, `middle`, `middleWidth`; and the prelude's names, `pine`, `broadleaf`, `whiteCedar`, `paperBirch`, `needleMatter`, `barkMatter`, `soilMatter`, `pebbleMatter`, `poppy`, `buttercup`, `oxeyeDaisy`, `cornflower`, `mallow`. Kept: `matter`, `width`, `habit` (its value "deciduous" becomes "broadleaf"). `flowers` is already the meadow's flowers, as a thing that can become another; the grass's list says which they are.
- **Kinds:** one new form, `flower`, and one new kind of value, `Colors` (see "As built"). Every look is a `Matter`, and can be named, passed, overridden and shared as one.
- **Kernel:** grows by two generalisations: a range may run between colours, and transmission may be a colour or a range of them. That needs Shawn (choice 2).
- **Second paths:** closed are the soil and stone colours said twice, autumn said twice, the flowers said twice, and the grass's matter that the blades ignore. Opened: none known.
- **Holes:** closed is "a rock takes a matter and a tree does not". Left open are girth, lean, roots and bark pattern, a reader for roughness, and a name for a kind.
