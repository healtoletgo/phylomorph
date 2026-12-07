/**
 * The air's constants and tables: Hillaire 2020 (EGSR, "A Scalable and Production Ready Sky and Atmosphere Rendering
 * Technique"): Rayleigh, Mie (Cornette-Shanks) and an ozone layer, on a spherical Earth, in metres. The transmittance table and
 * the multiple-scattering table are built here once, on the CPU, and uploaded as small float textures (gl.ts); the same
 * transmittance, direct, is the CPU twin that gives the sun's and moon's colour at the eye (sunTransmittance). The shader's
 * constants (the AIR block in gl.ts) are these, written from AIR_GLSL below.
 */

export const PLANET = 6371000;
export const TOP = 100000;
export const RAYLEIGH_H = 8000;
export const MIE_H = 1200;
export const RAYLEIGH: readonly [number, number, number] = [5.802e-6, 13.558e-6, 33.1e-6];
export const MIE_SCATTER = 3.996e-6;
export const MIE_EXTINCT = 4.44e-6;
export const OZONE: readonly [number, number, number] = [0.65e-6, 1.881e-6, 0.085e-6];
export const MIE_G = 0.8;
/** the ground's albedo in the multiple-scattering table, and for the ground bounce of the ambient (2b) */
export const GROUND_ALBEDO = 0.3;
export const EYE_HEIGHT = 1.87;

export const TR_W = 256;
export const TR_H = 64;
export const MS_W = 96;
/** and its heights: the light there changes slowly with height */
export const MS_H = 12;

const R_TOP = PLANET + TOP;
const H_TOP = Math.sqrt(R_TOP * R_TOP - PLANET * PLANET);

/** ozone density 0..1: a tent, 0 at 10 km, 1 at 25 km, 0 at 40 km */
const ozoneAt = (h: number): number => Math.max(0, h < 25000 ? h / 15000 - 2 / 3 : -h / 15000 + 8 / 3);

/** the extinction (per metre, rgb) of the air at height h */
export function extinctionAt(h: number, dust = 1): [number, number, number] {
  const r = Math.exp(-h / RAYLEIGH_H);
  const m = Math.exp(-h / MIE_H) * dust;
  const o = ozoneAt(h);
  return [
    RAYLEIGH[0] * r + MIE_EXTINCT * m + OZONE[0] * o,
    RAYLEIGH[1] * r + MIE_EXTINCT * m + OZONE[1] * o,
    RAYLEIGH[2] * r + MIE_EXTINCT * m + OZONE[2] * o,
  ];
}

/** the distance from radius r along a direction with cosine mu to the local up, to the top of the air */
const toTop = (r: number, mu: number): number =>
  -r * mu + Math.sqrt(Math.max(r * r * mu * mu - r * r + R_TOP * R_TOP, 0));

/** the share of light (rgb) that crosses from radius r, along cosine mu to the up, to the top of the air */
function transmittance(r: number, mu: number): [number, number, number] {
  const d = toTop(r, mu);
  const N = 48;
  let a = 0;
  const od = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const b = d * ((i + 1) / N) ** 2;
    const m = 0.5 * (a + b);
    const rr = Math.sqrt(Math.max(r * r + 2 * r * mu * m + m * m, PLANET * PLANET));
    const e = extinctionAt(rr - PLANET);
    for (let k = 0; k < 3; k++) od[k] = (od[k] ?? 0) + (e[k] as number) * (b - a);
    a = b;
  }
  return [Math.exp(-(od[0] ?? 0)), Math.exp(-(od[1] ?? 0)), Math.exp(-(od[2] ?? 0))];
}

/** the sun's (or the moon's) light at a height h metres up and cosine cz to the up: its transmittance, rgb, faded to 0 as the planet comes in
 * the way. The CPU twin of the shader's: the same constants and the same integral. */
