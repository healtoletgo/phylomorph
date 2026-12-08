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
  /** how much longer the cells are along the wind than across it (1 round; default from the shape: heaps about 1.15, streaks of high cloud up to 2.7) */
  stretch?: number;
  /** 0..1 feathering: the fine octaves keep the wind's grain (they turn less) and are combed apart across it into fibres. Default 0 */
  fibre?: number;
}
/** the layers (any number up to MAX_LAYERS) and the time (s) the wind has drifted them */
export interface CloudSky {
  layers: readonly CloudLayer[];
  time: number;
}
export const MAX_LAYERS = 4;

/**
 * A day's weather from its number (0..9 each a different sky; any whole number maps onto them; the number's other draws set the
 * details). `clouds` overrides every layer's coverage. A layer is low (1.5 km: fluffy cumulus, stratocumulus, stratus) or high
 * (7 km: faint cirrus streaks, fine mackerel); two only when they differ in kind. Aloft the wind is 2 to 4 times the low wind,
 * within 45 degrees of its direction, never against it.
 *  0 a few cumulus     1 clear                2 cirrus streaks alone   3 scattered cumulus under cirrus
 *  4 broken stratocumulus under mackerel     5 mackerel alone         6 big cumulus banks under cirrus
 *  7 stratocumulus overcast                  8 grey stratus, thick    9 medium cumulus under faint mackerel
 */
