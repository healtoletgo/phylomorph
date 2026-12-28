// The stage: our body skinned on the processor and drawn with WebGL2, lit simply, on a floor grid, and beside it on request the
// points of what it follows.
import { type Body, type Skeleton, skinned } from '../../../src/arising/body.ts';
import { ease, mix, type V } from '../../../src/arising/turns.ts';
import { fingersOf, type Points, SIDES } from '../points.ts';
import { say } from './messages.ts';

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

/** the points that are joined to draw a figure */
const LINES: [string, string][] = [
  ['shoulder.L', 'shoulder.R'],
  ['hip.L', 'hip.R'],
  ['head', 'neck'],
  ['neck', 'shoulder.L'],
  ['neck', 'shoulder.R'],
  ['nose', 'ear.L'],
  ['nose', 'ear.R'],
  ...SIDES.flatMap((s): [string, string][] => [
    [`shoulder.${s}`, `elbow.${s}`],
    [`elbow.${s}`, `wrist.${s}`],
    [`wrist.${s}`, `knuckle.index.${s}`],
    [`wrist.${s}`, `knuckle.little.${s}`],
    [`shoulder.${s}`, `hip.${s}`],
    [`hip.${s}`, `knee.${s}`],
    [`knee.${s}`, `ankle.${s}`],
    [`ankle.${s}`, `toe.${s}`],
    [`ankle.${s}`, `heel.${s}`],
    ...fingersOf(s).flatMap((joints) =>
      joints.map((joint, k): [string, string] => [k ? (joints[k - 1] as string) : `wrist.${s}`, joint]),
    ),
  ]),
];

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
  draw: (lift: number, figure: Points | null, over: V, head: V) => void;
  /** show it as a mirror does; nothing but the view is turned over */
  mirrorView: (on: boolean) => void;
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
export function stageOn(canvas: HTMLCanvasElement, body: Body): Stage {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl)
    throw new Error('This browser gives no WebGL2, so the body cannot be drawn. Use a current Chrome or Safari.');
  canvas.addEventListener('webglcontextlost', () => say('The graphics context was lost. Load the page again.'));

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
    { mesh: body.skin, tri: body.triangles, colour: [0.82, 0.62, 0.5] },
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

  const grid = made(false);
  const floor: number[] = [];
  for (let i = -20; i <= 20; i++) floor.push(i / 2, 0, -10, i / 2, 0, 10, -10, 0, i / 2, 10, 0, i / 2);
  gl.bindBuffer(gl.ARRAY_BUFFER, grid.at);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floor), gl.STATIC_DRAW);
  const sticks = made(false);

  // where it is looked at from: drag turns, scrolling comes nearer
  let [yaw, pitch, far] = [0.45, 0.18, 4];
  let held: [number, number] | null = null;
  let mirrored = false;
  canvas.addEventListener('pointerdown', (e) => {
    held = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    // (what is under the finger goes with it, in a mirror too)
    yaw += (e.clientX - held[0]) * (mirrored ? 0.008 : -0.008);
    pitch = Math.max(-0.1, Math.min(1.4, pitch + (e.clientY - held[1]) * 0.008));
    held = [e.clientX, e.clientY];
  });
  for (const end of ['pointerup', 'pointercancel'])
    canvas.addEventListener(end, () => {
      held = null;
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      far = Math.max(0.45, Math.min(12, far * Math.exp(e.deltaY * 0.001)));
    },
    { passive: false },
  );

  /** projection times the turn and place of the eye, column by column */
  function viewing(over: V, aspect: number): { view: Float32Array; eye: V } {
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const back: V = [sy * cp, sp, cy * cp];
    const right: V = [cy, 0, -sy];
    const up: V = [-sy * sp, cp, -cy * sp];
    const eye = over.map((x, i) => x + (back[i] as number) * far) as V;
    const d = (a: V) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
    const [f, near, end] = [2.4, 0.1, 60];
    const rows = [
      [...right, -d(right)].map((x) => ((mirrored ? -x : x) * f) / aspect),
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
  let posed = false;
  return {
    set(sk) {
      let low = Infinity;
      for (const m of meshes) {
        skinned(m.mesh, sk, m.out);
        facing(m.out, m.tri, m.normals);
        for (let i = 1; i < m.out.length; i += 3) low = Math.min(low, m.out[i] as number);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.at);
        gl.bufferData(gl.ARRAY_BUFFER, m.out, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.normal);
        gl.bufferData(gl.ARRAY_BUFFER, m.normals, gl.DYNAMIC_DRAW);
      }
      posed = true;
      return low;
    },
    mirrorView(on) {
      mirrored = on;
    },
    draw(lift, figure, over, head) {
      const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((x) => Math.round(x * devicePixelRatio)) as [
        number,
        number,
      ];
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      gl.viewport(0, 0, w, h);
      gl.clearColor(0.12, 0.14, 0.17, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      const { view, eye } = viewing(mix(over, head, 1 - ease(0.8, 2.2, far)), w / Math.max(1, h));
      gl.uniform3fv(uEye as WebGLUniformLocation, eye);
      const lifted = (by: number) => {
        const m = view.slice();
        for (let r = 0; r < 4; r++) m[12 + r] = (m[12 + r] as number) + (view[4 + r] as number) * by;
        gl.uniformMatrix4fv(uView as WebGLUniformLocation, false, m);
      };
      lifted(0);
      gl.uniform1i(uLit as WebGLUniformLocation, 0);
      gl.uniform3f(uColour as WebGLUniformLocation, 0.27, 0.3, 0.35);
      gl.bindVertexArray(grid.vao);
      gl.drawArrays(gl.LINES, 0, floor.length / 3);
      if (figure) {
        const ends: number[] = [];
        for (const [a, b] of LINES) {
          const [p, q] = [figure[a as keyof Points], figure[b as keyof Points]];
          if (p && q) ends.push(p[0] + BESIDE, p[1], p[2], q[0] + BESIDE, q[1], q[2]);
        }
        gl.bindVertexArray(sticks.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, sticks.at);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ends), gl.DYNAMIC_DRAW);
        gl.uniform3f(uColour as WebGLUniformLocation, 0.95, 0.8, 0.35);
        gl.drawArrays(gl.LINES, 0, ends.length / 3);
      }
      if (!posed) return;
      lifted(lift);
      gl.uniform1i(uLit as WebGLUniformLocation, 1);
      for (const m of meshes) {
        gl.uniform3fv(uColour as WebGLUniformLocation, m.colour);
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.tri.length, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}
