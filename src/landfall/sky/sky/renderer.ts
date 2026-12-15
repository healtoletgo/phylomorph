// Vendored from Terrain's sky/renderer.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// The sky's renderer: one full-screen pass of sky/shader.ts into the caller's WebGL2 context, a program per weather class (compiled when
// first asked for, in parallel; the full programs draw until it has linked), the lattice, quad and turret textures it reads, and the
// cloud target the rays are marched through. Uniforms and compiling go through gl.ts.
import { type Building, build, linked, locations } from '../gl.ts';
import { limit, problem } from '../problems.ts';
import type { Genus, SkyState } from '../skystate.ts';
import { DEFAULT_CAMERA } from './camera.ts';
import { PERSEUS, sunShape, TRUE_SUN_DISC } from './celestial.ts';
import { CLOUD_GENERA_IDS } from './clouds.ts';
import { NOISE_SIZE, noiseLattice, noiseQuads } from './noise.ts';
import { parheliaAmounts, parheliaShape } from './parhelia.ts';
import { fragment, VERT } from './shader.ts';
import { feedsAnvil, stormAmount, TURRET_ROWS, TURRET_SLOTS, turretTable } from './turrets.ts';

const TIME_WRAP_SEC = 4096; // wrapped before upload: the shader's float32 would otherwise quantize fast cycles
const RAD = Math.PI / 180;
/** the cloud tiers in the order of a class's mask: high, mid, low */
const tiers: Genus[] = [
  'cirrus',
  'cirrostratus',
  'cirrocumulus',
  'altostratus',
  'altocumulus',
  'nimbostratus',
  'stratus',
  'stratocumulus',
  'cumulus',
  'cumulonimbus',
];

type View = { yaw: number; pitch: number; fov: number };
type Program = {
  b: Building;
  u: (n: string) => WebGLUniformLocation | null;
  ready: boolean;
  done: ((ok: boolean) => void) | null;
};

