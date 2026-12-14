// S3 prerequisites: value provenance (Forms.written) and the polar printer with the source edit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { check, edit, type Form, type Forms, printPolar } from '../src/phylomorph/landfall/form/index.ts';
import { lex } from '../src/phylomorph/landfall/form/lex.ts';

const source = readFileSync('src/phylomorph/landfall/v8.form', 'utf8');
const forms = check(source).forms as Forms;

function anchors(fs: Forms): Form[] {
  const out: Form[] = [];
  fs.walk((f) => {
    if (fs.kind(f) === 'anchor') out.push(f);
  });
  return out;
}

test('every polar literal in v8.form prints and lexes back to an equal literal', () => {
  let n = 0;
  for (const t of lex(source)) {
    if (t.k !== 'polar') continue;
    n++;
    const back = lex(printPolar(t))[0];
    assert.equal(back?.k, 'polar');
    if (back?.k === 'polar')
      assert.deepEqual([back.bearing, back.distance, back.elevation], [t.bearing, t.distance, t.elevation]);
  }
  assert.ok(n > 50, `expected many polar literals, found ${n}`);
});

test('printPolar keeps the source spelling', () => {
  for (const s of ['@*/0m..50km/*', '@NNE.06666667/8979.088m/2914.743m', '@NNW..E/3.5km..30km/*', '@W/55m']) {
    const t = lex(s)[0];
    assert.equal(t?.k, 'polar');
    if (t?.k === 'polar') assert.equal(printPolar(t), s);
  }
});

test('written: a literal found through atDatum, or none with a reason', () => {
  const a = anchors(forms)[0] as Form;
  const w = forms.written(a, 'where');
  assert.ok('span' in w, JSON.stringify(w));
  if ('span' in w) {
    assert.equal(w.literal, 'polar');
    assert.deepEqual(w.via, ['atDatum']);
    assert.equal(w.inherited, false);
    assert.equal(w.adds?.length, 1);
    assert.equal(w.adds?.[0]?.to, 'elevation');
    assert.equal(source.slice(w.adds?.[0]?.by.start, w.adds?.[0]?.by.end), 'seaHeight');
    assert.match(source.slice(w.span.start, w.span.end), /^@S\.35420491\/50487\.622m\/0m$/);
  }
  const none = forms.written(a, 'nonexistent');
  assert.ok('none' in none);
});

test('moving one anchor by print + edit re-checks clean and moves only that anchor', () => {
  const a = anchors(forms)[3] as Form;
  const w = forms.written(a, 'where');
  assert.ok('span' in w);
  if (!('span' in w)) return;
  const lit = lex(source.slice(w.span.start, w.span.end))[0];
  assert.equal(lit?.k, 'polar');
  if (lit?.k !== 'polar') return;
  const next = edit(source, w.span, printPolar({ ...lit, distance: { lo: 2500, hi: 2500 } }));
  const r2 = check(next);
  assert.deepEqual(
    r2.diagnostics.filter((d) => d.severity === 'error'),
    [],
  );
  const wheres = (fs: Forms) => anchors(fs).map((f) => JSON.stringify(fs.get(f, 'where').value));
  const before = wheres(forms);
  const after = wheres(r2.forms as Forms);
  assert.equal(before.length, after.length);
  assert.deepEqual(
    before.flatMap((b, i) => (b === after[i] ? [] : [i])),
    [3],
  );
});

test('edit refuses a span outside the source', () => {
  assert.throws(() => edit('abc', { start: 2, end: 9 }, 'x'), /outside the source/);
});

test('written: a call that does not declare its position gives none', () => {
  const src = `let s = form {
  part a = anchor { where = contains(@N/5m/0m, @N/5m); }
  part b = anchor { where = expand(@N/5m/0m, 5m); }
}
s`;
  const r = check(src, { eager: false });
  assert.deepEqual(
    r.diagnostics.filter((d) => d.severity === 'error'),
    [],
  );
  const fs = r.forms as Forms;
  for (const n of ['a', 'b']) {
    const f = fs.parts(fs.root).find((p) => p.name.endsWith(`.${n}`));
    assert.ok(f, `part ${n}`);
    const w = fs.written(f as Form, 'where');
    assert.ok('none' in w, JSON.stringify(w));
    assert.match((w as { none: string }).none, /does not say where its position comes from/);
  }
});
