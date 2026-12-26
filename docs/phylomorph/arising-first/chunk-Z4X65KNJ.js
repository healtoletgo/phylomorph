import {
  kindOf
} from "./chunk-22VXUAN2.js";
import {
  BODY_LAYERS,
  LOOKS
} from "./chunk-775O4PGK.js";

// src/arising/values.js
var VALUES = {
  pan: { is: "angle", from: -360, to: 360, eg: "pan = 10\xB0", unit: "\xB0" },
  tilt: { is: "angle", from: -90, to: 90, eg: "tilt = 10\xB0", unit: "\xB0" },
  fov: { is: "angle", from: 1, to: 179, eg: "fov = 40\xB0", unit: "\xB0" },
  date: { is: "day", eg: 'date = "2026-06-21"' },
  hour: { is: "none", from: 0, to: 24, eg: "hour = 10" },
  cumulus: { is: "none", from: 0, to: 1, eg: "cumulus = 0.3" },
  windSpeed: { is: "speed", from: 0, to: 60, eg: "windSpeed = 5m/s", unit: " m/s" },
  windFrom: { is: "angle", from: 0, to: 360, eg: "windFrom = 270\xB0", unit: "\xB0" },
  windGust: { is: "none", from: 0, to: 1, eg: "windGust = 0.3" },
  visibility: { is: "length", from: 100, to: 1e6, eg: "visibility = 40km", per: 1e3, unit: " km" },
  aurora: { is: "none", from: 0, to: 1, eg: "aurora = 0.3" },
  mist: { is: "none", from: 0, to: 1, eg: "mist = 0.3" },
  grown: { is: "none", from: 0, to: 1, eg: "grown = 1" },
  moons: { is: "whole", eg: "moons = 2" },
  style: { is: LOOKS, eg: 'style = "ink"', as: "look" },
  layers: { is: BODY_LAYERS, many: true, eg: 'layers = ["bones"]' },
  pose: { is: "pose", eg: 'pose = "lotus"', as: "poses" }
};
var AIR = (
  /** @type {const} */
  [
    "cumulus",
    "windSpeed",
    "windFrom",
    "windGust",
    "visibility",
    "aurora",
    "mist"
  ]
);

