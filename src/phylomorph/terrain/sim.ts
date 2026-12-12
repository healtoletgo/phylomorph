// The water's surface, simulated: the shallow-water equations on the GPU (sim.step.glsl; a staggered grid of height and the two velocities, after the idea of Chentanez and Muller 2010) in a square window of
// texels (256 m) centred on the water in view and moving with it in whole texels (the state is read at the shifted texel, so a wave and an eddy stay where they are in the world as the window moves). The ground
// under the window (its depth at the sea's level, and the direction of the river's course) is baked into a second texture whenever the window moves or the land changes (sim.terrain.glsl): the banks are its walls
// (water that rises over them floods the meadow, and drains back), its depth sets the wave speed. The river is the FLOW: where the course crosses into the window the water comes in, at the flow (m3/s: the volume a second,
// as a gauge on the bank reads it) over the cross-section of the edge there, and where it crosses out the water leaves freely. The depth, the level, the eddies and the surges are what the water does of that.
// Steps are fixed (the shape's `hz` a second) and counted from the clock, so the same clock gives the same water at any frame rate, and under a pinned clock the same frames.
// The lab (a fixed look at the river's bend nearest the middle, 55 m at 265 degrees): scratchpad lab.sh; or npm run shot -- terrain/index.html --pre "window.__pin=0;localStorage.setItem('terrain.hint','1');"
//   --js "window.__flow(300);window.__time(14);window.__go({distance:55,angle:265});window.__view({yaw:0,pitch:-14});window.__clock(T)" (T seconds: frames 0.5 s apart), --size 1000x640 or --phone.

import { FRAME_GLSL, frameBlock } from './frame.ts';
import { FULLSCREEN, locations, program } from './gl.ts';
import { note, problem } from './problems.ts';
import stepFrag from './sim.step.glsl';
import terrainFrag from './sim.terrain.glsl';
import { SIM_EXTENT, simShape, stepsDue, surgeAt, windowAt } from './simcount.ts';

/** the texture units the simulation reads its state and the ground by (past the shadow's 17; the device combines 32) */
export const SIM_UNIT = 18;
export const GROUND_UNIT = 19;

/** the river's Manning roughness and the slope of its bed along the window's edge (the long profile of the meadow river): what sets the level a flow runs at over the edge */
const RIVER_N = 0.025;
const RIVER_SLOPE = 0.004;

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

export type Sim = ReturnType<typeof createSim>;

