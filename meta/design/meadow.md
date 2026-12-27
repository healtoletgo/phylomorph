# The meadow is a population too (2026-12-26)

Status: **proposed**, for Orin. Shawn: “yes, meadow should be a population. Everything the same.” So the picture must not change by a pixel's worth.
It follows `grasses.md` and `shared-ground.md`.

## Today

    part meadow = grass {
      where = smoothstep(0m, 50cm, inland(coast.course, 2m))
      damping = disc(@85°/25m, 5m)          // dreamed, and not drawn yet
      lean = 0.9 * disc(@100°/30m, 5m)      // the same
    }

`grass` is a whole stand here and one tuft in a population. Its `flowers`, five kinds unless said, are the wild ones.

## The change

    part meadow = population {
      of = grass { damping = disc(@85°/25m, 5m); lean = 0.9 * disc(@100°/30m, 5m) }
      where = inland(coast.course, 2m); edge = 50cm; spacing = 7cm
    }
    part wildflowers = population { of = [poppy, buttercup, oxeyeDaisy, cornflower, mallow]; where = meadow.where; spacing = 9cm }

- **`grass` is one tuft, always.** It loses `where` and `flowers`, and `tuftWidth`, which nothing ever drew. A grass that stands by itself is refused, as a flower is, with the population to write.
- **`of` may be a list**: a mixture. Neighbours in the list grow mingled, in drifts, and the last with the first, as `flowers` had it. Up to 12.
- **The meadow is the one grass whose `where` has no end.** A scene has one at most; the others are sown in it, as now. Its `spacing` is 7 cm until something draws a thinner one, and that is said.
- **A mixture grows over the whole meadow** until something draws a smaller one: its `where` is the meadow's, and only flowers may be mixed. Its `spacing` is how thick they grow where they are thickest.
  Leave the part out, and there are no wild flowers; today they come unasked.
- Sown flowers and grasses take their share first, and the wild flowers and the meadow what they leave. That doesn't depend on the order they are written in.

## Built so

The evaluator gives the drawing the same numbers it has today, from the new words. No graphics program changes but for the wild flowers' share, now from `spacing` (0.6 of the tufts today; 9 cm gives 0.594).

## Language check

- **Words:** none new; `flowers` (in grass), `tuftWidth` and `where` (in grass) go.
- **Kinds:** a population's `of` is a form or a list of them.
- **Kernel:** all that grows by the thousand is a population: trees, rocks, flowers, grass.
- **Second paths:** one closed: a grass is said one way.
- **Holes:** a mixture of trees, or of flowers over a small patch; two meadows with bare ground between; a thinner meadow.
