// Terrain lab: the land as far as you can see. This is the page: the config (its validation and migration), the camera (gestures, inertia, every glide), the panel, the compass and the dimensions.
// Drawing is not here: render.js bakes and draws the land, the sky, the water and the weather on an OffscreenCanvas in a worker (worker.js), or in this page over a MessageChannel when the browser
// cannot (`?inpage` forces it). The page sends the config, the camera as a place (x, z), a heading and a lens, and the view's size; the renderer puts the eye on the ground and says what it did
// (see the messages at the top of render.js). Everything the config says is in metres (angles in degrees).
import * as A from './vendor/atmosphere/atmosphere.js?v=2026-12-10T14%3A28%3A52.889Z';
import { OPS, GROUP_NAMES, DISTANCE, ANGLE, isObj, isRange, isNum, stepParams, vals, nameOf, landName } from './language.js?v=2026-12-10T14%3A28%3A52.889Z';
import { DEG, R_EARTH, FOV0, FOV_MIN, FOV_MAX, FOV_ORBIT, orbitView } from './view.js?v=2026-12-10T14%3A28%3A52.889Z';
const $ = (id) => document.getElementById(id);
let canvas = $('c');
const T0 = performance.now();
// a phone: touch and a small screen (the renderer starts a tier lower, and its canvas has no multisampled back buffer)
const PHONE = (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) && Math.min(screen.width, screen.height) <= 820;
// main-thread blocks (the Long Tasks API: 50 ms and over) and frame gaps, for window.__long / window.__gaps: nothing here may block the page
window.__long = [];
// ---- one message log: errors and warnings from the page and the renderer, and the main events, a ring of the last 50 kept in localStorage (a crash or a reload keeps them: shown as the previous session) ----
const LOGKEY = 'terrain-log';
let prevLog = [];
let prevLogErr = null;
try { prevLog = JSON.parse(localStorage.getItem(LOGKEY) || '[]'); } catch (e) { prevLogErr = e; }
const msgLog = []; let unseen = 0, renderStat = () => {};
const kindOf = (k) => (/^(info|tier|status|context)$/.test(k) ? 'info' : /warn/.test(k) ? 'warn' : 'err');
let storeNoted = false; // the first refusal is logged; later ones would only repeat it
function storeRefused(what, e) { if (storeNoted) return; storeNoted = true; logMsg('info', `storage refused: could not ${what} (${e}); it is kept for this session only`); }
function logMsg(kind, msg, stack) {
  const lv = kindOf(kind), t = +((performance.now()) / 1000).toFixed(1), st = stack ? String(stack).split('\n').slice(0, 3).join(' | ').slice(0, 240) : '', m = String(msg).slice(0, 300);
  const same = msgLog.find((e) => e.kind === kind && e.msg === m && e.stack.split(' | ')[0] === st.split(' | ')[0]); // identical entries are one, counted
  if (same) { same.n++; same.last = t; msgLog.splice(msgLog.indexOf(same), 1); msgLog.push(same); } else msgLog.push({ t, last: t, n: 1, kind, lv, msg: m, stack: st });
  // full (100 entries, 64 KB): the oldest go, information first, then warnings, errors last
  let bytes = JSON.stringify(msgLog).length;
  while (msgLog.length > 100 || bytes > 65536) {
    const i = ['info', 'warn', 'err'].map((l) => msgLog.findIndex((e) => e.lv === l)).find((k) => k >= 0);
    bytes -= JSON.stringify(msgLog[i]).length; msgLog.splice(i, 1);
  }
  try { localStorage.setItem(LOGKEY, JSON.stringify(msgLog)); } catch (e) { storeRefused('save the message log', e); }
  if (lv !== 'info') unseen++;
  renderStat();
}
try { localStorage.setItem(LOGKEY, '[]'); } catch (e) { storeRefused('clear the saved log', e); }
if (prevLogErr) logMsg('warn', `the saved message log is unreadable (${prevLogErr}); the previous session is not shown`);
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); if (e.duration >= 100) logMsg('long task', `${Math.round(e.duration)} ms at ${(e.startTime / 1000).toFixed(1)} s`); } }).observe({ type: 'longtask', buffered: true }); } catch (e) { logMsg('warn', `long-task observer unavailable (${e}); no long tasks are counted`); }
addEventListener('error', (e) => logMsg('page error', `${e.message} (${e.filename}:${e.lineno})`, e.error?.stack));
addEventListener('unhandledrejection', (e) => logMsg('page rejection', e.reason?.message ?? e.reason, e.reason?.stack));
for (const lv of ['error', 'warn']) { const o = console[lv]; console[lv] = (...a) => { o.apply(console, a); logMsg('console.' + lv, a.map((x) => (x instanceof Error ? x.message : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ')); }; }
window.__gaps = []; { let last = performance.now(); const tick = (t) => { if (t - last > 40) window.__gaps.push([Math.round(last), Math.round(t - last)]); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
function validStep(st, path, first, E, N) {
  if (!isObj(st)) { E.push(`${path}: a step is an object { op, ... }`); return null; }
  if (st.op === 'erosion') { // the old op `erosion` is now `gullies` (its old style and values are dropped; the defaults apply)
    st = { op: 'gullies', ...(st.seed !== undefined ? { seed: st.seed } : {}) }; N.push(`${path}: erosion is now gullies`);
  }
  const d = OPS[st.op];
  if (!d) { E.push(`${path}: unknown op '${st.op}'`); return null; }
  const where = `${path} (${st.op})`;
  if (st.op === 'scatter' && 'count' in st) { st = { ...st }; delete st.count; N.push(`${where}: scatter no longer has count; spacing decides it`); }
  if (first && d.group !== 'source') E.push(`${where}: a land starts with a source`);
  if (!first && d.group === 'source') E.push(`${where}: a source can only be the first step`);
  if (st.op === 'scatter' && Array.isArray(st.with) && isObj(st.with[0]) && OPS[st.with[0].op]?.params.includes(DISTANCE)) { // the copies go anywhere on the land unless the other land says where
    const kid = { ...st.with[0] };
    kid.distance ??= [0, DISTANCE.max]; kid.angle ??= [0, 360]; // no distance: the whole land, at whatever size it has (a scatter stops at the rim)
    st = { ...st, with: [kid, ...st.with.slice(1)] };
  }
  const params = d.params;
  const hasRange = params.some((q) => !q.options && isRange(st[q.n]));
  const allowed = new Set(['op', 'off', ...(d.seeded || hasRange ? ['seed'] : []), ...params.map((q) => q.n), ...(d.group === 'merge' ? [d.multi ? 'lands' : 'with'] : [])]);
  for (const k of Object.keys(st)) if (!allowed.has(k)) E.push(`${where}: unknown key '${k}'`);
  const out = { op: st.op };
  if (d.seeded || hasRange) {
    const v = st.seed ?? 0;
    if (!isNum(v)) { E.push(`${where}: seed must be a number`); out.seed = 0; }
    else { out.seed = Math.max(0, Math.floor(v)); if (v < 0) N.push(`${where}: seed ${v} clamped to 0`); }
  }
  for (const q of params) {
    const v = st[q.n] ?? q.def;
    if (q.options) {
      if (!q.options.includes(v)) { E.push(`${where}: ${q.n} must be one of ${q.options.join(', ')}`); out[q.n] = q.def; } else out[q.n] = v;
    } else if (isRange(v)) { // [min, max]: resolved by the step's seed when the land is made
      const fix = (x) => { if (!isNum(x)) { E.push(`${where}: ${q.n} range ends must be numbers`); return q.def; } const c = Math.min(q.max, Math.max(q.min, x)); if (c !== x) N.push(`${where}: ${q.n} ${x} clamped to ${c}`); return q.step >= 1 ? Math.round(c) : c; };
      out[q.n] = q.polar === 'sector' ? v.map(fix) : v.map(fix).sort((a, b) => a - b); // an angle range keeps its order: [350, 10] runs through 0
    } else if (!isNum(v)) { E.push(`${where}: ${q.n} must be a number or a [min, max] range`); out[q.n] = q.def; }
    else {
      const c = Math.min(q.max, Math.max(q.min, v));
      if (c !== v) N.push(`${where}: ${q.n} ${v} clamped to ${c}`);
      out[q.n] = q.step >= 1 ? Math.round(c) : c;
    }
  }
  if (d.multi) {
    if (!Array.isArray(st.lands) || !st.lands.length) { E.push(`${where}: a union needs 'lands' (a non-empty list of lands)`); out.lands = []; }
    else out.lands = st.lands.map((l, i) => validLand(l, `${path}.lands[${i}]`, E, N));
  } else if (d.group === 'merge') {
    if (st.with === undefined) E.push(`${where}: a merge needs 'with' (a land)`);
    else out.with = validLand(st.with, `${path}.with`, E, N);
  }
  // off: true leaves the step in the chain but skips it; the source that starts a land cannot be off
  if (st.off !== undefined && st.off !== false) {
    if (st.off !== true) E.push(`${where}: off must be true or false`);
    else if (first) E.push(`${where}: the source that starts a land cannot be off`);
    else out.off = true;
  }
  return out;
}
// old configs: a run of 'max' steps (each with one land) is one union step
function migrateMax(list, path, N) {
  const out = [];
  list.forEach((st, i) => {
    if (!isObj(st) || st.op !== 'max') { out.push(st); return; }
    const prev = out[out.length - 1], w = st.with === undefined ? [] : [st.with];
    if (prev && prev.op === 'union' && prev.migrated) { prev.lands.push(...w); if (st.softness !== undefined) prev.softness = st.softness; return; }
    N.push(`${path}[${i}]: op 'max' is now 'union' (how max)`);
    out.push({ op: 'union', how: 'max', softness: st.softness, lands: w, migrated: true, ...(st.off ? { off: true } : {}) });
  });
  for (const st of out) if (st.migrated) delete st.migrated;
  return out;
}
function validLand(list, path, E, N) {
  if (!Array.isArray(list) || !list.length) { E.push(`${path}: a land is a non-empty list of steps`); return []; }
  list = migrateMax(list, path, N);
  return list.map((st, i) => validStep(st, `${path}[${i}]`, i === 0, E, N)).filter(Boolean);
}
const rangeOf = (v, lo, hi, def, what, N) => {
  if (v === undefined) return def;
  if (!isNum(v)) { N.push(`${what} must be a number`); return def; }
  const c = Math.min(hi, Math.max(lo, v));
  if (c !== v) N.push(`${what} ${v} clamped to ${c}`);
  return c;
};
const TIME0 = 17.5; // the default time of day (hours)
const WALK0 = { mode: 'walk', distance: 0, angle: 0, yaw: 0, pitch: 3, time: TIME0 };
function validCamera(c, E, N) {
  if (c === undefined) return { ...WALK0 };
  if (!isObj(c)) { E.push('camera: an object { mode, ... }'); return { ...WALK0 }; }
  const keys = { walk: ['mode', 'distance', 'angle', 'yaw', 'pitch', 'time'], orbit: ['mode', 'yaw', 'pitch', 'range', 'time'] }[c.mode];
  if (!keys) { E.push(`camera: mode must be 'walk' or 'orbit'`); return { ...WALK0 }; }
  for (const k of Object.keys(c)) if (!keys.includes(k)) E.push(`camera (${c.mode}): unknown key '${k}'`);
  const yaw = isNum(c.yaw) ? c.yaw : c.mode === 'walk' ? 0 : 34;
  const time = rangeOf(c.time, 0, 24, TIME0, 'camera time', N);
  if (c.mode === 'walk') return { mode: 'walk', distance: rangeOf(c.distance, 0, 100000, 0, 'camera distance', N), angle: rangeOf(c.angle, 0, 360, 0, 'camera angle', N), yaw, pitch: rangeOf(c.pitch, -80, 80, 3, 'camera pitch', N), time };
  const out = { mode: 'orbit', yaw, pitch: rangeOf(c.pitch, 0, 80, 31.5, 'camera pitch', N), time };
  if (c.range !== undefined) out.range = rangeOf(c.range, 200, 5000000, 2000, 'camera range', N);
  return out;
}
// the one place a config is read: fills every default, clamps values with a note, and reports every problem (nothing is dropped silently)
const WEATHERS = ['clear', 'fair', 'summer', 'dappled', 'overcast', 'fog', 'rain', 'thunderstorm', 'snow', 'typhoon']; // the library's weather names
// the weather: a preset's name, or an object in the library's own words (observation units)
const WX_RANGE = { cloudCover: [0, 1], precipitation: [0, 100], windSpeed: [0, 40], thunder: [0, 1], visibility: [0.05, 300] };
function validWeather(w, E, N) {
  if (w === undefined) return 'clear';
  if (typeof w === 'string') { if (!WEATHERS.includes(w)) E.push(`sky weather must be one of ${WEATHERS.join(', ')}, or an object { ${Object.keys(WX_RANGE).join(', ')}, precipitationType }`); return WEATHERS.includes(w) ? w : 'clear'; }
  if (!isObj(w)) { E.push('sky weather must be a preset name or an object'); return 'clear'; }
  const o = {};
  for (const k of Object.keys(w)) {
    if (k === 'precipitationType') { if (w[k] === 'rain' || w[k] === 'snow') o[k] = w[k]; else E.push("precipitationType must be 'rain' or 'snow'"); }
    else if (WX_RANGE[k]) o[k] = rangeOf(w[k], ...WX_RANGE[k], WX_RANGE[k][0], 'weather ' + k, N);
    else E.push(`unknown key '${k}' in sky weather`);
  }
  return o;
}
// the night sky and the rest of what the sky shows: one defaults table (the panel's switches write 0 or these; the config's absent keys read these)
// meteors are a ZHR in the thousands: a ZHR counts the whole sky and a view covers a fraction of it, so a watchable rate is not a real shower's
const CELESTIALS = ['dark-sky', 'rural', 'suburban', 'city', 'perseids', 'geminids', 'aurora']; // the library's celestial names
const SKY_DEFAULT = { celestial: { bortle: 2, meteors: 3000, radiant: null, aurora: 0.5 }, rays: 1, contrails: 0.15 };
const CEL_RANGE = { bortle: [1, 9], meteors: [0, 20000], aurora: [0, 1] };
function validCelestial(c, E, N) {
  if (c === undefined) return { ...SKY_DEFAULT.celestial };
  if (typeof c === 'string') { if (!CELESTIALS.includes(c)) E.push(`sky celestial must be one of ${CELESTIALS.join(', ')}, or an object { bortle, meteors, radiant, aurora }`); return CELESTIALS.includes(c) ? c : { ...SKY_DEFAULT.celestial }; }
  if (!isObj(c)) { E.push('sky celestial must be a preset name or an object'); return { ...SKY_DEFAULT.celestial }; }
  const o = { ...SKY_DEFAULT.celestial };
  for (const k of Object.keys(c)) {
    if (k === 'radiant') { if (c[k] === null || (Array.isArray(c[k]) && c[k].length === 2 && c[k].every(Number.isFinite))) o[k] = c[k]; else E.push('radiant must be null or [elevation, azimuth] in radians'); }
    else if (CEL_RANGE[k]) o[k] = rangeOf(c[k], ...CEL_RANGE[k], SKY_DEFAULT.celestial[k], 'celestial ' + k, N);
    else E.push(`unknown key '${k}' in sky celestial`);
  }
  return o;
}
function validate(cfg) {
  const E = [], N = [];
  if (!isObj(cfg)) { E.push('config must be an object { land, sea, sky, camera }'); cfg = {}; }
  if (cfg.version === undefined || cfg.version === 2 || cfg.version === 3 || cfg.version === 4 || cfg.version === 5) cfg = migrateConfig(cfg, N);
  else if (cfg.version !== 6) E.push(`unknown config version ${cfg.version}`);
  if ('haze' in cfg) { N.push('haze is gone: visibility (in the sky) sets how far one sees'); cfg = { ...cfg }; delete cfg.haze; }
  for (const k of Object.keys(cfg)) if (!['version', 'land', 'sea', 'sky', 'camera'].includes(k)) E.push(`unknown key '${k}' in config`);
  const out = { version: 6, land: validLand(cfg.land, 'land', E, N) };
  out.sea = rangeOf(cfg.sea, -4000, 8000, 0, 'sea', N);
  const sk = isObj(cfg.sky) ? cfg.sky : {};
  if (cfg.sky !== undefined && !isObj(cfg.sky)) E.push("'sky' must be an object { weather, celestial, rays, contrails }");
  for (const k of Object.keys(sk)) if (!['weather', 'celestial', 'rays', 'contrails'].includes(k)) E.push(`unknown key '${k}' in sky` + (k === 'time' ? ' (time is in camera)' : ''));
  out.sky = { weather: validWeather(sk.weather, E, N), celestial: validCelestial(sk.celestial, E, N), rays: rangeOf(sk.rays, 0, 1, SKY_DEFAULT.rays, 'sky rays', N), contrails: rangeOf(sk.contrails, 0, 1, SKY_DEFAULT.contrails, 'sky contrails', N) };
  out.camera = validCamera(cfg.camera, E, N);
  return { cfg: out, errors: E, notes: N };
}
const complete = (cfg) => validate(cfg).cfg;
// a step with every default filled (for the editor: a new step, or a step whose op or style has just changed)
function fillStep(raw) { const E = [], N = []; return validStep(raw, 'step', false, E, N); }
const DEFAULT_WITH = [{ op: 'noise', type: 'gradient', scale: 313, octaves: 2, gain: 0.5 }, { op: 'gullies' }];
function newStep(op, seed) {
  const raw = { op };
  if (OPS[op].multi) raw.lands = [structuredClone(DEFAULT_WITH)];
  else if (OPS[op].group === 'merge') raw.with = structuredClone(OPS[op].defaultWith ?? DEFAULT_WITH);
  if (seed !== undefined && OPS[op].seeded) raw.seed = seed;
  const st = fillStep(raw);
  if (st.with) st.with = validLand(st.with, 'with', [], []);
  if (st.lands) st.lands = st.lands.map((l) => validLand(l, 'lands', [], []));
  return st;
}
// ---- state: what the page owns ----
let cur = null; // the world the renderer has built: { lo, hi, top, water, centreH, rVis }
let R_VIS = 300000; // how far the renderer draws (m), as it last said
const view = { yaw: 0, pitch: 0.05 };
let place = [0, 0], placeTo = null; // first person: where the eye is (x, z in metres) and where it is going; the renderer puts it on the ground
let pov = 'walk'; // camera mode: 'walk' stands on the land and looks round; 'orbit' circles the land from above
const orbit = { yaw: 0.6, pitch: 0.55, dist: 3750, ty: 50, tx: 0, tz: 0 };
let FOV = FOV0; // a pinch or the wheel changes it within limits (first person)
let spot = 0, places = []; // the place list's choice (an index into places, -1 when the eye is somewhere else): a shortcut that writes the camera's place
let needFit = false;
const dc0 = (mid) => [mid[0], (cur.water ?? 0) - R_VIS ** 2 / (2 * R_EARTH), mid[1]]; // the rim's drawn sea level, under the cap's centre
// the sun and the moon (library light API, +Z north: the lab's -Z), from the config's time alone
let smKey = null, smVal = null;
const sunMoon = () => {
  const t = config.camera.time;
  if (smKey !== t) {
    smKey = t;
    const Ls = A.celestialLights(A.resolveConditions({ time: t }), A.DEFAULT_CAMERA, 1), f = (b) => b && [b.direction[0], b.direction[1], -b.direction[2]];
    smVal = { sunPos: f(Ls.sun) ?? [0, -1, 0], moonPos: f(Ls.moon) };
  }
  return smVal;
};
const LIGHT = { get sunPos() { return sunMoon().sunPos; }, get moonPos() { return sunMoon().moonPos; } };
let problems = { errors: [], notes: [], built: new Set() }; // built: notes found while building the current config, as the renderer reported them
let config;
// loads a config the user (or a hash) gave: an invalid one shows its errors and leaves the first template on screen
function setConfig(raw) { // (the ribbon and sliders follow, once they exist)
  const v = validate(raw);
  problems = { errors: v.errors, notes: v.notes, built: new Set() };
  config = v.errors.length ? complete(TEMPLATES[0].config) : v.cfg;
  smKey = null; window.__syncSky?.();
  return v;
}
setConfig(TEMPLATES[0].config);

// the view as the config keeps it
function snapshot() {
  const r = (x) => +x.toFixed(3), deg = (x) => +((x * 180) / Math.PI).toFixed(2);
  const e = placeTo ?? place;
  const camera = pov === 'walk' ? { mode: 'walk', distance: +Math.hypot(e[0], e[1]).toFixed(1), angle: +((((Math.atan2(e[1], e[0]) * 180) / Math.PI) + 360) % 360).toFixed(2), yaw: deg(view.yaw), pitch: deg(view.pitch) } : { mode: 'orbit', yaw: deg(orbit.yaw), pitch: deg(orbit.pitch), range: Math.round(orbit.dist) };
  return { version: 6, land: config.land, sea: config.sea, sky: config.sky, camera: { ...camera, time: +config.camera.time.toFixed(3) } };
}
let hashTimer = 0;
function scheduleHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => { try { history.replaceState(null, '', '#c=' + encodeURIComponent(JSON.stringify(snapshot()))); } catch (e) { logMsg('warn', `could not write the view into the address (${e}); the address no longer follows the view`); } }, 300);
}
function fitTarget() { // the dome fills 80% of the window's smaller side, centred with its dimensions in view
  const R = R_VIS, rim = (cur.water ?? 0) - R ** 2 / (2 * R_EARTH), cw = canvas.clientWidth, ch = canvas.clientHeight, asp = cw / ch, m = Math.min(cw, ch);
  const rt = [Math.cos(orbit.yaw), 0, Math.sin(orbit.yaw)], fh = [Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw)], c = [orbit.tx, rim, orbit.tz];
  const at = (dx, dy, dz) => [c[0] + dx, c[1] + dy, c[2] + dz];
  const dome = [at(0, R, 0)], dims = [];
  for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI; dome.push(at(Math.cos(a) * R, 0, Math.sin(a) * R)); }
  for (const sg of [-1, 1]) for (const f of [1.12, -1.12]) dims.push(at(sg * rt[0] * R - fh[0] * f * R, 0, sg * rt[2] * R - fh[2] * f * R)); // the diameter line runs in front of the near rim (either side: we do not know which is near)
  dims.push(at(rt[0] * 1.1 * R, 0, rt[2] * 1.1 * R), at(rt[0] * 1.1 * R, R, rt[2] * 1.1 * R));
  const bbox = (pts, dist, ty) => {
    const { V, P } = orbitView({ ...orbit, dist, ty }, asp, R);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) {
      const x = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], z = V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14], w = -z;
      if (w <= 1) continue;
      const sx = (P[0] * x / w * 0.5 + 0.5) * cw, sy = (0.5 - P[5] * y / w * 0.5) * ch;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, x1, y0, y1 };
  };
  let ty = rim + 0.4 * R, dist = R * 8;
  for (let it = 0; it < 3; it++) {
    let lo = R * 0.5, hi = R * 400;
    for (let k = 0; k < 40; k++) { const mid = Math.sqrt(lo * hi), b = bbox(dome, mid, ty); if (Math.max(b.x1 - b.x0, b.y1 - b.y0) > 0.8 * m) lo = mid; else hi = mid; }
    dist = hi;
    const b = bbox(dome.concat(dims), dist, ty), pxPerM = ch / (2 * dist * Math.tan(FOV_ORBIT / 2));
    ty -= (((b.y0 + b.y1) / 2 - ch / 2) / pxPerM) / Math.max(0.2, Math.cos(orbit.pitch)); // lower the target when the picture sits low
  }
  for (let k = 0; k < 20; k++) { const b = bbox(dome.concat(dims), dist, ty); if (b.x0 > 8 && b.x1 < cw - 8 && b.y0 > 8 && b.y1 < ch - 30) break; dist *= 1.04; } // the dimensions and their labels stay in view
  return { ty, dist };
}
function fit() {
  if (!cur) return;
  const t = fitTarget();
  orbit.ty = t.ty; orbit.dist = t.dist;
}
// a live edit keeps the orbit's yaw, pitch and distance: the target glides to the new block's middle, and the distance grows only if the block would leave the frame
let orbitGliding = false, orbitTo = null;
function glideOrbit() {
  if (!cur || pov !== 'orbit') return;
  const t = fitTarget();
  orbitTo = { ty: t.ty, dist: Math.max(orbit.dist, t.dist) };
  if (orbitGliding) return;
  orbitGliding = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-(now - last) / 120);
    last = now;
    orbit.ty += (orbitTo.ty - orbit.ty) * k; orbit.dist += (orbitTo.dist - orbit.dist) * k;
    drawNow();
    if (Math.abs(orbitTo.ty - orbit.ty) + Math.abs(orbitTo.dist - orbit.dist) > 1e-4) requestAnimationFrame(step);
    else { orbit.ty = orbitTo.ty; orbit.dist = orbitTo.dist; orbitGliding = false; drawNow(); scheduleHash(); }
  };
  requestAnimationFrame(step);
}

