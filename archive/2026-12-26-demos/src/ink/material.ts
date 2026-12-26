// Palettes and materials. A palette is the scene's: colours and two numbers for each of Day and Night; nothing in the
// language names a colour. A material is a thing's: its colour, if any, and how it is drawn (docs/ink/core.html, 12-13).

export type Rgb = readonly [number, number, number];
export interface Colours {
  /** the page's ground, and the horizon far ink fades toward */
  ground: Rgb;
  /** the ink's colour on this ground, in contrast to it: lines, outlines, and the surface of an uncoloured thing */
  ink: Rgb;
  /** what ink warms toward: the brightest drop */
  gold: Rgb;
  /** the colour of light */
  light: Rgb;
  /** the muted grey of a drop that has greyed */
  lost: Rgb;
  /** light with a negative sign: unreachable */
  shade: Rgb;
  /** how strongly a light shows, and shade */
  lightA: number;
  shadeA: number;
  /** light is added (Night) or laid over (Day) */
  add: boolean;
}
/** The scene's colours, one set for each ground (ink and light, Materials: the palette is a parameter). */
export interface Palette {
  name: string;
  day: Colours;
  night: Colours;
}
/**
 * A thing's material: how it is drawn, whatever the thing is (docs/ink/core.html, sections 12 and 13). Each axis has a
 * default, so the empty material {} is plain ink.
 */
export interface Material {
  /** its surface, the same by Day and by Night; none (uncoloured) is the contrast ink of the ground */
  colour?: Rgb;
  /** how much of what is behind its fill it hides: 1 opaque, below 1 transparent (default 1) */
  opacity?: number;
  /** how much its outline is drawn, in ink, (default 0: never automatic) */
  outline?: number;
  /** how much light passes through it, filtered by its tint: up to ink's own (the default) only its thin parts, past it
   * its whole body, as a leaf or a petal (1) */
  translucency?: number;
  /** how much light it gives, in its own hue, or the palette's light if uncoloured (default 0) */
  glow?: number;
  /**
   * how much it runs together, as ink does (default 1): at 1 its drops join like mercury and its edge is the field's; at 0
   * its edge is hard, each stroke exactly as wide as its profile, and strokes that overlap lie over one another, as a
   * leaf's tissue does. Between, the two blend, so a plant can loosen into ink as it divides.
   */
  merge?: number;
  /** how glossy it is, how much it mirrors the light: from matte (0, the default) to wet (1), a tight bright highlight in the
   * light's colour (mercury, wet bark) */
  sheen?: number;
  /** small bumps that light reads but the outline does not show (default 0): shorthand for one fine noise term on the
   * normal; its grain comes from the thing's number, and it stays still */
  relief?: number;
  /** how it varies across its surface: a list of terms (default none: plain) */
  pattern?: Pattern;
  /** the colour light takes as it passes through it (a leaf's yellow-green); its own colour when left out */
  tint?: Rgb;
  /** what shows where a surface faces away from the eye, a stroke turned over or a mesh seen from behind (default: the
   * front): a partial material over the front's, every axis of it (opacity and glow too, so `{ opacity: 0, backFace: {
   * opacity: 1 } }` is one-sided). Its light comes through BACK_THROUGH times as much. */
  backFace?: Material;
}

/**
 * One term of a pattern: a source read at each place of the surface, shaped by a curve, laid on an axis by an amount.
 * Sources: noise (keyed by the thing's number; its bumps are `period` long in the thing's box, or fine, a couple of
 * pixels, when left out), along (0 at a stroke's start to 1 at its end), edge (0 at the centre to 1 at the edge), rest
 * (0 to 1 across the thing's own box), up (how much the surface faces up in the world: 1 facing up, 0.5 upright, 0 facing down). Curves: a Gaussian band at `at`, or a step up through `at`; `width` is how wide.
 * `period`: the source repeats every `period` of its own units, `at` and `width` being within one. Axes: colour (tint
 * toward `toward`, default a paler version of the thing's colour) or normal (bends the surface's normal: bumps the light
 * reads, never the edge). `amount` is 0..1. It reads place and number only: light and time never change it.
 */
export interface Term {
  source: 'noise' | 'along' | 'edge' | 'rest' | 'up';
  curve: 'band' | 'step';
  at: number;
  width: number;
  period?: number;
  axis: 'colour' | 'normal';
  amount: number;
  toward?: Rgb;
}
export type Pattern = readonly Term[];

/** Relief is shorthand for one normal term of fine noise. */
export const reliefTerm = (amount: number): Term => ({
  source: 'noise',
  curve: 'step',
  at: 0.5,
  width: 0.5,
  axis: 'normal',
  amount,
});
/** A material's whole pattern: its terms, then its relief as the normal term it stands for. */
export const termsOf = (d: Pick<Drawn, 'pattern' | 'relief'>): Pattern =>
  d.relief > 0 ? [...d.pattern, reliefTerm(d.relief)] : d.pattern;

