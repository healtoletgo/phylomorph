// The land's own ground, Landfall's (src/landfall/shaders.ts: BARE, CLIFF, SNOW and the ground's cache): under the grass
// and round it bare soil with thin turf, crumbs and stones, or the needles under the pines; on the steep, rock broken
// along planes; above, snow that lies in hollows and slides off faces. Each size is drawn as far as a pixel shows it, and
// past that its mean stands in: a wide footprint gives the means alone (land.rs has the same on the CPU).
// Shapes are made in Landfall's frame (z south). Needs noise.js, cover.wgsl and meadow.wgsl; LAND_* are the scene's own (land.rs).
struct Land {
    colour: vec3f,  // linear
    facing: vec3f,  // east, up, north
    hollow: f32,    // over 0 where it stands open, under it where it is sheltered
    stand: f32,     // the share of the ground that is meadow
}
const LAND_NONE = vec4f(0.0, 0.0, 0.0, 0.5);

// the cell q is in: which way its face tilts, and how far q is from the next cell (one number a cell, cut in three)
fn parts3(h: u32) -> vec3f { return vec3f(vec3u(h >> 2u, h >> 12u, h >> 22u) & vec3u(1023u)) / 1023.0 - 0.5; }
fn cellAt(q: vec3f, salt: u32) -> vec4f {
    let k = vec3u(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
    let i = vec3i(floor(q - 0.5));
    let from_ = vec3f(i) + 0.5 - q;
    let at = bitcast<vec3u>(i) * k;
    var near = 9.0;
    var next = 9.0;
    var own = 0u;
    for (var n = 0u; n < 8u; n++) {
        let c = vec3u(n & 1u, (n >> 1u) & 1u, n >> 2u);
        let u = at + c * k;
        let h = mix32(u.x ^ u.y ^ u.z ^ salt);
        let d = from_ + vec3f(c) + 0.8 * parts3(h);
        let dd = dot(d, d);
        if dd < near { next = near; near = dd; own = h; } else { next = min(next, dd); }
    }
    return vec4f(parts3(mix32(own)), sqrt(next) - sqrt(near));
}
const LIE = mat3x3f(0.86, 0.17, -0.48, -0.23, 0.97, -0.07, 0.45, 0.17, 0.87); // the beds dip a little

fn turned(n: vec3f, g: vec3f) -> vec3f { return normalize(n - g + n * dot(g, n)); }

// drawn: the share of its stones that are drawn here (near the Eye they are bodies)
fn bareGround(land: ptr<function, Land>, m: vec3f, drawn: f32, fp: f32, share: f32, litter: f32) {
    let salt = streamSalt(LAND_SEED, S_ROCK_SPECK);
    let a = resolved(2.5, fp);
    let b = resolved(0.4, fp);
    let c = resolved(0.05, fp);
    var wide = LAND_NONE;
    var mid = LAND_NONE;
    var fine = LAND_NONE;
    if a > 0.0 { wide.w = mix(0.5, vnoise3(m * 0.4, salt), a); }
    if b > 0.0 { mid = mix(LAND_NONE, vnoise3Grad(m * 2.5, salt), b); }
    if c > 0.0 { fine = mix(LAND_NONE, vnoise3Grad(m * 20.0, salt), c); }
    let turf = mix(0.5, smoothstep(0.38, 0.62, 0.5 * wide.w + 0.35 * mid.w + 0.15 * fine.w), max(a, b));
    var col = mix(vec3f(0.2, 0.15, 0.085), vec3f(0.125, 0.13, 0.05), turf) * (0.7 + 0.6 * fine.w) * (0.8 + 0.4 * mid.w);
    if litter > 0.0 {
        // Moss on the hummocks, the ochre of old needles in between: a colour only, never lines drawn on the ground.
        let moss = smoothstep(0.32, 0.71, 0.7 * mid.w + 0.3 * fine.w);
        let duff = mix(vec3f(0.138, 0.069, 0.026), vec3f(0.065, 0.106, 0.019), moss);
        col = mix(col, duff * (0.52 + 0.85 * fine.w), litter);
    }
    var g = 0.12 * mid.xyz + 0.18 * fine.xyz;
    // the soil's own grain, and the crumbs that lie loose on it: here and there, of all sizes
    for (var k = 0; k < 2; k++) {
        let size = select(0.006, 0.018, k == 0);
        let seen = resolved(size, fp);
        if seen <= 0.0 { break; }
        let v = vnoise3Grad(m / size + 3.3 * f32(k), salt);
        col *= 1.0 + seen * 0.5 * (v.w - 0.5);
        g += seen * 0.22 * v.xyz;
    }
    var crumb = 0.06;
    for (var k = 0; k < 2; k++) {
        let seen = resolved(crumb, 2.0 * fp);
        if seen > 0.0 {
            let s = cellAt(m / crumb + 0.5 * fine.xyz + 5.7 * f32(k), salt);
            let rim = 0.16 + 0.7 * (s.x + 0.5) + 0.3 * turf; // how much of its cell it leaves bare: most leave all
            let body = smoothstep(rim, rim + 0.1, s.w);
            let foot = smoothstep(rim - 0.14, rim, s.w) * (1.0 - body);
            col *= 1.0 + seen * (body * (0.22 + 0.5 * s.y) - 0.13 * foot);
            g -= seen * body * 0.9 * s.xyz;
        }
        crumb *= 0.35;
    }
    var size = 0.26;
    for (var k = 0; k < 2 && drawn > 0.0; k++) {
        let seen = resolved(size, 2.0 * fp);
        var s = vec4f(0.0);
        if seen > 0.0 { s = cellAt(m / (size * vec3f(1.2, 0.8, 1.0)) + 9.1 * f32(k), salt); }
        let lies = mix(0.05, step(0.33, s.x) * smoothstep(0.2, 0.32, s.w), seen) * drawn;
        col = mix(col, vec3f(0.23, 0.205, 0.155) * (0.8 + 0.4 * (s.y + 0.5) * seen) * (0.7 + 0.6 * fine.w), lies);
        let edge = smoothstep(0.04, 0.18, s.w) * (1.0 - smoothstep(0.18, 0.26, s.w)); // the shade at its foot
        col *= 1.0 - 0.35 * drawn * seen * step(0.33, s.x) * edge;
        g -= 0.7 * seen * lies * s.xyz;
        size *= 0.24;
    }
    (*land).colour = col;
    let n = (*land).facing;
    (*land).facing = normalize(n - share * (g - n * dot(g, n)));
}

// streaks down the slope: noise drawn out along y, each size turned its own way so no lattice shows through them
fn streaks(m: vec3f, size: f32, fp: f32, salt: u32) -> vec4f {
    let seen = resolved(size, fp);
    if seen <= 0.0 { return LAND_NONE; }
    let c = cos(size * 1.7);
    let s = sin(size * 1.7);
    let v = vnoise3Grad(vec3f(c * m.x - s * m.z, 0.13 * m.y + 0.31 * m.x, s * m.x + c * m.z) / size, salt);
    return mix(LAND_NONE, vec4f(c * v.x + s * v.z + 0.31 * v.y, 0.13 * v.y, c * v.z - s * v.x, v.w), seen);
}
// a crease along the middle of a noise, a little rounded: near 1 on it, 0 far from it, with its slope
fn creased(v: vec4f) -> vec4f {
    let side = 2.0 * v.w - 1.0;
    let off = sqrt(side * side + 0.02);
    return vec4f(-2.0 * side / off * v.xyz, 1.0 - off);
}
// What water and ice have cut down the face, each size between the ribs of the one before. The rock is shaped by it, and
// the snow lies in it.
struct Gullies {
    slope: vec3f,
    deep: f32,  // over 0 in a gully, under it on a rib; 0 on the whole
    bend: f32,  // metres the beds are bent by
    broad: f32, // the two widest alone, from 0 to 1
}
fn gulliesAt(m: vec3f, fp: f32) -> Gullies {
    let salt = streamSalt(LAND_SEED, S_ROCK_SHAPE);
    var cut = Gullies(vec3f(0.0), 0.0, 0.0, 0.5);
    var size = 260.0;
    for (var k = 0; k < 4; k++) {
        let seen = resolved(size, 1.5 * fp);
        if seen <= 0.0 { break; }
        let v = streaks(m + 53.0 * f32(k), size, 0.0, salt);
        let fold = creased(v);
        cut.slope += seen * (0.7 - 0.1 * f32(k)) * fold.xyz;
        cut.deep += seen * (0.55 - 0.13 * f32(k)) * (fold.w - 0.62);
        cut.bend += seen * 0.2 * size * (v.w - 0.5);
        if k < 2 { cut.broad += 0.7 * seen * (v.w - 0.5); }
        size *= 0.31;
    }
    return cut;
}
// Rock from far to near: gullies the water cut down the face, the beds it was laid in, which stand out as ledges and run
// on from one rib to the next, and, near, blocks broken along planes.
fn landRock(land: ptr<function, Land>, cut: Gullies, m: vec3f, fp: f32) {
    let salt = streamSalt(LAND_SEED, S_ROCK_SHAPE);
    // the beds: thin across, long along
    let lie = LIE * m + vec3f(0.0, cut.bend, 0.0);
    var bed = vec4f(0.0);
    var layer = 34.0;
    for (var k = 0; k < 2; k++) {
        let seen = resolved(layer, 1.7 * fp);
        if seen <= 0.0 { break; }
        let v = vnoise3Grad(lie / (layer * vec3f(4.5, 1.0, 4.5)) + 9.7 * f32(k), salt);
        bed += seen * vec4f(0.22 * v.x, v.y, 0.22 * v.z, v.w - 0.5);
        layer *= 0.2;
    }
    let bedded = smoothstep(0.3, 0.7, cut.broad); // massive in one place, well bedded in another
    var tilt = -(cut.slope + mix(0.15, 0.5, bedded) * (bed.xyz * LIE));
    var open = 1.0 - 0.6 * cut.deep;
    var slow = 0.0;
    var q = (LIE * m).yzx;
    var size = 2.6;
    for (var k = 0; k < 2; k++) {
        let seen = resolved(size, 4.0 * fp);
        if seen <= 0.0 { break; }
        let c = cellAt(q / (size * vec3f(1.3, 0.7, 1.1)) + 17.3 * f32(k), salt);
        tilt += seen * select(0.55, 0.8, k == 0) * c.xyz;
        let joint = 1.0 - smoothstep(0.0, 0.07 + 2.0 * fp / size, c.w);
        open *= 1.0 - seen * (0.32 - 0.09 * f32(k)) * joint * smoothstep(0.0, 0.3, c.y);
        slow += 0.12 * seen * (c.x + c.z);
        size *= 0.21;
        q = q.zxy;
    }
    slow = clamp(0.5 + mix(0.25, 0.6, bedded) * bed.w - 0.45 * cut.deep + slow, 0.0, 1.0);
    let n = (*land).facing;
    let facing = normalize(n + tilt - n * dot(tilt, n));
    // the skin of bare rock, a boulder's (rocks.js, rockSkin)
    let speck = streamSalt(LAND_SEED, S_ROCK_SPECK);
    let a = resolved(0.17, fp);
    let b = resolved(0.03, fp);
    let c = resolved(0.008, fp);
    var mid = LAND_NONE;
    var fine = LAND_NONE;
    var grain = LAND_NONE;
    if a > 0.0 { mid = mix(LAND_NONE, vnoise3Grad(m * 6.0, speck), a); }
    // (each size lies its own way: rocks.js, rockSkin)
    if b > 0.0 { fine = mix(LAND_NONE, vnoise3Grad(LIE * m * 34.0 + 1.2 * mid.xyz, speck), b); }
    if c > 0.0 { grain = mix(LAND_NONE, vnoise3Grad(m * LIE * 130.0, speck), c); }
    fine = vec4f(fine.xyz * LIE, fine.w);
    grain = vec4f(LIE * grain.xyz, grain.w);
    var col = LAND_ROCK * mix(vec3f(0.66, 0.63, 0.59), vec3f(1.14, 1.15, 1.16), smoothstep(0.25, 0.75, 0.6 * slow + 0.4 * mid.w));
    let spots = 0.45 * slow + 0.35 * mid.w + 0.2 * fine.w;
    col = mix(col, LAND_ROCK * vec3f(1.45, 1.52, 1.28), 0.45 * smoothstep(0.48, 0.66, spots + 0.16 * (facing.y - 0.45)));
    (*land).colour = col * (0.8 + 0.4 * fine.w) * (0.8 + 0.4 * grain.w) * open;
    (*land).facing = turned(facing, 0.22 * mid.xyz + 0.2 * fine.xyz + 0.16 * grain.xyz);
    (*land).hollow -= 0.5 * (1.0 - open);
}

// the height the snow is read at, in place of the ground's: its own height there. g: the slope (z south)
fn snowHeight(g: vec2f, above: f32, line: f32, hollow: f32, deep: f32) -> f32 {
    let steep = atan(length(g));
    let north = g.y / max(length(g), 1e-3) * smoothstep(0.1, 0.6, steep); // 1: it faces north
    let broken = 1.5 * deep;
    let lies = above - line + 620.0 * broken - 420.0 * hollow + 170.0 * north;
    // off the steep it slides, whatever the height: the faces stay rock, and ledges and clefts in them hold some
    let high = clamp((above - line) / 1400.0, 0.0, 1.0);
    let holds = 1.0 - smoothstep(0.98, 1.3, steep - 0.55 * broken + 0.3 * hollow - 0.17 * high);
    return line + 3.0 * min(lies, mix(-260.0, 700.0, holds));
}
fn landSnow(land: ptr<function, Land>, cut: Gullies, g: vec2f, m: vec3f, fp: f32) {
    let salt = streamSalt(LAND_SEED, S_SNOW);
    let steep = smoothstep(0.45, 1.0, atan(length(g)));
    // it fills the gullies and softens them; drifts across the wind on the level
    let w = LAND_WIND;
    let seen = resolved(9.0, fp);
    var drift = LAND_NONE;
    if seen > 0.0 {
        let over = vec3f(dot(m.xz, w) / 9.0, m.y / 14.0, dot(m.xz, vec2f(-w.y, w.x)) / 40.0);
        drift = mix(LAND_NONE, vnoise3Grad(over, salt), seen);
    }
    let across = vec3f(drift.x * w.x - drift.z * w.y, 0.0, drift.x * w.y + drift.z * w.x);
    let bump = steep * -0.45 * cut.slope + (1.0 - steep) * 0.22 * across;
    (*land).facing = turned((*land).facing, bump);
    // 0 in a flute, 1 on its rib; on the level there are none
    let low = mix(0.5 + 0.35 * (drift.w - 0.5), 0.5 - 0.7 * cut.deep, steep);
    // packed and shaded snow is bluer and darker, the wind's crust warm and bright
    (*land).colour = LAND_SNOW * mix(vec3f(0.70, 0.79, 0.90), vec3f(1.03, 1.02, 1.0), smoothstep(0.25, 0.65, low));
    (*land).hollow -= 0.5 * (0.5 - low);
}

/**
 * The land at a place: `at` its metres east and north of the Eye and between them its height over the sea; `slope` the
 * ground's rise a metre east and north; `fp` the pixel there, metres (wide: the means); `snow` the snow line over the
 * sea, its share, and how much of the season's snow lies on level ground;
 * `ungrown` how far the grass has still to come up, 0 to 1: the ground under it is bare.
 */
fn landAt(at: vec3f, slope: vec2f, fp: f32, snow: vec3f, ungrown: f32) -> Land {
    let cover = coverAt(at.xz);
    let g = vec2f(slope.x, -slope.y);
    let m = vec3f(at.x, at.y + terrainSea, -at.z);
    let hollow = cover.w * 2.0 - 1.0;
    let line = snow.x * (1.0 - 0.5 * LAND_BLEND);
    let tilt = atan(length(g));
    let high = at.y >= 0.35 * line;
    var cut = Gullies(vec3f(0.0), 0.0, 0.0, 0.5);
    if high || tilt > LAND_AT.x * (1.0 - LAND_AT.y) { cut = gulliesAt(m, fp * max(1.0, 0.5 * length(g))); }
    var above = at.y;
    if high { above = snowHeight(g, at.y, line, hollow, cut.deep); }
    let steep = smoothstep(LAND_AT.x * (1.0 - LAND_AT.y), LAND_AT.x * (1.0 + LAND_AT.y), tilt);
    let white = snow.y * smoothstep(snow.x * (1.0 - LAND_BLEND), snow.x, above);
    let grassy = (1.0 - steep) * (1.0 - white) * smoothstep(0.0, 0.1, at.y);
    let thick = cover.x * grassy;
    let normal = normalize(vec3f(-g.x, 1.0, -g.y));
    // (the earth under the blades: the grass's own matter, warmer)
    var grain = 0.5;
    if thick > 0.004 { grain = meadowGrain(m.xz, fp); }
    let earth = LAND_MEADOW * mix(vec3f(1.0), vec3f(1.4, 1.0, 1.5) * (0.95 + 0.1 * grain), thick);
    // (only where it is neither whole nor none has its edge anything to be ragged with)
    var stand = thick;
    if thick * (1.0 - thick) > 0.001 { stand = ragged(thick, coverRag(at.xz, fp)); }
    var land = Land(earth, normal, hollow, stand);
    // where the land is grass and the meadow is not, its bare ground shows; and under the grass at one's feet, darker
    let away = length(at.xz);
    let open = grassy * max(1.0 - smoothstep(0.2, 0.9, land.stand * (1.0 - ungrown)), 1.0 - smoothstep(4.0, 11.0, away));
    if open > 0.004 {
        var bed = land;
        bareGround(&bed, m, smoothstep(36.0, 44.0, away), fp, open, cover.y); // (nearer, the stones are real: stones.js)
        land.colour = mix(land.colour, bed.colour * (1.0 - 0.3 * thick * (1.0 - ungrown)), open);
        land.facing = bed.facing;
    }
    let bare = steep * (1.0 - white);
    if bare > 0.01 {
        var rock = land;
        landRock(&rock, cut, m, fp);
        land = Land(mix(land.colour, rock.colour, bare), normalize(mix(land.facing, rock.facing, bare)),
            mix(land.hollow, rock.hollow, bare), land.stand);
    }
    // the season's snow lies wherever it is not too steep for it, the gullies of a face holding some; in patches while it
    // is coming or going
    var fallen = snow.z * (1.0 - smoothstep(0.6, 1.0, tilt - 0.9 * cut.deep)) * smoothstep(0.0, 0.4, at.y);
    if fallen > 0.0 && fallen < 1.0 {
        let patch_ = mix(0.5, vnoise(m.xz * 0.9, 77u), resolved(1.1, fp));
        fallen = smoothstep(0.7 * patch_, 0.7 * patch_ + 0.3, fallen);
    }
    let lies = max(snow.y * smoothstep(0.0, 1.0, (above - line) / 200.0), fallen);
    if lies > 0.01 {
        var white_ = land;
        landSnow(&white_, cut, g, m, fp);
        land = Land(mix(land.colour, white_.colour, lies), normalize(mix(land.facing, white_.facing, lies)),
            mix(land.hollow, white_.hollow, lies), land.stand);
    }
    land.facing.z = -land.facing.z;
    return land;
}
