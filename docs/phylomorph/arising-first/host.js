import {
  createOwners,
  poseThing
} from "./chunk-6SQBLJ76.js";
import {
  DaySky,
  __wbg_init,
  angles,
  bellstone_estuary_default,
  body,
  createDraw,
  ease,
  keys,
  outOfSight,
  readLayout,
  sunAngles,
  terrainLayout,
  unitDirection,
  validate,
  validatePatch
} from "./chunk-FDUFX2RY.js";
import {
  VIEW,
  boundedTilt,
  clamp,
  comfortable,
  detailField,
  direction,
  expansive,
  focal,
  lenses,
  maxField,
  nameNow,
  project,
  renamed,
  viewOf,
  windowField,
  wrap,
  zoom
} from "./chunk-76DNJUL3.js";
import {
  AIR,
  clockOf
} from "./chunk-Z4X65KNJ.js";
import {
  kindOf,
  lengthOf
} from "./chunk-22VXUAN2.js";
import "./chunk-775O4PGK.js";
import {
  answerTo,
  answered,
  happened,
  message,
  messages,
  onMessage,
  removeRefused,
  reported,
  said,
  status,
  storyOf,
  waitFor
} from "./chunk-4IKX3TAF.js";

// src/arising/pressure.js
var TOLERANCE = 0.1;
var MAX_LOAD = 200;
var K = Math.log(MAX_LOAD / TOLERANCE);
var SETTLING = [0.25, 2, 8];
var THICKNESS = [2.5, 1.5, 1];
var DIAMETER = 42;
var BUDGET_MS = 1e3 / 60;
var STOPS = [
  [0, [80, 184, 115]],
  [50, [230, 197, 55]],
  [75, [240, 138, 60]],
  [100, [231, 70, 58]],
  [150, [176, 79, 208]],
  [200, [118, 42, 196]]
];
var toLinear = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
var fromLinear = (c) => {
  const v = c <= 31308e-7 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return clamp(Math.round(v * 255), 0, 255);
};
function toLab([r, g, b]) {
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ].map(fromLinear);
}
var LABS = STOPS.map(([at, rgb]) => [at, toLab(rgb)]);
function loadPercent(workMs) {
  if (!Number.isFinite(workMs) || workMs < 0)
    throw new RangeError(`Frame work must be a finite number of ms >= 0, got ${workMs}.`);
  return 100 * workMs / BUDGET_MS;
}
var displayTarget = (raw) => clamp(raw, 0, MAX_LOAD);
function smoothedLoad(anchor, target, anchorTime, settling, now) {
  const average = target + (anchor - target) * Math.exp(-K * Math.max(0, now - anchorTime) / settling);
  return Math.abs(average - target) <= TOLERANCE * (1 + 1e-9) ? target : average;
}
function convergenceDeadline(anchor, target, anchorTime, settling) {
  const delta = Math.abs(anchor - target);
  return delta <= TOLERANCE ? anchorTime : anchorTime + settling * Math.log(delta / TOLERANCE) / K;
}
var BANDS = (() => {
  let outer = DIAMETER / 2;
  return THICKNESS.map((width) => {
    const radius = outer - width / 2;
    outer -= width;
    return { radius, width };
  });
})();
function arcPath(side, radius, load) {
  if (!(load > 0)) return "";
  const c = DIAMETER / 2;
  const r = radius;
  const f = (v) => Number(v.toFixed(3));
  const sign = side === "cpu" ? -1 : 1;
  let x = c;
  let y = c - r;
  if (load < 100) {
    const theta = Math.PI * (load / 100);
    x = c + sign * r * Math.sin(theta);
    y = c + r * Math.cos(theta);
  }
  return `M${f(c)} ${f(c + r)}A${f(r)} ${f(r)} 0 0 ${side === "cpu" ? 1 : 0} ${f(x)} ${f(y)}`;
}
function loadColor(load) {
  const last = STOPS.length - 1;
  if (!(load > 0)) return hexOf(STOPS[0][1]);
  if (load >= STOPS[last][0]) return hexOf(STOPS[last][1]);
  let i = 1;
  while (load > STOPS[i][0]) i++;
  const [a0, lab0] = LABS[i - 1];
  const [a1, lab1] = LABS[i];
  const t = (load - a0) / (a1 - a0);
  if (t === 1) return hexOf(STOPS[i][1]);
  return hexOf(fromLab([0, 1, 2].map((k) => lab0[k] + t * (lab1[k] - lab0[k]))));
}
var hexOf = (rgb) => `#${Array.from(rgb, (v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
function representation(loads) {
  return loads.map((load, i) => {
    const band = BANDS[i % 3];
    if (load === null) return { d: "", stroke: "", width: band.width };
    return {
      d: arcPath(i < 3 ? "cpu" : "gpu", band.radius, load),
      stroke: loadColor(load),
      width: band.width
    };
  });
}
function formatNumbers(snapshot, flight) {
  if (!Array.isArray(snapshot) || snapshot.length !== 2)
    throw new TypeError(`Pressure numbers need a snapshot of [cpu, gpu], got ${JSON.stringify(snapshot)}.`);
  const row = (name, side) => side ? `${name} ${side.loads.map((load, i) => `${Math.round(load)}% ${["fast", "medium", "slow"][i]}`).join(" \xB7 ")} \xB7 ${side.ms.toFixed(2)} ms` : `${name} not measured`;
  const rows = [row("CPU", snapshot[0]), row("GPU", snapshot[1])];
  if (flight !== null) rows.push(`${flight} in flight`);
  return rows.join("\n");
}
function createPressure({ clock, request, paint, visible = () => true }) {
  const side = () => ({ target: 0, anchors: [0, 0, 0], time: -1, deadline: 0, ms: null });
  const sides = [side(), side()];
  let cancel = null;
  let last = "";
  let dirty = true;
  function values(s, now) {
    return s.time >= 0 ? s.anchors.map((a, i) => now >= s.deadline ? s.target : smoothedLoad(a, s.target, s.time, SETTLING[i], now)) : [null, null, null];
  }
  function render() {
    if (!dirty || !visible()) return;
    const now = clock();
    const arcs = representation([...values(sides[0], now), ...values(sides[1], now)]);
    dirty = false;
    const key = arcs.map((a) => a.d + a.stroke).join("|");
    if (key !== last) {
      last = key;
      paint(arcs);
    }
  }
  function converged(now) {
    return sides.every((s) => now >= s.deadline);
  }
  function tick() {
    cancel = null;
    dirty = true;
    render();
    if (!converged(clock())) wake();
  }
  function wake() {
    if (cancel || !visible() || converged(clock())) return;
    cancel = request(tick);
  }
  function measure(processor, raw) {
    if (!Number.isFinite(raw) || raw < 0)
      throw new RangeError(`Frame pressure must be a finite percent >= 0, got ${raw}.`);
    sides[processor].ms = raw * BUDGET_MS / 100;
    return apply(processor, raw);
  }
  function apply(processor, raw) {
    const s = sides[processor];
    const target = displayTarget(raw);
    const now = clock();
    if (s.time >= 0 && target === s.target) return false;
    if (s.time >= 0)
      s.anchors = s.anchors.map(
        (a, i) => now >= s.deadline ? s.target : smoothedLoad(a, s.target, s.time, SETTLING[i], now)
      );
    else s.anchors = [target, target, target];
    s.target = target;
    s.time = now;
    s.deadline = Math.max(...s.anchors.map((a, i) => convergenceDeadline(a, target, now, SETTLING[i])));
    dirty = true;
    render();
    wake();
    return true;
  }
  return {
    measure,
    /** A measurement is no longer current. Leave that side blank until a fresh sample arrives. */
    clear(processor) {
      sides[processor] = side();
      dirty = true;
      render();
    },
    /** The scene went idle: pressure settles to zero (only on a side that has been measured). */
    idle() {
      for (const [i, s] of sides.entries()) if (s.time >= 0) apply(i, 0);
    },
    /** The ring became visible again: show where it is now, and carry on if it is still moving. */
    resume() {
      dirty = true;
      render();
      wake();
    },
    /** Hidden or unmounted: release the callback. State is kept. */
    suspend() {
      cancel?.();
      cancel = null;
    },
    /** The smoothed percents [fast, medium, slow] and the latest measured ms of each processor; null until measured. */
    snapshot() {
      const now = clock();
      return sides.map((s) => s.time >= 0 ? { loads: values(s, now), ms: s.ms } : null);
    },
    /** Test and diagnostics. */
    get pending() {
      return cancel !== null;
    }
  };
}
var NS = "http://www.w3.org/2000/svg";
function mountRing(button) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${DIAMETER} ${DIAMETER}`);
  svg.setAttribute("width", String(DIAMETER));
  svg.setAttribute("height", String(DIAMETER));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("frame-pressure");
  const paths = THICKNESS.concat(THICKNESS).map(() => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke-linecap", "butt");
    path.setAttribute("display", "none");
    svg.append(path);
    return path;
  });
  button.append(svg);
  return {
    paint(arcs) {
      arcs.forEach((arc, i) => {
        const path = paths[i];
        if (arc.d === "") {
          if (path.getAttribute("display") !== "none") path.setAttribute("display", "none");
          return;
        }
        if (path.getAttribute("d") !== arc.d) path.setAttribute("d", arc.d);
        if (path.getAttribute("stroke") !== arc.stroke) path.setAttribute("stroke", arc.stroke);
        if (path.getAttribute("stroke-width") !== String(arc.width))
          path.setAttribute("stroke-width", String(arc.width));
        if (path.hasAttribute("display")) path.removeAttribute("display");
      });
    },
    unmount: () => svg.remove()
  };
}

// src/arising/monitor.js
function monitor(button, panel, readout) {
  const ring = mountRing(button);
  const pressure = createPressure({
    clock: () => performance.now() / 1e3,
    request: (callback) => {
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    },
    paint: ring.paint,
    visible: () => !document.hidden
  });
  let stage = "";
  let startup = null;
  let since = performance.now();
  let flight = 0;
  let preparing = null;
  let lastTick = 0;
  let timer = 0;
  const sampled = [0, 0];
  function refresh() {
    const now = performance.now();
    const frameLate = flight && now - since >= 1e3;
    const waiting = stage || (frameLate ? "Waiting for frame" : preparing ? "Preparing scene layers" : "");
    const seconds = (now - (stage || frameLate ? since : preparing)) / 1e3;
    for (const [i, at] of sampled.entries()) {
      if (at && now - at >= 1e3) {
        if (stage || flight || sampled[1 - i] > now - 1e3) pressure.clear(i);
        sampled[i] = 0;
      }
    }
    const label = waiting && seconds >= 1 ? `${Math.floor(seconds)}s` : "";
    if (startup && label && !startup.childElementCount) {
      const progress = `${stage}\u2026 ${Math.floor(seconds)} s`;
      if (startup.textContent !== progress) startup.textContent = progress;
    }
    if (label !== (button.dataset.wait ?? "")) {
      if (label) button.dataset.wait = label;
      else delete button.dataset.wait;
    }
    if (!panel.hidden) {
      const text = formatNumbers(pressure.snapshot(), stage && !startup ? null : flight);
      const detail = waiting ? `
${waiting} \xB7 ${seconds.toFixed(1)} s` : "";
      if (readout.textContent !== text + detail) readout.textContent = text + detail;
    }
    const active = !document.hidden && (stage || preparing || flight || sampled.some(Boolean) || !panel.hidden && pressure.pending);
    if (active && !timer) {
      lastTick = now;
      timer = window.setInterval(() => {
        const elapsed = performance.now() - lastTick;
        lastTick += elapsed;
        if (!document.hidden && elapsed > 1250)
          message(
            `The page took ${(elapsed / 1e3).toFixed(1)} s between monitor updates during ${stage || (preparing ? "scene preparation" : "rendering")}.`
          );
        refresh();
      }, 250);
    }
    if (!active && timer) {
      clearInterval(timer);
      timer = 0;
    }
  }
  new MutationObserver(refresh).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pressure.suspend();
    else pressure.resume();
    refresh();
  });
  return {
    pressure,
    stage(name, line = null) {
      startup = line;
      stage = name;
      since = performance.now();
      refresh();
    },
    preparing(active) {
      preparing = active ? performance.now() : null;
      refresh();
    },
    frames(count) {
      if (!stage && (!flight || count < flight)) since = performance.now();
      flight = count;
      if (!timer || button.dataset.wait) refresh();
    },
    sample(side, ms) {
      sampled[side] = performance.now();
      pressure.measure(side, loadPercent(ms));
      if (!timer) refresh();
    }
  };
}