export function sunTransmittance(h: number, cz: number): [number, number, number] {
  const r = PLANET + h;
  const t = transmittance(r, cz);
  if (cz >= 0) return t;
  // the planet's shadow has a penumbra, the sun's width (.0046 rad), so the light fades with the sun's height rather than cutting off
  const x = Math.min(1, Math.max(-1, (r * Math.sqrt(Math.max(1 - cz * cz, 0)) - PLANET) / (r * 0.0046)));
  const k = (x + 1) / 2;
  const v = k * k * (3 - 2 * k);
  return [t[0] * v, t[1] * v, t[2] * v];
}

export interface AirTables {
  /** TR_W x TR_H, rgba: the transmittance table by (distance to the top of the air, height) as Hillaire parameterises it */
  tr: Float32Array;
  /** MS_W x MS_H, rgba: the multiply scattered light per unit of scattering, by (sun cosine * .5 + .5, height / TOP) */
  ms: Float32Array;
}

function lookupTr(tr: Float32Array, r: number, mu: number): [number, number, number] {
  const rho = Math.sqrt(Math.max(r * r - PLANET * PLANET, 0));
  const d = toTop(r, mu);
  const dmin = R_TOP - r;
  const dmax = rho + H_TOP;
  const u = Math.min(1, Math.max(0, (d - dmin) / (dmax - dmin))) * (TR_W - 1);
  const v = Math.min(1, Math.max(0, rho / H_TOP)) * (TR_H - 1);
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const x1 = Math.min(TR_W - 1, x0 + 1);
  const y1 = Math.min(TR_H - 1, y0 + 1);
  const fx = u - x0;
  const fy = v - y0;
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const at = (x: number, y: number) => tr[(y * TR_W + x) * 4 + k] ?? 0;
    out[k] = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
  }
  return out;
}

let kept: AirTables | undefined;
/** both tables, built once (a few tens of milliseconds) */
export function airTables(): AirTables {
  if (kept) return kept;
  const tr = new Float32Array(TR_W * TR_H * 4);
  for (let y = 0; y < TR_H; y++) {
    const rho = H_TOP * (y / (TR_H - 1));
    const r = Math.sqrt(rho * rho + PLANET * PLANET);
    for (let x = 0; x < TR_W; x++) {
      const d = R_TOP - r + (x / (TR_W - 1)) * (rho + H_TOP - (R_TOP - r));
      const mu = d <= 0 ? 1 : Math.max(-1, Math.min(1, (H_TOP * H_TOP - rho * rho - d * d) / (2 * r * d)));
      const t = transmittance(r, mu);
      tr.set([t[0], t[1], t[2], 1], (y * TR_W + x) * 4);
    }
  }
  // multiple scattering (Hillaire 5.5): at a point, the light that reaches it once scattered, from the sun, over a sphere of
  // directions, and the share F that scatters again (isotropic): the sum of all orders is L2 / (1 - F)
  const DIRS = 64;
  const STEPS = 20;
  const ms = new Float32Array(MS_W * MS_H * 4);
  for (let y = 0; y < MS_H; y++) {
    const r = PLANET + 1 + (y / (MS_H - 1)) * (TOP - 2);
    for (let x = 0; x < MS_W; x++) {
      const c = (x / (MS_W - 1)) * 2 - 1;
      const sun = [Math.sqrt(1 - c * c), c, 0] as const;
      const L = [0, 0, 0];
      const F = [0, 0, 0];
      for (let n = 0; n < DIRS; n++) {
        const cy = 1 - (2 * (n + 0.5)) / DIRS;
        const sy = Math.sqrt(1 - cy * cy);
        const ph = n * 2.399963229728653;
        const w = [sy * Math.cos(ph), cy, sy * Math.sin(ph)] as const;
        // the ray from (0, r, 0) to the planet or the top
        const b = r * w[1];
        const dTop = -b + Math.sqrt(b * b - r * r + R_TOP * R_TOP);
        const dG = b * b - r * r + PLANET * PLANET;
        const hit = b < 0 && dG >= 0;
        const len = hit ? -b - Math.sqrt(dG) : dTop;
        const dt = len / STEPS;
        const th = [1, 1, 1];
        for (let i = 0; i < STEPS; i++) {
          const m = (i + 0.5) * dt;
          const q = [w[0] * m, r + w[1] * m, w[2] * m];
          const qr = Math.hypot(q[0] ?? 0, q[1] ?? 0, q[2] ?? 0);
          const up = [(q[0] ?? 0) / qr, (q[1] ?? 0) / qr, (q[2] ?? 0) / qr];
          const cz = (up[0] ?? 0) * sun[0] + (up[1] ?? 0) * sun[1];
          const lit = cz < 0 && qr * Math.sqrt(Math.max(1 - cz * cz, 0)) < PLANET ? 0 : 1;
          const h = qr - PLANET;
          const e = extinctionAt(h);
          const ts = lit ? lookupTr(tr, qr, Math.min(1, cz)) : [0, 0, 0];
          const rr = Math.exp(-h / RAYLEIGH_H);
          const mm = Math.exp(-h / MIE_H);
          for (let k = 0; k < 3; k++) {
            const sc = (RAYLEIGH[k] ?? 0) * rr + MIE_SCATTER * mm;
            const tv = Math.exp(-(e[k] as number) * dt);
            L[k] = (L[k] ?? 0) + ((th[k] ?? 0) * sc * (ts[k] ?? 0) * dt) / (4 * Math.PI) / DIRS;
            F[k] = (F[k] ?? 0) + ((th[k] ?? 0) * sc * dt) / DIRS;
            th[k] = (th[k] ?? 0) * tv;
          }
        }
        if (hit) {
          const q = [w[0] * len, r + w[1] * len, w[2] * len];
          const qr = Math.hypot(q[0] ?? 0, q[1] ?? 0, q[2] ?? 0);
          const nz = ((q[0] ?? 0) * sun[0] + (q[1] ?? 0) * sun[1]) / qr;
          const ts = nz > 0 ? lookupTr(tr, PLANET, Math.min(1, nz)) : [0, 0, 0];
          for (let k = 0; k < 3; k++)
            L[k] = (L[k] ?? 0) + ((th[k] ?? 0) * (ts[k] ?? 0) * Math.max(nz, 0) * GROUND_ALBEDO) / Math.PI / DIRS;
        }
      }
      const o = (y * MS_W + x) * 4;
      for (let k = 0; k < 3; k++) ms[o + k] = (L[k] ?? 0) / (1 - Math.min(F[k] ?? 0, 0.95));
      ms[o + 3] = 1;
    }
  }
  kept = { tr, ms };
  return kept;
}

