import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import '../adapters/node-studio-core.mjs';
import { captureSceneAnimationDirectory, captureSceneBehaviorAnimationClips, isSceneBehaviorAnimationClips, sceneBehaviorAnimationClipValue } from '../../engine/scene-animation-directory.mjs';
import { captureSceneAnimationClipDirectory, captureSceneBehaviorCreateAnimation, isSceneBehaviorCreateAnimation,
  sceneBehaviorCreateAnimationMatchOrigin, proposeSceneBehaviorCreateAnimation } from '../../engine/scene-behavior-create-animation.mjs';
import { listSceneBehaviorCreateStringParameters } from '../../engine/scene-behavior-create-references.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const rev = n => 'sha256:' + n.repeat(64);
const scene = () => ({ objectId: id(1), sourcePath: 'documents/scenes/main.json', sourceRevision: rev('1') });
const origin = () => ({ worldId: 'world:' + 'a'.repeat(64), baseRevision: rev('a'), scene: { ...scene(), objectRevision: rev('b') } });
const animation = (schemaVersion = 3) => ({ format: 'viento-scene-animation', schemaVersion, ...(schemaVersion === 4 ? { playbackScope: 'instance' } : {}),
  sceneObjectId: id(1), durationSeconds: 2, loop: true,
  tracks: [{ id: id(10), instanceId: id(8), property: 'opacity', interpolation: 'linear', keyframes: [{ atSeconds: 0, value: 0 }, { atSeconds: 2, value: 1 }] }],
  ...(schemaVersion < 3 ? {} : { clips: [{ id: id(5), name: '待機 / Idle', startSeconds: .25, endSeconds: 1, loop: true },
    { id: id(4), name: '攻撃 / Attack', startSeconds: .5, endSeconds: 2, loop: false }] }) });
const raw = (document = animation()) => ({ format: 'viento-scene-animation-directory', schemaVersion: 1, status: 'ready', worldId: origin().worldId,
  revision: origin().baseRevision, scene: scene(), manifest: { objectId: id(2), sourcePath: 'documents/animations/main.json', sourceRevision: rev('2'), content: JSON.stringify(document) } });
const catalog = (document = animation()) => captureSceneBehaviorCreateAnimation(origin(), raw(document));
const propose = (content = '{"chosen":""}', extra = {}) => proposeSceneBehaviorCreateAnimation({ content, catalog: catalog(), origin: origin(), parameter: 'chosen', clipId: id(4), ...extra });
const bad = fn => assert.throws(fn, error => error instanceof TypeError);

