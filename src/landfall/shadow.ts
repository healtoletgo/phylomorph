// The land's cast shadows (meta/design/lighting.md, step 3): one map over the eye grid. Light has no
// memory: every texel a frame reads is made in that frame from that frame's light, so the shadows move with the sky.
// Only what the view can read is made (a slice of the circle round the eye, and the disc at its feet), and only where
// the map is not already of this light: a still sun and a still view cost nothing, a turn costs what it newly shows.
// A texel holds how far above the ground there a point must stand to see the light (negative: the ground itself
// is lit, with that much to spare; under the sea, above its surface) and half the width of the shadow's soft edge, both
// in metres; then the share of the light the trees leave the ground there (the read is shaders.ts
// SHADOW). So the ground, a blade's
// tip, a rock's top and the water's surface read the same texel, each at its own height.
import { FIELD_PRELUDE } from './field.ts';
import {
  checkError,
  checkFramebuffer,
  finishProgram,
  type Prog,
  type Started,
  startProgram,
  type Textures,
} from './gl.ts';
import { gpuHold } from './gpumem.ts';
import { DU, meshColumns, NT, NU, R0 } from './grid.ts';
import { FULL, GRID, HEAD, ROCK_STRIDE } from './shaders.ts';
import { type Trees, treeShadeProgram } from './trees.ts';

const TAPS = 48;
/**
 * How far (metres) a thing drawn can stand from a place the view shows and still be read for it: a blade's root or a
 * rock's corner just off the picture. Past NEAR metres that is SPILL / NEAR radians beside the slice; nearer, the
 * whole disc is made.
 */
const SPILL = 1;
const NEAR = 15;
const DISC = Math.ceil(Math.log(1 + NEAR / R0) / DU) + 1; // the disc's texels outward

