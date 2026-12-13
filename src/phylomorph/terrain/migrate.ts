// migrate.ts: reads a config written in the earlier units and returns it in the current ones (version 6: the time in the camera; version 5: a fixed build radius, every height in metres). The earliest language measured lengths in land widths
// or in world units, angles in radians, placed cones by x and z, and limited a scatter by `area`; version 2 measured every length in L (the land's radius) and
// `size` and `height` in thousands of metres; now every length is in metres, every angle in degrees, and placing is by distance and angle. Each config is converted
// at its own size and height, with one note. Version 3 to 4 is one step (toV4): the land is no longer rescaled, so each height is multiplied by the relief the old land drew (0.18 x height). Pure: the page's config reader and the tool that re-saves the templates both use it.
// The old versions are only read, never written: they come in as unknown (Json) and go out as `Raw`, the config as the page reads it, each field checked. A note is made for everything dropped or changed,
// and every note goes in the list the caller gave, which the page puts in its messages.
import { opOf } from './language.ts';

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
type Notes = string[];

/** where the eye stands: a place by its label (centre, peak, lake, above) or a distance in metres and an angle in degrees from the middle */
export type Place = string | { distance: number; angle: number };
/** the config as the page reads it (version 8), each field checked; `land`, `sky`, `seed`, `journey` and the date and latitude are read where they are used */
export type Raw = {
  version?: number;
  land?: Json;
  sea?: number;
  flow?: number;
  surge?: number;
  visibility?: number;
  seed?: Json;
  sky?: Json;
  place?: Place;
  view?: { yaw?: number; pitch?: number; zoom?: number | 'life' };
  when?: { date?: Json; time?: number; lat?: Json };
  journey?: Json;
  /** the water lab's own words, passed through for it to read: what is added to the water, and the mirror */
  water?: Json;
  mirror?: Json;
  swell?: Json;
  inflow?: Json;
  outflow?: Json;
  orbit?: Json;
};

const isObj = (x: unknown): x is Obj => x !== null && typeof x === 'object' && !Array.isArray(x);
/** a value of a step or a camera, kept only if it is a number: another is not a unit the old versions had */
const numOf = (x: Json | undefined): number | undefined => (typeof x === 'number' ? x : undefined);
/** an object without its undefined fields */
const defined = (o: { [k: string]: Json | undefined }): Obj => {
  const out: Obj = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out;
};
/** the op word of an old step ('' if it has none) */
const opWord = (st: Obj): string => (typeof st['op'] === 'string' ? st['op'] : '');

/** the lengths of an op, by name: the params the language marks as lengths */
const lengthsOf = (op: string): string[] =>
  (opOf(op)?.params ?? []).flatMap((q) => (q.kind === 'num' && q.length ? [q.n] : []));

/** every step of a land and of the lands inside it (`with`, `lands`), each given to `f` with the step's `with` and `lands` already walked; `ctx` is what a step tells its inside */
type Inside<C> = { with: (st: Obj, ctx: C) => C; lands: (st: Obj, ctx: C, index: number) => C };
function walkLand<C>(
  list: Json | undefined,
  ctx: C,
  inside: Inside<C>,
  f: (st: Obj, o: Obj, ctx: C, index: number) => Json,
): Json | undefined {
  if (!Array.isArray(list)) return list;
  return list.map((st, i) => {
    if (!isObj(st)) return st;
    const o: Obj = { ...st };
    const w = st['with'];
    const ls = st['lands'];
    if (w !== undefined) o['with'] = walkLand(w, inside.with(st, ctx), inside, f) ?? null;
    if (ls !== undefined)
      o['lands'] = Array.isArray(ls) ? ls.map((l, j) => walkLand(l, inside.lands(st, ctx, j), inside, f) ?? null) : ls;
    return f(st, o, ctx, i);
  });
}
const same: Inside<undefined> = { with: () => undefined, lands: () => undefined };

const OLD: Record<string, Record<string, number>> = {
  // the earlier defaults of every value that changes unit, so an omitted value keeps its old meaning
  noise: { scale: 0.4 },
  cells: { scale: 0.3 },
  gullies: { scale: 0.15 },
  cone: { radius: 0.45 },
  blur: { radius: 0.03 },
  sharpen: { radius: 0.02 },
  round: { radius: 0.01 },
  detail: { cutoff: 0.05 },
  regions: { cell: 0.4 },
  warp: { strength: 1 },
  scatter: { spacing: 0.22 },
};