// ---- the interface: one glass panel (land, camera, sky), a compass strip, an editor drawer, a step catalogue ----
function mk(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const drawer = $('drawer'), hint = $('hint');
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = { // one icon set: 24 grid, 1.8 stroke, round
  clouds: svg('<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17.5 18z"/>'),
  wind: svg('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>'),
  visibility: svg('<path d="M4 7h16M2 12h14M6 17h14"/>'),
  rain: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  snow: svg('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>'),
  aurora: svg('<path d="M4 20c1-6 1-10 4-14M9 20c1-5 2-9 6-13M15 20c0-5 2-8 5-10"/>'),
  meteors: svg('<path d="M20 4L7 17M20 4l-6 1M20 4l-1 6M5 12l-2 2M10 19l-2 2"/>'),
  rays: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
  contrails: svg('<path d="M3 17c6 0 9-1 13-5M16 12l5-2.5M16 12l2.5 5"/>'),
  stars: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>'),
  orbit: svg('<path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M3 9v6l9 5 9-5V9"/>'),
  walk: svg('<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  fit: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  panel: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  grip: svg('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  up2: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down2: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  power: svg('<path d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>'),
};
const iconBtn = (icon, label, cls = '') => { const b = el('button', 'ico ' + cls); b.type = 'button'; b.innerHTML = icon; b.title = label; b.setAttribute('aria-label', label); return b; };
const skyParts = {}; // the sky block's controls: the time ribbon, the preset select, the four weather sliders
{
  const grp = (icon, word, ...rest) => { // an icon with its slider and value: one row, never wrapped apart
    const g = el('div', 'srow'), i = icon instanceof Node ? icon : el('span', 'gi'); if (!(icon instanceof Node)) i.innerHTML = icon;
    i.title = word; i.setAttribute('aria-label', word); g.append(i, ...rest); return g;
  };
  // time: a ribbon of hours that slides under a fixed mark (the land study's sun control): drag or scroll either way, it wraps round midnight
  const clock = (h, short) => {
    const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440;
    if (!short && m === 0) return 'midnight'; if (!short && m === 720) return 'noon';
    const hr = Math.floor(m / 60) % 12 || 12;
    return `${hr}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${m < 720 ? 'am' : 'pm'}`;
  };
  const cv = el('canvas', 'ribbon'); cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', 'time of day'); cv.title = 'time of day: drag or scroll';
  const PER = 420, RISE = 5.5, SET = 18.5; // pixels to one day; the hours of sunrise and sunset the ribbon's light turns at
  const setTime = (h) => { config.camera.time = ((h % 24) + 24) % 24; skyChanged(true); scheduleHash(); };
  const drawRibbon = () => {
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const at = config.camera.time / 24, n = 24, ink = '#f3f6f9', gold = '#f2c46d', edge = (x) => Math.max(0, Math.min(1, (Math.min(x, w - x) - 18) / 30)); // a label fades out toward the ends before it can reach them
    // day white, night black, under the hours: the light at each hour along the ribbon (dawn and dusk soft, about an hour)
    for (let x = 0; x < w; x += 2) {
      const hr = ((((at + (x - w / 2) / PER) * 24) % 24) + 24) % 24, day = Math.min(1, Math.max(0, Math.min(hr - RISE, SET - hr) / 1.2 + 0.5));
      const g = Math.round(14 + day * 226); c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(x, 0, 2, h);
    }
    c.globalCompositeOperation = 'difference'; // the hours stay legible on white and black alike
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '12px system-ui, sans-serif'; c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 1;
    for (let k = Math.floor((at - w / 2 / PER - 1) * n); k <= (at + w / 2 / PER + 1) * n; k++) {
      const x = w / 2 + (k / n - at) * PER; if (x < -30 || x > w + 30) continue;
      const major = ((k % 3) + 3) % 3 === 0, e = edge(x);
      c.globalAlpha = (major ? 0.9 : 0.45) * (0.3 + 0.7 * e); c.beginPath(); c.moveTo(x, h - 3); c.lineTo(x, h - (major ? 11 : 7)); c.stroke();
      const mid = clamp((Math.abs(x - w / 2) - 12) / 18, 0, 1); // and out of the mark's way
      if (major && e * mid > 0.03) { c.globalAlpha = 0.9 * e * mid; c.fillText(clock(k, true), x, h - 15); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // sunrise and sunset: small marks at the top edge, pointing the way the sun goes
    c.fillStyle = gold;
    for (let d = -1; d <= 1; d++) for (const [hr, up] of [[RISE, true], [SET, false]]) {
      const x = w / 2 + ((hr / 24 + d) - at) * PER; if (x < 8 || x > w - 8) continue;
      c.globalAlpha = 0.95 * edge(x) ** 0.5; c.beginPath();
      if (up) { c.moveTo(x - 4, 9); c.lineTo(x + 4, 9); c.lineTo(x, 3); } else { c.moveTo(x - 4, 3); c.lineTo(x + 4, 3); c.lineTo(x, 9); }
      c.fill();
    }
    c.globalAlpha = 1;
    c.strokeStyle = gold; c.lineWidth = 2.5; c.beginPath(); c.moveTo(w / 2, 11); c.lineTo(w / 2, h - 1); c.stroke();
  };
  let glide = 0, drag = null;
  cv.addEventListener('pointerdown', (e) => { cancelAnimationFrame(glide); cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, v: config.camera.time, last: e.clientX, at: performance.now(), speed: 0 }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const now = performance.now(), dt = Math.max(1, now - drag.at);
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / PER / dt); drag.last = e.clientX; drag.at = now; // dragging right: the mark reads earlier
    setTime(drag.v - ((e.clientX - drag.x) / PER) * 24);
  });
  cv.addEventListener('pointerup', () => {
    const d = drag; drag = null; if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-5) return;
    let speed = d.speed * 24, t = performance.now();
    const go = (now) => { const dt = now - t; t = now; setTime(config.camera.time + speed * dt); speed *= Math.exp(-dt / 320); if (Math.abs(speed) > 5e-5) glide = requestAnimationFrame(go); };
    glide = requestAnimationFrame(go);
  });
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); setTime(config.camera.time + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 60); }, { passive: false });
  const w = el('select', 'sel'); w.title = 'weather preset'; w.setAttribute('aria-label', 'weather preset');
  for (const id of [...WEATHERS, 'custom']) { const o = el('option', '', id); o.value = id; w.append(o); }
  const wx = el('div', 'wx'), ctl = {}, outs = {};
  const slider = (key, lo, hi, step) => { const i = document.createElement('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.setAttribute('aria-label', key); ctl[key] = i; outs[key] = el('output', '', ''); return i; };
  const paint = (i) => i.style.setProperty('--p', ((i.value - i.min) / (i.max - i.min)) * 100 + '%');
  // the precipitation slider is logarithmic: 0 at the far left, then 0.1 to 100 mm/h over the rest (config keeps mm/h)
  const mmOf = (pos) => (pos <= 0 ? 0 : 0.1 * 1000 ** ((pos - 1) / 99)), posOf = (mm) => (mm < 0.05 ? 0 : 1 + 99 * Math.log10(Math.min(mm, 100) / 0.1) / 3);
  // the visibility slider is logarithmic too: 50 m to 300 km (config keeps km)
  const kmOf = (pos) => 0.05 * 6000 ** (pos / 100), posOfKm = (km) => (100 * Math.log10(Math.max(0.05, Math.min(km, 300)) / 0.05)) / Math.log10(6000);
  const fmt = {
    cloudCover: (x) => Math.round(x * 100) + '%',
    precipitation: (mm) => (mm < 1 ? mm.toFixed(2) : mm < 10 ? mm.toFixed(1) : Math.round(mm)) + ' mm/h',
    windSpeed: (x) => x.toFixed(x % 1 ? 1 : 0) + ' m/s',
    visibility: (km) => (km < 1 ? Math.round(km * 1000) + ' m' : (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km'),
  };
  slider('cloudCover', 0, 1, 0.01); slider('precipitation', 0, 100, 1); slider('windSpeed', 0, 30, 0.5); slider('visibility', 0, 100, 1);
  // rain or snow: the precipitation icon is the toggle
  let ptype = 'rain';
  const tg = el('button', 'gi tog'); tg.type = 'button';
  const showType = () => { tg.innerHTML = IC[ptype]; tg.title = `precipitation: ${ptype} (tap for ${ptype === 'rain' ? 'snow' : 'rain'})`; tg.setAttribute('aria-label', tg.title); };
  const toPos = { precipitation: posOf, visibility: posOfKm }, fromPos = { precipitation: (x) => +mmOf(x).toPrecision(2), visibility: (x) => +kmOf(x).toPrecision(2) };
  wx.append(
    grp(IC.clouds, 'clouds', ctl.cloudCover, outs.cloudCover),
    grp(tg, 'precipitation', ctl.precipitation, outs.precipitation),
    grp(IC.wind, 'wind', ctl.windSpeed, outs.windSpeed),
    grp(IC.visibility, 'visibility', ctl.visibility, outs.visibility),
  );
  const valuesOf = () => { // the weather's values: an object's own, or a preset's
    const wv = config.sky.weather, p = typeof wv === 'object' ? wv : A.WEATHER_PRESETS?.[wv] ?? {};
    return { cloudCover: p.cloudCover ?? 0.5, precipitation: p.precipitation ?? 0, precipitationType: p.precipitationType ?? 'rain', windSpeed: p.windSpeed ?? 2, visibility: p.visibility ?? 30, thunder: p.thunder ?? 0 };
  };
  const shown = (v) => { for (const k of Object.keys(fmt)) outs[k].textContent = fmt[k](v[k]); };
  const sync = () => {
    cv.setAttribute('aria-valuetext', clock(config.camera.time)); drawRibbon();
    w.value = typeof config.sky.weather === 'string' ? config.sky.weather : 'custom';
    const v = valuesOf(); for (const k of Object.keys(ctl)) { ctl[k].value = toPos[k] ? toPos[k](v[k]) : v[k]; paint(ctl[k]); } shown(v); ptype = v.precipitationType; showType();
  };
  const moved = () => { // a slider moved: the weather is now an object, from every slider's value
    const o = { ...valuesOf() };
    for (const k of Object.keys(ctl)) { o[k] = fromPos[k] ? fromPos[k](+ctl[k].value) : +ctl[k].value; paint(ctl[k]); } shown(o); o.precipitationType = ptype;
    config.sky.weather = validWeather(o, [], []); skyChanged(); scheduleHash();
  };
  // more of the sky: aurora, meteors, rays, contrails, dark sky. A switch (the icon) writes 0 or the default from SKY_DEFAULT; a celestial preset's name reads through the library's presets
  const nx = el('div', 'wx nx'), sctl = {}, souts = {};
  const sfmt = { aurora: (x) => Math.round(x * 100) + '%', meteors: (x) => Math.round(x) + ' ZHR', rays: (x) => Math.round(x * 100) + '%', contrails: (x) => Math.round(x * 100) + '%', bortle: (x) => 'Bortle ' + x.toFixed(x % 1 ? 1 : 0) };
  const srng = { aurora: [0, 1, 0.01], meteors: [0, 10000, 50], rays: [0, 1, 0.01], contrails: [0, 1, 0.01], bortle: [1, 9, 0.5] };
  const celOf = () => { const c = config.sky.celestial, p = typeof c === 'string' ? A.CELESTIAL_PRESETS?.[c] : c; return { ...SKY_DEFAULT.celestial, ...p }; };
  const getS = { aurora: () => celOf().aurora, meteors: () => celOf().meteors, bortle: () => celOf().bortle, rays: () => config.sky.rays, contrails: () => config.sky.contrails };
  const setS = (k, v) => {
    if (k === 'rays' || k === 'contrails') config.sky[k] = v; else config.sky.celestial = { ...celOf(), [k]: v };
  };
  const addS = (k, icon, word, canOff) => {
    const [lo, hi, st] = srng[k], i = document.createElement('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = st; i.setAttribute('aria-label', word); sctl[k] = i; souts[k] = el('output', '', '');
    let g;
    if (canOff) {
      const b = el('button', 'gi tog'); b.type = 'button'; b.innerHTML = icon; b.title = word + ' (tap: off, or the default)'; b.setAttribute('aria-label', word);
      b.onclick = () => { const d = k === 'rays' || k === 'contrails' ? SKY_DEFAULT[k] : SKY_DEFAULT.celestial[k]; setS(k, getS[k]() > 0 ? 0 : d); syncMore(); skyChanged(); scheduleHash(); };
      g = grp(b, word, i, souts[k]);
    } else g = grp(icon, word, i, souts[k]);
    i.oninput = () => { setS(k, +i.value); syncMore(); skyChanged(); scheduleHash(); };
    nx.append(g);
  };
  addS('bortle', IC.stars, 'dark sky (Bortle scale: 1 darkest)', false); addS('aurora', IC.aurora, 'aurora', true); addS('meteors', IC.meteors, 'meteors (ZHR, a watchable rate, not a real shower)', true);
  addS('rays', IC.rays, 'sunbeams through cloud', true); addS('contrails', IC.contrails, 'contrails', true);
  const syncMore = () => { for (const k of Object.keys(sctl)) { const v = getS[k](); sctl[k].value = v; paint(sctl[k]); souts[k].textContent = sfmt[k](v); } };
  const moreB = el('button', 'btn more'); moreB.type = 'button'; moreB.innerHTML = IC.more + '<span>more sky</span>'; moreB.setAttribute('aria-expanded', 'false');
  nx.hidden = true; moreB.onclick = () => { nx.hidden = !nx.hidden; moreB.setAttribute('aria-expanded', String(!nx.hidden)); };
  for (const i of Object.values(ctl)) i.oninput = moved;
  tg.onclick = () => { ptype = ptype === 'rain' ? 'snow' : 'rain'; showType(); moved(); };
  w.onchange = () => { if (w.value === 'custom') return sync(); config.sky.weather = w.value; skyChanged(); window.__syncSky(); scheduleHash(); };
  window.__syncSky = () => { sync(); syncMore(); }; sync(); syncMore();
  new ResizeObserver(drawRibbon).observe(cv);
  Object.assign(skyParts, { ribbon: cv, preset: w, wx, more: [moreB, nx] });
}
// ---- the panel: Land (the template, edit), Camera (walk or orbit, the place or fit, the time), Sky (the weather); a footer with the build and the frame rate ----
const panel = el('div', 'glass'); panel.id = 'panel';
const psec = (title, ...kids) => { const s = el('section', 'psec'); s.append(el('h2', 'pt', title), ...kids); return s; };
const prow = (...kids) => { const r = el('div', 'prow'); r.append(...kids); return r; };
const tmplB = el('button', 'btn name'); tmplB.type = 'button';
tmplB.onclick = () => openGallery();
const editB = el('button', 'btn'); editB.type = 'button'; editB.innerHTML = IC.edit + '<span>Edit</span>'; editB.title = 'edit the land'; editB.setAttribute('aria-pressed', 'false');
editB.onclick = () => toggleDrawer();
const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'camera');
const povBtns = [['walk', 'Walk', 'stand on the land and look around'], ['orbit', 'Orbit', 'circle the land from above']].map(([id, t, tip]) => {
  const b = el('button'); b.type = 'button'; b.innerHTML = IC[id] + `<span>${t}</span>`; b.title = tip; b.onclick = () => setPov(id); seg.append(b);
  return [id, b];
});
const placeSel = el('select', 'sel place'); placeSel.title = 'where to stand'; placeSel.setAttribute('aria-label', 'where to stand');
placeSel.onchange = () => { spot = +placeSel.value; moveEye([places[spot].x, places[spot].z], true); scheduleHash(); };
const fitB = el('button', 'btn fit'); fitB.type = 'button'; fitB.innerHTML = IC.fit + '<span>Fit</span>'; fitB.title = 'frame the whole land (or double-tap the view)'; fitB.setAttribute('aria-label', 'fit the land in the view');
fitB.onclick = () => { if (pov !== 'orbit') setPov('orbit'); const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }); };
const ver = el('span', 'ver'), perfEl = el('span', 'perf');
const copyB = iconBtn(IC.copy, 'copy the config, the messages and the debug text'); copyB.onclick = () => copyConfig(copyB);
const foot = el('div', 'pfoot'); foot.append(ver, perfEl, copyB);
const ptog = iconBtn(IC.down, 'hide the controls', 'ptog'); ptog.setAttribute('aria-expanded', 'true');
const pbody = el('div', 'pbody');
const skySec = el('section', 'psec'), skyHead = prow(el('h2', 'pt', 'Sky'), skyParts.preset); skyHead.classList.add('shead'); skySec.append(skyHead, skyParts.wx, ...skyParts.more); // the preset sits on the section's own row
pbody.append(psec('Land', prow(tmplB, editB)), psec('Camera', prow(seg, placeSel, fitB), skyParts.ribbon), skySec, foot);
panel.append(ptog, pbody); document.body.append(panel);
let collapsed = false; try { collapsed = localStorage.getItem('terrain-panel') === 'closed'; } catch (e) { storeRefused('read the panel state', e); }
function setCollapsed(c) {
  collapsed = c; panel.classList.toggle('collapsed', c);
  ptog.innerHTML = c ? IC.panel : IC.down; ptog.title = c ? 'show the controls' : 'hide the controls'; ptog.setAttribute('aria-label', ptog.title); ptog.setAttribute('aria-expanded', String(!c));
  try { localStorage.setItem('terrain-panel', c ? 'closed' : 'open'); } catch (e) { storeRefused('save the panel state', e); }
}
ptog.onclick = () => { setCollapsed(!collapsed); window.__syncSky(); };
setCollapsed(collapsed);
new ResizeObserver(() => document.documentElement.style.setProperty('--ph', panel.offsetHeight + 'px')).observe(panel);
// the hint: right for the mode, shown until the first gesture (or its close button), then not again
const hintText = el('span', 'htext'), hintX = iconBtn(IC.close, 'dismiss the hint', 'hx'); hint.append(hintText, hintX);
const COARSE = matchMedia('(pointer: coarse)').matches;
const HINTS = COARSE
  ? { walk: 'drag to look · pinch to zoom · double-tap to face the sun', orbit: 'drag to rotate · pinch to zoom · double-tap to fit' }
  : { walk: 'drag to look · scroll to zoom · double-click to face the sun', orbit: 'drag to rotate · scroll to zoom · double-click to fit' };
let dragged = false;
try { if (localStorage.getItem('terrain-hint')) { dragged = true; hint.classList.add('gone'); } } catch (e) { storeRefused('read the hint state', e); }
function hideHint() { dragged = true; hint.classList.add('fade'); setTimeout(() => hint.classList.add('gone'), 900); try { localStorage.setItem('terrain-hint', '1'); } catch (e) { storeRefused('save the hint state', e); } }
hintX.onclick = hideHint;
const markGesture = () => { if (!dragged) hideHint(); };
function povLabel() {
  povBtns.forEach(([id, b]) => { b.classList.toggle('on', id === pov); b.setAttribute('aria-pressed', String(id === pov)); });
  placeSel.hidden = pov !== 'walk'; fitB.hidden = pov !== 'orbit';
  hintText.textContent = HINTS[pov]; showCompass();
}
// the build line: when this page was built (the viewer's own time), a spinner while the site is deploying a newer one (GitHub's public Actions list:
// 60 requests an hour without a login, so it asks sparingly), and a reload link (it lights once the server has a newer build; the site lets browsers keep files ~10 minutes)
const fmtWhen = (d) => d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const BUILT_AT = window.BUILT ? new Date(window.BUILT.at) : null;
const verState = { deploying: false, newer: null };
function showVer() {
  ver.replaceChildren(el('span', 'built', BUILT_AT ? 'Built ' + fmtWhen(BUILT_AT) : 'Local, unbuilt'));
  if (verState.deploying) { const d = el('span', 'deploy'); d.title = 'the site is deploying a newer build'; d.append(el('span', 'spin'), 'deploying'); ver.append(d); }
  const go = el('button', 'reload' + (verState.newer ? ' newer' : ''), verState.newer ? `Reload: newer build ${fmtWhen(verState.newer)}` : 'Reload');
  go.type = 'button'; go.onclick = () => location.reload(); ver.append(go);
}
async function checkVer() {
  if (!BUILT_AT || document.hidden) return;
  try {
    const b = await fetch('built.js?' + Date.now(), { cache: 'no-store' });
    if (!b.ok) throw new Error(`built.js: HTTP ${b.status}`);
    const t = await b.text(), m = t.match(/"at":"([^"]+)"/);
    if (m && m[1] !== window.BUILT.at) verState.newer = new Date(m[1]);
  } catch (e) { logMsg('warn', `version check failed (${e}); the page may be out of date`); }
  try {
    const r = await fetch('https://api.github.com/repos/healtoletgo/phylomorph/actions/runs?per_page=5', { headers: { Accept: 'application/vnd.github+json' } });
    if (r.ok) {
      const runs = (await r.json()).workflow_runs ?? [];
      verState.deploying = runs.some((w) => w.status !== 'completed' && new Date(w.created_at) > BUILT_AT);
    } else logMsg('info', `deploy check: GitHub answered HTTP ${r.status}; not shown`);
  } catch (e) { logMsg('info', `deploy check failed (${e}); not shown`); }
  showVer();
  clearTimeout(checkVer.t);
  checkVer.t = setTimeout(checkVer, verState.deploying ? 15000 : 120000);
}
showVer();
checkVer();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVer(); });
function setPov(id) { if (pov === id) return; pov = id; if (pov === 'orbit') fit(); povLabel(); showSpots(); sendCamera(true); scheduleHash(); }
// the editor drawer: a side column on a wide screen; on a phone a bottom sheet (a handle, half or full height) and the view is framed in the space above it
const phoneMQ = matchMedia('(max-width: 699px)');
let sheetFrac = 0.5, insetNow = 0;
const sheetPx = () => Math.round(innerHeight * sheetFrac);
function applyInset() {
  drawer.style.setProperty('--sh', sheetPx() + 'px');
  const inset = document.body.classList.contains('edit') && phoneMQ.matches ? Math.round(innerHeight * 0.5) : 0;
  if (inset === insetNow) return;
  insetNow = inset; document.documentElement.style.setProperty('--inset', inset + 'px');
  void canvas.offsetHeight; sendViewport();
  if (pov === 'orbit' && cur) { const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }, 350); } // from above: the whole land in what is left
  frame(); // first person: the horizon is the middle of what is left, so it stays in sight
}
function makeGrab() {
  const g = el('div', 'grab'); g.append(el('i')); g.setAttribute('role', 'separator'); g.setAttribute('aria-label', 'drag to resize; tap to switch between half and full');
  let y0 = 0, h0 = 0, moved = false;
  g.onpointerdown = (e) => { g.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = drawer.offsetHeight; moved = false; drawer.classList.add('dragging'); };
  g.onpointermove = (e) => {
    if (!g.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientY - y0) > 4) moved = true;
    drawer.style.setProperty('--sh', Math.max(80, Math.min(innerHeight * 0.94, h0 - (e.clientY - y0))) + 'px');
  };
  g.onpointerup = () => {
    const frac = (parseFloat(drawer.style.getPropertyValue('--sh')) || sheetPx()) / innerHeight; // the dragged height (read before the transition comes back)
    drawer.classList.remove('dragging');
    if (!moved) sheetFrac = sheetFrac > 0.7 ? 0.5 : 0.92;
    else if (frac < 0.28) { sheetFrac = 0.5; toggleDrawer(false); } else sheetFrac = frac > 0.71 ? 0.92 : 0.5;
    drawer.style.setProperty('--sh', sheetPx() + 'px');
  };
  g.onpointercancel = () => { drawer.classList.remove('dragging'); drawer.style.setProperty('--sh', sheetPx() + 'px'); };
  return g;
}
function toggleDrawer(open = !document.body.classList.contains('edit')) {
  document.body.classList.toggle('edit', open); editB.classList.toggle('on', open); editB.setAttribute('aria-pressed', String(open));
  applyInset();
}
addEventListener('resize', applyInset);
// a short message with one action (the undo of a delete)
let toastTimer = 0;
function toast(text, action, fn) {
  document.getElementById('toast')?.remove(); clearTimeout(toastTimer);
  const t = el('div', 'glass'); t.id = 'toast'; t.setAttribute('role', 'status'); t.append(el('span', '', text));
  if (action) { const b = el('button', 'btn', action); b.type = 'button'; b.onclick = () => { t.remove(); fn(); }; t.append(b); }
  document.body.append(t); toastTimer = setTimeout(() => t.remove(), 7000);
}
function templateName() {
  const k = JSON.stringify({ ...config, camera: undefined, sky: undefined });
  return TEMPLATES.find((t) => JSON.stringify({ ...complete(t.config), camera: undefined, sky: undefined }) === k)?.name ?? null;
}
function updateBar() {
  tmplB.textContent = '';
  const nm = el('span', 'nm', templateName() ?? 'Custom config'), car = el('span', 'car'); car.innerHTML = IC.down; tmplB.append(nm, car);
  tmplB.title = nameOf(config);
}
function copyConfig(btn) {
  if (!cur) return;
  const done = () => { btn.innerHTML = ICON_CHECK; setTimeout(() => { btn.innerHTML = ICON_COPY; }, 1000); };
  debugText().then((t) => { if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(done, openDebug); else openDebug(); });
}

