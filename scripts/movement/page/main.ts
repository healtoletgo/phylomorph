// The movement library's page: our body, the takes there are, and the webcam (meta/design/movement-library.md).
import { type Body, fk, type Pose, type Skeleton } from '../../../src/arising/body.ts';
import { plus, type V } from '../../../src/arising/turns.ts';
import { elbowsOf } from '../elbow.ts';
import { type Blendshapes, facer } from '../face.ts';
import { type Figure, figureOfBody, figureOfFace, figureOfPoints } from '../figure.ts';
import { type Entry, type Links, type Poses, poseOf } from '../library.ts';
import type { PackAlone } from '../opening.ts';
import type { Packed } from '../packs.ts';
import type { Points } from '../points.ts';
import type { Rules } from '../route.ts';
import { stoodFrom } from '../stood.ts';
import { named } from '../take.ts';
import { variantsIn } from '../variants.ts';
import { addressing, asked, type Shows, stopAt, takeName, tick } from './address.ts';
import { clocking, moves, oneAtTheEnd, onward, pressed, type Timed } from './clocking.ts';
import { copying } from './copying.ts';
import { sayFinishing, showEnds } from './ends.ts';
import { bodyFile, bytes, json, packFile, published } from './files.ts';
import { checkPlaced } from './filter.ts';
import { beginsIn, going, type Library } from './going.ts';
import { type Around, packsOn } from './keeping.ts';
import { endLoading, type Listed, readTake } from './list.ts';
import { listing } from './listing.ts';
import { element, entitle, get, say, words } from './messages.ts';
import { cameraPanel, type Live, type Reading, unseen } from './panel.ts';
import { player } from './player.ts';
import { poseFrom, takeFrom } from './provenance.ts';
import { sideBySide } from './sides.ts';
import { sheets } from './small.ts';
import { type Stage, stageOn } from './stage.ts';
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
/** have the stage see all of a move, once for each
 * @returns is told for each frame what the body goes through, or false where nothing is known of that */