/** a number (or the numbers of a range) through `f` and `round`; anything else as it is */
const each = (v: Json | undefined, f: (x: number) => number, round: (x: number) => number): Json | undefined =>
  Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? round(f(x)) : x)) : typeof v === 'number' ? round(f(v)) : v;

function migrateUnits(cfg: Obj, N: Notes): Obj {
  const size = numOf(cfg['size']) ?? 3;
  const Lw = size / 2;
  const p5 = (x: number) => +x.toPrecision(5);
  const conv = (st: Obj, o: Obj, key: string, f: (x: number) => number) => {
    const v = st[key] ?? OLD[opWord(st)]?.[key];
    if (v !== undefined) o[key] = each(v, f, p5) ?? null;
  };
  const mid = (v: Json | undefined): number =>
    Array.isArray(v) ? (numOf(v[0]) ?? 0) / 2 + (numOf(v[1]) ?? 0) / 2 : (numOf(v) ?? 0);
  const step = (st: Obj, o: Obj): Json => {
    switch (opWord(st)) {
      case 'noise':
      case 'cells':
        conv(st, o, 'scale', (v) => v / Lw);
        break;
      case 'gullies':
        conv(st, o, 'scale', (v) => v * 2);
        if ('angle' in st) {
          o['slope'] = st['angle'] ?? null;
          delete o['angle'];
        }
        break;
      case 'thermal':
        if ('angle' in st) {
          o['slope'] = st['angle'] ?? null;
          delete o['angle'];
        }
        break;
      case 'cone': {
        const x = mid(st['x']) * 2;
        const z = mid(st['z']) * 2;
        delete o['x'];
        delete o['z'];
        o['distance'] = p5(Math.hypot(x, z));
        o['angle'] = p5(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360);
        conv(st, o, 'radius', (v) => v * 2);
        break;
      }
      case 'blur':
      case 'sharpen':
        conv(st, o, 'radius', (v) => v / Lw);
        break;
      case 'round':
        conv(st, o, 'radius', (v) => v * 2);
        break;
      case 'detail':
        conv(st, o, 'cutoff', (v) => v / Lw);
        break;
      case 'regions':
        conv(st, o, 'cell', (v) => v * size * 2);
        break;
      case 'warp':
        conv(st, o, 'strength', (v) => v * 0.08);
        break;
      case 'island-mask':
        return {
          op: 'multiply',
          strength: 1,
          with: [{ op: 'island', radius: st['radius'] ?? 0.9, falloff: st['falloff'] ?? 0.5 }],
          ...(st['off'] ? { off: true } : {}),
        };
      case 'scatter': {
        conv(st, o, 'spacing', (v) => v / Lw);
        const area = numOf(st['area']) ?? 0.8;
        const kids = Array.isArray(o['with']) ? o['with'] : [];
        const first = kids[0];
        const kid = isObj(first) ? { ...first } : null;
        delete o['area'];
        if (kid && (kid['op'] === 'cone' || kid['op'] === 'island')) {
          kid['distance'] = [0, area];
          kid['angle'] = [0, 360];
          o['with'] = [kid, ...kids.slice(1)];
        } else if (area < 1) N.push('scatter: its area has no place on this land, so it is dropped');
        break;
      }
    }
    return o;
  };
  const out: Obj = { ...cfg, version: 2 };
  const land = walkLand(cfg['land'], undefined, same, step);
  if (land !== undefined) out['land'] = land;
  const cam = cfg['camera'];
  if (isObj(cam)) {
    const c: Obj = { ...cam };
    const deg = (v: number) => p5((v * 180) / Math.PI);
    const yaw = numOf(c['yaw']);
    const pitch = numOf(c['pitch']);
    const distance = numOf(c['distance']);
    if (yaw !== undefined) c['yaw'] = deg(yaw);
    if (pitch !== undefined) c['pitch'] = deg(pitch);
    if (distance !== undefined) c['distance'] = p5(distance / Lw);
    out['camera'] = c;
  }
  return out;
}

