import {
  AIR,
  VALUES,
  clockOf
} from "./chunk-Z4X65KNJ.js";
import {
  kindOf,
  lengthOf
} from "./chunk-22VXUAN2.js";
import "./chunk-775O4PGK.js";
import {
  DiagError,
  diag,
  fail,
  formatDiagnostic
} from "./chunk-KYCZK7F3.js";
import {
  Mistake
} from "./chunk-IVYYABCI.js";
import {
  answered,
  happened,
  message,
  recalled,
  said,
  storyOf,
  told
} from "./chunk-4IKX3TAF.js";

// src/arising/added.js
function kept(all, before) {
  const had = new Map(before.map((one) => [JSON.stringify(one), one]));
  return all.map((one) => had.get(JSON.stringify(one)) ?? one);
}
function createAdded(reader, show) {
  let now = { parts: (
    /** @type {Part[]} */
    []
  ), added: (
    /** @type {Added} */
    { words: [], rocks: [], plants: [] }
  ) };
  return {
    parts: () => now.parts,
    /** the very things the layers have, of these that say the same @param {any[]} things */
    these: (things) => kept(things, Object.values(now.added).flat()),
    /** Have these parts and no others. A mistake in them, or a layer that can't draw them, changes nothing. It gives what is
     * there now and was not before. @param {Part[]} parts */
    async set(parts) {
      const { words, rocks, plants } = await reader.added(parts);
      const added = {
        words: kept(words, now.added.words),
        rocks: kept(rocks, now.added.rocks),
        plants: kept(plants, now.added.plants)
      };
      try {
        await show(added);
      } catch (error) {
        await show(now.added).catch((again) => {
          throw new Error(`What was there could not be put back: ${again}`, { cause: error });
        });
        throw error;
      }
      const before = new Set(Object.values(now.added).flat());
      now = { parts, added };
      return Object.values(added).flat().filter((one) => !before.has(one));
    }
  };
}

