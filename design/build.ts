// The design document, one page: validate the content, derive what depends on all of it, render.
//
//   node design/build.ts <folder>            writes the document there with its pictures, for the artifact
//   node design/build.ts <folder> --site     the same, for the site (scripts/build.ts, into docs/phylomorph/design/):
//                                            its logo leads to the site's home page
//
// The content is in design/pages/<id>.ts (one Page each), listed in order by design/pages.ts. A mistake in it is
// reported as `file: what is wrong. Write instead: an example`, every one in a single run, and the build exits 1.
// design/README.md says how to add a page, a change, a weak point or a word.
import fs from 'node:fs';
import { backlinks, card, shown, statusLine } from './decide.ts';
import { DECISIONS } from './decisions.ts';
import { WORDS } from './meta.ts';
import type { Decision, Page, Problem, Risk } from './page.ts';
import { describe, problem, problems, STEPS, show } from './page.ts';
import { GROUPS } from './pages.ts';
import { place } from './refs.ts';
import { shell } from './shore.ts';
import { STATUS } from './status.ts';
import { anchorHeadings, explainTerms, stripTags, tagStatusWords } from './text.ts';

const here = (f: string) => new URL(f, import.meta.url);

/** pages that have no weak point of their own: the front door, the tour, and the list of open questions */
const NO_WEAK_POINT = ['tour', 'questions'];
/** pages the build writes itself, from the decisions: Every change and Weak points */
const GENERATED = ['changes', 'weak', 'status'];
/** pages that get no explained words and no summary box */
const PLAIN = ['changes', 'weak', 'status'];
const GRAVE: Record<number, string> = {
  1: 'Could sink the idea',
  2: 'Could hurt the people using it, or the project',
  3: 'Needs work, and the way is known',
};

/** a page with its group and its HTML as it is built up */
type Built = { page: Page; group: string; html: string };

const pageFile = (id: string) => `design/pages/${id}.ts`;

// ---- load

const built: Built[] = GROUPS.flatMap((g) => g.pages.map((page) => ({ page, group: g.name, html: '' })));
const named = (b: Built) => (b.group === b.page.title ? b.page.title : `${b.group}: ${b.page.title}`);
const byId = (id: string) => built.find((b) => b.page.id === id);

/** a risk with the decision it belongs to and the page that carries it */
type Carried = { risk: Risk; decision: Decision; page: string };
const carried: Carried[] = DECISIONS.flatMap((decision) =>
  (decision.risks ?? []).map((risk) => ({ risk, decision, page: risk.page ?? decision.page })),
);
/** a page's weak point: the worst of the risks it carries (a page may carry several once pages merge) */
const weakOf = (pageId: string): Carried | undefined =>
  carried.filter((c) => c.page === pageId).sort((a, b) => a.risk.grade - b.risk.grade)[0];

// ---- validate: what the types cannot see

const validateDecisions = (pages: Set<string>) => {
  const ids = new Set<string>();
  for (const d of DECISIONS) {
    if (ids.has(d.id))
      problem(`the decision id "${d.id}" is used twice`, `a different id, such as "${d.id}-2"`, 'design/decisions.ts');
    ids.add(d.id);
    if (!pages.has(d.page))
      problem(
        `decision "${d.id}" is on page ${show(d.page)}, and there is no such page`,
        `page: one of ${[...pages].slice(0, 4).join(', ')}, …`,
        'design/decisions.ts',
      );
    for (const r of d.risks ?? []) {
      if (r.page !== undefined && !pages.has(r.page))
        problem(
          `a risk of decision "${d.id}" is on page ${show(r.page)}, and there is no such page`,
          `page: one of ${[...pages].slice(0, 4).join(', ')}, …`,
          'design/decisions.ts',
        );
    }
  }
  for (const page of NO_WEAK_POINT)
    for (const c of carried.filter((x) => x.page === page))
      problem(
        `page "${page}" carries a risk (on decision "${c.decision.id}"), and it has no weak point`,
        'remove the page field from that risk, or give it another page',
        'design/decisions.ts',
      );
};

const validateStatus = (pages: Set<string>) => {
  const ids = new Set<string>();
  for (const s of STATUS) {
    if (ids.has(s.id))
      problem(`the status id "${s.id}" is used twice`, `a different id, such as "${s.id}-2"`, 'design/status.ts');
    ids.add(s.id);
    if (!pages.has(s.page))
      problem(
        `status "${s.id}" is on page ${show(s.page)}, and there is no such page`,
        `page: one of ${[...pages].slice(0, 4).join(', ')}, …`,
        'design/status.ts',
      );
    if (s.decision !== undefined && !DECISIONS.some((d) => d.id === s.decision))
      problem(
        `status "${s.id}" links to decision ${show(s.decision)}, and there is no such decision`,
        'decision: an id from design/decisions.ts, or leave it out',
        'design/status.ts',
      );
  }
};