// src/arising/instruments.js
function el(id) {
  const element2 = document.getElementById(id);
  if (!element2) throw new Error(`Missing control #${id}`);
  return (
    /** @type {ArisingControls[K]} */
    element2
  );
}
function instruments(canvas2) {
  const root = document.body;
  const docked = matchMedia("(orientation: landscape) and (min-width: 940px) and (min-height: 520px)");
  const compact = () => !docked.matches;
  const panels = [
    { name: "forms", panel: el("forms"), button: el("forms-toggle"), dismiss: el("forms-close") },
    { name: "orient", panel: el("orient"), button: el("orient-toggle"), dismiss: null },
    { name: "thoughts", panel: el("thoughts"), button: el("thoughts-toggle"), dismiss: el("thoughts-close") }
  ];
  const line = (
    /** @type {HTMLFormElement} */
    document.getElementById("say")
  );
  const written = (
    /** @type {HTMLTextAreaElement} */
    line.querySelector("textarea")
  );
  const visibility = el("visibility");
  const still = el("still");
  const momentum = el("momentum");
  const settings = [still, momentum, el("contrast"), el("large"), visibility];
  let timer = 0, waking = false;
  const saying = () => root.classList.contains("say-open");
  function wake() {
    root.classList.remove("asleep");
    clearTimeout(timer);
    if (visibility.value !== "always" && !saying() && panels.every(({ panel }) => panel.hidden))
      timer = window.setTimeout(() => root.classList.add("asleep"), 4800);
  }
  function configure() {
    for (const field of settings) {
      if (field instanceof HTMLInputElement) root.classList.toggle(field.id, field.checked);
    }
    root.classList.toggle("immersive", visibility.value === "immersive");
    momentum.disabled = still.checked;
    wake();
  }
  still.checked = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const field of settings) {
    const key = `arising.settings.${field.id}`;
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        if (field instanceof HTMLSelectElement) field.value = saved;
        else field.checked = saved === "true";
      }
    } catch (error) {
      message(`Could not read the saved setting "${field.id}". ${String(error)}. Using its default.`);
    }
    field.onchange = () => {
      configure();
      try {
        localStorage.setItem(key, field instanceof HTMLSelectElement ? field.value : String(field.checked));
      } catch (error) {
        field.title = "Preference applies only until reload.";
        message(`Could not save the setting "${field.id}". ${String(error)}. ${field.title}`);
      }
    };
  }
  configure();
  function set(item, visible) {
    item.panel.hidden = !visible;
    item.button.setAttribute("aria-expanded", String(visible));
    root.classList.toggle(`${item.name}-open`, visible);
    if (visible && item.name === "thoughts") item.button.classList.remove("problem");
    wake();
  }
  function close() {
    for (const item of panels) set(item, false);
    written.blur();
  }
  function open(name) {
    if (name !== "thoughts" && (compact() || name === "orient")) written.blur();
    const one = ["orient", "thoughts"];
    for (const item of panels) if (compact() || one.includes(name) && one.includes(item.name)) set(item, false);
    set(
      panels.find((item) => item.name === name),
      true
    );
  }
  function write() {
    for (const item of panels) if (item.name === "orient") set(item, false);
    written.getBoundingClientRect();
    written.focus({ preventScroll: true });
  }
  el("scrim").onclick = close;
  line.addEventListener("focusin", () => {
    for (const item of panels) if (item.name !== "thoughts" && (compact() || item.name === "orient")) set(item, false);
    root.classList.add("say-open");
    wake();
  });
  line.addEventListener("focusout", () => {
    root.classList.remove("say-open");
    wake();
  });
  const stays = (event) => event.target instanceof Element && event.target.closest("#say, #thoughts, .instrument") !== null;
  window.addEventListener("pointerdown", (event) => void (saying() && !stays(event) && written.blur()), true);
  window.addEventListener(
    "mousedown",
    (event) => {
      if (!saying() || !(event.target instanceof Element) || event.target === written) return;
      if (event.target.closest("#say, #thoughts-close, .instrument")) event.preventDefault();
    },
    true
  );
  for (const item of panels) {
    item.button.onclick = () => {
      if (!item.panel.hidden) return set(item, false);
      open(item.name);
      if (!saying()) item.dismiss?.focus({ preventScroll: true });
    };
    if (item.dismiss)
      item.dismiss.onclick = () => {
        set(item, false);
        if (!saying()) item.button.focus({ preventScroll: true });
      };
  }
  window.addEventListener("resize", () => {
    if (compact()) for (const item of panels.filter(({ panel }) => !panel.hidden).slice(1)) set(item, false);
  });
  window.addEventListener(
    "pointerdown",
    (event) => {
      waking = event.target === canvas2 && root.classList.contains("asleep");
      wake();
    },
    true
  );
  for (const event of ["pointermove", "wheel", "focusin", "pointerup"]) window.addEventListener(event, wake, true);
  window.addEventListener("keydown", (event) => {
    wake();
    if (document.querySelector("dialog[open]")) return;
    const active = panels.find(({ panel }) => panel.contains(document.activeElement));
    if (event.key === "Escape") {
      close();
      active?.button.focus({ preventScroll: true });
    }
    if (event.key !== "Tab" || !compact() || !active || active.name !== "forms") return;
    const items = Array.from(active.panel.querySelectorAll("button,summary,input,select,textarea,a[href]")).filter(
      (node) => node instanceof HTMLElement && node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length
    );
    const first = items[0], last = items.at(-1);
    if (document.activeElement === (event.shiftKey ? first : last)) {
      const target = event.shiftKey ? last : first;
      if (target instanceof HTMLElement) {
        event.preventDefault();
        target.focus();
      }
    }
  });
  watchBuild();
  const performanceMonitor = monitor(el("thoughts-toggle"), el("thoughts"), el("diagnostics"));
  return {
    close,
    open,
    write,
    compact,
    waking: () => waking,
    monitor: performanceMonitor
  };
}
function watchBuild() {
  const reload = el("reload");
  const menu = el("forms-toggle");
  const current = el("build").textContent;
  let checking = false, available = "";
  reload.onclick = () => {
    if (!available) return location.reload();
    const url = new URL(location.href);
    url.searchParams.set("build", available);
    location.replace(url);
  };
  async function check() {
    if (document.hidden || checking) return;
    checking = true;
    try {
      const response = await fetch(`built.txt?${Date.now()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15e3)
      });
      if (!response.ok) throw new Error(`built.txt returned HTTP ${response.status}`);
      const id = (await response.text()).trim();
      if (!/^[0-9a-f]{8,40}$/.test(id)) throw new Error("Invalid Arising build ID");
      if (id === current || id === available) return;
      available = id;
      reload.classList.add("newer");
      menu.classList.add("newer");
      menu.title = "New version available";
      menu.setAttribute("aria-label", "World of Forms, new version available");
      reload.title = `Reload to update to ${id}`;
      reload.setAttribute("aria-label", reload.title);
      message(`Arising ${id} is available. Reload from the menu to update.`);
    } catch (error) {
      message(`Could not check for updates. ${String(error)}. Will retry.`);
    } finally {
      checking = false;
    }
  }
  setInterval(check, 6e4);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check();
  });
  void check();
}

// src/arising/runtime.js
async function compile(scene, canvas2, fail2) {
  const { terrain, view, wind } = scene;
  if (terrain === "estuary") {
    const study = await import("./mountains-JFG4HVMB.js");
    const still = () => (
      /** @type {HTMLInputElement|null} */
      document.getElementById("still")?.checked === true || matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    const runtime = await study.createMountains(canvas2, fail2, { view, wind, still });
    return { ...runtime, study, still };
  }
  validate(view);
  if (terrain === "coast") {
    const { createCoast } = await import("./coast-QLJT7JBA.js");
    return createCoast(canvas2, fail2, view);
  }
  const model = new DaySky(scene.second, scene.daylight);
  function observe(v, w, h) {
    const camera = [w, h, v.pan, v.tilt, focal(v, w, h), v.fov ? lenses.indexOf(v.lens) : 0];
    const sun = sunAngles(v);
    const args = [...camera, Date.parse(v.date) / 864e5, v.hour, v.latitude, v.brightness, 23, ...sun];
    return model.observe(new Float64Array(args));
  }
  let uniforms = observe(view, 1, 1);
  let spec = null;
  if (!scene.daylight) {
    const [width, height] = DaySky.resolution();
    spec = { source: DaySky.field(), width, height, seed: 23 };
  }
  const target = await createDraw(canvas2, model.code(), uniforms, fail2, spec);
  const compareProbe = (points) => target.compare(uniforms, canvas2.width, canvas2.height, points);
  return {
    opening: view,
    target,
    model,
    stats: target.stats,
    idle: target.idle,
    draw(v) {
      uniforms = observe(v, canvas2.width, canvas2.height);
      return target.draw(uniforms);
    },
    probe: (x, y) => ({ owner: "Sky \xB7 CPU", rgb: model.pixel(x, y) }),
    api: {
      compareProbe,
      sample: (d) => model.sample(unitDirection(d)),
      ambient: () => model.ambient(),
      body: (i) => model.body(i)
    },
    diagnostics: () => ({ stats: [...model.stats()], astronomy: [...model.astronomy()] })
  };
}

// src/arising/scenes.js
var scenes = {
  day: {
    title: "Day & night",
    view: { pan: 299, tilt: 12, fov: 52, hour: 19.1, brightness: 1 }
  },
  pair: {
    title: "Day & night \xB7 Two moons",
    second: true,
    view: { pan: 210, tilt: 30, fov: 52, hour: 19.5, brightness: 1 }
  },
  headland: {
    title: "The Headland",
    terrain: "coast",
    view: { pan: 301, tilt: 4, fov: 38, hour: 19.18, ridge: 1, haze: 1, tint: 1 }
  },
  mountains: { title: "Mountains", terrain: "estuary" },
  eye: { title: "Bellstone Estuary", terrain: "estuary", benchmark: "lens", wind: true, view: { fov: 57 } }
};
var limits = { pan: [0, 360], tilt: [-90, 90], fov: [1, 120] };
function readView(hash) {
  const view = {};
  for (const [said2, text] of new URLSearchParams(hash.replace(/^#/, ""))) {
    const name = nameNow(said2);
    const range = limits[
      /** @type {keyof typeof limits} */
      name
    ];
    const value = Number(text);
    if (!range || text.trim() === "" || !Number.isFinite(value) || value < range[0] || value > range[1])
      throw new Error(
        `The view "${said2}=${text}" in the address is not valid. Write instead: ${Object.entries(limits).map(([key, [low, high]]) => `${key}=<${low} to ${high}>`).join(" and/or ")}, joined by &.`
      );
    view[name] = value;
  }
  return view;
}
var retired = ["invisible", "prefix", "scan", "direct", "first", "moons"];
function readScene(query2, hash = "") {
  const id = Object.keys(scenes).find((key) => query2.has(key) && !(key === "day" && query2.has("pair"))) ?? "day";
  const scene = structuredClone(scenes[id]);
  const when = scene.terrain === "estuary" ? {} : { date: "2026-06-21", latitude: 40, hour: 10 };
  const view = { ...when, lens: "perspective", sun: null, ...scene.view };
  if (!scene.terrain) {
    scene.second ??= false;
    scene.daylight = query2.has("daylight");
  }
  if (query2.has("canvas")) Object.assign(view, { lens: "canvas", fov: 78 });
  if (id === "eye") Object.assign(view, readView(hash));
  const views = [
    { name: "Sun", follow: 0 },
    { name: "Moon", follow: 1 },
    ...scene.terrain !== "coast" ? [{ name: "Midnight", observation: { hour: 0, pan: 175, tilt: 37, fov: 52 } }] : []
  ];
  return { id, ...scene, view, views };
}

// src/arising/choices.js
var TURN = 1.8;
var FINGER = 26;
function moonFrom(v) {
  const [pan, up] = body(v, 1);
  return up > 0 ? { pan, tilt: Math.max(14, 0.8 * up), fov: 95 } : null;
}
function buttonsIn(box) {
  const buttons = /* @__PURE__ */ new Map();
  function button(key, name, press, hold) {
    let b = buttons.get(key);
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.onfocus = () => hold(true);
      b.onblur = () => hold(false);
      buttons.set(key, b);
      box.append(b);
    }
    b.onclick = press;
    if (b.textContent !== name) b.textContent = name;
    return b;
  }
  function keep(used) {
    let lost = false;
    for (const [key, b] of buttons) {
      if (used.has(key)) continue;
      lost ||= b === document.activeElement;
      b.remove();
      buttons.delete(key);
    }
    return lost;
  }
  return { buttons, button, keep };
}
function putOver(b, at, reach, scale) {
  const [x, y] = (
    /** @type {[number, number]} */
    at
  );
  const size = `${Math.round(Math.max(44, 2 * reach * scale))}px`;
  const place = `translate(${Math.round(x * scale)}px, ${Math.round(y * scale)}px) translate(-50%, -50%)`;
  if (b.style.transform !== place) b.style.transform = place;
  if (b.style.width !== size) b.style.width = b.style.height = size;
}
function seenFrom(change, before, now, bodies) {
  if (["pan", "tilt", "fov", "hour", "date"].some((name) => name in change)) return null;
  if ("layers" in change) return bodies();
  if (change.moons > 0) return moonFrom(now) ?? before ?? {};
  if (change.moons === 0) return before ?? {};
  return before;
}
function createChoices({ canvas: canvas2, seeds, answers, opens, within, play, current, busy, fail: fail2 }) {
  const box = document.createElement("div");
  box.className = "choices";
  const back = Object.assign(document.createElement("button"), {
    type: "button",
    className: "choices-back",
    hidden: true
  });
  back.textContent = "Back to the leaves";
  document.body.append(box, back);
  const { processes, words } = play;
  const { glide, halt } = play.motion;
  let before = (
    /** @type {{pan: number, tilt: number, fov: number}|null} */
    null
  );
  let open = (
    /** @type {typeof seeds[number]|null} */
    null
  );
  const toPlant = (seed) => {
    back.hidden = true;
    glide(seed.frame(canvas2.width, canvas2.height), TURN);
  };
  function toggle(seed) {
    const opening = !seed.growth.isOpen();
    if (opening) {
      if (open && open !== seed && open.growth.isOpen()) open.growth.toggle();
      else before = viewOf(current());
    }
    seed.growth.toggle();
    open = opening ? seed : null;
    back.hidden = true;
    if (opening) toPlant(seed);
    else if (before) {
      glide(before, TURN);
      before = null;
    }
    drawn();
  }
  words.offer(
    seeds.map((seed) => ({ leaf: seed.touched, seed })),
    (leaf, seed) => processes.begin(leaf, current(), seed.home)
  );
  function act(leaf, home) {
    if (processes.kindOf(leaf)) {
      if (!processes.begin(leaf, before ?? current(), home)) back.hidden = before === null;
    } else {
      const { change } = leaf;
      play.motion.come(change);
      play.moonless(leaf);
      const seen = seenFrom(change, before, current(), () => within.frame(canvas2.width, canvas2.height));
      if (seen) glide(seen, TURN * 1.4);
      if (seen || ["pan", "tilt", "fov"].some((name) => name in change)) back.hidden = open === null;
    }
    play.update();
    lay();
  }
  function give(seed, shown) {
    if (!shown.leaf.menu) return act(shown.leaf, seed.home);
    seed.growth.shoot(shown);
    toPlant(seed);
    play.update();
    lay();
  }
  const touchSeed = (seed) => seed.touched.menu ? toggle(seed) : act(seed.touched, seed.home);
  function touch(thing) {
    if (!thing.touched.menu) {
      const at = answers().find((one) => one.thing === thing)?.at ?? [thing.x, 0, -thing.z];
      return act(thing.touched, () => at);
    }
    opens(thing).then(touchSeed, (error) => fail2(error, `Growing what \u201C${thing.touched.name}\u201D opens into`));
  }
  back.onclick = () => open && toPlant(open);
  const { buttons, button, keep } = buttonsIn(box);
  let laid = "";
  function lay() {
    if (busy()) return drawn();
    if (open && !seeds.includes(open)) {
      open = null;
      back.hidden = true;
      if (before) glide(before, TURN);
      before = null;
    }
    const [w, h] = [canvas2.width, canvas2.height];
    const { pan, tilt, fov, lens } = current();
    const all = answers();
    const now = [
      pan,
      tilt,
      fov,
      lens,
      w,
      h,
      canvas2.clientWidth,
      ...seeds.map((seed) => seed.growth.key()),
      ...all.map(({ name, at }) => [name, at])
    ].join();
    if (now === laid) return;
    laid = now;
    const scale = canvas2.clientWidth / w || 1;
    const used = /* @__PURE__ */ new Set();
    for (const { thing, name, at, reach } of all) {
      used.add(thing.touched);
      const press = () => touch(thing);
      const b = button(thing.touched, name, press, () => {
      });
      const plant = seeds.find((seed) => seed.touched === thing.touched);
      if (thing.touched.menu) b.setAttribute("aria-expanded", String(plant?.growth.isOpen() ?? false));
      const half = reach * focal(current(), w, h) / Math.hypot(...at);
      putOver(b, project(current(), at, w, h) ?? [w / 2, h], half, scale);
    }
    for (const seed of seeds) {
      if (!seed.growth.isOpen()) continue;
      for (const { shown, middle: middle2, half } of seed.onScreen(current(), w, h)) {
        const { leaf } = shown;
        used.add(leaf);
        const over = button(
          leaf,
          leaf.name,
          () => give(seed, shown),
          (on) => seed.hold(on ? leaf : null)
        );
        if (leaf.menu) over.setAttribute("aria-expanded", String(shown.open));
        putOver(over, middle2, half, scale);
      }
    }
    if (keep(used) && seeds[0]) buttons.get((open ?? seeds[0])?.touched)?.focus({ preventScroll: true });
  }
  let waiting = 0;
  function drawn() {
    if (waiting) return;
    waiting = window.setTimeout(() => {
      waiting = 0;
      lay();
    }, 120);
  }
  const find = (x, y) => {
    for (const seed of seeds) {
      const found = seed.find(current(), canvas2.width, canvas2.height, x, y, FINGER * devicePixelRatio);
      if (found) return { seed, found };
    }
    return null;
  };
  canvas2.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || event.buttons) return;
    const at = canvas2.getBoundingClientRect();
    const to = canvas2.width / at.width;
    const hit = find((event.clientX - at.left) * to, (event.clientY - at.top) * to);
    for (const seed of seeds) seed.hold(hit?.seed === seed && hit.found !== "stone" ? hit.found.leaf : null);
    canvas2.style.cursor = hit ? "pointer" : "";
  });
  for (const type of ["pointerdown", "wheel", "gesturestart"]) canvas2.addEventListener(type, halt);
  drawn();
  return {
    drawn,
    touch,
    /** Escape, with nothing going on: back to the leaves, and then the plant closes. Whether there was one open. */
    escape() {
      if (!open) return false;
      const seed = open;
      if (!back.hidden) back.click();
      else {
        toggle(seed);
        buttons.get(seed.touched)?.focus({ preventScroll: true });
      }
      return true;
    },
    press(x, y) {
      const hit = find(x, y);
      if (!hit) return processes.press(canvas2.width, canvas2.height, x, y, FINGER * devicePixelRatio);
      if (hit.found === "stone") touchSeed(hit.seed);
      else give(hit.seed, hit.found);
      return true;
    }
  };
}

// src/arising/elements.js
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function action(label, run, className = "") {
  const button = element("button", className, label);
  button.type = "button";
  if (run) button.addEventListener("click", run);
  return button;
}
function svgIcon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(svg.namespaceURI, "path");
  line.setAttribute("d", path);
  svg.append(line);
  return svg;
}
function iconButton(label, path, run) {
  const button = action("", run);
  button.setAttribute("aria-label", label);
  button.append(svgIcon(path));
  return button;
}
function chip(path, removeLabel, remove) {
  const node = element("div", "thought-chip");
  const label = element("span");
  const clear = iconButton(removeLabel, "M6 6l12 12M6 18 18 6", remove);
  node.append(svgIcon(path), label, clear);
  return {
    node,
    clear,
    show(text) {
      node.hidden = !text;
      label.textContent = text ?? "";
      label.title = label.textContent;
    }
  };
}

// src/arising/say-field.js
var SHOWN = 9;
var LIMIT = 900 * 1024;
function readMedia(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
function along(chips) {
  let subject = null;
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: "image/*,audio/*", hidden: true });
  const place = chip(
    "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    "Remove location link",
    () => reference(null)
  );
  const media = chip(
    "M20 11 11 20a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l9-9",
    "Remove attachment",
    () => empty()
  );
  const file = () => picker.files?.[0];
  const update = () => media.show(file()?.name);
  function empty() {
    picker.value = "";
    update();
  }
  function reference(next) {
    subject = next;
    place.show(next?.label);
  }
  picker.addEventListener("change", update);
  chips.append(picker, place.node, media.node);
  reference(null);
  update();
  return { file, empty, reference, pick: () => picker.click(), subject: () => subject };
}
function createSayField(form, notes) {
  const get = (name) => (
    /** @type {HTMLElement} */
    form.querySelector(name)
  );
  const field = (
    /** @type {HTMLTextAreaElement} */
    get("textarea")
  );
  const [answer, keeps, inner] = [get("output"), get(".say-keep"), get(".say-inner")];
  const with_ = along(get(".say-chips"));
  let say = null;
  let timer = 0;
  let shown = null;
  function show(entry) {
    clearTimeout(timer);
    shown = entry;
    answer.textContent = entry?.label.split("\n")[0] ?? "";
    const wrong = entry?.wrong === true;
    keeps.hidden = !(wrong && refused()?.label === field.value.trim());
    form.classList.toggle("wrong", wrong);
    if (wrong) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    if (entry && !wrong) timer = window.setTimeout(() => show(null), SHOWN * 1e3);
  }
  function refused() {
    const line = messages.findLast((one) => one.said);
    return line?.wrong ? line : void 0;
  }
  function size() {
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }
  function taken(text) {
    if (field.value.trim() === text) field.value = "";
    size();
    if (matchMedia("(pointer: coarse)").matches) field.blur();
  }
  async function keep(text) {
    const file = with_.file();
    if (file && (file.size > LIMIT || !/^(image|audio)\//.test(file.type)))
      return show(happened("Choose a photo or a recording under 900 KB.", { wrong: true }));
    const subject = with_.subject();
    const view = notes.snapshot();
    const media = file && { kind: file.type.split("/")[0], name: file.name, url: await readMedia(file) };
    const linked = subject && { id: subject.id, label: subject.label };
    const why = await notes.note(text, linked, view, media);
    if (why) return show(happened(why, { wrong: true }));
    removeRefused(text);
    with_.empty();
    show(happened("Kept as a note on this device."));
    taken(text);
  }
  async function speak(text, to) {
    const line = said(text);
    try {
      await to(text, line);
    } catch (error) {
      if (!answerTo(line))
        answered(line, `The line was not read. ${String(error)}`, { wrong: true, more: storyOf(error) });
    }
    show(answerTo(line) ?? null);
    if (!line.wrong) taken(text);
  }
  async function send(does) {
    const text = field.value.trim();
    if (form.classList.contains("asking") || !text && !with_.file()) return field.focus();
    form.classList.add("asking");
    try {
      await does(text);
    } catch (error) {
      show(happened(`The note was not kept. ${String(error)}`, { wrong: true }));
    } finally {
      form.classList.remove("asking");
    }
  }
  field.addEventListener("input", () => {
    const straight = field.value.replace(/[“”„]/g, '"');
    if (straight !== field.value) {
      const at = field.selectionStart;
      field.value = straight;
      field.setSelectionRange(at, at);
    }
    size();
    show(null);
  });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      field.blur();
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
    const last = messages.findLast((one) => one.said);
    if (event.key !== "ArrowUp" || field.value || !last) return;
    event.preventDefault();
    field.value = last.label;
    size();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void send((text) => say && !with_.file() ? speak(text, say) : keep(text));
  });
  keeps.addEventListener("click", () => void send(keep));
  onMessage(() => {
    if (shown && !messages.includes(shown)) show(null);
  });
  const attach = iconButton("Attach a photo or a recording to a note", "M12 4v16M4 12h16", with_.pick);
  attach.className = "say-attach";
  field.before(attach);
  new ResizeObserver(() => document.body.style.setProperty("--say-inner", `${inner.offsetHeight}px`)).observe(inner);
  const over = window.visualViewport;
  const lift = () => {
    const under = over ? Math.max(0, window.innerHeight - over.height - over.offsetTop) : 0;
    document.body.style.setProperty("--keyboard", `${under}px`);
  };
  if (over) for (const when of ["resize", "scroll"]) over.addEventListener(when, lift);
  form.hidden = false;
  return {
    reference: with_.reference,
    /** From now on what is written is said to the scene; until then it is kept as a note. @param {NonNullable<typeof say>} to */
    listens(to) {
      say = to;
      field.placeholder = "sky { moons = 5 }";
      get("[type=submit]").textContent = "Say";
    }
  };
}

// src/arising/consciousness.js
var eventsKept = 36;
var shortDate = new Intl.DateTimeFormat(void 0, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit"
});
function readNotes(key) {
  const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(saved)) throw new Error("The saved history is not a list of notes.");
  return saved;
}
function readableNote(note) {
  if (!note?.note || typeof note.id !== "string" || !note.id || typeof note.text !== "string") return null;
  if (!note.view || typeof note.view !== "object" || Array.isArray(note.view)) return null;
  if (note.subject != null && typeof note.subject.label !== "string") return null;
  const { attachment } = note;
  if (attachment != null && (!["image", "audio"].includes(attachment.kind) || typeof attachment.name !== "string" || typeof attachment.url !== "string"))
    return null;
  const time = typeof note.time === "string" ? Date.parse(note.time) : note.time;
  if (typeof time !== "number" || !Number.isFinite(new Date(time).getTime())) return null;
  return { ...note, time };
}
function renderMedia(attachment) {
  if (attachment.kind === "image") {
    const image = element("img");
    image.alt = attachment.name;
    image.src = attachment.url;
    image.loading = "lazy";
    return image;
  }
  const audio = element("audio");
  audio.controls = true;
  audio.preload = "none";
  audio.setAttribute("aria-label", attachment.name);
  audio.src = attachment.url;
  return audio;
}
function timeline({ revisit, remove }) {
  const list2 = element("ol", "thought-timeline");
  list2.setAttribute("aria-label", "Message history");
  list2.setAttribute("aria-live", "polite");
  const viewport = element("div", "thought-history");
  const latest = () => {
    list2.scrollTop = list2.scrollHeight;
    syncArrow();
  };
  const down = iconButton("Scroll to latest entry", "M12 4v16m-7-7 7 7 7-7", latest);
  down.className = "thought-latest";
  down.hidden = true;
  viewport.append(list2, down);
  function syncArrow() {
    down.hidden = list2.scrollHeight - list2.clientHeight - list2.scrollTop <= 1;
  }
  let follows = true;
  list2.addEventListener("scroll", () => {
    follows = list2.scrollHeight - list2.scrollTop - list2.clientHeight < 6;
    syncArrow();
  });
  list2.addEventListener("toggle", syncArrow, true);
  list2.addEventListener("load", syncArrow, true);
  new ResizeObserver(() => follows ? latest() : syncArrow()).observe(list2);
  const mark = (entry) => {
    const row = element("li");
    const time = element("time", "thought-caption", shortDate.format(entry.time));
    time.dateTime = new Date(entry.time).toISOString();
    if (!entry.note && !entry.view) {
      row.classList.toggle("said", entry.said === true);
      row.classList.toggle("wrong", entry.wrong === true);
      row.append(element("span", "thought-message", entry.label), time);
      if (entry.part) {
        const { name, remove: take } = entry.part;
        const button = action("Remove", () => void take(), "thought-remove");
        button.setAttribute("aria-label", `Remove ${name} from the scene`);
        row.append(button);
      }
      return row;
    }
    if (!entry.note) {
      const jump = action(entry.label, () => revisit(entry.view), "thought-jump");
      jump.title = "Revisit this view";
      row.append(jump, time);
      return row;
    }
    const details = element("details");
    details.dataset.note = entry.id;
    const excerpt = entry.text.trim().slice(0, 72) || entry.attachment?.name;
    const title = element("summary", "", excerpt);
    const sheet = element("div", "thought-note");
    if (entry.text) sheet.append(element("p", "", entry.text));
    if (entry.subject) sheet.append(element("p", "thought-caption", entry.subject.label));
    if (entry.attachment) sheet.append(renderMedia(entry.attachment));
    const actions = element("div", "thought-actions");
    actions.append(
      action("Revisit view", () => revisit(entry.view)),
      action("Delete note", () => remove(entry.id))
    );
    sheet.append(actions);
    details.append(title, sheet);
    row.append(details, time);
    return row;
  };
  const rowOf = /* @__PURE__ */ new WeakMap();
  const rowFor = (entry) => {
    let made = rowOf.get(entry);
    if (!made || made.label !== entry.label || made.wrong !== entry.wrong || made.part !== entry.part) {
      made?.row.remove();
      made = { row: mark(entry), label: entry.label, wrong: entry.wrong, part: entry.part };
      rowOf.set(entry, made);
    }
    return made.row;
  };
  const update = (notes, events) => {
    const entries = [...notes, ...events, ...messages].sort((a, b) => a.time - b.time);
    const rows = entries.map(rowFor);
    const listed = new Set(rows);
    for (const row of [...list2.children]) if (!listed.has(row)) row.remove();
    let at = list2.firstElementChild;
    for (const row of rows) {
      if (row === at) at = at.nextElementSibling;
      else list2.insertBefore(row, at);
    }
    if (follows) latest();
    else syncArrow();
  };
  return { viewport, latest, update };
}
function recall() {
  const bubble = element("aside", "thought-recall");
  const label = element("strong");
  const excerpt = element("p");
  const dismiss = action("\xD7", hide);
  dismiss.setAttribute("aria-label", "Dismiss recalled note");
  bubble.setAttribute("aria-label", "Recalled note");
  bubble.append(label, dismiss, excerpt);
  let timer;
  function hide() {
    clearTimeout(timer);
    bubble.hidden = true;
  }
  hide();
  document.body.append(bubble);
  return (subject, note) => {
    hide();
    if (!subject || !note || !Number.isFinite(subject.x) || !Number.isFinite(subject.y)) return;
    label.textContent = subject.label;
    excerpt.textContent = note.text || note.attachment?.name;
    bubble.style.setProperty("--recall-x", `${subject.x}px`);
    bubble.style.setProperty("--recall-y", `${subject.y}px`);
    bubble.classList.toggle("thought-recall-below", subject.y < 200);
    bubble.hidden = false;
    timer = setTimeout(hide, 7500);
  };
}
function startConsciousness({ id, current, restore, close, fail: fail2 }) {
  const host = document.querySelector("#thought-content");
  const toggle = document.querySelector("#thoughts-toggle");
  const key = `arising-thoughts:${id}`;
  let notes = [];
  let noteRows = /* @__PURE__ */ new Map();
  let skipped = 0;
  const events = [];
  let previous = null;
  let moving = false;
  const show = recall();
  function refresh() {
    try {
      const saved = readNotes(key);
      const ids = /* @__PURE__ */ new Map();
      for (const entry of saved) ids.set(entry?.id, (ids.get(entry?.id) ?? 0) + 1);
      const rows = /* @__PURE__ */ new Map();
      for (const entry of saved) {
        if (ids.get(entry?.id) !== 1) continue;
        const data = JSON.stringify(entry);
        const note = noteRows.get(data) ?? readableNote(entry);
        if (note) rows.set(data, note);
      }
      noteRows = rows;
      notes = [...rows.values()];
      const hidden = saved.length - notes.length;
      if (hidden && hidden !== skipped) message(`Saved notes could not be read (${hidden}). Their data was kept.`);
      skipped = hidden;
      history.update(notes, events);
    } catch (error) {
      message(`Could not read saved notes. ${error.message}`);
    }
  }
  async function persist(noteId, note) {
    try {
      if (!navigator.locks) throw new Error("This browser cannot safely update notes across tabs.");
      await navigator.locks.request(key, { signal: AbortSignal.timeout(3e3) }, () => {
        const saved = readNotes(key);
        const matches = saved.filter((entry) => entry?.id === noteId);
        if (note ? matches.length !== 0 : matches.length !== 1 || !readableNote(matches[0]))
          throw new Error("The saved note changed in another tab.");
        const next = note ? [...saved, note] : saved.filter((entry) => entry?.id !== noteId);
        localStorage.setItem(key, JSON.stringify(next));
      });
    } catch (error) {
      return `Could not update saved notes. ${error.message}`;
    }
    refresh();
    requestAnimationFrame(history.latest);
    return "";
  }
  async function revisit(view, returning = false) {
    if (moving) return;
    moving = true;
    try {
      const before = current();
      await Promise.resolve(restore(view));
      previous = returning ? null : before;
      back.hidden = !previous;
      show(null);
      close();
    } catch (error) {
      fail2(error, "Revisiting a saved view");
    } finally {
      moving = false;
    }
  }
  const going = element("div");
  const back = action("Return to previous view", () => {
    if (previous) void revisit(previous, true);
  });
  back.hidden = true;
  const history = timeline({
    revisit: (view) => void revisit(view),
    remove: async (noteId) => {
      const why = await persist(noteId, null);
      happened(why || "Note deleted.");
      if (!why) show(null);
    }
  });
  const write = createSayField(document.getElementById("say"), {
    snapshot: current,
    note: (body2, subject, view, attachment) => {
      const note = { id: crypto.randomUUID(), note: true, time: Date.now(), text: body2, subject, view, attachment };
      return persist(note.id, note);
    }
  });
  const panel = document.getElementById("thoughts");
  host.append(history.viewport, going, back);
  new MutationObserver(() => {
    if (!panel.hidden) history.latest();
  }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  onMessage(() => history.update(notes, events));
  refresh();
  window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) refresh();
  });
  function record(label) {
    events.push({ time: Date.now(), label, view: current() });
    if (events.length > eventsKept) events.shift();
    history.update(notes, events);
  }
  function present(subject) {
    show(subject, subject && notes.findLast((entry) => entry.subject?.id === subject.id));
  }
  function select(subject) {
    write.reference(subject);
    toggle.classList.toggle("thought-selected", !!subject);
    if (subject) record(`Selected ${subject.label}`);
    present(subject);
  }
  return {
    going,
    /** what a line in the field is said to, once there is a scene that listens; till then it is a note */
    listens: write.listens,
    select,
    record,
    present,
    busy: (busy) => toggle.classList.toggle("thought-busy", busy)
  };
}

// src/arising/orientation.js
var DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
var MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];
function compassRotation(heading) {
  return 0 - wrap(heading, 360) || 0;
}
function dailyAngle(hour) {
  return hour / 24 * 360;
}
function daysIn(date) {
  const year = Number(date.slice(0, 4));
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
}
function annualAngle(date) {
  const day2 = (Date.parse(date) - Date.UTC(Number(date.slice(0, 4)), 0, 1)) / 864e5;
  if (!Number.isFinite(day2)) throw new Error(`orientation: date "${date}" is not an ISO date. Write YYYY-MM-DD.`);
  return 360 * day2 / daysIn(date);
}
function describe(heading, hour, date) {
  const h = wrap(Math.round(heading), 360);
  const name = DIRECTIONS[Math.round(h / 45) % 8];
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const month = Number(date.slice(5, 7)) - 1;
  if (!(month >= 0 && month < 12)) throw new Error(`orientation: date "${date}" has no month. Write YYYY-MM-DD.`);
  return `Heading ${name}, ${h} degrees. Time ${time}. ${MONTHS[month]} ${Number(date.slice(8, 10))}.`;
}

// src/arising/zoom-strip.js
var named = {
  perspective: [
    ["Landfall", 50],
    ["Comfortable", comfortable]
  ],
  stereographic: [
    ["Quiet", 60],
    ["Natural", 78],
    ["Surround", 110]
  ],
  equidistant: [
    ["Glide", 78],
    ["Wide", 96]
  ],
  canvas: [
    ["Canvas", 78],
    ["Panorama", 110]
  ]
};
var spacing = 92;
var outside = (field) => field < detailField || field > expansive;
function zoomStrip(lens, limit) {
  const marks = [
    ["Pinhole", 0.1],
    ["Detail", detailField],
    ["Close", 15],
    ["Window", windowField],
    ...named[lens],
    ["Expansive", expansive],
    ["Limit", limit]
  ].sort((a, b) => Number(a[1]) - Number(b[1]));
  const fields = marks.map(([, value]) => Number(value));
  function position(field) {
    const next = fields.findIndex((value) => value >= field);
    if (next <= 0) return next === 0 ? 0 : (fields.length - 1) * spacing;
    const prev = fields[next - 1];
    return spacing * (next - 1 + (field - prev) / (fields[next] - prev));
  }
  function fieldAt(pixel) {
    const point2 = Math.max(0, Math.min(fields.length - 1, pixel / spacing));
    const index = Math.floor(point2);
    const start2 = fields[index];
    const next = fields[index + 1] ?? start2;
    return start2 + (next - start2) * (point2 - index);
  }
  const low = position(detailField), high = position(expansive);
  function pull(start2, delta) {
    let end = position(start2) + delta;
    if (start2 >= detailField && end < low) end = start2 === detailField ? Math.min(low, end + 28) : low;
    if (start2 <= expansive && end > high) end = start2 === expansive ? Math.max(high, end - 28) : high;
    return Math.round(fieldAt(end) * 10) / 10;
  }
  return {
    position,
    pull,
    low,
    high,
    marks: marks.map(([text], i) => ({ text, field: fields[i], x: i * spacing, red: outside(fields[i]) }))
  };
}

// src/arising/eye.js
var day = 864e5;
var firstDay = Date.parse("1000-01-01");
var lastDay = Date.parse("9999-12-31");
var ranges = {
  latitude: ["Latitude", -90, 90, 0.1, 0.25],
  pan: ["Direction", 0, 360, 0.1, 1],
  tilt: ["Tilt", -89, 89, 0.1, 0.25],
  fov: ["Zoom", 0.1, 360, 0.1, 6e-3],
  date: ["Date", firstDay, lastDay, day, day / 4],
  hour: ["Time", 0, 24, 1 / 60, 1 / 20]
};
var dimensions = Object.keys(ranges);
var order = ["views", ...dimensions];
function clockText(hour) {
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  const hours2 = Math.floor(minutes / 60);
  const detail = minutes % 60 ? `:${String(minutes % 60).padStart(2, "0")}` : "";
  return `${hours2 % 12 || 12}${detail}${hours2 < 12 ? "am" : "pm"}`;
}
function orientation(button) {
  button.innerHTML = `<span class="orientation-instrument" aria-hidden="true">
    <span class="orientation-daily-ring"></span>
    <span class="orientation-annual-ring"></span>
    <span class="orientation-compass"><svg viewBox="0 0 100 100" focusable="false"><path fill="#FF7777" d="M50 0 L70 43 L30 43 Z"/></svg></span>
  </span><span id="orientation-description" class="visually-hidden"></span>`;
  button.setAttribute("aria-describedby", "orientation-description");
  const instrument = button.firstElementChild;
  const compass = instrument.querySelector(".orientation-compass");
  const description = button.lastElementChild;
  let last;
  let spoken = "";
  return (v) => {
    if (v === last) return;
    if (v.pan !== last?.pan) compass.style.transform = `rotate(${compassRotation(v.pan)}deg)`;
    if (v.hour !== last?.hour) instrument.style.setProperty("--daily-angle", `${dailyAngle(v.hour)}deg`);
    if (v.date !== last?.date) instrument.style.setProperty("--annual-angle", `${annualAngle(v.date)}deg`);
    const text = describe(v.pan, v.hour, v.date);
    if (text !== spoken) description.textContent = spoken = text;
    last = v;
  };
}
function valueAt(view, axis) {
  if (axis === "date") return Date.parse(view.date);
  if (axis === "pan") return wrap(view.pan, 360);
  return view[axis];
}
function adjust(axis, view, delta) {
  const [, min, max, step, gain] = ranges[axis];
  if (axis === "hour") {
    const stamp = clamp(
      Date.parse(view.date) + Math.round((view.hour + delta * gain) / step) * step * (day / 24),
      firstDay,
      lastDay + day - day / 1440
    );
    const time = new Date(Math.round(stamp)).toISOString();
    return { date: time.slice(0, 10), hour: Number(time.slice(11, 13)) + Number(time.slice(14, 16)) / 60 };
  }
  const next = valueAt(view, axis) + delta * gain;
  const value = Math.round(next / step) * step;
  if (axis === "date") return { date: new Date(clamp(value, min, max)).toISOString().slice(0, 10) };
  return { [axis]: axis === "pan" ? wrap(value, max) : clamp(value, min, max) };
}
function bindScrub(ruler, current, getMode, update, getStrip, momentum) {
  let drag = null;
  let frame;
  function cancel() {
    cancelAnimationFrame(frame);
    drag = null;
  }
  for (const type of ["pointerdown", "wheel", "keydown", "change"]) window.addEventListener(type, cancel, true);
  ruler.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const axis = getMode();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      at: event.timeStamp,
      view: current(),
      axis,
      delta: 0,
      velocity: 0,
      strip: axis === "fov" ? getStrip() : null,
      target: event.target.dataset.field
    };
    ruler.setPointerCapture(event.pointerId);
  });
  function move(gesture, delta) {
    if (gesture.strip) {
      const fov = gesture.strip.pull(gesture.view.fov, delta);
      if (fov !== current().fov) update({ fov });
    } else update(adjust(gesture.axis, gesture.view, delta));
  }
  ruler.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const delta = drag.x - event.clientX;
    if (delta === drag.delta) return;
    const elapsed = Math.max(8, event.timeStamp - drag.at);
    drag.velocity = clamp((delta - drag.delta) / elapsed, -2, 2);
    drag.delta = delta;
    drag.at = event.timeStamp;
    move(drag, delta);
  });
  ruler.addEventListener("pointerup", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const gesture = drag;
    drag = null;
    const { strip, view, delta, velocity, target } = gesture;
    if (strip && target && Math.abs(delta) < 4) {
      const field = Number(target);
      if (field >= detailField && field <= expansive || field < detailField && view.fov < detailField || field > expansive && view.fov > expansive)
        update({ fov: field });
      else update({ fov: clamp(field, detailField, expansive) });
      return;
    }
    if (!momentum(gesture.axis) || event.timeStamp - gesture.at > 80 || Math.abs(velocity) < 0.06 || Math.abs(delta) < 4)
      return;
    if (strip && (current().fov === detailField || current().fov === expansive)) return;
    const start2 = performance.now();
    const travel = Math.sign(velocity) * Math.min(Math.abs(velocity) * 180, Math.abs(delta) * (strip ? 0.85 : 2));
    let expected = current();
    const coast = (now) => {
      if (current() !== expected || !ruler.clientWidth || !momentum(gesture.axis)) return;
      const decay = Math.exp(-Math.max(0, now - start2) / 180);
      move(gesture, delta + travel * (1 - decay));
      expected = current();
      if (Math.abs(travel) * decay > 0.25) frame = requestAnimationFrame(coast);
    };
    frame = requestAnimationFrame(coast);
  });
  ruler.addEventListener("lostpointercapture", (event) => {
    if (drag?.id === event.pointerId) drag = null;
  });
}
var icons = {
  pan: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 7l-2.5 6.5L7 17l3-7Z",
  tilt: "M3 12h18M12 2v7m-3-4 3-3 3 3M12 22v-7m-3 4 3 3 3-3",
  fov: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6",
  hour: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2",
  date: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 4h1m3 0h1",
  latitude: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M4 6q8 4 16 0M4 18q8-4 16 0",
  views: "M2 6h5l2-3h6l2 3h5v14H2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
};
var winds = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
var monthName = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
var dayName = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
function labels(axis, v, width) {
  const [, min, max, , gain] = ranges[axis];
  const value = valueAt(v, axis);
  const marks = [];
  function add(x, text, strong = false) {
    if (Math.abs(x) <= width / 2 + 80) marks.push({ x, text, strong });
  }
  if (axis === "date") {
    const at = new Date(value);
    const year = at.getUTCFullYear();
    for (let m = -Math.ceil(width / 224) - 1; m <= Math.ceil(width / 224) + 1; m++) {
      const start2 = Date.UTC(year, at.getUTCMonth() + m, 1);
      const next = Date.UTC(year, at.getUTCMonth() + m + 1, 1);
      if (start2 < min || start2 > max) continue;
      add((start2 - value) / gain, "\u2502");
      add(((start2 + next) / 2 - value) / gain, monthName.format(start2), true);
    }
  } else {
    const interval = axis === "pan" ? 45 : axis === "hour" ? 3 : 15;
    for (let k = Math.floor(value / interval) - Math.ceil(width * gain / interval / 2) - 1; k <= Math.ceil((value + width * gain / 2) / interval) + 1; k++) {
      const n = k * interval, x = (n - value) / gain;
      if (axis === "pan") add(x, winds[wrap(k, 8)], k % 2 === 0);
      else if (axis === "hour") add(x, clockText(n), k % 2 === 0);
      else if (n >= min && n <= max) {
        if (axis === "latitude") add(x, n === 0 ? "Equator" : `${Math.abs(n)}\xB0${n > 0 ? "N" : "S"}`, !n);
        else add(x, n === 0 ? "Level" : `${n}\xB0`, !n);
      }
    }
  }
  return marks;
}
function scaleStrip(ruler, getStrip) {
  const track = ruler.firstElementChild;
  const input = ruler.querySelector("input");
  let last = "";
  let origin = 0;
  return (axis, v, limit) => {
    const [name, min, max, step, gain] = ranges[axis];
    const value = valueAt(v, axis);
    const width = ruler.clientWidth;
    const strip = axis === "fov" ? getStrip() : null;
    const offset = strip ? strip.position(value) : value / gain;
    const key = [axis, width, v.lens, limit, strip ? 0 : Math.floor(offset / 60)].join("/");
    if (last !== key) {
      last = key;
      origin = strip ? 0 : offset;
      input.setAttribute("aria-label", name);
      input.min = min;
      input.max = axis === "fov" ? limit : max;
      input.step = step;
      track.replaceChildren(
        ...(strip?.marks ?? labels(axis, v, width)).map(({ x, text, strong, field, red }) => {
          const label = document.createElement(strong ? "strong" : "span");
          if (strip) {
            label.dataset.field = field;
            label.classList.toggle("beyond", red);
          }
          label.style.left = `${x}px`;
          label.textContent = text;
          return label;
        })
      );
    }
    if (strip) {
      ruler.style.setProperty("--near", `${strip.low - offset}px`);
      ruler.style.setProperty("--far", `${strip.high - offset}px`);
    }
    if (axis === "hour" || axis === "date") {
      const share = (axis === "hour" ? dailyAngle(value) : annualAngle(v.date)) / 360;
      const cycle = (axis === "hour" ? 24 : daysIn(v.date) * day) / gain;
      ruler.style.backgroundSize = `${cycle}px 100%`;
      ruler.style.backgroundPosition = `${width / 2 - share * cycle}px 0`;
    }
    input.value = value;
    input.setAttribute(
      "aria-valuetext",
      axis === "date" ? v.date : axis === "hour" ? clockText(value) : `${value.toFixed(1)}\xB0`
    );
    track.style.transform = `translateX(${origin - offset}px)`;
  };
}
function aimBody(index, view, update, aim) {
  if (body(view, index)[1] < 0) {
    let best = -Infinity, hour = view.hour;
    for (let j = 0; j < 48; j++) {
      const t = { ...view, sun: null, hour: j / 2 };
      const score = body(t, index)[1] - (index ? Math.max(0, body(t, 0)[1] + 10) * 2 : 0);
      if (score > best) {
        best = score;
        hour = t.hour;
      }
    }
    update({ hour });
  }
  aim(index);
}
function viewControls({ study, views, aim, following, choose }, current, update) {
  const selector = el("views");
  const opening = viewOf(current());
  selector.add(new Option("Opening", "opening"));
  for (const view of views) selector.add(new Option(view.name, view.name));
  if (study) {
    const group = document.createElement("optgroup");
    group.label = "Perspectives";
    for (const i of /* @__PURE__ */ new Set([0, 2, 4, 11, ...study.views.keys()]))
      group.append(new Option(study.views[i].name, `view-${i}`));
    selector.append(group);
  }
  selector.onchange = () => {
    const named2 = views.find((item) => item.name === selector.value);
    choose();
    if (named2) {
      if (named2.observation) update(named2.observation);
      else aimBody(named2.follow, current(), update, aim);
      return;
    }
    if (selector.value.startsWith("view-")) {
      const { pan, tilt } = study.views[Number(selector.value.slice(5))];
      update({ pan, tilt });
      return;
    }
    update(opening);
  };
  return (view) => {
    const named2 = views.find(
      (item) => item.observation ? Object.entries(item.observation).every(([k, v]) => view[k] === v) : item.follow === following()
    );
    if (named2) {
      selector.value = named2.name;
      return;
    }
    const atOpening = Object.entries(opening).every(([axis, value]) => view[axis] === value);
    const index = study?.views.findIndex((v) => v.pan === view.pan && v.tilt === view.tilt) ?? -1;
    selector.value = atOpening ? "opening" : index >= 0 ? `view-${index}` : "";
  };
}
function axisGrid(selector, setMode) {
  const grid = el("axis-grid");
  const descriptions = {
    pan: "Look around",
    tilt: "Look up or down",
    fov: "Lens and distance",
    hour: "Set the clock",
    date: "Change the season",
    latitude: "North or south",
    views: "Switch scene or view"
  };
  function show(open) {
    grid.hidden = !open;
    selector.setAttribute("aria-expanded", String(open));
  }
  for (const axis of order) {
    const button = document.createElement("button");
    button.type = "button";
    const icon = selector.querySelector("svg").cloneNode(true);
    icon.querySelector("path").setAttribute("d", icons[axis]);
    const name = document.createElement("strong");
    name.textContent = ranges[axis]?.[0] ?? "Scene & view";
    const description = document.createElement("small");
    description.textContent = descriptions[axis];
    button.append(icon, name, description);
    button.value = axis;
    button.onclick = () => {
      setMode(axis);
      show(false);
      selector.focus({ preventScroll: true });
    };
    grid.append(button);
  }
  selector.onclick = () => {
    show(grid.hidden);
    if (!grid.hidden) grid.querySelector("[aria-pressed=true]").focus();
  };
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!grid.hidden && !grid.contains(event.target) && !selector.contains(event.target)) show(false);
    },
    true
  );
  return (axis) => {
    for (const button of grid.children) button.setAttribute("aria-pressed", String(button.value === axis));
    selector.title = ranges[axis]?.[0] ?? "Scene & view";
    selector.setAttribute("aria-label", `Choose axis \xB7 ${selector.title}`);
  };
}
function otherControl(setMode) {
  const other = el("orient-other");
  const year = el("orient-year");
  other.onclick = () => setMode(other.value);
  const says = (element2, text) => {
    if (element2.textContent !== text) element2.textContent = text;
  };
  return (axis, v) => {
    const shows = axis === "hour" || axis === "date";
    other.hidden = !shows;
    year.hidden = axis !== "date";
    if (!shows) return;
    other.value = axis === "hour" ? "date" : "hour";
    says(other, axis === "hour" ? dayName.format(Date.parse(v.date)) : clockText(v.hour));
    other.title = `Go to the ${ranges[other.value][0].toLowerCase()} slider`;
    says(year, String(Number(v.date.slice(0, 4))));
  };
}
function slideTo(stage, side, change) {
  const page = stage.firstElementChild;
  for (const old2 of [...stage.children].slice(1)) old2.remove();
  if (!side || !stage.clientWidth || el("still").checked) return change();
  const old = page.cloneNode(true);
  old.inert = true;
  old.setAttribute("aria-hidden", "true");
  for (const node of old.querySelectorAll("[id]")) node.removeAttribute("id");
  const lists = old.querySelectorAll("select");
  page.querySelectorAll("select").forEach((list2, i) => {
    lists[i].selectedIndex = list2.selectedIndex;
  });
  change();
  stage.append(old);
  const how = { duration: 260, easing: "ease-out" };
  const by = (share) => ({ translate: `${100 * share * side}% 0` });
  page.animate([by(1), by(0)], how);
  old.animate([by(0), by(-1)], how).onfinish = () => old.remove();
}
function eyeControls(change, cancel, unpin, current, momentum, sceneViews) {
  const panel = el("orient");
  const syncOrientation = orientation(el("orient-toggle"));
  const update = (patch) => void change(patch);
  const selector = el("orient-dimension");
  const views = panel.querySelector(".orient-views");
  const lenses2 = panel.querySelector(".lens-picker");
  const syncViews = viewControls(sceneViews, current, update);
  const lens = el("lens");
  lens.onchange = () => update({ lens: lens.value });
  const ruler = panel.querySelector(".orient-ruler");
  const input = ruler.querySelector("input");
  const icon = panel.querySelector(".axis-picker path");
  const canvas2 = document.querySelector("canvas");
  const fieldLimit = () => maxField(current().lens, canvas2.clientWidth, canvas2.clientHeight);
  let cached;
  function getStrip() {
    const { lens: name } = current();
    const limit = fieldLimit();
    if (cached?.name !== name || cached.limit !== limit) cached = { name, limit, strip: zoomStrip(name, limit) };
    return cached.strip;
  }
  const drawScale = scaleStrip(ruler, getStrip);
  const stage = panel.querySelector(".orient-stage");
  const setMode = (axis) => {
    const [from, to] = [selector.value, axis].map((name) => order.indexOf(name));
    slideTo(stage, from < 0 ? 0 : Math.sign(to - from), () => showMode(axis));
  };
  const showMode = (axis) => {
    selector.value = axis;
    icon.setAttribute("d", icons[axis]);
    highlight(axis);
    ruler.dataset.axis = axis;
    ruler.hidden = !(axis in ranges);
    el("coast-play").hidden = axis !== "hour";
    el("sun-controls").hidden = axis !== "hour";
    views.hidden = axis !== "views";
    lenses2.hidden = axis !== "fov";
    sync(current());
  };
  function sync(v) {
    syncOrientation(v);
    if (panel.hidden) return;
    const axis = selector.value;
    if (axis === "fov") {
      lens.value = v.lens;
      lens.title = lens.selectedOptions[0].textContent;
    }
    if (axis === "views") syncViews(v);
    syncOther(axis, v);
    if (!(axis in ranges)) return;
    drawScale(axis, v, fieldLimit());
  }
  input.oninput = () => {
    const axis = selector.value;
    const value = input.valueAsNumber;
    if (axis === "date") update({ date: new Date(value).toISOString().slice(0, 10) });
    else if (axis === "hour") update(adjust(axis, current(), (value - current().hour) / ranges.hour[4]));
    else if (axis === "fov") {
      const start2 = current().fov;
      update({
        fov: clamp(value, start2 > detailField ? detailField : 0.1, start2 < expansive ? expansive : fieldLimit())
      });
    } else update({ [axis]: value });
  };
  panel.addEventListener("pointerdown", () => {
    cancel();
    unpin();
  });
  const syncOther = otherControl(setMode);
  const push = () => document.body.style.setProperty("--orient-height", `${panel.hidden ? 0 : panel.offsetHeight}px`);
  new MutationObserver(push).observe(panel, { attributeFilter: ["hidden"] });
  new ResizeObserver(() => {
    if (panel.hidden) return;
    push();
    sync(current());
  }).observe(panel);
  const highlight = axisGrid(selector, setMode);
  bindScrub(ruler, current, () => selector.value, update, getStrip, momentum);
  setMode("pan");
  return sync;
}

// src/arising/kept.js
var isSaid = (one) => typeof one?.line === "string" && Number.isFinite(one.time);
var isPart = (one) => isSaid(one) && typeof one.name === "string" && (one.before === void 0 || Array.isArray(one.before) && one.before.every(isSaid));
function createKept(id) {
  const key = `arising-parts:${id}`;
  const stored = () => {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved !== null && (!Number.isInteger(saved.next) || !Array.isArray(saved.parts)))
      throw new Error(`"${key}" is not a list of parts.`);
    return saved;
  };
  return {
    /** @returns {Kept} */
    read() {
      const none = { next: 1, parts: [] };
      try {
        const saved = stored();
        if (saved === null) return none;
        const parts = saved.parts.filter(isPart);
        if (parts.length < saved.parts.length)
          message(
            `${saved.parts.length - parts.length} of what you added to this scene could not be read, and is left out. It is still kept.`
          );
        return { next: saved.next, parts };
      } catch (error) {
        message(
          `What you added to this scene before could not be read, so it opens without it. It is still kept. ${error}`
        );
        return none;
      }
    },
    /** What can't be read is never written over: such parts stay beside these, and a list that is none stops the writing.
     * @param {Kept} kept @returns {string} why it could not be kept, or nothing */
    write(kept) {
      try {
        const unread = stored()?.parts.filter((one) => !isPart(one)) ?? [];
        localStorage.setItem(key, JSON.stringify({ ...kept, parts: [...kept.parts, ...unread] }));
        return "";
      } catch (error) {
        return `It could not be kept on this device, so it goes when the page is opened again. ${error}`;
      }
    }
  };
}

// src/arising/navigation.js
var RAD = Math.PI / 180;
var COAST_MS = 325;
var near = (angle, reference) => angle - 360 * Math.round((angle - reference) / 360);
function keepUnder(view, ray, [x, y], { width, height }) {
  if (!view.fov) return { pan: view.pan, tilt: view.tilt, fov: 0 };
  if (view.lens === "canvas") {
    const [px, py] = project(view, ray, width, height);
    const degrees2 = 1 / (RAD * focal(view, width, height));
    return {
      pan: view.pan + (px - x) * degrees2,
      tilt: clamp(view.tilt + (y - py) * degrees2, -89, 89),
      fov: view.fov
    };
  }
  const [right, up, forward] = direction({ ...view, pan: 0, tilt: 0 }, x, y, width, height);
  const lift = Math.atan2(up, forward) / RAD;
  const high = Math.asin(clamp(ray[1] / Math.hypot(up, forward), -1, 1)) / RAD;
  const a = near(high - lift, view.tilt);
  const b = near(180 - high - lift, view.tilt);
  const tilt = clamp(Math.abs(a - view.tilt) <= Math.abs(b - view.tilt) ? a : b, -89, 89);
  const bearing = Math.atan2(right, forward * Math.cos(tilt * RAD) - up * Math.sin(tilt * RAD));
  const pan = near((Math.atan2(ray[0], ray[2]) - bearing) / RAD, view.pan);
  return { pan, tilt, fov: view.fov };
}
function zoomed(view, scale) {
  const fov = zoom(view, scale);
  return { ...view, fov: clamp(fov, Math.min(detailField, view.fov), Math.max(expansive, view.fov)) };
}
var notched = (e) => e.deltaMode !== 0 || !e.deltaX && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0 && Math.abs(e.wheelDeltaY + 3 * e.deltaY) > 1;
var motionFocal = (v, box) => focal({ ...v, fov: Math.min(v.fov, 120) }, box.width, box.height);
var point = (e, box) => [e.clientX - box.left, e.clientY - box.top];
var middle = ([x, y], [a, b]) => [(x + a) / 2, (y + b) / 2];
var distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
var sight = (view, [x, y], { width, height }) => direction(view, x, y, width, height);
function navigate(canvas2, current, change, pin, locked = () => false, {
  sun,
  momentum = () => true
} = {}) {
  const pointers = /* @__PURE__ */ new Map();
  let tap;
  let body2;
  let grab;
  let motion;
  let frame = null;
  let safariScale;
  let cursor;
  let scrolled = -Infinity;
  let mouse = false;
  const stop = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };
  const cancel = () => {
    stop();
    const ids = [...pointers.keys()];
    pointers.clear();
    tap = body2 = grab = motion = safariScale = void 0;
    for (const id of ids) {
      if (canvas2.hasPointerCapture(id)) canvas2.releasePointerCapture(id);
    }
  };
  const ready = () => {
    if (!locked()) return true;
    cancel();
    return false;
  };
  const startGrab = (p, at, box) => {
    const view = current();
    grab = sight(view, p, box);
    motion = [{ ...view, at }];
  };
  const pixels = ([x, y], box) => [x * canvas2.width / box.width, y * canvas2.height / box.height];
  const bodyAt = (p, box) => {
    if (!sun || !current().fov) return;
    const centre = project(current(), sun.at(), box.width, box.height);
    if (centre && distance(p, centre) <= 24) return { centre, p };
  };
  const remember = (view, at) => {
    motion = [...motion.filter((sample) => at - sample.at <= 40 && sample.at < at), { ...view, at }];
  };
  const fling = (now, box) => {
    if (!current().fov || !motion || motion.length < 2) return;
    const [first] = motion;
    const last = motion.at(-1);
    if (now - last.at > 50) return;
    const elapsed = Math.max(16, last.at - first.at);
    let pan = (near(last.pan, first.pan) - first.pan) / elapsed;
    let tilt = (last.tilt - first.tilt) / elapsed;
    const perPixel = 1 / (RAD * motionFocal(last, box));
    if (Math.hypot(pan, tilt) < perPixel * 0.12) return;
    let then = performance.now();
    let expected = current();
    const coast = (at) => {
      frame = null;
      const view = current();
      if (locked() || !momentum() || VIEW.some((key) => view[key] !== expected[key])) return;
      const fall = Math.exp(-clamp(at - then, 0, 50) / COAST_MS);
      const travel = COAST_MS * (1 - fall);
      const reached = clamp(view.tilt + tilt * travel, -89, 89);
      change({ pan: view.pan + pan * travel, tilt: reached });
      expected = current();
      pan *= fall;
      tilt = Math.abs(reached) === 89 || expected.tilt !== reached ? 0 : tilt * fall;
      then = at;
      if (Math.hypot(pan, tilt) > perPixel * 6e-3) frame = requestAnimationFrame(coast);
    };
    frame = requestAnimationFrame(coast);
  };
  canvas2.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !ready()) return;
    const caught = frame !== null;
    stop();
    const box = canvas2.getBoundingClientRect();
    const p = point(e, box);
    tap = pointers.size === 0 && !caught ? { id: e.pointerId, p } : void 0;
    body2 = pointers.size === 0 ? bodyAt(p, box) : void 0;
    canvas2.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) startGrab(p, e.timeStamp, box);
  });
  canvas2.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") cursor = e;
    if (!ready() || !pointers.has(e.pointerId)) return;
    const box = canvas2.getBoundingClientRect();
    const p = point(e, box);
    const before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    if (tap && distance(tap.p, p) > 6) tap = void 0;
    const view = current();
    if (body2) {
      if (tap) return;
      const x = clamp(body2.centre[0] + p[0] - body2.p[0], 0, box.width);
      const y = clamp(body2.centre[1] + p[1] - body2.p[1], 0, box.height);
      sun.move(sight(view, [x, y], box));
    } else if (pointers.size === 1 && !tap) {
      const next = keepUnder(view, grab, p, box);
      change(next);
      remember(current(), e.timeStamp);
    } else if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const previous = distance(...before);
      const next = zoomed(view, previous > 0 && distance(a, b) > 0 ? distance(a, b) / previous : 1);
      change(keepUnder(next, sight(view, middle(...before), box), middle(a, b), box));
    }
  });
  const end = (e) => {
    if (!ready() || !pointers.delete(e.pointerId)) return;
    const box = canvas2.getBoundingClientRect();
    if (e.type === "pointerup" && pointers.size === 0) {
      const p = point(e, box);
      if (tap?.id === e.pointerId && distance(tap.p, p) <= 6) {
        if (body2) pin(...pixels(p, box), "Sun");
        else pin(...pixels(p, box));
      } else if (!body2 && momentum()) {
        fling(e.timeStamp, box);
      }
    }
    tap = body2 = grab = motion = void 0;
    if (pointers.size === 1) startGrab(pointers.values().next().value, e.timeStamp, box);
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas2.addEventListener(type, end);
  const magnify = (e, scale) => {
    const box = canvas2.getBoundingClientRect();
    const source = Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : cursor;
    const p = source ? point(source, box) : [box.width / 2, box.height / 2];
    const view = current();
    change(keepUnder(zoomed(view, scale), sight(view, p, box), p, box));
  };
  canvas2.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (e.timeStamp - scrolled > 200) mouse = notched(e);
      scrolled = e.timeStamp;
      if (!ready() || pointers.size || safariScale !== void 0) return;
      stop();
      const box = canvas2.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.height : 1;
      if (e.ctrlKey || mouse) {
        magnify(e, Math.exp(-0.01 * clamp(e.deltaY * unit, -25, 25)));
      } else {
        const view = current();
        const degrees2 = 2.5 * unit / (RAD * motionFocal(view, box));
        change({
          pan: view.pan + degrees2 * e.deltaX / (view.lens === "canvas" ? 1 : Math.max(0.2, Math.cos(view.tilt * RAD))),
          tilt: clamp(view.tilt - degrees2 * e.deltaY, -89, 89)
        });
      }
    },
    { passive: false }
  );
  canvas2.addEventListener("gesturestart", (e) => {
    e.preventDefault();
    if (!ready() || pointers.size) return;
    stop();
    safariScale = 1;
  });
  canvas2.addEventListener("gesturechange", (e) => {
    e.preventDefault();
    if (!ready() || pointers.size || safariScale === void 0 || !(e.scale > 0)) return;
    magnify(e, e.scale / safariScale);
    safariScale = e.scale;
  });
  canvas2.addEventListener("gestureend", (e) => {
    e.preventDefault();
    safariScale = void 0;
  });
  return cancel;
}

// src/arising/breathing-words.js
var SAID = { coming: "", in: "Breathe in", out: "Breathe out", closed: "Rest", gathering: "", home: "" };
function createWords(processes) {
  const words = document.createElement("p");
  words.className = "breathing-words";
  words.setAttribute("role", "status");
  document.body.append(words);
  const spoken = document.createElement("p");
  spoken.className = "spoken";
  spoken.setAttribute("role", "status");
  document.body.append(spoken);
  const button = document.getElementById("breathe");
  button.hidden = true;
  const written = ({ leaf, seed }) => leaf.breathing ? [{ leaf, seed }] : (leaf.menu ?? []).flatMap((inner) => written({ leaf: inner, seed }));
  const breathing = () => processes().going().findLast(({ kind }) => kind === "breathing");
  let told = "";
  let note = { text: "", at: 0 };
  return {
    /** Give the button the first breathing among what a scene's seeds begin; `begin` starts one from its seed.
     * @param {{leaf: any, seed: any}[]} leaves @param {(leaf: any, seed: any) => void} begin */
    offer(leaves, begin) {
      const [first] = leaves.flatMap(written);
      button.hidden = !first;
      button.onclick = () => {
        const one = breathing();
        if (one) processes().stop(one);
        else begin(first.leaf, first.seed);
      };
    },
    /** Say why something did not come; it is kept among the page's messages too. */
    say(text) {
      message(text);
      note = { text, at: performance.now() };
    },
    /** Say what is seen, to a screen reader only. */
    speak(text) {
      spoken.textContent = text;
    },
    tell() {
      const now = processes().going().map(processes().stage).findLast(Boolean);
      const line = now ? SAID[now.doing] : "";
      const noted = performance.now() - note.at < 5e3 ? note.text : "";
      const next = ["in", "out"].includes(now?.doing) ? `${line} \xB7 ${now.breath + 1} of ${now.count}` : line;
      button.textContent = breathing() ? "Stop breathing" : "Breathe";
      const shown = noted || next;
      words.className = breathing() && !noted ? "spoken" : "breathing-words";
      if (shown !== told) {
        told = shown;
        words.textContent = shown;
      }
    }
  };
}

// src/arising/motion.js
var smooth = (t) => t * t * t * (t * (6 * t - 15) + 10);
var shorter = (from, to) => wrap(to - from + 180, 360) - 180;
var TOGETHER = {
  view: { fields: ["pan", "tilt", "fov"], seconds: 2.5, thing: "view" },
  day: { fields: ["hour"], seconds: 5, thing: "hour", also: ["date", "sun"] },
  air: { fields: AIR, seconds: 6 },
  growth: { fields: ["grown"], seconds: 16, even: true }
};
var WAYS = {
  pan: (from, to, t) => from + shorter(from, to) * t,
  fov: (from, to, t) => from * (to / from) ** t,
  // (always onward through the day)
  hour: (from, to, t) => wrap(from + wrap(to - from, 24) * t, 24),
  windFrom: (from, to, t) => wrap(from + shorter(from, to) * t, 360),
  // (how far one sees goes by how much the air takes)
  visibility: (from, to, t) => 1 / (1 / from + (1 / to - 1 / from) * t)
};
var between = (field, from, to, t) => {
  if (t === 1 && field !== "pan") return field === "hour" ? wrap(to, 24) : to;
  return WAYS[field]?.(from, to, t) ?? from + (to - from) * t;
};
function createMotion({ current, change, owners, still, busy }) {
  const person = { change, take: owners.act, taken: owners.taken };
  const going = {};
  function stop(name) {
    cancelAnimationFrame(going[name]?.frame ?? 0);
    delete going[name];
  }
  function lost(name) {
    const [{ fields, also = [], thing }, one, now] = [TOGETHER[name], going[name], current()];
    return [...fields, ...also].some((f) => now[f] !== one.expected[f]) || (thing ? one.hand.taken(thing) : false);
  }
  function bring(name, given, hand, seconds = TOGETHER[name].seconds) {
    const { thing, even } = TOGETHER[name];
    const to = going[name] && !lost(name) ? { ...going[name].to, ...given } : given;
    stop(name);
    if (thing) hand.take(thing);
    const from = current();
    const fields = Object.keys(to).filter((f) => to[f] !== void 0 && to[f] !== from[f]);
    if (!fields.length) return;
    const at = (t) => Object.fromEntries(fields.map((f) => [f, between(f, from[f], to[f], t)]));
    if (still()) return void hand.change(at(1));
    const long = 1e3 * seconds * (even ? Math.max(...fields.map((f) => Math.abs(to[f] - from[f]))) : 1);
    let began = performance.now();
    let before = began;
    const one = { frame: 0, to, expected: from, hand };
    going[name] = one;
    const step = (now) => {
      if (lost(name)) return stop(name);
      if (busy()) began += now - before;
      before = now;
      if (!busy()) {
        const t = still() ? 1 : Math.min(1, Math.max(0, now - began) / long);
        hand.change(at(even ? t : smooth(t)));
        if (going[name] !== one) return;
        if (t === 1) return stop(name);
        one.expected = current();
      }
      one.frame = requestAnimationFrame(step);
    };
    one.frame = requestAnimationFrame(step);
  }
  return {
    /** Give the scene and the view other values. @param {any} to @param {Hand} [hand] */
    come({ date, poses, ...to }, hand = person) {
      if (date || to.hour !== void 0) {
        stop("day");
        hand.take("hour");
        if (date && date !== current().date) hand.change({ date });
        if (to.hour === current().hour) hand.change({ hour: to.hour });
      }
      for (const who of Object.keys(poses ?? {})) hand.take(poseThing(Number(who)));
      if (poses) hand.change({ poses: Object.assign([...current().poses], poses) });
      for (const [name, { fields }] of Object.entries(TOGETHER)) {
        const own = Object.entries(to).filter(([f]) => fields.includes(f));
        for (const [f] of own) delete to[f];
        if (own.length) bring(name, Object.fromEntries(own), hand);
      }
      if (Object.keys(to).length) hand.change(to);
    },
    /** Turn to a view in so many seconds. @param {{pan?: number, tilt?: number, fov?: number}} to @param {number} seconds @param {Hand} [hand] */
    glide: (to, seconds, hand = person) => bring("view", to, hand, seconds),
    /** a hand on the picture ends the turn, and whatever leads the view leads it no more; the rest goes on */
    halt() {
      stop("view");
      owners.act("view");
    },
    holdDay: () => stop("day"),
    /** What is given and not there yet, but for the view: the scene as it is meant to be. */
    coming() {
      const names = Object.keys(going).filter((name) => name !== "view" && !lost(name));
      return Object.assign({}, ...names.map((name) => going[name].to), names.includes("day") && { sun: null });
    }
  };
}

// src/arising/passing.js
var RATES = [-1e3, 1, 60, 1e3, 1440];
var DAY = 864e5;
function advance({ date, hour }, seconds, rate) {
  const total = hour + seconds * rate / 3600;
  const days = Math.floor(total / 24);
  return { date: new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10), hour: total - days * 24 };
}
var rateName = (rate) => rate === 1440 ? "A day in a minute" : `${rate < 0 ? "\u2212" : ""}${Math.abs(rate).toLocaleString("en")}\xD7`;
function rateControl(rate, set) {
  const label = document.createElement("label");
  const select = document.createElement("select");
  for (const one of /* @__PURE__ */ new Set([...RATES, rate])) select.add(new Option(rateName(one), String(one)));
  select.value = String(rate);
  select.oninput = () => set(Number(select.value));
  label.append("Speed", select);
  return select;
}
var CATCH = 5;
function createPassing(still = () => false, leave = (_at) => {
}, picture = void 0) {
  let now = null;
  let last = 1e3;
  const reached = ({ from, since, rate, with_ }) => advance(from, with_.time.now() - since, rate);
  const shown = (one) => {
    const left = still() ? 0 : one.behind * (1 - ease((one.with_.time.now() - one.caught) / CATCH));
    return left > 0 ? advance(reached(one), -3600 * left, 1) : reached(one);
  };
  return {
    needs: (
      /** @type {import('./owners.js').Thing[]} */
      ["hour"]
    ),
    uses: (
      /** @type {import('./owners.js').Thing[]} */
      []
    ),
    /** @param {{rate: number}} of @param {Day} from the scene's authored day, as it begins
     * @param {unknown} _view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin({ rate }, from, _view, with_) {
      if (!Number.isFinite(rate) || rate === 0)
        throw new RangeError(`The day passes at a rate that is not 0, as passing { rate = 1000 }, and not at ${rate}.`);
      const { date, hour } = from;
      const mine = {
        from: { date, hour },
        since: 0,
        rate,
        behind: wrap(hour - (picture?.().hour ?? hour), 24),
        caught: 0,
        with_
      };
      now = mine;
      last = rate;
      const end = (finished = false) => {
        if (now !== mine) return;
        now = null;
        leave(finished ? reached(mine) : shown(mine));
      };
      const set = (to) => {
        Object.assign(mine, { from: reached(mine), since: with_.time.now(), rate: to });
        last = to;
      };
      return {
        moving: () => now === mine,
        stop: end,
        end,
        finish: () => end(true),
        controls: [rateControl(rate, set)]
      };
    },
    /** whether it changes the picture now */
    moves: () => now !== null && !now.with_.time.paused(),
    /** The scene's authored day, before display easing. */
    reached: () => now ? reached(now) : null,
    /** the date and the hour now, or null when none goes on @returns {{date: string, hour: number}|null} */
    at() {
      let is = (
        /** @type {{date: string, hour: number}|null} */
        null
      );
      const one = now;
      one?.with_.alone(() => {
        is = shown(one);
      });
      return is;
    },
    /** Set the one going on to another date or hour, to pass from there. @param {Partial<Day>} to */
    set(to) {
      if (!now) return;
      const at = picture?.() ?? shown(now);
      const from = { ...reached(now), ...to };
      Object.assign(now, {
        from,
        since: now.with_.time.now(),
        behind: wrap(from.hour - at.hour, 24),
        caught: now.with_.time.now()
      });
    },
    /** the last rate asked for, to begin at again */
    last: () => last
  };
}

// src/arising/process-rows.js
function mirrored(own) {
  const label = document.createElement("label");
  const input = (
    /** @type {typeof own} */
    own.cloneNode(true)
  );
  input.removeAttribute("id");
  const named2 = own.labels?.[0] ?? own.closest("label");
  const [words, shown] = [named2?.firstChild?.textContent?.trim(), document.createElement("output")];
  if (!words) throw new Error(`The control "${own.id}" has no label, so a row cannot name it.`);
  const follow = () => {
    input.value = own.value;
    shown.value = named2?.querySelector("output")?.value ?? "";
  };
  follow();
  input.oninput = () => {
    own.value = input.value;
    own.dispatchEvent(new Event("input", { bubbles: true }));
  };
  own.addEventListener("input", follow);
  label.append(words, input, shown);
  return { label, end: () => own.removeEventListener("input", follow) };
}
function createRows(host, processes) {
  const list2 = document.createElement("ul");
  list2.className = "process-rows";
  list2.setAttribute("aria-label", "Going on now");
  list2.hidden = true;
  host.tabIndex = -1;
  host.append(list2);
  const rows = /* @__PURE__ */ new Map();
  function set(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  function button(does, run) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = does;
    b.onclick = () => {
      run();
      update();
    };
    return b;
  }
  function made(one) {
    const row = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = one.name;
    const how = document.createElement("span");
    const hold = button("Pause", () => one.time.paused() ? processes.resume(one) : processes.pause(one));
    const stop = button("Stop", () => void processes.stop(one));
    stop.setAttribute("aria-label", `Stop ${one.name}`);
    const controls = (one.playing.controls ?? []).map(mirrored);
    const words = document.createElement("p");
    words.append(name, how);
    row.append(words, hold, stop, ...controls.map(({ label }) => label));
    list2.append(row);
    return {
      row,
      tell() {
        const paused = one.time.paused();
        const now = one.stopped ? "ending" : [processes.progress(one), paused && "paused"].filter(Boolean).join(" \xB7 ");
        set(how, now && ` \xB7 ${now}`);
        set(hold, paused ? "Resume" : "Pause");
        hold.setAttribute("aria-label", `${paused ? "Resume" : "Pause"} ${one.name}`);
        for (const b of [hold, stop]) b.setAttribute("aria-disabled", String(one.stopped));
      },
      end() {
        const had = row.contains(document.activeElement);
        const next = (
          /** @type {HTMLElement|null} */
          row.nextElementSibling ?? row.previousElementSibling
        );
        for (const control of controls) control.end();
        row.remove();
        if (had) (next?.querySelector("button") ?? host).focus({ preventScroll: true });
      }
    };
  }
  function update() {
    const going = processes.going();
    for (const [one, row] of rows)
      if (!going.includes(one)) {
        rows.delete(one);
        row.end();
      }
    const begun = going.filter((one) => !rows.has(one));
    for (const one of begun) rows.set(one, made(one));
    for (const row of rows.values()) row.tell();
    list2.hidden = rows.size === 0;
    if (begun.length) list2.scrollTop = list2.scrollHeight;
  }
  return { update };
}

// src/arising/time.js
function createTime(clock) {
  let elapsed = 0;
  let last = clock();
  let paused = false;
  const now = () => {
    const at = clock();
    if (!paused) elapsed += Math.max(0, at - last);
    last = at;
    return elapsed;
  };
  return {
    now,
    pause() {
      now();
      paused = true;
    },
    resume() {
      now();
      paused = false;
    },
    paused: () => paused
  };
}

// src/arising/processes.js
var YOURS = ["breath", "light", "view"];
var isYours = (thing) => YOURS.includes(thing);
function createProcesses({ kinds, clock, owners, current, turn, unpin, say, speak, fail: fail2 }) {
  let all = [];
  const over = (one) => {
    owners.release(one);
    all = all.filter((other) => other !== one);
  };
  function alone(one, work) {
    const broke = (error) => fail2(error, `Playing "${one.name}"`);
    try {
      return work();
    } catch (error) {
      all = all.filter((other) => other !== one);
      broke(error);
      try {
        one.playing.end();
      } catch (second) {
        broke(second);
      }
      owners.release(one);
    }
    return void 0;
  }
  const going = () => {
    for (const one of all) {
      if (one.playing.step) alone(one, one.playing.step);
      if (!all.includes(one)) continue;
      if (alone(one, one.playing.moving) === false) {
        over(one);
        if (!one.stopped) happened(`${one.name} ended.`);
      }
    }
    return all;
  };
  function stop(one, why = `${one.name} stopped.`) {
    if (one.stopped) return false;
    happened(why);
    one.time.resume();
    one.stopped = true;
    one.needs = [];
    alone(one, one.playing.stop);
    return true;
  }
  function pause(one) {
    if (one.stopped) return;
    one.time.pause();
    alone(one, () => one.playing.pause?.());
  }
  function resume(one) {
    if (!one.time.paused()) return;
    one.time.resume();
    alone(one, () => one.playing.resume?.());
  }
  const lead = (one, to) => {
    if (owners.has("view", one)) turn(to, () => owners.taken("view") && !owners.has("view", one));
  };
  const kindOf2 = (leaf) => {
    const kind = kindOf(leaf);
    return kind in kinds ? kind : void 0;
  };
  return {
    going,
    kindOf: kindOf2,
    /** How far one is, in a few words. */
    progress: (one) => alone(one, () => one.playing.progress?.()) ?? "",
    /** Which breath one is on, or null. @param {Process} one */
    stage: (one) => alone(one, () => one.playing.stage?.()) ?? null,
    stop,
    pause,
    resume,
    /** Begin what a leaf gives, looked at from a view; `home` is where its seed's stone is. Why it did not begin (what is
     * out of sight cannot, and the page says so), or nothing when it did.
     * `unasked`: no one began it, so it never turns the view, nor does any part of it. `told`: whoever began it is told so
     * already, as the answer to their line.
     * @param {any} leaf @param {View} view @param {() => number[]} home @param {{unasked?: boolean, told?: boolean}} [how] */
    begin(leaf, view, home, { unasked = false, told = false } = {}) {
      going();
      const kind = kindOf2(leaf);
      const layer = kind && kinds[kind];
      if (!kind || !layer) throw new Error(`Nothing here plays "${leaf.name}", a leaf of ${Object.keys(leaf)}.`);
      const time = createTime(clock);
      const name = leaf.name ?? kind;
      const playing = layer.begin(leaf[kind], current(), view, {
        ...{ time, say, home, lead: (to) => lead(one, to) },
        lit: () => owners.has("light", one),
        another: (thing) => owners.taken(thing) && !owners.has(thing, one),
        alone: (work) => void alone(one, work)
      });
      if ("hidden" in playing) {
        say(playing.hidden);
        return playing.hidden;
      }
      const has = (things) => unasked ? things.filter((thing) => thing !== "view") : things;
      const one = {
        ...{ kind, name, time, playing, unasked, stopped: false, needs: has(playing.needs ?? layer.needs) },
        uses: has(playing.uses ?? layer.uses),
        lost(thing, to) {
          if (one.stopped) return;
          if (alone(one, () => one.playing.lost?.(thing)))
            happened(`${name} goes on without the ${thing}: ${to} took it.`);
          else stop(one, `${name} ended: ${to} took the ${thing}.`);
        }
      };
      playing.controls ??= layer.controls ?? [];
      if (playing.passed) say(playing.passed);
      if (playing.says) speak(playing.says);
      if (!told) happened(`${name} began.`);
      owners.take(one);
      all = [...all, one];
      if (owners.has("light", one)) unpin();
      if (playing.step) alone(one, playing.step);
      if (playing.view) lead(one, playing.view);
      return "";
    },
    /** Someone has said something: they take what is theirs from what no one began. What else goes on in the scene stays. */
    giveWay() {
      for (const one of going())
        if (one.unasked) {
          for (const thing of YOURS) if (owners.has(thing, one)) owners.act(thing);
        }
    },
    /** Stop the newest that is not stopped yet, and is yours: begun by you, or that needs what is yours. Whether there was one. */
    stopNewest() {
      const one = going().findLast(({ stopped, unasked, needs }) => !stopped && (!unasked || needs.some(isYours)));
      return one ? stop(one) : false;
    },
    /** A press at a place of the picture (pixels): whether it was on one, and stop it. */
    press(w, h, x, y, finger) {
      const on = going().findLast((one) => alone(one, () => one.playing.find?.(current(), w, h, x, y, finger)));
      return on ? stop(on) : false;
    }
  };
}

// src/arising/score-playing.js
var AHEAD = 90;
var LATE = 2;
var CATCH_UP = 512;
var takenBy = ({ hour, date, poses = {} }) => [
  ...hour === void 0 && !date ? [] : [
    /** @type {Thing} */
    "hour"
  ],
  ...Object.keys(poses).map((who) => poseThing(Number(who)))
];
var leavesOf = (leaf) => leaf.score ? leaf.score.contents.flatMap(leavesOf) : [leaf];
function validateParts(leaves, can) {
  for (const leaf of leaves)
    if (!can(leaf)) throw new Error(`Nothing here plays "${leaf.name ?? kindOf(leaf)}", a part of a score.`);
}
function endAll(ending) {
  const errors = [];
  for (const { playing } of ending)
    try {
      playing.end();
    } catch (error) {
      errors.push(error);
    }
  if (errors.length)
    throw errors.length === 1 ? errors[0] : new AggregateError(errors, "Parts of a score failed to end");
}
function createCursor(read) {
  let told = 0;
  let pending = null;
  return {
    pending: () => pending !== null,
    /** @param {number} until @param {number} before @param {number} budget
     * @param {(part: Part) => 'missed' | undefined} begin */
    step(until, before, budget, begin) {
      let missed = 0;
      let work = 0;
      while (work < budget) {
        if (!pending) {
          if (until <= told) break;
          pending = read(told, until, before);
          told = until;
        }
        const next = pending.next();
        if (next.done) {
          pending = null;
          continue;
        }
        work++;
        if (typeof next.value === "number") missed += next.value;
        else if (begin(next.value) === "missed") missed++;
      }
      return { missed, work };
    }
  };
}
function createScorePlayer({ kinds, clock: page, current, set }) {
  const needsOf = (leaf) => leaf.change ? takenBy(leaf.change) : kinds[kindOf(leaf)]?.needs ?? [];
  const usesOf = (leaf) => ["pan", "tilt", "fov"].some((one) => one in (leaf.change ?? {})) ? [
    /** @type {Thing} */
    "view"
  ] : kinds[kindOf(leaf)]?.uses ?? [];
  return {
    needs: [],
    uses: [],
    begin(of, _state, view, with_) {
      const { time, say, another } = with_;
      const score = (
        /** @type {Leaf} */
        { score: of }
      );
      const clock = clockOf(score, lengthOf);
      const leaves = leavesOf(score);
      const silent = (leaf) => kindOf(leaf) === "silence";
      validateParts(leaves, (leaf) => Boolean(leaf["change"] || kinds[kindOf(leaf)]));
      const needs = [...new Set(leaves.flatMap(needsOf))];
      const uses = [...new Set(leaves.flatMap(usesOf))].filter((thing) => !needs.includes(thing));
      const lost = /* @__PURE__ */ new Set();
      const unseen = /* @__PURE__ */ new Set();
      const free = (leaf) => !needsOf(leaf).some((thing) => lost.has(thing));
      const plays = (leaf) => !silent(leaf) && !unseen.has(leaf) && free(leaf);
      let on = (
        /** @type {On[]} */
        []
      );
      const ahead = (leaf) => Boolean(kinds[kindOf(leaf)]?.ahead);
      const count = (leaf) => leaf["change"] || lengthOf(leaf) === "beside" ? void 0 : Number(free(leaf) && !silent(leaf));
      const due = createCursor(clock.select((leaf) => !ahead(leaf), count));
      const sounds = createCursor(clock.select(ahead, count));
      const dueLate = leaves.some((leaf) => !ahead(leaf) && lengthOf(leaf) === 0) ? LATE : 0;
      let stopped = false;
      let given = "";
      let looks = view;
      let reached = 0;
      let boundary = Infinity;
      const let_ = (one, finished = false) => {
        if (one.let) return;
        one.let = true;
        one.time.resume();
        (finished ? one.playing.finish ?? one.playing.stop : one.playing.stop)();
      };
      const expire = (at) => {
        for (const one of on) if (one.until <= at - one.part.began) let_(one, true);
      };
      let viewed = -1;
      function look(to) {
        with_.lead(to);
        looks = to;
      }
      function begin(part) {
        const { leaf, began, ends } = part;
        const now = time.now();
        const kind = kindOf(leaf);
        if (!free(leaf)) return void 0;
        if (leaf["change"]) {
          const { pan, tilt, fov, ...to } = (
            /** @type {any} */
            leaf["change"]
          );
          if (Object.keys(to).length) set(to, (thing) => lost.has(thing) || another(thing));
          given = Object.values(to.poses ?? {}).at(-1) ?? given;
          if (!usesOf(leaf).length) return void 0;
          look({ pan: pan ?? looks.pan, tilt: tilt ?? looks.tilt, fov: fov ?? looks.fov });
          viewed = began;
          return void 0;
        }
        const beside = lengthOf(leaf) === "beside";
        if (!beside && (ends === null ? now - began > LATE : ends <= now)) {
          return silent(leaf) ? void 0 : "missed";
        }
        for (const one2 of on)
          if (beside && one2.kind === kind && !one2.let) {
            one2.until = Math.min(one2.until, began - one2.part.began);
            let_(one2, true);
          }
        const own = createTime(page);
        const one = (
          /** @type {On} */
          {
            ...{ part, kind, let: false, time: own, view: null },
            until: beside && ends !== null ? ends - began : Infinity
          }
        );
        const since = now - began;
        const state = current();
        boundary = Infinity;
        const playing = (
          /** @type {import('./processes.js').Kind} */
          kinds[kind].begin(
            leaf[kind],
            state,
            { pan: looks.pan, tilt: looks.tilt, fov: looks.fov },
            { ...with_, time: { ...own, now: () => Math.min(one.until, own.now() + since, boundary - began) } }
          )
        );
        if ("hidden" in playing) {
          say(playing.hidden);
          unseen.add(leaf);
          return void 0;
        }
        unseen.delete(leaf);
        if (playing.passed) say(playing.passed);
        one.playing = playing;
        one.view = playing.view ?? null;
        on.push(one);
        return void 0;
      }
      function step() {
        const now = time.now();
        if (stopped || time.paused()) return;
        const old = [...on];
        if (reached > 0 && !due.pending()) looks = current();
        const currentParts = due.step(clock.after(now), now - dueLate, CATCH_UP, (part) => {
          boundary = part.began;
          try {
            expire(boundary);
            return begin(part);
          } finally {
            boundary = Infinity;
          }
        });
        const missed = currentParts.missed + sounds.step(now + AHEAD, now - LATE, CATCH_UP - currentParts.work, begin).missed;
        if (missed) say(`${missed} of a score's parts went by unplayed while the page was out of sight.`);
        if (due.pending()) return;
        expire(now);
        for (const one of old) one.playing.step?.();
        for (const one of on) {
          if (!one.view || one.part.began > now) continue;
          if (one.part.began !== viewed) look(one.view);
          one.view = null;
        }
        reached = now;
      }
      const goesOn = () => due.pending() || sounds.pending() || clock.left(reached).some(plays);
      const over = () => stopped || !due.pending() && !sounds.pending() && reached >= clock.length || (lost.size > 0 || unseen.size > 0) && !goesOn();
      const shown = () => on.findLast(({ part, let: gone }) => !gone && part.began <= time.now());
      return {
        ...{ needs, uses, step },
        controls: [...new Set(leaves.flatMap((leaf) => kinds[kindOf(leaf)]?.controls ?? []))],
        moving() {
          on = on.filter(({ playing }) => playing.moving());
          return on.length > 0 || !over();
        },
        stop() {
          stopped = true;
          for (const one of on) let_(one);
        },
        end() {
          stopped = true;
          const ending = on;
          on = [];
          endAll(ending);
        },
        pause() {
          for (const one of on)
            if (!one.let) {
              one.time.pause();
              one.playing.pause?.();
            }
        },
        resume() {
          for (const one of on)
            if (!one.let) {
              one.time.resume();
              one.playing.resume?.();
            }
        },
        lost(thing) {
          lost.add(thing);
          for (const one of on) if (needsOf(one.part.leaf).includes(thing)) let_(one);
          return goesOn() || on.some((one) => !one.let && !silent(one.part.leaf));
        },
        stage: () => on.map(({ playing }) => playing.stage?.()).findLast(Boolean) ?? null,
        find: (...at) => on.some(({ playing }) => playing.find?.(...at)),
        progress() {
          const one = shown();
          if (given && (!one || silent(one.part.leaf))) return given;
          if (!one) return "";
          return [one.part.leaf.name, one.playing.progress?.()].filter(Boolean).join(", ");
        }
      };
    }
  };
}

