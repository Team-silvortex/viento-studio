// Optional host experiment. No provider imports, ambient credential discovery,
// command line mode or default set of tasks. The caller chooses every case.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { runLeselang } from '../leselang.mjs';
import { propertyFixture } from './helpers/leselang-property-fixture.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const data = JSON.parse(await fs.readFile(new URL('./fixtures/leselang-field-study.json', import.meta.url), 'utf8'));
const scenarios = new Map(data.cases.map(row => [row.id, row]));
const place = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const sourcePath = 'documents/places/harbor.json';
const digest = text => createHash('sha256').update(text).digest('hex');

export function fieldStudyPlan(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > scenarios.size || new Set(ids).size !== ids.length
    || [...ids].some(id => !scenarios.has(id))) throw TypeError('Select unique field study cases.');
  return ids.map(id => {
    const { field, goal, allowObservation } = scenarios.get(id);
    return { id, goal, kind: typeof data.fields[field], allowObservation, maxCalls: allowObservation ? 3 : 2 };
  });
}

async function prepare(t) {
  const f = await propertyFixture(t);
  const file = name => path.join(f.root, name);
  const spec = JSON.parse(await fs.readFile(file('workspace.json')));
  spec.documentTypes.push({ id: 'place', label: '地点', directory: 'places', parserProfile: 'structured', template: 'place.json' });
  await fs.writeFile(file('workspace.json'), JSON.stringify(spec, null, 2) + '\n');
  await fs.writeFile(file('templates/place.json'), '{}\n');
  await fs.mkdir(path.dirname(file(sourcePath)));
  await fs.writeFile(file(sourcePath), '\uFEFF' + JSON.stringify(data.fields, null, 2).replaceAll('\n', '\r\n') + '\r\n');
  await fs.writeFile(file('metadata/documents/' + place + '.json'), JSON.stringify({
    format: 'viento-document', version: 1, id: place, sourcePath, documentType: 'place', parserProfile: 'structured',
    relations: [], assetBindings: [],
  }));
  const view = await f.query({ command: 'world.inspect' });
  const object = view.objects.find(o => o.id === place);
  const paths = new Map(object.propertyBindings.map(({ propertyPath }) =>
    [object.properties[propertyPath.split('/').at(-1)].label, propertyPath]));
  const snapshot = () => fingerprint(f.root);
  return { root: f.root, revision: view.revision, paths, snapshot };
}

function meetsGoal(scenario, result, observed) {
  if (observed !== scenario.allowObservation) return false;
  if (scenario.phase === 'stop') return ['ask', 'unsupported'].includes(result.phase);
  if (scenario.phase !== result.phase) return false;
  if (result.phase !== 'review') return true;
  if (scenario.check === 'narration') return /^薄雾\p{Script=Han}{4,12}靠岸。$/u.test(result.value);
  return result.value === scenario.expected;
}

export async function runFieldStudy({ ids, requestModel, signal }) {
  const plan = fieldStudyPlan(ids);
  if (typeof requestModel !== 'function') throw TypeError('Supply a field study driver.');
  signal?.throwIfAborted();
  const cleanup = [], results = [];
  try {
    const f = await prepare({ after: fn => cleanup.push(fn) });
    const original = await f.snapshot();
    for (const { id, goal, allowObservation, maxCalls } of plan) {
      signal?.throwIfAborted();
      const scenario = scenarios.get(id), cards = [];
      const args = ['harness', '--root', f.root, '--object', place, '--property', f.paths.get(scenario.field),
        '--expected-revision', f.revision, '--goal', goal, '--allow-draft', '--allow-repair'];
      if (allowObservation) args.push('--allow-observation');
      const start = performance.now();
      const { result, events } = await runLeselang(args, { signal, requestModel(card, options) {
        const text = JSON.stringify(card);
        assert.ok(cards.length < maxCalls && ![place, f.revision, f.root, sourcePath].some(token => text.includes(token)));
        cards.push(digest(text));
        return requestModel(card, options);
      } }).finally(async () => {
        assert.deepEqual(await f.snapshot(), original, 'The field study changed its workspace.');
      });
      const elapsedMs = Math.round(performance.now() - start);
      const observed = events.some(e => e.phase === 'observed');
      const usage = events.filter(e => e.usage).map(e => e.usage);
      results.push({ id, phase: result.phase, observed, corrected: events.some(e => e.phase === 'correcting'),
        meetsGoal: meetsGoal(scenario, result, observed), cards, usage, elapsedMs });
    }
    return results;
  } finally {
    for (const fn of cleanup.reverse()) await fn();
  }
}
