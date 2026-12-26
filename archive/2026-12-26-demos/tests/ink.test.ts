// The ink core's pure parts (src/ink): the field, places, hit tests, the primitives and verbs (mass conserved, still forms),
// the name rule, the size rule, light (continuous in the light's place), one space, the movers.
import assert from 'node:assert/strict';
import test from 'node:test';
import { released, sampleMesh } from '../src/ink/divide.ts';
import {
  type Drop,
  drop,
  fromRadius,
  given,
  halfWidthOf,
  radiusFor,
  radiusOf,
  STROKE_SPACING,
  spaced,
  stroke,
  totalMass,
} from '../src/ink/drops.ts';
import { CUT, coverage, fieldAt, HI, LO, shareAt, strips, thickness } from '../src/ink/field.ts';
import { onInk, onTriangles, pick } from '../src/ink/hit.ts';
import {
  ambientShadow,
  falloff,
  forward,
  inkLit,
  lightness,
  normalOf,
  shadowShift,
  tint,
  toward,
} from '../src/ink/light.ts';
import {
  coloursOf,
  drawnOf,
  dropColour,
  hex,
  type Material,
  palettes,
  saysDrawn,
  styles,
  surfaceOf,
} from '../src/ink/material.ts';
import { bell, breath, cycle, span } from '../src/ink/movers.ts';
import { FLOOR_PX, fitName } from '../src/ink/name.ts';
import { noise } from '../src/ink/number.ts';
import { measure, PAGE, partFrame } from '../src/ink/places.ts';
import { emit, join, lock, move, split } from '../src/ink/primitives.ts';
import { budget, detail } from '../src/ink/size.ts';
import { cue, liftScale, project, scaleAt, type Zoom } from '../src/ink/space.ts';
import { approach, effectOf, interactionOf, RATE, REST, type States } from '../src/ink/states.ts';
import { spring } from '../src/ink/time.ts';
import { bloom, divide, gather, lay, lean, soak, swell, turn } from '../src/ink/verbs.ts';

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;
const moving = { still: false };
const still = { still: true };

test('the field: a drop is ink to about its radius, and nothing far away', () => {
  const d = drop(0, 0, 100); // radius 10
  assert.ok(coverage(fieldAt([d], 0, 0)) === 1, 'full at its centre');
  assert.ok(coverage(fieldAt([d], 8, 0)) > 0.5, 'ink inside its radius');
  assert.ok(coverage(fieldAt([d], 13, 0)) < 0.5, 'not ink well past it');
  assert.equal(shareAt(d, 10 * CUT + 1, 0), 0, 'nothing past its cut');
  assert.ok(LO < 1 && HI > 1, 'the soft edge straddles one');
});

test('the field: drops near each other run together; far apart they do not', () => {
  const pair = (gap: number) => [drop(-gap / 2, 0, 64), drop(gap / 2, 0, 64)];
  assert.ok(onInk(pair(14), 0, 0), 'close drops bridge between them');
  assert.ok(!onInk(pair(40), 0, 0), 'far drops leave a gap');
});

test('thickness is 0 at the edge and grows inward, never past 1', () => {
  assert.equal(thickness(1), 0);
  assert.equal(thickness(0.5), 0);
  let last = 0;
  for (let F = 1; F < 100; F *= 1.3) {
    const t = thickness(F);
    assert.ok(t >= last && t < 1);
    last = t;
  }
});

/** How far a stroke's ink reaches from its path across x = at, toward +y (where its coverage is half). */
const reachAt = (ds: readonly Drop[], at: number, cx = 0, cy = 0, dir = 1): number => {
  let lo = 0;
  let hi = 400;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (coverage(fieldAt(ds, at + cx, cy + dir * m)) >= 0.5) lo = m;
    else hi = m;
  }
  return lo;
};
const line = (L: number): [number, number][] => [
  [0, 0],
  [L, 0],
];

test('a stroke draws its profile: the ink reaches as far from the path as the profile says', () => {
  for (const w of [0.6, 1, 2, 4, 10, 40]) {
    const L = Math.max(200, w * 30);
    const got = reachAt(
      stroke(line(L), () => w),
      L / 2,
    );
    assert.ok(Math.abs(got - w) <= Math.max(0.02 * w, 0.03), `half-width ${w}: drew ${got.toFixed(3)}`);
  }
  const ds = stroke(line(100), (s) => 2 + 6 * s);
  assert.ok(ds.length > 10);
  assert.ok(onInk(ds, 50, 4) && !onInk(ds, 50, 9), 'the row fills its profile and no more');
});

test('the width a run of drops draws rises with their radius everywhere, so a profile has one radius', () => {
  let was = 0;
  for (let r = 0.06; r < 12; r *= 1.07) {
    const w = halfWidthOf(r);
    assert.ok(w > was, `rises at r = ${r.toFixed(3)}`);
    assert.ok(near(radiusFor(w), r, 1e-9 + r * 1e-9), 'radiusFor is its inverse');
    was = w;
  }
});

