# The trial: one birch in the wind

Shawn said yes on 26 December 2026. It asks one question: **can what a form is made of be said wholly in the language, and reach
the graphics chip through the kernel that is there (`expr.rs`, `lower.rs`), as beautiful, as fast, and with less code?**

## Today

A birch's `foliage` and `autumn` are two matters, each between two colours. All else about the colour of its leaves is written by hand in
`shootOf` (`plants-wgsl.js`): shoots differ in brightness, young ones are pale, the top turns first, snow lies on what faces up. It is
the same for every plant, and no scene can change it. `plant-looks.js` packs the colours in a table for it. Two programs use it:
what lights each piece in view (`lit_cs`), and the trees' picture in the water.

## The design

1. **A matter may depend on the spot.** Where a matter is asked for, a function of the spot may be written, as a shape's `radius` is
   already a function of its height: `foliage = (spot) => matter(…)`. A plain matter goes on meaning the same everywhere.
2. **What a spot says**, for a piece of a plant: `spot.high` (how far up its form, 0 to 1), `spot.up` (how much it faces up, -1 to 1),
   `spot.own` (the form's own chance) and `spot.part` (this piece's own chance).
   The year is read as it is elsewhere, and is not the spot's: `year.young`, `year.turned`, `year.snow`.
3. **What `shootOf` says by hand moves to the library's `tree`,** in the language. `autumn` stays an input and is read by it.
4. **The way in.** The evaluator reads the function once with the spot left open, as `later.ts` does for a plant's numbers, and
   writes a list of steps (operation, arguments) in place of JavaScript. The build turns the list into the kernel's `Arena`, and
   `Plan` writes the WGSL `matter_evaluate`, with numbers that don't change with the spot worked out beforehand.
5. **Rates.** The kernel has two: once a picture (its uniforms) and once a sample. Here the sample is the piece. No new rate
   is needed for a leaf. Grain and bark's picture, by the pixel, are left to the second part.
6. **Side by side while it is judged:** the birch alone goes the new way, behind the benchmark's switch. If it passes, every plant goes, and `shootOf`,
   `plant-looks.js` and the `Look` table are deleted in the same change. If not, the new way is deleted.

Then, each only if the one before passes: gold lines on the birch; the same words on a rock and a person; mist.

## The limits, set before starting

| | Limit | How it is measured |
|---|---|---|
| Speed | On Shawn's iPhone: plants at most 3.8 ms (3.29 now) and the first view at most 22.3 ms (21.63 now). The same row moves by about half a millisecond within one run | `?eye&benchmark`, against `iphone-baseline.md` |
| Speed, on the way | On this Mac, the plants' row no more than 5% over the build before it, by the median of three runs taken in turn | `npm run bench` |
| Opening | Everything there within 0.2 s of today's 2.2 s on the phone | the same report |
| Look | 0.00% of pixels changed in still views: a birch at 13 m, 22 m and 62 m, and its picture in the water; spring, midsummer, autumn and snow; day and midnight | `shot` with motion reduced, then `scripts/reference.ts diff` |
| Motion | The same at six set moments of the wind's clock. Shawn judges it moving, on his phone | the same, with the clock held |
| Code | With every plant moved and the old way deleted, fewer lines than before in all: language, kernel, build and page together. At most 350 new lines in the kernel and the way into it | `npm run vision -- --static` |
| Expression | A scene can say three things it can't today, each in one line: a tree that turns from the foot up, one that is dark where it faces up, and one whose colour follows its height | written in a scratch scene and looked at |

**The rule for stopping:** a limit missed gets one second try, by another method. A second miss ends the trial, the new way is deleted, and what was
learned is written here.

## Language check

- **Words:** `spot`, with `high`, `up`, `own` and `part`; `year`, with `young`, `turned` and `snow`. To be looked for in the language and the design pages first.
- **Kinds:** no new kind: a function where a matter goes. It can be named, passed and overridden as `radius` is.
- **Kernel:** `expr.rs` as it is. It gains a way to be built from a list, and no operation unless one is missing.
- **Second paths:** closes `foliage` in the language and `shootOf` by hand. Opens, during the trial only, the birch beside the other plants.
- **Holes:** a rock, a person, the ground and words can't take such a matter until the later parts; it is refused by name there, never dropped.

## After Orin's review: change it, then build

