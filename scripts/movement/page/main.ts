// The movement library's page: our body, the takes there are, and the webcam (meta/design/movement-library.md).
import { type Body, fk, type Pose, readBody, type Skeleton } from '../../../src/arising/body.ts';
import { plus, type V } from '../../../src/arising/turns.ts';
import { elbowsOf } from '../elbow.ts';
import { type Blendshapes, facer } from '../face.ts';
import { type Figure, figureOfBody, figureOfFace, figureOfPoints } from '../figure.ts';
import type { Links, Poses } from '../library.ts';
import type { Points } from '../points.ts';
import type { Rules } from '../route.ts';
import type { Take } from '../take.ts';
import { variantsIn } from '../variants.ts';
import { clocking, type Timed } from './clocking.ts';
import { copying } from './copying.ts';
import { filtering } from './filter.ts';
import { type Stage, stageOn } from './gl.ts';
import { going } from './going.ts';
import { endLoading, type Listed, pickRandom, showList, showPoses } from './list.ts';
import { element, get, say, words } from './messages.ts';
import { cameraPanel, type Live, unseen } from './panel.ts';
import { player } from './player.ts';
import { poseFrom, takeFrom } from './provenance.ts';
import { named, sideBySide } from './sides.ts';
import type { Sight } from './webcam.ts';

addEventListener('error', (e) => say(`The page failed: ${e.message}. Load it again.`));
addEventListener('unhandledrejection', (e) => say(`The page failed: ${words(e.reason)}`));
addEventListener('securitypolicyviolation', (e) =>
  say(`Stopped, as this page asks nothing of other hosts: ${e.blockedURI}`, 'note'),
);

