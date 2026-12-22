// The runtime page's live boxes. Each runs a small graph from the real kernel (Example, in
// crates/arising/src/example.rs): the processor's picture comes from Example.pixel, the graphics
// chip's from the kernel's own program, drawn by Arising's renderer. Loaded by page.js when a
// box first scrolls into view. Every failure is shown in its box, in words.
const KERNEL = 'KERNEL/';
let kernel;
const load = async () => {
  const m = await import(`${KERNEL}arising.js`);
  await m.default();
  return m;
};
const draws = () => import(`${KERNEL}draw.js`);
const $ = (box, k) => box.querySelector(`[data-k="${k}"]`);
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const out = (box, html) => {
  box.querySelector('.live-out').innerHTML = html;
};
function fail(box, error, doing) {
  console.error(error);
  const el = box.querySelector('.live-out');
  el.classList.add('bad');
  el.innerHTML = `<p><b>${esc(doing)} failed.</b> ${esc(error?.message ?? error)}</p>`;
}

export async function start(box) {
  try {
    kernel ??= load();
    const m = await kernel;
    await KINDS[box.dataset.example](box, m);
  } catch (error) {
    fail(box, error, 'Starting this example');
  }
}

// One drawing a frame at most: a slider that moves faster than the pictures drops the frames in between.
function frames(box, work) {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      try {
        work();
      } catch (error) {
        fail(box, error, 'Drawing this example');
      }
    });
  };
}

