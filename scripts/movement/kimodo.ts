// Moves between two poses made by NVIDIA's Kimodo on this computer, each kept as a take (meta/design/movement-library.md). The model is
// told where the joints are in the first pose and in the last, on its own skeleton, and makes all that is between.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { fk, type Pose } from '../../src/arising/body.ts';
import {
  about,
  frameTo,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  times,
  turned,
  turnTo,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { headPoints } from './fitted.ts';
import { kept } from './kept.ts';
import { POINTS, type Points, pointsOf, SIDES } from './points.ts';
import { body } from './rig.ts';
import { facing } from './shape.ts';
import { type Between, checked, type Take } from './take.ts';

export const RATE = 30;
/** how many are made at once, and the shortest and longest that the model makes, frames */
export const SEEDS = [17, 41, 83];
const [SHORTEST, LONGEST] = [24, 300];
const REVISION = '0e3c89024d896064b6851201373f7834784a386b';
export const MODEL = `Kimodo-SOMA-RP-v1.2, ${REVISION}`;
/** joints that go slower than this between them are still, metres a second, and for so long that they wait, frames */
const [STILL, WAITS] = [0.12, 9];
/** and that only where they are this near to the pose, metres: some stop short of it, and go on */
const THERE = 0.04;

interface Bones {
  bones: [name: string, parent: string | null][];
  rest: V[];
}
export interface Made {
  seed: number;
  joints: V[][];
  turns: [V, V, V][][];
}
const needs = (): string[] =>
  ['env/bin/python', 'src/kimodo', 'soma.json', 'weights/Kimodo-SOMA-RP-v1.2/model.safetensors'].map((one) =>
    kept('kimodo', one),
  );
/** whether the model is on this computer */
export const hasKimodo = (): boolean => needs().every((one) => fs.existsSync(one));

const X: V = [1, 0, 0];
const SIDE = { L: 'Left', R: 'Right' } as const;
/** a turn from its matrix, row by row */
function turnOf([[a, b, c], [d, e, f], [g, h, i]]: [V, V, V]): Q {
  const w = Math.sqrt(Math.max(0, 1 + a + e + i)) / 2;
  const x = (Math.sqrt(Math.max(0, 1 + a - e - i)) / 2) * (h < f ? -1 : 1);
  const y = (Math.sqrt(Math.max(0, 1 - a + e - i)) / 2) * (c < g ? -1 : 1);
  const z = (Math.sqrt(Math.max(0, 1 - a - e + i)) / 2) * (d < b ? -1 : 1);
  const all = Math.hypot(x, y, z, w);
  return [x / all, y / all, z / all, w / all];
}
const legOf = (hip: V, knee: V, ankle: V): number => long(less(hip, knee)) + long(less(knee, ankle));

/** the model's skeleton: its 30 joints that are asked for, and the 77 it answers with */
export function skeleton() {
  const read = JSON.parse(fs.readFileSync(kept('kimodo', 'soma.json'), 'utf8')) as Record<
    'somaskel30' | 'somaskel77',
    Bones
  >;
  const at = (name: string): V => {
    const i = read.somaskel77.bones.findIndex(([bone]) => bone === name);
    if (i < 0) throw new Error(`Kimodo's skeleton has no joint "${name}".`);
    return read.somaskel77.rest[i] as V;
  };
  const ours = pointsOf(body, fk(body, { p: [0, 0, 0], q: still() })) as Required<Points>;
  const scale =
    legOf(at('LeftLeg'), at('LeftShin'), at('LeftFoot')) / legOf(ours['hip.L'], ours['knee.L'], ours['ankle.L']);
  return { read, at, ours, scale };
}
const still = (): Float32Array =>
  Float32Array.from({ length: body.h.bones.length * 4 }, (_, i) => (i % 4 === 3 ? 1 : 0));

/** where the model's 30 joints are when its body stands as ours does: every part goes the same way, by its own lengths */
export function jointsAs({ read, at, scale }: ReturnType<typeof skeleton>, pose: Pose): V[] {
  const sk = fk(body, pose);
  const p = pointsOf(body, sk) as Required<Points>;
  const own = (bone: string): Q => sk.wq[body.h.bones.indexOf(bone)] as Q;
  const [hips, chest] = [mix(p['hip.L'], p['hip.R'], 0.5), mix(p['shoulder.L'], p['shoulder.R'], 0.5)];
  const restUp = unit(less(mix(at('LeftArm'), at('RightArm'), 0.5), mix(at('LeftLeg'), at('RightLeg'), 0.5)));
  const up = unit(less(chest, hips));
  const low = frameTo(restUp, X, up, less(p['hip.L'], p['hip.R']));
  const high = frameTo(restUp, X, up, less(p['shoulder.L'], p['shoulder.R']));
  const head = own('head');
  const turns: Record<string, Q> = {
    ...{ Hips: low, Spine1: slerp(low, high, 1 / 3), Spine2: slerp(low, high, 2 / 3), Chest: high },
    ...{ Neck1: slerp(high, head, 1 / 3), Neck2: slerp(high, head, 2 / 3), Head: head },
  };
  for (const side of SIDES) {
    const S = SIDE[side];
    const goes = (bone: string, next: string, from: V, to: V, by: Q): Q => {
      const turn = qmul(turnTo(turned(by, unit(less(at(S + next), at(S + bone)))), unit(less(to, from))), by);
      turns[S + bone] = turn;
      return turn;
    };
    const shoulder = qmul(high, qmul(undo(own('spine01')), own(`clavicle.${side}`)));
    turns[`${S}Shoulder`] = shoulder;
    const upper = goes('Arm', 'ForeArm', p[`shoulder.${side}`], p[`elbow.${side}`], shoulder);
    goes('ForeArm', 'Hand', p[`elbow.${side}`], p[`wrist.${side}`], upper);
    const [index, little, wrist] = [p[`knuckle.index.${side}`], p[`knuckle.little.${side}`], p[`wrist.${side}`]];
    const [i, l, w] = [at(`${S}HandIndex2`), at(`${S}HandPinky2`), at(`${S}Hand`)];
    const ahead = unit(less(mix(index, little, 0.5), wrist));
    turns[`${S}Hand`] = frameTo(unit(less(mix(i, l, 0.5), w)), less(i, l), ahead, less(index, little));
    goes(
      'Shin',
      'Foot',
      p[`knee.${side}`],
      p[`ankle.${side}`],
      goes('Leg', 'Shin', p[`hip.${side}`], p[`knee.${side}`], low),
    );
    turns[`${S}Foot`] = own(`foot.${side}`);
  }
  const { bones, rest } = read.somaskel30;
  const placed = new Map<string, V>();
  for (const [i, [bone, parent]] of bones.entries()) {
    if (!parent) {
      placed.set(bone, [0, 0, 0]);
      continue;
    }
    const k = bones.findIndex(([name]) => name === parent);
    const off = turned((turns[parent] ?? head) as Q, less(rest[i] as V, rest[k] as V));
    placed.set(bone, plus(placed.get(parent) as V, off));
  }
  const of = (bone: string): V => placed.get(bone) as V;
  // (it is set down where ours is, with what is lowest of it as high)
  const off = less(times(hips, scale), mix(of('LeftLeg'), of('RightLeg'), 0.5));
  const same = SIDES.flatMap((side): [V, V][] => {
    const S = SIDE[side];
    return [
      ...([
        ['Foot', 'ankle'],
        ['ToeBase', 'toe'],
        ['Shin', 'knee'],
        ['Hand', 'wrist'],
        ['Leg', 'hip'],
      ] as const),
    ].map(([bone, point]) => [p[`${point}.${side}`], of(S + bone)]);
  });
  const [ours, theirs] = same.sort((a, b) => a[0][1] - b[0][1])[0] as [V, V];
  off[1] = ours[1] * scale - theirs[1];
  return bones.map(([bone]) => plus(of(bone), off));
}
/** so many frames at each end are not looked at for the fastest */
const EDGES = 3;
/** What was made without the waits before and after it, as the model fills the time that it is given: from its fastest frame, to where it
 * is as good as still for a while, either way. */
export function moves({ seed, joints, turns }: Made): Made {
  const between = (a: V[], b: V[]): number => a.reduce((sum, p, k) => sum + long(less(p, b[k] as V)), 0) / a.length;
  const fast = joints.map((now, i) => {
    const before = joints[Math.max(0, i - 1)] as V[];
    return between(now, before) * RATE;
  });
  // (the last frames may jump to the pose that was asked for: what is fastest is looked for between the ends, or no move would be left)
  const most = Math.max(...fast.slice(EDGES, -EDGES));
  if (most < STILL) throw new Error('Kimodo made a body that never moves.');
  const slow = Math.max(STILL, 0.12 * most);
  const until = (way: 1 | -1): number => {
    const pose = (way > 0 ? joints.at(-1) : joints[0]) as V[];
    let [i, waits] = [fast.indexOf(most, EDGES), 0];
    while (i > 0 && i < fast.length - 1 && waits < WAITS) {
      i += way;
      waits = (fast[i] as number) < slow && between(joints[i] as V[], pose) < THERE ? waits + 1 : 0;
    }
    return i;
  };
  const [first, last] = [until(-1), until(1) + 1];
  return { seed, joints: joints.slice(first, last), turns: turns.slice(first, last) };
}
/** one that was made, as the points of a take, put back where our body was */
export function pointsMade(kin: ReturnType<typeof skeleton>, { joints, turns }: Made, back: (p: V) => V): V[][] {
  const index = new Map(kin.read.somaskel77.bones.map(([bone], i) => [bone, i]));
  return joints.map((at, k) => {
    const turn = turns[k] as [V, V, V][];
    const of = (bone: string): V => at[index.get(bone) as number] as V;
    const by = (bone: string): Q => turnOf(turn[index.get(bone) as number] as [V, V, V]);
    const p: Points = { neck: of('Neck1'), ...headPoints(of('Head'), by('Head'), kin.scale) };
    for (const side of SIDES) {
      const S = SIDE[side];
      for (const [name, bone] of [
        ...([
          ['shoulder', 'Arm'],
          ['elbow', 'ForeArm'],
          ['wrist', 'Hand'],
        ] as const),
        ...([
          ['knuckle.index', 'HandIndex2'],
          ['knuckle.little', 'HandPinky2'],
        ] as const),
        ...([
          ['hip', 'Leg'],
          ['knee', 'Shin'],
          ['ankle', 'Foot'],
        ] as const),
      ])
        p[`${name}.${side}`] = of(S + bone);
      // (the two bodies' feet are of other shapes: how it is turned is kept, by our own foot)
      const foot = less(kin.ours[`toe.${side}`], kin.ours[`ankle.${side}`]);
      p[`toe.${side}`] = plus(of(`${S}Foot`), turned(by(`${S}Foot`), times(foot, kin.scale)));
    }
    return MADE_OF.map((name) => back(p[name] as V));
  });
}
export const MADE_OF = POINTS.filter((name) =>
  /^(head|nose|neck|ear|shoulder|elbow|wrist|knuckle\.(index|little)|hip|knee|ankle|toe)(\.|$)/.test(name),
);

/** how far what was made is from the two poses it was asked for, metres */
function missedBy({ read }: ReturnType<typeof skeleton>, { joints }: Made, first: V[], last: V[]): [number, number] {
  const which = read.somaskel30.bones.map(([bone]) => read.somaskel77.bones.findIndex(([name]) => name === bone));
  const from = (asked: V[], got: V[]): number =>
    asked.reduce((sum, p, k) => sum + long(less(p, got[which[k] as number] as V)), 0) / asked.length;
  return [from(first, joints[0] as V[]), from(last, joints.at(-1) as V[])];
}
let busy = false;
/** Make moves from one pose to another, and keep them as takes.
 * @param start the first pose, and @param end the last, where a way of ours sets it down @param seconds how long ours takes */
export async function makeMoves(between: Between, start: Pose, end: Pose, seconds: number): Promise<number> {
  if (!hasKimodo()) throw new Error(`Kimodo is not on this computer: ${needs().join(', ')} are needed.`);
  if (busy) throw new Error('Kimodo is making others now. Wait until they are done.');
  busy = true;
  try {
    const kin = skeleton();
    // (the model likes a body that begins in the middle, facing ahead)
    const yaw = facing(body, fk(body, start));
    const [first, last] = [start, end].map((pose) => jointsAs(kin, pose)) as [V[], V[]];
    const origin: V = [(first[0] as V)[0], 0, (first[0] as V)[2]];
    const put = (joints: V[]): V[] => joints.map((p) => turned(about(-yaw), less(p, origin)));
    const frames = Math.max(SHORTEST, Math.min(LONGEST, Math.round(seconds * RATE) + 1));
    const made = await run({ frames, seeds: SEEDS, start: put(first), end: put(last) });
    const id = createHash('sha256').update(JSON.stringify(between)).digest('hex').slice(0, 16);
    const said = `${between.from.pose} → ${between.to.pose}`;
    fs.mkdirSync(kept('takes', 'kimodo'), { recursive: true });
    made.map(moves).forEach((one, k) => {
      const points = pointsMade(kin, one, (p) => plus(turned(about(yaw), p), origin));
      const take: Take = {
        ...{ format: 'take 1', name: `kimodo ${id} ${k + 1}`, person: 'nobody: a model made it' },
        ...{ says: `${said}, seed ${one.seed}`, sizes: 'measured' },
        generated: {
          model: MODEL,
          seed: one.seed,
          between,
          missed: missedBy(kin, one, put(first), put(last)),
        },
        source: {
          url: 'https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2',
          licence:
            'the model: NVIDIA Open Model License, https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/, by which NVIDIA claims nothing in what it makes. The moves themselves are kept on this computer; ways learned from them are in the library (generate.ts)',
          credit: `Made by NVIDIA ${MODEL}, with no words and seed ${one.seed}`,
          sha256: createHash('sha256').update(JSON.stringify(one.joints)).digest('hex'),
        },
        ...{ worked: [], points: MADE_OF, times: points.map((_, i) => i / RATE), frames: points },
      };
      fs.writeFileSync(kept('takes', 'kimodo', `${id}-${k + 1}.json`), JSON.stringify(checked(take)));
    });
    return made.length;
  } finally {
    busy = false;
  }
}
/** Make many, to be found in the folder `out` under their ids: this may take hours, and says on stderr how far it is. */
export function runMany(jobs: readonly object[], out: string): Promise<void> {
  if (!hasKimodo()) throw new Error(`Kimodo is not on this computer: ${needs().join(', ')} are needed.`);
  const script = new URL('kimodo.py', import.meta.url).pathname;
  return new Promise((done, fail) => {
    const python = spawn(kept('kimodo', 'env/bin/python'), ['-W', 'ignore', script, kept('kimodo'), out], {
      stdio: ['pipe', 'ignore', 'inherit'],
    });
    python.on('error', fail);
    python.stdin?.on('error', fail);
    python.on('close', (code, signal) =>
      code === 0 ? done() : fail(new Error(`Kimodo stopped (${signal ?? code}). What it said is above.`)),
    );
    python.stdin?.end(JSON.stringify({ jobs }));
  });
}
/** the longest that three may take, ms */
const PATIENCE = 180_000;
function run(asked: object): Promise<Made[]> {
  const script = new URL('kimodo.py', import.meta.url).pathname;
  return new Promise((done, fail) => {
    const python = spawn(kept('kimodo', 'env/bin/python'), ['-W', 'ignore', script, kept('kimodo')], {
      timeout: PATIENCE,
    });
    const [out, err]: [Buffer[], Buffer[]] = [[], []];
    python.stdout.on('data', (part: Buffer) => out.push(part));
    python.stderr.on('data', (part: Buffer) => err.push(part));
    python.on('error', fail);
    python.stdin.on('error', fail);
    python.on('close', (code, signal) => {
      const said = Buffer.concat(err).toString('utf8');
      process.stderr.write(said);
      if (code !== 0) return fail(new Error(`Kimodo stopped (${signal ?? code}): ${said.trim().split('\n').at(-1)}`));
      try {
        done(JSON.parse(Buffer.concat(out).toString('utf8')) as Made[]);
      } catch (error) {
        fail(new Error('What Kimodo made could not be read.', { cause: error }));
      }
    });
    python.stdin.end(JSON.stringify(asked));
  });
}
