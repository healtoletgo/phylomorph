import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  check,
  type Form,
  type Forms,
  formatDiagnostic,
  pointOf,
  REGISTRY,
  type SpaceNode,
} from '../src/phylomorph/landfall/form/index.ts';

const source = readFileSync('src/phylomorph/landfall/v8.form', 'utf8');
const ref = JSON.parse(readFileSync('tests/landfall-v8-reference.json', 'utf8'));
const H = 13.65; // h = z_old - 13.65 m
const RAD = Math.PI / 180;

const r = check(source);
const forms = r.forms as Forms;

function all(kind: string): Form[] {
  const out: Form[] = [];
  forms.walk((f) => {
    if (forms.kind(f) === kind) out.push(f);
  });
  return out;
}
const num = (f: Form, n: string) => (forms.get(f, n).value as { v: number }).v;
const where = (f: Form) => {
  const v = forms.get(f, 'where').value;
  assert.equal(v?.t, 'space');
  return (v as { s: SpaceNode }).s;
};
const near = (a: number, b: number, tol: number, what: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('v8.form checks with no errors, and warns of what is not drawn yet', () => {
  assert.deepEqual(r.diagnostics.filter((d) => d.severity === 'error').map(formatDiagnostic), []);
  const said = r.diagnostics.filter((d) => d.code === 'not-drawn').map((d) => d.message.split(' ')[0]);
  for (const n of [
    'world.curvatureRadius',
    'coastalTerrain.shoreline',
    'coastalTerrain.channel',
    'coastalTerrain.centralElevation',
    'riverForm.color',
    'rockWakes',
    'oceanForm.color',
    'grass.tuftWidth',
    'grass.color',
    'woodlandForm',
  ])
    assert.ok(said.includes(n), `${n} should be warned: ${said.join(', ')}`);
  assert.equal(r.diagnostics.length, said.length, 'the only diagnostics are the not-drawn warnings');
  assert.ok(forms);
  assert.equal(forms.root.name, 'world');
  assert.ok(forms.find('world.river.course.bend'));
});

test('26 anchors and 20 sections match V8 to 1 mm', () => {
  const course = forms.get(forms.find('world.coast') as Form, 'course').value as {
    t: string;
    s: { kind: string; anchors: { x: number; y: number; h: number }[] };
  };
  assert.equal(course.s.anchors.length, 26);
  course.s.anchors.forEach((a, i) => {
    const [y, x] = ref.coast[i];
    near(a.x, x, 0.001, `anchor ${i} x`);
    near(a.y, y, 0.001, `anchor ${i} y`);
    near(a.h, -H, 1e-9, `anchor ${i} h`);
  });
  const rc = forms.get(forms.find('world.river.course') as Form, 'course').value as unknown as {
    s: { sections: { x: number; y: number; h: number; width: number; depth: number; valleyHalfWidth: number }[] };
  };
  const secs = rc.s.sections;
  assert.equal(secs.length, 20);
  const knots = [...ref.river].reverse();
  secs.forEach((s, i) => {
    const [x, y, z, w, d, v] = knots[i];
    near(s.x as number, x, 0.001, `section ${i} x`);
    near(s.y as number, y, 0.001, `section ${i} y`);
    near(s.h as number, z - H, 1e-9, `section ${i} h`);
    near(s.width as number, w, 1e-9, 'width');
    near(s.depth as number, d, 1e-9, 'depth');
    near(s.valleyHalfWidth as number, v, 1e-9, 'valley');
  });
});

test('28 rocks and 14 trees match V8 to 1 mm', () => {
  const rocks = all('weatheredRock');
  const trees = [...all('pine'), ...all('deciduousTree')];
  assert.equal(rocks.length, 28);
  assert.equal(trees.length, 14);
  const used = new Set<number>();
  const match = (f: Form, dims: number[]) => {
    const p = pointOf(where(f)) as { x: number; y: number };
    assert.ok(p, f.name);
    const i = ref.objects.findIndex((o: number[], k: number) => {
      if (used.has(k)) return false;
      const x = (o[2] as number) * Math.sin((o[1] as number) * RAD);
      const y = (o[2] as number) * Math.cos((o[1] as number) * RAD);
      return (
        Math.abs(x - p.x) < 0.001 &&
        Math.abs(y - p.y) < 0.001 &&
        dims.every((v, j) => Math.abs((o[3 + j] as number) - v) < 0.001)
      );
    });
    assert.ok(i >= 0, `no V8 object for ${f.name}`);
    used.add(i);
  };
  for (const f of rocks) match(f, [num(f, 'height'), num(f, 'width')]);
  for (const f of trees) match(f, [num(f, 'height'), num(f, 'crownWidth')]);
  assert.equal(used.size, 42);
});

test('9 patch centres and 20 views match V8', () => {
  const patches = all('woodlandPatch');
  assert.equal(patches.length, 9);
  patches.forEach((f, i) => {
    const w = where(f);
    assert.equal(w.kind, 'intersect');
    const col = (w as { parts: SpaceNode[] }).parts[0] as { kind: string; center: SpaceNode; rx: number; ry: number };
    assert.equal(col.kind, 'ellipticColumn');
    const c = pointOf(col.center) as { x: number; y: number };
    const [cx, cy, rx, ry] = ref.patches[i];
    near(c.x, cx, 0.001, 'cx');
    near(c.y, cy, 0.001, 'cy');
    near(col.rx, rx, 1e-9, 'rx');
    near(col.ry, ry, 1e-9, 'ry');
  });
  const views = (forms.get(forms.root, 'views').value as { items: { fields: Map<string, { v: number }> }[] }).items;
  assert.equal(views.length, 20);
  views.forEach((v, i) => {
    const [, pan, tilt, fov] = ref.views[i];
    near((((v.fields.get('pan')?.v as number) - pan + 540) % 360) - 180, 0, 0.01, `pan ${i}`);
    near(v.fields.get('tilt')?.v as number, tilt, 0.01, `tilt ${i}`);
    near(v.fields.get('fov')?.v as number, fov, 0.01, `fov ${i}`);
  });
});

test('forward references, self, and members nobody asks for are never evaluated', () => {
  const lazy = check(
    `let box = form {
			input n: Number = 2
			output twice: Number = self.n * 2
			output unused: Number = self.n * 100
			output viaLater: Number = later + 1
			let later = self.twice
		}
		box { n = 5 }`,
    { eager: false },
  );
  assert.deepEqual(lazy.diagnostics, []);
  const f = lazy.forms as Forms;
  assert.equal((f.get(f.root, 'viaLater').value as { v: number }).v, 11);
  f.get(f.root, 'viaLater');
  const ev = f.evaluations();
  assert.equal(ev.get('form.viaLater'), 1);
  assert.equal(ev.get('form.twice'), 1);
  assert.equal(ev.get('form.unused'), undefined);
});

test('ancientOak: scene prototypes derive, override, and omit parts', () => {
  const head = `let moss = form { input where: Space; input coverage: Number = 0.5 }
	let oak = form {
		input where: Space
		input height: Spec<Length> = 10m..15m
		input crownWidth: Spec<Length> = 4m..7m
		let structure = { height = self.height; crown = self.where }
		output actualHeight: Spec<Length> = structure.height
		output crown: Space = structure.crown
	}
	let ancientOak = oak {
		part barkMoss = moss { where = @N/1m; }
	}
`;
  const a = check(
    `${head}ancientOak { where = @NNW/15m; height = 15m; part barkMoss = moss { where = @N/2m; coverage = 0.8; } }`,
  );
  assert.deepEqual(a.diagnostics.map(formatDiagnostic), []);
  const fa = a.forms as Forms;
  const moss = fa.find('form.barkMoss') ?? fa.find('ancientOak.barkMoss');
  assert.ok(moss);
  assert.equal((fa.get(moss as Form, 'coverage').value as { v: number }).v, 0.8);
  assert.equal((fa.get(fa.root, 'actualHeight').value as { v: number }).v, 15);
  const o = check(`${head}ancientOak { where = @NNW/15m; omit barkMoss; }`);
  assert.deepEqual(o.diagnostics.map(formatDiagnostic), []);
  assert.equal((o.forms as Forms).parts((o.forms as Forms).root).length, 0);
});

test('diagnostics: records with code, span, message and help', () => {
  const dim = check('let a = 12m + 3°\na');
  assert.equal(dim.diagnostics[0]?.code, 'dimension-mismatch');
  assert.equal(dim.diagnostics[0]?.span.line, 1);
  assert.ok(dim.diagnostics[0]?.help);
  const cyc = check('let a = form { output x: Number = self.y\n output y: Number = self.x }\na {}');
  assert.equal(cyc.diagnostics[0]?.code, 'cycle');
  assert.match(cyc.diagnostics[0]?.message ?? '', /form\.x -> form\.y -> form\.x/);
  const bad = check('let a = world { nope = 1m }\na');
  assert.ok(bad.diagnostics.some((d) => d.code === 'unknown-input'));
  for (const d of bad.diagnostics) assert.ok(d.code in REGISTRY);
});

test('level-rises: a river section above the one upstream of it is a diagnostic', () => {
  const river = (h2: string) =>
    `let r = riverCourse {
      part a = riverSection { where = @N/100m/10m; width = 10m; depth = 1m; valleyHalfWidth = 50m }
      part b = riverSection { where = @N/200m/${h2}; width = 10m; depth = 1m; valleyHalfWidth = 50m }
    }
    r`;
  const up = check(river('20m'));
  assert.ok(
    up.diagnostics.some((d) => d.code === 'level-rises'),
    JSON.stringify(up.diagnostics),
  );
  const down = check(river('5m'));
  assert.ok(!down.diagnostics.some((d) => d.code === 'level-rises'));
});

const world = (
  extra: string,
  ocean = 'part ocean = oceanForm { where = @N/1m; color = color(0.5, 0.1, 235°, 1); }',
) => `let w = world {
  where = @*/0m..1km/*
  groundAtEye = -1m
  seaLevel = -10m
  ${ocean}
  ${extra}
}
w`;

test('the sea has one height: an ocean level defaults to the world, and a different one is named', () => {
  const dflt = check(world('', 'part ocean = oceanForm { where = @N/1m; color = color(0.5, 0.1, 235°, 1) }'));
  const f = dflt.forms as Forms;
  assert.ok(f, JSON.stringify(dflt.diagnostics));
  assert.equal((f.get(f.find('world.ocean') as Form, 'level').value as { v: number }).v, -10);
  const same = check(
    world('', 'part ocean = oceanForm { where = @N/1m; level = -10m; color = color(0.5, 0.1, 235°, 1) }'),
  );
  assert.ok(same.forms);
  const other = check(
    world('', 'part ocean = oceanForm { where = @N/1m; level = -9m; color = color(0.5, 0.1, 235°, 1) }'),
  );
  const d = other.diagnostics.find((x) => x.code === 'sea-level-differs');
  assert.ok(d, JSON.stringify(other.diagnostics));
  assert.match(d.message, /-9 m.*-10 m/);
  assert.equal(other.forms, undefined);
});

test('a kind the drawing reads one of may not be written twice', () => {
  const r2 = check(
    world(
      'part c1 = coastline { part a = anchor { where = @S/100m/-10m } }\n part c2 = coastline { part a = anchor { where = @N/100m/-10m } }',
    ),
  );
  const d = r2.diagnostics.find((x) => x.code === 'too-many');
  assert.ok(d, JSON.stringify(r2.diagnostics));
  assert.match(d.message, /coastline.*c1.*c2/);
});

test('not-drawn is a warning: the forms are still there', () => {
  const r2 = check(
    world('part wood = woodlandForm { where = @N/1m; number = 1; crownRatio = 0.3; crownBaseRatio = 0.2 }'),
  );
  assert.ok(r2.forms);
  const d = r2.diagnostics.find((x) => x.code === 'not-drawn' && x.message.startsWith('woodlandForm'));
  assert.ok(d);
  assert.equal(d.severity, 'warning');
  assert.match(d.message, /woodlandForm/);
});

test('the seam reads values, not names: renaming parts changes nothing in the compiled world but names', async () => {
  const { compile } = await import('../src/phylomorph/landfall/compile.ts');
  const state = { time: 10, date: '2026-06-21', lat: 49 };
  const base = compile(forms, state);
  // rename the rapids' section, a stream rock, a headland rock, the coast, the river and the meadow; give one rock its number
  const renamed = source
    .replaceAll('part rocky =', 'part zzRapidsSection =')
    .replaceAll('course.rocky.', 'course.zzRapidsSection.')
    .replaceAll('streamRockA', 'zzStone')
    .replaceAll('outcrop1', 'zzOutcrop')
    .replaceAll('part coast = coastline', 'part shoreline = coastline')
    .replaceAll('coast.', 'shoreline.')
    .replaceAll('part river = riverForm', 'part stream = riverForm')
    .replaceAll('river.', 'stream.')
    .replaceAll('(river,', '(stream,')
    .replaceAll('part ground = coastalTerrain', 'part land = coastalTerrain')
    .replaceAll('ground.surface', 'land.surface')
    .replaceAll('part meadow = grass', 'part lawn = grass');
  const c2 = check(renamed);
  assert.deepEqual(c2.diagnostics.filter((d) => d.severity === 'error').map(formatDiagnostic), []);
  const other = compile(c2.forms as Forms, state);
  const strip = (w: typeof base) =>
    JSON.stringify({
      ...w,
      sections: w.sections.map(({ name, ...q }) => q),
      rocks: w.rocks.map(({ path, number, ...rest }) => rest),
    });
  assert.equal(strip(other), strip(base));
  assert.ok(base.sources.rapids.length === 1 && base.sources.calm.length === 1 && base.sources.obstacles.length > 0);
  // a rock's number follows its path unless it writes one
  const rock = (c: typeof base, p: string) => c.rocks.find((x) => x.path.endsWith(p));
  assert.notEqual(rock(other, 'zzStone')?.number, rock(base, 'streamRockA')?.number);
  const numbered = check(
    renamed.replace('part zzStone = weatheredRock {', 'part zzStone = weatheredRock { number = 77;'),
  );
  assert.equal(rock(compile(numbered.forms as Forms, state), 'zzStone')?.number, 77);
});
