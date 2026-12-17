// Bedrock's page: the canvas, the drag that turns the head, and the messages. Rust (crates/bedrock) draws.
import init, { Bedrock } from './bedrock.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const messages = document.getElementById('messages') as HTMLElement;

function show(text: string): void {
  // biome-ignore lint/suspicious/noConsole: the page shows it too; the console keeps it for the copied report
  console.error(text);
  messages.textContent += `${text}\n`;
}

function size(): { w: number; h: number } {
  const dpr = window.devicePixelRatio || 1;
  return {
    w: Math.max(1, Math.round(canvas.clientWidth * dpr)),
    h: Math.max(1, Math.round(canvas.clientHeight * dpr)),
  };
}

async function start(): Promise<void> {
  if (!('gpu' in navigator)) {
    throw new Error('This browser has no WebGPU, which Bedrock needs. Try a current Chrome, Edge or Safari.');
  }
  await init();
  const s = size();
  canvas.width = s.w;
  canvas.height = s.h;
  const bedrock = await Bedrock.create(canvas, show);

  // The head turns with the drag; the spot held stays under the finger (the view is 60 degrees tall).
  let yaw = 0;
  let pitch = 0.12;
  const fov = (60 * Math.PI) / 180;
  let held: { id: number; x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const perPixel = fov / canvas.clientHeight;
    yaw -= (e.clientX - held.x) * perPixel;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - held.y) * perPixel));
    held.x = e.clientX;
    held.y = e.clientY;
  });
  const release = (e: PointerEvent) => {
    if (held && e.pointerId === held.id) held = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const draw = (ms: number) => {
    const n = size();
    if (n.w !== canvas.width || n.h !== canvas.height) {
      canvas.width = n.w;
      canvas.height = n.h;
      bedrock.resize(n.w, n.h);
    }
    bedrock.frame(ms / 1000, yaw, pitch);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

start().catch((e: unknown) => {
  show(e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e));
});
