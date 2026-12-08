// @ts-nocheck: the vegetation study's growth rules, carried over verbatim (git tag study-before-core-port,
// docs/vegetation/study.html, "the plants" to "the six workshops"), so they grow exactly as they did. Each is a pure
// function of (number, settings, age) that calls stroke(E, o); here stroke() records o on E.parts, and the page draws
// the parts through the ink core (studies/grown.ts). Typed loosely on purpose: the code is the study's, line for line.
import { partNo as studyPartNo } from './plants.ts';
import { scatterRow } from './scatter.ts';

const partNo = studyPartNo;
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = (no, name) => mulberry32(partNo(no, name));
function hash(a, b, c) {
  let h = 0x9e3779b9;
  for (const n of [a, b, c]) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}
function vnoise(seed, ch, x) {
  const i = Math.floor(x),
    f = x - i,
    u = f * f * (3 - 2 * f),
    a = hash(seed, ch, i),
    b = hash(seed, ch, i + 1);
  return a + (b - a) * u;
}
const at = (P, s) => {
  const n = P.length - 1,
    x = clamp(s) * n,
    i = Math.min(n - 1, Math.floor(x)),
    f = x - i,
    p = P[i],
    q = P[i + 1];
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, a: p.a + (q.a - p.a) * f };
};
/** the study's stroke: recorded, drawn later through the ink core */
function stroke(E, o) {
  E.parts.push(o);
}
/** the study's glow: a soft light where a head is (recorded as a part of kind glow) */
function glow(E, x, y, r, a, o = {}) {
  E.parts.push({ glow: true, x, y, r, a, z: o.z ?? 1 });
}

const TAU = Math.PI * 2,
  PI = Math.PI;
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
/** growth 0..1 over d seconds from t0: slow, quick, slow (no overshoot) */
const sig = (t, t0, d) => smooth(0, 1, (t - t0) / d);
const tAt = (y, t0, d) => t0 + d * (0.5 - Math.sin(Math.asin(1 - 2 * clamp(y)) / 3));
/** the damped spring's step answer, a little overshoot: x in settling units (1 = settled) */
const spr = (x) => (x <= 0 ? 0 : 1 - Math.exp(-6 * x) * (Math.cos(9.5 * x) + 0.63 * Math.sin(9.5 * x)));
/** a bone: a part bends by a spring kind ('blade', 'culm', 'head', 'stem', 'bough', 'twig') about a base point; w is how much of the bend each point takes */
const bone = (k, a, x, y, w = 1) => ({ k, a, x, y, w });
const ROD = (s) => 0.75 * (1 - (1 - s) ** 3);
const byDist =
  (x0, y0, L, p = 1) =>
  (s, x, y) =>
    clamp(Math.hypot(x - x0, y - y0) / L) ** p;

const C = {
  leaf: hex('#4b7932'),
  young: hex('#a9c455'),
  under: hex('#a8bc9e'),
  grass: hex('#5b8737'),
  grassY: hex('#a2c05a'),
  straw: hex('#dbc791'),
  fox: hex('#8ea44d'),
  wheatG: hex('#8fae55'),
  wheatR: hex('#d6ad58'),
  plumeY: hex('#b9a58f'),
  plumeR: hex('#efe5cf'),
  stem: hex('#587e37'),
  wood: hex('#5f4d3e'),
  oldWood: hex('#4d4540'),
  bud: hex('#7d4f37'),
  scale: hex('#b07a50'),
  seed: hex('#c49b6b'),
  coty: hex('#7ea248'),
  root: hex('#efe5d0'),
  centre: hex('#6f4f1a'),
  anther: hex('#f0bd45'),
  needle: hex('#2f5a3a'),
  needleY: hex('#93bf5c'),
  vine: hex('#5f8a3c'),
};
const TR = {
  leaf: [0.58, 0.88, 0.26],
  young: [0.84, 0.97, 0.42],
  grass: [0.7, 0.9, 0.3],
  straw: [1, 0.92, 0.62],
  wood: [0.5, 0.4, 0.3],
};
const PETAL = { gold: hex('#f2be44'), rose: hex('#e98aa4'), white: hex('#f4f0e6'), violet: hex('#8d5fcf') };
const PETAL_T = { gold: [1, 0.82, 0.34], rose: [1, 0.6, 0.66], white: [1, 0.97, 0.86], violet: [0.72, 0.52, 1] };
const SHAPES = {
  lance: { p: 0.6, q: 1.15, r: 0.15, nv: 8 },
  oval: { p: 0.5, q: 0.85, r: 0.3, nv: 6 },
  toothed: { p: 0.55, q: 0.95, r: 0.26, nv: 7, serr: 0.17 },
  round: { p: 0.42, q: 0.42, r: 0.42, nv: 0 },
  petalRound: { p: 1.25, q: 0.42, r: 0.34 },
  petalPointed: { p: 0.8, q: 0.95, r: 0.28 },
  sepal: { p: 0.5, q: 1.2, r: 0.2 },
  bud: { p: 0.7, q: 0.75, r: 0.36 },
  spikelet: { p: 0.7, q: 0.8, r: 0.34 },
};
const PF = {};
for (const [k, sh] of Object.entries(SHAPES)) {
  const { p, q } = sh,
    m = p / (p + q),
    nrm = 1 / (m ** p * (1 - m) ** q);
  PF[k] = (s) => {
    s = clamp(s);
    let v = nrm * s ** p * (1 - s) ** q;
    if (sh.serr) {
      const t = (s * 10) % 1,
        d = sh.serr * smooth(0.12, 0.3, s) * (1 - smooth(0.8, 0.96, s));
      v *= 1 - d + d * t;
    }
    return v;
  };
}
const BLADE = (s) => (0.78 + 0.22 * smooth(0, 0.12, s)) * (s < 0.5 ? 1 : ((1 - s) / 0.5) ** 0.85);
function spine(x, y, len, n, head) {
  const P = [{ x, y, a: head(0) }],
    ds = len / n;
  for (let i = 1; i <= n; i++) {
    const a = head((i - 0.5) / n);
    x += Math.cos(a) * ds;
    y += Math.sin(a) * ds;
    P.push({ x, y, a: head(i / n) });
  }
  return P;
}
/** points with headings, from a flat list */
const ptsP = (q) => {
  const P = [],
    n = q.length / 2;
  for (let i = 0; i < n; i++) {
    const j0 = Math.max(0, i - 1),
      j1 = Math.min(n - 1, i + 1);
    P.push({ x: q[2 * i], y: q[2 * i + 1], a: Math.atan2(q[2 * j1 + 1] - q[2 * j0 + 1], q[2 * j1] - q[2 * j0]) });
  }
  return P;
};
/** a small round or oval mark: a short stroke with a round profile (the one form, not a second) */
function dot(E, x, y, rx, ry, ang, o) {
  const c = Math.cos(ang),
    s = Math.sin(ang);
  stroke(E, {
    through: 0,
    rim: 0.6,
    ...o,
    P: spine(x - c * rx, y - s * rx, 2 * rx, 6, () => ang),
    hw: (u) => ry * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) + 0.15,
  });
}
/** the ink being laid: a small wet bead at a growing end; its sun side catches the rim */
function bead(E, x, y, r, z, col, k, air) {
  if (k < 0.03 || r < 0.3) return;
  dot(E, x, y, r, r, 0, { col: mul(col, 0.55), alpha: 0.9 * Math.min(1, k * 3), z, rim: 3, rimPx: 2, air });
}
/** per-leaf look from its own number: hue ±4°, lightness ±6% */
function hueRot(c, deg) {
  const a = (deg * PI) / 180,
    co = Math.cos(a),
    si = Math.sin(a),
    k = (1 - co) / 3,
    q = Math.sqrt(1 / 3) * si;
  return [
    c[0] * (co + k) + c[1] * (k - q) + c[2] * (k + q),
    c[0] * (k + q) + c[1] * (co + k) + c[2] * (k - q),
    c[0] * (k - q) + c[1] * (k + q) + c[2] * (co + k),
  ];
}

// ================================================================ parts: a leaf, a blade, a culm and its head
/** a leaf: a petiole, then a blade whose width opens base first and whose tip uncurls last.
 *  o.n (its own number) varies it: size ±15%, unequal halves (cupped), a gentle twist, hue and lightness, vein count ±1. o.parent is the bone of what carries it. */
