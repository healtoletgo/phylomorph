// A PNG decoder for the measuring scripts (8-bit RGB or RGBA, not interlaced: what shot writes): pixels as RGBA bytes.
import { inflateSync } from 'node:zlib';

export function decodePng(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let iw = 0;
  let ih = 0;
  let ch = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      iw = data.readUInt32BE(0);
      ih = data.readUInt32BE(4);
      const depth = data[8];
      const ctype = data[9];
      if (depth !== 8 || (ctype !== 2 && ctype !== 6) || data[12] !== 0)
        throw new Error(`unsupported PNG (depth ${depth}, colour type ${ctype}, interlace ${data[12]})`);
      ch = ctype === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = iw * ch;
  const px = new Uint8Array(iw * ih * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < ih; y++) {
    const f = raw[y * (stride + 1)] as number;
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? (line[i - ch] as number) : 0;
      const b = prev[i] as number;
      const c = i >= ch ? (prev[i - ch] as number) : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = ((line[i] as number) + add) & 255;
    }
    for (let x = 0; x < iw; x++) {
      px.set([line[x * ch] as number, line[x * ch + 1] as number, line[x * ch + 2] as number, 255], (y * iw + x) * 4);
    }
    prev = line;
  }
  return { w: iw, h: ih, px };
}