/** The shader side of the tables: the sun's transmittance and the multiple scattering at a height and sun cosine */
export const AIR_GLSL = `
const float PL=${PLANET.toFixed(1)}, TOPH=${TOP.toFixed(1)}, RTOP=${R_TOP.toFixed(1)}, HTOPR=${H_TOP.toFixed(1)};
const vec3 BR=vec3(${RAYLEIGH.map((v) => v.toExponential(3)).join(',')}), BO=vec3(${OZONE.map((v) => v.toExponential(3)).join(',')});
const float HR=${RAYLEIGH_H.toFixed(1)}, HM=${MIE_H.toFixed(1)}, MSC=${MIE_SCATTER.toExponential(3)}, MEX=${MIE_EXTINCT.toExponential(3)}, GM=${MIE_G.toFixed(2)};
uniform sampler2D uTr, uMs, uLand; uniform vec4 uLP; // the tables; the land's heights: extent (m), 1 if there is one
float ozone(float h){ return max(h<25000.? h/15000.-.6667 : -h/15000.+2.6667, 0.); }
// the sun's transmittance from radius r, cosine mu to the up (Hillaire's parameterisation)
vec3 trans(float r, float mu){
  float rho=sqrt(max(r*r-PL*PL,0.)); float d=max(0.,-r*mu+sqrt(max(r*r*mu*mu-r*r+RTOP*RTOP,0.))); float dmin=RTOP-r, dmax=rho+HTOPR;
  return texture(uTr, vec2((d-dmin)/(dmax-dmin), rho/HTOPR)).rgb; }
vec3 multi(float h, float cz){ return texture(uMs, vec2(clamp(cz,-1.,1.)*.5+.5, clamp(h/TOPH,0.,1.))).rgb; }
// how much of the light a point in the air keeps past the ridges: one look at the baked shadow map (ridgeShadow): per ground cell the height
// below which the light is blocked, and the width of its soft edge
uniform sampler2D uShX, uShM; // the sun's, the moon's
float ridgeVis(vec3 P, vec3 sun, bool moon){
  if(uLP.y<.5 || P.y>2400. || sun.y>.6) return 1.;
  vec2 uv=P.xz/uLP.x*.5+.5;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.;
  vec2 s=moon ? texture(uShM,uv).rg : texture(uShX,uv).rg;
  return smoothstep(-1.,1.,(P.y-s.x)/s.y); }
`;