Where these differ from the above, these hold. The claims marked * were checked in the code by the lead too.

1. **The way in: straight from the language** (Shawn, 2026-12-26). `later.ts` writes graphics code as it now writes JavaScript, and `expr.rs` has no
   part in the trial. A web view is fine for a native app, he said when asked. The evaluator already runs in the page, so a line typed there can make a new matter with no translation between
   two languages. The cost: two systems write graphics code until the land and sky move over.
2. **`foliage` and `autumn` stay plain matters.** The function goes in the shoot's own `matter`, with today's as the default in `plant`, since
   `shootOf` serves every plant.
3. **The language is made able to write it first.*** `smoothstep` takes only fields and `color` only known numbers, and nothing mixes two matters or
   scales a colour. Those forms are designed and reviewed before they are built.
4. **All plants' shoots go at once,** and are compared with the build before. Then one birch is given a function of its own.
5. **Names:** `spot.height` (a length), `spot.upward`, and `season.young`, `season.turned`, `season.snow`. `high` already means the largest of a
   list.* Orin would draw each chance with `random`; that changes which leaves turn first, so today's numbers are kept for now, and their
   name is settled with point 3.
6. **The table of looks stays*** for wood, blades and what falls. Only `shootOf` goes.
7. **A new function typed on the page rebuilds** the plants' light and the water's picture of them. That is timed, and must not hold up a frame.
8. **No verdict on the idea until gold lines run on the birch's bark,** by the pixel, close by and at 62 m, staying on the form and not
   flickering. The leaves only prove the way in: their colour is worked out once a piece.

**Limits, changed:**
- **Look:** also no channel more than 2 of 255 away anywhere, and the mean difference written down. (The tool counts only what changes by more than 8.*)
- **Speed on the iPhone:** the old and the new build in turn, three runs each, Low Power Mode off; the plants' median no more than 0.5 ms over.
- **Code:** counted with `wc` over one fixed list (`src/language`, `src/arising`, `crates/arising/src`, `scripts/arising*`), since
  `npm run vision` leaves some of them out. At most 120 new lines for the way in, not 350.
- **Expression:** also one function typed into the running page, and one on a rock refused by name.

## Part 1: the forms the language lacks

A native app may be a web view (Shawn, 2026-12-26), so the language stays in TypeScript and writes the graphics code.

**What is added**

1. **Colours can be worked with,** in linear light: `a + b`, `a - b`, a colour times a number, a colour times a colour. So the library's own
   `between(a, b, f)` mixes two colours as it mixes two places, and no word for mixing is needed. What goes over 1 is kept until it is shown.
2. **A matter's parts can be read:** `foliage.color` and `foliage.transmission`, as a form's inputs are. Where the matter is written with
   ranges, so are they.
3. **`along(range, share)`:** the value so far along a range, 0 to 1, of numbers, lengths or colours. The one new function. Today only
   the hidden table picks a plant's place between two colours.