const V2: Record<string, Record<string, number>> = {
  // the version 2 defaults of every length (in L) and depth (0..1 of the relief), so an omitted value keeps its meaning
  noise: { scale: 0.27 },
  cells: { scale: 0.2 },
  gullies: { scale: 0.3, depth: 0.05 },
  cone: { distance: 0, radius: 0.9 },
  island: { distance: 0, radius: 0.8 },
  blur: { radius: 0.02 },
  sharpen: { radius: 0.013 },
  round: { radius: 0.02 },
  detail: { cutoff: 0.033 },
  regions: { cell: 0.8 },
  warp: { strength: 0.08 },
  scatter: { spacing: 0.15 },
  carve: { depth: 0.3 },
};

// version 2 -> 3: every length in L becomes metres, and a depth a share of the relief it was drawn at. (A config with no version first goes through migrateUnits.)
function toV3(given: Obj, N: Notes): Obj {
  const cfg = given['version'] === undefined ? migrateUnits(given, N) : given;
  const size = (numOf(cfg['size']) ?? 3) * 1000;
  const height = (numOf(cfg['height']) ?? 1) * 1000;
  const Lm = size / 2;
  const p4 = (x: number) => +x.toPrecision(4);
  // ctx: this land is the copy of a scatter, whose first step has no distance of its own to keep (the copy of lands[j] counts for j > 0 as well, as it always has)
  const inside: Inside<boolean> = { with: (st) => st['op'] === 'scatter', lands: (_st, _ctx, j) => j > 0 };
  const step = (st: Obj, o: Obj, kid: boolean, i: number): Json => {
    const op = opWord(st);
    for (const key of lengthsOf(op)) {
      const v = st[key] ?? (kid && i === 0 && key === 'distance' ? undefined : V2[op]?.[key]);
      if (v !== undefined) o[key] = each(v, (x) => x * Lm, p4) ?? null;
    }
    if (op === 'gullies' || op === 'carve') {
      const v = st['depth'] ?? V2[op]?.['depth'];
      o['depth'] = each(v, (x) => x * 0.18 * height, p4) ?? null;
    }
    return o;
  };
  const out: Obj = { ...cfg, version: 3, size, height };
  const land = walkLand(cfg['land'], false, inside, step);
  if (land !== undefined) out['land'] = land;
  const cam = cfg['camera'];
  const distance = isObj(cam) ? numOf(cam['distance']) : undefined;
  if (isObj(cam) && distance !== undefined) out['camera'] = { ...cam, distance: p4(distance * Lm) };
  return out;
}

// version 3 -> 4. The old land was rescaled to 0..1 and drawn 0.18 x height tall (U); heights are now metres, so each is multiplied by U. A noise gives its amplitude as
// height (a land of 0..1 spans about 2.4 x the amplitude), and a land that multiplies or masks another counts the other as a factor, so its sources get height 1.
function toV4(cfg: Obj): Obj {
  const H = numOf(cfg['height']) ?? 2200;
  const U = 0.18 * H;
  const p4 = (x: number) => +x.toPrecision(4);
  const hv = (v: Json | undefined, k: number): Json | undefined => each(v, (x) => x * k, p4);
  const inside: Inside<'factor' | 'metres'> = {
    with: (st) => (st['op'] === 'multiply' || st['op'] === 'mask' ? 'factor' : 'metres'),
    lands: () => 'metres',
  };
  const step = (st: Obj, o: Obj, ctx: 'factor' | 'metres'): Json => {
    switch (opWord(st)) {
      case 'noise':
        o['height'] = ctx === 'factor' ? 1 : p4(0.4 * U);
        break;
      case 'cells':
      case 'island':
        o['height'] = ctx === 'factor' ? 1 : p4(U);
        break;
      case 'cone':
        o['height'] = hv(st['height'] ?? 1, U) ?? null;
        break;
      case 'flat':
        o['level'] = hv(st['level'] ?? 0, U) ?? null;
        break;
      case 'curve':
        o['height'] = p4(U);
        break;
      case 'terraces':
        o['height'] = p4(U / (numOf(st['steps']) ?? 6));
        delete o['steps'];
        break;
      case 'replace': {
        const threshold = numOf(st['threshold']) ?? 0.45;
        o['threshold'] = (st['by'] ?? 'slope') === 'height' ? p4(threshold * U) : p4(threshold * 60);
        break;
      }
      case 'carve':
        o['depth'] = p4((numOf(st['depth']) ?? 0.3 * 0.18 * 2200) / U);
        break;
    }
    return o;
  };
  const list = cfg['land'];
  const first = Array.isArray(list) && isObj(list[0]) ? list[0]['op'] : '';
  const sea = numOf(cfg['sea']) ?? 0.3;
  const out: Obj = {
    ...cfg,
    version: 4,
    sea: p4(first === 'noise' ? (sea - 0.5) * U : sea * U), // a noise runs about 0 +- amplitude, the others from 0
  };
  const land = walkLand(list, 'metres', inside, step);
  if (land !== undefined) out['land'] = land;
  delete out['height'];
  const c = cfg['camera'];
  if (isObj(c)) {
    out['camera'] = defined(
      c['mode'] === 'orbit'
        ? { mode: 'orbit', yaw: c['yaw'], pitch: c['pitch'], range: c['distance'] }
        : { mode: 'walk', distance: 0, angle: 0, yaw: c['yaw'], pitch: c['pitch'] },
    );
  }
  return out;
}