function leaf(E, x, y, a, o) {
  const z = o.z ?? 1,
    gs = Math.cos(a) >= 0 ? 1 : -1,
    op = o.open ?? 1,
    name = o.shape || 'oval',
    sh = SHAPES[name],
    pf = PF[name];
  const vr = o.n != null ? rng(o.n, 'look') : null,
    hueD = vr ? (vr() - 0.5) * 8 : 0,
    litD = vr ? 1 + (vr() - 0.5) * 0.12 : 1,
    sizeK = vr ? 1 + (vr() - 0.5) * 0.3 : 1,
    cup = vr ? (vr() - 0.5) * 0.24 : 0,
    nvD = vr ? Math.round((vr() - 0.5) * 2.2) : 0,
    tw = vr ? (vr() - 0.5) * 1.2 : 0;
  const own = { x, y, w: 1 },
    air = [o.parent || null, own],
    fl = o.fl;
  if (o.pet > 0.5) {
    const PP = spine(x, y, o.pet, 3, (s) => a + 0.2 * gs * s);
    stroke(E, {
      P: PP,
      hw: () => o.petW || 0.9,
      col: C.stem,
      T: TR.leaf,
      through: 0.3,
      z: z - 0.001,
      rim: 0.5,
      air,
      fl,
    });
    x = PP[3].x;
    y = PP[3].y;
  }
  const len = o.len * sizeK;
  if (len < 1) return;
  const folded = o.fold === 'folded',
    curl = folded ? 0.3 * (1 - op) : (1 - op) * 2.6,
    cs = o.curlSide || gs;
  const P = spine(
    x,
    y,
    len,
    sh.serr ? 34 : 12,
    (s) => a + (o.droop ?? 0.3) * gs * s ** 1.6 + cs * curl * s ** 2.4 + (o.tw || 0) * s,
  );
  const W = len * sh.r * (o.wf ?? 1),
    twK = (s) => Math.max(0.4, Math.abs(Math.cos(tw * s)));
  let hl, hr;
  if (folded) {
    hl = (s) => W * pf(s) * (0.45 + 0.55 * op);
    hr = (s) => W * pf(s) * clamp(op * 1.35 - 0.35);
  } else if (op >= 1) hl = hr = (s) => W * pf(s);
  else hl = hr = (s) => W * pf(s) * clamp(op * 1.8 - s * 0.8, 0.07, 1);
  const L0 = hl,
    R0 = hr;
  hl = (s) => L0(s) * (1 + cup) * twK(s);
  hr = (s) => R0(s) * (1 - cup) * twK(s);
  const m = o.mature ?? 1,
    col = mul(hueRot(mix(o.youngC || C.young, o.leafC || C.leaf, m), hueD), litD);
  return stroke(E, {
    P,
    hwL: hl,
    hwR: hr,
    col,
    T: mix(TR.young, TR.leaf, m),
    through: 0.84,
    veins: 'net',
    nv: Math.max(3, (sh.nv || 0) + nvD),
    z,
    air,
    fl,
    flip0: o.flip || 0,
    flipAir: o.flipAir ? 1 : 0,
  });
}
function blade(E, b, age, x0, y0, z, S) {
  const gr = sig(age, b.tb, 3.6);
  if (gr <= 0.001) return;
  const x = x0 + b.dx * S,
    len = b.L * S * (0.03 + 0.97 * gr),
    cu = b.curl * gr ** 1.4,
    tw = b.tw || 0;
  const P = spine(x, y0, len, 9, (s) => -PI / 2 + b.lean * (0.5 + 0.5 * gr) + cu * s * s);
  const wd = b.wd * S,
    air = [null, bone('blade', 0.85, x, y0, ROD)];
  // a blade turns along its length, so it narrows where it shows its edge
  stroke(E, {
    P,
    hw: (s) => wd * BLADE(s) * (0.55 + 0.45 * Math.abs(Math.cos(tw * s))),
    col: mix(C.grassY, C.grass, smooth(0.3, 1, gr)),
    T: TR.grass,
    through: 0.85,
    veins: z > 0.5 ? 'parallel' : null,
    z,
    veinW: 0.5,
    air,
    fl: [b.n, 0.07, 0.45],
  });
  if (gr < 0.985) bead(E, x, y0 - wd * 0.4, wd * 0.6, z, C.grass, 1 - gr);
}
const HEADL = { foxtail: 0.085, wheat: 0.1, plume: 0.17 };
function culm(E, c, age, x0, y0, z, S, kind, opt) {
  const e = sig(age, c.tb, 4.5);
  if (e <= 0.001) return;
  const x = x0 + c.dx * S,
    hd = sig(age, c.tb + 3.6, 2.6),
    op = sig(age, c.tb + 5, 3),
    ripe = sig(age, c.tb + 6.4, 4.5);
  const nod = (opt.droop ?? 0.5) * (0.2 * hd + 0.8 * ripe) * (kind === 'plume' ? 0.55 : 1),
    len = c.L * S * e,
    w0 = S * 0.0042;
  const P = spine(x, y0, len, 12, (s) => -PI / 2 + c.lean + c.side * nod * 0.5 * smooth(0.75, 1, s));
  const own = bone('culm', 0.5, x, y0, ROD);
  if (e > 0.25) {
    const q = at(P, 0.6),
      fg = sig(age, c.tb + 1, 3),
      fl = S * c.L * 0.3 * fg;
    if (fl > 1)
      stroke(E, {
        P: spine(q.x, q.y, fl, 8, (s) => q.a - c.side * (0.3 + 0.55 * s)),
        hw: (s) => w0 * 1.5 * BLADE(s),
        col: mix(C.grass, C.straw, ripe * 0.6),
        T: TR.grass,
        through: 0.8,
        veins: z > 0.5 ? 'parallel' : null,
        z: z - 0.004,
        air: [bone('culm', 0.5, x, y0, ROD(0.6)), bone('blade', 0.5, q.x, q.y, (s) => s)],
      });
  }
  stroke(E, {
    P,
    hw: (s) => w0 * (1 - 0.45 * s) + w0 * 1.1 * (1 - hd) * smooth(0.72, 0.9, s) * (1 - smooth(0.94, 1, s)) * e,
    col: mix(C.stem, C.straw, ripe * 0.75),
    T: TR.grass,
    through: 0.45,
    z,
    air: [null, own],
  });
  if (hd > 0.005) {
    const tp = P[P.length - 1];
    head(
      E,
      kind,
      tp.x,
      tp.y,
      tp.a,
      S * HEADL[kind] * (opt.hl ?? 1) * hd,
      { open: op, ripe, z: z + 0.002, nod, side: c.side, n: c.n, full: opt.full ?? 1 },
      bone('culm', 0.5, x, y0, 0.75),
    );
  }
}
/** a head: a volume of fine fibres, not a shape with hairs. Its mass is a few very soft strokes; its fibres are hairlines. Light sorts nothing here:
 *  the shader decides which fibres glow and which catch the rim, so the geometry is the same under any sun. The wisps trail the body in the air. */
const HEAD_T = { plume: [1, 0.96, 0.84], foxtail: [1, 0.93, 0.62], wheat: [1, 0.88, 0.5] },
  HEAD_LAG = { plume: [0.5, 1.25], foxtail: [0.5, 0.8], wheat: [0.5, 0.65] };
