// A PNG (8 bits, RGB or RGBA, not interlaced: what Chrome's screenshots are) read into RGBA bytes.
import { inflateSync } from 'node:zlib';

export function decodePng(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const type = buf[25];
  if (buf[24] !== 8 || buf[28] !== 0 || (type !== 2 && type !== 6))
    throw new Error(`unreadable PNG (depth ${buf[24]}, type ${type})`);
  const idat: Buffer[] = [];
  for (let o = 8; o < buf.length; ) {
    const n = buf.readUInt32BE(o);
    if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + n));
    o += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = type === 6 ? 4 : 3;
  const stride = w * bpp;
  const px = new Uint8Array(w * h * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? (line[i - bpp] ?? 0) : 0;
      const b = prev[i] ?? 0;
      const c = i >= bpp ? (prev[i - bpp] ?? 0) : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const add =
        f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      line[i] = ((line[i] ?? 0) + add) & 255;
    }
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 4; k++)
        px[(y * w + x) * 4 + k] = k < 3 ? (line[x * bpp + k] ?? 0) : bpp === 4 ? (line[x * 4 + 3] ?? 0) : 255;
    prev = line;
  }
  return { w, h, px };
}
