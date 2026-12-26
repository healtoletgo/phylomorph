// src/arising/lengths.js
var DROP = { comes: 3, home: 2.6 };
var DROPS = { out: 4, stay: 8, read: 2.6, grows: 0.6 };
var GROWN = ["stars", "flowers", "circle"];
var LASTS = {
  passing: "beside",
  heart: "beside",
  silence: ({ duration }) => duration,
  // (the last breath's circle is whole for one more, and gathers on a breath out)
  breathing: ({ count, inhale, exhale }) => DROP.comes + (count + 1) * (inhale + exhale) + exhale + DROP.home,
  attending: ({ on, breaths, inhale, exhale }) => on.length * breaths * (inhale + exhale),
  walking: ({ count, interval }) => count * interval,
  becoming({ from }) {
    const waits = from.words !== void 0 || from.shown !== void 0;
    return 2 * DROPS.out + DROPS.stay + (waits ? DROPS.read : 0) + (waits || GROWN.includes(from) ? DROPS.grows : 0);
  }
};
var kindOf = (leaf) => Object.keys(leaf).find((key) => key !== "name") ?? "";
function lengthOf(leaf) {
  const lasts = LASTS[kindOf(leaf)];
  if (lasts === void 0 || lasts === "beside") return lasts ?? 0;
  return lasts(leaf[kindOf(leaf)]);
}

export {
  DROP,
  DROPS,
  kindOf,
  lengthOf
};