function head(E, kind, x, y, a, len, st, carrier) {
  if (len < 1.5) return;
  const z = st.z,
    open = st.open,
    full = st.full ?? 1,
    R = (name) => rng(st.n, name),
    ca = Math.cos(a),
    sa = Math.sin(a);
  const Wd = (lx, ly) => [x + ca * lx - sa * ly, y + sa * lx + ca * ly];
  const [lb, lw] = HEAD_LAG[kind],
    lag = (f) => ({ k: 'head', a: 0.6 * f, k2: 'culm', a2: -0.6 * f, x, y, w: 1 });
  const body = [carrier, lag(lb)],
    wisp = [carrier, lag(lw)],
    T = HEAD_T[kind];
  const Pl = spine(0, 0, len, 12, (s) => st.side * st.nod * 1.15 * s),
    Pw = Pl.map((p) => {
      const [wx, wy] = Wd(p.x, p.y);
      return { x: wx, y: wy, a: p.a + a };
    });
  const thK = { plume: 1, foxtail: 0.85, wheat: 0.7 }[kind];
  const youngC = { plume: C.plumeY, foxtail: C.fox, wheat: C.wheatG }[kind],
    ripeC = { plume: C.plumeR, foxtail: C.straw, wheat: C.wheatR }[kind];
  const base = mix(youngC, ripeC, kind === 'plume' ? clamp(st.ripe * 0.7 + open * 0.4) : st.ripe);
  const mass = (hl, hr, col, alpha, blur, th) =>
    stroke(E, { P: Pw, hwL: hl, hwR: hr, col, T, through: th, z, alpha, soft: blur, rim: 0, air: body });
  const fa = kind === 'wheat' ? 0.8 : kind === 'foxtail' ? 0.45 : 0.42;
  const fibre = (x0, y0, ang, l, c, outness, layer, u) => {
    const ex = x0 + Math.cos(ang) * l,
      ey = y0 + Math.sin(ang) * l,
      mx = (x0 + ex) / 2 - Math.sin(ang) * l * c,
      my = (y0 + ey) / 2 + Math.cos(ang) * l * c;
    const q = [],
      k = 4;
    for (let i = 0; i <= k; i++) {
      const t = i / k,
        v = 1 - t,
        lx = v * v * x0 + 2 * v * t * mx + t * t * ex,
        ly = v * v * y0 + 2 * v * t * my + t * t * ey,
        [wx, wy] = Wd(lx, ly);
      q.push(wx, wy);
    }
    const out = layer === 'out';
    stroke(E, {
      P: ptsP(q),
      hw: () => (kind === 'wheat' ? 0.3 : out ? 0.25 : kind === 'plume' ? 0.25 : 0.3),
      line: true,
      fibre: true,
      col: base,
      T,
      through: thK * (out ? 1 : 0.5),
      z,
      alpha: out ? fa * 0.95 : fa,
      soft: out && kind !== 'wheat' ? 1.2 : 0,
      rim: out && u < 0.55 ? 1 : 0,
      air: out ? wisp : body,
    });
  };
  if (kind === 'plume') {
    const env = (s) => Math.sin(PI * clamp(s * 1.04)) ** 0.75,
      spread = 0.35 + 0.65 * open;
    mass(
      (s) => len * 0.2 * env(s) * spread * (st.side > 0 ? 1.15 : 0.7),
      (s) => len * 0.2 * env(s) * spread * (st.side > 0 ? 0.7 : 1.15),
      base,
      0.1 + 0.16 * open,
      len * 0.09,
      thK,
    );
    mass(
      (s) => len * 0.06 * env(s) * spread,
      (s) => len * 0.06 * env(s) * spread,
      base,
      0.24 + 0.16 * open,
      len * 0.03,
      thK * 0.6,
    );
    stroke(E, {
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
      air: body,
    });
    const NB = Math.round(30 * full),
      down = PI / 2 - a;
    for (let i = 0; i < NB; i++) {
      const r = R('branch:' + i),
        s = clamp(0.03 + (0.94 * (i + r() * 0.8)) / NB),
        p = at(Pl, s),
        sd = r() < 0.68 ? st.side : -st.side;
      let ang = p.a + sd * (0.22 + 0.5 * open) * (0.6 + 0.7 * r());
      ang += 0.22 * open * Math.sin(down - ang);
      const bl = len * (0.12 + 0.26 * env(s)) * (0.35 + 0.65 * open) * (0.7 + 0.5 * r());
      fibre(p.x, p.y, ang, bl, (r() - 0.5) * 0.15, 0.2, 'in', r());
      const nh = Math.round((8 + 8 * r()) * full);
      for (let j = 0; j < nh; j++) {
        const t = 0.12 + 0.88 * r(),
          x0 = p.x + Math.cos(ang) * bl * t,
          y0 = p.y + Math.sin(ang) * bl * t;
        let ha = ang + (r() - 0.5) * (0.5 + 0.8 * open);
        ha += 0.3 * open * Math.sin(down - ha);
        const hl = len * (0.035 + 0.075 * r()) * (0.3 + 0.7 * open),
          outness = t * (bl / (len * 0.3));
        fibre(x0, y0, ha, hl, (r() - 0.5) * 0.6, outness, outness > 0.55 || s > 0.85 ? 'out' : 'in', r());
      }
    }
  } else if (kind === 'foxtail') {
    const hw = (s) => len * 0.05 * Math.sin(PI * Math.min(1, s * 1.03)) ** 0.5 * (0.6 + 0.4 * open),
      bl0 = len * 0.17 * (0.35 + 0.65 * open);
    const halo = (s) => hw(s) + bl0 * 0.75 * Math.sin(PI * clamp(s * 1.03)) ** 0.4;
    mass(halo, halo, base, 0.3, len * 0.05, thK);
    const core = mul(base, 0.8);
    mass(hw, hw, core, 0.92, Math.max(1, len * 0.018), thK * 0.4);
    const rc = R('core');
    for (let i = 0; i < 46; i++) {
      const s = 0.04 + 0.92 * rc(),
        p = at(Pl, s),
        off = (rc() - 0.5) * 1.4 * hw(s),
        [wx, wy] = Wd(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off);
      dot(E, wx, wy, len * 0.016, len * 0.011, p.a + a, {
        col: mul(core, rc() < 0.5 ? 0.7 : 1.1),
        alpha: 0.45,
        z,
        through: 0.3,
        rim: 0,
        air: body,
      });
    }
    const NB = Math.round(260 * full);
    for (let i = 0; i < NB; i++) {
      const r = R('bristle:' + i),
        s = 0.02 + 0.96 * r(),
        p = at(Pl, s),
        sd = r() < 0.5 ? -1 : 1,
        az = r(),
        proj = Math.sqrt(az);
      const ang = p.a + sd * (0.45 + 0.85 * r()) * proj,
        l = (len * 0.12 + bl0 * r()) * (0.5 + 0.5 * proj) * Math.min(1, Math.sin(PI * clamp(s * 1.05)) * 1.6 + 0.2);
      const o = hw(s) * 0.7 * proj * sd;
      fibre(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, ang, l, (r() - 0.5) * 0.08, proj, 'out', r());
    }
  } else {
    const N = Math.max(4, Math.round(11 * full)),
      sl = len * 0.15 * (0.65 + 0.35 * open);
    mass(
      () => len * 0.06,
      () => len * 0.06,
      base,
      0.45,
      len * 0.03,
      thK,
    );
    stroke(E, {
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
      air: body,
    });
    const glume = (qx, qy, ang, size, c) => {
      const [wx, wy] = Wd(qx, qy);
      stroke(E, {
        P: spine(wx, wy, size, 5, () => ang + a),
        hw: (u) => size * 0.34 * PF.spikelet(u),
        col: c,
        T,
        through: thK * 0.8,
        z,
        alpha: 0.9,
        soft: 0.8,
        rim: 0.8,
        air: body,
      });
    };
    for (let i = N - 1; i >= 0; i--)
      for (const sd of [-1, 1]) {
        const s = 0.05 + (0.88 * (i + (sd > 0 ? 0.5 : 0))) / N,
          p = at(Pl, s),
          qx = p.x - Math.sin(p.a) * sd * len * 0.03,
          qy = p.y + Math.cos(p.a) * sd * len * 0.03,
          ang = p.a + sd * 0.36;
        const r = R('spikelet:' + i + ':' + sd),
          shade = 0.85 + 0.25 * r();
        glume(qx, qy, ang - sd * 0.12, sl, mul(base, shade * 0.85));
        glume(qx, qy, ang + sd * 0.1, sl * 0.9, mul(base, shade));
        glume(qx + Math.cos(ang) * sl * 0.12, qy + Math.sin(ang) * sl * 0.12, ang, sl * 0.72, mul(base, shade * 1.08));
        const al = len * (0.6 + 0.35 * r()) * open,
          aa = p.a + sd * (0.1 + 0.12 * s) + (r() - 0.5) * 0.05,
          ua = r(),
          tx = qx + Math.cos(ang) * sl * 0.9,
          ty = qy + Math.sin(ang) * sl * 0.9;
        if (al > 1) fibre(tx, ty, aa, al, 0, 0.8, 'out', ua);
      }
  }
  const [mx, my] = Wd(len * 0.5, 0);
  if (kind !== 'wheat')
    glow(E, mx, my, len * (kind === 'plume' ? 0.6 : 0.45), (kind === 'plume' ? 0.26 : 0.16) * (0.4 + 0.6 * open), {
      z,
      air: body,
    });
}
// ================================================================ growths: each a pure function of (number, settings, age)
function tuftGenome(no, n, nh, height) {
  const B = [],
    Cm = [];
  for (let i = 0; i < n; i++) {
    const r = rng(no, 'blade:' + i),
      out = r(),
      sd = r() < 0.5 ? -1 : 1;
    B.push({
      tb: 0.3 + (i / n) * 6.5 + r() * 0.9,
      L: (0.2 + 0.17 * r()) * (1 - 0.4 * out) * height,
      lean: sd * (0.04 + 0.5 * out * out) + (r() - 0.5) * 0.08,
      curl: sd * (0.3 + 1.2 * out) * (0.5 + 0.6 * r()),
      wd: 0.0075 + 0.005 * r(),
      dx: (r() - 0.5) * 0.05 * (0.4 + out),
      zj: (r() - 0.5) * 0.05,
      n: partNo(no, 'blade:' + i + ':air'),
      tw: (r() - 0.5) * 3,
    });
  }
  for (let j = 0; j < nh; j++) {
    const r = rng(no, 'culm:' + j),
      sd = r() < 0.5 ? -1 : 1;
    Cm.push({
      tb: 6.2 + j * 0.9 + r() * 0.7,
      L: (0.42 + 0.16 * r()) * height,
      lean: sd * (0.03 + 0.2 * r()),
      side: sd,
      dx: (r() - 0.5) * 0.035,
      zj: (r() - 0.5) * 0.03,
      n: partNo(no, 'culm:' + j + ':head'),
    });
  }
  return { B, C: Cm };
}
function drawTuft(E, G, age, x0, y0, z, S, kind, opt = {}) {
  const items = [...G.B.map((b) => ({ b, z: b.zj })), ...G.C.map((c) => ({ c, z: c.zj }))].sort((a, b) => a.z - b.z);
  for (const it of items)
    it.b ? blade(E, it.b, age, x0, y0, z + it.z, S) : culm(E, it.c, age, x0, y0, z + it.z, S, kind, opt);
}

