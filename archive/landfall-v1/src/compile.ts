// compile.ts: the evaluated forms -> Terrain's land (steps) -> the renderer's config. The compiled world is the dependency graph of outputs (lower.ts STAGES: survey, base relief, relief, detail, course, ground, channel, material, margins, water, optics); each form's catalog prototype lowers its own part (form/catalog.ts, `lower`), with its numbers as its inputs. Nothing here reads a form by name or by kind.
// Heights: Terrain's sea is 0, so a height h of the scene (eye-relative datum) is h - seaLevel.
import type { Config } from '../terrain/config.ts';
import { toConfig } from '../terrain/config.ts';
import { note } from '../terrain/problems.ts';
import type { WaterSources as Sources } from '../terrain/sim.ts';
import type { Form, Forms } from './form/index.ts';
import { LAND_STAGES, LOWERINGS, Lowered, type Rock, round, STAGES, toTerrain } from './lower.ts';

export type { Rock };
export { toTerrain };
export type View = { name: string; pan: number; tilt: number; fov: number };
export type World = {
  config: unknown;
  stats: string;
  views: View[];
  sources: Sources;
  rocks: Rock[];
  /** the scene's sea level on the eye datum (Terrain's sea is 0) */
  seaLevel: number;
  /** the river's sections as written (Terrain's x, z), for the note where the ground's level differs from the written one */
  sections: { name: string; x: number; z: number; written: number }[];
};

export function viewsOf(F: Forms): View[] {
  const w = F.kind(F.root) === 'world' ? F.root : undefined;
  if (!w) return [];
  const got = F.get(w, 'views');
  const v = got.value;
  if (v?.t !== 'list') {
    note(
      `landfall: the world's views are not a list (${got.diagnostics.map((d) => d.message).join('; ') || 'not written'}): no views`,
    );
    return [];
  }
  const out: View[] = [];
  for (const it of v.items) {
    if (it.t !== 'rec') {
      note("landfall: an item of the world's views is not a record (name, pan, tilt, fov) and is left out");
      continue;
    }
    const f = (k: string) => it.fields.get(k);
    const name = f('name');
    const [pan, tilt, fov] = ['pan', 'tilt', 'fov'].map((k) => f(k));
    if (name?.t === 'text' && pan?.t === 'q' && tilt?.t === 'q' && fov?.t === 'q')
      out.push({ name: name.v, pan: pan.v, tilt: tilt.v, fov: fov.v });
    else note('landfall: a view of the scene is missing its name, pan, tilt or fov and is left out');
  }
  return out;
}

export function compile(F: Forms, state: { time: number; date: string; lat: number }): World {
  const c = new Lowered(F, note, state);
  const all: { f: Form; path: string; kind: string }[] = [];
  F.walk((f, path) => all.push({ f, path, kind: F.kind(f) }));
  for (const stage of STAGES) for (const a of all) LOWERINGS[a.kind]?.[stage]?.(a.f, a.path, c);
  if (c.seaLevel === undefined) throw new Error('landfall: the scene has no `world`');

  const raw = {
    version: 12,
    land: LAND_STAGES.flatMap((s) => c.steps.get(s) ?? []),
    sea: c.sea,
    ...(c.sky ? { sky: c.sky } : {}),
    place: { distance: 0, angle: 0 },
    view: { yaw: 0, pitch: 3 },
    when: { date: state.date, time: state.time, lat: state.lat },
    journey: 0,
  };
  const made = toConfig(raw);
  for (const n of made.notes) note(n);
  return {
    config: made.config as Config,
    views: viewsOf(F),
    sources: c.sources,
    seaLevel: c.seaLevel,
    sections: c.sections.map((q) => ({ name: q.name, ...toTerrain(q.x, q.y), written: round(c.H(q.h)) })),
    rocks: c.rocks.map((r) => ({
      x: r.x,
      z: r.z,
      height: r.height,
      width: r.width,
      number: r.number,
      path: r.path,
    })),
    stats: `${c.coast.length} coast places, ${c.peaks.length} summits, ${c.controls.length} relief controls, ${c.rocks.length} rocks, ${c.course.length} river sections`,
  };
}

const said = new Set<string>();
/** the river's water as the land has it: the trench's vertices (x, z, width, depth) with the ground's level at each (levels.ts read it back), in place of the sections' written elevations; a section whose written level differs from the ground's by more than 2 m is named once */
export function groundRiver(
  world: World,
  bed: { count: number; row0: Float32Array; levels: Float32Array },
): World['sources']['river'] {
  const river: World['sources']['river'] = [];
  for (let i = 0; i < bed.count; i++) {
    const w = (bed.row0[4 * i + 2] as number) / 2;
    river.push({
      x: bed.row0[4 * i] as number,
      z: bed.row0[4 * i + 1] as number,
      level: bed.levels[i] as number,
      half: w + 12,
      w,
      depth: bed.row0[4 * i + 3] as number,
    });
  }
  for (const s of world.sections) {
    let at = 0;
    let best = Number.POSITIVE_INFINITY;
    river.forEach((v, i) => {
      const d = Math.hypot(v.x - s.x, v.z - s.z);
      if (d < best) {
        best = d;
        at = i;
      }
    });
    const level = round((river[at] as { level: number }).level);
    if (Math.abs(level - s.written) > 2) {
      const text = `landfall: river section "${s.name}" is written at level ${s.written} m; the ground's level there is ${level} m, which is the level used`;
      if (!said.has(text)) {
        said.add(text);
        note(text);
      }
    }
  }
  return river;
}
