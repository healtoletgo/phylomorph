// A river's course as the water reads it away from the simulation's window (Landfall): its sections' places (x, z, the level its surface stands at above the sea, half its width) and depth,
// drawn as a ribbon (land.vert.glsl) along them.
uniform highp sampler2D uRivT; // the river's trench (its own texture, levels.ts): row 0 each vertex's x, z, width, depth; row 1 its level (the ground's, running down the course), radius
uniform int uRivN;
uniform int uStrip; // 1: drawing the river's ribbon (two vertices a section), not the rings
