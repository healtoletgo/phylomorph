// A scene on a canvas (ink and light, One space). The page holds the scene; the scene lends places. A thing sits at a place
// on its whole (the scene is the root whole) and goes wherever its whole goes; its drops are in its own frame. Drops run
// together only within a thing and the parts grown from it. Depth is a thing's: nearer larger, any real number.
// Page elements sit on things by one call; a button sitting on a thing is its press and its text its name.

import { airShare, exposureFromAir, lightFromAir, moonLevel, phaseLevel } from './air.ts';
import { moonSky } from './bodies.ts';
import { type CameraSpec, type Projection, projection, projectMesh, type Vec3 } from './camera.ts';
import type { CloudSky } from './clouds.ts';
import { frameTimed } from './diag.ts';
import type { Drop } from './drops.ts';
import type { Frame } from './frame.ts';
import {
  type AirView,
  type Field,
  type FieldMesh,
  type Item,
  type LandHeights,
  type PageDrop,
  renderer,
  type WorldMesh,
} from './gl.ts';
import { onInk, pick, type Target } from './hit.ts';
import type { KeyLight, Light } from './light.ts';
import type { Rgb } from './material.ts';
import {
  coloursOf,
  type Drawn,
  drawnOf,
  dropColour,
  type Material,
  type Palette,
  palettes,
  saysDrawn,
  surfaceOf,
} from './material.ts';
import { fitName } from './name.ts';
import { hash01 } from './number.ts';
import { boxOf, inFrame, measure, PAGE, type Place, partFrame, type Xf } from './places.ts';
import { boundsOf, pageBoxOf, worldToPage } from './resident.ts';
import { cue, DEFAULT_EYE, type Eye, liftScale, NO_ZOOM, project, scaleAt, type Zoom } from './space.ts';
import { approach, effectOf, type Interaction, REST, type States } from './states.ts';
import { type Wind, windUniforms } from './sway.ts';
import { type View, viewUniforms } from './view.ts';

type OrFrame<T> = T | ((f: Frame) => T);
/** the sun's strength in the air: a constant, tuned so noon reads the blue of the old sky (the exposure is 1 - exp(-x)) */
const AIR_STRENGTH = 32;
export interface ThingSpec {
  /** the thing it sits on; the scene when left out */
  whole?: Thing;
  /** where on its whole its own frame begins (on the scene: { box: [u, v] }, a share of its width and height) */
  at?: OrFrame<Place>;
  /** nearer larger; a grown part takes its whole's */
  depth?: OrFrame<number>;
  /** grown from its whole: then it runs into it */
  grown?: boolean;
  /** its material: its colour and how it is drawn (plain ink when left out); a grown part may carry only a colour */
  material?: OrFrame<Material>;
  /** how the air moves it now: its drops that carry a `sway` lean and swing by it on the GPU, so a breath lays nothing out again (world drops) */
  wind?: OrFrame<Wind>;
  /** its drops, in its own frame */
  drops?: OrFrame<readonly Drop[]>;
  /** a surface of triangles, in its own frame: drawn with its drops, lit as its own normals say */
  mesh?: OrFrame<Mesh | null>;
  /** a camera, in place of drops: a place in 3-D, where it looks, and its fov (0 orthographic); a scene names one to draw through */
  camera?: CameraSpec;
  /** air: a gas that fills a shell about this place (default the scene's centre), scattering the sun's light; dust is its Mie amount (default 1). The sun's direction, unmapped. One air per scene. */
  air?: {
    dust?: OrFrame<number>;
    sun: OrFrame<Vec3>;
    moon?: OrFrame<Vec3>;
    land?: LandHeights;
    clouds?: OrFrame<CloudSky>;
  };
  /** a light: its radius (in its own frame), its strength, and −1 for shade */
  light?: OrFrame<{ radius: number; strength: number; sign?: number }>;
  /** for places { tri, weights }: three of its drops to a triangle */
  tris?: number[];
}
export interface Thing {
  readonly spec: ThingSpec;
}
/** a surface: its points (x, y in its frame, z nearer larger, 3 each), their normals (x right, y up, z toward the
 *  viewer, 3 each), and its triangles (3 points each) */
export interface Mesh {
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint16Array | Uint32Array;
  /** Share of the surface released into drops. Its ink edge recedes by this amount. */
  release?: number;
  /** geometry in the same frame that hides this mesh where it lies in front */
  occludedBy?: Pick<Mesh, 'pos' | 'tri'>;
  /** its place in the world, in real metres: per vertex position and normal, and the horizon's elevation toward sunrise and sunset */
  world?: WorldMesh;
  /** per vertex, how shut in it is: see occlusionOf */
  occlusion?: Float32Array;
  /** per vertex, how thick it is (0 thin, 1 thick): see thicknessOf */
  thickness?: Float32Array;
  /** per vertex, its own colour (r, g, b, 0..1), in place of the material's */
  colour?: Float32Array;
}

