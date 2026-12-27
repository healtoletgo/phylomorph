// The breathing's ink: a drop that hangs before the Eye, swells with the breath, and lays a circle on the breaths out
// (docs/explorers/ten-breaths.html, whose brush this is). It is one liquid: the drop, what is in flight and the circle run
// together where they are near.
export const FLIGHT = 24; // drops a breath sends out, or the circle sends home

export const BREATHING = /* wgsl */ `
struct Ink {
  at: vec4f,       // the drop's place, from the Eye (east, up, north), metres; its radius, in its own measure
  right: vec4f,    // the picture's right, as long as one of its own measure is there; how dark it is, 0 by day to 1
  up: vec4f,       // its up, as long; the breath, 0 to 1
  ring: vec4f,     // the circle's radius; the share of it that is laid; how far it has turned (radians); how thick it still is
  heart: vec4f,    // where the circle's middle is from the drop, right and up; how warm it glows; how far all of it reaches
  flight: array<vec4f, ${FLIGHT}>,   // from the circle's middle, right and up; its radius
}
@group(1) @binding(0) var<uniform> ink: Ink;
struct Sheet { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) at: vec3f }
@vertex fn ink_vs(@builtin(vertex_index) id: u32) -> Sheet {
  let p = (vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - 1.0) * ink.heart.w;
  var s: Sheet;
  s.p = p + ink.heart.xy;                      // from the drop
  s.at = ink.at.xyz + ink.right.xyz * s.p.x + ink.up.xyz * s.p.y;
  s.clip = clipOf(s.at);
  return s;
}
/** two liquids, run together within k */
fn joined(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - 0.25 * h * h * k;
}
const GAP = 0.42;       // the circle is left a little open, as a brush leaves it
const START = 0.16;     // and starts a little past its top
/** the brush: how wide the stroke is along it, 0 to 1 */
fn brush(u: f32) -> f32 { return 0.42 + 0.58 * pow(max(sin(3.14159 * min(1.0, u * 1.05)), 0.0), 0.7); }
struct Stroke { away: f32, along: f32, across: f32 }
fn stroke(q: vec2f) -> Stroke {
  let r = ink.ring.x;
  let laid = ink.ring.y;
  let turn = ink.ring.z;
  // clockwise from the top
  let angle = atan2(q.x, q.y) - START - turn;
  let sweep = 6.283185 - GAP;
  var a = angle - 6.283185 * floor(angle / 6.283185);
  let ends = sweep * laid;
  // past the end, the nearer of the two ends
  let over = a > ends;
  if over { a = select(ends, 0.0, 6.283185 - a < a - ends); }
  let u = a / sweep;
  let c = vec2f(sin(a + START + turn), cos(a + START + turn));
  let wide = 0.115 * r * brush(u) * ink.ring.w;
  let on = c * r;
  return Stroke(select(length(q - on), abs(length(q) - r), !over) - wide, u, (length(q) - r) / max(wide, 1e-4));
}
fn surface(p: vec2f) -> f32 {
  var d = length(p) - ink.at.w;
  let q = p - ink.heart.xy;
  if ink.ring.y > 0.001 && ink.ring.w > 0.01 { d = joined(d, stroke(q).away, 0.05); }
  for (var i = 0; i < ${FLIGHT}; i++) {
    let f = ink.flight[i];
    if f.z > 0.0 { d = joined(d, length(q - f.xy) - f.z, 0.05); }
  }
  return d;
}
@fragment fn ink_fs(s: Sheet) -> @location(0) vec4f {
  let d = surface(s.p);
  let measure = length(ink.right.xyz);
  let px = pixelSize() * length(s.at) / measure;
  let night = ink.right.w;
  let breath = ink.up.w;
  let warm = ink.heart.z;
  // its light in the air round it
  let near = max(d, 0.0) / ink.ring.x;
  let edge = 1.0 - smoothstep(0.7, 1.0, length(s.p - ink.heart.xy) / ink.heart.w);
  let halo = (0.20 * exp(-9.0 * near) + 0.16 * exp(-30.0 * near)) * mix(0.35, 1.0, night) * (0.45 + 0.55 * breath + 0.8 * warm) * edge;
  var light = vec3f(1.0, 0.72, 0.36) * halo;
  if d > px { return vec4f(light, 0.0); }

  // a bead of it stands up from its edge, and its light and the sky's lie on that
  let e = 0.004;
  let slope = vec2f(surface(s.p + vec2f(e, 0.0)) - surface(s.p - vec2f(e, 0.0)),
    surface(s.p + vec2f(0.0, e)) - surface(s.p - vec2f(0.0, e))) / (2.0 * e);
  let deep = clamp(-d / 0.06, 0.0, 1.0);
  let stand = sqrt(1.0 - (1.0 - deep) * (1.0 - deep));
  let ray = normalize(s.at);
  let n = normalize((ink.right.xyz * slope.x + ink.up.xyz * slope.y) / measure * (1.0 - stand) - ray * (stand + 0.15));
  // the brush runs dry toward its end, in streaks along the stroke
  var ink_ = 1.0;
  if ink.ring.y > 0.001 && ink.ring.w > 0.5 {
    let k = stroke(s.p - ink.heart.xy);
    let hair = fract(sin(floor(k.across * 11.0) * 78.23) * 43758.5);
    let dry = smoothstep(0.55 + 0.4 * hair, 1.0 + 0.2 * hair, k.along) * smoothstep(-0.01, 0.0, d - k.away + 0.012);
    ink_ = 1.0 - 0.85 * dry * step(abs(k.across), 1.05);
  }
  let back = reflect(ray, n);
  let bend = pow(1.0 - max(dot(n, -ray), 0.0), 3.0);
  let sky = skyAt(normalize(vec3f(back.x, abs(back.y) + 0.02, back.z)));
  let sun = direct_evaluate(vec3f(0.0)) * pow(max(dot(back, lightWay()), 0.0), 220.0);
  // deep amber at its edge, where one looks through the most of it, and lit from within
  let own = mix(vec3f(0.62, 0.20, 0.02), vec3f(1.0, 0.66, 0.22), stand * stand) * (0.62 + 0.3 * breath + 0.5 * warm)
    * mix(1.0, 0.72, night);
  let wet = pow(max(dot(n, normalize((ink.up.xyz * 1.1 - ink.right.xyz * 0.6) / measure - ray)), 0.0), 60.0) * 0.55;
  let colour = expose_evaluate(sky * (0.04 + 0.5 * bend) + sun) + own + vec3f(1.0, 0.9, 0.7) * wet;
  let there = clamp(0.5 - d / px, 0.0, 1.0) * ink_;
  return vec4f(display(colour) * there + light * (1.0 - there), there);
}`;
