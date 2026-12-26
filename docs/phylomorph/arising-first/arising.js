/* @ts-self-types="./arising.d.ts" */

export class Coast {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CoastFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_coast_free(ptr, 0);
    }
    /**
     * @param {number} index
     * @returns {Float32Array}
     */
    body(index) {
        const ret = wasm.coast_body(this.__wbg_ptr, index);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    code() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.coast_code(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    hit(x, y) {
        const ret = wasm.coast_hit(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @returns {string}
     */
    hitsCode() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.coast_hitsCode(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Float32Array}
     */
    hits() {
        const ret = wasm.coast_hits(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.coast_new();
        this.__wbg_ptr = ret;
        CoastFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {Float64Array | number[]} values
     * @returns {Float32Array}
     */
    observe(values) {
        const ptr0 = passArrayF64ToWasm0(values, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.coast_observe(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    probe(x, y) {
        const ret = wasm.coast_probe(this.__wbg_ptr, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    stats() {
        const ret = wasm.coast_stats(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Coast.prototype[Symbol.dispose] = Coast.prototype.free;

export class DaySky {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DaySkyFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_daysky_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    ambient() {
        const ret = wasm.daysky_ambient(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    astronomy() {
        const ret = wasm.daysky_astronomy(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {Float32Array}
     */
    body(i) {
        const ret = wasm.daysky_body(this.__wbg_ptr, i);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    code() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.daysky_code(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    direction(x, y) {
        const ret = wasm.daysky_direction(this.__wbg_ptr, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    static field() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.daysky_field();
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @param {boolean} second
     * @param {boolean} daylight
     */
    constructor(second, daylight) {
        const ret = wasm.daysky_new(second, daylight);
        this.__wbg_ptr = ret;
        DaySkyFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Observe: `[width, height, yaw, pitch, focal, lens index, days, hour, latitude, brightness, seed]`, the focal length
     * in pixels; a sun bearing and elevation may follow.
     * @param {Float64Array | number[]} args
     * @returns {Float32Array}
     */
    observe(args) {
        const ptr0 = passArrayF64ToWasm0(args, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.daysky_observe(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {Uint8Array}
     */
    pixel(x, y) {
        const ret = wasm.daysky_pixel(this.__wbg_ptr, x, y);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    static resolution() {
        const ret = wasm.daysky_resolution();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float32Array | number[]} d
     * @returns {Float32Array}
     */
    sample(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.daysky_sample(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @returns {Uint32Array}
     */
    stats() {
        const ret = wasm.daysky_stats(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    tint() {
        const ret = wasm.daysky_tint(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) DaySky.prototype[Symbol.dispose] = DaySky.prototype.free;

export class Example {
    static __wrap(ptr) {
        const obj = Object.create(Example.prototype);
        obj.__wbg_ptr = ptr;
        ExampleFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ExampleFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_example_free(ptr, 0);
    }
    /**
     * The named steps whose answer changed in the last update. Pixel steps have no single answer.
     * @returns {string[]}
     */
    changed() {
        const ret = wasm.example_changed(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * A complete program for the graphics chip.
     * @returns {string}
     */
    code() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.example_code(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The named steps that compiling dropped.
     * @returns {string[]}
     */
    dropped() {
        const ret = wasm.example_dropped(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Example}
     */
    static glow() {
        const ret = wasm.example_glow();
        return Example.__wrap(ret);
    }
    /**
     * The language page's meadow line: height = 30cm * (1 - 0.5 * shade.depth). Across the
     * picture the shade deepens from left to right; `fixed` makes it the number 0.
     * @param {boolean} fixed
     * @returns {Example}
     */
    static meadow(fixed) {
        const ret = wasm.example_meadow(fixed);
        return Example.__wrap(ret);
    }
    /**
     * @returns {Example}
     */
    static night() {
        const ret = wasm.example_night();
        return Example.__wrap(ret);
    }
    /**
     * One point worked out by the processor, as bytes of red, green and blue. The point is used
     * exactly as given: a pixel's centre is x + 0.5, y + 0.5; a field takes 0 to 1 and a time.
     * @param {number} x
     * @param {number} y
     * @param {number} time
     * @returns {Uint8Array}
     */
    pixel(x, y, time) {
        const ret = wasm.example_pixel(this.__wbg_ptr, x, y, time);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Pixel steps every pixel skips now, because the test around them is false.
     * @returns {number}
     */
    skipped() {
        const ret = wasm.example_skipped(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Steps kept, steps dropped, whole-picture steps worked out so far, pixel steps.
     * @returns {Uint32Array}
     */
    stats() {
        const ret = wasm.example_stats(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uniforms() {
        const ret = wasm.example_uniforms(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Hand the example its inputs, four numbers each, and redo what changed.
     * @param {Float32Array | number[]} inputs
     */
    update(inputs) {
        const ptr0 = passArrayF32ToWasm0(inputs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.example_update(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
}
if (Symbol.dispose) Example.prototype[Symbol.dispose] = Example.prototype.free;

export class Mountains {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MountainsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_mountains_free(ptr, 0);
    }
    /**
     * Bench only: compile one more picture without the grass and wind (when false), once, before the timing. The Eye's windy picture only. Its code is `variantCode`.
     * @param {boolean} grass
     */
    addVariant(grass) {
        const ret = wasm.mountains_addVariant(this.__wbg_ptr, grass);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The WGSL of the blades' pass: `bend_`, `drawn_`, the lens (bindings 2 to 4) and the light (11 to 14), kernel-written, under the
     * hand-written stage in blades.wgsl; empty when this scene draws none. Its bindings: 0 the view, 1 the terrain's
     * grid, 5 the rings.
     * @returns {string}
     */
    bladeCode() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mountains_bladeCode(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint32Array}
     */
    bladeLengths() {
        const ret = wasm.mountains_bladeLengths(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * What the blades' pass reads this picture: the view (camera, then [spare, clock, grass height low, high]
     * the way to the sun, and the way to the light on the land), then `bend_`'s, `drawn_`'s, the lens's and the meadow's light's values; their lengths are `bladeLengths`.
     * @returns {Float32Array}
     */
    bladeValues() {
        const ret = wasm.mountains_bladeValues(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} index
     * @returns {Float32Array}
     */
    body(index) {
        const ret = wasm.mountains_body(this.__wbg_ptr, index);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {string}
     */
    code() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mountains_code(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    hitsCode() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mountains_hitsCode(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Float32Array}
     */
    hits() {
        const ret = wasm.mountains_hits(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The land's own colours in WGSL (land.wgsl, meadow.wgsl), for the picture and for what mirrors it (mirror.js). It wants
     * noise.js, the rock's skin and cover.wgsl beside it.
     * @returns {string}
     */
    landCode() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mountains_landCode(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The WGSL a layer that stands on the land is written on (light.wgsl), over the kernel's functions; empty when the
     * scene has none. Its bindings, in group 0: 0 the view, 1 the terrain's grid, from 2 the functions' values.
     * @returns {string}
     */
    lightCode() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.mountains_lightCode(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint32Array}
     */
    lightLengths() {
        const ret = wasm.mountains_lightLengths(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * What `lightCode` reads this picture: the view, then each function's values, one block a binding.
     * @returns {Float32Array}
     */
    lightValues() {
        const ret = wasm.mountains_lightValues(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float32Array | number[]} palette
     * @param {number} sea
     * @param {boolean} windy
     * @param {Float32Array | number[]} grass
     * @param {number} seed
     * @param {Float32Array | number[]} flowers
     */
    constructor(palette, sea, windy, grass, seed, flowers) {
        const val4 = +sea;
        const val5 = +windy;
        const val6 = +seed;
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
            ptr0 = passArrayF32ToWasm0(palette, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArrayF32ToWasm0(grass, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArrayF32ToWasm0(flowers, wasm.__wbindgen_malloc);
            len2 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 4, 4); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 4, 4); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 4, 4); }
            throw e;
        }
        const ret = wasm.mountains_new(ptr0, len0, val4, val5, ptr1, len1, val6, ptr2, len2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        MountainsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {Float64Array | number[]} values
     * @returns {Float32Array}
     */
    observe(values) {
        const ptr0 = passArrayF64ToWasm0(values, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mountains_observe(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {Float32Array}
     */
    ray(x, y) {
        const ret = wasm.mountains_ray(this.__wbg_ptr, x, y);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Bench only: draw the ground's detail, or its means alone, which are what the CPU knows of it (land.rs).
     * @param {boolean} on
     */
    setDetail(on) {
        wasm.mountains_setDetail(this.__wbg_ptr, on);
    }
    /**
     * The Eye's height above the sea (m), which the blades' light and haze read.
     * @param {number} height
     */
    setEyeHeight(height) {
        const ret = wasm.mountains_setEyeHeight(this.__wbg_ptr, height);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * How much of its growth everything living has, 0 (bare earth) to 1.
     * @param {number} grown
     */
    setGrown(grown) {
        const ret = wasm.mountains_setGrown(this.__wbg_ptr, grown);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * How much of the sun and of the moon has left the sky, 0 (whole) to 1. Their discs shrink; their light on the land
     * stays.
     * @param {number} sun
     * @param {number} moon
     */
    setLeft(sun, moon) {
        const ret = wasm.mountains_setLeft(this.__wbg_ptr, sun, moon);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * How much mist lies on the land, 0 to 1.
     * @param {number} mist
     */
    setMist(mist) {
        const ret = wasm.mountains_setMist(this.__wbg_ptr, mist);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Whether the night has its moon, and the moon's light.
     * @param {boolean} moon
     */
    setMoon(moon) {
        wasm.mountains_setMoon(this.__wbg_ptr, moon);
    }
    /**
     * The wind of the next pictures: the clock (s), the mean speed (m/s), the bearing it comes from (degrees clockwise
     * from north), the gust amount (0 to 1) and how far it has blown since the scene opened (m).
     * @param {number} time
     * @param {number} speed
     * @param {number} from
     * @param {number} gust
     * @param {number} gone
     */
    setWind(time, speed, from, gust, gone) {
        const ret = wasm.mountains_setWind(this.__wbg_ptr, time, speed, from, gust, gone);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {Float32Array | number[]} hit
     * @returns {Uint8Array}
     */
    shade(x, y, hit) {
        const val2 = +x;
        const val3 = +y;
        const ptr0 = passArrayF32ToWasm0(hit, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.mountains_shade(this.__wbg_ptr, val2, val3, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v4 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v4;
    }
    /**
     * Reachable nodes, eliminated nodes, cumulative frame evaluations and sample arithmetic of the picture.
     * @returns {Uint32Array}
     */
    stats() {
        const ret = wasm.mountains_stats(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The WGSL of a variant built by `addVariant` (as `code`, with its picture).
     * @param {boolean} grass
     * @returns {string}
     */
    variantCode(grass) {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.mountains_variantCode(this.__wbg_ptr, grass);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * The uniform values a variant reads (its own list: the kernel precomputes what its code needs), for the picture
     * last observed.
     * @param {boolean} grass
     * @returns {Float32Array}
     */
    variantUniforms(grass) {
        const ret = wasm.mountains_variantUniforms(this.__wbg_ptr, grass);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Mountains.prototype[Symbol.dispose] = Mountains.prototype.free;

export class Terrain {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TerrainFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_terrain_free(ptr, 0);
    }
    /**
     * Height of the upper surface at metres east and north from the eye.
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    height(x, z) {
        const ret = wasm.terrain_height(this.__wbg_ptr, x, z);
        return ret;
    }
    /**
     * Signed ray distance (land negative, sea positive, sky zero), height and east/north slopes.
     * @param {Float32Array | number[]} direction
     * @returns {Float32Array}
     */
    hit(direction) {
        const ptr0 = passArrayF32ToWasm0(direction, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.terrain_hit(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @param {Float32Array | number[]} heights
     */
    constructor(heights) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.terrain_new(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        TerrainFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) Terrain.prototype[Symbol.dispose] = Terrain.prototype.free;

/**
 * A panic is a trap the page sees only as "unreachable"; hand it the panic's own words.
 */
export function install_panic_hook() {
    wasm.install_panic_hook();
}

/**
 * @param {number} unix_days
 * @param {number} hour
 * @param {number} latitude
 * @returns {Float32Array}
 */
export function moon_direction(unix_days, hour, latitude) {
    const ret = wasm.moon_direction(unix_days, hour, latitude);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * The map ground-cover.ts made of the land now shown.
 * @param {Uint8Array | number[]} map
 */
export function setCover(map) {
    const ptr0 = passArray8ToWasm0(map, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.setCover(ptr0, len0);
    if (ret[1]) {
        throw takeFromExternrefTable0(ret[0]);
    }
}

/**
 * @param {number} unix_days
 * @param {number} hour
 * @param {number} latitude
 * @returns {Float32Array}
 */
export function sun_direction(unix_days, hour, latitude) {
    const ret = wasm.sun_direction(unix_days, hour, latitude);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * The terrain's layout, which radial.js packs and its shaders read: columns, rings, R0, sea level, the Eye's clearance.
 * @returns {Float64Array}
 */
export function terrainLayout() {
    const ret = wasm.terrainLayout();
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_208446807d0d1e30: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_arisingPanic_678bf4918410f396: function(arg0, arg1) {
            window.arisingPanic(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./arising_bg.js": import0,
    };
}

const CoastFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_coast_free(ptr, 1));
const DaySkyFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_daysky_free(ptr, 1));
const ExampleFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_example_free(ptr, 1));
const MountainsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_mountains_free(ptr, 1));
const TerrainFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_terrain_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__externref_drop_slice(ptr, len);
    return result;
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('arising_bg.wasm?v=2639b971', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