/** `terrainHead` is the head of a program that reads the level stack, with Hat (mesh.ts header + hat.glsl); `levels` the stack's textures, one unit each from 0 */
export function createSim(gl: WebGL2RenderingContext, levels: WebGLTexture[], terrainHead: string) {
  const head = `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${FRAME_GLSL}`;
  const stepProg = program(gl, FULLSCREEN, head + stepFrag, 'water simulation');
  const groundProg = program(gl, FULLSCREEN, terrainHead + terrainFrag, 'water ground');
  frameBlock(gl).attach(stepProg, 'water simulation');
  frameBlock(gl).attach(groundProg, 'water ground');
  const us = locations(gl, stepProg);
  const ug = locations(gl, groundProg);
  gl.useProgram(groundProg);
  gl.uniform1iv(
    ug('uL[0]'),
    levels.map((_, k) => k),
  );
  const vao = gl.createVertexArray();

  let ok = true; // false: the sim cannot run here (the water is the analytic waves alone)
  let n = 0;
  let hz = 60;
  let texel = 0;
  let state: [Target, Target] | null = null;
  let ground: Target | null = null;
  let cur = 0; // the state's texture index
  let cell: [number, number] | null = null; // the window's cell as the state was last stepped
  let groundCell: [number, number] | null = null;
  let groundDirty = true;
  let done: number | null = null;
  let corner: [number, number] = [0, 0];
  let flow = 0; // the river's flow, m3/s
  let surge = 0;
  let surgeSeed = 0;
  let across = 0; // the cross-section of the window's edge where the course comes in, at the sea's level, m2 (0: none comes in)
  let edge: number[] = []; // the cells of the window's edge the course runs into: the sea's depth there and the width across the course, m (pairs)
  let courseN = 0;
  let fresh = true; // the state is to be started level, at the nominal flow
  let course: Float32Array | null = null;
  let steps = 0; // steps run in all (a read for checks)

  const target = (what: string): Target | null => {
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      problem(`water simulation: could not make a ${what} (the graphics context may be lost)`);
      return null;
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, n);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) {
      problem(`water simulation: the ${what} cannot be drawn to (framebuffer status 0x${s.toString(16)})`);
      return null;
    }
    return { tex, fbo };
  };
  const free = () => {
    for (const t of [...(state ?? []), ...(ground ? [ground] : [])]) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    state = null;
    ground = null;
  };
  /** makes the textures for a shape (once, and again when the governor changes it) */
  const shape = (want: { n: number; hz: number }) => {
    if (!ok || (state && n === want.n && hz === want.hz)) return;
    free();
    n = want.n;
    hz = want.hz;
    texel = SIM_EXTENT / n;
    const a = target('state');
    const b = target('state');
    const g = target('ground');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!a || !b || !g) {
      ok = false;
      free();
      note('water simulation: float textures cannot be drawn to here, so the water is its analytic waves alone');
      return;
    }
    state = [a, b];
    ground = g;
    cell = null;
    groundCell = null;
    groundDirty = true;
    done = null;
    cur = 0;
    fresh = true;
    for (const t of state) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /** the cross-section of the window's edge where the course comes in (m2 at the sea's level): the depth of each edge cell the course runs into, times its width across the course (a texel, by the cosine of the angle) */
  const crossSection = (): number => {
    if (!ground) return 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
    const row = new Float32Array(4 * n);
    let sum = 0;
    edge = [];
    // the four edges, each with its outward normal: a cell counts where the sea's depth is over 5 cm and the course (its x, z) runs inward at more than 0.2 (the shader's own test, sim.step.glsl inflow)
    for (const [x, y, w, h, nx, nz] of [
      [0, 0, 1, n, -1, 0],
      [n - 1, 0, 1, n, 1, 0],
      [0, 0, n, 1, 0, -1],
      [0, n - 1, n, 1, 0, 1],
    ] as const) {
      gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, row);
      const e = gl.getError();
      if (e !== gl.NO_ERROR)
        problem(
          `water simulation: the ground's edge could not be read (GL error 0x${e.toString(16)}): no flow comes in`,
        );
      for (let i = 0; i < w * h; i++) {
        const d = row[4 * i] as number;
        const inward = -((row[4 * i + 1] as number) * nx + (row[4 * i + 2] as number) * nz);
        if (d > 0.05 && inward > 0.2) sum += d * inward * texel;
        if (inward > 0.2) edge.push(d, inward * texel);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return sum;
  };

  /** the river as it comes in at the window's edge: a stage (m above the sea) and a coefficient c such that each edge cell the course runs into brings water at the speed c h^(2/3), h its depth at that stage, and the cells
   * together bring the flow q. The stage is the level a river of that flow runs at over the edge's cross-section by Manning's law (normal depth: q = sum width h^(5/3) sqrt(slope) / n), never below the sea; so a flow
   * that the channel cannot hold stands over its banks and runs over the meadow at the speed of a flood (a few m/s), as one spread over the whole width of the edge, and does not heap against it */
  const rating = (q: number): [number, number, number] => {
    const need = (q * RIVER_N) / Math.sqrt(RIVER_SLOPE);
    const area = (lvl: number) => {
      let tot = 0;
      for (let i = 0; i < edge.length; i += 2) {
        const h = lvl + (edge[i] as number);
        if (h > 0.02) tot += (edge[i + 1] as number) * h ** (5 / 3);
      }
      return tot;
    };
    let s = 0;
    if (q > 0 && area(0) < need) {
      let lo = 0;
      let hi = 12;
      for (let k = 0; k < 24; k++) {
        const mid = 0.5 * (lo + hi);
        if (area(mid) < need) lo = mid;
        else hi = mid;
      }
      s = hi;
    }
    const a = area(s);
    const sf = a > 0 ? (q * RIVER_N) / a : 0; // the slope the river's own friction needs to run at that level: the bed's slope when it is over its banks, far less when it is pooled
    return [s, a > 0 ? q / a : 0, sf * sf];
  };
  const setInflow = (q: number) => {
    const [stage, c, slope] = rating(q);
    gl.uniform1f(us('uSlope'), slope);
    gl.uniform1f(us('uStage'), stage);
    gl.uniform1f(us('uC'), c);
  };

  return {
    /** false: no simulation here (said once); the water draws its analytic waves */
    get ok() {
      return ok;
    },
    /** the window as the water's shader reads it: corner x, z, side (metres), and the texels a side; null when there is none */
    window(): [number, number, number, number] | null {
      return ok && state && cell ? [corner[0], corner[1], SIM_EXTENT, n] : null;
    },
    /** the state's texture (h, u, w: the height at a cell's centre, the velocity across its east and its north faces) */
    get texture(): WebGLTexture | null {
      return state ? (state[cur] as Target).tex : null;
    },
    /** the ground's texture (depth, the course's direction x, z) */
    get groundTexture(): WebGLTexture | null {
      return ground ? ground.tex : null;
    },
    get steps() {
      return steps;
    },
    /** the surface as it is (a read for checks, slow: the whole window comes back to the CPU): the rms slope of the water, its deepest depth, the share of texels that are water, the share of the land above the sea that is flooded,
     * the fastest flow (m/s), the cross-section of the inflow (m2) and the texels at the height guard */
    stats(): {
      map: string[];
      slope: number;
      maxDepth: number;
      wet: number;
      flooded: number;
      maxSpeed: number;
      across: number;
      stage: number;
      c: number;
      clamped: number;
      clampAt: number[][];
      probe: number[][];
    } | null {
      if (!ok || !state || !ground) return null;
      const px = new Float32Array(n * n * 4);
      const gr = new Float32Array(n * n * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, (state[cur] as Target).fbo);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, gr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      let sum = 0;
      let cnt = 0;
      let maxDepth = 0;
      let maxSpeed = 0;
      let wet = 0;
      let land = 0;
      let flooded = 0;
      let clamped = 0;
      const clampAt: number[][] = [];
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          const h = px[4 * i] as number;
          const d = px[4 * i + 3] as number;
          maxDepth = Math.max(maxDepth, d);
          maxSpeed = Math.max(maxSpeed, Math.hypot(px[4 * i + 1] as number, px[4 * i + 2] as number));
          if ((px[4 * i + 3] as number) >= 8.99) {
            clamped++;
            if (clamped % 40 === 1)
              clampAt.push([
                x,
                y,
                Math.round(10 * (gr[4 * i] as number)) / 10,
                Math.round(10 * (px[4 * i] as number)) / 10,
                Math.round(10 * (px[4 * i + 1] as number)) / 10,
              ]);
          }
          const above = (gr[4 * i] as number) < -0.05; // land standing above the sea
          if (above) land++;
          if (d > 0.05) {
            wet++;
            if (above) flooded++;
            const hx = x + 1 < n ? (px[4 * (i + 1)] as number) : h;
            const hn = y + 1 < n ? (px[4 * (i + n)] as number) : h;
            sum += ((hx - h) / texel) ** 2 + ((hn - h) / texel) ** 2;
            cnt++;
          }
        }
      }
      const step = n / 32;
      const map: string[] = [];
      for (let by = 31; by >= 0; by--) {
        let row = '';
        for (let bx = 0; bx < 32; bx++) {
          const i = Math.floor((by + 0.5) * step) * n + Math.floor((bx + 0.5) * step);
          const g = gr[4 * i] as number;
          const dd = px[4 * i + 3] as number;
          row += dd >= 8.99 ? '@' : dd > 0.05 ? (g < -0.05 ? '#' : g > 0.05 ? '~' : '+') : '.';
        }
        map.push(row);
      }
      return {
        map,
        slope: Math.sqrt(sum / Math.max(cnt, 1)),
        maxDepth,
        wet: wet / (n * n),
        flooded: flooded / Math.max(land, 1),
        maxSpeed,
        across,
        stage: rating(flow)[0],
        c: rating(flow)[1],
        clamped,
        clampAt,
        probe: Array.from({ length: 24 }, (_, k) => [
          2 * k,
          Math.round(10 * (px[4 * (140 * n + 2 * k) + 3] as number)) / 10,
          Math.round(10 * (px[4 * (140 * n + 2 * k) + 1] as number)) / 10,
        ]),
      };
    },
    /** the land changed (a new bake): the ground under the window is read again */
    invalidate() {
      groundDirty = true;
      fresh = true; // the water was made over the old ground: where the land is now higher it would stand on dry land
    },
    /** the courses the river runs along (mesh.ts: x, z and 1 where a course begins), and its flow in m3/s; the ground is read again when they change, and the water started again */
    setFlow(v: number, points: Float32Array, count: number) {
      const same = count === courseN && points === course;
      flow = v;
      course = points;
      courseN = count;
      if (!same) {
        groundDirty = true;
        fresh = true; // the course changed: the water is started again, level
      }
    },
    /** the surge (0 to 1) and the seed its swells come from (the config's) */
    setSurge(s: number, seed: number) {
      surge = s;
      surgeSeed = seed;
    },
    /** advances the water to the clock `t` (seconds): the window to the whole texel under `focus` (the water in view: it is not always under the eye), the ground read by the levels centred on `centre`, then the steps due */
    advance(t: number, centre: [number, number], water: number, focus: [number, number] = centre) {
      shape(simShape(water));
      if (!ok || !state || !ground) return;
      const now = windowAt(focus, n, texel);
      corner = [now.x, now.z];
      const prev = cell ?? [now.cx, now.cz];
      const shift: [number, number] = [now.cx - prev[0], now.cz - prev[1]];
      const moved = shift[0] !== 0 || shift[1] !== 0 || groundCell === null || groundDirty;
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, n, n);
      if (moved) {
        gl.useProgram(groundProg);
        levels.forEach((l, k) => {
          gl.activeTexture(gl.TEXTURE0 + k);
          gl.bindTexture(gl.TEXTURE_2D, l);
        });
        gl.uniform2f(ug('uOrg'), centre[0], centre[1]);
        gl.uniform2f(ug('uWin'), now.x, now.z);
        gl.uniform1f(ug('uTexel'), texel);
        gl.uniform1i(ug('uCourseN'), courseN);
        if (course && courseN > 0) gl.uniform3fv(ug('uCourse[0]'), course);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        across = crossSection();
        groundCell = [now.cx, now.cz];
        groundDirty = false;
      }
      const due = stepsDue(t, hz, done);
      if (due.dropped > 0) note(`water simulation: ${due.dropped} steps behind the clock were dropped (a long frame)`);
      done = due.done;
      if (due.run === 0 && shift[0] === 0 && shift[1] === 0) {
        cell = [now.cx, now.cz];
        gl.activeTexture(gl.TEXTURE0);
        return;
      }
      gl.useProgram(stepProg);
      gl.uniform1i(us('uS'), SIM_UNIT);
      gl.uniform1i(us('uGround'), GROUND_UNIT);
      gl.uniform1f(us('uVin'), across > 0 ? flow / across : 0);
      setInflow(flow);
      gl.uniform1f(us('uTexel'), texel);
      gl.uniform1f(us('uDt'), 1 / hz);
      gl.uniform1i(us('uN'), n);
      gl.activeTexture(gl.TEXTURE0 + GROUND_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, ground.tex);
      /** one pass of the step: reads the state `from`, writes `to` */
      const st = state;
      const pass = (which: number, from: number, to: number) => {
        gl.uniform1i(us('uPass'), which);
        gl.activeTexture(gl.TEXTURE0 + SIM_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, (st[from] as Target).tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, (st[to] as Target).fbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      gl.uniform2i(us('uShift'), 0, 0);
      if (fresh) {
        gl.uniform1f(us('uVin'), across > 0 ? flow / across : 0);
        const other = 1 - cur;
        pass(2, cur, other); // (the first pass reads nothing it needs: the state starts at the inflow's velocity)
        cur = other;
        fresh = false;
      }
      const runs = Math.max(due.run, shift[0] !== 0 || shift[1] !== 0 ? 1 : 0); // a move is made even when no step is due
      for (let i = 0; i < runs; i++) {
        gl.uniform2i(us('uShift'), i === 0 ? shift[0] : 0, i === 0 ? shift[1] : 0);
        const clock = (due.done - due.run + i + 1) / hz;
        const q = flow * surgeAt(clock, surgeSeed, surge);
        gl.uniform1f(us('uVin'), across > 0 ? q / across : 0);
        setInflow(q);
        const next = 1 - cur;
        pass(0, cur, next); // the velocities (the shifted read)
        gl.uniform2i(us('uShift'), 0, 0);
        pass(1, next, cur); // the heights, back into the first
        steps++;
      }
      cell = [now.cx, now.cz];
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}
