// Side by side: several ways between the same two poses, each in its own part of the stage, on one clock.
import { type Body, fk, type Pose, type Skeleton } from '../../../src/arising/body.ts';
import { fitted } from '../fitted.ts';
import { type Between, type Generated, named } from '../take.ts';
import { moves, onward, pressed } from './clocking.ts';
import { markPasses } from './ends.ts';
import type { Way } from './going.ts';
import { type Around, type Made, seenOn } from './keeping.ts';
import { type Listed, readTake } from './list.ts';
import { element, get, say, words } from './messages.ts';

/** the seeds that our own way is tried with, beside the usual one, which has none */
const SEEDS = [1, 2];
/** a part of the stage that is this wide for its height has room for a body with its arms out */
const ROOMY = 0.8;

interface Shown extends Way {
  name: string;
  /** what else is said of it on its part of the stage */
  more: string;
}
export interface Side {
  within: HTMLElement;
  sk: Skeleton;
}
const same = (a: Between, b: Between): boolean =>
  (['from', 'to'] as const).every((end) => a[end].pose === b[end].pose && a[end].otherSide === b[end].otherSide);

interface Going {
  /** the two poses now, or null until the body has gone from one to another */
  between: () => Between | null;
  /** our own ways from the first exactly to the second, by their seeds; null if others were asked for since */
  waysOf: () => Promise<((seed?: number) => Way) | null>;
  /** those of a pack, by who made them, or null where the body keeps to none */
  waysInPack: () => Made[] | null;
  /** whether there is more than one */
  several: () => boolean;
}
/** a button for each way, to show it or put it away, but for one that is alone */
function showButtons(row: HTMLElement, ways: readonly Shown[], hidden: Set<string>, changed: () => void): void {
  row.hidden = ways.length < 2;
  row.replaceChildren(
    ...ways.map(({ name }) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
      button.setAttribute('aria-pressed', String(!hidden.has(name)));
      button.onclick = () => {
        if (hidden.has(name)) hidden.delete(name);
        else if (ways.length - hidden.size > 1) hidden.add(name);
        else return say('One way at least is shown. Pick another before you put this one away.', 'note');
        changed();
      };
      return button;
    }),
  );
}
/** say on the box what it does, or why it can't: @returns whether it can't */
function offer(moved: boolean, several: boolean): boolean {
  const why = !moved ? 'pick a pose to go to first' : several ? '' : 'there is only one way between these two';
  element('comparing').dataset['tip'] = `Side by side: ${why || 'other ways between the same two poses'}`;
  return why !== '';
}
/** @param takes those that there are, and whether more can be generated
 * @param changed after it is turned on or off, and @param again reads the takes again */