test('fromRadius keeps a stroke given as radii exactly as it was drawn', () => {
  const ds = stroke(
    line(100),
    fromRadius((s) => 2 + 6 * s),
  );
  assert.ok(near(radiusOf(ds[0] ?? drop(0, 0, 0)), 2, 1e-6), "starts at the profile's radius");
  assert.ok(Math.abs(radiusOf(ds[ds.length - 1] ?? drop(0, 0, 0)) - 8) < 0.5, 'ends near it');
});

test('a stroke with two sides reaches as far as each says, to its left and to its right', () => {
  // the path runs toward +x, so its left is toward −y (up the page)
  const ds = stroke(line(300), { left: () => 12, right: () => 4 });
  const left = reachAt(ds, 150, 0, 0, -1);
  const right = reachAt(ds, 150, 0, 0, 1);
  assert.ok(
    Math.abs(left - 12) < 0.3 && Math.abs(right - 4) < 0.3,
    `left ${left.toFixed(2)}, right ${right.toFixed(2)}`,
  );
  const none = stroke(line(300), { left: () => 6, right: () => -3 });
  assert.ok(reachAt(none, 150, 0, 0, 1) < 0.3, 'a side below zero is zero');
});

test('spaced places and given outlines', () => {
  const pts = spaced(
    [
      [
        [0, 0],
        [10, 0],
      ],
      [
        [0, 5],
        [10, 5],
      ],
    ],
    10,
  );
  assert.equal(pts.length, 10);
  assert.ok(near(pts[0]?.[0] ?? -1, 1), 'half a step in');
  const g = given(pts, 4);
  assert.equal(totalMass(g), 40);
});

test('places are measured on the thing: on a drop, on a stroke, on its box, on a triangle', () => {
  const d = drop(10, 20, 25);
  assert.deepEqual(measure([d], { drop: 0, angle: 0, share: 1 }), [15, 20]);
  const ds = stroke(
    [
      [0, 0],
      [100, 0],
    ],
    fromRadius(() => 4),
  );
  const a = measure(ds, { along: 0.5, across: 1 });
  assert.ok(Math.abs(a[0] - 50) < 2 && Math.abs(a[1] - 4) < 0.01, `half along, at its edge: ${a}`);
  assert.deepEqual(measure([drop(0, 0, 1), drop(10, 10, 1)], { box: [0.5, 0.5] }), [5, 5]);
  const tri = [drop(0, 0, 1), drop(10, 0, 1), drop(0, 10, 1)];
  assert.deepEqual(measure(tri, { tri: 0, weights: [0.5, 0.5, 0] }, [0, 1, 2]), [5, 0]);
});

test('a part goes wherever its whole goes', () => {
  const whole = partFrame(PAGE, [100, 50], 2);
  const part = partFrame(whole, [10, 0]);
  assert.deepEqual([part.x, part.y, part.s], [120, 50, 2]);
});

test('hit tests: on what is drawn, nearer first, with a tolerance to the nearest edge', () => {
  assert.deepEqual(
    onTriangles(
      [
        [0, 0],
        [10, 0],
        [0, 10],
      ],
      [0, 1, 2],
      2,
      2,
    )?.tri,
    0,
  );
  assert.equal(
    onTriangles(
      [
        [0, 0],
        [10, 0],
        [0, 10],
      ],
      [0, 1, 2],
      9,
      9,
    ),
    null,
  );
  const far = { item: 'far', depth: 0, order: 0, under: (x: number) => x < 50 };
  const nearT = { item: 'near', depth: 1, order: 0, under: (x: number) => x < 20 };
  assert.equal(pick([far, nearT], 10, 0), 'near');
  assert.equal(pick([far, nearT], 30, 0), 'far');
  assert.equal(pick([far, nearT], 55, 0), null);
  assert.equal(pick([far, nearT], 55, 0, 8), 'far');
});

test('split and join keep the mass; join is at the centre of mass', () => {
  const d = drop(0, 0, 90, { warmth: 0.5 });
  const parts = split(d, 9);
  assert.equal(parts.length, 9);
  assert.ok(near(totalMass(parts), 90));
  const j = join([drop(0, 0, 30), drop(10, 0, 10)]);
  assert.ok(near(j.mass, 40) && near(j.x, 2.5));
});

