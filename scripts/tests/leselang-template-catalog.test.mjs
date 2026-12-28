import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { serializeFieldDraft } from '../../engine/field-changes.mjs';
import { templateSlots, ruleFormat } from '../../engine/template-rule-binding.mjs';
import { planTemplateRuleCopy } from '../../engine/template-rules.mjs';
import { createTemplateTrialPort } from '../../engine/template-rule-trial.mjs';
import { PROJECT_TEMPLATE_CATALOG as catalog, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
import { previewProjectTemplate } from '../lib/project-service.mjs';
import { native, propertyFixture } from './helpers/leselang-property-fixture.mjs';

const mark = { id: 'mark', label: 'Review mark', format: 'sections', slots: [{ path: ['Title'], kind: 'string' }],
  source: 'fn main(f1: string) = studio.workload.fill(f1: concat(left: "Review · ", right: f1))' };
const pair = { id: 'review-title', label: 'Review title', format: 'sections',
  slots: [...mark.slots, { path: ['Scene'], kind: 'string' }],
  source: 'fn main(f1: string, f2: string) =\n  studio.workload.fill(f1: concat(left: "Review · ", right: f2), f2: f2)' };

// Exercise the declared starter files and the extra types contributed by
// presets. The trial sees only a rule, template bytes and a local check port.
test('starter and preset types reuse the same programs on distinct compatible slots', native, async t => {
  const host = await propertyFixture(t, { ports: { canFill: () => true, canBindInputs: () => true } });
  const trial = createTemplateTrialPort({ enabled: () => true,
    getContext: () => ({ available: true, editable: true, sourceToken: 'sample' }),
    request({ action, ...command }, options) {
      assert.equal(action, 'run');
      assert.equal(command.scope, 'workload-draft');
      return host.service.run(command, options);
    } });
  const layouts = new Set();
  for (const starter of [...catalog.templates, ...catalog.presets]) {
    const manifest = { ...WORKSPACE_LAYOUT, id: randomUUID(), version: 3 };
    for (const type of starter.documentTypes) {
      const name = starter.packageId + '/' + type.id;
      const original = starter.templates[type.template], format = path.extname(type.template).slice(1);
      const parse = (content, rules) => previewProjectTemplate(manifest, {
        type: { ...type, fieldRules: rules }, format, content, includeRuleSample: true,
      }).ruleSample;
      const model = parse(original, type.fieldRules ?? []);
      const fields = templateSlots(model).filter(f => f && !f.issue && f.kind === 'string');
      const layout = ruleFormat(model);
      // A production card has protocol fields before its creative text.
      const episode = type.id === 'episode' && layout === 'json';
      if (!fields.length && !episode) {
        // A future template may legitimately have no editable scalar text.
        assert.equal(planTemplateRuleCopy(mark, { format: layout, fields }).resolve([]), undefined, name);
        continue;
      }
      layouts.add(layout);
      const targets = episode ? ['title', 'goal'].map(key => fields.find(f => f.path.length === 1 && f.path[0] === key))
        : fields.slice(0, 2);
      assert.ok(targets.length && targets.every(Boolean), name);
      const values = model.fields.map(f => f.value);
      targets.forEach((field, i) => { values[field.index] = i ? '月光' : '初雪'; });
      const source = serializeFieldDraft(original, model, values);
      for (const program of [mark, pair]) {
        const copy = planTemplateRuleCopy(program, { format: layout, fields });
        const paths = targets.slice(0, program.slots.length).map(f => f.path);
        if (paths.length < program.slots.length) {
          assert.equal(copy.resolve(paths), undefined, name);
          assert.equal(copy.resolve([paths[0], paths[0]]), undefined, name);
          continue;
        }
        const mapping = copy.resolve(paths);
        assert.equal(mapping?.source, program.source, name);
        const rule = { id: program.id, label: program.label, ...mapping };
        let candidate;
        const checked = await trial.run({ workspaceId: manifest.id, typeId: type.id, rule, source,
          current: () => true, allowDraft: true, localInputs: true,
          parse(content) { candidate = content; return parse(content, [rule]); } });
        assert.deepEqual(checked.result, { phase: 'review',
          values: program === mark ? ['Review · 初雪'] : ['Review · 月光', '月光'] }, name);
        if (episode) assert.equal(candidate, source.replace('"title": "初雪"', '"title": "' + checked.result.values[0] + '"'));
      }
      assert.equal(starter.templates[type.template], original);
    }
  }
  for (const layout of ['text', 'sections', 'yaml', 'json']) assert.ok(layouts.has(layout), layout);
  assert.deepEqual(host.calls, []);
});
