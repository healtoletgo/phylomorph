// What kind of water each place holds, worked out once from the land about it: the land never changes while it is
// looked at, so nothing here is simulated. After Procedural Riverscapes (Peytavie et al. 2019, meta/papers.md), whose
// rivers are made of kinds of water laid where the land calls for them; the kinds are found here from the stores' own
// numbers (the bed, the level, the current, the rocks). Whitewater is painted separately by hand into the water
// store alongside level and current. Two further stores over the eye grid (grid.ts), the two
// layers of uPlaced:
//  - the sea's swell, followed in from the open sea. rg: how it is bent and shortened here against deep water
//    (the change of its wave vector, radians a metre); b: how far behind deep water's its phase is (radians); a: its
//    height (metres): none behind a headland, less up a river.
//  - the waves that stay where they are while a river runs through them. rg: their wave vector; b: their
//    phase; a: their steepness behind a rock, and, below 0, how much of a rapid the place is.
// Phases are stored unwrapped, so they are smooth, and a coarse texel carries waves much finer than itself.

export interface WhitewaterStroke {
  from: [number, number];
  to: [number, number];
  width: number;
  bend: number;
  cover: number;
}