type Range = readonly [number, number];
/** a layer's kind: coverage, shape and density, each a range the number draws from */
const kind = (cover: Range, shape: Range, density: Range) => ({ cover, shape, density });
type Kind = ReturnType<typeof kind>;
const CIRRUS = kind([0.4, 0.6], [0.52, 0.62], [0.008, 0.016]);
const SKIES: readonly (readonly [Kind | null, Kind | null])[] = [
  [kind([0.35, 0.5], [0.12, 0.2], [1, 1.3]), null],
  [null, null],
  [null, CIRRUS],
  [kind([0.36, 0.48], [0.15, 0.25], [1, 1.3]), kind([0.3, 0.5], [0.52, 0.62], [0.007, 0.014])],
  [kind([0.5, 0.62], [0.35, 0.42], [0.9, 1.2]), kind([0.5, 0.65], [0.85, 0.95], [0.012, 0.022])],
  [null, kind([0.6, 0.75], [0.85, 0.95], [0.015, 0.028])],
  [kind([0.65, 0.8], [0.04, 0.12], [1.2, 1.5]), kind([0.3, 0.4], [0.52, 0.62], [0.007, 0.012])],
  [kind([0.85, 0.95], [0.36, 0.44], [1, 1.3]), null],
  [kind([1, 1], [0, 0.04], [1.4, 1.6]), null],
  [kind([0.5, 0.6], [0.2, 0.3], [0.9, 1.2]), kind([0.4, 0.5], [0.85, 0.95], [0.008, 0.012])],
];
export function weather(number: number, clouds?: number): { layers: CloudLayer[]; dust: number } {
  const part = (name: string, lo: number, hi: number): number => lo + (hi - lo) * rng(number, name)();
  const sky = SKIES[((Math.floor(number) % 10) + 10) % 10] as readonly [Kind | null, Kind | null];
  const way = part('low/way', 0, 2 * Math.PI);
  const lowSpeed = part('low/speed', 3, 8);
  const highWay = way + part('high/way', -Math.PI / 4, Math.PI / 4);
  const highSpeed = lowSpeed * part('high/ratio', 2, 4);
  const make = (name: 'low' | 'high', k: Kind, height: number, a: number, speed: number): CloudLayer => ({
    height,
    coverage: part(`${name}/coverage`, ...k.cover),
    shape: part(`${name}/shape`, ...k.shape),
    density: part(`${name}/density`, ...k.density),
    wind: [Math.cos(a) * speed, Math.sin(a) * speed],
    offset: [part(`${name}/x`, 0, 1e5), part(`${name}/z`, 0, 1e5)],
  });
  const layers: CloudLayer[] = [];
  if (sky[0]) layers.push(make('low', sky[0], 1500, way, lowSpeed));
  if (sky[1]) layers.push(make('high', sky[1], 7000, highWay, highSpeed));
  return {
    layers: layers.map((l) => (clouds === undefined ? l : { ...l, coverage: clouds })),
    dust: part('dust', 0.5, 2.5),
  };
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
/** uCL: height, coverage, shape, density; uCW: wind (m/s), offset (m); uCF: stretch, fibre; uCT: the sun's light by layer and cosine from the point's own up; uCU: the moon's light at the layer's height; uCS: the count and the time */
export const CLOUD_FIELD = `
uniform sampler2D uCN; uniform vec4 uCL[${MAX_LAYERS}], uCW[${MAX_LAYERS}], uCF[${MAX_LAYERS}], uCS; uniform sampler2D uCT; uniform vec3 uCU[${MAX_LAYERS}];
// the cloud at a real point q (metres, in the layer's plane): 0 clear .. 1 dense. Nothing repeats and nothing slides rigidly: each octave
// is turned and scaled by its own (irrational) amount and drifts at its own speed while it circles slowly, so clouds change shape as
// they move; a slow read gives banks and clear patches and a warp read bends the edges so they billow and tear.
vec2 cloudRot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x-s*v.y, s*v.x+c*v.y); }
float cloudDens(vec2 q, int i, float bias, float wide){
  vec4 L=uCL[i], W=uCW[i]; float s=L.z, t=uCS.y;
  float cell=8000.*pow(.0625,pow(s,.8))*mix(.16,1.,smoothstep(.3,.55,s)), tile=8.*cell; // low clouds are heaps a few hundred metres to a few km across, not banks of a hundred km
  float stretch=uCF[i].x, fib=uCF[i].y; // cells longer along the wind; fibres combed across it
  vec2 wd=W.xy/max(length(W.xy),1e-3), pp=vec2(-wd.y,wd.x);
  vec2 base=q-W.xy*t+W.zw;
  vec2 rb=vec2(dot(base,wd)/stretch,dot(base,pp))/tile;
  // the bank: a very slow, very large read that moves with the wind and turns clear patches and thick banks
  vec2 rbank=cloudRot(rb,.7)*.19+vec2(.31,.57);
  float bank=texture(uCN,rbank,bias+2.).r*.65+texture(uCN,cloudRot(rb,-1.1)*.43,bias+2.).g*.35;
  // the warp: bends every octave's read
  vec2 wp=vec2(texture(uCN,cloudRot(rb,2.1)*.8+vec2(t*2e-6,0.),bias+1.).b,texture(uCN,cloudRot(rb,-.4)*.8+vec2(.5,t*2e-6),bias+1.).a)-.5;
  float fw=fib>0.?(texture(uCN,vec2(rb.x*.7,rb.y*9.)+vec2(.37,.11),bias).g-.5)*fib*.7:0.; // fibres: the fine octaves are pulled apart across the wind by a quick read along it
  float n=0.; float wt=0.; float a=.5;
  for(int k=0;k<4;k++){
    float fk=float(k);
    float sc=exp2(fk)*(1.+.13*sin(fk*2.3+1.)); // a size that is not an exact doubling
    vec2 r=cloudRot((rb+vec2(0.,fw*step(1.5,fk)))*(1.+.3*fk*mix(1.,bank,.5))*sc*.5+wp*(.09-.015*fk)*mix(.35,1.,smoothstep(.3,.55,s)),(.9*fk+.35*fk*fk)*(1.-.9*fib));
    r+=vec2(.07*sin(t*5e-4*(1.+fk)+fk*1.7),.07*cos(t*4e-4*(1.+.7*fk)+fk))+vec2(fk*.173,fk*.311);
    vec4 tx=texture(uCN,r,bias); n+=a*(k==0?tx.r:k==1?tx.g:k==2?tx.b:tx.a); wt+=a; a*=.5; }
  n/=wt;
  n=clamp(.5+(n-.5)*2.4,0.,1.); // the octaves average toward .5: spread them, so a coverage threshold finds clouds and gaps (they had stayed under it)
  float th=mix(.8,.12,L.y)+(.5-bank)*.4*(1.-smoothstep(.85,1.,L.y))-.6*smoothstep(.85,1.,L.y), edge=mix(.19,.1,smoothstep(0.,.5,s))+.1*smoothstep(.5,1.,s)+.12*smoothstep(.45,.8,s); // the high cells are soft
  return smoothstep(th,th+edge*wide,n)*(.55+.45*n);
}
float cloudAt(vec2 q, int i, float bias){ return cloudDens(q,i,bias,1.); }
float cloudDepth(vec2 q, int i, float bias){ return cloudDens(q,i,bias,2.2); } // the body's depth toward the light: the coverage cut is nearly a step, so the surface density says in or out; this reads the same noise with a wide edge, so the thickness keeps growing inside the body
const float CLOUD_K=6.;
// the share of what lies behind a direction w that crosses the layers (stars, discs): exp of the optical depth in each layer's plane
float cloudT(vec3 w){
  float T=1.; int n=int(uCS.x); if(w.y<.01) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; vec2 q=uEye.xz+w.xz*(L.x-dot(uEye,uEyeUp))/w.y;
    T*=mix(1.,exp(-3.*CLOUD_K*L.w*cloudAt(q,i,0.)),smoothstep(.01,.05,w.y)); } // a point of light needs far less cloud to vanish than a surface
  return T; }
// the share of the light from a body's direction l that reaches the real point p through the low layers (one tap each)
float cloudShade(vec3 p, vec3 l, float fp){
  float T=1.; int n=int(uCS.x); if(l.y<.03) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; if(L.x>4000.||L.x<=p.y) continue; float d=(L.x-p.y)/l.y; vec3 q=p+l*d; float r=max(.15*d,fp); // the shadow's edge softens with the distance to the cloud (an extended light, a deep cloud): four taps about the point, a seventh of the way up
    float cv=.25*(cloudAt(q.xz+vec2(r,0.),i,2.)+cloudAt(q.xz-vec2(r,0.),i,2.)+cloudAt(q.xz+vec2(0.,r),i,2.)+cloudAt(q.xz-vec2(0.,r),i,2.));
    T*=exp(-CLOUD_K*L.w*cv); } // the DIRECT share: a thick deck leaves none (no shading, no shadows); the quarter it scatters through is the dome's, below
  return T; }
float cloudShade(vec3 p, vec3 l){ return cloudShade(p,l,0.); }
// everything that hides the key from a point, multiplied: ridge (the share of the key the land's horizon lets through), ink (the share the ink's own shadow takes), deck (cloudShade)
float vis(float ridge, float ink, float deck){ return ridge*(1.-ink)*deck; }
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
  vec3 S0,T0,Ts0; float G0; airSky(uEyeUp,S0,T0,Ts0,G0);
  vec3 Sd,Td,Tsd; float Gd; airSky(w,Sd,Td,Tsd,Gd); // at dusk the far side has only the dome above; the band weighs in as the sun climbs
  vec3 amb=mix(S0,Sd,.7*smoothstep(.1,.4,uSun.y))+${glow};
  float cs=dot(w,uSun), wm=1.-smoothstep(.06,.1,uSun.y), cm=dot(w,-uSun);
  vec2 sx=uSun.xz/max(uSun.y,.12); sx+=normalize(uSun.xz+1e-4)*.6; sx*=min(1.,1.5/max(length(sx),1e-3)); // the light's slant, never less than a heap's own: even a noon sun is read from its side of the body
  for(int i=${MAX_LAYERS}-1;i>=0;i--){ if(i>=n) continue; vec4 L=uCL[i];
    float eh=dot(uEye,uEyeUp); float t=(L.x-eh)/w.y; float wl=w.y+.16*(1.-smoothstep(.3,.55,L.z)); vec2 q=uEye.xz+w.xz*(L.x-eh)/wl; // a heap has height: seen low, its sides do not flatten to a sheet
    float mb=clamp(-log2(w.y),0.,2.5)+(L.z>.5?.7:0.); // far and fine cells are read blurred, not as flecks
    float d=cloudAt(q,i,mb); float tau=CLOUD_K*L.w*d; float Tc=exp(-tau);
    Tc=mix(1.,Tc,smoothstep(.01,.05,w.y)); float fwT=fwidth(Tc); if(Tc-2.*fwT>.999) continue; // skip only where the whole 2x2 quad is clear: a branch that splits a quad leaves the texture reads after it without derivatives, and the edge dots
    float d1=cloudAt(q+sx*150.,i,mb), d2=cloudAt(q+sx*450.,i,mb);
    float d3=cloudAt(q+sx*1500.,i,mb), d4=cloudAt(q-sx*1200.+vec2(900.,0.),i,mb), cov=smoothstep(.15,1.,.5*(d3+d4+d)*min(L.w,1.)); // the deck: cloud far toward the sun and all around
    float e1=cloudDepth(q+sx*100.,i,mb), e2=cloudDepth(q+sx*300.,i,mb), e3=cloudDepth(q+sx*800.,i,mb), e4=cloudDepth(q+sx*1500.,i,mb), e5=cloudDepth(q+sx*3000.,i,mb); float od=1.3*(.3*e1+.3*e2+.3*e3+.25*e4+.15*e5); float s1=.04+.96*exp(-CLOUD_K*L.w*1.6*od)*(1.+.6*clamp(d-.5*(d1+d2),-.3,.3)*2.); // Beer on the sun's path (three taps toward it) and the thickness lost toward the sun: the sunward side is bright, the base and far side are in the body's shade
    float hg=cloudHG(cs,.72); float thin=1.-smoothstep(.02,.3,L.w); s1=mix(s1,1.,thin); // a thin layer scarcely shadows itself: its own optical depth scales the shade
    vec2 gr=vec2(cloudAt(q+vec2(90.,0.),i,mb)-d,cloudAt(q+vec2(0.,90.),i,mb)-d)/90.; vec3 nf=normalize(vec3(-gr.x*900.,.5+.5*(1.-min(d,1.)),-gr.y*900.)); float fc=mix(.45,1.,clamp(.5*(dot(nf,uSun)+1.),0.,1.)); fc=mix(1.,fc,smoothstep(.1,.6,d)*smoothstep(.02,.3,L.w)); // the face's turn to the sun, read from the density's slope: faces toward the sun stay bright, faces away fall to the shade, and the thin edge keeps its silver
    float mm=clamp(uMoon.y,-1.,1.); vec3 ma=texture(uCT,vec2((sign(mm)*sqrt(abs(mm))+1.)*.5,(float(i)+.5)/${MAX_LAYERS}.)).rgb; // the moon's light at this height, by its own height and phase (uMoon.w)
    float hh=(L.x-eh)*(2.*RPL+L.x+eh), rb=(RPL+eh)*w.y, tc=hh/(rb+sqrt(rb*rb+hh)); // where the ray meets the curved layer: the sun's reach is read there, not on the flat sheet (which puts a far cloud hundreds of km too far toward the sun)
    vec3 sa=sunAtCloud(w.xz*tc,L.x,i); sa=pow(max(sa,vec3(1e-6)),vec3(1.+.6*(1.-smoothstep(0.,.4,uSun.y)))); // the low sun's light is gold and orange: deepened, then the forward glow is eased so it does not burn to white
    float lo=1.-smoothstep(.0,.4,uSun.y); float sh=mix(s1,s1*s1,.8*lo); float lit=sh*fc*(1.2+3.*hg*(1.-.7*d)); float hi=smoothstep(.35,.7,uSun.y); lit=mix(.5,1.,hi)*lit/(1.+lit*.75*(1.-hi)); // a low sun raises the eye's exposure, so the lit term is halved and soft-capped there to keep the faces under the tone's shoulder (they read flat otherwise); a high sun leaves it whole, so the rims stay white
    vec3 C=sa*lit/PI + ma*MOONK*uMoon.w*wm*.12/PI + amb*(.55+.45*exp(-L.x/6000.))*(.85-.3*d)*1.2*(1.-.5*cov)*(1.-.6*wm); // the body takes the moon's light and the sky's, the edge no more (no term brightens thin cloud); at night the cloud is darker than the sky it hides // the sky's light at the cloud's height: thinner air aloft
    vec3 Sf,Tf,Tsf; float Gf; airLook(w,min(t,20000.),Sf,Tf,Tsf,Gf);
    X=Tc*X+(1.-Tc)*(Sf+Tf*C); }
  return X; }
`;

// ---- the GL side: the noise texture and the uniforms ----
export const CLOUD_NAMES = ['uCN', 'uCL', 'uCW', 'uCF', 'uCS', 'uCT', 'uCU'] as const;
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
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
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
  gl.uniform1i(at('uCN'), UNIT); // the samplers always point at their own units: left at 0 with no clouds, they would read a bound target (a feedback loop)
  gl.uniform1i(at('uCT'), SUN_UNIT);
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
  const F = new Float32Array(MAX_LAYERS * 4);
  const U = new Float32Array(MAX_LAYERS * 3);
  layers.forEach((l, i) => {
    L.set([l.height, l.coverage, l.shape, l.density], i * 4);
    W.set([l.wind[0], l.wind[1], l.offset?.[0] ?? 0, l.offset?.[1] ?? 0], i * 4);
    const shape = l.shape;
    F.set(
      [
        l.stretch ?? 1 + 0.15 * (1 - smooth(0, 0.3, shape)) + 1.6 * Math.exp(-(((shape - 0.58) / 0.12) ** 2)),
        l.fibre ?? 0,
      ],
      i * 4,
    );
    U.set(sunTransmittance(l.height, -sun[1]), i * 3);
  });
  gl.uniform4fv(at('uCL'), L);
  gl.uniform4fv(at('uCW'), W);
  gl.uniform4fv(at('uCF'), F);
  sunTable(
    gl,
    layers.map((l) => l.height),
  );
  gl.uniform1i(at('uCT'), SUN_UNIT);
  gl.uniform3fv(at('uCU'), U);
}