function paint(canvas, example) {
  const { width, height } = canvas;
  const image = new ImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = example.pixel(x + 0.5, y + 0.5, 0);
      const i = (y * width + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  canvas.getContext('2d').putImageData(image, 0, 0);
  return image.data;
}

// The chip's picture, or a note saying why there is none. Returns the renderer or null.
async function chip(box, canvas, example) {
  if (!navigator.gpu) {
    canvas.replaceWith(Object.assign(document.createElement('p'), {
      className: 'live-note',
      textContent: 'This browser has no WebGPU, so only the processor’s picture is shown.',
    }));
    return null;
  }
  const { createDraw } = await draws();
  return createDraw(canvas, example.code(), new Float32Array(example.uniforms()), (error, doing) =>
    fail(box, error, doing ?? 'The graphics chip'),
  );
}

const rad = (d) => (d * Math.PI) / 180;
// The glow's three inputs: the Sun's direction, where the Eye looks (x, y, focal length), cloud cover.
function inputs(box, w, h) {
  const v = (k) => Number($(box, k)?.value ?? 0);
  const el = rad(v('el'));
  return new Float32Array([0, Math.sin(el), Math.cos(el), 0, w / 2 - v('look'), h / 2, 120, 0, v('clouds') / 100, 0, 0, 0]);
}
function label(box) {
  for (const input of box.querySelectorAll('input[type=range]')) {
    const o = input.nextElementSibling;
    o.textContent = input.dataset.k === 'el' ? `${input.value}°` : input.dataset.k === 'clouds' ? `${input.value}%` : input.value;
  }
}
const vec = (u, i) => (u[i * 4 + 1] === 0 && u[i * 4 + 2] === 0 ? +u[i * 4].toFixed(3) : `(${[0, 1, 2].map((j) => +u[i * 4 + j].toFixed(2)).join(', ')})`);
const NAMES = { sun: 'the Sun’s direction', centre: 'where the Eye looks', clouds: 'cloud cover', height: 'the Sun’s height', strength: 'the strength' };

const KINDS = {
  async meadow(box, m) {
    const canvas = $(box, 'cpu');
    const show = frames(box, () => {
      const fixed = $(box, 'fixed').checked;
      const e = fixed ? m.Example.meadow(true) : m.Example.meadow(false);
      try {
        paint(canvas, e);
        const [kept, , , pixel] = e.stats();
        const code = e.code();
        $(box, 'code').textContent = code.slice(code.indexOf('fn evaluate'), code.indexOf('@fragment')).trim();
        out(box, `<p>${fixed ? 'Every step was worked out while it was built.' : 'The shade differs across the meadow, so the steps wait for each pixel.'} Steps kept: <b>${kept}</b>. Steps left to do for every pixel: <b>${pixel}</b>.</p>`);
      } finally {
        e.free();
      }
    });
    $(box, 'fixed').addEventListener('change', show);
    show();
  },

  async glow(box, m) {
    const e = m.Example.glow();
    const cpu = $(box, 'cpu');
    const { width: w, height: h } = cpu;
    e.update(inputs(box, w, h));
    const gpu = await chip(box, $(box, 'gpu'), e);
    const graph = box.previousElementSibling?.querySelector('svg');
    let before = e.stats()[2];
    let slots = e.uniforms();
    let first = true;
    const light = (names) => {
      if (!graph) return;
      for (const g of graph.querySelectorAll('[data-step]')) g.classList.toggle('lit', names.includes(g.dataset.step));
    };
    const show = frames(box, () => {
      label(box);
      e.update(inputs(box, w, h));
      const [kept, dropped, total, pixel] = e.stats();
      const redone = total - before;
      before = total;
      const now = e.uniforms();
      const sent = [];
      for (let i = 0; i < now.length / 4; i++) {
        const moved = first || [0, 1, 2, 3].some((j) => now[i * 4 + j] !== slots[i * 4 + j]);
        sent.push(`slot ${i}: ${vec(now, i)} ${moved ? '<b>sent</b>' : '<span class="kept">kept</span>'}`);
      }
      slots = now;
      const changed = e.changed().filter((n) => NAMES[n]);
      light(first ? [] : e.changed());
      paint(cpu, e);
      const drew = gpu ? gpu.draw(new Float32Array(now)) : null;
      out(box, `<table><tbody>
<tr><th>Whole-picture steps redone</th><td><b>${first ? total : redone}</b>${changed.length && !first ? ` (changed: ${changed.map((n) => NAMES[n]).join(', ')})` : ''}</td></tr>
<tr><th>Sent to the graphics chip</th><td>${sent.join('<br>')}</td></tr>
<tr><th>Pixel steps</th><td>${pixel} for each of ${(w * h).toLocaleString('en')} pixels, by the chip${gpu ? (drew ? ' (drawn again)' : ' (not asked: nothing changed)') : ''}</td></tr>
<tr><th>Compiling kept</th><td>${kept} steps, and dropped ${dropped}: ${e.dropped().map((n) => NAMES[n] ?? n).join(', ') || 'none'}</td></tr>
</tbody></table>`);
      first = false;
    });
    for (const input of box.querySelectorAll('input')) input.addEventListener('input', show);
    show();
  },

  async night(box, m) {
    const e = m.Example.night();
    const cpu = $(box, 'cpu');
    const show = frames(box, () => {
      label(box);
      e.update(inputs(box, cpu.width, cpu.height));
      paint(cpu, e);
      const pixel = e.stats()[3];
      const skipped = e.skipped();
      out(box, `<p>${skipped ? 'The Sun is more than about 11° below the horizon, so the test is false.' : 'The Sun is high enough, so the test is true.'} Each pixel does <b>${pixel - skipped}</b> of its ${pixel} steps${skipped ? `, and skips ${skipped}` : ''}.</p>`);
    });
    for (const input of box.querySelectorAll('input')) input.addEventListener('input', show);
    show();
  },

  async agree(box, m) {
    const e = m.Example.glow();
    const cpu = $(box, 'cpu');
    const { width: w, height: h } = cpu;
    e.update(inputs(box, w, h));
    const gpu = await chip(box, $(box, 'gpu'), e);
    const button = $(box, 'compare');
    const show = frames(box, () => {
      label(box);
      e.update(inputs(box, w, h));
      paint(cpu, e);
      gpu?.draw(new Float32Array(e.uniforms()));
      out(box, gpu ? '<p>Press the button to compare the two pictures, pixel by pixel.</p>' : '<p>There is no graphics chip to compare with in this browser.</p>');
    });
    for (const input of box.querySelectorAll('input')) input.addEventListener('input', show);
    button.disabled = !gpu;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const mine = paint(cpu, e);
        const theirs = await gpu.pixels(new Float32Array(e.uniforms()), w, h);
        let largest = 0;
        let differ = 0;
        for (let i = 0; i < mine.length; i += 4) {
          const d = Math.max(...[0, 1, 2].map((j) => Math.abs(mine[i + j] - theirs[i + j])));
          largest = Math.max(largest, d);
          if (d) differ++;
        }
        box.querySelector('.live-out').classList.toggle('bad', largest > 1);
        out(box, `<p>Largest difference in any colour: <b>${largest}</b> step${largest === 1 ? '' : 's'} in 255. Pixels that differ at all: <b>${differ.toLocaleString('en')}</b> of ${(w * h).toLocaleString('en')}. ${largest <= 1 ? 'Within the test’s limit of one step.' : 'Outside the test’s limit of one step.'}</p>`);
      } catch (error) {
        fail(box, error, 'Comparing the pictures');
      } finally {
        button.disabled = false;
      }
    });
    show();
  },
};