const validate = () => {
  const seen = new Set<string>();
  for (const { page } of built) {
    if (seen.has(page.id))
      problem(`page "${page.id}" is listed twice`, 'each page once, in design/pages.ts', 'design/pages.ts');
    seen.add(page.id);
    if (!GENERATED.includes(page.id) && page.parts.length === 0)
      problem(
        `page "${page.id}" has no parts`,
        `parts: [{ kind: 'to', id: '${page.id}-to', title: '…', body: '…' }]`,
        pageFile(page.id),
      );
    if (!GENERATED.includes(page.id) && !weakOf(page.id) && !NO_WEAK_POINT.includes(page.id)) {
      problem(
        `page "${page.id}" has no weak point`,
        `risks: [{ grade: 2, text: 'what could be wrong', label: 'what would settle it', page: '${page.id}' }], on the decision that would settle it in design/decisions.ts`,
        'design/decisions.ts',
      );
    }
    for (const part of page.parts) {
      if (part.kind === 'to' || part.title !== undefined) continue;
      const needs = part.kind === 'mid' ? 'change' : 'now';
      if (!page.short?.[needs]) {
        problem(
          `part "${part.id}" of page "${page.id}" has no heading: it has no title, and short.${needs} is not written to make one`,
          `title: '${part.kind === 'mid' ? 'What has to change' : 'Where it is today'}' on the part, or short: { …, ${needs}: 'a few words' } on the page`,
          pageFile(page.id),
        );
      }
    }
  }
  validateDecisions(seen);
  validateStatus(seen);
  const kinds = ['to', 'mid', 'from'];
  for (const { page } of built) {
    const order = page.parts.map((p) => kinds.indexOf(p.kind));
    if (order.some((k, i) => i > 0 && k < (order[i - 1] ?? 0)))
      problem(
        `parts of "${page.id}" are not in the order to, mid, from (${page.parts.map((p) => p.kind).join(', ')})`,
        `parts listed as 'to' first, then 'mid', then 'from'`,
        pageFile(page.id),
      );
  }
};

// ---- derive: each page's HTML, then everything that depends on every page

const partTitle = (page: Page, part: Page['parts'][number]): string => {
  if (part.title !== undefined) return part.title;
  const short = page.short;
  if (part.kind === 'mid') return `To change: ${short?.change ?? ''}`;
  if (part.kind === 'from') return `Today: ${short?.now ?? ''}`;
  return '';
};

const renderParts = (page: Page) =>
  page.parts
    .map(
      (part) =>
        `<section class="part ${part.kind}"><h2 id="${part.id}">${partTitle(page, part)}</h2>${part.body}</section>`,
    )
    .join('');

const settleId = (c: Carried) => c.risk.at ?? c.decision.id;

const weakRow = (c: Carried) =>
  `<li><p>${c.risk.text}</p><p class="cap"><a href="#${c.page}">${named(byId(c.page) as Built)}</a>. What would settle it: <a href="#${settleId(c)}">${c.risk.label}</a></p></li>`;

const deriveWeak = (): string => {
  const groups = [1, 2, 3]
    .map((grade) => {
      const rows = built
        .flatMap((b) => carried.filter((c) => c.page === b.page.id && c.risk.grade === grade))
        .map(weakRow)
        .join('');
      return `<h3 id="wk-${grade}">${GRAVE[grade]}</h3><ul class="weaks">${rows}</ul>`;
    })
    .join('');
  return `<section class="part"><h2 id="wk-all">Where this design is weakest</h2><p class="lead">Every page carries at least one weak point, and shows its worst in orange near the top. Here they all are together, worst first.</p>${groups}<h3 id="wk-read">What they have in common</h3><p>The first group has one root: <b>the claims that make Phylomorph different are the ones with the least evidence</b>. The sky, the mountains and the quiet screen are proven, and they are the parts that other projects also have. That is why the plan tests <a href="#pl-early">connection and change</a> before adding scenery.</p></section>`;
};

type Registered = { change: Decision; owner: Built };

