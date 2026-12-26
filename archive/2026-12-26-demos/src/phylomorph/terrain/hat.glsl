// The land's height at a world place, from the level stack: the finest level that covers it and is no finer than the footprint. The levels are centred on uOrg (under the eye, or from Above where it looks).
// Read where the heights are baked (the mesh's vertices: land.vert.glsl) and where the water's simulation will read the land (sim.ts).
uniform vec2 uOrg; // the levels' centre
#ifdef BAKE
float tap(int k, vec2 xz) { // bilinear on texel centres
  float r = RES[k];
  vec2 t = (xz - uOrg) / EXT[k] * r + 0.5 * r - 0.5;
  vec2 b = floor(t), f = t - b;
  ivec2 i = ivec2(b);
  int m = int(r) - 1;
  float a = texel(k, clamp(i, 0, m)), c = texel(k, clamp(i + ivec2(1, 0), 0, m));
  float d = texel(k, clamp(i + ivec2(0, 1), 0, m)), e = texel(k, clamp(i + ivec2(1, 1), 0, m));
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
// the height at a world position: the finest level that covers it and is no finer than the footprint, blended into the next near its edge
float Hat(vec2 xz, float footprint) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * footprint) k = i;
  float h = tap(k, xz);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) h = mix(h, tap(k + 1, xz), w);
  }
  return h;
}
// the water's level above the sea (the `water` channel the levels bake beside the height: 0 over the sea, the river's level in its bed) at a world position, chosen and blended by the same rule as the height
float tapW(int k, vec2 xz) {
  float r = RES[k];
  vec2 t = (xz - uOrg) / EXT[k] * r + 0.5 * r - 0.5;
  vec2 b = floor(t), f = t - b;
  ivec2 i = ivec2(b);
  int m = int(r) - 1;
  float a = texelW(k, clamp(i, 0, m)), c = texelW(k, clamp(i + ivec2(1, 0), 0, m));
  float d = texelW(k, clamp(i + ivec2(0, 1), 0, m)), e = texelW(k, clamp(i + ivec2(1, 1), 0, m));
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
float Wat(vec2 xz, float footprint) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * footprint) k = i;
  float h = tapW(k, xz);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) h = mix(h, tapW(k + 1, xz), w);
  }
  return h;
}

// the water's velocity (x, z; m/s: the `flow` channel the levels bake beside the level) at a world position, chosen and blended by the same rule
vec2 tapF(int k, vec2 xz) {
  float r = RES[k];
  vec2 t = (xz - uOrg) / EXT[k] * r + 0.5 * r - 0.5;
  vec2 b = floor(t), f = t - b;
  ivec2 i = ivec2(b);
  int m = int(r) - 1;
  vec2 a = texelF(k, clamp(i, 0, m)), c = texelF(k, clamp(i + ivec2(1, 0), 0, m));
  vec2 d = texelF(k, clamp(i + ivec2(0, 1), 0, m)), e = texelF(k, clamp(i + ivec2(1, 1), 0, m));
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
vec2 Fat(vec2 xz, float footprint) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * footprint) k = i;
  vec2 h = tapF(k, xz);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) h = mix(h, tapF(k + 1, xz), w);
  }
  return h;
}

#endif
