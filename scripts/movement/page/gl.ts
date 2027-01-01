// The stage: our body skinned on the processor and drawn with WebGL2, lit simply, on a floor grid, and beside it on request the
// points of what it follows.
import { type Body, type Skeleton, skinned } from '../../../src/arising/body.ts';
import type { V } from '../../../src/arising/turns.ts';
import type { Figure } from '../figure.ts';
import { relaxer, uncovered } from '../shirt.ts';
import { closeupsOf, lookedAt } from './closeups.ts';
import {
  darkening,
  FLOOR_FRAGMENT,
  FLOOR_VERTEX,
  floorOn,
  PAINTED,
  PAINTS,
  type Reach,
  SUN,
  shadowed,
} from './floor.ts';
import { type Looked, lookingOn } from './looking.ts';
import { element, say } from './messages.ts';

/** the way to the light where nothing is painted */
const LAMP: V = [0.4, 0.8, 0.5];
const VERTEX = `#version 300 es
layout(location = 0) in vec3 at;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 part;
layout(location = 3) in vec3 rests;
uniform mat4 view;
out vec3 n;
out vec4 is;
out vec3 own;
void main() { n = normal; is = part; own = rests; gl_Position = view * vec4(at, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 n;
// (what is skin, an eye or inside the mouth, 0, 1 or 4; and of an eye, which way from its middle)
in vec4 is;
// (where it is on a body at rest: strokes lie there)
in vec3 own;
uniform vec3 colour;
uniform vec3 eye;
uniform bool lit;
uniform bool painted;
out vec4 out_colour;
${PAINTED}
/** a place for the brush: its strokes go along the trunk, the legs and the arms, which at rest hang a little out */
vec2 along(vec3 p) {
  float arm = smoothstep(0.17, 0.25, abs(p.x)) * smoothstep(0.8, 0.95, p.y);
  vec2 down = vec2(p.y, p.x + 0.7 * p.z);
  vec2 out_ = vec2(0.75 * abs(p.x) - 0.66 * p.y, 0.66 * abs(p.x) + 0.75 * p.y + 0.7 * p.z);
  return 1.1 * mix(down, out_, arm);
}
void main() {
  if (!lit) { out_colour = vec4(colour, 1.0); return; }
  vec3 its = colour;
  if (is.w > 0.5 && is.w < 1.5) {
    float front = normalize(is.xyz).z;
    its = front > 0.975 ? vec3(0.03) : front > 0.87 ? vec3(0.3, 0.2, 0.12) : vec3(0.9, 0.88, 0.85);
  } else if (is.w > 3.5) its = vec3(0.6, 0.28, 0.26);
  vec3 m = normalize(n);
  if (dot(m, eye) < 0.0) m = -m;
  if (painted) {
    vec2 on = along(own);
    vec2 strokes = strokesAt(on);
    // (the dabs move the edge between light and shade)
    float met = stepped(eased(dot(m, SUN)) + 0.10 * strokes.y, 4.0, 0.34);
    out_colour = vec4(shown(its * mix(vec3(1.0), brushed(on, strokes, 1.0), 0.6) * (DIRECT * litShare(met) + FILL * (0.85 + 0.25 * m.y))), 1.0);
    return;
  }
  float sun = max(dot(m, normalize(vec3(${LAMP.join(', ')}))), 0.0);
  float sky = 0.5 + 0.5 * m.y;
  out_colour = vec4(its * (0.25 + 0.3 * sky + 0.6 * sun), 1.0);
}`;

