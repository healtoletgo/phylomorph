// A river's course as the water reads it away from the simulation's window (Landfall): its sections' places (x, z, the level its surface stands at above the sea, half its width) and depth,
// drawn as a ribbon (land.vert.glsl) along them.
uniform vec4 uRiv[24];
uniform float uRivD[24];
uniform int uRivN;
uniform int uStrip; // 1: drawing the river's ribbon (two vertices a section), not the rings
