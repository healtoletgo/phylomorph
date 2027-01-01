// The movement library's page: our body, the takes there are, and the webcam (meta/design/movement-library.md).
import { type Body, fk, type Pose, readBody, type Skeleton } from '../../../src/arising/body.ts';
import { plus, type V } from '../../../src/arising/turns.ts';
import { elbowsOf } from '../elbow.ts';
import { type Blendshapes, facer } from '../face.ts';
import { type Figure, figureOfBody, figureOfFace, figureOfPoints } from '../figure.ts';
import type { Links, Poses } from '../library.ts';
import type { Packed } from '../packs.ts';
import type { Points } from '../points.ts';
import type { Rules } from '../route.ts';
import { stoodFrom } from '../stood.ts';
import { named } from '../take.ts';
import { variantsIn } from '../variants.ts';
import { addressing, asked, type Shows, stopAt, takeName, tick } from './address.ts';
import { clocking, type Timed } from './clocking.ts';
import { copying } from './copying.ts';
import { endsOn } from './ends.ts';
import { type Stage, stageOn } from './gl.ts';
import { going, type Library } from './going.ts';
import { packsOn } from './keeping.ts';
import { endLoading, type Listed, readTake } from './list.ts';
import { listing } from './listing.ts';
import { element, entitle, get, say, words } from './messages.ts';
import { cameraPanel, type Live, unseen } from './panel.ts';
import { player } from './player.ts';
import { poseFrom, takeFrom } from './provenance.ts';
import { sideBySide } from './sides.ts';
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
    for (const one of ['picture', 'bar']) element(one).classList.toggle('mirrored', mirror.checked);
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
/** the controls are those of what the body is doing: style.css has which */
function controls(of: 'pose' | 'take' | 'webcam'): void {
  element('scene').parentElement?.setAttribute('data-kind', of);
}
/** the sources open over the stage, and close with their button, or Escape; Space plays, where nothing else has the use of it */
function keysAndSources(): void {
  const [open, sources] = [element('sources'), element('caption')];
  const show = (now: boolean): void => {
    sources.hidden = !now;
    open.setAttribute('aria-expanded', String(now));
  };
  open.onclick = () => show(sources.hasAttribute('hidden'));
  element('sources-close').onclick = () => {
    show(false);
    open.focus();
  };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') show(false);
    const on = e.target as HTMLElement;
    // (the camera has nothing to play)
    if (e.key !== ' ' || !element('play').offsetParent || on.closest('button, input, select, a, summary, video'))
      return;
    e.preventDefault();
    element('play').click();
  });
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
function sayCamera(open: boolean): void {
  entitle('Webcam', open ? 'live' : 'closed, as it last saw you');
  element('about').textContent = open
    ? 'Your webcam, now. Nothing of it is kept unless you record.'
    : 'Your webcam, as it last saw you. It is closed.';
}
const paceNow = (): number => Number(element<HTMLSelectElement>('pace').value);
type Trip = ReturnType<typeof going>;
/** the page as its address has it (address.ts): what is stopped is stopped there again */
const takeShown = (of: Playing): Partial<Shows> => ({
  ...{ take: takeName(of.take), ...(!of.going && { at: of.seconds }) },
});
function moveShown(trip: Trip, move: Timed): Partial<Shows> {
  const pair = trip.between();
  // (a move from the middle of another cannot be opened again just so: the link has it from the whole pose, and plays it)
  const stopped = !trip.midway() && !move.playing() && move.gone() < move.seconds();
  const pack = trip.pack();
  return {
    ...(pack && { pack }),
    pose: trip.posed(),
    ...(pair && { from: pair.from }),
    ...(stopped && { at: move.gone() }),
  };
}
function takeOf(name: string, takes: readonly Listed[]): Listed {
  const one = takes.find((take) => takeName(take) === name);
  if (!one) throw new Error(`The address asks for the take ${name}, which is not on this computer.`);
  return one;
}
function lookedAt(stage: Stage): Shows['look'] {
  const { yaw, pitch, far } = stage.looked();
  const degrees = (x: number): number => Math.round((x * 180) / Math.PI);
  return [degrees(yaw) % 360, degrees(pitch), Math.round(far * 100) / 100];
}
/** say what the pose is and where it is from; what it was made from can be played, if it is on this computer */
function sayPose(
  trip: Trip,
  from: Poses['from'],
  compared: boolean,
  takes: readonly Listed[],
  play: (take: Listed, seconds: number) => void,
): void {
  const called = new Map(takes.map((take) => [take.name, take]));
  poseFrom(
    trip.entry(),
    from,
    (name) => called.has(name),
    (name, seconds) => {
      const take = called.get(name);
      if (take) play(take, seconds);
    },
  );
  const pair = trip.between();
  if (pair && compared) entitle(`${named(pair.from)} → ${named(pair.to)}`, '');
}
async function library(body: Body): Promise<Library> {
  const { poses, from } = (await (await get('poses.json')).json()) as Pick<Poses, 'poses' | 'from'>;
  const rules = (await (await get('rules.json')).json()) as Rules;
  const links = (await (await get('links.json')).json()) as Links;
  const stood = stoodFrom(body, poses, await (await get('stood.bin')).arrayBuffer());
  const packs = (await (await get('packs.json')).json()) as Packed[];
  return { poses, from, rules, links, stood, variantsOf: variantsIn(poses), packs };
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

  // What the body is doing: going to a pose of the library, unless a take plays or the camera is open.
  let playing: Playing | null = null;
  /** the points beside the body: a take's own, what the camera sees, or for a pose, which has no recording of its own, the body's */
  let figure: Figure | null = null;
  const spent = { pose: 0, look: 0 };
  let saw: Points | null = null;

  const pose = (to: Pose): void => {
    stand(fk(body, to), 0);
    figure = figureOfBody(body, stood() as Skeleton);
  };
  // the poses: whether the body is in one of the library, or on its way to one; and how many takes were asked for
  let [posed, picked] = [true, 0];
  const all = await library(body);
  const arrive = () => {
    [playing, posed] = [null, true];
    picked++;
    cam.stop();
    controls('pose');
    sayMove();
    list.show();
    sides.update();
  };
  const known = () => posed && sayMove();
  const trip = going(body, all, arrive, known, () => sides.asked());
  const stands = trip.now(); // (with its arms down, which is how it stands at ease)
  const elbows = elbowsOf(body, all.poses);
  pose(stands);
  choosing((one) => {
    if (one === 'webcam') return cam.open();
    cam.stop();
    // (the camera's picture has gone, and the body goes back to its pose)
    if (!posed && !playing) arrive();
    list.of(one);
  });

  // the takes
  let [takes, generates]: [Listed[] | null, boolean] = [null, false];
  const sides = sideBySide(
    body,
    trip,
    () => ({ takes: takes ?? [], generates }),
    () => sayMove(),
    () => loadList(),
  );
  const list = listing(
    body,
    trip,
    all.variantsOf,
    () => takes,
    () => ({ pose: posed ? trip.entry() : null, take: playing?.take ?? null }),
    trip.go,
    (t) => played(t),
  );
  async function loadList(): Promise<void> {
    ({ takes, generates } = await takesNow());
    list.show();
    if (posed) sayMove();
    if (sides.asked()) sides.update();
  }
  const played = (t: Listed, seconds = 0): void => {
    pick(t, seconds).catch((error: unknown) => say(`${t.name} could not be played: ${words(error)}`));
  };
  const sayMove = (): void => {
    sayPose(trip, all.from, sides.asked(), takes ?? [], played);
    showEnds(trip.ends(), sides.asked());
  };
  async function pick(t: Listed, seconds = 0, plays = true): Promise<void> {
    const mine = ++picked;
    const take = await readTake(t);
    if (mine !== picked) return;
    cam.stop();
    playing = { take: t, play: player(body, take, stands, elbows, faced), seconds, going: plays };
    controls('take');
    posed = false;
    takeFrom(take);
    list.show();
  }
  const packs = packsOn(all.packs, trip.keepTo);
  const ways = () => (sides.on() ? sides : trip);
  const showEnds = endsOn(body, stage, ways);
  keysAndSources();
  const sayTime = clocking(() => (playing ? takeTimed(playing) : ways()));

  // the camera
  const cam = cameraPanel(body, stands, elbows, {
    opened() {
      [playing, posed] = [null, false];
      picked++;
      controls('webcam');
      sayCamera(true);
      element('messages').replaceChildren();
      list.show();
    },
    // (the body stays as it was last seen, and its figure with it)
    closed: () => sayCamera(false),
    recording: staying,
    kept: loadList,
  });

  mirroring(stage);
  copying(body, () => {
    const live = Boolean(cam.live());
    const doing = live ? { webcam: element('seen').textContent } : playing ? takeNow(playing) : ways().doing();
    return { sk: stood(), view: stage.looked(), times: spent, seen: live ? saw : null, doing };
  });

  const write = addressing(() =>
    playing || posed ? { ...(playing ? takeShown(playing) : moveShown(trip, ways())), look: lookedAt(stage) } : null,
  );
  let opened = false;
  /** the page as its address asks; a take can be asked for once it is known which there are */
  async function open(wants: Partial<Shows>): Promise<void> {
    if (wants.look) stage.look(wants.look);
    if (wants.pack) packs(wants.pack);
    const setOff = !wants.pose || (await trip.open(wants.pose, wants.from));
    if (wants.take) await openTake(wants.take, wants.at).catch((error: unknown) => say(words(error)));
    list.reveal();
    tick();
    // (how long the ways side by side are is known later; and whoever has picked something meanwhile has what they picked)
    if (!wants.take && wants.at !== undefined && setOff) {
      if (sides.asked()) sides.seek(wants.at);
      else stopAt(wants.at, trip);
    }
    opened = true;
  }
  async function openTake(name: string, at?: number): Promise<void> {
    // (whoever has picked something meanwhile has what they picked)
    if (picked > 0) return;
    element('takes').click();
    await pick(takeOf(name, takes ?? []), 0, at === undefined);
    if (playing && at !== undefined) stopAt(at, takeTimed(playing));
  }
  let before = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    const begun = performance.now();
    let [worked, looking] = [false, 0];
    try {
      if (playing) {
        if (playing.going) playing.seconds = (playing.seconds + dt * paceNow()) % Math.max(playing.play.seconds, 1e-3);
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
      const posing = posed && !playing && !cam.live();
      worked ||= posing;
      if (posing && !sides.on()) pose(trip.after(dt));
      if (posing && sides.on()) stage.drawSides(sides.after(dt * paceNow()));
      else draw(element<HTMLInputElement>('figure').checked ? figure : null);
      if (!cam.live()) sayTime();
      if (opened) write(now);
      element('toward').hidden = !posing || sides.asked() || trip.gone() >= trip.seconds();
    } catch (error) {
      say(`This could not be shown: ${words(error)}`);
      playing = null;
      cam.stop();
    }
    if (worked) spent.pose += (performance.now() - begun - looking - spent.pose) * 0.1;
  }
  sayMove();
  const ask = asked();
  requestAnimationFrame(frame);
  if (!ask.take) await open(ask);
  await loadList().catch((error: unknown) => {
    say(`The takes could not be listed: ${words(error)}`);
    takes = [];
    list.show();
  });
  if (ask.take) await open(ask);
}
start().catch((error: unknown) => {
  endLoading(element('list'), element('count'));
  say(`The page could not start: ${words(error)}`);
});