// custom range: label | slider (min and max faint at its ends) | value
function sliderRow(q, get, set, toggle) {
  const row = el('div', 'row'), box = el('div'), dec = (String(q.step).split('.')[1] || '').length, f = (v) => (+v).toFixed(dec);
  const out = el('output', '', ''), sc = el('div', 'scale'), lab = el('label', '', q.label);
  sc.append(el('span', '', f(q.min)), el('span', '', f(q.max)));
  const mk = () => { const r = document.createElement('input'); r.type = 'range'; r.min = q.min; r.max = q.max; r.step = q.step; return r; };
  const pc = (v) => ((v - q.min) / (q.max - q.min)) * 100 + '%';
  let sync;
  if (isRange(get())) { // two thumbs: the value is drawn between them, per the step's seed
    const wrap = el('div', 'dual'), a = mk(), b = mk();
    wrap.append(a, b);
    sync = () => {
      const [lo, hi] = get(); a.value = lo; b.value = hi; out.textContent = `${f(lo)}–${f(hi)}`;
      wrap.style.setProperty('--a', pc(lo)); wrap.style.setProperty('--b', pc(hi));
    };
    a.oninput = () => { set([Math.min(+a.value, +b.value), Math.max(+a.value, +b.value)]); sync(); };
    b.oninput = a.oninput;
    box.append(wrap, sc);
  } else {
    const r = mk();
    sync = () => { r.value = get(); out.textContent = f(get()); r.style.setProperty('--p', pc(get())); };
    r.oninput = () => { set(+r.value); sync(); };
    box.append(r, sc);
  }
  sync();
  if (toggle) {
    const t = el('button', 'rtog' + (isRange(get()) ? ' on' : ''), '↔'); t.title = isRange(get()) ? 'back to one value' : 'make this a random range'; t.setAttribute('aria-label', t.title);
    t.onclick = toggle; lab.append(t);
  }
  row.append(lab, box, out);
  return { row, sync };
}
let waterSync = () => {};
function syncWater() { waterSync(); }

