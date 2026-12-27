/** the way each corner faces: its triangles', by their area */
export function facings(at: Float32Array, triangles: Uint16Array): Float32Array {
  const n = new Float32Array(at.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * (triangles[t + k] as number)) as [number, number, number];
    const u = [0, 1, 2].map((k) => (at[b + k] as number) - (at[a + k] as number)) as [number, number, number];
    const v = [0, 1, 2].map((k) => (at[c + k] as number) - (at[a + k] as number)) as [number, number, number];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const corner of [a, b, c])
      for (let k = 0; k < 3; k++) n[corner + k] = (n[corner + k] as number) + (cross[k] as number);
  }
  for (let i = 0; i < n.length; i += 3) {
    const long = Math.hypot(n[i] as number, n[i + 1] as number, n[i + 2] as number) || 1;
    for (let k = 0; k < 3; k++) n[i + k] = (n[i + k] as number) / long;
  }
  return n;
}