function drawSeedling(E, no, age, x0, yG, S, P) {
  const side = rng(no, 'side')() < 0.5 ? 1 : -1,
    wob = partNo(no, 'root'),
    z = 0.92;
  const sy = yG + S * 0.075,
    sz = S * 0.034 * (1 + 0.18 * sig(age, 0, 1.6));
  const coat = 1 - sig(age, 7, 3);
  if (coat > 0.02) {
    const split = sig(age, 2.4, 1.5);
    for (const sd of [-1, 1]) {
      const ang = (side > 0 ? 0 : PI) + sd * 0.35 * split;
      stroke(E, {
        P: spine(x0 - Math.cos(ang) * sz * 0.5, sy - Math.sin(ang) * sz * 0.5 + sd * split * 2, sz, 8, () => ang),
        hwL: (s) => sz * 0.55 * PF.oval(s) * (sd > 0 ? 1 : 0.15 + 0.85 * (1 - split)),
        hwR: (s) => sz * 0.55 * PF.oval(s) * (sd < 0 ? 1 : 0.15 + 0.85 * (1 - split)),
        col: C.seed,
        through: 0,
        z,
        rim: 0,
        flat: true,
        alpha: coat,
      });
      if (split < 0.05) break;
    }
  }
  if (P.below) {
    const rl = S * 0.32 * sig(age, 1, 8.5);
    if (rl > 1) {
      const a0 = PI / 2 + side * 1.1,
        RP = spine(
          x0 + side * sz * 0.3,
          sy + sz * 0.15,
          rl,
          14,
          (s) =>
            PI / 2 +
            (a0 - PI / 2) * Math.exp((-s * rl) / (S * 0.035)) +
            0.18 * (vnoise(wob, 4, (s * rl) / (S * 0.06)) - 0.5),
        );
      for (let i = 0; i < 4; i++) {
        const tb = 5.5 + i * 0.9,
          ll = S * (0.08 - 0.012 * i) * sig(age, tb, 4);
        if (ll < 1) continue;
        const q = at(RP, 0.3 + 0.13 * i),
          sd = i % 2 ? 1 : -1,
          b0 = q.a + sd * 1.05;
        stroke(E, {
          P: spine(q.x, q.y, ll, 6, (s) => b0 + (PI / 2 - b0) * 0.45 * s),
          hw: (s) => S * 0.0022 * (1 - 0.5 * s),
          col: C.root,
          through: 0,
          z,
          rim: 0,
          flat: true,
        });
      }
      stroke(E, {
        P: RP,
        hw: (s) => S * 0.0045 * (1 - 0.55 * s) + 0.4,
        col: C.root,
        through: 0,
        z,
        rim: 0,
        flat: true,
      });
      if (rl > S * 0.05)
        for (let i = 0; i < 16; i++) {
          const s = 1 - (S * 0.012 + (i / 16) * S * 0.045) / rl;
          if (s < 0) break;
          const q = at(RP, s),
            sd = i % 2 ? 1 : -1,
            hl = S * 0.009 * (0.6 + 0.4 * rng(no, 'root:hair:' + i)());
          stroke(E, {
            P: ptsP([
              q.x,
              q.y,
              q.x - Math.sin(q.a) * sd * hl + Math.cos(q.a) * hl * 0.3,
              q.y + Math.cos(q.a) * sd * hl + Math.sin(q.a) * hl * 0.3,
            ]),
            hw: () => 0.25,
            line: true,
            flat: true,
            col: mul(C.root, 0.8),
            alpha: 0.55,
            z,
            soft: 0,
            rim: 0,
          });
        }
      if (age < 9.5) {
        const tp = RP[RP.length - 1];
        bead(E, tp.x, tp.y, S * 0.0035, z, C.root, 1 - sig(age, 1, 8.5));
      }
    }
  }
  const hl = S * 0.27 * sig(age, 2.6, 5.5);
  if (hl < 1) return;
  const hook = PI * 0.92 * (1 - sig(age, 6.8, 2.6)),
    stemB = bone('stem', 0.15, x0, sy, (s, x, y) => clamp((sy - y) / (S * 0.4)) ** 2);
  const HP = spine(
    x0,
    sy,
    hl,
    16,
    (s) => -PI / 2 + side * hook * smooth(0.5, 1, s) + 0.06 * side * s + E.photo(x0) * 0.08 * s,
  );
  const tip = HP[HP.length - 1];
  const green = sig(age, 5.8, 3),
    spread = 0.07 + 1.3 * spr((age - 8.1) / 2.6),
    cl = S * 0.058 * (1 + 0.45 * sig(age, 8, 4));
  const coty = (sd) =>
    leaf(E, tip.x, tip.y, tip.a + sd * spread, {
      len: cl,
      shape: 'round',
      z: z + sd * 0.004,
      mature: 1,
      youngC: C.seed,
      leafC: mix(C.seed, C.coty, green),
      droop: 0.1 * green,
      open: 1,
      fold: 'rolled',
      parent: stemB,
    });
  coty(-1);
  stroke(E, {
    P: HP,
    hw: (s) => S * 0.0062 * (1 - 0.2 * s),
    col: mix(hex('#cfd7a0'), C.stem, green),
    T: TR.young,
    through: 0.5,
    z,
    air: [stemB],
  });
  const i1 = S * 0.13 * sig(age, 8.8, 4),
    i2 = S * 0.12 * sig(age, 11.4, 5);
  if (i1 > 0.5) {
    const ph = E.photo(x0) * 0.12,
      EP = spine(tip.x, tip.y, i1 + i2, 10, (s) => -PI / 2 + ph * s + 0.05 * side * Math.sin(PI * s)),
      n1 = at(EP, i1 / (i1 + i2)),
      ntop = EP[EP.length - 1];
    const pair = (q, tb, len, zz) => {
      for (const sd of [-1, 1]) {
        const sw = 0.12 + 0.95 * spr((age - tb) / 2.8);
        if (age < tb) continue;
        const n = partNo(no, 'pair:' + tb + ':' + sd);
        leaf(E, q.x, q.y, q.a + sd * sw * 1.05, {
          len: len * (0.22 + 0.78 * sig(age, tb, 4.8)),
          shape: P.shape,
          open: sig(age, tb + 0.2, 3.4),
          mature: sig(age, tb + 2, 5),
          z: zz + sd * 0.004,
          droop: 0.4,
          pet: S * 0.018 * sig(age, tb, 3),
          petW: S * 0.0016,
          n,
          parent: stemB,
          fl: [n, 0.3, 0.5],
          flipAir: true,
        });
      }
    };
    stroke(E, {
      P: EP,
      hw: (s) => S * 0.0045 * (1 - 0.35 * s),
      col: C.stem,
      T: TR.young,
      through: 0.45,
      z,
      air: [stemB],
    });
    pair(n1, 9.6, S * 0.15, z + 0.01);
    if (i2 > 0.5) pair(ntop, 12.6, S * 0.12, z + 0.012);
    if (age < 16) bead(E, ntop.x, ntop.y, S * 0.004, z, C.stem, 1 - sig(age, 8.8, 7.5), [stemB]);
  }
  coty(1);
}

function drawShrub(E, no, age, x0, y0, z, S, P) {
  const plast = 1.2,
    el = 2.4,
    axes = [],
    leaves = [],
    N0 = 10,
    azi0 = rng(no, 'phyllotaxis')() * TAU;
  const plant = bone('stem', 0.35, x0, y0, (s, x, y) => clamp((y0 - y) / (S * 0.75)) ** 1.5);
  function grow(id, x, y, a, birth, order, N, Lk, azi, zz) {
    const ax = { pts: [{ x, y, a }], order, zz, leavesAt: [], kids: [], growing: false, n: partNo(no, id) };
    let ca = a;
    for (let k = 0; k < N; k++) {
      const tb = birth + k * plast;
      if (age < tb) break;
      const e = sig(age, tb, el),
        l = Lk * (1 - (order ? 0.07 : 0.04) * k) * (0.04 + 0.96 * e);
      if (e < 1 || (k === N - 1 && age < tb + el)) ax.growing = true;
      const r = rng(no, id + ':node:' + k),
        turn = r(),
        Hn = [
          [r(), r(), r()],
          [r(), r(), r()],
        ];
      ca += (turn - 0.5) * 0.16;
      const p = ax.pts[ax.pts.length - 1];
      if (order === 0) ca += (-PI / 2 - ca) * 0.2 + E.photo(p.x) * 0.035;
      else ca += (Math.cos(ca) >= 0 ? 1 : -1) * 0.035;
      const ex = p.x + Math.cos(ca) * l,
        ey = p.y + Math.sin(ca) * l;
      ax.pts.push({ x: p.x + Math.cos(ca) * l * 0.5, y: p.y + Math.sin(ca) * l * 0.5, a: ca }, { x: ex, y: ey, a: ca });
      const phis = P.phyl === 'opposite' ? [azi + (k * PI) / 2, azi + (k * PI) / 2 + PI] : [azi + k * 2.39996];
      let nl = 0;
      phis.forEach((phi, pi) => {
        const cp = Math.cos(phi),
          sp = Math.sin(phi),
          sd = cp >= 0 ? 1 : -1,
          tl = tb + 0.35;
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
            n: partNo(no, id + ':node:' + k + ':leaf:' + pi),
          });
        }
        if (order < 2 && k < N - 2 && k > 0) {
          const tbr = tb + plast * (0.5 + P.dom * 6) * (order ? 1.5 : 1) * (0.8 + 0.4 * Hn[pi][1]);
          if (age > tbr && Hn[pi][2] < (order ? 0.5 : 0.92)) {
            const na = ca + sd * P.angle * (0.45 + 0.55 * Math.abs(cp));
            ax.kids.push({
              at: ax.pts.length - 1,
              kid: grow(
                id + '.' + k + '.' + pi,
                ex,
                ey,
                na,
                tbr,
                order + 1,
                Math.max(2, Math.round((N - k) * (0.85 - 0.4 * P.dom))),
                Lk * 0.8,
                phi + 1.1,
                zz + sp * 0.02,
              ),
            });
          }
        }
      });
      ax.leavesAt.push(nl);
    }
    axes.push(ax);
    return ax;
  }
  const root = grow('axis', x0, y0, -PI / 2, 0, 0, N0, S * 0.072, azi0, z);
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
    const sw = spr((age - lf.tl) / 2.6),
      fore = 0.6 + 0.4 * Math.abs(lf.cp);
    leaf(E, lf.x, lf.y, lf.a + lf.sd * (0.12 + 0.95 * sw) * (0.55 + 0.45 * Math.abs(lf.cp)), {
      len: S * (lf.order ? 0.058 : 0.07) * (0.25 + 0.75 * sig(age, lf.tl, 4.5)) * fore,
      wf: 0.62 + 0.38 * Math.abs(lf.sp),
      shape: P.shape,
      open: sig(age, lf.tl + 0.15, 3),
      mature: sig(age, lf.tl + 1.2, 5),
      z: lf.zz,
      droop: 0.35,
      pet: S * 0.012 * sig(age, lf.tl, 3),
      petW: S * 0.0014,
      n: lf.n,
      parent: plant,
      fl: [lf.n, 0.35, 0.5 + (lf.n % 7) * 0.05],
      flipAir: true,
    });
  };
  leaves.sort((a, b) => a.zz - b.zz);
  for (const lf of leaves) if (lf.zz < z) drawLeaf(lf);
  axes.sort((a, b) => b.order - a.order);
  for (const ax of axes) {
    if (ax.pts.length < 2) continue;
    const np = ax.pts.length - 1,
      W = ax.w;
    stroke(E, {
      P: smoothAxis(ax.pts),
      hw: (s) => {
        const x = s * np,
          i = Math.min(np - 1, Math.floor(x)),
          f = x - i;
        return S * 0.0013 * Math.sqrt(W[i] + (W[i + 1] - W[i]) * f) + 0.45;
      },
      col: mix(C.stem, C.wood, ax.order ? 0 : 0.35),
      bark: ax.order ? false : 0.35,
      seed: (ax.n % 997) / 997,
      T: TR.young,
      through: 0.4,
      z: ax.zz,
      air: [plant],
    });
    if (ax.growing) {
      const tp = ax.pts[np];
      bead(E, tp.x, tp.y, S * 0.0038, ax.zz, C.stem, 1, [plant]);
    }
  }
  for (const lf of leaves) if (lf.zz >= z) drawLeaf(lf);
}
/** an axis given as straight internodes, curved: each point's heading becomes the mean of its neighbours' directions (so the stroke bends, not kinks) */
function smoothAxis(P) {
  if (P.length < 3) return P;
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)],
      b = P[Math.min(P.length - 1, i + 1)];
    return { x: p.x, y: p.y, a: Math.atan2(b.y - a.y, b.x - a.x) };
  });
}