function modal(title) {
  const ov = el('div', 'ov'), box = el('div', 'mbox'), h = el('div', 'mhead'), grid = el('div', 'grid');
  const x = el('button', 'ico', '✕'); x.title = 'close'; x.setAttribute('aria-label', 'close');
  const close = () => { ov.remove(); removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  x.onclick = close; ov.onclick = (e) => { if (e.target === ov) close(); };
  addEventListener('keydown', key);
  h.append(el('h2', '', title), x);
  box.append(h, grid); ov.append(box); document.body.append(ov);
  return { grid, close };
}

// ---- the step catalog: lives in the drawer column; the land stays visible and highlighting a step tries it on the real land ----
const tryTag = el('div'); tryTag.id = 'trying'; document.body.append(tryTag);
const valueLine = (q) => q.options ? `${q.label}: ${q.options.join(' / ')} (default ${q.def})` : `${q.label}: default ${q.def}, range ${q.min} to ${q.max}`;
// `list` is the land the step belongs to; k the step to replace, or undefined to append one
function openCatalog(groups, current, list, k) {
  const replacing = k !== undefined, st = replacing ? list[k] : null, saved = replacing ? structuredClone(st) : null;
  let tried = false, hi = null, timer = 0, tab = groups.includes(OPS[current]?.group) ? OPS[current].group : groups[0], query = '', shown = [];
  const root = el('div', 'cat');
  const hd = el('div', 'dhead'), x = iconBtn(IC.close, 'cancel');
  const acts = el('div', 'acts'); acts.append(x);
  hd.append(el('h2', '', replacing ? `Change step ${k + 1}` : 'Add a step'), acts);
  const search = el('input', 'csearch'); search.type = 'search'; search.placeholder = 'Search steps'; search.setAttribute('aria-label', 'search steps');
  const tabs = el('div', 'ctabs'), listEl = el('div', 'clist');
  root.append(hd, search, tabs, listEl);
  const undo = () => { if (!tried) return false; if (replacing) replaceStep(st, structuredClone(saved)); else list.pop(); tried = false; return true; };
  const applyTry = (op) => {
    if (replacing && op === current) { if (undo()) rebuildAt(Infinity); tryTag.style.display = 'none'; return; }
    undo();
    const next = newStep(op, replacing ? saved.seed : undefined);
    if (replacing) replaceStep(st, next); else list.push(next);
    tried = true; tryTag.textContent = 'trying: ' + OPS[op].name; tryTag.style.display = 'block';
    rebuildAt('coarse');
  };
  const end = (op) => {
    clearTimeout(timer); removeEventListener('keydown', key, true); tryTag.style.display = 'none';
    document.body.classList.remove('catalog');
    const was = undo();
    if (op) edit(() => { if (replacing) replaceStep(st, newStep(op, st.seed)); else list.push(newStep(op)); })();
    else { if (was) rebuildAt(Infinity); renderPanel(); }
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
  addEventListener('keydown', key, true);
  x.onclick = () => end(null);
  // a mouse resting on a row tries it on the real land (the land shows beside the catalogue on a wide screen); a touch or a click adds it
  function setHi(op, now) {
    hi = op;
    for (const b of listEl.children) b.classList.toggle('hi', b.dataset.op === op);
    clearTimeout(timer);
    if (now) applyTry(op); else timer = setTimeout(() => applyTry(op), 120);
  }
  function fill() {
    listEl.innerHTML = ''; shown = [];
    const q = query.trim().toLowerCase();
    for (const d of Object.values(OPS)) {
      if (d.group !== tab || !groups.includes(d.group)) continue;
      if (q && !(d.name + ' ' + d.help).toLowerCase().includes(q)) continue;
      shown.push(d.op);
      const b = el('div', 'item' + (d.op === current ? ' cur' : '') + (d.op === hi ? ' hi' : '')); b.dataset.op = d.op; b.setAttribute('role', 'button'); b.tabIndex = -1; b.title = d.help;
      const tx = el('div', 'tx'); tx.append(el('div', 'nm', d.name), el('div', 'one', d.help));
      const add = iconBtn(replacing ? IC.check : IC.plus, `${replacing ? 'use' : 'add'} ${d.name}`, 'addb');
      b.append(tx, add);
      b.onpointerenter = (e) => { if (e.pointerType === 'mouse' && hi !== d.op) setHi(d.op); };
      b.onclick = () => end(d.op);
      listEl.append(b);
    }
    if (!shown.length) listEl.append(el('div', 'help', 'No step matches'));
  }
  function move(by) {
    if (!shown.length) return;
    const i = shown.indexOf(hi), n = shown[(i < 0 ? (by > 0 ? 0 : shown.length - 1) : (i + by + shown.length) % shown.length)];
    setHi(n); listEl.querySelector('[data-op="' + n + '"]')?.scrollIntoView({ block: 'nearest' });
  }
  search.oninput = () => { query = search.value; fill(); if (shown.length && !shown.includes(hi) && !COARSE) setHi(shown[0]); };
  search.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi) end(hi); }
  };
  function drawTabs() {
    tabs.innerHTML = '';
    for (const g of groups) {
      const b = el('button', 'tab' + (g === tab ? ' on' : ''), GROUP_NAMES[g]); b.type = 'button'; b.setAttribute('aria-pressed', String(g === tab));
      b.onclick = () => { tab = g; drawTabs(); fill(); if (shown.length && !shown.includes(hi) && !COARSE) setHi(shown[0]); search.focus(); };
      tabs.append(b);
    }
  }
  drawTabs(); fill();
  drawer.innerHTML = ''; drawer.append(root);
  document.body.classList.add('catalog');
  if (!COARSE) search.focus();
}
function openGallery() {
  const m = modal('Templates'), here = templateName();
  TEMPLATES.forEach((t) => {
    const tile = el('div', 'tile' + (t.name === here ? ' on' : '')); tile.tabIndex = 0; tile.setAttribute('role', 'button');
    tile.append(el('div', 'nm', t.name));
    const pick = () => { m.close(); setConfig({ ...t.config, sky: config.sky, camera: { mode: 'walk', ...t.config.camera, time: config.camera.time } }); /* the weather and the time are the viewer's, not the template's */ renderPanel(); syncWater(); rebuild(true); scheduleHash(); };
    tile.onclick = pick; tile.onkeydown = (e) => { if (e.key === 'Enter') pick(); };
    m.grid.append(tile);
  });
}

