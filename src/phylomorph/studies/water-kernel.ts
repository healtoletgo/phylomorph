// The water lab's kernel: a composition is JSON, a list of features over the lab. Four kinds (stream, vortex, wave, ramp)
// and the forms that apply to any of them (group, repeat, pulse, drift); words as in meta/design/water-vocabulary.md.
// This file is pure: it flattens a composition into at most MAX primitive records and, for a given time, into the floats the
// GPU reads (a 3 x MAX RGBA32F texture). The GPU sums each feature's flow u and relief h into two fields.
export const LX = 60; // the lab: x along the river, y across, metres
export const LY = 20;
export const MAX = 32;

export interface Pulse {
  period: number; // s
  in?: number; // s
  hold?: number; // s
  out?: number; // s
  depth?: number; // 0..1, how far the strength falls between pulses (default 1)
  phase?: number; // 0..1 of a period
}
export interface Repeat {
  count: number;
  spacing: number; // m
  direction?: number; // degrees
  alternate?: boolean; // flips the sign of every other copy
}
export interface Feature {
  kind: 'stream' | 'vortex' | 'wave' | 'ramp' | 'group';
  x?: number;
  y?: number;
  direction?: number; // degrees: stream and ramp flow, wave crest normal, group turn
  width?: number; // stream, ramp, and a wave's crest line
  speed?: number; // m/s: stream flow, wave speed over the ground
  bend?: number; // stream: sideways swing, m
  bendLength?: number;
  from?: number; // stream: x extent
  to?: number;
  radius?: number; // vortex core, or a wave's reach
  circulation?: number; // m2/s
  rate?: number; // m2/s
  length?: number; // wave: wavelength; ramp: how far the change lasts downstream
  height?: number; // relief, m (ramp: signed, negative a chute, positive a jump)
  vee?: number; // ramp: 0 a line; more, a V opening downstream
  span?: number; // ramp: half its length across
  pulse?: Pulse;
  drift?: boolean;
  repeat?: Repeat;
  with?: Feature[];
}
export interface Composition {
  features: Feature[];
}

export interface Prim {
  kind: number; // 0 stream, 1 vortex, 2 wave, 3 ramp
  x: number;
  y: number;
  a: number; // direction, radians
  p: [number, number, number, number, number, number]; // kind-specific, see the field shader
  sign: number;
  pulses: Pulse[];
  drift: boolean;
}
const KIND: Record<string, number> = { stream: 0, vortex: 1, wave: 2, ramp: 3 };
const rad = (d: number) => (d * Math.PI) / 180;

/** composition -> primitives. `warn` hears each problem in the composition's own words. */
export function flatten(c: Composition, warn: (msg: string) => void): Prim[] {
  const out: Prim[] = [];
  const walk = (
    f: Feature,
    ox: number,
    oy: number,
    turn: number,
    sign: number,
    pulses: Pulse[],
    drift: boolean,
    path: string,
  ): void => {
    const copies = f.repeat ? Math.max(1, Math.floor(f.repeat.count)) : 1;
    for (let i = 0; i < copies; i++) {
      const rd = rad(f.repeat?.direction ?? 0) + turn;
      const sp = (f.repeat?.spacing ?? 0) * i;
      // a feature's place is relative to its group, turned by the group's direction
      const lx = (f.x ?? 0) + Math.cos(rd - turn) * sp;
      const ly = (f.y ?? 0) + Math.sin(rd - turn) * sp;
      const wx = ox + lx * Math.cos(turn) - ly * Math.sin(turn);
      const wy = oy + lx * Math.sin(turn) + ly * Math.cos(turn);
      const sg = sign * (f.repeat?.alternate && i % 2 === 1 ? -1 : 1);
      let ps = pulses;
      if (f.pulse) {
        // copies of a pulsed feature are staggered through the period: a stream of boils, a street being shed
        const ph = (f.pulse.phase ?? 0) + (copies > 1 ? i / copies : 0);
        ps = [...pulses, { ...f.pulse, phase: ph }];
      }
      const dr = drift || !!f.drift;
      const here = `${path}${f.kind}${copies > 1 ? `#${i}` : ''}`;
      if (f.kind === 'group') {
        const t = turn + rad(f.direction ?? 0);
        for (const m of f.with ?? []) walk(m, wx, wy, t, sg, ps, dr, `${here}/`);
        continue;
      }
      if (f.with) warn(`${here}: only a group has "with"; ignored`);
      const a = rad(f.direction ?? 0) + turn;
      const k = KIND[f.kind];
      if (k === undefined) {
        warn(`${here}: unknown kind "${f.kind}" (stream, vortex, wave, ramp, group)`);
        continue;
      }
      let p: Prim['p'];
      if (k === 0) p = [f.width ?? 8, f.speed ?? 1, f.bend ?? 0, f.bendLength ?? 30, f.from ?? -1e4, f.to ?? 1e4];
      else if (k === 1)
        p = [f.radius ?? 1.2, f.circulation ?? 0, f.rate ?? 0, f.height ?? -0.05 * Math.abs(f.circulation ?? 0), 0, 0];
      else if (k === 2) p = [f.length ?? 5, f.height ?? 0.2, f.speed ?? 0, f.radius ?? 0, f.width ?? 40, 0];
      else p = [f.width ?? 1.2, f.height ?? -0.3, f.vee ?? 0, f.span ?? 6, f.length ?? 14, 0];
      out.push({ kind: k, x: wx, y: wy, a, p, sign: sg, pulses: ps, drift: dr });
    }
  };
  for (const f of c.features) walk(f, 0, 0, 0, 1, [], false, '');
  if (out.length > MAX) {
    warn(`the composition has ${out.length} features; the lab keeps the first ${MAX} and drops ${out.length - MAX}`);
    out.length = MAX;
  }
  return out;
}

