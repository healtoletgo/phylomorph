// The water's ground, baked once per place on the simulation's log-polar grid (water.ts): for each cell, the land's height at its centre (`bed`) and the height the water rests at there (`level`, the sea's, or the river's in its bed, from the levels' `water` channel).
// Rocks standing in the water are raised to walls. Needs hat.glsl (Hat, Wat) and the frame block (uSea) before it.
uniform vec4 uP; // rMin, d(ln r) a row, d(theta) a column, unused
uniform vec3 uObs[8]; // rocks standing in the water: x, z, radius
uniform int uNObs;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float r = uP.x * exp((float(c.y) + 0.5) * uP.y);
  float a = (float(c.x) + 0.5) * uP.z;
  vec2 xz = uOrg + r * vec2(cos(a), sin(a));
  float fp = r * uP.y; // the cell's coarser width: the levels' footprint
  float bed = Hat(xz, fp);
  float level = uSea + Wat(xz, fp);
  for (int i = 0; i < 8; i++) {
    if (i >= uNObs) break;
    if (distance(xz, uObs[i].xy) < uObs[i].z) bed += 100.0; // a wall
  }
  o = vec4(bed, level, uSea, 1.0);
}
