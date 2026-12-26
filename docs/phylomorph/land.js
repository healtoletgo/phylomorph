"use strict";
(() => {
  // src/engine/math.ts
  var LN1000 = Math.log(1e3);
  var clamp01 = (x) => Math.min(1, Math.max(0, x));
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
  function rng(seed, stream) {
    let a = hashString(stream === void 0 ? String(seed) : `${seed}/${stream}`) >>> 0;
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
  var smooth = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var cosEase = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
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
  var eyeHeight = (eye2) => eye2.at[0] * eye2.up[0] + eye2.at[1] * eye2.up[1] + eye2.at[2] * eye2.up[2];
  var compressionAt = (R, A = COMPRESSION_RADIUS) => {
    if (R < 1e-6) return 1;
    const K = COMPRESSION_SCALE;
    return Math.min(A, K * Math.log1p(R / K)) / R;
  };
  var radiusAt = (t) => HORIZON ** (1 - t) * COMPRESSION_RADIUS ** t;
  function compress(x, y, z, A = COMPRESSION_RADIUS, t = 1, eye2 = DEFAULT_EYE) {
    const [ex, ey, ez] = eye2.at;
    const dx = x - ex;
    const dz = z - ez;
    const s = compressionAt(Math.hypot(dx, dz), A) ** t;
    return [ex + dx * s, ey + (y - ey) * s, ez + dz * s];
  }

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
  function skyRadiance(w, sun2, dust = 1, eye2 = DEFAULT_EYE) {
    const tabs = airTables();
    const Ro = PLANET + eyeHeight(eye2);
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
  function skyIrradiance(sine, eye2) {
    const height = eyeHeight(eye2);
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
            const L = skyRadiance([c * Math.cos(a), s, c * Math.sin(a)], sun2, 1, eye2);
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
    const el = Math.asin(Math.max(-1, Math.min(1, dir[1])));
    const t = Math.min(1, Math.max(0, (el + 4 * Math.PI / 180) / (16 * Math.PI / 180)));
    const e = HIGH_KEY + (el - HIGH_KEY) * (t * t * (3 - 2 * t));
    const h = Math.hypot(dir[0], dir[2]);
    const [ax, az] = h > 1e-6 ? [dir[0] / h, dir[2] / h] : [0.6, 0.8];
    return [Math.cos(e) * ax, Math.sin(e), Math.cos(e) * az];
  }
  var AROUND = 2e-5;
  var airShare = (sunShare) => Math.max(sunShare, AROUND);
  function lightFromAir(sunDir, moonSky2, eye2 = DEFAULT_EYE) {
    const ms = moonSky2 ?? { dir: [-sunDir[0], -sunDir[1], -sunDir[2]], lit: 1, sunShare: 1, tint: [1, 1, 1] };
    const el = Math.asin(Math.max(-1, Math.min(1, sunDir[1])));
    const sunKey = el > SUN_DOWN;
    const moon = moonKey(ms.dir);
    const moonScale = MOON * moonLevel(ms);
    const keyDir = sunKey ? sunDir : moon;
    const scale = sunKey ? ms.sunShare : moonScale;
    const t = sunTransmittance(eyeHeight(eye2), Math.max(keyDir[1], 0));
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
    const sky = [0, 0, 0];
    for (const [src, k] of [
      [sunDir, airShare(ms.sunShare)],
      [moon, moonScale]
    ]) {
      const e = skyIrradiance(src[1], eye2);
      for (let m = 0; m < 3; m++) sky[m] = sky[m] + e[m] * k;
    }
    const down = [0, 0, 0];
    for (let m = 0; m < 3; m++) down[m] = sky[m] + keyAmount * keyRgb[m];
    const amb = [0, 0, 0];
    for (let m = 0; m < 3; m++) amb[m] = sky[m] + 0.5 * GROUND_ALBEDO * down[m];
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
  function exposureFromAir(sunDir, l = lightFromAir(sunDir), phase = 1, eye2 = DEFAULT_EYE) {
    const height = eyeHeight(eye2);
    let noonLight = noonLights.get(height);
    if (noonLight === void 0) {
      const n = lightFromAir([0, 1, 0], void 0, eye2);
      noonLight = n.key.amount + n.ambient.amount;
      noonLights.set(height, noonLight);
    }
    const E = Math.max(l.key.amount + l.ambient.amount, 1e-12);
    const floor = noonLight * 2 ** -NIGHT_STOPS * phase;
    const W2 = 0.5 * Math.LN2;
    const stops = Math.max(Math.log(floor / E), ADAPT * Math.log(noonLight / E));
    const gain = Math.exp(W2 * Math.log1p(Math.exp(stops / W2)));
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
  var MOON_MAP = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAZABkAAD/4QCARXhpZgAATU0AKgAAAAgABAEaAAUAAAABAAAAPgEbAAUAAAABAAAARgEoAAMAAAABAAIAAIdpAAQAAAABAAAATgAAAAAAAABkAAAAAQAAAGQAAAABAAOgAQADAAAAAQABAACgAgAEAAAAAQAAAgCgAwAEAAAAAQAAAQAAAAAA/+0AOFBob3Rvc2hvcCAzLjAAOEJJTQQEAAAAAAAAOEJJTQQlAAAAAAAQ1B2M2Y8AsgTpgAmY7PhCfv/CABEIAQACAAMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAADAgQBBQAGBwgJCgv/xADDEAABAwMCBAMEBgQHBgQIBnMBAgADEQQSIQUxEyIQBkFRMhRhcSMHgSCRQhWhUjOxJGIwFsFy0UOSNIII4VNAJWMXNfCTc6JQRLKD8SZUNmSUdMJg0oSjGHDiJ0U3ZbNVdaSVw4Xy00Z2gONHVma0CQoZGigpKjg5OkhJSldYWVpnaGlqd3h5eoaHiImKkJaXmJmaoKWmp6ipqrC1tre4ubrAxMXGx8jJytDU1dbX2Nna4OTl5ufo6erz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAECAAMEBQYHCAkKC//EAMMRAAICAQMDAwIDBQIFAgQEhwEAAhEDEBIhBCAxQRMFMCIyURRABjMjYUIVcVI0gVAkkaFDsRYHYjVT8NElYMFE4XLxF4JjNnAmRVSSJ6LSCAkKGBkaKCkqNzg5OkZHSElKVVZXWFlaZGVmZ2hpanN0dXZ3eHl6gIOEhYaHiImKkJOUlZaXmJmaoKOkpaanqKmqsLKztLW2t7i5usDCw8TFxsfIycrQ09TV1tfY2drg4uPk5ebn6Onq8vP09fb3+Pn6/9sAQwACAgICAgIEAgIEBgQEBAYIBgYGBggKCAgICAgKDAoKCgoKCgwMDAwMDAwMDg4ODg4OEBAQEBASEhISEhISEhIS/9sAQwEDAwMFBAUIBAQIEw0LDRMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMT/9oADAMBAAIRAxEAAAH1BQpxZWxaHjrpmt3qb4gqjaKRsSkKTNKkrqmK3WplnsU1zhNAh1NNIcxTTOhUPLVTeHmpln66r1PdTTOB0KVoqNk0TRFTEKpOWqhSSaDLgdDy9Q8dFCxopCDJpGyaMhK6gm1QnaolE0hCYopGxKJIl1KCqoBJRRISalrK6M0KkFHhmkVklpJnSwrosJPSELZUobYInaWiKdw0LRVoJUwRyZln5qqdaoqtW9imMWKaZKXIpIzIZ6JuKlKbqETCmiyFNKsOZWa0miJTlBb2ucadJztIUJQoWhrTx7Xya1d0N1R4pgV0ieaeA9TufERfsKRlV5X0bKupccTW13jfz5cfUH/k7OHsLbg3tdaPjiV1Djk3lX7/AJ7qae2hK0i2nma6u/e8BWQ9XT5T01di1FYmrG1oxFShKziNIqcG5NQuas4q0U/ahVVg/wCcd0B7amqgZPw03VcUNOc1NRknqKVM2NUSnaaZO2yaf1thy9Rxzinj3DzgV1fNqe2q5ePZguu54dXlr5c/j1HQcD0FOW3TUdVs2x65UF9hI7KusDW6W/Ow6UnM39CaEinduzNXRWfL9ERaU8TTCo6eurkx9pVg11NZtaCSve0eX1bSAXjmrKwcJI5Rr0FUC3cmemzbo+ZhVuWKIpPXsxdm359hT5lYCBp6m+5c1BzSmlOzsXNKuOesSvesaKrDM27qvYOLWnfie3FB1APT2XJdCRZVnF2AnFtxlnG9tOJ9BE5YmPCtjqKAm7Nz1jC0QuDObOn7CDVp23LQp5ctInoLBhEhBgqwrnOgxmydVWEC9jZVfRNoMH2t4c3YDtqpWDokR1bmnp9WGmhVblvFJyWYuU889W8urlnlqxNSwgbLZv670RW4SLKoorFyohqdFhTbp2N+CXn73h6bFZvqn0fybsq9JukMRW4a0NWdQwsKuy1lsYz8jKAWVaiuktOO6OHQJqndUYHbcNYnackRS9t4x61VjeUM1cWVTdVgDeQesmbw1U2rZE9PWPItFLt6WDGhWVvXc9GqsKWypfLXbevJeR9O4YzKmdsSLmy5WzF0DAtjEB3PXC8+J31ebi+upGYuu86Vaxo19Ty5DTsODUR6P6D87eqKfR/JPafE6qRMeij2/Xc+mro/mtfD1xly/VVNtRW1XY7kNVCnzWjirUVLR9MXD6zdwAC4tYcwtnTV0FULo4883e11PTzZVTMemoqaO2Iqt6voS1y7TtecqoftppxxHYhr57r/AEvykxJGYjp+/wDKugEbrONu66/jHvG036HnLuNnTeh9ULhPG/oLyhhyIX1kag6sT9T2fQ+RjF6UKrNFz2HOvKVzHSec13lnzPdCOl+9Ivj1vcEcKB/WA14yWMalZ0VaWVVaQsm9S4qvq35qVuhqoKYSKJnNYCukqKjUNm7ZV0DhFzVUO3aVTUHQ1FUx33Nxq/Lvf/NK85cqIQ1dIPVud7T1fmq31dcuo6MRLerv6ZHXcQ8Qsr6ti94b07nK8tDaGMXsbW1Bo7BLmuPqPR6uiW70QlHqOhoPrvh/oRFzypqKrUFa1jczXErpOSvnEKyyYWFU3ScCWvRK7lH9Fec2iukZs2lO650ShvEWFWV9y72FlT+cUpvQWFugGsQ4cVSx01HXndd2LiPN83YczBHTlfG5t3qmr/0HivRRMbQCQbF3VkI67yL0vjq4b0biOhpjR3tfRLK6oacWFZ0EU2rc0DUVo+Fy7sTCJbRy8NDWuPAglzWW5qI35eacw6BjNFVQuhCD1Jeef04GzLXU2tVakMjWdHTgdeSN5e8lbQZ1Lmzq6rVNKrTMx16dx1QGnfM9eKvn6s9QHGpbWjwjj2HulZXDeq398LkFX9NTJg7taPVyzoSHc0fWPZVwDDvecrmG15WA2VcdrGV8vawq7Ri9p8qbAw7Sj1WYwnpCaO1EyPW82bqhMhQpDXggecsAHiB1zvQ1b9Xw11DqGQGtOByemRkIqxfUFgZ4KNTUrpiJhbOKCkjaWVc/dluTczcO9Cxvm9vB+lsqqyruWMaMNm0pjD9hFSnr2DO5rudrpqKrkF8KtrKmieNxIXU39OOs4y4N2VU6rqlq5DQcTtq8u6WwZVW8zYsqd1N83q45xySNQJ2ygzfN3QLly0LXVaidwuXKVGHnB6Z47GrJu4FRCpiqyUv6pK3q+Tp3bMrQzlQbiDq8prqCnFaOnVI8rY1oHawWFnm9OLFowIinsWwOyufo3I9PxdXyVHEjXMUgc2xmNm1t6ZNMkF2JzBFa2PNMmduxqtXJQXbfqmNUyOn0OEdXqo0Vq9xq6LQwkuDrNL5q7g3S/dVULfapOt0RRx0BKrW9lNVld0bSmD1VjQLsdnCopup5+mJHjahDfs417e6RTBvZuqqEdTEedH0VUIFL1LI3L0fV1gmLTrbOuB6W5TQO05B+QTkPTOcrmbB0MFhU2LiuEV21ZGqfOzivRXGhVtr2uput2uminEUBZhUiFzSoIagELFQpJDQqQ0+fUqatmSIrRKhDyiURexsiZoEvl02BYRTQT7U0G6HQ9EUMBZEAL5VMW9yiqcVy2pqt5FAURdQsjelLakMFRJEWRuqpkW4aLDhVDbvU00G/RTdDqKbQ71NYdKpoU6KSNwikwtNTClULFikJJFDUuaQtSqgS9UkQqi4aKeywinwm00sal0OcmonTS0zNRlahjPNMYeJoEOIpsaZpAnEU2MvVlzqgZl1//9oACAEBAAEFAnRT1evarr2xLoexdXk8nkHk6urq6uv3auveh71Dr3o8XTtR6dgK96HvV5PIupdS6uv8xp2BenbRjF1SyUuv3Kh17Cj5VXQB6PR41eDwLweLoHRLoHTvjV4B4peKHih4penbTvo6h6F6dg6B9LoHRL0eLxLxdHQOiX0vR6PpZ7aOoeTyLqXUvV699A61NHq6uqnXsC6sLeTo6d6BgVfLfLAeParq8nV599O1XxdB31er17V7Ah5OqC1qQHml5OrxLpR0D6nQsB0fB0p2q9CwHoHXuKujxVTUPFToWlDwDwZBdS6rDzUWO4W61alMqLJqxR1FaE96FhLxLEK3yFMQsxswkPBTxLwUzG8WA9ScWULZSp4qeC3ql5lkvVjjgmjoWvJhZdFFlZDSsk5Kqoy0KumNUhdZEPJSWmWiclOhpkplowoZqPnOWaj59Wbmr94ozMFJVeJShN/VpuVVRe0a7tS3zCXEQVySkNM1WmRbxlBQiRTQm5yESH9DExOiokFUrQoclBSI0tSEPBJfKUWuOQM5MkhqUWVYP3haylQZkQGVqDVJRmZdcqMJqnnktUSsaYs84GNaiY+WU3KZEAMgpeqnXFSg4lhB5oqmQBSZ41pM3Uq8lL56X7wC8o1MyYMzUZuAlm5hSeclRVXFYWQFacyoznShEk1UT0JlzKZylSrhNTdRhpv0Bi51hkKkxyUAWzLm1ySoXHOhTudxgtlw75LI49w5ikz1AkSB7zHG5pVEKkDUXLIKKWnIKVXKrzKXzJEyErWzVxz4rlmFUxIy5VD0hlSmmXVC8lKkOa10ZUlQUrpKVoeORXo9aBpqE8oyuQGNzdUfOmdvd4IVfRkHcEVTccwm2jcdglQCY0JxAf0ISlNklMd+iWSGNMqpreQShKiSFEqilqsF4l2qJHDkiP3lSETSKXCjmJSmkqpfoz7nBcOLbYElKIYzHqxnWWNKoRRrUkA5KZGojLXy0hStcyopqHWj4impQco1oTGtCVhaMVBAeFqY1B8tRcaSk8zESAtKCQVpCFRKWpcanimmiTNPV84cy6uUlQnaZdRI1RBabezSRAlMAnuY7YLv0qc24ITEZkyiCQYc+UO3vI3mZVSpVkkSRrKZJBSNgKkXDiwpxR8xyqWxMJnUoj5ZLJSGleigomLFJRcKSpctVgVkmRCg+0RbglSE0VHmZI11JTE0qqZJOlKgXCjpmTRpTkFylKVCr1dWlOREPTJChDScF8zlqmWlTTJEBBKku4oxWqitK5JVSGUGs9pRC1gvLVElDXJ2MhC81hN3KhduZjGVL5hRVLSanJxJJcMmT6VsSctc0qkgSJUvOMgFDCFhqqiOFCZXyQJ1RrVPCgSMxpQ/o3SpiJJ5a0rWhZaOMkpDEqkOWWiOepoldVSM2/NRJaqYQUMJGWRS8iHayIQmRMeUpjLSqpTFVUKaK5qaSyBTkSpZEmioZKVaZMWZlqCUoqplAIuulyHlqOpAq8uWQRkheEguAVXU3OXQ0KWhxnFhYC4lFLVmhcc6Y7eTc7grTe8xKpI4ylaxFbjrQBOCigQA1xcuI6hC5KIkWXHQp+jqOp2CYpHeqjhQkZmWA1ASRXB0QplAf0lRJVhbSRIFwVj5SkCNCpEDoGamrqQISlGKa0qg5Nej6FJMXUUhrSEqHWFgNKlsxylJK8r2SLJNlNinm27WZMuZU0SlpRmKBJxC1rq8Swnq4qCCtUMYQ5h0zzkpSVJaSSpclFQT29xbwwJQlCBiuOqIxVyLUshMlUBBGBjdM1oiDlBLNxIHDeSSRokSDGpkAhUhBTxTIUpluo47afeOq2KZxL9FJGsuoUZIyiNUCQ57RUpgtZUqIqniwrBNcWg1eSan2sVgyx89CMYyQFvlLeCgi5jBTd245iESyqmUqNHVl5oGSjZkWSglKRKUNKVytOSgUOOTlqt50BakpW7eG4jd3L9MJMn7IVRSdo6XzoSmSQIHvchSpfMAv44nHPWKORCjFUmoQVzZyLFxzlIi56Mo5EkKShS0tF0EOQKWfNMKg93iXLGLKcmyQmKOYgiONZTFAkKqKSKWlKFFTEqoHLJIlRniqZwooyKhIQSSp01CEY0AK4ocVKxBOZKlKTJFGuCe3QtEypYCvJJupquuqFlL95JYImZ0cKiHy1KdKpMZBMClKs4jbpubkrEsechjKVSyBTrVO3rQiNV2nOJcV612y43PMvNUukd5Il2a6w83lOe9ijUiVNxJNkhVUUjUvISKKsFU5UmCRgU8vJOMhmjRE8IgCCSYcmhDRbrACJ6SKBdvGaXINFyAxrT9GhKqZllFE6uJMCk9SmJEhmZIEuJcqciIlJStQxkd7BJW4hUmXEBr0aStxVIhJc8apUWWBk5RDNqjEpDkkWgpv+YtUjtZ7Yx2Rlhd1cpL5hUoLVC1XGQsbyKSNFwu4tNwRMJFavbduN2LBCIUTpkKtwXJhDfzxoj3GS4MXWykhSGgUQutEohL0DJa1oCoJFIWVFc0ZqiJNWFdU11nbsTUVNKcJOCUoedGbdCGqNyZBBqlOUrMXQetB48hTWpRYFXDDzXc28RRPaoUbmAxL5aCnAOhdlGisscXLiQqNUciqTbkFQG6QVXFwjm2tnHy57BEph23EyxYImiXztYRSrSl20UDtbwwORMVwhFlAlm4FvFDeLkcdSJolpYgCj7vGhMFC6Yso6rGXnqki1WpIKwlbweDKcmKJVbzmNQ9lZgCCaidYq1+zBBSJaCo4apGQjRk50qTGmFTVIqNwrU0EBKeQld4uBSqh6kplMSowZGnGu8FIVJ7aCa+VtJiv3gmAK0jmIC483iEye78yaKSSFNooqdvCkO6he4QcuTDS2tjOue2uITHjEia4kkFvuE9oY9z5zmuESyxfRJjnVS7u6Ga9mRNZSG4htRHEtB5kl3lTbxVyUkSvEq5dEhSw1kFHUAnpYIUUzpKFFKHBKoG4rkKqKRihcsqHGslMnHSkcq6TL6DLkZFAlBxccvRiSlKAQQCVCiVoU1c+l1fw2kc8UNxHdRKhljAKlJotAoUFWSUhTXIoCASlUiY8obLlxy2ccjgRiyWNWrb0Ki3G2tkna4lW7UXfIUSoVSmPIpRy2hERSjANKQkXcYUYrMSrtY+QcStaFlDllWswXRjNvlLFdhARli0LS1qjU0LRVC8pJI0oK45OYiRRTF1KWolSRkxCmREyMTGqqSFsqZkU+aQ+ZQraciYbcSvlctmNyJxcgqnNEgkKQ72wjvWMYrO+tQAIFSMhTSlRUT1Wa4hJPLzJ4J6Kv60sZ1yIXIqNSZEhmVHLjQuRS+bLFPt8jhxhTHLBJDfWIrJCtKoIajb7S2U1wQJmCKExhyWyJY4bEIXyU8tdQiNYDojBUgS7O+whnmyVL0kraTV1QFiTlqiVJcSXCEoVGoiSMoEkc+Kkr5pF2Ai4ko8wVquVSAp0KNSKJBYJUmH6IwLxYXEsru442L4zzSdFyIjFJ0lSl4ESZKuzDLGqBNshMKSYrdKJLiCMyp5kbhsY1pQI2udZt7eQpjRkQkaIjWspWY3CqpljEgvZlhwHFzhOJtocbiNEbgolEMoU+Y+WY2KlJQ1ILIJKU6ypWlCOtVMGVdikLQiqWoVKVVcasWqUOFcMTnkovLls3kgXEouWXmJSoxnnhRVIsjnrSxLzAlKQVpwKYzgnFrApucEwlju1y3ggi9y5KlJUkF+7pKRa8tE8GpRmpCYI03G5KjUbqZcwtokwKoRIjkrBVntSEcz90iORaUhS88CXm0TrSL+3TT9G3C3VVyFpXMi3jWqZVlAiNEdGmPqjpkuURNVwqZSJyFIi5xm6FKkMjskxiSiCu9ulWjtFS3Nhy6uOQxu0QhCCWZXCvWUwzpmlzOTkWC451FMi6PMoAkBWF6qgQtHuwSyqjluKjnKU4qMVIupLEyW22WaZAhOEilshYca0IMd3bcqaZKiYuai4/dSIRjysjDDI4tF3GVaSrNhHKVCCRTmg6IrdOC5AhoiUooVFClUXNUvRxRxhAg6V2pqmAuW3FZouUmuSvdyqIKEZyxaZlRuW6ymTEpCecpLTMuoWcZJeYhSlUycZyJGTGKitICCekxpxSEIMpCzAaKuFJSAolKY3bKiaFLoJFyufLIdRpi45ADzqhS0qaPoEhamtRfmmqnVSXIuOkMwBnTCBNbidMVokm5lKjFy+ZJtSJEp2/rt7FKCuyljPFMoLEMjV9CgJATmQ4ggugS7VRcscUYltuVGiMOc5mGJXMTL7umWWJQTeiRR0eCMkwSyuKFcR6AlKkkkmNpuMgma3t2bsSm2XmbtSYlXG4R82TAj2HFzcJY6psEYm4ChdXqFrigMgSJSFW81WFiE1TKSlnIHIpebQdTKpQRK8mUkKOS31JXcRxICpU0kxUY0Tok5S6Kgt8oYI6QdK44qnEVm+kSUrS+lDKyVLQp4yFiNVE0S6msK5s1TJidzPcLiJLVo+bGEqljkBj5Ks+YarDotDtljFStFKcfWpSeiJRCriLnQ21uqEFGAuFZIMa86ZOUzqUkBLuFRmOHoVc5qafe1KotITiBGsofMTK8+WyqrWXkaVdaNHU8UshhGQNA8zKm7XIlFtzCzIUGJfMacWMMooog4cqxjOVYEMpXoqqnIlAjjkiCs08yWQhpCioY1EbUcXNmV1dFEnmBy3QVLyarlBcaglRQVDrpGrIpxKCrJxYl4VTHjn7gOV9ElU565ZClNDlHKY0nlyOgMSs6lIco1wIYCg0asLUHFisUC2pIBjRRgPBLpGFdMZXJKUktCSprRg1UBK0LakxqKypTRXGKlVEBooHbnUDN4JSVxpAKSXIkqa7bFRQsOhqJFIGcb94CUSySlpRLKUQVciUwqXdYuNSzLdTRxJROi4ao46xRkvkGBhCo0pU0xR46IKpM1RUfNWkKkUkhClu4ijnhijTCi4UXCmEPOhQEGGKOJKpTiVK0jzIpm+DSoJYU0Kj5SVpoFFLRg5CksRpypopLTUOSqhRQaMktSVKcwkDgT0h4VcSKDIyMKMaJVIaynGORAjUcmrQhAoU6hQrjouVLMapGhUkTyUpywnK6TPJCfZ5fMiTbojcRRQRlTC+tKcAmJea4CgKiyTjgEY40S1xBDAqMbZAVNkVpJTHnTkhbnQ4rcZzwDLkAMIWWEtEJQFBx5BozeNHGkgdDVGighLIWCUpzEVVKjGPJU0xHIR1clqjIQwpCk1McSarRk4wA1oC2tAia1l5vSohSlnEClGFJHbEJV5GEvRJWpwpjkMlhbomXNOkLFVJTLiqBSkhV0hwLOKfbTLYuZMNKMIUl/RBrUuYyqW5oZFP3akccCIipQAjj5aTHUxg1niUXyVEC2L93kAKFICUFQEanyyXyyFctVQhdVqUWUhCaCnLBYKg+kpBHZWTRFi1BmrA19oRBFVHJyUWnBNcGpJqYs0qRiQmrMbMbQkhiGMsRRkrjjLVAGCEOQKLkhUoItZYzDaRKJtkpZjjUxBQIhUpSAIymGOZzw8s0uKKjkakSoaLZUqBaSJCoFJaULaokqeRoAQcQXRgUdAw6VYjTXCjoR2qSywQw60YKn1PJQYkVQKFCoOtXkXSrrR5EtKywsskVq6lgME46g6l61qXRT6g+aQ1LUpnJ1ZdC+D1Zq01dadvZaVKDPWwMWpZUyC8S0FqDw1MbCRQpSykYeWIdGasOrqovV6sOiy+Wt07Vde1XV1AfF1davDJgBhIpo8QwlhIeKXiHixRkBkOj1ejweJfBgAvBlAZDKTUBl0q8Kdigl4q+7oWQl07UdHil9Do6PpeLxDxDwDCexLrr2p2o9OxLq9Q9SwGXV1IYWXV1LFaZvNlbyZJLo8A9O2L0eVHxZSGQ8Xg8D2qXR9PYDtQPEllHbAvlqL5KnylPlqfKL5RfKU8JHgt4reC3gt8pT5RfJL5RfLU+WXyy+Wp8tTwLwLweDo9XRTxLxLoXQs5Osj+kdFvrdFPV4PlPkvlPll8t4PF4l0LxUXy3yi+UXynyny1PlrfLU8FPFbxW8C8S//9oACAEDEQE/Af8Aezaaa7q/01f/AAos/wDC5v/aAAgBAhEBPwH/AIUcf97Er9vH/aB//9oACAEBAAY/Anw/5EDT7+n8zXv5f759Xw/mNPvce+g/nOP3NP8AUGnbj9zX7mv36H7uj6vu6fzev83o9e1Xx7V+7T7nB6B8P5ivelPvVKh+L6XqHVLo9e3F9Ro9e9FvUcXp+vtkXoe2hepfVwfT20eroC6oLCSaF0fF6ULOr1LpV0LwS9XwLACC/pFa+gfCrpw+16dqnRjqq61fB9IeoenerpV/SebojuHQl5OgYWrgfN+tXUvVg8fg6q0dFP4vrdQH06ukmr6HTV8HR/ScC+l6l8aPXXtRT1OrJBAYWHzFF+pdQzSur1Or6u1C+p6P0r2yDqeLqmtXxIeReJdK1PwdV8Pi6B9XB5JeVeL9R21eP9T17UOj6fN5cC61dMno9SD8mCa083io0D11fS6dusOpejoH8C+JS6OtHV8S8AX60asHQusvbHKnxepYKDk8lHg8Eh5HV/xr9R4MG1ORPq+UmtWBJQPEez6vFD6dXXtV/AvR6eTHuxAUXS4OvwZKho8Y3Wfi6A6fF/RviH6h4ng8UeXkypOpLoykulHpxPk9H1B9Tr2yo8ieLxx1YkU6p4PV1p1Ono6h0VwZwdXVpKeIeReLo6DyYK6Jr6NQFcQ6IqKeToyHoysUDCkreh1YlOtXklLpGeL1FS8TpT0eY4KYChQ/B01NHUPoFS8lPDi8VaB4x8A6NSfQf7fB4peJ4hgcKunp2FXkh6nX4PCPRiuoeug9X9Ecnol5LNHVDqeLq6qNPm6pFavQavqL4PpTRggOiRX1eQ0dKuofB4+XxfQantmAC6/qeKtXpo6VeCfN5Di+p0DNwFZMOr0fFlOToxGVaug1fo6ur4MUYHA+fxfx83y08WVPTR0Q6pdS+LodD8X0+bzUdP2Xgg6vhV6OgLotpU+Hn29O1EjR6PpPF6vWmj6S+t0fk9HrrR8yrqkPH8HQ0eReIejzZQypL4aJde1WTj2Oo09eDCVfaAyU8HQvTsFPiavV17a9yBxDGbVKg0pq80ey+rR6dVWFDzeauDzj0q6lgeZfDX17eheqnkvtiel8tZNPiwmMvE07a8WauvB1TV1Or4Op7VerqHo1ILFNHVT1o8kVoHXtTzfEVfLUdSyyKUdSWKOvk6Pl1ORZk8mFFIILqXVWrydeL1dUuh7APV0DpV1L5I0eroWC8UPV0GjGLoPJ9JdfN60q6q9Hivh6vTyfU+Xw9C+WuqiOD00r5ejyro6x9+X6vAfrdBqkejFNcnjXg6ng+nVhXkeFGCHza0q6r4M8dPyvSiXiToWaP0fX5OrqXVHEPr1dAHrwYR5M46fF5p0HEsK4Jp5OmigdPk9Ho6F8804046/gyHVDxHF4sFq0qyk6F9PF5SH5Avp8nmXU/NlTyq8fN1Yj8vR1rQJ1eIUzOSKH1fH5dsV8XRJxZx4eWvk/eECp4HV5jg80+ZZD4Oo9X8A+YT0v6HhxdcdD5P5Onm9HSr5Xl5ME+fB8smqnmhWofCoPEvEinyfQavjR8O3BhlIo64PTg6kvU8HzSrUPRmF8t40p8nr2qeL+L4PKjy4OnB1YQgVJfU6fsuvm6eTqX0aumVWFL01YUkU4aFlZZCi+HB04jhr8Wlcfm6VeUh0f0Aqf4XqHkniwsaPFTzRxeS6AvV68XidB6vQ1S60yJePB1SH6ejzTwf8AGBSnm+h+heCvIvDzo9HkXq8g+GjUVaEcA6+jo8T5ugdKPNXm6F5aPMDR9By+Lp3oXR8NQ+kDT1YXTpeQ7dJ0aowHxauaKnyLMySPw0o8IU8XVIp8nkl1aRl1U+1iIr1DUtfmXo1Egsx/s6Pmx9XqGEye0zEFFJ9Q6r1JeADol68XUsZMqJ4PN1dUj7HkdaeTqQMWMe1HyFgUej5YeKhqwU+j5h8uIZSeBYHq6xMJL083Q6PNL4fb2y9XR1fU+VXKnq+kavzZUpX2OroGAp51f0Y+1/SDg+ThR0D5b51H0s4auqdGQl6HjxeR83WjqvVX8DwkTQF8Kvpjq1KkGNNKerTXQ10+LqhqIoV+TpL7TyQx6vXQsLpV8tfB8v0Lx9XV4/iw6B4iryVwefEVYxNS6cXUMIJYT8WJQeDoNHUv4vq4ng8U+bMauPxZR2x8nVXB524o8qOqeDpTi1LJyfU6PR0LoHRXB8utdX0aPFXFko8uL6vXi+YOLpIyQKVfW+hlUbqxEji+WUvmK0YFXidR6M0TQOOManjp6vmxipOr9FvPi61Yz41YWzIAx5FpB8nmzV5p8nxeRFH0Mguj93X7NXi8yHiHR0LA4PV/Dt1cA8kvV1U6DR0dWaunB9L+D+hVj9jEauJabmM+0NWoAdPq+p04uqnR0A6qvSv2sKPmH1+bEiVcX6j1eLGHYlY4ukPFqkHterofxYWOAejq6B8yR6PVgKDKj82cSKNR4PR6ejAYq8k8e2o0ZYHq8XidHzU6uivJ1U60eofy4vVqTWjxX2xfU68Q83qGMfaJerqz01eaT8XmnX5OiGlctQR6NNsgUSlqJf0b6vJ6eXY5Dj6uqeDALSqIaOh4PFirwCdfVgIGvFkK0pozL9jHM0BfL9qrzGiK8fVlL1ecoydI/LsCDV8pQfGgerp21fS/V+r6Xo6MEcHmOLyl4uiOLooVY9HkzpX4PpowRqDwda0Yy7er6nUOj017dTxyo8vZSdHSoxXp9r04PV1HB5I1SxRND5tS0eejyVxV5UefBroRpq600U8pDw1dVMIHEOkS9WKvUP1L10r6Pq4NRi0SzGH7VGBKrT0PmwFpx1YTGavmK0dOLxdDxdCxUULPnR6h0DydOLo6h6aOnA+rql9Lo6JdVcfiwbk+28R9jQeL6ODzpX4PHgPJ1V2A9GB5h0U+rtzO2nFi5rp/AxGFUZEhI4UpxeSvJ6aMGuTCEigZFGAfJlc2jpCBQPmnSoYWeqorQsRhVE8GUg1eulPJmQp+T9Xj6s46B/BhLKE8C8jXV5JPDVhK9cSyOBHmxzBoyI6kfF6B1YUp8yIcXnMdWR5F4ooC6Pi8lM11YXj9H+ZXGn2NN3KnEqP49ikeYalPIB9X2PJXAMBSQSng6uqnlwoO32OquBfB5Dg8u2NHQ+ro9S6gOizQ04MTxg1D9H/V2qos14v1eStKNUa01Pkfg8/X1dGETGnoWYT+Z1YKuLSnUNITw4v6MV9S61dEutNGP2g81FnF0pr5vEfi+YjzfV+p6MYdgT5sguqXkHyS+Yt5x6saavLiSxq/k8mAogOgeKtA8U6PPL8XzMgyoOpfHiwmr63xeB0eTEKvJ1fp217FMiK1LCUJo6h6efYg8HVPpwaeqmXk6FXEUYUlVf4Wda61dFDg0xRCnr8WAhJyq+cB8/mwtJ0dRxfNXoKOvk9NHWnF4g/N6mrozzHSmjp5MJQa+rMw1Zll1dHoWY/R1RSo+LKeBevm+l45aMBQfB8sHg6DzeBeco09GeWNKsCTgyulUvFCafNpWji9fNnMa/B9Wjwpo6eQf0BxVV0nVkfV1DVX8zq69iODoe2XalHQh5JeXD5MRnSrBTq9QymIUq8TXFgpLy9lR8w86D4kOmtCxUcOPxdE8XR9LJk0YwNHocnoH1GnajCaUfVxLGtUuiTR04soXxdU1P6n0efGrqVUpw0dCfN6qFHUv5uvEug9HSur4ashXE+jwNCXzAdXpoPNjXp0qypAZRFpT1ejxOimAnVlY0dVSBipq8U8Hn5vBIo6OldO1BwdXUv59syz2APk6o48H9N0vgNHqGAOL6g6gU1dFdJeCjiKPBJr2pk/Wjov9bxBdIyXlqXip5J8mS+p0rTsV10fLT7Xr5MK1QGRWoD1DqmlXQpqrzo6HydOBdHTzZBL5Keo+bEuQI9K6h0SkVf0JqGVFqFakMqJwr6OoLqD/ouhenGrxPk8gX1vV0JfRoX8njwIZpql6Dtr5vGM6vUvE8HQPhSr0fW8iK01daVeIDDNNHUPJWiXVXm/i+pWjx0o8a6unm+Ifq6vhqziPtfT5dsTo8a1+IYp+c0182eZoPRipLGPlxq8UafNmI6fF4PJS61YDKgunwY4MmjJLwS/ozq/QvBZI+TKR8qui9Q66/B0DKlcPR5JdCwA/RiiuHanD5uqdHWQGrOnbr1D04ejySHRRYA1dXV0ydQ8qasofLV5PT8XR9fB4IGg7db11ZTTt6P4+r0FXSjy8nro/ozq6pNGMuD0YRbpNR6av+MVUotOcXF4orX1eRTliyskAfrdAQR+t48AxTjV1I6g8mFJD6tPk6HWryfxdcqL9H0vJP6n7JdQ6VYS6KD4PydHkoceD1ej1Oro6qdQ+L0YCnkjtRILr2wpq+pNH7NS6ID638vV4hhCQ6rGoZ+Lr/C6Sh5enq6g8XV61ejySKuiQ+oOnk8n1nEMrzK3ywKgf7fFiTpQtXAvFawT+p/S0CvUOqk1+b+k9o+mgYUo0dJ9WooGjonWr69Pg806FlatX0eT5kf2vHKhfxdCdQzXX0fB0GnfV0/uPF6vg9B+LyOpdUsVLFBwfSKk8SXU6n0o6p07Vp30fTo68Xwo9XR+r6XQvJ6P1+11PB+ofDTtUOjqeLqHq9Kl6cfi8q6OgH2upNXSTR6HQPFD9XQaPr1f0aQPmzQUPc4h0oznXV6B0f0n6nj2qB97g9O2vbV6jvUd8e2n3NPva9qdtPuV+51PR17ah6fco9KvX7uvevbR6afzlT97R8Xp92n39O3H+Yo+HfT7vl30L1P85p3r/Mcf5zT+Zr24vi9S9Pu6vT7+v85r34fd8nwfB8P5zg9B97h97X/VFH//xAAzEAEAAwACAgICAgMBAQAAAgsBEQAhMUFRYXGBkaGxwfDREOHxIDBAUGBwgJCgsMDQ4P/aAAgBAQABPyEnx/xZ6s+Fn1fhfhSXgsvX/RB/zGg8X0WHi/G/G/hVdWXcWX/n1fgqjkv1s2H/AJQeaoeb8lhZPd33/wAeV+Vg82HmzWWBl0/6RHN2qKL/AJ/P/wAJdtheax/xIuXCuWfnZJqDlsviwONDxvlLDj/xEfdZ5S9WV5T/AJo5GyNnIuEkrlbxyLtrxRfWyFlWBWGbhXoauw5JWeCndWT/ALT4r0BUnYOkvpDUnKwZFPag815H/sDTz2PKn/ERcXRlGyz/AOPI2LyqdIWPBrXyoOCoUqIjLisuaXV15qqkOaVGa0Vl2woMP+Z07ahMJu9l6HLIMmu1SWLs2c1xc9N10oKNWcbMU4lIVmqO6t/5581RkWV2kzDeHNJbjqk6snKozWooPCu9/wCPBs/iwc5uMrsN4uzdVPFZ4Vt0FOyKSs3G0I1LrBNfBFlrizPDt99s802TtFlIYvwvPu/FHQsziuiyErSOShFd1VigavyFHfDfIPumDG8oQssxFUGnEUQxYMEXxLwn+75K6VakRy0aLvNkyk+LA4pzJV5KnaoEyWfKj3iyalYJCsXSkaleLZOc/Fh4ywq9dJ5UnJlk2KqxdbE/dXAn5mxJX06qSgw9eaGLBHc1eQU55XzB4viV9WSaObxfsDYjJ4800QjFTnt91PBAvVChN0ocj6XgRIfF8BOmyZLeMzV5Py3L+Dmjcp20z000ObISFOOuvDWwPtQjI90SbhVbHDdi6Mj+figOBCiISebJoMe7K/2VIyBXL803kSuDvbxU8EndKrY/Sqb4bn/iv0kf87scs0sTujYQ+TxQnR+6hh5V4o3xZdv6XC34qd6PNOEykjGHmz9qVrj90AgZanCF9UHEzVCF8F2QQdv/AJYcqWOT414Aj5LhUkxLthfCxhEumP5vaux1P4KJFI55vQHbLG6PHFhBIeaYr+7K8OG/f+qohO2RJRtSzBO7xmnXMWZORYZV8y0NRjOnUcVJKl1YUcVD/wCdSn1qeCU9xRMpTnipO15281083DgmX55OKyO7zVKEx2c3VM6j/dRgjw0fu+6lJyfNCz8ldlyeSkl+u5oI0Hss6x2sxv47pxRnU3NbJARv5sTJnLZAh8C4q0kcDpWnR8/4UgQv6V5jPPxXmAcWJPzZpPxWHvLyE0MZPgW8Nj9qRbXxlZyH9WASk8efqzgPLnuyiY3p/q6WW/FinTsoADZ5eLk2CpR4oLke0Q+CmHN+KBgIP3YJtJ8Q2EyVeL/9Gs/J7no+qSkp6ywGCwSwh82E/wACMrkymMvx0x3+Ju1GSTlUVyeHqwMY+cmLyzDlU9zHXK0H38/VEwfq5HY79VT0fhXhkakQT/NxW5HTW5fO1GnD9f8AlWOsnOCvhKBn7rURCZTMscJFhDPsr/mPOe7BxL4opDf9VHLK2QkNCSP180asJxH7vUO28XE0OWKRy/siKp5dE6/NgybxP+q8G6yMTfY67RY8dn4/VfCYPfFi8jmzgc6SFiIuE/AuWI8RFXkV5H8y1yCR/nFiFeThFSwxr5i8zl1ely1ePX4vBp/FzI9KAjfJePiqbBxdufl7sOOb+KoJPpx92XExwigZH7satdUWaDiWbOHzF6LjaqEdlVhPb93lj56puYHGd3h8gne++q0cA9MqKX2GbOKRHg+72e7rOKaTHP4suJylJZDz2n4pkVfPi40PCusA+bywviNL9tqbyfEw9n3eq8GwzHnunZKceP3LFGnII+IvL58XZ0HzNmbAP4+qzQFfu8Br9WGMvgJorN+IZ90UrGi8xBR+F/nKEOOf/wAvwEB4p5dX+bYk2TnZ/Fh6PF/vRNfKBSRP/NhgkUn+LHiohOT1ZJuDxV4vp3T6JXnqhGxTpSXqhx4yzj/GvBPzT8XwyEZvVnRzOI/1QZDc58UB0Dpn80VKZ34rDj5leLa6mpr6KI417s9MPLdUY/I/dYGoES7w+7A/mBNV2Er4WDo15nCyx083AEh/NSUDx810uJsaI9+KCB/nN9pSM/NkQBBGd0ZQkpTVoywjgrsJImKFjQ7xtR0aH4V6P+UJMEK1Kj/FdoeU+FIQHHHevdCIMaPioDmdstl7T3TmaYlfJ7rJm1+q2NNlZwaxxU4PZ2m6CztG5RCwnofNGIA5nisbrrQBy3mw45zYhSvEc2IIQ5h6s5CWUXfZY+qxJEsuBE5cIQ6nbFPDyNSI098ix4EPjCac/I0p9nOLgBZIop593yIfzVBBSlDzXqp8/o/d5hRG/wDl2wEvpQnEnnC90fFlQBcIj/FDwgPF0gfdljhrYnh/JWcgug8tJNrHuwhFGbNY+fHd43AdpOnjwPqmMetm8Fy5zLzvFQk/xuhkZ8Xyp+Ir1x4sOnNBPlYELfm1eHRRnIn7sBQsTucWCMdBpwElzv8Au7G8x1YaI6RzWzyXf90awHyypSaViQixALc9N5XAdX9UUDTjzFCCLzZTDw2MIVa4GDyOtn/RPS6EUnfxfMLR2ml+E4rEkjgnGj8F67syPbbwPHfNVN5PLeJrIqHSGWI8yxc4w9Rs3GJJH4qXo3xWLPo6s7wj/P4vnIL9kbsmPRSYCwY4rgsohJnuhLsPNag+J7yhYH8FAGKT/Vn7osATQghE54vNXh4sg1mPusRds2Qj5soky5pDhimqnR3Qaqe6GmT6+aoHHBF1LAOW4GVdAc7v9oocDSxK/VSEufzTTIpxNgxw36vIfgs2IK5j3SBp5owBD3B/jXNwdx6swOhvi+Q8n6vK46qgM7DVjMjnujs+3zYgiLaC7U+FAOp46sdsOg6fBRwq/bjH6yg0o81YAmuT9Vo0p/kzUST6eq1S1VyOVxYyyo0jx6sBj5z8rMeWh47qJeLGTSrPI/8AFK2UJSvl/wBUF+Gji6sh42bBlRwqFmD1H/tmwwubUQSXxdIE+77ryLyiGfDYqc6O/wAWc2hmPD3cdwiKis3SjZnTtdUPwuRw9uZiwskPD454qXnjC4/L3YmeUeVBSEx3Z2/nYaXNpgMhYNHnr81c8mbSJNLhkwk+CqC5GoobDDY1GXm7JnD/ALosQfTj9WWASTRHtMD1ZH8lXq1qTOaI7I4nVCw7XfV3/v7fi406zt92WHYOJ/PXVYhOZw/43VsBGcew/wDeKzmZDgg+fdiuDqjO/I/9soLGh4+KaFyP9j3ZDCTdPqs/DJfNL/BeGs8M7t4ryNvRdhnmgsTOz/dJjUq8mDVK2eHF380904v5Zf56pfP23cHyPNSE2BAsxgcz6seyT6D4oB4DZn/al3UzlqBRH83ew42sNRFkPB5pODjuzY2efVnCJ782Lg4+bCZBxX7D72iAo9q0hxQefi6ZrxlgsqyT80NXPuhBCPPlQPZXSHqmkVUxnhw0ZEu/bRUaPHNJoPpjRQIhBJ33LXkZ4/N5ATa+5PL4KojL4eLzwJzz1tm89EoJwU4vHPirNMnL+vqqWQQYea7kSGEx3TQ9XQLqDgKeCjpnWHDEVC2dJXDD/dg/4qWirAeWx6d7Fx1XOiT/AOc1ApC1neK5vOx69Xqxyf1QMGIhu2UdXkmnFLYVqI5vfC91vHmKRToJ5iw0QkzzVXhUGVlRjzYPTyZs+9SDZP8AdFXcbD/VnCZO/wCh/mgYpBfm1PiwA2jxcw47oOfV7sFuL5okJhxlsT3uEs9XknPBLHDamIpNyHhpwOEcetoKCLMdH9UCkYJ18UhZJmf7qsk5ws5RtkoM91k91SiGzIcTlIp5M9z/AKqCIBu2fiuJKnKbq9ZFiqgtdOJ4C4iMRcpUsUEjeV4+SqRWGR+xFnyfTjevm42MAlJSb4sx+lgzwx7d3+YtZpeBjkOKNFHIAdd7SK8seJs3UgAbg+LFQeUR+P1zZSTEGOP90ss39dfd4BSbPHHN1N82HuL0lHPx5sUCbibxjy+qjo/dkAsvdVMqEYDy7qorKJzYQJyCbKiBb2PObUjYI+2kROExDin9ZLxNmJnD65qXxKK6N2qfBJPzRknPFgDgM9/inmh0sY4VE9eqNIocmObENsqgn2ouufVcSx4f/afLFIMpwnKclgLl/d4MOkCLyKH4swQayNgwH8q9jk28UNamQ+6pwcbeQr4RXJ+w3LEo+Kp3DueLzqY5DKfPz27tysw2ClCInS/p75zusEiLzPUWXY8rAzkWBDPCf0yu+OX/ADxVMgtHwXU+bNEKHL4kdfNUnkUAwSyPO2DPnE4iwyQfCkAwsvqfVZJBvve1isebagpA6sKfGN/FAUHqk52yERKaOzjx3NQf4RScmI/zqxoM9PfmsGD467pc5JEcZZiOsCrORvqqmVTykklPdmYAep/9u5nPJ+KgFnLOB+llBJsJ/KqGGH2+K43e3h8F46lwL+Gt8Q/djcsPV6ahTyH2LnVgIdpMsvp990YBXTDk+rzNPP4IqXIxniL2JPP8FCJcjQ2S4tnmqnMJs+JmX1XwpHb5q5JxyUkrjOvPiikdpxn2vm0uWF5CM793Lg9lmmchSU5PcTHXFeZq4l5Ic9YXlCImNLJbkyO7uJmXu2yy/ikQwcPo2yJKCeRtioQZoRyL/n3etm3no9VznKTv672oi8WCCIssFGupo01zHjN7oCjvF6HLf91uLlJPdjk8de6e0f5l0Nk63v0sO3QjLwHLy0vAqnNjGPXVQ+QY8/NAxvJ7rLAz12UOTPXzTLmnNhnk1KOC9PF7C7XuyivJrJck2P7WWUxssR3Sl5nIlZhjwUNL5WKTf5r4PZJadebmiDvu5XAY+7JY+cebCQJZsu6gOfEHNYiv0HZ9VI0HMOPxdIQ/LWbo5oePwj3eIVKQoYeO/uyji0fCsFn6aEY7Sclh+eyV1Qic73usf6sScZzeYNk2xVAeOT5uV+jFC5GcbiVkk3qlOEogjP8A7TIxvN8jobI4EuwF8deGPFMHFD+K87ckcWAoBPzSjiOR181eiEMQ5/u7ZKJfFgBe2mOmL9Xa4B8+6jgPwmxCODZqg8AebAj5oOx5ZdHD6KQGb1W/ipriSeE+q0VnrfNArlxV/keaMY6492ZhKs7fGBx78XhHuh+OLxnM5WB7x8UXcOSjpi2HpoPEizULfFUIirmFkaQPdLKiQGgeTzwbACDHdXRgz2vOINTdvzhVw2vfVUK4cL8ebGir4b+KsU9GWLKRHz800wnB9Us2JE/Fk0nt583jlwPqrOsdd2ZYc/8AaM4HPyspAH6VrXSm6gMw2TSl75u0C4J1TJxAcvyp5+R/mhwq4gURD1coQN3JoqR6ymBJmm8+K7zQz1DS6KCE6cprem0AUH8w3K5L2Ht6bga8S3GWIxvPujIT51KvDMoGOOn5qJpBE+98VuK7QfahORzFZEFMOex5rjDvutA8nWDtykAQ4qRSD9rALAn1+qBAZfv7bh6+afPRs2ZODz9WCcpyg+s5Zq6RHmJpzkHcblZpeNPHy2aGJhezv7r46MQ57znnuyBvOT3PP4s7kRSV54xGnuvO5zJ3RzEibZK3q9erOiZlEClM9JiB+aJk5Rz8RVyfU+agQBYeuv8A2nInBzi87TM8NgGlyR/FJWp5/FPCME1owwfxZ2eEVrfVeHw7qAc4/wALOO1jKEIDKIdp+fT/AFYVvKP1dKwQeKOnlu0XLmi2RGxPDVNX/wC1Q4R3/NCN800ON6K1I9YNBhoHBE89WFPH+b5BLx2VBxPypQ6v7rRPQvhMIVrteX6uTT/Vlxo1HlybBBPgeKgAy765rYyxIr0cBv0sYOCYvm8l+vn3Xm+uPmiRY6XMYmtLyVb8w4SwAdxFT4GiY6xn3YX1nPzVqnhGe153mCY4plgPZl5H181MkcKmE/H9Wb3DsueEyJuXA9yPb3YZDeYPFED62XSQx/8AK8PgI8x3WcOTOA+G9HoL58eKo/WnWJ6vqLCVeiKcdziixgH/ANWZsPKumo8beI9Kg0g/qpK8VPqPQ/mqYgAC59fN6pD3p/V+ACcQeLxQc3xe9OzqznA9XB7fVjZEjblDWPijpCIYyLGGSocAFlz8Xnq6CmM+LIGTz/qrl+hYd7IDn45FFY4T4eYssnW+KEiMP3N4tDLuyvzWep+sqOgPAsnO6ZseMNE/dCSm4RHVlEunHqvEOBlW8ORxM3AwRwmkwLgXP48f+3CmO/8A5TvZ9bWCuHWUtARCNghnDt0Fg6izbjcqMc2I3c6iHn1YfpzZvPTDrzQEPFBPBLNgKY3x+6thMPmKhl8jP7roByrxTB49Bd8LxCOOKv2KVgGYyEcfWWB2RQPc9UkOZn91NKp8WEIan+7ADhTg4G9l6se/ugE3ynuLDsuEUiHTxx/8vIXtm97r/m3BxNPb3TQPFYr5Pme7GicJwtKCPLloo4cq/wBWTEYeKgQ1z4/mgsS5xP7pI8HF/KUNR03kfBWS+4+aL8bA6s+aQhOAjxFdLD+D6LxBy1s2cif3d1DlSk0epI7oJgd8/wA3NXj/ALsCA2T/AMebz2fBzJ8/7vzk5xNN7hDzYCMe1aMvH90Y4OrD0j9046OTJmkY4P1YgRCSfzY5f1n6qiI+11zfNBNp52DIpHQztvFCGeYuRoZoZf2VY29d2R/6lmx50ZPuzglxJiYqVXOXcowHsYY50P1c4FggM3xRuk7M74rzCKIdQp9XF8BJRSPdmyHNcHw52zxk8nJP/tKQo6ChuyBn7sTr6Jn6siGI/BVPNw80Eel4H9/6uF+3ubwvFK0GH3UAk96F5kO9o9+Pt8VwTLKA+Cjj7pLKOs6qYke1y5rHTZisCRkhCfu7FngkYfixh4JsSGHa90iM+ULZ6J39VW8WM9NdBkdVbNeEWNjf5vySf46+aUAKWM2Jm+trVQux1YBSHsnxzY4688A+rhjd5kw/K4XT91Y0Rgzk2UCUl/HFB/YGIeaW3NzFmOGsx0Aj5s0yPnv1cBsFMZVyOq1J4NOC/Nw593E+rrOvzQJ7OZsN516FlOCJeFlljmUbBaYmff3UyXOglfiqAPvO71tdtBqDYPkM+OfzZqRwm7vLTvBK0uxSmn1NGECsfypDbDOeqoFKDUuUdnVRCY4ph817/NI/IX33tEGabNYkJZ5adz93ge+3ilQBP6sMr3R7qtFIgnaqIHvae7XmhU9GbhkWIRWVJ5E5X8Io0mlI8nmseROp8UarG8ebHjyccfdbt7TUJko8+bszZP4sZxnvNYLPyrzSGF1ZxwIGPG1VnIDlymiBex/GXiTPk78RYfVvRdAHbvezrY/TLpzRyNxLzzVsoPIcNSPxlERJJ4vXXL7pQPbO7zJDiksSSZsb0avLCv8AFn7T+bMMTFY/L4q4wrJzWo8T90J0csUTgXW7erMYgZJ/Nh+PEBVAAlk9VWf8nTkns5dEanF/8gH7sEWCfqgUY5cL6snAingA+ausnjxeZClz1QJB+WfzRlIHjxd/CNy/ZR4j4r4KPRNJIYKBKyu/d2O1SLIuM8VcPee7BxDzYAMicazzYryl3XYplETHics5injJB6oeQZkOF+7EPgCH1XGaF3lx3llqqU5dMQ6fdhIB1PTUykB+XzQksPR9gWZfeTz/AJFVBIBnH+fNKHDmNojDpgd+7CECGT3/ALoi+J/8pniOK0DxUHCcFryaTtzzV58L/GxkuTK4wmaMYDgXPqg61PFESenG2QJRItZLuH+TUc4MTbA8UgBBwUmPzf4If1TjMcVX6l/GGsTYZI9zU38I4rXYM9UG6WAcScUOPJTAqX/MsRR+W8Qy7dab6zyOXt+LBirkPpSqRCdi+FO7h9UwIe2hzQ2fZsLEHr/yoSUg3hXmzIo/SxYIn/G1yca6/deQaH8fNYKeFbicOWf/ALXQ8QY+Dl7uMtqwNmObkKwMCfqpW40BH891KXGU8ve2NCJ897Wplw+bP2Cb/wCVYZHCmXaLnbapIJNis+Wa9/rmyDMfgS5zZcmz62hrIO+q8QOMjzzHN5KQgj8S89UaBIbBs0ryf46r0nrKnzrV3eHv3/Fk3mFowG86yfqnNpN/1QtQPKO/TUR5mjQfCpWWE1uQsT1/u/jib3Ezl3y+jGlLx8S4sxsfNC4+TEc3TAivlS8X9Eq40DYaxOTmK4MS3iz4Qy8WaQkJKCDkr0snH7pM47L5sjm3+TcQEcVeSEY/+UyA+hOtkykcmM9XGhKfqhhl/wA93f7dJpZKHMd/mp8BpwzPxzZMHh+PdjHZ4eryArHfFIBIuY5u5w+6MB/9ipcPIZxTWHy4SO9siIJy4/VEpXyGfuqAjoaJhFyb+3Fh/wBfuzub5NqUZyRfUe2jAGeJf9UoT9nSXLJ8HhKtynxHFw4R/VM4DNT8+iyJEIjKenev8eK3wJ6f82qwJwmhLF8eq0OLxM/iyPLojEfN3NfzZFES1pERqvE8vz/N4mp6/wA25fiTXzH46+i8Wj3ze2kcd/6rJYZ4amFH5itESd5/NcJLsde4qQhHU1HWzx69VoyfksuE0TtxJj3zZ8dH6spAI4pyt3gP7qTKRHG+5+7vlBoefukMByPqlYfIpIZROeX6p7n35Lj4T2En3ThXg2K7zdI/Crg8OOf6viA33YTK9sf432R982DHOVAgHHDEWGkncf6sR8smcfkppRsyP6fikA4Emnpnmz8B8/2819ILgpYQKO+n8WW4QMdDyd2GrzJBNaQaPtmp+Ku69EfT5riTh/gryi2R/k1mvbqfqwDoJj/ObC+TEce6GRIdTv1TwLjmz9PkxpucnpRk/jWb9T81vzSOY+OLKkB+qRE18/2suT7sADXOnPGV5Ssdpj9UD4DzZDIx9FhF3OFgWjk/OEVcqeRH9lNE+tyq6AU9UZhN54OaErlcyoZftNniQrtgrlf0uyH7pZcT+a8FBFT30vJGfNluSfd5L2qImh1Xl/FWcQKix34KuZWSRE3ss/53YmceaFjPvL8qZZtlHsU+AVxxP62zpE8y2yWB4FwfxcyfGpm3A82JmB9THuyC6OrycPl/3xRsJj5n93K8wOp8qDapjTjzX/fJYxgkUQeHmX8WNH6H14viPw7eoP8AP4oHAevGrdFkm2RkzmrWA/5Dos4yUuUxl45jZ6o6H4uTTgskD/gCAi9BtB0zWVMAt6kUUEpjpfr/AIrL/qq5f1c+FNV4jeNNHL91LxQ6Xmk0yhMvgUBrK9jV2xs2nCKprFS5bJ4rFhNLECvfmaYmiTCaeDNljm7135L7D6vKKHVxQ8riT+aoh4oZM5fL/NWcDa9HVKb5L/hTSpWZ5D8ZTz0IZZCCWmHR/F9Zr1Jvrfay6bFkCsNBcJcOaIy8Kmy2fGKLuolDTDiKLN04igwUOqCxsuZQP+Ofi9IsJlolJKypqvxcuV8qkLJ3/nPNeWqT6KJxj4q/+qLkVvJRLLFjRzLRxEVieLB0XOZGilB6MsgkUKcUsbEblj1eGN8tiFCbRBl2rKLxqVvia8lCkFk7sHld8KHuaS4uLrUTMWBxZfA3svo3CaWkx2wChcUumwlOz+68R/NW8WRkWU6WGpzNxKC28o2Cyyi+W65KHkUWb5VyLVOLnkprmoE7YQ4cpXy/T/hDqwbYFsXFMBewLEdWbq+9+K9C/wCfVfeuWFn5K9VB8EULOr6v4r4aeH/ivlWXvflsPn/l9f8Ax6LF1Xwf8PvY+LmuMUfDfTfRcYjKD0fiy9PxfR+rK/8AlfCfih408FiMCz9/u76srPw3zUjzY+6t82LzQeCvIs/+HmsrK9AFB0C+ksfFBL5psnI3HlHxf//aAAwDAQACEQMRAAAQn3DLHLPjr73P3jzH3THjnXvbbvjfXzXvPD3LPrjT7zBRbVR9JXvDLF51p1Ddtv7XEF25rbFJ9Cx8y7UG25V2cINpYqUW9Ux4S7PVhh5Zl6dCuzSoe8jEfH9SxEBiCHuJS+0EQb/KsmufkklK8t8uvkVYkP8AcPNMAGI18AQYOp8+QA1QSGOZi9y4FIKWVtceREwiyBPLFIVRf0K9N2odS8ZhARUcGTTJERWHHAEQuKYU7dywxq3dMg+BOIwddGMCAOG/ARFSJHaFrrmNL0b1vXcMDF8qpKDJTQNESQSN5STdZPxVR6vRqbSVFW45FbTKbUhlZdZGYVCTjSgGItUYVcBEgESTHGBpEc8IKW85bJMs87CJSlIdESfle/8AnVVRLfWjX4ccUlKfvVVBWXIx8cVuUWfsV2r1lmq5ONzax1h3zwARAHT1x1XRoQFV9V2lliK88Ov8sMdF22ks9lEGV3GHc+tvN/OXO9//ALH7vL3XnfzLLnXTfz//AD3y4w606z90/wD/xAAzEQEBAQADAAECBQUBAQABAQkBABEhMRBBUWEgcfCRgaGx0cHh8TBAUGBwgJCgsMDQ4P/aAAgBAxEBPxD/APSt/wDyNh/+GWR6Mssm3wkj+ALLPVt/+GbZbJYlk222zzZ+Buott8223nmGW33PS2PGGZvufhX5thss8Y4tl+ltvu22+Nwfh69319TzfMjx48D8B7slseb5tuW2+b+BIbbLfrba2bdfiHzPE8PDxbLLYZt93n8D6PueNtt3Z5np42e5Z6wgsn1LPwpZ535nj4WeHu32868X0siyznxiyz8AeM8xbb4Hiwx+HLLLPwNn4Eizxn8B+DNg/Gufgz8efg318PO7P/nn4Nn7W+PvNtsMttl9ot8GH3bZIf8A9hf/2gAIAQIRAT8Q/wD0rPwZ/wDDPMs/+OSfj2222238B5tvnHr+HLPO58zxhzzPNt+Pc822238OSWWNlln4Nt9bJg2CFkk/h3wkz8eWWfhyDPeWPwpZxZZZ/wDM8X8ZH0kttsssg1n6JM8z/wDBJ9Ik9ftb5WX6Wfiz8ef/ABGGXz5l8LfN/AxDL/8APbPw822Tb+Pbu6s/Fttv/wAF8GJbuz8T+Lbfxbb5tvi2w/g38W2/i7si3/4bNsWfiS68fw5Z5vi//Abj/wCuT42WQyf/AG2238W//p//2gAIAQEAAT8QTwb+L4lnxY5XYuf2/wBVfL+1JfD3SbyPuhZSgJFnqxMpB7msTDH1/wDaHqVPX817CarmX3SbtdcrLDRuB/59WHDruSidD9Udx/j6r4D7qkTA/FxeR+P7onH5P/KLkfNTH9GrTifipkpHzSCVA+alyn4Gjb/j81AkqTgfu+IFhcFAWGZsuE+9qeZflsLy/dR/+qw4v5skmZn3ZBg/L/VhIYmor1RNNslCpuA+biz+/wDTejNl7b8yjcr9hQhg+w/1ffp6oBEZsHe+KRPX6vITniq2JK9kVSmCKEwkO4uTUvmKC2/FzrZ9xQkk/R/q40z8rNjE1+z/AHV2kFwa33ZUB9uKRIPmqks+ergRUDBh+Bs7XPPNjQqvtsEIHzr/AHRfwn/EzdNJ9ZU637mbMgPoz/NYJqomBecI8G07yPuhI58XQKzZuH3Fj/0WVzP1dJWeeKmsX1X1s91Qz+qPA5SGM/dkgyfUtgmVHwfzcjj8Wdkh7LPLB9Nk9I8N5qXzQ9Yev8LjBc5OasBPCR/5Rlqy/wCdVO0zwTUI4qllTZtVtHrP6o2v4h/qygj7momen4/d1Rp91MhHfcVJk8e6ub0RIQ/VSw/2W7Oh6mLEw1I4p9hUsJ8xefJ+Io5vXVEUCeHZ/wA+qoIg+ps8H7URMx903JHn/VzHP4mwNQe6FJD8TWcp/hH9UyKPEFVmAdhrbJ3xZ5J8ZP8AVTzv/PVhTKPU0GzH4/3YLIR812RxSYMPPN75/n+r4h+rhSO6FzfmxA2Tyxd+T5igy+zmrEfIozlJ56sk8mjKKBIP1UlRnosqj9x/qw0nfU02lfVU5B481mjD5r6g9S0dSD7KhxqNMnyH/t2Rj3xTBC+I/uh5O980Y8HwjY2E6qDyfNbjBfikmSn/AD3TUk1yQ+jxYJK/p/M0nhg9NGSv80fC+7z5em8dw+rLin9VTwnfP/yheBfJF5UnXM2JDhzlVSiR3VbidTNO9DYshCh463+LOhjymRYhQZeYoQcPyS/xUqSTxD/9sNy9tsRzON81SS4O6rBIE8vD/FQnp7/+1Tghy1TIiOYmKfiS6sZ4Fn+bpeOwf5FErs/FAhEscUOw1CuDzJ/VeiRDslPzFYECe/8AMpPSL4J+qZ9jgKOAPRu/FAjg+MsNRk74/dLyff8AndzhvbUS5nuCrUl9xD9zTCOeeH3FkXk9f6xrKGqczVkDHOcU418hNKB0f82+FOasIBPTnPzZYEjw1oRsdfP1dkH5lomHeY7olInaf3FIeA7sEUQ5/wAKLCQ6WSoth5jN9t3CKusndVjQSG0R+HmePxe+Pbt992elBnorJbDx3eGJn6aEfQUqODXksLH5iw5hHXm4Jk9/0aJxz4Ij1H+7JLJAQm+pqKEsARfYsp5whn6J4p0aTiZmfiq2LymDh+UT8Ve6A4En25zYUUTKBYj65o2ABXkfjLv1nsdemNo5U7MkkffH3cplMijvmGP9d3WJXEgz6P8AdecoMTMeuvr+q5bk4D95vrR+bMix5ggnx2h7ZrixB1Ajmk5910BoSGx3r36mgUZHSdnjDiySURzHdmBUaz8z1A/uzCgpnZ3khzc2RHQCT9n6pvga6PqHmmVRhxzH4rcKKMJI+IaBkyJBx+Wf0TV+wQuQeIHnvP8A5oXCAvrw6fz8U1Zt0b08xzZ+MOjjGSJSaIyUIjxpWZBMgfkodr8FhhR3x7zx83kFEViPHkZ8VVhTwEjrjuKobCawoH2Z+rPxDZRl9cQfnbD3DjM/7PxRJyKZJTxzHMWeudA4861068HlpMgRxFKJzGl2NljIjbC3IAJXwwdDzN68rgHfaoqY8uTj+5q+yuQpHqJ35bmnTKSHDhGHzZ7C9HyPSf1ZjR4MDx8cUbZMjZ+5j8FkEgRJnnxYWcXGD27E/wC6NJX4af7+6XNFuwO9cq/igjsxPOxxzGWaTo6mA5xPxEU7C3EEiGcSB9yV5AJBho9Ex/n1VUgTss86p/FSgch+Pu4R3ydPzSRDiwMT5RD8HNdCWjIfBwc+/wA0bILKOnPSzHHNOVcASTy/MUcpAkCSbnGjXNAoLL4hffj91EcDkkJDrcqMmlwBDGw/Ec/qxJjIGA7xJ+3K5ZNRCBYzjZ8dWI6WgIfTnj7pGAINQzmHp/NAX2Bax8Sob3tkWOqyh8Sddx3RniLAkfMTLpskJGFyB6GZz+rs8cklHuWf5/mrCAgEBEzzy/CfdmnEyAF+nf5vogCVY6ldMOkoFcBkTRG71J80VAkZMcNEBmT2vHxvyUgRWJOi88+PFiHKjXwPkM/d8s+ASHythQLI4seWZhO9/wBqSk6nZzPMVjdkSVppES7NQYRpADJMGYJ8VRHESVwnfJQyqQmjjoSJSve79cWYZ7JnUfxZvMESB8TH1YBVjIa/I4F9d2SpZJST/b8U8yFRBCDypk0VsQOEeZjdfd200ING6M9PhbyQ5BAvGM7FxkRmpDnlc+rD0rozKcCdx80ZihyH1CUvKm9lQVa6MuZMjz6k+NuGCSQDPJ2PkPFnaQQSIvoYl9dd0pprwSZMkD7+isQd64KZqvf3Yj8JRMfBoz83nBDBl+YvDXeE9nYYo8Dmq/SpUHkkDnXNWVAmiWfSS0+scZM9bQOAMMogh5WTZjSfFRHwzAP27/FAgLJGV7niaHCMkzANmGi/Gn7Th8hZdKrqfq9iIYR0anjuoEtJYR9Tn+S1gkowJP0p2eP/AClLMkTE/E53NOOTMqCPEER6srYA0l7QbCcmKRIQS9+8Zma2EwGJDn9EZpTqkiX9IXv1QOIlJgY43y/75sPMAB48cBWJBPlU+Xx7i8IzgGHghxt4OywIDHRCWOzQyDkjvP8APVingMAy/OWHgFgEFGMG89/zQmBwk4hlOD8vVDh3CwggEHDx3NRl6KUn8x8lyCQIJJ4XkNz/ACKpCVJIHBOYPzF3AZAM64l37SOq5SBIWSOnk9efEWYykIejgbX8AYlLBGETuVVzaJRHCeN/ik9SQAnXrurEmYyB+O6ao9AZETHzTZAPsGev0/uzXzEkyJym/meuNrUC4JdPlNk+aomORgAmIFJYrozTIUeUCW5A8v3Z+QIQzTMSh4mPFkbEhYZHiPEPPHdRHVEKRI6EnqLnUUKsc6lz+b0o52GO3qgFAJEYh5M9R1Wp3vfrWXvzWYAOe4jtT+63j4Rr5BE/dVsKMlAXU9v3rZJSScgBxc1U6j9XmIMkNYQXiGOTjhyiyBE5hJdg7XtwpQkVPIutko9ndW+pIImp6Y9s756spCiBKhPPWPkoqYkHDElFjX1x/K8DILIFnOE/t+ajkwkBKHoCH/NrUA4kDvWhY1bGeE4JSfjGkzEiCVg3f5Ws3jLAdsPLxzTkcNh5J502fHQ2eI2OxJsvry0qnt5nOXO//LJ3AqTg++V5nfHNCXpnEMfL/OXAQQ6LwGsrFmSMOsTx3JMcaWBS0diUI2cOKsc4ZXgHwEz5bMhGzMp24OTjirmNKH1pEGPriy42HZBPY3jHsq0/XOIjjlkmuDQwRIQiO+t1oHKaBEJY1nDP/tN7QhPbuW+jT8xV7+iZgZl/zzUB08mVPuhkcMGVeuP7CaVoCQSpHxmn1ZFGWODOOMk90KIg8AhjX/yfdEQteYD1CdfERVqJEPl1PPmjhUCCcBHCe/me/iXaBMOHhhy++qJxECG8Ia8kyv44sCLBIuHl5XOWXzzeEGZgJE+pzFJh4Hixt+0BhoTsmAjqgM3gcQed91FLAwT1WAJ5POFrWCHiT8fmgAD4oj2f4nzU0wuOmCQ8xPv5vLzgByxPaRHufFdhJoySaRVAlKAO2Udn6rBbSG8XsP6oAqo5zM83I6gpHkzIayE4iXt56qRCACogEGSJc1czIAxRsVCNjYN3f6qBEOTyzNI4PNPYJCEB3kGfNZmUEAFOP6f1SwNZIOXMD5fVnwwRkg7RBzPG3jEkywrh1cJ7/nipJIDIgMcEmYckn4aDWYwQpIgKp5OHmNiIjGHWVB0k4bJrOcxP0xNjjLCHQDPZVhc4dupZT2cnhEf3WVCoDwcKOP3clYcnuYj5z8TTc4cZ+zP3WfamDCLwudvVj0EGZJY8cpv5/ihNpC5TiHs+K0QOMgkOvbOeyi5eCpAV5leGKCml6wNe2CMne+urIpNGUPg455a60jR08L+co1AGMQsfGUj0eHcQH+ebgQpA4CoTE+Bz0Vez0ozDsqefjbJAYHIDhMTz31vVxOWAhOxDDhnvly60oCCSmeViXN907mUYBLzI7/FM9ODxw8QzPdH8UAAhOIOX9c1Sxfmn4+99cUs2MhMJ9c/f9VHUCeS9ZB+StElO4zPZDHzNggWThweAfkyahlIgjPXMccf3V2ouEg8RtmeDmAT3z6/8vA5yBATz43xOWM5kAwBxpC8bwcRTWEkSjs31+q2A0KSBTicuzYhMak2WY4+N8XV0SDQDJ7niowMw8118d9fio42yLwEKXTDztiBC4uJWVCyEch43qyChSmMHlPPmzXxAp37sdkjzvO/qwRh5JwOs9fdapzdUnuJ/EbzlUSpJ7HP974oBACqeQeCe/wA3Ahx5n/5YpJjMRlHJoJYnE/poi9TfTBNEjSXzPx4h5sAPVHRQSaaevqgYUBkEUPEQpCsyvzFU9n0hijBKycf41mH2LlprDMRx/ukRPAMx7NAAohZjAz5SSnn9WXDsakyTp4SwtBAwkF35Oj/GhzDgDMD3+fuvk7AzKMlyaEAHQmm6OB6oOAGSVRhGO1KvWEJ2OBGke2KjMvAShV1mAGjBHpFA6wgiPPdGChB9HdPJ/jVGaXCB1zv+NRp7oI1iHsOOaCZQhweE4cHyNDjNYp0LKnUP+qDRBCHgjiTH7/bV2Qxu7yEvzP8A5VcHhc769593AQNCZxyTnzx4qeOD2F+u/m4IPNIcmSF2kBAAEhDvzH7s+JSSSE5MpPeVE/RWEmH+FNRrDoJPWWcKHlzGec7/AF3QRpMCEeHP+NAEUskMfR/rbjilLISM0RmjsA4kkjgZxkZHVpSKFZfXMpaxqdgaZyVc5ebIsCitO5ePUfHVijgj5CEePHixaMPvj8x0x3WiUsceyD7d7oKnUnBmpJDnbYSZUwSsHSzHN1A2R4JgxTmf3FEi90Cy8FlmF8RZ6MTM8KkbHXf9+GwpOzlCYmPU7l5IYcVscDsJ58UMswgMfvd3KrjgxfwjOOnmsLQgUgZHLhruQ0ZK5IwK4647iqrSWDqHQp4pjMuJsJFIlnqHmzCvKPf8UUgcPWcrBgqhEjWLKSHzYlYYCkCnGejOCqmATkbPqx1iHjiKkQgGBx8+6Jmxx4iTiixIVjzQMKJ5fMf+lh2lBDyvL1AbNDEKjt0SgZ1LLM+KDHMx5xkDt9zNZNcJER68j5uIQSdOZl7sGNGFI7Tx0Ty/1YVsrCMiOC9SfFcX8SB8Mc9dVInSg6TKR2Mf+9V4DAh6zedPisjwQOjs/iez1Wo7v2deI1fqhkCQOVwl8fjaJaSiXIPP9WPOsON9xzEd/qqhgcU1fv3z4p4mlUeQADnqYP1UpockOnqWD6/GOrUTlsH0cOuJqyTNrlvce/LRT5IUCiOueKZGRyA1nxn8WUJkRLKPG+fHPVjiQJSak9f582YgH4jkqHP1G/lryZAj42B2sYwKSvX+53izwwyHPeRzE1UFMR0TuN303LfCJybKnGRu/FCw50MookWJO+ObHQ7cR2hQ5cYqohhLymJB6idKSTAkFx049vD7qExhnJlmZ5n1S0cODnUNM54Of6qSIYEkbukx13ScUIASTE0z5pBEcCI53x38vjxcO0zDRfGcevBXgCagnejiT3Yw6QNNjruPdIsIQCajJPG7+7BtQIGAgZY9T3UIWMkJCN9geo5qKEQiIeZjPB8c+bgqQQoF63Y4l5z7pFCC60A8d+ev/aI9yZlB8zmNP0KIlKOFAPLDv5sg8yQyY+e4nn5r120mJ8SfsqwXPGBvX9d1kqsvZX1cikR2R4KE/Piv1p0tOmeKMAjPB/nxZ41GyPIcZeJmmI8nU7fXRCIfruKUdVUCRG/1Z7Zv444szkyJ4En4zuxxBhfHxHVKeAD2X12z93OwRzqpZmfoIwoCLK4HT5mgYQix4nv3ZcoQAUgOd9/NYqwQTBDUd5mHwHdbLCSAxmMByJ+ebmICMTCcDzRfXZ4BPmdY3ijMCBbADakx/vxd0PHyI6e2rNBqYiOdFkjf1FILhThDH4Yo8p4ZEJYkGeI6PPyCTwoYD0cfgrJMJlRO9/M8DNZkGxKPDzGxrq2YNGIJHIvEsaa1Ix2KzAl1kyAOsfNFNLpa8c+SCuGGc6pOvzE3lXUQBJnH6TYphIJwTynqeqfWKS6fD9PrmkYx8CWMkY/iLpOQPiglzI5JjKsUEjQy6YXQPB8VPCIqAB6eReWs2LHmFep8BOfzTR8KZg9UxgIhGal9/Prm5j1BFkeWDGIjawBMl5E5WLz0xZsEwhIceF/j9V8aCAXZMEK8TnUWSYnCHjtx+LvgudXjhwPvD+7HKlNBiYk98zxt2h5iEE4nfnz4uztVTwRLO7rUVJYUhhThcc3/ADm9YGuiepPqa8ZpBIJ1LV/woygkfN8TY8J/7Sjx2yGOs0I/mykzEPT9+f8A7TdnYTwxkHAvE9fFk7CY4AvZ9fl6rkZXjkIciCnXVBCiZBZCgeQvsidjmmXEEJCHWSJO+eaDXqgy6+HmDnuwsSE9Oe5yzAIJ3BvqeqyhSNcAHMRT8pZNuSMCdkeU42iEBaXj5jvzcgm2OupqbA1BHBPd2lzlmNOU+O/ihHk9I/8AyghLsO0JdPml2IkvfSI/den2FEFOdTp1UgR9UJHZ4440dMoKc6YKU0gzP4qbIjsu/wC7CrwWHXFSi9v8+aByQYUC6x54+eLKAgFBjhB8/wD3afbAWSSeOGnqvebjAB6gws+4sxT8WAlFgAh1gTw+ZtqaTgGP2JiTOK4gaMJSHgZOsAD3Ww/cJ4lqMzK3VIeBK/nPinTMi4PE63I8UQSGAhlmctnqlQKZACXIX8IKzDWcwRCTh3OOurpIQiVTzvHEbzTrVURCB2vh8dT1TPARDp1P+k7sWgwKQRnrUO/15oiElPCWSRmV7MzHieVd7EeKAaSjGrMTzu+T81xbGZOgNif84vIKslV5WAGseopSQURJwHxxPR+qEIMtPKxHcRqnikjCAYf1RcaSYoy69Hrmo1Bk47mXGV/mgwLkWZQuPAm4V2XOFdDLAOd1ar0SFMpJD+PFFPnE59vEV0+GERfmR+Kcn6GRJHof2zUhyJQRznkPw0YkaGGZ9/GTZ3IcDCfwT/F3gpRLwxM57owsOUig9wpOyd1gmbLwHCMeeZ/uilhHdBHyvW2aroRBvfjJ8FISlCkBT31d6sMD5lIOOqupPIkcLLMF8TQEA0JEMc4+filORMIjROGsOfiKHkzJAzJvHj/OLmxAJgQcsfx4prWMJ/jxZcBQswwUnsg8ud2EqcgTL4jZ+LvoF1CxwjExHW73WYsR3JJOR4zxRt2O5EeXuKrOAsy7RJwhhEfmasdOXAwnj52x1hgRkTBLCx/qtaRTaBzGO5x66o4WBzKuEVJjh2Y+KcoIQ0pZSeXrV/M08ObwH3DHDHTtZIyHo8E/Fkhhyxj/ADLOpIBgKZBw5PgV6rdJBtrH77692VsIEDhInmWfnxVFQaJcGY6etno/FbPRrEjMHUfmwxCD3/dR0vYUiJPDGnuK/aINQQAPGwzg6Wz6UrvIPQ9ocVHQ4SdJcJynRHhcUZOwDEDHePGMJlGIUBmXIfDH4q8CKShDjMVYI487VrNmLMhwPSxnNMPCVQDRVMcrxQMxhSScePPfNUIQ0/yT7md7qlyBAZ8RxQGiXmCeUiJ0qZMgnt8OQcfM2RndrjsmOT1wUQpKao9IiA982YdcCyv7SgkxAR2XuOO+rGQGEzyEfROGtDlw4YOx/nzTBAnVg5KxrF55ophaNJJgZLHPH80I4skHGH4H5Z5uwYTGkHn3O5G18yWzQIQEGeST58WYYgyAYjNPfV1ajMkE9L4aBvvR7Rpz4a6zGIUhy9z+7Fgq+Uhm5H2TW+MINRBFGHidoAhA1fzO+MryPAH1y+YrkZmYiN91mh6Bjx8njzQJOQBAKA7syf4RVb1vJLEEc5w8n1w1rHbngeM5z+67h4MwEEvCzPPuz+gQ4N5TGB/B5ry0gTTp4M8AAn3YN9SzL9xQ0daDk/8AKaI8CTibmJ6rx3y+ZcsfAJY7Tj80jMLOYySQddOqf5kIKIn0KVPnAAjmM8TtCntNCHOPnzeN985AJs9T6vVnADPChMRk1VYkkJ4CFjJf82mNJ1KmfmyH4dphzCXc8liUnFBr5WY4jic7a5zOrzgp4YAmc59UyrAWMIXvXumNBHW6eP012NZkXX+PFdzMDKA6ZPzWZkobMOWnMsiM5k8XlYQZSmes4+Ly2md+fdD45ICYCwjMScTW15BdBMEgcMyKe7DhxZCYIEJkCSc3Ur3MYyiSooNIUDyXdVCQ5pkSAl98zLKIpNx2US60SxHmwiwIpl4lYP74sQErPDXM+PunxyGZSTlOuJ3qfe3B8BmMqDBzn3+KogYohhlEOA0lcDWd/wB1WvM95Zj69H3XDBxEjEyG53zzYmhFlLvmXI+PitpoABIed4hj83OigMHtZzWDOvqma7SMPefG2HCYysQvfX7mzocnkGXj2f8A2hMQgDR5doLFHDSCFj7YI+6LQA1gNMidT9adRXdh2xg1M86fxTiiBGsxnvw/NVnsJpBe3PJ+xswLAwc8Of8A2yY4Fwwuzvqw6ZGS6lQVOZlEGAwH4l++K5V4QeRh5D/XO3kRJkfYOjj1zRSE0TPDxz5yLueZVqZz3BvizwNfY6/NFpIa8T9COKU2CQQHSx/5/dUXaiIJjEX/AD90mkcpEQg8lfoHEkHG4MO8dthilnSAB7Q8R34vEigwTxHLFDcDAhV34gPlqUycEznQO8HUZckQeWcPmybpoLH1kH5JouDZqNiA7wY7Kzd0iUzOIrh56jmhGGcwRI+v5OaEeefAOzcT/wC1NCYIMqOI7qjy3JT9RH7rwIylA8GcsPNNREnMhGmF70ApE3zCT9sXc0ELiSjrPz1u0fkiwYQbP4oH4TQnH/5eLS+SPVY5vkQw9T13+7waZSQBEp7J4mE91pOyK8R87HCMSkhFog8+EMeNEbDZAJQ8vK/UOVyEsBCxOKpIEEB+ZRgMaUISgwJB7nUvXewS3AIxhGZ3TFwCSR5nvZd4+aYwAXXoFAMHi5gbkGB4h8vHqvEoaZz14YsrzsgDzKEfFYNqowgGOBiHruwkrJFDCfp5fu8kglIAhz34+qnHoBxHgOusa/FExqT+jr1mVHazyJceQD8//aMMkIOSPOyc2ukWIokMAdenjxlaJCJ5EsCTDDweDqoKa55LvmJZ/wDL8nwI3YeIjvbCgeCAUxA8rnXT5mkLgwT0nruyKGFgS4gZE1iTWpKoqvoeIvCoSKeAB380gRgjv4Hnl/c1KtxgUz565nz38VPmBA7/AB7pKVQKc+Dr4psECCME5kHJybxNDIdqCAY8nG+Pmx9bIDexkAet+KiSJMOsYjdF8VTFSjXHZm5ZgmBsyDx62lAXhYJff80bAkNrIeZCeaBjEkOdZPLzI3slMyZJPAE5z8UcgIQY6lhhCY6/fF8apDBCYOGhHnzVJAliOTI47ZuCsUhNBVBjDOHv5qxAhP8AuOaDKBE57ixwypKN/wDKxOkd6HP0Dx3F5UyKBEA55ljiII52v654Ag0F5+DyWaqxgISZ58ZyU4sgOGUaHVmOKz70uoknUPfUbTTZ+Ek/Zgjz4o4iCCMQI+tpEgwiQEEFknNrjxE0Dru8aV1s2xr5WT0WTS5pE12BEw6HifF9raM4uoh6eCfD4Nzmo4IyeJMPUxzG2f0rGTIyDfitCEniGY3j8VmKoZqO5bEnVnmCzzPaBElPcjHq6BQwCAlGxJvEPEbYe1GB0xOGMKaCJwr4kjp4cmnJ/mxuoEqgVlPs6/NU8RqDfGRMzLvq5QgACUyxAEGbVjZYERVJmXGeuZIvT4SSZc/FTiKAAbwgkgX3FLSLgEDHXOzu6gy3inf69e6sxgLnS/44sEKDDMSHEnvqGzAF5RMs7PEfhujRAOUmGTH3UCwIASIV7zfjioTlEDjz38dVOGFfZ4ZYgm5dOIRUEScp34avcCoIqOuRKFdhL4IweH/PF5bMnJh/7+YizQpQRIEYzOOP6oBsEBkmBBzmP9ebBQAWgRDxs/VAwEvQxvMZn+dUTPIqRP8Am8+ergUBBOpHdlpGXAZffXn99UZmyJ47mHmSzJHABz1HdR8ySRJ99cbUZ4KABn+njzXSBk6g/wDqlu3DxmR9SPgr4oYkOGYeHraoCIBAgV5B1j6OKe5xvavP8fzUFJKiUvSMXjx13XLqkuLyIcmO95siCeEIlys8HB5+LAliOXASRAcd8+eJIhTKCQCgJ64OMrVMI5pplKRCbCeDy/7q1YgghE4PO80EUIjP4z3WpdnQCON9Iz/2IqYiIykzCYyyYRIz0k4QZ/1zZ1wOieAD8+vN4gVFlhibFzRihHiDInz+arGCXDgBP1ZIp0rtlGInmg6VcIYe/jzmxTfBxiODV3xxxFGKxiMmRx8ZGdz5pHhEIEREYJ4mfVSzDBxZPM98/iu09LHPFOfKfisOQbp4j29UPOZLw9ZY9idHUkY/NZDBYfKSRYrqDH82EPmToOAQYbzxRiLuYSMWcnkgPnqksiacOZ5OfjKCJQ5QZ7L/AO8VeW2J4riPLZJaQKnM+CSEHjgsAqOusHuHueuovTRAvZ456jDm8h9R2Ea6+J1KrTCEQMQkT2xHdhaQ+IExj1O0GkHdNOMemKc1l8Q/HH4q/DO6AhsB56p2QCJICMZY/qpASMGGcff19UinKUqETJMSrnVVyyIjwnpjj7qNGY5meDL/APLAlIKb6kf5/F3bQZRE8GjwdT/qpJOITIPKF4Q72ZimsRoWxjPLF2NAXw4yPf6KkBTMlyoxOy9eqGFZKERN2RhkqAjkIHDeHmkBWaguM9c5+qDpAlur+z5pYpiDHvvYs4uheIiTx+uKAITWThJ5SyV4BZzPvxNQ4DZfCf1zZyhgIrPwddrgUZzkYiCk8oIE9uRQMQYRXiZieO+upvEgw4BMT1MuT/VL7stOeD313Wg2yYQywyU4jaIvuqErPc+qREzhZQOOjn/PNgoFgIQDteIqPQRBjEBDyZP5sm65BhH6QBSbCYdlOWVfr8UAYZkoOGiIfTWRDQGZgne4pMAUXQPHvViyLEch8g6yYh5sGWIiwYTEef8APFjiMTOu0cZy1Hzw7LLjjI4pHIJRjyg8dddvRScoIEeCo8dE0v52Agngj309d3KjkOVid+uKQhBDMRmfZZ/UxMmKSx7zinozwPDIGDJnE/zAK57BHA5+ZrR4yDmTf8mgEgwKI5JYZ907EmpXAsd/AVSFQh2Nx8NwZFkSWwjfrmcotniNS4zzmfVPSGNVVcnPNa4sMI17gzPmpUKeNaTnU9c2QIKwrMMeIzvJq0kGYpgjD/4VjQmqSGYcifopbRwcTHXOEd+PNfNIzPgE9cEd2PSYgePHmaeqydhLw+/FGCgnk/rqIzz4qFSUZyx8kQ+QvV/AR7OZ9VnAJlx3ESvNkRS1CBexnQIJ/VPtu3SGCR8T7sKEJZIgShJxuzznzSyF6ASDv3w/ipAiGIBFoQgw/wDlZOTmQwJO+/n3VtLp2STG8vUZWXTEzlH0/MH3QuCpmhAZIkP5qDBGYOGnzWxADJ6Q7MoE016Q8FeTezqq254NPD5+bGCS5RjPO1Q4jlCPJ1D1PVBMoHgz0DG0gqUCVkjh18lDUtQMknpdl7qCABmTkwHhE+p8cPHQggAViGkeU6HiwAgbXYIHIYe9zmstDksGycR+aVJIHNKcjMNepsG7QbYxfGvWsz98jYRbHDBh4/xpNyTyMsYEz8vE0QQATI8odA9dViKMSAAx9OObD3Kaa5h43oA1yxTDJeF6nnKK+GIAgoOXkdGM0AywGkmfJzZplJMgjkdwc1igSpqZAlzL54+KkgJIDBI8+3ZuF3YOa5P21fsYAXBKgcAc/mtwONhKeSXliPPrzFbpgTOYMV7kZouYiT3LsRBz1YiwEASB6XEVhTRJcTKYXgXSY6REczzHnOGlIS6gRnMMU8c/ZXdpldJ4afutTsEYkOWOeOaaIBJRyGQ4/wAUSpD45j6TufVUMLD+ByxDk2eKrIurLnP90vNDnoxL/OIymWEEAwzAA/1X6AFTRJTI9c999WQUUdMIndmr+HkZNTGY3znxYxUow4yY+vv/AMkE14OE+PPmqTw4QJCM4/ikCpOQpkcjfPimsEyyceIPzNVgeEicY47/ADl2pkMM6c7xnjzZzFsGRjHXqk0MQlU5qfE+C4mbHQI8HuHx9XLNGCBhdjCNfPHZUG5MsIeU/HzFGzJMJALM8x3TtSybIOpJzPMT/DQh76YwQ8deUczSkgCBApLZPtf/ALUpAE2MfJxP1H4oxWQ5cqqldGPkqWxICVFnIXCeY+e6jjkKcqvj+IrJYdziQ45+I8UMEKFhDyISf5tjOgZOADmX/JpoRoB17PwlMXIAfrnosRewkHCqI6he/qiyqROgQ+JZ/wB1MXRQyIe9fjmkMiMoLi4hQQIPPiozEPsmNhxzCvKfCaUrAmedfFgciBJgoL5HkhrLygTwBGHB+OjmtKLrypcAGf6scY1JlJxjwow9bFFmJRTMwVkLHuPN4h9hZJiUw/x6sqVNiP2QQPPfF0vlAPBj0TZxfLS/oBMDGHo9z8xVEsr8SR14q0HGYSu7Mxwfm6avKwQbvSm1LwSYTIcnTJCnuJ4RA4Ukkz/OKlICmURv3vZTiCNMvbM/NkKCwB1LlXuCx0CQmcIjjnjxzXc5hlIxyniOjua4ASxInkHH8mij7A44Cw/buOqkJlQSzENfP8xvD6pAk9OT/OLpOYcCWXIiOiIeOac8BZVC7wEtFjMnlqJRkc6mjTxCDAeGefnaIarJsNDOZ7LGwiIIABEAcGcF4TMSJUcN9RViSFyMmOULEY/isR4CQl+nDu+QkLKAyWOPBTT4+BCQEPCd80qo/Ezn1LvqjkrDMGIjpljZDy0nFI4G4XLDDr4kYbz1GQh4ZxNgyJBIqezSU6328OaoRqK47Cx1Aeq4DBOdvBefneoLHJ2DAE86fmahqIXkPAEby8d1jaZxVWeWaHSdvBUsFBhj0nWfPls8uZBDHQp28ddXi6gzCnMyycn/ANpNwLwCyDkhH5qzxiPZHcT7w7j67p0pgRjOs/FxjDIMOB0njxP1SWvEDkGJ3yohDBDkHokyOd+doU4zs+1TvOfG0AWZUXqId/DUJiARPapj72OcqBDpYD4+qxHMpT77/wA8UMMscTvU+Jnj3RCwkQfldI6mfHmolaa8sqh8yyfF6MBTlKJ3x/nN3sogSpxPX1900dQCxH7mPB8UuQiknhuqOfhpcpfaARJM8s9/zU8ZKiFnokfpbGhE4F6SOetjKxdIADS+UOR4mgjcaJCH5zTiy3IohcI89R8ULkGEyAva4TnNAIYQx6EeUzO75HgxEB2fv+bAWkRyOOAjqLNY2CaGjD9Nm8mEMzBxP/lmKAlOOfuPNbCBSWyAVBmHnf8AVUaDKQCGRZ6jD8fDHqQRPPZyc88WYUTdcllOdZ9dQSfPG4Hh2fn90KKy4dIGQUjiTPVjVBCY1uHJqN+EAjjiI49zYuWBB3Xs6ysnyWTTS+gLsh9b+6MEHDGR3Me6dQt00mcPRD/VhuEpEEQJQhZ/Nj8WSUe75Zv915SCBt8dIjraAyYYjjzEkvPmwzgxk8PXGdu9UdHEzMjEOpMz4z7quwUZORT2bY6myAle5yy/S1UJO4RzKGVEXhbyGZ4MbMODABMHRgR66qCpGIB1xp/EfzMXgYGOSBLHjsqGwFQjJYwn4finVHScEc+BfX/l5HxkkTIDg99fM3cNIh4Z6Sxvv/VjXKlGTBgkcb0eeqrKnid0yEpF0X6d1P2FH0R5hknN87ZcNEyiGf8ACzQlRUlIGC+iomXAOkO3RnZ3YRRSGLy7BMRtkEzNj29O+O65Ymjo6CfjqoSmSMyuvfn3dMTFAmDW9Jx5+a5AQrL9ky+vXikHIwI/2eqgFxFx6/zKEnMMPBydd1ZI8TAM+XF5uoSyNIIGfMZ48Q1yQxqTRyXxxniuZCgZx529XpDphn+q8ErKULHpnIsBZBohjM0/wrm6A8I/SfPXNjWkEDHp5mO39lLwEUZLgT1kQRxMRRrIYUM1ANFZ9P3p6Z/SBpMxwfEUvoDKE/DozkjeTmh7KkaIV8OwZ6e+aSkNgeHgnj47oZ8EIAd3wD+6G8KHQSJMmcmZacWVyCTiQ75qhDYvhyjgeyZ9FUSTgcAqS6Y9r+qfOCCMOo8zzHjmh0okKa1Bjr/ILLOiJu72iSc5P1NXE6rD5HYODmMqZORicTD/AKj81sQAIAK8Y8ft7o1AzCFYE5+PWeKiStAlWvHGFSkeyEgwMiGD5q0+TUIn31nizyOUElTBEMIJ/up7fBkHiMh42bLBgxiCPLAeqQEDwIBHiZ46lY8XE4FlHDh17IVSDWvggQgPXDwpulcOCdgwc669VgQCTAHwMf5tkriBg5CCcx8e+iimkciMKITHeuLlIdodGfMuZL+O7HQwSWT3439UkJWFysZn+bTIRpj24YQ43SgKYiEwrwQPAe37sQXSZC6S+z91MfElBOUgxfx3XN+AoivLE8T4YsY1xBET8AMqgPOUvkiWYiiQMYPEzM0kCqUJETHP4/0Vzkkcd/XGebysch0ndQOOOalVEdJKONWJ8+aVFIi5JjW/ZHzclkYA2YSyxpnq5BYMpIDAkEAjrfiLGjzQCqPNXyExZo2GX3PI2B4pRRiIR5CD6mqrpkXCSZTHmd82OpPlA995xYChYPBzM83sBj9P4uZnsgU/WXTnKE/PfVdzCeLEOo3Tf3PugpKRgSvf38WGWls6nDsQ6NngwDoMKeHknunEjlw2NzMc4rzKjHQEudjGtHUgyl8wFMTw92djKDjAMcSk875ir24QSDUOz0vU403YoQJEh7yeCp6BJGEyiHE8PjeajgrQl6c4fHD91BjpwsSWOJ4Yc/tkmCCkHAT4DfNPMq5Jrz5n/ILmgRcXhJs5WAKJJQH2eyu1IyCqhep668HVeKSzkQZ58EehSgckg5KNx6ewpafEDhTA7M+bEUhcER7DOuePNSCxQSAPo8+P/iqTDiuDc456+qNwd9EM78PxQTKSB02WfPX+qUPooSwdEg+dvNgROBjzmTz/AKpvCIhJLzO/djHgMBh3CyTx/F37wSBBMuRv62u0Y8AEKeeQ06WaoZ25CDfQdzzNL4JpQhy59+7Dm1keJwBHD2zYPtId+QJOyuxiHLSfbO+mzrAYT9OGeuM9aU9UZUypmZXdX/1s4ku7F3Kq/wCcWcTJcyBYN8bGa0e8ESMU7jI05jW9QGgpHFMIN+mq2oFIgwESsjPz8Uc7EqdeDljiPGGXF9EJmccJ2PDG8VAAAAAgA9OJM9MslEASYTIPXn3xVEJkQYAl0TnILOAKbzvv+bMQMmRZGdSb7pkF4l+yF9ZHopS4WNknL+4iqMb3p4ck7ZxSbM8GCGfE8czUnFgG7IVPHK+/mzCymEiHe5sf54mrSSRlMjXn5nuuBNQmZ6mOvDZorECZffXMffibGl4Fkny9H3C14BVUn/1/8qA8jCen82BLIYtFTbnmDFKkw7M7r6mhClJ04e4jPVYMCAzHJBvqPG8WQxnADSJhWHOufm4SkDslz+H3xQgIpBDPMjr3tfpEOCRkZhM3fOdTd1MSvdzEQ3/5X4sD1II7tmrGMgGnORFQGEuxD/cT9RZ2kbHCuTs+dMkpiWE4VhMyhAGWGsbJKAYHfG/jarZhgwDpPHMynH4s4LDKaLwKRPp7rIqiVQA+9/zaMFckAgcddTPL3WTsyrV6O/8AOqUKRmUBCj2NvjwUODt3yRGN0wRAgeyNye5/mooD2ZMDo5F3CFE5W9TD/djTgsvBMcidfqoz715T/me/it4w6Y6OADI/1YTABUHsT/k8VSpykcx4j0kN1jEXwj/XXuuoGTzTXLie+pxaLIGUAGXchM5/HZLbYYyEjiD1PHxX0oXaU7RqDUYDGSQshDYicJ8UV8yyljqZkEOP3fLIY0dOeI++7CayyCA5Ddo2Al2eI99eo8094CsA1Ovmfx6yis7K5yMHHB4e/NXHHl69EAxJJsNV55XNdnAn2VcCM0YDvcBrgpgAgwAnIjkcdJrhx1BhyDAMwcsHFNNCihlkNTEP9WRu0AQ6JMvSFouhLKU/C+eiqkJQmGHqJT82ZCCkVOjnnz3Nk7HP6xmZ9sxFEmWKFUg5TtHuwkIZT79SBqyDmkSpGH+++7JYRTeUxefrDgqQM2EE6wmP7sZMZAvEeXZ5eDDZskhVNgKO3r/JoUAoMMHXiBk427B0iMovBwTPuzRI7A5Jxv8AnxU0RCk/5E0bshBxOpoyoVMVZUZKcCQ+WlYiIAELxOdhQAUeN+8/+U2QAxBACwDH/vHNchJmAWJT344YaoJB5OF/57spDCQbAACSI3xtncjPrg4LsLxH5rHU6CQBP/2yZOVkIeX2ffjq8zzBEVecniSqwAkm/g4zGNpILA7PK88cchjUwehDQ6hkvviwhA2B8wfHW2EF2JPP+eq/bdhD45f/ADmhxyzY/I598HNAlJOg4cieq44jMAxHDB/qsTkJeUfGGfV/oUA+p33TEIOkDj4kd7vBFTMfl20GUgCJmM9qrCCh5CPLcmTY9WVuSqoCaNUfu7B0LZJX3x/nViqm4CBDAT2obMEhFCLIjxEnIaUzaKkREKA+ZPGNOnMDldxBwEdvP6s7NTFwnqQOeZXzcJzEJzxBh+C04XgpyYwxYeMyyjjnEN61Fnrh8d2NKvLZPccS9WXuCMIB+hPW7NiIJKc8HggTuUz5ivYnKTvEpipHj4vGiIIOYl6Z/mw9JhAjXaifDfuLK90ayCMxik+Z+qITCEgBIVE8xP3QfESEiVmDZXntOosVAESZqCQZh57s06iSoiQzhwOQ4sbGSYjy98VRiaGie96Pv7qwy5kDA8Gu+3LJPIQ8rCJvHPEV2ExMw45ykqooYHyzHI75VfVaRSdq8TyDrzXDAQgwQvRZTOPuzezyGjEE49WKIQcpMb1/53ZgtCNR3+n1WR0gQlZc/vgrJ8MLkDvP5WEDjIWOfVk2ciAzmNxeusqijcKQbuJR+3aOETLSQ/g+UN7oDyZMmZfH8x82a7QKYj3yfL4LIjkiGWe8ON87efxiU5vJj1YTSeBk9vXPVcG8il3fve6Ioek/ETO/6sSCs+irzmyeCsh8BIjcn6wigagkQ5npnrjeeXYsIWRBf3i/r6KEKrMyTrR9f38X+AvDwdvUVx4AIM57cM+vxRbIo1TXlTvxx3SgsEFX1Lcn8P1QJ8k7OwWM860VTh0bNUcz8f8Aj83oAA64h2zMniETeZl14i4DYIhb9P5Isdgy1vlHl/kUAzpMseuZ2IK5Dyz5fDdPjj92DSAYEn8m/cVjMZTMBOkm5py/dxZOMkw1h5JISircqGHOMB+Op5qyfMUnR1hAPmgByJEpjQKspymkHqx6CoCx48kT4j75rshYSwLg8PeOfNdLovJ8E6PxzSVSBgaI5I51x/JRnaQCA6wTKG8Yd1SD4JYUElAJ/Pqs4GDsjpjCnP3YGcUeRkOATr++7v6DJOuDqPnLGkeKhhLGPU5rzxR65VDGMaS0Rx/1RkXsJgaYsJJPksukJDR/JPX/AMpUKDOmvHP54phnnPy6Dj5dqFTDQ9ZHgnYjmjE4UiAhgY5TZYlKeMzBcPPD2KJ4KIYh1UI+CATs/dHyJE7nfx17rIOgEAPCc/xqwLJ2RBidxefrqpgTnkdM5lio1xjyydI6K4h0kYhe5xyvOEHcK/E0Cwi+njjkmMyobTKTISdj+22XGRoa2OHP4Xaw8DKIwUYgPm8VAJAJZdyLMxI3RA5BlPneSarSIA9mDikI+o6ittGT2z2XlDr11HEMPicin68gU4ycuT1v3XJMxKefSz9TtDKwNwXqJlJ/FjsJhpJ+oj548+jEASka6iSePdchwMfRwvikSeqDOJniJ/fFcfG5Ax3PFTySZKn6f7quxgiTEc+M9N1mkez7MFgFDoQAM42P/LN4M4l02QesNLmpBgmmTwg8Hqhw8gsjZjOTubFHdA51x4boQQSmGdIjnibDqwIgmBvJPmgocUJE5RUxZGhzgiTxM/uPVZxKHEZjqOT6JslDToAY44eWevH4s2IjDJImZWj8fmjgJIfQcSHjON5sc5K4hZfIT4b+rKFRljszqf6ptglBDzm+T01M2OTEbnIhnfLVroNJQyQ8Pz91btQ4DOQA54Zz81Bw1wC4JAwkz5WMCkBAEdATkhJFCmaiBJXw2HeH3U31iLw2Jn1J6qcLwbY7AYY9FCwmIumBk1553qwK48UwNOc3/MrJyIgZ4guZOMNJFGYLAkeyfEw/1YoOUL9vEyNIFeEE/KP13XPEJQYkNZZeFkPBTBAzZFxwPOKfNKheMSw4d9qKjWaF4M4dnsj82YYiE9OgH6qE7jFJ3ERJw+f9IcwE/oDJsW7RFLHlE/FKRgssuAzhDN/myEiwmfCet8x+LOZjwycnPPRPHdEMIwhDvxy9V6UxhMp9f5FXazkQZ+z/ABWBwCYTD9xFfwgTAL9eP20oRRAtT8sxPVKBtLoujth7uHoBVMejiIM5qCC5cSL+U9v4qgAbJMc9f4WaQkgGCfKS/LN1qZAKeiEPjLIVrMAbkSTNUIh1HHyePuwAcPP7kl/9qJ2IFJ7dT9lAQH3/AH/9pBICQwHEe2OfVlwNpbD7kw+6xFIhITOclV8sUJoBokA+CM+/zUwNEAiJ+1n3Y5gps6l+YuPwITIB1H+imkwV0jXhx/qr5tISIE690Tugs8keI880hzuGwl45ZsSZQ7kDOzFK0eJgGeJ34qI5ATZE+f8ANqFhywkPhB5p9BShO8dktlMRTJBP/LJVrUiZeJ3z7q4EHKRvM9o/FCeCpmO77Z7uMgFSEcS8/qLPjxzy7ZHFgjGQ+H2d+rFsERoJNInh9/8A3rSxBlG4EQzCs07maKhExBBqe/3V+BpBHK8v3+aHc5JZx89/oKSLumwdgMgp6ooSdEJfhi/MdVugnQSdcI583J8oAoJIgUg+6ZDKMyTPX/qvr93lnqFeJ/XdHBwCDhmTIDHW0CnOU6CZgkAn1SmRIRhp/VPjxaeN5Yd/NhIMoGkpulo6hG6BHQRP5/1TJiLCHPrkvODPknfnHwmK7Q0DT8kFX7sPEe4gfz3SEnjyb+rIdcgRP4a9gTzyV4kwjUKCF8ZQUAHOSfuwgGRxFUDzAqseKE67Z0fNFYviYlqIOHODi8yg6iw4DTkyvxO5FckYbEcNlIPAH+RU+xPfVltrknH6pyAF5iH882OBHH38+a4SeEWS5kepo4FB84n9l7Fm7j7q2EkIYCmGmPijIJ8u9VKgIs7PXin1Iuon/wAozPIx0j8tEY89/wC0/usEpHGn91cArqYuBQJ1QBQH17/VhRn1k/8AtiRNxv8AjYEpHXLYEP8AL+7wabPZXKk/DQIB/mvMPymlhkhwSn80RAOMmT8ZYpepTks/dkiA5kIblk8XohDqf3HNECZPgoPAAOYKQFTTtMioeibw5HyQfvze5ibHJnFA7PgZSImuijVhxCfxZXReB1nizgHyDf2UsF7f5l6A+sqQlY8g1EPKOIj+6v7JzNASpfCX7sDeXjWxYT836QIcPqjED20x4S9F5j7CbjDHfj/ViEp2o8C+6Tqe1/u4AM80fCjq7MJf1TggWRDk+P72vBEn91M/tT+aPGV7eKBoFO3l/FbgBPURZ+QeSrSAjo5fmWwkIB2rBhezKwdT3zdQAOJCpVq2T/ArUOf58VO8/VdCc4LEAPdBkTmGRQJA9H+q3ufOV6Bj2MpIGT8p+q1gPy/3ZQNUj/OatARHO2CIj9z+byAn3n00Y5PI1bk+xbJm8oO2FDT8P6rlxfBSs7HTx+NvD44yD+rHhmetI/RUEkdgzQMAU8HP5/1UXyIf6rtj/BtkkJDZ/wDCyqcPVRMhyibAgk/M/qnbLuy/7pF178fxV80P89WKhD3NGRRvENYOE+FqWqXeq54ZrkifZ/d4w+3+qrAI51sWFY+f8ikAqZSQcPug2/gbCmceq15I+EoKSR80k8fefxQkhF8jTlWb5vJkP23iTg8NJgjzP+qYAE860DEh3L/pqRpPRWHZ85/E0WSCfCRUGv42yocfI/qxrIjnX/dZylXOApXGvgsEgO2I/tsjIA9w5/P+q45fpFJiHxJP9FjaT+/9VmBwe5/VAYX1/mU3HHeQf4qYoHqmy/lv93oye3+a/wCUX3XoLRxFIJD7/wDpQuBHShZxAzxFDmIPZNGyz4ma4FvuWiTn92eWPv8A9pIY8h/7R1k5cmfr+7MmCPe1Cax5/wDqpGNPxRssZsiSycU0Ffjf7sIUy+d/jKAIp8R/FccD43+7Mciea4J/ikQwf48Xl/gNMZD7P+FThCfP/tfAfmw4in2Nw2DzCf7KNAZdZ/uoMv6f7VfM/mD+GlZC/wA+69I+gsuVp+P91FoPyf6u3A+q+UfdJePzn90l5P8AH3XqT92c4JTajfbesCPn/VmYhzx/8piH/H6spqn7pFAH6f8AVYQR9NRyZ8n/AMp5H4n+qJMz+qdJ8IaNIh4/+a+D/L8WPj9ll6RNIoDkPwf6p2Yfj/yzaB6k/iqzmvdKkCJ+aFyL9NOEL816j+6K5NiZCsJqBmKNtPdYyxRJyPuvU/uqTy+7HgftqPs+6HSQgPx/7Qtk+inGx8WAb9NJZS/diGn0F5cg6hf/2Q==";

  // src/ink/bodies.ts
  var SUN_RADIUS = 465e-5;
  var MOON_RADIUS = 48e-4;
  var EARTH_RADIUS_FROM_MOON = 0.01657;
  var DRAW_RADIUS = 0.02618;
  var DRAW_K = DRAW_RADIUS / SUN_RADIUS;
  var SYNODIC_DAYS = 29.5;
  var MOON_DEGREES_A_DAY = 12.2;
  var MOON_TILT = 5.1;
  var RING_SHARE = 0.12;
  var EARTHSHINE = 8e-3;
  var RAD = Math.PI / 180;
  var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var unit = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  var cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  var between = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  var sunBody = (direction) => ({ direction, radius: SUN_RADIUS, radiance: 1, albedo: 0 });
  function placeMoon(sun2, normal, age, latitude) {
    const n = unit(normal);
    const a = -age * MOON_DEGREES_A_DAY * RAD;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = cross(n, sun2);
    const d = dot(n, sun2);
    const turned = [0, 1, 2].map(
      (i) => sun2[i] * c + k[i] * s + n[i] * d * (1 - c)
    );
    const L = latitude * RAD;
    const direction = unit([0, 1, 2].map((i) => turned[i] * Math.cos(L) + n[i] * Math.sin(L)));
    return { direction, radius: MOON_RADIUS, radiance: 0, albedo: 0.12 };
  }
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
    const drawn2 = s < NEAR ? DRAW_K * s : s + (DRAW_K - 1) * NEAR * (1 - t * t * (3 - 2 * t));
    const side = unit([0, 1, 2].map((i) => moon[i] - sun2[i] * dot(sun2, moon)));
    const c = Math.cos(drawn2);
    const sn = Math.sin(drawn2);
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
  var world = 0;
  var overrides = /* @__PURE__ */ new Map();
  function worldNumber() {
    return world;
  }
  function setWorld(n) {
    world = Math.round(n);
  }
  function setOverride(part, n) {
    if (n === null) overrides.delete(part);
    else overrides.set(part, n);
  }
  function numberOf(part) {
    const o = overrides.get(part);
    return o === void 0 ? rng(world, part) : rng(o, part);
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
  function weather(number, clouds) {
    const part = (name, lo, hi) => lo + (hi - lo) * rng(number, name)();
    const sky = SKIES[(Math.floor(number) % 10 + 10) % 10];
    const way = part("low/way", 0, 2 * Math.PI);
    const lowSpeed = part("low/speed", 3, 8);
    const highWay = way + part("high/way", -Math.PI / 4, Math.PI / 4);
    const highSpeed = lowSpeed * part("high/ratio", 2, 4);
    const make2 = (name, k, height, a, speed) => ({
      height,
      coverage: part(`${name}/coverage`, ...k.cover),
      shape: part(`${name}/shape`, ...k.shape),
      density: part(`${name}/density`, ...k.density),
      wind: [Math.cos(a) * speed, Math.sin(a) * speed],
      offset: [part(`${name}/x`, 0, 1e5), part(`${name}/z`, 0, 1e5)]
    });
    const layers = [];
    if (sky[0]) layers.push(make2("low", sky[0], 1500, way, lowSpeed));
    if (sky[1]) layers.push(make2("high", sky[1], 7e3, highWay, highSpeed));
    return {
      layers: layers.map((l) => clouds === void 0 ? l : { ...l, coverage: clouds }),
      dust: part("dust", 0.5, 2.5)
    };
  }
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
  var smooth2 = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  var textures = /* @__PURE__ */ new WeakMap();
  function setClouds(gl, at3, sky, sun2) {
    const layers = (sky?.layers ?? []).slice(0, MAX_LAYERS).sort((a, b) => a.height - b.height);
    gl.uniform4f(at3("uCS"), layers.length, sky?.time ?? 0, 0, 0);
    gl.uniform1i(at3("uCN"), UNIT);
    gl.uniform1i(at3("uCT"), SUN_UNIT);
    if (!sky || layers.length === 0) return;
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
    const W2 = new Float32Array(MAX_LAYERS * 4);
    const F = new Float32Array(MAX_LAYERS * 4);
    const U = new Float32Array(MAX_LAYERS * 3);
    layers.forEach((l, i) => {
      L.set([l.height, l.coverage, l.shape, l.density], i * 4);
      W2.set([l.wind[0], l.wind[1], l.offset?.[0] ?? 0, l.offset?.[1] ?? 0], i * 4);
      const shape = l.shape;
      F.set(
        [
          l.stretch ?? 1 + 0.15 * (1 - smooth2(0, 0.3, shape)) + 1.6 * Math.exp(-(((shape - 0.58) / 0.12) ** 2)),
          l.fibre ?? 0
        ],
        i * 4
      );
      U.set(sunTransmittance(l.height, -sun2[1]), i * 3);
    });
    gl.uniform4fv(at3("uCL"), L);
    gl.uniform4fv(at3("uCW"), W2);
    gl.uniform4fv(at3("uCF"), F);
    sunTable(
      gl,
      layers.map((l) => l.height)
    );
    gl.uniform1i(at3("uCT"), SUN_UNIT);
    gl.uniform3fv(at3("uCU"), U);
  }

  // src/ink/diag.ts
  var commit = true ? "50229f5" : "unknown";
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
  var fmt = (n) => Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : String(n);
  var vec = (v) => v.map(fmt).join(" ");
  function webgl() {
    const out = [];
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return [["version", "no WebGL2"]];
    out.push(["version", String(gl.getParameter(gl.VERSION))]);
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    out.push([
      "renderer",
      dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : `masked: ${gl.getParameter(gl.RENDERER)}`
    ]);
    out.push([
      "vendor",
      dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : `masked: ${gl.getParameter(gl.VENDOR)}`
    ]);
    for (const n of ["MAX_TEXTURE_SIZE", "MAX_3D_TEXTURE_SIZE", "MAX_DRAW_BUFFERS"])
      out.push([n, String(gl.getParameter(gl[n]))]);
    for (const [sn, st] of [
      ["vertex", gl.VERTEX_SHADER],
      ["fragment", gl.FRAGMENT_SHADER]
    ])
      for (const [pn, pt] of [
        ["highp", gl.HIGH_FLOAT],
        ["mediump", gl.MEDIUM_FLOAT]
      ]) {
        const p = gl.getShaderPrecisionFormat(st, pt);
        out.push([`precision ${sn} ${pn}`, p ? `range ${p.rangeMin}..${p.rangeMax}, precision ${p.precision}` : "none"]);
      }
    out.push(["extensions", (gl.getSupportedExtensions() ?? []).join(" ")]);
    for (const [k, v] of Object.entries(formats)) out.push([`format ${k}`, v]);
    try {
      const ext = gl.getExtension("EXT_color_buffer_float");
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      out.push(["probe EXT_color_buffer_float", ext ? "yes" : "no"]);
      out.push([
        "probe framebuffer complete",
        status === gl.FRAMEBUFFER_COMPLETE ? "yes" : `no (0x${status.toString(16)})`
      ]);
      for (const v of [1e3, 7e4]) {
        gl.clearColor(v, v / 2, v / 4, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const px = new Float32Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px);
        out.push([`probe write ${v}, ${v / 2}, ${v / 4}, 1 read`, `${vec([...px])} (gl error ${gl.getError()})`]);
      }
    } catch (e) {
      out.push(["probe", `failed: ${e instanceof Error ? e.message : String(e)}`]);
    }
    return out;
  }
  function report(settings) {
    const vv = window.visualViewport;
    const sorted = [...frames].sort((a, b) => a - b);
    const timing = sorted.length ? [
      ["frames", sorted.length],
      [
        "cpu ms min / median / max",
        vec([sorted[0] ?? 0, sorted[sorted.length >> 1] ?? 0, sorted[sorted.length - 1] ?? 0])
      ],
      ["first draw ms after page start", firstDraw === void 0 ? "none" : fmt(firstDraw)]
    ] : [["frames", "none drawn yet"]];
    const groups = [
      [
        "Page",
        [
          ["url", location.href],
          ["build", commit],
          ["time", (/* @__PURE__ */ new Date()).toString()]
        ]
      ],
      [
        "Device",
        [
          ["user agent", navigator.userAgent],
          ["screen", `${screen.width}x${screen.height}`],
          ["inner size", `${innerWidth}x${innerHeight}`],
          ["devicePixelRatio", devicePixelRatio],
          [
            "visual viewport",
            vv ? `${fmt(vv.width)}x${fmt(vv.height)} scale ${fmt(vv.scale)} at ${fmt(vv.offsetLeft)},${fmt(vv.offsetTop)}` : "none"
          ]
        ]
      ],
      ["WebGL", webgl()],
      [
        "Shaders",
        shaderLogs.length ? shaderLogs.map((l, i) => [`log ${i + 1}`, l]) : [["logs", "none"]]
      ],
      ["Settings", settings],
      ["Timing", timing],
      ["Errors", errors.length ? errors.map((l, i) => [`error ${i + 1}`, l]) : [["errors", "none"]]]
    ];
    return groups.map(([g, ls]) => `${g}
${ls.map(([k, v]) => `${k}: ${v}`).join("\n")}`).join("\n\n");
  }
  async function copyText(text, field2) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      errors.push(`clipboard write refused (${e}); ${field2 ? "trying the selected-text copy" : "nothing copied"}`);
      if (!field2) return false;
      field2.focus();
      field2.select();
      try {
        return document.execCommand("copy");
      } catch (e2) {
        errors.push(`copy command failed (${e2}); nothing copied`);
        return false;
      }
    }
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
  var coverage = (s) => smooth(LO, HI, s.F) * Math.min(1, s.weight);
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
    const back2 = turn2 ? (u) => Math.cos(turn2(u)) < 0 : void 0;
    if (typeof profile === "function")
      return lay(
        path,
        (u) => radiusFor(profile(u) * narrow(u)),
        () => 0,
        o,
        back2
      );
    const left = (u) => Math.max(0, profile.left(u)) * narrow(u);
    const right = (u) => Math.max(0, profile.right(u)) * narrow(u);
    return lay(
      path,
      (u) => radiusFor((left(u) + right(u)) / 2),
      (u) => (left(u) - right(u)) / 2,
      o,
      back2
    );
  }
  var FINE = 0.9;
  var STROKE_SPACING = 0.35;
  function lay(path, radius, shift, o, back2) {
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
      const step2 = Math.max(STROKE_SPACING * r, fine, total / 4e3);
      const d = drop(p[0] + left[0] * k, p[1] + left[1] * k, r * r * (step2 / (STROKE_SPACING * r)), o);
      if (pz !== void 0) d.z = pz;
      if (back2?.(s)) d.back = true;
      if (o.crossSection && o.crossSection !== "round") d.section = o.crossSection;
      out.push(d);
      at3 += step2;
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
  var pal = ([ground3, ink, gold, light, lost, shade, lightA, shadeA], add2) => ({
    ground: hex(ground3),
    ink: hex(ink),
    gold: hex(gold),
    light: hex(light),
    lost: hex(lost),
    shade: hex(shade),
    lightA,
    shadeA,
    add: add2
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
  function cameraAtEye(eye2, look, rest) {
    return { ...rest, at: eye2.at, to: [eye2.at[0] + look[0], eye2.at[1] + look[1], eye2.at[2] + look[2]] };
  }
  var dot2 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var cross2 = (a, b) => [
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
    const right = unit2(cross2([0, 1, 0], out));
    const up = cross2(out, right);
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
        const el = el0 - (y - cy) / focal;
        return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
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
  function worldToPage(ds, view2) {
    const out = [];
    for (const d of ds) {
      const w = [d.x, d.y, d.z ?? 0];
      const q2 = place(view2, w, 0);
      if (!q2 || q2.size <= 0) continue;
      let mass = d.mass;
      let back2 = d.back ?? false;
      if (d.normal) {
        const c = facing(view2, d.normal, w);
        if (c < 0) back2 = true;
        const rg = GRAIN * Math.sqrt(mass);
        if (rg > 0) {
          const rho = radiusFor(halfWidthOf(rg) * Math.max(EDGE_ON, Math.abs(c))) / rg;
          mass *= rho * rho;
        }
      }
      const o = { ...d, x: q2.x, y: q2.y, mass: mass * q2.size * q2.size };
      delete o.z;
      delete o.normal;
      if (back2) o.back = true;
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
  function pageBoxOf(r, view2, margin = 2.2) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let size2 = 0;
    const n = view2.variant === "equirectangular" ? 5 : 2;
    for (let c = 0; c < n * n * n; c++) {
      const [i, j, k] = [c % n, Math.floor(c / n) % n, Math.floor(c / (n * n))];
      const at3 = (lo, hi, t) => lo + (hi - lo) * t / (n - 1);
      const q2 = place(view2, [at3(r.box[0], r.box[3], i), at3(r.box[1], r.box[4], j), at3(r.box[2], r.box[5], k)], 0);
      if (!q2 || q2.size <= 0) return null;
      x0 = Math.min(x0, q2.x);
      y0 = Math.min(y0, q2.y);
      x1 = Math.max(x1, q2.x);
      y1 = Math.max(y1, q2.y);
      size2 = Math.max(size2, q2.size);
    }
    if (view2.variant === "equirectangular" && x1 - x0 > Math.PI * view2.lens.lens[0]) return null;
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
  var sourceOf = (W2, H2, H0) => [0, H0 - H2, W2, H2];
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
    let W2 = 1;
    let H2 = 1;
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
      draw(items, w, h, dpr0, p, night, key, ambient, thicknessView, lens2, air, ambientColour) {
        const G = S.G;
        const dpr = G ? dprFit(w, h, dpr0, G.most) : dpr0;
        W2 = Math.max(1, Math.round(w * dpr));
        H2 = Math.max(1, Math.round(h * dpr));
        if (S.lost) return;
        if (cv.width !== W2 || cv.height !== H2) {
          cv.width = W2;
          cv.height = H2;
        }
        if (!G) {
          g2.globalCompositeOperation = "source-over";
          drawCanvas(g2, items, w, h, dpr, p);
          return;
        }
        const cw = grown(S.cv.width, W2);
        const ch = grown(S.cv.height, H2);
        if (S.cv.width !== cw || S.cv.height !== ch) {
          S.cv.width = cw;
          S.cv.height = ch;
        }
        const { drawingBufferWidth: bw, drawingBufferHeight: bh } = G.gl;
        if (W2 > bw || H2 > bh) {
          const k = Math.min(bw / W2, bh / H2);
          W2 = Math.max(1, Math.floor(W2 * k));
          H2 = Math.max(1, Math.floor(H2 * k));
          cv.width = W2;
          cv.height = H2;
        }
        const field2 = fieldSize(G, w, h, dpr);
        if (!field2) {
          S.G = null;
          S.last = null;
          g2.globalCompositeOperation = "source-over";
          drawCanvas(g2, items, w, h, Math.min(W2 / w, H2 / h), p);
          back(S);
          return;
        }
        drawGl(
          G,
          field2,
          items,
          w,
          h,
          W2,
          H2,
          p,
          night,
          key,
          ambient,
          thicknessView,
          lens2,
          air ?? null,
          ambientColour ?? null
        );
        S.last = me;
        g2.setTransform(1, 0, 0, 1, 0, 0);
        g2.globalCompositeOperation = "copy";
        const [sx, sy, sw, sh] = sourceOf(W2, H2, bh);
        g2.drawImage(S.cv, sx, sy, sw, sh, 0, 0, W2, H2);
      },
      finish() {
        const G = S.G;
        if (G) G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, new Uint8Array(4));
        waitFor(cv);
      },
      pixels() {
        const px = new Uint8Array(W2 * H2 * 4);
        const G = S.G;
        if (G && S.last === me) {
          G.gl.bindFramebuffer(G.gl.FRAMEBUFFER, null);
          G.gl.readPixels(0, 0, W2, H2, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px);
          const row = W2 * 4;
          const tmp = new Uint8Array(row);
          for (let y = 0; y < H2 / 2; y++) {
            const a = y * row;
            const b = (H2 - 1 - y) * row;
            tmp.set(px.subarray(a, a + row));
            px.copyWithin(a, b, b + row);
            px.set(tmp, b);
          }
        } else if (g2 && cv.width === W2 && cv.height === H2) {
          const d = g2.getImageData(0, 0, W2, H2).data;
          for (let i = 0; i < d.length; i += 4) {
            const a = (d[i + 3] ?? 0) / 255;
            for (let k = 0; k < 3; k++) px[i + k] = Math.round((d[i + k] ?? 0) * a);
            px[i + 3] = d[i + 3] ?? 0;
          }
        }
        return { width: W2, height: H2, data: px };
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
    const field2 = prog("field", VS_FIELD, FS_FIELD);
    const piece2 = prog("piece", VS_PIECE, FS_PIECE);
    const ink = prog("ink", VS_FULL, FS_INK);
    const project2 = {
      piece: prog("project-piece", VS_PROJECT_PIECE, FS_NONE, ["o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7", "o8"]),
      drop: prog("project-drop", VS_PROJECT_DROP, FS_NONE, ["o0", "o1", "o2", "o3"]),
      tf: gl.createTransformFeedback()
    };
    const mesh = prog("mesh", VS_MESH, FS_MESH);
    const contour = prog("contour", VS_FULL, FS_CONTOUR);
    const surface = prog("surface", VS_FULL, FS_SURFACE);
    const light = prog("light", VS_FIELD, FS_LIGHT);
    const sky = prog("sky", VS_FULL, FS_SKY);
    const tone = prog("tone", VS_FULL, FS_TONE);
    const airvol = prog("airvol", VS_FULL, FS_AIRVOL);
    const shadow = prog("shadow", VS_FULL, RIDGE_SHADOW_FS);
    const U = {};
    for (const [k, p] of [
      ["f", field2],
      ["p", piece2],
      ["l", light]
    ])
      U[`${k}Res`] = gl.getUniformLocation(p, "uRes");
    U["lGround"] = gl.getUniformLocation(light, "uGround");
    U["lRadL"] = gl.getUniformLocation(light, "uRadL");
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
    U["fMerge"] = gl.getUniformLocation(field2, "uMerge");
    U["pMerge"] = gl.getUniformLocation(piece2, "uMerge");
    U["pRelief"] = gl.getUniformLocation(piece2, "uRelief");
    for (const n of "uF0 uF1 uF2 uF3 uRel uRes uTexel uSpan uDepth uFade uSoft uNight uAmb uView uShape uHorizon uLight uEdgeInk uKeyC uLightA uAC uDrawn uDrawnB uMat uBox uPN uPatA uPatB uPatC uLine uN uL uLs uShadow uHard uRaster uSurface uKey uTint uLens uCam uEye uEyeUp uCr uCu uCo uSun uAP uRad uE uLP uShX uShM uAV uAVT uSK uSKT uSKS uAZ uBeyond uCN uCL uCW uCS uCT uCU".split(
      " "
    ))
      U[n] = gl.getUniformLocation(ink, n);
    for (const n of ["uRes", "uLens", ...AIR_NAMES]) U[`sky:${n}`] = gl.getUniformLocation(sky, n);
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
      field: field2,
      piece: piece2,
      project: project2,
      ink,
      sky,
      tone,
      airvol,
      shadow,
      shadowFbo: gl.createFramebuffer(),
      shade: [],
      shadeKey: [],
      shadeLand: [],
      rad: null,
      light,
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
  function uploadData(G, data2, into) {
    const { gl } = G;
    gl.bindBuffer(gl.ARRAY_BUFFER, into);
    gl.bufferData(gl.ARRAY_BUFFER, data2, gl.STREAM_DRAW);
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
  function worldBoxOf(r, view2, margin, w, h) {
    if (!r.np && !r.nl) return null;
    const b = pageBoxOf(r, view2);
    return b ? [b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin] : [0, 0, w, h];
  }
  var reachKept = null;
  var NO_WIND = new Float32Array(WIND_FLOATS);
  function projectResident(G, r, view2, hard, wind) {
    const { gl, U } = G;
    reachKept ??= reachTable();
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, G.project.tf);
    const pass = (prog, k, vao, into, n, per) => {
      if (!n) return;
      gl.useProgram(prog);
      gl.uniform4fv(U[`${k}View`] ?? null, view2);
      gl.uniform4fv(U[`${k}Wind`] ?? null, wind);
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
  function drawGl(G, [fw, fh], items, w, h, W2, H2, p, night, key, ambient, thicknessView, lens2, air, ambientColour) {
    const { gl } = G;
    G.counts = { pieces: 0, drops: 0 };
    G.air = air;
    const eyeSky = !!air && lens2[0] > 0 && Math.hypot(air.at[0] - air.eye.at[0], air.at[1] - air.eye.at[1], air.at[2] - air.eye.at[2]) < 0.01;
    if (air && lens2[0] > 0) buildAir(G, air, !!(air.radiance && eyeSky));
    const rad = air?.radiance && eyeSky ? radianceOf(G, W2, H2) : null;
    const target = rad?.fbo ?? null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W2, H2);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, W2, H2);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(G.vao);
    const lights = items.flatMap((it) => "light" in it ? [it.light] : []);
    const farthest = Math.min(...items.flatMap((it) => "field" in it ? [it.field.depth - it.field.lift] : []));
    const kc = key?.colour ?? [1, 1, 1];
    const kmax = Math.max(kc[0], kc[1], kc[2], 1e-3);
    const light = key?.colour ? [kc[0] / kmax, kc[1] / kmax, kc[2] / kmax] : [p.light[0] / 255, p.light[1] / 255, p.light[2] / 255];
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
          rad && air?.radiance ? air.radiance.light / Math.PI * air.radiance.exposure : 0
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
      gl.viewport(0, 0, W2, H2);
      const k = W2 / w;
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
      gl.uniform1f(U["uFade"] ?? null, air ? 0 : f.fade);
      gl.uniform1f(U["uAZ"] ?? null, MESH_Z0);
      gl.uniform1f(U["uBeyond"] ?? null, f.depth <= -3 ? 1 : 0);
      if (air) {
        setAir(gl, U, "", air, lens2[0]);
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
      gl.uniform3f(U["uLight"] ?? null, light[0], light[1], light[2]);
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
      gl.viewport(0, 0, W2, H2);
      gl.enable(gl.BLEND);
      if (f.depth <= -3 && rad) gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    }
    if (air && lens2[0] > 0 && Math.hypot(air.at[0] - air.eye.at[0], air.at[1] - air.eye.at[1], air.at[2] - air.eye.at[2]) < 0.01) {
      gl.useProgram(G.sky);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, W2, H2);
      gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      gl.uniform2f(G.U["sky:uRes"] ?? null, w, h);
      gl.uniform4f(G.U["sky:uLens"] ?? null, lens2[0], lens2[1], lens2[2], lens2[3]);
      setAir(gl, G.U, "sky:", air, lens2[0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (rad && air?.radiance) {
      gl.useProgram(G.tone);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W2, H2);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rad.tex);
      gl.uniform1i(G.U["tone:uT"] ?? null, 0);
      gl.uniform1f(G.U["tone:uPur"] ?? null, air.radiance.night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
  function radianceOf(G, W2, H2) {
    const { gl } = G;
    if (G.rad && G.rad.w === W2 && G.rad.h === H2) return G.rad;
    if (G.rad) {
      gl.deleteTexture(G.rad.tex);
      gl.deleteFramebuffer(G.rad.fbo);
    }
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W2, H2, 0, gl.RGBA, gl.HALF_FLOAT, null);
    formats["radiance"] = "RGBA16F / HALF_FLOAT, NEAREST, NEAREST";
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    G.rad = { tex, fbo, w: W2, h: H2 };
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
    const drawn2 = drawnMoon(sunV, [moon[0], moon[1], moon[2]]);
    gl.uniform4f(at3("uMoon"), moon[0], moon[1], moon[2], a.moon?.shine ?? 1);
    gl.uniform3f(at3("uMoonD"), drawn2[0], drawn2[1], drawn2[2]);
    const key = a.moon?.key ?? moon;
    gl.uniform3f(at3("uMoonKey"), key[0], key[1], key[2]);
    const ring = ringLight();
    gl.uniform3f(at3("uRing"), ring[0], ring[1], ring[2]);
    moonMap(gl, at3("uMoonMap"));
    const eye2 = Math.hypot(a.at[0] - a.eye.at[0], a.at[1] - a.eye.at[1], a.at[2] - a.eye.at[2]) < 0.01;
    gl.uniform4f(at3("uAP"), a.range, a.dust, a.strength, focal > 0 ? eye2 ? 1 : 2 : 0);
    const v = AIR_VOL.get(gl);
    const rad = !!(a.radiance && eye2 && focal > 0);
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
    const makeTex = (internal, format, w, h, data2) => {
      const tx = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.FLOAT, data2);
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
    const jump = (from, to, step2) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform1i(U["contour:uStep"] ?? null, step2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    jump(c.raw, a, 0);
    const reach2 = (retreat + width) * Math.max(sx, sy) + 2;
    for (let step2 = 2 ** Math.floor(Math.log2(reach2)); step2 >= 1; step2 /= 2) {
      jump(a, b, step2);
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
    const draw = (pos, tri, nrm, occlusion, thick, colour, world3) => {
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
        e = { gl, vao, buf, pos: null, nrm, occlusion, thick, colour, world: world3 };
        meshGl.set(tri, e);
      } else {
        gl.bindVertexArray(e.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, e.buf);
      }
      if (e.pos !== pos || e.nrm !== nrm || e.occlusion !== occlusion || e.thick !== thick || e.colour !== colour || e.world !== world3) {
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
          v[j + 11] = world3?.pos[i] ?? 0;
          v[j + 12] = world3?.pos[i + 1] ?? 0;
          v[j + 13] = world3?.pos[i + 2] ?? 0;
          v[j + 14] = world3?.nrm[i] ?? 0;
          v[j + 15] = world3?.nrm[i + 1] ?? 1;
          v[j + 16] = world3?.nrm[i + 2] ?? 0;
          v[j + 17] = world3?.horizon[i / 3 * 2] ?? 0;
          v[j + 18] = world3?.horizon[i / 3 * 2 + 1] ?? 0;
        }
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
        Object.assign(e, { pos, nrm, occlusion, thick, colour, world: world3 });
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
    const air = G.air;
    const placed = !!(m.world && air);
    gl.uniform1f(G.U["mWorld"] ?? null, placed ? 1 : 0);
    if (air) {
      gl.uniform3f(G.U["mCr"] ?? null, air.right[0], air.right[1], air.right[2]);
      gl.uniform3f(G.U["mCu"] ?? null, air.up[0], air.up[1], air.up[2]);
      gl.uniform3f(G.U["mCo"] ?? null, air.out[0], air.out[1], air.out[2]);
      gl.uniform3f(G.U["mSun"] ?? null, air.sun[0], air.sun[1], air.sun[2]);
      gl.uniform3f(G.U["mEye"] ?? null, air.eye.at[0], air.eye.at[1], air.eye.at[2]);
      setClouds(gl, (n) => G.U[`m${n.slice(1)}`] ?? null, air.clouds, air.sun);
      const mk = air.moon?.key ?? [-air.sun[0], -air.sun[1], -air.sun[2]];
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
    const field2 = new Float32Array(nx * ny);
    const profile = contourOf(mesh);
    if (!profile) return field2;
    g.clearRect(0, 0, nx, ny);
    g.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
    g.fillStyle = "#fff";
    g.fill(meshPath(mesh));
    g.resetTransform();
    const data2 = g.getImageData(0, 0, nx, ny).data;
    const inside = (i) => (data2[i * 4 + 3] ?? 0) >= 128;
    field2.fill(Infinity);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const mark = inside(i);
        if (x > 0 && inside(i - 1) !== mark || x + 1 < nx && inside(i + 1) !== mark || y > 0 && inside(i - nx) !== mark || y + 1 < ny && inside(i + nx) !== mark)
          field2[i] = 0.5;
      }
    for (const d of [1, -1]) {
      for (let j = 0; j < field2.length; j++) {
        const i = d > 0 ? j : field2.length - 1 - j;
        const x = i % nx;
        let best = field2[i] ?? Infinity;
        if (x - d >= 0 && x - d < nx) best = Math.min(best, (field2[i - d] ?? Infinity) + 1);
        const row = i - d * nx;
        if (row >= 0 && row < field2.length) {
          best = Math.min(best, (field2[row] ?? Infinity) + 1);
          if (x > 0) best = Math.min(best, (field2[row - 1] ?? Infinity) + Math.SQRT2);
          if (x + 1 < nx) best = Math.min(best, (field2[row + 1] ?? Infinity) + Math.SQRT2);
        }
        field2[i] = best;
      }
    }
    for (let i = 0; i < field2.length; i++) {
      const distance = (field2[i] ?? Infinity) * (inside(i) ? cell : -cell);
      field2[i] = Math.max(0, Math.min(2, 1 + (distance - profile.retreat) / profile.width));
    }
    return field2;
  }
  function drawFlatMesh(g, field2, mesh, ground3) {
    const colour = mesh.rgb.map((c, i) => c + ((ground3[i] ?? 0) - c) * field2.fade);
    g.fillStyle = `rgb(${colour.join(" ")})`;
    g.globalAlpha = Math.max(field2.drawn.opacity, field2.drawn.outline * 0.35);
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

  // src/phylomorph/terrain.ts
  var FAR2 = HORIZON;
  var AROUND2 = 720;
  var GROWTH = 1.025;
  var FIRST = 0.06;
  var SEA = -90;
  function radii() {
    const r = [0];
    for (let R = FIRST; R < FAR2; R *= GROWTH) r.push(R);
    r.push(FAR2);
    return r;
  }
  var ROWS = radii().length;
  function landStream() {
    return Math.floor(numberOf("land")() * 65536);
  }
  var MATTER = { snowLine: 1750, rockSlope: [44, 56], snowSlope: [34, 48], greenTop: [300, 750] };
  var GLSL_TERRAIN = (
    /* glsl */
    `
uniform float uLand;
// the shape's tuning values: constants (1.0 = as designed; spread 1, gully detail 200 m) unless a page defines SHAPE_UNIFORMS
#ifdef SHAPE_UNIFORMS
uniform float uHeight, uDistance, uConcave, uSpread, uGullies, uDetail, uSpurs;
#else
const float uHeight = 1.0, uDistance = 1.0, uConcave = 2.4, uSpread = 1.0, uGullies = 1.0, uDetail = 200.0, uSpurs = 1.0;
#endif
const float SEA = ${SEA.toFixed(1)};
const float GROWTH = ${GROWTH.toFixed(4)};
const float FIRST = ${FIRST.toFixed(4)};
const float FARR = ${FAR2.toFixed(1)};
const float AROUND = ${AROUND2.toFixed(1)};
uint uhash(uvec2 q) {
  q = q * 1664525u + 1013904223u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  return q.x ^ q.y;
}
vec2 grad(vec2 i, uint st) {
  uint h = uhash(uvec2(ivec2(i)) + uvec2(st * 7919u, uint(uLand)));
  float a = float(h >> 8u) * (6.2831853 / 16777216.0);
  return vec2(cos(a), sin(a));
}
// gradient noise (-0.7..0.7) and its derivative, in cells
vec3 gn(vec2 p, uint st) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = grad(i, st), gb = grad(i + vec2(1, 0), st), gc = grad(i + vec2(0, 1), st), gd = grad(i + vec2(1, 1), st);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  float k = va - vb - vc + vd;
  float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
  vec2 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va);
  return vec3(v, d);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
// rounded swells: octaves of gradient noise
float swells(vec2 p, uint st, int octaves) {
  float s = 0.0, a = 1.0;
  for (int k = 0; k < 4; k++) {
    if (k >= octaves) break;
    s += a * gn(p, st + uint(k)).x;
    p = TURN * p * 2.03 + 17.0; a *= 0.5;
  }
  return s;
}
// the land is placed forms, one per cell, chosen by the cell's number (hash of cell and land stream, like grad)
float rnd(ivec2 c, uint st, uint k) { return float(uhash(uvec2(c) + uvec2(st * 7919u + k * 104729u, uint(uLand) + k * 31u)) >> 8u) / 16777216.0; }
float smaxK(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25 * clamp(min(a, b) / (0.3 * k), 0.0, 1.0);
}
float coast(vec2 p);
float knollAt(float R, float inland);
// one peak: n planar faces, each at its own reach (0.6 to 1.6), the point bent by a slow arc so ridges curve; the sides fall in concave sweeps (power p)
float pyr(vec2 q, float H, float r, float rot, int n, float sd) {
  q += r * 0.22 * vec2(sin(q.y / r * 1.7 + sd), sin(q.x / r * 1.3 + sd * 1.7));
  float f = -1e9;
  for (int k = 0; k < 5; k++) {
    if (k >= n) break;
    float a = rot + 6.2831853 * float(k) / float(n);
    float reach = 0.6 + uSpread * fract(sin(sd * 12.9898 + float(k) * 78.233) * 43758.5453);
    f = max(f, dot(q, vec2(cos(a), sin(a))) / reach);
  }
  return H * pow(max(1.0 - f / r, 0.0), uConcave);
}
// a spur: a ridge running down a face from the summit in a long arc (bend), a crease between two planes with concave fall-off,
// its two sides unequal (asym), so one reads lit and the other shaded. a is its direction, L its length, w its half-width
float spur(vec2 q, float H, float L, float a, float bend, float w, float asym) {
  vec2 d = vec2(cos(a), sin(a));
  float along = dot(q, d);
  float t = along / L;
  if (t <= 0.0 || t >= 1.0) return 0.0;
  float u = dot(q, vec2(-d.y, d.x)) - bend * L * t * t;
  float wt = w * (1.0 - 0.3 * t);
  float k = max(1.0 - abs(u) / (u > 0.0 ? wt * asym : wt / asym), 0.0);
  return uSpurs * H * pow(1.0 - t, 1.5) * k * k;
}
// peaks: one massif per cell, as in the guide: a dominant peak (1.0), three secondaries (0.6 to 0.75) staggered around it, and two front ridges
// (0.35 to 0.5) toward the eye; max() of faces keeps ridgelines sharp. One band of the ring.
float peaks(vec2 p, float cell, uint st, float r0, float r1, float h0, float hs, float eMin, inout float best, inout float top) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.7 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float rc = length(ctr);
    float env = smoothstep(r0 * uDistance, r0 * uDistance + 1500.0, rc) * (1.0 - smoothstep(r1 * uDistance - 1500.0, r1 * uDistance, rc));
    env *= step(eMin, rnd(c, st, 9u));
    if (env <= 0.0) continue;
    float H = uHeight * (h0 + hs * rnd(c, st, 3u)) * (0.5 + 0.5 * env);
    float r = H * (1.7 + 0.3 * rnd(c, st, 4u));
    vec2 q = p - ctr;
    if (dot(q, q) > 6.0 * r * r) continue;
    float rot = 6.2831853 * rnd(c, st, 6u);
    float sd = 10.0 * rnd(c, st, 7u);
    float h = pyr(q, H, r, rot, 4, sd);
    for (int k = 0; k < 4; k++) {
      uint kk = 60u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.4 * (rnd(c, st, kk) - 0.5)) / 4.0 + 0.6;
      h = max(h, spur(q, H * (0.8 + 0.15 * rnd(c, st, kk + 1u)), 1.8 * r, a, (rnd(c, st, kk + 2u) - 0.5) * 0.8, 0.45 * H, 1.3));
    }
    vec2 toEye = -ctr / rc;
    float ae = atan(toEye.y, toEye.x);
    for (int k = 0; k < 3; k++) {
      uint kk = 20u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.3 * rnd(c, st, kk)) / 3.0;
      float Hs = H * (0.6 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (0.8 + 0.4 * rnd(c, st, kk + 2u));
      vec2 qs = q - d * vec2(cos(a), sin(a));
      h = max(h, pyr(qs, Hs, Hs * 1.7, rot + 1.7 * float(k), 3, sd + 1.0 + float(k)));
      for (int m = 0; m < 2; m++)
        h = max(h, spur(qs, Hs * 0.9, 2.2 * Hs, a + (float(m) - 0.5) * 2.4 + 0.5 * rnd(c, st, kk + 3u), (rnd(c, st, kk + 3u) - 0.5) * 0.6, 0.45 * Hs, 1.3));
    }
    for (int k = 0; k < 2; k++) {
      uint kk = 40u + uint(k) * 4u;
      float a = ae + (float(k) - 0.5) * 1.1 + 0.4 * (rnd(c, st, kk) - 0.5);
      float Hf = H * (0.35 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (1.4 + 0.5 * rnd(c, st, kk + 2u));
      h = max(h, pyr(q - d * vec2(cos(a), sin(a)), Hf, Hf * 2.2, rot + 0.9 * float(k), 3, sd + 5.0 + float(k)));
    }
    if (h > best) { best = h; top = H; }
  }
  return best;
}
float allPeaks(vec2 p, out float top) {
  float best = 0.0; top = 1.0;
  // three ranges in depth: the nearer lower and fewer, the farther taller; dominant peaks stand about 18 to 25 degrees up, the front ridges 6 to 9
  peaks(p, 3600.0, 110u, 4200.0, 7500.0, 550.0, 200.0, 0.1, best, top);
  peaks(p, 4800.0, 120u, 6500.0, 10500.0, 1100.0, 500.0, 0.08, best, top);
  peaks(p, 6200.0, 100u, 9500.0, 14500.0, 2300.0, 800.0, 0.1, best, top);
  return best;
}
// erosion gullies: per octave, scattered points each carry a sharp-crested stripe across the local slope (so crests run downhill); each octave's own
// slope adds to the one the next sees, so the gullies branch. Returns (height, d/dx, d/dz) for one octave, height in -1..1
vec3 gullyOct(vec2 p, vec2 slope, float wl, uint st) {
  float len = length(slope);
  vec2 perp = len > 1e-4 ? vec2(-slope.y, slope.x) / len : vec2(1.0, 0.0);
  float cs = 2.0 * wl, freq = 6.2831853 / wl;
  ivec2 ic = ivec2(floor(p / cs));
  float sv = 0.0, sw = 0.0; vec2 sd = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 pt = (vec2(c) + 0.5 + 0.8 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cs;
    vec2 q = p - pt;
    float w = exp(-dot(q, q) / (0.45 * cs * cs));
    float ph = dot(q, perp) * freq + 6.2831853 * rnd(c, st, 3u);
    float s = sin(ph);
    sv += w * (1.0 - 2.0 * abs(s));
    sd += w * (-2.0 * sign(s) * cos(ph) * freq) * perp;
    sw += w;
  }
  return vec3(sv, sd) / max(sw, 1e-4);
}
// three octaves (900, 420, 200 m), the finest dropped where the land's grid (rows 2.5% of the distance apart) could not show it
float gullies(vec2 p, vec2 slope, float R) {
  float h = 0.0;
  float wl = 900.0;
  for (int k = 0; k < 3; k++) {
    float fade = smoothstep(R * 0.04, R * 0.08, wl);
    float amp = 0.11 * uGullies * wl * fade;
    vec3 o = gullyOct(p, slope, wl, 200u + uint(k));
    h += amp * o.x;
    slope += amp * o.yz;
    wl *= sqrt(uDetail / 900.0);
  }
  return h;
}
// hills: one dome per cell, stretched along a random turn, 0.12 to 0.2 of its radius high, smooth-maxed with its neighbours
float hills(vec2 p, float cell, uint st) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  float acc = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.6 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float r = cell * (0.6 + 0.4 * rnd(c, st, 3u));
    float H = r * (0.15 + 0.1 * rnd(c, st, 4u));
    // seen from the eye a crest lies below the horizon by an angle that shrinks with distance: near swells under the view, far ones stacking up
    float Rc = length(ctr);
    float room = Rc * mix(-0.02, 0.045, smoothstep(0.0, 6000.0, Rc)) - knollAt(Rc, 1.0);
    H = min(H, max(room, 0.0)) * smoothstep(100.0, 250.0, Rc);
    float a = 3.14159 * rnd(c, st, 5u);
    vec2 q = p - ctr;
    q = vec2(dot(q, vec2(cos(a), sin(a))) / 1.25, dot(q, vec2(-sin(a), cos(a))) * 1.25);
    float d2 = dot(q, q) / (r * r);
    if (d2 >= 1.0 || H <= 0.0) continue;
    float t = 1.0 - d2;
    acc = smaxK(acc, H * t * t, 0.3 * H);
  }
  return acc;
}
// how far past the shore p lies (metres, negative on land): a broad tilt (low toward the north-east, high toward the range)
// bent by continental noise at three scales: the one coast, bays and headlands, and the sea is where this is above zero
float coast(vec2 p) {
  // no sea for now: the land is a plain ringed with mountains (the bay below is kept for when the sea comes back)
  return -1e4;
  float tilt = 0.95 * p.x - 380.0 - p.y * p.y / 3200.0;
  return tilt + 1400.0 * gn(p / 5200.0 + 5.0, 70u).x + 420.0 * gn(p / 1700.0, 71u).x + 90.0 * gn(p / 520.0, 72u).x;
}
// the crown: the ground falls from the eye's spot at once, convex: grade about 2% at 10 m, 10 to 12% by 100 to 200 m, then eases to a bowl
float knollAt(float R, float inland) {
  inland = min(1.0, inland * 8.0);
  float fall = 0.12 * (R - 55.0 * (1.0 - exp(-R / 55.0)));
  return -45.0 * (1.0 - exp(-fall / 45.0)) * inland;
}
float rawLand(vec2 p, float R, float inland) {
  float tame = (0.3 + 0.7 * inland) * (1.0 - 0.85 * smoothstep(0.0, 700.0, p.x));
  float lift = 36.0 * inland - 320.0 * smoothstep(30.0, 800.0, p.x);
  float knoll = knollAt(R, inland);
  // hills: cells grow with distance (300 m near, 900 m, 2.2 km by the foothills), each scale fading in and out
  float wA = 1.0 - smoothstep(500.0, 1400.0, R);
  float wB = smoothstep(400.0, 1000.0, R) * (1.0 - smoothstep(3000.0, 6000.0, R));
  float wC = smoothstep(2500.0, 5000.0, R);
  float hl = 0.0;
  if (wA > 0.0) hl += wA * hills(p, 520.0, 11u) * smoothstep(30.0, 300.0, R);
  if (wB > 0.0) hl += wB * hills(p, 1300.0, 12u);
  if (wC > 0.0) hl += wC * hills(p, 3000.0, 13u) * (1.0 + 0.4 * smoothstep(3000.0, 9000.0, p.y));
  hl *= tame * min(1.0, inland * 8.0);
  // peaks: coarse cells over the range's envelope, with a little gully detail fading toward the summit
  float top;
  float pk = allPeaks(p, top);
  float range = max(pk, 0.0) * inland;
  // gullies on the faces: the slope of the massifs, none on the flat plain, fading to clean summits
  if (pk > 20.0) {
    vec2 e = vec2(40.0, 0.0);
    float tp = 1.0;
    vec2 g = vec2(allPeaks(p + e.xy, tp) - allPeaks(p - e.xy, tp), allPeaks(p + e.yx, tp) - allPeaks(p - e.yx, tp)) / 80.0;
    float steep = smoothstep(0.08, 0.5, length(g));
    float clean = 1.0 - smoothstep(0.78, 0.98, pk / top);
    range += gullies(p, g, R) * steep * clean * smoothstep(20.0, 200.0, pk) * inland;
  }
  // for now the plain is flat and the mountains alone stand on it (the knoll, hills and tilt above are kept, unused)
  return range + 0.0 * (knoll + hl + lift);
}
float kept(float x, float f) { return 0.5 * (x + f + sqrt((x - f) * (x - f) + 100.0)); }
float terrainHeight(vec2 p) {
  float R = length(p);
  float d = coast(p);
  float inland = smoothstep(0.0, 1500.0, -d);
  float homeIn = smoothstep(0.0, 1500.0, -coast(vec2(0.0)));
  float home = rawLand(vec2(0.0), 0.0, homeIn);
  float land = rawLand(p, R, inland) - home;
  // no pools inland: the hollows are smoothly kept above the sea
  land = kept(land, SEA + 1.0 + 7.0 * inland) - kept(0.0, SEA + 1.0 + 7.0 * homeIn);
  float shore = smoothstep(-260.0, -8.0, d);
  float bed = SEA + 0.8 - 60.0 * (1.0 - exp(-max(d, 0.0) / 2000.0));
  return mix(land, bed, shore);
}
// matter from height and slope: (snow, rock, meadow) shares
vec3 matterAt(float h, float ny, vec2 p) {
  float deg = degrees(acos(clamp(ny, 0.0, 1.0)));
  float line = ${MATTER.snowLine.toFixed(1)} + 380.0 * gn(p / 1700.0, 60u).x;
  float high = smoothstep(line - 120.0, line + 320.0, h);
  float snow = high * (1.0 - smoothstep(${MATTER.snowSlope[0].toFixed(1)}, ${MATTER.snowSlope[1].toFixed(1)}, deg));
  float rock = max(smoothstep(${MATTER.rockSlope[0].toFixed(1)}, ${MATTER.rockSlope[1].toFixed(1)}, deg), smoothstep(${MATTER.greenTop[0].toFixed(1)}, ${MATTER.greenTop[1].toFixed(1)}, h)) * (1.0 - snow);
  // for now no snow, and rock is simply what stands above the plain (the mountains' shape is worked on alone)
  snow = 0.0; rock = smoothstep(20.0, 80.0, h);
  return vec3(snow, rock, max(0.0, 1.0 - snow - rock));
}
float radiusOfRow(float i) { return i < 0.5 ? 0.0 : min(FARR, FIRST * pow(GROWTH, i - 1.0)); }
float rowOfRadius(float R) { return R <= FIRST ? R / FIRST * 1.0 : min(1.0 + log(R / FIRST) / log(GROWTH), float(${ROWS - 1})); }
`
  );
  var VS = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;
  var FS = `#version 300 es
precision highp float; precision highp int;
${GLSL_TERRAIN}
out vec4 o;
void main() {
  float i = floor(gl_FragCoord.y), j = floor(gl_FragCoord.x);
  float R = radiusOfRow(i), a = j / AROUND * 6.2831853;
  vec2 p = R * vec2(cos(a), sin(a));
  float e = max(0.03, R * 0.0125);
  float h = terrainHeight(p);
  float hx = terrainHeight(p + vec2(e, 0.0)) - terrainHeight(p - vec2(e, 0.0));
  float hz = terrainHeight(p + vec2(0.0, e)) - terrainHeight(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e, -hz));
  o = vec4(h, n.x, n.z, matterAt(h, n.y, p).z);
}`;
  function compile(gl, vs, fs) {
    const make2 = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`terrain shader: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make2(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make2(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`terrain link: ${gl.getProgramInfoLog(p)}`);
    return p;
  }
  function terrain(gl) {
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("terrain needs float render targets");
    const program = compile(gl, VS, FS);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, AROUND2, ROWS);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.REPEAT],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let data2 = null;
    const build = () => {
      const was = gl.getParameter(gl.VIEWPORT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, AROUND2, ROWS);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.useProgram(program);
      gl.uniform1f(gl.getUniformLocation(program, "uLand"), landStream());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(was[0] ?? 0, was[1] ?? 0, was[2] ?? 0, was[3] ?? 0);
      data2 = null;
    };
    const read = () => {
      if (data2) return data2;
      const out = new Float32Array(AROUND2 * ROWS * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.readPixels(0, 0, AROUND2, ROWS, gl.RGBA, gl.FLOAT, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      data2 = out;
      return out;
    };
    const eyeHeight2 = () => read()[0] ?? 0;
    const treePlaces = (count) => {
      const d = read();
      const rs = radii();
      const pick2 = numberOf("trees");
      const out = [];
      const at3 = (i, j) => d[(i * AROUND2 + (j + AROUND2) % AROUND2) * 4] ?? 0;
      for (let tries = 0; out.length < count && tries < count * 60; tries++) {
        const i = 20 + Math.floor(pick2() * (ROWS - 120));
        const j = Math.floor(pick2() * AROUND2);
        const k = (i * AROUND2 + j) * 4;
        const ny = Math.sqrt(Math.max(0, 1 - (d[k + 1] ?? 0) ** 2 - (d[k + 2] ?? 0) ** 2));
        const hollow = (at3(i - 3, j) + at3(i + 3, j) + at3(i, j - 3) + at3(i, j + 3)) / 4 - at3(i, j);
        const R = rs[i] ?? 0;
        if ((d[k + 3] ?? 0) < 0.95 || ny < 0.94 || at3(i, j) < 1 || at3(i, j) > 700 || hollow < -2e-3 * R) continue;
        const a = j / AROUND2 * Math.PI * 2;
        out.push({ x: R * Math.cos(a), y: at3(i, j), z: R * Math.sin(a) });
      }
      return out;
    };
    return { texture, build, read, eyeHeight: eyeHeight2, treePlaces };
  }

  // src/phylomorph/terrain-debug.ts
  var W = 1400;
  var H = 1e3;
  var EYE_H = 560;
  var PLAN = 440;
  var FRAG = `#version 300 es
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
  function terrainDebug() {
    const hash2 = new URLSearchParams(location.hash.slice(1));
    if (!location.hash.startsWith("#terrain")) return false;
    setWorld(Number(hash2.get("world") ?? 0));
    document.body.replaceChildren();
    document.body.style.cssText = "margin:0;background:#111";
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px`;
    document.body.append(canvas);
    const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true });
    const field2 = terrain(gl);
    const t02 = performance.now();
    field2.build();
    field2.read();
    const ms = performance.now() - t02;
    window.field = field2;
    const prog = compile(
      gl,
      "#version 300 es\nvoid main(){gl_Position=vec4(float((gl_VertexID<<1)&2)*2.0-1.0,float(gl_VertexID&2)*2.0-1.0,0.0,1.0);}",
      FRAG
    );
    gl.useProgram(prog);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field2.texture);
    gl.uniform1i(gl.getUniformLocation(prog, "uTex"), 0);
    gl.uniform1f(gl.getUniformLocation(prog, "uLand"), 0);
    gl.uniform1f(gl.getUniformLocation(prog, "uTurn"), Number(hash2.get("turn") ?? 0) * Math.PI / 180);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const over = document.createElement("canvas");
    over.width = W - PLAN;
    over.height = PLAN;
    over.style.cssText = `position:fixed;left:${PLAN}px;top:${H - PLAN}px`;
    document.body.append(over);
    const g = over.getContext("2d");
    g.fillStyle = "#14141a";
    g.fillRect(0, 0, over.width, over.height);
    const data2 = field2.read();
    const rs = radii();
    const top = 4600;
    const from = 6e3;
    const sx = over.width / (FAR2 - from);
    const sy = (over.height - 24) / top;
    for (const [bearing, colour] of [
      [Math.PI / 2, "#8fd36a"],
      [Math.PI / 2 + 0.55, "#f0b060"],
      [Math.PI / 2 - 0.55, "#70b0f0"]
    ]) {
      const j = Math.round(bearing / (Math.PI * 2) * AROUND2 % AROUND2);
      g.strokeStyle = colour;
      g.beginPath();
      rs.forEach((R, i) => {
        const h = Math.max(data2[(i * AROUND2 + j) * 4] ?? 0, SEA);
        const x = (R - from) * sx;
        const y = over.height - 8 - (h + 14) * sy;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke();
    }
    g.fillStyle = "#ccc";
    g.font = "12px sans-serif";
    g.fillText(
      `profiles from the eye: south (green), 31 deg east of south (orange), 31 deg west (blue). 6-${FAR2 / 1e3} km by 0-${top} m, height x${sx * 1e3 / (sy * 1e3) | 0 || 1}`,
      6,
      14
    );
    g.fillText(`world ${hash2.get("world") ?? 0}: field built and read back in ${ms.toFixed(0)} ms`, 6, 30);
    document.title = "terrain ready";
    throw new Error("terrain view: the page stops here");
  }
  terrainDebug();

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
  function scene(canvas, o = {}) {
    const cv = canvas;
    const clock2 = o.clock ?? (() => performance.now());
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
      const page3 = worldToPage(th.local, th.view);
      th.lazy = { local: th.local, key, page: page3 };
      return page3;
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
      const view2 = cam ? projection(cam, f) : void 0;
      const theView = cam && view2 ? cameraView(cam, f) : null;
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
        const pk = `${view2?.key ?? ""}|${zm.target}|${zm.depth}|${zm.centre}|${zm.Z}|${zm.k}|${th.xf.x},${th.xf.y},${th.xf.s}|${th.depth}`;
        if (!(th.pageFrom && th.pageFrom.local === th.local && th.pageFrom.key === pk)) {
          th.pageFrom = { local: th.local, key: pk };
          th.page = th.local.flatMap((d) => {
            const w = view2 && d.z !== void 0 ? [d.x, d.y, d.z] : void 0;
            if (w && view2) {
              const q2 = view2.project(w);
              const px = view2.size(w);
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
        if (m && view2 && (m.release ?? 0) < 1) {
          const sk = th.seenFrom;
          const w = sk && sk.key === view2.key && sk.pos === m.pos && sk.nrm === m.nrm && sk.tri === m.tri ? sk.out : seen2(view2, m.pos, m.nrm, m.tri);
          th.seenFrom = { key: view2.key, pos: m.pos, nrm: m.nrm, tri: m.tri, out: w };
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
          const add2 = th.world && theView ? worldToPage(pd.out, theView) : pd.out;
          fl.drops = fl.drops.length ? fl.drops.concat(add2) : add2;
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
        const step2 = f.still ? 1 : Math.min(1, dt * 8);
        s2.shown += (want - s2.shown) * (dt <= 0 ? 1 : step2);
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
      const eye2 = inputs.eye;
      const k = `${sun2.map((c) => c.toFixed(4))}|${moon?.map((c) => c.toFixed(4))}|${eye2.at}|${eye2.up}`;
      if (!lit || lit.k !== k) {
        const sky = moon && moonSky(sun2, moon);
        lit = { k, r: exposureFromAir(sun2, lightFromAir(sun2, sky, eye2), sky ? phaseLevel(sky) : 1, eye2), sky };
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
        const moonAt3 = a.moon ? value(a.moon, f) : void 0;
        const rad = a.land ? radianceAt(sun2, moonAt3) : void 0;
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
        if (render(clock2(), dt)) dirty = true;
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
      sit(el, t, place2) {
        const th = find(t);
        if (!th) throw new Error("sit: that thing is not in this scene");
        const earlier = sat.findIndex((a) => a.el === el);
        if (earlier >= 0) sat.splice(earlier, 1)[0]?.detach();
        const oldStyle = el.getAttribute("style");
        const oldHidden = el.getAttribute("aria-hidden");
        const oldTab = el.getAttribute("tabindex");
        const attached = new AbortController();
        const options = { signal: attached.signal };
        let observer;
        const button = el instanceof HTMLButtonElement;
        el.style.position = "absolute";
        el.style.left = "0";
        el.style.top = "0";
        el.style.whiteSpace = "nowrap";
        const keep = el.style.fontSize;
        el.style.fontSize = "100px";
        const perPx = Math.max(0.01, el.scrollWidth / 100);
        el.style.fontSize = keep;
        if (button) {
          el.style.pointerEvents = "none";
          el.addEventListener(
            "focus",
            () => {
              th.want.focus = el.matches(":focus-visible") ? 1 : 0;
              wake();
            },
            options
          );
          const ARIA = ["aria-pressed", "aria-selected", "aria-checked"];
          const readSelected = () => {
            th.want.selected = ARIA.some((k) => el.getAttribute(k) === "true") ? 1 : 0;
            wake();
          };
          readSelected();
          observer = new MutationObserver(readSelected);
          observer.observe(el, {
            attributes: true,
            attributeFilter: ARIA
          });
          el.addEventListener(
            "blur",
            () => {
              th.want.focus = 0;
              th.want.press = 0;
              wake();
            },
            options
          );
          el.addEventListener(
            "keydown",
            (e) => {
              if (e.key === "Enter" || e.key === " ") {
                th.want.press = 1;
                wake();
              }
            },
            options
          );
          el.addEventListener(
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
            if (previous === null) el.removeAttribute(name);
            else el.setAttribute(name, previous);
          }
        };
        sat.push({ el, th, place: place2, button, perPx, named: false, shown: 0, detach });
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

  // src/ink/movers.ts
  function breath(pace) {
    const hold2 = pace.holdMs ?? 0;
    const P = pace.inMs + hold2 + pace.outMs;
    const within = (t) => (t % P + P) % P;
    const inhale = (t) => clamp01(within(t) / pace.inMs);
    const exhale = (t) => clamp01((within(t) - pace.inMs - hold2) / pace.outMs);
    return {
      expansion: (t) => cosEase(inhale(t)) * (1 - cosEase(exhale(t))),
      phase: (t) => within(t) / P,
      inhale,
      exhale,
      count: (t) => Math.floor(t / P),
      periodMs: P
    };
  }

  // src/studio/sky.ts
  function rgb(hex4) {
    const h = hex4.trim().replace("#", "");
    const f = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6);
    const n = Number.parseInt(f, 16);
    return Number.isFinite(n) ? [n >> 16 & 255, n >> 8 & 255, n & 255] : [0, 0, 0];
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

  // src/phylomorph/sky.ts
  var DAY = {
    sky1: rgb("#3f7cc2"),
    sky2: rgb("#b8d9f0"),
    hills: [rgb("#86a56c"), rgb("#62875a"), rgb("#4a6d43")],
    sun: rgb("#fff0c4")
  };

  // src/phylomorph/lighting.ts
  var FIXED = {
    Behind: [0, 0, -1],
    "In front": [0, 0, 1],
    Left: [-0.97, 0, -0.2],
    Right: [0.97, 0, -0.2],
    Above: [0, 0.97, -0.2],
    Below: [0, -0.97, -0.2],
    "Upper left": [-0.69, 0.69, -0.2],
    "Upper right": [0.69, 0.69, -0.2]
  };
  var DIRECTIONS = Object.keys(FIXED);
  var LIGHTS2 = {
    Land: ["Moving", "Day", "Dusk", "Night"],
    Space: ["Moving", ...DIRECTIONS],
    Studio: ["Moving", ...DIRECTIONS]
  };
  var SKY = {
    Day: { top: rgb("#3f7cc2"), horizon: rgb("#b8d9f0") },
    Dusk: { top: rgb("#4a1530"), horizon: rgb("#e4572e") },
    Night: { top: rgb("#02040a"), horizon: rgb("#0a0f1e") }
  };
  var HORIZON_AT = 0.555;

  // src/phylomorph/studies/study.ts
  var reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function demo(id, build, options = {}) {
    const view2 = document.getElementById(id);
    if (!(view2 instanceof HTMLCanvasElement)) throw new Error(`Missing example ${id}`);
    const s = scene(view2, { maxDpr: 2, ...options });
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
  var ICONS = {
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    overview: "M3 14c0-2.5 4-4.5 9-4.5s9 2 9 4.5-4 4.5-9 4.5-9-2-9-4.5zM8 9l4-5 4 5",
    sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
    weather: "M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5a4.8 4.8 0 0 1 .5 9.5zM3 21h3M9 21h3",
    clouds: "M6 16a3.5 3.5 0 0 1-.4-7A5 5 0 0 1 15.500 7.5 4.200 4.200 0 0 1 16.500 16zM8 20h8",
    moon: "M20 13.5A8.5 8.5 0 1 1 10.5 4a6.7 6.7 0 0 0 9.5 9.5z",
    latitude: "M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M4 12h3M17 12h3",
    compression: "M3 12h7M7 8l3 4-3 4M21 12h-7M17 8l-3 4 3 4M12 5v14",
    reset: "M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5",
    full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
    exit: "M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5",
    about: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5",
    copy: "M9 9h11v11H9zM5 15V4h11",
    world: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"
  };
  var REGISTRY = {
    eye: { icon: "eye", label: "Eye" },
    overview: { icon: "overview", label: "Overview" },
    sun: { icon: "sun", label: "Sun" },
    weather: { icon: "weather", label: "Weather" },
    clouds: { icon: "clouds", label: "Clouds" },
    moon: { icon: "moon", label: "Moon age" },
    latitude: { icon: "latitude", label: "Moon latitude" },
    compression: { icon: "compression", label: "Compression" },
    reset: { icon: "reset", label: "Reset" },
    full: { icon: "full", label: "Full screen" },
    about: { icon: "about", label: "About" },
    copy: { icon: "copy", label: "Copy" },
    world: { icon: "world", label: "World" }
  };
  var registered = (name) => {
    const r = REGISTRY[name];
    if (!r) throw new Error(`No icon registered for "${name}"`);
    return r;
  };
  var svg = (icon) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  function node(tag, cls = "", parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== void 0) e.textContent = text;
    parent?.append(e);
    return e;
  }
  function hold(b, act) {
    let wait = 0;
    let every = 0;
    const stop = () => {
      clearTimeout(wait);
      clearInterval(every);
    };
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      navigator.vibrate?.(6);
      act();
      wait = window.setTimeout(() => {
        every = window.setInterval(act, 70);
      }, 420);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, stop);
    b.addEventListener("click", (e) => {
      if (e.detail === 0) act();
    });
  }
  function ribbon(into, spec, get, put, label) {
    const cycle2 = spec.cycle ?? 1;
    const cv = node("canvas", "ribbon", into);
    cv.setAttribute("role", "slider");
    cv.setAttribute("aria-label", registered(spec.name).label);
    const PER = 520;
    const draw = () => {
      const dpr = devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w) return;
      if (cv.width !== Math.round(w * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const c = cv.getContext("2d");
      if (!c) return;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const v = get();
      const style = getComputedStyle(cv);
      const ink = style.getPropertyValue("--text") || "#ece7db";
      const gold = style.getPropertyValue("--gold") || "#f2c45e";
      const n = 24;
      const at3 = v / cycle2;
      const first = Math.floor(at3 - w / 2 / PER - 1);
      c.textAlign = "center";
      c.font = "13px system-ui, sans-serif";
      c.fillStyle = ink;
      c.strokeStyle = ink;
      for (let k = first * n; k <= (at3 + w / 2 / PER + 1) * n; k++) {
        const x = w / 2 + (k / n - at3) * PER;
        if (x < -30 || x > w + 30) continue;
        const major = k % 3 === 0;
        c.globalAlpha = major ? 0.9 : 0.45;
        c.beginPath();
        c.moveTo(x, h - 4);
        c.lineTo(x, h - (major ? 20 : 12));
        c.stroke();
        if (major) c.fillText(label((k / n % 1 + 1) % 1 * cycle2), x, h - 26);
      }
      c.globalCompositeOperation = "destination-out";
      const fade = c.createLinearGradient(0, 0, w, 0);
      const edge = Math.min(0.3, 60 / w);
      fade.addColorStop(0, "rgba(0,0,0,1)");
      fade.addColorStop(edge, "rgba(0,0,0,0)");
      fade.addColorStop(1 - edge, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,1)");
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.strokeStyle = gold;
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(w / 2, 4);
      c.lineTo(w / 2, h - 2);
      c.stroke();
    };
    let glide = 0;
    let drag;
    cv.addEventListener("pointerdown", (e) => {
      cancelAnimationFrame(glide);
      cv.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, v: get(), last: e.clientX, at: performance.now(), speed: 0 };
    });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const now = performance.now();
      const dt = Math.max(1, now - drag.at);
      drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / PER / dt);
      drag.last = e.clientX;
      drag.at = now;
      put(drag.v - (e.clientX - drag.x) / PER * cycle2);
    });
    const lift = () => {
      const d = drag;
      drag = void 0;
      if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-5) return;
      let speed = d.speed * cycle2;
      let t = performance.now();
      const go = (now) => {
        const dt = now - t;
        t = now;
        put(get() + speed * dt);
        speed *= Math.exp(-dt / 320);
        if (Math.abs(speed) > 2e-6) glide = requestAnimationFrame(go);
      };
      glide = requestAnimationFrame(go);
    };
    cv.addEventListener("pointerup", lift);
    cv.addEventListener("pointercancel", () => {
      drag = void 0;
    });
    return draw;
  }
  function page(o) {
    const app = document.getElementById("app");
    if (!app) throw new Error("Missing #app");
    let current = o.view;
    const top = node("div", "top left", app);
    const acts = node("div", "top right", app);
    const panel = node("div", "panel", app);
    panel.hidden = true;
    const bar = node("div", "bar", app);
    const dock = node("div", "dock", bar);
    let opened = "";
    let drawn2 = () => void 0;
    const entries = [];
    const icon = (parent, name, cls = "icon") => {
      const r = registered(name);
      const b = node("button", cls, parent);
      b.type = "button";
      b.setAttribute("aria-label", r.label);
      b.innerHTML = svg(r.icon);
      return b;
    };
    const close = () => {
      opened = "";
      panel.hidden = true;
      panel.replaceChildren();
      for (const b of document.querySelectorAll("#app .on")) b.classList.remove("on");
    };
    const open = (name, button, fill) => {
      const was = opened;
      close();
      if (was === name) return;
      opened = name;
      button.classList.add("on");
      panel.hidden = false;
      fill(panel)?.();
    };
    const views = node("div", "segment", top);
    const viewButtons = o.views.map((name) => {
      const b = icon(views, name, "icon word");
      node("span", "", b, registered(name).label);
      b.addEventListener("click", () => select(name));
      return [name, b];
    });
    const select = (name) => {
      if (name === current) return;
      const was = current;
      current = name;
      show();
      o.change(name, was);
    };
    const show = () => {
      for (const [n, b] of viewButtons) b.setAttribute("aria-pressed", String(n === current));
      for (const v of document.querySelectorAll("#app [data-view]"))
        v.hidden = v.dataset["view"] !== current;
      for (const e of entries) e.button.hidden = !e.spec.views.includes(current);
      const own = entries.find((e) => e.spec.name === opened);
      if (own?.button.hidden) close();
    };
    const refit = () => o.redraw?.();
    window.visualViewport?.addEventListener("resize", refit);
    window.addEventListener("orientationchange", refit);
    window.addEventListener("pageshow", refit);
    new ResizeObserver(refit).observe(document.documentElement);
    const reset = icon(acts, "reset");
    hold(reset, () => o.reset(current));
    if (document.fullscreenEnabled) {
      const full = icon(acts, "full");
      const flip = () => {
        const on = document.fullscreenElement !== null;
        full.innerHTML = svg(on ? "exit" : "full");
        full.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
      };
      full.addEventListener("click", () => {
        void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch((e) => {
          const why = `full screen refused (${e}); the page stays as it was`;
          errors.push(why);
        });
      });
      document.addEventListener("fullscreenchange", flip);
    }
    const about = icon(acts, "about");
    about.addEventListener(
      "click",
      () => open("about", about, (into) => {
        into.classList.add("text");
        const body = node("div", "about", into);
        body.innerHTML = o.about;
        const row = node("div", "row", into);
        node("strong", "", row, "Diagnostics");
        const done = node("span", "done", row);
        const copy = icon(row, "copy");
        const text = node("textarea", "diag", into);
        text.readOnly = true;
        text.spellcheck = false;
        text.value = o.report(o.diagnostics());
        copy.addEventListener("click", () => {
          void o.copy(text.value, text).then((ok) => {
            done.textContent = ok ? "Copied" : "Select the text and copy";
          });
        });
        return void 0;
      })
    );
    const pose = o.pose;
    if (pose) {
      const end = node("div", "pose", bar);
      const wrap3 = (inner) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
      const compass = node("button", "icon", end);
      compass.type = "button";
      compass.setAttribute("aria-label", "Face north");
      const tilt = node("button", "icon", end);
      tilt.type = "button";
      tilt.setAttribute("aria-label", "Level");
      let last2 = "";
      drawn2 = () => {
        const p = pose.get();
        const key = `${p.turn.toFixed(1)}|${p.tilt.toFixed(1)}|${current}`;
        if (key === last2) return;
        last2 = key;
        compass.innerHTML = wrap3(
          `<g transform="rotate(${p.turn.toFixed(1)} 12 12)"><circle cx="12" cy="12" r="9"/><path d="M12 1.5L8.6 7.2H15.4Z" fill="currentColor" stroke-width="1"/><path d="M21 12h-2.2M12 21v-2.2M3 12h2.2" stroke-width="1.7"/><text x="12" y="16.4" text-anchor="middle" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">N</text></g>`
        );
        tilt.hidden = current !== "eye";
        tilt.innerHTML = wrap3(
          `<path d="M2.5 12H21.5" opacity="0.55"/><path d="M5 12H19" stroke-width="3" transform="rotate(${(-p.tilt).toFixed(1)} 5 12)" stroke="var(--gold)"/><circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"/>`
        );
      };
      const eases = { turn: 0, tilt: 0 };
      const toward = (turn2, level) => {
        const own = turn2 === void 0 ? "tilt" : "turn";
        cancelAnimationFrame(eases[own]);
        const from = pose.get();
        const dTurn = turn2 === void 0 ? 0 : ((turn2 - from.turn + 540) % 360 + 360) % 360 - 180;
        const dTilt = level ? -from.tilt : 0;
        if (reduced.matches) {
          pose.set(turn2, level ? 0 : void 0);
          return;
        }
        const t02 = performance.now();
        const go = (now) => {
          const u = Math.min(1, (now - t02) / 300);
          const k = u * u * (3 - 2 * u);
          pose.set(turn2 === void 0 ? void 0 : from.turn + dTurn * k, level ? from.tilt + dTilt * k : void 0);
          if (u < 1) eases[own] = requestAnimationFrame(go);
          else pose.set(turn2 ?? void 0, level ? 0 : void 0);
        };
        eases[own] = requestAnimationFrame(go);
      };
      compass.addEventListener("click", () => toward(0, false));
      tilt.addEventListener("click", () => toward(void 0, true));
    }
    app.addEventListener("pointerdown", (e) => {
      if (opened && e.target instanceof HTMLCanvasElement && !e.target.classList.contains("ribbon")) close();
    });
    const control = (spec) => {
      const r = registered(spec.name);
      const entry = { spec, button: icon(dock, spec.name), refresh: () => void 0, v: spec.value };
      const words = (v) => spec.show?.(v) ?? (Array.isArray(spec.steps) ? spec.steps[Math.round(v)] ?? "" : String(Number(v.toFixed(3))));
      const put = (v) => {
        const range = Array.isArray(spec.steps) ? { min: 0, max: spec.steps.length - 1, step: 1 } : spec.steps;
        let next = spec.cycle ? v : Math.min(range.max, Math.max(range.min, v));
        if (Array.isArray(spec.steps)) next = (Math.round(v) % (range.max + 1) + range.max + 1) % (range.max + 1);
        entry.v = next;
        spec.set(next);
        entry.refresh();
      };
      const stepBy = (dir) => {
        const step2 = Array.isArray(spec.steps) ? 1 : spec.steps.step;
        put(Math.round((entry.v + dir * step2) / step2) * step2);
      };
      entries.push(entry);
      show();
      entry.button.addEventListener(
        "click",
        () => open(spec.name, entry.button, (into) => {
          into.classList.remove("text");
          const head2 = node("div", "row", into);
          node("strong", "", head2, r.label);
          const value = node("output", "", head2);
          const line = node("div", "row", into);
          const back2 = node("button", "step", line, "‹");
          back2.type = "button";
          back2.setAttribute("aria-label", `${r.label} one step back`);
          let draw;
          if (spec.cycle)
            draw = ribbon(
              line,
              spec,
              () => entry.v,
              put,
              (at3) => words(at3)
            );
          else if (!Array.isArray(spec.steps)) {
            const input = node("input", spec.typed ? "typed" : "range", line);
            input.type = spec.typed ? "number" : "range";
            input.min = String(spec.steps.min);
            input.max = String(spec.steps.max);
            input.step = String(spec.steps.step);
            input.setAttribute("aria-label", r.label);
            if (spec.typed) input.addEventListener("change", () => put(Math.round(input.valueAsNumber) || 0));
            else input.addEventListener("input", () => put(input.valueAsNumber));
            draw = () => {
              input.value = String(entry.v);
            };
          } else node("span", "choice", line);
          const fwd = node("button", "step", line, "›");
          fwd.type = "button";
          fwd.setAttribute("aria-label", `${r.label} one step on`);
          hold(back2, () => stepBy(-1));
          hold(fwd, () => stepBy(1));
          entry.refresh = () => {
            value.textContent = words(entry.v);
            const c = line.querySelector(".choice");
            if (c) c.textContent = words(entry.v);
            draw?.();
          };
          entry.refresh();
          return () => requestAnimationFrame(() => entry.refresh());
        })
      );
      return { value: () => entry.v, set: put };
    };
    show();
    return { control, view: () => current, drawn: drawn2 };
  }

  // src/phylomorph/home-kit.ts
  var green = hex("#8fb07c");
  var page2 = breath({ inMs: 3e3, outMs: 3e3 });
  var stage = {
    light: "Moving",
    ground: "Land",
    scenes: [],
    aims: []
  };
  var sunWay = (phase) => {
    const a = TAU * phase;
    if (stage.ground !== "Land") return [0.9 * Math.sin(a), 0.55 * Math.sin(a), Math.cos(a)];
    const [c, n] = [Math.cos(a), Math.sin(a)];
    return [0.6 * c, n, 0.8 * c];
  };
  var FOV_TAN = Math.tan(30 * Math.PI / 180);
  var PITCH = Math.atan((2 * HORIZON_AT - 1) * FOV_TAN);

  // src/phylomorph/field.ts
  var field;
  var data;
  function buildField() {
    const t02 = performance.now();
    if (!field) {
      const gl = document.createElement("canvas").getContext("webgl2", { preserveDrawingBuffer: true });
      if (!gl) throw new Error("the land needs WebGL2");
      field = terrain(gl);
    }
    field.build();
    data = field.read();
    return performance.now() - t02;
  }
  function fieldData() {
    if (!data) buildField();
    return data;
  }
  var rowOf = (R) => R <= FIRST ? R / FIRST : Math.min(ROWS - 1, 1 + Math.log(R / FIRST) / Math.log(GROWTH));
  function sampleAt(R, a, k) {
    const d = fieldData();
    const r = rowOf(Math.min(R, FAR2));
    const i0 = Math.min(ROWS - 2, Math.floor(r));
    const fr = r - i0;
    let c = a / (Math.PI * 2) * AROUND2 % AROUND2;
    if (c < 0) c += AROUND2;
    const j0 = Math.floor(c);
    const fc = c - j0;
    const j1 = (j0 + 1) % AROUND2;
    const t = (i, j) => d[(i * AROUND2 + j) * 4 + k] ?? 0;
    const lo = t(i0, j0) * (1 - fc) + t(i0, j1) * fc;
    const hi = t(i0 + 1, j0) * (1 - fc) + t(i0 + 1, j1) * fc;
    return lo * (1 - fr) + hi * fr;
  }
  var readHeight = (R, a) => sampleAt(R, a, 0);
  function slopeDeg(R, a) {
    const nx = sampleAt(R, a, 1);
    const nz = sampleAt(R, a, 2);
    return Math.acos(Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz))) * 180 / Math.PI;
  }
  var step = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function matter(R, a) {
    const h = readHeight(R, a);
    const da = Math.PI * 2 / AROUND2 * 2;
    let deg = 0;
    for (const [fa, fr] of [
      [0, 1],
      [-1, 1],
      [1, 1],
      [0, 0.9],
      [0, 1.1],
      [-2, 1],
      [2, 1]
    ])
      deg += slopeDeg(R * fr, a + fa * da) / 7;
    const high = step(MATTER.snowLine - 120, MATTER.snowLine + 320, h);
    const snow = high * (1 - step(MATTER.snowSlope[0], MATTER.snowSlope[1], deg));
    const rock = Math.max(step(MATTER.rockSlope[0], MATTER.rockSlope[1], deg), step(MATTER.greenTop[0], MATTER.greenTop[1], h)) * (1 - snow);
    return { snow, rock };
  }

  // src/phylomorph/land.ts
  var FAR3 = HORIZON;
  var GROWTH2 = 1.05;
  var AROUND3 = 1440;
  var STEP_FROM = 2400;
  var STEP = 110;
  var RIM = 0.5;
  var smooth4 = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  var SEA2 = -90;
  function shoreAt(R, a) {
    const h = readHeight(R, a) - (SEA2 + 14);
    const beach = smooth4(-15.5, -13.5, h) * (1 - smooth4(-11, -8, h));
    return { beach, shallow: smooth4(-18, -14.5, h) * (1 - smooth4(-12, -9, h)), wet: 1 - smooth4(-14, -11, h) };
  }
  var MEADOW = hex("#8fa650");
  var EARTH = hex("#7b6643");
  var mix2 = (a, b, k) => a.map((v, i) => v + ((b[i] ?? v) - v) * k);
  function steepNear(R, a) {
    const da = Math.PI * 2 / AROUND3 * 2;
    let m = 0;
    for (const fr of [0.93, 0.97, 1, 1.03, 1.07])
      for (const fa of [-1, 0, 1]) m = Math.max(m, slopeDeg(R * fr, a + fa * da));
    return m;
  }
  function colourAt(R, a = 0) {
    const plain = MEADOW;
    const sea = shoreAt(R, a);
    const meadow = MEADOW;
    const share = smooth4(20, 140, R) * (1 - smooth4(2500, 7e3, R)) * 0.9;
    const hill = 1 - smooth4(40, 200, readHeight(R, a));
    const high = readHeight(R, a);
    const m = matter(R, a);
    const range = Math.max(smooth4(150, 600, high), smooth4(14, 30, steepNear(R, a)));
    const snow = m.snow;
    const forest = mix2(FOREST, FOREST_FAR, smooth4(2500, 12e3, R));
    const slope = mix2(mix2(forest, ROCK, Math.max(m.rock, smooth4(900, 1900, high))), SNOW, snow);
    const far = mix2(MEADOW, ROCK, smooth4(20, 80, high)) ?? mix2(mix2(plain, meadow, share * hill), slope, range);
    const near = 1 - smooth4(8, 22, R);
    if (near <= 0) return seaColour(far, sea);
    let c = MEADOW;
    c = mix2(c, EARTH, 1 - smooth4(0.7, 1.5, R));
    return seaColour(mix2(far, c, near), sea);
  }
  var SAND = hex("#d0c6a0");
  var TEAL = hex("#2f6f78");
  var GREYBLUE = hex("#8fa8c0");
  var FOREST = hex("#33432f");
  var FOREST_FAR = hex("#58783f");
  var ROCK = hex("#8a8a8a");
  var SNOW = hex("#eef0f4");
  var BEDDARK = hex("#3f6a66");
  function seaColour(c, shore) {
    return mix2(mix2(c, BEDDARK, shore.wet), SAND, Math.max(shore.beach * 0.9, shore.shallow * 0.8));
  }
  var waterColour = (R) => mix2(TEAL, GREYBLUE, smooth4(300, 14e3, R));
  function landHeights(size2 = 160, extent = FAR3) {
    const data2 = new Float32Array(size2 * size2);
    for (let j = 0; j < size2; j++)
      for (let i = 0; i < size2; i++) {
        const x = (i + 0.5) / size2 * 2 * extent - extent;
        const z = (j + 0.5) / size2 * 2 * extent - extent;
        data2[j * size2 + i] = readHeight(Math.hypot(x, z), Math.atan2(z, x));
      }
    return { size: size2, extent, data: data2 };
  }
  var PLANET2 = 6371e3;
  var RISE = [0.6, 0.8];
  var SET = [-0.6, -0.8];
  function horizonToward(x, y, z, dx, dz) {
    let best = -Math.sqrt(2 * Math.max(y, 0) / PLANET2);
    for (let r = 4; r < FAR3; r *= 1.08) {
      const px = x + dx * r;
      const pz = z + dz * r;
      const h = readHeight(Math.hypot(px, pz), Math.atan2(pz, px));
      best = Math.max(best, Math.atan2(h - y - r * r / (2 * PLANET2), r));
    }
    return best;
  }
  var horizonAt = (x, y, z) => [
    horizonToward(x, y, z, ...RISE),
    horizonToward(x, y, z, ...SET)
  ];
  var worldKept;
  var worldAt = "";
  function rebuildWorld() {
    const ms = buildField();
    worldKept = void 0;
    valleyKept = void 0;
    return ms;
  }
  function landWorld(radii2, tri, ex, ez) {
    const key = `${ex},${ez}`;
    if (worldKept && worldAt === key) return worldKept;
    const rows = radii2.length;
    const pos = new Float32Array(rows * AROUND3 * 3);
    radii2.forEach((R, i) => {
      for (let j = 0; j < AROUND3; j++) {
        const a = j / AROUND3 * Math.PI * 2;
        const x = ex + R * Math.cos(a);
        const z = ez + R * Math.sin(a);
        pos.set([x, readHeight(Math.hypot(x, z), Math.atan2(z, x)), z], (i * AROUND3 + j) * 3);
      }
    });
    const nrm = normals(pos, tri, AROUND3);
    const RS = 3;
    const CS = 5;
    const ri = [.../* @__PURE__ */ new Set([...Array.from({ length: Math.ceil(rows / RS) }, (_, k) => k * RS), rows - 1])];
    const cn = AROUND3 / CS;
    const coarse = new Float32Array(ri.length * cn * 2);
    ri.forEach((i, ci) => {
      for (let cj = 0; cj < cn; cj++) {
        const k = (i * AROUND3 + cj * CS) * 3;
        coarse.set(horizonAt(pos[k] ?? 0, pos[k + 1] ?? 0, pos[k + 2] ?? 0), (ci * cn + cj) * 2);
      }
    });
    const horizon = new Float32Array(rows * AROUND3 * 2);
    let c0 = 0;
    for (let i = 0; i < rows; i++) {
      while (c0 < ri.length - 2 && (ri[c0 + 1] ?? 0) <= i) c0++;
      const ra = ri[c0] ?? 0;
      const rb = ri[c0 + 1] ?? ra;
      const fr = rb === ra ? 0 : Math.min(1, (i - ra) / (rb - ra));
      for (let j = 0; j < AROUND3; j++) {
        const u = j / CS;
        const j0 = Math.floor(u) % cn;
        const j1 = (j0 + 1) % cn;
        const fj = u - Math.floor(u);
        for (let k = 0; k < 2; k++) {
          const at3 = (c, jj) => coarse[(c * cn + jj) * 2 + k] ?? 0;
          const lo = at3(c0, j0) * (1 - fj) + at3(c0, j1) * fj;
          const hi = at3(c0 + 1, j0) * (1 - fj) + at3(c0 + 1, j1) * fj;
          horizon[(i * AROUND3 + j) * 2 + k] = lo * (1 - fr) + hi * fr;
        }
      }
    }
    worldAt = key;
    worldKept = { pos, nrm, horizon };
    return worldKept;
  }
  var realOf = (r) => r >= COMPRESSION_RADIUS ? FAR3 : Math.min(FAR3, COMPRESSION_SCALE * (Math.exp(r / COMPRESSION_SCALE) - 1));
  function waterAt(t, eye2) {
    const wide = 1600;
    const radii2 = [];
    for (let R = 90; R < FAR3; R *= 1.02) radii2.push(R);
    radii2.push(FAR3);
    const atPolar = (i, j) => [radii2[i] ?? FAR3, j / wide * Math.PI * 2];
    const at3 = (i, j) => {
      const [R, a] = atPolar(i, j);
      return [R * Math.cos(a), R * Math.sin(a)];
    };
    const wetAt = (i, j) => readHeight(...atPolar(i, j % wide)) < SEA2;
    const index = /* @__PURE__ */ new Map();
    const pts = [];
    const take = (i, j) => {
      const key = i * wide + j % wide;
      let v = index.get(key);
      if (v === void 0) {
        v = pts.length / 3;
        index.set(key, v);
        pts.push(i, j % wide, 0);
      }
      return v;
    };
    const tri = [];
    for (let i = 0; i < radii2.length - 1; i++)
      for (let j = 0; j < wide; j++)
        if (wetAt(i, j) || wetAt(i, j + 1) || wetAt(i + 1, j) || wetAt(i + 1, j + 1)) {
          const a = take(i, j);
          const b = take(i, j + 1);
          const c = take(i + 1, j);
          const d = take(i + 1, j + 1);
          tri.push(a, c, b, b, c, d);
        }
    const n = pts.length / 3;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const colour = new Float32Array(n * 3);
    const wpos = new Float32Array(n * 3);
    const hz = new Float32Array(n * 2);
    const seen2 = /* @__PURE__ */ new Map();
    for (let v = 0; v < n; v++) {
      const i = pts[v * 3] ?? 0;
      const j = pts[v * 3 + 1] ?? 0;
      const R = radii2[i] ?? FAR3;
      let [x, z] = at3(i, j);
      if (!wetAt(i, j)) {
        const h0 = readHeight(...atPolar(i, j % wide));
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ]) {
          const ni = i + di;
          const nj = (j + dj + wide) % wide;
          if (ni < 0 || ni >= radii2.length || !wetAt(ni, nj)) continue;
          const h1 = readHeight(...atPolar(ni, nj));
          const f = Math.min(1, Math.max(0, (h0 - SEA2) / (h0 - h1)));
          const [x1, z1] = at3(ni, nj);
          [x, z] = [x + (x1 - x) * f, z + (z1 - z) * f];
          break;
        }
      }
      pos.set(compress(x, SEA2, z, COMPRESSION_RADIUS, t, eye2), v * 3);
      wpos.set([x, SEA2, z], v * 3);
      const ci = Math.round(i / 3);
      const cj = Math.round((pts[v * 3 + 1] ?? 0) / 16);
      const key = ci * 1e3 + cj;
      let h = seen2.get(key);
      if (!h) {
        const [cx, cz] = at3(Math.min(ci * 3, radii2.length - 1), cj * 16 % wide);
        h = horizonAt(cx, SEA2, cz);
        seen2.set(key, h);
      }
      hz.set(h, v * 2);
      const wc = waterColour(R);
      colour.set([wc[0] / 255, wc[1] / 255, wc[2] / 255], v * 3);
      nrm.set([0, 1, 0], v * 3);
    }
    return {
      pos,
      nrm,
      tri: Uint32Array.from(tri),
      occlusion: new Float32Array(n),
      colour,
      world: { pos: wpos, nrm, horizon: hz }
    };
  }
  var valleyKept;
  function ground(t = 1, eye2 = DEFAULT_EYE) {
    const radii2 = [0];
    for (let R = 0.06; R < STEP_FROM; R *= GROWTH2) radii2.push(R);
    for (let R = STEP_FROM; R < FAR3 - STEP / 2; R += STEP) radii2.push(R);
    radii2.push(FAR3);
    const [ex, , ez] = eye2.at;
    const rows = radii2.length;
    const pos = new Float32Array(rows * AROUND3 * 3);
    const colour = new Float32Array(rows * AROUND3 * 3);
    radii2.forEach((R, i) => {
      for (let j = 0; j < AROUND3; j++) {
        const a = j / AROUND3 * Math.PI * 2;
        const wx = ex + R * Math.cos(a);
        const wz = ez + R * Math.sin(a);
        const Rw = Math.hypot(wx, wz);
        const aw = Math.atan2(wz, wx);
        const [x, y, z] = compress(wx, readHeight(Rw, aw), wz, COMPRESSION_RADIUS, t, eye2);
        pos.set([x, y, z], (i * AROUND3 + j) * 3);
        const c = colourAt(Rw, aw);
        colour.set([c[0] / 255, c[1] / 255, c[2] / 255], (i * AROUND3 + j) * 3);
      }
    });
    const tri = new Uint32Array((rows - 1) * AROUND3 * 6);
    let n = 0;
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < AROUND3; j++) {
        const j1 = (j + 1) % AROUND3;
        const a = i * AROUND3 + j;
        const b = i * AROUND3 + j1;
        const c = (i + 1) * AROUND3 + j;
        const d = (i + 1) * AROUND3 + j1;
        tri.set([a, c, b, b, c, d], n);
        n += 6;
      }
    const nrm = normals(pos, tri, AROUND3);
    const world3 = landWorld(radii2, tri, ex, ez);
    const home = eye2.at.every((v, i) => v === DEFAULT_EYE.at[i]) && eye2.up.every((v, i) => v === DEFAULT_EYE.up[i]);
    if (t === 1 && home) valleyKept = valleys(pos, eye2);
    const occlusion = t === 1 && !home ? valleys(pos, eye2) : valleyKept ?? ground(1).occlusion;
    const wall = new Float32Array(AROUND3 * 2 * 3);
    const wallN = new Float32Array(AROUND3 * 2 * 3);
    const last2 = (rows - 1) * AROUND3;
    for (let j = 0; j < AROUND3; j++) {
      const x = pos[(last2 + j) * 3] ?? 0;
      const y = pos[(last2 + j) * 3 + 1] ?? 0;
      const z = pos[(last2 + j) * 3 + 2] ?? 0;
      const l = Math.hypot(x, z) || 1;
      wall.set([x, y, z], j * 3);
      wall.set([x, y - RIM * (radiusAt(t) / COMPRESSION_RADIUS), z], (AROUND3 + j) * 3);
      for (const k of [j, AROUND3 + j]) wallN.set([x / l, 0, z / l], k * 3);
    }
    const wallTri = new Uint32Array(AROUND3 * 6);
    for (let j = 0; j < AROUND3; j++) {
      const j1 = (j + 1) % AROUND3;
      wallTri.set([j, AROUND3 + j, j1, j1, AROUND3 + j, AROUND3 + j1], j * 6);
    }
    const sea = waterAt(t, eye2);
    return { world: world3, pos, nrm, tri, occlusion, colour, across: AROUND3, sea, rim: { pos: wall, nrm: wallN, tri: wallTri } };
  }
  function normals(pos, tri, across) {
    const out = new Float32Array(pos.length);
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [(tri[t] ?? 0) * 3, (tri[t + 1] ?? 0) * 3, (tri[t + 2] ?? 0) * 3];
      const ux = (pos[b] ?? 0) - (pos[a] ?? 0);
      const uy = (pos[b + 1] ?? 0) - (pos[a + 1] ?? 0);
      const uz = (pos[b + 2] ?? 0) - (pos[a + 2] ?? 0);
      const vx = (pos[c] ?? 0) - (pos[a] ?? 0);
      const vy = (pos[c + 1] ?? 0) - (pos[a + 1] ?? 0);
      const vz = (pos[c + 2] ?? 0) - (pos[a + 2] ?? 0);
      const nx = vy * uz - vz * uy;
      const ny = vz * ux - vx * uz;
      const nz = vx * uy - vy * ux;
      for (const k of [a, b, c]) {
        out[k] = (out[k] ?? 0) + nx;
        out[k + 1] = (out[k + 1] ?? 0) + ny;
        out[k + 2] = (out[k + 2] ?? 0) + nz;
      }
    }
    for (let k = 0; k < 3; k++) {
      let sum = 0;
      for (let j = 0; j < across; j++) sum += out[j * 3 + k] ?? 0;
      for (let j = 0; j < across; j++) out[j * 3 + k] = sum;
    }
    for (let v = 0; v < out.length; v += 3) {
      const l = Math.hypot(out[v] ?? 0, out[v + 1] ?? 0, out[v + 2] ?? 0) || 1;
      const sign = (out[v + 1] ?? 0) < 0 ? -1 : 1;
      out[v] = (out[v] ?? 0) / l * sign;
      out[v + 1] = (out[v + 1] ?? 1) / l * sign;
      out[v + 2] = (out[v + 2] ?? 0) / l * sign;
    }
    return out;
  }
  function valleys(pos, eye2) {
    const [ex, , ez] = eye2.at;
    const out = new Float32Array(pos.length / 3);
    const reach2 = 3;
    for (let v = 0; v < out.length; v++) {
      const x = pos[v * 3] ?? 0;
      const y = pos[v * 3 + 1] ?? 0;
      const z = pos[v * 3 + 2] ?? 0;
      let up = 0;
      for (let k = 0; k < 6; k++) {
        const q2 = k / 6 * Math.PI * 2;
        const nx = x - ex + reach2 * Math.cos(q2);
        const nz = z - ez + reach2 * Math.sin(q2);
        const R = realOf(Math.hypot(nx, nz));
        const a = Math.atan2(nz, nx);
        const wx = ex + R * Math.cos(a);
        const wz = ez + R * Math.sin(a);
        up += readHeight(Math.hypot(wx, wz), Math.atan2(wz, wx)) * compressionAt(R) - y;
      }
      out[v] = 0.25 * smooth4(0, 1.2, up / 6);
    }
    return out;
  }
  function person(height = 1.98, radius = 0.25) {
    const SIDES = 12;
    const ARC = 5;
    const rings = [];
    for (let i = 0; i <= ARC; i++) {
      const q2 = i / ARC * (Math.PI / 2);
      rings.push([radius * (1 - Math.cos(q2)), radius * Math.sin(q2), Math.sin(q2), -Math.cos(q2)]);
    }
    for (let i = 0; i <= ARC; i++) {
      const q2 = i / ARC * (Math.PI / 2);
      rings.push([height - radius + radius * Math.sin(q2), radius * Math.cos(q2), Math.cos(q2), Math.sin(q2)]);
    }
    const pos = new Float32Array(rings.length * SIDES * 3);
    const nrm = new Float32Array(pos.length);
    rings.forEach(([y, r, nh, nv], i) => {
      for (let j = 0; j < SIDES; j++) {
        const t = j / SIDES * Math.PI * 2;
        pos.set([r * Math.cos(t), y, r * Math.sin(t)], (i * SIDES + j) * 3);
        nrm.set([nh * Math.cos(t), nv, nh * Math.sin(t)], (i * SIDES + j) * 3);
      }
    });
    const tri = new Uint32Array((rings.length - 1) * SIDES * 6);
    let n = 0;
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < SIDES; j++) {
        const j1 = (j + 1) % SIDES;
        const [a, b, c, d] = [i * SIDES + j, i * SIDES + j1, (i + 1) * SIDES + j, (i + 1) * SIDES + j1];
        tri.set([a, b, c, b, d, c], n);
        n += 6;
      }
    return { pos, nrm, tri };
  }

  // src/phylomorph/plants.ts
  var clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
  var smooth5 = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var hex2 = (s) => [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16));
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
        const d = sh.serr * smooth5(0.12, 0.3, s) * (1 - smooth5(0.8, 0.96, s));
        v *= 1 - d + d * t;
      }
      return v;
    };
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

  // src/phylomorph/scatter.ts
  function scatter(stream, no, eye2, near, reach2, density, make2) {
    const out = [];
    const [ex, ez] = eye2;
    for (let i = Math.floor(ex - reach2); i < ex + reach2; i++)
      for (let j = Math.floor(ez - reach2); j < ez + reach2; j++) {
        const d = Math.hypot(i + 0.5 - ex, j + 0.5 - ez);
        if (d < near || d > reach2) continue;
        const r = stream(no, `cell:${i}:${j}`);
        for (let n = Math.floor(density(d) + r()); n > 0; n--) {
          const t = make2(r, i + r(), j + r());
          if (t) out.push(t);
        }
      }
    return out;
  }

  // src/phylomorph/growth.ts
  var partNo2 = partNo;
  function mulberry32(a) {
    return () => {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var rng2 = (no, name) => mulberry32(partNo2(no, name));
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
  var PI = Math.PI;
  var clamp2 = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
  var smooth6 = (a, b, x) => {
    const t = clamp2((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  var mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  var hex3 = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  var sig = (t, t02, d) => smooth6(0, 1, (t - t02) / d);
  var tAt = (y, t02, d) => t02 + d * (0.5 - Math.sin(Math.asin(1 - 2 * clamp2(y)) / 3));
  var spr = (x) => x <= 0 ? 0 : 1 - Math.exp(-6 * x) * (Math.cos(9.5 * x) + 0.63 * Math.sin(9.5 * x));
  var bone = (k, a, x, y, w = 1) => ({ k, a, x, y, w });
  var ROD = (s) => 0.75 * (1 - (1 - s) ** 3);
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
  var TR = {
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
        const t = s * 10 % 1, d = sh.serr * smooth6(0.12, 0.3, s) * (1 - smooth6(0.8, 0.96, s));
        v *= 1 - d + d * t;
      }
      return v;
    };
  }
  var BLADE = (s) => (0.78 + 0.22 * smooth6(0, 0.12, s)) * (s < 0.5 ? 1 : ((1 - s) / 0.5) ** 0.85);
  function spine(x, y, len, n, head2) {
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
      P: spine(x - c * rx, y - s * rx, 2 * rx, 6, () => ang),
      hw: (u) => ry * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) + 0.15
    });
  }
  function bead(E, x, y, r, z, col, k, air) {
    if (k < 0.03 || r < 0.3) return;
    dot4(E, x, y, r, r, 0, { col: mul(col, 0.55), alpha: 0.9 * Math.min(1, k * 3), z, rim: 3, rimPx: 2, air });
  }
  function hueRot(c, deg) {
    const a = deg * PI / 180, co = Math.cos(a), si = Math.sin(a), k = (1 - co) / 3, q2 = Math.sqrt(1 / 3) * si;
    return [
      c[0] * (co + k) + c[1] * (k - q2) + c[2] * (k + q2),
      c[0] * (k + q2) + c[1] * (co + k) + c[2] * (k - q2),
      c[0] * (k - q2) + c[1] * (k + q2) + c[2] * (co + k)
    ];
  }
  function leaf(E, x, y, a, o) {
    const z = o.z ?? 1, gs = Math.cos(a) >= 0 ? 1 : -1, op = o.open ?? 1, name = o.shape || "oval", sh = SHAPES2[name], pf = PF2[name];
    const vr = o.n != null ? rng2(o.n, "look") : null, hueD = vr ? (vr() - 0.5) * 8 : 0, litD = vr ? 1 + (vr() - 0.5) * 0.12 : 1, sizeK = vr ? 1 + (vr() - 0.5) * 0.3 : 1, cup = vr ? (vr() - 0.5) * 0.24 : 0, nvD = vr ? Math.round((vr() - 0.5) * 2.2) : 0, tw = vr ? (vr() - 0.5) * 1.2 : 0;
    const own = { x, y, w: 1 }, air = [o.parent || null, own], fl = o.fl;
    if (o.pet > 0.5) {
      const PP = spine(x, y, o.pet, 3, (s) => a + 0.2 * gs * s);
      stroke2(E, {
        P: PP,
        hw: () => o.petW || 0.9,
        col: C2.stem,
        T: TR.leaf,
        through: 0.3,
        z: z - 1e-3,
        rim: 0.5,
        air,
        fl
      });
      x = PP[3].x;
      y = PP[3].y;
    }
    const len = o.len * sizeK;
    if (len < 1) return;
    const folded = o.fold === "folded", curl = folded ? 0.3 * (1 - op) : (1 - op) * 2.6, cs = o.curlSide || gs;
    const P = spine(
      x,
      y,
      len,
      sh.serr ? 34 : 12,
      (s) => a + (o.droop ?? 0.3) * gs * s ** 1.6 + cs * curl * s ** 2.4 + (o.tw || 0) * s
    );
    const W2 = len * sh.r * (o.wf ?? 1), twK = (s) => Math.max(0.4, Math.abs(Math.cos(tw * s)));
    let hl, hr;
    if (folded) {
      hl = (s) => W2 * pf(s) * (0.45 + 0.55 * op);
      hr = (s) => W2 * pf(s) * clamp2(op * 1.35 - 0.35);
    } else if (op >= 1) hl = hr = (s) => W2 * pf(s);
    else hl = hr = (s) => W2 * pf(s) * clamp2(op * 1.8 - s * 0.8, 0.07, 1);
    const L0 = hl, R0 = hr;
    hl = (s) => L0(s) * (1 + cup) * twK(s);
    hr = (s) => R0(s) * (1 - cup) * twK(s);
    const m = o.mature ?? 1, col = mul(hueRot(mix3(o.youngC || C2.young, o.leafC || C2.leaf, m), hueD), litD);
    return stroke2(E, {
      P,
      hwL: hl,
      hwR: hr,
      col,
      T: mix3(TR.young, TR.leaf, m),
      through: 0.84,
      veins: "net",
      nv: Math.max(3, (sh.nv || 0) + nvD),
      z,
      air,
      fl,
      flip0: o.flip || 0,
      flipAir: o.flipAir ? 1 : 0
    });
  }
  function blade(E, b, age, x0, y0, z, S) {
    const gr = sig(age, b.tb, 3.6);
    if (gr <= 1e-3) return;
    const x = x0 + b.dx * S, len = b.L * S * (0.03 + 0.97 * gr), cu = b.curl * gr ** 1.4, tw = b.tw || 0;
    const P = spine(x, y0, len, 9, (s) => -PI / 2 + b.lean * (0.5 + 0.5 * gr) + cu * s * s);
    const wd = b.wd * S, air = [null, bone("blade", 0.85, x, y0, ROD)];
    stroke2(E, {
      P,
      hw: (s) => wd * BLADE(s) * (0.55 + 0.45 * Math.abs(Math.cos(tw * s))),
      col: mix3(C2.grassY, C2.grass, smooth6(0.3, 1, gr)),
      T: TR.grass,
      through: 0.85,
      veins: z > 0.5 ? "parallel" : null,
      z,
      veinW: 0.5,
      air,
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
    const P = spine(x, y0, len, 12, (s) => -PI / 2 + c.lean + c.side * nod * 0.5 * smooth6(0.75, 1, s));
    const own = bone("culm", 0.5, x, y0, ROD);
    if (e > 0.25) {
      const q2 = at2(P, 0.6), fg = sig(age, c.tb + 1, 3), fl = S * c.L * 0.3 * fg;
      if (fl > 1)
        stroke2(E, {
          P: spine(q2.x, q2.y, fl, 8, (s) => q2.a - c.side * (0.3 + 0.55 * s)),
          hw: (s) => w0 * 1.5 * BLADE(s),
          col: mix3(C2.grass, C2.straw, ripe * 0.6),
          T: TR.grass,
          through: 0.8,
          veins: z > 0.5 ? "parallel" : null,
          z: z - 4e-3,
          air: [bone("culm", 0.5, x, y0, ROD(0.6)), bone("blade", 0.5, q2.x, q2.y, (s) => s)]
        });
    }
    stroke2(E, {
      P,
      hw: (s) => w0 * (1 - 0.45 * s) + w0 * 1.1 * (1 - hd) * smooth6(0.72, 0.9, s) * (1 - smooth6(0.94, 1, s)) * e,
      col: mix3(C2.stem, C2.straw, ripe * 0.75),
      T: TR.grass,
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
    const Pl = spine(0, 0, len, 12, (s) => st.side * st.nod * 1.15 * s), Pw = Pl.map((p) => {
      const [wx, wy] = Wd(p.x, p.y);
      return { x: wx, y: wy, a: p.a + a };
    });
    const thK = { plume: 1, foxtail: 0.85, wheat: 0.7 }[kind2];
    const youngC = { plume: C2.plumeY, foxtail: C2.fox, wheat: C2.wheatG }[kind2], ripeC = { plume: C2.plumeR, foxtail: C2.straw, wheat: C2.wheatR }[kind2];
    const base = mix3(youngC, ripeC, kind2 === "plume" ? clamp2(st.ripe * 0.7 + open * 0.4) : st.ripe);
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
      const env = (s) => Math.sin(PI * clamp2(s * 1.04)) ** 0.75, spread = 0.35 + 0.65 * open;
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
      const NB = Math.round(30 * full), down = PI / 2 - a;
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
      const hw = (s) => len * 0.05 * Math.sin(PI * Math.min(1, s * 1.03)) ** 0.5 * (0.6 + 0.4 * open), bl0 = len * 0.17 * (0.35 + 0.65 * open);
      const halo = (s) => hw(s) + bl0 * 0.75 * Math.sin(PI * clamp2(s * 1.03)) ** 0.4;
      mass(halo, halo, base, 0.3, len * 0.05, thK);
      const core = mul(base, 0.8);
      mass(hw, hw, core, 0.92, Math.max(1, len * 0.018), thK * 0.4);
      const rc = R("core");
      for (let i = 0; i < 46; i++) {
        const s = 0.04 + 0.92 * rc(), p = at2(Pl, s), off = (rc() - 0.5) * 1.4 * hw(s), [wx, wy] = Wd(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off);
        dot4(E, wx, wy, len * 0.016, len * 0.011, p.a + a, {
          col: mul(core, rc() < 0.5 ? 0.7 : 1.1),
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
        const ang = p.a + sd * (0.45 + 0.85 * r()) * proj, l = (len * 0.12 + bl0 * r()) * (0.5 + 0.5 * proj) * Math.min(1, Math.sin(PI * clamp2(s * 1.05)) * 1.6 + 0.2);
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
          P: spine(wx, wy, size2, 5, () => ang + a),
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
          glume(qx, qy, ang - sd * 0.12, sl, mul(base, shade * 0.85));
          glume(qx, qy, ang + sd * 0.1, sl * 0.9, mul(base, shade));
          glume(qx + Math.cos(ang) * sl * 0.12, qy + Math.sin(ang) * sl * 0.12, ang, sl * 0.72, mul(base, shade * 1.08));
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
  function drawFlower(E, no, age, x0, y0, z, S, P) {
    const r = rng2(no, "stem"), lean2 = (r() - 0.5) * 0.2, side = r() < 0.5 ? -1 : 1, lside = r() < 0.5 ? -1 : 1, th0 = rng2(no, "flower")() * TAU3;
    const Ls = S * 0.56, sl = Ls * sig(age, 0, 7);
    if (sl < 1) return;
    const nodB = 1.5 * side * sig(age, 3.2, 2) * (1 - sig(age, 7, 2.8)), stem = bone("stem", 0.6, x0, y0, ROD);
    const ST = spine(
      x0,
      y0,
      sl,
      16,
      (s) => -PI / 2 + lean2 * s + 0.12 * side * Math.sin(PI * s) + nodB * smooth6(0.8, 1, s) * Math.min(1, sl / (S * 0.2)) + E.photo(x0) * 0.06 * s
    );
    const LV = [0.16, 0.31, 0.47].map((f, j) => ({ f, j, sd: j % 2 ? lside : -lside, tb: tAt(f / 1, 0, 7) })).filter((n2) => sl >= n2.f * Ls && P.leaves !== false);
    const goLeaf = (n2) => {
      const q2 = at2(ST, n2.f * Ls / sl), lz = z + n2.sd * 4e-3, k = partNo2(no, "leaf:" + n2.j);
      leaf(E, q2.x, q2.y, q2.a + n2.sd * (0.22 + 0.75 * spr((age - n2.tb) / 2.6)) * 0.95, {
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
      T: TR.young,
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
        col: mix3(col, [255, 252, 245], 0.1 * (k % 3)),
        T,
        through: 0.9,
        z: z + 0.01 + k * 1e-4,
        air: [top2],
        rim: 0.5
      });
      if (P.head === "spike") {
        const bud0 = [196, 214, 150];
        for (let j = 0; j < 10; j++) {
          const u = j / 9, q2 = at2(ST, 0.5 + 0.5 * u), w = S * 0.024 * (1 - 0.88 * u), rr = S * 95e-4 * (1 - 0.45 * u), bf = smooth6(0.62, 1, u);
          for (let m = 0; m < 3; m++) {
            const sd = m - 1, k = j * 3 + m, nx = Math.cos(q2.a + PI / 2), ny = Math.sin(q2.a + PI / 2), off = sd * w * (m === 1 ? 0.5 : 1) + j % 2 * w * 0.25;
            dot4(E, q2.x + nx * off, q2.y + ny * off - (m === 1 ? rr * 0.9 : 0), rr * (0.6 + 0.4 * bf), rr * (0.8 - 0.2 * bf), q2.a + sd * 0.7, {
              col: mix3(mix3(col, [255, 252, 245], 0.08 * (k % 3)), bud0, 0.75 * bf),
              T: mix3(T, [0.7, 0.8, 0.4], bf),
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
            const ang = -PI / 2 + (b - 2) * 0.5, bl = S * 0.15 * (b === 2 ? 0.8 : 1);
            stroke2(E, {
              P: spine(q0.x, q0.y, bl, 6, () => ang),
              hw: (u) => bl * 0.045 * Math.sin(PI * Math.min(1, u * 1.1)) + S * 8e-4,
              col: C2.coty,
              T: TR.leaf,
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
            P: spine(tip.x, tip.y, R * 0.55, 4, () => -PI / 2 + t * 0.9),
            hw: () => S * 12e-4,
            col: C2.stem,
            T: TR.young,
            through: 0.3,
            z: z + 5e-3,
            air: [top2]
          });
        }
        for (let k = 0; k < N2; k++) {
          const t = k * 2.4 + th0, f = Math.sqrt((k + 0.5) / N2), rr = R * f, cx = tip.x + rr * Math.cos(t), cy = tip.y - S * 0.03 - R * 0.07 * (1 - f * f) + rr * Math.sin(t) * 0.09;
          dot4(E, cx, cy, S * 95e-4, S * 75e-4, 0, {
            col: mix3(col, [255, 252, 245], 0.1 * (k % 3)),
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
    const pname = P.petal === "pointed" ? "petalPointed" : "petalRound", pf = PF2[pname], pr = SHAPES2[pname].r, pcol = mix3(C2.coty, PETAL[P.colour], colT), fz = z + 0.01;
    const drawPart = (pt) => {
      if (pt.kind === "sepal") {
        const sl2 = S * 0.042 * (0.6 + 0.4 * bud) * Math.max(0.2, pt.lf);
        stroke2(E, {
          P: spine(tip.x, tip.y, sl2, 6, (s) => pt.ang + 0.15 * s * side),
          hw: (s) => sl2 * 0.9 * SHAPES2.sepal.r * PF2.sepal(s) * Math.max(0.2, pt.perp) / Math.max(0.2, pt.lf) * 0.8,
          col: C2.coty,
          T: TR.leaf,
          through: 0.5,
          z: fz + pt.depth * 0.01,
          air: [top]
        });
        return;
      }
      const len = pl * Math.max(0.16, pt.lf), k = partNo2(no, "petal:" + pt.k);
      stroke2(E, {
        P: spine(tip.x, tip.y, len, 10, (s) => pt.ang + 0.18 * s * s * (pt.k % 2 ? 1 : -1)),
        hw: (s) => pl * pr * pf(s) * wopen * Math.max(0.14, pt.perp),
        col: pt.depth > 0 ? mix3(pcol, [255, 252, 245], 0.12) : pcol,
        T: mix3([0.8, 0.9, 0.5], PETAL_T[P.colour], colT),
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
      dot4(E, cx, cy, rr, rr * Math.max(0.35, Math.abs(A[2]) + 0.2), tip.a + PI / 2, {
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
  function record(draw, sunX = null, w = 1) {
    const E = { parts: [], photo: (x) => sunX == null ? 0 : clamp2((sunX - x) / (0.5 * w), -1, 1) };
    draw(E);
    return E.parts;
  }
  var v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    }
  };
  var turnAbout = (a, k, t) => {
    const c = Math.cos(t), s = Math.sin(t);
    return v3.add(v3.add(v3.mul(a, c), v3.mul(v3.cross(k, a), s)), v3.mul(k, v3.dot(k, a) * (1 - c)));
  };
  function growTree(no, height = 5.5) {
    const up = [0, 1, 0], axes = [], leaves = [], azi0 = rng2(no, "phyllotaxis")() * TAU3;
    function grow(id, base, f, r, order, N2, step2, azi, w0) {
      const R = rng2(no, id), pts = [base];
      let p = base;
      const nodes = [];
      for (let k = 0; k < N2; k++) {
        const q2 = R(), s = step2 * (1 - 0.05 * k) * (0.85 + 0.3 * R());
        const lift = order === 0 ? 0.28 : order === 1 ? 0.1 : order === 2 ? 0.02 : -0.03;
        f = v3.unit(v3.add(f, v3.add(v3.mul(up, lift), [(R() - 0.5) * 0.22, (R() - 0.5) * 0.12, (R() - 0.5) * 0.22])));
        r = turnAbout(v3.unit(v3.add(r, v3.mul(f, -v3.dot(r, f)))), f, (q2 - 0.5) * 0.5);
        p = v3.add(p, v3.mul(f, s));
        pts.push(p);
        const phi = azi + k * 2.39996, side = v3.cross(f, r), d = v3.unit(v3.add(v3.mul(r, Math.cos(phi)), v3.mul(side, Math.sin(phi))));
        nodes.push({ p, f, r, d, phi, k });
      }
      const ax = { pts, order, w0, n: partNo2(no, id), kids: [] };
      axes.push(ax);
      for (const nd of nodes) {
        const last2 = nd.k === N2 - 1;
        if (order >= 2 || order === 1) {
          const Lr = rng2(no, id + ":leaf:" + nd.k);
          for (const sgn of [1, -1]) {
            const dir = v3.unit(v3.add(v3.mul(nd.f, 0.5), v3.add(v3.mul(sgn > 0 ? nd.d : turnAbout(nd.d, nd.f, 2.1), 0.9), v3.mul(up, 0.2))));
            let n0 = v3.add(up, v3.mul(dir, -v3.dot(up, dir)));
            if (Math.hypot(...n0) < 0.2) n0 = v3.cross(dir, nd.f);
            const n = turnAbout(v3.unit(n0), dir, (Lr() - 0.5) * 1.6);
            leaves.push({ at: nd.p, dir, n, len: height * (0.036 + 0.013 * Lr()), no: partNo2(no, id + ":leaf:" + nd.k + ":" + sgn) });
          }
        }
        if (last2 && order >= 1) {
          const Tr = rng2(no, id + ":tip"), m = order >= 2 ? 5 : 3;
          for (let j = 0; j < m; j++) {
            const dir = v3.unit(v3.add(turnAbout(v3.add(nd.f, v3.mul(nd.d, 0.9)), nd.f, j / m * TAU3 + Tr()), v3.mul(up, 0.15)));
            let n0 = v3.add(up, v3.mul(dir, -v3.dot(up, dir)));
            if (Math.hypot(...n0) < 0.2) n0 = v3.cross(dir, nd.f);
            leaves.push({ at: nd.p, dir, n: turnAbout(v3.unit(n0), dir, (Tr() - 0.5) * 1.6), len: height * (0.038 + 0.013 * Tr()), no: partNo2(no, id + ":tip:" + j) });
          }
        }
        if (order < 3 && nd.k >= (order ? 1 : 2) && nd.k < N2 - 1 && rng2(no, id + ":b:" + nd.k)() < (order ? 0.7 : 0.85)) {
          const th = (order ? 0.8 : 1) + 0.2 * Math.abs(Math.sin(nd.phi)), nf = v3.unit(v3.add(v3.mul(nd.f, Math.cos(th)), v3.mul(nd.d, Math.sin(th))));
          const share = nd.k / N2 * 0;
          const kid = grow(
            id + "." + nd.k,
            nd.p,
            nf,
            nd.f,
            order + 1,
            order === 2 ? 3 : order ? 5 : Math.max(5, Math.round(8 - nd.k * 0.3)),
            height * (order === 2 ? 0.04 : order ? 0.06 : 0.09) * (1 - 0.35 * (nd.k / N2) - share),
            nd.phi + 1.1,
            w0 * (order ? 0.35 : 0.45)
          );
          ax.kids.push({ at: nd.k + 1, kid });
        }
      }
      return ax;
    }
    grow("axis", [0, 0, 0], [0, 1, 0], [1, 0, 0], 0, 11, height / 11 / 1.05, azi0, height * 0.026);
    return { axes, leaves };
  }
  function treeWidths(axes, S, yrs = 0.85) {
    const tipA = (S * 26e-4) ** 2, lenA = S * 14e-6;
    function load(ax) {
      const np = ax.pts.length;
      ax.A = new Float32Array(np);
      let A = tipA;
      for (let i = np - 1; i >= 0; i--) {
        for (const kd of ax.kids) if (kd.at === i) A += load(kd.kid);
        if (i < np - 1) A += lenA * Math.hypot(...v3.add(ax.pts[i + 1], v3.mul(ax.pts[i], -1))) * (0.4 + yrs);
        ax.A[i] = A;
      }
      return A;
    }
    const root = axes[0];
    load(root);
    const k = S * (45e-4 + 0.017 * yrs) / Math.sqrt(root.A[0]);
    for (const ax of axes) {
      const nodes = ax.kids.map((kd) => kd.at);
      ax.hw = Array.from(ax.A, (A, i) => {
        let w = Math.sqrt(A) * k;
        for (const nd of nodes) w *= 1 + 0.13 * Math.exp(-(((i - nd) / 1.2) ** 2));
        return w + 4e-3;
      });
    }
    return axes;
  }

  // src/phylomorph/studies/grown.ts
  var DAY2 = { top: hex("#4a84c4"), hor: hex("#d2e4ee"), sun: hex("#fff3d4"), amb: 0.6, ink: hex("#141c10") };
  var front = (c) => {
    const sky = DAY2.top.map((v) => v / 255);
    return [0, 1, 2].map(
      (i) => Math.min(255, (c[i] ?? 0) * DAY2.amb * (1 + ((sky[i] ?? 1) - 1) * 0.22))
    );
  };
  var mixC = (a, b, t) => [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t);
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
        const vc = front(mixC(col, DAY2.ink, 0.45));
        for (const v of veinPaths({ ...o, P: o.P, hl, hr }))
          out.push({
            key: `vein|${q(vc[0], 0.25)},${q(vc[1], 0.25)},${q(vc[2], 0.25)}`,
            path: v.path,
            own: mixC(col, DAY2.ink, 0.45),
            section: "round",
            left: seen(v.hw),
            right: seen(v.hw),
            material: { colour: vc, merge: 0, translucency: 0.05, opacity: 0.35 }
          });
      }
    }
    return out;
  }

  // src/phylomorph/studies/tree.ts
  var add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  var cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function makeTree(no, height) {
    const t = growTree(no, height);
    treeWidths(t.axes, height * 0.5);
    const pieces = t.leaves.map((lf) => {
      const E = { parts: [] };
      leaf(E, 0, 0, 0, {
        len: 100,
        shape: "oval",
        open: 1,
        fold: "rolled",
        mature: 1,
        z: 1,
        droop: 0.3,
        pet: 14,
        petW: 1.1,
        n: lf.no
      });
      const k = lf.len / 100;
      const out = [];
      const blades = [];
      for (const it of itemsOf(E.parts)) {
        const blade2 = it.section === "folded";
        const vein = it.section === "round";
        const own = vein ? mul(it.own, 0.8) : it.own ?? [90, 120, 60];
        const ds = stroke(
          it.path.map((p) => [p[0] * k, p[1] * k, 0]),
          { left: (u) => it.left(u) * k, right: (u) => it.right(u) * k },
          {
            normal: [0, 0, 1],
            ...blade2 ? { crossSection: "folded" } : {}
          }
        );
        for (const d of ds) {
          out.push({ ...d, colour: own });
          if (blade2) blades.push({ ...d, colour: own });
        }
      }
      const mid = blades[0]?.colour ?? [90, 120, 60];
      const coarse = [0.28, 0.55, 0.8].map((q2) => ({
        x: q2 * lf.len,
        y: 0,
        z: 0,
        mass: (0.19 * lf.len) ** 2,
        weight: 1,
        warmth: 0,
        grey: 0,
        normal: [0, 0, 1],
        colour: mid
      }));
      return [out, blades, coarse];
    });
    return { ...t, pieces, height };
  }
  var LEAF_MATERIAL = {
    translucency: 0.3,
    sheen: 0.5,
    tint: TR.leaf.map((v) => v * 255)
  };
  var WOOD_MATERIAL = { translucency: 0.1, tint: TR.wood.map((v) => v * 255) };
  var LEAF_COLOUR = hex("#4b7932");
  var WOOD_COLOUR = hex("#5f4d3e");
  function leavesAt(tree2, origin, shift, level) {
    const out = [];
    tree2.leaves.forEach((lf, i) => {
      const lag = lf.no % 997 / 997 * 2.4;
      const dir = lf.dir;
      const n = lf.n;
      const side = cross3(n, dir);
      const base = shift(add(origin, lf.at));
      const set = tree2.pieces[i][level(i)];
      const g = 0.25 * lf.len;
      for (const d of set) {
        const q2 = clamp2(d.x / lf.len, 0, 1.2);
        const z = d.z ?? 0;
        const r = [
          dir[0] * d.x + side[0] * d.y + n[0] * z,
          dir[1] * d.x + side[1] * d.y + n[1] * z,
          dir[2] * d.x + side[2] * d.y + n[2] * z
        ];
        out.push({
          ...d,
          x: base[0] + r[0],
          y: base[1] + r[1] - g * q2 * q2,
          z: base[2] + r[2],
          normal: n,
          sway: [r[0], r[1], r[2], lag]
        });
      }
    });
    return out;
  }
  var woodColour = (order, yrs = 0.85) => mix3(mix3(C2.stem, C2.wood, clamp2(0.35 + yrs * 0.9 - order * 0.25)), C2.oldWood, clamp2(yrs * (1 - 0.38 * order)) * 0.5);
  function woodAt(tree2, place2) {
    return tree2.axes.flatMap((ax) => {
      const P = ax.pts.map(place2);
      const path = [];
      const hw = [];
      const m = 4;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[Math.max(0, i - 1)];
        const b = P[i];
        const c = P[i + 1];
        const d = P[Math.min(P.length - 1, i + 2)];
        for (let j = 0; j < m; j++) {
          const u = j / m;
          const u2 = u * u;
          const u3 = u2 * u;
          path.push(
            [0, 1, 2].map(
              (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u3)
            )
          );
          hw.push(ax.hw[i] * (1 - u) + ax.hw[i + 1] * u);
        }
      }
      path.push(P[P.length - 1]);
      hw.push(ax.hw[ax.hw.length - 1]);
      const colour = woodColour(ax.order);
      const w = (u) => hw[Math.min(hw.length - 1, Math.round(u * (hw.length - 1)))];
      return stroke(path, w).map((d) => ({ ...d, colour }));
    });
  }

  // src/phylomorph/studies/tufts.ts
  var GRASS_LIFT = 1.5;
  var KINDS = 6;
  var smooth7 = (t) => {
    const u = Math.min(1, t);
    return u * u * (3 - 2 * u);
  };
  function pieceOf(draw, f) {
    const parts = record((E) => draw(E, f));
    const out = [];
    for (const it of itemsOf(parts)) {
      if (it.section === "round") continue;
      const own = it.own ?? [90, 120, 60];
      const ds = stroke(
        it.path.map((p) => [p[0], -p[1], 0]),
        { left: (u) => it.left(u), right: (u) => it.right(u) },
        { normal: [0, 0, 1] }
      );
      for (const d of ds)
        out.push({ ...d, x: d.x / f, y: d.y / f, z: (d.z ?? 0) / f, mass: d.mass / (f * f), colour: own });
    }
    return out;
  }
  var piece = (G, S, kind2, f = 1) => pieceOf((E, k) => drawTuft(E, G, 1e3, 0, 0, 0.9, S * k, kind2), f);
  var BLOOMS = [
    {
      S: 1,
      f: 12,
      draw: (E, no, S) => drawFlower(E, no, 1e3, 0, 0, 0.9, S, { leaves: false, head: "spike", colour: "violet" })
    },
    {
      S: 0.9,
      f: 12,
      draw: (E, no, S) => drawFlower(E, no, 1e3, 0, 0, 0.9, S, { leaves: false, head: "umbel", colour: "white" })
    },
    {
      S: 0.8,
      f: 200,
      draw: (E, no, S) => {
        for (const [i, k] of [1, 0.78, 0.6].entries())
          drawFlower(E, no + i * 7919, 1e3, (i - 1) * S * 0.17, 0, 0.9 - i * 0.01, S * k, {
            leaves: false,
            petals: 5,
            petal: "round",
            colour: "gold",
            cup: true
          });
      }
    },
    { S: 0.7, f: 2, draw: (E, no, S) => drawTuft(E, tuftGenome(no, 0, 3, 1), 1e3, 0, 0, 0.9, S, "foxtail") }
  ];
  function oneDrop(set) {
    const top = set.reduce((a, d) => Math.max(a, d.y), 0);
    const h = set.filter((d) => d.y > top * 0.8);
    const m = h.reduce((a, d) => a + d.mass, 0);
    const at3 = (f) => h.reduce((a, d) => a + f(d) * d.mass, 0) / m;
    const c = [0, 1, 2].map((i) => at3((d) => (d.colour ?? [0, 0, 0])[i] ?? 0));
    return [
      {
        ...h[0],
        x: at3((d) => d.x),
        y: at3((d) => d.y),
        z: at3((d) => d.z ?? 0),
        mass: m * 1.2,
        colour: c
      }
    ];
  }
  function gather2(set, cell) {
    const bins = /* @__PURE__ */ new Map();
    for (const d of set) {
      const key = [d.x, d.y, d.z ?? 0].map((v) => Math.floor(v / cell)).join(":");
      const g = bins.get(key) ?? [];
      g.push(d);
      bins.set(key, g);
    }
    return [...bins.values()].map((g) => {
      const m = g.reduce((a, d) => a + d.mass, 0);
      const at3 = (f) => g.reduce((a, d) => a + f(d) * d.mass, 0) / m;
      const c = [0, 1, 2].map((i) => at3((d) => (d.colour ?? [0, 0, 0])[i] ?? 0));
      return {
        ...g[0],
        x: at3((d) => d.x),
        y: at3((d) => d.y),
        z: at3((d) => d.z ?? 0),
        mass: m,
        colour: c
      };
    });
  }
  var drift = (no, salt, x, z) => {
    const i = Math.floor(x / 16);
    const j = Math.floor(z / 16);
    const fx = smooth7(x / 16 - i);
    const fz = smooth7(z / 16 - j);
    const v = (a, b) => rng2(no, `${salt}:${a}:${b}`)();
    return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fz) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fz;
  };
  function makeTufts(no, count, reach2, eye2, dry) {
    const levels = [
      [11, 2, 2, 0.5],
      // close: 11 blades and 2 heads, recorded at twice the size so its drops merge
      [11, 2, 1, 0.5],
      [7, 0, 1, 0.5],
      [3, 0, 1, 0.5]
      // texture
    ];
    const pieces = levels.map(
      ([blades, heads, f, S], l) => Array.from(
        { length: KINDS },
        (_, i) => piece(tuftGenome(partNo2(no, `lv${l}:${i}`), blades, heads, 1), S, "foxtail", f)
      )
    );
    BLOOMS.forEach((b, i) => {
      const bn = partNo2(no, `bloom:${i}`);
      const full = pieceOf((E, f) => b.draw(E, bn, b.S * f), b.f);
      const far = oneDrop(full);
      const coarse = [gather2(full, b.S / 110), gather2(full, b.S / 60), gather2(full, b.S / 18), far];
      for (const [l, lv] of pieces.entries()) lv.push(coarse[l]);
    });
    const CELL = 8;
    const clumpAt = (i, j) => {
      const r = rng2(no, `clump:${i}:${j}`);
      return { x: (i + r()) * CELL, z: (j + r()) * CELL, w: 1.2 + 3.5 * r() };
    };
    const thick = (x, z) => {
      let m = 0;
      const ci = Math.floor(x / CELL);
      const cj = Math.floor(z / CELL);
      for (let i = ci - 2; i <= ci + 2; i++)
        for (let j = cj - 2; j <= cj + 2; j++) {
          const c = clumpAt(i, j);
          m = Math.max(m, Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * c.w * c.w)));
        }
      return 0.12 + 0.88 * m;
    };
    const span2 = reach2 - 1.4;
    const density = (d) => {
      const u = Math.max(d - 1.4, 0.4) / span2;
      return count * 0.8 * u ** -0.2 / (span2 * 2 * Math.PI * Math.max(d, 1.4));
    };
    const tufts2 = scatter(rng2, no, eye2, 1.4, reach2, density, (r, x, z) => {
      const keep = r();
      const yaw = r() * Math.PI * 2;
      const size2 = 1 + 1.1 * r();
      const kind2 = Math.floor(r() * KINDS);
      return dry(x, z) && keep <= thick(x, z) ? { at: [x, 0, z], yaw, size: size2, kind: kind2 } : void 0;
    });
    const wn = partNo2(no, "blooms");
    const bloomReach = Math.min(reach2, 22);
    const blooms = scatter(
      rng2,
      wn,
      eye2,
      1.2,
      bloomReach,
      (d) => 1.6 * Math.exp(-d / 8),
      (r, x, z) => {
        const keep = r();
        const yaw = r() * Math.PI * 2;
        const size2 = 0.8 + 0.5 * r();
        const k = drift(wn, "kind", x, z) * 4 + (r() - 0.5) * 0.5;
        const kind2 = KINDS + Math.max(0, Math.min(3, Math.floor(k)));
        const patch = smooth7((drift(wn, "patch", x, z) - 0.45) / 0.2);
        return dry(x, z) && keep <= patch ? { at: [x, 0, z], yaw, size: size2, kind: kind2 } : void 0;
      }
    );
    return { tufts: [...tufts2, ...blooms], pieces };
  }
  function tuftsAt(t, base, level) {
    const out = [];
    for (const tf of t.tufts) {
      const b = base(tf);
      const c = Math.cos(tf.yaw);
      const s = Math.sin(tf.yaw);
      const set = t.pieces[level(tf)][tf.kind];
      const bloom2 = tf.kind >= KINDS;
      const k = tf.size * (level(tf) >= 2 && !bloom2 ? 1.5 : 1);
      const lag = (b[0] * 0.55 + b[2] * 0.3) % (Math.PI * 2);
      const normal = [s, 0, c];
      for (const d of set) {
        const x = d.x * k;
        const z = (d.z ?? 0) * k;
        const dy = d.y * k;
        const dim = bloom2 ? 1 : 0.6 + 0.4 * smooth7(Math.max(0, d.y / 0.5) / 0.6);
        const own = (d.colour ?? [90, 120, 60]).map((v) => Math.min(255, v * (bloom2 ? 1.15 : GRASS_LIFT)));
        out.push({
          ...d,
          mass: d.mass * k * k,
          colour: [own[0] * dim, own[1] * dim, own[2] * dim],
          x: b[0] + c * x + s * z,
          y: b[1] + dy,
          z: b[2] - s * x + c * z,
          normal,
          // the blade swings about its foot: the offset from the foot is the height on the blade (tips move, roots stay), and
          // the tuft's place lags the swing so the meadow ripples in a wave across the wind
          sway: [c * x + s * z, dy, -s * x + c * z, lag]
        });
      }
    }
    return out;
  }

  // src/phylomorph/studies/land.ts
  var TAU4 = Math.PI * 2;
  var add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  var ELEVATION = 35 * Math.PI / 180;
  var BREATH_MS = 1e4;
  var BREATH_RATE = 15;
  var breath2 = 0;
  var portrait = () => innerHeight > innerWidth;
  var TURN0 = 238 * Math.PI / 180;
  var turnDefault = () => TURN0 + (portrait() ? PORTRAIT_TURN * Math.PI / 180 : 0);
  var tiltDefault = () => portrait() ? PORTRAIT_TILT : 8;
  var PORTRAIT_TURN = 6;
  var PORTRAIT_TILT = 4;
  var state = {
    clouds: -1,
    weather: worldNumber(),
    turn: turnDefault(),
    phase: 0.38,
    squeeze: 1,
    /** the moon's age in days since new (keeps counting; read modulo 29.5) and its latitude in degrees off the sun's path: a full moon a little off the path, as most are */
    age: 14.77,
    latitude: 3
  };
  var DEG = Math.PI / 180;
  var FOV0 = 60;
  var view = {
    fov: FOV0,
    tilt: tiltDefault(),
    dist: 1,
    pan: [0, 0]
  };
  var scenes = {};
  var resets = {};
  var turns = {};
  var showing = "eye";
  var drawn = () => void 0;
  var drawAll = () => {
    scenes[showing]?.draw();
    drawn();
  };
  var redraw = drawAll;
  var clamp3 = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function setTurn(deg) {
    const d = (deg % 360 + 360) % 360;
    state.turn = d * DEG;
    redraw();
  }
  function setFov(deg) {
    view.fov = clamp3(deg, 20, 90);
    redraw();
  }
  function setTilt(deg) {
    view.tilt = clamp3(deg, -80, 80);
    redraw();
  }
  function setDist(multiple) {
    view.dist = clamp3(multiple, 0.3, 3);
    redraw();
  }
  function setPan(x, z) {
    const r = radiusAt(state.squeeze);
    const m = Math.hypot(x, z);
    const k = m > r ? r / m : 1;
    view.pan = [x * k, z * k];
    redraw();
  }
  var turnAt = (_f) => state.turn;
  var t0 = performance.now();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    setInterval(() => {
      breath2 = (performance.now() - t0) / BREATH_MS * TAU4 % TAU4;
      drawAll();
    }, 1e3 / BREATH_RATE);
  setWorld(Number(new URLSearchParams(location.hash.slice(1)).get("world") ?? 0));
  study.shape = new URLSearchParams(location.hash.slice(1)).get("shape") === "0" ? 0 : 1;
  var PLANTS = new URLSearchParams(location.hash.slice(1)).get("plants") === "1";
  var eye = (() => {
    const [x = 0, z = 0] = (new URLSearchParams(location.hash.slice(1)).get("eye") ?? "0,0").split(",").map(Number);
    return x || z ? { at: [x, DEFAULT_EYE.at[1] + readHeight(Math.hypot(x, z), Math.atan2(z, x)), z], up: DEFAULT_EYE.up } : DEFAULT_EYE;
  })();
  var ground2 = ground(1, eye);
  var landAir = landHeights();
  var grown2 = () => radiusAt(state.squeeze) / COMPRESSION_RADIUS;
  var orbit = () => 1.25 * radiusAt(state.squeeze);
  var standing = person();
  var dot5 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var scaleOutside = (w, h) => Math.min(0.75 * w / (2 * radiusAt(state.squeeze)), 0.8 * h / (100 * grown2()));
  function outside(turn2, f) {
    const px = eye.at[0] + view.pan[0];
    const pz = eye.at[2] + view.pan[1];
    const out = [Math.sin(turn2) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn2) * Math.cos(ELEVATION)];
    const k = scaleOutside(f.w, f.h);
    const D = 2400 * grown2();
    const Z = D * view.dist;
    return {
      at: [px + out[0] * Z, out[1] * Z, pz + out[2] * Z],
      to: [px, 0, pz],
      fov: 2 * Math.atan(f.h / 2 / (k * D)),
      centre: [0.5, 0.53]
    };
  }
  function atEye(turn2, f) {
    const p = view.tilt * DEG;
    const look = [-Math.sin(turn2) * Math.cos(p), Math.sin(p), -Math.cos(turn2) * Math.cos(p)];
    return cameraAtEye(eye, look, {
      fov: 2 * Math.atan(f.h / 2 / (Math.max(f.w, f.h) / 2 / Math.tan(view.fov * DEG / 2))),
      near: 0.4,
      lens: "equirectangular"
    });
  }
  var airLit;
  var skyLightAt = (w, m) => {
    const at3 = `${w.map((c) => c.toFixed(4))}|${m.map((c) => c.toFixed(4))}`;
    if (!airLit || airLit.at !== at3) airLit = { at: at3, light: lightFromAir(w, moonSky(w, m), eye) };
    return airLit.light;
  };
  var todays;
  var weatherNow = () => {
    const n = state.weather;
    const key = `${n}|${state.clouds}`;
    if (todays?.key !== key) todays = { key, w: weather(n, state.clouds < 0 ? void 0 : state.clouds) };
    return todays.w;
  };
  var skyAt2 = (_f) => ({
    layers: covered(withCirrus(weatherNow().layers)),
    time: state.phase * 86400
  });
  var covered = (layers) => state.clouds < 0 ? layers : layers.map((l) => ({ ...l, coverage: state.clouds })).filter((l) => l.coverage > 0);
  var withCirrus = (layers) => {
    if (layers.some((l) => l.height > 5e3)) return layers;
    const w = layers[0]?.wind ?? [6, 2];
    const k = 3 / Math.max(Math.hypot(w[0], w[1]), 1e-3);
    return [
      ...layers,
      {
        height: 9e3,
        coverage: 0.3,
        shape: 0.58,
        density: 0.05,
        wind: [w[0] * k, w[1] * k],
        offset: [31e3, 17e3],
        stretch: 6,
        fibre: 1
      }
    ];
  };
  var sunAt = (_f) => sunWay((state.phase % 1 + 1) % 1);
  var moonAt2 = (f) => placeMoon(sunAt(f), [-0.8, 0, 0.6], state.age, state.latitude).direction;
  var heightOfSun = (f) => sunAt(f)[1] / 0.55;
  var TREE_AT = [1.85, 2.97];
  var tree = makeTree(20260612, 5.5);
  var tufts = makeTufts(
    20260613,
    1800,
    40,
    [eye.at[0], eye.at[2]],
    (x, z) => readHeight(Math.hypot(x, z), Math.atan2(z, x)) > -7.5
  );
  var STARS = (() => {
    let n = 20260612;
    const rnd = () => {
      n = n + 1831565813 | 0;
      let t = Math.imul(n ^ n >>> 15, 1 | n);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    return Array.from({ length: 800 }, () => {
      const y = 2 * rnd() - 1;
      const a = TAU4 * rnd();
      const r = Math.sqrt(1 - y * y);
      return [r * Math.cos(a), y, r * Math.sin(a)];
    });
  })();
  function viewer(id, fromEye) {
    let litKey = "";
    let lastDir;
    const camera = (f) => fromEye ? atEye(turnAt(f), f) : outside(turnAt(f), f);
    const where = (l, w) => {
      const [ox, oy, oz] = fromEye ? eye.at : [0, 0, 0];
      const q2 = l.project([ox + w[0] * orbit(), oy + w[1] * orbit(), oz + w[2] * orbit()]);
      return q2 ? [q2[0], q2[1]] : void 0;
    };
    const lit = (s, f) => {
      const w = sunAt(f);
      const h = heightOfSun(f);
      const l = projection(camera(f), f);
      const air = skyLightAt(w, moonAt2(f));
      const dir = air.key.direction;
      const toCamera = [dot5(dir, l.right), dot5(dir, l.up), dot5(dir, l.out)];
      const key = `${h.toFixed(3)}|${state.age}|${state.latitude}`;
      if (litKey !== key || !lastDir || lastDir.some((c, i) => Math.abs(c - (toCamera[i] ?? 0)) > 1e-3)) {
        litKey = key;
        lastDir = toCamera;
        s.set({
          night: h < 0.04 || moonSky(w, moonAt2(f)).sunShare < 0.05,
          // the sun is down, or covered by the moon
          // one light from the air: the key's colour and the ambient's colour and share are the air's; the amount is still today's
          ambient: study.shape && h >= 0.04 ? air.ambient.share * 0.43 : air.ambient.share,
          ambientColour: air.ambient.colour,
          key: { direction: toCamera, strength: study.shape && h >= 0.04 ? 0.75 : 1, colour: air.key.colour }
          // how much light there is, the exposure and the light at the eye say
        });
      }
    };
    const made = demo(id, build, { night: false, live: false, clock: () => performance.now() - t0 });
    const name = fromEye ? "eye" : "overview";
    scenes[name] = made;
    made.canvas.style.background = "#000";
    resets[name] = steer(made.canvas, fromEye);
    function build(s) {
      const starsKept = (make2) => {
        let key = "";
        let out;
        return (f) => {
          const k = `${projection(camera(f), f).key}|${state.squeeze}`;
          if (k !== key || out === void 0) {
            key = k;
            out = make2(f);
          }
          return out;
        };
      };
      s.set({ camera: s.add({ camera }), eye });
      s.add({
        air: {
          sun: sunAt,
          moon: moonAt2,
          get land() {
            return landAir;
          },
          dust: () => weatherNow().dust,
          clouds: skyAt2
        }
      });
      s.add({
        depth: -4,
        material: { glow: 1, colour: hex("#9aa4b8") },
        drops: starsKept((f) => {
          const l = projection(camera(f), f);
          const R = 20 * radiusAt(state.squeeze);
          const [ox, oy, oz] = fromEye ? eye.at : [0, 0, 0];
          return STARS.flatMap((d) => {
            const q2 = l.project([ox + d[0] * R, oy + d[1] * R, oz + d[2] * R]);
            return q2 ? [drop(q2[0], q2[1], 1.6)] : [];
          });
        })
      });
      s.add({
        depth: 0,
        material: { colour: hex("#8a9a63") },
        mesh: () => ({
          pos: ground2.pos,
          nrm: ground2.nrm,
          tri: ground2.tri,
          occlusion: ground2.occlusion,
          colour: ground2.colour,
          world: ground2.world
        })
      });
      if (PLANTS) {
        const base = readHeight(Math.hypot(...TREE_AT), Math.atan2(TREE_AT[1], TREE_AT[0]));
        const origin = [TREE_AT[0], base, TREE_AT[1]];
        const wind = () => ({
          amount: Math.sin(breath2),
          phase: breath2,
          base: origin[1],
          height: 5.5,
          lean: 0.18,
          toward: [1, 0.4],
          swing: 0.28,
          across: [-0.37, 0, 0.93]
        });
        const grassWind = () => ({ ...wind(), lean: 0, swing: 0.3 });
        const shift = (p) => compress(p[0], p[1], p[2], COMPRESSION_RADIUS, state.squeeze, eye);
        const lodOf = (f) => {
          const cam = camera(f);
          const unit3 = f.h / 2 / Math.tan(cam.fov / 2);
          const at3 = cam.at;
          const level = (i) => {
            const lf = tree.leaves[i];
            const d = Math.hypot(
              origin[0] + lf.at[0] - at3[0],
              origin[1] + lf.at[1] - at3[1],
              origin[2] + lf.at[2] - at3[2]
            );
            const px = lf.len * unit3 / Math.max(d, 0.3);
            return px >= 26 ? 0 : px >= 8 ? 1 : 2;
          };
          return { key: Math.round(Math.log2(unit3) * 3), level };
        };
        const kept3 = (make2, byLod = false) => {
          let key = "";
          let out;
          return (f) => {
            const lod = lodOf(f);
            const k = `${state.squeeze}|${byLod ? lod.key : ""}`;
            if (k !== key || out === void 0) {
              key = k;
              out = make2(f, lod);
            }
            return out;
          };
        };
        s.add({
          depth: 0.5,
          material: { colour: WOOD_COLOUR, ...WOOD_MATERIAL },
          wind,
          drops: kept3(() => woodAt(tree, (p) => shift(add3(origin, p))).map((d) => ({ ...d, sway: NO_SWAY })))
        });
        s.add({
          depth: 0.5,
          material: { colour: LEAF_COLOUR, opacity: 1, ...LEAF_MATERIAL },
          wind,
          drops: kept3((_f, lod) => leavesAt(tree, origin, shift, lod.level), true)
        });
        s.add({
          depth: 0.5,
          material: { colour: LEAF_COLOUR, ...LEAF_MATERIAL },
          wind: grassWind,
          drops: kept3((f) => {
            const at3 = camera(f).at;
            return tuftsAt(
              tufts,
              (tf) => shift([tf.at[0], readHeight(Math.hypot(tf.at[0], tf.at[2]), Math.atan2(tf.at[2], tf.at[0])), tf.at[2]]),
              (tf) => {
                const d = Math.hypot(tf.at[0] - at3[0], tf.at[2] - at3[2]);
                return d < 1.8 ? 0 : d < 5 ? 1 : d < 14 ? 2 : 3;
              }
            );
          }, true)
        });
      }
      if (!fromEye) {
        s.add({ depth: 0, material: { colour: hex("#2a2520") }, mesh: () => ({ ...ground2.rim }) });
        s.add({ depth: 0, material: { colour: hex("#e6dfcc") }, mesh: () => ({ ...standing }) });
      }
      const disc = (colour, way, mass, glow2, first = false) => {
        for (const front2 of fromEye ? [false] : [false, true]) {
          s.add({
            depth: front2 ? 3 : -3,
            material: { glow: glow2, colour: hex(colour) },
            drops: (f) => {
              if (first && !front2) lit(s, f);
              if (fromEye) return [];
              const w = way(f);
              if (!fromEye && dot5(w, camera(f).at) > 0 !== front2) return [];
              const at3 = where(projection(camera(f), f), w);
              if (!at3) return [];
              return [drop(at3[0], at3[1], (size(f) * mass) ** 2)];
            }
          });
        }
      };
      disc("#fff3c8", sunAt, 0.03, 1, true);
      disc("#dfe6f5", moonAt2, 0.024, 0);
    }
  }
  function steer(canvas, fromEye) {
    const reset = () => {
      if (fromEye) {
        view.fov = FOV0;
        view.tilt = tiltDefault();
      } else {
        view.dist = 1;
        view.pan = [0, 0];
      }
      redraw();
    };
    const down = /* @__PURE__ */ new Map();
    let start2 = { x: 0, y: 0, turn: 0, tilt: 0, fov: 0, dist: 1, pan: [0, 0], span: 1 };
    let moved = false;
    let panning = false;
    let lastTap = { t: -1e9, x: 0, y: 0 };
    const centre = () => {
      const ps = [...down.values()];
      return [ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length];
    };
    const spread = () => {
      const [a = [0, 0], b = [0, 0]] = [...down.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    };
    const rebase = () => {
      const [x, y] = centre();
      start2 = {
        x,
        y,
        turn: state.turn / DEG,
        tilt: view.tilt,
        fov: view.fov,
        dist: view.dist,
        pan: [...view.pan],
        span: spread()
      };
    };
    const panBy = (dx, dy) => {
      const t = state.turn;
      const k = scaleOutside(canvas.clientWidth, canvas.clientHeight);
      const across = start2.dist / k * dx;
      const along = start2.dist / k / Math.sin(ELEVATION) * dy;
      setPan(
        start2.pan[0] - (Math.cos(t) * across + Math.sin(t) * along),
        start2.pan[1] - (-Math.sin(t) * across + Math.cos(t) * along)
      );
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      down.set(e.pointerId, [e.clientX, e.clientY]);
      moved = down.size > 1;
      panning = !fromEye && e.pointerType === "mouse" && e.shiftKey;
      rebase();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!down.has(e.pointerId)) return;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      const [cx, cy] = centre();
      const dx = cx - start2.x;
      const dy = cy - start2.y;
      if (down.size >= 2) {
        moved = true;
        const zoom = start2.span / spread();
        if (fromEye) setFov(start2.fov * zoom);
        else {
          setDist(start2.dist * zoom);
          panBy(dx, dy);
        }
        return;
      }
      if (!moved) {
        if (Math.hypot(dx, dy) < 4) return;
        moved = true;
        rebase();
        return;
      }
      if (panning) panBy(dx, dy);
      else if (fromEye) {
        const across = view.fov / Math.max(canvas.clientWidth, canvas.clientHeight);
        setTurn(start2.turn + dx * across);
        setTilt(start2.tilt + dy * across);
      } else setTurn(start2.turn - dx * 180 / canvas.clientWidth);
    });
    const lift = (e) => {
      if (!down.delete(e.pointerId)) return;
      if (e.type === "pointerup" && !moved && down.size === 0) {
        const t = performance.now();
        if (t - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
          reset();
          lastTap = { t: -1e9, x: 0, y: 0 };
        } else lastTap = { t, x: e.clientX, y: e.clientY };
      }
      if (down.size > 0) {
        rebase();
        moved = true;
      }
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const zoom = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 2e-3));
        if (fromEye) setFov(view.fov * zoom);
        else setDist(view.dist * zoom);
      },
      { passive: false }
    );
    return reset;
  }
  viewer("land-view", false);
  viewer("eye-view", true);
  var hash = new URLSearchParams(location.hash.slice(1));
  showing = hash.get("view") === "overview" ? "overview" : "eye";
  turns["eye"] = turns["overview"] = state.turn;
  var clock = (v) => {
    const m = Math.round(((v * 24 + 6) % 24 + 24) % 24 * 60) % 1440;
    if (m === 0) return "midnight";
    if (m === 720) return "noon";
    const hour = Math.floor(m / 60) % 12 || 12;
    return `${hour}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m < 720 ? "am" : "pm"}`;
  };
  var shell = page({
    views: ["eye", "overview"],
    view: showing,
    change: (v, was) => {
      turns[was] = state.turn;
      showing = v;
      state.turn = turns[v] ?? state.turn;
      drawAll();
    },
    reset: (v) => resets[v]?.(),
    about: document.getElementById("about").innerHTML,
    diagnostics: () => diagnosticsLines(),
    report,
    pose: {
      get: () => ({ turn: state.turn / DEG, tilt: view.tilt }),
      set: (turn2, tilt) => {
        if (turn2 !== void 0) setTurn(turn2);
        if (tilt !== void 0) setTilt(tilt);
      }
    },
    copy: copyText
  });
  drawn = shell.drawn;
  drawn();
  var sun = shell.control({
    name: "sun",
    value: state.phase,
    steps: { min: -Infinity, max: Infinity, step: 1 / 48 },
    views: ["eye", "overview"],
    cycle: 1,
    show: clock,
    set: (v) => {
      state.phase = v;
      drawAll();
    }
  });
  var weatherControl = shell.control({
    name: "weather",
    value: state.weather,
    steps: { min: -Infinity, max: Infinity, step: 1 },
    views: ["eye", "overview"],
    show: (v) => String(Math.round(v)),
    set: (v) => {
      state.weather = Math.round(v);
      setOverride("weather", state.weather);
      drawAll();
    }
  });
  var cloudsControl = shell.control({
    name: "clouds",
    value: state.clouds,
    steps: { min: -0.05, max: 1, step: 0.05 },
    views: ["eye", "overview"],
    show: (v) => v < 0 ? "The day's" : `${Math.round(v * 100)}%`,
    set: (v) => {
      state.clouds = v < 0 ? -1 : v;
      drawAll();
    }
  });
  var moonAge = shell.control({
    name: "moon",
    value: state.age,
    steps: { min: -Infinity, max: Infinity, step: 0.5 },
    views: ["eye", "overview"],
    cycle: SYNODIC_DAYS,
    show: (v) => `day ${(Math.round(v * 10) / 10).toFixed(1)}`,
    set: (v) => {
      state.age = v;
      drawAll();
    }
  });
  var moonLatitude = shell.control({
    name: "latitude",
    value: state.latitude,
    steps: { min: -MOON_TILT, max: MOON_TILT, step: 0.1 },
    views: ["eye", "overview"],
    show: (v) => `${v.toFixed(1)}°`,
    set: (v) => {
      state.latitude = v;
      drawAll();
    }
  });
  var squeeze = shell.control({
    name: "compression",
    value: state.squeeze,
    steps: { min: 0, max: 1, step: 0.01 },
    views: ["overview"],
    show: (v) => v <= 0 ? "Real" : v >= 1 ? "Compressed" : `${Math.round(v * 100)}%`,
    set: (v) => {
      state.squeeze = v;
      ground2 = ground(v, eye);
      drawAll();
    }
  });
  var world2 = shell.control({
    name: "world",
    value: worldNumber(),
    steps: { min: 0, max: 99999, step: 1 },
    typed: true,
    views: ["eye", "overview"],
    set: (v) => {
      setWorld(v);
      const ms = rebuildWorld();
      ground2 = ground(state.squeeze, eye);
      landAir = landHeights();
      window.worldMs = ms;
      const h = new URLSearchParams(location.hash.slice(1));
      h.set("world", String(v));
      history.replaceState(null, "", `#${h}`);
      drawAll();
    }
  });
  window.land = Object.assign(state, {
    view,
    setSun: sun.set
  });
  if (hash.has("turn")) setTurn(Number(hash.get("turn")));
  turns["eye"] = turns["overview"] = state.turn;
  if (hash.has("compression")) squeeze.set(Number(hash.get("compression")));
  if (hash.has("sun")) sun.set(Number(hash.get("sun")));
  if (hash.has("weather")) weatherControl.set(Number(hash.get("weather")));
  if (hash.has("clouds")) cloudsControl.set(Number(hash.get("clouds")));
  if (hash.has("tilt")) view.tilt = Number(hash.get("tilt"));
  if (hash.has("fov")) setFov(Number(hash.get("fov")));
  if (hash.has("age")) moonAge.set(Number(hash.get("age")));
  if (hash.has("latitude")) moonLatitude.set(Number(hash.get("latitude")));
  void loadMoonMap().then(() => drawAll());
  if (location.hash.includes("shot")) {
    const c = document.getElementById("land-view");
    c.style.cssText += ";position:fixed;left:0;top:0;width:1280px;height:720px;z-index:9;border-radius:0";
  }
  var r3 = (v) => v.map((x) => Number(x.toPrecision(5))).join(" ");
  function diagnosticsLines() {
    const w = sunWay((state.phase % 1 + 1) % 1);
    const m = moonAt2(void 0);
    const l = lightFromAir(w, moonSky(w, m), eye);
    const e = exposureFromAir(w, l, phaseLevel(moonSky(w, m)), eye);
    return [
      ["sun phase (keeps counting; read modulo 1)", state.phase],
      ["moon age (days; read modulo 29.5)", state.age],
      ["moon latitude (degrees)", state.latitude],
      [
        "debug term (hash #debug=N paints one term of the light: 1 albedo, 2 key x vis, 3 reach, 4 ambient, 5 open, 6 ridge/deck vis, 7 air, 8 mesh coverage, 9 kind; 10 no deck shadow, 11 no ridge shadow, 12 key visibility, 13 height)",
        location.hash.match(/debug=(\d+)/)?.[1] ?? "off"
      ],
      ["eye (hash #eye=x,z moves it: metres east, north)", r3(eye.at)],
      ["view", showing],
      ["compression", state.squeeze],
      ["turn (degrees, both views)", Number((state.turn / DEG).toFixed(2))],
      ["eye tilt (degrees)", view.tilt],
      ["eye zoom (lens degrees across the longer side)", view.fov],
      ["overview zoom (distance multiple)", view.dist],
      ["overview pan", r3(view.pan)],
      ["key colour", r3(l.key.colour)],
      ["key amount", Number(l.key.amount.toPrecision(5))],
      ["key direction", r3(l.key.direction)],
      ["ambient colour", r3(l.ambient.colour)],
      ["ambient share", Number(l.ambient.share.toPrecision(5))],
      ["ambient amount", Number(l.ambient.amount.toPrecision(5))],
      ["exposure light", Number(e.light.toPrecision(5))],
      ["exposure", Number(e.exposure.toPrecision(5))],
      ["night", Number(e.night.toPrecision(5))]
    ];
  }
})();
//# sourceMappingURL=land.js.map
