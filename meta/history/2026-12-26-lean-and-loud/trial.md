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

1. **Open, and Shawn's to choose: the way in.** The design says the kernel, `expr.rs`. Orin says `later.ts`, which would write graphics code as it
   now writes JavaScript. The evaluator already runs in the page, so a line typed there could make a new matter with no list, decoder or
   bindings between two languages. Nothing is built until he says.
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
