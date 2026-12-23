// The shapes of the design document's content. A page is one object (design/pages/<id>.ts), and design/pages.ts
// lists them in reading order. Every field has a name, so a mistake is a type error on its own line, and the
// mistakes types cannot catch (a link to nowhere, a missing weak point) are reported by design/build.ts.

/** The five steps of the plan. Every change names the step it belongs to. */
export const STEPS = { 1: 'Protect', 2: 'Clear', 3: 'Connect', 4: 'Extract', 5: 'Grow' } as const;
export type Step = keyof typeof STEPS;

/** How serious a page's weak point is: 1 could sink the idea, 2 could hurt people or the project, 3 needs work. */
export type Grade = 1 | 2 | 3;

export type Alternative = { option: string; why: string };

/**
 * One decision the design records, kept in design/decisions.ts. With `to` it is a change the design proposes, shown
 * on the page `page` by decision('id') from design/decide.ts; without `to` it is still open.
 */
export type Decision = {
  /** unique across the document; other pages link to it as #id */
  id: string;
  title: string;
  /** how things are now */
  today?: string;
  /** what they become; a decision without it is open */
  to?: string;
  why: string;
  alternatives?: Alternative[];
  note?: string;
  /** a change names its step */
  step?: Step;
  /** one of the changes that matter most: shown in full, not folded */
  key?: true;
  /** the page whose body shows it (for an open one, the page it belongs to) */
  page: string;
  risks?: Risk[];
};

/**
 * What could be wrong with a decision. The page's weak point is its worst risk. `label` says what would settle it,
 * linked to the decision, or to `at` when it is settled by a section instead. `page` is the page that carries the
 * risk when that is not the decision's own.
 */
export type Risk = { grade: Grade; text: string; label: string; page?: string; at?: string };

/**
 * What one feature is today, kept in design/status.ts and shown on the page `page` by status('id'). `note` holds the
 * rest of the words; `decision` and `demo` link to the change that would move it on and to a demo that shows it.
 */
export type Status = {
  id: string;
  feature: string;
  state: 'built' | 'partial' | 'none';
  note?: string;
  decision?: string;
  demo?: string;
  page: string;
};

/** The summary at the top of a page. `change` and `now` finish the headings of its 'mid' and 'from' parts. */
export type Short = { idea: string; example: string; today: string; change?: string; now?: string };

/**
 * One section of a page. The 'to' part says where the design is going, 'mid' what has to change (its changes are
 * here), 'from' where things are today. 'mid' and 'from' headings come from the page's `short` when `title` is left out.
 */
export type Part =
  | { kind: 'to'; id: string; title: string; body: string }
  | { kind: 'mid' | 'from'; id: string; title?: string; body: string };

export type Page = {
  /** the page's address (#id) and its file name: design/pages/<id>.ts */
  id: string;
  title: string;
  /** one line, shown in the menu's page head */
  summary: string;
  short?: Short;
  parts: Part[];
};

export type Group = { name: string; pages: Page[] };

/** A word the document defines (a popover on first use); `pattern` is how it appears in running text, as a regular expression. */
export type Word = { term: string; meaning: string; pattern?: string };

// ---- problems: mistakes in the content, collected so one run shows them all

export type Problem = { where: string; what: string; fix: string };
export const problems: Problem[] = [];

/** the design/pages/<id>.ts:<line> that called us, read from the stack, so a problem names the line to edit */
const caller = (): string => {
  const hit = /design\/(pages\/[\w-]+\.ts):(\d+)/.exec(new Error('where').stack ?? '');
  return hit ? `design/${hit[1]}:${hit[2]}` : 'design';
};

/** Records a mistake in the content, to be printed with the others. `fix` is an example of what to write instead. */
export const problem = (what: string, fix: string, where = caller()): void => {
  problems.push({ where, what, fix });
};

/** the text of a problem, as it is printed */
export const describe = (p: Problem): string => `${p.where}: ${p.what}. Write instead: ${p.fix}`;

/** a value for a message: short, and quoted when it is text */
export const show = (v: unknown): string => {
  const s = typeof v === 'string' ? JSON.stringify(v) : String(v);
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};
