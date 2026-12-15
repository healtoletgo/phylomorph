// resolved(size, footprint): the share (0 to 1) of a feature of that size, in metres, that a sample that wide shows.
// Whole while the feature is at least two footprints
// across (an octave "finer than two texels" is the noise's old cut), none once it is no wider than one,
// and a smooth step between. Its TypeScript twin is `resolved` in math.ts.
float resolved(float size, float footprint) {
  return 1.0 - smoothstep(0.5, 1.0, footprint / size);
}
// dropped(roughness, variance, share): what a band does not show is not lost,
// it becomes the phenomenon's roughness (the slope variance the shading spreads:
// the land's relief, the water's reflection).
// `variance` is the band's own slope variance and `share` what resolved(size, footprint) says is shown of it,
// so a whole band adds none and a band wholly left out (share 0) adds all of it. A band's
// value is resolved(size, footprint) * eval and its roughness is dropped(...) with the same share:
// every band loop reads that way.
void dropped(inout float roughness, float variance, float share) { roughness += variance * (1.0 - share * share); }
