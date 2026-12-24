# The seasons of the Eye

The scene already says its date and its latitude. Those two say what season it is, so nothing new is written: change the date and the meadow lives through its year.

- **Midsummer** (21 June in the north) is the scene as it was painted. There the season changes nothing.
- **Spring**: snow goes in patches in March; grass greens in April; leaves open from late April, each shoot in its own week, pale and yellow at first; flowers come from the end of April.
- **Autumn**: grass turns to straw from August; the flowers go; birches turn gold, broad-leaved trees and shrubs orange and red, some shoots before others and the tops first; leaves fall from mid October.
- **Winter**: bare branches; snow on the ground wherever it is not too steep, on the tops of rocks and stones, and on the shoots of pines and cedars that face up. The shade of a bare tree is thin.
- South of the equator the year is half a year on. Toward the equator there is no winter.

One place decides it: `crates/arising/src/season.rs`. The picture, the blades, the flowers, the plants and the rocks read its answer (`seasonNow`, `snowedOn` in light.wgsl). The dates are those of a cool temperate valley, not measured for one place.

Not yet: falling leaves and falling snow, ice on the river, blossom.

Language check
- Words: `season` in the code only. The scene's language has no new word, kind or form.
- Kernel: it reduces to `date` and `latitude`.
- Second paths: none. The mountains' snow line stays its own thing: the snow that lies all year.