// src/landfall/form/lex.ts
var COMPASS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW"
];
var UNITS = {
  mm: [1e-3, "length"],
  cm: [0.01, "length"],
  m: [1, "length"],
  km: [1e3, "length"],
  "\xB0": [1, "angle"],
  "m/s": [1, "speed"],
  s: [1, "time"]
};
var OPS3 = ["..", "=>", "&&", "||", "==", "!=", "<=", ">="];
var OPS1 = "+-*/!=<>.,;:()[]{}";
var isDigit = (c) => c !== void 0 && c >= "0" && c <= "9";
var isAlpha = (c) => c !== void 0 && /[A-Za-z_]/.test(c);
function lex(src) {
  const toks = [];
  const stack = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const span = (s, e) => ({
    start: s,
    end: e,
    line,
    col: s - lineStart + 1
  });
  const readNumber = (at) => {
    const m = /^\d+(\.\d+)?/.exec(src.slice(at));
    if (!m) fail("bad-number", span(at, at + 1), "Expected a number.", "Write digits, for example 12m.");
    let j = at + m[0].length;
    let v = Number(m[0]);
    let dim = "none";
    const u = /^[A-Za-z°]+/.exec(src.slice(j));
    if (u) {
      let unit = u[0];
      if (unit === "m" && src.startsWith("/s", j + 1) && !isAlpha(src[j + 3])) unit = "m/s";
      const spec = UNITS[unit];
      if (!spec)
        fail(
          "unknown-unit",
          span(j, j + u[0].length),
          `Unknown unit "${u[0]}".`,
          "Units are mm cm m km, \xB0 (angle), m/s and s."
        );
      v *= spec[0];
      dim = spec[1];
      j += unit.length;
    }
    return { v, dim, end: j };
  };
  const readQty = (at) => {
    let neg = false;
    let j = at;
    if (src[j] === "-") {
      neg = true;
      j++;
    }
    const r = readNumber(j);
    return { v: neg ? -r.v : r.v, dim: r.dim, end: r.end };
  };
  const readInterval = (at, want) => {
    if (src[at] === "*") return { iv: null, end: at + 1 };
    const a = readQty(at);
    if (a.dim !== want)
      fail(
        "dimension-mismatch",
        span(at, a.end),
        `Expected a ${want} here, found ${a.dim}.`,
        `Write the number with a ${want} unit, for example ${want === "length" ? "12m" : "3\xB0"}.`
      );
    if (src.startsWith("..", a.end)) {
      const b = readQty(a.end + 2);
      if (b.dim !== want)
        fail(
          "dimension-mismatch",
          span(a.end + 2, b.end),
          `Expected a ${want} here, found ${b.dim}.`,
          "Both ends of a range need the same unit kind."
        );
      return { iv: { lo: a.v, hi: b.v }, end: b.end };
    }
    return { iv: { lo: a.v, hi: a.v }, end: a.end };
  };
  const readBearing = (at) => {
    if (isDigit(src[at])) {
      const r = readNumber(at);
      if (r.dim !== "angle")
        fail(
          "bad-bearing",
          span(at, r.end),
          "A bearing written as a number needs degrees.",
          "Write 247.5\xB0, or a compass word (WSW)."
        );
      return { deg: r.v, end: r.end };
    }
    let j = at;
    while (/[A-Z]/.test(src[j] ?? "")) j++;
    const word = src.slice(at, j);
    const idx = COMPASS.indexOf(word);
    if (idx < 0)
      fail(
        "bad-bearing",
        span(at, Math.max(j, at + 1)),
        `"${word}" is not a compass word.`,
        `Use one of ${COMPASS.join(" ")}, then optionally .fraction of the next step (NNE.5).`
      );
    let frac = 0;
    if (src[j] === "." && isDigit(src[j + 1])) {
      const m = /^\.\d+/.exec(src.slice(j));
      frac = Number(`0${m?.[0]}`);
      j += m?.[0].length ?? 0;
    }
    return { deg: (idx + frac) * 22.5, end: j };
  };
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "	" || c === "\r") {
      i++;
    } else if (c === "\n") {
      const top = stack[stack.length - 1];
      if ((top === void 0 || top === "{") && toks[toks.length - 1]?.k !== "nl")
        toks.push({ k: "nl", span: span(i, i + 1) });
      i++;
      line++;
      lineStart = i;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (isDigit(c)) {
      const r = readNumber(i);
      toks.push({ k: "num", v: r.v, dim: r.dim, span: span(i, r.end) });
      i = r.end;
    } else if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"' && src[j] !== "\n") j += src[j] === "\\" && src[j + 1] !== "\n" ? 2 : 1;
      if (src[j] !== '"')
        fail("unterminated-string", span(i, j), "This string is never closed.", 'Add a closing " on the same line.');
      const written = src.slice(i + 1, j).replace(/\\(.)/g, (said2, one, at) => {
        const means = { n: "\n", '"': '"', "\\": "\\" }[one];
        return means ?? fail(
          "unexpected-character",
          span(i + 1 + at, i + 3 + at),
          `A string has no "${said2}".`,
          'Write \\n for a new line, \\" for a quote or \\\\ for a backslash.'
        );
      });
      toks.push({ k: "str", v: written, span: span(i, j + 1) });
      i = j + 1;
    } else if (c === "@") {
      const start = i;
      let j = i + 1;
      let bearing;
      if (src[j] === "*") {
        bearing = null;
        j++;
      } else {
        const a = readBearing(j);
        j = a.end;
        let hi = a.deg;
        if (src.startsWith("..", j)) {
          const b = readBearing(j + 2);
          hi = b.deg;
          j = b.end;
        }
        bearing = { lo: a.deg, hi };
      }
      if (src[j] !== "/")
        fail(
          "syntax-error",
          span(j, j + 1),
          "Expected / after the bearing.",
          "A polar literal is @bearing/distance/elevation."
        );
      const d = readInterval(j + 1, "length");
      j = d.end;
      let elevation;
      if (src[j] === "/") {
        const e = readInterval(j + 1, "length");
        elevation = e.iv;
        j = e.end;
      }
      toks.push({ k: "polar", bearing, distance: d.iv, elevation, span: span(start, j) });
      i = j;
    } else if (isAlpha(c)) {
      let j = i;
      while (isAlpha(src[j]) || isDigit(src[j])) j++;
      const word = src.slice(i, j);
      if (COMPASS.includes(word) && src[j] === "." && isDigit(src[j + 1])) {
        const b = readBearing(i);
        toks.push({ k: "num", v: b.deg, dim: "angle", span: span(i, b.end) });
        i = b.end;
      } else {
        toks.push({ k: "name", v: word, span: span(i, j) });
        i = j;
      }
    } else {
      const two = src.slice(i, i + 2);
      if (OPS3.includes(two)) {
        toks.push({ k: "op", v: two, span: span(i, i + 2) });
        i += 2;
      } else if (OPS1.includes(c)) {
        if (c === "(" || c === "[" || c === "{") stack.push(c);
        if (c === ")" || c === "]" || c === "}") stack.pop();
        toks.push({ k: "op", v: c, span: span(i, i + 1) });
        i++;
      } else {
        fail(
          "unexpected-character",
          span(i, i + 1),
          `Unexpected character "${c}".`,
          "Remove it, or check the spelling."
        );
      }
    }
  }
  toks.push({ k: "eof", span: span(src.length, src.length) });
  return toks;
}

