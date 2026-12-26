// land.html#terrain[&world=N]: the land's form on its own, to judge it by eye: an eye's view toward the range (a ray march of the
// height texture), the plan from above (north up, the eye in the middle), and side profiles along three bearings from the eye.
import { setWorld } from '../ink/number.ts';
import { AROUND, compile, FAR, GLSL_TERRAIN, ROWS, radii, SEA, terrain } from './terrain.ts';

const W = 1400;
const H = 1000;
const EYE_H = 560;
const PLAN = 440;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${GLSL_TERRAIN}
uniform sampler2D uTex;
uniform float uTurn;
out vec4 o;
vec4 texel(float r, float c) { return texelFetch(uTex, ivec2(int(mod(c, AROUND)), int(clamp(r, 0.0, float(${ROWS - 1})))), 0); }
vec4 at(vec2 p) {
  float R = length(p), a = atan(p.y, p.x); if (a < 0.0) a += 6.2831853;
  float r = rowOfRadius(R), c = a / 6.2831853 * AROUND;
  float r0 = floor(r), c0 = floor(c), fr = r - r0, fc = c - c0;
  return mix(mix(texel(r0, c0), texel(r0, c0 + 1.0), fc), mix(texel(r0 + 1.0, c0), texel(r0 + 1.0, c0 + 1.0), fc), fr);
}
vec3 normalAt(vec4 t) { return vec3(t.y, sqrt(max(0.0, 1.0 - t.y * t.y - t.z * t.z)), t.z); }
const vec3 SUN = normalize(vec3(0.7, 0.45, 0.25));
vec3 surface(vec2 p, vec4 t, float fog) {
  float h = t.x;
  if (h <= SEA + 0.05) return mix(vec3(0.10, 0.34, 0.50), vec3(0.62, 0.74, 0.86), fog);
  vec3 n = normalAt(t);
  vec3 m = matterAt(h, n.y, p);
  vec3 alb = m.x * vec3(0.93, 0.95, 0.98) + m.y * vec3(0.46, 0.42, 0.40) + m.z * vec3(0.30, 0.48, 0.16);
  float lit = clamp(dot(n, SUN), 0.0, 1.0) * 0.85 + 0.22;
  return mix(alb * lit, vec3(0.62, 0.74, 0.86), fog);
}
void main() {
  vec2 f = gl_FragCoord.xy;
  if (f.y >= ${PLAN}.0) {
    vec2 q = vec2(f.x / ${W}.0 - 0.5, (f.y - ${PLAN}.0) / ${EYE_H}.0 - 0.5);
    float tn = tan(0.6);
    vec3 fw = vec3(sin(uTurn), 0.0, cos(uTurn)), rt = vec3(-cos(uTurn), 0.0, sin(uTurn));
    vec3 d = normalize(fw * cos(0.09) + vec3(0.0, sin(0.09), 0.0) + q.x * 2.0 * tn * rt + q.y * 2.0 * tn * ${(EYE_H / W).toFixed(4)} * vec3(0.0, 1.0, 0.0));
    vec3 O = vec3(0.0, 1.7, 0.0);
    float t = 1.0; bool hit = false; vec4 tx = vec4(0.0);
    for (int i = 0; i < 700; i++) {
      vec3 P = O + d * t;
      tx = at(P.xz);
      float h = max(tx.x, SEA);
      float dy = P.y - h;
      if (dy < 0.0004 * t) { hit = true; break; }
      t += max(dy * 0.45, 0.5 + 0.0015 * t);
      if (t > FARR) break;
    }
    vec3 sky = mix(vec3(0.62, 0.74, 0.86), vec3(0.22, 0.45, 0.82), clamp(d.y * 3.5, 0.0, 1.0));
    if (!hit) { o = vec4(sky, 1.0); return; }
    vec3 P = O + d * t;
    float fog = 1.0 - exp(-t / 36000.0);
    o = vec4(surface(P.xz, tx, fog), 1.0);
  } else if (f.x < ${PLAN}.0) {
    vec2 u = (f - 0.5 * ${PLAN}.0) / (0.5 * ${PLAN}.0);
    vec2 p = vec2(u.x, -u.y) * FARR;
    vec4 t = at(p);
    vec3 c = surface(p, t, 0.0);
    if (t.x > SEA + 0.05 && abs(fract(t.x / 500.0 + 0.5) - 0.5) < 0.012 * 500.0 / max(1.0, 200.0)) c *= 0.85;
    if (length(p) < 300.0) c = vec3(1.0, 0.1, 0.1);
    o = vec4(c, 1.0);
  } else o = vec4(0.08, 0.08, 0.1, 1.0);
}`;

export function terrainDebug(): boolean {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!location.hash.startsWith('#terrain')) return false;
  setWorld(Number(hash.get('world') ?? 0));
  document.body.replaceChildren();
  document.body.style.cssText = 'margin:0;background:#111';
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px`;
  document.body.append(canvas);
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true }) as WebGL2RenderingContext;
  const field = terrain(gl);
  const t0 = performance.now();
  field.build();
  field.read();
  const ms = performance.now() - t0;
  (window as unknown as { field: unknown }).field = field;
  const prog = compile(
    gl,
    '#version 300 es\nvoid main(){gl_Position=vec4(float((gl_VertexID<<1)&2)*2.0-1.0,float(gl_VertexID&2)*2.0-1.0,0.0,1.0);}',
    FRAG,
  );
  gl.useProgram(prog);
  gl.viewport(0, 0, W, H);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, field.texture);
  gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
  gl.uniform1f(gl.getUniformLocation(prog, 'uLand'), 0);
  gl.uniform1f(gl.getUniformLocation(prog, 'uTurn'), (Number(hash.get('turn') ?? 0) * Math.PI) / 180);
  // the shader reads uLand only inside terrainHeight (not used here), so the texture alone shows the world
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const over = document.createElement('canvas');
  over.width = W - PLAN;
  over.height = PLAN;
  over.style.cssText = `position:fixed;left:${PLAN}px;top:${H - PLAN}px`;
  document.body.append(over);
  const g = over.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#14141a';
  g.fillRect(0, 0, over.width, over.height);
  const data = field.read();
  const rs = radii();
  const top = 4600;
  const from = 6000;
  const sx = over.width / (FAR - from);
  const sy = (over.height - 24) / top;
  for (const [bearing, colour] of [
    [Math.PI / 2, '#8fd36a'],
    [Math.PI / 2 + 0.55, '#f0b060'],
    [Math.PI / 2 - 0.55, '#70b0f0'],
  ] as const) {
    const j = Math.round(((bearing / (Math.PI * 2)) * AROUND) % AROUND);
    g.strokeStyle = colour;
    g.beginPath();
    rs.forEach((R, i) => {
      const h = Math.max(data[(i * AROUND + j) * 4] ?? 0, SEA);
      const x = (R - from) * sx;
      const y = over.height - 8 - (h + 14) * sy;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
  }
  g.fillStyle = '#ccc';
  g.font = '12px sans-serif';
  g.fillText(
    `profiles from the eye: south (green), 31 deg east of south (orange), 31 deg west (blue). 6-${FAR / 1000} km by 0-${top} m, height x${((sx * 1000) / (sy * 1000)) | 0 || 1}`,
    6,
    14,
  );
  g.fillText(`world ${hash.get('world') ?? 0}: field built and read back in ${ms.toFixed(0)} ms`, 6, 30);
  document.title = 'terrain ready';
  throw new Error('terrain view: the page stops here');
}
terrainDebug();