// ================================================================ a branch: curved internodes, kinks at nodes, collars, stubs and scars; broadleaf or conifer; young twig to old bough
/** the woody frame, a pure function of the branch's number and its kind and age (years 0..1). Local units: the whole is about S long. */
function boughFrame(no, P, S, mir) {
  const con = P.type === 'conifer',
    yrs = P.years ?? 0.6,
    maxO = yrs < 0.25 ? 1 : yrs < 0.62 ? 2 : 3,
    axes = [];
  function grow(id, x, y, a, len, order, stub) {
    const r0 = rng(no, 'bough:' + id),
      N = stub ? 1 : con ? (order ? 7 : 10) : order ? 4 + Math.floor(r0() * 2) : 6 + Math.floor(r0() * 2);
    const ax = { id, order, stub, len, pts: [{ x, y, a }], nodes: [], kids: [], n: partNo(no, 'bough:' + id) };
    let h = a,
      px = x,
      py = y;
    const seg = len / N,
      SUB = stub ? 2 : 6;
    for (let k = 0; k < N; k++) {
      const r = rng(no, 'bough:' + id + ':node:' + k),
        u = (k + 1) / N;
      // a node: a zigzag on the broadleaf (each twig's tip dies back and a side bud carries on), a kink away from a side shoot
      const zz = con || stub ? 0 : (k % 2 ? 1 : -1) * (0.05 + 0.06 * r()) * (order ? 1.3 : 0.5);
      const kidHere = !stub && order < maxO && k >= 1 && k < N - 1 && (con ? true : r() < (order ? 0.6 : 0.85));
      const kside = r() < 0.5 ? -1 : 1,
        isStub = !con && kidHere && order < 2 && r() < 0.16;
      const turn = zz + (kidHere && !con ? -kside * 0.06 : 0);
      for (let j = 0; j < SUB; j++) {
        if (j < 2) h += turn / 2; // the kink at a node, spread over a short length so it bends rather than breaks
        // the internode bends: long laterals sag under their weight, tips reach up a little
        const v = (k + (j + 0.5) / SUB) / N,
          sag = ((order ? (con ? 0.07 : 0.045) : 0.035) * (0.5 + yrs)) / SUB,
          reach = ((con ? 0.12 : 0.1) * smooth(0.55, 1, v)) / SUB;
        h += sag * Math.sin(PI / 2 - h) * (order || !con ? 1 : 0.3) + reach * Math.sin(-PI / 2 - h);
        px += (Math.cos(h) * seg) / SUB;
        py += (Math.sin(h) * seg) / SUB;
        ax.pts.push({ x: px, y: py, a: h });
      }
      if (kidHere) {
        const sides = con ? [-1, 1] : [kside];
        for (const sd of sides) {
          const kl = isStub
            ? len * 0.06
            : con
              ? len * 0.55 * (1 - u * 0.7) * (0.85 + 0.3 * r())
              : len * (0.42 + 0.25 * r()) * (1 - u * 0.45);
          let ka = h + sd * (con ? 0.8 + 0.15 * r() : 0.5 + 0.38 * r());
          if (!con && Math.sin(ka) > 0.35 && r() < 0.75) ka = h - sd * (0.5 + 0.3 * r()); // broadleaf shoots mostly reach up and out, not down
          if (kl > S * 0.03) {
            const kid = grow(id + '.' + k + (sd > 0 ? 'r' : 'l'), px, py, ka, kl, order + 1, isStub);
            ax.kids.push({ at: ax.pts.length - 1, kid });
            ax.nodes.push(ax.pts.length - 1);
          }
        }
      }
    }
    axes.push(ax);
    return ax;
  }
  const a0 = mir > 0 ? -0.22 : PI + 0.22,
    root = grow('axis', 0, 0, a0 + mir * (con ? 0.05 : 0.12), S * (0.5 + 0.38 * yrs), 0, false);
  // Leonardo: the area of an axis at a point is the sum of what it carries beyond; it swells a little at each collar
  const tipA = (S * 0.0026) ** 2,
    lenA = S * 1.4e-5;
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
  const k = (S * (0.0045 + 0.017 * yrs)) / Math.sqrt(root.A[0]);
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
  const F = boughFrame(no, P, S, mir),
    con = F.con,
    yrs = F.yrs;
  const wp = (p) => ({ x: ox + p.x, y: oy + p.y, a: p.a });
  const bough = bone('bough', 0.12, ox, oy, byDist(ox, oy, S * 0.9, 1.3));
  const axes = [...F.axes].sort((a, b) => b.order - a.order);
  const later = [];
  for (const ax of axes) {
    const Pw = smoothAxis(ax.pts.map(wp)),
      n = Pw.length - 1,
      b0 = Pw[0],
      twig = ax.order ? bone('twig', 0.22, b0.x, b0.y, byDist(b0.x, b0.y, ax.len)) : null;
    const air = [bough, twig],
      old = clamp(yrs * (1 - 0.38 * ax.order));
    const col = ax.stub
      ? mix(C.oldWood, [150, 140, 128], 0.35)
      : mix(mix(C.stem, C.wood, clamp(0.35 + yrs * 0.9 - ax.order * 0.25)), C.oldWood, old * 0.5);
    stroke(E, {
      P: Pw,
      hw: (s) => {
        const x = s * n,
          i = Math.min(n - 1, Math.floor(x)),
          f = x - i;
        return ax.hw[i] + (ax.hw[i + 1] - ax.hw[i]) * f;
      },
      col,
      bark: old,
      seed: (ax.n % 997) / 997,
      T: TR.wood,
      through: ax.order >= 2 ? 0.15 : 0.05,
      z: z - 0.001 * ax.order,
      rim: 1,
      air,
    });
    // bud scars: small bumps along older wood, from the axis's own stream
    if (!ax.stub && ax.order < 2 && yrs > 0.2) {
      const r = rng(no, 'bough:' + ax.id + ':scars'),
        m = Math.round(3 + 5 * yrs);
      for (let i = 0; i < m; i++) {
        const s = 0.1 + 0.8 * r(),
          q = at(Pw, s),
          sd = r() < 0.5 ? -1 : 1,
          hw = ax.hw[Math.round(s * n)];
        dot(E, q.x - Math.sin(q.a) * sd * hw * 0.55, q.y + Math.cos(q.a) * sd * hw * 0.55, hw * 0.28, hw * 0.2, q.a, {
          col: mul(col, 0.78),
          z: z - 0.001 * ax.order + 0.0005,
          rim: 0.4,
          air,
        });
      }
    }
    if (ax.stub) continue;
    if (con) {
      // needles in rows on both sides, angled forward; this year's tips paler, lengthening in spring
      const r = rng(no, 'bough:' + ax.id + ':needles'),
        len = ax.len,
        step = S * 0.011,
        from = ax.order ? 0.06 : 0.45,
        count = Math.floor((len * (1 - from)) / step);
      const cand = sig(age, 1.5 + (1 - ax.order / 3) * 1.5, 7),
        tipLen = len * 0.16 * cand;
      for (let i = 0; i <= count; i++) {
        const s = from + ((1 - from) * i) / Math.max(1, count),
          q = at(Pw, s),
          young = s > 1 - 0.16 * cand;
        for (const sd of [-1, 1]) {
          const nl = S * (0.019 + 0.008 * r()) * (young ? 0.55 + 0.45 * cand : 1) * (ax.order ? 1 : 1.15),
            na = q.a + sd * (0.7 + 0.25 * r()),
            cv = (r() - 0.5) * 0.3;
          const hi = Math.min(ax.hw.length - 1, Math.round(s * (ax.hw.length - 1))),
            off = (ax.hw[hi] * 0.9) / Math.max(0.3, Math.abs(Math.sin(na - q.a))),
            bx = q.x + Math.cos(na) * off,
            by = q.y + Math.sin(na) * off; // the needle starts at the bark's surface, not over it
          const ex = bx + Math.cos(na) * nl,
            ey = by + Math.sin(na) * nl,
            mx = (bx + ex) / 2 - Math.sin(na) * nl * cv * 0.3,
            my = (by + ey) / 2 + Math.cos(na) * nl * cv * 0.3;
          stroke(E, {
            P: ptsP([bx, by, mx, my, ex, ey]),
            hw: () => 0.55,
            line: true,
            col: young ? mix(C.needleY, C.needle, 0.25) : mul(C.needle, 0.9 + 0.2 * r()),
            T: TR.leaf,
            through: 0.7,
            z: z - 0.001 * ax.order + (sd > 0 ? 0.0004 : -0.0004),
            alpha: 0.85,
            soft: 0,
            rim: 1,
            air,
          });
        }
      }
      if (tipLen > 1) {
        const tp = Pw[n];
        bead(E, tp.x, tp.y, S * 0.0032, z, C.needleY, 1 - cand, air);
      }
      continue;
    }
    // broadleaf: a bud at each twig's tip and one or two below; the far buds break first (acrotony); scales part and fall; a shoot with young leaves
    if (ax.kids.some((k) => !k.kid.stub) && ax.order < F.maxO) continue; // buds on this year's wood only: the outermost twigs
    const buds = [
      { s: 1, term: true, side: 0, id: 'tip' },
      { s: 0.7, term: false, side: 1, id: 'a' },
      { s: 0.45, term: false, side: -1, id: 'b' },
    ].slice(0, ax.order ? 3 : 1);
    for (const b of buds) {
      const q = at(Pw, b.s),
        hh = rng(no, 'bud:' + ax.id + ':' + b.id)(),
        distal = clamp((ax.order / 3) * 0.5 + b.s * 0.4 + 0.1);
      const delay = (1 - distal) * 2.4 + hh * 0.8,
        breaks = b.term || hh < (P.many ? 0.95 : 0.4) * (0.35 + 0.65 * distal) + 0.1;
      const ab = b.term ? q.a : q.a + b.side * 0.8 * mir,
        bz = z + 0.002 + (b.side < 0 ? -0.004 : 0.004),
        swell = sig(age, 0.2 + delay * 0.3, 2.8),
        bl = S * 0.017 * (1 + 0.8 * swell),
        tb = 2.8 + delay;
      const own = bone('twig', 0.3, q.x, q.y, (s) => s),
        bair = [bough, own];
      later.push(() => {
        if (!breaks || age < tb) {
          stroke(E, {
            P: spine(q.x, q.y, bl, 6, () => ab),
            hw: (s) => bl * 0.36 * PF.bud(s),
            col: mix(C.bud, C.scale, swell * 0.7),
            T: TR.wood,
            through: 0.35,
            z: bz,
            air: bair,
          });
          return;
        }
        const sl = S * (b.term ? 0.2 : 0.12) * sig(age, tb + 0.2, 6),
          SP = spine(q.x, q.y, Math.max(1, sl), 8, (s) => ab + (-PI / 2 - ab) * 0.3 * s),
          nL = b.term ? 4 : 3,
          lv = [];
        for (let j = 0; j < nL; j++) {
          const tbj = tb + 0.3 + j * 0.85;
          if (age < tbj) continue;
          const f = (j + 0.6) / (nL + 0.2),
            p = at(SP, f),
            sd = j % 2 ? 1 : -1,
            ln = partNo(no, 'bud:' + ax.id + ':' + b.id + ':leaf:' + j),
            lz = bz + sd * 0.003;
          lv.push({
            lz,
            go: () =>
              leaf(E, p.x, p.y, p.a + sd * (0.15 + 0.85 * spr((age - tbj) / 2.4)) * 0.9, {
                len: S * 0.105 * (0.2 + 0.8 * sig(age, tbj, 5.5)),
                shape: P.shape,
                open: sig(age, tbj + 0.1, 3.4),
                fold: P.fold,
                mature: sig(age, tbj + 2.5, 6),
                z: lz,
                droop: 0.5,
                pet: S * 0.014 * sig(age, tbj, 3),
                petW: S * 0.0018,
                n: ln,
                parent: bough,
                fl: [ln, 0.4, 0.45 + (ln % 5) * 0.06],
                flipAir: true,
              }),
          });
        }
        lv.sort((a, c) => a.lz - c.lz);
        for (const l of lv) if (l.lz < bz) l.go();
        if (sl > 1)
          stroke(E, {
            P: SP,
            hw: (s) => S * 0.0036 * (1 - 0.5 * s) + 0.3,
            col: mix(C.young, C.stem, sig(age, tb + 3, 5)),
            T: TR.young,
            through: 0.4,
            z: bz,
            air: bair,
          });
        const fall = 1 - sig(age, tb + 3, 2);
        if (fall > 0.02)
          for (const sd of [-1, 1]) {
            const ang = ab + sd * (0.08 + 0.9 * spr((age - tb) / 1.8));
            stroke(E, {
              P: spine(q.x, q.y, bl * 0.95, 5, () => ang),
              hw: (s) => bl * 0.24 * PF.sepal(s),
              col: C.scale,
              T: TR.wood,
              through: 0.35,
              z: bz + 0.001,
              alpha: fall,
              air: bair,
            });
          }
        for (const l of lv) if (l.lz >= bz) l.go();
        if (sl > 1 && age < tb + 6.5) {
          const tp = SP[SP.length - 1];
          bead(E, tp.x, tp.y, S * 0.0034, bz, C.stem, 1 - sig(age, tb + 0.2, 6), bair);
        }
      });
    }
  }
  for (const f of later) f();
}