type V3 = readonly [number, number, number];
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function lookupMs(ms: Float32Array, h: number, cz: number): [number, number, number] {
  const u = ((Math.max(-1, Math.min(1, cz)) + 1) / 2) * (MS_W - 1);
  const v = Math.min(1, Math.max(0, h / TOP)) * (MS_H - 1);
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const x1 = Math.min(MS_W - 1, x0 + 1);
  const y1 = Math.min(MS_H - 1, y0 + 1);
  const fx = u - x0;
  const fy = v - y0;
  const at = (x: number, y: number, k: number) => ms[(y * MS_W + x) * 4 + k] ?? 0;
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++)
    out[k] =
      (at(x0, y0, k) * (1 - fx) + at(x1, y0, k) * fx) * (1 - fy) + (at(x0, y1, k) * (1 - fx) + at(x1, y1, k) * fx) * fy;
  return out;
}

/** the sky's radiance (rgb, for a sun of irradiance 1) from the eye along an upward direction w: the CPU twin of the shader's march
 * (no ridges), for the ambient light's colour and share */
export function skyRadiance(w: V3, sun: V3, dust = 1): [number, number, number] {
  const tabs = airTables();
  const Ro = PLANET + EYE_HEIGHT;
  const b = Ro * w[1];
  const wxz = w[0] * w[0] + w[2] * w[2];
  const tout = -b + Math.sqrt(Math.max(R_TOP * R_TOP - Ro * Ro * wxz, 0));
  const cs = dot3(w, sun);
  const phR = 0.0597 * (1 + cs * cs);
  const phM =
    (((0.1193 * (1 - MIE_G * MIE_G)) / (2 + MIE_G * MIE_G)) * (1 + cs * cs)) /
    (1 + MIE_G * MIE_G - 2 * MIE_G * cs) ** 1.5;
  const N = 16;
  const od = [0, 0, 0];
  const out: [number, number, number] = [0, 0, 0];
  let ta = 0;
  for (let i = 0; i < N; i++) {
    const tb = tout * ((i + 1) / N) ** 3;
    const tm = 0.5 * (ta + tb);
    const len = tb - ta;
    const q: V3 = [w[0] * tm, Ro + w[1] * tm, w[2] * tm];
    const ql = Math.hypot(q[0], q[1], q[2]);
    const h = Math.max(ql - PLANET, 0);
    const cz = dot3([q[0] / ql, q[1] / ql, q[2] / ql], sun);
    const ts = sunTransmittance(h, Math.min(cz, 1));
    const ms = lookupMs(tabs.ms, h, cz);
    const dR = Math.exp(-h / RAYLEIGH_H) * len;
    const dM = Math.exp(-h / MIE_H) * len * dust;
    const o = ozoneAt(h) * len;
    for (let k = 0; k < 3; k++) {
      const rs = (RAYLEIGH[k] as number) * dR;
      const ext = rs + MIE_EXTINCT * dM + (OZONE[k] as number) * o;
      const tv = Math.exp(-((od[k] as number) + 0.5 * ext));
      out[k] =
        (out[k] as number) +
        tv * ((ts[k] as number) * (rs * phR + MIE_SCATTER * dM * phM) + (ms[k] as number) * (rs + MIE_SCATTER * dM));
      od[k] = (od[k] as number) + ext;
    }
    ta = tb;
  }
  return out;
}