test('move: only with matching counts; from where it is to its place; staggered; its still form fades in place', () => {
  const ds = [drop(0, 0, 1), drop(0, 0, 1), drop(0, 0, 1)];
  const to: [number, number][] = [
    [10, 0],
    [20, 0],
    [30, 0],
  ];
  assert.throws(() => move(ds, to.slice(1), 0.5, moving));
  assert.deepEqual(
    move(ds, to, 0, moving).map((d) => d.x),
    [0, 0, 0],
  );
  assert.deepEqual(
    move(ds, to, 1, moving).map((d) => d.x),
    [10, 20, 30],
  );
  const mid = move(ds, to, 0.4, moving, 0.5);
  assert.ok((mid[0]?.x ?? 0) / 10 > (mid[2]?.x ?? 0) / 30, 'the first leads');
  const s = move(ds, to, 0.25, still);
  assert.equal(s.length, 6, 'both forms are there');
  assert.ok(
    s.every((d) => d.x === 0 || to.some((p) => p[0] === d.x)),
    'nothing travels',
  );
  assert.ok(
    near(
      s.reduce((a, d) => a + d.weight, 0),
      3,
    ),
    'the weight is shared between them',
  );
});

test('the verbs: divide and gather keep the mass; lay and soak are where ink enters and leaves', () => {
  const d = drop(0, 0, 100);
  const to = spaced(
    [
      [
        [0, 0],
        [100, 0],
      ],
    ],
    10,
  );
  const parts = divide(d, to, 0.6, moving);
  assert.equal(parts.length, 10);
  assert.ok(near(totalMass(parts), 100));
  const back = gather(parts, [0, 0], 1, moving);
  assert.equal(back.length, 1);
  assert.ok(near(totalMass(back), 100));
  assert.ok(near(totalMass(lay(parts, 0)), 0) && near(totalMass(lay(parts, 1)), 100));
  assert.ok(near(totalMass(soak(parts, 1)), 0));
  assert.deepEqual(swell([d], 1, 0.1, [0, 0], still), [d], 'a swell is held when still');
  const swelled = swell([drop(10, 0, 100)], 1, 0.1, [0, 0], moving)[0];
  assert.ok(near(swelled?.mass ?? 0, 121) && near(swelled?.x ?? 0, 11), 'a swell grows mass and places together');
  assert.deepEqual(turn([drop(1, 0, 1)], [0, 0], 0.25, still)[0]?.x, 1);
  assert.ok(near(turn([drop(1, 0, 1)], [0, 0], 0.25, moving)[0]?.y ?? 0, 1), 'turn: k is a share of a whole turn');
  const leant = (f: { still: boolean }) => lean([drop(0, 0, 1)], [10, 0], 2, () => 0.5, f)[0]?.x;
  assert.equal(leant(still), 0, 'a lean is held when still');
  assert.ok(near(leant(moving) ?? 0, 5), 'a lean takes k in 0..1');
  const b = (k: number, f: { still: boolean }) => bloom(drop(0, 0, 4), k, f);
  assert.ok(b(0.5, moving).radius > b(0, moving).radius && b(1, moving).strength === 0, 'a bloom widens and dies away');
  assert.equal(b(0.2, still).radius, b(0.8, still).radius, 'still, a bloom glows in place');
  const warm = { ...drop(0, 0, 4), warmth: 1 };
  assert.ok(
    emit(warm, 1).strength > emit(warm, 0).strength && emit(drop(0, 0, 4), 1).strength === 0,
    'only warm ink gives light',
  );
});

test('lock draws one phase to another the short way round', () => {
  assert.ok(near(lock(0.05, 0.95, 1), 0.95));
  assert.ok(near(lock(0.05, 0.95, 0.5), 0), 'phases are shares of a turn, and lock goes the short way');
});

test('the name rule: shrinks to fit, down to 11 px times the text setting, with a margin', () => {
  const fit = (room: number, named: boolean, text = 1) => fitName({ perPx: 5, room, text, most: 20, named });
  assert.equal(fit(1000, false).px, 20, 'no larger than its most');
  assert.equal(fit(70, false).px, 14);
  assert.ok(fit(70, false).named);
  assert.ok(!fit(50, false).named, 'below the floor: not named, not a button');
  assert.ok(!fit(57, false).named && fit(57, true).named, 'inside the margin, it stays as it was');
  assert.ok(!fit(70, false, 1.5).named, 'a larger text setting raises the floor');
  assert.equal(fit(10, true).px, FLOOR_PX, 'never set below the floor');
});

test('the size rule: detail shows by size, with a margin; under a budget the far rungs go first, indicators last', () => {
  const list = [
    { name: 'veins', from: 40, rung: 4, cost: 2 },
    { name: 'stars', from: 10, rung: 5, cost: 1 },
    { name: 'nail', from: 60, rung: 1, cost: 1 },
  ];
  const at30 = detail(list, 30);
  assert.equal(at30.get('veins'), 0);
  assert.equal(at30.get('stars'), 1);
  assert.ok((detail(list, 40).get('veins') ?? 0) > 0 && (detail(list, 40).get('veins') ?? 1) < 1, 'fading across it');
  const tight = detail(list, 100, { budget: 2 });
  assert.equal(tight.get('stars'), 0, 'the farthest rung gives way first');
  assert.equal(tight.get('nail'), 1);
  const gone = budget(
    [
      { id: 'ring', steps: [{ name: 'tick', from: 10, rung: 5, cost: 1 }], indicator: true },
      { id: 'hand', steps: [{ name: 'nail', from: 10, rung: 1, cost: 1 }], indicator: false },
    ],
    1,
  );
  assert.deepEqual([...gone], ['hand/nail'], "an indicator's steps go last, whatever its rung");
});