// version 4 -> 5. The land is built to a fixed radius (300 km), so `size` goes; `replace` takes a slope (degrees) and a height (m) as two values (90 degrees and 8000 m
// are "never") instead of one threshold whose unit depended on `by`.
function toV5(cfg: Obj): Obj {
  const step = (st: Obj, o: Obj): Json => {
    if (st['op'] === 'replace') {
      const by = st['by'] ?? 'slope';
      const thr = st['threshold'] ?? (by === 'slope' ? 27 : 8000);
      delete o['by'];
      delete o['threshold'];
      if (by === 'slope') {
        o['slope'] = thr;
        o['height'] = 8000;
      } else {
        o['slope'] = 90;
        o['height'] = thr;
      }
    }
    return o;
  };
  const out: Obj = { ...cfg, version: 5 };
  const land = walkLand(cfg['land'], undefined, same, step);
  if (land !== undefined) out['land'] = land;
  delete out['size'];
  return out;
}

// version 5 -> 6. The time of day is part of the camera (when you look), no longer of the sky (the weather): sky.time moves to camera.time.
function toV6(cfg: Obj): Obj {
  const out: Obj = { ...cfg, version: 6 };
  const sky = isObj(cfg['sky']) ? { ...cfg['sky'] } : cfg['sky'];
  if (isObj(sky) && 'time' in sky) {
    out['camera'] = { ...(isObj(cfg['camera']) ? cfg['camera'] : { mode: 'walk' }), time: sky['time'] ?? null };
    delete sky['time'];
    out['sky'] = sky;
  }
  return out;
}

/** the old config as version 6 (its notes in `notes`); a config that is not an object has nothing to convert */
function toVersion6(cfg: Obj, notes: Notes): Obj {
  const v = cfg['version'];
  const out = toV6(v === 5 ? cfg : toV5(v === 4 ? cfg : toV4(v === 3 ? cfg : toV3(cfg, notes))));
  notes.push(
    "this config was in an earlier version; converted to version 6 (every height in metres, sea a level in metres, a walk camera placed by distance and angle, the orbit camera's distance now range, no size: the land is built to a fixed radius, replace takes a slope and a height, the time of day in the camera)",
  );
  return out;
}

// version 6 -> 7. The journey was light years along one straight way; it is degrees round a loop now, and an old distance means nothing there: home.
function toV7(cfg: Obj, notes: Notes): Obj {
  const cam = cfg['camera'];
  if (!isObj(cam) || cam['journey'] === undefined) return { ...cfg, version: 7 };
  if (typeof cam['journey'] !== 'number' || cam['journey'] !== 0)
    notes.push(
      `the journey (${JSON.stringify(cam['journey'])}) was a distance before version 7 and means nothing now: back home (0)`,
    );
  return { ...cfg, version: 7, camera: { ...cam, journey: 0 } };
}

