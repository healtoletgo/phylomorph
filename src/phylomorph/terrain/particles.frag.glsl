// the first terrain page's PART_FS and SPL_FS: a streak (rain) or a soft disc (snow), a ring (splash), premultiplied.
uniform vec3 uTone;
uniform float uRainMode;
in vec2 vQ; in float vA; in float vS;
out vec4 o;
void main() {
#ifdef SPLASH
  float d = length(vQ) * 1.2; float a = smoothstep(0.16, 0.0, abs(d - 0.85)) * vA * 0.35; o = vec4(uTone * a, a);
#else
  float d = length(vQ);
  float a = uRainMode > 0.5 ? smoothstep(1.0, 0.2, abs(vQ.x)) : smoothstep(1.0, mix(0.35, 0.0, vS), d);
  a *= vA; o = vec4(uTone * a, a);
#endif
}
