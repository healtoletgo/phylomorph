// The stage: our body skinned on the processor and drawn with WebGL2, lit simply, on a floor grid, and beside it on request the
// points of what it follows.
import { type Body, type Skeleton, skinned } from '../../../src/arising/body.ts';
import { ease, mix, type V } from '../../../src/arising/turns.ts';
import type { Figure } from '../figure.ts';
import { relaxer, uncovered } from '../shirt.ts';
import { closeupsOf, lookedAt } from './closeups.ts';
import { element, say } from './messages.ts';

const VERTEX = `#version 300 es
layout(location = 0) in vec3 at;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 part;
uniform mat4 view;
out vec3 n;
out vec4 is;
void main() { n = normal; is = part; gl_Position = view * vec4(at, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 n;
// (what is skin, an eye or inside the mouth, 0, 1 or 4; and of an eye, which way from its middle)
in vec4 is;
uniform vec3 colour;
uniform vec3 eye;
uniform bool lit;
out vec4 out_colour;
void main() {
  if (!lit) { out_colour = vec4(colour, 1.0); return; }
  vec3 own = colour;
  if (is.w > 0.5 && is.w < 1.5) {
    float front = normalize(is.xyz).z;
    own = front > 0.975 ? vec3(0.03) : front > 0.87 ? vec3(0.3, 0.2, 0.12) : vec3(0.9, 0.88, 0.85);
  } else if (is.w > 3.5) own = vec3(0.6, 0.28, 0.26);
  vec3 m = normalize(n);
  if (dot(m, eye) < 0.0) m = -m;
  float sun = max(dot(m, normalize(vec3(0.4, 0.8, 0.5))), 0.0);
  float sky = 0.5 + 0.5 * m.y;
  out_colour = vec4(own * (0.25 + 0.3 * sky + 0.6 * sun), 1.0);
}`;

/** a stage narrower than this has its title over the body and not beside it, so the body is under this much of its top, CSS pixels */
const [NARROW, TITLE] = [600, 84];
/** how much room a still has round the joints, for the flesh, metres */
const ROUND = 0.1;
/** how far to the body's left its figure stands, metres */
const BESIDE = 1.1;

interface Drawn {
  vao: WebGLVertexArrayObject;
  at: WebGLBuffer;
  normal: WebGLBuffer;
}
export interface Stage {
  /** set the body as its bones stand, `lift` metres higher; skins it, and returns the lowest the skin goes before the lift */
  set: (sk: Skeleton) => number;
  /** @param over what it is looked at about, from afar, and @param head from near */
  draw: (lift: number, figure: Figure | null, over: V, head: V) => void;
  /** draw a body in each of these parts of the stage, all looked at from the same way */
  drawSides: (sides: readonly { within: HTMLElement; sk: Skeleton }[]) => void;
  /** draw a body once in a small canvas of its own, as large as it fits there, with nothing behind it */
  still: (sk: Skeleton, on: HTMLCanvasElement) => void;
  /** where it is looked at from */
  looked: () => { yaw: number; pitch: number; far: number; mirrored: boolean };
  /** look at it from so many degrees round and up, and metres off */
  look: (from: readonly [yaw: number, pitch: number, far: number]) => void;
  /** show it as a mirror does; nothing but the view is turned over */
  mirrorView: (on: boolean) => void;
}

