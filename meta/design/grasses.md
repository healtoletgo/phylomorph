# Grasses: a second grass is a population, as flowers are (2026-12-26)

Status: **built, 26 December, with all of Orin's changes.** Shawn said yes to the step (“grass itself as a population: different grasses in different places, sharing ground with flowers”).
The last part of step 3 of `painted-waves.md`.

## Today

`part meadow = grass { where = …; height; matter; flowers }` is the one grass of a scene. The language takes several; the compiler refuses all but
the first. Its broad patches of cool and warm colour are fixed in code. A flower may be sown over it: `population { of = poppy; … }`.

## The change

Grass may be what a population is of. Nothing else in the language changes.

    part silver = population { of = grass { height = 70cm..110cm; matter = silverGrass }; where = within(@100°/22m, 7m); spacing = 8cm; edge = 3m }

- It stands among the scene's own meadow and takes the place of as many of its tufts as `spacing` says (7 cm: 98 in 100; 10 cm: half). They mingle over `edge`,
  tuft by tuft, never by mixing colours of one blade. Flowers, wild or sown, grow in it as in the rest.
- What it may say: `height`, up to 2 m, and `matter` (its colour; another roughness or transmission than the meadow's is refused, as nothing draws it yet). The population takes no `scale`:
  the grass has its range of heights. `where`, `number`, `touched` and `flowers` belong elsewhere, and `damping`, `lean` and `tuftWidth` aren't drawn yet: written on it, each is refused, with
  what to write instead. Only what the scene itself writes is, never the prelude's own.
- Where no meadow grows (rock, water's edge, bare ground), neither does it. One that would show nowhere is refused, as with flowers, and so are grasses that together ask for
  more than all the tufts. Flowers have their own share of the tufts: a flower stands by one, a grass takes its place.
- Typed on the page, changed, removed and touched, as a patch of flowers is. Up to 4 grasses, besides up to 4 kinds of sown flowers.

## Built so

- The same list and the same map as the flowers' (`beds.ts`, `bed-map.ts`, `flower-beds.ts`): four more numbers a point.
- One function says which grass a tuft is (`grassOf`, `meadow.wgsl`), by a number of the tuft's that is not the one its flower goes by, so its three blades are one kind and no flower favours
  a grass. Each grass has its own two heights and its own colour. Where blades are too small to see, their mean colour, each by its share and its height, is what the far land and the mirror
  show (`grassMean`).
- No new graphics program. With no grass sown, nothing more is read.

## Considered (the second is built: `meadow.md`)

- **Several `grass { where = … }` parts, each its own stand.** No new use of population. But then flowers say where they are one way and grass another, and which stand wins where two overlap
  has to be said by order.
- **The meadow itself a population of grass**, `population { of = grass; where = <the coast>; spacing = 7cm }`, so that `grass` is one tuft and never has a `where` of its
  own. **Orin: this is the end to aim at, as a step of its own.** One idea fewer. It would change the scene's own line, move `flowers`, `damping` and `lean` elsewhere, and need a `where` that doesn't end.

## Language check

- **Words:** none new.
- **Kinds:** none new. `of` takes one kind more.
- **Kernel:** what grows at a tuft: a share for each kind, of grass and of flower alike.
- **Second paths:** the meadow is said with `grass { where }` and a second grass with a population.
- **Holes:** no grass where the meadow isn't. `damping` and `lean` in a patch: later, with `damping` for all.
