import assert from 'node:assert/strict';
import test from 'node:test';
import { used } from '../src/arising/used.js';

test('a shader keeps what its entry points reach, in order, and nothing else', () => {
  const code = used(`
enable f16;
struct Seen { colour: vec3f, near: Near }   // a comment with a brace {
struct Near { far: f32 }
struct Unused { x: f32 }
const TAU = 6.28;
const SPARE = array(1.0, 2.0);
@group(0) @binding(0) var<uniform> seen: Seen;
@group(0) @binding(1) var<storage, read_write> spare: array<f32>;
/* fn hidden() { } */
fn deep(x: f32) -> f32 { if x > 1.0 { return TAU; } return x; }
fn shade(x: f32) -> f32 { return deep(x) * seen.near.far; }
fn never() -> f32 { return SPARE[0] + spare[1]; }
@fragment fn fs() -> @location(0) vec4f { return vec4f(shade(1.0)); }`);
  const names = [...code.matchAll(/(?:struct|const|fn|var<[^>]*>) (\w+)/g)].map(([, name]) => name);
  assert.deepEqual(names, ['Seen', 'Near', 'TAU', 'seen', 'deep', 'shade', 'fs']);
  assert.match(code, /^enable f16;/);
});

test('a shader cut short is refused, with where', () => {
  assert.throws(() => used('@compute fn cs() { let x = 1;'), /ends inside a declaration.*let x = 1/);
});
