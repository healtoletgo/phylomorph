// The one water for Landfall: a shallow-water simulation (the pipe model, step.glsl) on a log-polar grid about the eye, 512 columns round by 256 rows out, from RMIN to the horizon (the rings' outer radius), in place of iWave's window and
// the analytic far waves' movement. The eye never moves (a new place rebuilds the world), so the grid is fixed to it and made once per place. The ground (the land's height and the `level` the water rests at, from the levels' `water`
// channel) is baked into the grid's cells once; the state is `depth` and the fluxes between cells; the surface the rings and the water's shading read is the output texture (height above the sea, velocity, depth) at `SIM_UNIT`.
// It stands where `terrain/sim.ts` stands (the mesh asks it the same things). Sources: the river's inflow at its head, the sea held at its level at the horizon with a long swell driven there, rapids stirred, calm damped, rocks walls.

import { frameBlock, R_MAX } from '../../terrain/frame.ts';
import { FULLSCREEN, locations, program } from '../../terrain/gl.ts';
import { note, problem } from '../../terrain/problems.ts';
import { SIM_UNIT, type Sim } from '../../terrain/sim.ts';
import { stepsDue } from '../../terrain/simcount.ts';
import type { Sources } from '../compile.ts';
import groundFrag from './ground.glsl';
import stepFrag from './step.glsl';

export const NI = 512; // columns round
export const NJ = 256; // rows out
export const RMIN = 6; // metres: inside it the water is dry (the analytic water takes it)
const HZ = 120;
const DL = Math.log(R_MAX / RMIN) / NJ;
const DT = (2 * Math.PI) / NI;
const U_F = SIM_UNIT + 1;
const U_G = SIM_UNIT + 2;
const SWELL = { amp: 0.25, period: 30, wavelength: 900, dir: [0.8, -0.6] };
type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

