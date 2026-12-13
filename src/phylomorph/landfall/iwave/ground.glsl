// The near water's ground, baked into its window when the land changes: for each texel, the depth of the water at rest there (negative: land above it), the level its surface rests at above the sea, and the course's direction.
// The sea rests at the sea's level; the river rests at the level of its sections (interpolated along the nearest span), within a bank's reach of the course: the trench the land cuts to that level is full to it.
// Needs hat.glsl (Hat) and the frame block (uSea) before it.
uniform vec2 uWin;
uniform float uTexel;
uniform int uN; // the sections
uniform vec4 uRiver[24]; // x, z, level, half width
uniform float uDep[24]; // the section's depth
uniform vec3 uObs[8]; // rocks standing in the water: x, z, radius (land to the waves: they reflect, and wakes form behind)
uniform int uNObs;
out vec4 o;
void main() {
  vec2 xz = uWin + gl_FragCoord.xy * uTexel;
  float bed = Hat(xz, uTexel);
  float level = uSea, best = 1e9, dep = 0.0;
  for (int i = 1; i < 24; i++) {
    if (i >= uN) break;
    vec2 a = uRiver[i - 1].xy, d = uRiver[i].xy - a, q = xz - a;
    float tu = dot(q, d) / max(dot(d, d), 1e-6);
    float t = clamp(tu, 0.0, 1.0);
    float l = length(q - d * t);
    float lv = mix(uRiver[i - 1].z, uRiver[i].z, t);
    // past the river's last section (its mouth) the level runs down to the sea's over 25 m, so no pool stands above the sea
    if (i == uN - 1 && tu > 1.0) lv = mix(lv, uSea, smoothstep(0.0, 25.0, (tu - 1.0) * length(d)));
    float reach = mix(uRiver[i - 1].w, uRiver[i].w, t);
    if (l < reach && l < best) { best = l; level = max(uSea, lv); dep = mix(uDep[i - 1], uDep[i], t); }
  }
  // the river's level stands only over ground above the sea: over the sea's bed (the reach's margin runs out over it) the water rests at the sea's level, so the river's pool has no wall there
  // the water is no deeper than the section's depth over the ground it finds: where the land was brought down at the coast below the river's bed (the trench never raises), the river runs shallow along the ground, not held up as a pool
  if (best < 1e8) level = max(uSea, min(level, bed + dep));
  level = mix(uSea, level, smoothstep(uSea - 0.5, uSea + 1.0, bed));
  float depth = level - bed;
  for (int i = 0; i < 8; i++) {
    if (i >= uNObs) break;
    if (distance(xz, uObs[i].xy) < uObs[i].z) depth = -1.0;
  }
  o = vec4(depth, level - uSea, 0.0, 1.0);
}