4. **`smoothstep(lo, hi, x)`** takes a number as well as a field.
5. **A shoot's `matter` may be a function of the spot,** `(spot) => matter(…)`.
6. **`spot`,** for a shoot: `height` (metres over the plant's foot), `upward` (-1 to 1), `falls` (whether this shoot is one that falls), and two chances from
   0 to 1, the numbers in use today: `chance` (this shoot's) and `plantChance` (its plant's).
7. **`season`:** `young`, `turned`, `snow`, 0 to 1 each. Readable only inside a function of the spot, since a scene is worked out before its hour is known.

**What today's `shootOf` becomes,** in the library, beside `plant`:

```
// The part of a number after its whole
let after = (x) => x - whole(x - 0.5)
// Leaves: no two shoots as bright, pale while young, turning from the top down in the shoots' own time, white where snow lies.
let leafy = (of, turned) => (spot) => {
  let green = along(of.color, spot.plantChance) * (0.6 + 0.8 * spot.chance)
  let young = if spot.falls then season.young else 0
  let fresh = between(green, green * 1.55 * color(…), young)
  let year = if spot.falls then season.turned else high([season.turned, season.snow])
  let late = 0.8 * (0.55 * after(7.31 * spot.chance) + 0.35 * (1 - low([1, spot.height / height])))
  let gone = smoothstep(late, late + 0.25, year)
  let at = after(1.7 * spot.plantChance + 0.45 * spot.chance)
  let bright = 0.7 + 0.5 * spot.chance
  let snow = season.snow * smoothstep(-0.1, 0.7, spot.upward + 0.5 * (spot.chance - 0.5))
  let color = between(fresh, along(turned.color, at) * bright, gone)
  let lets = between(along(of.transmission, spot.plantChance), along(turned.transmission, at) * bright, gone)
  matter(between(color, snowWhite, 0.72 * snow), 0.8, lets * (1 - snow))
}
```

`plant`'s `foliage` and `autumn` stay as they are. A shoot that says no matter is `leafy(foliage, autumn)`. A shoot of another matter (the reed's
plume, a needle tuft's bark) writes `leafy(plume, plume)`, for a plain matter now means the same everywhere.

**How it reaches the graphics chip**

- `later.ts` gets a second way of writing: the same steps, with WGSL's names for the sums (`max`, `pow`, `select`, `let`). A colour not known yet
  is three numbers, as a place is.
- A plant's own `foliage`, `autumn`, height and plain numbers are left open and read from the table of looks, so all plants whose function is written
  alike share one piece of code. `Look` gains which one it uses. Lengths and shapes are not touched.
- The page puts the pieces of code it has in one `switch`, in the two programs that call `shootOf` today. A new one, from a line, rebuilds both
  beside the running ones, which draw until the new are ready.

**Orin's changes to part 1,** which hold over the sketch:

- `fraction`, not `after`. `spot.season.young`, not a `season` that is there only inside some functions.
- `plantChance` comes from the plant's place in the list, not its `number`. It stays out of the library's words until that is settled.
- Today only a plant whose autumn differs from its foliage turns, and only its foliage. The function must say so, or every evergreen shifts.
- Whether a shoot falls is decided apart from which matter it is of, or a birch with its own function would stop shedding.
- A function's body can't hold `let` lines. It is a form with one output, read from outside.
- WGSL's `round` differs from JavaScript's on a tie: write `floor(x + 0.5)`. `random` and `each` have no way to be written there yet: refuse them by name.
- What a fallen leaf looks like is still read from `autumn` (`falling.js`): a hole, to be told of.
- A roughness that varies with the spot is refused, for a plant's isn't drawn.

**Built, 26 December:** the sums on colours, `along`, `smoothstep` of a number, and a matter's parts (`src/language/colour.ts`). A colour that would give back
more light than it gets, or less than none, is refused where a matter is made of it. **Next:** the spot, and the graphics writer.

**The pictures to hold it to:** nine views of today's plants, taken twice. Six repeat within 1 of 255. Three wobble by themselves: the birches on the
hill (0.04% of pixels), on the shore (0.01%) and the river's trees (0.00%, one place by 43). There the limit is no worse than that.

## Part 1, first try: 26 December, not published

- **Look: passes on this Mac.** Nine views against the build before: seven within 1 of 255 except one at 12, and two that differed (all plants
  in spring by 206, the near ones in autumn by 128) came back within 1 when taken again.
- **Way in: works.** All 11 looks share one piece of code. A birch with its own function, typed on the running page, stood after 1.3 s, a second
  after 0.5 s, and the longest frame was 17 ms.
- **Code: missed.** At most 120 new lines were allowed for the way in. This step adds 242 and takes away 64, 178 more in all; with the sums on
  colours it is 314 more. That is the first of the two tries.
- **Not as designed.** It was built as a new word on the plant, `leaves = (of, spot) => …`, which no one had reviewed. The design has the function
  in the shoot's own `matter`, `(spot) => …`, and a shoot can't carry one yet.
- **Expression: not passed.** A rock given `leaves` takes it without a word, where it must be refused by name. The tree that turns from the foot up was
  refused, for its `smoothstep` was written high end first; it hasn't been tried the right way round.
- **Not measured:** the speed, on the Mac or the iPhone, and the opening.

**Orin's review of it: don't publish.**

- **The form for a second try:** no `leaves`. A shoot's and a plant's `matter` may be a function of the spot, declared `Matter<Spot>`; plain `Matter` stays
  as it is, so a rock refuses a function by its type. `matter` as a declared input must not hide the function `matter(…)`.
- **Size, estimated:** 133 to 143 net lines at the smallest, about 270 with the sums on colours. So 120 isn't reachable, and “fewer lines in all” fails
  too, for the table of looks stays.
- **Wrong without a word:** a colour range given whole comes out black; `autumn.color` on an evergreen, black; a share past 1, a colour many times
  over, a varying roughness and a root of a negative number are accepted; `1/0` fails as a fault of the page; a tree in the water may show magenta
  until its program is built; each new function typed stays in the program for good; what falls ignores the function.

**Shawn, 26 December: one more try, at most 150 lines for this step** (the sums on colours not counted). He cares less about the count than about how
simple the whole is. The other limits stand.

## Part 1, second try: 26 December

**Shawn, during it:** conceptual simplicity comes far before fewer lines, and the line count is no limit for now. So the count below is written down and
decides nothing.

- **The form:** `matter = (spot) => matter(…)`, on a plant or on one of its shoots, and no new word for it. The library's own look is `leafy(foliage, autumn)`.
  A rock, `bark` and `foliage` refuse a function by their type.
- **How it works:** a function is read apart, with the plant's height and colours under the names the graphics chip has. So there is no second plant
  made to read it from, and what follows from the height follows there too.
- **What makes no sense is told of when it is written:** each look is tried at 64 spots with real numbers, for the chip can't say. That
  finds shares past the range, more light than there is, and roots of less than nothing, though not every such mistake there could be. What the
  chip can't have yet (`random`, the plant's width or number) is refused by name.