/** every change, with the page that holds it, in reading order */
const registerChanges = (): Registered[] => {
  const found: (Registered & { at: number; order: number })[] = [];
  for (const c of shown) {
    const marker = `id="dl-${c.id}"`;
    const order = built.findIndex((b) => b.html.includes(marker));
    const owner = built[order];
    if (!owner) {
      problem(
        `change "${c.id}" is written but is in no page's body`,
        `put decision('${c.id}') inside a part's body, or delete it`,
        'design/pages',
      );
      continue;
    }
    if (owner.page.id !== c.page)
      problem(
        `decision "${c.id}" says it is on page "${c.page}", and it is shown on page "${owner.page.id}"`,
        `page: '${owner.page.id}' (in design/decisions.ts), or move decision('${c.id}') to the page "${c.page}"`,
        'design/decisions.ts',
      );
    found.push({ change: c, owner, at: owner.html.indexOf(marker), order });
  }
  return found.sort((a, b) => a.order - b.order || a.at - b.at);
};

const deriveChanges = (all: Registered[]): string => {
  const steps = (Object.entries(STEPS) as [string, string][])
    .map(([n, name]) => {
      const items = all
        .filter((r) => String(r.change.step) === n)
        .map((r) => `<li><a href="#${r.change.id}">${r.change.title}</a> <span>${r.owner.page.title}</span></li>`)
        .join('');
      return `<h3 id="ch-${n}">${n}. ${name}</h3><ul class="chg">${items}</ul>`;
    })
    .join('');
  const pages = built
    .filter((b) => all.some((r) => r.owner === b))
    .map(
      (b) =>
        `<h2 id="chp-${b.page.id}">${named(b)}</h2>${all
          .filter((r) => r.owner === b)
          .map((r) => card(r.change))
          .join('')}`,
    )
    .join('');
  return `<section class="part"><h2 id="ch-all">${all.length} changes, in five steps</h2><p>The order within a step is open. The <a href="#pl-steps">steps</a> themselves are not: each depends on the one before.</p>${steps}</section><section class="part cards">${pages}</section>`;
};

/** the Status page: every row, grouped by the page that shows it */
const deriveStatus = (): string => {
  const groups = built
    .filter((b) => STATUS.some((s) => s.page === b.page.id))
    .map((b) => {
      const rows = STATUS.filter((s) => s.page === b.page.id)
        .map((s) => statusLine(s, false).replace('</li>', ` <a class="where" href="#st-${s.id}">On its page</a></li>`))
        .join('');
      return `<h3 id="stp-${b.page.id}"><a href="#${b.page.id}">${named(b)}</a></h3><ul class="status">${rows}</ul>`;
    })
    .join('');
  const count = (state: string) => STATUS.filter((s) => s.state === state).length;
  return `<section class="part stat-page"><h2 id="st-all">What is built, and what is not</h2><p class="lead">${STATUS.length} features: ${count('built')} built, ${count('partial')} partly built, ${count('none')} not built. Each is shown on its own page too.</p>${groups}</section>`;
};

const summaryBox = (page: Page) => {
  const s = page.short;
  const short = s
    ? `<div class="short"><p><b>In short</b> ${s.idea}</p><p><b>For example</b> ${s.example}</p><p><b>Today</b> ${s.today}</p></div>`
    : '';
  const w = weakOf(page.id);
  const weak = w
    ? `<div class="weak"><p><b>Weak point</b> ${w.risk.text}</p><p>What would settle it: <a href="#${settleId(w)}">${w.risk.label}</a>.</p></div>`
    : '';
  return short + weak;
};

const derive = () => {
  for (const b of built) b.html = renderParts(b.page);
  place(built);
  const pageOf = (id: string) => built.find((b) => b.page.id === id);
  const statusPage = pageOf('status');
  if (statusPage) statusPage.html = deriveStatus();
  for (const row of STATUS) {
    const marker = `id="st-${row.id}"`;
    const owners = built.filter((b) => !GENERATED.includes(b.page.id) && b.html.includes(marker));
    if (owners.length === 0)
      problem(
        `status "${row.id}" is written but is in no page's body`,
        `status('${row.id}') in a part of page "${row.page}", or delete its row from design/status.ts`,
        'design/status.ts',
      );
    else if (owners[0]?.page.id !== row.page)
      problem(
        `status "${row.id}" says it is on page "${row.page}", and it is shown on page "${owners[0]?.page.id}"`,
        `page: '${owners[0]?.page.id}' (in design/status.ts), or move status('${row.id}') to the page "${row.page}"`,
        'design/status.ts',
      );
  }
  const weakPage = pageOf('weak');
  if (weakPage) weakPage.html = deriveWeak();
  // a change with `to` that no page shows is lost
  const registered = registerChanges();
  for (const d of DECISIONS)
    if (d.to !== undefined && !shown.includes(d))
      problem(
        `decision "${d.id}" is a change (it has to) and no page shows it`,
        `decision('${d.id}') in a part of page "${d.page}", or delete its to`,
        'design/decisions.ts',
      );
  const changesPage = pageOf('changes');
  if (changesPage) changesPage.html = deriveChanges(registered);
  // what refers to each change
  for (const { change, owner } of registered) {
    const from = built.filter(
      (b) => b !== owner && !PLAIN.includes(b.page.id) && b.html.includes(`href="#${change.id}"`),
    );
    const mentions = from.length
      ? `<p class="back">Mentioned in ${from
          .map((f) => `<a href="#${f.page.id}">${f.group === f.page.title ? f.group : named(f)}</a>`)
          .join(', ')}</p>`
      : '';
    if (changesPage) changesPage.html = changesPage.html.replace(backlinks(change.id), mentions);
  }
  for (const b of built) {
    b.html = tagStatusWords(summaryBox(b.page) + b.html);
    if (!PLAIN.includes(b.page.id)) b.html = explainTerms(b.html);
  }
  return registered;
};

