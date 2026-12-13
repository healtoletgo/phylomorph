// The near water for Landfall: iWave (Tessendorf 2004) rewritten to run in Terrain's frame, in place of Terrain's shallow-water sim. It stands where `terrain/sim.ts` stands (the mesh asks it the same things) and writes the same
// four values (height above the sea, velocity, depth), so Terrain's own water shading (its sky, its mirror, the Fresnel, depth against the land) draws it: this file is the wave step, its ground and its sources.
// The window is centred on the water in view (Terrain's focus; on the eye when none) (`EXTENT` metres a side); outside it the water is Terrain's analytic waves. The ground (the land's depth at the sea, from the compiled land) is its bed and its walls: a rock
// that stands above the sea is a wall that shed rings. `setScene` gives the rapids (stirred) and calm (damped) discs from the scene's forms.
import { frameBlock } from '../../terrain/frame.ts';
import { FULLSCREEN, locations, program } from '../../terrain/gl.ts';
import { note, problem } from '../../terrain/problems.ts';
import { SIM_UNIT, type Sim } from '../../terrain/sim.ts';
import { stepsDue } from '../../terrain/simcount.ts';
import type { Sources } from '../compile.ts';
import groundFrag from './ground.glsl';
import outFrag from './out.glsl';
import stepFrag from './step.glsl';

export const EXTENT = 160; // metres a side
const HZ = 60;
const U_B = SIM_UNIT + 1;
const U_G = SIM_UNIT + 2;
type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