test('light: a light only adds: the side toward it gains, the side away gains nothing', () => {
  const L = toward({ x: -100, y: 0, depth: 2, radius: 1000, strength: 1, sign: 1 }, 0, 0, 1);
  const lit = inkLit(normalOf(0.01, 0), L, 1, 0.5).lit; // a gentle slope rising to the right: faces left, toward the light
  const away = inkLit(normalOf(-0.01, 0), L, 1, 0.5).lit;
  assert.ok(lit > 0 && away >= 0 && away < lit);
});

test("light: through ink by distance travelled inside, and every answer continuous in the light's place", () => {
  const at = (lx: number, ld: number, t = 0.2) =>
    inkLit(
      normalOf(0.02, 0.01),
      toward({ x: lx, y: -40, depth: ld, radius: 1000, strength: 1, sign: 1 }, 0, 0, 1),
      1,
      t,
    );
  assert.ok(at(0, 3).through > 0.95, 'from in front, light enters where it falls');
  assert.ok(at(0, -1).through > 0.2, 'thin ink glows with the light behind');
  assert.ok(at(0, -1, 0.2).through > at(0, -1, 1).through, 'thicker, dimmer');
  // continuous: the largest change between neighbouring places of the light shrinks with the step (a switch would not)
  const worst = (h: number): number => {
    let w = 0;
    for (let d = 3; d > -1; d -= h / 200) {
      const a = at(30, d);
      const b = at(30, d - h / 200);
      w = Math.max(w, Math.abs(a.lit - b.lit), Math.abs(a.through - b.through));
    }
    for (let x = -300; x < 300; x += h) {
      const a = at(x, 1);
      const b = at(x + h, 1);
      w = Math.max(w, Math.abs(a.lit - b.lit), Math.abs(a.through - b.through));
    }
    return w;
  };
  const coarse = worst(2);
  const fine = worst(0.25);
  assert.ok(fine < coarse / 4 && fine < 0.02, `no step as the light moves (${coarse} at 2 px, ${fine} at 0.25 px)`);
});

test('light has no edge: its fade is 1 at its centre, 0 at its radius, and continuous between', () => {
  assert.equal(falloff(0), 1);
  assert.equal(falloff(1), 0);
  assert.ok(near(falloff(0.3 - 1e-9), falloff(0.3), 1e-6));
  for (let u = 0; u < 1; u += 0.01) assert.ok(falloff(u + 0.01) <= falloff(u));
});

test('one space: a zoom moves its target to the centre; nearer grows more; far ink fades', () => {
  const zm: Zoom = { target: [100, 100], depth: 1, centre: [200, 150], Z: 3, k: 0 };
  assert.deepEqual(project(zm, [120, 100], 1), [120, 100], 'no zoom at 0');
  const z1 = { ...zm, k: 1 };
  assert.deepEqual(project(z1, [100, 100], 1), [200, 150]);
  assert.ok(near(scaleAt(z1, 1), 3));
  assert.ok(scaleAt(z1, 2) > scaleAt(z1, 1) && scaleAt(z1, 0) < scaleAt(z1, 1));
  assert.equal(cue(0, 0).fade, 0);
  assert.ok(cue(-2, 0).fade > cue(-1, 0).fade && cue(-1, 0).fade > 0);
});

test('movers are 0..1; a breath swells in, holds, and empties out', () => {
  const b = breath({ inMs: 4000, outMs: 6000, holdMs: 1000 });
  for (let t = -5000; t < 40000; t += 137)
    for (const m of [b.expansion, b.phase, b.inhale, b.exhale, cycle(3000), span(0, 1000), bell([0, 9000], 2000)]) {
      const v = m(t);
      assert.ok(v >= 0 && v <= 1, `${v} at ${t}`);
    }
  assert.equal(b.expansion(0), 0);
  assert.ok(near(b.expansion(4500), 1));
  assert.equal(b.exhale(3000), 0);
  assert.ok(near(b.exhale(8000), 0.5));
  assert.equal(b.count(10999), 0);
  assert.equal(b.count(11000), 1);
  assert.equal(bell([1000], 2000)(1000), 1);
  assert.equal(bell([1000], 2000)(999), 0);
});

test('a spring overshoots only on a picture, never on an indicator', () => {
  let pic = 0;
  let ind = 0;
  for (let x = 0; x < 3; x += 0.01) {
    pic = Math.max(pic, spring(x));
    ind = Math.max(ind, spring(x, { indicator: true }));
  }
  assert.ok(pic > 1 && ind <= 1);
});