test('source-neutral projection captures ordered named clips without a behavior source or creation authority', () => {
  const input = raw(), result = captureSceneAnimationClipDirectory(input, id(1));
  assert.deepEqual(Object.keys(result), ['status', 'worldId', 'revision', 'scene', 'manifest', 'clips']);
  assert.deepEqual(result.clips, animation().clips.map(({ id: clipId, ...clip }) => ({ clipId, ...clip })));
  assert.deepEqual(Object.keys(result.manifest), ['objectId', 'sourcePath', 'sourceRevision']);
  assert.equal(isSceneBehaviorCreateAnimation(result), false); assert.equal(isSceneBehaviorAnimationClips(result), false);
  assert.ok(Object.isFrozen(result.scene)); assert.ok(Object.isFrozen(result.manifest)); assert.ok(Object.isFrozen(result.clips[0]));
  input.manifest.content = '{}'; input.scene.sourcePath = 'changed';
  assert.equal(result.scene.sourcePath, scene().sourcePath); assert.equal(result.clips[0].name, '待機 / Idle');
  assert.equal(JSON.stringify(result).includes('"tracks"'), false);
});
test('first creation binds detached world and scene identity with the saved object revision', () => {
  const input = raw(), base = origin(), result = captureSceneBehaviorCreateAnimation(base, input);
  assert.ok(isSceneBehaviorCreateAnimation(result)); assert.ok(sceneBehaviorCreateAnimationMatchOrigin(result, origin()));
  base.scene.sourceRevision = rev('f'); input.manifest.sourceRevision = rev('f');
  assert.equal(result.manifest.sourceRevision, rev('2')); assert.equal(sceneBehaviorCreateAnimationMatchOrigin(result, base), false);
  assert.throws(() => result.clips.push({}), TypeError);
});
test('legacy schema1/2 retain their declaration and expose no invented named clip', () => {
  for (const version of [1, 2]) {
    const input = raw(animation(version)), before = input.manifest.content;
    const result = captureSceneBehaviorCreateAnimation(origin(), input);
    assert.equal(result.status, 'ready'); assert.deepEqual(result.clips, []); assert.equal(result.manifest.objectId, id(2));
    bad(() => propose(undefined, { catalog: result })); assert.equal(input.manifest.content, before);
  }
});
test('schema3 and schema4 project the authored clips without assigning a runtime playback scope', () => {
  for (const version of [3, 4]) {
    const document = animation(version), result = catalog(document);
    assert.equal(result.clips.length, 2); assert.equal(JSON.parse(propose(undefined, { catalog: result }).content).chosen, id(4));
    assert.equal(Object.hasOwn(result, 'playbackScope'), false);
    const empty = catalog({ ...document, clips: [] }); assert.equal(empty.status, 'ready'); assert.deepEqual(empty.clips, []);
  }
});
test('absent registration is explicitly empty and never supplies a default clip', () => {
  const result = captureSceneBehaviorCreateAnimation(origin(), { ...raw(), status: 'empty', manifest: null });
  assert.equal(result.status, 'empty'); assert.equal(result.manifest, null); assert.deepEqual(result.clips, []);
  bad(() => propose(undefined, { catalog: result }));
});
test('duplicate names and overlapping ranges keep distinct stable clip IDs in authored order', () => {
  const document = animation(); document.clips[1].name = document.clips[0].name;
  const result = catalog(document); assert.deepEqual(result.clips.map(row => row.clipId), [id(5), id(4)]);
  for (const clipId of [id(5), id(4)]) assert.equal(JSON.parse(propose(undefined, { catalog: result, clipId }).content).chosen, clipId);
  bad(() => propose(undefined, { catalog: result, clipId: document.clips[0].name }));
});
test('world revisions and every scene origin field independently invalidate a captured selection', () => {
  const result = catalog();
  for (const key of ['worldId', 'baseRevision']) {
    const base = origin(); base[key] = key === 'worldId' ? 'world:' + 'c'.repeat(64) : rev('c');
    assert.equal(sceneBehaviorCreateAnimationMatchOrigin(result, base), false); bad(() => propose(undefined, { catalog: result, origin: base }));
  }
  for (const key of ['objectId', 'objectRevision', 'sourcePath', 'sourceRevision']) {
    const base = origin(); base.scene[key] = key === 'objectId' ? id(99) : key === 'sourcePath' ? 'documents/other.json' : rev('c');
    assert.equal(sceneBehaviorCreateAnimationMatchOrigin(result, base), false); bad(() => propose(undefined, { catalog: result, origin: base }));
  }
  for (const mutate of [r => { r.worldId = 'world:' + 'c'.repeat(64); }, r => { r.revision = rev('c'); },
    r => { r.scene.sourcePath = 'documents/other.json'; }, r => { r.scene.sourceRevision = rev('c'); }]) {
    const input = raw(); mutate(input);
    assert.throws(() => captureSceneBehaviorCreateAnimation(origin(), input), { errorCode: 'scene_behavior_create_animation_origin_changed' });
  }
});
test('source-neutral projection refuses unrelated, malformed or newline-terminated identities', () => {
  for (const mutate of [r => { r.scene.objectId = id(88); }, r => { r.manifest.objectId = id(1); },
    r => { r.manifest.sourcePath = r.scene.sourcePath; }, r => { r.manifest.sourcePath = '../animation.json'; },
    r => { r.worldId += '\n'; }, r => { r.revision += '\n'; }, r => { r.scene.sourceRevision += '\n'; },
    r => { r.manifest.sourceRevision += '\n'; }, r => { r.manifest.objectId += '\n'; },
    r => { r.status = 'empty'; }, r => { r.manifest = null; }, r => { r.schemaVersion = 2; }]) {
    const input = raw(); mutate(input); bad(() => captureSceneAnimationClipDirectory(input, id(1)));
  }
  for (const expected of [id(99), id(1) + '\n', null, {}]) bad(() => captureSceneAnimationClipDirectory(raw(), expected));
});
test('native animation validation remains the authority for malformed clips and incompatible versions', () => {
  for (const mutate of [d => { d.tracks = []; }, d => { d.sceneObjectId = id(88); }, d => { d.clips[1].id = id(5); },
    d => { d.clips[0].name = ' padded '; }, d => { d.clips[0].name = 'x'.repeat(129); }, d => { d.clips[0].name = '\ud800'; },
    d => { d.clips[0].name = 'line\nnext'; }, d => { d.clips[0].startSeconds = 1; }, d => { d.clips[0].endSeconds = 2.1; },
    d => { d.clips[0].loop = 1; }, d => { d.clips[0].unknown = true; }, d => { d.schemaVersion = 2; },
    d => { d.schemaVersion = 4; }, d => { d.clips = Array.from({ length: 33 }, (_, i) => ({ ...d.clips[0], id: id(100 + i) })); }]) {
    const document = animation(); mutate(document); bad(() => catalog(document));
  }
  for (const content of ['{}', JSON.stringify(animation()).replace('"schemaVersion":3', '"schemaVersion":3,"schemaVersion":3'),
    JSON.stringify(animation()).replace('"clips":', '"cl\\u0069ps":[],"clips":')]) {
    const input = raw(); input.manifest.content = content; bad(() => captureSceneBehaviorCreateAnimation(origin(), input));
  }
});
test('the native 32 clip and 128 Unicode scalar name boundaries remain intact', () => {
  const document = animation(); document.clips = Array.from({ length: 32 }, (_, i) => ({ ...document.clips[0], id: id(100 + i), name: '🌸'.repeat(128) }));
  const result = catalog(document); assert.equal(result.clips.length, 32); assert.equal(result.clips[31].name, '🌸'.repeat(128));
  assert.equal(JSON.parse(propose(undefined, { catalog: result, clipId: id(131) }).content).chosen, id(131));
});
test('a saved animation retains its independent 128 KiB raw-source budget', () => {
  const input = raw(), compact = input.manifest.content;
  input.manifest.content += ' '.repeat(131072 - Buffer.byteLength(compact));
  assert.equal(captureSceneAnimationClipDirectory(input, id(1)).clips.length, 2);
  input.manifest.content += ' '; bad(() => captureSceneAnimationClipDirectory(input, id(1)));
  input.manifest.content = compact + '中'.repeat(44000); bad(() => captureSceneAnimationClipDirectory(input, id(1)));
});
test('one existing String token changes while BOM CRLF numeric spellings Unicode and escaped keys remain exact', () => {
  const before = '\uFEFF{\r\n\t"probe":1e2,"zero":-0,"note":"😀\\r\\n\\u0061",\r\n\t"cho\\u0073en" : "old\\u0020value"\r\n}\r\n';
  const result = propose(before);
  assert.deepEqual(result, { content: before.replace('"old\\u0020value"', JSON.stringify(id(4))), changed: true }); assert.ok(Object.isFrozen(result));
  assert.equal(before.includes(id(4)), false);
});
test('a semantically equal UUID is a byte-preserving no-op including its escaped lexeme', () => {
  const content = '{ "chosen" : ' + JSON.stringify(id(4)).replace('"0', '"\\u0030') + ', "x":1e2 }\n';
  assert.deepEqual(propose(content), { content, changed: false });
});
test('only the selected clip identity is inserted, never scene manifest track or unlisted UUIDs', () => {
  for (const clipId of [id(1), id(2), id(8), id(10), id(99), id(4) + '\n', null, { toString: () => id(4) }]) bad(() => propose(undefined, { clipId }));
});
test('unregistered creation, saved behavior and read projections have disjoint catalog authority', () => {
  const content = JSON.stringify({ format: 'viento-scene-behaviors', schemaVersion: 1, sceneObjectId: id(1), bindings: [{ bindingId: id(3), instanceId: id(8),
    implementation: { backendId: 'org.example.backend', language: 'custom', sourceObjectId: id(9) }, parameters: { chosen: '' }, events: [] }] });
  const old = captureSceneBehaviorAnimationClips({ sourcePath: 'documents/behaviors/main.json', token: 'old', baseSourceRevision: rev('3'), sourceRevision: rev('3'), content }, raw(), scene());
  const result = catalog(); assert.equal(isSceneBehaviorAnimationClips(result), false); bad(() => sceneBehaviorAnimationClipValue(result, id(4)));
  for (const forged of [null, {}, raw(), captureSceneAnimationDirectory(raw(), id(1)), captureSceneAnimationClipDirectory(raw(), id(1)), old,
    { ...result }, structuredClone(result), Object.create(result)]) {
    assert.equal(isSceneBehaviorCreateAnimation(forged), false); assert.equal(sceneBehaviorCreateAnimationMatchOrigin(forged, origin()), false);
    bad(() => propose(undefined, { catalog: forged }));
  }
});
test('unfinished duplicate or nonscalar parameter JSON cannot create or coerce a target field', () => {
  for (const content of ['', '{"chosen":1e-}', '{"chosen":"a","chosen":"b"}', '{"chosen":false}', '{"chosen":0}', '{"chosen":[]}', '{"chosen":{}}',
    '[]', 'null', '{"other":""}', '{"__proto__":""}', '{"chosen":"\\ud800"}']) bad(() => propose(content));
  bad(() => propose(undefined, { parameter: 'new_key' }));
  assert.deepEqual(listSceneBehaviorCreateStringParameters('{"manual":"keep","gain":-0,"loop":false}'), [{ name: 'manual', value: 'keep' }]);
});
test('strict origin directory and proposal capture never invokes accessors or serializers', () => {
  let calls = 0;
  const base = origin(); Object.defineProperty(base.scene, 'sourceRevision', { enumerable: true, get() { calls++; return rev('1'); } });
  bad(() => captureSceneBehaviorCreateAnimation(base, raw()));
  for (const mutate of [r => Object.defineProperty(r, 'manifest', { enumerable: true, get() { calls++; return raw().manifest; } }),
    r => Object.defineProperty(r.manifest, 'content', { enumerable: true, get() { calls++; return '{}'; } }),
    r => { r.manifest.toJSON = () => { calls++; return {}; }; }, r => Object.setPrototypeOf(r.scene, { bad: true })]) {
    const input = raw(); mutate(input); bad(() => captureSceneAnimationClipDirectory(input, id(1)));
  }
  const input = { content: '{"chosen":""}', catalog: catalog(), origin: origin(), parameter: 'chosen', clipId: id(4) };
  Object.defineProperty(input, 'clipId', { enumerable: true, get() { calls++; return id(4); } }); bad(() => proposeSceneBehaviorCreateAnimation(input));
  assert.equal(calls, 0);
});
test('prototypes hidden fields symbols and extra fields cannot become origins directories or proposals', () => {
  for (const mutate of [o => Object.setPrototypeOf(o, { inherited: true }), o => { o.extra = true; },
    o => { o[Symbol('extra')] = true; }, o => Object.defineProperty(o, 'worldId', { value: o.worldId, enumerable: false })]) {
    const base = origin(); mutate(base); bad(() => captureSceneBehaviorCreateAnimation(base, raw()));
    const input = raw(); mutate(input); bad(() => captureSceneAnimationClipDirectory(input, id(1)));
  }
  for (const mutate of [p => Object.setPrototypeOf(p, { inherited: true }), p => { p.extra = true; }, p => { p[Symbol('extra')] = true; },
    p => Object.defineProperty(p, 'content', { value: p.content, enumerable: false })]) {
    const input = { content: '{"chosen":""}', catalog: catalog(), origin: origin(), parameter: 'chosen', clipId: id(4) };
    mutate(input); bad(() => proposeSceneBehaviorCreateAnimation(input));
  }
});
test('oversized fragments fail before JSON parsing and a growing replacement rechecks the full behavior budget', () => {
  const content = '{"chosen":""}' + ' '.repeat(32769), parse = JSON.parse; let large = 0;
  JSON.parse = function(value, ...args) { if (typeof value === 'string' && value.length > 32768) large++; return parse(value, ...args); };
  try { bad(() => propose(content)); } finally { JSON.parse = parse; } assert.equal(large, 0);
  const fragment = n => JSON.stringify({ chosen: '', ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['manual_' + i, 'x'.repeat(4096)])), padding: 'p'.repeat(n) });
  let lo = 0, hi = 4096;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); try { listSceneBehaviorCreateStringParameters(fragment(mid)); lo = mid; } catch { hi = mid - 1; } }
  const nearLimit = fragment(lo); assert.ok(listSceneBehaviorCreateStringParameters(nearLimit));
  assert.throws(() => propose(nearLimit), { errorCode: 'scene_behavior_create_parameters_invalid' }); assert.equal(JSON.parse(nearLimit).chosen, '');
});
test('without a native core ready animation capture fails closed while empty directories and manual String text remain usable', async () => {
  const module = new URL('../../engine/scene-behavior-create-animation.mjs', import.meta.url).href;
  const refs = new URL('../../engine/scene-behavior-create-references.mjs', import.meta.url).href;
  const code = `import assert from 'node:assert/strict';import {captureSceneBehaviorCreateAnimation} from ${JSON.stringify(module)};import {listSceneBehaviorCreateStringParameters} from ${JSON.stringify(refs)};const o=${JSON.stringify(origin())},r=${JSON.stringify(raw())};assert.throws(()=>captureSceneBehaviorCreateAnimation(o,r));assert.equal(captureSceneBehaviorCreateAnimation(o,{...r,status:'empty',manifest:null}).clips.length,0);assert.deepEqual(listSceneBehaviorCreateStringParameters('{"manual":"keep"}'),[{name:'manual',value:'keep'}]);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'pipe' });
  let errors = ''; child.stderr.setEncoding('utf8'); child.stderr.on('data', value => { errors += value; });
  const status = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
  assert.equal(status, 0, errors);
});
