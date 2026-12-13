// Names the source of a bundle line: the browser uses main.js.map only in DevTools, not in error events or stack text, so the copied
// report is run through here. It reads the map when Copy is pressed and replaces each "main.js:line:col" with "src/….ts:line:col".

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
type Seg = [col: number, src: number, line: number, srcCol: number];
type SourceMap = { sources: string[]; lines: Seg[][] };

/** the map's segments by generated line (the source map's base-64 VLQ "mappings", relative values added up) */
function decode(json: { sources: string[]; mappings: string }): SourceMap {
  let src = 0;
  let line = 0;
  let srcCol = 0;
  const lines = json.mappings.split(';').map((group) => {
    let col = 0;
    const segs: Seg[] = [];
    for (const part of group.split(',')) {
      const v: number[] = [];
      let n = 0;
      let shift = 0;
      for (const c of part) {
        const d = B64.indexOf(c);
        n += (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          v.push(n & 1 ? -(n >> 1) : n >> 1);
          n = 0;
          shift = 0;
        }
      }
      if (v.length < 4) continue; // a segment with no source
      col += v[0] as number;
      src += v[1] as number;
      line += v[2] as number;
      srcCol += v[3] as number;
      segs.push([col, src, line, srcCol]);
    }
    return segs;
  });
  return { sources: json.sources, lines };
}

let loaded: Promise<SourceMap | null> | null = null;
const load = (note: (words: string) => void): Promise<SourceMap | null> =>
  (loaded ??= fetch('main.js.map')
    .then((r) => {
      if (!r.ok) throw new Error(`main.js.map: HTTP ${r.status}`);
      return r.json();
    })
    .then(decode)
    .catch((e) => {
      note(`the report names bundle lines, not source files: the source map could not be read (${e})`);
      return null;
    }));

const FRAME = /[^\s()"]*main\.js(?:\?[^\s:()"]*)?:(\d+)(?::(\d+))?/g;

/** `text` with every main.js:line[:col] (a stack frame or an error's place) followed by the .ts file and line it came from */
export async function resolveStacks(text: string, note: (words: string) => void): Promise<string> {
  if (!text.match(FRAME)) return text;
  const map = await load(note);
  if (!map) return text;
  return text.replace(FRAME, (whole, l: string, c?: string) => {
    const col = c ? Number(c) - 1 : 0;
    let at: Seg | undefined;
    for (const s of map.lines[Number(l) - 1] ?? []) if (s[0] <= col) at = s;
    const file = at && map.sources[at[1]];
    return at && file ? `${file.replace(/^(\.\.\/)+/, '')}:${at[2] + 1}:${at[3] + 1} (${whole})` : whole;
  });
}
