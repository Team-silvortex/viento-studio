import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createDocumentFieldDraft } from '../../engine/fields.mjs';
import { serializeFieldDraft } from '../../engine/field-changes.mjs';
import { parseTextContent } from '../../engine/parser.mjs';
import { bindWorkloadFields } from '../../engine/workload-fields.mjs';
import { createWorkloadHarness } from '../../engine/leselang-workload.mjs';
import { native, code, complete, propertyFixture, useCliWorker } from './helpers/leselang-property-fixture.mjs';
import { runLeselang } from '../leselang.mjs';

const sections = { includeSections: true };
const text = (source, descriptor) => createDocumentFieldDraft(source, 'note.md', descriptor, sections);

test('a Rust fill on a neighbor retains a manually cleared section through preview and adoption', native, async t => {
  const f = await propertyFixture(t, { ports: { canFill: () => true } });
  const source = '\uFEFF# Journey\n\n## First\rLight\n\n## Last\nNight\n';
  const expected = source.replace('Light\n', '\r\n').replace('Night', 'Dawn');
  let result;
  const draft = bindWorkloadFields({ source, model: text(source), values: ['', 'Night'], readFields: text,
    current: () => true, adopt(plan) { result = plan.candidate; return true; } });
  const workload = draft.select([1]);
  const task = createWorkloadHarness({ goal: 'Change only the ending', workload, control: f.service.run,
    allowDraft: true, request: () => complete('fn main() = studio.workload.fill(f1: "Dawn")') });
  const review = await task.run();
  assert.deepEqual(review.values, ['Dawn']);
  assert.equal(result, undefined);
  assert.ok(workload.adopt(await task.take()));
  assert.equal(result, expected);
  assert.deepEqual(text(result).fields.map(field => field.value), ['', 'Dawn']);
});

test('leaf headings preserve the title, mixed endings, duplicate labels and opaque blocks', () => {
  const source = '\uFEFF# Project\r\n\r\n## Parent\r\n### Beat\r\n### Beat\n\n  Night  \r\n\n'
    + '## Code\n```md\n## Not a heading\n```\n\n## Media\n![poster](assets/one.png)\n'
    + '## Cast\n- One\n- Two\n\n## Table\n| A | B |\n| --- | --- |\n| x | y |\n'
    + '## Dialogue\n\nLine one\n\nLine two\n\n## End';
  const model = text(source);
  assert.equal(model.layout, 'sections');
  assert.deepEqual(model.fields.map(f => [f.label, f.value]), [['Beat', ''], ['Beat', 'Night'], ['End', '']]);
  assert.equal(serializeFieldDraft(source, model, []), source);
  const changed = serializeFieldDraft(source, model, ['Arrival', 'Morning', 'Closure']);
  assert.equal(changed, source.replace('### Beat\r\n', '### Beat\r\n\r\nArrival\r\n\r\n')
    .replace('Night', 'Morning') + '\r\n\r\nClosure');
  assert.deepEqual(text(changed).fields.map(f => f.value), ['Arrival', 'Morning', 'Closure']);
  assert.deepEqual(createDocumentFieldDraft(source, 'note.md').fields, []);
  assert.ok(parseTextContent(source).blocks.every(block => !Object.hasOwn(block, 'sourceRange')));
});

test('a literal title can have a body without sharing the title or inferring metadata', () => {
  for (const nl of ['\n', '\r\n', '\r']) {
    for (const end of ['', nl, nl + nl]) {
      const source = '# Secret' + end, model = text(source);
      assert.deepEqual(model.fields.map(f => f.label), ['Body']);
      const result = serializeFieldDraft(source, model, ['Harbor']);
      assert.equal(result, '# Secret' + (end ? nl.repeat(2) : '\n\n') + 'Harbor' + end);
      assert.deepEqual(text(result).fields.map(f => f.value), ['Harbor']);
    }
  }
  for (const source of ['Plain title\n\nText', '### \n', '', '# A\n# B\n', '~~~\n## Code\n~~~']) {
    assert.equal(text(source).fields.length, 0);
  }
  const script = '# Scene\n\n## Cast\nName:\nRole:\n\n## Mood\n';
  const cues = text(script, { parserProfile: 'prose' });
  assert.deepEqual(cues.fields.map(f => f.label), ['Mood']);
  assert.ok(serializeFieldDraft(script, cues, ['Calm']).startsWith(script));
  const elsewhere = '# Note\n\n## Place\nName: East\n\n## Notes\n';
  assert.deepEqual(text(elsewhere), createDocumentFieldDraft(elsewhere, 'note.md'));
  assert.equal(text('# A\n## B\n', { parserProfile: 'legacy-hero' }).fields.length, 0);
});