export function sideBySide(
  body: Body,
  { between, waysOf, waysInPack, several }: Going,
  takes: () => { takes: readonly Listed[]; generates: boolean },
  changed: () => void,
  again: () => Promise<void>,
) {
  const [toggle, row, parts, more] = [
    element<HTMLInputElement>('sides'),
    element('ways'),
    element('parts'),
    element<HTMLButtonElement>('generate'),
  ];
  /** the names of the ways that are not shown; those of a new pair are, but for our own seeds beside what was generated */
  let hidden = new Set<string>();
  let ways: Shown[] = [];
  /** the two poses that those go between */
  let laid: Between | null = null;
  let pair: Between | null = null;
  let built = 0;
  let [gone, playing] = [0, true];
  let generating = false;
  /** whether the ways of a new pair are still being chosen: those of the last one stand still until then */
  let choosing = false;

  const shown = (): Shown[] => ways.filter(({ name }) => !hidden.has(name));
  const longest = (): number => Math.max(0.001, ...shown().map(({ seconds }) => seconds));

  async function generated(one: Listed & { generated: Generated }, start: Pose, end: Pose): Promise<Shown> {
    const take = await readTake(one);
    const poses = fitted(body, take, start, end);
    const seconds = (take.times.at(-1) as number) - (take.times[0] as number);
    const at = (time: number): Pose =>
      poses[Math.round((Math.max(0, Math.min(seconds, time)) / seconds) * (poses.length - 1))] as Pose;
    const [first, last] = one.generated.missed.map((x) => (100 * x).toFixed(0));
    return { name: `Kimodo, seed ${one.generated.seed}`, more: `ends moved ${first} and ${last} cm`, seconds, at };
  }
  /** the ways of the pair that there is now */
  async function build(): Promise<void> {
    const mine = ++built;
    choosing = true;
    lay();
    try {
      await buildAs(mine);
    } catch (error) {
      // (those of the last pair are not the ways of this one)
      if (mine === built) ways = [];
      throw error;
    } finally {
      // (a later one lays its own)
      if (mine === built) {
        choosing = false;
        lay();
      }
    }
  }
  /** the ways of another pair go from their beginning; the first are where the address has them */
  function begin(now: Between): void {
    if (laid && !same(laid, now)) [gone, playing] = [0, true];
  }
  async function buildAs(mine: number): Promise<void> {
    pair = between();
    if (!pair) {
      ways = [];
      return;
    }
    const inPack = waysInPack();
    if (inPack) {
      begin(pair);
      [laid, hidden] = [pair, new Set()];
      ways = inPack.map(({ name, more: also, way }) => ({ name, more: also, ...way }));
      return;
    }
    const wayOf = await waysOf();
    if (!wayOf || mine !== built) return;
    const usual = wayOf();
    const made: Shown[] = [{ name: 'Usual', more: '', ...usual }];
    for (const seed of SEEDS) made.push({ name: `Usual, seed ${seed}`, more: '', ...wayOf(seed) });
    const wanted = pair;
    const theirs = takes().takes.filter(
      (one): one is Listed & { generated: Generated } => !!one.generated && same(one.generated.between, wanted),
    );
    const [start, end] = [usual.at(0), usual.at(usual.seconds)];
    const read = await Promise.all(
      theirs.map((one) =>
        generated(one, start, end).catch((error: unknown) => {
          say(`${one.says} could not be shown: ${words(error)}`);
          return null;
        }),
      ),
    );
    if (mine !== built) return;
    // (other takes of the same two poses leave it where it is)
    begin(wanted);
    laid = wanted;
    ways = [...made, ...read.filter((one) => one !== null)];
    hidden = new Set(theirs.length ? SEEDS.map((seed) => `Usual, seed ${seed}`) : []);
  }
  /** a part of the stage for each that is shown, as large as they can be, and a button for each that there is */
  function lay(): void {
    const some = shown();
    const { clientWidth: wide, clientHeight: high } = parts;
    const sizes = some.map((_, i) => Math.min(wide / (i + 1) / ROOMY, high / Math.ceil(some.length / (i + 1))));
    parts.style.setProperty('--columns', String(Math.max(1, sizes.indexOf(Math.max(...sizes)) + 1)));
    parts.replaceChildren(
      ...some.map(({ name, seconds, more: also }) => {
        const part = document.createElement('div');
        part.textContent = choosing
          ? 'Choosing the way…'
          : [name, `${seconds.toFixed(1)} s`, ...(also ? [also] : [])].join(' · ');
        return part;
      }),
    );
    showButtons(row, ways, hidden, lay);
    if (toggle.checked) markPasses(some.flatMap(({ ends }) => ends?.slice(0, -1).map((end) => end / longest()) ?? []));
    // (a pack has its ways made beforehand)
    const any = waysInPack() !== null || ways.some(({ name }) => name.startsWith('Kimodo'));
    more.hidden = any || !takes().generates;
    more.disabled = generating;
    more.textContent = generating ? 'Generating three, about half a minute…' : 'Generate with Kimodo';
  }
  function update(): void {
    document.querySelector('main')?.classList.toggle('sides', toggle.checked);
    // (once it is on, it stays on for a move that has only one)
    toggle.disabled = offer(between() !== null, several() || toggle.checked);
    element('sides-row').hidden = !toggle.checked;
    element('wandering').hidden = toggle.checked;
    if (toggle.checked) build().catch((error: unknown) => say(`The ways could not be shown: ${words(error)}`));
  }
  toggle.onchange = () => {
    [gone, playing] = [0, true];
    update();
    changed();
  };
  addEventListener('resize', () => {
    if (toggle.checked) lay();
  });
  more.onclick = async () => {
    const wanted = between();
    if (!wanted || generating) return;
    generating = true;
    lay();
    try {
      await get('generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(wanted),
      });
      say(
        `Kimodo generated three ways: ${named(wanted.from)} → ${named(wanted.to)}. They are among the takes too.`,
        'note',
      );
      await again();
    } catch (error) {
      say(`Kimodo could not generate ${named(wanted.from)} → ${named(wanted.to)}: ${words(error)}`);
    } finally {
      generating = false;
      if (toggle.checked) await build();
    }
  };
  update();
  return {
    on: (): boolean => toggle.checked && ways.length > 0,
    asked: (): boolean => toggle.checked,
    around: (): Around => ({ key: ways, poses: () => ways.flatMap((way) => seenOn(way)) }),
    /** another pair of poses, or other takes */
    update,
    seconds: longest,
    gone: (): number => Math.min(gone, longest()),
    playing: (): boolean => playing && moves(gone, longest()),
    play(): void {
      const now = pressed(gone, playing, longest());
      [gone, playing] = now;
    },
    seek(to: number): void {
      [gone, playing] = [to, false];
    },
    /** each body so many seconds later, and the part it is drawn in; one that is there waits for the others */
    after(seconds: number): Side[] {
      if (playing && !choosing) gone = onward(gone, seconds, longest());
      return shown().flatMap((one, i) => {
        const within = parts.children[i];
        return within ? [{ within: within as HTMLElement, sk: fk(body, one.at(Math.min(gone, one.seconds))) }] : [];
      });
    },
    doing: () => ({
      sideBySide: shown().map(({ name }) => name),
      between: pair,
      seconds: Math.min(gone, longest()),
      playing,
      ...(choosing && { choosing }),
    }),
  };
}
