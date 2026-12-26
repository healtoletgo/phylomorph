// The page's "Loading" and its spinner, given to the scene when its first frame comes, so that they go as the fog does:
// wound up, torn and carried off by the same air, instead of vanishing. `loadingPicture` copies them as they stand,
// the spinner in the middle of its turn; `loadingProgram` draws that picture as it dissolves (scene.ts drawLoading).
import { FULL, HEAD, LAND } from './shaders.ts';

/** css pixels of room round the words for their wisps to drift into */
const ROOM = 150;
/** seconds they take to go */
export const LOADING_GOES = 4;

export interface LoadingPicture {
  picture: HTMLCanvasElement;
  /** where the picture lies in the window, css pixels: left, top, width, height */
  box: [number, number, number, number];
  /** the spinner's middle in the picture, css pixels, and its radius */
  ring: [number, number, number];
  /** the screen's colour, and its words' (red, green, blue: 0 to 1) */
  ground: [number, number, number];
  ink: [number, number, number];
}

/** a computed colour's numbers ("rgb(192, 198, 210)") */
const rgbOf = (css: string): [number, number, number] => {
  const [r, g, b] = (css.match(/[\d.]+/g) ?? []).map(Number);
  if (r === undefined || g === undefined || b === undefined) throw new Error(`the loading screen's colour is ${css}`);
  return [r / 255, g / 255, b / 255];
};

export function loadingPicture(loading: HTMLElement): LoadingPicture {
  const spinner = loading.querySelector('i');
  if (!spinner) throw new Error('the loading screen has no spinner to copy');
  const words = document.createRange();
  words.selectNodeContents(loading);
  words.setStartAfter(spinner);
  const at = words.getBoundingClientRect();
  // (its box turns with it, so only the middle is read from it)
  const turning = spinner.getBoundingClientRect();
  const r = spinner.offsetWidth / 2;
  const cx = turning.left + turning.width / 2;
  const cy = turning.top + turning.height / 2;
  const left = Math.min(at.left, cx - r) - ROOM;
  const top = cy - r - ROOM;
  const width = Math.max(at.right, cx + r) + ROOM - left;
  const height = at.bottom + ROOM - top;
  const dpr = window.devicePixelRatio || 1;
  const picture = document.createElement('canvas');
  picture.width = Math.round(width * dpr);
  picture.height = Math.round(height * dpr);
  const ctx = picture.getContext('2d');
  if (!ctx) throw new Error('no 2D canvas to copy the loading screen on');
  ctx.scale(dpr, dpr);
  ctx.translate(-left, -top);
  const style = getComputedStyle(loading);
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const text = words.toString().trim();
  ctx.fillText(text, at.left, at.top + ctx.measureText(text).fontBoundingBoxAscent);
  const line = Number.parseFloat(getComputedStyle(spinner).borderTopWidth);
  const turn = new DOMMatrix(getComputedStyle(spinner).transform);
  const angle = Math.atan2(turn.b, turn.a);
  ctx.lineWidth = line;
  const arc = (from: number, to: number, alpha: number): void => {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, r - line / 2, angle + from * Math.PI, angle + to * Math.PI);
    ctx.stroke();
  };
  arc(-0.25, 1.25, 0.22);
  arc(-0.75, -0.25, 1);
  return {
    picture,
    box: [left, top, width, height],
    ring: [cx - left, cy - top, r],
    ground: rgbOf(style.backgroundColor),
    ink: rgbOf(style.color),
  };
}

export const loadingProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${LAND}
uniform sampler2D uLoading;   // a: how much of their ink is here
uniform vec4 uBox;            // where the picture lies on the canvas: left, bottom, width, height (its pixels)
uniform vec4 uRing;           // the spinner's middle in the picture (css pixels), its radius; w: the picture's width
uniform float uGone;          // 0: as they stood, to 1: gone
uniform vec3 uInk;            // their colour
out vec4 o;
float ink(vec2 p, vec2 size, float lod) {
  // the spinner keeps turning while it goes
  vec2 d = p - uRing.xy;
  float a = -fr_fog.z * 6.2831853 / 0.9, inside = 1.0 - step(uRing.z + 4.0, length(d));
  vec2 turned = uRing.xy + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
  vec2 uv = mix(p, turned, inside) / size;
  return textureLod(uLoading, uv, lod).a;
}
// the air's own movement at a place: round and round, never in or out, as smoke is moved
vec2 swirl(vec2 p, float size, float t) {
  vec3 q = vec3(p / size, t);
  const float E = 0.12;
  float n = fogNoise(q);
  return vec2(fogNoise(q + vec3(0.0, E, 0.0)) - n, n - fogNoise(q + vec3(E, 0.0, 0.0))) / E;
}
void main() {
  float css = uRing.w / uBox.z;
  vec2 p = (gl_FragCoord.xy - uBox.xy) * css, size = uBox.zw * css;
  p.y = size.y - p.y;
  float t = fr_fog.z, g = uGone, go = pow(g, 1.3);
  // followed back along the air to where its ink stood, in short steps; the last of them are gathered, so a stroke is
  // drawn out into a thread with no copies in it (each pixel begins at its own part of a step)
  const int STEPS = 14;
  vec2 from = p;
  float a = 0.0, all = 0.0, lod = 5.2 * g;
  float part = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < STEPS; i++) {
    vec2 v = swirl(from, 58.0, 0.25 * t) * 1.15 + swirl(from + 400.0, 21.0, 0.5 * t) * 0.5;
    from -= (v * 88.0 + vec2(30.0, -38.0)) * go * (i == 0 ? part : 1.0) / float(STEPS);
    float w = smoothstep(0.35, 1.0, float(i + 1) / float(STEPS));
    a += w * ink(from, size, lod); all += w;
  }
  a /= all;
  // torn: thin places go first
  float n = 0.6 * fogNoise(vec3(from / 34.0, 0.4 * t + 90.0)) + 0.4 * fogNoise(vec3(p / 15.0, 0.7 * t + 13.0));
  a *= smoothstep(0.0, 0.8, n - mix(-0.8, 0.75, g)) * (1.0 + 3.5 * g);
  vec2 edge = min(p, size - p);
  a *= smoothstep(0.0, 24.0, min(edge.x, edge.y));
  o = vec4(mix(uInk, fr_fogFrom.rgb, 0.59 * g), min(a, 1.0));
}`,
});