export function createIWave() {
  let sources: Sources = { rapids: [], calm: [], obstacles: [], river: [] };
  const rebake: (() => void)[] = [];
  const probes: ((xz: [number, number][]) => unknown)[] = [];
  const maker = (gl: WebGL2RenderingContext, levels: WebGLTexture[], terrainHead: string): Sim => {
    const head = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';
    const groundProg = program(gl, FULLSCREEN, terrainHead + groundFrag, 'near water ground');
    const stepProg = program(gl, FULLSCREEN, head + stepFrag, 'near water step');
    const outProg = program(gl, FULLSCREEN, head + outFrag, 'near water out');
    frameBlock(gl).attach(groundProg, 'near water ground');
    const ug = locations(gl, groundProg);
    const us = locations(gl, stepProg);
    const uo = locations(gl, outProg);
    gl.useProgram(groundProg);
    gl.uniform1iv(
      ug('uL[0]'),
      levels.map((_, k) => k),
    );
    const vao = gl.createVertexArray();
    probes.push((xz: [number, number][]) => {
      if (!ground || !out) return [];
      const read = (t: Target, x: number, z: number) => {
        const b = new Float32Array(4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
        gl.readPixels(
          Math.floor((x - corner[0]) / texel),
          Math.floor((z - corner[1]) / texel),
          1,
          1,
          gl.RGBA,
          gl.FLOAT,
          b,
        );
        return [...b].map((v) => Math.round(v * 1000) / 1000);
      };
      return xz.map(([x, z]) => ({ x, z, ground: read(ground as Target, x, z), out: read(out as Target, x, z) }));
    });
    rebake.push(() => {
      groundDirty = true;
    });
    let n = 0;
    let ok = true;
    let texel = 0;
    let st: [Target, Target] | null = null;
    let blur: Target | null = null;
    let ground: Target | null = null;
    let out: Target | null = null;
    let cur = 0;
    let groundDirty = true;
    let done: number | null = null;
    let steps = 0;
    let corner: [number, number] = [0, 0];
    let secTex: WebGLTexture | null = null;
    let secW = 0;
    let ready = false;

    const target = (): Target | null => {
      const tex = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!tex || !fbo) {
        problem('near water: could not make a texture (the graphics context may be lost)');
        return null;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, n);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (s !== gl.FRAMEBUFFER_COMPLETE) {
        problem(`near water: a texture cannot be drawn to (framebuffer status 0x${s.toString(16)})`);
        return null;
      }
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      return { tex, fbo };
    };
    const shape = (want: number) => {
      if (!ok || (st && n === want)) return;
      for (const t of [...(st ?? []), blur, ground, out]) {
        if (!t) continue;
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      n = want;
      texel = EXTENT / n;
      const all = [target(), target(), target(), target(), target()];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (all.some((t) => !t)) {
        ok = false;
        st = null;
        note('near water: float textures cannot be drawn to here, so the water is its analytic waves alone');
        return;
      }
      const [a, b, bl, gr, o] = all as Target[];
      st = [a as Target, b as Target];
      blur = bl as Target;
      ground = gr as Target;
      out = o as Target;
      groundDirty = true;
      done = null;
      cur = 0;
      ready = false;
    };
    const quad = (t: Target, tex: [WebGLTexture, number][]) => {
      for (const [x, u] of tex) {
        gl.activeTexture(gl.TEXTURE0 + u);
        gl.bindTexture(gl.TEXTURE_2D, x);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const flat = (ds: { x: number; z: number; r: number }[]) => {
      const a = new Float32Array(12);
      ds.slice(0, 4).forEach((d, i) => {
        a.set([d.x, d.z, d.r], 3 * i);
      });
      return a;
    };

    return {
      get ok() {
        return ok;
      },
      /** the river's highest level in the scene: the water stands that far above the sea */
      get top() {
        return Math.max(0, ...sources.river.map((c) => c.level));
      },
      river() {
        const m = sources.river;
        const pts = new Float32Array(4 * m.length);
        const dep = new Float32Array(m.length);
        m.forEach((c, i) => {
          pts.set([c.x, c.z, c.level, c.w], 4 * i);
          dep[i] = c.depth;
        });
        return { n: m.length, pts, dep };
      },
      window() {
        return ok && st && ready ? [corner[0], corner[1], EXTENT, n] : null;
      },
      get texture() {
        return out ? out.tex : null;
      },
      get groundTexture() {
        return ground ? ground.tex : null;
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
      advance(t, centre, water, focus = centre) {
        shape(water >= 0.7 ? 320 : 256);
        if (!ok || !st || !blur || !ground || !out) return;
        const was = corner;
        corner = [focus[0] - EXTENT / 2, focus[1] - EXTENT / 2];
        if (corner[0] !== was[0] || corner[1] !== was[1]) groundDirty = true; // the window moved with the water in view: its ground is baked again and the water starts level
        gl.bindVertexArray(vao);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.SCISSOR_TEST);
        gl.viewport(0, 0, n, n);
        if (groundDirty) {
          gl.useProgram(groundProg);
          levels.forEach((l, k) => {
            gl.activeTexture(gl.TEXTURE0 + k);
            gl.bindTexture(gl.TEXTURE_2D, l);
          });
          gl.uniform2f(ug('uOrg'), centre[0], centre[1]);
          gl.uniform2f(ug('uWin'), corner[0], corner[1]);
          gl.uniform1f(ug('uTexel'), texel);
          // the river's sections, any number, in a float texture of their own after the levels' units (x, z, level, half width; the depth under them)
          const secs = sources.river;
          const w = Math.max(1, secs.length);
          const sec = new Float32Array(8 * w);
          secs.forEach((c, i) => {
            sec.set([c.x, c.z, c.level, c.half], 4 * i);
            sec.set([c.depth, 0, 0, 0], 4 * (w + i));
          });
          gl.activeTexture(gl.TEXTURE0 + levels.length);
          if (!secTex || secW !== w) {
            if (secTex) gl.deleteTexture(secTex);
            secTex = gl.createTexture();
            if (!secTex)
              throw new Error(
                'near water: could not make the river sections texture (the graphics context may be lost)',
              );
            gl.bindTexture(gl.TEXTURE_2D, secTex);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, 2);
            for (const [k, v] of [
              [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
              [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
              [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
              [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
            ] as const)
              gl.texParameteri(gl.TEXTURE_2D, k, v);
            secW = w;
          }
          gl.bindTexture(gl.TEXTURE_2D, secTex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, 2, gl.RGBA, gl.FLOAT, sec);
          gl.uniform1i(ug('uSec'), levels.length);
          gl.uniform1i(ug('uN'), secs.length);
          gl.uniform3fv(
            ug('uObs[0]'),
            flat(
              sources.obstacles
                .slice(0, 8)
                .concat(Array(8).fill({ x: 0, z: 0, r: 0 }))
                .slice(0, 8),
            ),
          );
          gl.uniform1i(ug('uNObs'), Math.min(8, sources.obstacles.length));
          gl.bindFramebuffer(gl.FRAMEBUFFER, ground.fbo);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          groundDirty = false;
          for (const x of st) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, x.fbo);
            gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
          }
        }
        const due = stepsDue(t, HZ, done);
        if (due.dropped > 0) note(`near water: ${due.dropped} steps behind the clock were dropped (a long frame)`);
        done = due.done;
        gl.useProgram(stepProg);
        gl.uniform1i(us('uS'), SIM_UNIT);
        gl.uniform1i(us('uB'), U_B);
        gl.uniform1i(us('uG'), U_G);
        gl.uniform1i(us('uN'), n);
        gl.uniform1f(us('uDt'), 1 / HZ);
        gl.uniform1f(us('uTexel'), texel);
        gl.uniform2f(us('uWin'), corner[0], corner[1]);
        gl.uniform3fv(us('uRap[0]'), flat(sources.rapids));
        gl.uniform3fv(us('uCalm[0]'), flat(sources.calm));
        gl.uniform1i(us('uNRap'), Math.min(4, sources.rapids.length));
        gl.uniform1i(us('uNCalm'), Math.min(4, sources.calm.length));
        const g = ground.tex;
        for (let i = 0; i < due.run; i++) {
          gl.uniform1f(us('uT'), (due.done - due.run + i + 1) / HZ);
          gl.uniform1i(us('uPass'), 0);
          quad(blur, [
            [(st[cur] as Target).tex, SIM_UNIT],
            [g, U_G],
            [g, U_B], // (the blur is the target: its unit holds something else, or the pass would read what it writes)
          ]);
          gl.uniform1i(us('uPass'), 1);
          quad(st[1 - cur] as Target, [
            [(st[cur] as Target).tex, SIM_UNIT],
            [blur.tex, U_B],
            [g, U_G],
          ]);
          cur = 1 - cur;
          steps++;
        }
        gl.useProgram(outProg);
        gl.uniform1i(uo('uS'), SIM_UNIT);
        gl.uniform1i(uo('uG'), U_G);
        gl.uniform1f(uo('uTexel'), texel);
        gl.uniform1f(uo('uN'), n);
        quad(out, [
          [(st[cur] as Target).tex, SIM_UNIT],
          [g, U_G],
        ]);
        ready = true;
        gl.activeTexture(gl.TEXTURE0);
      },
    } as Sim;
  };
  return {
    maker,
    /** the ground texel (depth at rest, level above the sea) and the surface texel (surface above the sea, 0, 0, depth) at places, for checks */
    probe: (xz: [number, number][]) => probes.map((f) => f(xz)),
    setScene(s: Sources) {
      sources = s;
      for (const f of rebake) f();
    },
  };
}