// version 7 -> 8. Every merge takes `with`, a list of lands (a union's `lands` is its `with`, and another merge's one land is a list of one); `camera` is gone: `place`,
// `view` (yaw, pitch, and `zoom`, which was `fov`), `when` (date, time, latitude) and `journey` are the config's own parts.
function toV8(cfg: Obj, notes: Notes): Obj {
  const merge = (_st: Obj, o: Obj): Json => {
    const lands = o['lands'];
    if (lands !== undefined) {
      o['with'] = lands;
      delete o['lands'];
    } else if (Array.isArray(o['with'])) o['with'] = [o['with']];
    return o;
  };
  const out: Obj = { ...cfg, version: 8 };
  const land = walkLand(cfg['land'], undefined, same, merge);
  if (land !== undefined) out['land'] = land;
  delete out['camera'];
  const cam = cfg['camera'];
  if (cam === undefined) return out;
  if (!isObj(cam)) {
    notes.push('the config has a camera that is not an object, so it is left out');
    return out;
  }
  if (cam['place'] !== undefined) out['place'] = cam['place'];
  else if (cam['distance'] !== undefined || cam['angle'] !== undefined)
    out['place'] = { distance: cam['distance'] ?? 0, angle: cam['angle'] ?? 0 };
  const view = defined({ yaw: cam['yaw'], pitch: cam['pitch'], zoom: cam['fov'] });
  if (Object.keys(view).length) out['view'] = view;
  const when = defined({ date: cam['date'], time: cam['time'], lat: cam['lat'] });
  if (Object.keys(when).length) out['when'] = when;
  if (cam['journey'] !== undefined) out['journey'] = cam['journey'];
  return out;
}

/** the cross-section of the preset river's channel at the sea's level, m2: the bed 84 m wide (42 m either side of the course), the water 88 m wide at its surface (the walls rise 8 m over 8.4 m), 1.8 m deep
 * (the bed 4 m below the meadow, the sea 2.2 m below it): 1.8 x (84 + 88) / 2 = 155 m2. A speed in the old words times this is the flow */
const OLD_CROSS_SECTION = 155;

// version 8 -> 9. The river's `current` (its speed, m/s) is its `flow` (m3/s, a gauge on the bank's reading): the speed over the cross-section of the Meadow's channel at the sea's level (OLD_CROSS_SECTION), the one
// river the old current ran in. (A config with a current and no river keeps the flow, which has no water to run in, and says so when the page applies it.)
function toV9(cfg: Obj, notes: Notes): Obj {
  const out: Obj = { ...cfg, version: 9 };
  const cur = cfg['current'];
  delete out['current'];
  if (cur === undefined) return out;
  if (typeof cur !== 'number' || !(cur >= 0)) {
    notes.push(`the current (${JSON.stringify(cur)}) is not a speed from 0, so it is left out`);
    return out;
  }
  const speed: number = cur;
  const flow: number = Math.round(speed * OLD_CROSS_SECTION);
  out['flow'] = flow;
  const hasRiver = JSON.stringify(cfg['land'] ?? null).includes('"path"');
  notes.push(
    `the current of ${speed.toString()} m/s is now a flow of ${flow.toString()} m3/s (${OLD_CROSS_SECTION} m2, the Meadow channel's cross-section at the sea)${hasRiver ? '' : '; this land has no river (a path) to run it in'}`,
  );
  return out;
}

// version 9 -> 10. A sector's `from`/`to` and `near`/`far` are its `angle` and `distance` ranges, and its `softness` (m) is `edge`; a trench's `valley` (on the step and on each of its places) is `radius`.
function toV10(cfg: Obj, notes: Notes): Obj {
  const out: Obj = { ...cfg, version: 10 };
  const rename = (o: Obj, from: string, to: string): void => {
    if (o[from] === undefined) return;
    if (o[to] === undefined) o[to] = o[from];
    delete o[from];
  };
  const range = (o: Obj, lo: string, hi: string, to: string, dflt: [number, number]): void => {
    const a = o[lo];
    const b = o[hi];
    delete o[lo];
    delete o[hi];
    if (a === undefined && b === undefined && o[to] === undefined) {
      o[to] = dflt;
      return;
    }
    const ok = (x: Json | undefined, d: number): number => (typeof x === 'number' ? x : d);
    if (o[to] === undefined) o[to] = [ok(a, dflt[0]), ok(b, dflt[1])];
  };
  const hit: string[] = []; // the steps that held an earlier word
  const land = walkLand(cfg['land'], undefined, same, (_st, o) => {
    const op = opWord(o);
    if (op === 'sector') {
      // the old defaults: 0 to 90 degrees, 0 to 2500 m, softness 100 m
      range(o, 'from', 'to', 'angle', [0, 90]);
      range(o, 'near', 'far', 'distance', [0, 2500]);
      rename(o, 'softness', 'edge');
      hit.push(op);
    } else if (op === 'trench' && JSON.stringify([o['valley'], o['points']]).includes('valley')) {
      rename(o, 'valley', 'radius');
      const pts = o['points'];
      if (Array.isArray(pts))
        o['points'] = pts.map((p) => {
          if (!isObj(p)) return p;
          const q: Obj = { ...p };
          rename(q, 'valley', 'radius');
          return q;
        });
      hit.push(op);
    }
    return o;
  });
  if (land !== undefined) out['land'] = land;
  if (hit.length)
    notes.push(
      `${hit.length} sector or trench step${hit.length === 1 ? '' : 's'} read in the earlier words (from, to, near, far, softness, valley), now angle, distance, edge and radius`,
    );
  return out;
}