// src/arising/silence.js
var createSilence = () => ({
  needs: [],
  uses: [],
  /** @param {{duration: number}} of */
  begin({ duration }, _state, _view, { time }) {
    let over = false;
    const end = () => {
      over = true;
    };
    return {
      moving: () => !over && time.now() < duration,
      ...{ stop: end, end },
      progress: () => `silence, ${Math.max(0, Math.ceil(duration - time.now()))} s left`
    };
  }
});

// src/arising/play.js
var playedIn = (leaf) => {
  return leaf.score ? leaf.score.contents.flatMap(playedIn) : [leaf];
};
var TURN2 = 2.5;
function createPlay({
  outOfSight: outOfSight2,
  owners,
  clock,
  rows,
  current,
  change,
  move,
  arrive,
  still,
  busy,
  unpin,
  fail: fail2,
  told
}) {
  const motion = createMotion({
    current,
    change,
    owners,
    still,
    busy
  });
  const words = createWords(() => processes);
  const passing = createPassing(still, arrive, current);
  const authored = () => {
    const day3 = passing.reached();
    return { ...current(), ...motion.coming(), ...day3 && { ...day3, sun: null } };
  };
  const kinds = {
    passing: {
      ...passing,
      begin(...args) {
        const playing = passing.begin(...args);
        motion.holdDay();
        return playing;
      }
    },
    silence: createSilence()
  };
  kinds["score"] = createScorePlayer({
    ...{ kinds, clock, current: authored },
    // (the hour is the score's own to move: a passing of its own goes on from there, and only another's takes it, though the score end)
    set({ date, hour, ...rest }, another) {
      const day3 = { ...date && { date }, ...hour !== void 0 && { hour } };
      const passes = passing.reached() && Object.keys(day3).length > 0;
      if (passes) passing.set(day3);
      motion.come(passes ? rest : { ...day3, ...rest }, { change: move, take() {
      }, taken: another });
    }
  });
  const processes = createProcesses({
    ...{ kinds, clock, owners, current: authored, unpin, fail: fail2, say: words.say, speak: words.speak },
    turn: (view, taken) => motion.glide(view, TURN2, { change: move, take() {
    }, taken })
  });
  const shown = createRows(rows, processes);
  const day2 = () => passing.at() ? processes.going().findLast((one) => !one.stopped && owners.has("hour", one)) ?? null : null;
  function pass(rate) {
    processes.begin({ name: "Time passing", passing: { rate } }, current(), () => [0, 0, 0]);
    update();
  }
  function update() {
    words.tell();
    shown.update();
    told();
  }
  function moonless({ change: to }) {
    const why = to?.moons > 0 && outOfSight2({ ...current(), moons: to.moons }, 1);
    if (why) words.say(why);
  }
  const can = (leaf) => playedIn(leaf).every((part) => part["change"] || kindOf(part) in kinds);
  window.setInterval(update, 120);
  return {
    ...{ motion, words, processes, passing, update, moonless },
    /** Begin a leaf from the page's own menu: a bell and a breathing begin at the nearest seed. @param {any} leaf @param {() => number[]} home
     * @param {{told?: boolean}} [how] @returns {string} why it did not begin, or nothing */
    begin(leaf, home, how) {
      if (leaf.change) motion.come(leaf.change);
      moonless(leaf);
      const why = leaf.change ? "" : processes.begin(leaf, current(), home, how);
      update();
      return why;
    },
    /** What the scene opens with being played. One that needs what is yours (the breath, the light) doesn't begin when nothing may move
     * or you have begun something; nor in a measurement, which is of the scene. The rest is the scene's own life.
     * @param {any[]} leaves @param {() => number[]} home @param {boolean} measured */
    open(leaves, home, measured) {
      const begun = processes.going().length > 0;
      for (const leaf of leaves) {
        const yours = playedIn(leaf).some((part) => kinds[kindOf(part)]?.needs.some(isYours));
        if (yours && measured) continue;
        const stays = still() ? "movement is off" : begun ? "something is being played already" : "";
        const why = yours && stays || (can(leaf) ? "" : "nothing on this page plays it");
        if (why) message(`${leaf.name} did not begin as the scene opened: ${why}.`);
        else processes.begin(leaf, current(), home, { unasked: true });
      }
      update();
    },
    can,
    /** Whether the day passes: `null` with none, or whether it is paused. */
    day: () => day2()?.time.paused() ?? null,
    /** The play button: begin the day's passing, or pause it, or let it go on. */
    toggleDay() {
      const one = day2();
      if (!one) return pass(passing.last());
      if (one.time.paused()) processes.resume(one);
      else processes.pause(one);
      update();
    },
    /** What else can be begun, once it is made. @param {Record<string, import('./processes.js').Kind>} more */
    add: (more) => void Object.assign(kinds, more)
  };
}

