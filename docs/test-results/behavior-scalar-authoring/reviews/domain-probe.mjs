import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { inspectSceneBehaviorCreateScalarParameters as inspect, proposeSceneBehaviorCreateScalarSet as set,
  proposeSceneBehaviorCreateScalarRemove as remove } from '/home/chiharukiryu/cdev/viento-studio/engine/scene-behavior-create-scalar-parameters.mjs';
const invalid = error => error?.errorCode === 'scene_behavior_create_scalar_parameters_invalid';
const parse = source => JSON.parse(source.replace(/^\uFEFF/, ''));
const types = [{ type: 'number', input: '-1.250e2', value: -125, token: '-1.250e2' },
  { type: 'boolean', input: 'false', value: false, token: 'false' },
  { type: 'string', input: '\r\n"brace }, comma, emoji 😀"', value: '\r\n"brace }, comma, emoji 😀"', token: JSON.stringify('\r\n"brace }, comma, emoji 😀"') }];
const lexemes = ['-0', '1e2', 'false', 'true', '"\\u754c / 🎮"', JSON.stringify('comma, colon: } quote"\\ tail'), '1.00', '""'];
const styles = [ { before: '\uFEFF', start: '{\r\n\t', separator: ' ,\r\n ', colon: ' : ', end: '\r\n}\r\n' },
  { before: ' ', start: '{', separator: ',', colon: ':', end: '} \n' },
  { before: '\uFEFF \r', start: '{\n  ', separator: ' , \t', colon: '\t:\t', end: '\n  }\r' } ];
function fixture(count, style) {
 let source = style.before + style.start; const entries = [];
 for (let i = 0; i < count; i++) {
  if (i) source += style.separator;
  const name = 'value_' + i, key = i % 2 ? '"value_\\u003' + i + '"' : JSON.stringify(name), token = lexemes[i];
  const chunk = key + style.colon + token; const start = source.length + key.length + style.colon.length;
  source += chunk; entries.push({ name, key, token, chunk, start, end: source.length });
 }
 source += style.end; return { source, entries };
}
let transforms = 0, noops = 0, rejected = 0;
for (const style of styles) for (let count = 0; count <= 8; count++) {
 const { source, entries } = fixture(count, style), inputBefore = source;
 assert.equal(inspect({ content: source }).parameters.length, count);
 for (const entry of entries) {
  for (const next of types) {
   const original = parse(source), old = original[entry.name];
   const equal = typeof old === next.type && old === next.value;
   const expected = equal ? source : source.slice(0, entry.start) + next.token + source.slice(entry.end);
   const result = set({ content: source, name: entry.name, type: next.type, value: next.input });
   assert.equal(result.content, expected, 'independent construction range oracle');
   assert.deepEqual(parse(result.content), { ...original, [entry.name]: next.value });
   assert.equal(result.changed, !equal); transforms++;
  }
  const result = remove({ content: source, name: entry.name }), expected = parse(source); delete expected[entry.name];
  assert.deepEqual(parse(result.content), expected);
  for (const other of entries) if (other !== entry) assert.ok(result.content.includes(other.chunk), 'unchanged sibling raw key/colon/value chunk');
  assert.ok(result.content.startsWith(style.before)); assert.ok(result.content.endsWith(style.end)); transforms++;
 }
 for (const next of types) {
  const result = set({ content: source, name: 'appended', type: next.type, value: next.input });
  assert.deepEqual(parse(result.content), { ...parse(source), appended: next.value });
  for (const entry of entries) assert.ok(result.content.includes(entry.chunk));
  assert.ok(result.content.startsWith(style.before)); assert.ok(result.content.endsWith(style.end)); transforms++;
 }
 assert.equal(remove({ content: source, name: 'absent' }).content, source); noops++;
 assert.equal(source, inputBefore);
}
for (const [token, value] of [['-0', '0'], ['1.00e2', '100'], ['0', '-0.0']]) {
 const source = '\uFEFF{\r\n "n":' + token + ', "s":"\\u754c"}\r\n';
 assert.equal(set({ content: source, name: 'n', type: 'number', value }).content, source); noops++;
 assert.equal(set({ content: source, name: 's', type: 'string', value: '界' }).content, source); noops++;
}
let getters = 0;
for (const field of ['content', 'name', 'type', 'value']) {
 const input = { content: '{}', name: 'x', type: 'number', value: '1' };
 Object.defineProperty(input, field, { enumerable: true, get() { getters++; return 'unsafe'; } });
 assert.throws(() => set(input), invalid); rejected++;
}
assert.equal(getters, 0);
for (const name of ['value\n', 'value\r', 'value\u2028', 'value\u2029']) {
 assert.throws(() => inspect({ content: '{' + JSON.stringify(name) + ':1}' }), invalid); rejected++;
 assert.throws(() => set({ content: '{}', name, type: 'number', value: '1' }), invalid); rejected++;
}
for (const source of ['{"x":1,"\\u0078":2}', '{"x":[]}', '{"x":null}', '{"x":1e999}', '{"x":"\\ud800"}']) {
 assert.throws(() => remove({ content: source, name: 'missing' }), invalid); rejected++;
}
const near = JSON.stringify(Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['value_' + i, '界'.repeat(2100)])));
assert.equal(inspect({ content: near }).parameters.length, 5);
assert.throws(() => set({ content: near, name: 'grow', type: 'string', value: '界'.repeat(500) }), invalid); rejected++;
assert.equal(inspect({ content: near }).parameters.length, 5);
const input = Object.freeze({ content: '\uFEFF{ "value_0": -0 }\r\n', name: 'value_0', type: 'number', value: '0' });
assert.equal(set(input).content, input.content);
const report = { status: 'passed', sourceHash: createHash('sha256').update(await fs.readFile('/home/chiharukiryu/cdev/viento-studio/engine/scene-behavior-create-scalar-parameters.mjs')).digest('hex'),
 transforms, exactNoops: noops + 1, rejected, accessorCalls: getters,
 checks: ['Independent fixture-construction offsets validate exact replacement range, including Unicode before target and escaped identifier spelling.',
 'All deletion positions checked by JSON.parse semantics plus preserved sibling raw key/colon/value chunks and exterior source.',
 'All insertions preserve sibling chunks and outer whitespace across three distinct BOM/LF/CRLF/compact styles.',
 'Equal numeric0/-0/exponent and decoded Unicode are exact no-ops; frozen inputs accepted without mutation.',
 'Hidden authority rejected before getters; line-separator names, decoded duplicate keys, invalid scalars and near-budget growth fail closed.'],
 limits: ['Pure domain probe only; not VM, browser, writer or engine acceptance. No repository or author files written.'] };
await fs.writeFile('/tmp/viento-behavior-scalar-authoring-20261207/review-domain-probe.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