/** one of the page's own colours, as the stage draws with it */
function colourOf(name: string): V {
  const written = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(written);
  if (!parts) throw new Error(`style.css gives ${name} as "${written}", and the stage needs it as #rrggbb.`);
  return parts.slice(1).map((part) => Number.parseInt(part, 16) / 255) as V;
}
function linked(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error('WebGL made no shader.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(`A shader did not compile: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`The shaders did not link: ${gl.getProgramInfoLog(program)}`);
  return program;
}

/** each point's normal, from the triangles that meet it */
function facing(P: Float32Array, tri: Uint16Array, out: Float32Array): void {
  out.fill(0);
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = (tri[t] as number) * 3;
    const b = (tri[t + 1] as number) * 3;
    const c = (tri[t + 2] as number) * 3;
    const ux = (P[b] as number) - (P[a] as number);
    const uy = (P[b + 1] as number) - (P[a + 1] as number);
    const uz = (P[b + 2] as number) - (P[a + 2] as number);
    const vx = (P[c] as number) - (P[a] as number);
    const vy = (P[c + 1] as number) - (P[a + 1] as number);
    const vz = (P[c + 2] as number) - (P[a + 2] as number);
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      out[v] = (out[v] as number) + x;
      out[v + 1] = (out[v + 1] as number) + y;
      out[v + 2] = (out[v + 2] as number) + z;
    }
  }
}
/** what each point of a mesh is (0 skin, 1 an eye, 4 inside the mouth), after which way it is from the middle of its eye */
function partsOf(body: Body, { pos, face }: Body['skin']): Float32Array {
  const parts = new Float32Array((pos.length / 3) * 4);
  for (let i = 0; i < pos.length / 3; i++) {
    const what = face?.[4 * i + 3] ?? 0;
    parts[4 * i + 3] = what;
    if (what !== 1) continue;
    const eye = body.h.bones.indexOf((pos[3 * i] as number) > 0 ? 'eye.L' : 'eye.R');
    for (let k = 0; k < 3; k++) parts[4 * i + k] = (pos[3 * i + k] as number) - (body.rest[3 * eye + k] as number);
  }
  return parts;
}
/** a view of what stands so many metres higher */
const raised = (view: Float32Array, by: number): Float32Array => {
  const m = view.slice();
  for (let r = 0; r < 4; r++) m[12 + r] = (m[12 + r] as number) + (view[4 + r] as number) * by;
  return m;
};
/** how high what is before the stage stands, where it fills it from side to side: the body is drawn over it there. It is the close-ups, which
 * in corners are not in its way, or what a small window opens from below (small.ts). */
