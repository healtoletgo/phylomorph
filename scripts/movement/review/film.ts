// A way drawn as a strip of pictures by plain arithmetic, so that it can be looked at without a browser.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { type Body, fk, type Pose, skinned } from '../../../src/arising/body.ts';
import { cross, dot, less, long, plus, unit, type V } from '../../../src/arising/turns.ts';
import { relaxer, uncovered } from '../shirt.ts';

const [WIDE, HIGH] = [148, 178];
/** metres from the bottom of a picture to its top, at the least */
const SPAN = 2.05;
type Picture = { pixels: Uint8Array; wide: number; high: number };

export function filming(body: Body) {
  const relax = relaxer(body);
  const bare = uncovered(body);
  function draw(
    { pixels, wide }: Picture,
    left: number,
    top: number,
    pose: Pose,
    eye: V,
    middle: V,
    span: number,
  ): void {
    const near = new Float32Array(WIDE * HIGH).fill(Infinity);
    const across = unit(cross([0, 1, 0], eye));
    const up = cross(eye, across);
    const scale = HIGH / span;
    const sk = fk(body, pose);
    const skin = skinned(body.skin, sk, new Float32Array(body.skin.pos.length));
    const cloth = skinned(body.clothes, sk, new Float32Array(body.clothes.pos.length));
    relax(cloth, skin);
    const place = (x: number, y: number, z: number): V => {
      const p = less([x, y, z], middle);
      return [WIDE / 2 + scale * dot(p, across), HIGH / 2 - scale * dot(p, up), -dot(p, eye)];
    };
    const triangle = (p: V, q: V, r: V, colour: V, light: number): void => {
      const [a, b, c] = [place(...p), place(...q), place(...r)];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (!area) return;
      for (
        let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
        y <= Math.min(HIGH - 1, Math.max(a[1], b[1], c[1]));
        y++
      )
        for (
          let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
          x <= Math.min(WIDE - 1, Math.max(a[0], b[0], c[0]));
          x++
        ) {
          const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
          const v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const deep = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
          if (deep >= (near[y * WIDE + x] as number)) continue;
          near[y * WIDE + x] = deep;
          for (let k = 0; k < 3; k++)
            pixels[((top + y) * wide + left + x) * 3 + k] = Math.min(255, 255 * (colour[k] as number) * light);
        }
    };
    // (the floor in half metres, so that a foot that slides is seen to)
    const [cx, cz] = [Math.floor(middle[0] * 2), Math.floor(middle[2] * 2)];
    for (let i = -4; i <= 4; i++)
      for (let k = -4; k <= 4; k++) {
        const [x, z] = [(cx + i) / 2, (cz + k) / 2];
        const dark: V = (cx + i + cz + k) % 2 ? [0.27, 0.28, 0.3] : [0.33, 0.34, 0.36];
        triangle([x, 0, z], [x + 0.5, 0, z], [x + 0.5, 0, z + 0.5], dark, 1);
        triangle([x, 0, z], [x + 0.5, 0, z + 0.5], [x, 0, z + 0.5], dark, 1);
      }
    const sun = unit(plus(eye, [0.3, 0.9, 0]));
    for (const [at, corners, colour] of [
      [skin, bare, [0.84, 0.64, 0.52]],
      [cloth, body.clothTriangles, [0.3, 0.45, 0.62]],
    ] as const) {
      const point = (i: number): V => [at[3 * i], at[3 * i + 1], at[3 * i + 2]] as V;
      for (let t = 0; t < corners.length; t += 3) {
        const [p, q, r] = [
          point(corners[t] as number),
          point(corners[t + 1] as number),
          point(corners[t + 2] as number),
        ];
        const flat = cross(less(q, p), less(r, p));
        if (!long(flat)) continue;
        triangle(p, q, r, [...colour] as V, 0.35 + 0.7 * Math.abs(dot(unit(flat), sun)));
      }
    }
  }
  /** Strips of a way, in time from left to right: each is drawn twice, from ahead and a little aside, and from the side.
   * @param heading the way the body faces first, about which it is looked at */
  return (file: string, poses: readonly Pose[], heading: number, columns = 10, rows = 2): void => {
    const wide = columns * WIDE;
    const high = 2 * rows * HIGH;
    const picture: Picture = { pixels: new Uint8Array(wide * high * 3).fill(40), wide, high };
    const count = columns * rows;
    for (let n = 0; n < count; n++) {
      const pose = poses[Math.round((n * (poses.length - 1)) / (count - 1))] as Pose;
      const at = fk(body, pose).wp[body.h.parents.indexOf(-1)] as V;
      const middle: V = [at[0], SPAN / 2 - 0.12, at[2]];
      [0.45, 1.75].forEach((aside, view) => {
        const eye = unit([Math.sin(heading + aside), 0.22, Math.cos(heading + aside)]);
        draw(picture, (n % columns) * WIDE, (2 * Math.floor(n / columns) + view) * HIGH, pose, eye, middle, SPAN);
      });
    }
    fs.writeFileSync(file, png(picture));
  };
}
function png({ pixels, wide, high }: Picture): Buffer {
  const part = (type: string, data: Buffer): Buffer => {
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    const whole = Buffer.concat([Buffer.from(type), data]);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(whole) >>> 0);
    return Buffer.concat([size, whole, sum]);
  };
  const rows = Buffer.alloc(high * (wide * 3 + 1));
  for (let y = 0; y < high; y++) rows.set(pixels.subarray(y * wide * 3, (y + 1) * wide * 3), y * (wide * 3 + 1) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0);
  head.writeUInt32BE(high, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ...[part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))],
  ]);
}