- **A matter's `transmission` is always a colour,** a grey one where a number was written. It was one or the other, which broke a maple.
- **Look: passes on this Mac.** Eight views within 1 of 255 (two of them when taken again); the shore differs as much as its own two takes do.
- **Typed on the page:** three birches of their own look stood after 1.3, 0.5 and 0.5 s, the longest frame 17 ms. The tree in the water changes its program
  at the same moment as the light does.
- **Code:** about 260 lines more in all for this step, where the first try had 178. The refusals and the trying are most of the difference.
- **Speed on this Mac:** three runs each, in turn: plants 0.88 ms before and 0.91 now, the whole picture 4.95 and 4.97, all there after 1.1 s in both.
  Reading the scene the first time takes 1.2 s here, 0.2 more than before, for the tries; reading it again takes 32 ms, as before.
- **Still open:** what falls keeps the colours of `autumn` whatever the function says (`falling.js`); the library says so. `plantChance` is not settled
  as a word.

**Orin's review of it:** the form is as ruled and the design is sound. Four faults were mended before it was published: a yes or no of the plant's own got into
the chip's program; a plant that shared a program wasn't tried at its own height; a `matter` nothing uses was taken without a word; a shoot with its own look
stopped falling. Then, for fewer ideas:

1. **Before the gold lines: one kind of matter. Done.** It had three shapes inside (plain, between two ends, not yet known). Now it is a roughness and two
   pairs of colours, for a number already knows whether it is known. What draws it asks once for one colour of the screen's (`plainIn`). Every number built is the
   same as before.
2. **With them or after: one list of looks in a plant,** where a plain matter is a function that is the same everywhere.
3. **The words for a spot on a strand, proposed:** `around` (an angle from a fixed bearing, the one new word), `width`, and `finest`, the smallest
   length worth drawing there. To decide first: is the matter the paint under the bark's picture, or the last colour? Orin says under.

## Part 2: gold lines on the birch's bark, 26 December

- **The form is the same one:** a strand's `matter`, and so a tree's `bark`, may be a function of the spot. A spot on a strand has `around`, `width` and
  `finest`, in the words Orin proposed, and no `turns` or `falls`. It is worked out at each pixel, under the bark's own marks and flakes.
- **One list of written looks** serves the leaves, the bark and the trees in the water, by one `switch` (`paintedAt` in `plant-looks.js`).
- **On this Mac, against plain bark on the same tree:** at 6 m the lines run up the trunk and turn with it; at 62 m they melt into the bark. Over 24 frames
  in the wind, a pixel there changes as much with them as without (5.68 of 255 for both); close by a little more (5.7 against 4.9), as lines on a trunk that
  sways must.