const hasCloudStack = (c: SkyState['clouds']) => (CLOUD_GENERA_IDS as Genus[]).some((g) => c[g] > 1e-3);

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: vendored sky library, ported unchanged
export function createSkyRenderer(
  gl: WebGL2RenderingContext,
  onReady: (ok: boolean) => void,
  onVariant: () => void = () => {}, // a weather class's own program has linked: the next frame draws with it
) {
  let auroraSteps = 12; // how many altitude steps the aurora is marched in: the tier's
  let rays = 0; // how much of the sky's light is drawn as rays: the clouds are drawn apart first, then the rays and the rest over them
  let ready = false;
  const variants = new Map<string, Program>();

  /** a texture of the lattice, quads or turrets, on its unit */
  const table = (
    unit: number,
    internal: number,
    format: number,
    w: number,
    h: number,
    data: Uint8Array,
    filter: number,
    wrapT: number,
  ) => {
    const tex = gl.createTexture() as WebGLTexture;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.activeTexture(gl.TEXTURE0);
    return tex;
  };
  const noise = table(0, gl.LUMINANCE, gl.LUMINANCE, NOISE_SIZE, NOISE_SIZE, noiseLattice(), gl.LINEAR, gl.REPEAT);
  const noiseQ = table(2, gl.RGBA, gl.RGBA, NOISE_SIZE, NOISE_SIZE, noiseQuads(), gl.NEAREST, gl.REPEAT);
  const turretData = new Uint8Array(TURRET_SLOTS * TURRET_ROWS * 4);
  const turrets = table(3, gl.RGBA, gl.RGBA, TURRET_SLOTS, TURRET_ROWS, turretData, gl.NEAREST, gl.CLAMP_TO_EDGE);
  let turretKey = '';
  let anvilFed = true;

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  void parallel;
  const make = (mask: string | null, storm: boolean, done: ((ok: boolean) => void) | null = null): Program => {
    const b = build(gl, VERT, fragment(mask, storm), `sky ${mask ?? 'full'}${storm ? ' storm' : ''}`);
    const p: Program = { b, u: () => null, ready: false, done };
    return p;
  };
  /** polls the compile: true once the program is usable */
  const poll = (p: Program): boolean => {
    if (p.ready) return true;
    if (p.b.state === 'failed') return false;
    const ok = linked(gl, p.b);
    if (ok === null) return false;
    if (ok) {
      const loc = locations(gl, p.b.prog);
      p.u = (n) => loc(n, `${n}_`); // a tier a class keeps is `u_high_`, behind the define
      gl.useProgram(p.b.prog);
      gl.uniform1i(p.u('u_noise'), 0);
      gl.uniform1i(p.u('u_clouds'), 1);
      gl.uniform1i(p.u('u_noiseQ'), 2);
      gl.uniform1i(p.u('u_turrets'), 3);
      p.ready = true;
    }
    p.done?.(ok);
    return ok;
  };
  // the two full programs (every tier live, as a uniform): compiled at once, drawn with until a sky's own has linked
  const full = [
    make(null, false, (ok) => {
      ready = ok;
      onReady(ok);
    }),
    make(null, true),
  ];
  /** a lost context never finishes a compile: the polling stops, and says so once */
  let saidLost = false;
  const lostContext = (what: string): boolean => {
    if (!gl.isContextLost()) return false;
    if (!saidLost) {
      saidLost = true;
      problem(`the GPU context was lost while the sky's ${what} was compiling: the compile polling stopped`);
    }
    return true;
  };
  const waitFull = () => {
    const tick = () => {
      if (lostContext('full programs')) return;
      poll(full[0] as Program);
      poll(full[1] as Program);
      if (!(full[0] as Program).ready || !(full[1] as Program).ready) {
        if ((full[0] as Program).b.state !== 'failed') setTimeout(tick, 16);
      }
    };
    tick();
  };
  waitFull();
  /** a variant is polled until it links even when no frame comes, and then the page draws again (a still page would keep the full program's picture) */
  const watch = (p: Program) => {
    const tick = () => {
      if (lostContext(`variant ${p.b.name}`)) return;
      if (poll(p)) onVariant();
      else if (p.b.state !== 'failed') setTimeout(tick, 16);
    };
    setTimeout(tick, 16);
  };

  /** the program for this state's weather class: its own once linked (asked for, compiled in parallel, kept), else the full one */
  const pick = (s: SkyState): Program => {
    const c = s.clouds;
    const on = (x: number) => (x > 1e-3 ? '1' : '0');
    const mask = [...tiers, s.contrails, s.celestial.aurora].map((g) => on(typeof g === 'string' ? c[g] : g)).join('');
    let e = variants.get(mask);
    if (!e) {
      e = make(mask, mask[9] === '1');
      variants.set(mask, e);
      watch(e);
    }
    if (poll(e)) return e;
    poll(full[1] as Program);
    return (full[1] as Program).ready && c.cumulonimbus > 1e-3 ? (full[1] as Program) : (full[0] as Program);
  };

  // the cloud stack's half-float target, made to size; false where half floats cannot be rendered to and filtered
  let cloudSupport: boolean | null = null;
  let cloudFbo: WebGLFramebuffer | null = null;
  let cloudTex: WebGLTexture | null = null;
  let cloudSize = [0, 0];
  const freeClouds = () => {
    if (cloudFbo) gl.deleteFramebuffer(cloudFbo);
    if (cloudTex) gl.deleteTexture(cloudTex);
    cloudFbo = null;
    cloudTex = null;
    cloudSize = [0, 0];
  };
  const cloudTarget = (w: number, h: number, into: WebGLFramebuffer | null): boolean => {
    if (cloudSupport === false) return false;
    if (cloudFbo && cloudSize[0] === w && cloudSize[1] === h) return true;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      limit('no half-float render target: no crepuscular rays');
      cloudSupport = false;
      return false;
    }
    freeClouds();
    cloudTex = gl.createTexture();
    cloudFbo = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, cloudTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cloudTex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    if (!ok) {
      freeClouds();
      limit('cloud target incomplete: no crepuscular rays');
      cloudSupport = false;
      return false;
    }
    cloudSupport = true;
    cloudSize = [w, h];
    return true;
  };

  /** every turret's thrust for this frame's storm, if it moved since the last fill (a sky with no tower in it never reads them) */
  const updateTurrets = (s: SkyState, evo: number) => {
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, turrets);
    if (!(s.clouds.cumulonimbus > 0)) return;
    const amount = stormAmount(s.clouds.cumulonimbus, s.rain, s.snow, s.wind);
    const key = `${s.features.distance} ${evo} ${amount}`;
    if (key === turretKey) return;
    turretKey = key;
    turretTable(s.features.distance, evo, amount, turretData);
    anvilFed = feedsAnvil(turretData, s.features.distance, amount);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TURRET_SLOTS, TURRET_ROWS, gl.RGBA, gl.UNSIGNED_BYTE, turretData);
  };

  const bind = (p: Program, t: number, s: SkyState, windOff: number, evo: number, probe: boolean) => {
    const u = p.u;
    gl.useProgram(p.b.prog);
    if (u('u_turrets')) updateTurrets(s, evo);
    if (u('u_noiseQ')) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, noiseQ);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, noise);
    gl.uniform1f(u('u_time'), t % TIME_WRAP_SEC);
    gl.uniform2f(u('u_sun'), s.sunElevation, s.sunBearing * RAD);
    const eclipse = Math.min(Math.max(s.moonEclipse, 0), 1);
    gl.uniform3f(u('u_moon'), s.moonElevation, s.moonBearing * RAD, s.moonPhase * (1 - 0.9 * eclipse));
    gl.uniform1f(u('u_moonEclipse'), eclipse);
    gl.uniform1f(u('u_moonRad'), s.moonRadius);
    const c = s.clouds;
    gl.uniform1f(u('u_cover'), s.cloudCover);
    gl.uniform3f(u('u_high'), c.cirrus, c.cirrostratus, c.cirrocumulus);
    if (u('u_parhelia')) {
      const [red, width] = parheliaShape(s.sunElevation) as [number, number];
      const [lesser, greater] = parheliaAmounts(s, evo) as [number, number];
      gl.uniform4f(u('u_parhelia'), red, width, lesser, greater);
    }
    gl.uniform3f(u('u_mid'), c.altostratus, c.altocumulus, c.nimbostratus);
    gl.uniform4f(u('u_low'), c.stratus, c.stratocumulus, c.cumulus, c.cumulonimbus);
    // the sky is drawn dry (as the first terrain page); the rainbow reads the rain the weather has, with the sun up
    gl.uniform1f(u('u_rain'), 0);
    gl.uniform1f(u('u_bow'), s.snow === 0 && s.sunElevation > 0 ? s.rain : 0);
    gl.uniform1f(u('u_snow'), 0);
    gl.uniform2f(u('u_sunset'), 1, 1);
    const [sky, sea, limb] = sunShape(TRUE_SUN_DISC * s.sunMagnification) as [number, number, number];
    gl.uniform4f(u('u_sunLook'), sky, sea, 1, limb);
    gl.uniform1f(u('u_wind'), s.wind);
    gl.uniform1f(u('u_thunder'), s.thunder);
    gl.uniform1f(u('u_haze'), s.haze);
    gl.uniform1f(u('u_lent'), s.features.lenticular);
    gl.uniform4f(u('u_cbFeat'), s.features.anvil, s.features.velum, s.features.distance, s.features.softness);
    gl.uniform1f(u('u_anvilFed'), anvilFed ? 1 : 0);
    gl.uniform1f(u('u_windOff'), windOff);
    gl.uniform1f(u('u_evo'), evo);
    gl.uniform1f(u('u_headroom'), 1);
    const ce = s.celestial;
    // how many of the meteors are a shower's, fanning out from its radiant: a night keeps some 15 an hour of lone (sporadic) ones, and
    // every rate past that is a shower's, as only a shower brings one (its preset's radiant, or the Perseids' when none was chosen)
    const shower = ce.meteors / (ce.meteors + 15);
    const radiant = ce.radiant ?? PERSEUS; // right ascension, declination (radians): a place among the stars
    gl.uniform4f(u('u_sky'), ce.bortle, ce.milkyWay, ce.meteors, shower);
    // the radiant's direction in the celestial frame, taken to the horizon by the sky's matrix (rows east, up, north): it turns with the sky
    const ra = radiant[0] ?? 0;
    const dec = radiant[1] ?? 0;
    const q = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
    const H = s.horizon;
    const row = (i: number) =>
      (H[3 * i] ?? 0) * (q[0] ?? 0) + (H[3 * i + 1] ?? 0) * (q[1] ?? 0) + (H[3 * i + 2] ?? 0) * (q[2] ?? 0);
    gl.uniform2f(u('u_radiant'), Math.asin(Math.min(1, Math.max(-1, row(1)))), Math.atan2(row(0), row(2)));
    gl.uniformMatrix3fv(u('u_toEq'), false, H); // horizon -> equatorial: the columns are the rows' east, up, north
    gl.uniform1f(u('u_aurora'), ce.aurora);
    gl.uniform1f(u('u_auroraSteps'), auroraSteps);
    gl.uniform3f(u('u_seed'), s.streams[0], s.streams[1], 0);
    gl.uniform1f(u('u_contrails'), s.contrails);
    gl.uniform1f(u('u_rays'), rays);
    gl.uniform1f(u('u_probe'), probe ? 1 : 0);
  };

  return {
    noise,
    get ready() {
      return ready;
    },
    /** some program is still compiling (a picture taken now may be drawn with the full program, not the sky's own) */
    get pending(): boolean {
      return [...full, ...variants.values()].some((p) => !p.ready && p.b.state !== 'failed');
    },
    set auroraSteps(v: number) {
      auroraSteps = Math.max(4, Math.round(v));
    },
    get rays() {
      return rays;
    },
    set rays(v: number) {
      rays = Math.min(Math.max(v, 0), 1);
    },
    /** one frame of `s` seen from `camera`, w by h pixels, at `t` seconds; `windOff` and `evo` are the integrated wind and shape evolution; `into` is the framebuffer the draw lands in (null: the default one), `probe` a draw of the light cube, not the eye's view */
    render(
      w: number,
      h: number,
      t: number,
      s: SkyState,
      camera: View = DEFAULT_CAMERA,
      windOff = 0,
      evo = 0,
      into: WebGLFramebuffer | null = null,
      probe = false,
    ) {
      if (!ready) return;
      gl.viewport(0, 0, w, h);
      const p = pick(s);
      bind(p, t, s, windOff, evo, probe);
      const u = p.u;
      gl.uniform1f(u('u_aspect'), w / Math.max(1, h));
      gl.uniform3f(u('u_cam'), camera.yaw, camera.pitch, camera.fov);
      let mode = 0;
      if (rays > 0 && hasCloudStack(s.clouds) && cloudTarget(w, h, into)) {
        // the clouds first (mode 1), then the sky over them with the rays through them (mode 2)
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
        gl.viewport(0, 0, w, h);
        gl.uniform4f(u('u_frame'), 0, 0, w, h);
        gl.uniform1f(u('u_cloudMode'), 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, into);
        gl.viewport(0, 0, w, h);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, cloudTex);
        gl.activeTexture(gl.TEXTURE0);
        mode = 2;
      }
      gl.uniform4f(u('u_frame'), 0, 0, w, h);
      gl.uniform1f(u('u_cloudMode'), mode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