// src/arising/said-lines.js
var madeOf = (line) => line.replace(/^\s*part\s+\w+\s*=\s*/, "");
function uses(text, name) {
  const all = lex(text);
  return all.filter((one, i) => one.k === "name" && one.v === name && !is(all[i - 1], ".") && !is(all[i + 1], "="));
}
var is = (tok, sign) => tok?.k === "op" && tok.v === sign;
var mentions = (text, name) => uses(text, name).length > 0;
function givesItself(text, name) {
  const all = lex(text);
  return all.some((one, i) => one.k === "name" && one.v === name && !is(all[i - 1], ".") && is(all[i + 1], "="));
}
function renamed(text, name, to) {
  let out = text;
  for (const { span } of uses(text, name).reverse()) out = out.slice(0, span.start) + to + out.slice(span.end);
  return out;
}
function sourceOf({ name, line, before = [] }, drawn = true) {
  const all = [...before.map((one) => one.line), line].map(madeOf);
  let first = all.length - 1;
  while (first > 0 && mentions(all[first], name)) first--;
  return all.slice(first).map((made, i, { length }) => {
    const its = i === length - 1 ? `${drawn ? "part" : "let"} ${name}` : `let ${name}_${i}`;
    return `${its} = ${i === 0 ? made : renamed(made, name, `${name}_${i - 1}`)}
`;
  }).join("");
}
function madeFrom(parts, name) {
  const from = /* @__PURE__ */ new Set([name]);
  for (let had = 0; had < from.size; ) {
    had = from.size;
    for (const one of parts) {
      const text = sourceOf(one);
      if ([...from].some((it) => it !== one.name && mentions(text, it))) from.add(one.name);
    }
  }
  from.delete(name);
  return [...from];
}
function saidIn(made, more) {
  const all = lex(made).filter(({ span }) => span.end > span.start);
  const end = all.at(-1);
  if (!end || !is(end, "}")) return made;
  const inside = made.slice(0, end.span.start).replace(/[;\s]+$/, "");
  return `${inside}${inside.endsWith("{") ? " " : "; "}${more} }`;
}