- **Speed on this Mac,** the build before the trial and this one in turn, three runs each: plants 0.89 ms and 0.92, all there after 1.0 s and 1.1.
- **The nine views are the same as before.** A gold birch typed on the page stood after 1.4 s, the longest frame 17 ms.
- **Orin's reading of it, before it was published,** found three faults, all mended: `season.snow` on a strand was always refused; the water's picture
  took every spot to be on a trunk's north side; and `chance` on a strand was really its place in the bark's picture, shared by several, so a strand's
  spot has none until each strand has its own. The tree and its picture in the water now ask one function (`strandAt`), seen to agree on test trunks.
- **Known:** `around` is true of what stands upright. On a limb it steps where the limb bends, as it is measured from each piece's own direction; carried
  along the strand at rest, it would hold everywhere. A trunk in the water is nearly black whatever it is of, since its light is worked out as if it
  faced down below the crown, and a third tree across one bearing is cut off there; both are older than this. A tree typed on the page isn't in the water.
- **Not yet:** gold here is a colour, with no shine: nothing draws a metal. What `line` says (how wide, how it thins far off) is written out by who
  wants it; a word in the library for it waits for Orin. Shawn hasn't seen it, nor has his iPhone.

## Part 3: one list of matters, 26 December

Shawn asked for it, and during it: **simplicity far before performance; prefer common mechanisms.**

- **Each thing a plant is made of is one entry in one list:** a program, and the colours it reads. A plain colour is the one shared program. The
  whole scene's plants are 20 entries and 4 programs (equal ones have one place). A piece has the number of its entry, and there is no limit to a plant's.
- **Every strand is painted at each pixel by one function,** plain or not, on the tree and in the water. A shoot is by the piece, as before.
- **Gone:** a look's `matter` beside its `more`, the list of two kinds, the blank colours and the -1 for "none", at most two more matters, and the
  graphics code's hidden rule that a smooth blade is straw at its foot: the reed says that itself now (`blade`).
- **Louder:** a plain matter whose roughness nothing draws is refused on a strand, as it was in a function.
- **The nine views** are within the same small differences as before (two that vary by themselves; elsewhere 27 of 255 at most, 0.00% of pixels).
- **Speed on this Mac,** against the build before the trial, two runs each in turn: plants 0.95 ms and 0.89, 6% more, past the 5% set at the start.
- **Shawn's iPhone, on part 2** (`ba7236a6`, one run, not in turn with the old build): plants 3.75 ms (limit 3.8), the first view 21.73 (limit
  22.3), all there after 2.5 s (limit 2.4). The zoom on the far hill was 29.71 against 26.96. Its median frame was again 33 ms.
- **Orin's reading of it** found one fault that blocked, mended: a strand that says nothing silently dropped the light its plant's foliage lets by.
  Mended too: the list's order was written in two places, equal lists took room twice, and a height on a strand stopped at 64 m without a word.
- **Orin's design for the rock and the person:** a rock's `matter` first, by itself, in `rocks.js` and `bending.js` together, with a spot's `height`,
  `upward`, `finest` and `season`; then the person's `skin` and `clothes`, by the place at rest. One table says what each kind of spot has. A chance
  of the whole form would be one word (`formChance`, in place of `plantChance`) with one source, the form's `number`: that recolours trees that
  stand, so it is Shawn's to decide. Second paths left, to remove later: what falls has its own mix of `autumn`; the bark's own marks and
  colours are in the graphics code; a strand can't let light by.
- **Shawn, having been asked whether the gold lines look right as the birch moves on his iPhone:** "yep it looks good, go ahead". So a rock and a
  person come next.

## Part 4: a rock by the same form, 26 December

- **A rock's `matter` may be a function of the spot,** with `height`, `upward`, `finest` and `season`; so may a round form's whose own input says
  `Matter<Spot>`. It is the stone beneath its lichen and snow, where it stands and as it bends into words: the bands of a rock go into the letters.
- **Shared with the plants:** what writes and tries a program, the one plain program, and what runs them (`painted.ts`). One table (`SPOTS`) says
  what a spot has on a shoot, a strand and a rock. A rock needs no place in the plants' list, as it carries its own colour.
- **By the way:** a round form's matter may be a range of colours now, as a rock's could; both are read by one function.
- **Not yet:** a rock's function gives one colour, not a range, until a chance of the whole form is settled. As it bends, `upward` is the bent form's.
- **Seen:** two painted rocks typed on the page, and one bent into "still".
- **Orin's reading of it** found one fault that blocked, mended: with a line taken away, the programs were numbered anew and a rock could be
  painted as another. A program's number never changes now, by one rule (`withMore`) for plants, rocks and what bends. Mended too: a rock is tried
  over its own height, where its rough top may stand, and a matter with others lying on it is named as that.
