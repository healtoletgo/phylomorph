// @ts-check
// A caption: words of a score, over the picture for their duration (meta/design/score-as-film.md). Nothing fades: the words come
// apart into small pieces of themselves, which gather as the caption comes and blow away as it goes. Settled, the pieces are the
// words, so there is no moment when one is changed for the other.
import { ease } from './curves.js';

/** seconds the pieces take to gather, about a breath in, and to go; no more than this share of the whole */
const COMES = 3;
const GOES = 2.8;
const MOST = 0.38;
/** a piece, in the page's pixels, larger when there would be more than so many; how far it drifts; and the share of the way
 * the last waits before it sets out */
const PIECE = { least: 2.5, most: 7000 };
const FROM = 70;
const LATE = 0.5;
/** how large the letters are: a share of the page's width, between two sizes */
const SIZE = { share: 0.075, least: 38, most: 88 };
const FONT = (/** @type {number} */ px) =>
  `400 ${px}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
/** room round the letters for their shade */
const ROOM = 30;

/** The lines of a text, none wider than there is room for. @param {string} text @param {CanvasRenderingContext2D} pen @param {number} wide */
function linesOf(text, pen, wide) {
  return text.split('\n').flatMap((line) => {
    /** @type {string[]} */
    const all = [];
    for (const word of line.trim().split(/\s+/)) {
      const longer = `${all.at(-1) ?? ''} ${word}`.trim();
      if (all.length && pen.measureText(longer).width <= wide) all[all.length - 1] = longer;
      else all.push(word);
    }
    return all;
  });
}
/** @param {number} width @param {number} height */
function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.ceil(width), Math.ceil(height)];
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('A caption: this browser gave no 2D canvas to draw it on.');
  return { canvas, pen };
}
const chance = (/** @type {number} */ n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** The words as a picture, and its pieces that aren't empty: where each is, how late it sets out, and where it comes from.
 * @param {string} text */
function pictureOf(text) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const page = window.innerWidth;
  const px = Math.min(SIZE.most, Math.max(SIZE.least, SIZE.share * page));
  const measure = canvasOf(1, 1).pen;
  measure.font = FONT(px);
  const room = page - 2 * ROOM;
  let lines = linesOf(text, measure, room);
  // (as many lines as it needs, and as even as they go, so that no word is left alone)
  for (let share = 0.95; share > 0.4; share -= 0.05) {
    const evener = linesOf(text, measure, share * room);
    if (evener.length > lines.length) break;
    lines = evener;
  }
  const width = Math.max(...lines.map((line) => measure.measureText(line).width)) + 2 * ROOM;
  const tall = 1.25 * px;
  const height = lines.length * tall + 2 * ROOM;
  const { canvas, pen } = canvasOf(width * dpr, height * dpr);
  pen.scale(dpr, dpr);
  pen.font = FONT(px);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#fff6e4';
  pen.shadowColor = 'rgb(10 14 24 / 60%)';
  pen.shadowBlur = 22 * dpr;
  pen.shadowOffsetY = dpr;
  // (twice, for the shade: they are read over snow and over paper)
  for (let twice = 0; twice < 2; twice++)
    lines.forEach((line, i) => void pen.fillText(line, width / 2, ROOM + (i + 0.5) * tall));
  const size = Math.round(dpr * Math.max(PIECE.least, Math.sqrt((width * height) / PIECE.most)));
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const pieces = [];
  for (let y = 0; y < canvas.height; y += size)
    for (let x = 0; x < canvas.width; x += size) {
      let full = false;
      for (let j = y; j < Math.min(y + size, canvas.height) && !full; j++)
        for (let i = x; i < Math.min(x + size, canvas.width) && !full; i++)
          full = (data[4 * (j * canvas.width + i) + 3] ?? 0) > 6;
      if (!full) continue;
      const n = pieces.length + 1;
      const [a, r] = [2 * Math.PI * chance(n), Math.sqrt(chance(n + 0.37))];
      // (from left to right, as they are read)
      const late = LATE * (0.75 * (x / canvas.width) + 0.25 * chance(n + 0.71));
      pieces.push({ x, y, late, dx: FROM * dpr * r * Math.cos(a), dy: FROM * dpr * (0.8 + 0.5 * r * Math.sin(a)) });
    }
  return { canvas, pieces, size, dpr, width, height };
}

/** What plays `words` in a score. @param {{still: () => boolean, speak: (text: string) => void}} given
 * @returns {import('./processes.js').Kind} */
export function createCaptions({ still, speak }) {
  /** @param {{text: string, duration: number}} of @param {import('./time.js').Time} time */
  function show({ text, duration }, time) {
    const all = pictureOf(text);
    const { dpr } = all;
    const reach = 1.2 * FROM;
    const { canvas, pen } = canvasOf((all.width + 2 * reach) * dpr, (all.height + 2 * reach) * dpr);
    canvas.className = 'caption';
    canvas.setAttribute('aria-hidden', 'true');
    const across = canvas.width / dpr;
    canvas.style.width = `${across}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    canvas.style.margin = `${-reach}px 0 0 ${-across / 2}px`;
    document.body.append(canvas);
    speak(text);
    const comes = Math.min(COMES, MOST * duration);
    const goes = Math.min(GOES, MOST * duration);
    let drawn = NaN;
    let frame = 0;
    /** @param {number} here how much of it is there, 0 to 1 @param {number} way 1 as it comes, -1 as it goes */
    function draw(here, way) {
      if (here * way === drawn) return;
      drawn = here * way;
      const at = reach * dpr;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      if (here === 1) return void pen.drawImage(all.canvas, at, at);
      const { size } = all;
      for (const { x, y, late, dx, dy } of all.pieces) {
        // (as they go, the first to come is the first to leave)
        const t = way > 0 ? (here - late) / (1 - LATE) : 1 - (1 - here - late) / (1 - LATE);
        if (t <= 0) continue;
        const far = 1 - ease(Math.min(1, t));
        const wide = size * (1 - far);
        const [to, up] = [at + x + way * dx * far, at + y + way * dy * far];
        pen.drawImage(all.canvas, x, y, size, size, to, up, wide, wide);
      }
    }
    function step() {
      const t = time.now();
      if (still()) return draw(1, 1);
      const left = duration - t;
      if (left < goes) draw(Math.max(0, left / goes), -1);
      else draw(Math.min(1, t / comes), 1);
    }
    const run = () => {
      step();
      frame = requestAnimationFrame(run);
    };
    run();
    return () => {
      cancelAnimationFrame(frame);
      canvas.remove();
    };
  }
  return {
    needs: [],
    uses: [],
    /** @param {{text: string, duration: number}} of */
    begin(of, _state, _view, { time }) {
      let gone = /** @type {(() => void) | null} */ (show(of, time));
      const end = () => {
        gone?.();
        gone = null;
      };
      return {
        moving() {
          if (time.now() >= of.duration) end();
          return gone !== null;
        },
        ...{ stop: end, end },
        progress: () => `“${of.text}”`,
      };
    },
  };
}