export function createWater() {
  let sources: Sources = { rapids: [], calm: [], obstacles: [], river: [] };
  const rebake: (() => void)[] = [];
  let lastOrg: [number, number] = [0, 0];
  const reads: { read: () => Float32Array | null; run: (s: number) => void }[] = [];
  const maker = (gl: WebGL2RenderingContext, levels: WebGLTexture[], terrainHead: string): Sim => {
    const head = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';
    const groundProg = program(gl, FULLSCREEN, terrainHead + groundFrag, 'water ground');
    const stepProg = program(gl, FULLSCREEN, head + stepFrag, 'water step');
    frameBlock(gl).attach(groundProg, 'water ground');
    const ug = locations(gl, groundProg);
    const us = locations(gl, stepProg);
    gl.useProgram(groundProg);
    gl.uniform1iv(
      ug('uL[0]'),
      levels.map((_, k) => k),
    );
    const vao = gl.createVertexArray();
    let ok = true;
    let st: [Target, Target] | null = null;
    let fl: Target | null = null;
    let ground: Target | null = null;
    let out: Target | null = null;
    let cur = 0;
    let groundDirty = true;
    let done: number | null = null;
    let steps = 0;
    let org: [number, number] = [0, 0];
    let ready = false;
    let inflow: [number, number, number] = [-1, -1, 0];

    const target = (): Target | null => {
      const tex = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!tex || !fbo) {
        problem('water: could not make a texture (the graphics context may be lost)');
        return null;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, NI, NJ);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.REPEAT],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (s !== gl.FRAMEBUFFER_COMPLETE) {
        problem(`water: a texture cannot be drawn to (framebuffer status 0x${s.toString(16)})`);
        return null;
      }
      return { tex, fbo };
    };
    const make = () => {
      if (!ok || st) return;
      const all = [target(), target(), target(), target(), target()];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (all.some((t) => !t)) {
        ok = false;
        note('water: float textures cannot be drawn to here, so the water is its analytic waves alone');
        return;
      }
      const [a, b, f, g, o] = all as Target[];
      st = [a as Target, b as Target];
      fl = f as Target;
      ground = g as Target;
      out = o as Target;
    };
    const quad = (t: Target, tex: [WebGLTexture, number][]) => {
      for (const [x, u] of tex) {
        gl.activeTexture(gl.TEXTURE0 + u);
        gl.bindTexture(gl.TEXTURE_2D, x);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const flat = (ds: { x: number; z: number; r: number }[], n: number) => {
      const a = new Float32Array(3 * n);
      ds.slice(0, n).forEach((d, i) => {
        a.set([d.x, d.z, d.r], 3 * i);
      });
      return a;
    };
    /** the river's head: the cell it stands in, and the flow that holds its first reach at its baked level (Manning's, over the first two sections) */
    const head0 = () => {
      const rv = sources.river;
      inflow = [-1, -1, 0];
      const a = rv[0];
      const b = rv[1];
      if (!a || !b) return;
      const rel = [a.x - org[0], a.z - org[1]];
      const r = Math.hypot(rel[0] as number, rel[1] as number);
      if (r < RMIN || r >= R_MAX) {
        note(
          `water: the river's head is ${Math.round(r)} m from the eye, outside the water's grid (${RMIN} m to ${R_MAX} m), so the river has no inflow`,
        );
        return;
      }
      let th = Math.atan2(rel[1] as number, rel[0] as number);
      if (th < 0) th += 2 * Math.PI;
      const slope = Math.max(0.0005, (a.level - b.level) / Math.max(1, Math.hypot(b.x - a.x, b.z - a.z)));
      const v = (Math.max(a.depth, 0.2) ** (2 / 3) * Math.sqrt(slope)) / 0.04;
      inflow = [Math.floor(th / DT), Math.floor(Math.log(r / RMIN) / DL), 2 * a.w * Math.max(a.depth, 0.2) * v];
    };
    const bakeGround = (centre: [number, number]) => {
      if (!ground || !st || !out || !fl) return;
      org = centre;
      lastOrg = centre;
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, NI, NJ);
      gl.useProgram(groundProg);
      levels.forEach((l, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, l);
      });
      gl.uniform2f(ug('uOrg'), org[0], org[1]);
      gl.uniform4f(ug('uP'), RMIN, DL, DT, 0);
      gl.uniform3fv(ug('uObs[0]'), flat(sources.obstacles, 8));
      gl.uniform1i(ug('uNObs'), Math.min(8, sources.obstacles.length));
      gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      head0();
      // the state at rest: depth = level - bed, no flux
      gl.useProgram(stepProg);
      setStatic();
      gl.uniform1i(us('uPass'), 3);
      for (const x of st)
        quad(x, [
          [ground.tex, SIM_UNIT],
          [ground.tex, U_F],
          [ground.tex, U_G],
        ]);
      cur = 0;
      steps = 0;
      done = null;
      groundDirty = false;
    };
    const setStatic = () => {
      gl.uniform1i(us('uS'), SIM_UNIT);
      gl.uniform1i(us('uF'), U_F);
      gl.uniform1i(us('uG'), U_G);
      gl.uniform4f(us('uP'), RMIN, DL, DT, 1 / HZ);
      gl.uniform2f(us('uOrg'), org[0], org[1]);
      gl.uniform3fv(us('uRap[0]'), flat(sources.rapids, 4));
      gl.uniform3fv(us('uCalm[0]'), flat(sources.calm, 4));
      gl.uniform2i(us('uNs'), Math.min(4, sources.rapids.length), Math.min(4, sources.calm.length));
      const k = (2 * Math.PI) / SWELL.wavelength;
      gl.uniform4f(us('uW'), SWELL.dir[0] as number, SWELL.dir[1] as number, R_MAX, 0);
      swellK = k;
    };
    let swellK = 0;
    const step = (n: number) => {
      if (!st || !fl || !ground || !out) return;
      gl.useProgram(stepProg);
      for (let i = 0; i < n; i++) {
        const t = steps / HZ;
        gl.uniform4f(us('uT'), t, 0, SWELL.amp, (2 * Math.PI) / SWELL.period);
        gl.uniform4f(us('uI'), inflow[0], inflow[1], inflow[2], swellK);
        const s = st[cur] as Target;
        gl.uniform1i(us('uPass'), 0);
        quad(fl, [
          [s.tex, SIM_UNIT],
          [ground.tex, U_F], // (the target's own unit holds something else, or the pass would read what it writes)
          [ground.tex, U_G],
        ]);
        gl.uniform1i(us('uPass'), 1);
        quad(st[1 - cur] as Target, [
          [s.tex, SIM_UNIT],
          [fl.tex, U_F],
          [ground.tex, U_G],
        ]);
        cur = 1 - cur;
        steps++;
      }
      gl.uniform4f(us('uT'), steps / HZ, 0, SWELL.amp, (2 * Math.PI) / SWELL.period);
      gl.uniform1i(us('uPass'), 2);
      quad(out, [
        [(st[cur] as Target).tex, SIM_UNIT],
        [ground.tex, U_G],
      ]);
      ready = true;
      gl.activeTexture(gl.TEXTURE0);
    };
    reads.push({
      /** the output texture's cells (height above the sea, velocity x, z, depth), NI by NJ */
      read() {
        if (!out) return null;
        const b = new Float32Array(NI * NJ * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
        gl.readPixels(0, 0, NI, NJ, gl.RGBA, gl.FLOAT, b);
        return b;
      },
      run(s: number) {
        step(Math.round(s * HZ));
      },
    });
    rebake.push(() => {
      groundDirty = true;
    });
    return {
      get ok() {
        return ok;
      },
      /** the river's highest level in the scene: the water stands that far above the sea */
      get top() {
        return Math.max(0, ...sources.river.map((c) => c.level), SWELL.amp);
      },
      window() {
        return null;
      },
      /** the grid: the eye's x, z, the inner radius, ln(outer/inner) */
      polar() {
        return ok && ready ? [org[0], org[1], RMIN, NJ * DL] : null;
      },
      get texture() {
        return out ? out.tex : null;
      },
      get steps() {
        return steps;
      },
      stats() {
        return null;
      },
      invalidate() {
        groundDirty = true;
      },
      setFlow() {},
      setSurge() {},
      advance(t: number, centre: [number, number]) {
        make();
        if (!ok || !st || !ground) return;
        if (groundDirty || centre[0] !== org[0] || centre[1] !== org[1]) bakeGround([centre[0], centre[1]]);
        const due = stepsDue(t, HZ, done);
        if (due.dropped > 0) note(`water: ${due.dropped} steps behind the clock were dropped (a long frame)`);
        done = due.done;
        step(Math.min(due.run, 4));
      },
    } as unknown as Sim;
  };
  return {
    maker,
    setScene(s: Sources) {
      sources = s;
      for (const f of rebake) f();
    },
    /** steps the water by `seconds` of its own time, at once (a check's), and reads the grid after: [height above the sea, velocity x, z, depth] a cell; null before the water has run */
    run(seconds: number) {
      for (const r of reads) r.run(seconds);
      return reads.map((r) => r.read())[0] ?? null;
    },
    /** runs `seconds` of the water's own time and reports: cells with a NaN or infinity, the largest height above the sea and speed, and along the river's course the largest and mean |simulated surface - baked level| (m) over its wet sections */
    check(seconds: number) {
      const t0 = performance.now();
      const b = this.run(seconds);
      const ms = performance.now() - t0;
      if (!b) return null;
      let bad = 0;
      let top = 0;
      let fast = 0;
      for (let k = 0; k < NI * NJ; k++) {
        const e = b[4 * k] as number;
        const u = b[4 * k + 1] as number;
        const v = b[4 * k + 2] as number;
        if (![e, u, v, b[4 * k + 3] as number].every(Number.isFinite)) bad++;
        else {
          top = Math.max(top, Math.abs(e));
          fast = Math.max(fast, Math.hypot(u, v));
        }
      }
      let worst = 0;
      let sum = 0;
      let n = 0;
      const at: { x: number; z: number; sim: number; baked: number }[] = [];
      for (const c of sources.river) {
        const r = Math.hypot(c.x - lastOrg[0], c.z - lastOrg[1]);
        if (r < RMIN || r >= R_MAX) continue;
        let th = Math.atan2(c.z - lastOrg[1], c.x - lastOrg[0]);
        if (th < 0) th += 2 * Math.PI;
        const i = Math.floor(th / DT) % NI;
        const j = Math.floor(Math.log(r / RMIN) / DL);
        const e = b[4 * (j * NI + i)] as number;
        const dev = Math.abs(e - c.level);
        worst = Math.max(worst, dev);
        sum += dev;
        n++;
        if (at.length < 12 && n % Math.ceil(sources.river.length / 12) === 0)
          at.push({ x: c.x, z: c.z, sim: e, baked: c.level });
      }
      return {
        steps: Math.round(seconds * HZ),
        msPerStep: ms / Math.max(1, Math.round(seconds * HZ)),
        nonFinite: bad,
        maxHeight: top,
        maxSpeed: fast,
        river: { sections: n, maxDeviation: worst, meanDeviation: sum / Math.max(1, n), at },
      };
    },
  };
}