/** a stage narrower than this has its title over the body and not beside it, so the body is under this much of its top, CSS pixels */
const [NARROW, TITLE] = [600, 84];
/** which way the light is, and what of the floor's colour its shadow leaves */
const SHADES: Record<'painted' | 'plain', { sun: V; leaves: V }> = {
  painted: { sun: SUN, leaves: [0.64, 0.7, 0.85] },
  plain: { sun: LAMP, leaves: [0.45, 0.45, 0.45] },
};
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
  /** draw it all painted, or as it is */
  painted: (on: boolean) => void;
  /** where it is looked at from */
  looked: () => { yaw: number; pitch: number; far: number; mirrored: boolean; byHand: boolean };
  /** see all of these places, as the body goes through them on its move */
  fit: (points: readonly V[] | false, kept: boolean) => void;
  look: (from: Looked) => void;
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
function linked(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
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
/** how wide what stands at the right of the stage is, from top to bottom: the sources, or More in a low window */
function columnOf(canvas: HTMLCanvasElement): number {
  const stage = canvas.getBoundingClientRect();
  const columns = [element('caption'), element('rest')].map((one) => one.getBoundingClientRect());
  return Math.max(
    0,
    ...columns.map(({ width, height, left }) =>
      width < 0.8 * stage.width && height > 0.8 * stage.height ? stage.right - left : 0,
    ),
  );
}
/** the canvas as large as it is shown, and empty */
function cleared(on: WebGL2RenderingContext, canvas: HTMLCanvasElement, ground: V): [w: number, h: number] {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((x) => Math.round(x * devicePixelRatio)) as [
    number,
    number,
  ];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  on.clearColor(...ground, 1);
  on.clear(on.COLOR_BUFFER_BIT | on.DEPTH_BUFFER_BIT | on.STENCIL_BUFFER_BIT);
  on.enable(on.DEPTH_TEST);
  return [w, h];
}
/** its places and, for what is lit, its normals */
function made(gl: WebGL2RenderingContext, lit: boolean): Drawn {
  const [vao, at, normal] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer()];
  gl.bindVertexArray(vao);
  for (const [k, buffer] of (lit ? [at, normal] : [at]).entries()) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0);
  }
  return { vao, at, normal };
}
export function stageOn(canvas: HTMLCanvasElement, body: Body): Stage {
  const gl = canvas.getContext('webgl2', { antialias: true, stencil: true });
  if (!gl)
    throw new Error('This browser gives no WebGL2, so the body cannot be drawn. Use a current Chrome or Safari.');
  canvas.addEventListener('webglcontextlost', () => say('The graphics context was lost. Load the page again.'));

  const [ground, lines] = ['--stage', '--floor'].map(colourOf) as [V, V];
  const program = linked(gl, VERTEX, FRAGMENT);
  const [uView, uColour, uEye, uLit, uPainted] = ['view', 'colour', 'eye', 'lit', 'painted'].map((n) =>
    gl.getUniformLocation(program, n),
  );
  const { floor, paint } = floorOn(gl, linked(gl, FLOOR_VERTEX, FLOOR_FRAGMENT), ground, lines);
  let painted = false;

  const meshes = [
    {
      ...{ mesh: body.skin, tri: body.clothTriangles.length ? uncovered(body) : body.triangles },
      ...{ colour: [0.82, 0.62, 0.5], paint: PAINTS.skin },
    },
    { mesh: body.clothes, tri: body.clothTriangles, colour: [0.28, 0.4, 0.56], paint: PAINTS.clothes },
  ].map((m) => {
    const drawn = made(gl, true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.tri, gl.STATIC_DRAW);
    const n = m.mesh.pos.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, partsOf(body, m.mesh), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, m.mesh.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
    return { ...m, ...drawn, out: new Float32Array(n), normals: new Float32Array(n) };
  });
  if (!body.clothTriangles.length) say('This body file has no clothes, so the body is drawn without them.');

  const relax = relaxer(body);
  const sticks = made(gl, false);

  const lookedFrom = lookingOn(canvas);
  const { viewing, framed } = lookedFrom;
  let posed: Skeleton | null = null;
  const closeup = closeupsOf(body);
  function drawFloor(view: Float32Array, reach?: Reach): void {
    floor(view, painted, reach);
    gl?.useProgram(program);
    gl?.uniform1i(uPainted as WebGLUniformLocation, Number(painted));
  }
  function drawBody(view: Float32Array, eye: V, lift: number): void {
    if (!posed || !gl) return;
    gl.uniform3fv(uEye as WebGLUniformLocation, eye);
    gl.uniform1i(uLit as WebGLUniformLocation, 0);
    // (the body's shadow shows what it stands on, and what is over the floor)
    const { sun, leaves } = painted ? SHADES.painted : SHADES.plain;
    darkening(gl, () => drawMeshes(gl, shadowed(view, lift, sun), () => leaves));
    gl.uniform1i(uLit as WebGLUniformLocation, 1);
    drawMeshes(gl, raised(view, lift), (m) => (painted ? m.paint : m.colour));
  }
  function drawMeshes(
    on: WebGL2RenderingContext,
    view: Float32Array,
    colour: (m: (typeof meshes)[number]) => readonly number[],
  ): void {
    on.uniformMatrix4fv(uView as WebGLUniformLocation, false, view);
    for (const m of meshes) {
      on.uniform3fv(uColour as WebGLUniformLocation, colour(m));
      on.bindVertexArray(m.vao);
      on.drawElements(on.TRIANGLES, m.tri.length, on.UNSIGNED_SHORT, 0);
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
      on.clear(on.COLOR_BUFFER_BIT | on.DEPTH_BUFFER_BIT | on.STENCIL_BUFFER_BIT);
      const { view, eye } = lookedAt(looking, (x1 - x0) / h);
      const seen = raised(view, -lift);
      drawFloor(seen);
      drawBody(seen, eye, lift);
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
  function drawFigure(on: WebGL2RenderingContext, view: Float32Array, figure: Figure): void {
    // (beside the body it would be under the close-ups, so with those it is drawn over the body)
    const aside = element<HTMLInputElement>('closeups').checked ? 0 : BESIDE;
    if (!aside) on.disable(on.DEPTH_TEST);
    on.uniform1i(uLit as WebGLUniformLocation, 0);
    on.uniformMatrix4fv(uView as WebGLUniformLocation, false, view);
    const ends = figure.flatMap(([x, y, z]) => [x + aside, y, z]);
    on.bindVertexArray(sticks.vao);
    on.bindBuffer(on.ARRAY_BUFFER, sticks.at);
    on.bufferData(on.ARRAY_BUFFER, new Float32Array(ends), on.DYNAMIC_DRAW);
    on.uniform3f(uColour as WebGLUniformLocation, 0.95, 0.8, 0.35);
    on.drawArrays(on.LINES, 0, ends.length / 3);
    on.enable(on.DEPTH_TEST);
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
        const over: V = [at[0], 0.85, at[2]];
        const { view, eye } = viewing(framed(over, over, width / height), width / height);
        drawFloor(view);
        drawBody(view, eye, 0);
      }
    },
    looked: lookedFrom.looked,
    fit: lookedFrom.fit,
    look: lookedFrom.look,
    mirrorView: lookedFrom.mirrorView,
    painted(on) {
      if (on) paint();
      painted = on;
    },
    draw(lift, figure, over, head) {
      const [w, h] = cleared(gl, canvas, ground);
      const [base, beside] = [rowOf(canvas), columnOf(canvas)].map((x) => Math.round(x * devicePixelRatio)) as [
        number,
        number,
      ];
      const high = Math.max(1, h - base - (canvas.clientWidth < NARROW ? Math.round(TITLE * devicePixelRatio) : 0));
      const wide = Math.max(1, w - beside);
      const { view, eye } = viewing(framed(over, head, wide / high), wide / high);
      // (the floor goes on over the whole stage, round the part that the body stands in)
      gl.viewport(0, 0, w, h);
      drawFloor(view, [w / wide, beside / wide, h / high, (h - 2 * base) / high - 1]);
      gl.viewport(0, base, wide, high);
      drawBody(view, eye, lift);
      if (figure) drawFigure(gl, view, figure);
      if (posed) drawCloseups(gl, posed, lift);
    },
  };
}