export interface Inputs {
  palette?: Palette;
  key?: KeyLight | null;
  night?: boolean;
  /** the camera thing this scene draws through (see camera.ts); none: the default, orthographic, facing the page, which is the identity */
  camera?: Thing | null;
  /** the eye: where the world is perceived from (default: a person's, at the centre). The air and the light start here; set once, it reaches every pass */
  eye?: Eye;
  /** the light that falls on everything evenly, from no direction, 0 to 1 (default 1: a thing shows its own colour) */
  ambient?: number;
  /** the colour of that light (its brightest channel 1): shadows take it, not the key's; none: the key's colour tints it too */
  ambientColour?: Rgb | null;
  /** a debug view: 'thickness' draws each thing's thickness as it reaches the translucency term, as grey */
  view?: 'thickness' | null;
  still?: boolean;
  text?: number;
}
export interface Scene {
  add(spec: ThingSpec): Thing;
  remove(thing: Thing): void;
  /** Release this scene's observers and listeners. The canvas and its last picture remain with the caller. */
  destroy(): void;
  set(inputs: Inputs): void;
  /** set a page element at a place on a thing; a button is the thing's press and its text the thing's name */
  sit(element: HTMLElement, thing: Thing, place: Place): void;
  /** the camera's one move: toward a thing, by k from 0 (none) to 1 (it fills the view); null to come back */
  zoom(thing: Thing | null, k: number): void;
  /** where a place on a thing is this frame, on the page (CSS px of the canvas), with its depth and the thing's size */
  where(thing: Thing, place: Place): { x: number; y: number; depth: number; size: number } | null;
  /** the nearest thing whose drawn ink is under a point of the canvas (CSS px) */
  hit(x: number, y: number, tol?: number): Thing | null;
  /** ask for a frame (a scene whose clock is still draws only when asked or when something eases) */
  draw(): void;
  readonly canvas: HTMLCanvasElement;
}

/** While the view moves the scene draws at this fraction of its size per axis; it settles to full after this many ms still. */
const MOVING_SCALE = 0.5;
const SETTLE = 150;

interface Live {
  spec: ThingSpec;
  handle: Thing;
  order: number;
  local: readonly Drop[];
  /** its mesh this frame, on the page */
  mesh: Omit<FieldMesh, 'rgb'> | null;
  xf: Xf;
  depth: number;
  /** its material this frame */
  mat: Material;
  page: Drop[];
  /** what its page drops were laid out from (its drops, the camera, the zoom, its frame and depth): light, air and time never change them */
  pageFrom: { local: readonly Drop[]; key: string } | null;
  seenFrom: {
    key: string;
    pos: unknown;
    nrm: unknown;
    tri: unknown;
    out: { pos: Float32Array; nrm?: Float32Array; tri?: Uint16Array | Uint32Array };
  } | null;
  pageBox: ReturnType<typeof boxOf> | null;
  /** its drops are in the world (they have a z) and a camera is named: they stay in their own space, and the GPU puts them on the page */
  world: boolean;
  /** the view it is drawn through this frame, and its page drops made when something asks (a hit, the Canvas fallback) */
  view: View | null;
  lazy: { local: readonly Drop[]; key: string; page: Drop[] } | null;
  /** its drops as the renderer takes them, from what they were made from; the last few are kept, so day and night (colour, not shape) swap without laying out again */
  pageDrops: {
    page: Drop[];
    surface: unknown;
    pal: unknown;
    back: unknown;
    bright: number;
    halo: number;
    out: PageDrop[];
  }[];
  root: Live;
  whole: Live | undefined;
  width: number;
  size: number;
  /** its interaction states now, eased, and what they ease toward */
  now: States;
  want: States;
}
interface Sat {
  el: HTMLElement;
  th: Live;
  place: Place;
  button: boolean;
  perPx: number;
  named: boolean;
  shown: number;
  detach: () => void;
}

const all = new Set<{ step: (dt: number) => boolean; visible: boolean }>();
let raf = 0;
let last = -1;
function wake(): void {
  if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(loop);
}
function loop(now: number): void {
  raf = 0;
  const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  let busy = false;
  for (const s of all) if (s.visible && s.step(dt)) busy = true;
  if (busy) wake();
  else last = -1;
}

/** Internals the bench uses; not on the scene's face. */
export interface Dev {
  frame(t: number, states?: ReadonlyMap<Thing, Partial<Interaction>>): void;
  finish(): void;
  size(w: number, h: number, dpr: number): void;
  restore(): void;
  /** what the last frame drew, premultiplied RGBA, top row first */
  pixels(): { width: number; height: number; data: Uint8Array };
  /** its size on the page now, in CSS px, and its DPR */
  pageSize(): { w: number; h: number; dpr: number };
  kind(): string;
  counts(): { drops: number; fields: number; lights: number; pieces: number };
}
const devs = new WeakMap<Scene, Dev>();
export const devOf = (s: Scene): Dev | undefined => devs.get(s);

/**
 * A scene on a canvas. clock: the time in ms (two joined devices share one; a check gives one that stands still); number:
 * the shared number; live: whether its clock moves things (then it draws every frame while on screen).
 */