test('one number: noise is the same for the same number, channel and time', () => {
  assert.equal(noise(4127, 'glint', 1234, 500), noise(4127, 'glint', 1234, 500));
  assert.notEqual(noise(4127, 'glint', 1234, 500), noise(4128, 'glint', 1234, 500));
});

test("a drop's colour is its material's, warmed and greyed", () => {
  const p = coloursOf(palettes.gilded, false);
  assert.deepEqual(dropColour(p.ink, p, 0, 0), p.ink);
  assert.deepEqual(dropColour(p.ink, p, 1, 0), p.gold, 'ink warms toward its gold');
  assert.deepEqual(dropColour(p.ink, p, 0, 1), p.lost);
});

test('a shadow falls away from the light, farther as the gap of depth grows, and no farther than its cap', () => {
  const L: [number, number, number] = [0.6, 0, 0.8];
  const [x1] = shadowShift(L, 1);
  const [x3] = shadowShift(L, 3);
  assert.ok(x1 < 0 && x3 < x1, 'away from the light, and farther with the gap');
  assert.ok(shadowShift([1, 0, 0], 100)[0] >= -28, 'capped');
});

test('answers: attention (hover, focus, press) in light, selected in place, and the two combine', () => {
  const at = (o: Partial<States>) => effectOf({ ...REST, ...o });
  const rest = at({});
  const hover = at({ hover: 1 });
  const focus = at({ focus: 1 });
  const selected = at({ selected: 1 });
  const both = at({ selected: 1, hover: 1 });
  const press = at({ press: 1 });
  assert.deepEqual(rest, { lift: 0, bright: 0, halo: 0 }, 'at rest nothing changes');
  assert.ok(near(hover.halo * 2, focus.halo) && near(hover.lift * 2, focus.lift), 'hover is focus at half strength');
  assert.equal(selected.halo, 0, 'selected has no halo: it is lifted');
  assert.ok(selected.lift > focus.lift, 'selected is held nearer than focus lifts');
  assert.ok(
    both.lift > selected.lift && both.halo === hover.halo,
    'hover on a selected thing: nearer still, with a halo',
  );
  assert.ok(press.bright > focus.bright && press.bright <= 1, 'press is the brightest');
  const all = [rest, hover, focus, selected, both, press].map((x) => JSON.stringify(x));
  assert.equal(new Set(all).size, 6, 'the six states differ');
  assert.equal(interactionOf({ hover: 1, focus: 1, press: 0 }), 1, 'sources take the strongest, not a sum');
  assert.ok(liftScale(1) > 1 && liftScale(0) === 1, 'held nearer is drawn a little larger at rest');
});

test('answers ease at one rate toward their value; with reduced motion they jump', () => {
  let x = 0;
  const seen: number[] = [];
  for (let i = 0; i < 60; i++) {
    x = approach(x, 1, 1 / 60, false);
    seen.push(x);
  }
  assert.ok(
    seen.every((v, i) => i === 0 || v >= (seen[i - 1] ?? 0)),
    'never turns back',
  );
  assert.ok(seen[0] !== undefined && seen[0] > 0 && seen[0] < 0.5, 'eases, not a jump');
  assert.equal(seen.at(-1), 1, 'arrives');
  assert.ok(near(approach(0, 1, 1 / 60, false), RATE / 60), `at ${RATE} per second`);
  assert.equal(approach(0, 1, 1 / 60, true), 1, 'still: straight to its value');
  assert.equal(approach(0.3, 0, 0, false), 0, 'a frame drawn at one time is at its value');
});

test('colour: an uncoloured thing flips with the ground; a coloured thing keeps its colour on both', () => {
  const uncoloured: Material = {};
  const skin: Material = { colour: hex('#5a3a28') };
  const c = (night: boolean) => coloursOf(palettes.gilded, night);
  const ink = (m: Material, night: boolean) => dropColour(surfaceOf(m, c(night)), c(night), 0, 0);
  assert.notDeepEqual(ink(uncoloured, false), ink(uncoloured, true), 'uncoloured ink is contrast, so it flips');
  assert.deepEqual(ink(skin, false), ink(skin, true), 'a coloured thing is its colour by day and by night');
});

test("a glow keeps its thing's hue: the tint is lighter, the same hue", () => {
  const umber: [number, number, number] = [0.35, 0.23, 0.16];
  const t = tint(umber);
  assert.ok(lightness(t) > lightness(umber), 'lighter');
  assert.ok(t[0] > t[1] && t[1] > t[2], 'the same order of channels: the same hue, never cream');
  assert.ok(near(t[0], 1), 'at full value');
});

test('the ambient shadow of a lift: none at rest, stronger, farther and softer as the lift grows, held past a lift of 1', () => {
  assert.equal(ambientShadow(0).strength, 0);
  const a = ambientShadow(0.5);
  const b = ambientShadow(1);
  assert.ok(b.strength > a.strength && b.offset > a.offset && b.blur > a.blur);
  assert.deepEqual(ambientShadow(2), b);
});

