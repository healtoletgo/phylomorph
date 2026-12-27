# The names that are left

*27 December 2026. A proposal, reviewed by Orin the same day, whose changes are in it. **Nothing here is built.** Shawn asked for the evaluator to stop
knowing forms by name. The practices are done ([`leaves-made-of-less.md`](leaves-made-of-less.md)).*

`eval.ts` knows 23 names: ten forms, which this page is about (`rock`, `person`, `plant`, `stir`, `sun`, `moon`, `stars`, `flowers`, `circle`, `words`); the nine
leaves of a score; a plant's two pieces, `strand` and `shoot`; and `flower` and `grass`.

## The test

A name goes when what it stands for can be **said** in the language, so that somebody could write another like it. Knowing a person by their `pose`
instead of by their name would only move the name. That isn't done here.

| Name | What it is today | Can it be said? |
|---|---|---|
| `flowers` | `object {}`, a word for the meadow's flowers. The scene has them already, as `wildflowers`, `poppies` and others | Yes: it is a second name for what is there |
| `circle` | `object {}`. Its line is a formula, written in `breathing.js` and again in its graphics program | Yes: it is a `strand` |
| `words`, `plant` | a text, a height and a matter; strands and shoots | They are said; the kernel's part is letters and strands |
| `sun`, `moon`, `stars` | `object {}`. Where they are follows from the date, hour and latitude. How many moons there are is the sky's | Not yet: they have no property of their own |
| `rock`, `person`, `stir` | a rough solid from a seed; one body in a pose; a painted movement | Not yet: the language can't say such a shape or movement |

## Cut 1: `flowers` goes

`becoming { from = someone; to = wildflowers }`, `attention { on = poppies }`. The language needs nothing new: a population is named, and its drops settle as
**its own** flowers, with their petals and colours. Of mixed kinds, each drop takes one.

- Today `to = poppies` is accepted, and takes whatever shows on that ground, its grass too. `to = wildflowers` is refused, as its field has no edge.
- One with an edge still turns the view to where it grows. One without is looked for where one looks, by its own rule, so no drop lands on the clearing's
  bare ground, as `flowers` can today. If none grow that way, it says so by name.
- Flowers are found by the population's name in the scene as it is now, not in the compiled file (`becoming.js`, `FLOWERS`).
- A population of grass alone stays what shows. One without an edge (`meadow`) is still refused, by name.
- Whoever writes `flowers` is told to write a population's name, such as `wildflowers`.
- Goes with it: its branches in `becoming.js`, `attending.js` and `lengths.js`; the hint `= flowers`; four uses in the estuary.

## Cut 2: `circle` is a strand

No new word. A strand is a line through places, each with a width, and a score takes one where it took `circle`. The language accepts this today, in a plant; only a
score refuses it. The first is today's circle, to a few millionths of a metre:

    let ring = (u) => {
      where = place(90°, 0.5m * cos(335.936° * u - 80.833°), 0.5m * cos(335.936° * u + 9.167°))
      width = 11.5cm * (0.42 + 0.58 * power(high([0, cos(180° * low([1, 1.05 * u]) - 90°)]), 0.7)) }
    let spiral = (u) => {
      where = place(90°, 0.5m * u * cos(1080° * u - 90°), 0.5m * u * cos(1080° * u))
      width = 5cm }
    let circle = strand { through = each(129, (i) => ring(i / 128)) }

- In a score its places are right and up from the middle of the view, as words with no `where` are.
- A breath lays its share **by length**, or a spiral would be laid unevenly. It curves between its places as a plant's strand does.
- `matter`, `picture`, `starts`, `pace`, `spreads` and `contents` are refused by name on one that is laid, until something draws them.
- **Measure before keeping it.** The circle's nearest point is one sum today; of 128 pieces it is a search, about six times for each pixel of ink. If
  `npm run bench` shows a cost, stop and find another way.
- It must look the same as today's by day and by night, within a tolerance set before it is built: samples can't match to the pixel.
- It deletes little: one of two copies of a formula, and a name. It is worth doing for what can then be said.

After both, only `words` is laid and not placed, so `NAMED` no longer needs the two sorts.

## What stays, and why

- **`sun`, `moon`, `stars`** can be said once they have a size, a colour or a glow. That is new, so it is Shawn's to ask for.
- **`rock`, `person`, `stir`** need a way of saying a shape or a movement: the plan at `/forms/`, which waits for his word.