export interface SkyLight {
  /** the key: the sun, or once it reaches no land the moon; its direction (world: x east, y up, z north), colour normalised to its brightest channel, and amount E (relative to the sun overhead above the air = 1) on a level surface */
  key: { direction: [number, number, number]; colour: [number, number, number]; amount: number };
  /** the ambient: the sky's irradiance and the ground's bounce; colour normalised to its brightest channel, share E_amb / (E_key + E_amb) */
  ambient: { colour: [number, number, number]; share: number; amount: number };
}
/** the moon's light against the sun's: about 1/400,000 (full moon) */
const MOON = 1 / 400000;
/** the elevation (radians) below which the sun reaches no land */
const SUN_DOWN = -(1.5 * Math.PI) / 180;

const IRR_N = 128;
let irrTable: Float64Array | undefined;
/** the sky's elevation of the sun (sine) at table entry i: dense near the horizon (sin = 0), -1..1 */
const irrSine = (i: number): number => {
  const u = (2 * i) / (IRR_N - 1) - 1;
  return Math.sign(u) * u * u;
};
/** The sky's irradiance on a level surface at the eye (rgb, units of the sun's irradiance) for a sun at a given sine of elevation: the
 * radiance over the upper hemisphere, cosine-weighted, 24 x 2 azimuths by 12 bands of the sine (dense at the horizon), built once on
 * demand, then interpolated: the sky's light is a smooth function of the sun's height alone. */
function skyIrradiance(sine: number): [number, number, number] {
  if (!irrTable) {
    const A = 24;
    const B = 12;
    const t = new Float64Array(IRR_N * 3);
    for (let n = 0; n < IRR_N; n++) {
      const se = irrSine(n);
      const ce = Math.sqrt(1 - se * se);
      const sun: V3 = [ce, se, 0];
      for (let b = 0; b < B; b++) {
        const u0 = b / B;
        const u1 = (b + 1) / B;
        const s = ((u0 + u1) / 2) ** 2;
        const dS = u1 * u1 - u0 * u0;
        const c = Math.sqrt(1 - s * s);
        for (let j = 0; j < A; j++) {
          const a = ((j + 0.5) / A) * Math.PI;
          const L = skyRadiance([c * Math.cos(a), s, c * Math.sin(a)], sun);
          for (let m = 0; m < 3; m++)
            t[n * 3 + m] = (t[n * 3 + m] as number) + (L[m] as number) * s * dS * ((2 * Math.PI) / A);
        }
      }
    }
    irrTable = t;
  }
  const x = Math.min(1, Math.max(-1, sine));
  const f = ((Math.sign(x) * Math.sqrt(Math.abs(x)) + 1) / 2) * (IRR_N - 1);
  const i0 = Math.min(IRR_N - 2, Math.floor(f));
  const w = f - i0;
  const T = irrTable;
  return [0, 1, 2].map((m) => (T[i0 * 3 + m] as number) * (1 - w) + (T[(i0 + 1) * 3 + m] as number) * w) as [
    number,
    number,
    number,
  ];
}

/** What the light and the air need of the moon (bodies.ts moonSky): its true direction, the lit fraction of its disc (0 new, 1 full),
 * the share of the sun's disc the moon leaves clear (a solar eclipse), and the colour of the sun's light that reaches the moon (white,
 * or red in a lunar eclipse; its brightest channel 1: the night's level is symbolic, so an eclipse tints the moonlight and never darkens it). */
export interface MoonSky {
  dir: V3;
  lit: number;
  sunShare: number;
  tint: V3;
}
/** How many stops darker the night is at the new moon than at the full: moonlight is symbolic, the night always readable. A taste
 * number, kept with NIGHT_STOPS. */
