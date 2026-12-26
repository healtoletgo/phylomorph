// The build: the home page and the design document. The home page checks that every demo it links to is there.
// Arising is built by itself (scripts/arising.ts). Every older demo is frozen: its last working build is committed
// under docs/phylomorph, and nothing here writes it.
//   node scripts/build.ts
import '../design/site.ts';
