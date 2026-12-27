# The meadow is a population too (2026-12-26)

Status: **built**, 26 December 2026. Shawn: “yes, meadow should be a population. Everything the same.” Orin reviewed it before it was built
(“change first, then build”) and all of it was taken. It follows `grasses.md` and `shared-ground.md`.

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
    part wildflowers = population {
      of = [poppy, buttercup, oxeyeDaisy, cornflower, mallow]; drifts = true
      where = meadow.where; spacing = 8.95cm; scale = 0.8..1.2
    }

- **`grass` is one tuft, always.** It loses `where` and `flowers`, and `tuftWidth`, which nothing ever drew. Whoever writes the old
  way is told both populations to write. `damping` and `lean` stay on it, read where each tuft stands.
- **The first grass written is the meadow.** It may go on without end; any later one is sown in it and must end. (Not “the one without an
  end”: a `disc` has none that the evaluator can prove, so a small patch would have become the meadow.)
- **Its `spacing` is 7 cm,** every tuft, until something draws a thinner one. Its seed is still from its path, `meadow`.
- **`of` may be a list, with `drifts = true`,** the gardener's word for what the wild flowers always did. `spacing` is then how thick they
  grow where they are thickest: 8.95 cm is the 0.6 of the tufts they had.
- **Drifts grow over the whole meadow** until something draws a smaller patch, and only flowers may. Leave them out, and there are
  no wild flowers; before, they came unasked.

## Built so

The drawing is handed the same numbers, compared one by one with those of the build before. The wild flowers' share and sizes were
constants in the graphics programs, and are now the scene's.

## Language check

- **Words:** `drifts` (Orin). A type, `Forms`, a form or a list of them, as `Colors` is beside `Color`; it came while building, and Orin
  hasn't seen it. `flowers` and `where` in grass go, and `tuftWidth`.
- **Kernel:** all that grows by the thousand is a population: trees, rocks, flowers, grass.
- **Second paths:** one closed: a grass is said one way. One left: the meadow's edge eases, and a sown one's is straight.
- **Holes:** a list scattered evenly; a mixture of trees, or of flowers over a small patch; two meadows with bare ground between; a
  thinner meadow; `damping` and `lean` drawn.
