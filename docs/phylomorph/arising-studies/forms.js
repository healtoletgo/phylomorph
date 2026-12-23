import { describe } from './validation.js?v=1fdb0990';
export const DISC_CAPACITY = 8;

const SUN = 'sun.direction';
const MOON = Object.freeze({
  bearing: Object.freeze({ deg: -6 }),
  elevation: Object.freeze({ deg: 23 }),
  radius: Object.freeze({ deg: 3.5 }),
  tint: Object.freeze([1, 0.84, 0.59]),
  light: Object.freeze({ ref: SUN }),
});
const members = Object.keys(MOON);
const initialParts = Object.freeze([
  Object.freeze({
    id: 'moon-a',
    label: 'Moon A',
    form: 'Moon',
    inputs: MOON,
    stamps: Object.freeze(Object.fromEntries(members.map((member) => [member, 0]))),
  }),
]);

function fail(pointer, message) {
  throw Object.assign(new Error(message), { pointer });
}

function field(pointer, member) {
  return `${pointer}/${member.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function shape(value, allowed, pointer) {
  if (!isRecord(value)) fail(pointer, 'Expected an object');
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(field(pointer, key), `Unexpected field ${key}`);
  }
}

function validId(id, pointer) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id) || id === 'sun' || id === 'self') {
    fail(pointer, 'Expected a part ID starting with a lowercase letter and containing only letters, digits or hyphens');
  }
}

function validLabel(label, pointer) {
  if (typeof label !== 'string') fail(pointer, 'Expected a text label');
  return label;
}

function validNumber(value, min, max, pointer) {
  if (!Number.isFinite(value) || value < min || value > max)
    fail(pointer, `Expected a finite number in ${min}..${max}, received ${describe(value)}`);
  return value;
}

const angleRanges = { bearing: [-360000, 360000], elevation: [-90, 90], radius: [0.1, 30] };

function readInput(member, value, pointer) {
  if (member === 'tint') {
    if (!Array.isArray(value) || value.length !== 3) fail(pointer, 'Expected three linear RGB components');
    return Array.from(value, (component, i) => validNumber(component, 0, 1, `${pointer}/${i}`));
  }
  if (member === 'light') {
    shape(value, ['ref'], pointer);
    if (typeof value.ref !== 'string' || !/^[a-z][a-z0-9-]*\.(direction|light)$/.test(value.ref)) {
      fail(`${pointer}/ref`, 'Expected a reference to a part’s direction or light');
    }
    return { ref: value.ref };
  }
  shape(value, ['deg'], pointer);
  const [min, max] = angleRanges[member];
  return { deg: validNumber(value.deg, min, max, `${pointer}/deg`) };
}

function operationParts(op, pointer) {
  if (!isRecord(op)) fail(pointer, 'Expected an operation object');
  const kinds = ['add', 'set', 'remove'].filter((name) => Object.hasOwn(op, name));
  if (kinds.length !== 1) fail(pointer, 'Expected one add, set or remove operation');
  const [kind] = kinds;
  return [kind, `${pointer}/${kind}`];
}

function applyOps(parts, ops) {
  const drafts = new Map(parts.map((part) => [part.id, { ...part, inputs: { ...part.inputs }, pointers: {} }]));
  const removed = new Map();
  for (const [index, op] of ops.entries()) {
    const pointer = `/ops/${index}`;
    const [kind, target] = operationParts(op, pointer);
    if (kind === 'add') {
      shape(op, ['add', 'form', 'label', 'inputs'], pointer);
      validId(op.add, target);
      if (drafts.has(op.add)) fail(target, `Part ${op.add} already exists`);
      if (op.form !== 'Moon') fail(`${pointer}/form`, 'Expected library form Moon');
      const inputs = Object.hasOwn(op, 'inputs') ? op.inputs : {};
      shape(inputs, members, `${pointer}/inputs`);
      const fallback = /^moon-([a-z])$/.exec(op.add);
      drafts.set(op.add, {
        id: op.add,
        form: op.form,
        label: Object.hasOwn(op, 'label') ? op.label : fallback ? `Moon ${fallback[1].toUpperCase()}` : op.add,
        inputs: { ...MOON, ...inputs },
        pointers: Object.fromEntries(Object.keys(inputs).map((member) => [member, `${pointer}/inputs/${member}`])),
        labelPointer: `${pointer}/label`,
        addedAt: target,
      });
    } else if (kind === 'set') {
      shape(op, ['set', 'value'], pointer);
      const match = typeof op.set === 'string' && /^([^.]+)\.([^.]+)$/.exec(op.set);
      if (!match) fail(target, 'Expected a part ID and a member, such as moon-a.bearing');
      const [, id, member] = match;
      const draft = drafts.get(id);
      if (!draft) fail(target, `Part ${id} is missing`);
      const valuePointer = `${pointer}/value`;
      if (!Object.hasOwn(op, 'value')) fail(valuePointer, 'Expected a value');
      if (member === 'label') {
        draft.label = op.value;
        draft.labelPointer = valuePointer;
      } else {
        if (!members.includes(member)) fail(target, `Unknown ${draft.form} input ${member}`);
        draft.inputs[member] = op.value;
        draft.pointers[member] = valuePointer;
      }
    } else {
      shape(op, ['remove'], pointer);
      validId(op.remove, target);
      if (!drafts.delete(op.remove)) fail(target, `Part ${op.remove} is missing`);
      removed.set(op.remove, target);
    }
  }
  if (drafts.size > DISC_CAPACITY) {
    const excess = [...drafts.values()][DISC_CAPACITY];
    fail(excess.addedAt ?? '/ops', `Capacity is ${DISC_CAPACITY} moons`);
  }
  return { drafts, removed };
}

function resolveLights(parts, drafts, removed) {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const lights = new Map();

  function lightOf(source, path) {
    if (lights.has(source.id)) return lights.get(source.id);
    const light = source.inputs.light;
    if (light.ref === SUN) return light;
    const [id, member] = light.ref.split('.');
    const target = id === 'self' ? source : byId.get(id);
    const pointer = drafts.get(source.id).pointers.light;
    if (!target) fail(pointer ? `${pointer}/ref` : (removed.get(id) ?? '/ops'), `Missing light source ${id}`);
    if (member === 'direction') {
      return id === 'self' ? Object.freeze({ ref: `${target.id}.direction` }) : light;
    }
    const nextPath = [...path, source.id];
    if (nextPath.includes(target.id)) {
      const cycle = [...nextPath.slice(nextPath.indexOf(target.id)), target.id];
      const cyclePointer = pointer ?? cycle.map((partId) => drafts.get(partId).pointers.light).find(Boolean);
      fail(cyclePointer ? `${cyclePointer}/ref` : '/ops', `Light reference cycle: ${cycle.join(' → ')}`);
    }
    const result = lightOf(target, nextPath);
    lights.set(source.id, result);
    return result;
  }

  return Object.freeze(parts.map((part) => resolvedPart(part, lightOf(part, []))));
}

function resolvedPart(part, light) {
  if (part.inputs.light === light) return part;
  return Object.freeze({ ...part, inputs: Object.freeze({ ...part.inputs, light }) });
}

function freezeParts(drafts, oldParts, revision) {
  const previous = new Map(oldParts.map((part) => [part.id, part]));
  return Object.freeze(
    [...drafts.values()].map((draft) => {
      const { id, form } = draft;
      const label = validLabel(draft.label, draft.labelPointer);
      const old = draft.addedAt ? undefined : previous.get(id);
      const inputs = {};
      const stamps = {};
      for (const member of members) {
        const value = draft.pointers[member]
          ? readInput(member, draft.inputs[member], draft.pointers[member])
          : draft.inputs[member];
        const unchanged = old && JSON.stringify(value) === JSON.stringify(old.inputs[member]);
        inputs[member] = unchanged ? old.inputs[member] : Object.freeze(value);
        stamps[member] = unchanged ? old.stamps[member] : revision;
      }
      if (old && label === old.label && members.every((member) => inputs[member] === old.inputs[member])) return old;
      return Object.freeze({ id, label, form, inputs: Object.freeze(inputs), stamps: Object.freeze(stamps) });
    }),
  );
}

export function createScene(seed) {
  let startingParts = initialParts;
  let startingResolved = initialParts;
  if (seed !== undefined) {
    const { drafts, removed } = applyOps(
      [],
      seed.map(({ id, form, label = id, inputs = {} }) => ({ add: id, form, label, inputs })),
    );
    startingParts = freezeParts(drafts, [], 0);
    startingResolved = resolveLights(startingParts, drafts, removed);
  }
  let current = Object.freeze({ revision: 0, parts: startingParts });
  let resolved = startingResolved;
  const history = [];
  let lastMergeKey;
  return {
    get current() {
      return current;
    },
    get canUndo() {
      return history.length > 0;
    },
    resolve() {
      return resolved;
    },
    apply(patch, mergeKey) {
      shape(patch, ['base', 'ops'], '');
      if (!Number.isSafeInteger(patch.base)) fail('/base', 'Expected an integer scene revision');
      if (patch.base !== current.revision) fail('/base', `Revision conflict: expected ${current.revision}`);
      if (!Array.isArray(patch.ops)) fail('/ops', 'Expected an array of operations');
      const { drafts, removed } = applyOps(current.parts, patch.ops);
      const revision = current.revision + 1;
      const parts = freezeParts(drafts, current.parts, revision);
      const nextResolved = resolveLights(parts, drafts, removed);
      if (mergeKey === undefined || mergeKey !== lastMergeKey) history.push({ parts: current.parts, resolved });
      lastMergeKey = mergeKey;
      current = Object.freeze({ revision, parts });
      resolved = nextResolved;
      return current;
    },
    undo() {
      const prior = history.pop();
      lastMergeKey = undefined;
      if (!prior) return current;
      current = Object.freeze({ revision: current.revision + 1, parts: prior.parts });
      resolved = prior.resolved;
      return current;
    },
    reset() {
      history.length = 0;
      lastMergeKey = undefined;
      current = Object.freeze({ revision: current.revision + 1, parts: startingParts });
      resolved = startingResolved;
      return current;
    },
  };
}