// the drawer: the whole config, live
const ICON_COPY = IC.copy;
const ICON_CHECK = IC.check;
let panelScroll = 0, openKeys = new Set();
function renderPanel() {
  const fk = document.activeElement?.dataset?.f; // refocus the same control after the rebuild
  drawer.innerHTML = '';
  const hd = el('div', 'dhead'), x = iconBtn(IC.close, 'close the editor');
  x.onclick = () => toggleDrawer(false);
  const acts = el('div', 'acts'); acts.append(x);
  hd.append(el('h2', '', 'Edit land'), acts);
  const bd = el('div', 'dbody');
  for (const e of problems.errors) bd.append(el('div', 'err', 'error: ' + e));
  const bn = el('div'); bn.id = 'bnotes'; bd.append(bn); showNotes();
  // sea: the land's own setting
  const lc = el('section', 'card'), lh = el('div', 'chead');
  lh.append(el('h3', '', 'Land'));
  const sea = sliderRow({ label: 'sea (m)', min: -500, max: 1500, step: 5 }, () => config.sea, (v) => { config.sea = v; if (cur) sendConfig('sea'); scheduleHash(); updateBar(); });
  waterSync = sea.sync;
  lc.append(lh, sea.row);
  bd.append(lc, ...landEditor(config.land, 0, ''));
  drawer.append(makeGrab(), hd, bd);
  bd.scrollTop = panelScroll; bd.onscroll = () => { panelScroll = bd.scrollTop; };
  if (fk) drawer.querySelector(`[data-f="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  updateBar();
}
const edit = (f) => () => { f(); config = complete(config); needFit = true; renderPanel(); changed(); };
const ico = (t, label, fn, dis, f) => { const b = iconBtn(t, label); if (f) b.dataset.f = f; b.disabled = !!dis; b.onclick = fn; return b; };
// a land: a card per step, and the "+ step" button (a source only starts a land: later steps are filters or merges)
function landEditor(list, depth, path) {
  const out = list.map((st, k) => stepCard(list, k, path));
  const add = el('button', 'btn add'); add.type = 'button'; add.innerHTML = IC.plus + '<span>Add step</span>';
  add.onclick = () => openCatalog(['filter', 'merge'], null, list);
  out.push(add);
  return out;
}
const replaceStep = (st, next) => { for (const k of Object.keys(st)) delete st[k]; Object.assign(st, next); };
// one card type for every step: its op (a chip that opens the picker), its credit, its values, and for a merge the land it takes
const fmtV = (v) => typeof v === 'number' ? +v.toFixed(2) : isRange(v) ? `${+v[0].toFixed(2)}–${+v[1].toFixed(2)}` : v;
function toggleOpen(key) {
  if (openKeys.has(key)) { for (const o of [...openKeys]) if (o === key || o.startsWith(key + '.')) openKeys.delete(o); }
  else { for (const o of [...openKeys]) if (!key.startsWith(o + '.')) openKeys.delete(o); openKeys.add(key); }
  for (const c of drawer.querySelectorAll('.card.step')) c.classList.toggle('open', openKeys.has(c.dataset.key));
}
const withNames = (l) => l.map((x) => OPS[x.op].name + (x.with ? `(${withNames(x.with)})` : x.lands ? `(${x.lands.map(withNames).join(' | ')})` : '')).join(', ');
const landSum = (l) => withNames(l.slice(0, 1)).replace(/\(.*$/, '');
// the step's menu: a small popover on its card; it closes on any press outside it
function openMenu(box, anchor, items) {
  closeMenus();
  const m = el('div', 'menu glass'); m.setAttribute('role', 'menu');
  for (const [label, icon, fn, off] of items) { const b = el('button', 'mi'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = icon + `<span>${label}</span>`; b.disabled = off; b.onclick = () => { closeMenus(); fn(); }; m.append(b); }
  box.append(m); m.querySelector('button:not(:disabled)')?.focus();
}
const closeMenus = () => { for (const m of document.querySelectorAll('.menu')) m.remove(); };
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.menu, .more')) closeMenus(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
// drag a step by its grip to another place in its own land: the others slide aside while it moves, and it drops where it is
function dragGrip(grip, box, k, mv) {
  let y0 = 0, sibs = [], rects = [], to = k;
  grip.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault(); grip.setPointerCapture(e.pointerId); closeMenus();
    sibs = [...box.parentElement.children].filter((c) => c.classList.contains('step')); rects = sibs.map((c) => c.getBoundingClientRect());
    y0 = e.clientY; to = k; box.classList.add('lift'); document.body.classList.add('reordering');
  };
  grip.onpointermove = (e) => {
    if (!grip.hasPointerCapture(e.pointerId)) return;
    const dy = e.clientY - y0, mid = rects[k].top + rects[k].height / 2 + dy, gap = 10, H = rects[k].height + gap;
    to = 1 + sibs.reduce((n, _, j) => n + (j !== k && j > 0 && rects[j].top + rects[j].height / 2 < mid ? 1 : 0), 0); // after every other step whose middle is above this one's (the source is always first)
    box.style.transform = `translateY(${dy}px)`;
    sibs.forEach((c, j) => { if (j !== k) c.style.transform = k < to && j > k && j <= to ? `translateY(${-H}px)` : k > to && j >= to && j < k ? `translateY(${H}px)` : ''; });
  };
  const end = (commit) => {
    box.classList.remove('lift'); document.body.classList.remove('reordering');
    box.style.transform = ''; sibs.forEach((c) => { c.style.transform = ''; });
    if (commit && to !== k) mv(to)();
  };
  grip.onpointerup = () => end(true);
  grip.onpointercancel = () => end(false);
}
function stepCard(list, k, path) {
  const st = list[k], d = OPS[st.op], key = `${path}${k + 1}`, box = el('section', 'card step');
  box.dataset.key = key; if (openKeys.has(key)) box.classList.add('open');
  const hd = el('div', 'chead');
  const tog = el('button', 'tog');
  tog.type = 'button'; tog.dataset.f = key + 'toggle'; tog.setAttribute('aria-label', `step ${key}: show or hide its values`);
  const sum = el('div', 'sumtxt'), l1 = el('div', 'l1'), l2 = el('div', 'l2');
  l1.append(el('span', 'idx', key), el('span', 'nm', d.name));
  const digest = () => {
    const dg = d.params.map((q) => `${q.label} ${fmtV(st[q.n])}`);
    if (d.seeded || st.seed !== undefined) dg.push(`seed ${st.seed}`);
    if (st.lands) { l2.textContent = `${st.how}${st.how === 'max' || st.how === 'min' ? ' ' + fmtV(st.softness) : ''} · ${st.lands.length} land${st.lands.length === 1 ? '' : 's'}: ${st.lands.map(landSum).join(', ')}`; return; }
    l2.textContent = dg.join(' · ') + (st.with ? `${dg.length ? ' · ' : ''}with: ${withNames(st.with)}` : '');
  };
  digest();
  sum.append(l1, l2); tog.append(sum);
  tog.onclick = () => toggleOpen(key);
  const mv = (to) => edit(() => { const [s] = list.splice(k, 1); list.splice(to, 0, s); });
  if (st.off) box.classList.add('off');
  // a grip to drag the row to another place, and a menu for the rest; the first step (the source) stays where it is and cannot be turned off or removed
  const grip = iconBtn(IC.grip, k === 0 ? 'the source stays first' : 'drag to move the step', 'grip'); grip.disabled = k === 0; grip.dataset.f = key + 'grip';
  if (k > 0) dragGrip(grip, box, k, mv);
  hd.append(grip, tog);
  if (k > 0) {
    const more = iconBtn(IC.more, 'step actions', 'more'); more.dataset.f = key + 'more'; more.setAttribute('aria-haspopup', 'menu');
    more.onclick = (e) => { e.stopPropagation(); openMenu(box, more, [
      [st.off ? 'Turn on' : 'Turn off', IC.power, edit(() => { if (st.off) delete st.off; else st.off = true; }), false],
      ['Move up', IC.up2, mv(k - 1), k <= 1],
      ['Move down', IC.down2, mv(k + 1), k === list.length - 1],
      ['Delete', IC.trash, () => { const before = structuredClone(config.land); edit(() => { list.splice(k, 1); })(); toast(`Removed ${d.name}`, 'Undo', edit(() => { config.land = before; })); }, false],
    ]); };
    hd.append(more);
  } else hd.append(el('span', 'ico spacer'));
  box.append(hd);
  const bod = el('div', 'cbod');
  const chip = el('button', 'chip');
  chip.type = 'button'; chip.append(el('span', 'nm', d.name), el('span', 'car', 'Change'));
  chip.onclick = () => openCatalog(k === 0 ? ['source'] : ['filter', 'merge'], st.op, list, k);
  bod.append(chip, el('div', 'help', d.help));
  if (d.seeded || st.seed !== undefined) {
    const sr = el('div', 'row seed'), sb = el('div', 'seedbox'), ni = el('input', 'num');
    ni.type = 'number'; ni.min = 0; ni.step = 1; ni.value = st.seed;
    const setSeed = (v) => { st.seed = Math.max(0, Math.floor(v) || 0); digest(); changed(); updateBar(); };
    ni.oninput = () => setSeed(+ni.value);
    const dice = iconBtn(svg('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.1"/><circle cx="15" cy="15" r="1.1"/><circle cx="15" cy="9" r="1.1"/><circle cx="9" cy="15" r="1.1"/>'), 'random seed');
    dice.onclick = () => { const v = Math.floor(Math.random() * 1000); ni.value = v; setSeed(v); };
    sb.append(ni, dice); sr.append(el('label', '', 'seed'), sb);
    bod.append(sr);
  }
  const ch = () => { digest(); changed(); updateBar(); };
  for (const q of d.params) {
    if (q.options) bod.append(selectRow(q, () => st[q.n], (v) => { st[q.n] = v; ch(); }));
    else bod.append(sliderRow(q, () => st[q.n], (v) => { st[q.n] = v; ch(); },
      edit(() => { const v = st[q.n]; if (isRange(v)) st[q.n] = (v[0] + v[1]) / 2; else { const w = (q.max - q.min) * 0.1; st[q.n] = [Math.max(q.min, v - w), Math.min(q.max, v + w)]; if (st.seed === undefined) st.seed = 0; } })).row);
  }
  if (st.lands) {
    st.lands.forEach((land, i) => {
      const lk = `${path}${k + 1}.${i + 1}`, sub = el('div', 'sub'), h = el('h3', 'subh', `Land ${i + 1}: ${landSum(land)}`);
      const rm = ico(IC.trash, 'remove this land', edit(() => { st.lands.splice(i, 1); }), st.lands.length <= 1, lk + 'rm'); rm.classList.add('rmland');
      sub.append(h, rm, ...landEditor(land, 0, lk + '.'));
      bod.append(sub);
    });
    const addL = el('button', 'btn add'); addL.type = 'button'; addL.innerHTML = IC.plus + '<span>Add land</span>'; addL.dataset.f = `${path}${k + 1}.addland`;
    addL.onclick = edit(() => { st.lands.push(validLand([{ op: 'cone' }], 'land', [], [])); });
    bod.append(addL);
  }
  if (st.with) {
    const sub = el('div', 'sub');
    sub.append(el('h3', 'subh', 'With'), ...landEditor(st.with, 0, `${path}${k + 1}.`));
    bod.append(sub);
  }
  box.append(bod);
  return box;
}
function selectRow(q, get, set) {
  const row = el('div', 'row'), s = el('select', 'sel');
  for (const o of q.options) s.append(Object.assign(el('option', '', o), { value: o }));
  s.value = get(); s.onchange = () => set(s.value);
  row.style.gridTemplateColumns = '96px 1fr';
  row.append(el('label', '', q.label), s);
  return row;
}

// ---- debug / copy ----
async function debugText() {
  const d = await debug('text'), f = (x) => (+x).toFixed(4), v3 = (a) => '[' + a.map(f).join(', ') + ']';
  const lines = ['// mountain-shaders: config (paste the JSON below into templates.js as { name, config })'];
  if (window.BUILT) lines.push('// built: ' + new Date(window.BUILT.at).toLocaleString());
  for (const e of problems.errors) lines.push('// ERROR: ' + e);
  for (const n of [...problems.notes, ...d.built]) lines.push('// note: ' + n);
  lines.push(`// land height range (m): ${f(d.lo)} .. ${f(d.hi)}`);
  lines.push(`// sea level (m): ${f(d.water)}`);
  lines.push(`// eye (first person): ${v3(d.eye)}`);
  lines.push('// places:');
  d.spots.forEach((p, k) => lines.push(`//   ${k}${k === spot ? '*' : ' '} ${p.label} ${v3(p.eye)}`));
  lines.push(`// frame ms: ${d.frameMs}`);
  lines.push(`// edit sheet open: ${document.body.classList.contains('edit')}, inset ${insetNow}px, innerHeight ${innerHeight}, sky canvas ${d.sky[0]}x${d.sky[1]}, renderer in the ${R?.where}`);
  lines.push(`// gpu memory (est. MB): ${d.mem.total} (${Object.entries(d.mem).filter(([k]) => k !== 'total').map(([k, v]) => k + ' ' + v).join(', ')})`);
  lines.push(`// graphics context: ${d.ctx.lost ? 'LOST' : 'ok'}, losses ${d.ctx.losses}, restored ${d.ctx.restored ? 'yes' : 'no'}`);
  lines.push(`// tier changes: ${d.tiers.join('; ') || 'none'}`);
  for (const [title, list] of [['messages (this session)', msgLog], ['messages (previous session)', prevLog]]) { lines.push(`// ${title}:`); for (const e of list.slice().reverse()) lines.push(`//   ${e.t}s${e.n > 1 ? '-' + e.last + 's ×' + e.n : ''} ${e.kind}: ${e.msg}${e.stack ? ' | ' + e.stack : ''}`.replace(/\n/g, ' ')); }
  lines.push(`// canvas: ${d.canvas[0]}x${d.canvas[1]} (css ${canvas.clientWidth}x${canvas.clientHeight}, dpr ${devicePixelRatio})`);
  return lines.join('\n') + '\n' + JSON.stringify(snapshot(), null, 2);
}
const parseDebug = (t) => JSON.parse(t.split('\n').filter((l) => !l.startsWith('//')).join('\n'));
async function openDebug() {
  if (!cur) return;
  const ov = mk('div'); ov.id = 'dbg';
  const box = mk('div');
  const ta = mk('textarea'); ta.readOnly = true; ta.value = await debugText(); ta.spellcheck = false;
  const bar = mk('div', 'display:flex;gap:8px;margin-top:6px');
  const cp = mk('button', '', 'copy'), cl = mk('button', '', 'close'), msg = mk('span', 'align-self:center');
  cp.onclick = () => {
    const fallback = () => { ta.select(); try { document.execCommand('copy'); msg.textContent = 'copied'; } catch (e) { logMsg('warn', `copy command failed (${e}); asked the user to copy by hand`); msg.textContent = 'select and copy by hand'; } };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(ta.value).then(() => { msg.textContent = 'copied'; }, fallback); else fallback();
  };
  cl.onclick = () => ov.remove();
  bar.append(cp, cl, msg);
  box.append(ta, bar);
  ov.append(box);
  document.body.append(ov);
}

// ---- looking round: drag looks (first person) or turns the land (from above); a pinch or the wheel zooms; a double tap faces the sun (or fits the land) ----
// dragging has inertia: on release the view keeps turning with the release velocity and decays (about 0.6 s); a new press stops it
let drag = null, spin = null, lastT = 0, vel = [0, 0];
const rig = () => (pov === 'orbit' ? orbit : view);
function stopSpin() { if (spin) { cancelAnimationFrame(spin); spin = null; scheduleHash(); } }
function turn(c, dyaw, dpitch) {
  c.yaw = Math.atan2(Math.sin(c.yaw + dyaw), Math.cos(c.yaw + dyaw)); // keep the turn within one revolution
  c.pitch = pov === 'orbit' ? Math.max(0, Math.min(1.4, c.pitch + dpitch)) : Math.atan(Math.max(-3, Math.min(3, Math.tan(c.pitch + dpitch))));
}
// an animated move of the view toward a goal { yaw, pitch, fov, dist, ty } (the shortest way round for yaw); any press stops it
let animId = 0;
function animateTo(goal, ms = 450) {
  cancelAnimationFrame(animId);
  const r = rig(), from = { yaw: r.yaw, pitch: r.pitch, fov: FOV, dist: orbit.dist, ty: orbit.ty }, t0 = performance.now();
  const dyaw = goal.yaw === undefined ? 0 : Math.atan2(Math.sin(goal.yaw - r.yaw), Math.cos(goal.yaw - r.yaw));
  const to = (k, key) => (goal[key] === undefined ? undefined : from[key] + (goal[key] - from[key]) * k);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms), k = 1 - (1 - t) ** 3;
    if (goal.yaw !== undefined) r.yaw = Math.atan2(Math.sin(from.yaw + dyaw * k), Math.cos(from.yaw + dyaw * k));
    if (goal.pitch !== undefined) r.pitch = to(k, 'pitch');
    if (goal.fov !== undefined) FOV = to(k, 'fov');
    if (goal.dist !== undefined) orbit.dist = to(k, 'dist');
    if (goal.ty !== undefined) orbit.ty = to(k, 'ty');
    drawNow();
    if (t < 1) animId = requestAnimationFrame(step); else scheduleHash();
  };
  animId = requestAnimationFrame(step);
}
const bearingOf = (p) => Math.atan2(p[0], -p[2]); // a direction in the lab's axes (+x east, -z north) as a compass bearing, clockwise from north
const elevOf = (p) => Math.asin(clamp(p[1] / (Math.hypot(...p) || 1), -1, 1)) / DEG;
// the way to face: the sun while it is up, else the moon while it is up, else the brightest part of the sky (the glow at the sun's bearing)
function faceBearing() {
  if (elevOf(LIGHT.sunPos) > 0) return bearingOf(LIGHT.sunPos);
  if (LIGHT.moonPos && elevOf(LIGHT.moonPos) > 0) return bearingOf(LIGHT.moonPos);
  return bearingOf(LIGHT.sunPos);
}
function resetView() {
  if (!cur) return;
  if (pov === 'orbit') { const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }); return; }
  animateTo({ yaw: faceBearing(), pitch: 0, fov: FOV0 });
}
const ptrs = new Map(); // the pointers down on the view (two make a pinch)
let pinch = null, down = null, tapAt = 0, tapXY = null, tapTimer = 0;
function onTap(x, y) { // two taps close together reset the view; one tap, with the panel hidden, only brings the compass up
  const now = performance.now();
  if (tapXY && now - tapAt < 320 && Math.hypot(x - tapXY[0], y - tapXY[1]) < 32) { clearTimeout(tapTimer); tapXY = null; markGesture(); resetView(); return; }
  tapAt = now; tapXY = [x, y];
  tapTimer = setTimeout(() => { tapXY = null; if (collapsed) { compass.classList.toggle('prom'); wake(); } }, 330);
}
function bindCanvas(canvas) {
canvas.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(animId); stopSpin(); wake();
  ptrs.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = null; down = null; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, fov: FOV, dist: orbit.dist }; return; }
  vel = [0, 0]; lastT = performance.now(); drag = [e.clientX, e.clientY]; down = { x: e.clientX, y: e.clientY, t: lastT, moved: false }; canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointerup', (e) => {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) { pinch = null; drag = ptrs.size ? [...[...ptrs.values()][0]] : null; vel = [0, 0]; down = null; scheduleHash(); frame(); } return; }
  const was = down; drag = null; down = null; canvas.style.cursor = 'grab';
  if (was && !was.moved && performance.now() - was.t < 350) { onTap(was.x, was.y); return; }
  if (performance.now() - lastT > 80 || Math.hypot(...vel) < 2e-5) { scheduleHash(); frame(); return; }
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(50, now - last); last = now;
    turn(rig(), vel[0] * dt, vel[1] * dt);
    const k = Math.exp(-dt / 220); vel = [vel[0] * k, vel[1] * k];
    drawNow();
    if (Math.hypot(...vel) > 1e-6) spin = requestAnimationFrame(step); else { spin = null; scheduleHash(); frame(); }
  };
  spin = requestAnimationFrame(step);
});
canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; drag = null; down = null; canvas.style.cursor = 'grab'; });
canvas.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && ptrs.size === 2) { // from above a pinch sets the distance; in first person the field of view (within limits)
    const [a, b] = [...ptrs.values()], s = (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pinch.d;
    if (pov === 'orbit') orbit.dist = clamp(pinch.dist / s, 300, fitTarget().dist * 1.3); else FOV = clamp(pinch.fov / s, FOV_MIN, FOV_MAX);
    markGesture(); frame(); return;
  }
  if (!drag) return;
  if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
  if (down && !down.moved) return; // a tap is not yet a drag
  markGesture();
  const c = rig(), y0 = c.yaw, p0 = c.pitch;
  // from above the land turns with the drag (grab and spin it); in first person the view turns
  if (pov === 'orbit') {
    c.yaw += (e.clientX - drag[0]) * 0.005;
    c.pitch = Math.max(0, Math.min(1.4, c.pitch + (e.clientY - drag[1]) * 0.005));
  } else {
    // first person: the point under the pointer stays under it (grab the view and drag it): the angle each pointer
    // position subtends from the screen's centre, through the lens's focal length in pixels
    const r = canvas.getBoundingClientRect(), f = r.height / 2 / Math.tan(FOV / 2);
    const ang = (p, c0) => Math.atan((p - c0) / f);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    c.yaw -= 2.5 * (ang(e.clientX, cx) - ang(drag[0], cx)); // turning runs 2.5x the pointer, for more turn per drag
    // tilt is a shift lens: the camera stays level and the picture slides, so slopes never lean; the slide follows
    // the pointer exactly (tan of the pitch is the picture's offset in focal lengths)
    const t = Math.tan(c.pitch) + (e.clientY - drag[1]) / f;
    c.pitch = Math.atan(Math.max(-3, Math.min(3, t)));
  }
  const now = performance.now(), dt = Math.max(1, now - lastT);
  // the release speed, capped so a fast flick coasts at most about a quarter turn instead of spinning away
  const cap = (v) => Math.max(-0.006, Math.min(0.006, v));
  vel = [cap(0.6 * ((c.yaw - y0) / dt) + 0.4 * vel[0]), cap(0.6 * ((c.pitch - p0) / dt) + 0.4 * vel[1])];
  lastT = now;
  drag = [e.clientX, e.clientY];
  frame();
});
canvas.addEventListener('wheel', (e) => { // zoom: from above the distance (a few hundred metres to the whole cap), in first person the field of view
  e.preventDefault(); markGesture(); wake();
  const k = e.deltaY * (e.ctrlKey ? 0.01 : 0.0012); // a trackpad pinch arrives as a wheel with ctrl held
  if (pov === 'orbit') orbit.dist = Math.min(fitTarget().dist * 1.3, Math.max(300, orbit.dist * Math.exp(k)));
  else FOV = clamp(FOV * Math.exp(k), FOV_MIN, FOV_MAX);
  frame(); scheduleHash();
}, { passive: false });
new ResizeObserver(() => { sendViewport(); frame(); }).observe(canvas);
}
bindCanvas(canvas);
addEventListener('resize', () => { sendViewport(); frame(); });