// src/arising/reconnect.js
var KEY = "arising.reconnect";
var APART = 6e4;
function reconnect(view, why) {
  try {
    const last = Number(JSON.parse(sessionStorage.getItem(KEY) ?? "{}").at ?? 0);
    if (Date.now() - last < APART) {
      message("The GPU was lost twice within a minute, so the scene was not opened again by itself. Reload the page.");
      return false;
    }
    if ([...document.querySelectorAll("textarea")].some((field) => field.value.trim())) {
      message(
        "The scene was not opened again by itself, to keep the note being written. Copy it, then reload the page."
      );
      return false;
    }
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), scene: location.search, view, why }));
  } catch (error) {
    message(`Could not keep the view, so the scene was not opened again by itself. ${String(error)}. Reload the page.`);
    return false;
  }
  location.reload();
  return true;
}
function reconnected(open) {
  try {
    const { view, ...rest } = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    if (!view) return;
    sessionStorage.setItem(KEY, JSON.stringify({ at: rest.at }));
    if (rest.scene !== location.search) return;
    message(`The GPU was lost at ${new Date(rest.at).toISOString()}, and the scene was opened again. ${rest.why}`);
    open(renamed(view));
  } catch (error) {
    message(`Could not bring back the view from before the GPU was lost. ${String(error)}`);
  }
}