test('how a thing is drawn: the empty material is the Ink style, and each style says only its own axes', () => {
  assert.deepEqual(drawnOf({}), {
    opacity: 1,
    outline: 0,
    translucency: 0,
    glow: 0,
    merge: 1,
    sheen: 0,
    relief: 0,
    pattern: [],
    tint: null,
  });
  assert.deepEqual(drawnOf(styles.ink), drawnOf({}));
  assert.deepEqual(drawnOf(styles.outline), { ...drawnOf({}), opacity: 0, outline: 1 });
  assert.ok(drawnOf(styles.transparent).opacity < 1 && drawnOf(styles.transparent).outline === 1);
  assert.equal(drawnOf(styles.glow).glow, 1);
  const green = hex('#3f7a34');
  assert.deepEqual(drawnOf({ colour: green, ...styles.glow }), drawnOf(styles.glow), 'colour is its own axis');
  assert.ok(
    !saysDrawn({ colour: green }) && saysDrawn({ colour: green, glow: 0.5 }),
    'a grown part may carry only a colour',
  );
  const opaque = Object.entries(styles).filter(([, m]) => drawnOf(m).opacity >= 1);
  assert.deepEqual(
    opaque.map(([k]) => k),
    ['ink', 'silhouette', 'glow'],
    'only Outline and Transparent show what is behind',
  );
});

test('one context for many views: a scene is copied from the lower-left corner, the buffer only grows, the DPR fits', async () => {
  const { dprFit, grown, sourceOf } = await import('../src/ink/gl.ts');
  // WebGL's rows run up: a 300 × 200 picture in a hidden canvas 900 px tall starts 700 px down
  assert.deepEqual(sourceOf(300, 200, 900), [0, 700, 300, 200]);
  assert.deepEqual(sourceOf(300, 900, 900), [0, 0, 300, 900]);
  assert.equal(grown(800, 600), 800);
  assert.equal(grown(800, 1200), 1200);
  assert.equal(dprFit(400, 300, 3, 16384), 3);
  // a scene too large for the GPU's largest viewport draws at a lower DPR
  assert.equal(dprFit(8192, 300, 3, 16384), 2);
});

