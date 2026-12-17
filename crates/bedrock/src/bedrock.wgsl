// The land by ray: each pixel marches from the fixed eye through the baked height store (log-polar about the eye,
// made from Landfall's Form by scripts/bedrock-land.ts) and is shaded with Landfall's ground matter.
//CONSTS
struct U {
  look: vec4<f32>,    // yaw, pitch, tan(fov / 2), aspect
  view: vec4<f32>,    // radians a pixel spans, sea level, rock softness, snow softness
  sun: vec4<f32>,     // direction to the sun
  base: vec4<f32>,    // the ground's colour (sRGB)
  rock: vec4<f32>,    // rgb, the slope it begins at
  snow: vec4<f32>,    // rgb, the height above the sea it begins at
  horizon: vec4<f32>,
  zenith: vec4<f32>,
}
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> g: array<f32>;

const NEAR = 0.3;
const FAR = 60000.0;
const EYE_HEIGHT = 1.7;
const SUN_COLOR = vec3<f32>(1.0, 0.92, 0.78);

fn lin(c: vec3<f32>) -> vec3<f32> { return pow(c, vec3<f32>(2.2)); }

fn node(i: i32, j: i32) -> f32 {
  return g[STORE + u32(i) * u32(NT) + u32(((j % NT) + NT) % NT)];
}

// the store's height at a place, bilinear over the nodes (the angle wrapped), the sea's flat where the ground is under it
fn ground(x: f32, z: f32) -> f32 {
  let uu = min(log(1.0 + length(vec2<f32>(x, z)) / R0), f32(NU) * DU);
  let a = uu / DU;
  let b = atan2(z, x) / DU;
  let fa = floor(a);
  let fb = floor(b);
  let tx = a - fa;
  let ty = b - fb;
  let i = i32(fa);
  let j = i32(fb);
  let i1 = min(i + 1, NU);
  return mix(mix(node(i, j), node(i1, j), tx), mix(node(i, j + 1), node(i1, j + 1), tx), ty);
}
fn height(x: f32, z: f32) -> f32 { return max(ground(x, z), u.view.y); }

fn sky(d: vec3<f32>) -> vec3<f32> {
  let t = pow(clamp(d.y, 0.0, 1.0), 0.45);
  var c = mix(lin(u.horizon.xyz), lin(u.zenith.xyz), t);
  let s = max(dot(d, u.sun.xyz), 0.0);
  c += SUN_COLOR * (0.25 * pow(s, 8.0) + 6.0 * pow(s, 800.0));
  return c;
}

fn output_(c0: vec3<f32>) -> vec3<f32> {
  let k = 0.6;
  let x = max(c0 - vec3<f32>(k), vec3<f32>(0.0));
  let c = min(c0, vec3<f32>(k)) + (1.0 - k) * x / (x + (1.0 - k));
  return pow(c, vec3<f32>(1.0 / 2.2));
}

struct VOut { @builtin(position) pos: vec4<f32>, @location(0) ndc: vec2<f32> }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  var o: VOut;
  o.pos = vec4<f32>(p, 0.0, 1.0);
  o.ndc = p;
  return o;
}

struct FOut { @location(0) color: vec4<f32>, @builtin(frag_depth) depth: f32 }

@fragment fn fs(i: VOut) -> FOut {
  let yaw = u.look.x;
  let pitch = u.look.y;
  let fwd = vec3<f32>(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
  let right = vec3<f32>(cos(yaw), 0.0, sin(yaw));
  let up = cross(right, fwd);
  let d = normalize(fwd + i.ndc.x * u.look.z * u.look.w * right + i.ndc.y * u.look.z * up);
  let eye = vec3<f32>(0.0, node(0, 0) + EYE_HEIGHT, 0.0);

  // march: step by the height over the ground, never less than a fraction of the distance
  var t = NEAR;
  var before = NEAR;
  var hit = false;
  for (var n = 0; n < 1400; n++) {
    let p = eye + d * t;
    let gap = p.y - height(p.x, p.z);
    if (gap < 0.0) { hit = true; break; }
    if (d.y > 0.0 && p.y > 4000.0) { break; }
    before = t;
    t += max(gap * 0.45, t * 0.003 + 0.02);
    if (t > FAR) { break; }
  }
  var o: FOut;
  if (!hit) {
    o.color = vec4<f32>(output_(sky(d)), 1.0);
    o.depth = 1.0;
    return o;
  }
  var lo = before;
  var hi = t;
  for (var n = 0; n < 10; n++) {
    let mid = 0.5 * (lo + hi);
    let p = eye + d * mid;
    if (p.y - height(p.x, p.z) < 0.0) { hi = mid; } else { lo = mid; }
  }
  t = 0.5 * (lo + hi);
  let p = eye + d * t;

  // the normal over the pixel's own footprint (and at least a store texel), so far land is filtered
  let r = length(p.xz);
  let w = max(t * u.view.x * 1.5, 0.9 * (r + R0) * DU);
  let n = normalize(vec3<f32>(
    height(p.x - w, p.z) - height(p.x + w, p.z),
    2.0 * w,
    height(p.x, p.z - w) - height(p.x, p.z + w)));
  let sea = ground(p.x, p.z) <= u.view.y;
  let sunl = u.sun.xyz;
  var color: vec3<f32>;
  if (sea) {
    let refl = vec3<f32>(d.x, abs(d.y) + 0.02, d.z);
    let fresnel = 0.04 + 0.96 * pow(1.0 - clamp(abs(d.y), 0.0, 1.0), 5.0);
    color = mix(lin(u.zenith.xyz) * 0.35, sky(normalize(refl)), clamp(fresnel + 0.25, 0.0, 1.0));
  } else {
    let slope = acos(clamp(n.y, -1.0, 1.0));
    let above = p.y - u.view.y;
    let wr = smoothstep(u.rock.w * (1.0 - u.view.z), u.rock.w * (1.0 + u.view.z), slope);
    let ws = smoothstep(u.snow.w * (1.0 - u.view.w), u.snow.w, above);
    let albedo = lin(mix(mix(u.base.xyz, u.rock.xyz, wr), u.snow.xyz, ws));
    let ambient = mix(lin(u.horizon.xyz) * 0.45, lin(u.zenith.xyz) * 0.8, 0.5 + 0.5 * n.y);
    color = albedo * (SUN_COLOR * 2.6 * max(dot(n, sunl), 0.0) + ambient);
  }
  let haze = 1.0 - exp(-t / 22000.0);
  color = mix(color, sky(normalize(vec3<f32>(d.x, min(d.y, 0.0) * 0.05, d.z))), haze);
  o.color = vec4<f32>(output_(color), 1.0);
  let zv = dot(p - eye, fwd);
  o.depth = clamp(FAR * (zv - NEAR) / (zv * (FAR - NEAR)), 0.0, 1.0);
  return o;
}