/** a pulse's strength at time t, and the seconds since it last began */
export function pulseAt(p: Pulse, t: number): { env: number; since: number } {
  const T = Math.max(0.1, p.period);
  const since = ((((t / T + (p.phase ?? 0)) % 1) + 1) % 1) * T;
  const i = p.in ?? T * 0.25;
  const h = p.hold ?? T * 0.25;
  const o = p.out ?? T * 0.25;
  const ss = (x: number) => x * x * (3 - 2 * x);
  let s = 0;
  if (since < i) s = ss(since / Math.max(i, 1e-6));
  else if (since < i + h) s = 1;
  else if (since < i + h + o) s = 1 - ss((since - i - h) / Math.max(o, 1e-6));
  const d = p.depth ?? 1;
  return { env: 1 - d + d * s, since };
}

const bump = (x: number) => Math.exp(-((x * x) ** 2));
/** the streams' own velocity at a place (for drift: a feature is carried by the flow where it stands) */
export function streamVelocity(prims: Prim[], x: number, y: number): [number, number] {
  let ux = 0;
  let uy = 0;
  for (const q of prims) {
    if (q.kind !== 0) continue;
    const dx = x - q.x;
    const dy = y - q.y;
    const c = Math.cos(q.a);
    const s = Math.sin(q.a);
    const along = dx * c + dy * s;
    const across = -dx * s + dy * c - (q.p[2] as number) * Math.sin((2 * Math.PI * along) / (q.p[3] as number));
    const w = bump(across / (0.5 * (q.p[0] as number)));
    ux += c * (q.p[1] as number) * q.sign * w;
    uy += s * (q.p[1] as number) * q.sign * w;
  }
  return [ux, uy];
}

/** the floats for time t: MAX rows of 3 RGBA texels.
 *  texel 0: kind + 1 (0 is no feature), x, y, direction; texel 1: p0..p3; texel 2: strength (sign and pulses), p4, p5, 0 */
export function pack(prims: Prim[], t: number, data: Float32Array): number {
  data.fill(0);
  prims.forEach((q, i) => {
    let env = q.sign;
    let since = t;
    let timed = false;
    for (const p of q.pulses) {
      const r = pulseAt(p, t);
      env *= r.env;
      since = r.since;
      timed = true;
    }
    let x = q.x;
    let y = q.y;
    if (q.drift) {
      const [vx, vy] = streamVelocity(prims, q.x, q.y);
      x += vx * since;
      y += vy * since;
      if (!timed) x = ((x % LX) + LX) % LX;
    }
    const o = i * 12;
    data[o] = q.kind + 1;
    data[o + 1] = x;
    data[o + 2] = y;
    data[o + 3] = q.a;
    for (let j = 0; j < 4; j++) data[o + 4 + j] = q.p[j] as number;
    data[o + 8] = env;
    data[o + 9] = q.p[4] as number;
    data[o + 10] = q.p[5] as number;
  });
  return prims.length;
}