// ---- render

const render = (site: boolean) => {
  const index: [string, string, string][] = [];
  const toc = new Map<string, [string, string][]>();
  for (const b of built) {
    const { html, headings } = anchorHeadings(b.html);
    b.html = html;
    toc.set(
      b.page.id,
      headings.filter((h) => h.level === '2').map((h) => [h.id, h.text]),
    );
    for (const h of headings) index.push([h.text, `${b.group} › ${b.page.title}`, h.id]);
  }
  const nextLink = (i: number) => {
    const n = built[i + 1];
    const current = built[i];
    if (!n || !current) return '';
    return `<a class="next" href="#${n.page.id}">Next: ${n.group === current.group ? '' : `${n.group}, `}${n.page.title} →</a>`;
  };
  const nav = `${GROUPS.map((g) => {
    const first = g.pages[0];
    const items = g.pages
      .map((p) => {
        const headings = (toc.get(p.id) ?? []).map(([id, text]) => `<li><a href="#${id}">${text}</a></li>`).join('');
        return `<li data-p="${p.id}"><a href="#${p.id}">${p.title}</a><ul class="toc">${headings}</ul></li>`;
      })
      .join('');
    return `<div class="grp" data-t="${g.name}"><a class="label" href="#${first?.id}" data-t="${g.name}">${g.name}</a><ul>${items}</ul></div>`;
  }).join('')}`;
  const pages = built
    .map(
      (b, i) =>
        `<section class="page" id="${b.page.id}" data-t="${b.group}" tabindex="-1" aria-label="${b.group}: ${b.page.title}"><article class="doc"><div class="head"><h1>${b.page.title}</h1>${b.page.short ? '' : `<p>${b.page.summary}</p>`}</div>${b.html}${nextLink(i)}</article></section>`,
    )
    .join('\n');
  const words = WORDS.map(
    (w, i) =>
      `<div popover id="w-${i}" class="word"><b>${w.term}</b><p>${w.meaning}</p><a href="#words">All the words</a></div>`,
  ).join('');
  const css = fs.readFileSync(here('style.css'), 'utf8');
  const js = fs.readFileSync(here('page.js'), 'utf8');
  return shell({
    title: 'Phylomorph design',
    description:
      'The complete design document for Phylomorph, a library for building dreamlike experiences in which mountains, bodies and thoughts share one space.',
    head: site
      ? '<link rel="icon" href="../img/mark.svg" type="image/svg+xml"><meta property="og:image" content="https://phylomorph.healtoletgo.com/img/dusk.jpg">'
      : '<meta name="claude:search" content="The complete design document for Phylomorph.">',
    home: site ? ['../', 'Phylomorph, home'] : ['#tour', 'Phylomorph, the tour'],
    nav,
    main: `${pages}\n${words}`,
    style: css,
    script: `{\nconst INDEX=${JSON.stringify(index)};\n${js}}`,
  });
};

// ---- check the finished page: every link lands somewhere, every id is used once, every picture exists

/** how many single-character edits turn a into b */
const distance = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)),
      );
    prev = row;
  }
  return prev[b.length] ?? 0;
};

/** the ids closest in spelling to a mistyped one, for the message */
const nearest = (id: string, ids: string[]): string =>
  ids
    .map((x) => ({ x, d: distance(id, x) }))
    .sort((p, q) => p.d - q.d)
    .slice(0, 3)
    .map((n) => n.x)
    .join(', ');

