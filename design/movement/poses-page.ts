// The browser's half of /poses/: the body that goes by Core's links, the map of the proposed packs, and each pack's own diagram.

import { type Entry, poseOf, traveller } from '../../scripts/movement/library.ts';
import type { PackAlone } from '../../scripts/movement/opening.ts';
import { stageOn } from '../../scripts/movement/page/gl.ts';
import { keeping, type Was } from '../../scripts/movement/page/keeping.ts';
import { element, say, words } from '../../scripts/movement/page/messages.ts';
import { breathAt, resting } from '../../scripts/movement/rest.ts';
import { fk, type Pose, readBody } from '../../src/arising/body.ts';
import type { Graph } from './propose.ts';

/** what the build writes of Core: its poses and the ways between them (poses.ts) */
export type CoreAlone = Pick<PackAlone, 'poses' | 'rules' | 'links'> & { pack: PackAlone['packs'][number] };
type Pack = Graph['packs'][number];
type Place = readonly [x: number, y: number];

addEventListener('error', (e) => say(`The page failed: ${e.message}. Load it again.`));
addEventListener('unhandledrejection', (e) => say(`The page failed: ${words(e.reason)}`));

const SVG = 'http://www.w3.org/2000/svg';
const graph = JSON.parse(element('graph').textContent ?? '') as Graph;
const core = graph.packs[0] as Pack;
const nameOf = (i: number): string => (graph.poses[i] as Graph['poses'][number]).name;
function drawn(kind: string, has: Record<string, string>): SVGElement {
  const one = document.createElementNS(SVG, kind);
  for (const [name, is] of Object.entries(has)) one.setAttribute(name, is);
  return one;
}
const PARTS = ['leg', 'leg', 'arm', 'arm', 'leg', 'leg', 'trunk'];
/** a pose to press: its small figure, over its name */
function nodeOf(i: number): HTMLButtonElement {
  const { figure, head, name } = graph.poses[i] as Graph['poses'][number];
  const svg = drawn('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
  svg.append(
    ...figure.map((line, k) => drawn('polyline', { points: line.join(' '), class: PARTS[k] as string })),
    drawn('circle', { cx: String(head[0]), cy: String(head[1]), r: String(head[2]), class: 'face' }),
  );
  const [button, label] = [document.createElement('button'), document.createElement('span')];
  button.type = 'button';
  button.className = 'node';
  label.textContent = name;
  button.append(svg, label);
  return button;
}

// ---------------------------------------------------------------------------------------------
// Core

/** where each of Core's poses is in its diagram, hundredths: the higher the body, the higher the pose */
const PLACES: Record<string, Place> = {
  'Standing at ease': [32, 8],
  'Arms overhead, leaning back': [78, 8],
  'Forward fold': [58, 27],
  'Crouching, hands to the floor': [13, 33],
  'Downward-facing dog': [62, 47],
  Plank: [88, 54],
  Table: [38, 62],
  Staff: [12, 67],
  'Upward dog': [88, 78],
  'Lying face down, hands by the shoulders': [66, 90],
  Child: [38, 90],
  'Lying on the back': [12, 92],
};
const coreNodes = new Map<number, HTMLButtonElement>();
/** each line, under both of the ways along it */
const coreLines = new Map<string, SVGElement>();
function drawCore(): void {
  const [box, lines] = [element('core'), drawn('svg', { 'aria-hidden': 'true' })];
  lines.setAttribute('viewBox', '0 0 100 100');
  lines.setAttribute('preserveAspectRatio', 'none');
  box.append(lines);
  const at = (i: number): Place => {
    const place = PLACES[nameOf(i)];
    if (!place) throw new Error(`The diagram of Core has no place for "${nameOf(i)}". Give it one in PLACES.`);
    return place;
  };
  for (const { from, to, oneWay } of core.links) {
    const [[x1, y1], [x2, y2]] = [at(from), at(to)];
    const line = drawn('path', { d: `M${x1} ${y1}L${x2} ${y2}`, class: oneWay ? 'one-way' : '' });
    lines.append(line);
    coreLines.set(`${from},${to}`, line);
    if (!oneWay) coreLines.set(`${to},${from}`, line);
  }
  for (const i of core.poses) {
    const node = nodeOf(i);
    const [x, y] = at(i);
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    node.disabled = true;
    coreNodes.set(i, node);
    box.append(node);
  }
}

/** a file of this page's, or an error that says which, and what was answered */
async function file(name: string): Promise<Response> {
  const response = await fetch(name).catch((error: unknown) => {
    throw new Error(`Could not reach ${name}: ${words(error)}. Load the page again.`, { cause: error });
  });
  if (!response.ok) throw new Error(`${name} answered ${response.status} ${response.statusText}.`);
  return response;
}
const unzipped = async (name: string): Promise<ArrayBuffer> => {
  const { body } = await file(name);
  if (!body) throw new Error(`${name} came with nothing in it.`);
  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
/** seconds a pose is held before it goes on by itself; and in which its sway comes, and goes as it sets off */
const [HOLDS, SETTLES, SETS_OFF] = [1.2, 1.5, 0.3];

async function bodyOnCore(): Promise<void> {
  const [body, told] = await Promise.all([
    unzipped('body.bin.gz').then(readBody),
    unzipped('core.json.gz').then((bytes) => JSON.parse(new TextDecoder().decode(bytes)) as CoreAlone),
  ]);
  const entries = told.poses as Entry[];
  const travel = traveller(body, told.rules, entries, told.links);
  const pack = keeping([told.pack], entries, travel);
  pack.pick(told.pack.name, 0);
  const [canvas, stand, room] = [element<HTMLCanvasElement>('stage'), element('stand'), element('room')];
  // (the page scrolls over the body as it does elsewhere; two fingers on it, or the wheel with Control, come nearer)
  stand.addEventListener('wheel', (e) => !e.ctrlKey && e.stopPropagation(), { capture: true });
  const stage = stageOn(canvas, body);
  const rest = resting(body, 1);
  const byItself = element<HTMLInputElement>('by-itself');

  let now: Pose = poseOf(body, entries[0] as Entry);
  let [still, sways, clock] = [0, 0, 0];
  let was: Was = { at: { entry: 0, mirrored: false }, before: null, start: null, trip: null };
  function show(): void {
    const { at, before, trip } = was;
    const by = trip?.choice?.by.map((side) => side >> 1) ?? [];
    const all = before && by.length ? [before.entry, ...by] : [at.entry];
    for (const line of coreLines.values()) line.classList.remove('gone');
    for (const [k, to] of all.entries()) coreLines.get(`${all[k - 1]},${to}`)?.classList.add('gone');
    for (const [i, node] of coreNodes) {
      node.classList.toggle('on-the-way', by.length > 0 && all.includes(i));
      if (i === at.entry) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    }
    element('route').textContent = all.map(nameOf).join(' → ');
    element('length').textContent = trip
      ? `${by.length} ${by.length === 1 ? 'move' : 'moves'}, ${trip.to.seconds.toFixed(1)} seconds`
      : 'Press a pose to go there.';
  }
  function go(entry: number): void {
    was = pack.go(entry, was, now) ?? was;
    still = 0;
    show();
  }
  for (const [i, node] of coreNodes) {
    node.disabled = false;
    node.onclick = () => go(i);
  }
  show();
  stand.classList.remove('loading');

  let [seen, before] = [true, performance.now()];
  new IntersectionObserver((entry) => {
    seen = entry.some((one) => one.isIntersecting);
  }).observe(stand);
  function frame(time: number): void {
    const dt = Math.min(0.1, Math.max(0, (time - before) / 1000));
    before = time;
    if (seen) {
      clock += dt;
      const { trip, at } = was;
      const arrived = !trip || trip.gone >= trip.to.seconds;
      sways = Math.max(0, Math.min(1, sways + (arrived ? dt / SETTLES : -dt / SETS_OFF)));
      if (trip && !arrived) {
        trip.gone = Math.min(trip.to.seconds, trip.gone + dt);
        now = trip.to.at(trip.gone);
      } else {
        still += dt;
        if (byItself.checked && still > HOLDS) {
          const elsewhere = [...coreNodes.keys()].filter((i) => i !== at.entry);
          go(elsewhere[Math.floor(Math.random() * elsewhere.length)] as number);
        }
      }
      stage.drawSides([{ within: room, sk: fk(body, rest(now, clock, breathAt(clock), sways)) }]);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------------------------
// The packs

/** Core's poses as the map has them: from the top of Core's own diagram to the bottom */
const downOf = (i: number): number => PLACES[nameOf(i)]?.[1] ?? 0;
const coreByHeight = [...core.poses].sort((a, b) => downOf(a) - downOf(b));
const others = graph.packs.slice(1);
const packOf = (i: number): Pack => graph.packs.find(({ poses }) => poses.includes(i)) as Pack;
const pills = new Map<Pack, HTMLButtonElement>();
const mapPoses = new Map<number, HTMLButtonElement>();

/** the packs in two columns: each beside the poses that it hangs from, and one that hangs from another right under it */
function sidesOf(): [Pack[], Pack[]] {
  const heightOf = ({ joins }: Pack): number => {
    const places = joins.map((i) => coreByHeight.indexOf(i)).filter((place) => place >= 0);
    return places.reduce((sum, place) => sum + place, 0) / places.length;
  };
  const sides: [Pack[], Pack[]] = [[], []];
  for (const pack of others.filter(({ requires }) => !requires.length).sort((a, b) => heightOf(a) - heightOf(b))) {
    const under = others.filter(({ requires }) => requires.includes(pack.name));
    (sides[0].length <= sides[1].length ? sides[0] : sides[1]).push(pack, ...under);
  }
  return sides;
}
function drawMap(): void {
  const [box, lines] = [element('map'), drawn('svg', { 'aria-hidden': 'true' })];
  const sides = sidesOf();
  const columns = sides.map((packs, side) => {
    const column = document.createElement('div');
    column.className = `side side-${side}`;
    for (const pack of packs) {
      const [pill, name, count] = [
        document.createElement('button'),
        document.createElement('b'),
        document.createElement('span'),
      ];
      pill.type = 'button';
      pill.className = 'pill';
      name.textContent = pack.name;
      count.textContent = `${pack.poses.length} poses`;
      pill.append(name, count);
      pill.onclick = () => {
        pick(pack);
        element('one-pack').scrollIntoView();
      };
      pills.set(pack, pill);
      column.append(pill);
    }
    return column;
  });
  const middle = document.createElement('div');
  middle.className = 'middle';
  for (const i of coreByHeight) {
    const node = nodeOf(i);
    node.onclick = () =>
      light(
        others.filter(({ joins }) => joins.includes(i)),
        [i],
      );
    mapPoses.set(i, node);
    middle.append(node);
  }
  box.append(lines, columns[0] as HTMLElement, middle, columns[1] as HTMLElement);
  const draw = (): void => {
    const whole = box.getBoundingClientRect();
    lines.setAttribute('viewBox', `0 0 ${whole.width} ${whole.height}`);
    lines.replaceChildren();
    sides.forEach((packs, side) => {
      for (const pack of packs) {
        const pill = (pills.get(pack) as HTMLElement).getBoundingClientRect();
        const [x, y] = [(side ? pill.left : pill.right) - whole.left, (pill.top + pill.bottom) / 2 - whole.top];
        for (const join of pack.joins) {
          const node = mapPoses.get(join)?.querySelector('svg')?.getBoundingClientRect();
          if (!node) continue;
          const [tx, ty] = [(side ? node.right : node.left) - whole.left, (node.top + node.bottom) / 2 - whole.top];
          const bend = (tx - x) / 2;
          const line = drawn('path', { d: `M${x} ${y}C${x + bend} ${y} ${tx - bend} ${ty} ${tx} ${ty}` });
          line.dataset['pack'] = pack.name;
          line.dataset['pose'] = String(join);
          lines.append(line);
        }
        for (const required of pack.requires) {
          const above = pills.get(others.find(({ name }) => name === required) as Pack)?.getBoundingClientRect();
          if (!above) throw new Error(`The map has no pack "${required}", which ${pack.name} requires.`);
          const mid = (pill.left + pill.right) / 2 - whole.left;
          const line = drawn('path', { d: `M${mid} ${above.bottom - whole.top}L${mid} ${pill.top - whole.top}` });
          line.dataset['pack'] = pack.name;
          lines.append(line);
        }
      }
    });
    light(...lit);
  };
  new ResizeObserver(draw).observe(box);
}
let lit: [packs: readonly Pack[], poses: readonly number[]] = [[], []];
/** make some packs plain to see, and the poses they hang from */
function light(packs: readonly Pack[], poses: readonly number[]): void {
  lit = [packs, poses];
  for (const [pack, pill] of pills) pill.classList.toggle('lit', packs.includes(pack));
  for (const [i, node] of mapPoses) node.classList.toggle('lit', poses.includes(i));
  for (const line of element('map').querySelectorAll<SVGElement>('path')) {
    const { pack, pose } = line.dataset;
    line.classList.toggle('lit', packs.some(({ name }) => name === pack) && (!pose || poses.includes(Number(pose))));
  }
}

/** a pack as a tree from the poses that it hangs from, in columns by how many moves out each pose is */
function drawPack(pack: Pack, found?: number): void {
  const [box, lines] = [element('tree'), drawn('svg', { 'aria-hidden': 'true' })];
  box.replaceChildren(lines);
  const tree = pack.links.filter(({ extra }) => !extra);
  const childrenOf = (i: number): number[] => tree.filter(({ from }) => from === i).map(({ to }) => to);
  const places = new Map<number, Place>();
  let [row, deepest] = [0, 0];
  const put = (i: number, column: number): number => {
    deepest = Math.max(deepest, column);
    const under = childrenOf(i).map((one) => put(one, column + 1));
    const at = under.length ? ((under[0] as number) + (under.at(-1) as number)) / 2 : row++;
    places.set(i, [column, at]);
    return at;
  };
  for (const join of pack.joins) {
    put(join, 0);
    // (a little room between one tree and the next)
    row += 0.25;
  }
  box.style.setProperty('--columns', String(deepest + 1));
  box.style.setProperty('--rows', String(row));
  const centre = ([column, at]: Place): Place => [((column + 0.5) / (deepest + 1)) * 100, ((at + 0.5) / row) * 100];
  lines.setAttribute('viewBox', '0 0 100 100');
  lines.setAttribute('preserveAspectRatio', 'none');
  for (const { from, to, extra } of pack.links) {
    const [[x1, y1], [x2, y2]] = [centre(places.get(from) as Place), centre(places.get(to) as Place)];
    const aside = x1 === x2 ? 42 / (deepest + 1) : 0;
    const [c1, c2] = aside ? [x1 + aside, x2 + aside] : [(x1 + x2) / 2, (x1 + x2) / 2];
    lines.append(drawn('path', { d: `M${x1} ${y1}C${c1} ${y1} ${c2} ${y2} ${x2} ${y2}`, class: extra ? 'extra' : '' }));
  }
  for (const [i, place] of places) {
    const node = nodeOf(i);
    const [x, y] = centre(place);
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    if (pack.joins.includes(i)) {
      node.classList.add('join');
      node.title = `In ${packOf(i).name}`;
    }
    if (i === found) node.setAttribute('aria-current', 'true');
    // (only one that leads to another of these packs does anything)
    const home = packOf(i);
    if (home === pack || home === core) node.disabled = true;
    else node.onclick = () => pick(home, i);
    box.append(node);
  }
}
function pick(pack: Pack, found?: number): void {
  light([pack], pack.joins);
  for (const [one, pill] of pills) pill.setAttribute('aria-pressed', String(one === pack));
  const hangs = [...new Set(pack.joins.map((i) => packOf(i).name))].join(' and ');
  element('pack-name').textContent = pack.name;
  element('pack-says').textContent =
    `${pack.says} ${pack.poses.length} poses and ${pack.links.length} links, hung from ${hangs}.`;
  drawPack(pack, found);
}

function finding(): void {
  const input = element<HTMLInputElement>('find-pose');
  const answer = element('found');
  const names = element('pose-names');
  for (const { name } of graph.poses) {
    const option = document.createElement('option');
    option.value = name;
    names.append(option);
  }
  const look = (): void => {
    const asked = input.value.trim().toLowerCase();
    answer.textContent = '';
    if (!asked) return;
    const all = graph.poses.flatMap(({ name }, i) => (name.toLowerCase().includes(asked) ? [i] : []));
    const exact = all.find((i) => nameOf(i).toLowerCase() === asked) ?? (all.length === 1 ? all[0] : undefined);
    if (exact === undefined) {
      answer.textContent = all.length
        ? `${all.length} poses have that in their name.`
        : 'No pose has that in its name.';
      return;
    }
    const home = packOf(exact);
    answer.textContent = `${nameOf(exact)} is in ${home.name}.`;
    if (home === core)
      light(
        others.filter(({ joins }) => joins.includes(exact)),
        [exact],
      );
    else pick(home, exact);
  };
  input.addEventListener('input', look);
}

drawCore();
drawMap();
finding();
pick(others.find(({ name }) => name === 'Seated stretches') ?? (others[0] as Pack));
bodyOnCore().catch((error: unknown) => {
  const stand = element('stand');
  stand.classList.remove('loading');
  stand.classList.add('failed');
  say(`The body could not be shown, so Core’s diagram does not move: ${words(error)}`);
});