export const PHASE_STOPS = 1;
/** the level of the moon's light for its lit fraction against the full moon's (1): 2^-PHASE_STOPS at the new moon, between by the lit fraction, times the share of the sun that reaches it */
export const phaseLevel = (m: MoonSky): number => 1 - (1 - 2 ** -PHASE_STOPS) * (1 - m.lit);
export const moonLevel = (m: MoonSky): number => phaseLevel(m);
/** the elevation of the moon's key when the moon is below the horizon: high on its side */
const HIGH_KEY = (55 * Math.PI) / 180;
/** The moon's key direction: the moon's own when it is up; when it is down, high in the sky on its side (eased through the horizon, so the key never jumps). */
export function moonKey(dir: V3): V3 {
  const el = Math.asin(Math.max(-1, Math.min(1, dir[1])));
  const t = Math.min(1, Math.max(0, (el + (4 * Math.PI) / 180) / ((16 * Math.PI) / 180)));
  const e = HIGH_KEY + (el - HIGH_KEY) * (t * t * (3 - 2 * t));
  const h = Math.hypot(dir[0], dir[2]);
  const [ax, az] = h > 1e-6 ? [dir[0] / h, dir[2] / h] : [0.6, 0.8];
  return [Math.cos(e) * ax, Math.sin(e), Math.cos(e) * az];
}
/** the sky's scatter of the sun at a total eclipse, against the whole sun's: light from round the shadow, a twilight */
const AROUND = 2e-5;
/** the share of the sun that lights the air: the sun's disc left clear, never less than the light from round the shadow */
export const airShare = (sunShare: number): number => Math.max(sunShare, AROUND);

/** The one light from the air at the eye, for a sun direction (a unit vector, y up) and the moon's sky (default: full, opposite the sun): its key and its ambient. */
export function lightFromAir(sunDir: V3, moonSky?: MoonSky): SkyLight {
  const ms: MoonSky = moonSky ?? { dir: [-sunDir[0], -sunDir[1], -sunDir[2]], lit: 1, sunShare: 1, tint: [1, 1, 1] };
  const el = Math.asin(Math.max(-1, Math.min(1, sunDir[1])));
  const sunKey = el > SUN_DOWN;
  const moon = moonKey(ms.dir);
  const moonScale = MOON * moonLevel(ms);
  const keyDir = sunKey ? sunDir : moon;
  const scale = sunKey ? ms.sunShare : moonScale;
  const t = sunTransmittance(EYE_HEIGHT, Math.max(keyDir[1], 0)); // the colour at the horizon holds for a key just below it
  const tmax = Math.max(t[0], t[1], t[2], 1e-12);
  // the key's disc (0.53 degrees) sets gradually: a level surface takes the light of the part still above the horizon, so the
  // light fades over the disc, with no corner at the horizon
  const r = 0.00465;
  const ky = keyDir[1];
  const keyAmount = scale * tmax * (ky >= r ? ky : ky <= -r ? 0 : ((ky + r) * (ky + r)) / (4 * r));
  const tn = sunKey ? [1, 1, 1] : ms.tint;
  const keyRgb: [number, number, number] = [
    (t[0] / tmax) * (tn[0] as number),
    (t[1] / tmax) * (tn[1] as number),
    (t[2] / tmax) * (tn[2] as number),
  ];
  // sky irradiance on a level surface: the radiance over the upper hemisphere (5 bands of elevation, 8 of azimuth), for the sun's sky
  // and the moon's
  const sky = [0, 0, 0];
  for (const [src, k] of [
    [sunDir, airShare(ms.sunShare)],
    [moon, moonScale],
  ] as const) {
    const e = skyIrradiance(src[1]);
    for (let m = 0; m < 3; m++) sky[m] = (sky[m] as number) + (e[m] as number) * k;
  }
  // the ground's bounce: one albedo of the light that falls on the ground, seen by half of what a surface faces
  const down = [0, 0, 0];
  for (let m = 0; m < 3; m++) down[m] = (sky[m] as number) + keyAmount * (keyRgb[m] as number);
  const amb: [number, number, number] = [0, 0, 0];
  for (let m = 0; m < 3; m++) amb[m] = (sky[m] as number) + 0.5 * GROUND_ALBEDO * (down[m] as number);
  const amax = Math.max(amb[0], amb[1], amb[2], 1e-12);
  return {
    key: { direction: [...keyDir], colour: keyRgb, amount: keyAmount },
    ambient: {
      colour: [amb[0] / amax, amb[1] / amax, amb[2] / amax],
      share: amax / (amax + keyAmount),
      amount: amax,
    },
  };
}