function drawFlower(E, no, age, x0, y0, z, S, P) {
  const r = rng(no, 'stem'),
    lean = (r() - 0.5) * 0.2,
    side = r() < 0.5 ? -1 : 1,
    lside = r() < 0.5 ? -1 : 1,
    th0 = rng(no, 'flower')() * TAU;
  const Ls = S * 0.56,
    sl = Ls * sig(age, 0, 7);
  if (sl < 1) return;
  const nodB = 1.5 * side * sig(age, 3.2, 2) * (1 - sig(age, 7, 2.8)),
    stem = bone('stem', 0.6, x0, y0, ROD);
  const ST = spine(
    x0,
    y0,
    sl,
    16,
    (s) =>
      -PI / 2 +
      lean * s +
      0.12 * side * Math.sin(PI * s) +
      nodB * smooth(0.8, 1, s) * Math.min(1, sl / (S * 0.2)) +
      E.photo(x0) * 0.06 * s,
  );
  const LV = [0.16, 0.31, 0.47]
    .map((f, j) => ({ f, j, sd: j % 2 ? lside : -lside, tb: tAt(f / 1, 0, 7) }))
    .filter((n) => sl >= n.f * Ls && P.leaves !== false);
  const goLeaf = (n) => {
    const q = at(ST, (n.f * Ls) / sl),
      lz = z + n.sd * 0.004,
      k = partNo(no, 'leaf:' + n.j);
    leaf(E, q.x, q.y, q.a + n.sd * (0.22 + 0.75 * spr((age - n.tb) / 2.6)) * 0.95, {
      len: S * 0.13 * (1 - 0.18 * n.j) * (0.25 + 0.75 * sig(age, n.tb, 4.5)),
      shape: 'lance',
      open: sig(age, n.tb + 0.2, 3),
      z: lz,
      mature: sig(age, n.tb + 1, 5),
      droop: 0.5,
      n: k,
      parent: bone('stem', 0.6, x0, y0, ROD((n.f * Ls) / sl)),
      fl: [k, 0.3, 0.6],
      flipAir: true,
    });
  };
  for (const n of LV) if (n.sd < 0) goLeaf(n);
  stroke(E, {
    P: ST,
    hw: (s) => S * 0.0055 * (1 - 0.4 * s),
    col: C.stem,
    T: TR.young,
    through: 0.4,
    z,
    air: [null, stem],
  });
  for (const n of LV) if (n.sd > 0) goLeaf(n);
  const tip = ST[ST.length - 1],
    top = bone('stem', 0.6, x0, y0, 0.75);
  if (age < 4.5) bead(E, tip.x, tip.y, S * 0.004, z, C.stem, 1 - sig(age, 0, 7), [top]);
  const bud = sig(age, 3.6, 3.6);
  if (bud <= 0.01) return;
  if (P.head === 'spike' || P.head === 'umbel') {
    // the same flower, its blooms gathered: florets (the petal colour, small round marks) up the stem's end, or in a flat head on it
    const col = PETAL[P.colour],
      T = PETAL_T[P.colour],
      top2 = bone('stem', 0.6, x0, y0, 0.75),
      fl = (x, y, rx, ry, a, k) =>
        dot(E, x, y, rx, ry, a, {
          col: mix(col, [255, 252, 245], 0.1 * (k % 3)),
          T,
          through: 0.9,
          z: z + 0.01 + k * 1e-4,
          air: [top2],
          rim: 0.5,
        });
    if (P.head === 'spike') {
      // a lupin: whorls of small separate florets up the stem, wide at the base, narrowing to a point; the top still in bud
      const bud0 = [196, 214, 150];
      for (let j = 0; j < 10; j++) {
        const u = j / 9,
          q = at(ST, 0.5 + 0.5 * u),
          w = S * 0.024 * (1 - 0.88 * u),
          rr = S * 0.0095 * (1 - 0.45 * u),
          bf = smooth(0.62, 1, u);
        for (let m = 0; m < 3; m++) {
          const sd = m - 1,
            k = j * 3 + m,
            nx = Math.cos(q.a + PI / 2),
            ny = Math.sin(q.a + PI / 2),
            off = sd * w * (m === 1 ? 0.5 : 1) + (j % 2) * w * 0.25;
          dot(E, q.x + nx * off, q.y + ny * off - (m === 1 ? rr * 0.9 : 0), rr * (0.6 + 0.4 * bf), rr * (0.8 - 0.2 * bf), q.a + sd * 0.7, {
            col: mix(mix(col, [255, 252, 245], 0.08 * (k % 3)), bud0, 0.75 * bf),
            T: mix(T, [0.7, 0.8, 0.4], bf),
            through: 0.35,
            z: z + 0.01 + k * 1e-4,
            air: [top2],
            rim: 0.8,
          });
        }
      }
      // palmate leaves low on the stem: a fan of narrow blades
      const q0 = at(ST, 0.1);
      if (P.leaves === false || P.palm !== false)
        for (let b = 0; b < 5; b++) {
          const ang = -PI / 2 + (b - 2) * 0.5,
            bl = S * 0.15 * (b === 2 ? 0.8 : 1);
          stroke(E, {
            P: spine(q0.x, q0.y, bl, 6, () => ang),
            hw: (u) => bl * 0.045 * Math.sin(PI * Math.min(1, u * 1.1)) + S * 0.0008,
            col: C.coty,
            T: TR.leaf,
            through: 0.4,
            z: z + 0.004 + b * 1e-4,
            air: [top2],
          });
        }
    } else {
      // an umbel: a flat, slightly domed plate of tiny white florets on thin rays, wider than tall
      const R = S * 0.12,
        N = 20;
      for (let b = 0; b < 7; b++) {
        const t = (b / 6 - 0.5) * 2.4;
        stroke(E, {
          P: spine(tip.x, tip.y, R * 0.55, 4, () => -PI / 2 + t * 0.9),
          hw: () => S * 0.0012,
          col: C.stem,
          T: TR.young,
          through: 0.3,
          z: z + 0.005,
          air: [top2],
        });
      }
      for (let k = 0; k < N; k++) {
        const t = k * 2.4 + th0,
          f = Math.sqrt((k + 0.5) / N),
          rr = R * f,
          cx = tip.x + rr * Math.cos(t),
          cy = tip.y - S * 0.03 - R * 0.07 * (1 - f * f) + rr * Math.sin(t) * 0.09;
        dot(E, cx, cy, S * 0.0095, S * 0.0075, 0, {
          col: mix(col, [255, 252, 245], 0.1 * (k % 3)),
          T,
          through: 0.25,
          z: z + 0.01 + (Math.sin(t) + 1) * 0.002,
          air: [top2],
          rim: 0.6,
        });
      }
    }
    return;
  }
  const tilt = 0.55 * sig(age, 7.5, 3),
    ca = Math.cos(tilt),
    A = [Math.cos(tip.a) * ca, Math.sin(tip.a) * ca, Math.sin(tilt)];
  let e1 = [A[1], -A[0], 0];
  const l1 = Math.hypot(e1[0], e1[1]) || 1;
  e1 = [e1[0] / l1, e1[1] / l1, 0];
  const e2 = [A[1] * e1[2] - A[2] * e1[1], A[2] * e1[0] - A[0] * e1[2], A[0] * e1[1] - A[1] * e1[0]];
  const parts = [],
    n = P.petals,
    pl = S * (P.cup ? 0.1 : 0.088) * (0.3 * bud + 0.7 * sig(age, 7.2, 3.6));
  const beta = 0.1 + (P.cup ? 0.62 : 1.1) * spr((age - 8.4) / 3.4),
    wopen = 0.32 + 0.68 * sig(age, 8.6, 3),
    twist = 1.1 * (1 - sig(age, 8.2, 3.2)),
    colT = sig(age, 5.6, 2.4);
  const proj = (bt, th) => {
    const cb = Math.cos(bt),
      sb = Math.sin(bt),
      ct = Math.cos(th),
      st = Math.sin(th);
    const D = [0, 1, 2].map((i) => cb * A[i] + sb * (ct * e1[i] + st * e2[i])),
      Wv = [0, 1, 2].map((i) => -st * e1[i] + ct * e2[i]);
    const ang = Math.atan2(D[1], D[0]);
    return {
      ang,
      lf: Math.hypot(D[0], D[1]),
      perp: Math.abs(-Wv[0] * Math.sin(ang) + Wv[1] * Math.cos(ang)),
      depth: D[2],
    };
  };
  for (let k = 0; k < n; k++) parts.push({ kind: 'petal', k, ...proj(beta, th0 + (k * TAU) / n + twist) });
  const sb = 0.14 + 1.75 * sig(age, 7.4, 2.2);
  for (let k = 0; k < 5; k++) parts.push({ kind: 'sepal', k, ...proj(sb, th0 + ((k + 0.5) * TAU) / 5 + twist * 0.3) });
  parts.sort((a, b) => a.depth - b.depth);
  const pname = P.petal === 'pointed' ? 'petalPointed' : 'petalRound',
    pf = PF[pname],
    pr = SHAPES[pname].r,
    pcol = mix(C.coty, PETAL[P.colour], colT),
    fz = z + 0.01;
  const drawPart = (pt) => {
    if (pt.kind === 'sepal') {
      const sl2 = S * 0.042 * (0.6 + 0.4 * bud) * Math.max(0.2, pt.lf);
      stroke(E, {
        P: spine(tip.x, tip.y, sl2, 6, (s) => pt.ang + 0.15 * s * side),
        hw: (s) => ((sl2 * 0.9 * SHAPES.sepal.r * PF.sepal(s) * Math.max(0.2, pt.perp)) / Math.max(0.2, pt.lf)) * 0.8,
        col: C.coty,
        T: TR.leaf,
        through: 0.5,
        z: fz + pt.depth * 0.01,
        air: [top],
      });
      return;
    }
    const len = pl * Math.max(0.16, pt.lf),
      k = partNo(no, 'petal:' + pt.k);
    stroke(E, {
      P: spine(tip.x, tip.y, len, 10, (s) => pt.ang + 0.18 * s * s * (pt.k % 2 ? 1 : -1)),
      hw: (s) => pl * pr * pf(s) * wopen * Math.max(0.14, pt.perp),
      col: pt.depth > 0 ? mix(pcol, [255, 252, 245], 0.12) : pcol,
      T: mix([0.8, 0.9, 0.5], PETAL_T[P.colour], colT),
      through: P.cup ? 0.5 : 0.92,
      rim: P.cup ? 1.6 : undefined,
      minLit: 0.8 * colT,
      veins: colT > 0.5 ? 'fan' : null,
      z: fz + pt.depth * 0.01,
      veinW: 0.45,
      air: [top],
      fl: [k, 0.06, 0.8],
    });
  };
  for (const pt of parts) if (pt.depth < 0) drawPart(pt);
  const open = sig(age, 9, 3);
  if (open > 0.05) {
    const cx = tip.x + A[0] * pl * 0.06,
      cy = tip.y + A[1] * pl * 0.06,
      rr = S * 0.016 * open;
    dot(E, cx, cy, rr, rr * Math.max(0.35, Math.abs(A[2]) + 0.2), tip.a + PI / 2, {
      col: C.centre,
      z: fz,
      air: [top],
      rim: 0.5,
    });
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * TAU,
        rx = rr * 1.25 * open;
      dot(
        E,
        cx + rx * (Math.cos(t) * e1[0] + Math.sin(t) * e2[0]),
        cy + rx * (Math.cos(t) * e1[1] + Math.sin(t) * e2[1]),
        Math.max(0.6, S * 0.0028),
        Math.max(0.6, S * 0.0028),
        0,
        { col: C.anther, z: fz, air: [top], rim: 2 },
      );
    }
  }
  for (const pt of parts) if (pt.depth >= 0) drawPart(pt);
}

