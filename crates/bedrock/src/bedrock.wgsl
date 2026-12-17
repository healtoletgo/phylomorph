struct U {
  view_proj: mat4x4<f32>,
  inv_view_proj: mat4x4<f32>,
  eye: vec4<f32>,
  sun: vec4<f32>,
}
@group(0) @binding(0) var<uniform> u: U;

const HORIZON = vec3<f32>(0.62, 0.74, 0.86);
const ZENITH = vec3<f32>(0.16, 0.36, 0.72);
const SUN_COLOR = vec3<f32>(1.0, 0.92, 0.78);

fn sky_color(d: vec3<f32>) -> vec3<f32> {
  let t = pow(clamp(d.y, 0.0, 1.0), 0.45);
  var c = mix(HORIZON, ZENITH, t);
  let s = max(dot(d, u.sun.xyz), 0.0);
  c += SUN_COLOR * (0.35 * pow(s, 8.0) + 8.0 * pow(s, 600.0));
  return c;
}

struct SkyOut { @builtin(position) pos: vec4<f32>, @location(0) ndc: vec2<f32> }

@vertex fn sky_vs(@builtin(vertex_index) i: u32) -> SkyOut {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  var o: SkyOut;
  o.pos = vec4<f32>(p, 1.0, 1.0);
  o.ndc = p;
  return o;
}

@fragment fn sky_fs(i: SkyOut) -> @location(0) vec4<f32> {
  let far = u.inv_view_proj * vec4<f32>(i.ndc, 1.0, 1.0);
  let d = normalize(far.xyz / far.w - u.eye.xyz);
  return vec4<f32>(sky_color(d), 1.0);
}

struct VIn { @location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>, @location(2) color: vec3<f32> }
struct VOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) world: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) color: vec3<f32>,
}

@vertex fn solid_vs(v: VIn) -> VOut {
  var o: VOut;
  o.clip = u.view_proj * vec4<f32>(v.pos, 1.0);
  o.world = v.pos;
  o.normal = v.normal;
  o.color = v.color;
  return o;
}

@fragment fn solid_fs(i: VOut) -> @location(0) vec4<f32> {
  let n = normalize(i.normal);
  let sun = max(dot(n, u.sun.xyz), 0.0);
  let sky = mix(vec3<f32>(0.30, 0.28, 0.24), vec3<f32>(0.34, 0.46, 0.68), 0.5 + 0.5 * n.y);
  let lit = i.color * (SUN_COLOR * 3.0 * sun + sky * 0.9);
  let dist = length(i.world - u.eye.xyz);
  let dir = (i.world - u.eye.xyz) / dist;
  let haze = 1.0 - exp(-dist * 0.0016);
  return vec4<f32>(mix(lit, sky_color(vec3<f32>(dir.x, max(dir.y, 0.0) * 0.3, dir.z)), haze), 1.0);
}