/** what a camera sees, as high as it is when the whole body, with what is not seen of it, stands on the floor */
function grounded(points: Points, whole: Points): Points {
  const low = Math.min(...Object.values(whole).map((p) => p[1]));
  return Object.fromEntries(Object.entries(points).map(([name, p]) => [name, [p[0], p[1] - low, p[2]] as V]));
}
/** the body on the stage, looked at wherever it goes */
function standing(body: Body, stage: Stage) {
  const [root, top] = [body.h.parents.indexOf(-1), body.h.bones.indexOf('head')];
  let lift = 0;
  let over: V = [0, 0.85, 0];
  let head: V = [0, 1.6, 0];
  let now: Skeleton | null = null;
  return {
    now: () => now,
    /** set the body; `raised` is how far, or null to put what is lowest on the floor */
    stand(sk: Skeleton, raised: number | null): void {
      now = sk;
      const low = stage.set(sk);
      lift = raised ?? -low;
      const at = sk.wp[root] as V;
      over = [at[0], 0.85, at[2]];
      head = plus(sk.wp[top] as V, [0, lift + 0.05, 0]);
    },
    draw: (figure: Figure | null): void => stage.draw(lift, figure, over, head),
  };
}
/** the view, of the body and of the camera's picture alike: what is seen, and so kept, is never turned over */
function mirroring(stage: Stage): void {
  const mirror = element<HTMLInputElement>('mirror');
  mirror.onchange = () => {
    stage.mirrorView(mirror.checked);
    element('picture').classList.toggle('mirrored', mirror.checked);
  };
}
const KINDS = ['poses', 'takes', 'webcam'] as const;
type Kind = (typeof KINDS)[number];
function choosing(chosen: (kind: Kind) => void): void {
  for (const one of KINDS)
    element(one).onclick = () => {
      for (const each of KINDS) element(each).setAttribute('aria-pressed', String(each === one));
      element('listing').hidden = one === 'webcam';
      element('camera').hidden = one !== 'webcam';
      chosen(one);
    };
}
/** while something is recorded the other tabs wait: to leave would lose it */
function staying(now: boolean): void {
  for (const one of ['poses', 'takes']) element<HTMLButtonElement>(one).disabled = now;
}
/** the controls under the stage, and for a pose the way to it: those of what the body is doing */
function controls(of: 'going' | 'player' | null): void {
  element('going').hidden = element('way').hidden = of !== 'going';
  element('player').hidden = !of;
}
/** says how long a frame takes, twice a second */
function timing(): (spent: { look: number; pose: number }, live: boolean, now: number) => void {
  let shown = 0;
  return ({ look, pose }, live, now) => {
    if (now - shown <= 500) return;
    shown = now;
    element('times').textContent =
      `${live ? `seeing ${look.toFixed(1)} ms · ` : ''}moving and drawing ${pose.toFixed(1)} ms`;
  };
}
/** the body as the camera sees it, what is not seen at ease; and it is said what that is */
function followed(live: Live, seen: Sight, faced: ReturnType<typeof facer>, now: number) {
  const { points, relaxed } = live.relax(seen.points, now / 1000);
  const missing = unseen(relaxed);
  const kept = live.record ? ` Recording, ${live.record.frames()} frames.` : '';
  const said = !Object.keys(seen.points).length
    ? 'Nobody is seen. Step back so that the camera sees you.'
    : missing
      ? `Not seen, so at ease: ${missing}.`
      : '';
  element('seen').textContent = said + kept;
  return {
    pose: faced(live.retarget(points).pose, live.follow(seen.face, now)),
    seen: grounded(seen.points, points),
  };
}
/** a take that plays, and how far it is */
interface Playing {
  take: Listed;
  play: ReturnType<typeof player>;
  seconds: number;
  going: boolean;
}
/** the take as the slider and the clock are of it */
const takeTimed = (of: Playing): Timed => ({
  ...{ seconds: () => of.play.seconds, gone: () => of.seconds, playing: () => of.going },
  play() {
    of.going = !of.going;
  },
  seek(to) {
    of.seconds = to;
  },
});
const takeNow = (of: { take: Listed; seconds: number; going: boolean }): object => ({
  ...{ take: of.take.name, source: of.take.source, seconds: of.seconds, playing: of.going },
});
/** what the camera sees now, if it is anything new, on our body; and it is recorded if that is asked for */
function lookedNow(body: Body, live: Live, faced: ReturnType<typeof facer>, now: number) {
  const seen = live.camera.look();
  if (!seen) return null;
  live.record?.add(seen.points, seen.face);
  const made = followed(live, seen, faced, now);
  const sk = fk(body, made.pose);
  const figure = [...figureOfPoints(made.seen), ...(seen.face ? figureOfFace(body, sk, made.seen) : [])];
  return { sk, figure, points: seen.points, taken: seen.taken };
}
async function library() {
  const { poses, from } = (await (await get('poses.json')).json()) as Pick<Poses, 'poses' | 'from'>;
  const rules = (await (await get('rules.json')).json()) as Rules;
  const links = (await (await get('links.json')).json()) as Links;
  return { poses, from, rules, links, variantsOf: variantsIn(poses) };
}
interface Takes {
  takes: Listed[];
  broken: string[];
  /** whether this computer can generate more */
  generates: boolean;
}
async function takesNow(): Promise<Takes> {
  const all = (await (await get('takes.json')).json()) as Takes;
  const { takes, broken } = all;
  for (const one of broken) say(`A take is left out. ${one}`);
  if (!takes.length) say('There are no takes yet. Run movement.ts fetch cmu, then movement.ts read cmu.', 'note');
  return all;
}
async function start(): Promise<void> {
  const body = readBody(await (await get('body.bin')).arrayBuffer());
  const stage = stageOn(element<HTMLCanvasElement>('stage'), body);
  const { stand, draw, now: stood } = standing(body, stage);
  const faced = facer(body, (await (await get('blendshapes.json')).json()) as Blendshapes);
  const [list, search, count] = [element('list'), element<HTMLInputElement>('search'), element('count')];
  const figureBox = element<HTMLInputElement>('figure');

  // What the body is doing: going to a pose of the library, unless a take plays or the camera is open.
  let playing: Playing | null = null;
  /** the points beside the body: a take's own, what the camera sees, or for a pose, which has no recording of its own, the body's */
  let figure: Figure | null = null;
  const spent = { pose: 0, look: 0 };
  let saw: Points | null = null;

  const pose = (to: Pose): void => {
    const sk = fk(body, to);
    stand(sk, 0);
    figure = figureOfBody(body, sk);
  };
  // the poses
  let kind: Exclude<Kind, 'webcam'> = 'poses';
  // (whether the body is in a pose of the library, or on its way to one; and how many takes were asked for)
  let [posed, picked] = [true, 0];
  const { poses, from, rules, links, variantsOf } = await library();
  const arrive = () => {
    playing = null;
    picked++;
    cam.stop();
    posed = true;
    controls('going');
    sayFrom();
    listTakes();
    sides.update();
  };
  const trip = going(body, rules, poses, links, variantsOf, arrive, () => sides.asked());
  // (it begins standing with its arms down, which is how it stands at ease)
  const stands = trip.now();
  const elbows = elbowsOf(body, poses);
  pose(stands);
  choosing((one) => {
    if (one === 'webcam') return cam.open();
    cam.stop();
    kind = one;
    listTakes();
  });

  // the takes
  let [takes, generates]: [Listed[] | null, boolean] = [null, false];
  const sides = sideBySide(
    body,
    trip.between,
    trip.wayOf,
    () => ({ takes: takes ?? [], generates }),
    () => sayFrom(),
    () => loadList(),
  );
  const filters = filtering(
    body,
    () => poses,
    () => takes ?? [],
    () => listTakes(),
    variantsOf,
  );
  const listTakes = () => {
    filters.show(kind);
    if (kind === 'poses') {
      const here = posed ? trip.entry() : null;
      count.textContent = showPoses(list, poses, variantsOf, search.value, filters.poses, here, trip.go);
      return;
    }
    count.textContent = showList(list, takes, search.value, filters.takes.passes, playing?.take ?? null, (t) =>
      played(t),
    );
  };
  async function loadList(): Promise<void> {
    ({ takes, generates } = await takesNow());
    listTakes();
    if (posed) sayFrom();
    if (sides.asked()) sides.update();
  }
  const played = (t: Listed, seconds = 0): void => {
    pick(t, seconds).catch((error: unknown) => say(`${t.name} could not be played: ${words(error)}`));
  };
  /** say where the pose is from; what it was made from can be played, if it is on this computer */
  function sayFrom(): void {
    const pair = trip.between();
    if (pair && sides.asked()) element('way').textContent = `${named(pair.from)} → ${named(pair.to)}`;
    const takeOf = (name: string): Listed | undefined => takes?.find((t) => t.name === name);
    poseFrom(
      trip.entry(),
      from,
      (name) => Boolean(takeOf(name)),
      (name, seconds) => {
        const take = takeOf(name);
        if (take) played(take, seconds);
      },
    );
  }
  async function pick(t: Listed, seconds = 0): Promise<void> {
    const mine = ++picked;
    const url = `take/${encodeURIComponent(t.source)}/${encodeURIComponent(t.file)}`;
    const take = (await (await get(url)).json()) as Take;
    if (mine !== picked) return;
    cam.stop();
    playing = { take: t, play: player(body, take, stands, elbows, faced), seconds: 0, going: true };
    controls('player');
    posed = false;
    playing.seconds = seconds;
    takeFrom(take);
    listTakes();
  }
  search.oninput = listTakes;
  element('random').onclick = () => pickRandom(list);
  const ways = () => (sides.on() ? sides : trip);
  const sayTime = clocking(() => (playing ? takeTimed(playing) : ways()));

  // the camera
  const cam = cameraPanel(body, stands, elbows, {
    opened() {
      playing = null;
      picked++;
      posed = false;
      controls(null);
      element('about').textContent = 'Your webcam, now. Nothing of it is kept unless you record.';
      element('messages').replaceChildren();
      listTakes();
    },
    // (the body stays as it was last seen, and its figure with it)
    closed() {
      element('about').textContent = 'Your webcam, as it last saw you. It is closed.';
    },
    recording: staying,
    kept: loadList,
  });

  mirroring(stage);
  copying(body, () => {
    const live = Boolean(cam.live());
    const doing = live ? { webcam: element('seen').textContent } : playing ? takeNow(playing) : ways().doing();
    return { sk: stood(), view: stage.looked(), times: spent, seen: live ? saw : null, doing };
  });

  const sayTimes = timing();
  let before = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    const begun = performance.now();
    let [worked, looking] = [false, 0];
    try {
      if (playing) {
        if (playing.going) playing.seconds = (playing.seconds + dt) % Math.max(playing.play.seconds, 1e-3);
        const at = playing.play.at(playing.seconds);
        if (at.changed) {
          stand(at.sk, 0);
          worked = true;
        }
        figure = at.figure;
      } else if (cam.live()) {
        const seen = lookedNow(body, cam.live() as Live, faced, now);
        if (seen) {
          [looking, saw, figure, worked] = [seen.taken, seen.points, seen.figure, true];
          spent.look += (seen.taken - spent.look) * 0.1;
          stand(seen.sk, null);
        }
      }
      const posing = !playing && !cam.live();
      worked ||= posing;
      if (posing && !sides.on()) pose(trip.after(dt));
      if (posing && sides.on()) stage.drawSides(sides.after(dt * 2 ** Number(element<HTMLInputElement>('pace').value)));
      else draw(figureBox.checked ? figure : null);
      if (!cam.live()) sayTime();
    } catch (error) {
      say(`This could not be shown: ${words(error)}`);
      playing = null;
      cam.stop();
    }
    if (worked) spent.pose += (performance.now() - begun - looking - spent.pose) * 0.1;
    sayTimes(spent, Boolean(cam.live()), now);
  }
  requestAnimationFrame(frame);
  await loadList().catch((error: unknown) => {
    say(`The takes could not be listed: ${words(error)}`);
    takes = [];
    listTakes();
  });
}
start().catch((error: unknown) => {
  endLoading(element('list'), element('count'));
  say(`The page could not start: ${words(error)}`);
});
