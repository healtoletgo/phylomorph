// What the page keeps for a Diagnostics report: the formats the drawing chose, shader logs, errors and frame times.
// Read-only to the page: nothing here runs in the drawing path except a push of one number per frame.
declare const __COMMIT__: string;
export const commit = typeof __COMMIT__ === 'string' ? __COMMIT__ : 'unknown';

/** the formats chosen, set where they are chosen (gl.ts): name -> "internal format / type, min filter, mag filter" */
export const formats: Record<string, string> = {};
export const shaderLogs: string[] = [];
export const errors: string[] = [];
const frames: number[] = [];
let firstDraw: number | undefined;

/** one frame's CPU time, ms, drawn at performance.now() `end` */
export function frameTimed(ms: number, end: number): void {
  firstDraw ??= end;
  frames.push(ms);
  if (frames.length > 30) frames.shift();
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => {
    errors.push(`${e.message} (${e.filename ?? ''}:${e.lineno ?? 0})`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    errors.push(`unhandledrejection: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
  });
}

type Lines = [string, string | number][];
const fmt = (n: number): string => (Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : String(n));
const vec = (v: readonly number[]): string => v.map(fmt).join(' ');

function webgl(): Lines {
  const out: Lines = [];
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return [['version', 'no WebGL2']];
  out.push(['version', String(gl.getParameter(gl.VERSION))]);
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  out.push([
    'renderer',
    dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : `masked: ${gl.getParameter(gl.RENDERER)}`,
  ]);
  out.push([
    'vendor',
    dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : `masked: ${gl.getParameter(gl.VENDOR)}`,
  ]);
  for (const n of ['MAX_TEXTURE_SIZE', 'MAX_3D_TEXTURE_SIZE', 'MAX_DRAW_BUFFERS'] as const)
    out.push([n, String(gl.getParameter(gl[n]))]);
  for (const [sn, st] of [
    ['vertex', gl.VERTEX_SHADER],
    ['fragment', gl.FRAGMENT_SHADER],
  ] as const)
    for (const [pn, pt] of [
      ['highp', gl.HIGH_FLOAT],
      ['mediump', gl.MEDIUM_FLOAT],
    ] as const) {
      const p = gl.getShaderPrecisionFormat(st, pt);
      out.push([`precision ${sn} ${pn}`, p ? `range ${p.rangeMin}..${p.rangeMax}, precision ${p.precision}` : 'none']);
    }
  out.push(['extensions', (gl.getSupportedExtensions() ?? []).join(' ')]);
  for (const [k, v] of Object.entries(formats)) out.push([`format ${k}`, v]);
  // the probe: known values into the radiance buffer's format (RGBA16F, half float), read back as float
  try {
    const ext = gl.getExtension('EXT_color_buffer_float') as object | null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    out.push(['probe EXT_color_buffer_float', ext ? 'yes' : 'no']);
    out.push([
      'probe framebuffer complete',
      status === gl.FRAMEBUFFER_COMPLETE ? 'yes' : `no (0x${status.toString(16)})`,
    ]);
    for (const v of [1000, 70000]) {
      gl.clearColor(v, v / 2, v / 4, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const px = new Float32Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px);
      out.push([`probe write ${v}, ${v / 2}, ${v / 4}, 1 read`, `${vec([...px])} (gl error ${gl.getError()})`]);
    }
  } catch (e) {
    out.push(['probe', `failed: ${e instanceof Error ? e.message : String(e)}`]);
  }
  return out;
}

/** The report's text, computed when asked. `settings` are the page's own lines, given by the page. */
export function report(settings: Lines): string {
  const vv = window.visualViewport;
  const sorted = [...frames].sort((a, b) => a - b);
  const timing: Lines = sorted.length
    ? [
        ['frames', sorted.length],
        [
          'cpu ms min / median / max',
          vec([sorted[0] ?? 0, sorted[sorted.length >> 1] ?? 0, sorted[sorted.length - 1] ?? 0]),
        ],
        ['first draw ms after page start', firstDraw === undefined ? 'none' : fmt(firstDraw)],
      ]
    : [['frames', 'none drawn yet']];
  const groups: [string, Lines][] = [
    [
      'Page',
      [
        ['url', location.href],
        ['build', commit],
        ['time', new Date().toString()],
      ],
    ],
    [
      'Device',
      [
        ['user agent', navigator.userAgent],
        ['screen', `${screen.width}x${screen.height}`],
        ['inner size', `${innerWidth}x${innerHeight}`],
        ['devicePixelRatio', devicePixelRatio],
        [
          'visual viewport',
          vv
            ? `${fmt(vv.width)}x${fmt(vv.height)} scale ${fmt(vv.scale)} at ${fmt(vv.offsetLeft)},${fmt(vv.offsetTop)}`
            : 'none',
        ],
      ],
    ],
    ['WebGL', webgl()],
    [
      'Shaders',
      shaderLogs.length ? shaderLogs.map((l, i): [string, string] => [`log ${i + 1}`, l]) : [['logs', 'none']],
    ],
    ['Settings', settings],
    ['Timing', timing],
    ['Errors', errors.length ? errors.map((l, i): [string, string] => [`error ${i + 1}`, l]) : [['errors', 'none']]],
  ];
  return groups.map(([g, ls]) => `${g}\n${ls.map(([k, v]) => `${k}: ${v}`).join('\n')}`).join('\n\n');
}

/** The Diagnostics button (top right of the page) and its panel; the text is made only when the panel opens. */
export function diagnosticsButton(settings: () => Lines): void {
  const css = document.createElement('style');
  css.textContent = `
#diag-btn{position:fixed;top:8px;right:8px;z-index:100;width:44px;height:44px;border-radius:22px;border:1px solid #0004;background:#fffd;color:#222;font:600 20px/1 system-ui;cursor:pointer;padding:0}
#diag-panel{position:fixed;inset:8px;z-index:99;display:none;flex-direction:column;gap:8px;padding:12px;padding-top:60px;background:#fff;color:#111;border:1px solid #0004;border-radius:10px;font:14px system-ui}
#diag-panel.open{display:flex}
#diag-panel h2{margin:0;font-size:1rem;position:absolute;top:18px;left:14px}
#diag-panel .bar{position:absolute;top:8px;right:62px;display:flex;gap:8px;align-items:center}
#diag-panel button{color:#111;min-width:44px;min-height:44px;font:inherit;border-radius:8px;border:1px solid #0004;background:#fff;cursor:pointer;padding:0 14px}
#diag-text{background:#f4f4f4;color:#111;border:1px solid #0003;flex:1;width:100%;box-sizing:border-box;font:12px/1.35 ui-monospace,monospace;white-space:pre;overflow:auto;resize:none}`;
  document.head.append(css);
  const btn = document.createElement('button');
  btn.id = 'diag-btn';
  btn.type = 'button';
  btn.textContent = 'i';
  btn.setAttribute('aria-label', 'Diagnostics');
  btn.title = 'Diagnostics';
  const panel = document.createElement('div');
  panel.id = 'diag-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Diagnostics');
  panel.innerHTML =
    '<h2>Diagnostics</h2><div class="bar"><span id="diag-done" role="status"></span><button type="button" id="diag-copy">Copy</button><button type="button" id="diag-x" aria-label="Close">×</button></div><textarea id="diag-text" readonly spellcheck="false"></textarea>';
  document.body.append(btn, panel);
  const text = panel.querySelector('textarea') as HTMLTextAreaElement;
  const done = panel.querySelector('#diag-done') as HTMLElement;
  const toggle = (): void => {
    const open = !panel.classList.contains('open');
    panel.classList.toggle('open', open);
    if (open) {
      done.textContent = '';
      text.value = report(settings());
    }
  };
  btn.addEventListener('click', toggle);
  panel.querySelector('#diag-x')?.addEventListener('click', toggle);
  panel.querySelector('#diag-copy')?.addEventListener('click', async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text.value);
      ok = true;
    } catch {
      text.focus();
      text.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }
    done.textContent = ok ? 'Copied' : 'Select the text and copy';
    if (ok) setTimeout(() => (done.textContent = ''), 1500);
  });
}