// src/arising/scene-sheet.js
var percent = (n) => `${Math.round(100 * n)}%`;
var degrees = (n) => `${Number(n.toFixed(1))}\xB0`;
var hours = (n) => {
  const minutes = Math.floor(n * 60 + 1e-6);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};
var VIEW2 = {
  pan: ["Facing", (n) => `${degrees(n)} clockwise from north`],
  tilt: ["Tilt", (n) => n === 0 ? "level" : `${degrees(Math.abs(n))} ${n > 0 ? "up" : "down"}`],
  fov: ["Field of view", degrees],
  lens: ["Projection", (name) => name === "perspective" ? "rectilinear" : name]
};
var STATE = {
  date: ["Date", String],
  hour: ["Hour", hours],
  latitude: ["Latitude", (n) => `${degrees(Math.abs(n))} ${n < 0 ? "south" : "north"}`],
  sun: ["Sun", (at) => at ? `placed by hand at ${at.map(degrees).join(", ")}` : "where the date and hour put it"],
  cumulus: ["Clouds", percent],
  windSpeed: ["Wind", (n) => `${n.toFixed(1)} m/s`],
  windFrom: ["Wind from", degrees],
  windGust: ["Gusts", percent],
  visibility: ["Visibility", (n) => `${Math.round(n)} km`],
  mist: ["Mist", percent],
  haze: ["Haze", (n) => `${n.toFixed(2)}\xD7`],
  aurora: ["Aurora", percent],
  moons: ["Moons", String],
  grown: ["Growth", percent],
  snow: ["Snow", (on) => on ? "shown" : "hidden"],
  snowLine: ["Snow line", (n) => `${Math.round(n)} m`],
  lift: ["Summit raised", (n) => `${Math.round(n)} m`],
  layers: ["Shown within the body", (names) => names.join(", ") || "nothing"],
  look: ["Look", (name) => name === "none" ? "as it is" : name]
};
function list(id, rows) {
  el(id).replaceChildren(
    ...rows.flatMap(([name, value]) => {
      const [term, words] = [document.createElement("dt"), document.createElement("dd")];
      term.textContent = name;
      words.textContent = value;
      return [term, words];
    })
  );
}
async function openScene(definition, now, written, fail2) {
  const rows = (names) => Object.entries(names).filter(([key]) => now[key] !== void 0).map(([key, [name, words]]) => (
    /** @type {[string, string]} */
    [name, words(now[key])]
  ));
  const others = Object.entries(now).filter(([key, value]) => !(key in VIEW2) && !(key in STATE) && value !== void 0).map(([key, value]) => (
    /** @type {[string, string]} */
    [key, JSON.stringify(value)]
  ));
  el("scene-name").textContent = definition.title;
  list("scene-view", rows(VIEW2));
  list("scene-state", [...rows(STATE), ...others]);
  el("scene-file").textContent = written ? `${written.file}, as its author wrote it` : "This study has no scene file. These are its settings, from src/arising/scenes.js";
  const source = el("source");
  source.textContent = written ? "Loading the scene\u2026" : JSON.stringify(definition, null, 2);
  const sheet = el("description");
  sheet.showModal();
  sheet.scrollTop = 0;
  if (!written) return;
  try {
    source.textContent = await written.read();
  } catch (error) {
    source.textContent = `The scene could not be read. ${error}`;
    fail2(error, "Reading the scene");
  }
}

