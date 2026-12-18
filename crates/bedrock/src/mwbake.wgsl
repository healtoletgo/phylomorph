// The Milky Way's baked noise (scripts/bedrock-sky.ts mwBake): one pass at load into a texture of galactic longitude by
// latitude, which the frame samples through the sky's rotation instead of evaluating the noise per pixel.
//SKY
//DIMS
struct VOut { @builtin(position) pos: vec4<f32> }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return VOut(vec4<f32>(p, 0.0, 1.0));
}
@fragment fn fs(i: VOut) -> @location(0) vec4<f32> {
  let uv = i.pos.xy / vec2<f32>(f32(MW_W), f32(MW_H));
  let lon = (uv.x - 0.5) * 2.0 * 3.14159265358979;
  let lat = (uv.y - 0.5) * 2.0 * 1.25; // MW_LAT in bedrock-sky.ts
  return vec4<f32>(mwBake(lon, lat), 0.0, 0.0);
}