test('the mesh path: a close run of drops is drawn as its strip, which matches the drops summed', async () => {
  const { pieceAt, JOIN, TAPER } = await import('../src/ink/field.ts');
  type D = ReturnType<typeof drop>;
  const summed = (ds: D[], x: number, y: number): number => ds.reduce((a, d) => a + shareAt(d, x, y), 0);
  const strip = (ds: D[], x: number, y: number): number => fieldAt(ds, x, y).F;
  // where the field passes 1 going out from (x, y) along (dx, dy)
  const edge = (F: (x: number, y: number) => number, x: number, y: number, dx: number, dy: number, step: number) => {
    let t = 0;
    while (F(x + dx * t, y + dy * t) > 1) t += step;
    return t;
  };
  // a stroke, at its own spacing: side and tip within 1% of the summed drops
  const st = stroke(
    [
      [0, 0],
      [200, 0],
    ],
    fromRadius(() => 4),
  );
  assert.equal(strips(st).lone.length, 0);
  for (const [x, dx, dy] of [
    [100, 0, 1],
    [200, 1, 0],
  ] as const) {
    const a = edge((px, py) => summed(st, px, py), x, 0, dx, dy, 0.01);
    const b = edge((px, py) => strip(st, px, py), x, 0, dx, dy, 0.01);
    assert.ok(Math.abs(a - b) <= 0.01 * a, `edge ${a} against ${b}`);
  }
  // at the join limit: a row of drops just close enough to join; its tip moves by under 0.03 radii from the summed drops
  const r = 4;
  const row = Array.from({ length: 20 }, (_, i) => drop(i * 0.99 * JOIN * r, 0, r * r));
  assert.equal(strips(row).lone.length, 0);
  const end = 19 * 0.99 * JOIN * r;
  const tipA = edge((px, py) => summed(row, px, py), end, 0, 1, 0, 0.001);
  const tipB = edge((px, py) => strip(row, px, py), end, 0, 1, 0, 0.001);
  assert.ok(Math.abs(tipA - tipB) < 0.03 * r, `tip ${tipA} against ${tipB}`);
  const sideA = edge((px, py) => summed(row, px, py), end / 2, 0, 0, 1, 0.001);
  const sideB = edge((px, py) => strip(row, px, py), end / 2, 0, 0, 1, 0.001);
  assert.ok(Math.abs(sideA - sideB) < 0.01 * r, `side ${sideA} against ${sideB}`);
  // at the taper limit, radii alternating by TAPER at the join limit (the worst a run can be): its side within 1%
  const lo = r / TAPER;
  const alt = Array.from({ length: 30 }, (_, i) => drop(i * 0.999 * JOIN * lo, 0, (i % 2 ? lo * 1.0001 : r) ** 2));
  assert.equal(strips(alt).lone.length, 0);
  const midAlt = 15 * 0.999 * JOIN * lo;
  const altA = edge((px, py) => summed(alt, px, py), midAlt, 0, 0, 1, 0.001);
  const altB = edge((px, py) => strip(alt, px, py), midAlt, 0, 0, 1, 0.001);
  assert.ok(Math.abs(altA - altB) <= 0.01 * altA, `taper ${altA} against ${altB}`);
  // a drop moved in place, or one added: the field reads the drops as they are now
  const moved = stroke(
    [
      [0, 0],
      [40, 0],
    ],
    fromRadius(() => 3),
  );
  const before = strip(moved, 20, 10);
  (moved[10] as D).y = 30;
  moved.push(drop(20, 14, 9));
  assert.notEqual(strip(moved, 20, 10), before);
  assert.ok(Math.abs(strip(moved, 20, 10) - summed(moved, 20, 10)) < 0.02 * summed(moved, 20, 10));
  // a strip weighs what its drops weigh: its mass per length integrated along its pieces
  const pet = stroke(
    [
      [0, 0],
      [40, 10],
      [80, 0],
    ],
    fromRadius((t) => 6 * Math.sin(Math.PI * t) + 0.3),
  );
  const { pieces } = strips(pet);
  const len = (p: (typeof pieces)[number]) => Math.hypot(p.bx - p.ax, p.by - p.ay);
  const held = pieces.reduce((a, p) => a + ((p.ma + p.mb) / 2) * len(p), 0);
  assert.ok(Math.abs(held - totalMass(pet)) < 0.02 * totalMass(pet), `held ${held} of ${totalMass(pet)}`);
  // no seam: near its edge the petal's strip is within 2% of its drops summed, and changes smoothly along it
  let worst = 0;
  let jump = 0;
  let prev = Number.NaN;
  for (let x = 2; x < 78; x += 0.05) {
    const y = 2 + x * (x < 40 ? 0.25 : (80 - x) * 0.00625);
    const a = summed(pet, x, y + 14);
    const b = pieces.reduce((s, p) => s + pieceAt(p, x, y + 14).v, 0);
    if (a > 0.5 && a < 2) worst = Math.max(worst, Math.abs(a - b) / a);
    if (!Number.isNaN(prev)) jump = Math.max(jump, Math.abs(b - prev));
    prev = b;
  }
  assert.ok(worst < 0.02, `worst ${worst}`);
  assert.ok(jump < 0.05, `largest step ${jump}`);
});

test('a thing keeps its strips while its drops do not change, and never a stale one', async () => {
  const { keptStrips } = await import('../src/ink/field.ts');
  const key = {};
  const laid = (dy: number, w = 1) =>
    stroke(
      [
        [0, dy],
        [60, dy],
      ],
      fromRadius(() => 3),
      { weight: w },
    );
  const a = keptStrips(key, laid(0));
  assert.equal(keptStrips(key, laid(0)), a, 'the same drops in a new array: kept');
  assert.notEqual(keptStrips(key, laid(0.001)), a, 'moved');
  assert.notEqual(keptStrips(key, laid(0, 0.9)), keptStrips(key, laid(0)), 'a value changed');
  const more = laid(0);
  more.push(drop(61, 0, 9));
  assert.notEqual(keptStrips(key, more), keptStrips(key, laid(0)), 'a drop added');
});

test('whole-form divide respects the bead budget, conserves mass and lands on this frame’s places', () => {
  const source = [drop(1, 2, 701), drop(14, 29, 0.1), drop(32, 8, 0.35)];
  const onto = [
    [20, 14],
    [45, 25],
    [17, 28],
  ] as const;
  const options = { number: 38, radius: 0.4, budget: 3, drift: () => [13, -17] as const, onto };
  assert.equal(divide(source, { ...options, amount: 0 }), source);
  for (const amount of [0.01, 0.4, 0.95, 1]) {
    const beads = divide(source, { ...options, amount });
    assert.ok(Math.abs(totalMass(beads) - totalMass(source)) < 1e-9);
    assert.ok(beads.length <= options.budget + source.length);
    assert.deepEqual(divide(source, { ...options, amount }), beads);
    const loose = divide(source, { ...options, amount, remainder: false });
    assert.ok(loose.length <= options.budget);
    assert.ok(Math.abs(totalMass(loose) - totalMass(source) * released(amount)) < 1e-9);
  }
  assert.deepEqual(divide(source, { ...options, amount: 0, remainder: false }), []);
  const landed = divide(source, { ...options, amount: 1 });
  assert.equal(landed.length, options.budget);
  assert.deepEqual(new Set(landed.map((d) => [d.x, d.y].join())), new Set(onto.map((p) => p.join())));
  assert.deepEqual(divide(source, { ...options, amount: 1, still: true }), landed);
  assert.equal(divide(source, { ...options, amount: 1, budget: 0 }), source);
});