/** A colour from its hex, for a material: { colour: hex('#3f7a34') }. */
export const hex = (s: string): Rgb => [
  Number.parseInt(s.slice(1, 3), 16),
  Number.parseInt(s.slice(3, 5), 16),
  Number.parseInt(s.slice(5, 7), 16),
];
type Row = [string, string, string, string, string, string, number, number];
const pal = ([ground, ink, gold, light, lost, shade, lightA, shadeA]: Row, add: boolean): Colours => ({
  ground: hex(ground),
  ink: hex(ink),
  gold: hex(gold),
  light: hex(light),
  lost: hex(lost),
  shade: hex(shade),
  lightA,
  shadeA,
  add,
});
const palette = (name: string, day: Row, night: Row): Palette => ({
  name,
  day: pal(day, false),
  night: pal(night, true),
});

/** The four palettes of ink and light, the same colours as its demos. */
export const palettes = {
  gilded: palette(
    'Gilded glow',
    ['#fbf9f4', '#2b3527', '#bf861a', '#efc65a', '#6d7364', '#2b3527', 0.55, 0.22],
    ['#1d241b', '#f3eee4', '#f2c45e', '#fbe3a4', '#a9b09d', '#050704', 0.5, 0.8],
  ),
  water: palette(
    'Ink in water',
    ['#f4f5f2', '#1d2530', '#1d5596', '#7fb6e6', '#6e7780', '#1d2530', 0.5, 0.22],
    ['#0f151c', '#e2e8ee', '#9ccbfa', '#d0e8ff', '#8b96a1', '#010203', 0.45, 0.8],
  ),
  ember: palette(
    'Ember',
    ['#f8f2ec', '#2a2320', '#c0431a', '#f2944f', '#776c66', '#2a2320', 0.5, 0.22],
    ['#17110e', '#f0e5db', '#ff8b4a', '#ffc28c', '#a29286', '#030201', 0.5, 0.8],
  ),
  frost: palette(
    'Frost',
    ['#f2f6f7', '#22303a', '#1b76a0', '#86cfe9', '#6a7880', '#22303a', 0.5, 0.22],
    ['#0e181d', '#e4eef2', '#b6ebfd', '#e2f8ff', '#8ea0a8', '#010304', 0.42, 0.8],
  ),
} as const satisfies Record<string, Palette>;

export const coloursOf = (p: Palette, night: boolean): Colours => (night ? p.night : p.day);

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** A thing's surface on a ground: its material's colour if it has one, else the ink's (which contrasts with the ground). */
export const surfaceOf = (m: Material, c: Colours): Rgb => m.colour ?? c.ink;

/** A drop's colour: its surface, warmed toward its gold, greyed toward the muted colour. */
export const dropColour = (surface: Rgb, c: Colours, warmth: number, grey: number): Rgb =>
  mixRgb(mixRgb(surface, c.gold, warmth), c.lost, grey);

/** How a thing is drawn: a material's drawing axes, with their defaults (docs/ink/core.html, section 13). */
/** Ink's own translucency: light comes through where it is thin, not through its body. A material asks for it by name;
 * a material that says nothing is opaque (translucency 0). */
export const INK_TRANSLUCENCY = 0.35;
/** The plant study's back face lets this much more light through than the front. */
export const BACK_THROUGH = 1.15;

export type Drawn = Required<Omit<Material, 'colour' | 'tint' | 'backFace'>> & {
  /** the colour light takes passing through, or none: then the light takes the ink's own hue */
  tint: Rgb | null;
};
export const drawnOf = (m: Material): Drawn => ({
  opacity: m.opacity ?? 1,
  outline: m.outline ?? 0,
  translucency: m.translucency ?? 0,
  glow: m.glow ?? 0,
  merge: m.merge ?? 1,
  sheen: m.sheen ?? 0,
  relief: m.relief ?? 0,
  pattern: m.pattern ?? [],
  tint: m.tint ?? null,
});
/** Whether a material says anything about how it is drawn (a grown part may only carry a colour). */
export const saysDrawn = (m: Material): boolean =>
  m.opacity !== undefined ||
  m.outline !== undefined ||
  m.translucency !== undefined ||
  m.glow !== undefined ||
  m.merge !== undefined ||
  m.sheen !== undefined ||
  m.relief !== undefined ||
  m.pattern !== undefined ||
  m.tint !== undefined ||
  m.backFace !== undefined;

/** The ordinary styles, each a sentence over the drawing axes, spread into a material: { colour, ...styles.glow }. */
export const styles = {
  ink: {},
  silhouette: {},
  outline: { opacity: 0, outline: 1 },
  transparent: { opacity: 0.35, outline: 1 },
  glow: { glow: 1 },
} as const satisfies Record<string, Material>;
