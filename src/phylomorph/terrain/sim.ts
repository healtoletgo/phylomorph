// The water's surface, simulated: the shallow-water equations on the GPU (sim.step.glsl; a staggered grid of height and the two velocities, after the idea of Chentanez and Muller 2010) in a square window of
// texels centred on the water in view and moving with it in whole texels (the state is read at the shifted texel, so a wave and an eddy stay where they are in the world as the window moves). The ground
// under the window (depth, and the current the course gives) is baked into a second texture whenever the window moves or the land changes (sim.terrain.glsl): the banks are its walls, its depth sets the
// wave speed, and its current is the TARGET the velocity relaxes toward (the flow's own structure, its eddies and boils, comes of the banks, bends and shallows).
// Steps are fixed (the shape's `hz` a second) and counted from the clock, so the same clock gives the same water at any frame rate, and under a pinned clock the same frames.
// The lab (a fixed look at the river's bend nearest the middle, 82 m at 265 degrees; wind 30, current 5; the default land): npm run shot -- terrain/index.html --pre "window.__pin=0;localStorage.setItem('terrain.hint','1');"
//   --js "window.__current(5);window.__sky({weather:{cloudCover:0.3,windSpeed:30,visibility:300}});window.__time(14);window.__view({yaw:0,pitch:-9});window.__clock(T)" (T seconds: frames 0.5 s apart), --size 1000x640 or --phone.
// As an address: #c= the default land's config (lands.ts MEADOW_PRESET) with current 5, sky.weather.windSpeed 30, place {distance:0,angle:0}, view {yaw:0,pitch:-9}.

import { FRAME_GLSL, frameBlock } from './frame.ts';
import { FULLSCREEN, locations, program } from './gl.ts';
import { note, problem } from './problems.ts';
import stepFrag from './sim.step.glsl';
import terrainFrag from './sim.terrain.glsl';
import { SIM_EXTENT, simShape, stepsDue, windowAt } from './simcount.ts';
import wind from './wind.glsl';

/** the texture units the simulation reads its state and the ground by (past the shadow's 17; the device combines 32) */
export const SIM_UNIT = 18;
export const GROUND_UNIT = 19;

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

export type Sim = ReturnType<typeof createSim>;

/** `terrainHead` is the head of a program that reads the level stack, with Hat (mesh.ts header + hat.glsl); `levels` the stack's textures, one unit each from 0 */
export function createSim(gl: WebGL2RenderingContext, levels: WebGLTexture[], terrainHead: string) {
  const head = `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${FRAME_GLSL}`;
  const stepProg = program(gl, FULLSCREEN, head + wind + stepFrag, 'water simulation');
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
  let current = 0;
  let courseN = 0;
  let fresh = true; // the state is to be started at the current's own flow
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
    /** the ground's texture (depth, current x, z) */
    get groundTexture(): WebGLTexture | null {
      return ground ? ground.tex : null;
    },
    get steps() {
      return steps;
    },
    /** the surface as it is (a read for checks, slow: the whole window comes back to the CPU): the rms slope and the largest height of the water in the window, and the share of texels that are water */
    stats(): { slope: number; maxH: number; wet: number; clamped: number } | null {
      if (!ok || !state) return null;
      const px = new Float32Array(n * n * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, (state[cur] as Target).fbo);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      let sum = 0;
      let maxH = 0;
      let wet = 0;
      let clamped = 0;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          const h = px[4 * i] as number;
          const hx = x + 1 < n ? (px[4 * (i + 1)] as number) : h;
          const hn = y + 1 < n ? (px[4 * (i + n)] as number) : h;
          sum += ((hx - h) / texel) ** 2 + ((hn - h) / texel) ** 2;
          maxH = Math.max(maxH, Math.abs(h));
          if (px[4 * i + 3] === 1) clamped++; // the surface hit its height guard here
          if (h !== 0 || px[4 * i + 1] !== 0 || px[4 * i + 2] !== 0) wet++;
        }
      }
      return { slope: Math.sqrt(sum / (n * n)), maxH, wet: wet / (n * n), clamped };
    },
    /** the land changed (a new bake): the ground under the window is read again */
    invalidate() {
      groundDirty = true;
    },
    /** the courses the current runs along (mesh.ts: x, z and 1 where a course begins), and its speed in m/s; the ground is read again when they change */
    setCurrent(v: number, points: Float32Array, count: number) {
      const same = v === current && count === courseN && points === course;
      current = v;
      course = points;
      courseN = count;
      if (!same) {
        groundDirty = true;
        fresh = true; // the target changed: the water is started again at the new flow (a flow still at the old one would heap up the water against the new target)
      }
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
        gl.uniform1f(ug('uCurrent'), courseN > 0 ? current : 0);
        gl.uniform1i(ug('uCourseN'), courseN);
        if (course && courseN > 0 && current > 0) gl.uniform3fv(ug('uCourse[0]'), course);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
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
      gl.uniform1f(us('uTexel'), texel);
      gl.uniform1f(us('uDt'), 1 / hz);
      gl.uniform2f(us('uWin'), now.x, now.z);
      gl.uniform1i(us('uN'), n);
      gl.uniform1f(us('uCurrent'), courseN > 0 ? current : 0);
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
      gl.uniform1i(us('uStep'), 0);
      if (fresh) {
        const other = 1 - cur;
        pass(2, cur, other); // (the first pass reads nothing it needs: the state starts at the current's flow)
        cur = other;
        fresh = false;
      }
      const runs = Math.max(due.run, shift[0] !== 0 || shift[1] !== 0 ? 1 : 0); // a move is made even when no step is due
      for (let i = 0; i < runs; i++) {
        gl.uniform2i(us('uShift'), i === 0 ? shift[0] : 0, i === 0 ? shift[1] : 0);
        gl.uniform1i(us('uStep'), (due.done - due.run + i + 1) & 0xfffff);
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