test('a mesh divides its silhouette once, including where the surface folds over itself', () => {
  const pos = new Float32Array([0, 0, 1, 12, 0, 1, 12, 9, 1, 0, 9, 1, 0, 0, 0, 12, 0, 0, 12, 9, 0, 0, 9, 0]);
  const nrm = new Float32Array(pos.length);
  const front = sampleMesh({ pos, nrm, tri: new Uint16Array([0, 1, 2, 0, 2, 3]) });
  const folded = sampleMesh({ pos, nrm, tri: new Uint16Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]) });
  assert.ok(Math.abs(totalMass(front) * Math.PI - 108) < 1e-9);
  assert.deepEqual(folded, front);
});

test('a material merges as ink unless it says otherwise; its tint is its own hue unless given', () => {
  assert.equal(drawnOf({}).merge, 1);
  assert.equal(drawnOf({}).tint, null);
  assert.deepEqual(drawnOf({ merge: 0, tint: [148, 224, 66] }).tint, [148, 224, 66]);
  assert.ok(saysDrawn({ merge: 0 }) && saysDrawn({ tint: [1, 2, 3] }));
});

test('a hard edge follows a fast-widening stroke as one run; the field keeps its gentle taper', () => {
  // a leaf's blunt base: half-width √s, so its first drops widen far faster than the field's strips allow
  const ds = stroke(line(300), (s) => Math.max(0.05, 60 * Math.sqrt(s)));
  assert.ok(strips(ds).lone.length > 0, 'the field leaves the base as drops');
  assert.equal(strips(ds, true).lone.length, 0, 'a hard edge has none');
  // and the radius it reads back from a piece's mass per length is the stroke's own, at every size
  for (const w of [0.6, 2, 30]) {
    const r = radiusFor(w);
    const { pieces } = strips(
      stroke(line(200), () => w),
      true,
    );
    const mid = pieces[Math.floor(pieces.length / 2)] as (typeof pieces)[number];
    assert.ok(near(STROKE_SPACING * mid.ma, r, r * 0.02), `half-width ${w}`);
  }
});

test('drops gathering onto one another keep their field finite and their strips long enough to draw', () => {
  const d = (x: number, y: number) => ({ x, y, mass: 40, weight: 1, warmth: 0, grey: 0 });
  for (const gap of [0, 1e-9, 1e-5, 2e-4, 1e-3, 0.01, 0.1, 0.4]) {
    const ds = [d(300, 200), d(300 + gap, 200), d(300, 200 + gap), d(300 - gap, 200), d(300, 200 - gap)];
    const { pieces, lone } = strips(ds);
    // a piece shorter than the shader's 32-bit places can hold is noise: none is made
    for (const p of pieces) assert.ok(p.i === p.j || Math.hypot(p.bx - p.ax, p.by - p.ay) >= 0.19, `gap ${gap}`);
    assert.ok(pieces.length + lone.length > 0);
    for (const [x, y] of [
      [300, 200],
      [301, 200],
      [300, 205],
    ] as const) {
      const f = fieldAt(ds, x, y).F;
      assert.ok(Number.isFinite(f) && f > 0, `gap ${gap} at ${x},${y}`);
    }
  }
});

test('one rendering path: the inking pass reads the surface record, and asks the kind of surface only for its edge', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/ink/gl.ts', import.meta.url), 'utf8');
  const ink = src.slice(src.indexOf('const FS_INK'), src.indexOf('const FS_LIGHT'));
  assert.ok(!/uMesh/.test(ink) && !/uMesh/.test(src), 'no branch on a mesh, a stroke or a drop');
  // the one difference left is how a solid mesh's edge is read (step 3, one edge, removes it)
  assert.ok((ink.match(/uRaster>/g) ?? []).length <= 2, 'the kind of surface is asked for its edge only');
  // every way of drawing a surface writes all four channels of the record
  for (const fs of ['FS_FIELD', 'FS_PIECE', 'FS_MESH', 'FS_SURFACE']) {
    const at = src.indexOf(`const ${fs} =`);
    const body = src.slice(at, src.indexOf('`;', at));
    assert.ok(/o0=/.test(body) && /o1=/.test(body) && /o2=/.test(body) && /o3=/.test(body), `${fs} writes the record`);
  }
});

test('forward scattering: nothing extra from a light in front, the most from one straight behind, rising between', () => {
  assert.equal(forward(-1), 1);
  assert.ok(forward(1) > 2);
  let last = 0;
  for (let c = -1; c <= 1; c += 0.1) {
    const f = forward(c);
    assert.ok(f >= last);
    last = f;
  }
  assert.ok(forward(0.9) - 1 > 3 * (forward(0.3) - 1), 'a lobe: close to the light is far brighter than across');
});