// ---- the compass: a thin strip along the top of the view; the heading in the middle, ticks and N E S W either side, the sun and the moon at their bearings ----
const compass = el('canvas'); compass.id = 'compass'; compass.setAttribute('aria-label', 'compass: drag to turn, tap the sun or the moon to face it');
document.body.append(compass);
let cMarks = [], cQueued = false, cIdle = 0;
const compassFrame = () => { if (cQueued) return; cQueued = true; requestAnimationFrame(() => { cQueued = false; drawCompass(); }); };
const showCompass = compassFrame;
function wake(ms = 2800) { compass.classList.add('awake'); clearTimeout(cIdle); cIdle = setTimeout(() => compass.classList.remove('awake'), ms); }
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180; // -180 to 180
function drawCompass() {
  const dpr = devicePixelRatio || 1, w = compass.clientWidth, h = compass.clientHeight; if (!w) return;
  if (compass.width !== Math.round(w * dpr) || compass.height !== Math.round(h * dpr)) { compass.width = Math.round(w * dpr); compass.height = Math.round(h * dpr); }
  const c = compass.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const hd = rig().yaw / DEG, ppd = w / 180, fade = (x) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 3; c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 1.4;
  for (let d = Math.floor((hd - 92) / 5) * 5; d <= hd + 92; d += 5) {
    const x = w / 2 + (d - hd) * ppd, e = fade(x); if (e <= 0) continue;
    const n = ((d % 360) + 360) % 360, card = n % 90 === 0, inter = n % 45 === 0, ten = n % 15 === 0;
    c.globalAlpha = e * (card ? 0.95 : ten ? 0.8 : 0.45);
    c.beginPath(); c.moveTo(x, 1); c.lineTo(x, card ? 11 : inter ? 9 : ten ? 7 : 4); c.stroke();
    if (inter) { c.font = card ? '600 14px system-ui, sans-serif' : '12px system-ui, sans-serif'; c.globalAlpha = e * (card ? 1 : 0.75); c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][n / 45], x, 26); }
  }
  c.globalAlpha = 1; c.fillStyle = '#f2c46d'; c.beginPath(); c.moveTo(w / 2 - 4, 0); c.lineTo(w / 2 + 4, 0); c.lineTo(w / 2, 6); c.fill(); // the heading
  cMarks = [];
  for (const [kind, p] of [['sun', LIGHT.sunPos], ['moon', LIGHT.moonPos]]) {
    if (!p) continue;
    const elev = elevOf(p), a = elev >= 0 ? 1 : elev > -18 ? 0.35 : 0; // up: full; just below the horizon: dim (it is about to rise or has just set); deep below: not shown
    if (!a) continue;
    const b = bearingOf(p) / DEG, dx = wrapDeg(b - hd), x = clamp(w / 2 + dx * ppd, 18, w - 18), y = 35, edge = Math.abs(dx * ppd) > w / 2 - 18;
    cMarks.push({ x, y, b });
    c.globalAlpha = a; c.shadowBlur = kind === 'sun' ? 8 : 4; c.shadowColor = kind === 'sun' ? 'rgba(242,196,109,.9)' : 'rgba(180,200,230,.7)';
    if (kind === 'sun') { c.fillStyle = '#f2c46d'; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
    else { c.fillStyle = '#e4ebf5'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.arc(x + 3, y - 1.6, 5, 0, 7, true); c.fill('evenodd'); }
    if (edge) { c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); const s = dx > 0 ? 1 : -1; c.moveTo(x + s * 11, y - 4); c.lineTo(x + s * 15, y); c.lineTo(x + s * 11, y + 4); c.stroke(); }
  }
  c.globalAlpha = 1; c.shadowBlur = 0;
}
{
  let cd = null;
  compass.addEventListener('pointerdown', (e) => { cancelAnimationFrame(animId); stopSpin(); compass.setPointerCapture(e.pointerId); wake(6000); cd = { x: e.clientX, t: performance.now(), moved: false, yaw: rig().yaw, px: e.clientX, py: e.clientY }; });
  compass.addEventListener('pointermove', (e) => {
    if (!cd) return;
    const dx = e.clientX - cd.x; if (Math.abs(dx) > 5) cd.moved = true;
    if (!cd.moved) return;
    markGesture(); rig().yaw = Math.atan2(Math.sin(cd.yaw - (dx / (compass.clientWidth / 180)) * DEG), Math.cos(cd.yaw - (dx / (compass.clientWidth / 180)) * DEG)); // grab the strip: it follows the pointer
    frame(); compassFrame();
  });
  const up = (e) => {
    const d = cd; cd = null; if (!d) return;
    scheduleHash();
    if (d.moved || performance.now() - d.t > 400) return;
    const r = compass.getBoundingClientRect(), px = e.clientX - r.left;
    let best = null; for (const m of cMarks) if (Math.abs(m.x - px) < 24 && (!best || Math.abs(m.x - px) < Math.abs(best.x - px))) best = m;
    if (best) { markGesture(); animateTo({ yaw: best.b * DEG }); }
  };
  compass.addEventListener('pointerup', up);
  compass.addEventListener('pointercancel', () => { cd = null; });
  compass.addEventListener('wheel', (e) => { e.preventDefault(); wake(); const r = rig(); r.yaw += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.1 * DEG; frame(); compassFrame(); scheduleHash(); }, { passive: false });
  compass.addEventListener('pointerenter', () => wake(4000));
  addEventListener('resize', compassFrame);
  wake(5000);
}