// src/arising/viewer.js
var HOURS = "A view saved before 24 December 2026 has an hour with it. It is left as it is now: a view says only where to look.";
var OPEN = 'dialog[open], body > :not(.choices) [aria-expanded="true"]:not(#orient-toggle)';
function output(input) {
  const result = input.nextElementSibling;
  if (!(result instanceof HTMLOutputElement)) throw new Error(`Missing output for ${input.id}`);
  return result;
}
function syncControls(view) {
  for (
    const id of
    /** @type {const} */
    ["ridge", "haze"]
  ) {
    if (!(id in view)) continue;
    const input = el(`coast-${id}`);
    input.valueAsNumber = view[id];
    output(input).value = `${view[id].toFixed(2)}\xD7`;
  }
}
async function showSample(canvas2, runtime, x, y, way) {
  const mountains = !!runtime.study;
  const px = Math.min(canvas2.width - 1, Math.max(0, Math.floor(x)));
  const py = Math.min(canvas2.height - 1, Math.max(0, Math.floor(y)));
  const { rgb, transmission, height, ...land } = runtime.probe(px, py);
  const found = runtime.select ? await runtime.select(way, land.distance, px, py) : land;
  if (!found) return null;
  const { owner, distance: distance2 } = found;
  const hex = hexOf(rgb);
  const name = document.createElement("strong");
  name.textContent = distance2 > 0 ? `${owner} \xB7 ${distance2.toFixed(1)} m` : owner;
  const detail = document.createElement("span");
  const chip2 = document.createElement("i");
  chip2.style.backgroundColor = hex;
  detail.append(
    chip2,
    mountains && owner === "Land" ? `${hex} \xB7 ${height.toFixed(1)} m above sea` : distance2 > 0 && !mountains ? `${hex} \xB7 Air transmission ${(100 * transmission).toFixed(1)}%` : hex
  );
  el("coast-sample").replaceChildren(name, detail);
  const compare = el("compare");
  compare.hidden = !runtime.api?.compareProbe;
  compare.onclick = async () => {
    const [gpu] = await runtime.api.compareProbe([[px, py]]);
    detail.textContent = `${hex} \xB7 GPU ${hexOf(gpu)}`;
  };
  const pin = el("coast-pin");
  pin.style.left = `${x * canvas2.clientWidth / canvas2.width}px`;
  pin.style.top = `${y * canvas2.clientHeight / canvas2.height}px`;
  pin.hidden = false;
  el("coast-probe").hidden = false;
  for (const animation of pin.getAnimations()) animation.cancel();
  if (!el("still").checked) pin.animate([{ scale: "0.4" }, { scale: "1.6" }, { scale: "1" }], { duration: 420 });
  return { owner, distance: distance2, thing: found.thing };
}
function mountainControls(study, runtime, change, fail2) {
  let pending = null;
  function liftTo(value) {
    el("lift").value = value;
    output(el("lift")).value = `${value} m`;
    pending ??= (async () => {
      do {
        const lift = Number(el("lift").value);
        await runtime.rebuild(lift);
        change({ lift });
      } while (Number(el("lift").value) !== runtime.stats.lift);
    })().finally(() => {
      pending = null;
    });
    return pending;
  }
  function syncSnow(next) {
    el("snowLine").value = next.snowLine;
    output(el("snowLine")).value = `${next.snowLine} m`;
    el("snow").checked = next.snow;
  }
  syncSnow(runtime.opening);
  const SLIDERS = (
    /** @type {const} */
    {
      grown: (n) => `${Math.round(100 * n)}%`,
      cumulus: (n) => `${Math.round(100 * n)}%`,
      windSpeed: (n) => `${n.toFixed(1)} m/s`,
      aurora: (n) => `${Math.round(100 * n)}%`,
      mist: (n) => `${Math.round(100 * n)}%`
    }
  );
  const NAMES = (
    /** @type {(keyof typeof SLIDERS)[]} */
    Object.keys(SLIDERS)
  );
  function syncSliders(next, patch) {
    for (const name of NAMES) {
      if (!(name in patch)) continue;
      const input = el(name);
      input.value = next[name];
      output(input).value = SLIDERS[name](next[name]);
    }
  }
  syncSliders(runtime.opening, runtime.opening);
  for (const name of NAMES) el(name).oninput = () => change({ [name]: Number(el(name).value) });
  el("snowLine").oninput = () => change({ snowLine: Number(el("snowLine").value) });
  el("snow").onchange = () => change({ snow: el("snow").checked });
  el("natural").hidden = false;
  el("natural").onclick = () => change({ ...study.snowDefaults });
  document.body.classList.add("mountains");
  el("mountain").hidden = false;
  el("lift").oninput = () => {
    liftTo(Number(el("lift").value)).catch((error) => fail2(error, "Rebuilding the summit"));
  };
  return {
    get pending() {
      return pending;
    },
    update(next, patch) {
      if ("snowLine" in patch || "snow" in patch) syncSnow(next);
      syncSliders(next, patch);
      if ("lift" in patch && next.lift !== runtime.stats.lift) {
        next.lift = runtime.stats.lift;
        return liftTo(patch.lift);
      }
      return void 0;
    }
  };
}
function openedWhen(first, shown, { came, stats }) {
  const after = (ms) => `${(ms / 1e3).toFixed(1)} s`;
  const last = Object.entries(came).filter(([, ms]) => ms <= shown).sort(([, a], [, b]) => b - a).slice(0, 5).map(([name, ms]) => `${name} ${after(ms)}`);
  const { laidAt, builtAt } = stats.plants;
  return [
    `Opened: the first picture after ${after(first)}, all that shows after ${after(shown)}, everything after ${after(performance.now())}.`,
    `The last to come: ${last.join(", ")}. The plants' leaves were laid out after ${after(laidAt)}, their programs built after ${after(builtAt)}.`
  ].join(" ");
}
async function startViewer(canvas2, definition, runtime, query2, fail2, ui) {
  const { opening, study } = runtime;
  let follow = null;
  let view = { ...opening };
  let scheduled = false, dirty = true, draining = false, busy = false, flight = 0;
  const owners = runtime.owners ?? createOwners();
  const status2 = el("status");
  const playButton = el("coast-play");
  function unpin() {
    el("coast-pin").hidden = true;
    el("compare").hidden = true;
    consciousness.present(null);
  }
  let lastDraw = 0, timer = 0;
  const { monitor: monitor2 } = ui;
  const { pressure } = monitor2;
  runtime.pressure = pressure;
  let deviceLost = false;
  runtime.target?.device?.lost.then(({ reason, message: words }) => {
    if (reason === "destroyed") return;
    deviceLost = true;
    pressure.clear(0);
    pressure.clear(1);
    monitor2.frames(0);
    monitor2.stage("");
    reconnect(view, words);
  });
  const gpu = runtime.target;
  let gpuTimed = Boolean(gpu?.timestamp), gpuBusy = false;
  if (!gpuTimed) message("GPU frame timing is unavailable here, so the pressure ring shows CPU work only.");
  let timedAt = -Infinity;
  let gpuLoad = 0;
  async function readGpu() {
    gpuBusy = true;
    const started = performance.now();
    let retired2 = false;
    const late = setTimeout(() => {
      retired2 = true;
      gpuBusy = false;
      pressure.clear(1);
      message("Waiting over a second for GPU timing. Drawing continues without it.");
    }, 1e3);
    try {
      const [ms] = await gpu.finishTiming();
      const now = performance.now();
      if (deviceLost || retired2 || now - started >= 1e3) return;
      const load = loadPercent(ms);
      gpuLoad = now - timedAt >= 1e3 ? load : smoothedLoad(gpuLoad, load, timedAt / 1e3, 2, now / 1e3);
      timedAt = now;
      monitor2.sample(1, ms);
    } catch (error) {
      gpuTimed = false;
      pressure.clear(1);
      message(`GPU frame timing failed and is off: ${String(error)}`);
    } finally {
      clearTimeout(late);
      if (!retired2) gpuBusy = false;
    }
  }
  const moves = () => dirty || play.passing.moves() || runtime.moving?.(view);
  function settle() {
    if (flight === 0 && !moves()) pressure.idle();
  }
  function remember(label) {
    clearTimeout(timer);
    timer = window.setTimeout(() => consciousness.record(label), 500);
  }
  function schedule() {
    if (scheduled || busy || draining || deviceLost || flight >= 2) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      drawIfChanged();
    });
  }
  const changedAt = {};
  const born = performance.now();
  function setView(next) {
    const now = performance.now();
    for (const key of /* @__PURE__ */ new Set([...Object.keys(view), ...Object.keys(next)])) {
      const same = JSON.stringify(view[key]) === JSON.stringify(next[key]);
      if (!same || !(key in changedAt)) changedAt[key] = now;
    }
    view = next;
  }
  const drawTimes = new Array(240).fill(-Infinity);
  let drawCount = 0;
  let firstAt = null;
  function change(patch) {
    if (["hour", "date", "sun", "elevation"].some((k) => k in patch)) owners.act("hour");
    if (VIEW.some((k) => k in patch)) owners.act("view");
    return move(patch);
  }
  function move(patch) {
    const next = { ...view, ...patch };
    if (!("sun" in patch) && ["hour", "date", "latitude"].some((k) => k in patch)) next.sun = null;
    if ("elevation" in patch) next.sun = [body(view, 0)[0], patch.elevation];
    validate(next);
    if ("pan" in patch || "tilt" in patch) follow = null;
    {
      const { clientWidth: w, clientHeight: h } = canvas2;
      next.fov = Math.min(next.fov, maxField(next.lens, w, h));
      next.tilt = boundedTilt(next, w, h);
    }
    const waiting = controls?.update(next, patch);
    setView(next);
    const fields = Object.keys(patch);
    if (fields.length)
      remember(fields.every((k) => VIEW.includes(k)) ? "Changed view" : `Adjusted ${fields.join(", ")}`);
    unpin();
    dirty = true;
    schedule();
    return waiting;
  }
  function told() {
    if (moves()) schedule();
  }
  function roomAhead() {
    return gpuTimed && performance.now() - timedAt < 1e3 && gpuLoad < 80;
  }
  function drawIfChanged() {
    if (busy || draining || deviceLost || flight >= 2) return false;
    if (!moves()) {
      settle();
      return false;
    }
    const w = Math.round(canvas2.clientWidth * devicePixelRatio);
    const h = Math.round(canvas2.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    const passed = play.passing.at();
    if (passed) setView({ ...view, ...passed, sun: null });
    if (follow !== null) {
      const [pan, alt] = body(view, follow);
      setView({ ...view, pan, tilt: boundedTilt({ ...view, tilt: Math.max(alt, view.fov * 0.12) }, w, h) });
    }
    if (canvas2.width !== w) canvas2.width = w;
    if (canvas2.height !== h) canvas2.height = h;
    syncControls(view);
    syncEye(view);
    syncTime(view);
    const timed = gpuTimed && !gpuBusy && drawCount % 4 === 0 && gpu.startTiming(1);
    const start2 = performance.now();
    let submitted;
    try {
      submitted = runtime.draw(view);
    } catch (error) {
      if (timed) gpu.cancelTiming();
      throw error;
    }
    lastDraw = performance.now() - start2;
    drawTimes[drawCount++ % drawTimes.length] = performance.now();
    dirty = false;
    if (submitted) {
      firstAt ??= performance.now();
      choices?.drawn();
      monitor2.sample(0, lastDraw);
      if (timed) void readGpu();
      monitor2.frames(++flight);
      runtime.idle().finally(() => {
        flight--;
        if (deviceLost) return;
        monitor2.frames(flight);
        if (moves()) schedule();
        else settle();
      });
    } else if (timed) gpu.cancelTiming();
    if (play.passing.moves() || submitted && roomAhead() && moves()) schedule();
    return submitted;
  }
  let choices = null;
  const current = () => view;
  const locked = () => busy;
  const restore = async (saved) => {
    cancel();
    follow = null;
    if ("hour" in saved) message(HOURS);
    await change(viewOf(saved));
  };
  const consciousness = startConsciousness({
    // Day and its two-moon variation have always shared private notes.
    id: definition.second ? "day" : definition.id,
    current: () => viewOf(current()),
    restore,
    close: ui.close,
    fail: fail2
  });
  for (const setting of [el("still"), matchMedia("(prefers-reduced-motion: reduce)")])
    setting.addEventListener("change", () => {
      dirty = true;
      schedule();
    });
  const arrive = (day2) => {
    setView({ ...view, ...day2, sun: null });
    dirty = true;
    schedule();
  };
  const play = createPlay({
    outOfSight,
    ...{ owners, rows: consciousness.going, clock: runtime.clock ?? (() => performance.now() / 1e3) },
    ...{
      current,
      change,
      move: (patch) => void move(patch),
      arrive,
      still: runtime.still ?? (() => el("still").checked),
      busy: () => busy
    },
    ...{ unpin: () => el("coast-unpin").click(), fail: fail2, told }
  });
  function furnished() {
    if (runtime.seeds)
      choices = createChoices({
        ...{
          canvas: canvas2,
          seeds: runtime.seeds,
          answers: runtime.answers,
          opens: runtime.opens,
          within: runtime.within(),
          play
        },
        ...{ current, fail: fail2, busy: () => busy }
      });
    play.add(runtime.kinds?.() ?? {});
    dirty = true;
    schedule();
    const shown = runtime.shownAt?.();
    if (firstAt === null || shown == null) return;
    message(openedWhen(firstAt, shown, runtime));
  }
  const close = () => {
    ui.close();
    unpin();
  };
  const momentum = (axis) => el("momentum").checked && !el("still").checked && !(VIEW.includes(axis) ? owners.taken("view") : ["hour", "date"].includes(axis) && owners.taken("hour"));
  const sun = {
    at() {
      const [az, alt] = body(view, 0).map((n) => n * Math.PI / 180);
      return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
    },
    move(vector) {
      follow = null;
      void change({ sun: angles(vector) });
    }
  };
  const select = async (x, y, id) => {
    if (ui.waking()) return;
    if (id === void 0 && choices?.press(x, y)) return;
    if (ui.compact()) ui.close();
    const way = direction(view, x, y, canvas2.width, canvas2.height);
    dirty = true;
    schedule();
    const found = await showSample(canvas2, runtime, x, y, way);
    if (found?.thing?.touched) choices?.touch(found.thing);
    if (!found) return;
    const { owner } = found;
    const [az, alt] = angles(way);
    const label = id ?? `${owner} \xB7 ${Math.round(az + 360) % 360}\xB0 / ${Math.round(alt)}\xB0`;
    const selection = { id: id ?? label, label, x: x / devicePixelRatio, y: y / devicePixelRatio };
    el("selection").hidden = false;
    el("subject").textContent = label;
    const saved = viewOf(view);
    el("return-to").onclick = async () => {
      await restore(saved);
      ui.close();
      consciousness.present(selection);
    };
    el("reflect").onclick = () => ui.write();
    consciousness.select(selection);
  };
  const pin = (...at) => {
    select(...at).catch((error) => fail2(error, "Finding what was touched"));
  };
  for (const event of ["pointerdown", "wheel", "gesturestart"])
    canvas2.addEventListener(event, () => {
      follow = null;
    });
  const cancel = navigate(canvas2, current, change, pin, locked, {
    ...{ sun, momentum: () => momentum("pan") }
  });
  keys(current, change, locked, {
    play: play.toggleDay,
    close
  });
  function reset() {
    cancel();
    close();
    el("coast-unpin").click();
    return change(opening);
  }
  el("reset").onclick = reset;
  window.addEventListener("resize", () => change({}));
  const menu = el("scores");
  function closeMenu() {
    menu.hidden = true;
    playButton.setAttribute("aria-expanded", "false");
  }
  function choice(name, run) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: name });
    button.onclick = () => {
      run();
      closeMenu();
      playButton.focus({ preventScroll: true });
    };
    return button;
  }
  const home = () => {
    const homes = (runtime.seeds ?? []).filter((seed) => seed.stone).map((seed) => seed.home());
    return homes.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? [0, 0, 0];
  };
  playButton.onclick = () => {
    if (!menu.hidden) return closeMenu();
    const paused = play.day();
    const day2 = paused === null ? [] : [choice(paused ? "Let the day go on" : "Pause the day", play.toggleDay)];
    const scores = [...bellstone_estuary_default.scores.anywhere, ...study?.scores.here ?? [], ...study?.playing ?? []].filter(
      play.can
    );
    const legend = (
      /** @type {Element} */
      menu.querySelector("legend")
    );
    menu.replaceChildren(legend, ...day2, ...scores.map((leaf) => choice(leaf.name, () => play.begin(leaf, home))));
    menu.hidden = false;
    playButton.setAttribute("aria-expanded", "true");
    menu.querySelector("button")?.focus({ preventScroll: true });
  };
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.target instanceof Node && !menu.contains(event.target) && !playButton.contains(event.target))
        closeMenu();
    },
    true
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (event.target instanceof Element && event.target.id === "say-line") return;
      if (!menu.hidden) closeMenu();
      else if (document.querySelector(OPEN) || !(play.processes.stopNewest() || choices?.escape())) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true }
  );
  el("coast-unpin").onclick = () => {
    unpin();
    runtime.unselect?.();
    consciousness.select(null);
    el("selection").hidden = true;
  };
  el("coast-ridge").oninput = () => change({ ridge: Number(el("coast-ridge").value) });
  el("coast-haze").oninput = () => change({ haze: Number(el("coast-haze").value) });
  for (
    const name of
    /** @type {const} */
    ["ridge", "haze"]
  ) showSetting(el(`coast-${name}`), name in view);
  const controls = study ? mountainControls(study, runtime, change, fail2) : null;
  const syncEye = eyeControls(change, cancel, unpin, current, momentum, {
    study,
    views: definition.views,
    following: () => follow,
    choose() {
      follow = null;
    },
    aim(index) {
      play.motion.halt();
      follow = index;
      void change({});
    }
  });
  const syncTime = timeControls(definition, change);
  const snapshot = () => ({ ...definition, view: { ...view } });
  el("inspect").onclick = () => openScene(definition, view, runtime.written, fail2);
  let lastRun = null;
  function statusButton(text, onclick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.onclick = onclick;
    return button;
  }
  function loadSection() {
    const now = performance.now();
    const recent = drawTimes.filter((t) => now - t <= 2e3).length;
    const counters = runtime.stats ? ["submissions", "pipelineBuilds", "readbacks", "liveAllocations", "bufferBytes", "uploadedBytes"].filter((k) => k in runtime.stats).map((k) => `${k} ${runtime.stats[k]}`).join(" \xB7 ") : "not available: this scene has no renderer counters";
    return [
      "LOAD (percent of the 16.7 ms frame budget)",
      formatNumbers(pressure.snapshot(), flight),
      `frames drawn in the last 2 s: ${recent}${recent > 0 && !moves() ? " (nothing is changing)" : ""}`,
      `renderer ${counters}`
    ];
  }
  function stillSection() {
    const now = performance.now();
    const since = (key) => ((now - (changedAt[key] ?? born)) / 1e3).toFixed(1);
    const axes = Object.keys(view).map(
      (key) => `${key} ${typeof view[key] === "number" ? Number(view[key].toFixed(2)) : JSON.stringify(view[key])} \xB7 unchanged for ${since(key)} s`
    );
    const latest = Math.max(born, ...Object.values(changedAt));
    return [
      "VIEW, STILL FOR",
      ...axes,
      `view unchanged for ${((now - latest) / 1e3).toFixed(1)} s`,
      `going on: ${play.processes.going().map(({ name, time }) => name + (time.paused() ? " (paused)" : "")).join(", ") || "nothing"}`
    ];
  }
  function report() {
    const stats = runtime.target?.stats;
    const adapter = stats?.adapter;
    const gpuInfo = adapter ? ["vendor", "architecture", "device", "description"].map((key) => `${key} ${adapter[key] || "(none)"}`).join(" \xB7 ") : "not available: this scene has no GPU target";
    const lines = [
      `Arising report \xB7 ${(/* @__PURE__ */ new Date()).toISOString()}`,
      `build ${"2639b971"}`,
      `page ${location.href}`,
      "",
      "DEVICE",
      `user agent ${navigator.userAgent}`,
      `screen ${screen.width} \xD7 ${screen.height} \xB7 devicePixelRatio ${window.devicePixelRatio} \xB7 canvas ${canvas2.width} \xD7 ${canvas2.height}`,
      `GPU ${gpuInfo}`,
      `timestamp-query ${runtime.target?.timestamp ? "available" : "not available"}`,
      "",
      `SCENE ${definition.id} (${definition.title})`,
      JSON.stringify(snapshot(), null, 2),
      "",
      ...loadSection(),
      "",
      ...stillSection(),
      "",
      "BENCHMARK",
      lastRun ? `time taken ${lastRun.seconds.toFixed(1)} s${lastRun.stopped ? ` \xB7 stopped at row ${lastRun.stopped}` : ""}` : "not run in this session",
      "",
      `MESSAGES (${messages.length})`,
      ...messages.map(reported)
    ];
    return lines.join("\n");
  }
  reporter.current = report;
  function copyReport(copied) {
    copyText(report(), status2, copied);
  }
  async function benchmark() {
    cancel();
    if (busy || draining) throw new Error("The previous benchmark is still using the GPU. Wait or reload the scene.");
    owners.act("hour");
    ui.close();
    unpin();
    consciousness.busy(true);
    busy = true;
    monitor2.stage("Benchmark");
    const controlsToPause = [el("forms-toggle"), el("orient-toggle"), el("thought-content")];
    for (const control of controlsToPause) control.inert = true;
    el("reset").disabled = true;
    status2.onclick = null;
    const stopper = new AbortController();
    const progress = document.createElement("span");
    progress.textContent = "Benchmark \xB7 starting";
    status2.replaceChildren(
      progress,
      " ",
      statusButton("Stop", () => stopper.abort("stopped with the Stop button"))
    );
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopper.abort("the page was hidden");
    };
    document.addEventListener("visibilitychange", onHidden);
    const { signal } = stopper;
    const stopped = new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    const awake = navigator.wakeLock?.request("screen").catch((error) => {
      message(`Screen wake lock refused: ${error}. Keep the screen awake by hand during the benchmark.`);
    });
    if (!awake) message("Screen wake lock is unavailable. Keep the screen awake by hand during the benchmark.");
    const started = performance.now();
    let row = 1;
    let measuring;
    try {
      const setup = Promise.all([import("./eye-test-EM5W4D5S.js"), controls?.pending, runtime.furnished, runtime.idle()]);
      const [bench] = await Promise.race([setup, stopped]);
      signal.throwIfAborted();
      measuring = bench.measure(runtime, canvas2, view, {
        signal,
        sample: monitor2.sample,
        progress: (at, rows) => {
          row = at;
          progress.textContent = `Benchmark \xB7 row ${at} of ${rows}`;
          monitor2.stage(progress.textContent);
        }
      });
      const result = { build: "2639b971", scene: definition.id, ...await Promise.race([measuring, stopped]) };
      lastRun = { seconds: (performance.now() - started) / 1e3, stopped: null };
      message(`${definition.title} \xB7 ${result.build}
${result.summary}`);
      return result;
    } catch (error) {
      if (!signal.aborted || error !== signal.reason) throw error;
      lastRun = { seconds: (performance.now() - started) / 1e3, stopped: row };
      message(`Benchmark stopped at row ${row}: ${error}.`);
      if (measuring) {
        draining = true;
        measuring.catch((late) => {
          if (late !== signal.reason) fail2(late, "Stopping the benchmark");
        }).then(() => runtime.idle()).then(() => {
          draining = false;
          monitor2.stage("");
          schedule();
        }).catch((late) => fail2(late, "Waiting for the GPU after Stop. Reload the scene"));
      }
      return { ...lastRun, results: [] };
    } finally {
      document.removeEventListener("visibilitychange", onHidden);
      awake?.then((lock) => lock?.release()).catch((error) => message(`Could not release the screen wake lock: ${error}`));
      consciousness.busy(false);
      busy = false;
      monitor2.stage(draining ? "Waiting for the GPU after Stop. Reload if the wait continues" : "");
      for (const control of controlsToPause) control.inert = false;
      el("reset").disabled = false;
      status2.textContent = "";
      dirty = true;
      schedule();
    }
  }
  document.body.classList.add("headland");
  monitor2.stage("");
  el("headland").classList.remove("loading");
  status2.textContent = "";
  drawIfChanged();
  let saying = null;
  const kept = createKept(definition.id);
  const sayingFrom = () => Promise.all([
    ...[import("./saying-OEQL6EJW.js"), import("./reading-R6QDUZLR.js")],
    ...[runtime.written.read(), runtime.written.library()]
  ]).then(
    ([{ createSaying }, { askReader }, source, library]) => createSaying({
      ...{ reader: askReader(source, library), current: () => view, motion: play.motion, room: runtime.room, kept },
      async show(added) {
        await runtime.furnished;
        await runtime.show(added);
        dirty = true;
        schedule();
      },
      play: {
        ...{ can: play.can },
        begin: (leaf) => play.begin(leaf, home, { told: true })
      }
    })
  );
  function addAgain() {
    if (!runtime.written || kept.read().parts.length === 0) return;
    saying ??= sayingFrom();
    saying.catch((error) => {
      saying = null;
      fail2(error, "Adding what you said before to the scene");
    });
  }
  async function say(line, by = said(String(line))) {
    const refuse = (why, cause = void 0) => {
      answered(by, why, { wrong: true, ...cause ? { more: storyOf(cause) } : {} });
      return new Error(why, { cause });
    };
    if (!runtime.written || !definition.wind)
      throw refuse(`${definition.title} has no weather to speak to. Open ?eye and say it there.`);
    saying ??= sayingFrom();
    const read = await saying.catch((error) => {
      saying = null;
      throw refuse(`The language did not load, so the line was not read. Say it again. ${error}`, error);
    });
    if (busy) throw refuse("A benchmark is running. Say the line when it is done.");
    play.processes.giveWay();
    return read(line, by);
  }
  if (runtime.written && definition.wind) consciousness.listens(say);
  const api = {
    say,
    result: (
      /** @type {unknown} */
      void 0
    ),
    report,
    build: "2639b971",
    study: definition.id,
    snapshot,
    ...runtime.api,
    diagnostics: () => ({
      ...runtime.stats,
      ...runtime.diagnostics?.(),
      view: { ...view },
      inFlight: flight
    }),
    setObservation: (patch) => {
      if (busy) throw new Error("Benchmark in progress");
      validatePatch(patch, opening);
      return change(patch);
    },
    drawIfChanged,
    benchmark,
    reset
  };
  Object.assign(window, { arising: api });
  reconnected((was) => {
    validatePatch(was, opening);
    void change(was);
  });
  const ready = () => message(`${definition.title} ready \xB7 ${api.build}`);
  if (runtime.furnished) {
    message("Controls available. Preparing scene layers\u2026");
    monitor2.preparing(true);
    runtime.furnished.then(() => {
      if (deviceLost) return;
      furnished();
      addAgain();
      if (study) play.open(study.playing, home, query2.has("benchmark"));
      ready();
    }).catch((error) => fail2(error, "Preparing scene layers")).finally(() => monitor2.preparing(false));
  } else ready();
  enableReport(report);
  if (!definition.benchmark) el("run-benchmark").hidden = true;
  else
    el("run-benchmark").onclick = () => showBenchmark(api, copyReport).catch((error) => fail2(error, "Running the benchmark"));
  if (query2.has("benchmark")) {
    if (definition.benchmark) await showBenchmark(api, copyReport);
    else message(`${definition.title} has no benchmark. Open ?eye&benchmark: only that scene has one.`);
  }
}
var COPY_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>';
var CHECK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>';
function flashCheck(button, icon) {
  clearTimeout(button.checkTimer);
  button.innerHTML = CHECK_ICON;
  button.checkTimer = setTimeout(() => {
    button.innerHTML = icon;
  }, 1500);
}
var CLOSE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
function iconButton2(label, icon, onclick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = icon;
  button.onclick = onclick;
  return button;
}
var reporter = { current: null };
function enableReport(report) {
  const button = el("copy");
  button.onclick = () => copyText(report(), el("status"), () => flashCheck(button, COPY_ICON));
}
function copyText(text, status2, copied) {
  const failed = (reason) => {
    message(`Could not copy the report: ${reason}. It is shown in the box to select and copy by hand.`);
    const box = document.createElement("textarea");
    box.readOnly = true;
    box.rows = 12;
    box.value = text;
    status2.append(box);
    box.select();
  };
  if (!navigator.clipboard) return failed("this browser has no clipboard");
  navigator.clipboard.writeText(text).then(
    () => {
      message(`Report copied (${text.length} characters)`);
      copied?.();
    },
    (error) => failed(error?.message ?? String(error))
  );
}
var failureText;
function showFailureBar(line, fallback) {
  const status2 = el("status");
  status2.onclick = null;
  if (failureText?.isConnected) {
    failureText.textContent = line;
    return;
  }
  failureText = fillStatusBar(status2, line, (done) => copyText((reporter.current ?? fallback)(), status2, done));
}
function fillStatusBar(status2, line, copy) {
  const text = document.createElement("span");
  text.textContent = line;
  const actions = document.createElement("span");
  actions.className = "actions";
  actions.append(
    iconButton2("Copy report", COPY_ICON, (event) => {
      const button = event.currentTarget;
      copy(() => flashCheck(button, COPY_ICON));
    })
  );
  const close = iconButton2("Close", CLOSE_ICON, () => {
    status2.textContent = "";
  });
  close.classList.add("close");
  status2.replaceChildren(close, text, " ", actions);
  return text;
}
async function showBenchmark(api, copyReport) {
  const status2 = el("status");
  api.result = void 0;
  const result = await api.benchmark();
  api.result = result;
  fillStatusBar(
    status2,
    result.stopped ? `Benchmark stopped at row ${result.stopped}` : "Benchmark complete",
    copyReport
  );
}
function showSetting(input, show) {
  const label = input.closest("label");
  if (label) label.hidden = !show;
}
function timeControls(scene, change) {
  const orbit = !scene.terrain;
  showSetting(el("brightness"), orbit);
  el("brightness").oninput = () => change({ brightness: Number(el("brightness").value) });
  el("orbit").onclick = () => change({ sun: null });
  return (v) => {
    el("orbit").hidden = !v.sun;
    if (orbit) {
      el("brightness").value = v.brightness;
      el("glow").value = `${Math.round(v.brightness * 100)}%`;
    }
  };
}