export function scene(
  canvas: HTMLCanvasElement,
  o: { clock?: () => number; number?: number; live?: boolean; maxDpr?: number } = {},
): Scene {
  // the page's own canvas, always: every scene draws through the one context and is copied here (gl.ts)
  const cv = canvas;
  const clock = o.clock ?? (() => performance.now());
  const inputs: Required<Inputs> = {
    palette: palettes.gilded,
    key: null,
    night: false,
    camera: null,
    ambient: 1,
    ambientColour: null,
    eye: DEFAULT_EYE,
    view: null,
    still: false,
    text: 1,
  };
  const things: Live[] = [];
  const sat: Sat[] = [];
  const handles = new Map<Thing, Live>();
  const events = new AbortController();
  let order = 0;
  let zoomTo: { th: Live | null; k: number } = { th: null, k: 0 };
  let drawnZoom = NO_ZOOM;
  let fixed: { w: number; h: number; dpr: number } | null = null;
  let dirty = true;
  let counts = { drops: 0, fields: 0, lights: 0 };
  let downOn: Live | null = null;
  let hovered: Live | null = null;
  const warned = new WeakSet<Live>();
  const NOTHING: Drop[] = [];
  const worldy = new WeakMap<readonly Drop[], boolean>();
  /** whether every drop is in the world (has a z): so one rule holds, in or out of the world, for a thing's whole array */
  const inWorld = (ds: readonly Drop[]): boolean => {
    let w = worldy.get(ds);
    if (w === undefined) {
      w = ds.every((d) => d.z !== undefined);
      worldy.set(ds, w);
    }
    return w;
  };
  const live = o.live ?? true;

  const onBack = (): void => {
    dirty = true;
    wake();
  };
  const R = renderer(cv, onBack);

  const frameOf = (t: number): Frame => {
    const w = fixed?.w ?? cv.clientWidth;
    const h = fixed?.h ?? cv.clientHeight;
    return {
      t,
      w,
      h,
      night: inputs.night,
      still: inputs.still,
      text: inputs.text,
      number: o.number ?? 0,
      palette: inputs.palette,
    };
  };
  const zoomOf = (f: Frame): Zoom => {
    const z = zoomTo.th;
    if (!z || zoomTo.k <= 0) return NO_ZOOM;
    const Z = Math.max(1, (Math.min(f.w, f.h) * 0.6) / Math.max(1, z.width));
    return {
      target: [z.xf.x, z.xf.y],
      depth: z.depth,
      centre: [f.w / 2, f.h / 2],
      Z,
      k: f.still ? (zoomTo.k >= 0.5 ? 1 : 0) : zoomTo.k,
    };
  };
  const projected = new WeakMap<
    Float32Array,
    { key: string; nrm: Float32Array | undefined; tri: Mesh['tri'] | undefined; out: ReturnType<typeof projectMesh> }
  >();
  /** a mesh through the camera, kept while the camera and the mesh (its points, normals and triangles) stay as they are */
  const seen = (l: Projection, pos: Float32Array, nrm: Float32Array | undefined, tri: Mesh['tri'] | undefined) => {
    const kept = projected.get(pos);
    if (kept && kept.key === l.key && kept.nrm === nrm && kept.tri === tri) return kept.out;
    const out = projectMesh(l, pos, nrm, tri);
    projected.set(pos, { key: l.key, nrm, tri, out });
    return out;
  };
  const value = <T>(v: OrFrame<T> | undefined, f: Frame): T | undefined =>
    typeof v === 'function' ? (v as (f: Frame) => T)(f) : v;

  /** a thing's drops on the page: laid out already, or (in the world) made now, for what asks of the page itself */
  const pageOf = (th: Live): Drop[] => {
    if (!th.world || !th.view) return th.page;
    const key = th.view.variant === 'zoom' ? '' : th.view.lens.key;
    if (th.lazy && th.lazy.local === th.local && th.lazy.key === key) return th.lazy.page;
    const page = worldToPage(th.local, th.view);
    th.lazy = { local: th.local, key, page };
    return page;
  };
  /** Lay out every thing this frame: its drops, its frame on its whole, its depth, and its drops on the page. */
  function layout(f: Frame): Item[] {
    for (const th of things) {
      const s = th.spec;
      th.local = value(s.drops, f) ?? [];
      th.mat = value(s.material, f) ?? {};
      const at = value(s.at, f);
      const depth = value(s.depth, f);
      const whole = th.whole;
      // its lift: a depth offset, drawn at rest a little larger (the lift's own cue)
      const { lift } = effectOf(th.now);
      if (whole) {
        th.xf = partFrame(whole.xf, at ? measure(whole.local, at, whole.spec.tris) : [0, 0], liftScale(lift));
        th.depth = s.grown ? whole.depth : (depth ?? whole.depth) + lift;
        th.root = s.grown ? whole.root : th;
      } else {
        const box = at && 'box' in at ? at.box : [0, 0];
        th.xf = partFrame(PAGE, [box[0] * f.w, box[1] * f.h], liftScale(lift));
        th.depth = (depth ?? 0) + lift;
        th.root = th;
      }
      if (th === zoomTo.th) {
        const [x0, y0, x1, y1] = boxOf(th.local);
        th.width = Math.max(x1 - x0, y1 - y0) * th.xf.s;
      }
    }
    const zm = zoomOf(f);
    drawnZoom = zm;
    // the camera this scene draws through, if one is named: a drop given in 3-D (it has a z) is projected by it
    const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : undefined;
    const view = cam ? projection(cam, f) : undefined;
    const theView: View | null =
      cam && view ? { variant: cam.fov > 0 ? 'perspective' : 'orthographic', camera: cam, lens: view } : null;
    const uni = theView ? viewUniforms(theView) : null;
    for (const th of things) {
      th.view = theView;
      th.world = !!theView && th.local.length > 0 && !th.spec.mesh && inWorld(th.local);
      if (th.world && theView) {
        // in the world, it is drawn from where it is: nothing of it is laid out on the page
        th.page = NOTHING;
        th.pageFrom = null;
        th.pageBox = null;
        const b = pageBoxOf(boundsOf(th.local), theView);
        th.size = b ? Math.max(b[2] - b[0], b[3] - b[1]) : Math.max(f.w, f.h);
        th.mesh = null;
        continue;
      }
      const k = scaleAt(zm, th.depth);
      const m2 = (th.xf.s * k) ** 2;
      const pk = `${view?.key ?? ''}|${zm.target}|${zm.depth}|${zm.centre}|${zm.Z}|${zm.k}|${th.xf.x},${th.xf.y},${th.xf.s}|${th.depth}`;
      if (!(th.pageFrom && th.pageFrom.local === th.local && th.pageFrom.key === pk)) {
        th.pageFrom = { local: th.local, key: pk };
        th.page = th.local.flatMap((d) => {
          const w: Vec3 | undefined = view && d.z !== undefined ? [d.x, d.y, d.z] : undefined;
          if (w && view) {
            // in the world: its place on the page from the camera, its size from the camera alone (a drop not ahead is not drawn)
            const q = view.project(w);
            const px = view.size(w);
            if (!q || px <= 0) return [];
            return [
              {
                x: q[0],
                y: q[1],
                mass: d.mass * px * px,
                weight: d.weight,
                warmth: d.warmth,
                grey: d.grey,
                ...(d.section ? { section: d.section } : {}),
                ...(d.back ? { back: d.back } : {}),
                ...(d.colour ? { colour: d.colour } : {}),
              },
            ];
          }
          const p = project(zm, inFrame(th.xf, [d.x, d.y]), th.depth);
          return [
            {
              x: p[0],
              y: p[1],
              mass: d.mass * m2,
              weight: d.weight,
              warmth: d.warmth,
              grey: d.grey,
              ...(d.section ? { section: d.section } : {}),
              ...(d.back ? { back: d.back } : {}),
              ...(d.colour ? { colour: d.colour } : {}),
            },
          ];
        });
        th.pageBox = boxOf(th.page);
      }
      const b = th.pageBox as NonNullable<typeof th.pageBox>;
      th.size = Math.max(b[2] - b[0], b[3] - b[1]);
      const m = value(th.spec.mesh, f);
      if (m && view && (m.release ?? 0) < 1) {
        // seen from the camera: made again only when the camera or the mesh's points change
        const sk = th.seenFrom;
        const w =
          sk && sk.key === view.key && sk.pos === m.pos && sk.nrm === m.nrm && sk.tri === m.tri
            ? sk.out
            : seen(view, m.pos, m.nrm, m.tri);
        th.seenFrom = { key: view.key, pos: m.pos, nrm: m.nrm, tri: m.tri, out: w };
        th.mesh = {
          pos: w.pos,
          nrm: w.nrm ?? m.nrm,
          tri: w.tri ?? m.tri,
          ...(m.occlusion && { occlusion: m.occlusion }),
          ...(m.thickness && { thickness: m.thickness }),
          ...(m.colour && { colour: m.colour }),
          ...(m.world && { world: m.world }),
          ...(m.release === undefined ? {} : { release: m.release }),
        };
      } else if (m && (m.release ?? 0) < 1) {
        const onPage = (local: Float32Array): Float32Array => {
          if (zm.k === 0 && th.xf.s === 1 && th.xf.x === 0 && th.xf.y === 0) return local;
          const pos = new Float32Array(local.length);
          for (let i = 0; i + 2 < local.length; i += 3) {
            const p = project(zm, inFrame(th.xf, [local[i] ?? 0, local[i + 1] ?? 0]), th.depth);
            pos[i] = p[0];
            pos[i + 1] = p[1];
            pos[i + 2] = (local[i + 2] ?? 0) * th.xf.s * k;
          }
          return pos;
        };
        th.mesh = {
          pos: onPage(m.pos),
          nrm: m.nrm,
          tri: m.tri,
          ...(m.occlusion && { occlusion: m.occlusion }),
          ...(m.thickness && { thickness: m.thickness }),
          ...(m.colour && { colour: m.colour }),
          ...(m.release === undefined ? {} : { release: m.release }),
          ...(m.occludedBy && { occludedBy: { pos: onPage(m.occludedBy.pos), tri: m.occludedBy.tri } }),
        };
      } else th.mesh = null;
    }
    // fields: each thing's root gathers the parts grown from it
    const fields = new Map<Live, Field>();
    const items: Item[] = [];
    const pal = coloursOf(f.palette, f.night);
    // ink merges only within its own depth: whole things at one depth that say a merge above 0 run together in one field
    // (the first of them speaks for it); a merge of 0 keeps a thing's own hard edge, and one that says nothing keeps its field
    const pool = new Map<number, Live>();
    const rootOf = (th: Live): Live => {
      if (th.root !== th || !(th.mat.merge !== undefined && th.mat.merge > 0)) return th.root;
      const first = pool.get(th.depth);
      if (first) return first;
      pool.set(th.depth, th);
      return th;
    };
    for (const th of things) {
      if (!th.world && !th.page.length && !th.mesh) continue;
      const mat = th.mat;
      const surface = surfaceOf(mat, pal);
      const root = rootOf(th);
      const mixed = (mat.colour === undefined) !== (th.root.mat.colour === undefined);
      if (th.root !== th && (saysDrawn(mat) || mixed) && !warned.has(th)) {
        warned.add(th);
        // biome-ignore lint/suspicious/noConsole: the one place a page is told it said something the core will not draw
        console.warn(
          'ink: a grown part is drawn as its whole is (and glows as its whole does); only its colour is its own',
        );
      }
      let fl = fields.get(root);
      if (!fl) {
        const c = cue(root.depth, zm.k > 0 ? zm.depth : 0);
        fl = {
          key: root,
          drops: [],
          depth: root.depth,
          lift: effectOf(root.now).lift,
          drawn: drawnOf(root.mat),
          back: root.mat.backFace ? drawnOf({ ...root.mat, ...root.mat.backFace }) : undefined,
          number: hash01(root.order),
          coloured: root.mat.colour !== undefined,
          ink: pal.ink,
          fade: c.fade,
          soft: c.soft,
        };
        fields.set(root, fl);
      }
      // a material may change from frame to frame (a sky's colour follows the sun)
      fl.drawn = drawnOf(root.mat);
      fl.back = root.mat.backFace ? drawnOf({ ...root.mat, ...root.mat.backFace }) : undefined;
      items.push({ field: fl });
      const { bright, halo } = effectOf(th.now);
      // a face that shows nothing (no opacity, glow or outline) is not drawn at all, so it hides nothing behind it
      const shows = (d: Drawn): number => (d.opacity <= 0 && d.glow <= 0 && d.outline <= 0 ? 1 : 0);
      if (th.mesh)
        fl.mesh = { ...th.mesh, rgb: surface, bright, halo, clear: [shows(fl.drawn), shows(fl.back ?? fl.drawn)] };
      // a thing's drops as the renderer takes them: made again only when what they depend on changed
      const backColour = mat.backFace?.colour;
      const source: readonly Drop[] = th.world ? th.local : th.page;
      let pd = th.pageDrops.find(
        (p) =>
          p.page === source &&
          p.surface === surface &&
          p.pal === pal &&
          p.back === backColour &&
          p.bright === bright &&
          p.halo === halo,
      );
      if (!pd) {
        let cw = Number.NaN;
        let cg = Number.NaN;
        let rgb = surface;
        const out: PageDrop[] = [];
        for (const d of source) {
          if (d.warmth !== cw || d.grey !== cg) {
            cw = d.warmth;
            cg = d.grey;
            rgb = dropColour(surface, pal, cw, cg);
          }
          out.push({
            x: d.x,
            y: d.y,
            ...(th.world && d.z !== undefined ? { z: d.z } : {}),
            ...(th.world && d.normal ? { normal: d.normal } : {}),
            ...(th.world && d.sway ? { sway: d.sway } : {}),
            mass: d.mass,
            rgb:
              d.back && backColour
                ? dropColour(backColour, pal, cw, cg)
                : d.colour
                  ? dropColour(d.colour as [number, number, number], pal, cw, cg)
                  : rgb,
            back: d.back ?? false,
            section: d.section === 'folded' ? 1 : d.section === 'grooved' ? -1 : d.section === 'raised' ? 2 : 0,
            weight: d.weight,
            warmth: d.warmth,
            grey: d.grey,
            of: th.order,
            bright,
            halo,
          } satisfies PageDrop);
        }
        pd = { page: source as Drop[], surface, pal, back: backColour, bright, halo, out };
        th.pageDrops = [pd, ...th.pageDrops.filter((p) => p.page === source)].slice(0, 4);
      }
      // a field of one thing keeps that thing's own array (so the renderer's keep of it holds); several are joined
      if (th.world && theView && uni && !fl.drops.length && !fl.world)
        fl.world = { drops: pd.out, view: theView, uniforms: uni, wind: windUniforms(value(th.spec.wind, f)) };
      else {
        // one field of several things (or of a thing that is not in the world): all on the page
        if (fl.world) {
          fl.drops = worldToPage(fl.world.drops, fl.world.view);
          delete fl.world;
        }
        const add = th.world && theView ? worldToPage(pd.out, theView) : pd.out;
        fl.drops = fl.drops.length ? fl.drops.concat(add) : add;
      }
    }
    for (const th of things) {
      const l = value(th.spec.light, f);
      if (!l) continue;
      const k = scaleAt(zm, th.depth);
      const p = project(zm, [th.xf.x, th.xf.y], th.depth);
      items.push({
        light: {
          x: p[0],
          y: p[1],
          depth: th.depth,
          radius: l.radius * th.xf.s * k,
          strength: l.strength,
          sign: l.sign ?? 1,
        } satisfies Light,
      });
    }
    // far to near; at one depth a light goes under the ink, and things keep the order they were added in
    const depthOf = (it: Item): number => ('light' in it ? it.light.depth - 1e-6 : it.field.depth);
    items.sort((a, b) => depthOf(a) - depthOf(b));
    counts = {
      drops: items.reduce(
        (a, it) => a + ('field' in it ? it.field.drops.length + (it.field.world?.drops.length ?? 0) : 0),
        0,
      ),
      fields: fields.size,
      lights: items.length - fields.size,
    };
    return items;
  }

  function placeAll(f: Frame, dt: number): boolean {
    let busy = false;
    for (const s of sat) {
      const th = s.th;
      const p = th.local.length ? measure(th.local, s.place, th.spec.tris) : [0, 0];
      const q = project(drawnZoom, inFrame(th.xf, [p[0], p[1]]), th.depth);
      // one rule for every element on ink: it fits its thing down to the floor, and below it fades out
      const fit = fitName({ perPx: s.perPx, room: th.size * 0.72, text: f.text, most: 17, named: s.named });
      s.named = fit.named;
      s.el.style.fontSize = `${fit.px.toFixed(2)}px`;
      const want = fit.named ? 1 : 0;
      if (s.button) s.el.tabIndex = fit.named ? 0 : -1;
      s.el.setAttribute('aria-hidden', String(!fit.named));
      const step = f.still ? 1 : Math.min(1, dt * 8);
      s.shown += (want - s.shown) * (dt <= 0 ? 1 : step);
      if (Math.abs(want - s.shown) < 0.01) s.shown = want;
      else busy = true;
      s.el.style.opacity = s.shown.toFixed(3);
      s.el.style.visibility = s.shown > 0 ? 'visible' : 'hidden';
      const x = cv.offsetLeft + q[0] - s.el.offsetWidth / 2;
      const y = cv.offsetTop + q[1] - s.el.offsetHeight / 2;
      s.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    }
    return busy;
  }

  function ease(dt: number): boolean {
    let busy = false;
    for (const th of things)
      for (const k of ['hover', 'focus', 'press', 'selected'] as const) {
        th.now[k] = approach(th.now[k], th.want[k], dt, inputs.still);
        if (th.now[k] !== th.want[k]) busy = true;
      }
    return busy;
  }

  const pageDpr = (): number => Math.min(o.maxDpr ?? 2, window.devicePixelRatio || 1);
  /** the lens the scene is drawn through, for the light's view of each pixel: none (orthographic) when no camera is named */
  function lensOf(f: Frame): Vec3 {
    const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : undefined;
    return cam ? projection(cam, f).lens : [0, 0, 0];
  }
  /** the eye's up in the camera's axes (right, up, out), for what reads how much a surface faces up */
  function upOf(f: Frame): Vec3 {
    const up = inputs.eye.up;
    const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : undefined;
    if (!cam) return [...up];
    const l = projection(cam, f);
    const dot = (v: Vec3) => v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
    return [dot(l.right), dot(l.up), dot(l.out)];
  }
  let lit:
    | { k: string; r: ReturnType<typeof exposureFromAir>; sky: ReturnType<typeof moonSky> | undefined }
    | undefined;
  /** the exposure the sun's and moon's places give (kept while they stay put) */
  const radianceAt = (sun: Vec3, moon?: Vec3) => {
    const eye = inputs.eye;
    const k = `${sun.map((c) => c.toFixed(4))}|${moon?.map((c) => c.toFixed(4))}|${eye.at}|${eye.up}`;
    if (!lit || lit.k !== k) {
      const sky = moon && moonSky(sun, moon);
      lit = { k, r: exposureFromAir(sun, lightFromAir(sun, sky, eye), sky ? phaseLevel(sky) : 1, eye), sky };
    }
    return lit;
  };
  /** the one air, as the scene's camera sees it (none: no air, or no perspective camera) */
  function airOf(f: Frame): AirView | null {
    const cam = inputs.camera ? value(handles.get(inputs.camera)?.spec.camera, f) : undefined;
    if (!cam || cam.fov <= 0) return null;
    for (const th of handles.values()) {
      const a = th.spec.air;
      if (!a) continue;
      const l = projection(cam, f);
      const sun = value(a.sun, f) ?? [0, 1, 0];
      const moonAt = a.moon ? value(a.moon, f) : undefined;
      const rad = a.land ? radianceAt(sun, moonAt) : undefined;
      const range = Math.hypot(cam.at[0] - cam.to[0], cam.at[1] - cam.to[1], cam.at[2] - cam.to[2]) || 1;
      return {
        at: cam.at,
        eye: inputs.eye,
        right: l.right,
        up: l.up,
        out: l.out,
        range,
        sun,
        dust: value(a.dust, f) ?? 1,
        ...(a.clouds && { clouds: value(a.clouds, f) as CloudSky }),
        strength: a.land ? airShare(rad?.sky?.sunShare ?? 1) : AIR_STRENGTH,
        ...(rad && { radiance: rad.r }),
        ...(rad && {
          moon: {
            dir: rad.sky?.dir ?? [-sun[0], -sun[1], -sun[2]],
            key: rad.r.key,
            shine: rad.sky ? moonLevel(rad.sky) : 1,
          },
        }),
        ...(a.land && { land: a.land }),
      };
    }
    return null;
  }
  let lastDraw = -1e9;
  let settle: ReturnType<typeof setTimeout> | undefined;
  function render(t: number, dt: number): boolean {
    const f = frameOf(t);
    if (!f.w || !f.h) return false;
    const busy = ease(dt);
    const items = layout(f);
    // frames close together mean the view is moving: draw at half size per axis and let the browser scale it up; once still
    // for SETTLE ms, draw once at full size
    const now = performance.now();
    const moving = !fixed && now - lastDraw < SETTLE;
    lastDraw = now;
    if (moving) {
      clearTimeout(settle);
      settle = setTimeout(() => {
        dirty = true;
        wake();
      }, SETTLE + 10);
    }
    const scale = (globalThis as { phyScale?: number }).phyScale ?? (moving ? MOVING_SCALE : 1);
    const dpr = (fixed?.dpr ?? pageDpr()) * scale;
    R.draw(
      items,
      f.w,
      f.h,
      dpr,
      coloursOf(f.palette, f.night),
      f.night,
      inputs.key,
      inputs.ambient,
      inputs.view === 'thickness',
      lensOf(f),
      upOf(f),
      airOf(f),
      inputs.ambientColour,
    );
    return placeAll(f, dt) || busy;
  }

  const me = {
    visible: false,
    step(dt: number): boolean {
      if (!(live || dirty)) return false;
      dirty = false;
      const began = performance.now();
      if (render(clock(), dt)) dirty = true;
      frameTimed(performance.now() - began, performance.now());
      return dirty || live;
    },
  };
  all.add(me);
  const io = new IntersectionObserver(
    (es) => {
      for (const e of es) me.visible = e.isIntersecting;
      dirty = true;
      wake();
    },
    { rootMargin: '80px' },
  );
  io.observe(cv);
  const ro = new ResizeObserver(() => {
    dirty = true;
    wake();
  });
  ro.observe(cv);

  const targets = (): Target<Live>[] =>
    things
      .filter((th) => sat.some((x) => x.th === th && x.button && x.named))
      .map((th) => ({ item: th, depth: th.depth, order: th.order, under: (x, y) => onInk(pageOf(th), x, y) }));
  const buttonOf = (th: Live): HTMLElement | undefined => sat.find((x) => x.th === th && x.button)?.el;
  function listen(c: HTMLCanvasElement): void {
    const options = { signal: events.signal };
    const at = (e: PointerEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    // hover: a pointer that can hover (not touch) over a thing's drawn ink
    const hoverOn = (th: Live | null): void => {
      if (th === hovered) return;
      if (hovered) hovered.want.hover = 0;
      if (th) th.want.hover = 1;
      hovered = th;
      c.style.cursor = th ? 'pointer' : '';
      wake();
    };
    c.addEventListener(
      'pointermove',
      (e) => {
        const [x, y] = at(e);
        hoverOn(e.pointerType === 'touch' ? null : pick(targets(), x, y, 6));
      },
      options,
    );
    c.addEventListener('pointerleave', () => hoverOn(null), options);
    c.addEventListener('pointercancel', () => hoverOn(null), options);
    c.addEventListener(
      'pointerdown',
      (e) => {
        const [x, y] = at(e);
        downOn = pick(targets(), x, y, 6);
        if (downOn) {
          downOn.want.press = 1;
          wake();
        }
      },
      options,
    );
    const up = (e: PointerEvent): void => {
      const th = downOn;
      downOn = null;
      if (!th) return;
      th.want.press = 0;
      wake();
      const [x, y] = at(e);
      if (e.type === 'pointerup' && pick(targets(), x, y, 6) === th) buttonOf(th)?.click();
    };
    c.addEventListener('pointerup', up, options);
    c.addEventListener('pointercancel', up, options);
    c.addEventListener('pointerleave', up, options);
  }
  listen(cv);

  const find = (t: Thing): Live | undefined => handles.get(t);
  const s: Scene = {
    get canvas() {
      return cv;
    },
    add(spec) {
      if (events.signal.aborted) throw new Error('ink: this scene has been destroyed');
      const whole = spec.whole && find(spec.whole);
      if (spec.whole && !whole) throw new Error('ink: a whole must be in the same scene');
      const th: Live = {
        spec,
        handle: { spec },
        order: order++,
        local: [],
        xf: PAGE,
        depth: 0,
        mat: {},
        page: [],
        pageFrom: null,
        pageBox: null,
        world: false,
        view: null,
        lazy: null,
        seenFrom: null,
        pageDrops: [],
        mesh: null,
        root: undefined as unknown as Live,
        whole,
        width: 0,
        size: 0,
        now: { ...REST },
        want: { ...REST },
      };
      th.root = th;
      things.push(th);
      handles.set(th.handle, th);
      dirty = true;
      wake();
      return th.handle;
    },
    remove(t) {
      const th = find(t);
      if (!th) return;
      things.splice(things.indexOf(th), 1);
      handles.delete(t);
      // A part of a removed thing returns to the scene, as a root.
      for (const part of things) if (part.whole === th) part.whole = undefined;
      for (let j = sat.length - 1; j >= 0; j--) {
        const attachment = sat[j];
        if (attachment?.th !== th) continue;
        attachment.detach();
        sat.splice(j, 1);
      }
      if (zoomTo.th === th) zoomTo = { th: null, k: 0 };
      if (downOn === th) downOn = null;
      if (hovered === th) {
        hovered = null;
        cv.style.cursor = '';
      }
      dirty = true;
      wake();
    },
    destroy() {
      events.abort();
      all.delete(me);
      io.disconnect();
      ro.disconnect();
      R.destroy();
      for (const attachment of sat) attachment.detach();
      sat.length = things.length = 0;
      handles.clear();
      devs.delete(s);
      if (hovered) cv.style.cursor = '';
      downOn = hovered = null;
      zoomTo = { th: null, k: 0 };
    },
    set(inp) {
      Object.assign(inputs, Object.fromEntries(Object.entries(inp).filter(([, v]) => v !== undefined)));
      dirty = true;
      wake();
    },
    sit(el, t, place) {
      const th = find(t);
      if (!th) throw new Error('sit: that thing is not in this scene');
      const earlier = sat.findIndex((a) => a.el === el);
      if (earlier >= 0) sat.splice(earlier, 1)[0]?.detach();
      const oldStyle = el.getAttribute('style');
      const oldHidden = el.getAttribute('aria-hidden');
      const oldTab = el.getAttribute('tabindex');
      const attached = new AbortController();
      const options = { signal: attached.signal };
      let observer: MutationObserver | undefined;
      const button = el instanceof HTMLButtonElement;
      el.style.position = 'absolute';
      el.style.left = '0';
      el.style.top = '0';
      el.style.whiteSpace = 'nowrap';
      const keep = el.style.fontSize;
      el.style.fontSize = '100px';
      const perPx = Math.max(0.01, el.scrollWidth / 100);
      el.style.fontSize = keep;
      if (button) {
        el.style.pointerEvents = 'none'; // the press comes through the drawn ink, or the keyboard
        // focus as :focus-visible shows it, so a pointer's press does not leave the thing answering
        el.addEventListener(
          'focus',
          () => {
            th.want.focus = el.matches(':focus-visible') ? 1 : 0;
            wake();
          },
          options,
        );
        // selected is the button's own ARIA state, which the page keeps for screen readers: ARIA says it with one word
        // per role (aria-pressed on a toggle button, aria-selected on a tab or option, aria-checked on a radio or switch)
        const ARIA = ['aria-pressed', 'aria-selected', 'aria-checked'];
        const readSelected = (): void => {
          th.want.selected = ARIA.some((k) => el.getAttribute(k) === 'true') ? 1 : 0;
          wake();
        };
        readSelected();
        observer = new MutationObserver(readSelected);
        observer.observe(el, {
          attributes: true,
          attributeFilter: ARIA,
        });
        el.addEventListener(
          'blur',
          () => {
            th.want.focus = 0;
            th.want.press = 0;
            wake();
          },
          options,
        );
        el.addEventListener(
          'keydown',
          (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              th.want.press = 1;
              wake();
            }
          },
          options,
        );
        el.addEventListener(
          'keyup',
          () => {
            th.want.press = 0;
            wake();
          },
          options,
        );
      }
      const detach = (): void => {
        attached.abort();
        observer?.disconnect();
        th.want.focus = th.want.press = th.want.selected = 0;
        for (const [name, previous] of [
          ['style', oldStyle],
          ['aria-hidden', oldHidden],
          ['tabindex', oldTab],
        ] as const) {
          if (previous === null) el.removeAttribute(name);
          else el.setAttribute(name, previous);
        }
      };
      sat.push({ el, th, place, button, perPx, named: false, shown: 0, detach });
      dirty = true;
      wake();
    },
    zoom(t, k) {
      zoomTo = { th: t ? (find(t) ?? null) : null, k };
      dirty = true;
      wake();
    },
    where(t, place) {
      const th = find(t);
      if (!th) return null;
      const p = measure(th.local, place, th.spec.tris);
      const q = project(drawnZoom, inFrame(th.xf, [p[0], p[1]]), th.depth);
      return { x: q[0], y: q[1], depth: th.depth, size: th.size };
    },
    hit(x, y, tol = 6) {
      const th = pick(
        things.map((t) => ({
          item: t,
          depth: t.depth,
          order: t.order,
          under: (px: number, py: number) => onInk(pageOf(t), px, py),
        })),
        x,
        y,
        tol,
      );
      return th ? th.handle : null;
    },
    draw() {
      dirty = true;
      wake();
    },
  };
  devs.set(s, {
    frame: (t, states) => {
      for (const [thing, a] of states ?? []) {
        const th = find(thing);
        if (th) Object.assign(th.want, a);
      }
      render(t, 0);
    },
    finish: () => R.finish(),
    size: (w, h, dpr) => {
      fixed = { w, h, dpr };
    },
    restore: () => {
      fixed = null;
      dirty = true;
      wake();
    },
    pixels: () => R.pixels(),
    pageSize: () => ({ w: cv.clientWidth, h: cv.clientHeight, dpr: pageDpr() }),
    kind: () => R.kind,
    counts: () => ({ ...counts, pieces: R.counts.pieces }),
  });
  return s;
}
