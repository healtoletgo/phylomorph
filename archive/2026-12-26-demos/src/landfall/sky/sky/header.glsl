// The sky shader (the library's, ours): the uniforms, and how the textures are read. Parts follow in the order of shader.ts.
// highp is optional for fragment shaders in WebGL1. Without this guard the
// shader fails to compile outright on older mobile GPUs, and the sky silently
// disappears (available === false). Banding gets worse at mediump, but a
// degraded sky beats no sky.
precision highp float;
precision highp sampler2D;
out vec4 fragColor;
#define NOISEQ_FETCH(uv) texture(u_noiseQ, (uv))
#define TURRET_FETCH(uv) texture(u_turrets, (uv))
#define CLOUD_FETCH(uv) texture(u_clouds, (uv))

uniform sampler2D u_noiseQ;  // the same lattice, each texel's square of four in rgba (vnoiseHQ)
#ifdef FEAT_CB
uniform sampler2D u_turrets; // each turret's thrust, height, center and hashes this frame, worked out on the CPU (turretThrust, rowTurret)
#endif

uniform vec4  u_frame;     // the viewport being drawn: origin xy, size zw (pixels)
uniform float u_aspect;    // width / height of the picture this viewport stands for
uniform float u_time;      // seconds
uniform vec3  u_cam;       // yaw, pitch, fov (radians)
uniform vec2  u_sun;       // sun's elevation, azimuth (radians)
uniform vec3  u_moon;      // moon's elevation, azimuth (radians), and its light: the lit fraction of the disc, dimmed by the Earth's shadow
uniform float u_moonRad;  // the moon's angular radius, radians (from its distance)
uniform float u_moonEclipse; // how much of the moon's disc is in the Earth's umbra, 0..1
uniform float u_cover;     // 0..1 total occlusion (accumulated from the cloud-genus mix)
uniform vec3  u_high;      // amount of the ten cloud genera: cirrus Ci, cirrostratus Cs, cirrocumulus Cc
uniform vec4  u_parhelia;       // the parhelia now (parheliaShape, parheliaAmounts): the red's azimuth off the sun, the spectrum's width, how bright each is, the side of lesser azimuth and of greater
uniform vec3  u_mid;       //                                 altostratus As, altocumulus Ac, nimbostratus Ns
uniform vec4  u_low;       //                                 stratus St, stratocumulus Sc, cumulus Cu, cumulonimbus Cb
uniform float u_rain;      // 0..1 rain
uniform float u_bow;       // 0..1 rain, as the weather has it (the sky itself is drawn dry): the rainbow alone reads it
uniform float u_snow;      // 0..1 snow
uniform float u_wind;      // 0..1 wind
uniform float u_thunder;   // 0..1 thunder
uniform float u_haze;      // 0..1 haze
uniform float u_lent;      // 0..1 lenticular banks low over the horizon (features.lenticular)
uniform vec4  u_cbFeat;    // cumulonimbus companion forms: anvil, veil; the storm's distance; its softness
uniform float u_anvilFed;  // 1 when a turret feeds an anvil this frame, or has just let one go (feedsAnvil); 0, no plate anywhere
#define ANVIL_AMOUNT u_cbFeat.x
#define LENT_AMOUNT u_lent
uniform float u_windOff;   // wind's integrated offset (speed×dt accumulated on the CPU side)
uniform float u_evo;       // shape evolution's integrated offset (same idea)
uniform float u_headroom;  // display ceiling in multiples of SDR white. 1 = SDR
uniform vec4  u_sky;       // celestial: bortle, milkyWay, meteors/hr, the share of them a shower's (fanning from u_radiant)
uniform vec3  u_seed;      // the seed's streams: lightning, meteors
uniform vec2  u_radiant;   // meteor radiant in the horizon frame: elevation, azimuth (radians), from its place among the stars (renderer.ts)
uniform float u_snowRun;   // how far the snow has come along its way, integrated on the CPU (see snowVelocity)
uniform vec3 u_snowVel;    // and how fast it is coming now: a calm fall is 1 long
uniform vec2  u_sunset;    // sunset: the warmth of the band on the sun's side, the glow all round
uniform vec4  u_sunLook;   // the sun's disc and glare (sunShape): its core's falloff in the sky, and on the sea; the glare's strength; the limb the corona is measured from (radians)
uniform float u_auroraSteps; // how many altitude steps the aurora is marched in
uniform float u_aurora;    // 0..1 how much aurora is in the sky
uniform float u_contrails; // 0..1 how often a jet draws a trail
uniform float u_probe;     // 1 when this draws the light cube the land is lit by (the night's integrated starlight is added), 0 for the eye's view
uniform float u_rays;      // 0..1 crepuscular rays, in the split variant's composite
uniform float u_cloudMode; // 0 = one pass, 1 = the cloud stack alone, 2 = composite it from u_clouds
uniform sampler2D u_clouds; // the cloud stack drawn by mode 1: rgb = what it adds, a = what it lets through

// How much of the sky one pixel spans, the angle every footprint-dependent
// width in the cloud stack is taken from (the florets' octave, the folds'
// and the outline's fades). On screen that is the view's own: its fov over
// its height. In a sky cache's keyframe it is the texel's — its elevation
// step, or its azimuth step across the parallel where that is the wider —
// but never finer than the view the keyframe is built for: a keyframe
// denser than the screen would draw edges sharper than a pixel, and the
// composite's bilinear read of them, minifying with no mip, would alias
#define PX_ANGLE(d) (u_cam.z / u_frame.w)

// how many radians the default framing (fov 0.86) shows top to bottom, near
// the middle. The falling rain and snow were tuned in screen units at that
// framing; dividing by this re-expresses those scales per radian of view
const float FALL_REF = 0.88;
