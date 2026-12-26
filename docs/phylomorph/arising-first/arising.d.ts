/* tslint:disable */
/* eslint-disable */

export class Coast {
    free(): void;
    [Symbol.dispose](): void;
    body(index: number): Float32Array;
    code(): string;
    hit(x: number, y: number): number;
    hitsCode(): string;
    hits(): Float32Array;
    constructor();
    observe(values: Float64Array | number[]): Float32Array;
    probe(x: number, y: number): Float32Array;
    stats(): Uint32Array;
}

export class DaySky {
    free(): void;
    [Symbol.dispose](): void;
    ambient(): Float32Array;
    astronomy(): Float32Array;
    body(i: number): Float32Array;
    code(): string;
    direction(x: number, y: number): Float32Array;
    static field(): string;
    constructor(second: boolean, daylight: boolean);
    /**
     * Observe: `[width, height, yaw, pitch, focal, lens index, days, hour, latitude, brightness, seed]`, the focal length
     * in pixels; a sun bearing and elevation may follow.
     */
    observe(args: Float64Array | number[]): Float32Array;
    pixel(x: number, y: number): Uint8Array;
    static resolution(): Uint32Array;
    sample(d: Float32Array | number[]): Float32Array;
    stats(): Uint32Array;
    tint(): Float32Array;
}

export class Example {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The named steps whose answer changed in the last update. Pixel steps have no single answer.
     */
    changed(): string[];
    /**
     * A complete program for the graphics chip.
     */
    code(): string;
    /**
     * The named steps that compiling dropped.
     */
    dropped(): string[];
    static glow(): Example;
    /**
     * The language page's meadow line: height = 30cm * (1 - 0.5 * shade.depth). Across the
     * picture the shade deepens from left to right; `fixed` makes it the number 0.
     */
    static meadow(fixed: boolean): Example;
    static night(): Example;
    /**
     * One point worked out by the processor, as bytes of red, green and blue. The point is used
     * exactly as given: a pixel's centre is x + 0.5, y + 0.5; a field takes 0 to 1 and a time.
     */
    pixel(x: number, y: number, time: number): Uint8Array;
    /**
     * Pixel steps every pixel skips now, because the test around them is false.
     */
    skipped(): number;
    /**
     * Steps kept, steps dropped, whole-picture steps worked out so far, pixel steps.
     */
    stats(): Uint32Array;
    uniforms(): Float32Array;
    /**
     * Hand the example its inputs, four numbers each, and redo what changed.
     */
    update(inputs: Float32Array | number[]): void;
}

export class Mountains {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Bench only: compile one more picture without the grass and wind (when false), once, before the timing. The Eye's windy picture only. Its code is `variantCode`.
     */
    addVariant(grass: boolean): void;
    /**
     * The WGSL of the blades' pass: `bend_`, `drawn_`, the lens (bindings 2 to 4) and the light (11 to 14), kernel-written, under the
     * hand-written stage in blades.wgsl; empty when this scene draws none. Its bindings: 0 the view, 1 the terrain's
     * grid, 5 the rings.
     */
    bladeCode(): string;
    bladeLengths(): Uint32Array;
    /**
     * What the blades' pass reads this picture: the view (camera, then [spare, clock, grass height low, high]
     * the way to the sun, and the way to the light on the land), then `bend_`'s, `drawn_`'s, the lens's and the meadow's light's values; their lengths are `bladeLengths`.
     */
    bladeValues(): Float32Array;
    body(index: number): Float32Array;
    code(): string;
    hitsCode(): string;
    hits(): Float32Array;
    /**
     * The land's own colours in WGSL (land.wgsl, meadow.wgsl), for the picture and for what mirrors it (mirror.js). It wants
     * noise.js, the rock's skin and cover.wgsl beside it.
     */
    landCode(): string;
    /**
     * The WGSL a layer that stands on the land is written on (light.wgsl), over the kernel's functions; empty when the
     * scene has none. Its bindings, in group 0: 0 the view, 1 the terrain's grid, from 2 the functions' values.
     */
    lightCode(): string;
    lightLengths(): Uint32Array;
    /**
     * What `lightCode` reads this picture: the view, then each function's values, one block a binding.
     */
    lightValues(): Float32Array;
    constructor(palette: Float32Array | number[], sea: number, windy: boolean, grass: Float32Array | number[], seed: number, flowers: Float32Array | number[]);
    observe(values: Float64Array | number[]): Float32Array;
    ray(x: number, y: number): Float32Array;
    /**
     * Bench only: draw the ground's detail, or its means alone, which are what the CPU knows of it (land.rs).
     */
    setDetail(on: boolean): void;
    /**
     * The Eye's height above the sea (m), which the blades' light and haze read.
     */
    setEyeHeight(height: number): void;
    /**
     * How much of its growth everything living has, 0 (bare earth) to 1.
     */
    setGrown(grown: number): void;
    /**
     * How much of the sun and of the moon has left the sky, 0 (whole) to 1. Their discs shrink; their light on the land
     * stays.
     */
    setLeft(sun: number, moon: number): void;
    /**
     * How much mist lies on the land, 0 to 1.
     */
    setMist(mist: number): void;
    /**
     * Whether the night has its moon, and the moon's light.
     */
    setMoon(moon: boolean): void;
    /**
     * The wind of the next pictures: the clock (s), the mean speed (m/s), the bearing it comes from (degrees clockwise
     * from north), the gust amount (0 to 1) and how far it has blown since the scene opened (m).
     */
    setWind(time: number, speed: number, from: number, gust: number, gone: number): void;
    shade(x: number, y: number, hit: Float32Array | number[]): Uint8Array;
    /**
     * Reachable nodes, eliminated nodes, cumulative frame evaluations and sample arithmetic of the picture.
     */
    stats(): Uint32Array;
    /**
     * The WGSL of a variant built by `addVariant` (as `code`, with its picture).
     */
    variantCode(grass: boolean): string;
    /**
     * The uniform values a variant reads (its own list: the kernel precomputes what its code needs), for the picture
     * last observed.
     */
    variantUniforms(grass: boolean): Float32Array;
}