// src/arising/saying-parts.js
var mistaken = (problem, help) => new DiagError(diag("type-mismatch", { start: 0, end: 0, line: 1, col: 1 }, problem, help));
var short = (x) => String(Number(x.toPrecision(3)));
var turn = ([right, up]) => Math.abs(right) > Math.abs(up) ? `${Math.round(Math.abs(right))}\xB0 to the ${right > 0 ? "right" : "left"}` : `${Math.round(Math.abs(up))}\xB0 ${up > 0 ? "up" : "down"}`;
function placed(thing, made, at) {
  if (thing.placed) return made;
  const [away, way] = [Math.hypot(at.x, at.z), Math.atan2(at.x, -at.z) * 180 / Math.PI];
  const high = thing.height === null ? `; height = ${short(at.height)}m` : "";
  const says = `where = @${short((way + 360) % 360)}\xB0/${short(away)}m${high}`;
  return /\binput\s+where\b/.test(made) ? `${made} { ${says} }` : saidIn(made, says);
}
function createParts({ reader, current, room, kept: kept2, show, inTurn }) {
  const added = createAdded(reader, show);
  async function have(parts, change) {
    const fresh = await added.set(parts);
    return { fresh, unkept: kept2.write(change(kept2.read())) };
  }
  async function add(thing, line, part, by) {
    if (!room.ready()) throw mistaken("The scene is still loading.", "Say it again when it is there.");
    let { next, parts: known } = kept2.read();
    const free = async (it) => !known.some(({ name: old }) => old === it) && !await reader.named(added.parts(), it);
    let name = part?.[1] ?? `${thing.adds}${next}`;
    if (part && known.some(({ name: old }) => old === name)) return sayAgain(thing, line, name, by);
    if (part && !await free(name))
      throw mistaken(
        `There is a \u201C${name}\u201D already, and only what was said can be changed.`,
        "Write another name for it."
      );
    while (!part && !await free(name)) name = `${thing.adds}${++next}`;
    const made = placed(thing, madeOf(line).trim(), room.find(thing, current()));
    const whole = `part ${name} = ${made}`;
    const one = { name, line: whole, time: by.time };
    const { fresh, unkept } = await have([...added.parts(), one], (was) => ({
      ...{ next: part ? next : next + 1, parts: [...was.parts, one] }
    }));
    if (!fresh[0]) throw mistaken(`\u201C${name}\u201D adds nothing that shows.`, "Write a thing with a place and a height.");
    by.part = { name, remove: () => inTurn(() => remove(name)) };
    const seen = `${thing.text === null ? name : `\u201C${thing.text.trim()}\u201D`} ${seenThere(fresh, thing.text)}`;
    const from = !part && known.some(({ name: old }) => old === thing.adds) && thing.adds;
    const instead = from && `${from} is as it was. To change it, say part ${from} = ${line.trim()}`;
    answered(by, [seen, whole, instead, unkept].filter(Boolean).join("\n"));
    return { added: name };
  }
  async function sayAgain(thing, line, name, by) {
    const [all, saved] = [added.parts(), kept2.read().parts];
    const old = (
      /** @type {import('./kept.js').Part} */
      saved.find((it) => it.name === name)
    );
    if (givesItself(line.slice(line.indexOf("=") + 1), name))
      throw mistaken(
        `\u201C${name}\u201D is two things in this line.`,
        `Leave out ${name} = \u2026 inside it, or say it as another part.`
      );
    const follow = madeFrom(all, name);
    const loop = follow.find((it) => mentions(madeOf(line), it));
    if (loop)
      throw mistaken(`${name} can\u2019t be made from ${loop}, for ${loop} is made from ${name}.`, `Change ${loop} first.`);
    const [was] = all.some((it) => it.name === name) ? await reader.own(all, name) : [];
    const spot = was && { x: was.x, z: was.z, height: room.highAt(was) };
    const whole = `part ${name} = ${placed(thing, madeOf(line).trim(), spot ?? room.find(thing, current()))}`;
    const one = {
      name,
      line: whole,
      time: by.time,
      before: [...old.before ?? [], { line: old.line, time: old.time }]
    };
    const put = (parts) => parts.some((it) => it.name === name) ? parts.map((it) => it.name === name ? one : it) : [...parts, one];
    const now = await reader.own(put(all), name).catch((error) => blamed(error, put(all), name, follow));
    if (!now[0]) throw mistaken(`\u201C${name}\u201D would be nothing that shows.`, "Write a thing with a place and a height.");
    if (was && JSON.stringify(now) === JSON.stringify(await reader.own(all, name))) {
      answered(by, `Nothing changes: ${name} is so already.`);
      return { changed: [] };
    }
    const { unkept } = await have(put(all), (before) => ({ ...before, parts: put(before.parts) }));
    told((it) => {
      if (it.part?.name === name) delete it.part;
    });
    by.part = { name, remove: () => inTurn(() => remove(name)) };
    const also = follow.length > 0 && `${follow.join(" and ")} ${follow.length > 1 ? "are" : "is"} made from it, and may change too.`;
    const seen = `${name} is changed. It ${seenThere(added.these(now), thing.text)}`;
    answered(by, [seen, whole, also, `It was: ${old.line}`, unkept].filter(Boolean).join("\n"));
    return { changed: [{ name, from: old.line, to: whole }] };
  }
  async function blamed(error, parts, name, follow) {
    if (!(error instanceof DiagError) || follow.length === 0) throw error;
    await reader.own(
      parts.filter((one) => !follow.includes(one.name)),
      name
    );
    const who = follow.join(" and ");
    throw mistaken(
      `${who} ${follow.length > 1 ? "are" : "is"} made from ${name}, and could not be from this: ${error.diag.message}`,
      `Change or remove ${who} first.`
    );
  }
  function seenThere(things, text) {
    const [{ x, z }] = things;
    const height = Math.max(...things.map((it) => it.height));
    const { wet, hidden, inside, off, cut } = room.seen({ x, z, height }, text, current(), things);
    const parts = [`stands ${short(Math.hypot(x, z))} m away`];
    if (inside) parts.push(`in ${inside}`);
    if (wet) parts.push("in the water");
    if (off) parts.push(`out of the picture: look ${turn(off)}`);
    else if (cut) parts.push("partly out of the picture");
    return `${parts.join(", ")}.${hidden && hidden !== inside ? ` It is behind ${hidden} from here.` : ""}`;
  }
  async function remove(name) {
    try {
      const less = (all) => all.filter((it) => it.name !== name);
      const { unkept } = await have(less(added.parts()), (was) => ({ ...was, parts: less(was.parts) }));
      told((it) => {
        if (it.part?.name === name) delete it.part;
      });
      happened([`${name} is removed.`, unkept].filter(Boolean).join("\n"));
    } catch (error) {
      const why = error instanceof DiagError ? `Another line uses it: ${error.diag.message}` : String(error);
      message(`${name} can\u2019t be removed. ${why}`, { wrong: true, more: storyOf(error) });
    }
  }
  async function again() {
    const { parts } = kept2.read();
    if (parts.length === 0) return;
    const lines = new Map(
      parts.map((it) => {
        for (const one of it.before ?? []) recalled(one.line, one.time);
        return [it.name, recalled(it.line, it.time)];
      })
    );
    const stand = (those) => {
      for (const { name } of those) {
        const line = lines.get(name);
        if (line) line.part = { name, remove: () => inTurn(() => remove(name)) };
      }
      told(() => {
      });
    };
    try {
      await added.set(parts);
      return stand(parts);
    } catch (error) {
      message(`Not all that was added to this scene can stand there now, so each is tried by itself. ${String(error)}`);
    }
    const good = [];
    for (const part of parts)
      try {
        await added.set([...good, part]);
        good.push(part);
      } catch (error) {
        const line = lines.get(part.name);
        const why = error instanceof DiagError ? `${error.diag.message} ${error.diag.help}` : String(error);
        if (line) answered(line, `This no longer stands in the scene. ${why}`, { wrong: true, more: storyOf(error) });
      }
    stand(parts);
  }
  return { now: added.parts, add, again };
}