// src/arising/host.js
var canvas = document.querySelector("canvas");
for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
document.addEventListener(
  "wheel",
  (event) => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  },
  { passive: false }
);
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && ["+", "=", "-", "0"].includes(event.key)) event.preventDefault();
});
window.arisingMessages = messages;
var statusLine = el("status");
message(statusLine.textContent);
var operation = "Opening Arising";
var panicText = null;
window.arisingPanic = (text) => {
  panicText = text;
};
function fail(thrown, action2 = operation) {
  const panicked = panicText !== null && thrown instanceof WebAssembly.RuntimeError;
  const error = panicked ? new Error(`Rust panic: ${panicText}`, { cause: thrown }) : thrown;
  if (panicked) panicText = null;
  const first = String(error?.message ?? error).split(/(?<=[.!?])\s/)[0];
  const line = `${action2} failed: ${first.length > 160 ? `${first.slice(0, 157)}\u2026` : first}`;
  const story = `page ${document.title} \xB7 build 2639b971 \xB7 ${innerWidth} \xD7 ${innerHeight} at ${devicePixelRatio}\xD7`;
  const shown = message(line, { wrong: true, more: `${story}
${storyOf(error)}` })?.label ?? line;
  const bar = () => showFailureBar(shown, () => startupReport(shown));
  bar();
  el("thoughts-toggle").classList.add("problem");
  el("problems").hidden = false;
  el("problems").onclick = bar;
}
function startupReport(shown) {
  return [
    `Arising startup report \xB7 ${(/* @__PURE__ */ new Date()).toISOString()}`,
    "build 2639b971",
    `page ${location.href}`,
    navigator.userAgent,
    shown,
    "",
    `MESSAGES (${messages.length})`,
    ...messages.map(reported)
  ].join("\n");
}
window.addEventListener("unhandledrejection", (event) => fail(event.reason));
window.addEventListener("error", (event) => fail(event.error ?? event.message));
var query = new URLSearchParams(location.search);
function studies(scene) {
  const studyTitle = el("study"), menu = el("studies");
  studyTitle.textContent = scene.title;
  document.title = `${scene.title} \xB7 Arising`;
  for (const [id, { title }] of Object.entries(scenes)) {
    menu.add(new Option(title, id, id === scene.id, id === scene.id));
  }
  window.addEventListener("pageshow", () => {
    menu.value = scene.id;
  });
  menu.onchange = () => {
    const destination = menu.value;
    menu.value = scene.id;
    if (destination !== scene.id) location.assign(`?${destination}`);
  };
}
async function start() {
  const scene = readScene(query, location.hash);
  studies(scene);
  const ui = instruments(canvas);
  enableReport(() => startupReport(operation));
  el("headland").hidden = false;
  try {
    await openScene2(scene, ui);
  } catch (error) {
    ui.monitor.stage("");
    throw error;
  }
}
async function openScene2(scene, ui) {
  const old = retired.filter((name) => query.has(name));
  if (old.length) message(`${old.join(", ")} in the address is retired. Showing ${scene.title}.`);
  operation = "Loading the Arising runtime";
  status(statusLine, "Loading Arising\u2026");
  ui.monitor.stage(operation, statusLine);
  await waitFor("the Arising runtime", __wbg_init());
  readLayout(terrainLayout());
  operation = "Preparing the scene";
  message(`${operation} \xB7 ${scene.title}`);
  statusLine.textContent = `Preparing ${scene.title}\u2026`;
  ui.monitor.stage(operation, statusLine);
  const runtime = await waitFor("the scene renderer", compile(scene, canvas, fail), 60);
  operation = "Starting the viewer";
  message(operation);
  window.arisingRuntime = runtime;
  await startViewer(canvas, scene, runtime, query, fail, ui);
  operation = "Running the viewer";
}
start().catch((error) => {
  statusLine.textContent = "";
  fail(error);
});
