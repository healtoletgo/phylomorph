// The land's cast shadows (meta/design/lighting.md, step 3): one map over the eye grid, made again when the light has
// moved. A texel holds how far above the ground there a point must stand to see the light (negative: the ground itself
// is lit, with that much to spare; under the sea, above its surface) and half the width of the shadow's soft edge, both
// in metres (the read is shaders.ts SHADOW). So the ground, a blade's
// tip, a rock's top and the water's surface read the same texel, each at its own height.
import { FIELD_PRELUDE } from './field.ts';
import { checkError, checkFramebuffer, type Prog, program, type Textures } from './gl.ts';
import { gpuHold } from './gpumem.ts';
import { NT, NU } from './grid.ts';
import { info } from './log.ts';
import { FULL, GRID, HEAD, ROCK_STRIDE } from './shaders.ts';

const TAPS = 48;
/** the map is made in this many strips, one a frame, so a moving sun never holds a frame up */
const STRIPS = 8;
/** the light has moved when its direction has turned this far (0.1 degree) */
const MOVED = 0.1 * (Math.PI / 180);

const bake = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}
uniform sampler2D uShade;   // w: the store's height over the ground at the eye
uniform vec3 uToLight;      // the light this map is made for (its strips span frames)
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
  o = vec4(most, 0.0, 1.0);
}`,
});

export class ShadowMap {
  private readonly gl: WebGL2RenderingContext;
  private readonly textures: Textures;
  private readonly fbo: WebGLFramebuffer;
  private readonly maps: [WebGLTexture, WebGLTexture];
  private prog: Prog | undefined;
  private shown = 0;
  /** the place the shown map is of, and the light it was made for */
  private place = '';
  private made: number[] = [0, 0, 0];
  /** the map being made: its light, and the strips done */
  private next: { light: number[]; done: number } | undefined;

  constructor(gl: WebGL2RenderingContext, textures: Textures) {
    this.gl = gl;
    this.textures = textures;
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('shadows: could not create a framebuffer (context lost?)');
    this.fbo = fbo;
    const map = (): WebGLTexture => {
      const t = gl.createTexture();
      if (!t) throw new Error('shadows: could not create a texture (context lost?)');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, NU + 1, NT);
      gpuHold('bakes', t, (NU + 1) * NT * 4);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      return t;
    };
    this.maps = [map(), map()];
    checkError(gl, 'making the shadow maps');
  }

  /** Brings the map toward the light: a new place whole, a moved light a strip a frame, an unmoved one nothing. */
  update(place: string, light: number[], lit: boolean): void {
    if (place !== this.place) {
      const t0 = performance.now();
      this.next = { light, done: 0 };
      this.strips(STRIPS);
      this.place = place;
      this.gl.finish(); // as the other bakes of a place: the time is its own (a moving light pays an eighth a frame)
      info(`baked the shadow map: ${(performance.now() - t0).toFixed(0)} ms`);
      return;
    }
    if (!this.next) {
      const turned = Math.hypot(...light.map((x, i) => x - (this.made[i] as number)));
      if (!lit || turned < MOVED) return;
      this.next = { light, done: 0 };
    }
    this.strips(1);
  }

  private strips(n: number): void {
    const { gl, next } = this;
    if (!next) return;
    this.prog ??= ((s) => program(gl, 'shadow', s.vs, s.fs))(bake());
    const p = this.prog;
    const target = this.maps[1 - this.shown] as WebGLTexture;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    if (next.done === 0) checkFramebuffer(gl, 'the shadow map');
    gl.viewport(0, 0, NU + 1, NT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.textures.use(p);
    gl.uniform3f(gl.getUniformLocation(p.program, 'uToLight'), ...(next.light as [number, number, number]));
    const row = (k: number): number => Math.round((k * NT) / STRIPS);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, row(next.done), NU + 1, row(next.done + n) - row(next.done));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    next.done += n;
    if (next.done < STRIPS) return;
    this.shown = 1 - this.shown;
    this.made = next.light;
    this.next = undefined;
    this.textures.set('uShadow', target);
    checkError(gl, 'making the shadow map');
  }
}
