// The few passes that work on finished HTML text, kept together so the rest of the build never edits markup by
// pattern. Each takes HTML and returns HTML.
import { WORDS } from './meta.ts';

export const stripTags = (html: string) => html.replace(/<[^>]+>/g, '');

const STATUS_WORDS: [cls: string, words: string][] = [
  ['yes', 'Built'],
  ['none', 'Weak|Unsafe'],
];

/** A table cell that opens with a status word in bold (Built; Weak, Unsafe) gets a colour: good for built, warn for a weakness. Other words stay plain bold. */
export const tagStatusWords = (html: string) => {
  let out = html;
  for (const [cls, words] of STATUS_WORDS)
    out = out.replace(
      new RegExp(`(<td data-l="[^"]*">)<b>(${words})([.,]?)</b>`, 'g'),
      `$1<b class="tag ${cls}">$2</b>`,
    );
  return out;
};

// text inside these elements is never turned into a defined-word button
const NO_TERMS = /^(a|h1|h2|h3|svg|summary|button|blockquote|figcaption|th|style|pre|code)$/;
const VOID = /^(img|br|path|circle|rect|ellipse|stop)$/;

/** The first use of each defined word on a page becomes a button that opens its definition. */
export const explainTerms = (html: string) => {
  const left = new Map(
    WORDS.flatMap((w) => (w.pattern === undefined ? [] : [[w.term, w.pattern] as [string, string]])),
  );
  const open: string[] = [];
  return html
    .split(/(<[^>]+>)/)
    .map((piece) => {
      if (piece.startsWith('<')) {
        const tag = /^<(\/?)([a-z0-9]+)/i.exec(piece);
        const name = tag?.[2];
        if (tag && name !== undefined && !piece.endsWith('/>') && !VOID.test(name)) {
          if (tag[1]) open.splice(open.lastIndexOf(name), 1);
          else open.push(name);
        }
        return piece;
      }
      if (open.some((x) => NO_TERMS.test(x))) return piece;
      const hits: { start: number; end: number; term: string }[] = [];
      for (const [term, pattern] of left) {
        const m = new RegExp(`\\b${pattern}\\b`).exec(piece);
        if (m && !hits.some((h) => m.index < h.end && m.index + m[0].length > h.start)) {
          hits.push({ start: m.index, end: m.index + m[0].length, term });
          left.delete(term);
        }
      }
      hits.sort((a, b) => b.start - a.start);
      let text = piece;
      for (const h of hits) {
        const punctuation = /^[.,:;]?/.exec(text.slice(h.end))?.[0] ?? '';
        const index = WORDS.findIndex((w) => w.term === h.term);
        text =
          `${text.slice(0, h.start)}<span class="nb"><button class="term" popovertarget="w-${index}">${text.slice(h.start, h.end)}</button>${punctuation}</span>` +
          text.slice(h.end).replace(/^[.,:;]/, '');
      }
      return text;
    })
    .join('');
};

export type Heading = { level: string; id: string; text: string };

/** Adds a link-to-here mark to every h2 and h3, and lazy loading to every picture; returns the headings found. */
export const anchorHeadings = (html: string): { html: string; headings: Heading[] } => {
  const headings: Heading[] = [];
  const out = html
    .replace(/<h([23]) id="([^"]+)">(.*?)<\/h\1>/g, (_all, level: string, id: string, text: string) => {
      headings.push({ level, id, text: stripTags(text) });
      return `<h${level} id="${id}">${text}<a class="hash" href="#${id}" aria-label="Link to ${stripTags(text)}">#</a></h${level}>`;
    })
    .replace(/<img /g, '<img loading="lazy" ');
  return { html: out, headings };
};