// src/arising/score.js
var FINE = 1e6;
var LEAST = 0.1;
var called = (leaf, path) => leaf?.name ? `"${leaf.name}"` : path.length ? `part ${path.map((i) => i + 1).join(".")}` : "a score";
function fine(time, name) {
  if (!Number.isFinite(time))
    throw new Error(`Score: the time "${name}" is ${time}. Give seconds since the score began.`);
  return Math.round(time * FINE);
}
function layOut(leaf, path, lengthOf) {
  const who = called(leaf, path);
  if (leaf === null || typeof leaf !== "object")
    throw new Error(`Score: ${who} is ${leaf}. Write a leaf there: bell {}.`);
  if (leaf["menu"]) throw new Error(`Score: ${who} is a menu, which cannot be played. Write what is on it instead.`);
  if (!leaf.score) {
    const lasts = lengthOf(leaf);
    const beside = lasts === "beside";
    const length = beside ? 0 : lasts;
    if (typeof length !== "number" || !(length === 0 || length >= 1 / FINE && length < Infinity))
      throw new Error(
        `Score: ${who} is ${length} seconds long. A part's length is a number of seconds: 0, or a millionth or more.`
      );
    const whole = Math.round(length * FINE);
    return { leaf, path, parts: [], starts: [], beside, round: whole, repeat: 1, length: whole };
  }
  const { contents, repeat: times = 1 } = leaf.score;
  const repeat = times === "forever" ? Infinity : times;
  if (!Array.isArray(contents) || !contents.length)
    throw new Error(`Score: ${who} has no contents. Write at least one leaf: contents = [bell {}].`);
  if (times !== "forever" && !(Number.isInteger(times) && times >= 1))
    throw new Error(`Score: ${who} has repeat = ${times}. Write a whole number, 1 or more, or forever.`);
  const parts = contents.map((part, i) => layOut(part, [...path, i], lengthOf));
  const starts = [];
  let round = 0;
  for (const part of parts) {
    if (round === Infinity)
      throw new Error(
        `Score: ${called(part.leaf, part.path)} comes after a part that goes on forever, so it never begins.`
      );
    starts.push(round);
    round += part.length;
  }
  if (round === Infinity && repeat > 1)
    throw new Error(`Score: ${who} repeats, but one of its parts goes on forever, so it never comes round again.`);
  if (round < LEAST * FINE && repeat > 1)
    throw new Error(
      `Score: ${who} repeats, but ${round ? "in less than a tenth of a second" : "takes no time"}. Put a silence in it: silence { duration = 30s }.`
    );
  return { leaf, path, parts, starts, beside: false, round, repeat, length: repeat === 1 ? round : round * repeat };
}
function roundAt({ round, repeat }, base, time) {
  if (repeat === 1) return 0;
  const k = Math.max(0, Math.floor((time - base) / round));
  return Math.min(k, repeat - 1);
}
var roundFrom = ({ round }, base, k) => k ? base + k * round : base;
var endOf = (of, i, base, outer) => of.starts[i] + of.parts[i].length < of.round ? base + of.length : outer;
function select(of, use) {
  if (!of.leaf.score) return use(of.leaf) ? of : null;
  const parts = [];
  const starts = [];
  for (const [i, part] of of.parts.entries()) {
    const kept = select(part, use);
    if (kept) {
      parts.push(kept);
      starts.push(of.starts[i]);
    }
  }
  return parts.length ? { ...of, parts, starts } : null;
}
function countRounds(of, count, rounds) {
  const parts = of.leaf.score ? of.parts.map((part) => countRounds(part, count, rounds)) : [count(of.leaf)];
  if (parts.some((part) => part === void 0)) return void 0;
  const total = parts.reduce((sum, part) => (sum ?? 0) + (part ?? 0), 0) ?? 0;
  rounds.set(of, total);
  return of.repeat === Infinity ? void 0 : total * of.repeat;
}
function* begun(of, base, outer, from, to, skip = { before: 0, rounds: /* @__PURE__ */ new Map() }) {
  if (!of.leaf.score) {
    const ends = of.length > 0 ? base + of.length : of.beside ? outer : null;
    if (base >= from && base < to) yield { leaf: of.leaf, path: of.path, began: base, ends };
    return;
  }
  if (from > base + of.length || base >= to) return;
  const first = roundAt(of, base, from);
  for (let k = first; k < of.repeat; k++) {
    const start = roundFrom(of, base, k);
    if (k > 0 && k === first && start === from) yield* inRound(of, base, outer, k - 1, from, to, skip);
    if (start >= to) return;
    const count = skip.rounds.get(of);
    const end = Math.min(skip.before, to);
    if (count !== void 0 && of.round > 0 && start >= from && start + of.round < end) {
      const rounds = Math.min(of.repeat - k, Math.floor((end - 1 - start) / of.round));
      yield count * rounds;
      k += rounds - 1;
    } else yield* inRound(of, base, outer, k, from, to, skip);
  }
}
function* inRound(of, base, outer, k, from, to, skip) {
  const start = roundFrom(of, base, k);
  for (const [i, part] of of.parts.entries())
    yield* begun(part, start + /** @type {number} */
    of.starts[i], endOf(of, i, base, outer), from, to, skip);
}
function lasting(of, base, time) {
  if (!(time >= base && time < base + of.length)) return null;
  if (!of.leaf.score) return { leaf: of.leaf, path: of.path, began: base, ends: base + of.length };
  const start = roundFrom(of, base, roundAt(of, base, time));
  for (const [i, part] of of.parts.entries()) {
    const found = lasting(part, start + /** @type {number} */
    of.starts[i], time);
    if (found) return found;
  }
  return null;
}
var besides = (of) => of.beside ? [kindOf(of.leaf)] : of.parts.flatMap(besides);
function lastOf(kind, of, base, outer, time) {
  if (base > time) return null;
  if (of.beside && kindOf(of.leaf) === kind) return { leaf: of.leaf, path: of.path, began: base, ends: outer };
  for (let k = roundAt(of, base, time), least = Math.max(0, k - 1); k >= least; k--) {
    const start = roundFrom(of, base, k);
    for (let i = of.parts.length - 1; i >= 0; i--) {
      const part = (
        /** @type {Laid} */
        of.parts[i]
      );
      const found = lastOf(kind, part, start + /** @type {number} */
      of.starts[i], endOf(of, i, base, outer), time);
      if (found) return found;
    }
  }
  return null;
}
function left(of, base, time) {
  if (!of.leaf.score) return base >= time ? [of.leaf] : [];
  const k = roundAt(of, base, time);
  return of.parts.flatMap(
    (part, i) => (
      // (with a round to come after this one, all of it is)
      left(part, k + 1 < of.repeat ? time : roundFrom(of, base, k) + /** @type {number} */
      of.starts[i], time)
    )
  );
}
function clockOf(leaf, lengthOf) {
  const laid = layOut(leaf, [], lengthOf);
  const kinds = [...new Set(besides(laid))];
  const told = (part) => ({
    ...part,
    began: part.began / FINE,
    ends: part.ends === null ? null : part.ends / FINE
  });
  return {
    /** When its last part with a length ends: 0 with none, Infinity for never. It ends then, or when what began after that part
     * has ended too: a bell when its ring dies, a passing when it is stopped. */
    length: laid.length / FINE,
    /** The parts on at a time: the one with a length, and what goes on beside it. What has no length only begins. @returns {Part[]} */
    at(time) {
      const now = fine(time, "at");
      return [lasting(laid, 0, now), ...kinds.map((kind) => lastOf(kind, laid, 0, null, now))].flatMap(
        (part) => part && (part.ends === null || now < part.ends) ? [told(part)] : []
      );
    },
    /** The leaves that may still begin at a time or after it, each once. @returns {Leaf[]} */
    left: (time) => [...new Set(left(laid, 0, fine(time, "left")))],
    /** What begins from a time up to, and not at, another: in order, and each once however the time is cut. It is asked one by
     * one, as a score that goes on forever begins without end. @returns {Generator<Part>} */
    between(from, to) {
      const [first, last] = [fine(from, "from"), to === Infinity ? to : fine(to, "to")];
      if (last < first)
        throw new Error(`Score: asked what begins from ${from} s to ${to} s. The first must come before.`);
      return (function* () {
        for (const part of begun(laid, 0, null, first, last)) if (typeof part !== "number") yield told(part);
      })();
    },
    /** The exclusive end of a range that includes leaves due at this time. */
    after: (time) => (Math.floor(time * FINE) + 1) / FINE,
    /** A stream for selected parts. Reports complete expired rounds as counts where no part must act.
     * @param {(leaf: Leaf) => boolean} use @param {(leaf: Leaf) => number | undefined} count */
    select(use, count) {
      const selected = select(laid, use);
      return function* (from, to, before) {
        if (!selected) return;
        const rounds = /* @__PURE__ */ new Map();
        if (from < before) countRounds(selected, count, rounds);
        const skip = { rounds, before: fine(before, "before") };
        for (const part of begun(selected, 0, null, fine(from, "from"), fine(to, "to"), skip))
          yield typeof part === "number" ? part : told(part);
      };
    }
  };
}

export {
  VALUES,
  AIR,
  clockOf
};
