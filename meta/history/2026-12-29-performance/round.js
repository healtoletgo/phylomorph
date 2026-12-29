const frame = () => new Promise((f) => requestAnimationFrame(f));
for (let i = 0; i < 300 && !window.arisingRuntime?.apart?.(); i++) await new Promise((r) => setTimeout(r, 50));
const r = window.arisingRuntime, t = r.apart(), from = performance.now(), out = {}; let n = 0;
for (; !t.round() && performance.now() - from < 12000; n++) await frame();
out.round = [Math.round(performance.now() - from), n];
const v = r.opening; for (; !(t.sharp?.() ?? true) && performance.now() - from < 12000; ) await frame();
await new Promise((f) => setTimeout(f, 2500)); out.report = t.report(); return out;
