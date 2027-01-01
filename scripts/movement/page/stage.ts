// The stage: scenes of Phylomorph, each one person on level ground, drawn by Arising's own renderer as any page's would be
// (meta/design/library.md). The Eye of a scene stays where it is, so to go round the body is to turn it, and to come nearer to bring it near.
import type { Body, Pose, Skeleton } from '../../../src/arising/body.ts';
import { less, long, plus, type Q, qmul, turned, undo, type V } from '../../../src/arising/turns.ts';
import type { Figure } from '../figure.ts';
import { over as floorUnder } from '../floor.ts';
import { closeupsOf, type Looking } from './closeups.ts';
import { type Looked, lookingOn } from './looking.ts';
import { element, say, words } from './messages.ts';

/** what this page asks of a scene (src/arising/level.js) */
interface Scene {
  change: (part: {
    view?: { pan?: number; tilt?: number; fov?: number; look?: Look };
    eyeHeight?: number;
    people?: { pose?: Pose; facing?: number; where?: { x: number; z: number; up: number } }[];
  }) => void;
  project: (place: V) => [number, number] | null;
  close: () => void;
}
type Look = 'painted' | 'realistic';
type Open = (
  canvas: HTMLCanvasElement,
  text: string,
  given: { fail: (error: unknown, action?: string) => void },
) => Promise<Scene>;

/** the scene of every view: what it leaves out is the language's own, level ground on a fair summer morning */
const TEXT = `world {
  part someone = person { where = @N/3m; facing = 180°; pose = "Standing" }
}`;
/** the library as the build has it, and as another website would bring it */
const LIBRARY = '/arising/level.js';
/** a stage narrower than this has its title over the body and not beside it, so the body is under this much of its top, CSS pixels */
const [NARROW, TITLE] = [600, 84];
/** how far to the body's left its figure stands, metres */
const BESIDE = 1.1;
/** an Eye is no lower over the ground than this, metres, and looks no steeper down or up than this, degrees */
const [LOWEST, STEEPEST] = [0.03, 84];

