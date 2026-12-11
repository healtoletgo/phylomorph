// A blade's light: the land's own (the sun and the sky's three colours, as land.frag.glsl), with the sun let through the blade from behind.
in vec3 vCol; in vec3 vN; in vec3 vP; in float vT; in float vF;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(-vP);
  float sun = max(dot(n, uSun), 0.0) + 0.5 * pow(max(dot(-v, uSun), 0.0), 3.0) * vT * vF; // and the sun through the blade, toward the eye
  sun *= cloudSun(vec3(uEyeXZ.x + vP.x, uEyeY + vP.y, uEyeXZ.y + vP.z)); // and what the clouds let through
  float sky = 0.5 + 0.5 * n.y, ao = mix(mix(0.4, 1.0, vT), 0.85, 1.0 - vF);
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 skyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, gndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, horCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = vCol * (uSunCol * 2.4 * sun * mix(mix(0.5, 1.0, vT), 1.0, 1.0 - vF) + mix(gndCol, skyCol, sky) * 0.9 * ao + horCol * 0.45 * fill);
  col = weathered(col, vP, vCol * FLASH * flashOf() * 4.0);
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
