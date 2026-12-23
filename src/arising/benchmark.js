import { Sky } from './arising.js';
import { advance } from './clock.js';

const dayMs = 86400000;
export function observe(sky, w, h, v) {
  return sky.observe(
    new Float64Array([w, h, v.yaw, v.pitch, v.fov, Date.parse(v.date) / dayMs, v.hour, v.latitude, v.brightness, 23]),
  );
}

/** @param {{signal?: AbortSignal, progress?: (row: number, rows: number) => void}} [run] only the Eye's benchmark stops early */
export async function benchmark(kind, runtime, canvas, view, run) {
  const renderer = runtime.target;
  switch (kind) {
    case 'lens':
      return (await import('./eye-test.js')).measure(runtime, canvas, view, run);
    case 'visibility':
      return (await import('./invisible-test.js')).measure(runtime, canvas, view);
    case 'terrain':
      return (await import('./mountain-test.js')).measure(runtime, canvas, view);
    case 'coast':
      return (await import('./coast-test.js')).compare(renderer, canvas);
    case 'day': {
      const r = await (await import('./day-test.js')).replay(renderer, canvas, observe, advance);
      return {
        ...r,
        summary: [
          `${r.steps} changes · ${r.rebuilds} galaxy rebuilds`,
          `Max channel difference ${r.maxError}`,
          `${r.source} median / p95 ms · ${r.medianMs.toFixed(3)} / ${r.p95Ms.toFixed(3)}`,
        ].join('\n'),
      };
    }
    case 'edits': {
      const sky = Sky.moons();
      try {
        const report = await (await import('./moon-replay.js')).replay(sky, renderer, canvas);
        return {
          ...report,
          summary: [
            `${report.rounds} edit sequences · ${report.pipelines} new pipelines`,
            `Max channel difference ${report.maxError}`,
            `${report.method} · median / p95 ms`,
            ...report.measurements.map(
              ({ count, draw }) =>
                `${count} ${count === 1 ? 'moon' : 'moons'}   ${draw.medianMs.toFixed(3)} / ${draw.p95Ms.toFixed(3)}`,
            ),
          ].join('\n'),
        };
      } finally {
        sky.free();
      }
    }
    case 'light': {
      const sky = new Sky();
      try {
        const test = await import('./replay.js');
        const report = await test.replay(sky, renderer, canvas, test.directShader(sky.code()));
        const { timings, ordinaryFrames: f, comparisons } = report;
        const stats = ({ draw }) => [draw.medianMs, draw.p95Ms].map((n) => n.toFixed(3)).join(' / ');
        return {
          ...report,
          summary: [
            `${timings.method} (median / p95 ms)`,
            `Generated ${stats(timings.generated)}`,
            `Direct ${stats(timings.direct)}`,
            `Max channel difference ${Math.max(...comparisons.map((c) => c.maxChannelError))}`,
            `${f.submissions} frames · ${f.idleSubmissions} idle draws`,
            `${f.pipelineBuilds} builds · ${f.readbacks} reads · ${f.liveAllocations} allocation change`,
          ].join('\n'),
        };
      } finally {
        sky.free();
      }
    }
    default:
      throw new Error('Unknown benchmark');
  }
}