function rowOf(canvas: HTMLCanvasElement): number {
  const [stage, face, hands] = [canvas, element('near-face'), element('near-hands')].map((one) =>
    one.getBoundingClientRect(),
  ) as [DOMRect, DOMRect, DOMRect];
  const near = face.width + hands.width > 0.8 * stage.width ? stage.bottom - face.top : 0;
  const sheets = [element('side'), element('rest')]
    .map((one) => one.getBoundingClientRect())
    .map(({ width, height, top }) => (height && width > 0.8 * stage.width ? stage.bottom - top : 0));
  const over = Math.max(near, ...sheets);
  // (what leaves the body no room is over it)
  return over < 0.7 * stage.height ? over : 0;
}
/** where the stage is looked at from at first, and a still always: a little to the side and from above */
const AT_FIRST = { yaw: 0.45, pitch: 0.18, far: 3.4 };
/** how wide it sees: where it is narrow there is still room for a body with its arms out */
const lensOf = (aspect: number): number => 2.4 * Math.min(1, aspect / 0.8);
/** where it is looked at from: drag turns, scrolling or two fingers come nearer */
function lookingOn(canvas: HTMLCanvasElement) {
  let eyeAt = { ...AT_FIRST };
  let [held, mirrored]: [[number, number] | null, boolean] = [null, false];
  const nearer = (by: number): void => {
    eyeAt.far = Math.max(0.45, Math.min(12, eyeAt.far * by));
  };
  /** the fingers that are down; two come nearer or go further off */
  const fingers = new Map<number, [number, number]>();
  const spread = (): number => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    held = fingers.size === 1 ? [e.clientX, e.clientY] : null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = spread();
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (was && spread()) nearer(was / spread());
    if (!held) return;
    // (what is under the finger goes with it, in a mirror too)
    eyeAt.yaw += (e.clientX - held[0]) * (mirrored ? 0.008 : -0.008);
    eyeAt.pitch = Math.max(-0.1, Math.min(1.4, eyeAt.pitch + (e.clientY - held[1]) * 0.008));
    held = [e.clientX, e.clientY];
  });
  for (const end of ['pointerup', 'pointercancel'])
    canvas.addEventListener(end, (e) => {
      fingers.delete((e as PointerEvent).pointerId);
      // (the finger that stays goes on turning it, from where it is)
      held = fingers.size === 1 ? ([...fingers.values()][0] as [number, number]) : null;
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      nearer(Math.exp(e.deltaY * 0.001));
    },
    { passive: false },
  );

  const looked = () => ({ ...eyeAt, mirrored });
  /** projection times the turn and place of the eye, column by column */
  function viewing(
    over: V,
    aspect: number,
    from: ReturnType<typeof looked> = looked(),
  ): { view: Float32Array; eye: V } {
    const { yaw, pitch, far } = from;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const back: V = [sy * cp, sp, cy * cp];
    const right: V = [cy, 0, -sy];
    const up: V = [-sy * sp, cp, -cy * sp];
    const eye = over.map((x, i) => x + (back[i] as number) * far) as V;
    const d = (a: V) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
    const [f, near, end] = [lensOf(aspect), 0.1, 60];
    const rows = [
      [...right, -d(right)].map((x) => ((from.mirrored ? -x : x) * f) / aspect),
      [...up, -d(up)].map((x) => x * f),
      [...back, -d(back)].map(
        (x, i) => (-x * (end + near)) / (end - near) - (i === 3 ? (2 * end * near) / (end - near) : 0),
      ),
      [...back, -d(back)].map((x) => -x),
    ];
    const view = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) view[c * 4 + r] = rows[r]?.[c] as number;
    return { view, eye: back };
  }
  return {
    viewing,
    looked,
    look([yaw, pitch, far]: readonly [number, number, number]): void {
      const within = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));
      eyeAt = {
        yaw: (yaw * Math.PI) / 180,
        pitch: within((pitch * Math.PI) / 180, -0.1, 1.4),
        far: within(far, 0.45, 12),
      };
    },
    mirrorView(on: boolean): void {
      mirrored = on;
    },
  };
}
/** the canvas as large as it is shown, and empty */
function cleared(on: WebGL2RenderingContext, canvas: HTMLCanvasElement, ground: V): [w: number, h: number] {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((x) => Math.round(x * devicePixelRatio)) as [
    number,
    number,
  ];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  on.clearColor(...ground, 1);
  on.clear(on.COLOR_BUFFER_BIT | on.DEPTH_BUFFER_BIT);
  on.enable(on.DEPTH_TEST);
  return [w, h];
}
/** what a still is looked at about, and how far off the joint that is furthest out needs it to be, with room round it for the flesh */
function framing(sk: Skeleton, aspect: number): { middle: V; far: number } {
  const middle = [0, 1, 2].map((k) => {
    const along = sk.wp.map((p) => p[k] as number);
    return (Math.min(...along) + Math.max(...along)) / 2;
  }) as V;
  const { yaw, pitch } = AT_FIRST;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const needs = sk.wp.map((p) => {
    const [x, y, z] = p.map((at, k) => (at as number) - (middle[k] as number)) as V;
    const [aside, up] = [Math.abs(cy * x - sy * z), Math.abs(-sy * sp * x + cp * y - cy * sp * z)];
    return sy * cp * x + sp * y + cy * cp * z + lensOf(aspect) * Math.max((aside + ROUND) / aspect, up + ROUND);
  });
  return { middle, far: Math.max(...needs) };
}
export function stageOn(canvas: HTMLCanvasElement, body: Body): Stage {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl)
    throw new Error('This browser gives no WebGL2, so the body cannot be drawn. Use a current Chrome or Safari.');
  canvas.addEventListener('webglcontextlost', () => say('The graphics context was lost. Load the page again.'));

  const [ground, lines] = ['--stage', '--floor'].map(colourOf) as [V, V];
  const program = linked(gl);
  gl.useProgram(program);
  const [uView, uColour, uEye, uLit] = ['view', 'colour', 'eye', 'lit'].map((n) => gl.getUniformLocation(program, n));

  /** its places and, for what is lit, its normals */
  const made = (lit: boolean): Drawn => {
    const [vao, at, normal] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    for (const [k, buffer] of (lit ? [at, normal] : [at]).entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0);
    }
    return { vao, at, normal };
  };
  const meshes = [
    { mesh: body.skin, tri: body.clothTriangles.length ? uncovered(body) : body.triangles, colour: [0.82, 0.62, 0.5] },
    { mesh: body.clothes, tri: body.clothTriangles, colour: [0.28, 0.4, 0.56] },
  ].map((m) => {
    const drawn = made(true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.tri, gl.STATIC_DRAW);
    const n = m.mesh.pos.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, partsOf(body, m.mesh), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    return { ...m, ...drawn, out: new Float32Array(n), normals: new Float32Array(n) };
  });
  if (!body.clothTriangles.length) say('This body file has no clothes, so the body is drawn without them.');

  const relax = relaxer(body);

  const grid = made(false);
  const floor: number[] = [];
  for (let i = -20; i <= 20; i++) floor.push(i / 2, 0, -10, i / 2, 0, 10, -10, 0, i / 2, 10, 0, i / 2);
  gl.bindBuffer(gl.ARRAY_BUFFER, grid.at);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floor), gl.STATIC_DRAW);
  const sticks = made(false);

  const lookedFrom = lookingOn(canvas);
  const { viewing } = lookedFrom;
  let posed: Skeleton | null = null;
  const closeup = closeupsOf(body);
  /** the whole scene from one place: the floor, and the body `lift` metres over where its bones are */
  function drawScene(view: Float32Array, eye: V, lift: number): void {
    gl?.uniform3fv(uEye as WebGLUniformLocation, eye);
    gl?.uniform1i(uLit as WebGLUniformLocation, 0);
    gl?.uniform3fv(uColour as WebGLUniformLocation, lines);
    gl?.uniformMatrix4fv(uView as WebGLUniformLocation, false, view);
    gl?.bindVertexArray(grid.vao);
    gl?.drawArrays(gl.LINES, 0, floor.length / 3);
    drawBody(view, lift);
  }
  function drawBody(view: Float32Array, lift: number): void {
    if (!posed) return;
    gl?.uniformMatrix4fv(uView as WebGLUniformLocation, false, raised(view, lift));
    gl?.uniform1i(uLit as WebGLUniformLocation, 1);
    for (const m of meshes) {
      gl?.uniform3fv(uColour as WebGLUniformLocation, m.colour);
      gl?.bindVertexArray(m.vao);
      gl?.drawElements(gl.TRIANGLES, m.tri.length, gl.UNSIGNED_SHORT, 0);
    }
  }
  /** each view from near, in the part of the stage that its own element covers; an element that is not shown covers none */
  function drawCloseups(on: WebGL2RenderingContext, sk: Skeleton, lift: number): void {
    const stage = canvas.getBoundingClientRect();
    on.enable(on.SCISSOR_TEST);
    const { views, together } = closeup(sk);
    element('near-hands').style.setProperty('--apart', String(1 - together));
    for (const { within, from, to, looking } of views) {
      const { left, bottom, width, height } = element(within).getBoundingClientRect();
      if (!width || !height) continue;
      // (both halves are measured from the element's edge, so that they meet with no gap)
      const [x0, x1, y, h] = [
        left - stage.left + from * width,
        left - stage.left + to * width,
        stage.bottom - bottom,
        height,
      ].map((x) => Math.round(x * devicePixelRatio)) as [number, number, number, number];
      const part = [x0, y, x1 - x0, h];
      on.viewport(...(part as [number, number, number, number]));
      on.scissor(...(part as [number, number, number, number]));
      on.clear(on.COLOR_BUFFER_BIT | on.DEPTH_BUFFER_BIT);
      const { view, eye } = lookedAt(looking, (x1 - x0) / h);
      drawScene(raised(view, -lift), eye, lift);
    }
    on.disable(on.SCISSOR_TEST);
  }
  function set(sk: Skeleton): number {
    let low = Infinity;
    for (const m of meshes) skinned(m.mesh, sk, m.out);
    const [skin, shirt] = meshes.map((m) => m.out) as [Float32Array, Float32Array];
    relax(shirt, skin);
    for (const m of meshes) {
      facing(m.out, m.tri, m.normals);
      for (let i = 1; i < m.out.length; i += 3) low = Math.min(low, m.out[i] as number);
      gl?.bindBuffer(gl.ARRAY_BUFFER, m.at);
      gl?.bufferData(gl.ARRAY_BUFFER, m.out, gl.DYNAMIC_DRAW);
      gl?.bindBuffer(gl.ARRAY_BUFFER, m.normal);
      gl?.bufferData(gl.ARRAY_BUFFER, m.normals, gl.DYNAMIC_DRAW);
    }
    posed = sk;
    return low;
  }
  return {
    set,
    drawSides(sides) {
      cleared(gl, canvas, ground);
      const stage = canvas.getBoundingClientRect();
      const root = body.h.parents.indexOf(-1);
      for (const { within, sk } of sides) {
        const { left, bottom, width, height } = within.getBoundingClientRect();
        if (!width || !height) continue;
        set(sk);
        const at = sk.wp[root] as V;
        const part = [left - stage.left, stage.bottom - bottom, width, height].map((x) =>
          Math.round(x * devicePixelRatio),
        ) as [number, number, number, number];
        gl.viewport(...part);
        const { view, eye } = viewing([at[0], 0.85, at[2]], width / height);
        drawScene(view, eye, 0);
      }
    },
    still(sk, on) {
      const flat = on.getContext('2d');
      if (!flat) throw new Error('This browser gives no 2D canvas, so a pose has no still.');
      const was = posed;
      cleared(gl, canvas, ground);
      set(sk);
      const [w, h] = [Math.min(on.width, canvas.width), Math.min(on.height, canvas.height)];
      const { middle, far } = framing(sk, w / h);
      const { view, eye } = viewing(middle, w / h, { ...AT_FIRST, far, mirrored: false });
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uEye as WebGLUniformLocation, eye);
      drawBody(view, 0);
      flat.clearRect(0, 0, on.width, on.height);
      flat.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, on.width, on.height);
      if (was) set(was);
    },
    looked: lookedFrom.looked,
    look: lookedFrom.look,
    mirrorView: lookedFrom.mirrorView,
    draw(lift, figure, over, head) {
      const [w, h] = cleared(gl, canvas, ground);
      const base = Math.round(rowOf(canvas) * devicePixelRatio);
      const high = Math.max(1, h - base - (canvas.clientWidth < NARROW ? Math.round(TITLE * devicePixelRatio) : 0));
      gl.viewport(0, base, w, high);
      const { view, eye } = viewing(mix(over, head, 1 - ease(0.8, 2.2, lookedFrom.looked().far)), w / high);
      drawScene(view, eye, lift);
      if (figure) {
        gl.uniform1i(uLit as WebGLUniformLocation, 0);
        gl.uniformMatrix4fv(uView as WebGLUniformLocation, false, view);
        const ends = figure.flatMap(([x, y, z]) => [x + BESIDE, y, z]);
        gl.bindVertexArray(sticks.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, sticks.at);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ends), gl.DYNAMIC_DRAW);
        gl.uniform3f(uColour as WebGLUniformLocation, 0.95, 0.8, 0.35);
        gl.drawArrays(gl.LINES, 0, ends.length / 3);
      }
      if (posed) drawCloseups(gl, posed, lift);
    },
  };
}