// version 10 -> 11. Path beds are retired: a `trench` is Terrain's one bed form. A path whose courses carry a bed (`width`, `depth`, `slope` or `flow`) becomes that path without those values, and after it one `trench` a bed
// course, along the same places: the width and depth at its two ends spread over its places, the radius the bed's half width plus the bank's fall (depth x 1.5 / tan(slope), the slope 3 to 89 degrees, 40 by default), the level 0
// (a bed was cut below the land, a trench's floor is below its level: the two are the same only on level ground), and `bare` 0. The joins between courses and a one-place pool (a trench needs two places) are lost, each said.
const BED_KEYS = ['width', 'depth', 'slope', 'flow'];
function toV11(cfg: Obj, notes: Notes): Obj {
  const out: Obj = { ...cfg, version: 11 };
  const found: string[] = []; // the paths that held a bed
  const ends = (v: Json | undefined, dflt: number): [number, number] => {
    if (typeof v === 'number') return [v, v];
    if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') return [v[0], v[1]];
    return [dflt, dflt];
  };
  const trenchOf = (c: Obj, k: number): Obj | undefined => {
    const pts = Array.isArray(c['points']) ? c['points'] : [];
    if (pts.length < 2) {
      notes.push(`path course ${k + 1} was a pool (one place), which a trench cannot be: it is left out`);
      return undefined;
    }
    const [w0, w1] = ends(c['width'], 6);
    const [d0, d1] = ends(c['depth'], 2);
    const slope = Math.min(89, Math.max(3, typeof c['slope'] === 'number' ? c['slope'] : 40));
    const radius = Math.max(w0, w1) / 2 + (Math.max(d0, d1) * 1.5) / Math.tan((slope * Math.PI) / 180);
    const at = (a: number, b: number, i: number) => +(a + ((b - a) * i) / (pts.length - 1)).toPrecision(6);
    return {
      op: 'trench',
      points: pts.map((p, i) => (isObj(p) ? { ...p, width: at(w0, w1, i), depth: at(d0, d1, i) } : p)),
      radius: +radius.toPrecision(6),
      level: 0,
      bare: 0,
    };
  };
  const list = (steps: Json | undefined): Json | undefined => {
    if (!Array.isArray(steps)) return steps;
    return steps.flatMap((st): Json[] => {
      if (!isObj(st)) return [st];
      const o: Obj = { ...st };
      if (o['with'] !== undefined) o['with'] = list(o['with']) ?? null;
      if (Array.isArray(o['lands'])) o['lands'] = o['lands'].map((l) => list(l) ?? null);
      const pts = o['points'];
      const courses = Array.isArray(pts) && pts.length > 0 && pts.every((c) => isObj(c) && Array.isArray(c['points']));
      if (
        opWord(o) !== 'path' ||
        !courses ||
        !(pts as Json[]).some((c) => BED_KEYS.some((q) => (c as Obj)[q] !== undefined))
      )
        return [o];
      found.push('path');
      const cs = pts as Obj[];
      const plain: Obj[] = cs.map((c) => Object.fromEntries(Object.entries(c).filter(([q]) => !BED_KEYS.includes(q))));
      const trenches = cs
        .flatMap((c, k) => (BED_KEYS.some((q) => c[q] !== undefined) ? [trenchOf(c, k)] : []))
        .filter((t): t is Obj => t !== undefined);
      if (cs.length > 1) notes.push('path courses that were joined into one bed are separate trenches now');
      return [{ ...o, points: plain }, ...trenches];
    });
  };
  const land = list(cfg['land']);
  if (land !== undefined) out['land'] = land;
  if (found.length)
    notes.push(
      `${found.length} path${found.length === 1 ? '' : 's'} with beds (width, depth, slope, flow): path beds are retired, so each is the path without them and a trench along the same places`,
    );
  return out;
}

