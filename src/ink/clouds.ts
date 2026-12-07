// Weather: cloud layers at real heights, one density function, the same for what is drawn, how it is lit, what it hides and the
// shadow it casts (design 15). A layer is a plane at a height; the cloud is a density on it from one tileable noise, each octave
// drifting at its own speed. No volume march.
import { sunTransmittance } from './air.ts';
import { rng } from './number.ts';

/** one cloud layer: its height (m), coverage 0..1 (the threshold: few clouds to overcast), shape 0..1 (stratus, cumulus, mackerel: one axis, a value), density (thickness: dark bases, shadow strength) and wind (m/s east, north) */
export interface CloudLayer {
  height: number;
  coverage: number;
  shape: number;
  density: number;
  wind: readonly [number, number];
  /** where the noise starts, in metres (from the weather's number) */
  offset?: readonly [number, number];
}
/** the layers (any number up to MAX_LAYERS) and the time (s) the wind has drifted them */
export interface CloudSky {
  layers: readonly CloudLayer[];
  time: number;
}
export const MAX_LAYERS = 4;

/** a day's weather from its number: a low layer at 1.5 km and a high one at 7 km, and the air's dust. `clouds` overrides every layer's coverage. */
export function weather(number: number, clouds?: number): { layers: CloudLayer[]; dust: number } {
  const part = (name: string, lo: number, hi: number): number => lo + (hi - lo) * rng(number, name)();
  const heading = (name: string, speed: number): [number, number] => {
    const a = part(`${name}/way`, 0, 2 * Math.PI);
    return [Math.cos(a) * speed, Math.sin(a) * speed];
  };
  const low: CloudLayer = {
    height: 1500,
    coverage: part('low/coverage', 0.1, 1),
    shape: part('low/shape', 0, 0.6),
    density: part('low/density', 0.7, 1.4),
    wind: heading('low', part('low/speed', 3, 12)),
    offset: [part('low/x', 0, 1e5), part('low/z', 0, 1e5)],
  };
  const high: CloudLayer = {
    height: 7000,
    coverage: part('high/coverage', 0, 0.9),
    shape: part('high/shape', 0.5, 1),
    density: part('high/density', 0.3, 0.8),
    wind: heading('high', part('high/speed', 8, 25)),
    offset: [part('high/x', 0, 1e5), part('high/z', 0, 1e5)],
  };
  const layers = [low, high].map((l) => (clouds === undefined ? l : { ...l, coverage: clouds }));
  return { layers, dust: part('dust', 0.5, 2.5) };
}

// ---- the noise: one tileable 256 x 256 RGBA8, a different noise in each channel (the octaves read different channels) ----
const N = 256;
function noiseBytes(): Uint8Array {
  const out = new Uint8Array(N * N * 4);
  const lattice = (cells: number, ch: number): Float32Array => {
    const r = rng(1234 + ch * 77, `cloud/${cells}`);
    return Float32Array.from({ length: cells * cells }, () => r());
  };
  const value = (g: Float32Array, cells: number, x: number, y: number): number => {
    const u = (x / N) * cells;
    const v = (y / N) * cells;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fy = v - j;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number): number =>
      g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)] as number;
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
    const bot = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return top + (bot - top) * sy;
  };
  for (let c = 0; c < 4; c++) {
    const a = lattice(8, c);
    const b = lattice(16, c);
    const d = lattice(32, c);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const v = 0.6 * value(a, 8, x, y) + 0.28 * value(b, 16, x, y) + 0.12 * value(d, 32, x, y);
        out[(y * N + x) * 4 + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
      }
  }
  return out;
}