export interface Stage {
  /** set the body as its bones stand, and return the lowest that its skin goes */
  set: (sk: Skeleton) => number;
  /** @param lift how much higher it stands @param over what it is looked at about, from afar, and @param head from near */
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

const degrees = (x: number): number => (x * 180) / Math.PI;
/** how high what is before the stage stands, where it fills it from side to side: the body is drawn over it there. It is the close-ups, which
 * in corners are not in its way, or what a small window opens from below (small.ts). */
function rowOf(canvas: HTMLElement): number {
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
function columnOf(canvas: HTMLElement): number {
  const stage = canvas.getBoundingClientRect();
  const columns = [element('caption'), element('rest')].map((one) => one.getBoundingClientRect());
  return Math.max(
    0,
    ...columns.map(({ width, height, left }) =>
      width < 0.8 * stage.width && height > 0.8 * stage.height ? stage.right - left : 0,
    ),
  );
}
/** how each joint is turned, from where the bones are */
function poseOf(body: Body, sk: Skeleton): Pose {
  const { parents } = body.h;
  const q = new Float32Array(4 * parents.length);
  parents.forEach((parent, i) => {
    const turn = sk.wq[i] as Q;
    q.set(parent < 0 ? turn : qmul(undo(sk.wq[parent] as Q), turn), 4 * i);
  });
  return { p: [...(sk.wp[parents.indexOf(-1)] as V)], q };
}
/** Where an Eye is that looks at a place of the body: round it, over the ground and how far off; and how far from the picture's middle to its
 * longer edge, and how far that place is from the middle to the right and up, CSS pixels, for a picture so large at a metre's distance. */
interface Seen {
  at: V;
  yaw: number;
  pitch: number;
  far: number;
  focal: number;
  off: [right: number, up: number];
  lift: number;
}
/** What a scene is changed to, to show a body so: it is turned, and put as far off as the Eye would have gone from it. */
function shownAs(pose: Pose, { at, yaw, pitch, far, focal, off: [right, up], lift }: Seen, long_: number) {
  const eye = at[1] + far * Math.sin(pitch);
  const away = far * Math.cos(pitch);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return {
    view: {
      pan: -degrees(Math.atan(right / focal)),
      tilt: -degrees(pitch) - degrees(Math.atan(up / focal)),
      fov: 2 * degrees(Math.atan(long_ / 2 / focal)),
    },
    eyeHeight: Math.max(LOWEST, eye),
    people: [
      {
        pose,
        facing: 180 + degrees(yaw),
        where: { x: -(at[0] * c - at[2] * s), z: -away - (at[0] * s + at[2] * c), up: lift },
      },
    ],
  };
}
/** Where the Eye is for a view from near. (It has its head level: what is up in a view that looks down is what is ahead.) */
function nearby({ eye, at, up, wide }: Looking, high: number, lift: number): Seen {
  const way = less(at, eye);
  const far = long(way);
  const steep = Math.asin(Math.max(-1, Math.min(1, way[1] / far)));
  const most = (STEEPEST * Math.PI) / 180;
  const pitch = Math.max(-most, Math.min(most, -steep));
  // (seen from straight over, which way is round is told by what is up there)
  const share = Math.max(0, Math.abs(way[1]) / far - 0.8) / 0.2;
  const size = long(up);
  const round = [0, 2].map((k) => ((way[k] as number) / far) * (1 - share) + ((up[k] as number) / size) * share);
  const yaw = Math.atan2(-(round[0] as number), -(round[1] as number));
  const [x, y, z] = plus(at, [0, lift, 0]);
  return { at: [x, y, z], yaw, pitch, far, focal: ((high / 2) * far) / wide, off: [0, 0], lift };
}

/** a scene on a canvas of its own, which is opened when it is first drawn; until then what it is changed to waits */
function sceneIn(canvas: HTMLCanvasElement, open: Promise<Open>, look: () => Look) {
  let scene: Scene | null = null;
  let waits: Parameters<Scene['change']>[0] | null = null;
  const fail = (error: unknown, action = 'Drawing'): void => say(`${action} failed: ${words(error)}`);
  let shows: Look | null = null;
  const change = (part: Parameters<Scene['change']>[0]): void => {
    if (!scene) {
      waits = part;
      return;
    }
    const wants = look();
    scene.change(shows === wants ? part : { ...part, view: { ...part.view, look: wants } });
    shows = wants;
  };
  open
    .then((opens) => opens(canvas, TEXT, { fail }))
    .then((made) => {
      scene = made;
      if (waits) change(waits);
      waits = null;
      canvas.dataset['ready'] = '';
    })
    .catch((error: unknown) => {
      fail(error, 'Opening the scene');
    });
  return { change, project: (place: V) => scene?.project(place) ?? null };
}
/** a canvas in a part of the page, under what is written there */
function canvasIn(within: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'view';
  within.prepend(canvas);
  return canvas;
}

/** The points of what the body follows, drawn over the scene. */
function figureOn(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser gives no canvas to draw the figure on. Use a current Chrome or Safari.');
  return (figure: Figure | null, placed: (at: V) => [number, number] | null): void => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((x) => Math.round(x * devicePixelRatio)) as [
      number,
      number,
    ];
    // (to give a canvas its size empties it)
    Object.assign(canvas, { width: w, height: h });
    if (!figure) return;
    context.scale(devicePixelRatio, devicePixelRatio);
    Object.assign(context, { strokeStyle: '#f2cc59', lineWidth: 1.5, lineCap: 'round' });
    context.beginPath();
    for (let i = 0; i + 1 < figure.length; i += 2) {
      const [a, b] = [placed(figure[i] as V), placed(figure[i + 1] as V)];
      if (!a || !b) continue;
      context.moveTo(...a);
      context.lineTo(...b);
    }
    context.stroke();
  };
}

export function stageOn(canvas: HTMLCanvasElement, body: Body): Stage {
  const open = import(LIBRARY).then(({ openLevel }: { openLevel: Open }) => openLevel);
  let looks: Look = 'painted';
  const look = (): Look => looks;
  // (a page that shows only ways side by side has neither)
  let first: { scene: ReturnType<typeof sceneIn>; lines: ReturnType<typeof figureOn> } | null = null;
  const main = () => {
    first ??= { scene: sceneIn(canvas, open, look), lines: figureOn(element<HTMLCanvasElement>('lines')) };
    return first;
  };
  const { looked, fit, look: lookFrom, mirrorView, framed, lensOf } = lookingOn(canvas);
  const closeup = closeupsOf(body);
  let pose: Pose | null = null;
  let posed: Skeleton | null = null;
  /** the scenes of the views from near and of the ways side by side, each made when it is first asked for */
  const more = new Map<string, { canvas: HTMLCanvasElement; scene: ReturnType<typeof sceneIn> }>();
  function another(name: string, within: HTMLElement) {
    const known = more.get(name);
    if (known) {
      if (known.canvas.parentElement !== within) within.prepend(known.canvas);
      return known;
    }
    const on = canvasIn(within);
    on.id = `view-${name}`;
    const made = { canvas: on, scene: sceneIn(on, open, look) };
    more.set(name, made);
    return made;
  }
  /** each view from near, in the element that it is for; one that is not shown has none */
  function drawCloseups(sk: Skeleton, of: Pose, lift: number): void {
    if (!element('near-face').offsetWidth) return;
    const { views, together } = closeup(sk);
    element('near-hands').style.setProperty('--apart', String(1 - together));
    for (const [i, { within, looking }] of views.entries()) {
      const { canvas: on, scene } = another(`near-${i}`, element(within));
      // (a hand's picture is as wide as both halves, and its middle goes to where they meet as the two become one)
      on.style.setProperty('--across', String(looking.across));
      const { clientWidth: w, clientHeight: h } = on;
      scene.change(shownAs(of, nearby(looking, h, lift), Math.max(w, h)));
    }
  }
  return {
    set(sk) {
      [posed, pose] = [sk, poseOf(body, sk)];
      const { hands, rest } = floorUnder(body, pose, sk);
      return Math.min(hands, rest);
    },
    drawSides(sides) {
      first?.lines(null, () => null);
      for (const [i, { within, sk }] of sides.entries()) {
        const { canvas: on, scene } = another(`side-${i}`, within);
        const { clientWidth: w, clientHeight: h } = on;
        if (!w || !h) continue;
        const at = sk.wp[body.h.parents.indexOf(-1)] as V;
        const over: V = [at[0], 0.85, at[2]];
        const about = framed(over, over, w / h);
        const { yaw, pitch, far } = looked();
        const focal = (lensOf(w / h) * h) / 2;
        scene.change(
          shownAs(poseOf(body, sk), { at: about, yaw, pitch, far, focal, off: [0, 0], lift: 0 }, Math.max(w, h)),
        );
      }
    },
    looked,
    fit,
    look: lookFrom,
    mirrorView(on) {
      mirrorView(on);
      for (const one of ['stage', 'lines', 'parts']) element(one).classList.toggle('mirrored', on);
    },
    painted(on) {
      looks = on ? 'painted' : 'realistic';
    },
    draw(lift, figure, over, head) {
      const [w, h] = [canvas.clientWidth, canvas.clientHeight];
      if (!pose || !posed || !w || !h) return;
      // (the scene is over the whole stage, and the body in the middle of the part that nothing covers)
      const [base, beside, title] = [rowOf(canvas), columnOf(canvas), w < NARROW ? TITLE : 0];
      const [wide, high] = [Math.max(1, w - beside), Math.max(1, h - base - title)];
      const about = framed(over, head, wide / high);
      const { yaw, pitch, far, mirrored } = looked();
      const focal = (lensOf(wide / high) * high) / 2;
      const off: [number, number] = [(mirrored ? beside : -beside) / 2, (base - title) / 2];
      const seen: Seen = { at: about, yaw, pitch, far, focal, off, lift };
      const shown = shownAs(pose, seen, Math.max(w, h));
      const { scene, lines } = main();
      scene.change(shown);
      const { where } = shown.people[0] as { where: { x: number; z: number } };
      // (beside the body it would be under the close-ups, so with those it is drawn over the body)
      const aside = element<HTMLInputElement>('closeups').checked ? 0 : BESIDE;
      const round: Q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
      lines(figure, ([x, y, z]) => scene.project(plus(turned(round, [x + aside, y, z]), [where.x, 0, where.z])));
      drawCloseups(posed, pose, lift);
    },
  };
}
