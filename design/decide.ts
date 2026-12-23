// Decisions on a page: decision('id') shows one of design/decisions.ts as a card, and questionsTable() the open
// ones as the Open questions table. The build reads `shown` to make the Every change page and the back-links.
import { DECISIONS } from './decisions.ts';
import { table } from './lib.ts';
import type { Decision, Status } from './page.ts';
import { problem, STEPS, show } from './page.ts';
import { STATUS } from './status.ts';

/** every decision shown so far, in the order written */
export const shown: Decision[] = [];

/** where the build puts "Mentioned in ..." once it knows which pages link to this change */
export const backlinks = (id: string) => `<!--back:${id}-->`;

const alternatives = (alts: NonNullable<Decision['alternatives']>) =>
  table(
    ['Alternative', 'Why not'],
    alts.map((a) => [a.option, a.why]),
  );

/** the decision with this id, or a problem naming the ids nearest in spelling */
const find = (id: string): Decision | undefined => {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) {
    problem(
      `decision('${id}') names no decision in design/decisions.ts`,
      `an id from design/decisions.ts, or add { id: '${id}', title: …, why: …, page: … } there`,
    );
  }
  return d;
};

export const decision = (id: string): string => {
  const c = find(id);
  if (!c) return '';
  const { today, to, alternatives: alts, step } = c;
  if (to === undefined || today === undefined || alts === undefined || step === undefined) {
    problem(
      `decision "${id}" is shown on a page, and a shown decision is a change: it needs today, to, alternatives and step (it has no ${[
        to,
        today,
        alts,
        step,
      ]
        .map((v, i) => (v === undefined ? ['to', 'today', 'alternatives', 'step'][i] : ''))
        .filter(Boolean)
        .join(', ')})`,
      `today: '…', to: '…', alternatives: [{ option: '…', why: '…' }], step: 3 (in the decision "${id}" of design/decisions.ts)`,
    );
    return '';
  }
  if (!(step in STEPS)) {
    problem(
      `decision "${id}" has step ${show(step)}, and the steps are ${Object.entries(STEPS)
        .map(([num, name]) => `${num} ${name}`)
        .join(', ')}`,
      `step: 3 (in the decision "${id}" of design/decisions.ts)`,
    );
  }
  if (shown.some((other) => other.id === id)) {
    problem(`decision "${id}" is shown twice`, `decision('${id}') once, in the page named by its page field`);
  }
  shown.push(c);
  return `<p class="dline${c.key ? ' key' : ''}" id="dl-${id}"><b>${c.title}</b> ${c.key ? '<b class="tag key">Key</b> ' : ''}<b class="tag yes">Decided</b> ${to} <a href="#${id}">The full card</a></p>`;
};

/** the full card of a shown decision, written on the Decisions list page: the anchor every link to the decision lands on */
export const card = (c: Decision): string => {
  const {
    today,
    to,
    alternatives: alts,
    step,
  } = c as Required<Pick<Decision, 'today' | 'to' | 'alternatives' | 'step'>> & Decision;
  const when = `<p class="when"><a href="#ch-${step}">Step ${step}: ${STEPS[step]}</a></p>`;
  const ft = `<div class="ft"><div><b>Today</b> ${today}</div><div><b>Change to</b> ${to}</div></div>`;
  const why = `<p><b>Why.</b> ${c.why}</p>${c.note ? `<p>${c.note}</p>` : ''}`;
  const back = backlinks(c.id);
  return c.key
    ? `<article class="change key">${when}<h3 id="${c.id}">${c.title}</h3>${ft}${why}<details><summary>Alternatives considered</summary>${alternatives(alts)}</details>${back}</article>`
    : `<article class="change">${when}<h3 id="${c.id}">${c.title}</h3><p class="gist">${to}</p><details><summary>Today, why, and alternatives</summary><p><b>Today.</b> ${today}</p>${why}${alternatives(alts)}</details>${back}</article>`;
};

/**
 * The Open questions table, from the decisions of the questions page. A question's `why` is
 * "Recommendation: <recommendation>. <because>", cut at its last ". " (the because has none).
 */
export const questionsTable = (): string => {
  const rows = DECISIONS.filter((d) => d.page === 'questions' && d.to === undefined).map((d) => {
    const cut = d.why.lastIndexOf('. ');
    if (!d.why.startsWith('Recommendation: ') || cut < 0) {
      problem(
        `open question "${d.id}" has why ${show(d.why)}, which is not "Recommendation: <recommendation>. <because>"`,
        `why: 'Recommendation: Yes. Because it is simplest.' (in design/decisions.ts)`,
      );
      return [d.title, '', ''];
    }
    return [d.title, d.why.slice('Recommendation: '.length, cut), d.why.slice(cut + 2)];
  });
  return table(['Question', 'Recommendation', 'Because'], rows);
};

/** every status row shown so far */
export const shownStatus: Status[] = [];

export const STATE_WORD = { built: 'Built', partial: 'Partly', none: 'Not built' } as const;
const STATE_CLASS = { built: 'yes', partial: 'part', none: 'none' } as const;

/** one status row as a line: the feature, its state mark, the rest of its words, and the links on */
export const statusLine = (s: Status, anchor = true): string => {
  const note = s.note ? ` ${s.note}` : '';
  const dec = s.decision ? ` <a href="#${s.decision}">The change</a>` : '';
  const demo = s.demo ? ` <a href="${s.demo}">The demo</a>` : '';
  return `<li${anchor ? ` id="st-${s.id}"` : ''}><b>${s.feature}</b> <b class="tag ${STATE_CLASS[s.state]}">${STATE_WORD[s.state]}</b>${note}${dec}${demo}</li>`;
};

/** the status row with this id, shown as one line on a page */
export const status = (id: string): string => {
  const s = STATUS.find((x) => x.id === id);
  if (!s) {
    problem(
      `status('${id}') names no row in design/status.ts`,
      `an id from design/status.ts, or add { id: '${id}', feature: '…', state: 'built', page: '…' } there`,
    );
    return '';
  }
  if (shownStatus.includes(s))
    problem(`status "${id}" is shown twice`, `status('${id}') once, in the page named by its page field`);
  shownStatus.push(s);
  return `<ul class="status">${statusLine(s)}</ul>`;
};
