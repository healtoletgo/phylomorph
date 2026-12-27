// The movement library's page: our body, the takes there are, and the webcam (meta/design/movement-library.md).
import { fk, readBody, type Skeleton } from '../../../src/arising/body.ts';
import type { V } from '../../../src/arising/turns.ts';
import type { Entry, Links } from '../library.ts';
import type { Points } from '../points.ts';
import type { Rules } from '../route.ts';
import type { Take } from '../take.ts';
import { stageOn } from './gl.ts';
import { going } from './going.ts';
import { type Listed, showList, showPoses } from './list.ts';
import { element, get, say, words } from './messages.ts';
import { cameraPanel, type Live } from './panel.ts';
import { player } from './player.ts';

addEventListener('error', (e) => say(`The page failed: ${e.message}. Load it again.`));
addEventListener('unhandledrejection', (e) => say(`The page failed: ${words(e.reason)}`));
addEventListener('securitypolicyviolation', (e) =>
  say(`Stopped, as this page asks nothing of other hosts: ${e.blockedURI}`, 'note'),
);

async function start(): Promise<void> {
  const body = readBody(await (await get('body.bin')).arrayBuffer());
  const stage = stageOn(element<HTMLCanvasElement>('stage'), body);
  const [list, search, count] = [element('list'), element<HTMLInputElement>('search'), element('count')];
  const [playButton, seek, figureBox] = [
    element<HTMLButtonElement>('play'),
    element<HTMLInputElement>('seek'),
    element<HTMLInputElement>('figure'),
  ];

  // What the body is doing: going to a pose of the library, unless a take plays or the camera is open.
  let playing: { take: Listed; play: ReturnType<typeof player>; seconds: number; going: boolean } | null = null;
  let lift = 0;
  let over: V = [0, 0.85, 0];
  let figure: Points | null = null;
  const spent = { pose: 0, look: 0 };

  /** set the body; `raised` is how far, or null to put what is lowest on the floor */
  function stand(sk: Skeleton, raised: number | null): void {
    const low = stage.set(sk);
    lift = raised ?? -low;
    const root = sk.wp[body.h.parents.indexOf(-1)] as V;
    over = [root[0], 0.85, root[2]];
  }

  // the poses
  let kind: 'poses' | 'takes' = 'poses';
  const poses = ((await (await get('poses.json')).json()) as { poses: Entry[] }).poses;
  const rules = (await (await get('rules.json')).json()) as Rules;
  const links = (await (await get('links.json')).json()) as Links;
  const trip = going(body, rules, poses, links, () => {
    playing = null;
    picked++;
    figure = null;
    cam.stop();
    element('player').hidden = true;
    element('going').hidden = false;
    listTakes();
  });
  stand(fk(body, trip.now()), 0);
  element('going').hidden = false;
  for (const one of ['poses', 'takes'] as const)
    element(one).onclick = () => {
      kind = one;
      for (const each of ['poses', 'takes']) element(each).setAttribute('aria-pressed', String(each === one));
      listTakes();
    };

  // the takes
  let takes: Listed[] = [];
  const listTakes = () => {
    if (kind === 'poses') {
      const here = playing || cam.live() ? null : trip.entry();
      count.textContent = showPoses(list, poses, search.value, here, trip.go);
      return;
    }
    count.textContent = showList(list, takes, search.value, playing?.take ?? null, (t) => {
      pick(t).catch((error: unknown) => say(`${t.name} could not be played: ${words(error)}`));
    });
  };
  async function loadList(): Promise<void> {
    const got = (await (await get('takes.json')).json()) as { takes: Listed[]; broken: string[] };
    takes = got.takes;
    for (const broken of got.broken) say(`A take is left out. ${broken}`);
    if (!takes.length) say('There are no takes yet. Run movement.ts fetch cmu, then movement.ts read cmu.', 'note');
    listTakes();
  }
  let picked = 0;
  async function pick(t: Listed): Promise<void> {
    const mine = ++picked;
    const url = `take/${encodeURIComponent(t.source)}/${encodeURIComponent(t.file)}`;
    const take = (await (await get(url)).json()) as Take;
    if (mine !== picked) return;
    cam.stop();
    playing = { take: t, play: player(body, take), seconds: 0, going: true };
    seek.max = String(playing.play.seconds);
    element('player').hidden = false;
    element('going').hidden = true;
    element('about').textContent =
      `${take.says || take.name} · sizes ${take.sizes} · source: ${take.source.url} · ` +
      `licence: ${take.source.licence} · credit: ${take.source.credit}`;
    playButton.textContent = 'Pause';
    listTakes();
  }
  search.oninput = listTakes;
  playButton.onclick = () => {
    if (!playing) return;
    playing.going = !playing.going;
    playButton.textContent = playing.going ? 'Pause' : 'Play';
  };
  seek.oninput = () => {
    if (playing) playing.seconds = Number(seek.value);
  };

  // the camera
  const cam = cameraPanel(body, {
    opened() {
      playing = null;
      picked++;
      figure = null;
      element('player').hidden = true;
      element('going').hidden = true;
      element('messages').replaceChildren();
      listTakes();
    },
    closed() {
      figure = null;
    },
    kept: loadList,
  });

  let before = performance.now();
  let shown = 0;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - before) / 1000));
    before = now;
    const begun = performance.now();
    let worked = false;
    try {
      if (playing) {
        if (playing.going) playing.seconds = (playing.seconds + dt) % Math.max(playing.play.seconds, 1e-3);
        const at = playing.play.at(playing.seconds);
        if (at.changed) {
          stand(at.sk, 0);
          worked = true;
        }
        seek.value = String(playing.seconds);
        element('clock').textContent = `${playing.seconds.toFixed(1)} of ${playing.play.seconds.toFixed(1)} s`;
        figure = null;
        if (figureBox.checked) {
          figure = {};
          for (const [name, p] of Object.entries(at.figure))
            figure[name as keyof Points] = [p[0] + 1.1, p[1], p[2]] as V;
        }
      } else if (cam.live()) {
        const live = cam.live() as Live;
        const seen = live.camera.look();
        if (seen) {
          spent.look += (seen.taken - spent.look) * 0.1;
          live.record?.add(seen.points);
          const any = Object.keys(seen.points).length > 0;
          element('seen').textContent = any ? '' : 'Nobody is seen. Step back so that the camera sees you.';
          if (any) {
            const made = live.retarget(seen.points);
            stand(made.sk, null);
            worked = true;
            element('seen').textContent = made.unseen.length ? `Not seen: ${made.unseen.join(', ')}` : '';
          }
          if (live.record) element('seen').textContent += ` · recording, ${live.record.frames()} frames`;
        }
      }
      if (!playing && !cam.live()) {
        const pose = trip.after(dt);
        if (pose) {
          stand(fk(body, pose), 0);
          worked = true;
        }
      }
      stage.draw(lift, figure, over);
    } catch (error) {
      say(`This could not be shown: ${words(error)}`);
      playing = null;
      cam.stop();
    }
    if (worked) spent.pose += (performance.now() - begun - (cam.live() ? spent.look : 0) - spent.pose) * 0.1;
    if (now - shown > 500) {
      shown = now;
      element('times').textContent =
        `${cam.live() ? `seeing ${spent.look.toFixed(1)} ms · ` : ''}moving and drawing ${spent.pose.toFixed(1)} ms`;
    }
  }
  requestAnimationFrame(frame);
  await loadList();
}
start().catch((error: unknown) => say(`The page could not start: ${words(error)}`));
