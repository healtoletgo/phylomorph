// A STUB for form/index.ts (stage 1's language, not landed yet): `check(source)` reads the V8 scene's text with the real parser (for diagnostics) and with a line scanner (for the
// part tree and the polar places), so the page can draw. When form/index.ts lands, main.ts and compile.ts read it instead and this file goes.
import { DiagError, type Diagnostic } from './form/diagnostics.ts';
import { parse } from './form/parse.ts';

export type Polar = { bearing: number; distance: number; height: number | undefined };
export type Form = {
  path: string;
  name: string;
  proto: string;
  line: number;
  depth: number;
  /** the text of the inputs written on this part, as `name = value` */
  inputs: string[];
  where: Polar | undefined;
  width?: number;
  depth_?: number;
  valley?: number;
  height?: number;
  rockWidth?: number;
};
export type View = { name: string; pan: number; tilt: number; fov: number };
export type Checked = { ok: boolean; diagnostics: Diagnostic[]; forms: Form[]; views: View[] };

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** a bearing word with its fraction of a 22.5 degree step: NNE.5 is 33.75 */
export const bearingOf = (word: string, frac: string | undefined): number => {
  const i = COMPASS.indexOf(word);
  if (i < 0) throw new Error(`the bearing ${word} is not one of the 16 compass words`);
  return (i + (frac ? Number(`0.${frac}`) : 0)) * 22.5;
};
const POLAR = /@([A-Z]+)(?:\.(\d+))?\/(-?[\d.]+)(km|m)(?:\/(-?[\d.]+)(m|km))?/;
const polarOf = (text: string): Polar | undefined => {
  const m = POLAR.exec(text);
  if (!m) return undefined;
  return {
    bearing: bearingOf(m[1] as string, m[2]),
    distance: Number(m[3]) * (m[4] === 'km' ? 1000 : 1),
    height: m[5] === undefined ? undefined : Number(m[5]) * (m[6] === 'km' ? 1000 : 1),
  };
};
const metres = (text: string, key: string): number | undefined => {
  const m = new RegExp(`${key}\\s*=\\s*(-?[\\d.]+)(cm|m|km)`).exec(text);
  return m ? Number(m[1]) * (m[2] === 'km' ? 1000 : m[2] === 'cm' ? 0.01 : 1) : undefined;
};

export function check(source: string): Checked {
  const diagnostics: Diagnostic[] = [];
  try {
    parse(source);
  } catch (e) {
    if (e instanceof DiagError) diagnostics.push(e.diag);
    else throw e; // a bug in the parser: the page's boundary reports it
  }
  const forms: Form[] = [];
  const stack: Form[] = [];
  const lines = source.split('\n');
  let depth = 0;
  const open: number[] = []; // the brace depth at which each stacked form opened
  lines.forEach((raw, i) => {
    const text = raw.replace(/\/\/.*$/, '');
    const m = /\b(?:part|let)\s+(\w+)\s*=\s*(\w+)\s*\{/.exec(text);
    const here = stack[stack.length - 1];
    if (m) {
      const f: Form = {
        path: [...stack.map((s) => s.name), m[1] as string].join('.'),
        name: m[1] as string,
        proto: m[2] as string,
        line: i + 1,
        depth: stack.length,
        inputs: [],
        where: undefined,
      };
      const body = text.slice(text.indexOf('{') + 1);
      if (/\}\s*$/.test(body.trim()) && body.includes(';')) {
        // a one-line part: its inputs are between the braces
        const inner = body.slice(0, body.lastIndexOf('}'));
        f.inputs = inner
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean);
        f.where = polarOf(inner);
        const w = metres(inner, 'width');
        if (w !== undefined) f.width = w;
        const d = metres(inner, 'depth');
        if (d !== undefined) f.depth_ = d;
        const v = metres(inner, 'valleyHalfWidth');
        if (v !== undefined) f.valley = v;
        const h = metres(inner, 'height');
        if (h !== undefined) f.height = h;
        forms.push(f);
      } else {
        forms.push(f);
        stack.push(f);
        open.push(depth);
        const at = /where\s*=\s*(.*)$/.exec(body);
        if (at) f.where = polarOf(at[1] as string);
        depth += 1;
      }
      // anchors: `atDatum(@...)` on the same line is one-line too, handled above
      const atD = /atDatum\((@[^)]*)\)/.exec(text);
      if (atD && !f.where) f.where = polarOf(atD[1] as string);
      return;
    }
    if (here) {
      const t = text.trim();
      if (t.includes('=') && !t.startsWith('}')) {
        here.inputs.push(t.replace(/;$/, ''));
        if (/^where\s*=/.test(t) && !here.where) here.where = polarOf(t);
      }
    }
    for (const c of text) {
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (open.length && depth === open[open.length - 1]) {
          open.pop();
          stack.pop();
        }
      }
    }
  });
  const views: View[] = [];
  const re =
    /\{\s*name\s*=\s*"([^"]+)";\s*pan\s*=\s*([A-Z]+)(?:\.(\d+))?;\s*tilt\s*=\s*(-?[\d.]+)°;\s*fov\s*=\s*([\d.]+)°/g;
  for (let m = re.exec(source); m; m = re.exec(source))
    views.push({ name: m[1] as string, pan: bearingOf(m[2] as string, m[3]), tilt: Number(m[4]), fov: Number(m[5]) });
  return { ok: diagnostics.length === 0, diagnostics, forms, views };
}