const farTufts = (no) => Array.from({ length: 9 }, (_, i) => tuftGenome(partNo(no, 'far:' + i), 7, 0, 1));
function farRow(E, w, yb, z, S, no, x0 = 0, x1 = 1) {
  const T = farTufts(no);
  scatterRow(rng, no, 'far', T.length, x0, x1, (i, u, r) =>
    drawTuft(E, T[i], 1e3, u * w, yb + (r() - 0.5) * S * 0.04, z + i * 0.001, S * (0.8 + 0.4 * r()), 'foxtail'),
  );
}

/** the six workshops, as the study laid them out: how long each grows, its settings, where its ground is, and how it draws */
export const SHOPS = [
  {
    id: 'grass',
    dur: 20,
    params: { blades: 16, heads: 3, kind: 'foxtail', droop: 50 },
    ground: 0.88,
    draw(E, w, h, age, p, no) {
      const m = Math.min(w, h);
      if (!this.G || this.Gk !== `${no}|${p.blades}|${p.heads}`) {
        this.G = tuftGenome(no, p.blades, p.heads, 1);
        this.Gk = `${no}|${p.blades}|${p.heads}`;
      }
      drawTuft(E, this.G, age, w * 0.5, h * 0.88, 0.9, m * 1.25, p.kind, { droop: p.droop / 100 });
    },
  },
  {
    id: 'seedling',
    dur: 18,
    params: { shape: 'oval', below: true },
    ground: 0.62,
    soil: true,
    draw(E, w, h, age, p, no) {
      drawSeedling(E, no, age, w * 0.5, h * 0.62, Math.min(w, h) * 1.0, p);
    },
  },
  {
    id: 'shrub',
    dur: 22,
    params: { phyl: 'alternate', angle: 45, dom: 0.45, shape: 'oval' },
    ground: 0.9,
    draw(E, w, h, age, p, no) {
      drawShrub(E, no, age, w * 0.5, h * 0.9, 0.85, Math.min(w, h) * 1.05, { ...p, angle: (p.angle * PI) / 180 });
    },
  },
  {
    id: 'branch',
    dur: 16,
    params: { type: 'deciduous', years: 70, fold: 'rolled', shape: 'oval', many: false },
    ground: 0.9,
    draw(E, w, h, age, p, no) {
      const m = Math.min(w, h);
      drawBough(
        E,
        no,
        age,
        { ...p, years: p.years / 100 },
        -w * 0.02,
        h * (p.type === 'conifer' ? 0.42 : 0.5),
        0.9,
        m * 1.15,
        1,
      );
    },
  },
  {
    id: 'flower',
    dur: 17,
    params: { petals: 5, petal: 'round', colour: 'gold' },
    ground: 0.9,
    draw(E, w, h, age, p, no) {
      drawFlower(E, no, age, w * 0.5, h * 0.9, 0.88, Math.min(w, h) * 1.3, p);
    },
  },
  {
    id: 'head',
    dur: 15,
    params: { kind: 'plume', full: 100, droop: 50 },
    ground: 0.9,
    draw(E, w, h, age, p, no) {
      const m = Math.min(w, h),
        sd = rng(no, 'culm:0')() < 0.5 ? -1 : 1,
        G = {
          B: [0, 1, 2].map((i) => ({
            tb: i * 0.4,
            L: 0.3 + 0.08 * i,
            lean: (i - 1) * 0.35 + (rng(no, 'blade:' + i)() - 0.5) * 0.1,
            curl: (i - 1 || sd) * 0.6,
            wd: 0.009,
            dx: (i - 1) * 0.01,
            zj: (i - 1) * 0.02,
            n: partNo(no, 'blade:' + i + ':air'),
            tw: (i - 1) * 1.2,
          })),
          C: [{ tb: 0.6, L: 0.66, lean: sd * 0.05, side: sd, dx: 0, zj: 0, n: partNo(no, 'culm:0:head') }],
        };
      drawTuft(E, G, age, w * 0.5, h * 0.9, 0.9, m * 1.0, p.kind, {
        droop: p.droop / 100,
        full: p.full / 100,
        hl: p.kind === 'plume' ? 1.2 : 1.6,
      });
    },
  },
];

