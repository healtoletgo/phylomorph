// biome-ignore-all lint/correctness/noUndeclaredVariables: it runs in the explorer's page, after the script that declares these
// Runs inside the Human Form explorer (docs/human-form/explorer.html), after its own script, and sends what the scene needs:
// the default body at rest, its rig, every labelled pose, and every route between two of them as the explorer plays it,
// sampled. It reads the explorer's own state (BODY, REST, POS, CLOTH, POSES, routes); it changes nothing the explorer keeps.
// Run by scripts/phylomorph-body.ts; the output is folded into docs/phylomorph/body.bin.
// the ages the body is baked at, in years: MakeHuman's key ages (baby 1, child 11, young 25, old 90) between which its blend is linear
const AGES = [1, 3, 6, 11, 16, 25, 45, 70, 90];
void (async () => {
  const log = (m) => fetch('/log', { method: 'POST', body: m });
  window.addEventListener('error', (e) => log(`error: ${e.message} @${e.lineno}`));
  await log('started');
  try {
    for (let n = 0; typeof ready === 'undefined' || !ready; n++) {
      if (n % 40 === 0) await log(`waiting: ${document.getElementById('loading')?.textContent ?? ''}`);
      await new Promise((r) => setTimeout(r, 50));
    }
    await log('ready');
    render = () => {};
    state.face = 'faceless';
    faceAmt = 0;
    faceTween = null;
    applyMorph();
    const FPS = 10;
    const keys = Object.keys(POSES).filter((k) => POSES[k].label);
    // a pose as the scene keeps it: the root's place, and each bone's turn in its parent's frame as fk left it (the shoulder's rhythm,
    // its helper and the face's bones included, so the scene's fk is plain)
    const take = () => {
      fk();
      const out = [WP[0][0], WP[0][1], WP[0][2]];
      for (let i = 0; i < NB; i++) {
        const p = BONES[i].parent;
        const q = p < 0 ? WQ[i] : qmul(qconj(WQ[p]), WQ[i]);
        out.push(q[0], q[1], q[2], q[3]);
      }
      return out;
    };
    const rows = { fingers: state.fingers, toes: state.toes, eyes: state.eyes, mouth: state.mouth };
    const settle = (k) => Object.assign(state, rows, POSES[k].rows || {});
    const poses = {};
    const clothFits = {};
    const skinFits = {};
    const restCloth = CLOTH.ok ? CLOTH.pos.slice() : null;
    const clothFit = () => {
      // Run the original wrap, bridges and clearance on this pose, then express the result as a rest-space move.
      CLOTH.settle = true;
      clothPose();
      const shown = new Float32Array(CLOTH.N * 3);
      const base = new Float32Array(shown.length);
      const turns = new Float32Array(CLOTH.N * 4);
      clothPosed(shown, turns);
      const spans = CLOTH.bTS.slice();
      CLOTH.bTS.fill(0);
      CLOTH.pos.set(restCloth);
      clothPosed(base, turns);
      CLOTH.bTS.set(spans);
      const fit = [];
      for (let v = 0; v < CLOTH.N; v++) {
        const i = v * 3;
        const q = turns.subarray(v * 4, v * 4 + 4);
        fit.push(...qrot(qconj(q), [shown[i] - base[i], shown[i + 1] - base[i + 1], shown[i + 2] - base[i + 2]]));
      }
      return fit;
    };
    state.layers.clothes = Boolean(restCloth);
    for (const k of keys) {
      settle(k);
      pose = clonePose(built(k).pose);
      poses[k] = take();
      applyCorrectives();
      if (POSC) {
        const points = [],
          moves = [];
        for (let v = 0; v < BODY.NBODY; v++) {
          const i = v * 3;
          const delta = [POSC[i] - POS[i], POSC[i + 1] - POS[i + 1], POSC[i + 2] - POS[i + 2]];
          if (delta.some((d) => Math.abs(d) >= 0.000005)) {
            points.push(v);
            moves.push(...delta);
          }
        }
        skinFits[k] = { points, moves };
      }
      if (restCloth) clothFits[k] = clothFit();
    }
    state.layers.clothes = false;
    // routes: from each pose to each other, the explorer's own route, played on a clock of our own
    let clock = 0;
    performance.now = () => clock;
    const routes = {};
    for (const a of keys)
      for (const b of keys) {
        if (a === b) continue;
        route = null;
        settle(a);
        state.poseName = a;
        pose = clonePose(built(a).pose);
        fk();
        clock += 1000;
        selectPose(b);
        const frames = [take()];
        for (let n = 0; route && n < 60 * FPS; n++) {
          clock += 1000 / FPS;
          routeStep(clock);
          frames.push(take());
        }
        routes[`${a}>${b}`] = frames;
        await log(`${a}>${b} ${frames.length}`);
      }
    const arr = (a) => Array.from(a);
    // The explorer's full natural in-breath in rest space, shared by the skin and the cloth over it.
    const breathAt = (v) => {
      const r = BREATH.row[v];
      if (r < 0) return [0, 0, 0];
      return [0, 1, 2].map((c) =>
        [0.315, 0.9, 0.72].reduce((d, w, p) => d + w * BREATH.scale[p] * BREATH.f[r * 36 + p * 6 + c], 0),
      );
    };
    const C = CLOTH.ok
      ? {
          pos: arr(restCloth),
          skin_i: arr(CLOTH.skin_i),
          skin_w: arr(CLOTH.skin_w),
          part: arr(CLOTH.part),
          tri: arr(CLOTH.tri),
          breath: Array.from(CLOTH.V).flatMap(breathAt),
          fits: clothFits,
          N: CLOTH.N,
        }
      : null;
    const out = {
      fps: FPS,
      bones: BONES.map((b) => b.name),
      parents: BONES.map((b) => b.parent),
      rest: REST.map((p) => p.slice()),
      tail: TAIL.map((p) => p.slice()),
      nbody: BODY.NBODY,
      pos: arr(POS.subarray(0, BODY.NBODY * 3)),
      skin_i: arr(BODY.skin_i.subarray(0, BODY.NBODY * 4)),
      skin_w: arr(BODY.skin_w.subarray(0, BODY.NBODY * 4)),
      part: arr(BODY.part.subarray(0, BODY.NBODY)),
      parts: BODY.H.parts,
      tri: arr(BODY.tri.subarray(0, BODY.NBT * 3)),
      breath: Array.from({ length: BODY.NBODY }, (_, i) => i).flatMap(breathAt),
      skinFits,
      cloth: C,
      labels: Object.fromEntries(keys.map((k) => [k, POSES[k].label])),
      poses,
      routes,
    };
    // the body at other ages, as the explorer's own age blend and joint fitting make them (the skin's places and the rig's joints)
    const years = state.body.age;
    out.ageDefault = years;
    out.ages = {};
    for (const y of AGES) {
      state.body.age = y;
      applyMorph();
      out.ages[y] = {
        pos: arr(POS.subarray(0, BODY.NBODY * 3)),
        rest: REST.flatMap((p) => p.slice()),
        tail: TAIL.flatMap((p) => p.slice()),
      };
    }
    state.body.age = years;
    applyMorph();
    await fetch('/out', { method: 'POST', body: JSON.stringify(out) });
    document.title = 'BAKED';
  } catch (e) {
    await fetch('/out', { method: 'POST', body: JSON.stringify({ error: String(e?.stack ?? e) }) });
  }
})();