// ---- the GLSL: one density, read by the sky (drawn, lit, hiding), the stars, and the land's shadow ----
/** uCL: height, coverage, shape, density; uCW: wind (m/s), offset (m); uCT: the sun's light by layer and cosine from the point's own up; uCU: the moon's light at the layer's height; uCS: the count and the time */
export const CLOUD_FIELD = `
uniform sampler2D uCN; uniform vec4 uCL[${MAX_LAYERS}], uCW[${MAX_LAYERS}], uCS; uniform sampler2D uCT; uniform vec3 uCU[${MAX_LAYERS}];
// the cloud at a real point q (metres, in the layer's plane): 0 clear .. 1 dense. Octaves drift at their own speeds, so clouds change shape as they move.
float cloudAt(vec2 q, int i, float bias){
  vec4 L=uCL[i], W=uCW[i]; float s=L.z;
  float cell=8000.*pow(.0625,pow(s,.8)), tile=8.*cell, stretch=mix(2.5,1.,smoothstep(0.,.4,s));
  vec2 wd=W.xy/max(length(W.xy),1e-3), pp=vec2(-wd.y,wd.x);
  float n=0.; float wt=0.; float a=.5;
  for(int k=0;k<4;k++){
    vec2 qk=q-W.xy*uCS.y*(1.+.3*float(k))+W.zw;
    vec2 r=vec2(dot(qk,wd)/stretch,dot(qk,pp))/tile*exp2(float(k));
    vec4 t=texture(uCN,r,bias); n+=a*(k==0?t.r:k==1?t.g:k==2?t.b:t.a); wt+=a; a*=.5; }
  n/=wt;
  float th=mix(.74,.2,L.y), edge=mix(.32,.1,smoothstep(0.,.5,s))+.1*smoothstep(.5,1.,s);
  return smoothstep(th,th+edge,n)*(.55+.45*n);
}
const float CLOUD_K=6.;
// the share of what lies behind a direction w that crosses the layers (stars, discs): exp of the optical depth in each layer's plane
float cloudT(vec3 w){
  float T=1.; int n=int(uCS.x); if(w.y<.01) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; vec2 q=w.xz*(L.x-1.87)/w.y;
    T*=mix(1.,exp(-3.*CLOUD_K*L.w*cloudAt(q,i,0.)),smoothstep(.01,.05,w.y)); } // a point of light needs far less cloud to vanish than a surface
  return T; }
// the share of the light from a body's direction l that reaches the real point p through the low layers (one tap each)
float cloudShade(vec3 p, vec3 l){
  float T=1.; int n=int(uCS.x); if(l.y<.03) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; if(L.x>4000.||L.x<=p.y) continue; vec3 q=p+l*((L.x-p.y)/l.y);
    T*=exp(-CLOUD_K*L.w*cloudAt(q.xz,i,2.)); }
  return T; }
`;
/** the clouds in the sky pass: what they hide and what they show. MOONK the moon's light against the sun's, GLOW the sky's faint glow. */
export const cloudSky = (moonk: number, glow: string): string => `
const float MOONK=${moonk.toExponential(1)};
// the sun's light at a real point of a layer: the transmittance at that point's height and the sun's angle from that point's own up (the planet curves away under a far cloud), cut by the planet's shadow with its penumbra; one row per layer, by sqrt-spaced cosine
vec3 sunAtCloud(vec2 q, float h, int i){
  vec3 up=normalize(vec3(q.x,h+RPL,q.y)); float mu=clamp(dot(uSun,up),-1.,1.);
  return texture(uCT,vec2((sign(mu)*sqrt(abs(mu))+1.)*.5,(float(i)+.5)/${MAX_LAYERS}.)).rgb; }
float cloudHG(float c, float g){ return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)); }
// X: the light from behind the clouds (the air, stars, discs); the clouds are laid over it from the highest layer down
vec3 cloudsOver(vec3 w, vec3 X){
  int n=int(uCS.x); if(n==0 || w.y<.01) return X;
  vec3 S0,T0,Ts0; float G0; airSky(vec3(0.,1.,0.),S0,T0,Ts0,G0);
  vec3 Sd,Td,Tsd; float Gd; airSky(w,Sd,Td,Tsd,Gd); // the sunset band lights the cloud's shaded side as much as the zenith does
  vec3 amb=mix(S0,Sd,.7)+${glow};
  float cs=dot(w,uSun), wm=1.-smoothstep(.06,.1,uSun.y), cm=dot(w,-uSun);
  vec2 sx=uSun.xz/max(uSun.y,.12);
  for(int i=${MAX_LAYERS}-1;i>=0;i--){ if(i>=n) continue; vec4 L=uCL[i];
    float t=(L.x-1.87)/w.y; vec2 q=w.xz*t;
    float d=cloudAt(q,i,0.); float tau=CLOUD_K*L.w*d; float Tc=exp(-tau);
    Tc=mix(1.,Tc,smoothstep(.01,.05,w.y)); if(Tc>.999) continue;
    float d1=cloudAt(q+sx*150.,i,0.), d2=cloudAt(q+sx*450.,i,0.);
    float s1=exp(-CLOUD_K*L.w*.5*(.3*d+.35*d1+.35*d2));
    float hg=cloudHG(cs,.72);
    vec3 C=sunAtCloud(q,L.x,i)*s1*(1.2+3.*hg*(1.-.7*d))/PI + uCU[i]*MOONK*wm*exp(-1.5*d*L.w)*.7/PI + amb*(1.-.55*d)*.85;
    vec3 Sf,Tf,Tsf; float Gf; airLook(w,min(t,20000.),Sf,Tf,Tsf,Gf);
    X=Tc*X+(1.-Tc)*(Sf+Tf*C); }
  return X; }
`;

