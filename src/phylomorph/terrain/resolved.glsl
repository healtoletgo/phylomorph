// resolved(size, footprint): the share (0 to 1) of a feature of that size, in metres, that a sample that wide shows. Whole while the feature is at least two footprints
// across (an octave "finer than two texels" is the noise's old cut), none once it is no wider than one, and a smooth step between. Its TypeScript twin is `resolved` in math.ts.
float resolved(float size, float footprint) {
  return 1.0 - smoothstep(0.5, 1.0, footprint / size);
}
