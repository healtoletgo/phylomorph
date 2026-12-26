// The water's waves as one small picture, made once a frame and read by every water pixel: what the grass does with its
// pictures. Three square tiles that repeat without a seam (every wave fits its tile a whole number of times): the
// ripples, the waves and the rapids. A texel holds the surface's slope along and across the wind, and the squares of
// both; its mips average them, so a far pixel reads the mean slope it sees and, from the squares, the variance of what
// it cannot see: the roughness that spreads a reflection. No footprint rule and no noise of its own is needed.
import { checkError, checkFramebuffer, finishProgram, type Prog, type Started, startProgram } from './gl.ts';
import { gpuHold, texBytes } from './gpumem.ts';
import { hash3 } from './hash.ts';

const SIZE = 256;
/** metres a tile spans: the ripples', the waves', the rapids' */
export const WAVE_TILES = [7, 89, 11] as const;
const PER_TILE = 28;
export const GRAVITY = 9.81;
const TENSION = 7.4e-5; // water's surface tension over its density, m3/s2

type Wave = { along: number; across: number; slope: number; omega: number; phase: number };

/** a wind's waves in a tile: lengths spread evenly by octave, crossing the wind's way more the shorter they are */
export function wavesOf(tile: number, wind: number): Wave[] {
  const size = WAVE_TILES[tile] as number;
  const [longest, shortest] = (
    [
      [1.9, 0.11],
      [16, 2],
      [2.6, 0.3],
    ] as const
  )[tile] as readonly [number, number];
  const rapids = tile === 2;
  const open = tile === 1;
  const spread = open ? 1.05 : 1.5;
  // as Terrain's spectrum: a wave carries a slope up to the longest the wind has had room to raise
  const steep = (0.035 + 0.0045 * wind) * (1 + 0.025 * wind) * Math.min(1, wind / 1.5);
  const peak = 1.6 * (0.09 * wind * wind + 0.4);
  const rand = (i: number, k: number) => hash3(i, k, 71 + tile) / 2 ** 32;
  return Array.from({ length: PER_TILE }, (_, i) => {
    const length = longest * (shortest / longest) ** ((i + rand(i, 0)) / PER_TILE);
    // The longer wave tile has two crossing groups. The shorter wind chop spans both.
    const group = open ? (i % 2 === 0 ? 0.32 : -0.49) * (length / longest) ** 0.45 : 0;
    const way = group + spread * (rand(i, 1) + rand(i, 2) - 1) * 1.6;
    const along = Math.round((size / length) * Math.cos(way));
    const across = Math.round((size / length) * Math.sin(way));
    const k = (2 * Math.PI * Math.max(1, Math.hypot(along, across))) / size;
    const real = (2 * Math.PI) / k;
    return {
      along,
      across,
      slope: rapids ? 0.085 : (0.34 * steep) / (1 + (real / peak) ** 3),
      // a rapid's waves run up the river as fast as it runs down: over the bed they only rise and sink
      omega: Math.sqrt(GRAVITY * k + TENSION * k ** 3) * (rapids ? 0.22 : 1),
      phase: rand(i, 3) * 2 * Math.PI,
    };
  });
}

const tileProgram = () => ({
  vs: `#version 300 es
void main() { gl_Position = vec4(vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0, 0.0, 1.0); }`,
  fs: `#version 300 es
precision highp float;
uniform vec4 uWave[${PER_TILE}];   // whole waves along and across the tile, the slope, the phase now
out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy / ${SIZE}.0 * 6.2831853, s = vec2(0.0);
  for (int i = 0; i < ${PER_TILE}; i++) {
    vec4 w = uWave[i];
    float a = dot(w.xy, p) - w.w;
    s += normalize(w.xy) * w.z * 2.155 * cos(a) * exp(sin(a) - 1.0);   // the crests sharper than the troughs
  }
  o = vec4(s, s * s);
}`,
});

export class Waves {
  private readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  private readonly fbo: WebGLFramebuffer;
  readonly started: Started;
  private prog: Prog | undefined;
  private at: WebGLUniformLocation | null = null;
  private waves: Wave[][] = [];
  private wind = Number.NaN;
  private time = Number.NaN;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const t = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!t || !fbo) throw new Error('the waves: could not create a texture and a framebuffer (context lost?)');
    this.texture = t;
    this.fbo = fbo;
    const sh = tileProgram();
    this.started = startProgram(gl, 'waves', sh.vs, sh.fs);
    const A = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(A, t);
    gl.texStorage3D(A, Math.log2(SIZE) + 1, gl.RGBA16F, SIZE, SIZE, WAVE_TILES.length);
    gpuHold('other', t, texBytes('RGBA16F', SIZE, SIZE, WAVE_TILES.length, true));
    gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // (without it far waves are only a little smoother)
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso)
      gl.texParameterf(
        A,
        aniso.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number),
      );
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, 0);
    checkFramebuffer(gl, 'the waves');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    checkError(gl, 'making the waves');
  }

  /** the picture at time t (s) in a mean wind (m/s); the phases are worked out here, exact at any t */
  update(t: number, wind: number): void {
    if (t === this.time && wind === this.wind) return;
    const { gl } = this;
    if (!this.prog) {
      this.prog = finishProgram(this.started);
      this.at = gl.getUniformLocation(this.prog.program, 'uWave');
    }
    if (wind !== this.wind) this.waves = WAVE_TILES.map((_, i) => wavesOf(i, wind));
    this.time = t;
    this.wind = wind;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, SIZE, SIZE);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(this.prog.program);
    for (const [i, set] of this.waves.entries()) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.texture, 0, i);
      const turn = 2 * Math.PI;
      gl.uniform4fv(
        this.at,
        set.flatMap((w) => [w.along, w.across, w.slope, (w.omega * t + w.phase) % turn]),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
}
