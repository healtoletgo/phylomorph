// Regenerate from the repository root:
// node meta/history/2026-12-19-day/orbit-reference.mjs > meta/history/2026-12-19-day/orbit.csv
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const revision = 'c3f410f8';
const temp = mkdtempSync(join(tmpdir(), 'arising-orbit-'));
try {
  const archive = execFileSync('git', [
    'archive', revision, 'src/bedrock/air.ts', 'src/landfall/sky',
  ]);
  execFileSync('tar', ['-x', '-C', temp], { input: archive });
  const fromReference = (path) => import(pathToFileURL(join(temp, 'src', path)).href);
  const { airOf } = await fromReference('bedrock/air.ts');
  const { dayNumber, heaven } = await fromReference('landfall/sky/when.ts');
  const { CORE_GAIN } = await fromReference('landfall/sky/sky/celestial.ts');
  const cases = [
    ['j2000', '2000-01-01', 12, 0],
    ['dawn', '2026-06-21', 4.6, 40],
    ['noon', '2026-06-21', 12, 40],
    ['twilight', '2026-06-21', 20.25, 40],
    ['midnight', '2026-06-21', 0, 40],
    ['before-rollover', '2026-06-21', 23 + 59 / 60, 40],
    ['after-rollover', '2026-06-22', 1 / 60, 40],
    ['december', '2026-12-21', 12, 40],
    ['lunar-horizon', '2026-06-21', 11.67, 40],
    ['partial-eclipse', '2025-03-14', 6.1, -20],
    ['total-eclipse', '2025-03-14', 6.95, 65],
    ['north-pole', '2026-06-21', 19, 90],
    ['south-pole', '2026-12-21', 0, -90],
    ['pre-epoch', '1951-01-01', 0, -37],
    ['new-year', '2026-12-31', 23 + 59 / 60, 40],
    ['new-year-rollover', '2027-01-01', 1 / 60, 40],
    ['future', '2099-01-01', 12.789, 37],
  ];
  console.log([
    'case', 'date', 'unix_days', 'hour', 'latitude', 'sun_e', 'sun_u', 'sun_n', 'moon_e',
    'moon_u', 'moon_n', 'sun_radius_rad', 'moon_radius_rad', 'phase', 'umbra', 'moon_visible',
    'sun_core', 'eq_e_x', 'eq_e_y', 'eq_e_z', 'eq_u_x', 'eq_u_y', 'eq_u_z',
    'eq_n_x', 'eq_n_y', 'eq_n_z',
  ].join(','));
  for (const [name, date, time, lat] of cases) {
    const { rows } = airOf({ date, time, lat });
    const { moon } = heaven(date, time, lat);
    // The sun's analytic core reaches unity at this angular radius.
    const core = rows[19];
    console.log([
      name, date, dayNumber(date), time, lat, ...rows.slice(16, 19), ...rows.slice(20, 23),
      Math.sqrt(Math.log(CORE_GAIN) / core), rows[23], moon.phase, moon.eclipse, rows[24],
      core, ...rows.slice(28, 31), ...rows.slice(32, 35), ...rows.slice(36, 39),
    ].join(','));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