const NS = 'http://www.w3.org/2000/svg';
const dimSvg = document.createElementNS(NS, 'svg');
dimSvg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
const dimPath = document.createElementNS(NS, 'path'), dimArrows = document.createElementNS(NS, 'path');
dimPath.setAttribute('stroke', 'rgba(225,230,240,.75)'); dimPath.setAttribute('stroke-width', '1'); dimPath.setAttribute('fill', 'none');
dimArrows.setAttribute('fill', 'rgba(225,230,240,.85)');
const dimLabels = [0, 1].map(() => { const t = document.createElementNS(NS, 'text'); t.setAttribute('fill', 'rgba(235,238,245,.9)'); t.setAttribute('font-size', '12'); t.setAttribute('font-family', 'system-ui, sans-serif'); t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke', '#000'); t.setAttribute('stroke-width', '3'); return t; });
dimSvg.append(dimPath, dimArrows, ...dimLabels);
document.body.appendChild(dimSvg);
const dimHide = () => { dimSvg.style.display = 'none'; };
function drawDims() { // the cap's dimensions, from the orbit camera and how far the renderer draws
  if (pov !== 'orbit' || !cur || !canvas.clientHeight) { dimHide(); return; }
  const { V, P } = orbitView(orbit, canvas.clientWidth / canvas.clientHeight, R_VIS);
  dimensions(V, P, 0, 0, dc0([orbit.tx, orbit.tz]));
}
const fmtLen = (m) => (m < 1000 ? Math.round(m) + ' m' : +(m / 1000).toPrecision(3) + ' km');
function dimensions(V, P, w, h, c) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  const proj = (p) => { // world -> CSS pixels, or null behind the camera
    const x = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], z = V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14];
    const cx = P[0] * x, cy = P[5] * y + P[9] * z, cwv = P[11] * z; // P[9] is the lens shift (0 in orbit)
    if (cwv <= 0) return null;
    return [(cx / cwv * 0.5 + 0.5) * cw, (0.5 - cy / cwv * 0.5) * ch];
  };
  const R = R_VIS, rt = [Math.cos(orbit.yaw), 0, Math.sin(orbit.yaw)];
  let fh = [Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw)];
  { const p1 = proj([c[0] + fh[0] * R, c[1], c[2] + fh[2] * R]), p2 = proj([c[0] - fh[0] * R, c[1], c[2] - fh[2] * R]); if (p1 && p2 && p1[1] > p2[1]) fh = [-fh[0], 0, -fh[2]]; } // so that -fh points at the camera: the near rim
  const at = (dx, dy, dz) => proj([c[0] + dx, c[1] + dy, c[2] + dz]);
  const off = 1.12 * R, v0 = 1.1 * R; // the diameter line runs in front of the near rim
  const pts = {
    A: at(-rt[0] * R, 0, -rt[2] * R), B: at(rt[0] * R, 0, rt[2] * R),
    A2: at(-rt[0] * R - fh[0] * off, 0, -rt[2] * R - fh[2] * off), B2: at(rt[0] * R - fh[0] * off, 0, rt[2] * R - fh[2] * off),
    V0: at(rt[0] * v0, 0, rt[2] * v0), V1: at(rt[0] * v0, R, rt[2] * v0), T: at(0, R, 0),
  };
  const inside = (p) => p && p[0] > 0 && p[0] < cw && p[1] > 0 && p[1] < ch;
  const showD = inside(pts.A) && inside(pts.B) && inside(pts.A2) && inside(pts.B2), showH = inside(pts.V0) && inside(pts.V1) && inside(pts.T) && inside(pts.A);
  if (!showD && !showH) { dimHide(); return; }
  dimSvg.style.display = '';
  let d = '', ar = '';
  const seg = (p, q) => { d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
  const arrow = (tip, from) => { // a small head at tip, pointing away from `from`
    const dx = tip[0] - from[0], dy = tip[1] - from[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, s = 8, wd = 2.6;
    ar += `M${tip[0].toFixed(1)} ${tip[1].toFixed(1)}L${(tip[0] - ux * s + uy * wd).toFixed(1)} ${(tip[1] - uy * s - ux * wd).toFixed(1)}L${(tip[0] - ux * s - uy * wd).toFixed(1)} ${(tip[1] - uy * s + ux * wd).toFixed(1)}Z`;
  };
  const label = (t, text, x, y, anchor) => { t.textContent = text; t.setAttribute('x', x.toFixed(1)); t.setAttribute('y', y.toFixed(1)); t.setAttribute('text-anchor', anchor); t.style.display = ''; };
  dimLabels.forEach((t) => (t.style.display = 'none'));
  if (showD) {
    seg(pts.A, pts.A2); seg(pts.B, pts.B2); seg(pts.A2, pts.B2); arrow(pts.A2, pts.B2); arrow(pts.B2, pts.A2);
    label(dimLabels[0], fmtLen(2 * R), (pts.A2[0] + pts.B2[0]) / 2, (pts.A2[1] + pts.B2[1]) / 2 + 15, 'middle');
  }
  if (showH) {
    seg(pts.B, pts.V0); seg(pts.T, pts.V1); seg(pts.V0, pts.V1); arrow(pts.V0, pts.V1); arrow(pts.V1, pts.V0);
    label(dimLabels[1], fmtLen(R), pts.V0[0] + 8, (pts.V0[1] + pts.V1[1]) / 2 + 4, 'start');
  }
  dimPath.setAttribute('d', d); dimArrows.setAttribute('d', ar);
}

// ---- the renderer: a worker, or this page when the browser cannot ----
const INPAGE = /[?&]inpage\b/.test(location.search);
const VER = new URL(import.meta.url).search; // a build's files carry its version: the worker's too
let R = null, outbox = [], debugId = 0, restarts = 0, firstCanvas = true, startAtPeak = false;
const pending = new Map();
const post = (m) => { if (R) R.post(m); else outbox.push(m); };
const debug = (what, ...args) => new Promise((res) => { const id = ++debugId; pending.set(id, res); post({ type: 'debug', id, what, args }); });
function canOffscreen(c) {
  if (INPAGE || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || !('transferControlToOffscreen' in c)) return false;
  try { const g = new OffscreenCanvas(1, 1).getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch (e) { logMsg('info', `offscreen WebGL2 probe failed (${e}); drawing in the page instead`); return false; }
}
function takeCanvas() { // a canvas given to a worker cannot be had back (nor can one whose context was lost): each start gets a new one
  if (firstCanvas) { firstCanvas = false; return canvas; }
  const c = document.createElement('canvas'); c.id = 'c'; canvas.replaceWith(c); canvas = c; bindCanvas(c);
  return c;
}
async function startRenderer(inpage = false) {
  R?.stop(); R = null; pending.clear();
  const c = takeCanvas();
  if (!inpage && canOffscreen(c)) {
    const off = c.transferControlToOffscreen(), w = new Worker('./worker.js' + VER, { type: 'module' });
    let alive = false;
    w.onmessage = (e) => { alive = true; onMsg(e.data); };
    w.onmessageerror = () => logMsg('worker messageerror', 'a message could not be read');
    w.onerror = (e) => { logMsg('worker error', `${e.message} (${e.filename}:${e.lineno})`); if (!alive) { w.terminate(); startRenderer(true); } else setStatus('the renderer stopped: ' + (e.message ?? 'error')); }; // a worker that never started: draw in the page
    R = { post: (m) => w.postMessage(m), stop: () => w.terminate(), where: 'worker' };
    w.postMessage({ type: 'init', canvas: off, phone: PHONE }, [off]);
  } else {
    const { start } = await import('./render.js' + VER), ch = new MessageChannel();
    ch.port1.onmessage = (e) => onMsg(e.data);
    start(c, ch.port2);
    R = { post: (m) => ch.port1.postMessage(m), stop: () => { ch.port1.close(); }, where: 'page' };
    R.post({ type: 'init', phone: PHONE });
  }
  sendViewport();
  for (const m of outbox.splice(0)) R.post(m);
}
const setStatus = (t) => { const s = $('status'); if (s) s.textContent = t; };
// one status affordance under the compass: a spinner and the word for what the renderer is at (after a short wait; centred while nothing has been drawn yet); else a warning
// with a count when messages arrived since the log was last opened; else nothing. Tapping it opens the log.
const busyWords = new Set();
let busyTimer = 0, everReady = false, busyShown = false;
const WARN_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';
renderStat = () => {
  const b = $('stat');
  if (busyWords.size && busyShown) { b.hidden = false; b.className = 'glass' + (everReady ? '' : ' mid'); b.innerHTML = `<span class="spin"></span><span>${[...busyWords].join(', ')}</span>`; return; }
  if (unseen > 0) { b.hidden = false; b.className = 'glass err'; b.innerHTML = `${WARN_ICON}<span>${unseen}</span>`; b.title = unseen + ' new messages'; return; }
  b.hidden = true;
};
function setBusy(word, on) {
  if (on) busyWords.add(word); else busyWords.delete(word);
  if (!busyWords.size) { clearTimeout(busyTimer); busyTimer = 0; busyShown = false; renderStat(); return; }
  if (busyShown) { renderStat(); return; }
  if (!busyTimer) busyTimer = setTimeout(() => { busyTimer = 0; busyShown = busyWords.size > 0; renderStat(); }, everReady ? 300 : 0);
}
function openLog() {
  document.getElementById('log')?.remove();
  unseen = 0; renderStat();
  const box = el('div', 'glass'); box.id = 'log';
  const hd = el('div', 'lhead'), copy = iconBtn(IC.copy, 'copy the messages, the config and the debug text'), clr = iconBtn(IC.trash, 'clear the messages'), x = iconBtn(IC.close, 'close');
  hd.append(el('h2', '', 'Messages'), copy, clr, x);
  const body = el('div', 'lbody');
  const section = (title, list) => {
    body.append(el('h3', '', `${title} (${list.length})`));
    if (!list.length) body.append(el('div', 'ln k-info', 'none'));
    for (const e of list.slice().reverse()) { const d = el('div', 'ln k-' + e.lv); d.append(el('b', '', `${e.t}${e.n > 1 ? '–' + e.last : ''}s ${e.kind}${e.n > 1 ? ' ×' + e.n : ''}`), document.createTextNode(e.msg + (e.stack ? '  ' + e.stack : ''))); body.append(d); }
  };
  const paint = () => { body.replaceChildren(); section('This session', msgLog); section('Previous session', prevLog); };
  paint();
  x.onclick = () => box.remove();
  clr.onclick = () => { msgLog.length = 0; prevLog = []; try { localStorage.setItem(LOGKEY, '[]'); } catch (e) { storeRefused('clear the saved log', e); } paint(); };
  copy.onclick = () => copyConfig(copy);
  box.append(hd, body); document.body.append(box);
}
$('stat').onclick = openLog;
const waiters = [];
function onMsg(m) {
  switch (m.type) {
    case 'status': return onStatus(m);
    case 'spots': return onSpots(m);
    case 'stats': {
      if (m.t1 != null) window.__t1 ??= Math.round(m.t1 - performance.timeOrigin);
      if (m.tier != null) { const t = m.fps ? m.fps + ' fps' : 'still', txt = `${t} · tier ${m.tier}${m.pinned ? ' (held)' : ''}`; if (txt !== perfEl.textContent) perfEl.textContent = txt; }
      return;
    }
    case 'lost': logMsg('context', 'graphics context lost; restarting the renderer'); setStatus('graphics context lost, restarting...'); R?.stop(); R = null; restarts++; setTimeout(() => { config = complete(snapshot()); startRenderer().then(() => { sendConfig('new'); }); }, 600); return;
    case 'error':
      logMsg(m.kind ?? 'render', m.text);
      if (!m.kind) { setStatus(m.text); window.__ready = 'error: ' + m.text; setBusy('starting', false); }
      return;
    case 'debug': pending.get(m.id)?.(m.result); pending.delete(m.id);
  }
}
function onStatus(m) {
  if (m.phase === 'busy' || m.phase === 'idle') { setBusy(m.text, m.phase === 'busy'); return; }
  if (m.phase === 'baking') { setStatus(m.text); logMsg('info', m.text); return; }
  if (m.phase === 'view') { R_VIS = m.rVis; if (cur) cur.rVis = m.rVis; drawDims(); return; }
  if (m.phase === 'built') { onBuilt(m); return; }
  if (m.phase === 'ready' || m.phase === 'error') {
    everReady = true; setBusy('starting', false);
    if (m.phase === 'error') { setStatus(m.text); window.__ready = 'error: ' + m.text; logMsg('build error', m.text); } else window.__ready = m.ready;
    if (m.phase === 'ready') logMsg('info', 'ready: ' + m.ready);
    if (m.notes) { problems.built = new Set(m.notes); showNotes(); }
    for (const w of waiters.splice(0)) if (m.seq >= w.seq) w.res(m); else waiters.push(w);
  }
}
function onBuilt(m) {
  cur = { ...(cur ?? {}), ...m.world }; R_VIS = m.world.rVis; REV = m.rev;
  setStatus(''); problems.built = new Set(m.notes); showNotes();
  if (m.fresh) { // a new world: the camera stands where the config says
    const cm = config.camera, w = cm.mode === 'walk', rad = (x) => (x * Math.PI) / 180;
    pov = cm.mode; view.yaw = w ? rad(cm.yaw) : 0; view.pitch = w ? rad(cm.pitch) : 0.05;
    fit();
    orbit.yaw = w ? 0.6 : rad(cm.yaw); orbit.pitch = w ? 0.55 : rad(cm.pitch);
    if (cm.range != null) { orbit.dist = cm.range; orbit.ty = (cur.lo + cur.hi) / 2; } // a saved range frames the land itself (fit's target is the dome's middle, far above it)
    placeTo = null; place = w ? [cm.distance * Math.cos(rad(cm.angle)), cm.distance * Math.sin(rad(cm.angle))] : [0, 0];
    povLabel(); updateBar();
  } else if (needFit) {
    const full = needFit === 'full'; needFit = false;
    if (full) fit(); else glideOrbit();
  }
  sendCamera(false);
}
function onSpots(m) {
  REV = m.rev; places = m.list; spot = m.index;
  if (startAtPeak) { // the first page with no config in the address: walk at the nearest peak
    startAtPeak = false;
    const k = places.findIndex((p) => p.label.startsWith('peak'));
    if (k >= 0) { spot = k; moveEye([places[k].x, places[k].z], false); showSpots(); return; }
  }
  showSpots();
  if (m.to) moveEye(m.to, m.animate); else sendCamera(false);
}
// the eye glides to a new place (about half a second, easing out) instead of jumping; a new target mid-glide takes over
let gliding = false;
function moveEye(to, animate) {
  placeTo = to.slice();
  if (!animate) { place = placeTo.slice(); sendCamera(true); return; }
  if (gliding) return;
  gliding = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-(now - last) / 120);
    last = now;
    place = place.map((x, j) => x + (placeTo[j] - x) * k);
    drawNow();
    if (Math.hypot(...place.map((x, j) => x - placeTo[j])) > 1e-4) requestAnimationFrame(step);
    else { place = placeTo.slice(); gliding = false; sendCamera(true); }
  };
  requestAnimationFrame(step);
}
function showSpots() {
  placeSel.innerHTML = '';
  placeSel.hidden = pov !== 'walk';
  if (spot < 0) placeSel.append(Object.assign(el('option', '', 'here'), { value: -1 }));
  places.forEach((p, k) => placeSel.append(Object.assign(el('option', '', p.label), { value: k })));
  placeSel.value = spot;
  placeSel.disabled = places.length < 2;
}
// the camera: sent at most once an animation frame, the latest state winning
let REV = 0, camDirty = false, camQueued = false, settleNext = false, lastCam = 0;
function sendCamera(settle) {
  if (settle) settleNext = true;
  camDirty = false; lastCam = performance.now();
  const g = placeTo ?? place;
  post({ type: 'camera', mode: pov, x: place[0], z: place[1], gx: g[0], gz: g[1], yaw: view.yaw, pitch: view.pitch, fov: FOV, orbit: { ...orbit }, spot, rev: REV, settle: settleNext });
  settleNext = false;
  compassFrame(); drawDims();
}
function frame() {
  camDirty = true;
  if (camQueued) return;
  camQueued = true;
  requestAnimationFrame(() => { camQueued = false; if (camDirty) sendCamera(false); });
}
const draw = frame;
function drawNow() { camDirty = true; if (performance.now() - lastCam > 4) sendCamera(false); else frame(); }
function sendViewport() { post({ type: 'viewport', w: canvas.clientWidth, h: canvas.clientHeight, dpr: devicePixelRatio || 1, inset: insetNow, hidden: document.hidden }); }
document.addEventListener('visibilitychange', sendViewport);
// the config, to the renderer: `build` says what changed: 'new' (a new world: it builds and the camera stands where the config says), 'live' (an edit: it rebuilds, coarse while it is moving), 'sea', 'sky'
let seqN = 0;
function sendConfig(build, extra = {}) { const seq = ++seqN; post({ type: 'config', config: structuredClone(config), build, seq, ...extra }); return seq; }
const rebuild = (fresh = false) => sendConfig(fresh ? 'new' : 'live');
const rebuildAt = (cap) => sendConfig('live', { cap: cap === Infinity ? Infinity : 'coarse' });
function changed() { scheduleHash(); sendConfig('live'); }
function skyChanged(scrub = false) { window.__syncSky?.(); smKey = null; sendConfig('sky', { scrub }); compassFrame(); }
const whenReady = (seq) => new Promise((res) => waiters.push({ seq, res }));
function showNotes() { const bn = document.getElementById('bnotes'); if (bn) bn.replaceChildren(...[...problems.notes, ...problems.built].map((n) => el('div', 'help warn', 'note: ' + n))); }