test('a proposed paragraph cannot change the structure or masquerade as a scalar field', async () => {
  const source = '# Note\n\n## Opening\n\n## Ending\n\nNight\n';
  const model = text(source);
  const draft = bindWorkloadFields({ source, model, values: ['', 'Night'], readFields: content => text(content), current: () => true });
  const visit = draft.select([0]);
  await visit.inspect();
  for (const value of ['## New heading', 'Name: East', '~~~', '1. step']) {
    await assert.rejects(visit.preview([value]), code('leselang_workload_structure'));
  }
  await assert.rejects(visit.preview(['![poster](assets/poster.png)']), code('leselang_workload_selection'));
  const plan = await visit.preview(['Arrival']);
  assert.equal(plan.candidate, source.replace('## Opening\n', '## Opening\n\nArrival\n'));
});

test('a fresh Rust visit can fill every built-in template without a template-specific driver', native, async t => {
  const f = await propertyFixture(t, { ports: { canFill: () => true, canBindInputs: () => true } });
  const { templates } = JSON.parse(await fs.readFile(new URL('../lib/project-templates.json', import.meta.url)));
  let count = 0, slots = 0, projected = 0;
  for (const pkg of templates) {
    for (const type of pkg.documentTypes) {
      const source = pkg.templates[type.template];
      const readFields = content => createDocumentFieldDraft(content, type.template, type, sections);
      const model = readFields(source);
      const values = model.fields.map(field => field.value);
      let result = null;
      const draft = bindWorkloadFields({ source, model, readFields, values, current: () => true,
        adopt(review) { result = review.candidate; return true; } });
      const indices = draft.choices.filter(field => field.available).map(field => field.index);
      assert.ok(indices.length, pkg.packageId + '/' + type.id);
      const workload = draft.select(indices);
      const task = createWorkloadHarness({ goal: 'Add a mark to each selected text', workload, control: f.service.run,
        allowDraft: true, localInputs: true, request(card) {
          const { fields } = JSON.parse(card.messages[1].content);
          assert.deepEqual(fields, workload.fields);
          const params = fields.map(f => f.slot + ': string').join(', ');
          const args = fields.map(f => f.slot + ': concat(left: "港", right: ' + f.slot + ')').join(', ');
          return complete('fn main(' + params + ') = studio.workload.fill(' + args + ')');
        } });
      const review = await task.run();
      assert.deepEqual(review.values, indices.map(i => '港' + values[i]));
      assert.equal(result, null);
      assert.ok(workload.adopt(await task.take()));
      const parsed = readFields(result);
      assert.deepEqual(parsed.fields.map(field => field.value), values.map((v, i) => indices.includes(i) ? '港' + v : v));
      count++;
      slots += indices.length;
      if (model.layout === 'sections') projected++;
    }
  }
  t.diagnostic(JSON.stringify({ templates: count, sectionTemplates: projected, selectedSlots: slots }));
  assert.ok(count > projected && projected > 0);
});

test('CLI shares section projection and rejects a heading edited after card creation', native, async t => {
  const f = await propertyFixture(t);
  useCliWorker(t);
  const file = path.join(f.root, 'scene.md'), source = '# Private\n\n## Location\n\n## Lines\n\n';
  await fs.writeFile(file, source);
  const args = ['workload', '--draft', file, '--fields', '0', '--goal', 'Set a location', '--allow-draft'];
  const { card, revision } = await runLeselang([...args, '--card']);
  assert.deepEqual(JSON.parse(card.messages[1].content).fields, [{ slot: 'f1', group: '', label: 'Location', kind: 'string' }]);
  const reply = path.join(f.root, 'reply.lese');
  await fs.writeFile(reply, 'fn main() = studio.workload.fill(f1: "Rooftop")');
  const check = () => runLeselang([...args, '--expected-revision', revision, '--reply', reply]);
  assert.deepEqual((await check()).result.values, ['Rooftop']);
  assert.equal(await fs.readFile(file, 'utf8'), source);
  const changed = source.replace('Location', 'Lighting');
  await fs.writeFile(file, changed);
  await assert.rejects(check(), code('leselang_handoff_stale'));
  assert.equal(await fs.readFile(file, 'utf8'), changed);
});
