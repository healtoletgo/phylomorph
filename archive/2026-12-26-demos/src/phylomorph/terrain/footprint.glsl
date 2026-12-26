// footprint(xz): the pixel's footprint on the ground, metres, from the place it shows. length(fwidth(xz)) is length(|dFdx| + |dFdy|): the pixel's two steps taken as one box, the larger of its widths
// along each axis, so a grazing view counts the long way. Fragment stage only (a vertex has no derivatives; its cell is the mesh's, `cell`). Its CPU twin is `footprintAt(r, pxAngle)` in math.ts.
float footprint(vec2 xz) { return length(fwidth(xz)); }
