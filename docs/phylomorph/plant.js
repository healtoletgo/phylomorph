"use strict";
(() => {
  // src/engine/math.ts
  var LN1000 = Math.log(1e3);
  var clamp01 = (x) => Math.min(1, Math.max(0, x));
  var smooth = (e0, e1, x) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  function hashString(str) {
    let h1 = 3735928559 ^ str.length;
    let h2 = 1103547991 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
    h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
    return h1 >>> 0 ^ (h2 & 2097151) * 4294967296 >>> 0;
  }
  function rng(seed, stream2) {
    let a = hashString(stream2 === void 0 ? String(seed) : `${seed}/${stream2}`) >>> 0;
    const next = () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    return Object.assign(next, {
      signed: () => next() * 2 - 1,
      normal: () => (next() + next() + next() + next() - 2) * Math.sqrt(3)
    });
  }

  // src/ink/time.ts
  var smooth2 = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var ease = (t) => 1 - (1 - clamp01(t)) ** 3;
  var mix = (a, b, t) => a + (b - a) * t;
  var TAU = Math.PI * 2;

  // src/ink/space.ts
  var CUES = { fade: 0.35, softFar: 0.05, softNear: 0.18, near: 2 };
  function cue(z, focal = 0) {
    const behind = Math.max(0, focal - z);
    const front2 = Math.max(0, z - focal - CUES.near);
    return { fade: 1 - Math.exp(-behind * CUES.fade), soft: behind * CUES.softFar + front2 * CUES.softNear };
  }
  var NO_ZOOM = { target: [0, 0], depth: 0, centre: [0, 0], Z: 1, k: 0 };
  var PARALLAX = 0.3;
  var LIFT = 0.2;
  var liftScale = (delta) => 1 + LIFT * delta;
  var scaleAt = (zm, z) => zm.Z ** (zm.k * Math.exp((z - zm.depth) * PARALLAX));
  function project(zm, p, z) {
    if (zm.k <= 0 || zm.Z === 1) return p;
    const s = scaleAt(zm, z);
    const k = clamp01(zm.k);
    const cx = mix(zm.target[0], zm.centre[0], k);
    const cy = mix(zm.target[1], zm.centre[1], k);
    return [cx + (p[0] - zm.target[0]) * s, cy + (p[1] - zm.target[1]) * s];
  }
  var COMPRESSION_SCALE = 10;
  var HORIZON = 2e4;
  var COMPRESSION_RADIUS = COMPRESSION_SCALE * Math.log1p(HORIZON / COMPRESSION_SCALE);
  var DEFAULT_EYE = { at: [0, 1.87, 0], up: [0, 1, 0] };
  var eyeHeight = (eye) => eye.at[0] * eye.up[0] + eye.at[1] * eye.up[1] + eye.at[2] * eye.up[2];

  // src/ink/air.ts
  var PLANET = 6371e3;
  var TOP = 1e5;
  var RAYLEIGH_H = 8e3;
  var MIE_H = 1200;
  var RAYLEIGH = [5802e-9, 13558e-9, 331e-7];
  var MIE_SCATTER = 3996e-9;
  var MIE_EXTINCT = 444e-8;
  var OZONE = [65e-8, 1881e-9, 85e-9];
  var MIE_G = 0.8;
  var GROUND_ALBEDO = 0.3;
  var TR_W = 256;
  var TR_H = 64;
  var MS_W = 96;
  var MS_H = 12;
  var R_TOP = PLANET + TOP;
  var H_TOP = Math.sqrt(R_TOP * R_TOP - PLANET * PLANET);
  var ozoneAt = (h) => Math.max(0, h < 25e3 ? h / 15e3 - 2 / 3 : -h / 15e3 + 8 / 3);
  function extinctionAt(h, dust = 1) {
    const r = Math.exp(-h / RAYLEIGH_H);
    const m = Math.exp(-h / MIE_H) * dust;
    const o = ozoneAt(h);
    return [
      RAYLEIGH[0] * r + MIE_EXTINCT * m + OZONE[0] * o,
      RAYLEIGH[1] * r + MIE_EXTINCT * m + OZONE[1] * o,
      RAYLEIGH[2] * r + MIE_EXTINCT * m + OZONE[2] * o
    ];
  }
  var toTop = (r, mu) => -r * mu + Math.sqrt(Math.max(r * r * mu * mu - r * r + R_TOP * R_TOP, 0));
  function transmittance(r, mu) {
    const d = toTop(r, mu);
    const N2 = 48;
    let a = 0;
    const od = [0, 0, 0];
    for (let i = 0; i < N2; i++) {
      const b = d * ((i + 1) / N2) ** 2;
      const m = 0.5 * (a + b);
      const rr = Math.sqrt(Math.max(r * r + 2 * r * mu * m + m * m, PLANET * PLANET));
      const e = extinctionAt(rr - PLANET);
      for (let k = 0; k < 3; k++) od[k] = (od[k] ?? 0) + e[k] * (b - a);
      a = b;
    }
    return [Math.exp(-(od[0] ?? 0)), Math.exp(-(od[1] ?? 0)), Math.exp(-(od[2] ?? 0))];
  }
  function sunTransmittance(h, cz) {
    const r = PLANET + h;
    const t = transmittance(r, cz);
    const e = Math.asin(Math.min(1, Math.max(-1, cz))) + Math.acos(Math.min(1, PLANET / r));
    const k = Math.min(1, Math.max(0, (e + 46e-4) / 92e-4));
    const v = k * k * (3 - 2 * k);
    return [t[0] * v, t[1] * v, t[2] * v];
  }
  function lookupTr(tr, r, mu) {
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
    const out = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const at3 = (x, y) => tr[(y * TR_W + x) * 4 + k] ?? 0;
      out[k] = (at3(x0, y0) * (1 - fx) + at3(x1, y0) * fx) * (1 - fy) + (at3(x0, y1) * (1 - fx) + at3(x1, y1) * fx) * fy;
    }
    return out;
  }
  var kept;
  function airTables() {
    if (kept) return kept;
    const tr = new Float32Array(TR_W * TR_H * 4);
    for (let y = 0; y < TR_H; y++) {
      const rho = H_TOP * (y / (TR_H - 1));
      const r = Math.sqrt(rho * rho + PLANET * PLANET);
      for (let x = 0; x < TR_W; x++) {
        const d = R_TOP - r + x / (TR_W - 1) * (rho + H_TOP - (R_TOP - r));
        const mu = d <= 0 ? 1 : Math.max(-1, Math.min(1, (H_TOP * H_TOP - rho * rho - d * d) / (2 * r * d)));
        const t = transmittance(r, mu);
        tr.set([t[0], t[1], t[2], 1], (y * TR_W + x) * 4);
      }
    }
    const DIRS = 64;
    const STEPS = 20;
    const ms = new Float32Array(MS_W * MS_H * 4);
    for (let y = 0; y < MS_H; y++) {
      const r = PLANET + 1 + y / (MS_H - 1) * (TOP - 2);
      for (let x = 0; x < MS_W; x++) {
        const c = x / (MS_W - 1) * 2 - 1;
        const sun2 = [Math.sqrt(1 - c * c), c, 0];
        const L = [0, 0, 0];
        const F = [0, 0, 0];
        for (let n = 0; n < DIRS; n++) {
          const cy = 1 - 2 * (n + 0.5) / DIRS;
          const sy = Math.sqrt(1 - cy * cy);
          const ph = n * 2.399963229728653;
          const w = [sy * Math.cos(ph), cy, sy * Math.sin(ph)];
          const b = r * w[1];
          const dTop = -b + Math.sqrt(b * b - r * r + R_TOP * R_TOP);
          const dG = b * b - r * r + PLANET * PLANET;
          const hit = b < 0 && dG >= 0;
          const len = hit ? -b - Math.sqrt(dG) : dTop;
          const dt = len / STEPS;
          const th = [1, 1, 1];
          for (let i = 0; i < STEPS; i++) {
            const m = (i + 0.5) * dt;
            const q2 = [w[0] * m, r + w[1] * m, w[2] * m];
            const qr = Math.hypot(q2[0] ?? 0, q2[1] ?? 0, q2[2] ?? 0);
            const up = [(q2[0] ?? 0) / qr, (q2[1] ?? 0) / qr, (q2[2] ?? 0) / qr];
            const cz = (up[0] ?? 0) * sun2[0] + (up[1] ?? 0) * sun2[1];
            const lit = cz < 0 && qr * Math.sqrt(Math.max(1 - cz * cz, 0)) < PLANET ? 0 : 1;
            const h = qr - PLANET;
            const e = extinctionAt(h);
            const ts = lit ? lookupTr(tr, qr, Math.min(1, cz)) : [0, 0, 0];
            const rr = Math.exp(-h / RAYLEIGH_H);
            const mm = Math.exp(-h / MIE_H);
            for (let k = 0; k < 3; k++) {
              const sc = (RAYLEIGH[k] ?? 0) * rr + MIE_SCATTER * mm;
              const tv = Math.exp(-e[k] * dt);
              L[k] = (L[k] ?? 0) + (th[k] ?? 0) * sc * (ts[k] ?? 0) * dt / (4 * Math.PI) / DIRS;
              F[k] = (F[k] ?? 0) + (th[k] ?? 0) * sc * dt / DIRS;
              th[k] = (th[k] ?? 0) * tv;
            }
          }
          if (hit) {
            const q2 = [w[0] * len, r + w[1] * len, w[2] * len];
            const qr = Math.hypot(q2[0] ?? 0, q2[1] ?? 0, q2[2] ?? 0);
            const nz = ((q2[0] ?? 0) * sun2[0] + (q2[1] ?? 0) * sun2[1]) / qr;
            const ts = nz > 0 ? lookupTr(tr, PLANET, Math.min(1, nz)) : [0, 0, 0];
            for (let k = 0; k < 3; k++)
              L[k] = (L[k] ?? 0) + (th[k] ?? 0) * (ts[k] ?? 0) * Math.max(nz, 0) * GROUND_ALBEDO / Math.PI / DIRS;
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
  var RIDGE_GLSL = `
uniform vec4 uLP; // the land's heights: extent (m), 1 if there is one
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
  var AIR_GLSL = `
const float PL=${PLANET.toFixed(1)}, TOPH=${TOP.toFixed(1)}, RTOP=${R_TOP.toFixed(1)}, HTOPR=${H_TOP.toFixed(1)};
const vec3 BR=vec3(${RAYLEIGH.map((v) => v.toExponential(3)).join(",")}), BO=vec3(${OZONE.map((v) => v.toExponential(3)).join(",")});
const float HR=${RAYLEIGH_H.toFixed(1)}, HM=${MIE_H.toFixed(1)}, MSC=${MIE_SCATTER.toExponential(3)}, MEX=${MIE_EXTINCT.toExponential(3)}, GM=${MIE_G.toFixed(2)};
uniform sampler2D uTr, uMs, uLand; // the tables; the land's heights
${RIDGE_GLSL}
float ozone(float h){ return max(h<25000.? h/15000.-.6667 : -h/15000.+2.6667, 0.); }
// the sun's transmittance from radius r, cosine mu to the up (Hillaire's parameterisation)
vec3 trans(float r, float mu){
  float rho=sqrt(max(r*r-PL*PL,0.)); float d=max(0.,-r*mu+sqrt(max(r*r*mu*mu-r*r+RTOP*RTOP,0.))); float dmin=RTOP-r, dmax=rho+HTOPR;
  return texture(uTr, vec2((d-dmin)/(dmax-dmin), rho/HTOPR)).rgb; }
vec3 multi(float h, float cz){ return texture(uMs, vec2(clamp(cz,-1.,1.)*.5+.5, clamp(h/TOPH,0.,1.))).rgb; }
`;
  var dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function lookupMs(ms, h, cz) {
    const u = (Math.max(-1, Math.min(1, cz)) + 1) / 2 * (MS_W - 1);
    const v = Math.min(1, Math.max(0, h / TOP)) * (MS_H - 1);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(MS_W - 1, x0 + 1);
    const y1 = Math.min(MS_H - 1, y0 + 1);
    const fx = u - x0;
    const fy = v - y0;
    const at3 = (x, y, k) => ms[(y * MS_W + x) * 4 + k] ?? 0;
    const out = [0, 0, 0];
    for (let k = 0; k < 3; k++)
      out[k] = (at3(x0, y0, k) * (1 - fx) + at3(x1, y0, k) * fx) * (1 - fy) + (at3(x0, y1, k) * (1 - fx) + at3(x1, y1, k) * fx) * fy;
    return out;
  }
  function skyRadiance(w, sun2, dust = 1, eye = DEFAULT_EYE) {
    const tabs = airTables();
    const Ro = PLANET + eyeHeight(eye);
    const b = Ro * w[1];
    const wxz = w[0] * w[0] + w[2] * w[2];
    const tout = -b + Math.sqrt(Math.max(R_TOP * R_TOP - Ro * Ro * wxz, 0));
    const cs = dot3(w, sun2);
    const phR = 0.0597 * (1 + cs * cs);
    const phM = 0.1193 * (1 - MIE_G * MIE_G) / (2 + MIE_G * MIE_G) * (1 + cs * cs) / (1 + MIE_G * MIE_G - 2 * MIE_G * cs) ** 1.5;
    const N2 = 16;
    const od = [0, 0, 0];
    const out = [0, 0, 0];
    let ta = 0;
    for (let i = 0; i < N2; i++) {
      const tb = tout * ((i + 1) / N2) ** 3;
      const tm = 0.5 * (ta + tb);
      const len = tb - ta;
      const q2 = [w[0] * tm, Ro + w[1] * tm, w[2] * tm];
      const ql = Math.hypot(q2[0], q2[1], q2[2]);
      const h = Math.max(ql - PLANET, 0);
      const cz = dot3([q2[0] / ql, q2[1] / ql, q2[2] / ql], sun2);
      const ts = sunTransmittance(h, Math.min(cz, 1));
      const ms = lookupMs(tabs.ms, h, cz);
      const dR = Math.exp(-h / RAYLEIGH_H) * len;
      const dM = Math.exp(-h / MIE_H) * len * dust;
      const o = ozoneAt(h) * len;
      for (let k = 0; k < 3; k++) {
        const rs = RAYLEIGH[k] * dR;
        const ext = rs + MIE_EXTINCT * dM + OZONE[k] * o;
        const tv = Math.exp(-(od[k] + 0.5 * ext));
        out[k] = out[k] + tv * (ts[k] * (rs * phR + MIE_SCATTER * dM * phM) + ms[k] * (rs + MIE_SCATTER * dM));
        od[k] = od[k] + ext;
      }
      ta = tb;
    }
    return out;
  }
  var MOON = 1 / 4e5;
  var SUN_DOWN = -(1.5 * Math.PI) / 180;
  var IRR_N = 128;
  var irrTables = /* @__PURE__ */ new Map();
  var irrSine = (i) => {
    const u = 2 * i / (IRR_N - 1) - 1;
    return Math.sign(u) * u * u;
  };
  function skyIrradiance(sine, eye) {
    const height = eyeHeight(eye);
    let irrTable = irrTables.get(height);
    if (!irrTable) {
      const A = 24;
      const B = 12;
      const t = new Float64Array(IRR_N * 3);
      for (let n = 0; n < IRR_N; n++) {
        const se = irrSine(n);
        const ce = Math.sqrt(1 - se * se);
        const sun2 = [ce, se, 0];
        for (let b = 0; b < B; b++) {
          const u0 = b / B;
          const u1 = (b + 1) / B;
          const s = ((u0 + u1) / 2) ** 2;
          const dS = u1 * u1 - u0 * u0;
          const c = Math.sqrt(1 - s * s);
          for (let j = 0; j < A; j++) {
            const a = (j + 0.5) / A * Math.PI;
            const L = skyRadiance([c * Math.cos(a), s, c * Math.sin(a)], sun2, 1, eye);
            for (let m = 0; m < 3; m++)
              t[n * 3 + m] = t[n * 3 + m] + L[m] * s * dS * (2 * Math.PI / A);
          }
        }
      }
      irrTable = t;
      irrTables.set(height, t);
    }
    const x = Math.min(1, Math.max(-1, sine));
    const f = (Math.sign(x) * Math.sqrt(Math.abs(x)) + 1) / 2 * (IRR_N - 1);
    const i0 = Math.min(IRR_N - 2, Math.floor(f));
    const w = f - i0;
    const T = irrTable;
    return [0, 1, 2].map((m) => T[i0 * 3 + m] * (1 - w) + T[(i0 + 1) * 3 + m] * w);
  }
  var PHASE_STOPS = 1;
  var phaseLevel = (m) => 1 - (1 - 2 ** -PHASE_STOPS) * (1 - m.lit);
  var moonLevel = (m) => phaseLevel(m);
  var HIGH_KEY = 55 * Math.PI / 180;
  function moonKey(dir) {
    const el2 = Math.asin(Math.max(-1, Math.min(1, dir[1])));
    const t = Math.min(1, Math.max(0, (el2 + 4 * Math.PI / 180) / (16 * Math.PI / 180)));
    const e = HIGH_KEY + (el2 - HIGH_KEY) * (t * t * (3 - 2 * t));
    const h = Math.hypot(dir[0], dir[2]);
    const [ax, az] = h > 1e-6 ? [dir[0] / h, dir[2] / h] : [0.6, 0.8];
    return [Math.cos(e) * ax, Math.sin(e), Math.cos(e) * az];
  }
  var AROUND = 2e-5;
  var airShare = (sunShare) => Math.max(sunShare, AROUND);
  function lightFromAir(sunDir, moonSky2, eye = DEFAULT_EYE) {
    const ms = moonSky2 ?? { dir: [-sunDir[0], -sunDir[1], -sunDir[2]], lit: 1, sunShare: 1, tint: [1, 1, 1] };
    const el2 = Math.asin(Math.max(-1, Math.min(1, sunDir[1])));
    const sunKey = el2 > SUN_DOWN;
    const moon = moonKey(ms.dir);
    const moonScale = MOON * moonLevel(ms);
    const keyDir = sunKey ? sunDir : moon;
    const scale = sunKey ? ms.sunShare : moonScale;
    const t = sunTransmittance(eyeHeight(eye), Math.max(keyDir[1], 0));
    const tmax = Math.max(t[0], t[1], t[2], 1e-12);
    const r = 465e-5;
    const ky = keyDir[1];
    const keyAmount = scale * tmax * (ky >= r ? ky : ky <= -r ? 0 : (ky + r) * (ky + r) / (4 * r));
    const tn = sunKey ? [1, 1, 1] : ms.tint;
    const keyRgb = [
      t[0] / tmax * tn[0],
      t[1] / tmax * tn[1],
      t[2] / tmax * tn[2]
    ];
    const sky2 = [0, 0, 0];
    for (const [src, k] of [
      [sunDir, airShare(ms.sunShare)],
      [moon, moonScale]
    ]) {
      const e = skyIrradiance(src[1], eye);
      for (let m = 0; m < 3; m++) sky2[m] = sky2[m] + e[m] * k;
    }
    const down = [0, 0, 0];
    for (let m = 0; m < 3; m++) down[m] = sky2[m] + keyAmount * keyRgb[m];
    const amb = [0, 0, 0];
    for (let m = 0; m < 3; m++) amb[m] = sky2[m] + 0.5 * GROUND_ALBEDO * down[m];
    const amax = Math.max(amb[0], amb[1], amb[2], 1e-12);
    return {
      key: { direction: [...keyDir], colour: keyRgb, amount: keyAmount },
      ambient: {
        colour: [amb[0] / amax, amb[1] / amax, amb[2] / amax],
        share: amax / (amax + keyAmount),
        amount: amax
      }
    };
  }
  var NIGHT_STOPS = 4;
  var EXPOSE = 1.6;
  var ADAPT = 0.7;
  var noonLights = /* @__PURE__ */ new Map();
  function exposureFromAir(sunDir, l = lightFromAir(sunDir), phase2 = 1, eye = DEFAULT_EYE) {
    const height = eyeHeight(eye);
    let noonLight = noonLights.get(height);
    if (noonLight === void 0) {
      const n = lightFromAir([0, 1, 0], void 0, eye);
      noonLight = n.key.amount + n.ambient.amount;
      noonLights.set(height, noonLight);
    }
    const E = Math.max(l.key.amount + l.ambient.amount, 1e-12);
    const floor = noonLight * 2 ** -NIGHT_STOPS * phase2;
    const W = 0.5 * Math.LN2;
    const stops = Math.max(Math.log(floor / E), ADAPT * Math.log(noonLight / E));
    const gain = Math.exp(W * Math.log1p(Math.exp(stops / W)));
    return {
      light: E,
      exposure: EXPOSE * Math.PI * gain / noonLight,
      night: Math.min(1, Math.max(0, Math.log2(gain) / 12)),
      key: l.key.direction
    };
  }
  var RIDGE_SHADOW_FS = `#version 300 es
precision highp float;
uniform sampler2D uLand; uniform vec3 uDir; uniform float uExt, uN;
out vec2 o;
void main(){
  vec2 p=((gl_FragCoord.xy)/uN-.5)*uExt;
  float bestY=-1e4, bestW=1., bestTop=-1e30;
  for(int k=0;k<12;k++){
    float s=60.*pow(400., float(k)/11.);
    vec2 q=p+uDir.xz*s; vec2 uv=q/uExt+.5;
    if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break;
    float Y=texture(uLand,uv).r*1000.-dot(q,q)/(2.*${PLANET.toFixed(1)})-uDir.y*s;
    float W=s*.0046+6.;
    if(Y+W>bestTop){ bestTop=Y+W; bestY=Y; bestW=W; }
  }
  o=vec2(bestY,bestW); }`;

  // src/ink/moonmap.ts
  var MOON_MAP = "data:image/jpeg;base64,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";

  // src/ink/bodies.ts
  var SUN_RADIUS = 465e-5;
  var MOON_RADIUS = 48e-4;
  var EARTH_RADIUS_FROM_MOON = 0.01657;
  var DRAW_RADIUS = 0.02618;
  var DRAW_K = DRAW_RADIUS / SUN_RADIUS;
  var RING_SHARE = 0.12;
  var EARTHSHINE = 8e-3;
  var RAD = Math.PI / 180;
  var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var unit = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  var between = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  var sunBody = (direction) => ({ direction, radius: SUN_RADIUS, radiance: 1, albedo: 0 });
  function lens(r, R, d) {
    if (d >= r + R) return 0;
    if (d <= Math.abs(r - R)) return Math.PI * Math.min(r, R) ** 2;
    const a = r * r * Math.acos((d * d + r * r - R * R) / (2 * d * r));
    const b = R * R * Math.acos((d * d + R * R - r * r) / (2 * d * R));
    return a + b - 0.5 * Math.sqrt((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R));
  }
  var uncovered = (r, R, d) => 1 - lens(r, R, d) / (Math.PI * r * r);
  function ringLight() {
    const t = sunTransmittance(0, 0);
    const m = Math.max(t[0], t[1], t[2], 1e-12);
    return [0, 1, 2].map((i) => RING_SHARE * (t[i] / m) ** 2);
  }
  function visible(body, front2, separation, through = [0, 0, 0]) {
    const clear = uncovered(body.radius, front2.radius, separation);
    return [0, 1, 2].map((i) => clear + (1 - clear) * through[i]);
  }
  var sunShareFrom = (sun2, moon) => visible(sunBody(sun2), { direction: moon, radius: MOON_RADIUS, radiance: 0, albedo: 0.12 }, between(sun2, moon))[0];
  function sunShareAtMoon(sun2, moon) {
    const anti = [-sun2[0], -sun2[1], -sun2[2]];
    const earth = { direction: anti, radius: EARTH_RADIUS_FROM_MOON, radiance: 0, albedo: 0.3 };
    return visible(sunBody(sun2), earth, between(anti, moon), ringLight());
  }
  var litFraction = (sun2, moon) => (1 - dot(sun2, moon)) / 2;
  function moonSky(sun2, moon) {
    const at3 = sunShareAtMoon(sun2, moon);
    const m = Math.max(at3[0], at3[1], at3[2], 1e-12);
    return {
      dir: moon,
      lit: litFraction(sun2, moon),
      sunShare: sunShareFrom(sun2, moon),
      tint: [at3[0] / m, at3[1] / m, at3[2] / m]
    };
  }
  var NEAR = 1 * RAD;
  var FAR = 10 * RAD;
  function drawnMoon(sun2, moon) {
    const s = between(sun2, moon);
    if (s < 1e-6) return moon;
    const t = Math.min(1, Math.max(0, (s - NEAR) / (FAR - NEAR)));
    const drawn = s < NEAR ? DRAW_K * s : s + (DRAW_K - 1) * NEAR * (1 - t * t * (3 - 2 * t));
    const side = unit([0, 1, 2].map((i) => moon[i] - sun2[i] * dot(sun2, moon)));
    const c = Math.cos(drawn);
    const sn = Math.sin(drawn);
    return [0, 1, 2].map((i) => sun2[i] * c + side[i] * sn);
  }
  var mapImage;
  var moonMapReady = () => mapImage;
  function loadMoonMap() {
    return new Promise((done) => {
      if (mapImage) return done(mapImage);
      const img = new Image();
      img.onload = () => {
        mapImage = img;
        done(img);
      };
      img.src = MOON_MAP;
    });
  }

  // src/ink/number.ts
  function hash01(n) {
    let h = Math.imul(n ^ n >>> 16, 73244475);
    h = Math.imul(h ^ h >>> 16, 73244475);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  function noise(number, channel, t, period) {
    const ch = typeof channel === "string" ? hashString(channel) : channel;
    const x = t / period;
    const i = Math.floor(x);
    const f = x - i;
    const k = number * 31 + ch * 977 | 0;
    const a = hash01(k + i * 7919);
    const b = hash01(k + (i + 1) * 7919);
    return a + (b - a) * f * f * (3 - 2 * f);
  }

  // src/ink/clouds.ts
  var MAX_LAYERS = 4;
  var kind = (cover, shape, density) => ({ cover, shape, density });
  var CIRRUS = kind([0.4, 0.6], [0.52, 0.62], [8e-3, 0.016]);
  var SKIES = [
    [kind([0.35, 0.5], [0.12, 0.2], [1, 1.3]), null],
    [null, null],
    [null, CIRRUS],
    [kind([0.36, 0.48], [0.15, 0.25], [1, 1.3]), kind([0.3, 0.5], [0.52, 0.62], [7e-3, 0.014])],
    [kind([0.5, 0.62], [0.35, 0.42], [0.9, 1.2]), kind([0.5, 0.65], [0.85, 0.95], [0.012, 0.022])],
    [null, kind([0.6, 0.75], [0.85, 0.95], [0.015, 0.028])],
    [kind([0.65, 0.8], [0.04, 0.12], [1.2, 1.5]), kind([0.3, 0.4], [0.52, 0.62], [7e-3, 0.012])],
    [kind([0.85, 0.95], [0.36, 0.44], [1, 1.3]), null],
    [kind([1, 1], [0, 0.04], [1.4, 1.6]), null],
    [kind([0.5, 0.6], [0.2, 0.3], [0.9, 1.2]), kind([0.4, 0.5], [0.85, 0.95], [8e-3, 0.012])]
  ];
  var N = 256;
  function noiseBytes() {
    const out = new Uint8Array(N * N * 4);
    const lattice = (cells, ch) => {
      const r = rng(1234 + ch * 77, `cloud/${cells}`);
      return Float32Array.from({ length: cells * cells }, () => r());
    };
    const value = (g, cells, x, y) => {
      const u = x / N * cells;
      const v = y / N * cells;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fx = u - i;
      const fy = v - j;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const at3 = (a, b) => g[(b % cells + cells) % cells * cells + (a % cells + cells) % cells];
      const top = at3(i, j) + (at3(i + 1, j) - at3(i, j)) * sx;
      const bot = at3(i, j + 1) + (at3(i + 1, j + 1) - at3(i, j + 1)) * sx;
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
  var CLOUD_FIELD = `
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
  var cloudSky = (moonk, glow2) => `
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
  vec3 amb=mix(S0,Sd,.7*smoothstep(.1,.4,uSun.y))+${glow2};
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
  var CLOUD_NAMES = ["uCN", "uCL", "uCW", "uCF", "uCS", "uCT", "uCU"];
  var UNIT = 11;
  var SUN_UNIT = 12;
  var SUN_N = 256;
  var sunTextures = /* @__PURE__ */ new WeakMap();
  function sunTable(gl, heights) {
    const key = heights.join(",");
    let s = sunTextures.get(gl);
    if (!s) {
      s = { tex: gl.createTexture(), key: "" };
      sunTextures.set(gl, s);
    }
    gl.activeTexture(gl.TEXTURE0 + SUN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, s.tex);
    if (s.key !== key) {
      const d = new Float32Array(SUN_N * MAX_LAYERS * 4);
      heights.forEach((h, i) => {
        for (let k = 0; k < SUN_N; k++) {
          const u = k / (SUN_N - 1) * 2 - 1;
          const t = sunTransmittance(h, Math.sign(u) * u * u);
          d.set([t[0], t[1], t[2], 1], (i * SUN_N + k) * 4);
        }
      });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SUN_N, MAX_LAYERS, 0, gl.RGBA, gl.FLOAT, d);
      for (const [n, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
      ])
        gl.texParameteri(gl.TEXTURE_2D, n, v);
      s.key = key;
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  var smooth3 = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  var textures = /* @__PURE__ */ new WeakMap();
  function setClouds(gl, at3, sky2, sun2) {
    const layers = (sky2?.layers ?? []).slice(0, MAX_LAYERS).sort((a, b) => a.height - b.height);
    gl.uniform4f(at3("uCS"), layers.length, sky2?.time ?? 0, 0, 0);
    gl.uniform1i(at3("uCN"), UNIT);
    gl.uniform1i(at3("uCT"), SUN_UNIT);
    if (!sky2 || layers.length === 0) return;
    let tex = textures.get(gl);
    if (!tex) {
      tex = gl.createTexture();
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
    gl.uniform1i(at3("uCN"), UNIT);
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
          l.stretch ?? 1 + 0.15 * (1 - smooth3(0, 0.3, shape)) + 1.6 * Math.exp(-(((shape - 0.58) / 0.12) ** 2)),
          l.fibre ?? 0
        ],
        i * 4
      );
      U.set(sunTransmittance(l.height, -sun2[1]), i * 3);
    });
    gl.uniform4fv(at3("uCL"), L);
    gl.uniform4fv(at3("uCW"), W);
    gl.uniform4fv(at3("uCF"), F);
    sunTable(
      gl,
      layers.map((l) => l.height)
    );
    gl.uniform1i(at3("uCT"), SUN_UNIT);
    gl.uniform3fv(at3("uCU"), U);
  }

  // src/ink/diag.ts
  var formats = {};
  var shaderLogs = [];
  var errors = [];
  var frames = [];
  var firstDraw;
  function frameTimed(ms, end) {
    firstDraw ??= end;
    frames.push(ms);
    if (frames.length > 30) frames.shift();
  }
  if (typeof window !== "undefined") {
    window.addEventListener("error", (e) => {
      errors.push(`${e.message} (${e.filename ?? ""}:${e.lineno ?? 0})`);
    });
    window.addEventListener("unhandledrejection", (e) => {
      errors.push(`unhandledrejection: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
    });
  }

  // src/ink/field.ts
  var LO = 0.8;
  var HI = 1.25;
  var CUT = 8;
  var SOFT2 = 0.25;
  var PEAK = 1024;
  function shareAt(d, x, y) {
    if (d.mass <= 0) return 0;
    const dx = x - d.x;
    const dy = y - d.y;
    const v = Math.min(PEAK, d.mass / (dx * dx + dy * dy + SOFT2)) - 1 / (CUT * CUT);
    return Math.max(0, v);
  }
  var kept2 = /* @__PURE__ */ new WeakMap();
  function keptStrips(key, ds, hard = false) {
    let sig2 = 0;
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i];
      sig2 += (i + 1) * (d.x * 1.31 + d.y * 1.73 + (d.z ?? 0) * 1.19 + d.mass * 2.11 + d.weight + d.warmth * 3.7 + d.grey * 5.3 + (d.of ?? 0) * 7.1);
    }
    const k = kept2.get(key);
    if (k && k.n === ds.length && k.sig === sig2 && k.hard === hard) return k.st;
    const st = strips(ds, hard);
    kept2.set(key, { n: ds.length, sig: sig2, hard, st });
    return st;
  }
  function fieldAt(ds, x, y) {
    let F = 0;
    let weight = 0;
    let warmth = 0;
    let grey2 = 0;
    const { pieces, lone } = keptStrips(ds, ds);
    for (const k of lone) {
      const d = ds[k];
      if (!d) continue;
      const v = shareAt(d, x, y);
      if (!v) continue;
      F += v;
      weight += v * d.weight;
      warmth += v * d.warmth;
      grey2 += v * d.grey;
    }
    for (const p of pieces) {
      const { v, s } = pieceAt(p, x, y);
      if (!v) continue;
      const a = ds[p.i];
      const b = ds[p.j];
      if (!a || !b) continue;
      F += v;
      weight += v * (a.weight + (b.weight - a.weight) * s);
      warmth += v * (a.warmth + (b.warmth - a.warmth) * s);
      grey2 += v * (a.grey + (b.grey - a.grey) * s);
    }
    return F > 0 ? { F, weight: weight / F, warmth: warmth / F, grey: grey2 / F } : { F: 0, weight: 0, warmth: 0, grey: 0 };
  }
  var coverage = (s) => smooth2(LO, HI, s.F) * Math.min(1, s.weight);
  var thickness = (F) => F <= 1 ? 0 : (F - 1) / (F + 1);
  var JOIN = 0.6;
  var NEAR2 = 1;
  var TAPER = 1.4;
  var FINEST = 0.2;
  function joins(a, b, hard) {
    if (a.of !== b.of) return false;
    const ra = Math.sqrt(a.mass);
    const rb = Math.sqrt(b.mass);
    const lo = Math.min(ra, rb);
    const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    return lo > 0 && L > FINEST && (L <= JOIN * lo || L <= NEAR2) && (hard || Math.max(ra, rb) <= TAPER * lo);
  }
  var STRAIGHT = 0.015;
  var LINEAR = 0.015;
  var LONGEST = 32;
  function strips(ds, hard = false) {
    const pieces = [];
    const lone = [];
    const N2 = ds.length;
    const at3 = (k) => ds[k];
    const gap = new Float64Array(N2);
    for (let k = 0; k + 1 < N2; k++)
      if (joins(at3(k), at3(k + 1), hard))
        gap[k] = Math.hypot(at3(k + 1).x - at3(k).x, at3(k + 1).y - at3(k).y, (at3(k + 1).z ?? 0) - (at3(k).z ?? 0));
    const val = (k) => [at3(k).weight, at3(k).warmth, at3(k).grey];
    const spacing = (k) => {
      const l = k > 0 ? gap[k - 1] ?? 0 : 0;
      const r = gap[k] ?? 0;
      return l && r ? (l + r) / 2 : l || r;
    };
    const mpl = (k) => at3(k).mass / spacing(k);
    const npl = (k) => 1 / spacing(k);
    const fits = (k, m) => {
      const a = at3(k);
      const b = at3(m);
      const wx = b.x - a.x;
      const wy = b.y - a.y;
      const wz = (b.z ?? 0) - (a.z ?? 0);
      const len = Math.hypot(wx, wy, wz);
      if (len <= 0) return false;
      const ma = mpl(k);
      const mb = mpl(m);
      const na = npl(k);
      const nb = npl(m);
      const va = val(k);
      const vb = val(m);
      let along2 = 0;
      for (let q2 = k + 1; q2 < m; q2++) {
        const d = at3(q2);
        along2 += gap[q2 - 1] ?? 0;
        const s = along2 / len;
        const px = d.x - a.x;
        const py = d.y - a.y;
        const pz = (d.z ?? 0) - (a.z ?? 0);
        const off = Math.hypot(py * wz - pz * wy, pz * wx - px * wz, px * wy - py * wx) / len;
        if (off > STRAIGHT * Math.sqrt(d.mass)) return false;
        const want = ma + (mb - ma) * s;
        if (Math.abs(mpl(q2) - want) > LINEAR * want) return false;
        const nw = na + (nb - na) * s;
        if (Math.abs(npl(q2) - nw) > LINEAR * nw) return false;
        const v = val(q2);
        for (let c = 0; c < v.length; c++) {
          const w = (va[c] ?? 0) + ((vb[c] ?? 0) - (va[c] ?? 0)) * s;
          if (Math.abs((v[c] ?? 0) - w) > LINEAR * Math.max(1, Math.abs(w))) return false;
        }
      }
      return Math.abs(along2 + (gap[m - 1] ?? 0) - len) <= STRAIGHT * len;
    };
    const cap = (e, o) => {
      const d = at3(e);
      const L = spacing(e);
      const m = d.mass / L;
      const ux = (d.x - at3(o).x) / L;
      const uy = (d.y - at3(o).y) / L;
      const uz = ((d.z ?? 0) - (at3(o).z ?? 0)) / L;
      pieces.push({
        ax: d.x,
        ay: d.y,
        bx: d.x + ux * L / 2,
        by: d.y + uy * L / 2,
        az: d.z ?? 0,
        bz: (d.z ?? 0) + uz * L / 2,
        ma: m,
        mb: m,
        na: 1 / L,
        nb: 1 / L,
        i: e,
        j: e,
        sa: along[e] ?? 0,
        sb: along[e] ?? 0
      });
    };
    const along = new Float64Array(N2);
    for (let r = 0; r < N2; ) {
      let e = r;
      while (e + 1 < N2 && gap[e]) e++;
      let acc = 0;
      for (let k = r; k < e; k++) {
        along[k] = acc;
        acc += gap[k] ?? 0;
      }
      along[e] = acc;
      for (let k = r; k <= e; k++) along[k] = acc > 0 ? (along[k] ?? 0) / acc : 0;
      r = e + 1;
    }
    let i = 0;
    while (i < N2) {
      let j = i;
      while (j + 1 < N2 && gap[j]) j++;
      if (j === i) {
        lone.push(i);
        i++;
        continue;
      }
      cap(i, i + 1);
      let k = i;
      while (k < j) {
        let m = Math.min(j, k + LONGEST);
        while (m > k + 1 && !fits(k, m)) m = k + (m - k >> 1);
        const a = at3(k);
        const b = at3(m);
        pieces.push({
          ax: a.x,
          ay: a.y,
          bx: b.x,
          by: b.y,
          az: a.z ?? 0,
          bz: b.z ?? 0,
          ma: mpl(k),
          mb: mpl(m),
          na: npl(k),
          nb: npl(m),
          i: k,
          j: m,
          sa: along[k] ?? 0,
          sb: along[m] ?? 0
        });
        k = m;
      }
      cap(j, j - 1);
      i = j + 1;
    }
    return { pieces, lone };
  }
  function pieceAt(p, x, y) {
    const dx = p.bx - p.ax;
    const dy = p.by - p.ay;
    const L = Math.hypot(dx, dy);
    if (L <= 0) return { v: 0, s: 0 };
    const ux = dx / L;
    const uy = dy / L;
    const t = (x - p.ax) * ux + (y - p.ay) * uy;
    const rho2 = ((x - p.ax) * -uy + (y - p.ay) * ux) ** 2 + SOFT2;
    const r = Math.sqrt(rho2);
    const s = Math.min(1, Math.max(0, t / L));
    const nf = p.na + (p.nb - p.na) * s;
    const qf = (p.ma + (p.mb - p.ma) * s) / nf;
    const X2 = CUT * CUT * qf - rho2;
    if (X2 <= 0) return { v: 0, s };
    const X = Math.sqrt(X2);
    const lo = Math.max(-t, -X);
    const hi = Math.min(L - t, X);
    if (hi <= lo) return { v: 0, s };
    const alpha = p.ma + (p.mb - p.ma) * t / L;
    const beta = (p.mb - p.ma) / L;
    const nu = p.na + (p.nb - p.na) * t / L;
    const nup = (p.nb - p.na) / L;
    const v = alpha / r * (Math.atan(hi / r) - Math.atan(lo / r)) + beta / 2 * Math.log((rho2 + hi * hi) / (rho2 + lo * lo)) - (nu * (hi - lo) + nup * (hi * hi - lo * lo) / 2) / (CUT * CUT);
    return { v: Math.max(0, v), s };
  }

  // src/ink/drops.ts
  var zOf = (p) => p[2];
  var GRAIN = 100;
  var PER_UNIT = GRAIN;
  var EDGE_ON = 0.12;
  var narrowing = (turn2) => Math.max(EDGE_ON, Math.abs(Math.cos(turn2)));
  var drop = (x, y, mass, o = {}) => ({
    x,
    y,
    mass: Math.max(0, mass),
    weight: o.weight ?? 1,
    warmth: o.warmth ?? 0,
    grey: o.grey ?? 0
  });
  var radiusOf = (d) => Math.sqrt(d.mass);
  function lengthOf(path) {
    let l = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (a && b) l += Math.hypot(b[0] - a[0], b[1] - a[1], (zOf(b) ?? 0) - (zOf(a) ?? 0));
    }
    return l;
  }
  function stroke(path, profile, o = {}) {
    if (path.some((p) => zOf(p) !== void 0)) {
      const U = PER_UNIT;
      const big = path.map((p) => [p[0] * U, p[1] * U, (zOf(p) ?? 0) * U]);
      const wide = (f) => (u) => f(u) * U;
      const one2 = typeof profile === "function" ? wide(profile) : wide((u) => (profile.left(u) + profile.right(u)) / 2);
      return lay(
        big,
        (u) => radiusFor(one2(u) * (o.orientation ? narrowing(o.orientation(u)) : 1)),
        () => 0,
        o,
        o.orientation ? (u) => Math.cos(o.orientation(u)) < 0 : void 0
      ).map((d) => ({
        ...d,
        x: d.x / U,
        y: d.y / U,
        z: (d.z ?? 0) / U,
        mass: d.mass / (U * U),
        ...o.normal ? { normal: o.normal } : {}
      }));
    }
    const turn2 = o.orientation;
    const narrow = (u) => turn2 ? narrowing(turn2(u)) : 1;
    const back3 = turn2 ? (u) => Math.cos(turn2(u)) < 0 : void 0;
    if (typeof profile === "function")
      return lay(
        path,
        (u) => radiusFor(profile(u) * narrow(u)),
        () => 0,
        o,
        back3
      );
    const left = (u) => Math.max(0, profile.left(u)) * narrow(u);
    const right = (u) => Math.max(0, profile.right(u)) * narrow(u);
    return lay(
      path,
      (u) => radiusFor((left(u) + right(u)) / 2),
      (u) => (left(u) - right(u)) / 2,
      o,
      back3
    );
  }
  var fromRadius = (radius) => (s) => halfWidthOf(radius(s));
  var FINE = 0.9;
  var STROKE_SPACING = 0.35;
  function lay(path, radius, shift, o, back3) {
    const total = lengthOf(path);
    const out = [];
    if (total <= 0) return out;
    let seg = 1;
    let before = 0;
    let at3 = 0;
    for (let guard = 0; guard < 4096 && at3 <= total; guard++) {
      const s = at3 / total;
      const r = Math.max(0.05, radius(s));
      const want = Math.min(1, Math.max(0, s)) * total;
      const first = path[0] ?? [0, 0];
      let p = [first[0], first[1]];
      let pz = zOf(first);
      let left = [0, 0];
      for (; seg < path.length; seg++) {
        const a = path[seg - 1];
        const b = path[seg];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1], (zOf(b) ?? 0) - (zOf(a) ?? 0));
        if (want - before <= l || seg === path.length - 1) {
          const u = l > 0 ? Math.min(1, (want - before) / l) : 0;
          p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
          if (pz !== void 0) pz = (zOf(a) ?? 0) + ((zOf(b) ?? 0) - (zOf(a) ?? 0)) * u;
          if (l > 0 && pz === void 0) left = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
          break;
        }
        before += l;
      }
      const k = shift(s);
      const fine = Math.min(FINE, total / 2) * Math.min(1, Math.max(0, (1 - r) / 0.9));
      const step = Math.max(STROKE_SPACING * r, fine, total / 4e3);
      const d = drop(p[0] + left[0] * k, p[1] + left[1] * k, r * r * (step / (STROKE_SPACING * r)), o);
      if (pz !== void 0) d.z = pz;
      if (back3?.(s)) d.back = true;
      if (o.crossSection && o.crossSection !== "round") d.section = o.crossSection;
      out.push(d);
      at3 += step;
    }
    return out;
  }
  var KNOTS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1, 1.5, 2, 4, 8];
  var reach = null;
  function reaches() {
    if (reach) return reach;
    reach = KNOTS.map((r) => {
      const L = Math.max(200, r * 40);
      const ds = lay(
        [
          [0, 0],
          [L, 0]
        ],
        () => r,
        () => 0,
        {}
      );
      let lo = 0;
      let hi = r * 12;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (coverage(fieldAt(ds, L / 2, m)) >= 0.5) lo = m;
        else hi = m;
      }
      return lo;
    });
    return reach;
  }
  var between2 = (xs, ys, x) => {
    const n = xs.length - 1;
    const first = xs[0];
    if (x <= first) return x / first * ys[0];
    for (let i = 1; i <= n; i++) {
      const x1 = xs[i];
      if (x <= x1 || i === n) {
        const x0 = xs[i - 1];
        const y0 = ys[i - 1];
        const y1 = ys[i];
        return y0 + (x - x0) / (x1 - x0) * (y1 - y0);
      }
    }
    return 0;
  };
  var halfWidthOf = (r) => between2(KNOTS, reaches(), r);
  var radiusFor = (halfWidth) => between2(reaches(), KNOTS, halfWidth);

  // src/ink/light.ts
  var LUMA = [0.3, 0.59, 0.11];
  var DEPTH_PX = 240;
  var FACING = 1;
  var SSS = {
    SIGMA: 5.5,
    TINT: 0.8,
    THICK: 0.4,
    STEPS: 32,
    REACH: 1.7,
    TAIL: 0.35,
    SPLIT: 0.8,
    GAIN: 1,
    GRAZE: 0.06,
    FLOOR: 0.1,
    BACK: 1.5,
    BEHIND: 0.55,
    G: 0.8,
    BOOST: 5
  };
  var SLOPE = 26;
  var MOUND_FLAT = 0.03;
  var shadowShift = (L, gap) => {
    const h = Math.max(0.25, Math.abs(L[2]));
    const k = Math.min(28, (5 + 3 * gap) / h);
    return [-L[0] * k, -L[1] * k];
  };
  var GROUND_GAP = 3;
  var AMBIENT_SHADOW = 0.34;
  var LIFT_DEPTH = 4;
  function ambientShadow(lift) {
    const k = clamp01(lift);
    return { strength: AMBIENT_SHADOW * k, offset: 2 + 9 * k, blur: 2.5 + 3.5 * k };
  }
  var SHADOW = 0.16;

  // src/ink/material.ts
  var reliefTerm = (amount) => ({
    source: "noise",
    curve: "step",
    at: 0.5,
    width: 0.5,
    axis: "normal",
    amount
  });
  var termsOf = (d) => d.relief > 0 ? [...d.pattern, reliefTerm(d.relief)] : d.pattern;
  var hex = (s) => [
    Number.parseInt(s.slice(1, 3), 16),
    Number.parseInt(s.slice(3, 5), 16),
    Number.parseInt(s.slice(5, 7), 16)
  ];
  var pal = ([ground, ink, gold, light2, lost, shade, lightA, shadeA], add) => ({
    ground: hex(ground),
    ink: hex(ink),
    gold: hex(gold),
    light: hex(light2),
    lost: hex(lost),
    shade: hex(shade),
    lightA,
    shadeA,
    add
  });
  var palette = (name, day, night) => ({
    name,
    day: pal(day, false),
    night: pal(night, true)
  });
  var palettes = {
    gilded: palette(
      "Gilded glow",
      ["#fbf9f4", "#2b3527", "#bf861a", "#efc65a", "#6d7364", "#2b3527", 0.55, 0.22],
      ["#1d241b", "#f3eee4", "#f2c45e", "#fbe3a4", "#a9b09d", "#050704", 0.5, 0.8]
    ),
    water: palette(
      "Ink in water",
      ["#f4f5f2", "#1d2530", "#1d5596", "#7fb6e6", "#6e7780", "#1d2530", 0.5, 0.22],
      ["#0f151c", "#e2e8ee", "#9ccbfa", "#d0e8ff", "#8b96a1", "#010203", 0.45, 0.8]
    ),
    ember: palette(
      "Ember",
      ["#f8f2ec", "#2a2320", "#c0431a", "#f2944f", "#776c66", "#2a2320", 0.5, 0.22],
      ["#17110e", "#f0e5db", "#ff8b4a", "#ffc28c", "#a29286", "#030201", 0.5, 0.8]
    ),
    frost: palette(
      "Frost",
      ["#f2f6f7", "#22303a", "#1b76a0", "#86cfe9", "#6a7880", "#22303a", 0.5, 0.22],
      ["#0e181d", "#e4eef2", "#b6ebfd", "#e2f8ff", "#8ea0a8", "#010304", 0.42, 0.8]
    )
  };
  var coloursOf = (p, night) => night ? p.night : p.day;
  var mixRgb = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
  var surfaceOf = (m, c) => m.colour ?? c.ink;
  var dropColour = (surface, c, warmth, grey2) => mixRgb(mixRgb(surface, c.gold, warmth), c.lost, grey2);
  var INK_TRANSLUCENCY = 0.35;
  var BACK_THROUGH = 1.15;
  var drawnOf = (m) => ({
    opacity: m.opacity ?? 1,
    outline: m.outline ?? 0,
    translucency: m.translucency ?? 0,
    glow: m.glow ?? 0,
    merge: m.merge ?? 1,
    sheen: m.sheen ?? 0,
    relief: m.relief ?? 0,
    pattern: m.pattern ?? [],
    tint: m.tint ?? null
  });
  var saysDrawn = (m) => m.opacity !== void 0 || m.outline !== void 0 || m.translucency !== void 0 || m.glow !== void 0 || m.merge !== void 0 || m.sheen !== void 0 || m.relief !== void 0 || m.pattern !== void 0 || m.tint !== void 0 || m.backFace !== void 0;

  // src/ink/sway.ts
  var WIND_FLOATS = 12;
  function windUniforms(w, into = new Float32Array(WIND_FLOATS)) {
    into.fill(0);
    if (!w) return into;
    into.set([w.amount, w.phase, w.base, 1 / w.height, w.lean, w.toward[0], w.toward[1], w.swing, ...w.across, 1]);
    return into;
  }
  var NO_SWAY = [0, 0, 0, 0];
  var GLSL_SWAY = `uniform vec4 uWind[3];
float swayAngle(vec4 b){ return uWind[1].w*sin(uWind[0].y-b.w)*uWind[0].x; }
vec3 swayAbout(vec3 a, float t){
  vec3 k=uWind[2].xyz; float c=cos(t), s=sin(t);
  return a*c+cross(k,a)*s+k*dot(k,a)*(1.-c);
}
vec3 windPoint(vec3 p, vec4 b){
  if(uWind[2].w<.5) return p;
  float h=(p.y-uWind[0].z)*uWind[0].w; float k=h*h*uWind[1].x*uWind[0].x;
  vec3 r=b.xyz;
  return p+vec3(k*uWind[1].y, 0., k*uWind[1].z)+(swayAbout(r, swayAngle(b))-r);
}
vec3 windNormal(vec3 n, vec4 b){ return uWind[2].w<.5 ? n : swayAbout(n, swayAngle(b)); }`;

  // src/ink/camera.ts
  var dot2 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  var unit2 = (a) => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  var TAU2 = Math.PI * 2;
  var wrap = (a) => a - TAU2 * Math.round(a / TAU2);
  function projection(c, f) {
    const out = unit2([c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]]);
    const right = unit2(cross([0, 1, 0], out));
    const up = cross(out, right);
    const [cx, cy] = [(c.centre?.[0] ?? 0.5) * f.w, (c.centre?.[1] ?? 0.5) * f.h];
    const range = Math.hypot(c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]) || 1;
    const near = c.near ?? 0.05;
    const focal = c.fov > 0 ? f.h / 2 / Math.tan(c.fov / 2) : 0;
    const scale = c.scale ?? 1;
    const eq = c.fov > 0 && c.lens === "equirectangular";
    const az0 = Math.atan2(-out[0], out[2]);
    const el0 = Math.asin(Math.max(-1, Math.min(1, -out[1])));
    const toScreen = (q2) => {
      if (eq) {
        const r = Math.hypot(...q2);
        if (r <= 0) return null;
        return [
          cx + focal * wrap(Math.atan2(q2[0], -q2[2]) - az0),
          cy - focal * (Math.asin(Math.max(-1, Math.min(1, q2[1] / r))) - el0)
        ];
      }
      const d = -dot2(q2, out);
      if (c.fov <= 0 || d <= 0) return null;
      return [cx + focal * dot2(q2, right) / d, cy - focal * dot2(q2, up) / d];
    };
    const toDir = (x, y) => {
      if (eq) {
        const az = az0 + (x - cx) / focal;
        const el2 = el0 - (y - cy) / focal;
        return [Math.sin(az) * Math.cos(el2), Math.sin(el2), -Math.cos(az) * Math.cos(el2)];
      }
      if (c.fov <= 0) return [-out[0], -out[1], -out[2]];
      const [u, v] = [(x - cx) / focal, -(y - cy) / focal];
      return unit2([
        right[0] * u + up[0] * v - out[0],
        right[1] * u + up[1] * v - out[1],
        right[2] * u + up[2] * v - out[2]
      ]);
    };
    return {
      key: `${[...c.at, ...c.to, c.fov, scale, cx, cy, near, f.w, f.h, eq ? 1 : 0].join(",")}`,
      out,
      right,
      up,
      lens: [focal, cx, cy, eq ? 1 : 0],
      toScreen,
      toDir,
      pxPerRad: (_x, y) => eq ? [focal / Math.max(Math.cos(el0 - (y - cy) / focal), 1e-3), focal] : [focal, focal],
      size: (p) => {
        if (c.fov <= 0) return scale;
        if (eq) {
          const r = Math.hypot(p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]);
          return r < near ? 0 : focal / r;
        }
        const d = -((p[0] - c.at[0]) * out[0] + (p[1] - c.at[1]) * out[1] + (p[2] - c.at[2]) * out[2]);
        return d < near ? 0 : focal / d;
      },
      project: (p) => {
        if (c.fov <= 0) {
          const q3 = [p[0] - c.to[0], p[1] - c.to[1], p[2] - c.to[2]];
          return [cx + scale * dot2(q3, right), cy - scale * dot2(q3, up), scale * dot2(q3, out)];
        }
        const q2 = [p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]];
        if (eq) {
          const r = Math.hypot(...q2);
          const s = r < near || Math.abs(q2[1]) > 0.9995 * r ? null : toScreen(q2);
          return s ? [s[0], s[1], -(r - range) * focal / range] : null;
        }
        const d = -dot2(q2, out);
        if (d < near) return null;
        return [cx + focal * dot2(q2, right) / d, cy - focal * dot2(q2, up) / d, -(d - range) * focal / range];
      }
    };
  }
  var NOWHERE = -1e6;
  function crosses(p, a, b, d, focal) {
    const xs = [p[a * 3] ?? 0, p[b * 3] ?? 0, p[d * 3] ?? 0];
    return Math.max(...xs) - Math.min(...xs) > Math.PI * focal;
  }
  function projectMesh(l, pos, nrm, tri) {
    const p = new Float32Array(pos.length);
    const n = nrm ? new Float32Array(nrm.length) : void 0;
    const ok = new Uint8Array(pos.length / 3);
    for (let i = 0; i < pos.length; i += 3) {
      const q2 = l.project([pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0]);
      if (q2) {
        p.set(q2, i);
        ok[i / 3] = 1;
      } else p.set([0, 0, NOWHERE], i);
      if (n && nrm) {
        const v = [nrm[i] ?? 0, nrm[i + 1] ?? 0, nrm[i + 2] ?? 0];
        n.set([dot2(v, l.right), dot2(v, l.up), dot2(v, l.out)], i);
      }
    }
    if (!tri) return n ? { pos: p, nrm: n } : { pos: p };
    const keep = [];
    const all2 = ok.every((v) => v === 1) && l.lens[3] <= 0;
    if (!all2) {
      for (let t = 0; t < tri.length; t += 3) {
        const [a, b, d] = [tri[t] ?? 0, tri[t + 1] ?? 0, tri[t + 2] ?? 0];
        if (ok[a] && ok[b] && ok[d] && !(l.lens[3] > 0 && crosses(p, a, b, d, l.lens[0]))) keep.push(a, b, d);
      }
    }
    const out = all2 ? tri : new Uint32Array(keep);
    return n ? { pos: p, nrm: n, tri: out } : { pos: p, tri: out };
  }

  // src/ink/view.ts
  var cameraView = (camera, f) => ({
    variant: camera.fov <= 0 ? "orthographic" : camera.lens === "equirectangular" ? "equirectangular" : "perspective",
    camera,
    lens: projection(camera, f)
  });
  function place(v, p, depth) {
    if (v.variant === "zoom") {
      const q3 = project(v.zoom, [p[0], p[1]], depth);
      return { x: q3[0], y: q3[1], z: depth, size: v.zoom.k <= 0 || v.zoom.Z === 1 ? 1 : scaleAt(v.zoom, depth) };
    }
    const q2 = v.lens.project([p[0], p[1], p[2]]);
    if (!q2) return null;
    return { x: q2[0], y: q2[1], z: q2[2], size: v.lens.size([p[0], p[1], p[2]]) };
  }
  function facing(v, n, p) {
    if (v.variant === "zoom") return 1;
    const c = v.camera;
    const e = v.variant !== "orthographic" ? [c.at[0] - p[0], c.at[1] - p[1], c.at[2] - p[2]] : [v.lens.out[0], v.lens.out[1], v.lens.out[2]];
    const l = Math.hypot(e[0], e[1], e[2]) || 1;
    return Math.max(-1, Math.min(1, (n[0] * e[0] + n[1] * e[1] + n[2] * e[2]) / l));
  }
  var VIEW_FLOATS = 24;
  function viewUniforms(v, into = new Float32Array(VIEW_FLOATS)) {
    into.fill(0);
    if (v.variant === "zoom") {
      const z = v.zoom;
      into.set([0, z.k, z.Z, z.depth, z.target[0], z.target[1], z.centre[0], z.centre[1]]);
      return into;
    }
    const c = v.camera;
    const l = v.lens;
    const range = Math.hypot(c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]) || 1;
    into.set(
      [v.variant === "perspective" ? 1 : v.variant === "orthographic" ? 2 : 3, l.lens[0], l.lens[1], l.lens[2]],
      0
    );
    into.set([...l.right, c.scale ?? 1], 4);
    into.set([...l.up, c.near ?? 0.05], 8);
    into.set([...l.out, range], 12);
    into.set(c.at, 16);
    into.set(c.to, 20);
    return into;
  }
  var GLSL_VIEW = `uniform vec4 uView[6];
vec4 viewPoint(vec3 p, float depth){
  int v=int(uView[0].x);
  if(v==0){
    float k=uView[0].y, Z=uView[0].z;
    if(k<=0. || Z==1.) return vec4(p.xy, depth, 1.);
    float s=pow(Z, k*exp((depth-uView[0].w)*${PARALLAX}));
    vec2 c=mix(uView[1].xy, uView[1].zw, clamp(k,0.,1.));
    return vec4(c+(p.xy-uView[1].xy)*s, depth, s);
  }
  vec3 right=uView[1].xyz, up=uView[2].xyz, out_=uView[3].xyz;
  float focal=uView[0].y; vec2 c=uView[0].zw;
  if(v==2){
    vec3 q=p-uView[5].xyz;
    return vec4(c.x+uView[1].w*dot(q,right), c.y-uView[1].w*dot(q,up), uView[1].w*dot(q,out_), uView[1].w);
  }
  vec3 q=p-uView[4].xyz;
  if(v==3){ // equirectangular: bearing about the world's up and elevation from the horizon (the look's own, from its out axis), each times the scale; the depth is the ray's length
    float r=length(q); if(r<uView[2].w || abs(q.y)>.9995*r) return vec4(0., 0., 0., 0.);
    float az0=atan(-out_.x, out_.z), el0=asin(clamp(-out_.y,-1.,1.)), da=atan(q.x,-q.z)-az0; da-=6.2831853*floor(da/6.2831853+.5);
    return vec4(c.x+focal*da, c.y-focal*(asin(clamp(q.y/r,-1.,1.))-el0), -(r-uView[3].w)*focal/uView[3].w, focal/r);
  }
  float d=-dot(q,out_);
  if(d<uView[2].w) return vec4(0., 0., 0., 0.);
  return vec4(c.x+focal*dot(q,right)/d, c.y-focal*dot(q,up)/d, -(d-uView[3].w)*focal/uView[3].w, focal/d);
}`;
  var GLSL_FACING = `float viewCos(vec3 n, vec3 p){
  int v=int(uView[0].x);
  if(v==0) return 1.;
  vec3 e=v!=2 ? uView[4].xyz-p : uView[3].xyz;
  float l=length(e); if(l<=0.) l=1.;
  return clamp(dot(n,e)/l,-1.,1.);
}`;

  // src/ink/resident.ts
  var SRC_PIECE = 56;
  var SRC_DROP = 24;
  var OUT_PIECE = 36;
  var OUT_DROP = 16;
  var NOT = "-1.0e6";
  var SWAY_REACH = 0.6;
  var GLSL_REACH = `uniform float uReach[16];
const float KN[16]=float[16](${KNOTS.map((k) => k.toFixed(3)).join(",")});
float between(float xs[16], float ys[16], float x){
  if(x<=xs[0]) return x/xs[0]*ys[0];
  for(int i=1;i<16;i++){
    if(x<=xs[i] || i==15){ float x0=xs[i-1]; return ys[i-1]+(x-x0)/(xs[i]-x0)*(ys[i]-ys[i-1]); }
  }
  return 0.;
}
float hwOf(float r){ return between(KN, uReach, r); }
float rOf(float hw){ return between(uReach, KN, hw); }
// how much a drop's radius is scaled when its surface turns by cosine c: the width the stroke draws, narrowed, as a radius
float turned(float c, float rg){ return rg>0. ? rOf(hwOf(rg)*max(${EDGE_ON}, abs(c)))/rg : 1.; }`;
  var VS_PROJECT_PIECE = `#version 300 es
${GLSL_VIEW}
${GLSL_FACING}
${GLSL_SWAY}
${GLSL_REACH}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aN;
layout(location=3) in vec4 aCa; layout(location=4) in vec4 aCb; layout(location=5) in vec4 aWa; layout(location=6) in vec4 aWb;
layout(location=7) in vec4 aPrev; layout(location=8) in vec4 aNext; layout(location=9) in vec4 aSec;
layout(location=10) in vec4 aNa; layout(location=11) in vec4 aNb; layout(location=12) in vec4 aBa; layout(location=13) in vec4 aBb;
uniform float uHard;
out vec4 o0; out vec4 o1; out vec4 o2; out vec4 o3; out vec4 o4; out vec4 o5; out vec4 o6; out vec4 o7; out vec4 o8;
// one end: its place on the page, its mass and drops per length there (the world's, times the size, narrowed by the turn), and its back
void end(vec3 P0, float ma, float na, vec4 N, vec4 B, float back, out vec4 v, out float mp, out float np, out float bk){
  vec3 P=windPoint(P0, B); v=viewPoint(P, 0.); bk=back; float rho=1.;
  if(N.w>.5){ float c=viewCos(windNormal(N.xyz, B), P); if(c<0.) bk=1.; rho=turned(c, ${GRAIN.toFixed(1)}*sqrt(ma/max(na,1e-9))); }
  mp=ma*rho*v.w; np=na/rho/max(v.w,1e-9);
}
void main(){
  vec4 va, vb; float ma, mb, na, nb, ba, bb;
  end(aA.xyz, aA.w, aN.x, aNa, aBa, aWa.w, va, ma, na, ba);
  end(aB.xyz, aB.w, aN.y, aNb, aBb, aWb.w, vb, mb, nb, bb);
  if(va.w<=0. || vb.w<=0. || (uView[0].x>2.5 && abs(va.x-vb.x)>3.14159*uView[0].y)){ // (an equirectangular piece across the seam would span the picture)
    o0=vec4(${NOT},${NOT},${NOT},${NOT}); o1=vec4(0.,0.,1.,1.); o2=vec4(0.); o3=vec4(0.); o4=vec4(0.); o5=vec4(0.); o6=vec4(0.); o7=vec4(0.); o8=vec4(0.);
    gl_Position=vec4(0.); return;
  }
  bool hard=uHard>.5; bool endPiece=aSec.z>.5;
  float ha=hard ? hwOf(${STROKE_SPACING.toFixed(2)}*ma) : 0., hb=hard ? hwOf(${STROKE_SPACING.toFixed(2)}*mb) : 0.;
  vec2 d=vb.xy-va.xy; float L=max(length(d),1e-9); vec2 u=d/L;
  vec4 cut=vec4(u,0.,0.);
  if(hard){
    vec4 pv=viewPoint(windPoint(aPrev.xyz,aBa),0.), nx=viewPoint(windPoint(aNext.xyz,aBb),0.);
    if(aPrev.w>.5 && pv.w>0.){ vec2 o=normalize(pv.xy-va.xy); vec2 n=u-o; float l=length(n); cut.xy= l<1e-6 ? u : n/l; }
    if(aNext.w>.5 && nx.w>0.){ vec2 o=normalize(nx.xy-vb.xy); vec2 n=-u-o; float l=length(n); cut.zw= l<1e-6 ? -u : n/l; }
  } else cut=vec4(0.);
  o0=vec4(va.xy, vb.xy); o1=vec4(ma, mb, na, nb);
  o2=aCa; o3=aCb;
  o4=vec4(aWa.xyz, ha); o5=vec4(aWb.xyz, endPiece ? -hb : hb);
  o6=cut; o7=vec4(aN.z, aN.w, ba, bb); o8=vec4(aSec.xy, 0., 0.);
  gl_Position=vec4(0.);
}`;
  var VS_PROJECT_DROP = `#version 300 es
${GLSL_VIEW}
${GLSL_FACING}
${GLSL_SWAY}
${GLSL_REACH}
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aW; layout(location=3) in vec4 aS; layout(location=4) in vec4 aNrm; layout(location=5) in vec4 aSway;
uniform float uHard;
out vec4 o0; out vec4 o1; out vec4 o2; out vec4 o3;
void main(){
  vec3 P=windPoint(aP.xyz, aSway); vec4 v=viewPoint(P, 0.); float mass=aP.w, back=aW.w;
  if(v.w<=0.){ o0=vec4(${NOT},${NOT},0.,0.); o1=vec4(0.); o2=vec4(0.); o3=vec4(0.); gl_Position=vec4(0.); return; }
  if(aNrm.w>.5){ float c=viewCos(windNormal(aNrm.xyz, aSway), P); if(c<0.) back=1.; float rho=turned(c, ${GRAIN.toFixed(1)}*sqrt(mass)); mass*=rho*rho; }
  float mp=mass*v.w*v.w;
  o0=vec4(v.xy, mp, back); o1=aC; o2=vec4(aW.xyz, uHard>.5 ? hwOf(sqrt(mp)) : 0.); o3=vec4(aS.x,0.,0.,0.);
  gl_Position=vec4(0.);
}`;
  var FS_NONE = `#version 300 es
precision highp float;
out vec4 o; void main(){ o=vec4(0.); }`;
  var reachTable = () => new Float32Array(reaches());
  function worldToPage(ds, view) {
    const out = [];
    for (const d of ds) {
      const w = [d.x, d.y, d.z ?? 0];
      const q2 = place(view, w, 0);
      if (!q2 || q2.size <= 0) continue;
      let mass = d.mass;
      let back3 = d.back ?? false;
      if (d.normal) {
        const c = facing(view, d.normal, w);
        if (c < 0) back3 = true;
        const rg = GRAIN * Math.sqrt(mass);
        if (rg > 0) {
          const rho = radiusFor(halfWidthOf(rg) * Math.max(EDGE_ON, Math.abs(c))) / rg;
          mass *= rho * rho;
        }
      }
      const o = { ...d, x: q2.x, y: q2.y, mass: mass * q2.size * q2.size };
      delete o.z;
      delete o.normal;
      if (back3) o.back = true;
      out.push(o);
    }
    return out;
  }
  var bounded = /* @__PURE__ */ new WeakMap();
  function boundsOf(drops) {
    let b = bounded.get(drops);
    if (!b) {
      b = boundsFor(drops);
      bounded.set(drops, b);
    }
    return b;
  }
  function boundsFor(drops) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    let reach2 = 0;
    let lean2 = false;
    for (const d of drops) {
      box[0] = Math.min(box[0], d.x);
      box[1] = Math.min(box[1], d.y);
      box[2] = Math.min(box[2], d.z ?? 0);
      box[3] = Math.max(box[3], d.x);
      box[4] = Math.max(box[4], d.y);
      box[5] = Math.max(box[5], d.z ?? 0);
      reach2 = Math.max(reach2, Math.sqrt(d.mass));
      if (d.sway) lean2 = true;
    }
    if (lean2) reach2 += SWAY_REACH;
    return { box, reach: reach2 };
  }
  function residentOf(drops, hard) {
    const G = GRAIN;
    const scaled = drops.map((d) => ({
      x: d.x * G,
      y: d.y * G,
      z: (d.z ?? 0) * G,
      mass: d.mass * G * G,
      weight: d.weight,
      warmth: d.warmth,
      grey: d.grey,
      of: d.of
    }));
    const { pieces, lone } = strips(scaled, hard);
    const meets = /* @__PURE__ */ new Map();
    pieces.forEach((pc, k) => {
      for (const [drop2, end] of [[pc.i, 0], ...pc.i !== pc.j ? [[pc.j, 1]] : []])
        meets.set(drop2, [...meets.get(drop2) ?? [], { k, end }]);
    });
    const far = (k, end) => {
      const list = meets.get(end === 0 ? pieces[k].i : pieces[k].j) ?? [];
      if (list.length !== 2) return [0, 0, 0, 0];
      const o = list.find((e) => e.k !== k || e.end !== end);
      if (!o) return [0, 0, 0, 0];
      const q2 = pieces[o.k];
      return o.end === 0 ? [q2.bx / G, q2.by / G, q2.bz / G, 1] : [q2.ax / G, q2.ay / G, q2.az / G, 1];
    };
    const src = new Float32Array(pieces.length * SRC_PIECE);
    pieces.forEach((pc, k) => {
      const a = drops[pc.i];
      const c = drops[pc.j];
      const nrm = (d) => d.normal ? [d.normal[0], d.normal[1], d.normal[2], 1] : [0, 0, 0, 0];
      src.set(
        [
          pc.ax / G,
          pc.ay / G,
          pc.az / G,
          pc.ma / G,
          pc.bx / G,
          pc.by / G,
          pc.bz / G,
          pc.mb / G,
          pc.na * G,
          pc.nb * G,
          pc.sa,
          pc.sb,
          a.rgb[0] / 255,
          a.rgb[1] / 255,
          a.rgb[2] / 255,
          a.weight,
          c.rgb[0] / 255,
          c.rgb[1] / 255,
          c.rgb[2] / 255,
          c.weight,
          a.warmth,
          a.bright,
          a.halo,
          a.back ? 1 : 0,
          c.warmth,
          c.bright,
          c.halo,
          c.back ? 1 : 0,
          ...far(k, 0),
          ...pc.i === pc.j ? [0, 0, 0, 0] : far(k, 1),
          a.section ?? 0,
          c.section ?? 0,
          pc.i === pc.j ? 1 : 0,
          0,
          ...nrm(a),
          ...nrm(c),
          ...a.sway ?? NO_SWAY,
          ...c.sway ?? NO_SWAY
        ],
        k * SRC_PIECE
      );
    });
    const ls = new Float32Array(lone.length * SRC_DROP);
    lone.forEach((i, k) => {
      const d = drops[i];
      ls.set(
        [
          d.x,
          d.y,
          d.z ?? 0,
          d.mass,
          d.rgb[0] / 255,
          d.rgb[1] / 255,
          d.rgb[2] / 255,
          d.weight,
          d.warmth,
          d.bright,
          d.halo,
          d.back ? 1 : 0,
          d.section ?? 0,
          0,
          0,
          0,
          ...d.normal ? [d.normal[0], d.normal[1], d.normal[2], 1] : [0, 0, 0, 0],
          ...d.sway ?? NO_SWAY
        ],
        k * SRC_DROP
      );
    });
    const { box, reach: reach2 } = boundsOf(drops);
    return {
      pieces: src,
      lone: ls,
      np: pieces.length,
      nl: lone.length,
      box,
      reach: reach2,
      relief: drops.some((d) => d.section === 2)
    };
  }
  function pageBoxOf(r, view, margin = 2.2) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let size2 = 0;
    const n = view.variant === "equirectangular" ? 5 : 2;
    for (let c = 0; c < n * n * n; c++) {
      const [i, j, k] = [c % n, Math.floor(c / n) % n, Math.floor(c / (n * n))];
      const at3 = (lo, hi, t) => lo + (hi - lo) * t / (n - 1);
      const q2 = place(view, [at3(r.box[0], r.box[3], i), at3(r.box[1], r.box[4], j), at3(r.box[2], r.box[5], k)], 0);
      if (!q2 || q2.size <= 0) return null;
      x0 = Math.min(x0, q2.x);
      y0 = Math.min(y0, q2.y);
      x1 = Math.max(x1, q2.x);
      y1 = Math.max(y1, q2.y);
      size2 = Math.max(size2, q2.size);
    }
    if (view.variant === "equirectangular" && x1 - x0 > Math.PI * view.lens.lens[0]) return null;
    const m = r.reach * size2 * margin;
    return [x0 - m, y0 - m, x1 + m, y1 + m];
  }

  // src/ink/gl.ts
  var study = { shape: 0 };
  var LIGHTS = 8;
  var GLOW_LEVELS = 1;
  var FS_BUDGET = 1280 * 800 * 0.25;
  var fieldScale = (w, h, dpr = 1) => Math.min(Math.max(1, Math.min(2, dpr)), Math.max(0.5, Math.sqrt(FS_BUDGET / Math.max(1, w * h))));
  var FL = 16;
  var HARD_IN = 3;
  var HARD_OUT = 2.5;
  var RIDGE = 0.3;
  var BULGE_REACH = 14;
  var BULGE = 0.5;
  var RELIEF_REACH = 1.3;
  var HARD = `float hard(float d, float hw){ return d<hw ? 1.+${HARD_IN.toFixed(1)}*(1.-d/max(hw,1e-3)) : max(0., 1.-(d-hw)/${HARD_OUT.toFixed(1)}); }`;
  var VS_FIELD = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aDrop; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMore; layout(location=4) in float aSec;
uniform vec2 uRes;
out vec2 vP; flat out float vSec; flat out vec4 vDrop; flat out vec4 vCol; flat out float vWarm; flat out vec2 vAns; flat out float vHw;
void main(){
  float cut=max(sqrt(aDrop.z)*${CUT.toFixed(1)}, aMore.w+${HARD_OUT.toFixed(1)}+1.);
  vec2 p=aDrop.xy+aCorner*cut; vP=p; vDrop=aDrop; vCol=aCol; vWarm=aMore.x; vAns=aMore.yz; vHw=aMore.w; vSec=aSec;
  gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
  var FS_FIELD = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDrop; flat in vec4 vCol; flat in float vWarm; flat in vec2 vAns; flat in float vHw; flat in float vSec;
uniform float uMerge;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
${HARD}
void main(){
  vec2 d=vP-vDrop.xy; float v=max(0., min(${PEAK.toFixed(1)}, vDrop.z/(dot(d,d)+${SOFT2.toFixed(3)}))-${(1 / (CUT * CUT)).toFixed(6)});
  v=mix(hard(length(d), vHw), v, uMerge);
  if(v<=0. || (vSec>1.5 && uMerge<1.)) discard; // a raised stroke is drawn by its pieces
  o0=vec4(v, v*vCol.rgb); o1=vec4(v*vCol.a, v*vWarm, v*vAns.x, v*vAns.y);
  // where on its stroke: along it (a lone drop: its start), and the share of the way out to its edge
  o2=v*vec4(0., vHw>0. ? min(1.,length(d)/vHw) : 0., 1., vDrop.w); o3=vec4(0., 0., vSec>1.5 ? 0. : v*vSec, 0.);
}`;
  var PL = 36;
  var VS_PIECE = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aAB; layout(location=2) in vec4 aM;
layout(location=3) in vec4 aCa; layout(location=4) in vec4 aCb; layout(location=5) in vec4 aWa; layout(location=6) in vec4 aWb;
layout(location=7) in vec4 aCut; layout(location=8) in vec4 aAl; layout(location=9) in vec2 aSec;
uniform vec2 uRes;
out vec2 vP; flat out vec2 vSec; flat out vec4 vAB; flat out vec4 vM; flat out vec4 vCa; flat out vec4 vCb; flat out vec4 vWa; flat out vec4 vWb; flat out vec4 vCut; flat out vec4 vAl;
void main(){
  vec2 a=aAB.xy, d=aAB.zw-a; float L=max(length(d),1e-4); vec2 u=d/L, n=vec2(-u.y,u.x);
  float R=max(${CUT.toFixed(1)}*sqrt(max(aM.x/aM.z, aM.y/aM.w)), max(aWa.w, abs(aWb.w))+${HARD_OUT.toFixed(1)}+1.);
  vec2 p=a+u*mix(-R, L+R, .5*aCorner.x+.5)+n*aCorner.y*R;
  vP=p; vAB=aAB; vM=aM; vCa=aCa; vCb=aCb; vWa=aWa; vWb=aWb; vCut=aCut; vAl=aAl; vSec=aSec;
  gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
  var FS_PIECE = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vAB; flat in vec4 vM; flat in vec4 vCa; flat in vec4 vCb; flat in vec4 vWa; flat in vec4 vWb;
flat in vec4 vCut; flat in vec4 vAl; flat in vec2 vSec;
uniform float uMerge; uniform float uRelief;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
${HARD}
void main(){
  // the relief layer (a raised or grooved stroke): no field, only how far out across its width a point lies, the nearest stroke winning (min blending)
  if(uRelief>.5){
    float sr=clamp(dot(vP-vAB.xy,normalize(vAB.zw-vAB.xy))/max(length(vAB.zw-vAB.xy),1e-4),0.,1.);
    if(mix(vSec.x, vSec.y, sr)<1.5) discard;
    vec2 dr=vAB.zw-vAB.xy; float Lr=length(dr); vec2 ur=dr/Lr, qr=vP-vAB.xy; float tr=dot(qr,ur);
    float hr=max(mix(vWa.w, abs(vWb.w), sr),1.2), dd=(vWb.w<0. && tr>Lr) ? length(qr-ur*Lr) : abs(dot(qr,vec2(-ur.y,ur.x)));
    if(dd/hr>${BULGE_REACH.toFixed(1)}) discard;
    o0=vec4(dd/hr, hr, 0., 0.); return;
  }
  // field.ts's pieceAt, the same sums
  vec2 a=vAB.xy, d=vAB.zw-a; float L=length(d); vec2 u=d/L, q=vP-a;
  float t=dot(q,u), c=dot(q,vec2(-u.y,u.x)), rho2=c*c+${SOFT2.toFixed(3)}, r=sqrt(rho2), s=clamp(t/L,0.,1.);
  float v=0., hw0=mix(vWa.w, abs(vWb.w), s);
  if(uMerge>0.){
    float qf=mix(vM.x,vM.y,s)/mix(vM.z,vM.w,s), X2=${(CUT * CUT).toFixed(1)}*qf-rho2;
    float X=sqrt(max(X2,0.)), lo=max(-t,-X), hi=min(L-t,X);
    if(X2>0. && hi>lo){
      float al=vM.x+(vM.y-vM.x)*t/L, be=(vM.y-vM.x)/L, nu=vM.z+(vM.w-vM.z)*t/L, nup=(vM.w-vM.z)/L;
      v=max(0., al/r*(atan(hi/r)-atan(lo/r))+be*.5*log((rho2+hi*hi)/(rho2+lo*lo))-(nu*(hi-lo)+nup*.5*(hi*hi-lo*lo))/${(CUT * CUT).toFixed(1)});
    }
  }
  if(uMerge<1.){
    // the hard edge: each piece holds what lies between the cuts at its ends, each cut the bisector of the joint there (a
    // mitre), so the pieces of a bending run neither overlap nor leave a gap; a run's end piece (its far half-width
    // negative) rounds off past its far end, which has no cut
    bool end=vWb.w<0.; float hw=mix(vWa.w, abs(vWb.w), s), h=0.;
    bool own=dot(q, vCut.xy)>=0. && (dot(vCut.zw,vCut.zw)==0. || dot(vP-vAB.zw, vCut.zw)>0.);
    if(own) h=hard(end && t>L ? length(q-u*L) : abs(c), hw);
    v=mix(h, v, uMerge);
  }
  if(v<=0.) discard;
  if(mix(vSec.x, vSec.y, s)>1.5) discard; // a raised stroke has no field: it writes the relief layer
  vec4 col=mix(vCa,vCb,s); vec3 w=mix(vWa.xyz,vWb.xyz,s);
  o0=vec4(v, v*col.rgb); o1=vec4(v*col.a, v*w.x, v*w.y, v*w.z);
  // where on its stroke: along it, and the share of the way from its path out to its edge
  float hwE=mix(vWa.w, abs(vWb.w), s), cE=(vWb.w<0. && t>L) ? length(q-u*L) : abs(c);
  o2=v*vec4(mix(vAl.x, vAl.y, s), hwE>0. ? min(1.,cE/hwE) : 0., 1., mix(vAl.z, vAl.w, s)); float sc=mix(vSec.x, vSec.y, s);
  o3=vec4(0., 0., v*sc, 0.);
}`;
  var MESH_F = 2;
  var VS_MESH = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aOcclusion; layout(location=3) in float aThick; layout(location=4) in vec3 aCol; layout(location=5) in vec3 aWP; layout(location=6) in vec3 aWN; layout(location=7) in vec2 aHz;
uniform vec2 uRes; uniform vec2 uZ;
out vec3 vN, vC, vP, vWP, vWN; out vec2 vHz; out float vZ, vO, vT;
void main(){ vN=aNrm; vWP=aWP; vWN=aWN; vHz=aHz; vP=aPos; vC=aCol; vO=aOcclusion; vT=aThick; vZ=aPos.z-uZ.x;
  gl_Position=vec4(aPos.x/uRes.x*2.-1., 1.-aPos.y/uRes.y*2., 1.-2.*(aPos.z-uZ.x)/max(uZ.y-uZ.x,1e-3)*.98-.01, 1.); }`;
  var DBG = typeof location !== "undefined" ? +(/debug=(\d+)/.exec(location.hash)?.[1] ?? 0) : 0;
  var LENS_GLSL = `float lensAz0(){ return atan(-uCo.x,uCo.z); }
float lensEl0(){ return asin(clamp(-uCo.y,-1.,1.)); }
vec3 toDir(vec2 p){
  if(uLens.w>.5){ float az=lensAz0()+(p.x-uLens.y)/uLens.x, el=lensEl0()-(p.y-uLens.z)/uLens.x;
    vec3 w=vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el)); return vec3(dot(w,uCr),dot(w,uCu),dot(w,uCo)); }
  return normalize(vec3((p.x-uLens.y)/uLens.x, -(p.y-uLens.z)/uLens.x, -1.)); }
vec2 toScreen(vec3 d){
  if(uLens.w>.5){ vec3 w=normalize(uCr*d.x+uCu*d.y+uCo*d.z); float da=atan(w.x,-w.z)-lensAz0(); da-=6.2831853*floor(da/6.2831853+.5);
    return vec2(uLens.y+uLens.x*da, uLens.z-uLens.x*(asin(clamp(w.y,-1.,1.))-lensEl0())); }
  return vec2(uLens.y+uLens.x*d.x/(-d.z), uLens.z-uLens.x*d.y/(-d.z)); }
vec2 pxPerRad(vec2 p){ return vec2(uLens.w>.5 ? uLens.x/max(cos(lensEl0()-(p.y-uLens.z)/uLens.x),1e-3) : uLens.x, uLens.x); }
`;
  var FS_MESH = `#version 300 es
precision highp float;
#define DBG ${DBG}
in vec3 vN, vC, vP, vWP, vWN; in vec2 vHz; in float vZ, vO, vT; uniform vec3 uCol, uMore, uCr, uCu, uCo, uSun, uMoonKey, uEye, uEyeUp; uniform vec4 uLens; uniform float uWorld; uniform vec2 uClear; uniform float uOwn;
${CLOUD_FIELD}
${LENS_GLSL}
// uClear: a face that shows nothing (front, back) writes nothing, so it hides nothing behind it
 // uOwn: colour per vertex // uMore: its warmth, brightness and halo, as a drop writes them
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){ float v=${MESH_F}.;
  // a mesh with a place in the world: its page normal is the real normal turned by the camera's axes, its distance the real one from
  // the eye, and its light's visibility the key's elevation against the land's horizon toward the key's bearing (soft over about a degree: the sun's disc and the ridge's own roughness)
  vec3 nP=vN; float dist=vZ, kv=0.;
  if(uWorld>.5){ vec3 wn=normalize(vWN); /* a crease: where the smooth vertex normal leans well off this triangle's own face, shade the face, so the two sides split at the triangle and not across it */ vec3 gn=cross(dFdx(vWP),dFdy(vWP)); if(dot(gn,gn)>1e-12){ gn=normalize(gn); if(dot(gn,wn)<0.) gn=-gn; wn=normalize(mix(gn,wn,smoothstep(.9,.985,dot(gn,wn)))); } nP=vec3(dot(wn,uCr),dot(wn,uCu),dot(wn,uCo)); dist=length(vWP-uEye)*1e-3;
    vec3 src=uSun.y>-.026 ? uSun : uMoonKey; float el=asin(clamp(src.y,-1.,1.)), hz=(src.x*.6+src.z*.8)>0. ? vHz.x : vHz.y;
    float cs0=uSun.y>-.026 ? cloudShade(vWP,src,2.*length(fwidth(vWP.xz))) : 1.; /* the moon's key is not shadowed by the deck: a drop never was (its moon is no real direction), and one light reads the same on a mesh */ /* no shadow edge sharper than 2 texels of ground */ float rg=.05+.95*smoothstep(-.03,.10,el-hz); if(DBG==10) cs0=1.; if(DBG==11) rg=1.; kv=vis(rg,0.,cs0); // the deck takes the key (what it takes comes back as the dome's light, below)
    kv=max(kv,.03); } // g2v reads a visibility under .025 as 'this surface has no key' and lights it in full: a deep shadow must stay a shadow
  vec3 ray=uLens.x>0. ? toDir(vP.xy) : vec3(0.,0.,-1.); bool bk=uWorld<.5 && dot(nP,ray)>0.; // a face is a back face when the eye is behind it: by the ray to it, not by the normal's z (a camera inside a sphere sees its inside, whose outward normals face the near side too)
   if((bk?uClear.y:uClear.x)>.5) discard; vec3 n=normalize(nP); if(bk) n=normalize(vec3(n.xy,.02));
  o0=vec4(v, v*mix(uCol, vC, uOwn)); if(DBG==12) o0=vec4(v, v*vec3(clamp(kv,0.,1.))); if(DBG==13) o0=vec4(v, v*vec3(clamp(vWP.y/40.,0.,1.), clamp(-vWP.y/40.,0.,1.), 0.)); o1=vec4(v, v*uMore); float wf=float(uWorld>.5 && nP.z<0.); // the world flag also rides on o3's weight: an antialiased pixel averages that to a share, which the bits in o2.w would not survive
  o2=vec4(v*vO, v*vT, v, v*(float(bk)+2.*float(uWorld<.5 && nP.z<0.)+4.*wf+.45*kv)); o3=v*(1.+wf)*vec4(normalize(nP).xy, dist, 1.); }`;
  var VS_FULL = `#version 300 es
out vec2 vUv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1., 0., 1.); }`;
  var FS_CONTOUR = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSource;
uniform ivec4 uBox;
uniform int uStep;
out vec4 o;
bool has(ivec2 p){ return texelFetch(uSource,p,0).w>.5; }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  o=vec4(-1.);
  if(uStep==0){
    bool inShape=has(p);
    for(int i=0;i<4;i++){
      ivec2 d=i<2 ? ivec2(2*i-1,0) : ivec2(0,2*i-5);
      ivec2 q=p+d;
      if(any(lessThan(q,uBox.xy))||any(greaterThanEqual(q,uBox.zw))) continue;
      if(has(q)!=inShape){ o=vec4(vec2(p)+.5*vec2(d),vec2(inShape?p:q)); break; }
    }
  } else {
    float best=1e20;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      ivec2 q=p+ivec2(x,y)*uStep;
      if(any(lessThan(q,uBox.xy))||any(greaterThanEqual(q,uBox.zw))) continue;
      vec4 c=texelFetch(uSource,q,0);
      if(c.z<0.) continue;
      vec2 d=c.xy-vec2(p); float d2=dot(d,d);
      if(d2<best){ best=d2; o=c; }
    }
  }
}`;
  var FS_SURFACE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uContour, uSurface;
uniform vec2 uPixels; // CSS pixels per texel
uniform float uRetreat, uWidth;
uniform vec3 uColour;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 m=texelFetch(uSurface,p,0), edge=texelFetch(uContour,p,0);
  bool inside=m.w>.5;
  vec2 ray=(vec2(p)-edge.xy)*uPixels;
  float span=length(ray);
  float d=edge.z<0. ? (inside?1e4:-1e4) : (inside?span:-span);
  float margin=d-uRetreat;
  float f=clamp(1.+margin/uWidth,0.,2.);
  if(f>0. && !inside) m=texelFetch(uSurface,ivec2(edge.zw),0);
  vec2 normal=m.xy/max(m.w,1e-4);
  if(edge.z>=0. && span>1e-4){
    vec2 outward=ray/span*(inside?-1.:1.);
    normal=mix(normal,.78*outward,.42*(1.-smoothstep(0.,uWidth,margin)));
  }
  o0=vec4(f,f*uColour);
  o1=vec4(f,0.,0.,0.);
  o2=vec4(0.,0.,f,0.);
  o3=vec4(f*normal,f*m.z/max(m.w,1e-4),f);
}`;
  var F0 = 0.04;
  var FRESNEL_POWER = 2;
  var REFLECT = 1.2;
  var GLINT = 0.5;
  var GLOSS = 120;
  var EXPOSURE = 0.85;
  var SUN_RADIANCE = 14700;
  var SUN_SET = -0.026;
  var {
    SIGMA: SSS_SIGMA,
    TINT: SSS_TINT,
    THICK: SSS_THICK,
    STEPS: SSS_STEPS,
    REACH: SSS_REACH,
    TAIL: SSS_TAIL,
    SPLIT: SSS_SPLIT,
    GAIN: SSS_GAIN,
    GRAZE: SSS_GRAZE,
    BACK: SSS_BACK,
    FLOOR: SSS_FLOOR,
    BEHIND: SSS_BEHIND,
    G: SSS_G,
    BOOST: SSS_BOOST
  } = SSS;
  var FALL = "float fall(float u){ return u>=1. ? 0. : pow(1.-max(u,0.), 1.5); }";
  var ADD = `vec4 added(vec3 c, float a, vec3 g){
  vec3 need=c*a/max(vec3(1e-3), 1.-g);
  float al=clamp(max(need.r, max(need.g, need.b)), 0., 1.);
  return vec4(min(g*al+c*a, vec3(al)), al); }`;
  var SURF_LIGHT = 2.2;
  var STAR_LIGHT = 0.2;
  var MOON_SHARE = 25e-7;
  var STAR_RAD = 3e-5;
  var SKY_GLOW = 3e-8;
  var PURKINJE = 0.7;
  var DARK_LIFT = 0.3;
  var SHADE_N = 256;
  var AV_W = 128;
  var AV_H = 64;
  var AV_D = 32;
  var SK_W = 256;
  var SK_H = 128;
  var AV_FAR = 2e4;
  var AV_D0 = 2;
  var AV_L = Math.log(1 + AV_FAR / AV_D0);
  var AIR_HEAD = `
uniform vec3 uCam, uCr, uCu, uCo, uSun; uniform vec4 uMoon; uniform vec4 uAP; uniform vec2 uRad; uniform float uE; // uRad: 1 when the radiance buffer is drawn, the exposure; uE: the light on a level surface at the eye
#define PI 3.14159265 // the camera and its axes, the sun's direction; range, dust, sun strength, 1 the eye / 2 the overview
uniform vec3 uEye, uEyeUp; // the eye: its place in the world (m) and the planet's up there
const float KC=10., RPL=6371000., HTOP=100000.;
// the sun's height above the point's own horizon (which dips below level by acos(R/r)), against a penumbra the sun's width (.0046 rad): one formula, continuous through the sun at the level
float sunAbove(float cz, float r){ return smoothstep(-.0046,.0046,asin(clamp(cz,-1.,1.))+acos(clamp(RPL/r,0.,1.))); }
float eyeDip(){ float h=dot(uEye,uEyeUp); return -atan(sqrt(h*(2.*RPL+h))/RPL); } // the horizon's elevation at the eye's height
// the sun's and moon's discs as drawn: 3 degrees across (radius in radians), larger than their true 0.53, as they look to the eye
// beside a land drawn nearer than it is; their light, shadows and glow keep the true size
const float DISC=.02618;
`;
  var AIR_MARCH = `${AIR_GLSL}
// Earth's air along a real ray from the eye (Hillaire 2020: Rayleigh, Mie, ozone, the sun's transmittance and the multiple scattering
// from tables, the ridges' shadow in the air). w: the direction; dist: the real distance of the surface that stops it, or negative for
// the sky (the ray runs to the top of the air, or to the curved ground if it points below the horizon).
// S: the light scattered in; T: the share that crosses; Ts: the sun's share that reaches the end; G: 1 where the ray ends on the ground.
// two: a second light (the moon's) is scattered in the same steps, into S2 (the extinction, the steps and T are the air's, not the light's)
void airMarch(vec3 sun, float gm, bool moon, bool two, vec3 sun2, out vec3 S2, vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  S2=vec3(0.); S=vec3(0.); T=vec3(1.); Ts=vec3(1.); G=0.;
  float EH=dot(uEye,uEyeUp), wy=dot(w,uEyeUp), sy=dot(sun,uEyeUp), sy2=dot(sun2,uEyeUp);
  float Ro=RPL+EH, c0=EH*(2.*RPL+EH), b=Ro*wy, wxz=max(dot(w,w)-wy*wy,0.);
  float dT=(RPL+HTOP)*(RPL+HTOP)-Ro*Ro*wxz, tout=-b+sqrt(max(dT,0.));
  float dG=RPL*RPL-Ro*Ro*wxz;
  if(b<0. && dG>=0.){ float tg=-b-sqrt(dG); if(tg>0. && tg<tout){ tout=tg; G=1.; } }
  if(dist>0. && dist<tout){ tout=dist; G=0.; }
  if(tout<=0.) return;
  int N=tout<100. ? 4 : (tout<1500. ? 8 : 16); // a short ray crosses air of one density: fewer steps
  vec3 od=vec3(0.), sum=vec3(0.);
  float ta=0., cs=dot(w,sun), phR=.0597*(1.+cs*cs);
  float phM=.1193*(1.-gm*gm)/(2.+gm*gm)*(1.+cs*cs)/pow(1.+gm*gm-2.*gm*cs,1.5); // Cornette-Shanks; gm the dust's forward peak
  float cs2=dot(w,sun2), phR2=.0597*(1.+cs2*cs2), phM2=.05965*(1.+cs2*cs2); // the moon: gm 0
  vec3 sum2=vec3(0.);
  for(int i=0;i<16;i++){ if(i>=N) break;
    float tb=tout*pow(float(i+1)/float(N),3.), tm=.5*(ta+tb), len=tb-ta;
    float X=c0+2.*b*tm+tm*tm, ql=sqrt(RPL*RPL+X), h=max(X/(ql+RPL),0.);
    float cz=(Ro*sy+tm*cs)/ql;
    float lit=sunAbove(cz,ql); // the planet's shadow, with a penumbra the sun's width, as in air.ts
    float dR=exp(-h/HR)*len, dM=exp(-h/HM)*len*uAP.y;
    vec3 ext=BR*dR+vec3(MEX)*dM+BO*ozone(h)*len;
    vec3 tv=exp(-(od+.5*ext));
    vec3 sct=BR*dR+vec3(MSC)*dM;
    float vis=lit*((dist<0. && wy<0.) ? 1. : ridgeVis(uEye+w*tm, sun, moon)); // the sky table's rays that end on the ground are never seen as air: they read no ridge
    vec3 ts=trans(RPL+h,min(cz,1.))*vis;
    sum+=tv*(ts*(BR*dR*phR+vec3(MSC)*dM*phM)+multi(h,cz)*sct);
    if(two){ float cz2=(Ro*sy2+tm*cs2)/ql;
      float lit2=sunAbove(cz2,ql);
      float vis2=lit2*((dist<0. && wy<0.) ? 1. : ridgeVis(uEye+w*tm, sun2, true));
      vec3 ts2=trans(RPL+h,min(cz2,1.))*vis2;
      sum2+=tv*(ts2*(BR*dR*phR2+vec3(MSC)*dM*phM2)+multi(h,cz2)*sct); }
    od+=ext; ta=tb;
  }
  S=uAP.z*sum; S2=uAP.z*sum2; T=exp(-od);
  { float X=c0+2.*b*tout+tout*tout, ql=sqrt(RPL*RPL+X); float hh=max(X/(ql+RPL),0.); float cz=(Ro*sy+tout*cs)/ql; // the sun's light at the end reddens as it climbs through the air
    Ts=sunAbove(cz,ql)*trans(RPL+hh,min(cz,1.)); }
}
void airAlong(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){ vec3 S2; airMarch(uSun,GM,false,false,uSun,S2,w,dist,S,T,Ts,G); }
// the radiance buffer's air: the sun's light and, when it is below the sky, the moon's (its share of the sun's) scattered in
void airAll(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  float wm=(uMoon.w>0. && uMoon.y>-.3) ? 1.-smoothstep(-.12,-.06,uSun.y) : 0.; // no march for the moon while the sun's light is millions of times the moon's, or the moon is well below the horizon
  // (the moon is a plain disc: gm 0, no forward glow) its light fades in as the sun's gets small beside it; one march, two lights
  vec3 S2; airMarch(uSun,GM,false,wm>0.,uMoon.xyz,S2,w,dist,S,T,Ts,G); S+=wm*${MOON_SHARE.toExponential(1)}*uMoon.w*S2; }
`;
  var AIR_TAIL = `vec3 airRay(vec3 v){ return normalize(uCr*v.x+uCu*v.y+uCo*v.z); }
// a surface at the compressed point P: its real distance from the eye (the compression undone) and the direction there
float realDist(vec3 P, out vec3 dir){ vec3 d=P-uEye; float r=max(length(d),1e-4); dir=d/r; return KC*(exp(min(r/KC,18.))-1.); }`;
  var AIR_LOOK = `
// the air in eye directions, built on the GPU once for each light (buildAir): the light scattered in and the share that crosses, at a
// direction and a real distance, or to the top of the air (the sky). The elevation is centred on the eye's own horizon, the distance
// is log-spaced from the eye to AV_FAR.
precision highp sampler3D;
uniform sampler3D uAV, uAVT; uniform sampler2D uSK, uSKT, uSKS;
const float AVL=${AV_L.toFixed(6)}, AVD0=${AV_D0.toFixed(1)}, AVN=${AV_D.toFixed(1)};
vec4 lin3(sampler3D t, vec3 q){ ivec3 n=textureSize(t,0); vec3 x=q*vec3(n)-.5; ivec3 i=ivec3(floor(x)); vec3 f=x-vec3(i); vec4 r=vec4(0.);
  for(int c=0;c<8;c++){ ivec3 d=ivec3(c&1,(c>>1)&1,(c>>2)&1); ivec3 j=i+d; j.x=(j.x+n.x)%n.x; j=clamp(j,ivec3(0,0,0),n-1); j.x=(i.x+d.x+n.x)%n.x;
    vec3 wt=mix(1.-f,f,vec3(d)); r+=texelFetch(t,j,0)*(wt.x*wt.y*wt.z); } return r; }
vec4 lin2(sampler2D t, vec2 q){ ivec2 n=textureSize(t,0); vec2 x=q*vec2(n)-.5; ivec2 i=ivec2(floor(x)); vec2 f=x-vec2(i); vec4 r=vec4(0.);
  for(int c=0;c<4;c++){ ivec2 d=ivec2(c&1,c>>1); ivec2 j=i+d; j.x=(j.x+n.x)%n.x; j.y=clamp(j.y,0,n.y-1); vec2 wt=mix(1.-f,f,vec2(d)); r+=texelFetch(t,j,0)*(wt.x*wt.y); } return r; }
vec2 airUV(vec3 w){ float d=asin(clamp(w.y,-1.,1.))-eyeDip(); return vec2((abs(w.x)+abs(w.z)<1e-9 ? 0. : atan(w.x,w.z))*(.5/PI)+.5, .5+.5*sign(d)*sqrt(abs(d)/(PI/2.-eyeDip()))); }
void airSky(vec3 w, out vec3 S, out vec3 T, out vec3 Ts, out float G){ vec2 q=airUV(w); vec4 a=lin2(uSK,q); S=a.rgb; G=a.a; T=lin2(uSKT,q).rgb; Ts=lin2(uSKS,q).rgb; }
void airLook(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  Ts=vec3(1.); G=0.;
  if(dist<0.){ airSky(w,S,T,Ts,G); return; }
  float k=min(log(1.+dist/AVD0)/AVL,1.)*(AVN-1.)/AVN+.5/AVN;
  vec2 q=airUV(w); S=lin3(uAV,vec3(q,k)).rgb; T=lin3(uAVT,vec3(q,k)).rgb; }
`;
  var AIR = AIR_HEAD + AIR_MARCH + AIR_TAIL;
  var AIR_READ = AIR_HEAD + AIR_LOOK + AIR_TAIL;
  var FS_INK = `#version 300 es
precision highp float;
#define DBG ${DBG}
in vec2 vUv;
${AIR_READ}
${RIDGE_GLSL}
${CLOUD_FIELD}
${cloudSky(MOON_SHARE, `${SKY_GLOW.toExponential(1)}*vec3(.5,.7,1.)`)}
uniform float uAZ, uBeyond;
// the ink buffer's glow levels (mip 1) are filled only for a glowing field: a plain read must stay on level 0, or a texel density near 1 a px blends in the empty level
vec4 tex0(sampler2D s, vec2 q){ return textureLod(s, q, 0.); }
uniform sampler2D uF0, uF1, uF2, uF3, uRel; uniform vec2 uRes, uTexel, uSpan; uniform float uDepth, uFade, uSoft, uNight, uAmb, uView, uShape;
uniform vec3 uHorizon, uLight, uEdgeInk, uKeyC; uniform float uLightA; uniform vec4 uAC; // uAC: the flat dome's colour (brightest channel 1) and whether the page set one of its own
// sheen, (unused), the thing's number; terms: source curve at width / period axis amount toward-set / toward
uniform vec4 uDrawn, uDrawnB; uniform vec3 uMat; uniform vec4 uBox; uniform int uPN; uniform vec4 uPatA[4], uPatB[4], uPatC[4];
uniform vec2 uLine; // opacity, translucency, glow, coloured (a contrast colour is never lit); outline, coloured
uniform int uN; uniform vec4 uL[${LIGHTS}]; uniform vec2 uLs[${LIGHTS}];
uniform vec4 uShadow;
uniform float uHard, uRaster; // uRaster: its edge is where triangles end (a solid mesh), not a field's contour
uniform vec3 uSurface; // depth bias and reach in CSS px, followed by the height used to scale the shade
uniform vec4 uLens, uKey, uTint; // light direction and strength; transmitted colour and whether it is set
layout(location=0) out vec4 o; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
// every read of the ink buffer stays in this scene's part of it (other scenes' ink, or nothing, lies past it), as the
// texture's own edge clamps at the other two sides
vec4 f0(vec2 q){ return tex0(uF0, clamp(q, .5*uTexel, uSpan-.5*uTexel)); }
float lum(vec3 c){ return dot(c, vec3(${LUMA.join(",")})); }
vec3 tint(vec3 c){ return mix(c/max(max(c.r,max(c.g,c.b)),1e-3), vec3(1.), .25); }
float vh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(vh(i),vh(i+vec2(1.,0.)),f.x), mix(vh(i+vec2(0.,1.)),vh(i+vec2(1.,1.)),f.x), f.y); }
// one pattern term's value, 0..1, at a place of the surface
// the share of a pixel's mesh samples whose page normal leans from the camera (o3's weight carries it: 1 each, 2 where flagged)
float g2w(vec2 uq){ vec2 c=clamp(uq,.5*uTexel,uSpan-.5*uTexel); return clamp(tex0(uF3,c).w/max(tex0(uF2,c).z,1e-4)-1.,0.,1.); }
float g2f(vec2 uq){ vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); float w=g2w(uq); return floor(g.w/max(g.z,1e-4)-4.*w+.5)+4.*step(.5,w); } // the mesh's face flags: 1 back, 2 its outward normal faces away, 4 a place in the world whose page normal leans from the camera
float g2b(vec2 uq){ return mod(g2f(uq),2.); }
// a world mesh's visibility of its key (only a mesh writes one: the mean of drops' and pieces' flags where they overlap is not), or -1 for a surface that has none
float g2v(vec2 uq){ vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); float r=g.w/max(g.z,1e-4)-4.*g2w(uq); float fr=(r-floor(r+.5))/.45;
  return (fr>.025 && tex0(uF3,clamp(uq,.5*uTexel,uSpan-.5*uTexel)).w>.35) ? clamp((fr-.05)/.95,0.,1.) : -1.; }
float patV(int k, vec2 uq){
  vec2 pp=vec2(uq.x/uSpan.x, 1.-uq.y/uSpan.y)*uRes, rest=(pp-uBox.xy)/max(uBox.zw,vec2(1.));
  float sc=uPatA[k].x, per=uPatB[k].x, src;
  if(sc<.5){
    vec2 q=per>0. ? rest/per+uMat.z*37. : (uq/uSpan)*uRes*.5+uMat.z*37.;
    src=(vnoise(q)+.6*vnoise(q*2.3+11.))/1.6;
  } else {
    vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel));
    if(sc<1.5) src=g.x/max(g.z,1e-4);
    else if(sc<2.5) src=g.z>0. ? clamp(g.y/max(g.z,1e-4),0.,1.) : clamp(inversesqrt(max(f0(uq).x,1.)),0.,1.);
    else if(sc<3.5) src=rest.x;
    else { // up: how much the surface faces up in the world, (1+cos)/2 of the angle between its outward normal and world up
      vec4 g3=tex0(uF3,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); vec2 nx=g3.xy/max(g3.w,1e-4); float nz=sqrt(max(0.,1.-dot(nx,nx)))*(g2f(uq)>1.5?-1.:1.);
      src=.5+.5*dot(vec3(nx.x,-nx.y,nz),vec3(dot(uEyeUp,uCr),dot(uEyeUp,uCu),dot(uEyeUp,uCo))); }
    if(per>0.) src=mod(src,per);
  }
  float at=uPatA[k].z, w=max(uPatA[k].w,1e-3);
  return uPatA[k].y<.5 ? exp(-pow((src-at)/w,2.)) : smoothstep(at-w,at+w,src);
}
// Depth-based translucency: the distance light has travelled inside the matter to reach this point. From the point, march
// toward the light L (x right, y up, z toward the viewer) through the thing's own coverage; the body is a slab of half-thickness H0
// (px). The march starts on the midplane where the light crosses the body, on the face where it comes straight in or goes
// straight out (z0 = H0 |L.z|), and ends where it leaves by a face (the slab) or by the margin (the coverage).
// past the frame the march has left the body: a clamped edge texel would read as more of it, and cut a seam where a limb crosses the edge;
// an explicit level, since the march runs in divergent flow
float coverIn(vec2 q){ if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,uSpan))) return 0.;
  return smoothstep(.9,1.3,textureLod(uF0, clamp(q, .5*uTexel, uSpan-.5*uTexel), 0.).x); }
vec3 through(vec3 sig, float d){ return ${(1 - SSS_TAIL).toFixed(2)}*exp(-sig*d)+${SSS_TAIL.toFixed(2)}*exp(-.25*sig*d); }
float KNEE(float t){ return t<.2 ? t : .2+.8*(t-.2); }
float pathIn(vec2 uv, vec3 L, float H0, float jit, float size){
  vec2 px=uSpan/uRes; float ds=${SSS_REACH.toFixed(1)}*size/${SSS_STEPS.toFixed(1)};
  float sz=H0*(1.-L.z)/length(vec2(L.z,${SSS_GRAZE.toFixed(2)})), d=0.;
  for(int k=0;k<${SSS_STEPS};k++){ float s=(float(k)+jit)*ds; float w=clamp((sz-s)/ds,0.,1.);
    d+=ds*w*coverIn(uv+L.xy*s*px); }
  return d/size;
}
// Forward scattering: light passing through translucent matter mostly keeps its direction, so the viewer sees the glow gathered where
// the light sits behind. Henyey-Greenstein on the angle between the view ray and the direction toward the light, scaled from 0 (the
// light straight in front, where nothing comes forward) to 1 (straight behind); the transmitted light is 1 + BOOST of that.
float hg(float c){ float g=${SSS_G.toFixed(2)}; return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5); }
float fwd(vec3 D, vec3 W){ float lo=hg(-1.), hi=hg(1.); return 1.+${SSS_BOOST.toFixed(2)}*(hg(clamp(dot(D,W),-1.,1.))-lo)/(hi-lo); }
// the view ray through a pixel, in the camera's axes (x right, y up, z toward the camera): from the lens the scene is drawn through (focal length
// and centre in CSS px, uLens). With no lens named, the frame is taken as a wide view (x, and y over 1.6, are the direction's x and y),
// which the light board's translucency is tuned to. The light's angle to it is how far the pixel is from the light's disc.
${LENS_GLSL}
// the ray's length from the depth a drop or mesh wrote (ray distance in equirectangular; along the axis, then to the ray, in rectilinear)
float rayDist(vec3 w, float zd){ float d=uAP.x-zd*uAP.x/uLens.x; return uLens.w>.5 ? d : d/max(-dot(w,uCo),1e-3); }
vec3 viewRay(vec2 p){ if(uLens.x>0.) return toDir(p);
  vec2 q=vec2(2.*(p.x/uRes.x-.5), 2.*(.5-p.y/uRes.y)/1.6); return normalize(vec3(q,-sqrt(max(1.-dot(q,q),.04)))); }
float thick(float F){ return F<=1. ? 0. : (F-1.)/(F+1.); }
float hgt(float F){ return F<=1. ? 0. : 1.-inversesqrt(F); }
// Front depth in CSS pixels and whether there is a surface here. A triangle writes its own depth; the field has height.
vec2 surfaceAt(vec2 uv){
  vec4 data=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  if(data.w>.5) return vec2(data.z/data.w,1.);
  float field=f0(uv).x;
  return vec2(hgt(field)*${SLOPE.toFixed(1)}, step(1.,field));
}
// a light behind, as tissue feels it: smooth all the way in (no core, no ring), so the light's own shape never shows
// through (the vegetation study's glowS)
float glowS(float d){ return d>=1. ? 0. : .95*exp(-4.2*d)*(1.-d*d); }
${FALL}
${ADD}
// the light from the whole sky, by the normal N (page space), as the colour that, lit as the key is, reads as the dome's radiance. A page with no sky has a flat dome: its colour
// (uAC) and amount (uAmb), the same in every direction.
vec3 ambient(vec3 N, bool sky){
  if(!sky) return uAC.rgb*uAmb;
  vec3 wn=normalize(N.x*uCr+N.y*uCu+N.z*uCo); vec3 Sz,Tz,Tsz,Sh,Th,Tsh; float Gz,Gh; airSky(uEyeUp,Sz,Tz,Tsz,Gz); airSky(normalize(vec3(uSun.x,.25,uSun.z)),Sh,Th,Tsh,Gh);
  // csk is the direct share of the key; a deck scatters a quarter of what it takes through as grey dome light (the rest it absorbs)
  float csk=cloudShade(uEye,uSun.y>${SUN_SET} ? uSun : uMoon.xyz); vec3 dome=(.5*Sz+.5*Sh)*(1.+.25*(1.-csk)*min((1.-uAmb)/max(uAmb,.05),4.)); dome=mix(dome,vec3(dot(dome,vec3(.3,.59,.11))),.85*(1.-csk));
  return pow(max(dome*(.5+.5*wn.y)*PI/max(uE,1e-9),vec3(0.)),vec3(1./2.2))/${EXPOSURE.toFixed(2)}; }
void main(){
  // the scene's part of the ink buffer is its lower-left uSpan; its top row is the page's top
  vec2 uv=vUv*uSpan, p=vec2(vUv.x, 1.-vUv.y)*uRes, tp=uTexel*uRes/uSpan; // tp: CSS px a texel
  vec4 a=f0(uv), b=tex0(uF1,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float F=a.x; vec3 dA=vec3(0.), dB=vec3(0.), dC=vec3(0.), dD=vec3(0.);
  // where its surface faces away from the eye, its back face's axes show (a mesh and a turned-over stroke alike)
  vec4 dr=mix(uDrawn,uDrawnB,g2b(uv));
  float Fs=0.; // nearer ink takes light from what is behind it: the field a little away from the light, softened
  if(uShadow.z>0.){ for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) Fs+=min(2.,f0( uv+(uShadow.xy+vec2(i,j)*uShadow.w*1.67)*uTexel).x); Fs/=9.; }
  float sa=uShadow.z*dr.w*smoothstep(.15,1.2,Fs);
  if(F<.12 && sa<.002 && dr.z<=0.) discard;
  // the soft edge (LO..HI of the field), never wider than about 1.5 px on screen, so a large drop is as crisp as a small one
  float gF=length(vec2(f0(uv+vec2(uTexel.x,0.)).x-f0(uv-vec2(uTexel.x,0.)).x, f0(uv+vec2(0.,uTexel.y)).x-f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp.x);
  float lo=1.-min(${(1 - LO).toFixed(2)}, .75*gF)-.5*uSoft, hi=1.+min(${(HI - 1).toFixed(2)}, .75*gF)+uSoft;
  float rim=smoothstep(.12,lo,F);
  vec3 col=a.yzw/max(F,1e-4); float wt=b.x/max(F,1e-4), warm=b.y/max(F,1e-4), bright=b.z/max(F,1e-4), halo=b.w/max(F,1e-4);
  // a hard edge is cut at the screen's own pixels: the field there is a distance, linear across the edge
  float full=mix(smoothstep(lo,hi,F), clamp((F-1.)/max(fwidth(F),1e-4)+.5,0.,1.), uHard)*min(1.,wt);
  // a mesh's edge is where its triangles end, rasterised in the ink buffer's texels: its coverage is smoothed over a
  // texel round each pixel (the explorer's 3 × 3 tap), so the edge is soft and even, not stepped
  float edgeD=(F-1.)/max(gF,1e-3); // the surface record's distance to its edge, in px (a field's: its contour's slope)
  if(uRaster>.5){ float gc=0.; for(int k=0;k<9;k++){ vec2 q=vec2(float(k-(k/3)*3-1),float(k/3-1));
      gc+=min(1.,f0(uv+q*uTexel*1.1).x/${MESH_F}.)*(k==4?.25:(k-(k/2)*2==1?.125:.0625)); }
    full=smoothstep(.12,.88,gc); }
  // its outline, about 2 px inside its edge, is drawn as its material asks; its fill hides what is behind as much as its opacity
  // (only near the edge, where the field is thin: inside, where drops overlap, the field is steep but no edge)
  float line=(1.-smoothstep(1.4,2.6,edgeD))*(1.-smoothstep(1.6,2.6,F));
  if(uRaster>.5){
    vec2 px=2.*uSpan/uRes;
    float inside=min(min(f0(uv+vec2(px.x,0.)).x,f0(uv-vec2(px.x,0.)).x),
                     min(f0(uv+vec2(0.,px.y)).x,f0(uv-vec2(0.,px.y)).x));
    edgeD=2.*clamp(inside/${MESH_F}.,0.,1.);
    line=uLine.x>0. ? 1.-smoothstep(.25,${MESH_F}.,inside) : line;
  }
  float cov=full*max(line*uLine.x,dr.x);
  // the light it gives: its warmth and its material's glow add; a glow is its own hue, or the palette's light if uncoloured
  float glow=dr.z, give=clamp(warm+glow,0.,1.);
  float t=thick(F);
  float gx=(hgt(f0(uv+vec2(uTexel.x,0.)).x)-hgt(f0(uv-vec2(uTexel.x,0.)).x))/(2.*tp.x);
  float gy=-(hgt(f0(uv+vec2(0.,uTexel.y)).x)-hgt(f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp.y);
  vec3 n=normalize(vec3(-gx*${SLOPE.toFixed(1)},-gy*${SLOPE.toFixed(1)},1.));
  // Soft ink is a mound (a bead of mercury): a drop's field is q/r², so 1/√F is how far out its radius a point lies, and a sphere
  // there leans that far to the side. The lean points down the field's slope; where the slope fails (the saddle between drops
  // that merge, a drop's top) the mound lies flat. A hard edge (a stroke's distance) and a mesh keep the slope above.
  { vec2 gv=vec2(f0(uv+vec2(uTexel.x,0.)).x-f0(uv-vec2(uTexel.x,0.)).x, -(f0(uv+vec2(0.,uTexel.y)).x-f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp);
    vec2 lean=-gv/sqrt(dot(gv,gv)+${(MOUND_FLAT * MOUND_FLAT).toFixed(5)}*F*F)*inversesqrt(max(F,1.));
    vec3 nm=vec3(lean, sqrt(max(0.,1.-dot(lean,lean))));
    n=mix(n, nm, 1.-uHard);
    // A hard stroke is a long mound too: its field is 1 at the edge, rising linearly in to the centre line, so how far out
    // from the centre a point lies is 1-(F-1)/HARD_IN, and a round profile there leans that far, down the field's slope.
    float off=clamp(1.-(F-1.)/${HARD_IN.toFixed(1)}, 0., .96);
    vec2 lh=-gv/max(length(gv),1e-4)*off;
    // a folded stroke (a leaf): a slight valley down the midrib, each half arching up and out, the margin turning down
    float lf=.95*pow(off,1.6)-.3*(1.-smoothstep(0.,.4,off));
    vec2 lhf=-gv/max(length(gv),1e-4)*lf;
    float sec=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4); // this stroke's cross-section: 1 folded, -1 grooved
    lh=mix(mix(lh, lhf, clamp(sec,0.,1.)), -.8*lh, clamp(-sec,0.,1.));
    vec3 nh=vec3(lh, sqrt(max(0.,1.-dot(lh,lh))));
    n=mix(n, nh, uHard); }
  // a raised stroke's tilt (a vein): added to the surface it lies on, in the same frame as the lean above
  // (a raised stroke, a vein: no ink of its own, so no edge; the layer holds how far out across its width a point lies, the nearest
  // stroke's. The surface rises there as a raised cosine: it leans outward by the profile's slope, and takes a paler tint.)
  { vec2 rc=clamp(uv,.5*uTexel,uSpan-.5*uTexel); vec2 rd=1.5*uTexel;
    vec4 r0=texture(uRel,rc);
    if(r0.x<${BULGE_REACH.toFixed(1)}){
      vec2 rg=vec2(texture(uRel,rc+vec2(rd.x,0.)).x-texture(uRel,rc-vec2(rd.x,0.)).x, texture(uRel,rc+vec2(0.,rd.y)).x-texture(uRel,rc-vec2(0.,rd.y)).x);
      vec2 outward=rg/max(length(rg),1e-4)*smoothstep(0.,.08,length(rg));
      // a vein lies in a groove (the surface falls toward it), and the panel between veins bulges: it rises with distance from the nearest vein and settles flat midway
      float xr=min(r0.x,1.), prof=.5+.5*cos(PI*xr);
      float tb=clamp((r0.x-${RELIEF_REACH.toFixed(1)})/${(BULGE_REACH - RELIEF_REACH).toFixed(1)},0.,1.);
      float rise=${RIDGE.toFixed(2)}*sin(PI*xr)*step(r0.x,${RELIEF_REACH.toFixed(1)})+${BULGE.toFixed(2)}*sin(PI*tb);
      n=normalize(vec3(n.xy-outward*rise, n.z));
      if(r0.x<${RELIEF_REACH.toFixed(1)}) col=mix(col, mix(col,vec3(1.),.5), .45*prof); }
  }
  float vein=0.; // how far a raised stroke (a vein) is here: it stands darker against light from behind
  { vec2 rc=clamp(uv,.5*uTexel,uSpan-.5*uTexel); float r0=texture(uRel,rc).x; vein=r0<${RELIEF_REACH.toFixed(1)} ? .5+.5*cos(PI*min(r0,1.)) : 0.; }
  // a surface that knows its normal (a mesh) gives it here (x right, y up); the field's own slope is for drops and strokes
  vec4 g3=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float meshed=smoothstep(.35,1.6,g3.w);
  float mound=(1.-uHard)*(1.-meshed); // how much of this is a mound of ink: it takes light and shade more fully
  vec2 nxy=g3.xy/max(g3.w,1e-4); vec3 Nm=vec3(nxy, sqrt(max(0.,1.-dot(nxy,nxy)))*(g2f(uv)>3.5?-1.:1.)); /* a place in the world keeps the sign of its page z: a slope leaning from the camera is not the one leaning toward it, and a turn changes which is which */ if(g2b(uv)>.5) Nm=normalize(vec3(nxy,.02)); // a back face shades as edge-on
  // In the same depth units for every surface, take off the local slope so a smooth surface does not shade itself.
  float sh=0., ksh=0., ao=0.;
  float key=uKey.w*dr.w; float kS=uRad.x>.5 ? 1.-uAmb : 1.; float mvis=g2v(uv); // in the air the key counts by its share of the light, so a key with none draws nothing and its direction may change unseen
  // one route for every thing: vis takes the ridge (a mesh's horizon map, which already holds the deck), the ink's shadow (below) and the deck (cloudShade, which takes the key and gives back DECK_KEEP of it as dome light); one that does not apply is 1
  float ridgeV=mvis>=0. ? mvis : 1.;
  float deckV=1.;
  if(mvis<0. && uRad.x>.5){ // a drop is in the world: its point is the view ray to its depth, as the air march reads it; the deck reads the key there, as a mesh does
    vec3 srcD=uSun.y>${SUN_SET} ? uSun : uMoon.xyz; vec3 Pd=uEye;
    if(g3.w>.5 && uLens.x>0.){ vec3 wd=airRay(viewRay(p)); float zd=g3.z/g3.w+uAZ; Pd=uCam+wd*rayDist(wd,zd); }
    deckV=cloudShade(Pd,srcD); ridgeV=ridgeVis(Pd,srcD,!(uSun.y>${SUN_SET})); }
  key*=vis(ridgeV,0.,deckV);
  // ambient occlusion: once a scene sets ambient or adds a light, ambient reaches less of what nearby surfaces enclose
  // in the air the enclosure fades in as the ambient's share falls away from all of the light (a switch at one share showed as a step)
  float aoW=uN>0 ? 1. : (uRad.x>.5 ? 1.-smoothstep(.9,1.,uAmb) : float(uAmb<.999));
  bool aoOn=aoW>0.;
  if((key>0. || aoOn) && F>=1.){
    float z=surfaceAt(uv).x;
    vec2 px=uSpan/uRes;
    float za=surfaceAt(uv+vec2(4.,0.)*px).x, zb=surfaceAt(uv-vec2(4.,0.)*px).x;
    float zc=surfaceAt(uv+vec2(0.,4.)*px).x, zd=surfaceAt(uv-vec2(0.,4.)*px).x;
    vec2 sl=vec2(za-zb, zc-zd)*.125; // the surface's own slope, per pixel: a rise counts only beyond what it gives
    // four of the eight directions, the set alternating by pixel (a checkerboard): half the taps, the same sum, a grain finer than the eye
    float par=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
    for(int k=0;k<4;k++){
      float ang=(float(k)*2.+par)*.7854;
      vec2 ray=vec2(cos(ang),sin(ang));
      vec2 o=ray*uSurface.y, gn=surfaceAt(uv+o*px);
      float dz=gn.x-z-dot(sl,o), thr=2.5*uSurface.x;
      sh+=gn.y*smoothstep(thr,thr+2.*uSurface.x,dz)*(1.-smoothstep(12.*uSurface.x,40.*uSurface.x,dz));
      o=ray*uSurface.y*.4; gn=surfaceAt(uv+o*px); dz=gn.x-z-dot(sl,o);
      // a step steeper than the way across to it is a silhouette (one part before another), not an enclosure: light and shade show it, not a line
      ao+=gn.y*smoothstep(.0045*uSurface.z,.015*uSurface.z,dz)*(1.-smoothstep(.04*uSurface.z,.08*uSurface.z,dz))*(1.-smoothstep(.5,1.,dz/(.4*uSurface.y)));
    }
    sh=clamp(sh/2.,0.,1.); ao=aoW*clamp((ao*2.-.5)/3.5,0.,1.); // enclosure takes several directions: a thin ridge beside a point blocks only one or two
    // A surface above a ray toward the light shades this point. Three rays give the shadow a soft edge.
    float along=length(uKey.xy);
    if(along>1e-3){
      vec2 dl=uKey.xy/along, sd=vec2(-dl.y,dl.x);
      float tl=uKey.z/along, reach=clamp(.07*uSurface.z,6.,32.);
      for(int w=-1;w<=1;w++){ float hz=-1e3;
        for(int k=0;k<8;k++){
          float t=(float(k)+.5)/8., d=reach*t*t+1.5;
          vec2 o=dl*d+sd*float(w)*(1.+.18*d), gn=surfaceAt(uv+o*px);
          if(gn.y>.5) hz=max(hz,(gn.x-z-.008*uSurface.z)/d-.5*t);
        }
        ksh+=smoothstep(tl-.5,tl+1.,hz)/3.;
      }
      ksh*=1.-step(0.,mvis); // a thing with its own horizon shadow (a mesh) takes that one; the ink's ray shadow would double it
    }
  }
  vec4 g2=tex0(uF2,clamp(uv,.5*uTexel,uSpan-.5*uTexel)); float sAl=g2.x/max(g2.z,1e-4), back=g2.w/max(g2.z,1e-4), eAc=clamp(g2.y/max(g2.z,1e-4),0.,1.);
  if(meshed>0.) { n=normalize(mix(n, vec3(Nm.x,-Nm.y,Nm.z), meshed)); t=mix(t,eAc,meshed); eAc=mix(eAc,0.,meshed); } // a mesh carries its own thickness where a drop's edge-share goes
  float lit=0., spec=0., reflT=0., glossT=0.; vec3 scat=vec3(0.), scatBack=vec3(0.); // reflT, glossT: the light each light mirrors off the surface (Fresnel's reflection, its tight highlight)
  float mir=clamp(uMat.x/.9,0.,1.)*smoothstep(0.,.15,1.-dr.x); // the mirror's share: sheen, and how clear the matter is (continuous in both)
  col*=1.-mir*(.02+.98*pow(1.-clamp(n.z,0.,1.),5.)); // a glossy surface's diffuse keeps what Fresnel's reflection leaves (the mirrored sky takes F)
  vec3 Tk=uTint.w>.5 ? uTint.rgb : tint(col);
  // thickness: the record's (a drop's from its field, a mesh's own); a folded cross-section (a leaf, a petal) is a thin sheet, its veins thicker
  float sheet=clamp(tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4),0.,1.)*(1.-meshed);
  float size=max(uSurface.z,1.), H0=${SSS_THICK.toFixed(2)}*size*(${SSS_FLOOR.toFixed(2)}+mix(KNEE(clamp(t,0.,1.)), .12+.34*vein, .9*sheet));
  // the march starts at a different fraction of a step at each pixel (interleaved gradient noise): a fixed start made every pixel cross the
  // body's edge in the same step, so the path read as bands the width of a step, parallel to the silhouette; now they are fine, even grain
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 sig=${SSS_SIGMA.toFixed(2)}*(2.-dr.y)*(1.+${SSS_TINT.toFixed(2)}*(1.-Tk))*vec3(.92,1.,1.15); // per colour: the tint's own absorption, gently; blue dies first, so deep light is warm
  float into=dr.y*dr.w*${SSS_SPLIT.toFixed(2)}; // the share of each light that enters the body
  float amount=into*(1.+${(BACK_THROUGH - 1).toFixed(2)}*back);
  // pattern: each term reads a place (or the number), shapes it with a curve, and lays it on its axis. On the colour it
  // tints; on the normal it bends it (bumps for light to read, never the edge), by the curve's slope over about a pixel.
  for(int k=0;k<4;k++){ if(k>=uPN) break;
    float am=uPatB[k].z;
    if(uPatB[k].y<.5){
      col=mix(col, uPatB[k].w>.5 ? uPatC[k].rgb : mix(col,vec3(1.),.6), clamp(am*patV(k,uv),0.,1.));
    } else {
      vec2 d=1.4*uSpan/uRes; vec2 gr=vec2(patV(k,uv+vec2(d.x,0.))-patV(k,uv-vec2(d.x,0.)), patV(k,uv+vec2(0.,d.y))-patV(k,uv-vec2(0.,d.y)));
      n=normalize(n+vec3(gr.x,-gr.y,0.)*am*1.5);
    }
  }
  vec3 glowC=uLine.y>.5 ? tint(col) : uLight; // its glow is its colour as patterned, not before
  for(int i=0;i<${LIGHTS};i++){ if(i>=uN) break;
    vec4 L=uL[i]; vec2 s=uLs[i]; vec3 d=vec3(L.xy-p, (L.z-uDepth)*${DEPTH_PX.toFixed(1)}); float a=s.x*fall(length(d.xy)/L.w);
    if(a<=0.) continue;
    if(s.y<0.) continue; // a light only adds light: a shade light has nothing to add
    vec3 Lv=normalize(d);
    lit+=${FACING.toFixed(2)}*a*(1.-into)*max(0.,(dot(n,Lv)+.5*dr.y)/(1.+.5*dr.y)); // wrap diffuse: translucent matter takes light past its terminator
    spec+=a*pow(max(dot(n,normalize(Lv-viewRay(p))),0.), mix(8.,90.,uMat.x));
    reflT+=a*max(dot(n,Lv),0.); glossT+=a*pow(max(dot(n,normalize(Lv-viewRay(p))),0.),${GLOSS.toFixed(0)}.);
    // light that enters where it falls and travels through
    if(amount>0.){ vec3 th=a*(1.+${SSS_GAIN.toFixed(2)}*(1.-max(Lv.z,0.)))
      *fwd(Lv,vec3(0.,0.,-1.))*through(sig,pathIn(uv,vec3(Lv.x,-Lv.y,Lv.z),H0,jit,size));
      scat+=th; scatBack+=th*clamp(-${SSS_BACK.toFixed(2)}*Lv.z,0.,1.); }
  }
  float rch=(aoOn && g3.w>0.) ? 1.-aoW*clamp(sAl,0.,1.) : 1.; // a mesh's own enclosure, worked out from its shape
  // ONE FILL (meshes and drops alike, by the thing's own normal; ao scales it below): a thing lit in the sky's world (land) is filled by
  // the sky alone: the table's dome (the sun's and the moon's light in it, the cloud deck as the sky under cloud), as radiance, by how
  // open the thing is to the sky; no flat ambient
 
  bool sky=uRad.x>.5 && uAP.w>.5; // every thing takes the sky dome; a glossy one's diffuse keeps (1 - F) of it, the mirrored sky takes F (below)
  vec3 amb=ambient(mix(vec3(n.x,-n.y,n.z),Nm,meshed), sky); float ambS=max(amb.r,max(amb.g,amb.b)); vec3 ambV=ambS>1e-6 ? amb/ambS : vec3(1.);
  float keep=ambS*rch*(aoOn ? (1.-.5*ao)*(1.-aoW*.14*(1.-clamp(n.z,0.,1.))) : 1.)+lit; // the thing's look: its colour x (ambient + the light that reaches it)
  keep=mix(1.,keep,dr.w); // a contrast colour (uncoloured ink) is never lit: one tone
  vec3 c=col*${EXPOSURE.toFixed(2)}*keep+uLight*uMat.x*min(spec,1.)*dr.w;
  dA=vec3(key); dB=vec3(0.);
  float wk=0.; // the share of the light at this pixel that is the key's
  if(key>0.){
    float lam=dot(vec3(n.x,-n.y,n.z),uKey.xyz);
    // the same law as a point light's: light wraps past the terminator, and travels through the body
    lam=(lam+.5*dr.y)/(1.+.5*dr.y);
    float shade=clamp(.42*ksh+.12*sh,0.,.8), keyVis=vis(1.,shade,1.); // the key's shadow here, and what the shadow leaves of it
    if(amount>0.){ float kz=uKey.z/max(length(uKey.xyz),1e-3); vec3 kd=uKey.xyz/max(length(uKey.xyz),1e-3);
      vec3 th=key*mix(1.-uAmb,${SSS_BEHIND.toFixed(2)},clamp(-kz,0.,1.))*vis(1.,.6*shade,1.)*(1.+${SSS_GAIN.toFixed(2)}*(1.-max(kz,0.)))
        *fwd(kd,viewRay(p))*through(sig,pathIn(uv,kd,H0,jit,size));
      scat+=th; scatBack+=th*clamp(-${SSS_BACK.toFixed(2)}*kz,0.,1.); }
    // THE LIGHT: key x vis x reach + ambient x open x colour. The key's share (1-uAmb) reaches what faces it; its vis is the shadow
    // that does not arrive; the ambient is the dome (ambS) in the share that is open to it (rch: its own enclosure; ao: its neighbours').
    float reach=(1.-uAmb)*(1.-into)*mix(smoothstep(-.05,.55,lam), smoothstep(-.1,.9,.5*lam+.5), dr.y), open=ambS*rch*(1.-.3*ao);
    float cmE=reach*keyVis*(1.-.3*ao)+open; dA=vec3(key*keyVis, reach, open); dB=vec3(ambS, ridgeV, deckV); dC=col;
    wk=1.-clamp(open/max(cmE,1e-3),0.,1.);
    vec3 cm=col*${EXPOSURE.toFixed(2)}*cmE;
    if(uLine.y<.5) cm=mix(cm, uHorizon, .25);
    c=mix(c, cm*mix(1.,keep/max(ambS,.05),.35), key);
    if(uAC.w<.5){ float kI=max(uKeyC.r,max(uKeyC.g,uKeyC.b)); // no ambient colour of the page's own: the light's dimness lowers the matter it reaches, by how it faces the light
      c*=mix(1.,kI,key*mix(smoothstep(-.05,.55,lam), smoothstep(-.1,.9,.5*lam+.5), dr.y)); }
    // sheen: the light's mirror image, where the normal halves the way to the light and the viewer; the light's own colour
    vec3 nk=vec3(n.x,-n.y,n.z), hk=normalize(normalize(uKey.xyz)-viewRay(p)); float lk=key*kS*vis(1.,clamp(.5*ksh,0.,1.),1.);
    reflT+=lk*max(dot(nk,uKey.xyz),0.); glossT+=lk*pow(max(dot(nk,hk),0.),${GLOSS.toFixed(0)}.);
    c+=uLight*uMat.x*lk*pow(max(dot(nk,hk),0.),mix(8.,90.,uMat.x)); // gloss: by sheen, on every thing
  }
  // the dome's colour and the key's: the key tints only its own share of the light, shadow keeps the dome's (applied once)
  c*=mix(ambV,vec3(1.),wk*key)*mix(vec3(1.), uKeyC/max(max(uKeyC.r,max(uKeyC.g,uKeyC.b)),1e-3), wk*key);
  // the light that travelled through the body adds to the matter's own lighting, in its light's colour and its tint's; it
  // may pass the matte peak, but never to white: past 0.9 the brightest colour is eased in, hue kept
  vec3 sc=scat*amount*${EXPOSURE.toFixed(2)}*mix(vec3(1.),uLight,.5)*mix(vec3(1.),Tk,.5);
  { vec3 cs=c+sc; float mx=max(cs.r,max(cs.g,cs.b)); float eased=mx>.9 ? .9+.2*(1.-exp(-(mx-.9)/.2)) : mx; c=cs*(eased/max(mx,1e-4)); }
  // a glowing thing's fill is lifted toward its glow; uncoloured ink by Day glows only around it, since its fill lifted
  // toward the light would look warmed (a meaning), and a glow is the medium
  c=mix(c, glowC, glow*max(uLine.y,uNight));
  // the outline: ink (not light), drawn only as its material's outline asks
  c=mix(c, uEdgeInk, uLine.x*line);
  // far ink fades into the horizon; the light it gives does not (a far sun is still bright)
  c=mix(c, uHorizon, uFade*(1.-give));
  float lu=lum(c); c=mix(c, clamp(c+(c-lu)*.5+.06,0.,1.), bright);
  // around the ink: the light it gives, its halo in interaction (its own hue), and its shadow
  float ring=rim*(1.-full);
  float ga=ring*clamp(give*uLightA*1.2+halo*.55,0.,1.); float over=0.; // over: a ring of the body's own light, laid over, never added
  vec3 gc=mix(mix(col, tint(col), clamp(warm*2.,0.,1.)), glowC, glow/max(warm+glow,1e-3));
  // light through the body reaches just past its margin
  { float gs=ring*clamp(lum(scatBack*amount*${EXPOSURE.toFixed(2)}*mix(vec3(1.),uLight,.5)*mix(vec3(1.),Tk,.5))*.9,0.,1.); if(gs>ga){ ga=gs; gc=c; over=1.; } } // the body's lit colour, at its own level: light through matter is not a light added to the ground, so at night it never rims the ink lighter than its body
  // a glow also lights the ground well past the edge: wider and stronger than warmth's ring, so that uncoloured ink by
  // Day (whose fill keeps its tone) still reads as glowing
  // (the ink softened over about 30 px, as the shadow is, so even a thin stroke lights a wide band of ground)
  // (its colour is the softened ink's too, since past the ink's own field there is no colour to read)
  // read from the ink buffer already averaged over 2 texels (its first mip level), so a stroke thinner than the taps are
  // apart is still seen by every tap: no streaks, no grain
  if(glow>0.){ float Fg=0., W=0.; vec4 Cg=vec4(0.);
    for(int i=-4;i<=4;i++) for(int j=-4;j<=4;j++){ vec2 d=vec2(i,j)*2.5; float w=exp(-dot(d,d)/50.);
      vec4 q=textureLod(uF0, clamp(uv+d*uTexel*(2./tp), uTexel, uSpan-uTexel), ${GLOW_LEVELS}.); Fg+=min(1.,q.x)*w; Cg+=q*w; W+=w; }
    Fg/=W; float k=glow*pow(smoothstep(0.,.4,Fg),.8)*(1.-full)*mix(.9,.6,uNight);
    if(k>ga){ ga=k; gc=uLine.y>.5 ? tint(Cg.yzw/max(Cg.x,1e-4)) : uLight; } }
  // Fresnel (Schlick): matter with opacity below 1 is clear where it faces the viewer and whiter and more opaque toward its
  // silhouette; each light shows mirrored on the side that faces it, and in a tight highlight. The world behind keeps (1 - cover).
  float clr=1.-dr.x, fr=${F0.toFixed(2)}+${(1 - F0).toFixed(2)}*pow(1.-clamp(n.z,0.,1.),${FRESNEL_POWER.toFixed(1)});
  cov=full*max(line*uLine.x, mix(dr.x,1.,fr));
  c=mix(c, mix(uHorizon,uLight,.6), clr*fr);
  vec3 shine=mix(uLight,vec3(1.),.6)*clr*(reflT*fr*${REFLECT.toFixed(1)}+glossT*${GLINT.toFixed(1)})*full;
  float under=(1.-cov)*sa*(1.-ga);
  // Night adds the glow (as light, over the ground); Day lays it over. Either way the colour stays premultiplied.
  vec4 g=(uNight>.5 && over<.5) ? added(gc, ga, uHorizon) : vec4(gc*ga, ga);
  float alpha=min(1., cov+under+g.a+max(shine.r,max(shine.g,shine.b)));
  o=vec4(min(c*cov+g.rgb+shine, vec3(alpha)), alpha);
  if(uRad.x<.5 && uAP.w>.5 && uLens.x>0.){
    vec3 w=airRay(viewRay(p)); float dist=-1.; bool surf=false; vec3 dir=w;
    if(uBeyond<.5){ vec4 da=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
      if(da.w>.5){ surf=true; if(g2v(uv)>=0.) dist=da.z/da.w*1000.;
        else { float z=da.z/da.w+uAZ; float t=rayDist(w,z); dist=realDist(uCam+w*t,dir); } } }
    if(surf || (uBeyond>.5 && uAP.w<1.5)){ vec3 S,T,Ts; float G; airLook(dir,dist,S,T,Ts,G);
      vec3 rad=o.rgb/max(o.a,1e-3)*${SURF_LIGHT.toFixed(1)}*T
      *(uBeyond>.5?${STAR_LIGHT.toFixed(2)}*exp(-12.*max(S.r,max(S.g,S.b))):1.); o.rgb=o.a*(1.-exp(-(rad+S))); }
  }
  if(uRad.x>.5){ // the radiance buffer: the ink's colour is its albedo, lit by the light at the eye, through the air, exposed
    vec3 c0=max(o.rgb/max(o.a,1e-3),vec3(0.)); vec3 rad=pow(c0,vec3(2.2))*uE/PI; vec3 S=vec3(0.);
    vec3 w=airRay(viewRay(p)); vec3 dir=w; float dist=-1.; bool surf=false;
    if(uBeyond<.5){ vec4 da=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
      if(da.w>.5){ surf=true; if(g2v(uv)>=0.) dist=da.z/da.w*1000.;
        else { float z=da.z/da.w+uAZ; float t=rayDist(w,z); dist=realDist(uCam+w*t,dir); } } }
    if(uBeyond>.5){ // a star is a point: the glow round it is not star-light, so only the core (what is near full coverage) is drawn
      // added light: it leaves the buffer's coverage alone
      vec3 S0,T,Ts; float G; airLook(dir,dist,S0,T,Ts,G); float k=smoothstep(.7,.98,max(o.r,max(o.g,o.b)))*(1.-G)*(1.-smoothstep(3e-4,3e-3,max(S0.r,max(S0.g,S0.b))));
        o=vec4(c0*${STAR_RAD.toExponential(1)}*T*cloudT(w)*k*uRad.y, 0.); }
    else {
      if(surf){ vec3 S0,T,Ts; float G; airLook(dir,dist,S0,T,Ts,G); dD=vec3(T.g,S0.g,dist*.0001);
        // WATER LOOK: a clear mesh with a sheen (the sea) mirrors the sky above it, clouds and all, Fresnel's share, and the sun's glitter where its facets turn the sun to the eye
        if(mir>0. && dist>0. && dot(n,n)>1e-6){
          // the sea's surface is a function of the world: a few wind waves summed at the pixel's own place and the time, not a mesh's tilt; each octave fades out where its wavelength is under about 2 px of footprint, and the variance it had widens the glint (Toksvig)
          vec2 q=(uEye+w*dist).xz; float fp=length(fwidth(q)); float lost=0.;
          vec2 wd0=uCW[0].xy; wd0=dot(wd0,wd0)>1e-6 ? normalize(wd0) : normalize(vec2(1.,.3)); vec2 sl=vec2(0.);
          for(int k=0;k<6;k++){ float fk=float(k), L=30./pow(2.35,fk), kk=6.2832/L, vis=smoothstep(2.*fp,4.*fp,L), amp=mix(.03,.1,fk/5.);
            for(int m=0;m<2;m++){ float ang=(m==0?1.:-1.)*(.25+.28*fk)+.4*sin(fk*3.7); vec2 d=vec2(wd0.x*cos(ang)-wd0.y*sin(ang), wd0.x*sin(ang)+wd0.y*cos(ang));
              float ph=kk*dot(d,q)-sqrt(9.81*kk)*uCS.y+fk*2.1+float(m)*4.3;
              sl+=d*amp*cos(ph)*vis; lost+=amp*amp*(1.-vis*vis); } }
          vec3 wn=normalize(vec3(-sl.x,1.,-sl.y)); float fw=sqrt(lost); vec3 rf=reflect(w,wn); rf.y=max(rf.y,.004); rf=normalize(rf);
          vec3 Sr,Tr,Tsr; float Gr; airSky(rf,Sr,Tr,Tsr,Gr); Sr=cloudsOver(rf,Sr); float cz=clamp(dot(-w,wn),0.,1.), Fw=.02+.98*pow(1.-cz,5.);
          float as=acos(clamp(dot(rf,uSun),-1.,1.)); vec3 gl=vis(ridgeV,0.,cloudShade(dist>0. ? uEye+w*dist : uEye,uSun))*Tr*${SUN_RADIANCE}.*vec3(1.,.9,.7)*.08*exp(-as*as/(.0016+2.*fw*fw))*.0016/(.0016+2.*fw*fw)*smoothstep(-.02,.06,uSun.y);
            float gm=max(gl.r,max(gl.g,gl.b))*uRad.y; gl*=gm>1e-6 ? 3.*(1.-exp(-gm/3.))/gm : 1.;
          rad=mix(rad, Sr+gl, Fw*mir); }
        rad*=pow(T,vec3(mix(1.,.5,uShape))); S=S0*mix(1.,.5,uShape); }
      o.rgb=o.a*min((rad+S)*uRad.y, vec3(6e4)); }
  }
  if(DBG>0 && DBG<10 && o.a>.01){ vec3 g3q=vec3(g3.w*.1, mvis, g2.w/max(g2.z,1e-4)*.1); vec3 v= DBG==1?dC : DBG==2?vec3(dA.x) : DBG==3?vec3(dA.y) : DBG==4?vec3(dB.x) : DBG==5?vec3(dA.z) : DBG==6?vec3(dB.y,dB.z,0.) : DBG==7?dD : DBG==8?g3q : vec3(uRaster, uMat.x, uHard); o=vec4(v,1.); }
  if(uView>.5) o=vec4(vec3(H0/(${SSS_THICK.toFixed(2)}*size))*alpha, alpha); // debug view: the thickness the translucency term reads, 0 thin to 1 thick
}`;
  var SAFE = `
bool nonFinite(float x){ return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u; }
float finite(float x){ return nonFinite(x) ? ((floatBitsToUint(x)&0x007fffffu)!=0u || x<0. ? 0. : 65504.) : x; }
vec3 finite(vec3 x){ return vec3(finite(x.r),finite(x.g),finite(x.b)); }`;
  var MOON_DISC = MOON_SHARE * SUN_RADIANCE * 0.12;
  var MOON_SCREEN = 0.9;
  var SUN_SCREEN = 2.5;
  var MOON_GLSL = `
uniform vec3 uMoonD, uRing; uniform sampler2D uMoonMap;
const float MDISC=${(DRAW_K * MOON_RADIUS).toFixed(5)}; // the moon's drawn radius: its true radius magnified by the one DRAW_K
float lensArea(float r, float R, float d){ if(d>=r+R) return 0.; if(d<=abs(r-R)) return PI*min(r,R)*min(r,R);
  float a=r*r*acos(clamp((d*d+r*r-R*R)/(2.*d*r),-1.,1.)), b=R*R*acos(clamp((d*d+R*R-r*r)/(2.*d*R),-1.,1.));
  return a+b-.5*sqrt(max((-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R),0.)); }
vec4 moonSphere(vec3 w){
  vec3 m=uMoonD; float c=dot(w,m), r=acos(clamp(c,-1.,1.)), cov=1.-smoothstep(MDISC-.0007,MDISC,r);
  if(cov<=0.) return vec4(0.);
  vec3 up0=abs(m.y)>.99 ? vec3(1.,0.,0.) : vec3(0.,1.,0.), e1=normalize(cross(m,up0)), e2=cross(e1,m);
  vec3 d=w-m*c; vec2 q=vec2(dot(d,e1),dot(d,e2))/sin(MDISC); float rr=min(length(q),1.); q*=rr/max(length(q),1e-6);
  float z=sqrt(1.-rr*rr); vec3 n=e1*q.x+e2*q.y-m*z;
  float alb=dot(texture(uMoonMap, vec2(.5+atan(q.x,z)/(2.*PI), .5-asin(clamp(q.y,-1.,1.))/PI)).rgb, vec3(.3,.59,.11))/.6;
  float mu0=max(dot(n,uSun),0.);
  vec3 P=normalize(uMoon.xyz+(q.x*e1+q.y*e2)*${MOON_RADIUS});
  float sep=acos(clamp(dot(P,-uSun),-1.,1.)), clear=1.-lensArea(${SUN_RADIUS},${EARTH_RADIUS_FROM_MOON},sep)/(PI*${SUN_RADIUS}*${SUN_RADIUS});
  vec3 sunAt=vec3(clear)+(1.-clear)*uRing; // the sun's share at this point of the moon: visible(sun, Earth)
  float earth=(1.+dot(uSun,uMoon.xyz))*.5; // the Earth's phase seen from the moon: full at the new moon
  return vec4(alb*(2.*mu0/max(mu0+z,1e-4)*sunAt+${EARTHSHINE.toExponential(1)}*earth)*vec3(.85,.9,1.), cov); }
`;
  var FS_SKY = `#version 300 es
precision highp float;
in vec2 vUv; uniform vec2 uRes; uniform vec4 uLens;
${SAFE}
${AIR_READ}
${CLOUD_FIELD}
${cloudSky(MOON_SHARE, `${SKY_GLOW.toExponential(1)}*vec3(.5,.7,1.)`)}
${MOON_GLSL}
out vec4 o;
${LENS_GLSL}
vec3 viewRay(vec2 p){ return toDir(p); }
// A body's disc is a circle on the screen, not on the sphere: a rectilinear lens stretches angles toward its edges, and a disc
// drawn by angle is an ellipse there. The angle used for a disc (and the sun's glow) is the pixel's distance from the body's
// projected centre, as the angle that distance subtends at the view's centre: one rule for every body.
float discAngle(vec2 p, vec3 s){
  if(uLens.w>.5) return acos(clamp(dot(airRay(toDir(p)),s),-1.,1.)); // equirectangular: the true angle (a disc is stretched along x off the horizon, as in any panorama)
  vec3 v=vec3(dot(s,uCr), dot(s,uCu), dot(s,uCo));
  if(v.z>=-1e-4) return 3.2;
  vec2 c=toScreen(v);
  return atan(length(p-c)/uLens.x);
}
// the ray turned about the body so that its angle from it is the screen's (blended away from it, where the sky's own gradient rules)
vec3 roundAbout(vec3 w, vec3 s, vec2 p){
  float ds=acos(clamp(dot(w,s),-1.,1.)), d2=mix(discAngle(p,s), ds, smoothstep(.2,.6,ds));
  vec3 t=w-s*dot(w,s); float l=length(t); if(l<1e-5) return w;
  return normalize(s*cos(d2)+t/l*sin(d2));
}
void main(){ vec2 p=vec2(vUv.x, 1.-vUv.y)*uRes; vec3 w=airRay(viewRay(p)); vec3 S,T,Ts; float G;
  if(uRad.x>.5){ // the radiance buffer: the air's light in units of the sun's irradiance, the sea a dark albedo under the light at the eye, then the exposure
    airSky(roundAbout(w,uSun,p),S,T,Ts,G);
    float ds=discAngle(p,uSun); vec4 mn=moonSphere(roundAbout(w,uMoonD,p));
    // SUN LOOK: the disc keeps its colour through the exposure (a hue-preserving soft cap: gold to orange-red as the air reddens it, white only when little air reddens it), and a glow of its own round it
    float ew=.0012; float dk=1.-smoothstep(DISC-ew,DISC+.2*ew,ds); vec3 Dx=(1.-G)*T*${SUN_RADIANCE}.*vec3(1.,.96,.85)*dk*(1.-mn.a); float Dm=max(Dx.r,max(Dx.g,Dx.b))*uRad.y; Dx=pow(Dx/max(max(Dx.r,max(Dx.g,Dx.b)),1e-9),vec3(2.2))*Dm/max(uRad.y,1e-9); Dx*=Dm>${SUN_SCREEN.toFixed(2)} ? ${SUN_SCREEN.toFixed(2)}/Dm : 1.; // the disc is drawn at its own level, like the moon: its brightest channel never passes SUN_SCREEN, so the tone pass does not bleach the hue
    vec3 Hx=(1.-G)*T*${SUN_RADIANCE}.*vec3(1.,.8,.5)*(.00005*exp(-ds/.04)+.000004*exp(-ds/.2))*(1.-mn.a)*smoothstep(-.02,.06,uSun.y); float Hm=max(Hx.r,max(Hx.g,Hx.b))*uRad.y; vec3 Dd=Dx; Dx+=Hx*(Hm>1e-6 ? .8*(1.-exp(-Hm/.8))/Hm : 1.); // the glow is the sun disc scattered: none while the sun is below the horizon (the exposure at night would lift it to white)
    float dm=dk*(1.-mn.a)*(1.-G); vec3 X=S*(1.-dm)+Dx+G*vec3(.04,.055,.07)*uE/PI*T+(1.-G)*T*(${SKY_GLOW.toExponential(1)}*(1.+5.*pow(1.-max(w.y,0.),4.))*vec3(.5,.7,1.)
      +min(${MOON_DISC.toExponential(1)}, ${MOON_SCREEN.toFixed(2)}/max(uRad.y,1e-6))*mn.rgb*mn.a); // the moon is drawn at its own level: the eye adapted to the dark would burn it flat white, so its lit face never passes MOON_SCREEN
    X=cloudsOver(w,X);
    o=vec4(min(finite(X)*uRad.y,vec3(2e4)),1.); return; }
  airSky(roundAbout(w,uSun,p),S,T,Ts,G); vec3 X=S+G*vec3(.04,.055,.07)*${SURF_LIGHT.toFixed(1)}*T*Ts;
  // the sun's and moon's discs (.53 degrees across) at their true directions, through the air's transmittance: red and dim near the horizon
  float ds=discAngle(p,uSun); vec4 mn=moonSphere(roundAbout(w,uMoonD,p));
  X+=(1.-G)*T*(60.*vec3(1.,.96,.85)*(1.-smoothstep(DISC-.0007,DISC,ds))*(1.-mn.a)+1.5*mn.rgb*mn.a);
  o=vec4(1.-exp(-X),1.); }`;
  var FS_AIRVOL = `#version 300 es
precision highp float;
in vec2 vUv; uniform vec4 uSlice; // x: the real distance (negative: to the top of the air), y: 1 for the radiance buffer's air (the moon's light too)
${AIR}
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){ float az=(vUv.x-.5)*2.*PI, d=sign(vUv.y-.5)*pow(2.*abs(vUv.y-.5),2.)*(PI/2.-eyeDip()), e=d+eyeDip();
  vec3 w=vec3(cos(e)*sin(az), sin(e), cos(e)*cos(az)); vec3 S,T,Ts; float G;
  if(uSlice.y>.5) airAll(w,uSlice.x,S,T,Ts,G); else airAlong(w,uSlice.x,S,T,Ts,G);
  o0=vec4(S,G); o1=vec4(T,1.); o2=vec4(Ts,1.); }`;
  var DEBUG_NAN = typeof location !== "undefined" && /nan/.test(location.hash);
  var FS_TONE = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uT; uniform float uPur; out vec4 o;
${SAFE}
void main(){ vec4 t=texture(uT,vUv);
  ${DEBUG_NAN ? "bool nn=false, ii=false; for(int k=0;k<4;k++){ float x=t[k]; if(nonFinite(x)){ if((floatBitsToUint(x)&0x007fffffu)!=0u) nn=true; else ii=true; } } if(nn){ o=vec4(1.,0.,1.,1.); return; } if(ii){ o=vec4(0.,1.,1.,1.); return; }" : ""}
  t=vec4(finite(t.rgb),finite(t.a)); float a=clamp(t.a,0.,1.); vec3 c=min(t.rgb,vec3(65504.))/max(t.a,1e-4);
  float Y=dot(c,vec3(.2126,.7152,.0722));
  vec3 night=vec3(.62,.82,1.15); // the blue-grey the dark eye sees
  c=mix(c, mix(vec3(Y),night*Y/dot(night,vec3(.2126,.7152,.0722)),.8), uPur*${PURKINJE.toFixed(2)});
  Y=dot(c,vec3(.2126,.7152,.0722));
  float lift=pow(.005,-uPur*${DARK_LIFT.toFixed(2)}); lift*=1.+.3*uPur; c*=lift; Y*=lift; // the dark eye is more sensitive: dim values rise by one gain (the typical night level to the middle), so the light and shade keep their ratio
  float Yt=Y;
  float mx=max(c.r,max(c.g,c.b));
  if(mx>.7){ float x=(mx-.7)/.3; float m2=.7+.3*x/(1.+x); // (Y above the knee is not compressed first: the shoulder on the brightest channel is the one roll-off)
   c=mix(c*(m2/mx), vec3(m2), smoothstep(1.2,16.,mx)); } // the brightest channel rolls off from .7 (Reinhard shoulder: 1 to 3 stay distinct below the maximum), the colour scaled with it (hue kept), whitening only far over
  { float Yg=dot(c,vec3(.2126,.7152,.0722)); float mx0=max(c.r,max(c.g,c.b)), sat0=(mx0-min(c.r,min(c.g,c.b)))/max(mx0,.001); c=max(vec3(Yg)+(c-Yg)*(1.3+.9*uPur)*(1.-.45*sat0),0.); } // the grade: clean colour, saturation about the luminance (a vibrance curve: the already-saturated are boosted less, so no neon; more in the dark, where the eye sees blue and green, not grey)
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),.3+.5*uPur); // a gentle S-curve, once on every pixel
  o=vec4(c*a,a); }`;
  var FS_LIGHT = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDrop; flat in vec4 vCol; flat in float vWarm;
uniform vec2 uRes; uniform float uRadL; // uRadL: in the radiance buffer, the light's colour as radiance (the light at the eye over pi, exposed); 0 otherwise
out vec4 o;
${FALL}
void main(){ float a=vWarm*fall(length(vP-vDrop.xy)/(sqrt(vDrop.z)*${CUT.toFixed(1)}));
  // light has no edge, and the scene's border must not give it one: what a light shows fades out before the border
  vec2 q=(vP-.5*uRes)/(.5*uRes); a*=1.-smoothstep(.55,1.,length(q));
  if(a<=.002) discard;
  // vCol.a: 1 added (Night), 0 laid over (Day). Both are blended by the coverage already there (a light falls only on matter);
  // added light raises alpha by its brightest channel so its colour never passes its alpha (premultiplied)
  vec3 lc=uRadL>0. ? pow(vCol.rgb,vec3(2.2))*uRadL : vCol.rgb;
  o=vCol.a<.5 ? vec4(lc*a, a) : vec4(lc*a, max(vCol.r, max(vCol.g, vCol.b))*a); }`;
  var MESH_Z0 = 0;
  var AIR_NAMES = [
    ...CLOUD_NAMES,
    "uCam",
    "uEye",
    "uEyeUp",
    "uCr",
    "uCu",
    "uCo",
    "uSun",
    "uMoon",
    "uMoonD",
    "uMoonKey",
    "uRing",
    "uMoonMap",
    "uAP",
    "uRad",
    "uE",
    "uLP",
    "uAV",
    "uAVT",
    "uSK",
    "uSKT",
    "uSKS"
  ];
  var one = null;
  var sourceOf = (W, H, H0) => [0, H0 - H, W, H];
  var grown = (now, need) => Math.max(now, need);
  var dprFit = (w, h, dpr, most) => Math.min(dpr, most / Math.max(1, w), most / Math.max(1, h));
  function shared() {
    if (one) return one;
    const S = { cv: make(), G: null, lost: false, last: null, backs: /* @__PURE__ */ new Set() };
    one = S;
    start(S);
    return S;
  }
  function back(S) {
    for (const f of S.backs) f();
  }
  function setupOrCanvas(gl) {
    try {
      if (!gl?.getExtension("EXT_color_buffer_float")) return null;
      const G = setUp(gl);
      return fieldSize(G, 16, 16) ? G : null;
    } catch (error) {
      console.warn("ink: WebGL setup failed; drawing with Canvas", error);
      return null;
    }
  }
  function make() {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    return cv;
  }
  function start(S) {
    const cv = S.cv;
    S.lost = false;
    S.last = null;
    const gl = cv.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
    S.G = setupOrCanvas(gl);
    if (!(gl && S.G)) return;
    cv.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      S.lost = true;
      S.G = null;
      setTimeout(() => {
        if (S.cv !== cv || !S.lost) return;
        S.cv = make();
        start(S);
        back(S);
      }, 1500);
    });
    cv.addEventListener("webglcontextrestored", () => {
      if (S.cv !== cv) return;
      S.lost = false;
      S.G = setupOrCanvas(gl);
      back(S);
    });
  }
  var fence;
  function waitFor(cv) {
    if (fence === void 0) {
      const gl2 = document.createElement("canvas").getContext("webgl2");
      fence = gl2 ? { gl: gl2, t: gl2.createTexture() } : null;
    }
    if (!fence) return;
    const { gl, t } = fence;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  function renderer(cv, onBack) {
    const g2 = cv.getContext("2d");
    if (!g2) throw new Error("ink: a scene draws through its canvas's 2D context; this canvas already has another kind");
    const S = shared();
    S.backs.add(onBack);
    cv.addEventListener("contextrestored", onBack);
    const me = {};
    let W = 1;
    let H = 1;
    return {
      destroy() {
        S.backs.delete(onBack);
        cv.removeEventListener("contextrestored", onBack);
        if (S.last === me) S.last = null;
      },
      get kind() {
        return S.lost ? "lost" : S.G ? "webgl2" : "canvas";
      },
      get counts() {
        return S.G?.counts ?? { pieces: 0, drops: 0 };
      },
      draw(items, w, h, dpr0, p, night, key, ambient, thicknessView, lens2, air2, ambientColour) {
        const G = S.G;
        const dpr = G ? dprFit(w, h, dpr0, G.most) : dpr0;
        W = Math.max(1, Math.round(w * dpr));
        H = Math.max(1, Math.round(h * dpr));
        if (S.lost) return;
        if (cv.width !== W || cv.height !== H) {
          cv.width = W;
          cv.height = H;
        }
        if (!G) {
          g2.globalCompositeOperation = "source-over";
          drawCanvas(g2, items, w, h, dpr, p);
          return;
        }
        const cw = grown(S.cv.width, W);
        const ch = grown(S.cv.height, H);
        if (S.cv.width !== cw || S.cv.height !== ch) {
          S.cv.width = cw;
          S.cv.height = ch;
        }
        const { drawingBufferWidth: bw, drawingBufferHeight: bh } = G.gl;
        if (W > bw || H > bh) {
          const k = Math.min(bw / W, bh / H);
          W = Math.max(1, Math.floor(W * k));
          H = Math.max(1, Math.floor(H * k));
          cv.width = W;
          cv.height = H;
        }
        const field = fieldSize(G, w, h, dpr);
        if (!field) {
          S.G = null;
          S.last = null;
          g2.globalCompositeOperation = "source-over";
          drawCanvas(g2, items, w, h, Math.min(W / w, H / h), p);
          back(S);
          return;
        }
        drawGl(
          G,
          field,
          items,
          w,
          h,
          W,
          H,
          p,
          night,
          key,
          ambient,
          thicknessView,
          lens2,
          air2 ?? null,
          ambientColour ?? null
        );
        S.last = me;
        g2.setTransform(1, 0, 0, 1, 0, 0);
        g2.globalCompositeOperation = "copy";
        const [sx, sy, sw, sh] = sourceOf(W, H, bh);
        g2.drawImage(S.cv, sx, sy, sw, sh, 0, 0, W, H);
      },
      finish() {
        const G = S.G;
        if (G) G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, new Uint8Array(4));
        waitFor(cv);
      },
      pixels() {
        const px = new Uint8Array(W * H * 4);
        const G = S.G;
        if (G && S.last === me) {
          G.gl.bindFramebuffer(G.gl.FRAMEBUFFER, null);
          G.gl.readPixels(0, 0, W, H, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px);
          const row = W * 4;
          const tmp = new Uint8Array(row);
          for (let y = 0; y < H / 2; y++) {
            const a = y * row;
            const b = (H - 1 - y) * row;
            tmp.set(px.subarray(a, a + row));
            px.copyWithin(a, b, b + row);
            px.set(tmp, b);
          }
        } else if (g2 && cv.width === W && cv.height === H) {
          const d = g2.getImageData(0, 0, W, H).data;
          for (let i = 0; i < d.length; i += 4) {
            const a = (d[i + 3] ?? 0) / 255;
            for (let k = 0; k < 3; k++) px[i + k] = Math.round((d[i + k] ?? 0) * a);
            px[i + 3] = d[i + 3] ?? 0;
          }
        }
        return { width: W, height: H, data: px };
      }
    };
  }
  function setUp(gl) {
    gl.getExtension("EXT_color_buffer_float");
    const sh = (type, src) => {
      const s = gl.createShader(type);
      if (!s) throw new Error("no shader");
      gl.shaderSource(s, src);
      gl.compileShader(s);
      const log = gl.getShaderInfoLog(s);
      if (log) shaderLogs.push(`shader: ${log}`);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(`ink shader: ${gl.getShaderInfoLog(s) ?? ""}`);
      return s;
    };
    const prog = (name, vs, fs, record2) => {
      const p = gl.createProgram();
      if (!p) throw new Error("no program");
      p.label = name;
      const vertex = sh(gl.VERTEX_SHADER, vs);
      const fragment = sh(gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, vertex);
      gl.attachShader(p, fragment);
      if (record2) gl.transformFeedbackVaryings(p, record2, gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      const log = gl.getProgramInfoLog(p);
      if (log) shaderLogs.push(`program: ${log}`);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(`ink program: ${gl.getProgramInfoLog(p) ?? ""}`);
      return p;
    };
    const field = prog("field", VS_FIELD, FS_FIELD);
    const piece = prog("piece", VS_PIECE, FS_PIECE);
    const ink = prog("ink", VS_FULL, FS_INK);
    const project2 = {
      piece: prog("project-piece", VS_PROJECT_PIECE, FS_NONE, ["o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"]),
      drop: prog("project-drop", VS_PROJECT_DROP, FS_NONE, ["o0", "o1", "o2", "o3"]),
      tf: gl.createTransformFeedback()
    };
    const mesh = prog("mesh", VS_MESH, FS_MESH);
    const contour = prog("contour", VS_FULL, FS_CONTOUR);
    const surface = prog("surface", VS_FULL, FS_SURFACE);
    const light2 = prog("light", VS_FIELD, FS_LIGHT);
    const sky2 = prog("sky", VS_FULL, FS_SKY);
    const tone = prog("tone", VS_FULL, FS_TONE);
    const airvol = prog("airvol", VS_FULL, FS_AIRVOL);
    const shadow = prog("shadow", VS_FULL, RIDGE_SHADOW_FS);
    const U = {};
    for (const [k, p] of [
      ["f", field],
      ["p", piece],
      ["l", light2]
    ])
      U[`${k}Res`] = gl.getUniformLocation(p, "uRes");
    U["lGround"] = gl.getUniformLocation(light2, "uGround");
    U["lRadL"] = gl.getUniformLocation(light2, "uRadL");
    U["mRes"] = gl.getUniformLocation(mesh, "uRes");
    U["mZ"] = gl.getUniformLocation(mesh, "uZ");
    U["mCol"] = gl.getUniformLocation(mesh, "uCol");
    U["mMore"] = gl.getUniformLocation(mesh, "uMore");
    U["mOwn"] = gl.getUniformLocation(mesh, "uOwn");
    U["mClear"] = gl.getUniformLocation(mesh, "uClear");
    U["mLens"] = gl.getUniformLocation(mesh, "uLens");
    for (const n of ["uCr", "uCu", "uCo", "uSun", "uMoonKey", "uEye", "uWorld", ...CLOUD_NAMES])
      U[`m${n.slice(1)}`] = gl.getUniformLocation(mesh, n);
    for (const n of ["uSource", "uBox", "uStep"]) U[`contour:${n}`] = gl.getUniformLocation(contour, n);
    for (const n of ["uContour", "uSurface", "uPixels", "uRetreat", "uWidth", "uColour"])
      U[`surface:${n}`] = gl.getUniformLocation(surface, n);
    for (const [k, p] of [
      ["jp", project2.piece],
      ["jd", project2.drop]
    ])
      for (const n of ["uView", "uWind", "uHard", "uReach"]) U[`${k}${n.slice(1)}`] = gl.getUniformLocation(p, n);
    U["fMerge"] = gl.getUniformLocation(field, "uMerge");
    U["pMerge"] = gl.getUniformLocation(piece, "uMerge");
    U["pRelief"] = gl.getUniformLocation(piece, "uRelief");
    for (const n of "uF0 uF1 uF2 uF3 uRel uRes uTexel uSpan uDepth uFade uSoft uNight uAmb uView uShape uHorizon uLight uEdgeInk uKeyC uLightA uAC uDrawn uDrawnB uMat uBox uPN uPatA uPatB uPatC uLine uN uL uLs uShadow uHard uRaster uSurface uKey uTint uLens uCam uEye uEyeUp uCr uCu uCo uSun uAP uRad uE uLP uShX uShM uAV uAVT uSK uSKT uSKS uAZ uBeyond uCN uCL uCW uCS uCT uCU".split(
      " "
    ))
      U[n] = gl.getUniformLocation(ink, n);
    for (const n of ["uRes", "uLens", ...AIR_NAMES]) U[`sky:${n}`] = gl.getUniformLocation(sky2, n);
    U["tone:uT"] = gl.getUniformLocation(tone, "uT");
    U["tone:uPur"] = gl.getUniformLocation(tone, "uPur");
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, i < 3 ? 4 : 1, gl.FLOAT, false, FL * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    const pvao = gl.createVertexArray();
    gl.bindVertexArray(pvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const pinst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pinst);
    for (let i = 0; i < PL / 4; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, i < 8 ? 4 : 2, gl.FLOAT, false, PL * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
    const mvao = gl.createVertexArray();
    gl.bindVertexArray(mvao);
    const mbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mbuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 80, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 80, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 80, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 80, 28);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 80, 32);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 80, 44);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 80, 56);
    gl.enableVertexAttribArray(7);
    gl.vertexAttribPointer(7, 2, gl.FLOAT, false, 80, 68);
    const mtri = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mtri);
    gl.bindVertexArray(null);
    const fbo = gl.createFramebuffer();
    const depth = gl.createRenderbuffer();
    const tex = [
      gl.createTexture(),
      gl.createTexture(),
      gl.createTexture(),
      gl.createTexture()
    ];
    const most = Math.min(
      ...gl.getParameter(gl.MAX_VIEWPORT_DIMS),
      gl.getParameter(gl.MAX_TEXTURE_SIZE)
    );
    return {
      lens: [0, 0, 0, 0],
      air: null,
      gl,
      field,
      piece,
      project: project2,
      ink,
      sky: sky2,
      tone,
      airvol,
      shadow,
      shadowFbo: gl.createFramebuffer(),
      shade: [],
      shadeKey: [],
      shadeLand: [],
      rad: null,
      light: light2,
      U,
      vao,
      inst,
      pvao,
      pinst,
      fbo,
      relief: gl.createTexture(),
      rfbo: gl.createFramebuffer(),
      tex,
      mesh,
      mvao,
      mbuf,
      mtri,
      depth,
      contour,
      surface,
      contourBuffer: null,
      msaa: null,
      fw: 0,
      fh: 0,
      most,
      buf: new Float32Array(FL * 256),
      counts: { pieces: 0, drops: 0 }
    };
  }
  function fieldSize(G, w, h, dpr = 1) {
    const fs = Math.min(fieldScale(w, h, dpr), G.most / w, G.most / h);
    const need = [Math.max(1, Math.ceil(w * fs)), Math.max(1, Math.ceil(h * fs))];
    const fw = grown(G.fw, need[0]);
    const fh = grown(G.fh, need[1]);
    if (fw === G.fw && fh === G.fh) return need;
    const { gl } = G;
    G.fw = fw;
    G.fh = fh;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    G.tex.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (let l = 0; l <= GLOW_LEVELS; l++)
        gl.texImage2D(
          gl.TEXTURE_2D,
          l,
          gl.RGBA16F,
          Math.max(1, fw >> l),
          Math.max(1, fh >> l),
          0,
          gl.RGBA,
          gl.HALF_FLOAT,
          null
        );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, GLOW_LEVELS);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
    gl.bindTexture(gl.TEXTURE_2D, G.relief);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, fw, fh, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.relief, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    gl.bindRenderbuffer(gl.RENDERBUFFER, G.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, fw, fh);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
    const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ready ? need : null;
  }
  function upload(G, n, fill, per = FL, into = G.inst) {
    if (G.buf.length < n * per) G.buf = new Float32Array(n * per * 2);
    for (let i = 0; i < n; i++) fill(G.buf, i * per);
    const { gl } = G;
    gl.bindBuffer(gl.ARRAY_BUFFER, into);
    gl.bufferData(gl.ARRAY_BUFFER, G.buf.subarray(0, n * per), gl.STREAM_DRAW);
  }
  function uploadData(G, data, into) {
    const { gl } = G;
    gl.bindBuffer(gl.ARRAY_BUFFER, into);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
  }
  function packFloats(n, per, fill) {
    const b = new Float32Array(n * per);
    for (let i = 0; i < n; i++) fill(b, i * per);
    return b;
  }
  var keptDrops = /* @__PURE__ */ new WeakMap();
  var dropExtents = /* @__PURE__ */ new WeakMap();
  function dropsExtent(drops) {
    if (dropExtents.has(drops)) return dropExtents.get(drops) ?? null;
    const e = dropsExtentOf(drops);
    dropExtents.set(drops, e);
    return e;
  }
  function dropsExtentOf(drops) {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const d of drops) {
      const r = Math.sqrt(d.mass) * 2.2;
      x0 = Math.min(x0, d.x - r);
      y0 = Math.min(y0, d.y - r);
      x1 = Math.max(x1, d.x + r);
      y1 = Math.max(y1, d.y + r);
    }
    return x0 <= x1 ? [x0, y0, x1, y1] : null;
  }
  var meshExtents = /* @__PURE__ */ new WeakMap();
  function meshExtent(P) {
    if (meshExtents.has(P)) return meshExtents.get(P) ?? null;
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (let i = 0; i + 2 < P.length; i += 3) {
      const x = P[i] ?? 0;
      const y = P[i + 1] ?? 0;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const e = x0 <= x1 ? [x0, y0, x1, y1] : null;
    meshExtents.set(P, e);
    return e;
  }
  function boxOf(f, margin) {
    const m = f.mesh?.pos ? meshExtent(f.mesh.pos) : null;
    const d = f.drops.length ? dropsExtent(f.drops) : null;
    return unionBox(m, d, margin);
  }
  function unionBox(m, d, margin) {
    if (!m && !d) return null;
    const x0 = Math.min(m ? m[0] : Infinity, d ? d[0] : Infinity) - margin;
    const y0 = Math.min(m ? m[1] : Infinity, d ? d[1] : Infinity) - margin;
    const x1 = Math.max(m ? m[2] : -Infinity, d ? d[2] : -Infinity) + margin;
    const y1 = Math.max(m ? m[3] : -Infinity, d ? d[3] : -Infinity) + margin;
    return x0 < x1 ? [x0, y0, x1, y1] : null;
  }
  var held = /* @__PURE__ */ new WeakMap();
  function attribs(gl, buf, n, per) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < n; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, per * 4, i * 16);
    }
    gl.bindVertexArray(null);
    return vao;
  }
  function residentFor(G, w, hard) {
    const { gl } = G;
    let h = held.get(w.drops);
    if (h && h.gl === gl && h.hard === hard) return h;
    if (h) {
      gl.deleteBuffer(h.pbuf);
      gl.deleteBuffer(h.lbuf);
      gl.deleteVertexArray(h.pvao);
      gl.deleteVertexArray(h.lvao);
    }
    const r = residentOf(w.drops, hard);
    const pbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pbuf);
    gl.bufferData(gl.ARRAY_BUFFER, r.pieces, gl.STATIC_DRAW);
    const lbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lbuf);
    gl.bufferData(gl.ARRAY_BUFFER, r.lone, gl.STATIC_DRAW);
    h = {
      ...r,
      gl,
      drops: w.drops,
      hard,
      pbuf,
      lbuf,
      pvao: attribs(gl, pbuf, 14, SRC_PIECE),
      lvao: attribs(gl, lbuf, 6, SRC_DROP)
    };
    held.set(w.drops, h);
    return h;
  }
  function worldBoxOf(r, view, margin, w, h) {
    if (!r.np && !r.nl) return null;
    const b = pageBoxOf(r, view);
    return b ? [b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin] : [0, 0, w, h];
  }
  var reachKept = null;
  var NO_WIND = new Float32Array(WIND_FLOATS);
  function projectResident(G, r, view, hard, wind2) {
    const { gl, U } = G;
    reachKept ??= reachTable();
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, G.project.tf);
    const pass = (prog, k, vao, into, n, per) => {
      if (!n) return;
      gl.useProgram(prog);
      gl.uniform4fv(U[`${k}View`] ?? null, view);
      gl.uniform4fv(U[`${k}Wind`] ?? null, wind2);
      gl.uniform1f(U[`${k}Hard`] ?? null, hard ? 1 : 0);
      gl.uniform1fv(U[`${k}Reach`] ?? null, reachKept);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, into);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, n * per * 4, gl.STREAM_COPY);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, into);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
    };
    pass(G.project.piece, "jp", r.pvao, G.pinst, r.np, OUT_PIECE);
    pass(G.project.drop, "jd", r.lvao, G.inst, r.nl, OUT_DROP);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(G.vao);
    gl.disable(gl.RASTERIZER_DISCARD);
  }
  function contourOf(mesh) {
    const bounds = boxOf({ mesh, drops: [] }, 0);
    if (!bounds) return null;
    const [x0, y0, x1, y1] = bounds;
    const span2 = Math.min(x1 - x0, y1 - y0);
    const release = Math.max(0, Math.min(1, mesh.release ?? 0));
    return {
      bounds,
      width: Math.max(2, Math.min(6, span2 * 0.06)),
      retreat: span2 * release * (0.08 + 0.42 * release * release)
    };
  }
  function drawGl(G, [fw, fh], items, w, h, W, H, p, night, key, ambient, thicknessView, lens2, air2, ambientColour) {
    const { gl } = G;
    G.counts = { pieces: 0, drops: 0 };
    G.air = air2;
    const eyeSky = !!air2 && lens2[0] > 0 && Math.hypot(air2.at[0] - air2.eye.at[0], air2.at[1] - air2.eye.at[1], air2.at[2] - air2.eye.at[2]) < 0.01;
    if (air2 && lens2[0] > 0) buildAir(G, air2, !!(air2.radiance && eyeSky));
    const rad = air2?.radiance && eyeSky ? radianceOf(G, W, H) : null;
    const target = rad?.fbo ?? null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(G.vao);
    const lights = items.flatMap((it) => "light" in it ? [it.light] : []);
    const farthest = Math.min(...items.flatMap((it) => "field" in it ? [it.field.depth - it.field.lift] : []));
    const kc = key?.colour ?? [1, 1, 1];
    const kmax = Math.max(kc[0], kc[1], kc[2], 1e-3);
    const light2 = key?.colour ? [kc[0] / kmax, kc[1] / kmax, kc[2] / kmax] : [p.light[0] / 255, p.light[1] / 255, p.light[2] / 255];
    const [right, up, front2] = key?.direction ?? [0, 0, 0];
    const length = Math.hypot(right, up, front2);
    const strength = length > 0 ? Math.min(1, Math.max(0, key?.strength ?? 1)) : 0;
    const direction = [right / (length || 1), up / (length || 1), front2 / (length || 1), strength];
    const beyond = (it) => "field" in it && it.field.depth <= -3;
    for (const it of [...items.filter((x) => !beyond(x)), ...items.filter(beyond)]) {
      if ("light" in it) {
        const l = it.light;
        const c = l.sign < 0 ? p.shade : p.light;
        const a = (l.sign < 0 ? p.shadeA : p.lightA) * l.strength;
        if (a <= 2e-3 || l.radius <= 0) continue;
        gl.useProgram(G.light);
        gl.uniform2f(G.U["lRes"] ?? null, w, h);
        gl.uniform1f(
          G.U["lRadL"] ?? null,
          rad && air2?.radiance ? air2.radiance.light / Math.PI * air2.radiance.exposure : 0
        );
        gl.uniform3f(G.U["lGround"] ?? null, p.ground[0] / 255, p.ground[1] / 255, p.ground[2] / 255);
        upload(G, 1, (b, o) => {
          b.set(
            [
              l.x,
              l.y,
              (l.radius / CUT) ** 2,
              0,
              c[0] / 255,
              c[1] / 255,
              c[2] / 255,
              l.sign > 0 && p.add ? 1 : 0,
              a,
              0,
              0,
              0
            ],
            o
          );
        });
        const over = p.add && l.sign > 0 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA;
        gl.blendFuncSeparate(gl.DST_ALPHA, over, gl.DST_ALPHA, over);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
        continue;
      }
      const f = it.field;
      const margin = f.drawn.glow > 0 ? 128 : 48;
      const hard = f.drawn.merge < 1;
      const resident = f.world ? residentFor(G, f.world, hard) : null;
      const box = resident && f.world ? worldBoxOf(resident, f.world.view, margin, w, h) : boxOf(f, margin);
      if (!box || !(f.drops.length || f.mesh || resident?.np || resident?.nl)) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [
        gl.COLOR_ATTACHMENT0,
        gl.COLOR_ATTACHMENT1,
        gl.COLOR_ATTACHMENT2,
        gl.COLOR_ATTACHMENT3,
        gl.DEPTH_ATTACHMENT
      ]);
      gl.viewport(0, 0, fw, fh);
      gl.enable(gl.SCISSOR_TEST);
      const kx = fw / w;
      const ky = fh / h;
      const m = 100;
      const scissor = [
        Math.floor((box[0] - m) * kx),
        Math.floor((h - box[3] - m) * ky),
        Math.ceil((box[2] - box[0] + 2 * m) * kx) + 2,
        Math.ceil((box[3] - box[1] + 2 * m) * ky) + 2
      ];
      gl.scissor(...scissor);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
      gl.clearColor(99, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.clearColor(0, 0, 0, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
      const fluid = f.mesh && ((f.mesh.release ?? 0) > 0 || f.drops.length > 0);
      if (f.mesh) {
        if (fluid) {
          drawMeshField(G, f.mesh, w, h, fw, fh);
          gl.scissor(...scissor);
        } else drawMeshResolved(G, f.mesh, w, h, scissor);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      let K = keptDrops.get(f.key);
      if (resident) K = void 0;
      else if (!K || K.drops !== f.drops || K.hard !== hard) {
        const { pieces: pieces2, lone: lone2 } = keptStrips(f.key, f.drops, hard);
        K = {
          drops: f.drops,
          hard,
          ext: null,
          pieces: pieces2,
          lone: lone2,
          cuts: hard ? cutsOf(pieces2) : null,
          pdata: null,
          ldata: null,
          relief: f.drops.some((d) => d.section === 2)
        };
        keptDrops.set(f.key, K);
      }
      if (resident && f.world) projectResident(G, resident, f.world.uniforms, hard, f.world.wind ?? NO_WIND);
      const { pieces, lone, cuts } = K ?? { pieces: [], lone: [], cuts: null };
      const np = resident ? resident.np : pieces.length;
      const nl = resident ? resident.nl : lone.length;
      G.counts.pieces += np;
      G.counts.drops += nl;
      if (np) {
        gl.useProgram(G.piece);
        gl.uniform2f(G.U["pRes"] ?? null, w, h);
        gl.uniform1f(G.U["pMerge"] ?? null, f.drawn.merge);
        if (K)
          K.pdata ??= packFloats(pieces.length, PL, (b, o) => {
            const pc = pieces[o / PL];
            const a = f.drops[pc.i];
            const c = f.drops[pc.j];
            b.set(
              [
                pc.ax,
                pc.ay,
                pc.bx,
                pc.by,
                pc.ma,
                pc.mb,
                pc.na,
                pc.nb,
                a.rgb[0] / 255,
                a.rgb[1] / 255,
                a.rgb[2] / 255,
                a.weight,
                c.rgb[0] / 255,
                c.rgb[1] / 255,
                c.rgb[2] / 255,
                c.weight,
                a.warmth,
                a.bright,
                a.halo,
                hard ? halfWidthOf(STROKE_SPACING * pc.ma) : 0,
                c.warmth,
                c.bright,
                c.halo,
                // a run's end piece says so by its far half-width's sign
                hard ? (pc.i === pc.j ? -1 : 1) * halfWidthOf(STROKE_SPACING * pc.mb) : 0,
                ...cuts ? cuts.subarray(o / PL * 4, o / PL * 4 + 4) : [0, 0, 0, 0],
                pc.sa,
                pc.sb,
                a.back ? 1 : 0,
                c.back ? 1 : 0,
                a.section ?? 0,
                c.section ?? 0,
                0,
                0
              ],
              o
            );
          });
        if (K?.pdata) uploadData(G, K.pdata, G.pinst);
        gl.bindVertexArray(G.pvao);
        gl.uniform1f(G.U["pRelief"] ?? null, 0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np);
        if (K ? K.relief : resident?.relief) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
          gl.blendEquation(gl.MIN);
          gl.uniform1f(G.U["pRelief"] ?? null, 1);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np);
          gl.uniform1f(G.U["pRelief"] ?? null, 0);
          gl.blendEquation(gl.FUNC_ADD);
          gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
        }
        gl.bindVertexArray(G.vao);
      }
      gl.useProgram(G.field);
      gl.uniform2f(G.U["fRes"] ?? null, w, h);
      gl.uniform1f(G.U["fMerge"] ?? null, f.drawn.merge);
      if (K)
        K.ldata ??= packFloats(lone.length, FL, (b, o) => {
          const d = f.drops[lone[o / FL] ?? -1];
          if (d)
            b.set(
              [
                d.x,
                d.y,
                d.mass,
                d.back ? 1 : 0,
                d.rgb[0] / 255,
                d.rgb[1] / 255,
                d.rgb[2] / 255,
                d.weight,
                d.warmth,
                d.bright,
                d.halo,
                hard ? halfWidthOf(Math.sqrt(d.mass)) : 0,
                d.section ?? 0,
                0,
                0,
                0
              ],
              o
            );
        });
      if (K?.ldata) uploadData(G, K.ldata, G.inst);
      if (nl) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nl);
      if (f.drawn.glow > 0) {
        gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, W, H);
      const k = W / w;
      gl.scissor(
        Math.floor(box[0] * k),
        Math.floor((h - box[3]) * k),
        Math.ceil((box[2] - box[0]) * k) + 2,
        Math.ceil((box[3] - box[1]) * k) + 2
      );
      gl.useProgram(G.ink);
      const U = G.U;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, G.tex[1]);
      gl.uniform1i(U["uF0"] ?? null, 0);
      gl.uniform1i(U["uF1"] ?? null, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, G.tex[2]);
      gl.uniform1i(U["uF2"] ?? null, 2);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, G.tex[3]);
      gl.uniform1i(U["uF3"] ?? null, 3);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, G.relief);
      gl.uniform1i(U["uRel"] ?? null, 4);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(U["uRes"] ?? null, w, h);
      gl.uniform2f(U["uTexel"] ?? null, 1 / G.fw, 1 / G.fh);
      gl.uniform2f(U["uSpan"] ?? null, fw / G.fw, fh / G.fh);
      gl.uniform1f(U["uDepth"] ?? null, f.depth);
      gl.uniform1f(U["uFade"] ?? null, air2 ? 0 : f.fade);
      gl.uniform1f(U["uAZ"] ?? null, MESH_Z0);
      gl.uniform1f(U["uBeyond"] ?? null, f.depth <= -3 ? 1 : 0);
      if (air2) {
        setAir(gl, U, "", air2, lens2[0]);
        for (const i of [0, 1]) {
          gl.activeTexture(gl.TEXTURE13 + i);
          gl.bindTexture(gl.TEXTURE_2D, G.shade[i] ?? null);
          gl.uniform1i(U[i ? "uShM" : "uShX"] ?? null, 13 + i);
        }
        gl.activeTexture(gl.TEXTURE0);
      } else {
        gl.uniform4f(U["uAP"] ?? null, 0, 0, 0, 0);
        const home = DEFAULT_EYE.up;
        gl.uniform3f(U["uEyeUp"] ?? null, home[0], home[1], home[2]);
        gl.uniform3f(U["uCr"] ?? null, 1, 0, 0);
        gl.uniform3f(U["uCu"] ?? null, 0, 1, 0);
        gl.uniform3f(U["uCo"] ?? null, 0, 0, 1);
        gl.uniform1i(U["uAV"] ?? null, 5);
        gl.uniform1i(U["uAVT"] ?? null, 6);
      }
      gl.uniform1f(U["uSoft"] ?? null, f.soft);
      gl.uniform1f(U["uNight"] ?? null, night ? 1 : 0);
      gl.uniform1f(U["uAmb"] ?? null, ambient);
      gl.uniform1f(U["uShape"] ?? null, study.shape);
      gl.uniform1f(U["uView"] ?? null, thicknessView ? 1 : 0);
      G.lens = lens2;
      gl.uniform4f(U["uLens"] ?? null, lens2[0], lens2[1], lens2[2], lens2[3]);
      gl.uniform3f(U["uHorizon"] ?? null, p.ground[0] / 255, p.ground[1] / 255, p.ground[2] / 255);
      gl.uniform3f(U["uEdgeInk"] ?? null, f.ink[0] / 255, f.ink[1] / 255, f.ink[2] / 255);
      gl.uniform3f(U["uLight"] ?? null, light2[0], light2[1], light2[2]);
      gl.uniform3f(U["uKeyC"] ?? null, kc[0], kc[1], kc[2]);
      const dome = ambientColour ?? [kc[0] / kmax, kc[1] / kmax, kc[2] / kmax];
      gl.uniform4f(U["uAC"] ?? null, dome[0], dome[1], dome[2], ambientColour ? 1 : 0);
      gl.uniform1f(U["uLightA"] ?? null, p.lightA);
      gl.uniform4f(U["uDrawn"] ?? null, f.drawn.opacity, f.drawn.translucency, f.drawn.glow, f.coloured ? 1 : 0);
      const bd = f.back ?? f.drawn;
      gl.uniform4f(U["uDrawnB"] ?? null, bd.opacity, bd.translucency, bd.glow, f.coloured ? 1 : 0);
      gl.uniform3f(U["uMat"] ?? null, f.drawn.sheen, 0, f.number);
      const terms = termsOf(f.drawn).slice(0, 4);
      const rb = boxOf(f, 0) ?? [0, 0, 1, 1];
      gl.uniform4f(U["uBox"] ?? null, rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]);
      gl.uniform1i(U["uPN"] ?? null, terms.length);
      const SRC = { noise: 0, along: 1, edge: 2, rest: 3, up: 4 };
      const pack = (row) => [...terms.flatMap(row), ...new Array(16).fill(0)].slice(0, 16);
      gl.uniform4fv(
        U["uPatA[0]"] ?? U["uPatA"] ?? null,
        pack((t) => [SRC[t.source], t.curve === "band" ? 0 : 1, t.at, t.width])
      );
      gl.uniform4fv(
        U["uPatB[0]"] ?? U["uPatB"] ?? null,
        pack((t) => [t.period ?? 0, t.axis === "colour" ? 0 : 1, t.amount, t.toward ? 1 : 0])
      );
      gl.uniform4fv(
        U["uPatC[0]"] ?? U["uPatC"] ?? null,
        pack((t) => [(t.toward?.[0] ?? 0) / 255, (t.toward?.[1] ?? 0) / 255, (t.toward?.[2] ?? 0) / 255, 0])
      );
      gl.uniform2f(U["uLine"] ?? null, f.drawn.outline, f.coloured ? 1 : 0);
      gl.uniform1f(U["uHard"] ?? null, 1 - f.drawn.merge);
      gl.uniform1f(U["uRaster"] ?? null, f.mesh && !fluid ? 1 : 0);
      gl.uniform4fv(U["uKey"] ?? null, direction);
      const scale = Math.max(10, Math.min(h, box[3] - box[1] - 2 * margin)) / 1.75;
      gl.uniform3f(U["uSurface"] ?? null, 0.012 * scale, Math.min(22, Math.max(3, 0.03 * scale)), scale);
      const tn = f.drawn.tint;
      gl.uniform4f(U["uTint"] ?? null, (tn?.[0] ?? 0) / 255, (tn?.[1] ?? 0) / 255, (tn?.[2] ?? 0) / 255, tn ? 1 : 0);
      const reach2 = lightsFor(lights, box);
      const L = new Float32Array(LIGHTS * 4);
      const Ls = new Float32Array(LIGHTS * 2);
      reach2.forEach((l, i) => {
        L.set([l.x, l.y, l.depth, l.radius], i * 4);
        Ls.set([l.strength, l.sign], i * 2);
      });
      gl.uniform1i(U["uN"] ?? null, reach2.length);
      gl.uniform4fv(U["uL"] ?? null, L);
      gl.uniform2fv(U["uLs"] ?? null, Ls);
      const sh = shadowOf(reach2, f, box, f.depth - farthest + GROUND_GAP);
      gl.uniform4f(U["uShadow"] ?? null, -sh[0] * fw / w, sh[1] * fh / h, sh[2], sh[3] * (fw / w / 0.5));
      gl.useProgram(G.ink);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, W, H);
      gl.enable(gl.BLEND);
      if (f.depth <= -3 && rad) gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    }
    if (air2 && lens2[0] > 0 && Math.hypot(air2.at[0] - air2.eye.at[0], air2.at[1] - air2.eye.at[1], air2.at[2] - air2.eye.at[2]) < 0.01) {
      gl.useProgram(G.sky);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      gl.uniform2f(G.U["sky:uRes"] ?? null, w, h);
      gl.uniform4f(G.U["sky:uLens"] ?? null, lens2[0], lens2[1], lens2[2], lens2[3]);
      setAir(gl, G.U, "sky:", air2, lens2[0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (rad && air2?.radiance) {
      gl.useProgram(G.tone);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rad.tex);
      gl.uniform1i(G.U["tone:uT"] ?? null, 0);
      gl.uniform1f(G.U["tone:uPur"] ?? null, air2.radiance.night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
  function radianceOf(G, W, H) {
    const { gl } = G;
    if (G.rad && G.rad.w === W && G.rad.h === H) return G.rad;
    if (G.rad) {
      gl.deleteTexture(G.rad.tex);
      gl.deleteFramebuffer(G.rad.fbo);
    }
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null);
    formats["radiance"] = "RGBA16F / HALF_FLOAT, NEAREST, NEAREST";
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    G.rad = { tex, fbo, w: W, h: H };
    return G.rad;
  }
  var MOON_TEX = /* @__PURE__ */ new WeakMap();
  function moonMap(gl, where) {
    let m = MOON_TEX.get(gl);
    if (!m) {
      const tex = gl.createTexture();
      m = { tex, loaded: false };
      MOON_TEX.set(gl, m);
      gl.activeTexture(gl.TEXTURE11);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([150, 150, 150, 255]));
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.REPEAT],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    if (!m.loaded) {
      const img = moonMapReady();
      if (img) {
        gl.activeTexture(gl.TEXTURE11);
        gl.bindTexture(gl.TEXTURE_2D, m.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        m.loaded = true;
      } else void loadMoonMap();
    }
    gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D, m.tex);
    gl.uniform1i(where, 11);
    gl.activeTexture(gl.TEXTURE0);
  }
  function setAir(gl, U, prefix, a, focal) {
    const at3 = (n) => U[`${prefix}${n}`] ?? null;
    gl.uniform3f(at3("uCam"), a.at[0], a.at[1], a.at[2]);
    gl.uniform3f(at3("uEye"), a.eye.at[0], a.eye.at[1], a.eye.at[2]);
    gl.uniform3f(at3("uEyeUp"), a.eye.up[0], a.eye.up[1], a.eye.up[2]);
    gl.uniform3f(at3("uCr"), a.right[0], a.right[1], a.right[2]);
    gl.uniform3f(at3("uCu"), a.up[0], a.up[1], a.up[2]);
    gl.uniform3f(at3("uCo"), a.out[0], a.out[1], a.out[2]);
    gl.uniform3f(at3("uSun"), a.sun[0], a.sun[1], a.sun[2]);
    const sunV = [a.sun[0], a.sun[1], a.sun[2]];
    const moon = a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]];
    const drawn = drawnMoon(sunV, [moon[0], moon[1], moon[2]]);
    gl.uniform4f(at3("uMoon"), moon[0], moon[1], moon[2], a.moon?.shine ?? 1);
    gl.uniform3f(at3("uMoonD"), drawn[0], drawn[1], drawn[2]);
    const key = a.moon?.key ?? moon;
    gl.uniform3f(at3("uMoonKey"), key[0], key[1], key[2]);
    const ring = ringLight();
    gl.uniform3f(at3("uRing"), ring[0], ring[1], ring[2]);
    moonMap(gl, at3("uMoonMap"));
    const eye = Math.hypot(a.at[0] - a.eye.at[0], a.at[1] - a.eye.at[1], a.at[2] - a.eye.at[2]) < 0.01;
    gl.uniform4f(at3("uAP"), a.range, a.dust, a.strength, focal > 0 ? eye ? 1 : 2 : 0);
    const v = AIR_VOL.get(gl);
    const rad = !!(a.radiance && eye && focal > 0);
    gl.uniform2f(at3("uRad"), rad ? 1 : 0, a.radiance?.exposure ?? 1);
    gl.uniform1f(at3("uE"), a.radiance?.light ?? 1);
    if (v) {
      [v.vol[0], v.vol[1]].forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE5 + i);
        gl.bindTexture(gl.TEXTURE_3D, t);
      });
      v.sky.forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE7 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(at3("uAV"), 5);
    gl.uniform1i(at3("uAVT"), 6);
    gl.uniform1i(at3("uSK"), 7);
    gl.uniform1i(at3("uSKT"), 8);
    gl.uniform1i(at3("uSKS"), 9);
    setClouds(gl, at3, a.clouds, a.sun);
    gl.uniform4f(at3("uLP"), a.land?.extent ?? 1, a.land ? 1 : 0, 0, 0);
  }
  var AIR_VOL = /* @__PURE__ */ new WeakMap();
  function buildAir(G, a, rad) {
    const { gl } = G;
    const key = `${rad}|${a.sun.join(",")}|${a.moon ? `${a.moon.dir.join(",")},${a.moon.shine}` : ""}|${a.dust}|${a.strength}|${a.land ? a.land.size : 0}|${a.eye.at}|${a.eye.up}`;
    let v = AIR_VOL.get(gl);
    if (v?.key === key && (!a.land || G.airLand === a.land)) return;
    G.airLand = a.land;
    gl.activeTexture(gl.TEXTURE10);
    const tex = (target, w, h, d) => {
      const t = gl.createTexture();
      gl.bindTexture(target, t);
      if (target === gl.TEXTURE_3D) gl.texImage3D(target, 0, gl.RGBA32F, w, h, d, 0, gl.RGBA, gl.FLOAT, null);
      else gl.texImage2D(target, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
      formats[target === gl.TEXTURE_3D ? "air volume" : "sky table"] = "RGBA32F / FLOAT, NEAREST, NEAREST";
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    };
    if (!v) {
      v = {
        key: "",
        vol: [tex(gl.TEXTURE_3D, AV_W, AV_H, AV_D), tex(gl.TEXTURE_3D, AV_W, AV_H, AV_D)],
        sky: [tex(gl.TEXTURE_2D, SK_W, SK_H, 0), tex(gl.TEXTURE_2D, SK_W, SK_H, 0), tex(gl.TEXTURE_2D, SK_W, SK_H, 0)],
        fbo: gl.createFramebuffer()
      };
      AIR_VOL.set(gl, v);
    }
    v.key = key;
    const tb = airTextures(gl, a.land);
    const p = G.airvol;
    const at3 = (n) => gl.getUniformLocation(p, n);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, tb.tr);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, tb.ms);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tb.land);
    const shade = (dir, unit3) => {
      gl.activeTexture(gl.TEXTURE0 + unit3);
      gl.bindTexture(gl.TEXTURE_2D, G.shade[unit3 - 11] ?? null);
      if (!a.land) return;
      const k = `${dir.join(",")}|${a.land.size}`;
      if (G.shadeKey[unit3 - 11] === k && G.shadeLand[unit3 - 11] === a.land) return;
      G.shadeKey[unit3 - 11] = k;
      G.shadeLand[unit3 - 11] = a.land;
      const n = Math.min(a.land.size, SHADE_N);
      const t = G.shade[unit3 - 11] ?? gl.createTexture();
      G.shade[unit3 - 11] = t;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, n, n, 0, gl.RG, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.shadowFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.viewport(0, 0, n, n);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
      gl.useProgram(G.shadow);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, tb.land);
      gl.uniform1i(gl.getUniformLocation(G.shadow, "uLand"), 7);
      gl.uniform3f(gl.getUniformLocation(G.shadow, "uDir"), dir[0], dir[1], dir[2]);
      gl.uniform1f(gl.getUniformLocation(G.shadow, "uExt"), a.land.extent);
      gl.uniform1f(gl.getUniformLocation(G.shadow, "uN"), n);
      gl.bindVertexArray(G.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(p);
    };
    shade(a.sun, 11);
    shade(rad ? a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]] : a.sun, 12);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(at3("uTr"), 5);
    gl.uniform1i(at3("uMs"), 6);
    gl.uniform1i(at3("uLand"), 7);
    gl.uniform1i(at3("uShX"), 11);
    gl.uniform1i(at3("uShM"), 12);
    gl.uniform3f(at3("uSun"), a.sun[0], a.sun[1], a.sun[2]);
    const mdir = a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]];
    gl.uniform4f(at3("uMoon"), mdir[0], mdir[1], mdir[2], a.moon?.shine ?? 1);
    gl.uniform4f(at3("uAP"), a.range, a.dust, a.strength, 1);
    gl.uniform3f(at3("uEye"), a.eye.at[0], a.eye.at[1], a.eye.at[2]);
    gl.uniform3f(at3("uEyeUp"), a.eye.up[0], a.eye.up[1], a.eye.up[2]);
    gl.uniform4f(at3("uLP"), a.land?.extent ?? 1, a.land ? 1 : 0, 0, 0);
    gl.uniform2f(at3("uRad"), rad ? 1 : 0, 1);
    const slice = at3("uSlice");
    gl.bindFramebuffer(gl.FRAMEBUFFER, v.fbo);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(G.vao);
    gl.viewport(0, 0, AV_W, AV_H);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, null, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.NONE]);
    for (let i = 0; i < AV_D; i++) {
      const dist = i === 0 ? 1e-4 : AV_D0 * (Math.exp(AV_L * i / (AV_D - 1)) - 1);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, v.vol[0], 0, i);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, v.vol[1], 0, i);
      gl.uniform4f(slice, dist, rad ? 1 : 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.viewport(0, 0, SK_W, SK_H);
    for (const [i, t] of v.sky.entries())
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gl.uniform4f(slice, -1, rad ? 1 : 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  var AIR_TEX = /* @__PURE__ */ new WeakMap();
  function airTextures(gl, land2) {
    let t = AIR_TEX.get(gl);
    const makeTex = (internal, format, w, h, data) => {
      const tx = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.FLOAT, data);
      formats[w === TR_W ? "transmittance" : w === MS_W ? "multiple scattering" : "land heights (irradiance table)"] = `${internal === gl.RGBA16F ? "RGBA16F" : "R16F"} / uploaded as FLOAT, LINEAR, LINEAR`;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tx;
    };
    if (!t) {
      const tb = airTables();
      t = {
        tr: makeTex(gl.RGBA16F, gl.RGBA, TR_W, TR_H, tb.tr),
        ms: makeTex(gl.RGBA16F, gl.RGBA, MS_W, MS_H, tb.ms),
        land: makeTex(gl.R16F, gl.RED, 1, 1, new Float32Array(1))
      };
      AIR_TEX.set(gl, t);
    }
    if (land2 && t.kept !== land2) {
      t.kept = land2;
      gl.deleteTexture(t.land);
      t.land = makeTex(
        gl.R16F,
        gl.RED,
        land2.size,
        land2.size,
        land2.data.map((v) => v / 1e3)
      );
    }
    return t;
  }
  function drawMeshField(G, m, w, h, fw, fh) {
    const { gl, U } = G;
    const profile = contourOf(m);
    if (!profile) return;
    const { bounds, width, retreat } = profile;
    const [x0, y0, x1, y1] = bounds;
    const sx = fw / w;
    const sy = fh / h;
    const pad = width + 4;
    const left = Math.max(0, Math.floor((x0 - pad) * sx));
    const bottom = Math.max(0, Math.floor((h - y1 - pad) * sy));
    const right = Math.min(fw, Math.ceil((x1 + pad) * sx));
    const top = Math.min(fh, Math.ceil((h - y0 + pad) * sy));
    if (left >= right || bottom >= top) return;
    gl.scissor(left, bottom, right - left, top - bottom);
    G.contourBuffer ??= {
      raw: gl.createTexture(),
      targets: [gl.createTexture(), gl.createTexture()],
      fbo: gl.createFramebuffer(),
      w: 0,
      h: 0
    };
    const c = G.contourBuffer;
    gl.activeTexture(gl.TEXTURE0);
    if (c.w !== G.fw || c.h !== G.fh) {
      c.w = G.fw;
      c.h = G.fh;
      for (const tex of [c.raw, ...c.targets]) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, c.w, c.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      }
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, gl.TEXTURE_2D, c.raw, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawMesh(G, m, w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, gl.TEXTURE_2D, G.tex[3], 0);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo);
    gl.useProgram(G.contour);
    gl.uniform4i(U["contour:uBox"] ?? null, left, bottom, right, top);
    gl.uniform1i(U["contour:uSource"] ?? null, 0);
    let a = c.targets[0];
    let b = c.targets[1];
    const jump = (from, to, step) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform1i(U["contour:uStep"] ?? null, step);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    jump(c.raw, a, 0);
    const reach2 = (retreat + width) * Math.max(sx, sy) + 2;
    for (let step = 2 ** Math.floor(Math.log2(reach2)); step >= 1; step /= 2) {
      jump(a, b, step);
      [a, b] = [b, a];
    }
    jump(a, b, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    gl.useProgram(G.surface);
    gl.bindTexture(gl.TEXTURE_2D, b);
    gl.uniform1i(U["surface:uContour"] ?? null, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, c.raw);
    gl.uniform1i(U["surface:uSurface"] ?? null, 1);
    gl.uniform2f(U["surface:uPixels"] ?? null, 1 / sx, 1 / sy);
    gl.uniform1f(U["surface:uRetreat"] ?? null, retreat);
    gl.uniform1f(U["surface:uWidth"] ?? null, width);
    gl.uniform3f(U["surface:uColour"] ?? null, m.rgb[0] / 255, m.rgb[1] / 255, m.rgb[2] / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
  }
  var meshGl = /* @__PURE__ */ new WeakMap();
  function meshAttribs(gl) {
    const at3 = (i, n, o) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 80, o);
    };
    at3(0, 3, 0);
    at3(1, 3, 12);
    at3(2, 1, 24);
    at3(3, 1, 28);
    at3(4, 3, 32);
    at3(5, 3, 44);
    at3(6, 3, 56);
    at3(7, 2, 68);
  }
  var zRanges = /* @__PURE__ */ new WeakMap();
  function drawMeshResolved(G, m, w, h, scissor) {
    const { gl } = G;
    let ms = G.msaa;
    if (!ms || ms.w !== G.fw || ms.h !== G.fh) {
      if (ms) {
        gl.deleteFramebuffer(ms.fbo);
        for (const r of [...ms.rbs, ms.depth]) gl.deleteRenderbuffer(r);
      }
      const fbo = gl.createFramebuffer();
      const rbs = [0, 1, 2, 3].map(() => gl.createRenderbuffer());
      const depth = gl.createRenderbuffer();
      ms = { fbo, rbs, depth, w: G.fw, h: G.fh };
      G.msaa = ms;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      rbs.forEach((r, i) => {
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA16F, G.fw, G.fh);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, r);
      });
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT16, G.fw, G.fh);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fbo);
    gl.scissor(...scissor);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawMesh(G, m, w, h);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.fbo);
    const [sx, sy, sw, sh] = scissor;
    for (let i = 0; i < 4; i++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.drawBuffers([0, 1, 2, 3].map((j) => j === i ? gl.COLOR_ATTACHMENT0 + i : gl.NONE));
      gl.blitFramebuffer(
        sx,
        sy,
        sx + sw,
        sy + sh,
        sx,
        sy,
        sx + sw,
        sy + sh,
        gl.COLOR_BUFFER_BIT | (i === 0 ? gl.DEPTH_BUFFER_BIT : 0),
        gl.NEAREST
      );
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
  }
  function drawMesh(G, m, w, h) {
    const { gl } = G;
    let z0 = Number.POSITIVE_INFINITY;
    let z1 = Number.NEGATIVE_INFINITY;
    for (const { pos } of m.occludedBy ? [m, m.occludedBy] : [m]) {
      let r = zRanges.get(pos);
      if (!r) {
        r = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
        for (let i = 2; i < pos.length; i += 3) {
          const z = pos[i] ?? 0;
          r[0] = Math.min(r[0], z);
          r[1] = Math.max(r[1], z);
        }
        zRanges.set(pos, r);
      }
      z0 = Math.min(z0, r[0]);
      z1 = Math.max(z1, r[1]);
    }
    const draw = (pos, tri, nrm, occlusion, thick, colour, world) => {
      let e = meshGl.get(tri);
      if (e && e.gl !== gl) e = void 0;
      if (!e) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        meshAttribs(gl);
        const tbuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tbuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
        e = { gl, vao, buf, pos: null, nrm, occlusion, thick, colour, world };
        meshGl.set(tri, e);
      } else {
        gl.bindVertexArray(e.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, e.buf);
      }
      if (e.pos !== pos || e.nrm !== nrm || e.occlusion !== occlusion || e.thick !== thick || e.colour !== colour || e.world !== world) {
        const v = new Float32Array(pos.length / 3 * 20);
        for (let i = 0, j = 0; i < pos.length; i += 3, j += 20) {
          v[j] = pos[i] ?? 0;
          v[j + 1] = pos[i + 1] ?? 0;
          v[j + 2] = pos[i + 2] ?? 0;
          v[j + 3] = nrm?.[i] ?? 0;
          v[j + 4] = nrm?.[i + 1] ?? 0;
          v[j + 5] = nrm?.[i + 2] ?? 1;
          v[j + 6] = occlusion?.[i / 3] ?? 0;
          v[j + 7] = thick?.[i / 3] ?? 1;
          v[j + 8] = colour?.[i] ?? 0;
          v[j + 9] = colour?.[i + 1] ?? 0;
          v[j + 10] = colour?.[i + 2] ?? 0;
          v[j + 11] = world?.pos[i] ?? 0;
          v[j + 12] = world?.pos[i + 1] ?? 0;
          v[j + 13] = world?.pos[i + 2] ?? 0;
          v[j + 14] = world?.nrm[i] ?? 0;
          v[j + 15] = world?.nrm[i + 1] ?? 1;
          v[j + 16] = world?.nrm[i + 2] ?? 0;
          v[j + 17] = world?.horizon[i / 3 * 2] ?? 0;
          v[j + 18] = world?.horizon[i / 3 * 2 + 1] ?? 0;
        }
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
        Object.assign(e, { pos, nrm, occlusion, thick, colour, world });
      }
      gl.drawElements(gl.TRIANGLES, tri.length, tri instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    };
    gl.useProgram(G.mesh);
    gl.uniform2f(G.U["mRes"] ?? null, w, h);
    MESH_Z0 = z0;
    gl.uniform2f(G.U["mZ"] ?? null, z0, z1 + 1e-3);
    gl.uniform3f(G.U["mCol"] ?? null, m.rgb[0] / 255, m.rgb[1] / 255, m.rgb[2] / 255);
    gl.uniform1f(G.U["mOwn"] ?? null, m.colour ? 1 : 0);
    gl.uniform4f(G.U["mLens"] ?? null, G.lens[0], G.lens[1], G.lens[2], G.lens[3]);
    gl.uniform2f(G.U["mClear"] ?? null, m.clear?.[0] ?? 0, m.clear?.[1] ?? 0);
    gl.uniform3f(G.U["mMore"] ?? null, m.warmth ?? 0, m.bright ?? 0, m.halo ?? 0);
    gl.bindVertexArray(G.mvao);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.mbuf);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (m.occludedBy) {
      gl.colorMask(false, false, false, false);
      draw(m.occludedBy.pos, m.occludedBy.tri);
      gl.colorMask(true, true, true, true);
    }
    const air2 = G.air;
    const placed = !!(m.world && air2);
    gl.uniform1f(G.U["mWorld"] ?? null, placed ? 1 : 0);
    if (air2) {
      gl.uniform3f(G.U["mCr"] ?? null, air2.right[0], air2.right[1], air2.right[2]);
      gl.uniform3f(G.U["mCu"] ?? null, air2.up[0], air2.up[1], air2.up[2]);
      gl.uniform3f(G.U["mCo"] ?? null, air2.out[0], air2.out[1], air2.out[2]);
      gl.uniform3f(G.U["mSun"] ?? null, air2.sun[0], air2.sun[1], air2.sun[2]);
      gl.uniform3f(G.U["mEye"] ?? null, air2.eye.at[0], air2.eye.at[1], air2.eye.at[2]);
      setClouds(gl, (n) => G.U[`m${n.slice(1)}`] ?? null, air2.clouds, air2.sun);
      const mk = air2.moon?.key ?? [-air2.sun[0], -air2.sun[1], -air2.sun[2]];
      gl.uniform3f(G.U["mMoonKey"] ?? null, mk[0], mk[1], mk[2]);
    } else {
      gl.uniform1i(G.U["mCN"] ?? null, 11);
      gl.uniform1i(G.U["mCT"] ?? null, 12);
    }
    draw(m.pos, m.tri, m.nrm, m.occlusion, m.thickness, m.colour, placed ? m.world : void 0);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(G.vao);
  }
  function cutsOf(pieces) {
    const out = new Float32Array(pieces.length * 4);
    const at3 = /* @__PURE__ */ new Map();
    pieces.forEach((pc, k) => {
      const L = Math.hypot(pc.bx - pc.ax, pc.by - pc.ay) || 1;
      const ux = (pc.bx - pc.ax) / L;
      const uy = (pc.by - pc.ay) / L;
      out[k * 4] = ux;
      out[k * 4 + 1] = uy;
      const ends = [[pc.i, 0, ux, uy]];
      if (pc.i !== pc.j) ends.push([pc.j, 1, -ux, -uy]);
      for (const [drop2, end, dx, dy] of ends) {
        const list = at3.get(drop2) ?? [];
        list.push({ k, end, dx, dy });
        at3.set(drop2, list);
      }
    });
    for (const list of at3.values()) {
      const [x, y] = list;
      if (!x || !y || list.length !== 2) continue;
      for (const [me, other] of [
        [x, y],
        [y, x]
      ]) {
        let nx = me.dx - other.dx;
        let ny = me.dy - other.dy;
        const l = Math.hypot(nx, ny);
        if (l < 1e-6) {
          nx = me.dx;
          ny = me.dy;
        } else {
          nx /= l;
          ny /= l;
        }
        out[me.k * 4 + me.end * 2] = nx;
        out[me.k * 4 + me.end * 2 + 1] = ny;
      }
    }
    return out;
  }
  function lightsFor(lights, box) {
    const cx = ((box[0] ?? 0) + (box[2] ?? 0)) / 2;
    const cy = ((box[1] ?? 0) + (box[3] ?? 0)) / 2;
    const half = Math.hypot((box[2] ?? 0) - cx, (box[3] ?? 0) - cy);
    return lights.filter((l) => l.strength > 0 && l.radius > 0 && Math.hypot(l.x - cx, l.y - cy) < l.radius + half).map((l) => ({ l, s: l.strength * (1 - Math.min(1, Math.hypot(l.x - cx, l.y - cy) / (l.radius + half))) })).sort((a, b) => b.s - a.s).slice(0, LIGHTS).map((x) => x.l);
  }
  function shadowOf(reach2, f, box, gap) {
    const cx = ((box[0] ?? 0) + (box[2] ?? 0)) / 2;
    const cy = ((box[1] ?? 0) + (box[3] ?? 0)) / 2;
    const amb = ambientShadow(f.lift);
    const key = reach2.find((l) => l.sign > 0 && l.depth > f.depth);
    if (!key) return [0, amb.offset, amb.strength, amb.blur];
    const dz = (key.depth - f.depth) * DEPTH_PX;
    const dx = key.x - cx;
    const dy = key.y - cy;
    const n = Math.hypot(dx, dy, dz) || 1;
    const [sx, sy] = shadowShift([dx / n, dy / n, dz / n], gap + LIFT_DEPTH * f.lift);
    const a = key.strength * Math.max(0, 1 - Math.hypot(dx, dy) / key.radius);
    const k = Math.min(1, a * 1.5);
    return [sx * k, amb.offset + (sy - amb.offset) * k, Math.max(SHADOW * k, amb.strength), amb.blur];
  }
  function meshPath(mesh) {
    const path = new Path2D();
    const { pos, tri } = mesh;
    for (let i = 0; i + 2 < tri.length; i += 3) {
      const a = (tri[i] ?? 0) * 3;
      let b = (tri[i + 1] ?? 0) * 3;
      let c = (tri[i + 2] ?? 0) * 3;
      const x = pos[a] ?? 0;
      const y = pos[a + 1] ?? 0;
      const area = ((pos[b] ?? 0) - x) * ((pos[c + 1] ?? 0) - y) - ((pos[b + 1] ?? 0) - y) * ((pos[c] ?? 0) - x);
      if (area < 0) [b, c] = [c, b];
      path.moveTo(x, y);
      path.lineTo(pos[b] ?? 0, pos[b + 1] ?? 0);
      path.lineTo(pos[c] ?? 0, pos[c + 1] ?? 0);
      path.closePath();
    }
    return path;
  }
  function canvasMeshField(g, mesh, nx, ny, cell) {
    const field = new Float32Array(nx * ny);
    const profile = contourOf(mesh);
    if (!profile) return field;
    g.clearRect(0, 0, nx, ny);
    g.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
    g.fillStyle = "#fff";
    g.fill(meshPath(mesh));
    g.resetTransform();
    const data = g.getImageData(0, 0, nx, ny).data;
    const inside = (i) => (data[i * 4 + 3] ?? 0) >= 128;
    field.fill(Infinity);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const mark = inside(i);
        if (x > 0 && inside(i - 1) !== mark || x + 1 < nx && inside(i + 1) !== mark || y > 0 && inside(i - nx) !== mark || y + 1 < ny && inside(i + nx) !== mark)
          field[i] = 0.5;
      }
    for (const d of [1, -1]) {
      for (let j = 0; j < field.length; j++) {
        const i = d > 0 ? j : field.length - 1 - j;
        const x = i % nx;
        let best = field[i] ?? Infinity;
        if (x - d >= 0 && x - d < nx) best = Math.min(best, (field[i - d] ?? Infinity) + 1);
        const row = i - d * nx;
        if (row >= 0 && row < field.length) {
          best = Math.min(best, (field[row] ?? Infinity) + 1);
          if (x > 0) best = Math.min(best, (field[row - 1] ?? Infinity) + Math.SQRT2);
          if (x + 1 < nx) best = Math.min(best, (field[row + 1] ?? Infinity) + Math.SQRT2);
        }
        field[i] = best;
      }
    }
    for (let i = 0; i < field.length; i++) {
      const distance = (field[i] ?? Infinity) * (inside(i) ? cell : -cell);
      field[i] = Math.max(0, Math.min(2, 1 + (distance - profile.retreat) / profile.width));
    }
    return field;
  }
  function drawFlatMesh(g, field, mesh, ground) {
    const colour = mesh.rgb.map((c, i) => c + ((ground[i] ?? 0) - c) * field.fade);
    g.fillStyle = `rgb(${colour.join(" ")})`;
    g.globalAlpha = Math.max(field.drawn.opacity, field.drawn.outline * 0.35);
    g.fill(meshPath(mesh));
    g.globalAlpha = 1;
  }
  function drawCanvas(g, items, w, h, dpr, p) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const cell = 3;
    const nx = Math.ceil(w / cell);
    const ny = Math.ceil(h / cell);
    const off = document.createElement("canvas");
    off.width = nx;
    off.height = ny;
    const og = off.getContext("2d");
    if (!og) return;
    for (const it of items) {
      if ("light" in it) continue;
      const { mesh } = it.field;
      const ds = it.field.world ? worldToPage(it.field.world.drops, it.field.world.view) : it.field.drops;
      const fluid = mesh && ((mesh.release ?? 0) > 0 || ds.length > 0) ? canvasMeshField(og, mesh, nx, ny, cell) : null;
      if (mesh && !fluid) drawFlatMesh(g, it.field, mesh, p.ground);
      if (!ds.length && !fluid) continue;
      const { pieces, lone } = keptStrips(it.field.key, ds);
      const img = og.createImageData(nx, ny);
      const px = img.data;
      for (let gy = 0; gy < ny; gy++)
        for (let gx = 0; gx < nx; gx++) {
          const x = (gx + 0.5) * cell;
          const y = (gy + 0.5) * cell;
          let F = fluid?.[gy * nx + gx] ?? 0;
          let r = F * (mesh?.rgb[0] ?? 0);
          let gg = F * (mesh?.rgb[1] ?? 0);
          let b = F * (mesh?.rgb[2] ?? 0);
          let wt = F;
          let wm = 0;
          for (const k of lone) {
            const d = ds[k];
            const v = shareAt(d, x, y);
            if (!v) continue;
            F += v;
            r += v * d.rgb[0];
            gg += v * d.rgb[1];
            b += v * d.rgb[2];
            wt += v * d.weight;
            wm += v * d.warmth;
          }
          for (const pc of pieces) {
            const { v, s } = pieceAt(pc, x, y);
            if (!v) continue;
            const a2 = ds[pc.i];
            const c = ds[pc.j];
            F += v;
            r += v * (a2.rgb[0] + (c.rgb[0] - a2.rgb[0]) * s);
            gg += v * (a2.rgb[1] + (c.rgb[1] - a2.rgb[1]) * s);
            b += v * (a2.rgb[2] + (c.rgb[2] - a2.rgb[2]) * s);
            wt += v * (a2.weight + (c.weight - a2.weight) * s);
            wm += v * (a2.warmth + (c.warmth - a2.warmth) * s);
          }
          const line = it.field.drawn.outline * (1 - Math.min(1, Math.max(0, (thickness(F) - 0.08) / 0.2)));
          const a = coverage({ F, weight: F > 0 ? wt / F : 0, warmth: 0, grey: 0 }) * Math.max(it.field.drawn.opacity, line);
          if (a <= 0) continue;
          const j = (gy * nx + gx) * 4;
          const ink = it.field.ink;
          const give = Math.min(1, Math.max(0, wm / F + it.field.drawn.glow));
          [r / F, gg / F, b / F].forEach((v, k) => {
            const c = v + ((ink[k] ?? 0) - v) * line;
            px[j + k] = c + ((p.ground[k] ?? 0) - c) * it.field.fade * (1 - give);
          });
          px[j + 3] = 255 * a;
        }
      og.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(off, 0, 0, w, h);
    }
  }

  // src/ink/hit.ts
  var onInk = (ds, x, y) => coverage(fieldAt(ds, x, y)) >= 0.5;
  function pick(targets, x, y, tol = 0) {
    const near = [...targets].sort((a, b) => b.depth - a.depth || b.order - a.order);
    for (const t of near) if (t.under(x, y)) return t.item;
    for (let r = 2; r <= tol; r += 2)
      for (const t of near)
        for (let k = 0; k < 12; k++)
          if (t.under(x + r * Math.cos(k * Math.PI / 6), y + r * Math.sin(k * Math.PI / 6))) return t.item;
    return null;
  }

  // src/ink/size.ts
  var MARGIN = 0.08;

  // src/ink/name.ts
  var FLOOR_PX = 11;
  function fitName(o) {
    const floor = FLOOR_PX * o.text;
    const want = Math.min(o.most * o.text, o.room / Math.max(1e-6, o.perPx));
    const named = o.named ? want >= floor * (1 - MARGIN) : want >= floor * (1 + MARGIN);
    return { px: Math.max(floor, want), named };
  }

  // src/ink/places.ts
  var PAGE = { x: 0, y: 0, s: 1 };
  var inFrame = (f, p) => [f.x + p[0] * f.s, f.y + p[1] * f.s];
  var partFrame = (whole, at3, lift = 1) => {
    const [x, y] = inFrame(whole, at3);
    return { x, y, s: whole.s * lift };
  };
  function boxOf2(ds) {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const d of ds) {
      const r = radiusOf(d);
      x0 = Math.min(x0, d.x - r);
      y0 = Math.min(y0, d.y - r);
      x1 = Math.max(x1, d.x + r);
      y1 = Math.max(y1, d.y + r);
    }
    return x0 <= x1 ? [x0, y0, x1, y1] : [0, 0, 0, 0];
  }
  function measure(ds, place2, tris = []) {
    if ("drop" in place2) {
      const d = ds[place2.drop];
      if (!d) return [0, 0];
      const r = radiusOf(d) * place2.share;
      return [d.x + Math.cos(place2.angle) * r, d.y + Math.sin(place2.angle) * r];
    }
    if ("box" in place2) {
      const [x0, y0, x1, y1] = boxOf2(ds);
      return [x0 + (x1 - x0) * place2.box[0], y0 + (y1 - y0) * place2.box[1]];
    }
    if ("tri" in place2) {
      const a = ds[tris[place2.tri * 3] ?? -1];
      const b = ds[tris[place2.tri * 3 + 1] ?? -1];
      const c = ds[tris[place2.tri * 3 + 2] ?? -1];
      if (!a || !b || !c) return [0, 0];
      const [u, v, w] = place2.weights;
      return [a.x * u + b.x * v + c.x * w, a.y * u + b.y * v + c.y * w];
    }
    return onStroke(ds, place2.along, place2.across);
  }
  function onStroke(ds, along, across) {
    const first = ds[0];
    if (!first) return [0, 0];
    if (ds.length === 1) return [first.x, first.y + radiusOf(first) * across];
    let total = 0;
    for (let i = 1; i < ds.length; i++) {
      const a = ds[i - 1];
      const b = ds[i];
      if (a && b) total += Math.hypot(b.x - a.x, b.y - a.y);
    }
    let want = Math.min(1, Math.max(0, along)) * total;
    for (let i = 1; i < ds.length; i++) {
      const a = ds[i - 1];
      const b = ds[i];
      if (!a || !b) continue;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (want <= l || i === ds.length - 1) {
        const u = l > 0 ? Math.min(1, want / l) : 0;
        const r = radiusOf(a) + (radiusOf(b) - radiusOf(a)) * u;
        const nx = l > 0 ? -(b.y - a.y) / l : 0;
        const ny = l > 0 ? (b.x - a.x) / l : 1;
        return [a.x + (b.x - a.x) * u + nx * r * across, a.y + (b.y - a.y) * u + ny * r * across];
      }
      want -= l;
    }
    return [first.x, first.y];
  }

  // src/ink/states.ts
  var REST = { hover: 0, focus: 0, press: 0, selected: 0 };
  var interactionOf = (x) => Math.max(0.5 * x.hover, x.focus, x.press);
  function effectOf(x) {
    const a = interactionOf(x);
    return { lift: 0.25 * a + x.selected, bright: Math.min(1, 0.6 * a + 0.4 * x.press), halo: a };
  }
  var RATE = 14;
  function approach(x, want, dt, still) {
    if (still || dt <= 0 || Math.abs(want - x) < 3e-3) return want;
    return x + (want - x) * Math.min(1, dt * RATE);
  }

  // src/ink/scene.ts
  var AIR_STRENGTH = 32;
  var MOVING_SCALE = 0.5;
  var SETTLE = 150;
  var all = /* @__PURE__ */ new Set();
  var raf = 0;
  var last = -1;
  function wake() {
    if (!raf && typeof requestAnimationFrame === "function") raf = requestAnimationFrame(loop);
  }
  function loop(now) {
    raf = 0;
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1e3);
    last = now;
    let busy = false;
    for (const s of all) if (s.visible && s.step(dt)) busy = true;
    if (busy) wake();
    else last = -1;
  }
  var devs = /* @__PURE__ */ new WeakMap();
  function scene(canvas2, o = {}) {
    const cv = canvas2;
    const clock = o.clock ?? (() => performance.now());
    const inputs = {
      palette: palettes.gilded,
      key: null,
      night: false,
      camera: null,
      ambient: 1,
      ambientColour: null,
      eye: DEFAULT_EYE,
      view: null,
      still: false,
      text: 1
    };
    const things = [];
    const sat = [];
    const handles = /* @__PURE__ */ new Map();
    const events = new AbortController();
    let order = 0;
    let zoomTo = { th: null, k: 0 };
    let drawnZoom = NO_ZOOM;
    let fixed = null;
    let dirty = true;
    let counts = { drops: 0, fields: 0, lights: 0 };
    let downOn = null;
    let hovered = null;
    const warned = /* @__PURE__ */ new WeakSet();
    const NOTHING = [];
    const worldy = /* @__PURE__ */ new WeakMap();
    const inWorld = (ds) => {
      let w = worldy.get(ds);
      if (w === void 0) {
        w = ds.every((d) => d.z !== void 0);
        worldy.set(ds, w);
      }
      return w;
    };
    const live = o.live ?? true;
    const onBack = () => {
      dirty = true;
      wake();
    };
    const R = renderer(cv, onBack);
    const frameOf = (t) => {
      const w = fixed?.w ?? cv.clientWidth;
      const h = fixed?.h ?? cv.clientHeight;
      return {
        t,
        w,
        h,
        night: inputs.night,
        still: inputs.still,
        text: inputs.text,
        number: o.number ?? 0,
        palette: inputs.palette
      };
    };
    const zoomOf = (f) => {
      const z = zoomTo.th;
      if (!z || zoomTo.k <= 0) return NO_ZOOM;
      const Z = Math.max(1, Math.min(f.w, f.h) * 0.6 / Math.max(1, z.width));
      return {
        target: [z.xf.x, z.xf.y],
        depth: z.depth,
        centre: [f.w / 2, f.h / 2],
        Z,
        k: f.still ? zoomTo.k >= 0.5 ? 1 : 0 : zoomTo.k
      };
    };
    const projected = /* @__PURE__ */ new WeakMap();
    const seen2 = (l, pos, nrm, tri) => {
      const kept3 = projected.get(pos);
      if (kept3 && kept3.key === l.key && kept3.nrm === nrm && kept3.tri === tri) return kept3.out;
      const out = projectMesh(l, pos, nrm, tri);
      projected.set(pos, { key: l.key, nrm, tri, out });
      return out;
    };
    const value = (v, f) => typeof v === "function" ? v(f) : v;
    const pageOf = (th) => {
      if (!th.world || !th.view) return th.page;
      const key = th.view.variant === "zoom" ? "" : th.view.lens.key;
      if (th.lazy && th.lazy.local === th.local && th.lazy.key === key) return th.lazy.page;
      const page = worldToPage(th.local, th.view);
      th.lazy = { local: th.local, key, page };
      return page;
    };
    function layout(f) {
      for (const th of things) {
        const s2 = th.spec;
        th.local = value(s2.drops, f) ?? [];
        th.mat = value(s2.material, f) ?? {};
        const at3 = value(s2.at, f);
        const depth = value(s2.depth, f);
        const whole = th.whole;
        const { lift } = effectOf(th.now);
        if (whole) {
          th.xf = partFrame(whole.xf, at3 ? measure(whole.local, at3, whole.spec.tris) : [0, 0], liftScale(lift));
          th.depth = s2.grown ? whole.depth : (depth ?? whole.depth) + lift;
          th.root = s2.grown ? whole.root : th;
        } else {
          const box = at3 && "box" in at3 ? at3.box : [0, 0];
          th.xf = partFrame(PAGE, [box[0] * f.w, box[1] * f.h], liftScale(lift));
          th.depth = (depth ?? 0) + lift;
          th.root = th;
        }
        if (th === zoomTo.th) {
          const [x0, y0, x1, y1] = boxOf2(th.local);
          th.width = Math.max(x1 - x0, y1 - y0) * th.xf.s;
        }
      }
      const zm = zoomOf(f);
      drawnZoom = zm;
      const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : void 0;
      const view = cam ? projection(cam, f) : void 0;
      const theView = cam && view ? cameraView(cam, f) : null;
      const uni = theView ? viewUniforms(theView) : null;
      for (const th of things) {
        th.view = theView;
        th.world = !!theView && th.local.length > 0 && !th.spec.mesh && inWorld(th.local);
        if (th.world && theView) {
          th.page = NOTHING;
          th.pageFrom = null;
          th.pageBox = null;
          const b2 = pageBoxOf(boundsOf(th.local), theView);
          th.size = b2 ? Math.max(b2[2] - b2[0], b2[3] - b2[1]) : Math.max(f.w, f.h);
          th.mesh = null;
          continue;
        }
        const k = scaleAt(zm, th.depth);
        const m2 = (th.xf.s * k) ** 2;
        const pk = `${view?.key ?? ""}|${zm.target}|${zm.depth}|${zm.centre}|${zm.Z}|${zm.k}|${th.xf.x},${th.xf.y},${th.xf.s}|${th.depth}`;
        if (!(th.pageFrom && th.pageFrom.local === th.local && th.pageFrom.key === pk)) {
          th.pageFrom = { local: th.local, key: pk };
          th.page = th.local.flatMap((d) => {
            const w = view && d.z !== void 0 ? [d.x, d.y, d.z] : void 0;
            if (w && view) {
              const q2 = view.project(w);
              const px = view.size(w);
              if (!q2 || px <= 0) return [];
              return [
                {
                  x: q2[0],
                  y: q2[1],
                  mass: d.mass * px * px,
                  weight: d.weight,
                  warmth: d.warmth,
                  grey: d.grey,
                  ...d.section ? { section: d.section } : {},
                  ...d.back ? { back: d.back } : {},
                  ...d.colour ? { colour: d.colour } : {}
                }
              ];
            }
            const p = project(zm, inFrame(th.xf, [d.x, d.y]), th.depth);
            return [
              {
                x: p[0],
                y: p[1],
                mass: d.mass * m2,
                weight: d.weight,
                warmth: d.warmth,
                grey: d.grey,
                ...d.section ? { section: d.section } : {},
                ...d.back ? { back: d.back } : {},
                ...d.colour ? { colour: d.colour } : {}
              }
            ];
          });
          th.pageBox = boxOf2(th.page);
        }
        const b = th.pageBox;
        th.size = Math.max(b[2] - b[0], b[3] - b[1]);
        const m = value(th.spec.mesh, f);
        if (m && view && (m.release ?? 0) < 1) {
          const sk = th.seenFrom;
          const w = sk && sk.key === view.key && sk.pos === m.pos && sk.nrm === m.nrm && sk.tri === m.tri ? sk.out : seen2(view, m.pos, m.nrm, m.tri);
          th.seenFrom = { key: view.key, pos: m.pos, nrm: m.nrm, tri: m.tri, out: w };
          th.mesh = {
            pos: w.pos,
            nrm: w.nrm ?? m.nrm,
            tri: w.tri ?? m.tri,
            ...m.occlusion && { occlusion: m.occlusion },
            ...m.thickness && { thickness: m.thickness },
            ...m.colour && { colour: m.colour },
            ...m.world && { world: m.world },
            ...m.release === void 0 ? {} : { release: m.release }
          };
        } else if (m && (m.release ?? 0) < 1) {
          const onPage = (local) => {
            if (zm.k === 0 && th.xf.s === 1 && th.xf.x === 0 && th.xf.y === 0) return local;
            const pos = new Float32Array(local.length);
            for (let i = 0; i + 2 < local.length; i += 3) {
              const p = project(zm, inFrame(th.xf, [local[i] ?? 0, local[i + 1] ?? 0]), th.depth);
              pos[i] = p[0];
              pos[i + 1] = p[1];
              pos[i + 2] = (local[i + 2] ?? 0) * th.xf.s * k;
            }
            return pos;
          };
          th.mesh = {
            pos: onPage(m.pos),
            nrm: m.nrm,
            tri: m.tri,
            ...m.occlusion && { occlusion: m.occlusion },
            ...m.thickness && { thickness: m.thickness },
            ...m.colour && { colour: m.colour },
            ...m.release === void 0 ? {} : { release: m.release },
            ...m.occludedBy && { occludedBy: { pos: onPage(m.occludedBy.pos), tri: m.occludedBy.tri } }
          };
        } else th.mesh = null;
      }
      const fields = /* @__PURE__ */ new Map();
      const items = [];
      const pal2 = coloursOf(f.palette, f.night);
      const pool = /* @__PURE__ */ new Map();
      const rootOf = (th) => {
        if (th.root !== th || !(th.mat.merge !== void 0 && th.mat.merge > 0)) return th.root;
        const first = pool.get(th.depth);
        if (first) return first;
        pool.set(th.depth, th);
        return th;
      };
      for (const th of things) {
        if (!th.world && !th.page.length && !th.mesh) continue;
        const mat = th.mat;
        const surface = surfaceOf(mat, pal2);
        const root = rootOf(th);
        const mixed = mat.colour === void 0 !== (th.root.mat.colour === void 0);
        if (th.root !== th && (saysDrawn(mat) || mixed) && !warned.has(th)) {
          warned.add(th);
          console.warn(
            "ink: a grown part is drawn as its whole is (and glows as its whole does); only its colour is its own"
          );
        }
        let fl = fields.get(root);
        if (!fl) {
          const c = cue(root.depth, zm.k > 0 ? zm.depth : 0);
          fl = {
            key: root,
            drops: [],
            depth: root.depth,
            lift: effectOf(root.now).lift,
            drawn: drawnOf(root.mat),
            back: root.mat.backFace ? drawnOf({ ...root.mat, ...root.mat.backFace }) : void 0,
            number: hash01(root.order),
            coloured: root.mat.colour !== void 0,
            ink: pal2.ink,
            fade: c.fade,
            soft: c.soft
          };
          fields.set(root, fl);
        }
        fl.drawn = drawnOf(root.mat);
        fl.back = root.mat.backFace ? drawnOf({ ...root.mat, ...root.mat.backFace }) : void 0;
        items.push({ field: fl });
        const { bright, halo } = effectOf(th.now);
        const shows = (d) => d.opacity <= 0 && d.glow <= 0 && d.outline <= 0 ? 1 : 0;
        if (th.mesh)
          fl.mesh = { ...th.mesh, rgb: surface, bright, halo, clear: [shows(fl.drawn), shows(fl.back ?? fl.drawn)] };
        const backColour = mat.backFace?.colour;
        const source = th.world ? th.local : th.page;
        let pd = th.pageDrops.find(
          (p) => p.page === source && p.surface === surface && p.pal === pal2 && p.back === backColour && p.bright === bright && p.halo === halo
        );
        if (!pd) {
          let cw = Number.NaN;
          let cg = Number.NaN;
          let rgb2 = surface;
          const out = [];
          for (const d of source) {
            if (d.warmth !== cw || d.grey !== cg) {
              cw = d.warmth;
              cg = d.grey;
              rgb2 = dropColour(surface, pal2, cw, cg);
            }
            out.push({
              x: d.x,
              y: d.y,
              ...th.world && d.z !== void 0 ? { z: d.z } : {},
              ...th.world && d.normal ? { normal: d.normal } : {},
              ...th.world && d.sway ? { sway: d.sway } : {},
              mass: d.mass,
              rgb: d.back && backColour ? dropColour(backColour, pal2, cw, cg) : d.colour ? dropColour(d.colour, pal2, cw, cg) : rgb2,
              back: d.back ?? false,
              section: d.section === "folded" ? 1 : d.section === "grooved" ? -1 : d.section === "raised" ? 2 : 0,
              weight: d.weight,
              warmth: d.warmth,
              grey: d.grey,
              of: th.order,
              bright,
              halo
            });
          }
          pd = { page: source, surface, pal: pal2, back: backColour, bright, halo, out };
          th.pageDrops = [pd, ...th.pageDrops.filter((p) => p.page === source)].slice(0, 4);
        }
        if (th.world && theView && uni && !fl.drops.length && !fl.world)
          fl.world = { drops: pd.out, view: theView, uniforms: uni, wind: windUniforms(value(th.spec.wind, f)) };
        else {
          if (fl.world) {
            fl.drops = worldToPage(fl.world.drops, fl.world.view);
            delete fl.world;
          }
          const add = th.world && theView ? worldToPage(pd.out, theView) : pd.out;
          fl.drops = fl.drops.length ? fl.drops.concat(add) : add;
        }
      }
      for (const th of things) {
        const l = value(th.spec.light, f);
        if (!l) continue;
        const k = scaleAt(zm, th.depth);
        const p = project(zm, [th.xf.x, th.xf.y], th.depth);
        items.push({
          light: {
            x: p[0],
            y: p[1],
            depth: th.depth,
            radius: l.radius * th.xf.s * k,
            strength: l.strength,
            sign: l.sign ?? 1
          }
        });
      }
      const depthOf = (it) => "light" in it ? it.light.depth - 1e-6 : it.field.depth;
      items.sort((a, b) => depthOf(a) - depthOf(b));
      counts = {
        drops: items.reduce(
          (a, it) => a + ("field" in it ? it.field.drops.length + (it.field.world?.drops.length ?? 0) : 0),
          0
        ),
        fields: fields.size,
        lights: items.length - fields.size
      };
      return items;
    }
    function placeAll(f, dt) {
      let busy = false;
      for (const s2 of sat) {
        const th = s2.th;
        const p = th.local.length ? measure(th.local, s2.place, th.spec.tris) : [0, 0];
        const q2 = project(drawnZoom, inFrame(th.xf, [p[0], p[1]]), th.depth);
        const fit = fitName({ perPx: s2.perPx, room: th.size * 0.72, text: f.text, most: 17, named: s2.named });
        s2.named = fit.named;
        s2.el.style.fontSize = `${fit.px.toFixed(2)}px`;
        const want = fit.named ? 1 : 0;
        if (s2.button) s2.el.tabIndex = fit.named ? 0 : -1;
        s2.el.setAttribute("aria-hidden", String(!fit.named));
        const step = f.still ? 1 : Math.min(1, dt * 8);
        s2.shown += (want - s2.shown) * (dt <= 0 ? 1 : step);
        if (Math.abs(want - s2.shown) < 0.01) s2.shown = want;
        else busy = true;
        s2.el.style.opacity = s2.shown.toFixed(3);
        s2.el.style.visibility = s2.shown > 0 ? "visible" : "hidden";
        const x = cv.offsetLeft + q2[0] - s2.el.offsetWidth / 2;
        const y = cv.offsetTop + q2[1] - s2.el.offsetHeight / 2;
        s2.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      }
      return busy;
    }
    function ease2(dt) {
      let busy = false;
      for (const th of things)
        for (const k of ["hover", "focus", "press", "selected"]) {
          th.now[k] = approach(th.now[k], th.want[k], dt, inputs.still);
          if (th.now[k] !== th.want[k]) busy = true;
        }
      return busy;
    }
    const pageDpr = () => Math.min(o.maxDpr ?? 2, window.devicePixelRatio || 1);
    function lensOf(f) {
      const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : void 0;
      return cam ? projection(cam, f).lens : [0, 0, 0, 0];
    }
    let lit;
    const radianceAt = (sun2, moon) => {
      const eye = inputs.eye;
      const k = `${sun2.map((c) => c.toFixed(4))}|${moon?.map((c) => c.toFixed(4))}|${eye.at}|${eye.up}`;
      if (!lit || lit.k !== k) {
        const sky2 = moon && moonSky(sun2, moon);
        lit = { k, r: exposureFromAir(sun2, lightFromAir(sun2, sky2, eye), sky2 ? phaseLevel(sky2) : 1, eye), sky: sky2 };
      }
      return lit;
    };
    function airOf(f) {
      const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : void 0;
      if (!cam || cam.fov <= 0) return null;
      for (const th of handles.values()) {
        const a = th.spec.air;
        if (!a) continue;
        const l = projection(cam, f);
        const sun2 = value(a.sun, f) ?? [0, 1, 0];
        const moonAt = a.moon ? value(a.moon, f) : void 0;
        const rad = a.land ? radianceAt(sun2, moonAt) : void 0;
        const range = Math.hypot(cam.at[0] - cam.to[0], cam.at[1] - cam.to[1], cam.at[2] - cam.to[2]) || 1;
        return {
          at: cam.at,
          eye: inputs.eye,
          right: l.right,
          up: l.up,
          out: l.out,
          range,
          sun: sun2,
          dust: value(a.dust, f) ?? 1,
          ...a.clouds && { clouds: value(a.clouds, f) },
          strength: a.land ? airShare(rad?.sky?.sunShare ?? 1) : AIR_STRENGTH,
          ...rad && { radiance: rad.r },
          ...rad && {
            moon: {
              dir: rad.sky?.dir ?? [-sun2[0], -sun2[1], -sun2[2]],
              key: rad.r.key,
              shine: rad.sky ? moonLevel(rad.sky) : 1
            }
          },
          ...a.land && { land: a.land }
        };
      }
      return null;
    }
    let lastDraw = -1e9;
    let settle2;
    function render(t, dt) {
      const f = frameOf(t);
      if (!f.w || !f.h) return false;
      const busy = ease2(dt);
      const items = layout(f);
      const now = performance.now();
      const moving = !fixed && now - lastDraw < SETTLE;
      lastDraw = now;
      if (moving) {
        clearTimeout(settle2);
        settle2 = setTimeout(() => {
          dirty = true;
          wake();
        }, SETTLE + 10);
      }
      const scale = globalThis.phyScale ?? (moving ? MOVING_SCALE : 1);
      const dpr = (fixed?.dpr ?? pageDpr()) * scale;
      R.draw(
        items,
        f.w,
        f.h,
        dpr,
        coloursOf(f.palette, f.night),
        f.night,
        inputs.key,
        inputs.ambient,
        inputs.view === "thickness",
        lensOf(f),
        airOf(f),
        inputs.ambientColour
      );
      return placeAll(f, dt) || busy;
    }
    const me = {
      visible: false,
      step(dt) {
        if (!(live || dirty)) return false;
        dirty = false;
        const began = performance.now();
        if (render(clock(), dt)) dirty = true;
        frameTimed(performance.now() - began, performance.now());
        return dirty || live;
      }
    };
    all.add(me);
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) me.visible = e.isIntersecting;
        dirty = true;
        wake();
      },
      { rootMargin: "80px" }
    );
    io.observe(cv);
    const ro = new ResizeObserver(() => {
      dirty = true;
      wake();
    });
    ro.observe(cv);
    const targets = () => things.filter((th) => sat.some((x) => x.th === th && x.button && x.named)).map((th) => ({ item: th, depth: th.depth, order: th.order, under: (x, y) => onInk(pageOf(th), x, y) }));
    const buttonOf = (th) => sat.find((x) => x.th === th && x.button)?.el;
    function listen(c) {
      const options = { signal: events.signal };
      const at3 = (e) => {
        const r = c.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };
      const hoverOn = (th) => {
        if (th === hovered) return;
        if (hovered) hovered.want.hover = 0;
        if (th) th.want.hover = 1;
        hovered = th;
        c.style.cursor = th ? "pointer" : "";
        wake();
      };
      c.addEventListener(
        "pointermove",
        (e) => {
          const [x, y] = at3(e);
          hoverOn(e.pointerType === "touch" ? null : pick(targets(), x, y, 6));
        },
        options
      );
      c.addEventListener("pointerleave", () => hoverOn(null), options);
      c.addEventListener("pointercancel", () => hoverOn(null), options);
      c.addEventListener(
        "pointerdown",
        (e) => {
          const [x, y] = at3(e);
          downOn = pick(targets(), x, y, 6);
          if (downOn) {
            downOn.want.press = 1;
            wake();
          }
        },
        options
      );
      const up = (e) => {
        const th = downOn;
        downOn = null;
        if (!th) return;
        th.want.press = 0;
        wake();
        const [x, y] = at3(e);
        if (e.type === "pointerup" && pick(targets(), x, y, 6) === th) buttonOf(th)?.click();
      };
      c.addEventListener("pointerup", up, options);
      c.addEventListener("pointercancel", up, options);
      c.addEventListener("pointerleave", up, options);
    }
    listen(cv);
    const find = (t) => handles.get(t);
    const s = {
      get canvas() {
        return cv;
      },
      add(spec) {
        if (events.signal.aborted) throw new Error("ink: this scene has been destroyed");
        const whole = spec.whole && find(spec.whole);
        if (spec.whole && !whole) throw new Error("ink: a whole must be in the same scene");
        const th = {
          spec,
          handle: { spec },
          order: order++,
          local: [],
          xf: PAGE,
          depth: 0,
          mat: {},
          page: [],
          pageFrom: null,
          pageBox: null,
          world: false,
          view: null,
          lazy: null,
          seenFrom: null,
          pageDrops: [],
          mesh: null,
          root: void 0,
          whole,
          width: 0,
          size: 0,
          now: { ...REST },
          want: { ...REST }
        };
        th.root = th;
        things.push(th);
        handles.set(th.handle, th);
        dirty = true;
        wake();
        return th.handle;
      },
      remove(t) {
        const th = find(t);
        if (!th) return;
        things.splice(things.indexOf(th), 1);
        handles.delete(t);
        for (const part of things) if (part.whole === th) part.whole = void 0;
        for (let j = sat.length - 1; j >= 0; j--) {
          const attachment = sat[j];
          if (attachment?.th !== th) continue;
          attachment.detach();
          sat.splice(j, 1);
        }
        if (zoomTo.th === th) zoomTo = { th: null, k: 0 };
        if (downOn === th) downOn = null;
        if (hovered === th) {
          hovered = null;
          cv.style.cursor = "";
        }
        dirty = true;
        wake();
      },
      destroy() {
        events.abort();
        all.delete(me);
        io.disconnect();
        ro.disconnect();
        R.destroy();
        for (const attachment of sat) attachment.detach();
        sat.length = things.length = 0;
        handles.clear();
        devs.delete(s);
        if (hovered) cv.style.cursor = "";
        downOn = hovered = null;
        zoomTo = { th: null, k: 0 };
      },
      set(inp) {
        Object.assign(inputs, Object.fromEntries(Object.entries(inp).filter(([, v]) => v !== void 0)));
        dirty = true;
        wake();
      },
      sit(el2, t, place2) {
        const th = find(t);
        if (!th) throw new Error("sit: that thing is not in this scene");
        const earlier = sat.findIndex((a) => a.el === el2);
        if (earlier >= 0) sat.splice(earlier, 1)[0]?.detach();
        const oldStyle = el2.getAttribute("style");
        const oldHidden = el2.getAttribute("aria-hidden");
        const oldTab = el2.getAttribute("tabindex");
        const attached = new AbortController();
        const options = { signal: attached.signal };
        let observer;
        const button = el2 instanceof HTMLButtonElement;
        el2.style.position = "absolute";
        el2.style.left = "0";
        el2.style.top = "0";
        el2.style.whiteSpace = "nowrap";
        const keep = el2.style.fontSize;
        el2.style.fontSize = "100px";
        const perPx = Math.max(0.01, el2.scrollWidth / 100);
        el2.style.fontSize = keep;
        if (button) {
          el2.style.pointerEvents = "none";
          el2.addEventListener(
            "focus",
            () => {
              th.want.focus = el2.matches(":focus-visible") ? 1 : 0;
              wake();
            },
            options
          );
          const ARIA = ["aria-pressed", "aria-selected", "aria-checked"];
          const readSelected = () => {
            th.want.selected = ARIA.some((k) => el2.getAttribute(k) === "true") ? 1 : 0;
            wake();
          };
          readSelected();
          observer = new MutationObserver(readSelected);
          observer.observe(el2, {
            attributes: true,
            attributeFilter: ARIA
          });
          el2.addEventListener(
            "blur",
            () => {
              th.want.focus = 0;
              th.want.press = 0;
              wake();
            },
            options
          );
          el2.addEventListener(
            "keydown",
            (e) => {
              if (e.key === "Enter" || e.key === " ") {
                th.want.press = 1;
                wake();
              }
            },
            options
          );
          el2.addEventListener(
            "keyup",
            () => {
              th.want.press = 0;
              wake();
            },
            options
          );
        }
        const detach = () => {
          attached.abort();
          observer?.disconnect();
          th.want.focus = th.want.press = th.want.selected = 0;
          for (const [name, previous] of [
            ["style", oldStyle],
            ["aria-hidden", oldHidden],
            ["tabindex", oldTab]
          ]) {
            if (previous === null) el2.removeAttribute(name);
            else el2.setAttribute(name, previous);
          }
        };
        sat.push({ el: el2, th, place: place2, button, perPx, named: false, shown: 0, detach });
        dirty = true;
        wake();
      },
      zoom(t, k) {
        zoomTo = { th: t ? find(t) ?? null : null, k };
        dirty = true;
        wake();
      },
      where(t, place2) {
        const th = find(t);
        if (!th) return null;
        const p = measure(th.local, place2, th.spec.tris);
        const q2 = project(drawnZoom, inFrame(th.xf, [p[0], p[1]]), th.depth);
        return { x: q2[0], y: q2[1], depth: th.depth, size: th.size };
      },
      hit(x, y, tol = 6) {
        const th = pick(
          things.map((t) => ({
            item: t,
            depth: t.depth,
            order: t.order,
            under: (px, py) => onInk(pageOf(t), px, py)
          })),
          x,
          y,
          tol
        );
        return th ? th.handle : null;
      },
      draw() {
        dirty = true;
        wake();
      }
    };
    devs.set(s, {
      frame: (t, states) => {
        for (const [thing, a] of states ?? []) {
          const th = find(thing);
          if (th) Object.assign(th.want, a);
        }
        render(t, 0);
      },
      finish: () => R.finish(),
      size: (w, h, dpr) => {
        fixed = { w, h, dpr };
      },
      restore: () => {
        fixed = null;
        dirty = true;
        wake();
      },
      pixels: () => R.pixels(),
      pageSize: () => ({ w: cv.clientWidth, h: cv.clientHeight, dpr: pageDpr() }),
      kind: () => R.kind,
      counts: () => ({ ...counts, pieces: R.counts.pieces })
    });
    return s;
  }

  // src/ink/primitives.ts
  var change = (ds, to, k) => ds.map((d) => ({
    ...d,
    mass: to.mass === void 0 ? d.mass : mix(d.mass, to.mass, k),
    weight: to.weight === void 0 ? d.weight : mix(d.weight, to.weight, k),
    warmth: to.warmth === void 0 ? d.warmth : mix(d.warmth, to.warmth, k),
    grey: to.grey === void 0 ? d.grey : mix(d.grey, to.grey, k)
  }));

  // src/ink/verbs.ts
  var lay2 = (ds, k) => ds.map((d, i) => change([d], { mass: 0 }, 1 - ease(k * ds.length - i))[0] ?? d);
  var bloom = (d, k, f) => {
    const u = clamp01(k);
    const r = radiusOf(d);
    return { radius: f.still ? r * 3 : r * (1.2 + 3.5 * Math.sqrt(u)), strength: (1 - u) ** 1.5 };
  };

  // src/phylomorph/plants.ts
  var PI = Math.PI;
  var clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
  var smooth4 = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var mixC = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
  var mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  var hex2 = (s) => [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16));
  function hueRot(c, deg) {
    const a = deg * PI / 180;
    const co = Math.cos(a);
    const si = Math.sin(a);
    const k = (1 - co) / 3;
    const q2 = Math.sqrt(1 / 3) * si;
    return [
      c[0] * (co + k) + c[1] * (k - q2) + c[2] * (k + q2),
      c[0] * (k + q2) + c[1] * (co + k) + c[2] * (k - q2),
      c[0] * (k - q2) + c[1] * (k + q2) + c[2] * (co + k)
    ];
  }
  function partNo(no, name) {
    let h = Math.imul(no >>> 0 ^ 2654435769, 2246822507);
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 13;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 16;
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed;
    return () => {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var stream = (no, name) => mulberry32(partNo(no, name));
  var C = {
    leaf: hex2("#4b7932"),
    young: hex2("#a9c455"),
    under: hex2("#a8bc9e"),
    grass: hex2("#5b8737"),
    grassY: hex2("#a2c05a"),
    straw: hex2("#dbc791"),
    fox: hex2("#8ea44d"),
    stem: hex2("#587e37"),
    wood: hex2("#5f4d3e")
  };
  var TR = {
    leaf: [0.58, 0.88, 0.26],
    young: [0.84, 0.97, 0.42],
    grass: [0.7, 0.9, 0.3],
    straw: [1, 0.92, 0.62],
    wood: [0.5, 0.4, 0.3]
  };
  var SHAPES = {
    lance: { p: 0.6, q: 1.15, r: 0.15, nv: 8 },
    oval: { p: 0.5, q: 0.85, r: 0.3, nv: 6 },
    toothed: { p: 0.55, q: 0.95, r: 0.26, nv: 7, serr: 0.17 },
    round: { p: 0.42, q: 0.42, r: 0.42, nv: 0 }
  };
  var PF = {};
  for (const [k, sh] of Object.entries(SHAPES)) {
    const { p, q: q2 } = sh;
    const m = p / (p + q2);
    const nrm = 1 / (m ** p * (1 - m) ** q2);
    PF[k] = (s0) => {
      const s = clamp(s0);
      let v = nrm * s ** p * (1 - s) ** q2;
      if (sh.serr) {
        const t = s * 10 % 1;
        const d = sh.serr * smooth4(0.12, 0.3, s) * (1 - smooth4(0.8, 0.96, s));
        v *= 1 - d + d * t;
      }
      return v;
    };
  }
  function spine(x0, y0, len, n, head2) {
    let x = x0;
    let y = y0;
    const P = [{ x, y, a: head2(0) }];
    const ds = len / n;
    for (let i = 1; i <= n; i++) {
      const a = head2((i - 0.5) / n);
      x += Math.cos(a) * ds;
      y += Math.sin(a) * ds;
      P.push({ x, y, a: head2(i / n) });
    }
    return P;
  }
  function at(P, s) {
    const n = P.length - 1;
    const x = clamp(s) * n;
    const i = Math.min(n - 1, Math.floor(x));
    const f = x - i;
    const p = P[i];
    const q2 = P[i + 1];
    return { x: p.x + (q2.x - p.x) * f, y: p.y + (q2.y - p.y) * f, a: p.a + (q2.a - p.a) * f };
  }
  var quadPts = (x0, y0, cx, cy, x1, y1, n = 5) => {
    const o = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      o.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
    }
    return o;
  };
  var pts = (P) => P.map((p) => [p.x, p.y]);
  function tissue(out, o) {
    out.push({
      kind: "tissue",
      path: pts(o.P),
      left: o.hl,
      right: o.hr,
      colour: o.col,
      T: o.T,
      through: o.through,
      z: o.z,
      ...o.folded ? { section: "folded" } : {}
    });
    if (!o.veins) return;
    for (const v of veinPaths(o)) {
      const hw = (s) => Math.max(0.9, 1.6 * v.hw(s));
      out.push({
        kind: v.kind,
        path: v.path,
        left: hw,
        right: hw,
        colour: o.col,
        T: o.T,
        through: o.through,
        z: o.z,
        section: "round"
      });
    }
  }
  function veinPaths(o) {
    const { P, hl, hr } = o;
    const n = P.length - 1;
    const z = o.z ?? 1;
    const vw = Math.max(0.45, (o.veinW ?? 0.7) * (0.6 + 0.4 * z));
    const end = o.veins === "fan" ? 0.78 : 0.9;
    const nrm = (p, sd) => [-Math.sin(p.a) * sd, Math.cos(p.a) * sd];
    const quad = quadPts;
    const out = [];
    if (o.veins !== "fan") {
      const mid = [];
      for (let i = 0; i <= n; i++) {
        if (i / n > end) {
          const e = at(P, end);
          mid.push([e.x, e.y]);
          break;
        }
        const p = P[i];
        mid.push([p.x, p.y]);
      }
      out.push({ kind: "midrib", path: mid, hw: (s) => vw * 0.5 * (1.3 - 0.85 * s) });
    }
    if (o.veins === "net") {
      const nv = o.nv ? o.nv : 6;
      for (let k = 1; k <= nv; k++) {
        const s0 = 0.05 + 0.8 * k / (nv + 1);
        const s1 = Math.min(0.96, s0 + 0.14);
        const A = at(P, s0);
        const B = at(P, s1);
        for (const sd of [1, -1]) {
          const hf = sd > 0 ? hl : hr;
          const h0 = hf(s0);
          const h1 = hf(s1);
          if (h1 < 2.2) continue;
          const nA = nrm(A, sd);
          const nB = nrm(B, sd);
          out.push({
            kind: "vein",
            path: quad(
              A.x,
              A.y,
              A.x + nA[0] * h0 * 0.5 + Math.cos(A.a) * h0 * 0.2,
              A.y + nA[1] * h0 * 0.5 + Math.sin(A.a) * h0 * 0.2,
              B.x + nB[0] * h1 * 0.78,
              B.y + nB[1] * h1 * 0.78
            ),
            hw: (s) => vw * 0.3 * (1 - 0.7 * s)
          });
        }
      }
    } else if (o.veins === "parallel") {
      for (const f of [0.5, -0.5]) {
        const line = [];
        for (let i = 0; i <= n; i++) {
          const s = i / n;
          if (s > 0.85) break;
          const p = P[i];
          const hf = f > 0 ? hl : hr;
          const nn = nrm(p, 1);
          line.push([p.x + nn[0] * hf(s) * f, p.y + nn[1] * hf(s) * f]);
        }
        out.push({ kind: "vein", path: line, hw: (s) => vw * 0.3 * (1 - 0.6 * s) });
      }
    } else if (o.veins === "fan") {
      const B = at(P, end);
      const m = at(P, 0.45);
      const p0 = P[0];
      for (const f of [-0.6, -0.28, 0, 0.28, 0.6]) {
        const hf = f > 0 ? hl : hr;
        const nn = nrm(B, 1);
        const h = hf(end) * f;
        const hm = hf(0.45) * f * 0.8;
        const nm = nrm(m, 1);
        out.push({
          kind: "vein",
          path: quad(p0.x, p0.y, m.x + nm[0] * hm, m.y + nm[1] * hm, B.x + nn[0] * h, B.y + nn[1] * h),
          hw: (s) => vw * 0.32 * (1 - 0.6 * s)
        });
      }
    }
    return out;
  }
  function leaf(x0, y0, a, o) {
    const out = [];
    let x = x0;
    let y = y0;
    const z = o.z ?? 1;
    const gs = o.side ?? (Math.cos(a) >= 0 ? 1 : -1);
    const op = o.open ?? 1;
    const name = o.shape ? o.shape : "oval";
    const sh = SHAPES[name];
    const pf = PF[name];
    const vr = o.n != null ? stream(o.n, "look") : null;
    const hueD = vr ? (vr() - 0.5) * 8 : 0;
    const litD = vr ? 1 + (vr() - 0.5) * 0.12 : 1;
    const sizeK = vr ? 1 + (vr() - 0.5) * 0.3 : 1;
    const cup = vr ? (vr() - 0.5) * 0.24 : 0;
    const nvD = vr ? Math.round((vr() - 0.5) * 2.2) : 0;
    const tw = vr ? (vr() - 0.5) * 1.2 : 0;
    if ((o.pet ?? 0) > 0.5) {
      const PP = spine(x, y, o.pet ?? 0, 3, (s) => a + 0.2 * gs * s);
      const w = o.petW ? o.petW : 0.9;
      tissue(out, { P: PP, hl: () => w, hr: () => w, col: C.stem, T: TR["leaf"], through: 0.3, z: z - 1e-3 });
      const end = PP[3];
      x = end.x;
      y = end.y;
    }
    const len = o.len * sizeK;
    if (len < 1) return out;
    const curl = (1 - op) * 2.6;
    const cs = gs;
    const P = spine(
      x,
      y,
      len,
      sh.serr ? 34 : 48,
      (s) => a + (o.droop ?? 0.3) * gs * s ** 1.6 + cs * curl * s ** 2.4 + (o.tw ?? 0) * s
    );
    const W = len * sh.r * (o.wf ?? 1);
    const twK = (s) => Math.max(0.4, Math.abs(Math.cos(tw * s)));
    const L0 = op >= 1 ? (s) => W * pf(s) : (s) => W * pf(s) * clamp(op * 1.8 - s * 0.8, 0.07, 1);
    const hl = (s) => L0(s) * (1 + cup) * twK(s);
    const hr = (s) => L0(s) * (1 - cup) * twK(s);
    const col = mul(hueRot(C.leaf, hueD), litD);
    tissue(out, {
      P,
      hl,
      hr,
      col,
      T: TR["leaf"],
      through: 0.84,
      folded: true,
      veins: "net",
      nv: Math.max(3, (sh.nv ?? 0) + nvD),
      z
    });
    return out;
  }
  function twig(P, M, z) {
    const hw = (s) => M * 7e-3 * (1 - 0.5 * s) + 0.5;
    return [
      { kind: "tissue", path: pts(P), left: hw, right: hw, colour: C.wood, T: TR["wood"], through: 0.05, z }
    ];
  }

  // src/phylomorph/growth.ts
  var partNo2 = partNo;
  function mulberry322(a) {
    return () => {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var rng2 = (no, name) => mulberry322(partNo2(no, name));
  function hash(a, b, c) {
    let h = 2654435769;
    for (const n of [a, b, c]) {
      h = Math.imul(h ^ (n | 0), 2246822507);
      h ^= h >>> 13;
      h = Math.imul(h, 3266489909);
      h ^= h >>> 16;
    }
    return (h >>> 0) / 4294967296;
  }
  function vnoise(seed, ch, x) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), a = hash(seed, ch, i), b = hash(seed, ch, i + 1);
    return a + (b - a) * u;
  }
  var at2 = (P, s) => {
    const n = P.length - 1, x = clamp2(s) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, p = P[i], q2 = P[i + 1];
    return { x: p.x + (q2.x - p.x) * f, y: p.y + (q2.y - p.y) * f, a: p.a + (q2.a - p.a) * f };
  };
  function stroke2(E, o) {
    E.parts.push(o);
  }
  function glow(E, x, y, r, a, o = {}) {
    E.parts.push({ glow: true, x, y, r, a, z: o.z ?? 1 });
  }
  var TAU3 = Math.PI * 2;
  var PI2 = Math.PI;
  var clamp2 = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
  var smooth5 = (a, b, x) => {
    const t = clamp2((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var mix2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  var mul2 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  var hex3 = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  var sig = (t, t0, d) => smooth5(0, 1, (t - t0) / d);
  var tAt = (y, t0, d) => t0 + d * (0.5 - Math.sin(Math.asin(1 - 2 * clamp2(y)) / 3));
  var spr = (x) => x <= 0 ? 0 : 1 - Math.exp(-6 * x) * (Math.cos(9.5 * x) + 0.63 * Math.sin(9.5 * x));
  var bone = (k, a, x, y, w = 1) => ({ k, a, x, y, w });
  var ROD = (s) => 0.75 * (1 - (1 - s) ** 3);
  var byDist = (x0, y0, L, p = 1) => (s, x, y) => clamp2(Math.hypot(x - x0, y - y0) / L) ** p;
  var C2 = {
    leaf: hex3("#4b7932"),
    young: hex3("#a9c455"),
    under: hex3("#a8bc9e"),
    grass: hex3("#5b8737"),
    grassY: hex3("#a2c05a"),
    straw: hex3("#dbc791"),
    fox: hex3("#8ea44d"),
    wheatG: hex3("#8fae55"),
    wheatR: hex3("#d6ad58"),
    plumeY: hex3("#b9a58f"),
    plumeR: hex3("#efe5cf"),
    stem: hex3("#587e37"),
    wood: hex3("#5f4d3e"),
    oldWood: hex3("#4d4540"),
    bud: hex3("#7d4f37"),
    scale: hex3("#b07a50"),
    seed: hex3("#c49b6b"),
    coty: hex3("#7ea248"),
    root: hex3("#efe5d0"),
    centre: hex3("#6f4f1a"),
    anther: hex3("#f0bd45"),
    needle: hex3("#2f5a3a"),
    needleY: hex3("#93bf5c"),
    vine: hex3("#5f8a3c")
  };
  var TR2 = {
    leaf: [0.58, 0.88, 0.26],
    young: [0.84, 0.97, 0.42],
    grass: [0.7, 0.9, 0.3],
    straw: [1, 0.92, 0.62],
    wood: [0.5, 0.4, 0.3]
  };
  var PETAL = { gold: hex3("#f2be44"), rose: hex3("#e98aa4"), white: hex3("#f4f0e6"), violet: hex3("#8d5fcf") };
  var PETAL_T = { gold: [1, 0.82, 0.34], rose: [1, 0.6, 0.66], white: [1, 0.97, 0.86], violet: [0.72, 0.52, 1] };
  var SHAPES2 = {
    lance: { p: 0.6, q: 1.15, r: 0.15, nv: 8 },
    oval: { p: 0.5, q: 0.85, r: 0.3, nv: 6 },
    toothed: { p: 0.55, q: 0.95, r: 0.26, nv: 7, serr: 0.17 },
    round: { p: 0.42, q: 0.42, r: 0.42, nv: 0 },
    petalRound: { p: 1.25, q: 0.42, r: 0.34 },
    petalPointed: { p: 0.8, q: 0.95, r: 0.28 },
    sepal: { p: 0.5, q: 1.2, r: 0.2 },
    bud: { p: 0.7, q: 0.75, r: 0.36 },
    spikelet: { p: 0.7, q: 0.8, r: 0.34 }
  };
  var PF2 = {};
  for (const [k, sh] of Object.entries(SHAPES2)) {
    const { p, q: q2 } = sh, m = p / (p + q2), nrm = 1 / (m ** p * (1 - m) ** q2);
    PF2[k] = (s) => {
      s = clamp2(s);
      let v = nrm * s ** p * (1 - s) ** q2;
      if (sh.serr) {
        const t = s * 10 % 1, d = sh.serr * smooth5(0.12, 0.3, s) * (1 - smooth5(0.8, 0.96, s));
        v *= 1 - d + d * t;
      }
      return v;
    };
  }
  var BLADE = (s) => (0.78 + 0.22 * smooth5(0, 0.12, s)) * (s < 0.5 ? 1 : ((1 - s) / 0.5) ** 0.85);
  function spine2(x, y, len, n, head2) {
    const P = [{ x, y, a: head2(0) }], ds = len / n;
    for (let i = 1; i <= n; i++) {
      const a = head2((i - 0.5) / n);
      x += Math.cos(a) * ds;
      y += Math.sin(a) * ds;
      P.push({ x, y, a: head2(i / n) });
    }
    return P;
  }
  var ptsP = (q2) => {
    const P = [], n = q2.length / 2;
    for (let i = 0; i < n; i++) {
      const j0 = Math.max(0, i - 1), j1 = Math.min(n - 1, i + 1);
      P.push({ x: q2[2 * i], y: q2[2 * i + 1], a: Math.atan2(q2[2 * j1 + 1] - q2[2 * j0 + 1], q2[2 * j1] - q2[2 * j0]) });
    }
    return P;
  };
  function dot4(E, x, y, rx, ry, ang, o) {
    const c = Math.cos(ang), s = Math.sin(ang);
    stroke2(E, {
      through: 0,
      rim: 0.6,
      ...o,
      P: spine2(x - c * rx, y - s * rx, 2 * rx, 6, () => ang),
      hw: (u) => ry * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) + 0.15
    });
  }
  function bead(E, x, y, r, z, col, k, air2) {
    if (k < 0.03 || r < 0.3) return;
    dot4(E, x, y, r, r, 0, { col: mul2(col, 0.55), alpha: 0.9 * Math.min(1, k * 3), z, rim: 3, rimPx: 2, air: air2 });
  }
  function hueRot2(c, deg) {
    const a = deg * PI2 / 180, co = Math.cos(a), si = Math.sin(a), k = (1 - co) / 3, q2 = Math.sqrt(1 / 3) * si;
    return [
      c[0] * (co + k) + c[1] * (k - q2) + c[2] * (k + q2),
      c[0] * (k + q2) + c[1] * (co + k) + c[2] * (k - q2),
      c[0] * (k - q2) + c[1] * (k + q2) + c[2] * (co + k)
    ];
  }
  function leaf2(E, x, y, a, o) {
    const z = o.z ?? 1, gs = Math.cos(a) >= 0 ? 1 : -1, op = o.open ?? 1, name = o.shape || "oval", sh = SHAPES2[name], pf = PF2[name];
    const vr = o.n != null ? rng2(o.n, "look") : null, hueD = vr ? (vr() - 0.5) * 8 : 0, litD = vr ? 1 + (vr() - 0.5) * 0.12 : 1, sizeK = vr ? 1 + (vr() - 0.5) * 0.3 : 1, cup = vr ? (vr() - 0.5) * 0.24 : 0, nvD = vr ? Math.round((vr() - 0.5) * 2.2) : 0, tw = vr ? (vr() - 0.5) * 1.2 : 0;
    const own = { x, y, w: 1 }, air2 = [o.parent || null, own], fl = o.fl;
    if (o.pet > 0.5) {
      const PP = spine2(x, y, o.pet, 3, (s) => a + 0.2 * gs * s);
      stroke2(E, {
        P: PP,
        hw: () => o.petW || 0.9,
        col: C2.stem,
        T: TR2.leaf,
        through: 0.3,
        z: z - 1e-3,
        rim: 0.5,
        air: air2,
        fl
      });
      x = PP[3].x;
      y = PP[3].y;
    }
    const len = o.len * sizeK;
    if (len < 1) return;
    const folded = o.fold === "folded", curl = folded ? 0.3 * (1 - op) : (1 - op) * 2.6, cs = o.curlSide || gs;
    const P = spine2(
      x,
      y,
      len,
      sh.serr ? 34 : 12,
      (s) => a + (o.droop ?? 0.3) * gs * s ** 1.6 + cs * curl * s ** 2.4 + (o.tw || 0) * s
    );
    const W = len * sh.r * (o.wf ?? 1), twK = (s) => Math.max(0.4, Math.abs(Math.cos(tw * s)));
    let hl, hr;
    if (folded) {
      hl = (s) => W * pf(s) * (0.45 + 0.55 * op);
      hr = (s) => W * pf(s) * clamp2(op * 1.35 - 0.35);
    } else if (op >= 1) hl = hr = (s) => W * pf(s);
    else hl = hr = (s) => W * pf(s) * clamp2(op * 1.8 - s * 0.8, 0.07, 1);
    const L0 = hl, R0 = hr;
    hl = (s) => L0(s) * (1 + cup) * twK(s);
    hr = (s) => R0(s) * (1 - cup) * twK(s);
    const m = o.mature ?? 1, col = mul2(hueRot2(mix2(o.youngC || C2.young, o.leafC || C2.leaf, m), hueD), litD);
    return stroke2(E, {
      P,
      hwL: hl,
      hwR: hr,
      col,
      T: mix2(TR2.young, TR2.leaf, m),
      through: 0.84,
      veins: "net",
      nv: Math.max(3, (sh.nv || 0) + nvD),
      z,
      air: air2,
      fl,
      flip0: o.flip || 0,
      flipAir: o.flipAir ? 1 : 0
    });
  }
  function blade(E, b, age, x0, y0, z, S) {
    const gr = sig(age, b.tb, 3.6);
    if (gr <= 1e-3) return;
    const x = x0 + b.dx * S, len = b.L * S * (0.03 + 0.97 * gr), cu = b.curl * gr ** 1.4, tw = b.tw || 0;
    const P = spine2(x, y0, len, 9, (s) => -PI2 / 2 + b.lean * (0.5 + 0.5 * gr) + cu * s * s);
    const wd = b.wd * S, air2 = [null, bone("blade", 0.85, x, y0, ROD)];
    stroke2(E, {
      P,
      hw: (s) => wd * BLADE(s) * (0.55 + 0.45 * Math.abs(Math.cos(tw * s))),
      col: mix2(C2.grassY, C2.grass, smooth5(0.3, 1, gr)),
      T: TR2.grass,
      through: 0.85,
      veins: z > 0.5 ? "parallel" : null,
      z,
      veinW: 0.5,
      air: air2,
      fl: [b.n, 0.07, 0.45]
    });
    if (gr < 0.985) bead(E, x, y0 - wd * 0.4, wd * 0.6, z, C2.grass, 1 - gr);
  }
  var HEADL = { foxtail: 0.085, wheat: 0.1, plume: 0.17 };
  function culm(E, c, age, x0, y0, z, S, kind2, opt) {
    const e = sig(age, c.tb, 4.5);
    if (e <= 1e-3) return;
    const x = x0 + c.dx * S, hd = sig(age, c.tb + 3.6, 2.6), op = sig(age, c.tb + 5, 3), ripe = sig(age, c.tb + 6.4, 4.5);
    const nod = (opt.droop ?? 0.5) * (0.2 * hd + 0.8 * ripe) * (kind2 === "plume" ? 0.55 : 1), len = c.L * S * e, w0 = S * 42e-4;
    const P = spine2(x, y0, len, 12, (s) => -PI2 / 2 + c.lean + c.side * nod * 0.5 * smooth5(0.75, 1, s));
    const own = bone("culm", 0.5, x, y0, ROD);
    if (e > 0.25) {
      const q2 = at2(P, 0.6), fg = sig(age, c.tb + 1, 3), fl = S * c.L * 0.3 * fg;
      if (fl > 1)
        stroke2(E, {
          P: spine2(q2.x, q2.y, fl, 8, (s) => q2.a - c.side * (0.3 + 0.55 * s)),
          hw: (s) => w0 * 1.5 * BLADE(s),
          col: mix2(C2.grass, C2.straw, ripe * 0.6),
          T: TR2.grass,
          through: 0.8,
          veins: z > 0.5 ? "parallel" : null,
          z: z - 4e-3,
          air: [bone("culm", 0.5, x, y0, ROD(0.6)), bone("blade", 0.5, q2.x, q2.y, (s) => s)]
        });
    }
    stroke2(E, {
      P,
      hw: (s) => w0 * (1 - 0.45 * s) + w0 * 1.1 * (1 - hd) * smooth5(0.72, 0.9, s) * (1 - smooth5(0.94, 1, s)) * e,
      col: mix2(C2.stem, C2.straw, ripe * 0.75),
      T: TR2.grass,
      through: 0.45,
      z,
      air: [null, own]
    });
    if (hd > 5e-3) {
      const tp = P[P.length - 1];
      head(
        E,
        kind2,
        tp.x,
        tp.y,
        tp.a,
        S * HEADL[kind2] * (opt.hl ?? 1) * hd,
        { open: op, ripe, z: z + 2e-3, nod, side: c.side, n: c.n, full: opt.full ?? 1 },
        bone("culm", 0.5, x, y0, 0.75)
      );
    }
  }
  var HEAD_T = { plume: [1, 0.96, 0.84], foxtail: [1, 0.93, 0.62], wheat: [1, 0.88, 0.5] };
  var HEAD_LAG = { plume: [0.5, 1.25], foxtail: [0.5, 0.8], wheat: [0.5, 0.65] };
  function head(E, kind2, x, y, a, len, st, carrier) {
    if (len < 1.5) return;
    const z = st.z, open = st.open, full = st.full ?? 1, R = (name) => rng2(st.n, name), ca = Math.cos(a), sa = Math.sin(a);
    const Wd = (lx, ly) => [x + ca * lx - sa * ly, y + sa * lx + ca * ly];
    const [lb, lw] = HEAD_LAG[kind2], lag = (f) => ({ k: "head", a: 0.6 * f, k2: "culm", a2: -0.6 * f, x, y, w: 1 });
    const body = [carrier, lag(lb)], wisp = [carrier, lag(lw)], T = HEAD_T[kind2];
    const Pl = spine2(0, 0, len, 12, (s) => st.side * st.nod * 1.15 * s), Pw = Pl.map((p) => {
      const [wx, wy] = Wd(p.x, p.y);
      return { x: wx, y: wy, a: p.a + a };
    });
    const thK = { plume: 1, foxtail: 0.85, wheat: 0.7 }[kind2];
    const youngC = { plume: C2.plumeY, foxtail: C2.fox, wheat: C2.wheatG }[kind2], ripeC = { plume: C2.plumeR, foxtail: C2.straw, wheat: C2.wheatR }[kind2];
    const base = mix2(youngC, ripeC, kind2 === "plume" ? clamp2(st.ripe * 0.7 + open * 0.4) : st.ripe);
    const mass = (hl, hr, col, alpha, blur, th) => stroke2(E, { P: Pw, hwL: hl, hwR: hr, col, T, through: th, z, alpha, soft: blur, rim: 0, air: body });
    const fa = kind2 === "wheat" ? 0.8 : kind2 === "foxtail" ? 0.45 : 0.42;
    const fibre = (x0, y0, ang, l, c, outness, layer, u) => {
      const ex = x0 + Math.cos(ang) * l, ey = y0 + Math.sin(ang) * l, mx2 = (x0 + ex) / 2 - Math.sin(ang) * l * c, my2 = (y0 + ey) / 2 + Math.cos(ang) * l * c;
      const q2 = [], k = 4;
      for (let i = 0; i <= k; i++) {
        const t = i / k, v = 1 - t, lx = v * v * x0 + 2 * v * t * mx2 + t * t * ex, ly = v * v * y0 + 2 * v * t * my2 + t * t * ey, [wx, wy] = Wd(lx, ly);
        q2.push(wx, wy);
      }
      const out = layer === "out";
      stroke2(E, {
        P: ptsP(q2),
        hw: () => kind2 === "wheat" ? 0.3 : out ? 0.25 : kind2 === "plume" ? 0.25 : 0.3,
        line: true,
        fibre: true,
        col: base,
        T,
        through: thK * (out ? 1 : 0.5),
        z,
        alpha: out ? fa * 0.95 : fa,
        soft: out && kind2 !== "wheat" ? 1.2 : 0,
        rim: out && u < 0.55 ? 1 : 0,
        air: out ? wisp : body
      });
    };
    if (kind2 === "plume") {
      const env = (s) => Math.sin(PI2 * clamp2(s * 1.04)) ** 0.75, spread = 0.35 + 0.65 * open;
      mass(
        (s) => len * 0.2 * env(s) * spread * (st.side > 0 ? 1.15 : 0.7),
        (s) => len * 0.2 * env(s) * spread * (st.side > 0 ? 0.7 : 1.15),
        base,
        0.1 + 0.16 * open,
        len * 0.09,
        thK
      );
      mass(
        (s) => len * 0.06 * env(s) * spread,
        (s) => len * 0.06 * env(s) * spread,
        base,
        0.24 + 0.16 * open,
        len * 0.03,
        thK * 0.6
      );
      stroke2(E, {
        P: Pw,
        hw: () => 0.35,
        line: true,
        col: base,
        T,
        through: 0.5,
        z,
        alpha: fa,
        soft: 0,
        rim: 0,
        air: body
      });
      const NB = Math.round(30 * full), down = PI2 / 2 - a;
      for (let i = 0; i < NB; i++) {
        const r = R("branch:" + i), s = clamp2(0.03 + 0.94 * (i + r() * 0.8) / NB), p = at2(Pl, s), sd = r() < 0.68 ? st.side : -st.side;
        let ang = p.a + sd * (0.22 + 0.5 * open) * (0.6 + 0.7 * r());
        ang += 0.22 * open * Math.sin(down - ang);
        const bl = len * (0.12 + 0.26 * env(s)) * (0.35 + 0.65 * open) * (0.7 + 0.5 * r());
        fibre(p.x, p.y, ang, bl, (r() - 0.5) * 0.15, 0.2, "in", r());
        const nh = Math.round((8 + 8 * r()) * full);
        for (let j = 0; j < nh; j++) {
          const t = 0.12 + 0.88 * r(), x0 = p.x + Math.cos(ang) * bl * t, y0 = p.y + Math.sin(ang) * bl * t;
          let ha = ang + (r() - 0.5) * (0.5 + 0.8 * open);
          ha += 0.3 * open * Math.sin(down - ha);
          const hl = len * (0.035 + 0.075 * r()) * (0.3 + 0.7 * open), outness = t * (bl / (len * 0.3));
          fibre(x0, y0, ha, hl, (r() - 0.5) * 0.6, outness, outness > 0.55 || s > 0.85 ? "out" : "in", r());
        }
      }
    } else if (kind2 === "foxtail") {
      const hw = (s) => len * 0.05 * Math.sin(PI2 * Math.min(1, s * 1.03)) ** 0.5 * (0.6 + 0.4 * open), bl0 = len * 0.17 * (0.35 + 0.65 * open);
      const halo = (s) => hw(s) + bl0 * 0.75 * Math.sin(PI2 * clamp2(s * 1.03)) ** 0.4;
      mass(halo, halo, base, 0.3, len * 0.05, thK);
      const core = mul2(base, 0.8);
      mass(hw, hw, core, 0.92, Math.max(1, len * 0.018), thK * 0.4);
      const rc = R("core");
      for (let i = 0; i < 46; i++) {
        const s = 0.04 + 0.92 * rc(), p = at2(Pl, s), off = (rc() - 0.5) * 1.4 * hw(s), [wx, wy] = Wd(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off);
        dot4(E, wx, wy, len * 0.016, len * 0.011, p.a + a, {
          col: mul2(core, rc() < 0.5 ? 0.7 : 1.1),
          alpha: 0.45,
          z,
          through: 0.3,
          rim: 0,
          air: body
        });
      }
      const NB = Math.round(260 * full);
      for (let i = 0; i < NB; i++) {
        const r = R("bristle:" + i), s = 0.02 + 0.96 * r(), p = at2(Pl, s), sd = r() < 0.5 ? -1 : 1, az = r(), proj = Math.sqrt(az);
        const ang = p.a + sd * (0.45 + 0.85 * r()) * proj, l = (len * 0.12 + bl0 * r()) * (0.5 + 0.5 * proj) * Math.min(1, Math.sin(PI2 * clamp2(s * 1.05)) * 1.6 + 0.2);
        const o = hw(s) * 0.7 * proj * sd;
        fibre(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, ang, l, (r() - 0.5) * 0.08, proj, "out", r());
      }
    } else {
      const N2 = Math.max(4, Math.round(11 * full)), sl = len * 0.15 * (0.65 + 0.35 * open);
      mass(
        () => len * 0.06,
        () => len * 0.06,
        base,
        0.45,
        len * 0.03,
        thK
      );
      stroke2(E, {
        P: Pw,
        hw: () => 0.4,
        line: true,
        col: base,
        T,
        through: 0.4,
        z,
        alpha: fa,
        soft: 0,
        rim: 0,
        air: body
      });
      const glume = (qx, qy, ang, size2, c) => {
        const [wx, wy] = Wd(qx, qy);
        stroke2(E, {
          P: spine2(wx, wy, size2, 5, () => ang + a),
          hw: (u) => size2 * 0.34 * PF2.spikelet(u),
          col: c,
          T,
          through: thK * 0.8,
          z,
          alpha: 0.9,
          soft: 0.8,
          rim: 0.8,
          air: body
        });
      };
      for (let i = N2 - 1; i >= 0; i--)
        for (const sd of [-1, 1]) {
          const s = 0.05 + 0.88 * (i + (sd > 0 ? 0.5 : 0)) / N2, p = at2(Pl, s), qx = p.x - Math.sin(p.a) * sd * len * 0.03, qy = p.y + Math.cos(p.a) * sd * len * 0.03, ang = p.a + sd * 0.36;
          const r = R("spikelet:" + i + ":" + sd), shade = 0.85 + 0.25 * r();
          glume(qx, qy, ang - sd * 0.12, sl, mul2(base, shade * 0.85));
          glume(qx, qy, ang + sd * 0.1, sl * 0.9, mul2(base, shade));
          glume(qx + Math.cos(ang) * sl * 0.12, qy + Math.sin(ang) * sl * 0.12, ang, sl * 0.72, mul2(base, shade * 1.08));
          const al = len * (0.6 + 0.35 * r()) * open, aa = p.a + sd * (0.1 + 0.12 * s) + (r() - 0.5) * 0.05, ua = r(), tx = qx + Math.cos(ang) * sl * 0.9, ty = qy + Math.sin(ang) * sl * 0.9;
          if (al > 1) fibre(tx, ty, aa, al, 0, 0.8, "out", ua);
        }
    }
    const [mx, my] = Wd(len * 0.5, 0);
    if (kind2 !== "wheat")
      glow(E, mx, my, len * (kind2 === "plume" ? 0.6 : 0.45), (kind2 === "plume" ? 0.26 : 0.16) * (0.4 + 0.6 * open), {
        z,
        air: body
      });
  }
  function tuftGenome(no, n, nh, height) {
    const B = [], Cm = [];
    for (let i = 0; i < n; i++) {
      const r = rng2(no, "blade:" + i), out = r(), sd = r() < 0.5 ? -1 : 1;
      B.push({
        tb: 0.3 + i / n * 6.5 + r() * 0.9,
        L: (0.2 + 0.17 * r()) * (1 - 0.4 * out) * height,
        lean: sd * (0.04 + 0.5 * out * out) + (r() - 0.5) * 0.08,
        curl: sd * (0.3 + 1.2 * out) * (0.5 + 0.6 * r()),
        wd: 75e-4 + 5e-3 * r(),
        dx: (r() - 0.5) * 0.05 * (0.4 + out),
        zj: (r() - 0.5) * 0.05,
        n: partNo2(no, "blade:" + i + ":air"),
        tw: (r() - 0.5) * 3
      });
    }
    for (let j = 0; j < nh; j++) {
      const r = rng2(no, "culm:" + j), sd = r() < 0.5 ? -1 : 1;
      Cm.push({
        tb: 6.2 + j * 0.9 + r() * 0.7,
        L: (0.42 + 0.16 * r()) * height,
        lean: sd * (0.03 + 0.2 * r()),
        side: sd,
        dx: (r() - 0.5) * 0.035,
        zj: (r() - 0.5) * 0.03,
        n: partNo2(no, "culm:" + j + ":head")
      });
    }
    return { B, C: Cm };
  }
  function drawTuft(E, G, age, x0, y0, z, S, kind2, opt = {}) {
    const items = [...G.B.map((b) => ({ b, z: b.zj })), ...G.C.map((c) => ({ c, z: c.zj }))].sort((a, b) => a.z - b.z);
    for (const it of items)
      it.b ? blade(E, it.b, age, x0, y0, z + it.z, S) : culm(E, it.c, age, x0, y0, z + it.z, S, kind2, opt);
  }
  function drawSeedling(E, no, age, x0, yG, S, P) {
    const side = rng2(no, "side")() < 0.5 ? 1 : -1, wob = partNo2(no, "root"), z = 0.92;
    const sy = yG + S * 0.075, sz = S * 0.034 * (1 + 0.18 * sig(age, 0, 1.6));
    const coat = 1 - sig(age, 7, 3);
    if (coat > 0.02) {
      const split2 = sig(age, 2.4, 1.5);
      for (const sd of [-1, 1]) {
        const ang = (side > 0 ? 0 : PI2) + sd * 0.35 * split2;
        stroke2(E, {
          P: spine2(x0 - Math.cos(ang) * sz * 0.5, sy - Math.sin(ang) * sz * 0.5 + sd * split2 * 2, sz, 8, () => ang),
          hwL: (s) => sz * 0.55 * PF2.oval(s) * (sd > 0 ? 1 : 0.15 + 0.85 * (1 - split2)),
          hwR: (s) => sz * 0.55 * PF2.oval(s) * (sd < 0 ? 1 : 0.15 + 0.85 * (1 - split2)),
          col: C2.seed,
          through: 0,
          z,
          rim: 0,
          flat: true,
          alpha: coat
        });
        if (split2 < 0.05) break;
      }
    }
    if (P.below) {
      const rl = S * 0.32 * sig(age, 1, 8.5);
      if (rl > 1) {
        const a0 = PI2 / 2 + side * 1.1, RP = spine2(
          x0 + side * sz * 0.3,
          sy + sz * 0.15,
          rl,
          14,
          (s) => PI2 / 2 + (a0 - PI2 / 2) * Math.exp(-s * rl / (S * 0.035)) + 0.18 * (vnoise(wob, 4, s * rl / (S * 0.06)) - 0.5)
        );
        for (let i = 0; i < 4; i++) {
          const tb = 5.5 + i * 0.9, ll = S * (0.08 - 0.012 * i) * sig(age, tb, 4);
          if (ll < 1) continue;
          const q2 = at2(RP, 0.3 + 0.13 * i), sd = i % 2 ? 1 : -1, b0 = q2.a + sd * 1.05;
          stroke2(E, {
            P: spine2(q2.x, q2.y, ll, 6, (s) => b0 + (PI2 / 2 - b0) * 0.45 * s),
            hw: (s) => S * 22e-4 * (1 - 0.5 * s),
            col: C2.root,
            through: 0,
            z,
            rim: 0,
            flat: true
          });
        }
        stroke2(E, {
          P: RP,
          hw: (s) => S * 45e-4 * (1 - 0.55 * s) + 0.4,
          col: C2.root,
          through: 0,
          z,
          rim: 0,
          flat: true
        });
        if (rl > S * 0.05)
          for (let i = 0; i < 16; i++) {
            const s = 1 - (S * 0.012 + i / 16 * S * 0.045) / rl;
            if (s < 0) break;
            const q2 = at2(RP, s), sd = i % 2 ? 1 : -1, hl2 = S * 9e-3 * (0.6 + 0.4 * rng2(no, "root:hair:" + i)());
            stroke2(E, {
              P: ptsP([
                q2.x,
                q2.y,
                q2.x - Math.sin(q2.a) * sd * hl2 + Math.cos(q2.a) * hl2 * 0.3,
                q2.y + Math.cos(q2.a) * sd * hl2 + Math.sin(q2.a) * hl2 * 0.3
              ]),
              hw: () => 0.25,
              line: true,
              flat: true,
              col: mul2(C2.root, 0.8),
              alpha: 0.55,
              z,
              soft: 0,
              rim: 0
            });
          }
        if (age < 9.5) {
          const tp = RP[RP.length - 1];
          bead(E, tp.x, tp.y, S * 35e-4, z, C2.root, 1 - sig(age, 1, 8.5));
        }
      }
    }
    const hl = S * 0.27 * sig(age, 2.6, 5.5);
    if (hl < 1) return;
    const hook = PI2 * 0.92 * (1 - sig(age, 6.8, 2.6)), stemB = bone("stem", 0.15, x0, sy, (s, x, y) => clamp2((sy - y) / (S * 0.4)) ** 2);
    const HP = spine2(
      x0,
      sy,
      hl,
      16,
      (s) => -PI2 / 2 + side * hook * smooth5(0.5, 1, s) + 0.06 * side * s + E.photo(x0) * 0.08 * s
    );
    const tip = HP[HP.length - 1];
    const green2 = sig(age, 5.8, 3), spread = 0.07 + 1.3 * spr((age - 8.1) / 2.6), cl = S * 0.058 * (1 + 0.45 * sig(age, 8, 4));
    const coty = (sd) => leaf2(E, tip.x, tip.y, tip.a + sd * spread, {
      len: cl,
      shape: "round",
      z: z + sd * 4e-3,
      mature: 1,
      youngC: C2.seed,
      leafC: mix2(C2.seed, C2.coty, green2),
      droop: 0.1 * green2,
      open: 1,
      fold: "rolled",
      parent: stemB
    });
    coty(-1);
    stroke2(E, {
      P: HP,
      hw: (s) => S * 62e-4 * (1 - 0.2 * s),
      col: mix2(hex3("#cfd7a0"), C2.stem, green2),
      T: TR2.young,
      through: 0.5,
      z,
      air: [stemB]
    });
    const i1 = S * 0.13 * sig(age, 8.8, 4), i2 = S * 0.12 * sig(age, 11.4, 5);
    if (i1 > 0.5) {
      const ph = E.photo(x0) * 0.12, EP = spine2(tip.x, tip.y, i1 + i2, 10, (s) => -PI2 / 2 + ph * s + 0.05 * side * Math.sin(PI2 * s)), n1 = at2(EP, i1 / (i1 + i2)), ntop = EP[EP.length - 1];
      const pair = (q2, tb, len, zz) => {
        for (const sd of [-1, 1]) {
          const sw = 0.12 + 0.95 * spr((age - tb) / 2.8);
          if (age < tb) continue;
          const n = partNo2(no, "pair:" + tb + ":" + sd);
          leaf2(E, q2.x, q2.y, q2.a + sd * sw * 1.05, {
            len: len * (0.22 + 0.78 * sig(age, tb, 4.8)),
            shape: P.shape,
            open: sig(age, tb + 0.2, 3.4),
            mature: sig(age, tb + 2, 5),
            z: zz + sd * 4e-3,
            droop: 0.4,
            pet: S * 0.018 * sig(age, tb, 3),
            petW: S * 16e-4,
            n,
            parent: stemB,
            fl: [n, 0.3, 0.5],
            flipAir: true
          });
        }
      };
      stroke2(E, {
        P: EP,
        hw: (s) => S * 45e-4 * (1 - 0.35 * s),
        col: C2.stem,
        T: TR2.young,
        through: 0.45,
        z,
        air: [stemB]
      });
      pair(n1, 9.6, S * 0.15, z + 0.01);
      if (i2 > 0.5) pair(ntop, 12.6, S * 0.12, z + 0.012);
      if (age < 16) bead(E, ntop.x, ntop.y, S * 4e-3, z, C2.stem, 1 - sig(age, 8.8, 7.5), [stemB]);
    }
    coty(1);
  }
  function drawShrub(E, no, age, x0, y0, z, S, P) {
    const plast = 1.2, el2 = 2.4, axes = [], leaves = [], N0 = 10, azi0 = rng2(no, "phyllotaxis")() * TAU3;
    const plant = bone("stem", 0.35, x0, y0, (s, x, y) => clamp2((y0 - y) / (S * 0.75)) ** 1.5);
    function grow(id, x, y, a, birth, order, N2, Lk, azi, zz) {
      const ax = { pts: [{ x, y, a }], order, zz, leavesAt: [], kids: [], growing: false, n: partNo2(no, id) };
      let ca = a;
      for (let k = 0; k < N2; k++) {
        const tb = birth + k * plast;
        if (age < tb) break;
        const e = sig(age, tb, el2), l = Lk * (1 - (order ? 0.07 : 0.04) * k) * (0.04 + 0.96 * e);
        if (e < 1 || k === N2 - 1 && age < tb + el2) ax.growing = true;
        const r = rng2(no, id + ":node:" + k), turn2 = r(), Hn = [
          [r(), r(), r()],
          [r(), r(), r()]
        ];
        ca += (turn2 - 0.5) * 0.16;
        const p = ax.pts[ax.pts.length - 1];
        if (order === 0) ca += (-PI2 / 2 - ca) * 0.2 + E.photo(p.x) * 0.035;
        else ca += (Math.cos(ca) >= 0 ? 1 : -1) * 0.035;
        const ex = p.x + Math.cos(ca) * l, ey = p.y + Math.sin(ca) * l;
        ax.pts.push({ x: p.x + Math.cos(ca) * l * 0.5, y: p.y + Math.sin(ca) * l * 0.5, a: ca }, { x: ex, y: ey, a: ca });
        const phis = P.phyl === "opposite" ? [azi + k * PI2 / 2, azi + k * PI2 / 2 + PI2] : [azi + k * 2.39996];
        let nl = 0;
        phis.forEach((phi, pi) => {
          const cp = Math.cos(phi), sp = Math.sin(phi), sd = cp >= 0 ? 1 : -1, tl = tb + 0.35;
          if (age > tl) {
            nl++;
            leaves.push({
              x: ex,
              y: ey,
              a: ca,
              sd,
              cp,
              sp,
              tl,
              zz: zz + sp * 0.02,
              order,
              n: partNo2(no, id + ":node:" + k + ":leaf:" + pi)
            });
          }
          if (order < 2 && k < N2 - 2 && k > 0) {
            const tbr = tb + plast * (0.5 + P.dom * 6) * (order ? 1.5 : 1) * (0.8 + 0.4 * Hn[pi][1]);
            if (age > tbr && Hn[pi][2] < (order ? 0.5 : 0.92)) {
              const na = ca + sd * P.angle * (0.45 + 0.55 * Math.abs(cp));
              ax.kids.push({
                at: ax.pts.length - 1,
                kid: grow(
                  id + "." + k + "." + pi,
                  ex,
                  ey,
                  na,
                  tbr,
                  order + 1,
                  Math.max(2, Math.round((N2 - k) * (0.85 - 0.4 * P.dom))),
                  Lk * 0.8,
                  phi + 1.1,
                  zz + sp * 0.02
                )
              });
            }
          }
        });
        ax.leavesAt.push(nl);
      }
      axes.push(ax);
      return ax;
    }
    const root = grow("axis", x0, y0, -PI2 / 2, 0, 0, N0, S * 0.072, azi0, z);
    function load(ax) {
      let Ls = 1;
      const np = ax.pts.length;
      ax.w = new Array(np);
      for (let i = np - 1; i >= 0; i--) {
        for (const kd of ax.kids) if (kd.at === i) Ls += load(kd.kid);
        if (i >= 2 && i % 2 === 0) Ls += ax.leavesAt[i / 2 - 1] || 0;
        ax.w[i] = Ls;
      }
      return Ls;
    }
    load(root);
    const drawLeaf = (lf) => {
      const sw = spr((age - lf.tl) / 2.6), fore = 0.6 + 0.4 * Math.abs(lf.cp);
      leaf2(E, lf.x, lf.y, lf.a + lf.sd * (0.12 + 0.95 * sw) * (0.55 + 0.45 * Math.abs(lf.cp)), {
        len: S * (lf.order ? 0.058 : 0.07) * (0.25 + 0.75 * sig(age, lf.tl, 4.5)) * fore,
        wf: 0.62 + 0.38 * Math.abs(lf.sp),
        shape: P.shape,
        open: sig(age, lf.tl + 0.15, 3),
        mature: sig(age, lf.tl + 1.2, 5),
        z: lf.zz,
        droop: 0.35,
        pet: S * 0.012 * sig(age, lf.tl, 3),
        petW: S * 14e-4,
        n: lf.n,
        parent: plant,
        fl: [lf.n, 0.35, 0.5 + lf.n % 7 * 0.05],
        flipAir: true
      });
    };
    leaves.sort((a, b) => a.zz - b.zz);
    for (const lf of leaves) if (lf.zz < z) drawLeaf(lf);
    axes.sort((a, b) => b.order - a.order);
    for (const ax of axes) {
      if (ax.pts.length < 2) continue;
      const np = ax.pts.length - 1, W = ax.w;
      stroke2(E, {
        P: smoothAxis(ax.pts),
        hw: (s) => {
          const x = s * np, i = Math.min(np - 1, Math.floor(x)), f = x - i;
          return S * 13e-4 * Math.sqrt(W[i] + (W[i + 1] - W[i]) * f) + 0.45;
        },
        col: mix2(C2.stem, C2.wood, ax.order ? 0 : 0.35),
        bark: ax.order ? false : 0.35,
        seed: ax.n % 997 / 997,
        T: TR2.young,
        through: 0.4,
        z: ax.zz,
        air: [plant]
      });
      if (ax.growing) {
        const tp = ax.pts[np];
        bead(E, tp.x, tp.y, S * 38e-4, ax.zz, C2.stem, 1, [plant]);
      }
    }
    for (const lf of leaves) if (lf.zz >= z) drawLeaf(lf);
  }
  function smoothAxis(P) {
    if (P.length < 3) return P;
    return P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      return { x: p.x, y: p.y, a: Math.atan2(b.y - a.y, b.x - a.x) };
    });
  }
  function boughFrame(no, P, S, mir) {
    const con = P.type === "conifer", yrs = P.years ?? 0.6, maxO = yrs < 0.25 ? 1 : yrs < 0.62 ? 2 : 3, axes = [];
    function grow(id, x, y, a, len, order, stub) {
      const r0 = rng2(no, "bough:" + id), N2 = stub ? 1 : con ? order ? 7 : 10 : order ? 4 + Math.floor(r0() * 2) : 6 + Math.floor(r0() * 2);
      const ax = { id, order, stub, len, pts: [{ x, y, a }], nodes: [], kids: [], n: partNo2(no, "bough:" + id) };
      let h = a, px = x, py = y;
      const seg = len / N2, SUB = stub ? 2 : 6;
      for (let k2 = 0; k2 < N2; k2++) {
        const r = rng2(no, "bough:" + id + ":node:" + k2), u = (k2 + 1) / N2;
        const zz = con || stub ? 0 : (k2 % 2 ? 1 : -1) * (0.05 + 0.06 * r()) * (order ? 1.3 : 0.5);
        const kidHere = !stub && order < maxO && k2 >= 1 && k2 < N2 - 1 && (con ? true : r() < (order ? 0.6 : 0.85));
        const kside = r() < 0.5 ? -1 : 1, isStub = !con && kidHere && order < 2 && r() < 0.16;
        const turn2 = zz + (kidHere && !con ? -kside * 0.06 : 0);
        for (let j = 0; j < SUB; j++) {
          if (j < 2) h += turn2 / 2;
          const v = (k2 + (j + 0.5) / SUB) / N2, sag = (order ? con ? 0.07 : 0.045 : 0.035) * (0.5 + yrs) / SUB, reach2 = (con ? 0.12 : 0.1) * smooth5(0.55, 1, v) / SUB;
          h += sag * Math.sin(PI2 / 2 - h) * (order || !con ? 1 : 0.3) + reach2 * Math.sin(-PI2 / 2 - h);
          px += Math.cos(h) * seg / SUB;
          py += Math.sin(h) * seg / SUB;
          ax.pts.push({ x: px, y: py, a: h });
        }
        if (kidHere) {
          const sides = con ? [-1, 1] : [kside];
          for (const sd of sides) {
            const kl = isStub ? len * 0.06 : con ? len * 0.55 * (1 - u * 0.7) * (0.85 + 0.3 * r()) : len * (0.42 + 0.25 * r()) * (1 - u * 0.45);
            let ka = h + sd * (con ? 0.8 + 0.15 * r() : 0.5 + 0.38 * r());
            if (!con && Math.sin(ka) > 0.35 && r() < 0.75) ka = h - sd * (0.5 + 0.3 * r());
            if (kl > S * 0.03) {
              const kid = grow(id + "." + k2 + (sd > 0 ? "r" : "l"), px, py, ka, kl, order + 1, isStub);
              ax.kids.push({ at: ax.pts.length - 1, kid });
              ax.nodes.push(ax.pts.length - 1);
            }
          }
        }
      }
      axes.push(ax);
      return ax;
    }
    const a0 = mir > 0 ? -0.22 : PI2 + 0.22, root = grow("axis", 0, 0, a0 + mir * (con ? 0.05 : 0.12), S * (0.5 + 0.38 * yrs), 0, false);
    const tipA = (S * 26e-4) ** 2, lenA = S * 14e-6;
    function load(ax) {
      const np = ax.pts.length;
      ax.A = new Float32Array(np);
      let A = tipA * (ax.stub ? 2.2 : 1);
      for (let i = np - 1; i >= 0; i--) {
        for (const kd of ax.kids) if (kd.at === i) A += load(kd.kid);
        if (i < np - 1)
          A += lenA * Math.hypot(ax.pts[i + 1].x - ax.pts[i].x, ax.pts[i + 1].y - ax.pts[i].y) * (0.4 + yrs);
        ax.A[i] = A;
      }
      return A;
    }
    load(root);
    const k = S * (45e-4 + 0.017 * yrs) / Math.sqrt(root.A[0]);
    for (const ax of axes) {
      ax.hw = Array.from(ax.A, (A, i) => {
        let w = Math.sqrt(A) * k;
        for (const nd of ax.nodes) w *= 1 + 0.13 * Math.exp(-(((i - nd) / 3.5) ** 2));
        return w + 0.35;
      });
    }
    return { axes, root, con, yrs, maxO };
  }
  function drawBough(E, no, age, P, ox, oy, z, S, mir) {
    const F = boughFrame(no, P, S, mir), con = F.con, yrs = F.yrs;
    const wp = (p) => ({ x: ox + p.x, y: oy + p.y, a: p.a });
    const bough = bone("bough", 0.12, ox, oy, byDist(ox, oy, S * 0.9, 1.3));
    const axes = [...F.axes].sort((a, b) => b.order - a.order);
    const later = [];
    for (const ax of axes) {
      const Pw = smoothAxis(ax.pts.map(wp)), n = Pw.length - 1, b0 = Pw[0], twig2 = ax.order ? bone("twig", 0.22, b0.x, b0.y, byDist(b0.x, b0.y, ax.len)) : null;
      const air2 = [bough, twig2], old = clamp2(yrs * (1 - 0.38 * ax.order));
      const col = ax.stub ? mix2(C2.oldWood, [150, 140, 128], 0.35) : mix2(mix2(C2.stem, C2.wood, clamp2(0.35 + yrs * 0.9 - ax.order * 0.25)), C2.oldWood, old * 0.5);
      stroke2(E, {
        P: Pw,
        hw: (s) => {
          const x = s * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
          return ax.hw[i] + (ax.hw[i + 1] - ax.hw[i]) * f;
        },
        col,
        bark: old,
        seed: ax.n % 997 / 997,
        T: TR2.wood,
        through: ax.order >= 2 ? 0.15 : 0.05,
        z: z - 1e-3 * ax.order,
        rim: 1,
        air: air2
      });
      if (!ax.stub && ax.order < 2 && yrs > 0.2) {
        const r = rng2(no, "bough:" + ax.id + ":scars"), m = Math.round(3 + 5 * yrs);
        for (let i = 0; i < m; i++) {
          const s = 0.1 + 0.8 * r(), q2 = at2(Pw, s), sd = r() < 0.5 ? -1 : 1, hw = ax.hw[Math.round(s * n)];
          dot4(E, q2.x - Math.sin(q2.a) * sd * hw * 0.55, q2.y + Math.cos(q2.a) * sd * hw * 0.55, hw * 0.28, hw * 0.2, q2.a, {
            col: mul2(col, 0.78),
            z: z - 1e-3 * ax.order + 5e-4,
            rim: 0.4,
            air: air2
          });
        }
      }
      if (ax.stub) continue;
      if (con) {
        const r = rng2(no, "bough:" + ax.id + ":needles"), len = ax.len, step = S * 0.011, from = ax.order ? 0.06 : 0.45, count = Math.floor(len * (1 - from) / step);
        const cand = sig(age, 1.5 + (1 - ax.order / 3) * 1.5, 7), tipLen = len * 0.16 * cand;
        for (let i = 0; i <= count; i++) {
          const s = from + (1 - from) * i / Math.max(1, count), q2 = at2(Pw, s), young2 = s > 1 - 0.16 * cand;
          for (const sd of [-1, 1]) {
            const nl = S * (0.019 + 8e-3 * r()) * (young2 ? 0.55 + 0.45 * cand : 1) * (ax.order ? 1 : 1.15), na = q2.a + sd * (0.7 + 0.25 * r()), cv = (r() - 0.5) * 0.3;
            const hi = Math.min(ax.hw.length - 1, Math.round(s * (ax.hw.length - 1))), off = ax.hw[hi] * 0.9 / Math.max(0.3, Math.abs(Math.sin(na - q2.a))), bx = q2.x + Math.cos(na) * off, by = q2.y + Math.sin(na) * off;
            const ex = bx + Math.cos(na) * nl, ey = by + Math.sin(na) * nl, mx = (bx + ex) / 2 - Math.sin(na) * nl * cv * 0.3, my = (by + ey) / 2 + Math.cos(na) * nl * cv * 0.3;
            stroke2(E, {
              P: ptsP([bx, by, mx, my, ex, ey]),
              hw: () => 0.55,
              line: true,
              col: young2 ? mix2(C2.needleY, C2.needle, 0.25) : mul2(C2.needle, 0.9 + 0.2 * r()),
              T: TR2.leaf,
              through: 0.7,
              z: z - 1e-3 * ax.order + (sd > 0 ? 4e-4 : -4e-4),
              alpha: 0.85,
              soft: 0,
              rim: 1,
              air: air2
            });
          }
        }
        if (tipLen > 1) {
          const tp = Pw[n];
          bead(E, tp.x, tp.y, S * 32e-4, z, C2.needleY, 1 - cand, air2);
        }
        continue;
      }
      if (ax.kids.some((k) => !k.kid.stub) && ax.order < F.maxO) continue;
      const buds = [
        { s: 1, term: true, side: 0, id: "tip" },
        { s: 0.7, term: false, side: 1, id: "a" },
        { s: 0.45, term: false, side: -1, id: "b" }
      ].slice(0, ax.order ? 3 : 1);
      for (const b of buds) {
        const q2 = at2(Pw, b.s), hh = rng2(no, "bud:" + ax.id + ":" + b.id)(), distal = clamp2(ax.order / 3 * 0.5 + b.s * 0.4 + 0.1);
        const delay = (1 - distal) * 2.4 + hh * 0.8, breaks = b.term || hh < (P.many ? 0.95 : 0.4) * (0.35 + 0.65 * distal) + 0.1;
        const ab = b.term ? q2.a : q2.a + b.side * 0.8 * mir, bz = z + 2e-3 + (b.side < 0 ? -4e-3 : 4e-3), swell2 = sig(age, 0.2 + delay * 0.3, 2.8), bl = S * 0.017 * (1 + 0.8 * swell2), tb = 2.8 + delay;
        const own = bone("twig", 0.3, q2.x, q2.y, (s) => s), bair = [bough, own];
        later.push(() => {
          if (!breaks || age < tb) {
            stroke2(E, {
              P: spine2(q2.x, q2.y, bl, 6, () => ab),
              hw: (s) => bl * 0.36 * PF2.bud(s),
              col: mix2(C2.bud, C2.scale, swell2 * 0.7),
              T: TR2.wood,
              through: 0.35,
              z: bz,
              air: bair
            });
            return;
          }
          const sl = S * (b.term ? 0.2 : 0.12) * sig(age, tb + 0.2, 6), SP = spine2(q2.x, q2.y, Math.max(1, sl), 8, (s) => ab + (-PI2 / 2 - ab) * 0.3 * s), nL = b.term ? 4 : 3, lv = [];
          for (let j = 0; j < nL; j++) {
            const tbj = tb + 0.3 + j * 0.85;
            if (age < tbj) continue;
            const f = (j + 0.6) / (nL + 0.2), p = at2(SP, f), sd = j % 2 ? 1 : -1, ln = partNo2(no, "bud:" + ax.id + ":" + b.id + ":leaf:" + j), lz = bz + sd * 3e-3;
            lv.push({
              lz,
              go: () => leaf2(E, p.x, p.y, p.a + sd * (0.15 + 0.85 * spr((age - tbj) / 2.4)) * 0.9, {
                len: S * 0.105 * (0.2 + 0.8 * sig(age, tbj, 5.5)),
                shape: P.shape,
                open: sig(age, tbj + 0.1, 3.4),
                fold: P.fold,
                mature: sig(age, tbj + 2.5, 6),
                z: lz,
                droop: 0.5,
                pet: S * 0.014 * sig(age, tbj, 3),
                petW: S * 18e-4,
                n: ln,
                parent: bough,
                fl: [ln, 0.4, 0.45 + ln % 5 * 0.06],
                flipAir: true
              })
            });
          }
          lv.sort((a, c) => a.lz - c.lz);
          for (const l of lv) if (l.lz < bz) l.go();
          if (sl > 1)
            stroke2(E, {
              P: SP,
              hw: (s) => S * 36e-4 * (1 - 0.5 * s) + 0.3,
              col: mix2(C2.young, C2.stem, sig(age, tb + 3, 5)),
              T: TR2.young,
              through: 0.4,
              z: bz,
              air: bair
            });
          const fall = 1 - sig(age, tb + 3, 2);
          if (fall > 0.02)
            for (const sd of [-1, 1]) {
              const ang = ab + sd * (0.08 + 0.9 * spr((age - tb) / 1.8));
              stroke2(E, {
                P: spine2(q2.x, q2.y, bl * 0.95, 5, () => ang),
                hw: (s) => bl * 0.24 * PF2.sepal(s),
                col: C2.scale,
                T: TR2.wood,
                through: 0.35,
                z: bz + 1e-3,
                alpha: fall,
                air: bair
              });
            }
          for (const l of lv) if (l.lz >= bz) l.go();
          if (sl > 1 && age < tb + 6.5) {
            const tp = SP[SP.length - 1];
            bead(E, tp.x, tp.y, S * 34e-4, bz, C2.stem, 1 - sig(age, tb + 0.2, 6), bair);
          }
        });
      }
    }
    for (const f of later) f();
  }
  function drawFlower(E, no, age, x0, y0, z, S, P) {
    const r = rng2(no, "stem"), lean2 = (r() - 0.5) * 0.2, side = r() < 0.5 ? -1 : 1, lside = r() < 0.5 ? -1 : 1, th0 = rng2(no, "flower")() * TAU3;
    const Ls = S * 0.56, sl = Ls * sig(age, 0, 7);
    if (sl < 1) return;
    const nodB = 1.5 * side * sig(age, 3.2, 2) * (1 - sig(age, 7, 2.8)), stem = bone("stem", 0.6, x0, y0, ROD);
    const ST = spine2(
      x0,
      y0,
      sl,
      16,
      (s) => -PI2 / 2 + lean2 * s + 0.12 * side * Math.sin(PI2 * s) + nodB * smooth5(0.8, 1, s) * Math.min(1, sl / (S * 0.2)) + E.photo(x0) * 0.06 * s
    );
    const LV = [0.16, 0.31, 0.47].map((f, j) => ({ f, j, sd: j % 2 ? lside : -lside, tb: tAt(f / 1, 0, 7) })).filter((n2) => sl >= n2.f * Ls && P.leaves !== false);
    const goLeaf = (n2) => {
      const q2 = at2(ST, n2.f * Ls / sl), lz = z + n2.sd * 4e-3, k = partNo2(no, "leaf:" + n2.j);
      leaf2(E, q2.x, q2.y, q2.a + n2.sd * (0.22 + 0.75 * spr((age - n2.tb) / 2.6)) * 0.95, {
        len: S * 0.13 * (1 - 0.18 * n2.j) * (0.25 + 0.75 * sig(age, n2.tb, 4.5)),
        shape: "lance",
        open: sig(age, n2.tb + 0.2, 3),
        z: lz,
        mature: sig(age, n2.tb + 1, 5),
        droop: 0.5,
        n: k,
        parent: bone("stem", 0.6, x0, y0, ROD(n2.f * Ls / sl)),
        fl: [k, 0.3, 0.6],
        flipAir: true
      });
    };
    for (const n2 of LV) if (n2.sd < 0) goLeaf(n2);
    stroke2(E, {
      P: ST,
      hw: (s) => S * 55e-4 * (1 - 0.4 * s),
      col: C2.stem,
      T: TR2.young,
      through: 0.4,
      z,
      air: [null, stem]
    });
    for (const n2 of LV) if (n2.sd > 0) goLeaf(n2);
    const tip = ST[ST.length - 1], top = bone("stem", 0.6, x0, y0, 0.75);
    if (age < 4.5) bead(E, tip.x, tip.y, S * 4e-3, z, C2.stem, 1 - sig(age, 0, 7), [top]);
    const bud = sig(age, 3.6, 3.6);
    if (bud <= 0.01) return;
    if (P.head === "spike" || P.head === "umbel") {
      const col = PETAL[P.colour], T = PETAL_T[P.colour], top2 = bone("stem", 0.6, x0, y0, 0.75), fl = (x, y, rx, ry, a, k) => dot4(E, x, y, rx, ry, a, {
        col: mix2(col, [255, 252, 245], 0.1 * (k % 3)),
        T,
        through: 0.9,
        z: z + 0.01 + k * 1e-4,
        air: [top2],
        rim: 0.5
      });
      if (P.head === "spike") {
        const bud0 = [196, 214, 150];
        for (let j = 0; j < 10; j++) {
          const u = j / 9, q2 = at2(ST, 0.5 + 0.5 * u), w = S * 0.024 * (1 - 0.88 * u), rr = S * 95e-4 * (1 - 0.45 * u), bf = smooth5(0.62, 1, u);
          for (let m = 0; m < 3; m++) {
            const sd = m - 1, k = j * 3 + m, nx = Math.cos(q2.a + PI2 / 2), ny = Math.sin(q2.a + PI2 / 2), off = sd * w * (m === 1 ? 0.5 : 1) + j % 2 * w * 0.25;
            dot4(E, q2.x + nx * off, q2.y + ny * off - (m === 1 ? rr * 0.9 : 0), rr * (0.6 + 0.4 * bf), rr * (0.8 - 0.2 * bf), q2.a + sd * 0.7, {
              col: mix2(mix2(col, [255, 252, 245], 0.08 * (k % 3)), bud0, 0.75 * bf),
              T: mix2(T, [0.7, 0.8, 0.4], bf),
              through: 0.35,
              z: z + 0.01 + k * 1e-4,
              air: [top2],
              rim: 0.8
            });
          }
        }
        const q0 = at2(ST, 0.1);
        if (P.leaves === false || P.palm !== false)
          for (let b = 0; b < 5; b++) {
            const ang = -PI2 / 2 + (b - 2) * 0.5, bl = S * 0.15 * (b === 2 ? 0.8 : 1);
            stroke2(E, {
              P: spine2(q0.x, q0.y, bl, 6, () => ang),
              hw: (u) => bl * 0.045 * Math.sin(PI2 * Math.min(1, u * 1.1)) + S * 8e-4,
              col: C2.coty,
              T: TR2.leaf,
              through: 0.4,
              z: z + 4e-3 + b * 1e-4,
              air: [top2]
            });
          }
      } else {
        const R = S * 0.12, N2 = 20;
        for (let b = 0; b < 7; b++) {
          const t = (b / 6 - 0.5) * 2.4;
          stroke2(E, {
            P: spine2(tip.x, tip.y, R * 0.55, 4, () => -PI2 / 2 + t * 0.9),
            hw: () => S * 12e-4,
            col: C2.stem,
            T: TR2.young,
            through: 0.3,
            z: z + 5e-3,
            air: [top2]
          });
        }
        for (let k = 0; k < N2; k++) {
          const t = k * 2.4 + th0, f = Math.sqrt((k + 0.5) / N2), rr = R * f, cx = tip.x + rr * Math.cos(t), cy = tip.y - S * 0.03 - R * 0.07 * (1 - f * f) + rr * Math.sin(t) * 0.09;
          dot4(E, cx, cy, S * 95e-4, S * 75e-4, 0, {
            col: mix2(col, [255, 252, 245], 0.1 * (k % 3)),
            T,
            through: 0.25,
            z: z + 0.01 + (Math.sin(t) + 1) * 2e-3,
            air: [top2],
            rim: 0.6
          });
        }
      }
      return;
    }
    const tilt = 0.55 * sig(age, 7.5, 3), ca = Math.cos(tilt), A = [Math.cos(tip.a) * ca, Math.sin(tip.a) * ca, Math.sin(tilt)];
    let e1 = [A[1], -A[0], 0];
    const l1 = Math.hypot(e1[0], e1[1]) || 1;
    e1 = [e1[0] / l1, e1[1] / l1, 0];
    const e2 = [A[1] * e1[2] - A[2] * e1[1], A[2] * e1[0] - A[0] * e1[2], A[0] * e1[1] - A[1] * e1[0]];
    const parts = [], n = P.petals, pl = S * (P.cup ? 0.1 : 0.088) * (0.3 * bud + 0.7 * sig(age, 7.2, 3.6));
    const beta = 0.1 + (P.cup ? 0.62 : 1.1) * spr((age - 8.4) / 3.4), wopen = 0.32 + 0.68 * sig(age, 8.6, 3), twist = 1.1 * (1 - sig(age, 8.2, 3.2)), colT = sig(age, 5.6, 2.4);
    const proj = (bt, th) => {
      const cb = Math.cos(bt), sb2 = Math.sin(bt), ct = Math.cos(th), st = Math.sin(th);
      const D = [0, 1, 2].map((i) => cb * A[i] + sb2 * (ct * e1[i] + st * e2[i])), Wv = [0, 1, 2].map((i) => -st * e1[i] + ct * e2[i]);
      const ang = Math.atan2(D[1], D[0]);
      return {
        ang,
        lf: Math.hypot(D[0], D[1]),
        perp: Math.abs(-Wv[0] * Math.sin(ang) + Wv[1] * Math.cos(ang)),
        depth: D[2]
      };
    };
    for (let k = 0; k < n; k++) parts.push({ kind: "petal", k, ...proj(beta, th0 + k * TAU3 / n + twist) });
    const sb = 0.14 + 1.75 * sig(age, 7.4, 2.2);
    for (let k = 0; k < 5; k++) parts.push({ kind: "sepal", k, ...proj(sb, th0 + (k + 0.5) * TAU3 / 5 + twist * 0.3) });
    parts.sort((a, b) => a.depth - b.depth);
    const pname = P.petal === "pointed" ? "petalPointed" : "petalRound", pf = PF2[pname], pr = SHAPES2[pname].r, pcol = mix2(C2.coty, PETAL[P.colour], colT), fz = z + 0.01;
    const drawPart = (pt) => {
      if (pt.kind === "sepal") {
        const sl2 = S * 0.042 * (0.6 + 0.4 * bud) * Math.max(0.2, pt.lf);
        stroke2(E, {
          P: spine2(tip.x, tip.y, sl2, 6, (s) => pt.ang + 0.15 * s * side),
          hw: (s) => sl2 * 0.9 * SHAPES2.sepal.r * PF2.sepal(s) * Math.max(0.2, pt.perp) / Math.max(0.2, pt.lf) * 0.8,
          col: C2.coty,
          T: TR2.leaf,
          through: 0.5,
          z: fz + pt.depth * 0.01,
          air: [top]
        });
        return;
      }
      const len = pl * Math.max(0.16, pt.lf), k = partNo2(no, "petal:" + pt.k);
      stroke2(E, {
        P: spine2(tip.x, tip.y, len, 10, (s) => pt.ang + 0.18 * s * s * (pt.k % 2 ? 1 : -1)),
        hw: (s) => pl * pr * pf(s) * wopen * Math.max(0.14, pt.perp),
        col: pt.depth > 0 ? mix2(pcol, [255, 252, 245], 0.12) : pcol,
        T: mix2([0.8, 0.9, 0.5], PETAL_T[P.colour], colT),
        through: P.cup ? 0.5 : 0.92,
        rim: P.cup ? 1.6 : void 0,
        minLit: 0.8 * colT,
        veins: colT > 0.5 ? "fan" : null,
        z: fz + pt.depth * 0.01,
        veinW: 0.45,
        air: [top],
        fl: [k, 0.06, 0.8]
      });
    };
    for (const pt of parts) if (pt.depth < 0) drawPart(pt);
    const open = sig(age, 9, 3);
    if (open > 0.05) {
      const cx = tip.x + A[0] * pl * 0.06, cy = tip.y + A[1] * pl * 0.06, rr = S * 0.016 * open;
      dot4(E, cx, cy, rr, rr * Math.max(0.35, Math.abs(A[2]) + 0.2), tip.a + PI2 / 2, {
        col: C2.centre,
        z: fz,
        air: [top],
        rim: 0.5
      });
      for (let k = 0; k < 14; k++) {
        const t = k / 14 * TAU3, rx = rr * 1.25 * open;
        dot4(
          E,
          cx + rx * (Math.cos(t) * e1[0] + Math.sin(t) * e2[0]),
          cy + rx * (Math.cos(t) * e1[1] + Math.sin(t) * e2[1]),
          Math.max(0.6, S * 28e-4),
          Math.max(0.6, S * 28e-4),
          0,
          { col: C2.anther, z: fz, air: [top], rim: 2 }
        );
      }
    }
    for (const pt of parts) if (pt.depth >= 0) drawPart(pt);
  }
  var SHOPS = [
    {
      id: "grass",
      dur: 20,
      params: { blades: 16, heads: 3, kind: "foxtail", droop: 50 },
      ground: 0.88,
      draw(E, w, h, age, p, no) {
        const m = Math.min(w, h);
        if (!this.G || this.Gk !== `${no}|${p.blades}|${p.heads}`) {
          this.G = tuftGenome(no, p.blades, p.heads, 1);
          this.Gk = `${no}|${p.blades}|${p.heads}`;
        }
        drawTuft(E, this.G, age, w * 0.5, h * 0.88, 0.9, m * 1.25, p.kind, { droop: p.droop / 100 });
      }
    },
    {
      id: "seedling",
      dur: 18,
      params: { shape: "oval", below: true },
      ground: 0.62,
      soil: true,
      draw(E, w, h, age, p, no) {
        drawSeedling(E, no, age, w * 0.5, h * 0.62, Math.min(w, h) * 1, p);
      }
    },
    {
      id: "shrub",
      dur: 22,
      params: { phyl: "alternate", angle: 45, dom: 0.45, shape: "oval" },
      ground: 0.9,
      draw(E, w, h, age, p, no) {
        drawShrub(E, no, age, w * 0.5, h * 0.9, 0.85, Math.min(w, h) * 1.05, { ...p, angle: p.angle * PI2 / 180 });
      }
    },
    {
      id: "branch",
      dur: 16,
      params: { type: "deciduous", years: 70, fold: "rolled", shape: "oval", many: false },
      ground: 0.9,
      draw(E, w, h, age, p, no) {
        const m = Math.min(w, h);
        drawBough(
          E,
          no,
          age,
          { ...p, years: p.years / 100 },
          -w * 0.02,
          h * (p.type === "conifer" ? 0.42 : 0.5),
          0.9,
          m * 1.15,
          1
        );
      }
    },
    {
      id: "flower",
      dur: 17,
      params: { petals: 5, petal: "round", colour: "gold" },
      ground: 0.9,
      draw(E, w, h, age, p, no) {
        drawFlower(E, no, age, w * 0.5, h * 0.9, 0.88, Math.min(w, h) * 1.3, p);
      }
    },
    {
      id: "head",
      dur: 15,
      params: { kind: "plume", full: 100, droop: 50 },
      ground: 0.9,
      draw(E, w, h, age, p, no) {
        const m = Math.min(w, h), sd = rng2(no, "culm:0")() < 0.5 ? -1 : 1, G = {
          B: [0, 1, 2].map((i) => ({
            tb: i * 0.4,
            L: 0.3 + 0.08 * i,
            lean: (i - 1) * 0.35 + (rng2(no, "blade:" + i)() - 0.5) * 0.1,
            curl: (i - 1 || sd) * 0.6,
            wd: 9e-3,
            dx: (i - 1) * 0.01,
            zj: (i - 1) * 0.02,
            n: partNo2(no, "blade:" + i + ":air"),
            tw: (i - 1) * 1.2
          })),
          C: [{ tb: 0.6, L: 0.66, lean: sd * 0.05, side: sd, dx: 0, zj: 0, n: partNo2(no, "culm:0:head") }]
        };
        drawTuft(E, G, age, w * 0.5, h * 0.9, 0.9, m * 1, p.kind, {
          droop: p.droop / 100,
          full: p.full / 100,
          hl: p.kind === "plume" ? 1.2 : 1.6
        });
      }
    }
  ];
  function record(draw, sunX = null, w = 1) {
    const E = { parts: [], photo: (x) => sunX == null ? 0 : clamp2((sunX - x) / (0.5 * w), -1, 1) };
    draw(E);
    return E.parts;
  }

  // src/phylomorph/nature.ts
  function airAt(a, x, w, lag = 0) {
    const t = a.t / 1e3 - lag;
    const gust = 0.55 + 0.3 * Math.sin(1.3 * t - x / w * 5.1) + 0.15 * Math.sin(2.9 * t + x / w * 9.7);
    return a.wind * gust + 0.25 * a.out;
  }
  function blade2(root, height, lean2, bow, n = 10) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      out.push([root[0] + bow * Math.sin(Math.PI * s) * 0.5 + lean2 * s * s, root[1] - height * s]);
    }
    return out;
  }
  function ridge(number, layer, w, base, rise) {
    const r = rng(number, `ridge:${layer}`);
    const a = [r(), r(), r(), r(), r(), r()];
    return (x) => {
      const u = x / w;
      return base - rise * (0.55 * Math.sin(u * (2.1 + (a[0] ?? 0) * 1.3) * Math.PI + (a[1] ?? 0) * 6) + 0.28 * Math.sin(u * (4.7 + (a[2] ?? 0) * 2) * Math.PI + (a[3] ?? 0) * 6) + 0.12 * Math.sin(u * (11 + (a[4] ?? 0) * 4) * Math.PI + (a[5] ?? 0) * 6));
    };
  }
  function land(top, w, h) {
    const out = [];
    let r = h * 0.011;
    let below = 0;
    while (below < h) {
      const half = 3.8 * r;
      const path = [];
      const step = Math.max(r * 0.8, w / 120);
      for (let x = -0.12 * w; x <= 1.12 * w; x += step) path.push([x, top(x) + below + half]);
      out.push(
        ...stroke(
          path,
          fromRadius(() => r)
        )
      );
      below += half * 0.45;
      r *= 2;
    }
    return out;
  }
  function grass(number, key, root, size2, count, air2) {
    const r = rng(number, `grass:${key}`);
    const out = [];
    for (let i = 0; i < count; i++) {
      const spread = (r() - 0.5) * size2 * 0.5;
      const height = size2 * (0.45 + 0.55 * r());
      const curl = (r() - 0.5) * size2 * 0.9;
      const stiff = 0.6 + 0.8 * r();
      const lean2 = curl + air2(0.15 + r() * 0.4) * height * 0.32 / stiff;
      const wide = size2 * (0.012 + 0.012 * r());
      const path = blade2([root[0] + spread, root[1]], height, lean2, (r() - 0.5) * size2 * 0.2);
      out.push(
        ...stroke(
          path,
          fromRadius((s) => (wide * (1 - s) ** 0.85 + size2 * 7e-4) / 3.8)
        )
      );
    }
    return out;
  }
  function plume(number, key, root, size2, air2) {
    const r = rng(number, `plume:${key}`);
    const height = size2 * (0.8 + 0.3 * r());
    const lean2 = (r() - 0.5) * size2 * 0.25 + air2(0.3) * height * 0.22;
    const path = blade2(root, height, lean2, (r() - 0.5) * size2 * 0.12, 20);
    const out = stroke(
      path,
      fromRadius((s) => size2 * 24e-4 * (1 - 0.5 * s) / 3.8)
    );
    const n = path.length - 1;
    for (let i = 0; i < 260; i++) {
      const s = 0.68 + 0.32 * r() ** 0.8;
      const j = Math.min(n - 1, Math.floor(s * n));
      const p = path[j] ?? root;
      const q2 = path[j + 1] ?? p;
      const len = Math.hypot(q2[0] - p[0], q2[1] - p[1]) || 1;
      const nx = -(q2[1] - p[1]) / len;
      const ny = (q2[0] - p[0]) / len;
      const u = (s - 0.68) / 0.32;
      const reach2 = size2 * 0.06 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)) ** 0.7 * (r() < 0.5 ? -1 : 1) * r() ** 0.6;
      const fall = size2 * 0.03 * Math.abs(reach2 / (size2 * 0.06)) + size2 * 4e-3 * r();
      out.push(
        drop(p[0] + nx * reach2 + lean2 * 0.05 * u, p[1] + ny * reach2 + fall, (size2 * (16e-4 + 12e-4 * r())) ** 2, {
          warmth: 0.05 + 0.15 * r()
        })
      );
    }
    return out;
  }
  function flower(number, root, size2, air2, open, grown3 = 1) {
    const r = rng(number, "flower");
    const g = Math.max(0.02, grown3);
    const height = size2 * g;
    const lean2 = air2(0.25) * height * 0.18 - size2 * 0.06;
    const path = blade2(root, height, lean2, size2 * 0.08, 16);
    const stem = stroke(
      path,
      fromRadius((s) => size2 * (0.011 * (1 - s) + 4e-3) / 3.8)
    );
    const leaves = [];
    const along = (s) => {
      const i = Math.min(path.length - 2, Math.floor(s * (path.length - 1)));
      return path[i] ?? root;
    };
    const LEAVES = [
      { s: 0.2, len: 0.3, rise: 0.34, droop: 0.55 },
      { s: 0.38, len: 0.24, rise: 0.5, droop: 0.35 },
      { s: 0.58, len: 0.17, rise: 0.62, droop: 0.2 }
    ];
    LEAVES.forEach((L, i) => {
      const show = Math.max(0, Math.min(1, (g - L.s * 0.8) / 0.25));
      if (show <= 0) return;
      const base = along(L.s);
      const side = i % 2 === 0 ? 1 : -1;
      const len = size2 * L.len * show * (0.9 + 0.2 * r());
      const flutter = air2(0.1 + 0.08 * i) * len * 0.14;
      const mid = [base[0] + side * len * 0.5, base[1] - len * L.rise * 0.7 + flutter * 0.3];
      const tip = [
        base[0] + side * len * (0.95 - 0.2 * L.droop),
        base[1] - len * L.rise + len * L.droop * 0.9 + flutter
      ];
      const leafPath = [];
      for (let k = 0; k <= 12; k++) {
        const u = k / 12;
        leafPath.push([
          (1 - u) ** 2 * base[0] + 2 * (1 - u) * u * mid[0] + u * u * tip[0],
          (1 - u) ** 2 * base[1] + 2 * (1 - u) * u * mid[1] + u * u * tip[1]
        ]);
      }
      leaves.push(
        ...stroke(
          leafPath,
          fromRadius((u) => (len * 0.13 * Math.sin(Math.PI * u ** 0.75) ** 1.2 + size2 * 15e-4) / 3.8)
        )
      );
    });
    const head2 = path[path.length - 1] ?? root;
    const petals = [];
    const bloom2 = Math.max(0, Math.min(1, (g - 0.7) / 0.3));
    if (bloom2 > 0) {
      const n = 11;
      const turn2 = air2(0.2) * 0.08;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + turn2 + 0.3;
        const tilt = 0.55 + 0.45 * Math.max(0, -Math.sin(a));
        const len = size2 * (0.085 + 0.025 * hash01(i * 31 + number)) * bloom2 * (0.85 + 0.15 * open);
        const tip = [head2[0] + Math.cos(a) * len, head2[1] + Math.sin(a) * len * tilt * 0.75 - len * 0.12];
        const p = [];
        for (let k = 0; k <= 8; k++) {
          const u = k / 8;
          p.push([
            head2[0] + (tip[0] - head2[0]) * u,
            head2[1] + (tip[1] - head2[1]) * u - Math.sin(Math.PI * u) * len * 0.08
          ]);
        }
        petals.push(
          ...stroke(
            p,
            fromRadius((u) => (len * 0.2 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.9)) ** 0.8 + 0.4) / 3.8)
          )
        );
      }
      for (let i = 0; i < 14; i++) {
        const q2 = Math.sqrt(i + 0.5) * size2 * 65e-4 * bloom2;
        const t = i * 2.39996;
        petals.push(
          drop(head2[0] + Math.cos(t) * q2, head2[1] + Math.sin(t) * q2 * 0.75 - size2 * 6e-3, (size2 * 55e-4 * bloom2) ** 2, {
            warmth: 0.85
          })
        );
      }
    }
    return { stem, leaves, petals, head: head2 };
  }
  function leafAt(base, a, len, curl) {
    const path = [];
    let x = base[0];
    let y = base[1];
    const n = 10;
    for (let k = 0; k <= n; k++) {
      path.push([x, y]);
      const b = a + curl * (k / n);
      x += Math.cos(b) * len / n;
      y += Math.sin(b) * len / n;
    }
    return stroke(
      path,
      fromRadius((u) => (len * 0.15 * Math.sin(Math.PI * u ** 0.7) ** 1.1 + len * 0.01) / 3.8)
    );
  }
  function branch(number, key, from, heading, len, air2) {
    const r = rng(number, `branch:${key}`);
    const side = Math.cos(heading) >= 0 ? 1 : -1;
    const sag = side * (0.3 + 0.25 * r());
    const sway = air2(0.5) * 0.05;
    const N2 = 24;
    const stem = [{ p: from, a: heading }];
    let [x, y] = from;
    for (let i = 0; i < N2; i++) {
      const s = (i + 0.5) / N2;
      const a = heading + sag * s * s + sway * (0.3 + 0.7 * s);
      x += Math.cos(a) * len / N2;
      y += Math.sin(a) * len / N2;
      stem.push({ p: [x, y], a });
    }
    const thick = len * 0.024;
    const wood2 = stroke(
      stem.map((q2) => q2.p),
      fromRadius((s) => (thick * (1 - s) ** 0.8 + len * 2e-3) / 3.8)
    );
    const leaves = [];
    const nt = 7 + Math.floor(r() * 3);
    const leafLen = len * (0.055 + 0.015 * r());
    for (let i = 0; i < nt; i++) {
      const s = 0.16 + 0.8 * (i + r() * 0.6) / nt;
      const base = stem[Math.min(N2, Math.round(s * N2))] ?? stem[N2];
      if (!base) continue;
      const t = i % 2 ? 1 : -1;
      const tlen = len * (0.16 + 0.14 * r()) * (1 - 0.35 * s);
      const droop = 0.45 + 0.4 * r();
      const flutter = air2(0.2 + 0.1 * r()) * 0.12;
      const rel = t * (0.5 + 0.4 * r());
      const tw = [{ p: base.p, a: base.a + rel }];
      let [tx, ty] = base.p;
      for (let k = 0; k < 6; k++) {
        const u = (k + 0.5) / 6;
        let a = base.a + rel + flutter * u;
        a += (Math.PI / 2 - wrapAngle(a)) * droop * 0.35 * u;
        tx += Math.cos(a) * tlen / 6;
        ty += Math.sin(a) * tlen / 6;
        tw.push({ p: [tx, ty], a });
      }
      wood2.push(
        ...stroke(
          tw.map((q2) => q2.p),
          fromRadius((u) => (thick * 0.35 * (1 - u) + len * 15e-4) / 3.8)
        )
      );
      const nl = 3 + Math.floor(r() * 4);
      for (let j = 0; j < nl; j++) {
        const at3 = tw[Math.min(6, 2 + Math.floor(r() * 5))] ?? tw[6];
        if (!at3) continue;
        let a = at3.a + (r() < 0.5 ? -1 : 1) * (0.6 + 0.7 * r());
        a += (Math.PI / 2 - wrapAngle(a)) * (0.45 + 0.35 * r());
        a += air2(0.1 + 0.1 * r()) * 0.3 * (r() - 0.3);
        leaves.push(...leafAt(at3.p, a, leafLen * (0.7 + 0.6 * r()), (r() - 0.5) * 0.7));
      }
    }
    return { wood: wood2, leaves };
  }
  var wrapAngle = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

  // src/studio/sky.ts
  function rgb(hex4) {
    const h = hex4.trim().replace("#", "");
    const f = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6);
    const n = Number.parseInt(f, 16);
    return Number.isFinite(n) ? [n >> 16 & 255, n >> 8 & 255, n & 255] : [0, 0, 0];
  }
  var mix3 = (a, b, k) => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ];
  function luminance(c) {
    const lin = (v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }
  function contrast(a, b) {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  var NIGHT_TOP = rgb("#070a16");
  var NIGHT_HORIZON = rgb("#18203a");
  var NIGHT_HILL = rgb("#05070c");
  var GOLD_TOP = rgb("#3c3a66");
  var GOLD_HORIZON = rgb("#e59a62");
  var GOLD_HILL = rgb("#6a4a3c");
  var LOW_SUN = rgb("#ef7f45");
  var LIGHT_INK = rgb("#f5efe2");
  var DARK_INK = rgb("#28301f");
  function skyAt(h, day) {
    const d = smooth(0.15, 0.65, h);
    const nTop = smooth(0.4, -0.14, h);
    const n = smooth(0.1, -0.16, h);
    const gold = Math.max(0, 1 - d - n);
    const blend = (N2, G, D, night = n) => {
      const g = Math.max(0, 1 - d - night);
      const c = mix3(N2, G, g / Math.max(1e-9, g + night));
      return mix3(c, D, d);
    };
    const top = blend(NIGHT_TOP, mix3(day.sky1, GOLD_TOP, 0.7), day.sky1, nTop);
    const horizon = blend(NIGHT_HORIZON, GOLD_HORIZON, day.sky2);
    const hill = (c) => blend(mix3(c, NIGHT_HILL, 0.75), mix3(c, GOLD_HILL, 0.35), c);
    const sun2 = mix3(day.sun, LOW_SUN, 1 - smooth(0.05, 0.45, h));
    const behind = mix3(top, horizon, 0.45);
    const ink = contrast(LIGHT_INK, behind) >= contrast(DARK_INK, behind) ? LIGHT_INK : DARK_INK;
    return {
      top,
      horizon,
      hills: [hill(day.hills[0]), hill(day.hills[1]), hill(day.hills[2])],
      sun: sun2,
      glow: gold,
      // the first stars show while the sky is still gold, and fill in as it darkens
      stars: smooth(0.5, -0.1, h),
      ink,
      muted: mix3(ink, behind, 0.35)
    };
  }

  // src/phylomorph/sky.ts
  var DAY = {
    sky1: rgb("#3f7cc2"),
    sky2: rgb("#b8d9f0"),
    hills: [rgb("#86a56c"), rgb("#62875a"), rgb("#4a6d43")],
    sun: rgb("#fff0c4")
  };
  var HORIZON2 = 0.6;
  var TOP2 = 0.08;
  var heightOf = (v) => (HORIZON2 - v) / (HORIZON2 - TOP2);
  var skyNow = (v) => skyAt(heightOf(v), DAY);
  var css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

  // src/phylomorph/studies/grown.ts
  var DAY2 = { top: hex("#4a84c4"), hor: hex("#d2e4ee"), sun: hex("#fff3d4"), amb: 0.6, ink: hex("#141c10") };
  var SUN = { u: 0.64, v: 0.34 };
  var front = (c) => {
    const sky2 = DAY2.top.map((v) => v / 255);
    return [0, 1, 2].map(
      (i) => Math.min(255, (c[i] ?? 0) * DAY2.amb * (1 + ((sky2[i] ?? 1) - 1) * 0.22))
    );
  };
  var mixC2 = (a, b, t) => [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t);
  function backdrop(s, ground, soil = false) {
    s.canvas.style.background = `linear-gradient(rgb(${DAY2.top.join(" ")}), rgb(${DAY2.hor.join(" ")}) ${Math.round(ground * 100)}%)`;
    const p = palettes.gilded;
    s.set({ night: false, palette: { ...p, day: { ...p.day, ground: DAY2.hor, light: DAY2.sun, ink: DAY2.ink } } });
    s.add({
      depth: -2.2,
      material: { colour: [255, 252, 240], glow: 1, translucency: INK_TRANSLUCENCY },
      drops: (f) => [drop(f.w * SUN.u, f.h * SUN.v, (Math.min(f.w, f.h) * 0.03 + 2) ** 2, { warmth: 1 })]
    });
    s.add({
      at: () => ({ box: [SUN.u, SUN.v] }),
      depth: -2,
      light: (f) => ({ radius: 0.55 * Math.max(f.w, f.h), strength: 1 })
    });
    const HILL = [hex("#a6bdb0"), hex("#86a37e")];
    for (let i = 0; i < 2; i++)
      s.add({
        depth: -1.6 + i * 0.5,
        material: { colour: HILL[i], opacity: 0.8, translucency: INK_TRANSLUCENCY },
        drops: (f) => land(ridge(4127, i + 7, f.w, f.h * (ground - 0.03 + i * 0.015), f.h * (0.04 - i * 0.015)), f.w, f.h)
      });
    s.add({
      depth: 0,
      material: { colour: soil ? hex("#3b3428") : hex("#4f6a3a"), translucency: INK_TRANSLUCENCY },
      drops: (f) => land(() => f.h * ground, f.w, f.h)
    });
  }
  var SEEN = 0.7;
  var seen = (hw) => (s) => Math.max(SEEN, hw(s));
  var q = (v, k) => Math.round(v * k);
  function itemsOf(parts) {
    const out = [];
    for (const o of parts) {
      if (o.glow) continue;
      if (o.glow) {
        out.push({
          key: `glow|${q(o.a ?? 0, 20)}`,
          path: [],
          left: () => 0,
          right: () => 0,
          material: { colour: DAY2.sun, glow: 0.35, opacity: clamp((o.a ?? 0) * 0.35), translucency: INK_TRANSLUCENCY },
          glow: { x: o.x ?? 0, y: o.y ?? 0, r: o.r ?? 0 }
        });
        continue;
      }
      if (!o.P || o.P.length < 2) continue;
      const hl = o.hwL ?? o.hw ?? (() => 1);
      const hr = o.hwR ?? o.hw ?? (() => 1);
      const thin = o.line ? seen : (f) => f;
      const col = o.col ?? [90, 120, 60];
      const through = o.flat ? 0 : o.through ?? 0.5;
      const alpha = o.alpha ?? 1;
      const soft = (o.soft ?? 0) > 0.5;
      const T = o.T ? o.T.map((v) => v * 255) : void 0;
      const c = front(col);
      const path = o.P.map((p) => [p.x, p.y]);
      out.push({
        key: `${o.veins ? "f|" : ""}${q(c[0], 0.25)},${q(c[1], 0.25)},${q(c[2], 0.25)}|${q(through, 20)}|${q(alpha, 20)}|${soft}|${T ? T.map((v) => q(v, 0.1)).join(",") : ""}`,
        path,
        own: col,
        ...o.veins ? { section: "folded" } : {},
        left: thin(hr),
        right: thin(hl),
        material: {
          colour: c,
          merge: soft ? 1 : 0,
          translucency: through,
          opacity: alpha,
          ...T ? { tint: T } : {}
        }
      });
      if (o.veins) {
        const vc = front(mixC2(col, DAY2.ink, 0.45));
        for (const v of veinPaths({ ...o, P: o.P, hl, hr }))
          out.push({
            key: `vein|${q(vc[0], 0.25)},${q(vc[1], 0.25)},${q(vc[2], 0.25)}`,
            path: v.path,
            own: mixC2(col, DAY2.ink, 0.45),
            section: "round",
            left: seen(v.hw),
            right: seen(v.hw),
            material: { colour: vc, merge: 0, translucency: 0.05, opacity: 0.35 }
          });
      }
    }
    return out;
  }
  function runsOf(items, n) {
    const runs = [];
    for (const it of items) {
      const last2 = runs[runs.length - 1];
      if (last2 && last2[0]?.key === it.key) last2.push(it);
      else runs.push([it]);
    }
    if (runs.length <= n) return runs;
    const byKey = /* @__PURE__ */ new Map();
    for (const it of items) {
      const r = byKey.get(it.key);
      if (r) r.push(it);
      else byKey.set(it.key, [it]);
    }
    return [...byKey.values()].slice(0, n);
  }
  function grown2(s, record2, z = 0.9, n = 140) {
    let kept3 = null;
    const runsAt = (f) => {
      if (kept3?.f !== f) kept3 = { f, runs: runsOf(itemsOf(record2(f)), n) };
      return kept3.runs;
    };
    for (let i = 0; i < n; i++)
      s.add({
        depth: z + i * 1e-4,
        material: (f) => runsAt(f)[i]?.[0]?.material ?? {},
        drops: (f) => {
          const run = runsAt(f)[i];
          if (!run) return [];
          return run.flatMap(
            (it) => it.glow ? [drop(it.glow.x, it.glow.y, it.glow.r * it.glow.r * 0.25)] : stroke(it.path, {
              left: it.left,
              right: it.right,
              ...it.section ? { crossSection: it.section } : {}
            })
          );
        }
      });
  }

  // src/phylomorph/studies/study.ts
  var reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function demo(id, build, options = {}) {
    const view = document.getElementById(id);
    if (!(view instanceof HTMLCanvasElement)) throw new Error(`Missing example ${id}`);
    const s = scene(view, { maxDpr: 2, ...options });
    s.set({
      night: options.night ?? true,
      still: reduced.matches,
      ...options.ambient === void 0 ? {} : { ambient: options.ambient }
    });
    reduced.addEventListener("change", () => s.set({ still: reduced.matches }));
    build(s);
    return s;
  }
  var size = (f) => Math.min(f.w, f.h);
  var point = (f, x, y) => [f.w * x, f.h * y];
  var phase = (f, ms = 5e3) => f.t % ms / ms;
  var pulse = (f, ms = 5e3) => 0.5 - 0.5 * Math.cos(2 * Math.PI * phase(f, ms));
  function choice(id, change2) {
    const el2 = document.getElementById(id);
    if (!(el2 instanceof HTMLSelectElement)) throw new Error(`Missing chooser ${id}`);
    el2.addEventListener("change", () => change2(el2.value));
  }
  function slider(id, change2) {
    const el2 = document.getElementById(id);
    if (!(el2 instanceof HTMLInputElement)) throw new Error(`Missing slider ${id}`);
    el2.addEventListener("input", () => change2(el2.valueAsNumber));
  }
  function press(id, action) {
    document.getElementById(id)?.addEventListener("click", action);
  }
  function canvas(parent, id, label, caption = label) {
    const figure = document.createElement("figure");
    const el2 = document.createElement("canvas");
    el2.id = id;
    el2.setAttribute("role", "img");
    el2.setAttribute("aria-label", label);
    const name = document.createElement("figcaption");
    name.textContent = caption;
    figure.append(el2, name);
    parent.append(figure);
  }

  // src/phylomorph/studies/plant.ts
  var el = (id) => document.getElementById(id);
  var green = hex("#54754b");
  var young = hex("#9eba65");
  var straw = hex("#bda767");
  var wood = hex("#695342");
  var groundInk = hex("#394832");
  var plantNumber = 4217;
  var clamp3 = (n) => Math.min(1, Math.max(0, n));
  var start2 = performance.now();
  var time = 0.39;
  var growth = 0.84;
  var sun = 0.64;
  var back2 = true;
  var wind = 0.5;
  var airKind = "gusts";
  var seedKind = "plume";
  var leafKind = "oval";
  var branchKind = "broadleaf";
  var noWind = () => 0;
  function air(f, x, delay = 0) {
    if (airKind === "steady" || f.still) return wind * 0.5;
    if (airKind === "breath") return wind * Math.sin((f.t - delay * 1e3) / 8e3 * TAU);
    return airAt({ wind, out: 0.2, t: f.t }, x, f.w, delay);
  }
  function light(s, place2, strength, radius, depth) {
    s.add({ at: () => ({ box: place2() }), depth, light: (f) => ({ radius: size(f) * radius, strength: strength(f) }) });
  }
  var sky = el("sky");
  var orbit = (t) => [0.5 - Math.cos(TAU * t) * 0.39, 0.62 - Math.abs(Math.sin(TAU * t)) * 0.46];
  var high = () => time < 0.5 ? orbit(time)[1] : 0.72;
  function paint() {
    const colour = skyNow(high());
    sky.style.background = `linear-gradient(${css(colour.top)}, ${css(colour.horizon)} 74%)`;
    const p = palettes.gilded;
    landscape.set({
      night: time > 0.5,
      palette: { ...p, day: { ...p.day, ground: colour.horizon }, night: { ...p.night, ground: colour.horizon } }
    });
  }
  var landscape = demo("landscape-view", (s) => {
    for (let i = 2; i >= 0; i--) {
      s.add({
        depth: -0.34 - i * 0.92,
        material: () => ({ colour: skyNow(high()).hills[2 - i] ?? groundInk, translucency: INK_TRANSLUCENCY }),
        drops: (f) => {
          const rise = 0.1 + (f.still ? 0 : pulse(f, 8e3) * (0.014 - i * 4e-3));
          return land(ridge(plantNumber, i, f.w, f.h * (0.9 - i * 0.14), f.h * rise), f.w, f.h);
        }
      });
    }
    s.add({
      depth: -3,
      material: { opacity: 0.5, translucency: INK_TRANSLUCENCY },
      drops: (f) => Array.from({ length: 24 }, (_, i) => {
        const [x, y] = orbit((i + 0.5) / 48);
        return drop(x * f.w, y * f.h, (size(f) * 47e-4) ** 2, { warmth: 0.6 });
      })
    });
    s.add({
      depth: -3.8,
      material: () => ({
        colour: time < 0.5 ? hex("#f8bc63") : hex("#e2e6ce"),
        glow: 0.7,
        translucency: INK_TRANSLUCENCY
      }),
      drops: (f) => {
        const [x, y] = orbit(time);
        const r = size(f) * 0.064;
        if (time < 0.5) return [drop(x * f.w, y * f.h, r * r, { warmth: 0.44 })];
        const crescent = [];
        for (let i = 0; i < 48; i++) {
          const a = Math.PI * (0.26 + i / 48 * 1.25);
          const width = r * 0.28 * Math.sin(Math.PI * (i + 1) / 49);
          crescent.push(drop(x * f.w + Math.cos(a) * r, y * f.h + Math.sin(a) * r, width * width));
        }
        return crescent;
      }
    });
    s.add({
      depth: -4,
      material: { glow: 0.25, translucency: INK_TRANSLUCENCY },
      drops: (f) => time < 0.5 ? [] : Array.from({ length: 50 }, (_, i) => {
        const q2 = plantNumber + i * 404;
        const strength = f.still ? 0.6 : 0.24 + 0.6 * noise(q2, i, f.t, 2400);
        return drop(f.w * hash01(q2), f.h * 0.59 * hash01(q2 + 1), (size(f) * (2e-3 + 4e-3 * hash01(q2 + 2))) ** 2, {
          weight: strength
        });
      })
    });
    light(
      s,
      () => orbit(time),
      () => time < 0.5 ? 0.55 : 0.37,
      0.58,
      () => -3.7
    );
    s.add({
      depth: -3.65,
      at: () => ({ box: orbit(time) }),
      light: (f) => bloom(drop(0, 0, (size(f) * 0.11) ** 2), time * 4 % 1, f)
    });
  });
  paint();
  function controls(range, button, period, read, write, running, idle, loop2) {
    let task = 0;
    const set = (v) => {
      el(range).valueAsNumber = v;
      write(v);
    };
    const stop = () => {
      cancelAnimationFrame(task);
      task = 0;
      el(button).textContent = idle;
      el(button).setAttribute("aria-pressed", "false");
    };
    slider(range, (v) => {
      stop();
      set(v);
    });
    press(button, () => {
      if (task) {
        stop();
        return;
      }
      const when = performance.now() - (read() === 1 ? 0 : read()) * period;
      const step = (now) => {
        const v = (now - when) / period;
        set(loop2 ? v % 1 : Math.min(1, v));
        if (loop2 || v < 1) task = requestAnimationFrame(step);
        else stop();
      };
      el(button).textContent = running;
      el(button).setAttribute("aria-pressed", "true");
      task = requestAnimationFrame(step);
    });
  }
  controls(
    "land-time",
    "land-play",
    26e3,
    () => time,
    (v) => {
      time = v;
      paint();
    },
    "Pause",
    "Play",
    true
  );
  var DAY3 = { top: hex("#4a84c4"), hor: hex("#d2e4ee"), sun: hex("#fff3d4"), amb: 0.6, lit: 1.08, ink: hex("#141c10") };
  var heroLeaf = (shape) => {
    const parts = (w, h) => {
      const M = Math.min(w, h);
      const TW = spine(w * 1.02, M * 0.12, w * 0.3, 10, (s) => Math.PI - 0.3 + 0.35 * s * s);
      const q1 = at(TW, 0.45);
      const q2 = at(TW, 0.75);
      const q3 = TW[TW.length - 1];
      return [
        ...leaf(q1.x, q1.y, Math.PI * 0.62, {
          len: M * 0.33,
          shape,
          z: 0.78,
          droop: 0.35,
          pet: M * 0.03,
          petW: 1.1,
          n: partNo(4127, "leaf:1")
        }),
        ...leaf(q2.x, q2.y, Math.PI * 0.42, {
          len: M * 0.27,
          shape,
          z: 0.82,
          droop: 0.3,
          pet: M * 0.025,
          petW: 1.1,
          n: partNo(4127, "leaf:2")
        }),
        ...twig(TW, M, 0.9),
        ...leaf(q3.x, q3.y, Math.PI * 0.78, {
          len: M * 0.46,
          shape,
          z: 0.96,
          droop: 0.28,
          pet: M * 0.035,
          petW: 1.4,
          n: partNo(4127, "leaf:3")
        })
      ];
    };
    return parts;
  };
  var sunlight = demo(
    "backlight",
    (s) => {
      const canvasEl = s.canvas;
      canvasEl.style.background = `linear-gradient(rgb(${DAY3.top.join(" ")}), rgb(${DAY3.hor.join(" ")}) 80%)`;
      const p = palettes.gilded;
      s.set({
        night: false,
        palette: { ...p, day: { ...p.day, ground: DAY3.hor, light: DAY3.sun, ink: DAY3.ink } }
      });
      s.add({
        depth: -2.2,
        material: { colour: DAY3.sun, glow: 0.9, translucency: INK_TRANSLUCENCY },
        drops: (f) => [drop(f.w * sun, f.h * 0.34, (size(f) * 0.026 + 2) ** 2, { warmth: 0.8 })]
      });
      s.add({
        at: () => ({ box: [sun, 0.34] }),
        depth: () => back2 ? -2 : 3,
        light: (f) => ({ radius: 0.55 * Math.max(f.w, f.h), strength: 1 })
      });
      const HILL = [hex("#a6bdb0"), hex("#86a37e")];
      for (let i = 0; i < 2; i++)
        s.add({
          depth: -1.6 + i * 0.5,
          material: { colour: HILL[i], opacity: 0.8, translucency: INK_TRANSLUCENCY },
          drops: (f) => land(ridge(4127, i + 7, f.w, f.h * (0.75 + i * 0.03), f.h * (0.05 - i * 0.02)), f.w, f.h)
        });
      s.add({
        depth: 0,
        material: { colour: hex("#4f6a3a"), translucency: INK_TRANSLUCENCY },
        drops: (f) => land(() => f.h * 0.8, f.w, f.h)
      });
      s.add({
        depth: -0.7,
        material: { colour: hex("#6f8a68"), opacity: 0.75, translucency: 0.6 },
        drops: (f) => Array.from(
          { length: 11 },
          (_, i) => grass(
            4127,
            `far:${i}`,
            [f.w * (0.08 + i * 0.087 + 0.02 * Math.sin(i * 7)), f.h * 0.81],
            size(f) * 0.09,
            5,
            noWind
          )
        ).flat()
      });
      s.add({
        depth: 0.6,
        material: { colour: hex("#5b7a45"), translucency: 0.7 },
        drops: (f) => [
          ...grass(4127, "near:l", [f.w * 0.17, f.h * 1], size(f) * 0.5, 9, noWind),
          ...grass(4127, "near:r", [f.w * 0.87, f.h * 1], size(f) * 0.5, 7, noWind)
        ]
      });
      s.add({
        depth: 0.7,
        material: { colour: straw, translucency: 1, opacity: 0.85 },
        drops: (f) => [
          ...plume(4127, "hero:1", [f.w * 0.88, f.h * 1.02], size(f) * 0.62, noWind),
          ...plume(4127, "hero:2", [f.w * 0.9, f.h * 1.02], size(f) * 0.55, noWind)
        ]
      });
      const skyBlue = [DAY3.top[0] / 255, DAY3.top[1] / 255, DAY3.top[2] / 255];
      const front2 = (c) => [0, 1, 2].map(
        (i) => Math.min(255, (c[i] ?? 0) * DAY3.amb * (1 + ((skyBlue[i] ?? 1) - 1) * 0.22))
      );
      let kept3 = null;
      const partsAt = (f) => {
        const k = `${f.w}x${f.h}|${leafKind}`;
        if (!kept3 || kept3.k !== k) kept3 = { k, v: heroLeaf(leafKind)(f.w, f.h) };
        return kept3.v;
      };
      for (let i = 0; i < 72; i++)
        s.add({
          depth: (f) => partsAt(f)[i]?.z ?? 0,
          material: (f) => {
            const pt = partsAt(f)[i];
            if (!pt) return {};
            const T = [pt.T[0] * 255, pt.T[1] * 255, pt.T[2] * 255];
            if (pt.kind === "tissue") return { colour: front2(pt.colour), merge: 0, translucency: pt.through, tint: T };
            return {
              colour: front2(mixC(pt.colour, DAY3.ink, 0.45)),
              merge: 0,
              translucency: 0.05,
              opacity: pt.kind === "midrib" ? 0.45 : 0.3
            };
          },
          drops: (f) => {
            const pt = partsAt(f)[i];
            return pt ? stroke(pt.path, {
              left: pt.right,
              right: pt.left,
              ...pt.section ? { crossSection: pt.section } : {}
            }) : [];
          }
        });
    },
    { live: false }
  );
  slider("light-place", (v) => {
    sun = v;
    sunlight.draw();
  });
  choice("light-side", (v) => {
    back2 = v === "back";
    sunlight.draw();
  });
  var garden = [
    ["grass-seeds", "Grass tuft to seed heads", "grass"],
    ["seedling", "Seedling from a seed", "seedling"],
    ["shrub", "Branching plant", "shrub"],
    ["spring", "A branch in spring", "branch"],
    ["flower", "A flower opens", "flower"],
    ["seedhead", "A seed head ripens", "head"]
  ];
  var growers = [];
  garden.forEach(([key, label, shopId], index) => {
    canvas(el("growth-grid"), key, label);
    const shop = SHOPS.find((x) => x.id === shopId);
    const no = 4127 + index * 11;
    const params = () => {
      const p = { ...shop.params };
      if (shopId === "head") p["kind"] = seedKind;
      if ("shape" in p) p["shape"] = leafKind;
      if (shopId === "branch") p["type"] = branchKind === "conifer" ? "conifer" : "deciduous";
      return p;
    };
    growers.push(
      demo(
        key,
        (s) => {
          backdrop(s, shop.ground, Boolean(shop.soil));
          grown2(
            s,
            (f) => record((E) => shop.draw(E, f.w, f.h, growth * shop.dur, params(), no), f.w * SUN.u, f.w)
          );
        },
        { live: false }
      )
    );
  });
  var redrawGrowth = () => {
    for (const s of growers) s.draw();
  };
  controls(
    "growth",
    "grow-play",
    12e3,
    () => growth,
    (v) => {
      growth = v;
      redrawGrowth();
    },
    "Pause growth",
    "Play growth",
    false
  );
  choice("seed-kind", (v) => {
    seedKind = v;
    redrawGrowth();
  });
  choice("leaf-kind", (v) => {
    leafKind = v;
    redrawGrowth();
  });
  choice("branch-kind", (v) => {
    branchKind = v;
    redrawGrowth();
  });
  demo(
    "air-view",
    (s) => {
      light(
        s,
        () => [0.75, 0.13],
        () => 0.68,
        0.88,
        () => -1.1
      );
      const b = (f) => branch(
        plantNumber,
        "wind",
        point(f, 0, 0.16),
        0.15,
        Math.min(f.w * 0.54, size(f) * 1.16),
        (lag) => air(f, 0, lag + 0.45)
      );
      s.add({ material: { colour: wood, translucency: INK_TRANSLUCENCY }, drops: (f) => b(f).wood });
      s.add({ depth: 0.1, material: { colour: young, translucency: 0.85 }, drops: (f) => b(f).leaves });
      for (let i = 0; i < 3; i++) {
        const x = 0.13 + 0.21 * i;
        s.add({
          depth: i * 0.1,
          material: { colour: green, translucency: 0.7 },
          drops: (f) => grass(
            plantNumber,
            String(i),
            point(f, x, 0.97),
            size(f) * (0.44 - i * 0.05),
            11,
            (lag) => air(f, f.w * x, lag)
          )
        });
      }
      s.add({
        depth: 0.4,
        material: { colour: straw, translucency: 1 },
        drops: (f) => plume(plantNumber, "wind", point(f, 0.87, 0.95), size(f) * 0.78, (lag) => air(f, f.w * 0.87, lag + 0.25))
      });
      const bloomForm = (f) => flower(plantNumber, point(f, 0.66, 0.9), size(f) * 0.65, (lag) => air(f, f.w * 0.66, lag), 0.7);
      s.add({
        depth: 0.41,
        material: { colour: green, translucency: 0.8 },
        drops: (f) => {
          const p = bloomForm(f);
          return [...p.stem, ...p.leaves];
        }
      });
      s.add({
        depth: 0.42,
        material: { colour: hex("#de9b56"), translucency: 1 },
        drops: (f) => bloomForm(f).petals
      });
    },
    { clock: () => performance.now() - start2 }
  );
  slider("wind", (v) => {
    wind = v;
  });
  choice("air-kind", (v) => {
    airKind = v;
  });
  demo(
    "trace",
    (s) => {
      const lines = ["#9aa39a", "#84a863", "#cfaa5e", "#c58f72"];
      for (let i = 0; i < lines.length; i++) {
        s.add({
          material: { colour: hex(lines[i] ?? "#aaaaaa"), translucency: INK_TRANSLUCENCY },
          drops: (f) => {
            const path = Array.from({ length: 32 }, (_, j) => {
              const x = j / 31;
              const q2 = { ...f, t: f.t - (1 - x) * 4e3 };
              return [f.w * x, f.h * (0.18 + 0.21 * i - 0.14 * air(q2, f.w * x, i * 0.27))];
            });
            return stroke(
              path,
              fromRadius(() => Math.max(0.55, size(f) * 4e-3))
            );
          }
        });
      }
    },
    { clock: () => performance.now() - start2 }
  );
  var selected = -1;
  var born = -Infinity;
  var labels = ["sit", "breathe", "listen"];
  var flowers = demo("choices", (s) => {
    function tip(f, i) {
      const offset = f.still ? 0 : Math.sin(f.t / 1800) * 0.012;
      return point(f, 0.5 + (i - 1) * 0.22 + offset, i === 1 ? 0.28 : 0.47);
    }
    s.add({
      material: { colour: green, translucency: INK_TRANSLUCENCY },
      drops: (f) => {
        const root = point(f, 0.5, 0.97);
        const base = point(f, 0.5, 0.61);
        return [
          ...stroke(
            [root, base],
            fromRadius(() => size(f) * 0.014)
          ),
          ...labels.flatMap(
            (_, i) => stroke(
              [base, tip(f, i)],
              fromRadius(() => size(f) * 9e-3)
            )
          )
        ];
      }
    });
    labels.forEach((id, i) => {
      const t = s.add({
        depth: 1,
        material: { colour: hex(["#657347", "#7a6036", "#805448"][i] ?? "#657347"), translucency: 0.68 },
        drops: (f) => {
          const p = tip(f, i);
          const u = size(f) * (selected === i ? 0.16 : 0.14);
          return [
            drop(p[0], p[1], u * u, { warmth: 0.16 }),
            ...stroke(
              [
                [p[0] - u * 0.6, p[1]],
                [p[0] + u * 0.6, p[1]]
              ],
              fromRadius(() => u * 0.4),
              { warmth: 0.17 }
            )
          ];
        }
      });
      const btn = el(id);
      btn.setAttribute("aria-pressed", "false");
      s.sit(btn, t, { box: [0.5, 0.5] });
      press(id, () => {
        selected = i;
        born = performance.now();
        labels.forEach((key, j) => {
          el(key).setAttribute("aria-pressed", String(i === j));
        });
        el("choice-status").textContent = `${btn.textContent} opened`;
        s.draw();
      });
    });
    s.add({
      depth: 0.9,
      material: { colour: hex("#d8aa64"), glow: 0.48, translucency: INK_TRANSLUCENCY },
      drops: (f) => {
        if (selected < 0) return [];
        const p = tip(f, selected);
        const u = size(f);
        const k = f.still ? 1 : clamp3((performance.now() - born) / 1200);
        const root = [p[0] + u * 0.19, p[1] - u * 0.023];
        const b = flower(plantNumber, root, u * 0.43, noWind, k, k);
        return [
          ...lay2(
            stroke(
              [p, root],
              fromRadius(() => u * 8e-3)
            ),
            k
          ),
          ...b.stem,
          ...b.leaves,
          ...b.petals
        ];
      }
    });
    light(
      s,
      () => [0.64, 0.1],
      () => 0.6,
      0.76,
      () => 3
    );
  });
  press("choice-back", () => {
    selected = -1;
    for (const id of labels) el(id).setAttribute("aria-pressed", "false");
    el("choice-status").textContent = "Choose a petal";
    flowers.draw();
  });
})();
//# sourceMappingURL=plant.js.map