- **Left, to join later:** light and layers are refused in three places; rocks keep their colour as the screen has it, and plants in linear light.

## Part 5: a person's skin and clothes, 26 December

- **`skin` and `clothes` may each be a function of the spot,** with `height`, `upward`, `finest` and `season`. `height` is over the foot of the body
  at rest, so a band stays on the same flesh as they sit, bend or breathe; `upward` is how they face now. Lips, brows and eyes are drawn as before.
- **One table (`PAINTED`)** says of a shoot, a strand, a rock, a skin and clothes what each is called, what its spot has and its roughness.
  One function (`solidIn`) reads the matter of a rock and of a person, and one (`solidAt`) paints both.
- **A person's drops come from the picture now,** as any other form's do: the way they had of their own took one flat colour, and a function has none.
  So they have the light of the place, begin once one has seen the person, and one looks a little wider (57°, where it was 40° to 60°).
- **Not yet:** a person's own numbers, such as `age`, can't be read there. The people are laid at the build, so none can be typed on the page.
- **Seen:** the sitter in bands, and leaving as drops into flowers.
- **Orin's reading of it** found two faults that blocked, both mended. A becoming begun while another held the same person looked for them while they
  were away: its places are found when its turn comes now, for every form. And a score counted a person's becoming 2.6 s too short.
- **Left:** a person's region is a wide cylinder (1.6 m round the sitter), so in tall grass some drops would be the grass's: one small region for each
  bone is the mend. The lowest 10 cm gives no drops. `drawn.ts` has a second table of what can't be drawn. A child's clothes keep an adult's heights.
- **Mist is not done by this form,** as Orin advised: it is an amount in the air along a ray, with no surface to paint. Its word is a field, as the
  grass's `damping` has. **The trial ends here.**

## One chance for a whole form, from its number, 26 December (Shawn's yes)

- **`spot.formChance`** takes the place of `plantChance`, and is there on a rock, a skin and clothes too. It is drawn from the form's `number` alone, by
  a stream of its own (`FORM_CHANCE`, `hash.ts`). A tree's came from its place in the table before, so one tree more recoloured those after it.
- **Bark too:** where it begins and its patches come from the plant's number, and each limb's from its own length; both came from places in tables.
- **What falls** has the autumn colour of its own tree now, by the same chance.
- **A rock and a person may be of a range of colours,** plain or from a function, and may be given a `number`, as a plant could.
- **Changed once:** the shades of trees, and of rocks with a range, each within its range. No shape moved.
- **A written number** must be whole and under 2147483648, or it is refused: Orin found that `1/0` and `7.5` were drawn as seeds they are not.
- **Left:** a tree's sway and its limbs' go by places in tables, and the gaps in its shade by where it stands. One mend for all three: carry the number
  itself to the graphics card and draw each by its stream there. A rock's shape is of four near numbers and not four streams; mending that reshapes
  every rock, so it is Shawn's to decide.

## After the trial: Rust or TypeScript?

**Decided by Shawn, 26 December 2026: TypeScript,** for the language, the page and the drawing. The Rust that works stays where it is. To look at
again if an app without a web view is wanted, or if his iPhone is slow to read the scene in a way TypeScript can't mend (not measured yet).

Shawn, 26 December 2026: run the trial in JavaScript, prove that it works, then step back and take this as a decision of its own. It comes
before step 5, moving the forms over, and whether the trial passes or not.

What is known: Bedrock drew with Rust and `wgpu`, which also runs in native apps. Arising dropped `wgpu` on 19 December, and nobody wrote down a
decision. Today the language is about 6,700 lines of TypeScript, the page and most of the drawing about 26,800 of JavaScript and TypeScript,
and the land, sky, light and grass about 5,000 of Rust. An app with a web view can use nearly all of it. One without would need the language,
the drawing and the input rewritten, though the graphics code could mostly stay.

To find out during the trial, so that the talk has facts: what of the new code would have to be rewritten in Rust, and how long the language takes
to read a scene and a line on his phone.