/** How far under the day the dark may be seen, in stops: the eye adapts to dim light until the scene sits this far down, no further.
 * The one taste number of the exposure. */
export const NIGHT_STOPS = 3;
/** the screen's level for a white surface in full sun */
const EXPOSE = 1.6;
/** how much of the fall of the light the eye makes up at once, before the dark floor takes over (0: none, 1: all of it) */
const ADAPT = 0.4;
let noonLight: number | undefined;
/** The eye's exposure for a sun direction, from the model's own light: the light on a level surface at the eye, E (units of the
 * sun's irradiance). The gain is the day's while E is within NIGHT_STOPS of noon's, then rises as E falls, so the dark scene sits
 * NIGHT_STOPS under the day and never lower; night: 0 by day, 1 at the full adaptation (for the eye's colours). */
export function exposureFromAir(
  sunDir: V3,
  l: SkyLight = lightFromAir(sunDir),
  phase = 1,
): { light: number; exposure: number; night: number; key: V3 } {
  noonLight ??= (() => {
    const n = lightFromAir([0, 1, 0]);
    return n.key.amount + n.ambient.amount;
  })();
  const E = Math.max(l.key.amount + l.ambient.amount, 1e-12);
  const floor = noonLight * 2 ** -NIGHT_STOPS * phase; // the dark scene's level on the screen follows the moon's phase: up to PHASE_STOPS lower at the new moon
  // against the day's, 1 or more: a softplus of the stops (half a stop wide) in place of a hard max, so adaptation has no corner
  const W = 0.5 * Math.LN2;
  // the eye also eases toward the dimmer light before it has to (late afternoon is still seen as gold, not as a dim day): ADAPT of the stops
  const stops = Math.max(Math.log(floor / E), ADAPT * Math.log(noonLight / E));
  const gain = Math.exp(W * Math.log1p(Math.exp(stops / W)));
  return {
    light: E,
    exposure: (EXPOSE * Math.PI * gain) / noonLight,
    night: Math.min(1, Math.max(0, Math.log2(gain) / 12)),
    key: l.key.direction,
  };
}

/**
 * The ridges' air-shadow, baked for one light direction: the same march the shader used to do at every air step (12 taps from 60 m to
 * 24 km toward the light over the land's heights, the planet's curve taken off, a soft edge widening with distance), done once per
 * ground cell. A point at height y over the cell keeps smoothstep(-1,1,(y - Y)/W) of the light, where the tap that blocks most gives
 * Y (the height the light must clear) and W (its soft edge). Two floats a cell, row-major like the heights.
 */
export function ridgeShadow(
  land: { size: number; extent: number; data: Float32Array },
  dir: V3,
  n: number,
): Float32Array {
  const { size, extent, data } = land;
  const out = new Float32Array(n * n * 2);
  const at = (i: number, j: number) =>
    data[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))] ?? 0;
  const height = (u: number, v: number): number => {
    const x = u * size - 0.5;
    const y = v * size - 0.5;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    return (
      (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
    );
  };
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const px = ((c + 0.5) / n - 0.5) * 2 * extent * 0.5;
      const pz = ((r + 0.5) / n - 0.5) * 2 * extent * 0.5;
      let bestY = -1e4;
      let bestW = 1;
      let bestTop = -Infinity;
      for (let k = 0; k < 12; k++) {
        const s = 60 * 400 ** (k / 11);
        const qx = px + dir[0] * s;
        const qz = pz + dir[2] * s;
        const u = (qx / extent) * 0.5 + 0.5;
        const v = (qz / extent) * 0.5 + 0.5;
        if (u < 0 || v < 0 || u > 1 || v > 1) break;
        const Y = height(u, v) - (qx * qx + qz * qz) / (2 * PLANET) - dir[1] * s;
        const W = s * 0.0046 + 6;
        if (Y + W > bestTop) {
          bestTop = Y + W;
          bestY = Y;
          bestW = W;
        }
      }
      const o = (r * n + c) * 2;
      out[o] = bestY;
      out[o + 1] = bestW;
    }
  return out;
}