export class Terrain {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Height of the upper surface at metres east and north from the eye.
     */
    height(x: number, z: number): number;
    /**
     * Signed ray distance (land negative, sea positive, sky zero), height and east/north slopes.
     */
    hit(direction: Float32Array | number[]): Float32Array;
    constructor(heights: Float32Array | number[]);
}

/**
 * A panic is a trap the page sees only as "unreachable"; hand it the panic's own words.
 */
export function install_panic_hook(): void;

export function moon_direction(unix_days: number, hour: number, latitude: number): Float32Array;

/**
 * The map ground-cover.ts made of the land now shown.
 */
export function setCover(map: Uint8Array | number[]): void;

export function sun_direction(unix_days: number, hour: number, latitude: number): Float32Array;

/**
 * The terrain's layout, which radial.js packs and its shaders read: columns, rings, R0, sea level, the Eye's clearance.
 */
export function terrainLayout(): Float64Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_coast_free: (a: number, b: number) => void;
    readonly __wbg_daysky_free: (a: number, b: number) => void;
    readonly __wbg_example_free: (a: number, b: number) => void;
    readonly __wbg_mountains_free: (a: number, b: number) => void;
    readonly __wbg_terrain_free: (a: number, b: number) => void;
    readonly coast_body: (a: number, b: number) => [number, number, number, number];
    readonly coast_code: (a: number) => [number, number];
    readonly coast_hit: (a: number, b: number, c: number) => number;
    readonly coast_hits: (a: number) => [number, number];
    readonly coast_hitsCode: (a: number) => [number, number];
    readonly coast_new: () => number;
    readonly coast_observe: (a: number, b: number, c: number) => [number, number, number, number];
    readonly coast_probe: (a: number, b: number, c: number) => [number, number];
    readonly coast_stats: (a: number) => [number, number];
    readonly daysky_ambient: (a: number) => [number, number];
    readonly daysky_astronomy: (a: number) => [number, number];
    readonly daysky_body: (a: number, b: number) => [number, number, number, number];
    readonly daysky_code: (a: number) => [number, number];
    readonly daysky_direction: (a: number, b: number, c: number) => [number, number];
    readonly daysky_field: () => [number, number];
    readonly daysky_new: (a: number, b: number) => number;
    readonly daysky_observe: (a: number, b: number, c: number) => [number, number, number, number];
    readonly daysky_pixel: (a: number, b: number, c: number) => [number, number];
    readonly daysky_resolution: () => [number, number];
    readonly daysky_sample: (a: number, b: number, c: number) => [number, number, number, number];
    readonly daysky_stats: (a: number) => [number, number];
    readonly daysky_tint: (a: number) => [number, number, number, number];
    readonly example_changed: (a: number) => [number, number];
    readonly example_code: (a: number) => [number, number];
    readonly example_dropped: (a: number) => [number, number];
    readonly example_glow: () => number;
    readonly example_meadow: (a: number) => number;
    readonly example_night: () => number;
    readonly example_pixel: (a: number, b: number, c: number, d: number) => [number, number];
    readonly example_skipped: (a: number) => number;
    readonly example_stats: (a: number) => [number, number];
    readonly example_uniforms: (a: number) => [number, number];
    readonly example_update: (a: number, b: number, c: number) => [number, number];
    readonly install_panic_hook: () => void;
    readonly moon_direction: (a: number, b: number, c: number) => [number, number];
    readonly mountains_addVariant: (a: number, b: number) => [number, number];
    readonly mountains_bladeCode: (a: number) => [number, number];
    readonly mountains_bladeLengths: (a: number) => [number, number];
    readonly mountains_bladeValues: (a: number) => [number, number];
    readonly mountains_body: (a: number, b: number) => [number, number, number, number];
    readonly mountains_code: (a: number) => [number, number];
    readonly mountains_hits: (a: number) => [number, number];
    readonly mountains_hitsCode: (a: number) => [number, number];
    readonly mountains_landCode: (a: number) => [number, number];
    readonly mountains_lightCode: (a: number) => [number, number];
    readonly mountains_lightLengths: (a: number) => [number, number];
    readonly mountains_lightValues: (a: number) => [number, number];
    readonly mountains_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number];
    readonly mountains_observe: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mountains_ray: (a: number, b: number, c: number) => [number, number];
    readonly mountains_setDetail: (a: number, b: number) => void;
    readonly mountains_setEyeHeight: (a: number, b: number) => [number, number];
    readonly mountains_setGrown: (a: number, b: number) => [number, number];
    readonly mountains_setLeft: (a: number, b: number, c: number) => [number, number];
    readonly mountains_setMist: (a: number, b: number) => [number, number];
    readonly mountains_setMoon: (a: number, b: number) => void;
    readonly mountains_setWind: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mountains_shade: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mountains_stats: (a: number) => [number, number];
    readonly mountains_variantCode: (a: number, b: number) => [number, number, number, number];
    readonly mountains_variantUniforms: (a: number, b: number) => [number, number, number, number];
    readonly setCover: (a: number, b: number) => [number, number];
    readonly sun_direction: (a: number, b: number, c: number) => [number, number];
    readonly terrainLayout: () => [number, number];
    readonly terrain_height: (a: number, b: number, c: number) => number;
    readonly terrain_hit: (a: number, b: number, c: number) => [number, number, number, number];
    readonly terrain_new: (a: number, b: number) => [number, number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