function seeing(body: Body, stage: Stage): (of: Around | null | false, opened: boolean) => void {
  let key: object | false = false;
  return (of, opened) => {
    // (a way that is still being chosen is seen when it is known)
    const next = of ? of.key : false;
    if (of === null || next === key) return;
    key = next;
    // (as the page opens, it is as far off as its address says)
    stage.fit(of ? of.poses().flatMap((pose) => fk(body, pose).wp as V[]) : false, !opened);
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
/** all of it painted, or as it is: Arising's two looks */
function painting(stage: Stage): void {
  const painted = element<HTMLInputElement>('painted');
  painted.onchange = () => {
    stage.painted(painted.checked);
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
/** Space plays, where nothing else has the use of it */
function spacePlays(): void {
  addEventListener('keydown', (e) => {
    const on = e.target as HTMLElement;
    // (the camera has nothing to play)
    if (e.key !== ' ' || !element('play').offsetParent || on.closest('button, input, select, a, summary, video'))
      return;
    e.preventDefault();
    element('play').click();
  });
}
/** the body as the camera sees it, what is not seen at ease; and it is said what that is */
function followed(live: Live, seen: Sight, now: number) {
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
    pose: live.faced(live.retarget(points).pose, live.follow(seen.face, now)),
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
  ...{ seconds: () => of.play.seconds, gone: () => Math.min(of.seconds, of.play.seconds) },
  playing: () => of.going && moves(of.seconds, of.play.seconds),
  play() {
    [of.seconds, of.going] = pressed(of.seconds, of.going, of.play.seconds);
  },
  seek(to) {
    [of.seconds, of.going] = [to, false];
  },
});
const takeNow = (of: { take: Listed; seconds: number; going: boolean }): object => ({
  ...{ take: of.take.name, source: of.take.source, seconds: of.seconds, playing: of.going },
});
/** what the camera sees now, if it is anything new, on our body; and it is recorded if that is asked for */
function lookedNow(body: Body, live: Live, now: number) {
  const seen = live.camera.look();
  if (!seen) return null;
  live.record?.add(seen.points, seen.face);
  const made = followed(live, seen, now);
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
  const { yaw, pitch, far, byHand } = stage.looked();
  const degrees = (x: number): number => Math.round((x * 180) / Math.PI);
  const way = [degrees(yaw) % 360, degrees(pitch)] as const;
  return byHand ? [...way, Math.round(far * 100) / 100] : way;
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
  // (which side it is, is on a button where there is one way)
  if (pair && compared) entitle(named(pair.to), '');
}
type Opened = Library & Pick<PackAlone, 'offers'>;
/** all there is, or the one pack that the address asks for: a thirtieth of it. What is asked for is asked for at once. */
async function library(body: Promise<Body>, pack: string | undefined): Promise<Opened> {
  if (pack) {
    try {
      const [on, [told, stood]] = await Promise.all([body, packFile(pack)]);
      const variantsOf = (pose: Entry): readonly Entry[] => [pose];
      return { ...told, stood: stoodFrom(on, told.poses, stood), variantsOf, whole: false };
    } catch (error) {
      // (the website has only packs)
      if (published()) throw new Error(`The pack ${pack} could not be opened: ${words(error)}.`, { cause: error });
      say(`The pack ${pack} could not be opened by itself, so the whole library is loaded: ${words(error)}`);
    }
  }
  const [on, { poses, from }, rules, links, stood, packs] = await Promise.all([
    body,
    json<Pick<Poses, 'poses' | 'from'>>('poses.json'),
    json<Rules>('rules.json'),
    json<Links>('links.json'),
    bytes('stood.bin'),
    json<Packed[]>('packs.json'),
  ]);
  checkPlaced(poses);
  const variantsOf = variantsIn(poses);
  return {
    poses,
    from,
    rules,
    links,
    stood: stoodFrom(on, poses, stood),
    variantsOf,
    packs,
    offers: packs,
    whole: true,
  };
}
/** what takes and the webcam are read with, from all the poses: it is long to work out, so it is when the first of them is opened */
function readingWith(body: Body, { whole, poses }: Opened): () => Promise<Reading> {
  let made: Promise<Reading> | null = null;
  const make = async (): Promise<Reading> => {
    const [shapes, all] = await Promise.all([
      json<Blendshapes>('blendshapes.json'),
      whole ? poses : json<Poses>('poses.json').then((told) => told.poses),
    ]);
    const stands = poseOf(body, all[beginsIn(all)] as Entry); // (with its arms down)
    return { elbows: elbowsOf(body, all), stands, faced: facer(body, shapes) };
  };
  return () => {
    made ??= make().catch((error: unknown) => {
      // (whoever asks again has it tried again)
      made = null;
      throw error;
    });
    return made;
  };
}
/** open the page again with another pack, or with all there is */
function reopen(name: string | null): void {
  const to = new URLSearchParams(location.search);
  to.delete('at');
  if (name) to.set('pack', name);
  else to.delete('pack');
  element('list').replaceChildren();
  element('list').setAttribute('aria-busy', 'true');
  element('count').textContent = name ? `Loading ${name}…` : 'Loading all the poses…';
  location.search = to.toString();
}
interface Takes {
  takes: Listed[];
  broken: string[];
  /** whether this computer can generate more */
  generates: boolean;
}
async function takesNow(): Promise<Takes> {
  if (published()) return { takes: [], broken: [], generates: false };
  const all = (await (await get('takes.json')).json()) as Takes;
  const { takes, broken } = all;
  for (const one of broken) say(`A take is left out. ${one}`);
  if (!takes.length) say('There are no takes yet. Run movement.ts fetch cmu, then movement.ts read cmu.', 'note');
  return all;
}
/** what an address can ask for where there are only packs */
function onWebsite({ take, ...wants }: ReturnType<typeof asked>): ReturnType<typeof asked> {
  if (take) say(`The address asks for the take ${take}. Recordings are not on the website.`);
  return { ...wants, pack: wants.pack ?? 'Core' };
}
async function start(): Promise<void> {
  const wants = published() ? onWebsite(asked()) : asked();
  const reads = bodyFile();
  const [body, all] = await Promise.all([reads, library(reads, wants.pack)]);
  const stage = stageOn(element<HTMLCanvasElement>('stage'), body);
  const { stand, draw, now: stood } = standing(body, stage);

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
  let [posed, picked, opened] = [true, 0, false];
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
  const reading = readingWith(body, all);
  pose(trip.now());
  choosing((one) => {
    if (one === 'webcam') return cam.open();
    cam.stop();
    // (the camera's picture has gone, and the body goes back to its pose)
    if (!posed && !playing) arrive();
    list.of(one);
  });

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
    showEnds(trip.ends());
  };
  async function pick(t: Listed, seconds = 0, plays = true): Promise<void> {
    const mine = ++picked;
    const [take, { stands, elbows, faced }] = await Promise.all([readTake(t), reading()]);
    if (mine !== picked) return;
    cam.stop();
    playing = { take: t, play: player(body, take, stands, elbows, faced), seconds, going: plays };
    controls('take');
    posed = false;
    takeFrom(take);
    list.show();
  }
  const packs = packsOn(all.offers, (name) => {
    if (all.whole || name === all.packs[0]?.name) return trip.keepTo(name);
    opened = false;
    reopen(name);
  });
  const ways = () => (sides.on() ? sides : trip);
  const sayTime = clocking(() => (playing ? takeTimed(playing) : ways()));

  // the camera
  const cam = cameraPanel(body, reading, {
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

  for (const one of [painting, mirroring]) one(stage);
  copying(body, () => {
    const live = Boolean(cam.live());
    const doing = live ? { webcam: element('seen').textContent } : playing ? takeNow(playing) : ways().doing();
    return { sk: stood(), view: stage.looked(), times: spent, seen: live ? saw : null, doing };
  });

  const write = addressing(() =>
    playing || posed ? { ...(playing ? takeShown(playing) : moveShown(trip, ways())), look: lookedAt(stage) } : null,
  );
  /** the page as its address asks; a take can be asked for once it is known which there are */
  async function open(): Promise<void> {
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
  const see = seeing(body, stage);
  let before = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    const begun = performance.now();
    let [worked, looking] = [false, 0];
    try {
      if (playing) {
        if (playing.going) playing.seconds = onward(playing.seconds, dt * paceNow(), playing.play.seconds);
        const at = playing.play.at(Math.min(playing.seconds, playing.play.seconds));
        if (at.changed) {
          stand(at.sk, 0);
          worked = true;
        }
        figure = at.figure;
      } else if (cam.live()) {
        const seen = lookedNow(body, cam.live() as Live, now);
        if (seen) {
          [looking, saw, figure, worked] = [seen.taken, seen.points, seen.figure, true];
          spent.look += (seen.taken - spent.look) * 0.1;
          stand(seen.sk, null);
        }
      }
      const posing = posed && !playing && !cam.live();
      see(posing && (sides.on() ? sides : trip).around(), opened);
      worked ||= posing;
      if (posing && !sides.on()) pose(trip.after(dt));
      if (posing && sides.on()) stage.drawSides(sides.after(dt * paceNow()));
      else draw(element<HTMLInputElement>('figure').checked ? figure : null);
      if (!cam.live()) sayTime();
      if (opened) write(now);
      sayFinishing(trip.finishing() && !sides.asked());
    } catch (error) {
      say(`This could not be shown: ${words(error)}`);
      playing = null;
      cam.stop();
    }
    if (worked) spent.pose += (performance.now() - begun - looking - spent.pose) * 0.1;
  }
  sayMove();
  requestAnimationFrame(frame);
  if (!wants.take) await open();
  await loadList().catch((error: unknown) => {
    say(`The takes could not be listed: ${words(error)}`);
    takes = [];
    list.show();
  });
  if (wants.take) await open();
}
sheets();
spacePlays();
oneAtTheEnd();
start().catch((error: unknown) => {
  endLoading(element('list'), element('count'));
  say(`The page could not start: ${words(error)}`);
});