const bake = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}
uniform sampler2D uShade;   // w: the store's height over the ground at the eye
uniform vec3 uToLight;      // toward the light
out vec4 o;
const float DISC = 0.0047;     // the sun's and the moon's angular radius
const float HIGHEST = 3200.0;  // metres: nothing stands higher over the lowest ground, so no ray is followed past it
// the surface the light falls on, over the eye's ground: the land, or the sea over it
float surface(float h) { return max(h, fr_sea.x - fr_origin.z); }
float heightAt(vec2 p) {
  vec2 q = polarOf(p);
  return surface(texture(uShade, gridUV(min(q.x, float(NU) * DU), q.y)).w);
}
void main() {
  float u = floor(gl_FragCoord.x) * DU, th = floor(gl_FragCoord.y) * DU;
  vec2 p = placeAt(u, th);
  float h = surface(texelFetch(uShade, ivec2(gl_FragCoord.xy), 0).w);
  float level = max(length(uToLight.xz), 1e-3), rise = max(uToLight.y, 0.0) / level;   // the ray climbs rise a metre
  vec2 way = uToLight.xz / level;
  float texel = gridS(u);
  // the edge is never sharper than the grid's texel, nor than the height's own half-float step
  float edge = 0.5 * texel * rise + abs(h) / 1024.0;
  float first = 1.5 * texel, last = clamp(HIGHEST / max(rise, 0.02), 4.0 * first, 60000.0);
  float grow = pow(last / first, 1.0 / float(${TAPS - 1}));
  vec2 most = vec2(-1e4, 1.0);
  float s = first;
  for (int k = 0; k < ${TAPS}; k++) {
    float over = heightAt(p + way * s) - s * rise - h;
    if (over > most.x) most = vec2(over, s * DISC + edge);
    s *= grow;
  }
  // the rocks, each half an ellipsoid on its ground: over the slice of it the ray crosses, the grazing ray's height
  for (int i = 0, n = int(fr_stand.y); i < n; i++) {
    int b = int(fr_stand.x) + ${ROCK_STRIDE} * i;
    vec2 to = vec2(K(b), K(b + 1)) - p;
    float half_ = 0.5 * K(b + 3);
    float along = dot(to, way), aside = abs(dot(to, vec2(-way.y, way.x))) / half_;
    if (aside >= 1.0 || along < -half_) continue;
    float cut = sqrt(1.0 - aside * aside);
    float tall = K(b + 2) * cut * clamp(half_ / texel, 0.0, 1.0), deep = half_ * cut;   // under a texel it sinks away
    float k = deep * rise / max(tall, 1e-4);
    if (along < deep * k / sqrt(1.0 + k * k)) continue;   // on the lit side of the line the light grazes
    float over = heightAt(p + to) + sqrt(tall * tall + deep * deep * rise * rise) - along * rise - h;
    if (over > most.x) most = vec2(over, along * DISC + edge + 0.1 * tall);
  }
  o = vec4(most, 1.0, 1.0);
}`,
});

export class ShadowMap {
  private readonly gl: WebGL2RenderingContext;
  private readonly textures: Textures;
  private readonly fbo: WebGLFramebuffer;
  private prog: Prog | undefined;
  private toLight: WebGLUniformLocation | null = null;
  /** the place and the light the map is of, and which of its rows (angles round the eye) are made past the disc */
  private of = '';
  private readonly rows = new Uint8Array(NT);
  /** the texels made in the last update (for checks) */
  texels = 0;

  readonly started: Started;
  /** the trees' part, drawn over the land's */
  readonly startedTrees: Started;
  private treeProg: Prog | undefined;
  constructor(gl: WebGL2RenderingContext, textures: Textures) {
    this.gl = gl;
    this.textures = textures;
    const fbo = gl.createFramebuffer();
    const t = gl.createTexture();
    if (!fbo || !t) throw new Error('shadows: could not create a framebuffer and a texture (context lost?)');
    this.fbo = fbo;
    const s = bake();
    this.started = startProgram(gl, 'shadow', s.vs, s.fs);
    const trees = treeShadeProgram();
    this.startedTrees = startProgram(gl, "the trees' shade", trees.vs, trees.fs);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, NU + 1, NT);
    gpuHold('bakes', t, (NU + 1) * NT * 8);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    checkFramebuffer(gl, 'the shadow map');
    gl.clearBufferfv(gl.COLOR, 0, [0, 1, 1, 1]); // never read before it is made; a soft edge of 0 would be no number
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    textures.set('uShadow', t);
    checkError(gl, 'making the shadow map');
  }

  /** Makes what a view (its wedge of the ground, null: all round) will read and the map does not yet hold. */
  update(
    place: string,
    light: readonly number[],
    view: [number, number] | null,
    trees: Trees | undefined,
    eye: readonly [number, number],
    up: number,
  ): void {
    const of = `${place}|${light.join(',')}`;
    const moved = of !== this.of;
    if (moved) {
      this.of = of;
      this.rows.fill(0);
    }
    this.texels = 0;
    const runs: [number, number][] = []; // rows [first, count] not yet made
    const beside = SPILL / NEAR;
    for (const [first, n] of meshColumns(view && [view[0] - beside, view[1] + beside]))
      for (let j = first; j < first + n; j++) {
        if (this.rows[j]) continue;
        this.rows[j] = 1;
        const last = runs[runs.length - 1];
        if (last && last[0] + last[1] === j) last[1]++;
        else runs.push([j, 1]);
      }
    if (!runs.length) return; // (a moved light always has rows to make)
    const { gl } = this;
    if (!this.prog) {
      this.prog = finishProgram(this.started);
      this.toLight = gl.getUniformLocation(this.prog.program, 'uToLight');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, NU + 1, NT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.textures.use(this.prog);
    gl.uniform3f(this.toLight, ...(light as [number, number, number]));
    gl.enable(gl.SCISSOR_TEST);
    const make = (x: number, y: number, w: number, h: number): void => {
      gl.scissor(x, y, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.texels += w * h;
    };
    if (moved) make(0, 0, DISC, NT);
    for (const [first, n] of runs) make(DISC, first, NU + 1 - DISC, n);
    if (trees?.count) {
      this.treeProg ??= finishProgram(this.startedTrees);
      const shade = trees.shadeFor(eye, up, light);
      this.textures.use(this.treeProg);
      gl.uniform3f(gl.getUniformLocation(this.treeProg.program, 'uToLight'), ...(light as [number, number, number]));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      gl.colorMask(false, false, true, false);
      if (moved) {
        gl.scissor(0, 0, DISC, NT);
        shade();
      }
      for (const [first, n] of runs) {
        gl.scissor(DISC, first, NU + 1 - DISC, n);
        shade();
      }
      gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