// ---- hooks for checks and scripts: the renderer's own are asked over `debug` (so they answer later: await them) ----
for (const [n, k] of Object.entries({ __tris: 'tris', __gov: 'gov', __mem: 'mem', __radius: 'radius', __skyState: 'skyState', __perf: 'perf', __ms: 'ms', __cur: 'cur', __phases: 'ph', __marks: 'marks', __levelHash: 'levelHash', __under: 'under', __skyHold: 'skyHold', __light: 'light' })) window[n] = (...a) => debug(k, ...a);
window.__sample = (points) => debug('sample', points);
window.__state = async () => { const c = await debug('cur'); return { phase: window.__ready, eye: c?.eye ?? null, places: (c?.spots ?? []).map((p) => ({ label: p.label, x: p.eye[0], y: p.eye[1], z: p.eye[2] })), notes: [...problems.notes, ...problems.built] }; };
window.__tier = (i) => debug('tier', i);
window.__partMax = (a, b) => debug('partMax', a, b);
window.__debug = debug;
// a test stand: walk at place k looking yaw/pitch (radians), or orbit
window.__stand = (k = 0, yaw = 0, pitch = 0.05, mode = 'walk') => {
  if (mode !== pov) setPov(mode);
  if (mode === 'walk') { spot = k; placeTo = null; place = [places[k].x, places[k].z]; view.yaw = yaw; view.pitch = pitch; showSpots(); }
  sendCamera(true); return places.map((p) => p.label);
};
// headless check: builds each config, reads the debug text back as JSON
window.__test = async (cases) => {
  const out = [];
  for (const [name, cfg] of cases ?? TEMPLATES.map((t) => [t.name, t.config])) {
    const v = setConfig(cfg);
    renderPanel(); syncWater();
    const st = await whenReady(sendConfig('new', { free: true })), lastError = st.phase === 'error' ? st.text : null;
    const r = { name, error: lastError, errors: v.errors, notes: [...v.notes, ...problems.built] };
    if (!lastError) {
      let parsed = null;
      try { parsed = parseDebug(await debugText()); } catch (e) { r.parseError = String(e); }
      r.roundtrip = parsed != null && JSON.stringify(parsed) === JSON.stringify(snapshot());
      Object.assign(r, await debug('probe'));
    }
    out.push(r);
  }
  return out;
};
window.__edit = (f) => { f(config); changed(); }; // (a test hook: change the config as a slider would)

(async () => {
  try {
    const m = /^#c=(.*)$/.exec(location.hash);
    let c = null;
    if (m) { try { c = JSON.parse(decodeURIComponent(m[1])); } catch (e) { logMsg('warn', `the address's #c= view is unreadable (${e}); starting from the default view`); } }
    if (c && (c.base || c.steps)) c = null; // an old hash (the earlier language) is ignored
    if (c) setConfig(c);
    else { setConfig({ ...TEMPLATES[0].config, camera: { mode: 'walk', yaw: 0, pitch: 3 } }); startAtPeak = true; } // no config in the address: walk at the nearest peak
    renderPanel(); syncWater(); povLabel();
    if (problems.errors.length) toggleDrawer(true);
    setBusy('starting', true);
    await startRenderer();
    sendConfig('new');
  } catch (e) { setStatus(String(e)); window.__ready = 'error: ' + e; }
})();