/** a number field of the config: dropped, with a note, if it is not a number */
function number(o: Obj, key: string, where: string, notes: Notes): number | undefined {
  const v = o[key];
  if (v === undefined) return undefined;
  if (typeof v === 'number') return v;
  notes.push(`${where}${key} is not a number, so it is left out`);
  return undefined;
}

/** the place: a label, or a distance and an angle; anything else is dropped, with a note */
function place(v: Json | undefined, notes: Notes): Place | undefined {
  if (v === undefined) return undefined;
  if (typeof v === 'string') return v;
  if (isObj(v) && typeof v['distance'] === 'number' && typeof v['angle'] === 'number')
    return { distance: v['distance'], angle: v['angle'] };
  notes.push('place is neither a place nor a distance and an angle, so it is left out');
  return undefined;
}

/** a config as the page reads it: whatever came in (an earlier version is migrated), each field checked, each thing dropped or converted noted */
export function migrateConfig(cfg: unknown, notes: Notes): Raw {
  if (!isObj(cfg)) {
    notes.push('the config is not an object, so the page starts from the default');
    return {};
  }
  let c = cfg;
  const v = cfg['version'];
  if (v === undefined || (typeof v === 'number' && v < 6)) c = toVersion6(c, notes);
  const now = typeof c['version'] === 'number' ? c['version'] : 7; // a version that is no number is read as the last that had a camera
  if (now < 7) c = toV7(c, notes);
  if (now < 8) c = toV8(c, notes);
  if (now < 9) c = toV9(c, notes);
  if (now < 10) c = toV10(c, notes);
  if (now < 11) c = toV11(c, notes);
  const out: Raw = {};
  const flow = number(c, 'flow', '', notes);
  if (flow !== undefined) out.flow = flow;
  const surge = number(c, 'surge', '', notes);
  if (surge !== undefined) out.surge = surge;
  const version = number(c, 'version', '', notes);
  if (version !== undefined) out.version = version;
  const sea = number(c, 'sea', '', notes);
  if (sea !== undefined) out.sea = sea;
  if (c['land'] !== undefined) out.land = c['land'];
  if (c['seed'] !== undefined) out.seed = c['seed'];
  if (c['sky'] !== undefined) out.sky = c['sky'];
  if (c['journey'] !== undefined) out.journey = c['journey'];
  if (c['water'] !== undefined) out.water = c['water'];
  if (c['mirror'] !== undefined) out.mirror = c['mirror'];
  if (c['swell'] !== undefined) out.swell = c['swell'];
  if (c['inflow'] !== undefined) out.inflow = c['inflow'];
  if (c['outflow'] !== undefined) out.outflow = c['outflow'];
  if (c['orbit'] !== undefined) out.orbit = c['orbit'];
  const at = place(c['place'], notes);
  if (at !== undefined) out.place = at;
  const view = c['view'];
  if (view !== undefined) {
    if (!isObj(view)) notes.push('the config has a view that is not an object, so it is left out');
    else {
      const o: NonNullable<Raw['view']> = {};
      for (const k of ['yaw', 'pitch'] as const) {
        const n = number(view, k, 'view.', notes);
        if (n !== undefined) o[k] = n;
      }
      const z = view['zoom'];
      if (z === 'life')
        o.zoom = 'life'; // life size, worked out on the device that reads it
      else if (typeof z === 'number') o.zoom = z;
      else if (z !== undefined)
        notes.push(`view.zoom is ${JSON.stringify(z)}, not a number or "life", so the default zoom is used`);
      out.view = o;
    }
  }
  const when = c['when'];
  if (when !== undefined) {
    if (!isObj(when)) notes.push('the config has a when that is not an object, so it is left out');
    else {
      const o: NonNullable<Raw['when']> = {};
      const time = number(when, 'time', 'when.', notes);
      if (time !== undefined) o.time = time;
      for (const k of ['lat', 'date'] as const) if (when[k] !== undefined) o[k] = when[k];
      out.when = o;
    }
  }
  return out;
}
