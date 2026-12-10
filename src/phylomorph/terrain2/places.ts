// Places found in a survey (the land baked land-centred): the peak nearest the middle and the bodies of water, nearest first.
export type Survey = { h: Float32Array; res: number; ext: number };
export type Place = { label: string; x: number; z: number };

const at = (s: Survey, i: number, j: number) => ({
  x: ((i + 0.5) / s.res - 0.5) * s.ext,
  z: ((j + 0.5) / s.res - 0.5) * s.ext,
});

/** the nearest top: a texel higher than all within 5% of the span, in the upper half of the heights above the sea, inside the disc */
export function peak(s: Survey, sea: number): Place | null {
  const { h, res } = s;
  const w = Math.max(2, Math.round(res * 0.05));
  let hmax = sea;
  for (const v of h) hmax = Math.max(hmax, v);
  const floor = sea + 0.5 * (hmax - sea);
  let best: { r: number; i: number; j: number } | null = null;
  for (let j = w; j < res - w; j++)
    for (let i = w; i < res - w; i++) {
      const v = h[j * res + i] as number;
      const x = (i + 0.5) / res - 0.5;
      const z = (j + 0.5) / res - 0.5;
      const r = Math.hypot(x, z);
      if (v <= floor || r * r > 0.23 || (best && r >= best.r)) continue;
      let top = true;
      for (let dj = -w; dj <= w && top; dj++)
        for (let di = -w; di <= w && top; di++) if ((h[(j + dj) * res + i + di] as number) > v) top = false;
      if (top) best = { r, i, j };
    }
  return best ? { label: 'peak', ...at(s, best.i, best.j) } : null;
}

/** each lake (cells under the sea inside the disc, joined four ways; over 0.2% of the survey), its middle the wettest cell farthest from shore, nearest first */
export function lakes(s: Survey, sea: number): Place[] {
  const { h, res } = s;
  const n = res * res;
  const wet = new Uint8Array(n);
  for (let j = 0; j < res; j++)
    for (let i = 0; i < res; i++) {
      const x = (i + 0.5) / res - 0.5;
      const z = (j + 0.5) / res - 0.5;
      wet[j * res + i] = x * x + z * z < 0.25 && (h[j * res + i] as number) < sea ? 1 : 0;
    }
  const d = new Float32Array(n); // distance to shore inside the water (chamfer, forward then back)
  for (let c = 0; c < n; c++) d[c] = wet[c] ? 1e9 : 0;
  const sweep = (fw: boolean) => {
    const nb = fw
      ? [
          [-1, 0, 1],
          [0, -1, 1],
          [-1, -1, Math.SQRT2],
          [1, -1, Math.SQRT2],
        ]
      : [
          [1, 0, 1],
          [0, 1, 1],
          [1, 1, Math.SQRT2],
          [-1, 1, Math.SQRT2],
        ];
    for (let q = 0; q < n; q++) {
      const c = fw ? q : n - 1 - q;
      if (!wet[c]) continue;
      const i = c % res;
      const j = (c - i) / res;
      if (i === 0 || j === 0 || i === res - 1 || j === res - 1) d[c] = Math.min(d[c] as number, 1);
      for (const [di, dj, wt] of nb as [number, number, number][]) {
        const x = i + di;
        const y = j + dj;
        if (x >= 0 && y >= 0 && x < res && y < res) d[c] = Math.min(d[c] as number, (d[y * res + x] as number) + wt);
      }
    }
  };
  sweep(true);
  sweep(false);
  const seen = new Uint8Array(n);
  const found: { r: number; x: number; z: number }[] = [];
  for (let c0 = 0; c0 < n; c0++) {
    if (!wet[c0] || seen[c0]) continue;
    let size = 0;
    let best = c0;
    const stack = [c0];
    seen[c0] = 1;
    for (let c = stack.pop(); c !== undefined; c = stack.pop()) {
      const i = c % res;
      const j = (c - i) / res;
      size++;
      if ((d[c] as number) > (d[best] as number)) best = c;
      for (const [x, y] of [
        [i - 1, j],
        [i + 1, j],
        [i, j - 1],
        [i, j + 1],
      ] as [number, number][])
        if (x >= 0 && y >= 0 && x < res && y < res && wet[y * res + x] && !seen[y * res + x]) {
          seen[y * res + x] = 1;
          stack.push(y * res + x);
        }
    }
    if (size < 0.002 * n) continue;
    const bi = best % res;
    const p = at(s, bi, (best - bi) / res);
    found.push({ r: Math.hypot(p.x, p.z), ...p });
  }
  found.sort((a, b) => a.r - b.r);
  return found.slice(0, 8).map((f, k) => ({ label: `lake ${k + 1}`, x: f.x, z: f.z }));
}