// ---- the GL side: the noise texture and the uniforms ----
export const CLOUD_NAMES = ['uCN', 'uCL', 'uCW', 'uCS', 'uCT', 'uCU'] as const;
const UNIT = 11;
const SUN_UNIT = 12;
const SUN_N = 256;
const sunTextures = new WeakMap<WebGL2RenderingContext, { tex: WebGLTexture; key: string }>();
/** the sun's light for each layer's height by cosine from the point's own up (sqrt-spaced), planet's shadow included: it depends on the heights only */
function sunTable(gl: WebGL2RenderingContext, heights: number[]): void {
  const key = heights.join(',');
  let s = sunTextures.get(gl);
  if (!s) {
    s = { tex: gl.createTexture() as WebGLTexture, key: '' };
    sunTextures.set(gl, s);
  }
  gl.activeTexture(gl.TEXTURE0 + SUN_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, s.tex);
  if (s.key !== key) {
    const d = new Float32Array(SUN_N * MAX_LAYERS * 4);
    heights.forEach((h, i) => {
      for (let k = 0; k < SUN_N; k++) {
        const u = (k / (SUN_N - 1)) * 2 - 1;
        const t = sunTransmittance(h, Math.sign(u) * u * u);
        d.set([t[0], t[1], t[2], 1], (i * SUN_N + k) * 4);
      }
    });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SUN_N, MAX_LAYERS, 0, gl.RGBA, gl.FLOAT, d);
    for (const [n, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, n, v);
    s.key = key;
  }
  gl.activeTexture(gl.TEXTURE0);
}
const textures = new WeakMap<WebGL2RenderingContext, WebGLTexture>();
/** set the clouds on the program in use: `at` finds a uniform of that program by name; the sun's direction sets each layer's light */
export function setClouds(
  gl: WebGL2RenderingContext,
  at: (name: string) => WebGLUniformLocation | null,
  sky: CloudSky | undefined,
  sun: readonly [number, number, number],
): void {
  const layers = (sky?.layers ?? []).slice(0, MAX_LAYERS).sort((a, b) => a.height - b.height);
  gl.uniform4f(at('uCS'), layers.length, sky?.time ?? 0, 0, 0);
  if (!sky || layers.length === 0) return;
  let tex = textures.get(gl);
  if (!tex) {
    tex = gl.createTexture() as WebGLTexture;
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseBytes());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    textures.set(gl, tex);
  }
  gl.activeTexture(gl.TEXTURE0 + UNIT);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(at('uCN'), UNIT);
  const L = new Float32Array(MAX_LAYERS * 4);
  const W = new Float32Array(MAX_LAYERS * 4);
  const U = new Float32Array(MAX_LAYERS * 3);
  layers.forEach((l, i) => {
    L.set([l.height, l.coverage, l.shape, l.density], i * 4);
    W.set([l.wind[0], l.wind[1], l.offset?.[0] ?? 0, l.offset?.[1] ?? 0], i * 4);
    U.set(sunTransmittance(l.height, -sun[1]), i * 3);
  });
  gl.uniform4fv(at('uCL'), L);
  gl.uniform4fv(at('uCW'), W);
  sunTable(
    gl,
    layers.map((l) => l.height),
  );
  gl.uniform1i(at('uCT'), SUN_UNIT);
  gl.uniform3fv(at('uCU'), U);
}