const checkPage = (html: string): string[] => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] as string);
  const idSet = new Set(ids);
  const holders = (needle: string) =>
    built.filter((b) => !GENERATED.includes(b.page.id) && b.html.includes(needle)).map((b) => b.page.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) {
    const where = holders(` id="${id}"`);
    problem(
      `the id "${id}" is used more than once (in ${where.join(', ') || 'the shell'})`,
      `a different id on one of them, such as "${id}-2"`,
      where.length ? pageFile(where[0] as string) : 'design',
    );
  }
  for (const target of new Set([...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1] as string))) {
    if (idSet.has(target)) continue;
    const where = holders(`href="#${target}"`);
    problem(
      `a link goes to "#${target}", and nothing has that id`,
      `a link to an id that exists, such as ${nearest(target, [...idSet])}`,
      where.length ? pageFile(where[0] as string) : 'design',
    );
  }
  const images = [
    ...new Set(
      [
        ...built
          .map((b) => b.html)
          .join('')
          .matchAll(/src="([^"]+)"/g),
      ].map((m) => m[1] as string),
    ),
  ];
  const have = fs.readdirSync(here('img/')).filter((f) => !f.startsWith('.'));
  for (const f of images) {
    if (fs.existsSync(here(`img/${f}`))) continue;
    const where = holders(`src="${f}"`);
    problem(
      `the picture "${f}" is not in design/img/`,
      `the name of a file in design/img/ (${have.slice(0, 4).join(', ')}, …), or add ${f} there`,
      where.length ? pageFile(where[0] as string) : 'design',
    );
  }
  const stray = /undefined|NaN|\[object/.exec(html.replace(/<script>[\s\S]*?<\/script>/g, ''));
  if (stray) {
    const context = html.slice(Math.max(0, stray.index - 60), stray.index + 40).replace(/\s+/g, ' ');
    problem(
      `the page contains "${stray[0]}", from a value that was never set (near: …${context}…)`,
      'a template placeholder that holds a string, or plain text with no placeholder',
      holders(stray[0]).map(pageFile)[0] ?? 'design',
    );
  }
  return images;
};

// ---- run

const run = () => {
  const out = process.argv[2];
  if (!out || out.startsWith('--')) {
    process.stderr.write('usage: node design/build.ts <folder> [--site]\n');
    return 1;
  }
  const site = process.argv.includes('--site');
  validate();
  const registered = derive();
  const html = render(site);
  const images = checkPage(html);
  if (problems.length) {
    const list: Problem[] = problems;
    process.stderr.write(
      `${list.map(describe).join('\n')}\n\n${list.length} problem${list.length === 1 ? '' : 's'} in the design document's content; nothing was written.\n`,
    );
    return 1;
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/index.html`, html);
  // The runtime page's live boxes: live.js beside the page, and the kernel it runs. The site has
  // the kernel at ../arising/; the artifact carries its own copy, made by npm run arising.
  fs.writeFileSync(
    `${out}/live.js`,
    fs.readFileSync(here('live.js'), 'utf8').replace("'KERNEL/'", site ? "'../arising/'" : "'./arising/'"),
  );
  if (!site) {
    fs.mkdirSync(`${out}/arising`, { recursive: true });
    for (const f of ['arising.js', 'arising_bg.wasm', 'draw.js', 'depth.js', 'field.js']) {
      const from = here(`../docs/phylomorph/arising/${f}`);
      if (!fs.existsSync(from))
        throw new Error(`The live examples need docs/phylomorph/arising/${f}. Run npm run arising first.`);
      fs.copyFileSync(from, `${out}/arising/${f}`);
    }
  }
  for (const f of images) fs.copyFileSync(here(`img/${f}`), `${out}/${f}`);
  const words = stripTags(html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/></g, '> <')).split(
    /\s+/,
  ).length;
  const wordsOf = (h: string) =>
    stripTags(h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/></g, '> <')).split(/\s+/).length;
  const skipped = ['changes', 'weak', 'status', 'questions', 'history'];
  const reading = built.filter((b) => !skipped.includes(b.page.id)).reduce((n, b) => n + wordsOf(b.html), 0);
  process.stdout.write(
    `${JSON.stringify({
      pages: built.length,
      changes: registered.length,
      links: (html.match(/href="#/g) ?? []).length,
      svgs: (html.match(/<svg/g) ?? []).length,
      imgs: images.length,
      words,
      reading,
      bytes: html.length,
    })}\n`,
  );
  return 0;
};

process.exitCode = run();