/** what a drawing records: its parts, in the order the study drew them, and which way its shoots lean toward the sun */
export function record(draw: (E: unknown) => void, sunX: number | null = null, w = 1): unknown[] {
  const E = { parts: [], photo: (x) => (sunX == null ? 0 : clamp((sunX - x) / (0.5 * w), -1, 1)) };
  draw(E);
  return E.parts;
}
export { at, C, clamp, drawFlower, drawTuft, farRow, hex, leaf, mix, mul, PF, partNo, rng, SHAPES, smooth, spine, TR, tuftGenome };

// ================================================================ a tree in 3-D
// The shrub's rules (nodes laid one after another, 137.5 degrees of phyllotaxis between them, branches leaving at an angle,
// everything from one number and a stream per part) with a third dimension: each axis carries a frame, its heading `f`
// and a reference direction `r` about it. A node's azimuth round the axis (the phyllotaxis) picks the direction a branch or
// a leaf leaves in, and the frame rolls a little as it grows. Metres; y up. Not drawn here: it returns 3-D paths.
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
};
/** `a` turned about the unit axis `k` by `t` */
const turnAbout = (a, k, t) => {
  const c = Math.cos(t),
    s = Math.sin(t);
  return v3.add(v3.add(v3.mul(a, c), v3.mul(v3.cross(k, a), s)), v3.mul(k, v3.dot(k, a) * (1 - c)));
};
/** a deciduous tree standing at the origin: axes (3-D paths with a half-width at each point) and leaves (a base, a heading, a facing) */
export function growTree(no, height = 5.5) {
  const up = [0, 1, 0],
    axes = [],
    leaves = [],
    azi0 = rng(no, 'phyllotaxis')() * TAU;
  function grow(id, base, f, r, order, N, step, azi, w0) {
    const R = rng(no, id),
      pts = [base];
    let p = base;
    const nodes = [];
    for (let k = 0; k < N; k++) {
      const q = R(),
        s = step * (1 - 0.05 * k) * (0.85 + 0.3 * R());
      // bend: toward the light (up) for the trunk, outward and down for the rest, with a little wander; then roll about the axis
      const lift = order === 0 ? 0.28 : order === 1 ? 0.1 : order === 2 ? 0.02 : -0.03;
      f = v3.unit(v3.add(f, v3.add(v3.mul(up, lift), [(R() - 0.5) * 0.22, (R() - 0.5) * 0.12, (R() - 0.5) * 0.22])));
      r = turnAbout(v3.unit(v3.add(r, v3.mul(f, -v3.dot(r, f)))), f, (q - 0.5) * 0.5);
      p = v3.add(p, v3.mul(f, s));
      pts.push(p);
      const phi = azi + k * 2.39996,
        side = v3.cross(f, r),
        d = v3.unit(v3.add(v3.mul(r, Math.cos(phi)), v3.mul(side, Math.sin(phi))));
      nodes.push({ p, f, r, d, phi, k });
    }
    const ax = { pts, order, w0, n: partNo(no, id), kids: [] };
    axes.push(ax);
    for (const nd of nodes) {
      const last = nd.k === N - 1;
      // leaves: set round the stem, each with its own facing (a normal), mostly up, rolled about its own heading
      if (order >= 2 || order === 1) {
        const Lr = rng(no, id + ':leaf:' + nd.k);
        for (const sgn of [1, -1]) {
          const dir = v3.unit(v3.add(v3.mul(nd.f, 0.5), v3.add(v3.mul(sgn > 0 ? nd.d : turnAbout(nd.d, nd.f, 2.1), 0.9), v3.mul(up, 0.2))));
          let n0 = v3.add(up, v3.mul(dir, -v3.dot(up, dir)));
          if (Math.hypot(...n0) < 0.2) n0 = v3.cross(dir, nd.f);
          const n = turnAbout(v3.unit(n0), dir, (Lr() - 0.5) * 1.6);
          leaves.push({ at: nd.p, dir, n, len: height * (0.036 + 0.013 * Lr()), no: partNo(no, id + ':leaf:' + nd.k + ':' + sgn) });
        }
      }
      // a cluster at each twig's end: a few leaves fanned about the heading
      if (last && order >= 1) {
        const Tr = rng(no, id + ':tip'),
          m = order >= 2 ? 5 : 3;
        for (let j = 0; j < m; j++) {
          const dir = v3.unit(v3.add(turnAbout(v3.add(nd.f, v3.mul(nd.d, 0.9)), nd.f, (j / m) * TAU + Tr()), v3.mul(up, 0.15)));
          let n0 = v3.add(up, v3.mul(dir, -v3.dot(up, dir)));
          if (Math.hypot(...n0) < 0.2) n0 = v3.cross(dir, nd.f);
          leaves.push({ at: nd.p, dir, n: turnAbout(v3.unit(n0), dir, (Tr() - 0.5) * 1.6), len: height * (0.038 + 0.013 * Tr()), no: partNo(no, id + ':tip:' + j) });
        }
      }
      // a branch leaves at the node's azimuth, swung out from the axis; fewer toward the top and the ends
      if (order < 3 && nd.k >= (order ? 1 : 2) && nd.k < N - 1 && rng(no, id + ':b:' + nd.k)() < (order ? 0.7 : 0.85)) {
        const th = (order ? 0.8 : 1.0) + 0.2 * Math.abs(Math.sin(nd.phi)),
          nf = v3.unit(v3.add(v3.mul(nd.f, Math.cos(th)), v3.mul(nd.d, Math.sin(th))));
        const share = (nd.k / N) * 0;
        const kid = grow(
          id + '.' + nd.k,
          nd.p,
          nf,
          nd.f,
          order + 1,
          order === 2 ? 3 : order ? 5 : Math.max(5, Math.round(8 - nd.k * 0.3)),
          height * (order === 2 ? 0.04 : order ? 0.06 : 0.09) * (1 - 0.35 * (nd.k / N) - share),
          nd.phi + 1.1,
          w0 * (order ? 0.35 : 0.45),
        );
        ax.kids.push({ at: nd.k + 1, kid });
      }
    }
    return ax;
  }
  grow('axis', [0, 0, 0], [0, 1, 0], [1, 0, 0], 0, 11, height / 11 / 1.05, azi0, height * 0.026);
  return { axes, leaves };
}

/** the tree's woody half-widths, by the bough's rule (drawBough/boughFrame): the area of an axis at a point is the sum of what it
 * carries beyond (Leonardo), swelling a little at each collar. S is the unit the rule is written in (the tree's own size), yrs 0..1 its age.
 * Sets `hw` on each axis (one per point, metres) and returns the axes. */
export function treeWidths(axes, S, yrs = 0.85) {
  const tipA = (S * 0.0026) ** 2,
    lenA = S * 1.4e-5;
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
  const k = (S * (0.0045 + 0.017 * yrs)) / Math.sqrt(root.A[0]);
  for (const ax of axes) {
    const nodes = ax.kids.map((kd) => kd.at);
    ax.hw = Array.from(ax.A, (A, i) => {
      let w = Math.sqrt(A) * k;
      for (const nd of nodes) w *= 1 + 0.13 * Math.exp(-(((i - nd) / 1.2) ** 2));
      return w + 0.004;
    });
  }
  return axes;
}