// src/arising/saying.js
function playable(leaf) {
  try {
    clockOf(leaf, lengthOf);
  } catch (error) {
    const start = { start: 0, end: 0, line: 1, col: 1 };
    const words = (
      /** @type {Error} */
      error.message
    );
    throw new DiagError(diag("type-mismatch", start, words, "Mend the score, and say it again."));
  }
}
var told2 = (x, name) => typeof x === "number" ? short(x) + (VALUES[name]?.unit ?? "") : String(x ?? "not set") || "none";
var same = (a, b) => typeof a === "number" ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)) : JSON.stringify(a) === JSON.stringify(b);
function wrongWith(error, by) {
  if (error instanceof Mistake) return answered(by, error.message, { wrong: true });
  if (!(error instanceof DiagError))
    return answered(by, `This is a fault in the page. ${String(error)}`, { wrong: true, more: storyOf(error) });
  if (error.diag.code === "syntax-error" && !/[{}=(]/.test(by.label))
    return answered(
      by,
      'The scene can\u2019t read plain words yet, only its own language. Write weather { mist = 0.6 } or words { text = "hello" }, or keep this as a note.',
      { wrong: true, more: formatDiagnostic(error.diag) }
    );
  return answered(by, `${error.diag.message} ${error.diag.help}`, {
    wrong: true,
    more: formatDiagnostic(error.diag)
  });
}
var side = (thing, which, line) => thing.words ? `\u201C${thing.words.trim()}\u201D` : new RegExp(`\\b${which}\\s*=\\s*([\\w.]+)`).exec(line)?.[1] ?? "it";
async function createSaying({ reader, current, room, kept: kept2, show, motion, play }) {
  const parts = createParts({ reader, current, room, kept: kept2, show, inTurn: (change) => inTurn(change) });
  let reading;
  const answer = (label, how) => answered(reading, label, how);
  async function say(line, by) {
    const going = { ...current(), ...motion.coming() };
    const air = (
      /** @type {any} */
      Object.fromEntries(AIR.map((name) => [name, going[name]]))
    );
    const part = /^\s*part\s+(\w+)\s*=\s*/.exec(line);
    const leaf = await reader.line(parts.now(), air, part ? line.slice(part[0].length) : line);
    if (leaf.adds) return parts.add(leaf, line, part, by);
    if (part)
      throw mistaken(
        `\u201C${part[1]}\u201D would be a ${leaf.name}, which happens and doesn\u2019t stand anywhere.`,
        "Say it with no part."
      );
    return leaf.change ? changing(leaf, going) : other(leaf, line);
  }
  let last = Promise.resolve();
  function inTurn(change) {
    const done = last.then(change);
    last = done.then(
      () => {
      },
      () => {
      }
      // (told by whoever asked for it: it is no fault of the next)
    );
    return done;
  }
  function changing(leaf, going) {
    const now = current();
    const all = Object.entries(leaf.change).flatMap(
      ([name, to]) => name === "poses" ? Object.entries(to).map(([who, pose]) => ({
        name: "pose",
        from: now.poses[who],
        to: pose,
        goes: going.poses[who]
      })) : [{ name, from: now[name], to, goes: going[name] }]
    );
    const changed = all.filter(({ to, goes }) => !same(to, goes)).map(({ name, from, to }) => ({ name, from, to }));
    play.begin(leaf);
    const each = changed.map(({ name, from, to }) => `${name} ${told2(from, "")} to ${told2(to, name)}`);
    answer(changed.length ? `Changing: ${each.join(", ")}.` : "Nothing changes: it is so already.");
    return { changed };
  }
  function other(leaf, line) {
    if (leaf.score) playable(leaf);
    if (!play.can(leaf)) {
      const why2 = `Nothing here plays a ${kindOf(leaf)} yet: the scene may still be loading.`;
      answer(why2, { wrong: true });
      return { began: null, why: why2 };
    }
    const why = play.begin(leaf);
    const called = leaf.name ?? kindOf(leaf);
    const what = leaf.becoming ? `${called}: ${side(leaf.becoming.from, "from", line)} becomes ${side(leaf.becoming.to, "to", line)}.` : `${called} began.`;
    answer(why || what, { wrong: Boolean(why) });
    return why ? { began: null, why } : { began: leaf.name };
  }
  const read = (line, by) => {
    if (typeof line !== "string")
      throw new TypeError(`say needs a line of the language, not ${typeof line}. Write 'weather { mist = 0.6 }'.`);
    const it = by ?? said(line);
    return inTurn(async () => {
      reading = it;
      try {
        return await say(line, it);
      } catch (error) {
        wrongWith(error, it);
        if (error instanceof Mistake) throw Object.assign(error, { problem: error.message, help: error.message });
        if (!(error instanceof DiagError)) throw error;
        const { message: problem, help, span } = error.diag;
        throw Object.assign(new Error(formatDiagnostic(error.diag), { cause: error }), {
          ...{ problem, help, line: span.line, col: span.col }
        });
      }
    });
  };
  await inTurn(parts.again);
  return read;
}
export {
  createSaying
};
