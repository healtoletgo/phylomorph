// @ts-check
import { comfortable, detailField, expansive, windowField } from './lens.js?v=1fdb0990';

const named = {
  perspective: [
    ['Landfall', 50],
    ['Comfortable', comfortable],
  ],
  stereographic: [
    ['Quiet', 60],
    ['Natural', 78],
    ['Surround', 110],
  ],
  equidistant: [
    ['Glide', 78],
    ['Wide', 96],
  ],
  canvas: [
    ['Canvas', 78],
    ['Panorama', 110],
  ],
};
const spacing = 92;
const outside = (field) => field < detailField || field > expansive;

// Equal room for names even where two presets are only a few degrees apart.
export function zoomStrip(lens, limit) {
  const marks = [
    ['Pinhole', 0.1],
    ['Detail', detailField],
    ['Close', 15],
    ['Window', windowField],
    ...named[lens],
    ['Expansive', expansive],
    ['Limit', limit],
  ].sort((a, b) => Number(a[1]) - Number(b[1]));
  const fields = marks.map(([, value]) => Number(value));
  function position(field) {
    const next = fields.findIndex((value) => value >= field);
    if (next <= 0) return next === 0 ? 0 : (fields.length - 1) * spacing;
    const prev = fields[next - 1];
    return spacing * (next - 1 + (field - prev) / (fields[next] - prev));
  }
  function fieldAt(pixel) {
    const point = Math.max(0, Math.min(fields.length - 1, pixel / spacing));
    const index = Math.floor(point);
    const start = fields[index];
    const next = fields[index + 1] ?? start;
    return start + (next - start) * (point - index);
  }
  const low = position(detailField),
    high = position(expansive);
  function pull(start, delta) {
    let end = position(start) + delta;
    // One gesture stops at the boundary. Only a fresh outward pull can cross.
    if (start >= detailField && end < low) end = start === detailField ? Math.min(low, end + 28) : low;
    if (start <= expansive && end > high) end = start === expansive ? Math.max(high, end - 28) : high;
    return Math.round(fieldAt(end) * 10) / 10;
  }
  return {
    position,
    pull,
    low,
    high,
    marks: marks.map(([text], i) => ({ text, field: fields[i], x: i * spacing, red: outside(fields[i]) })),
  };
}
