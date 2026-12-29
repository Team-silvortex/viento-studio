import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { runLeselang } from '../leselang.mjs';
import { readProjectConfiguration, previewProjectTemplate, saveProjectTemplate } from '../lib/project-service.mjs';
import { applyProjectDefinition } from '../lib/project-definition.mjs';
import { nativeMobileLibrary } from './mobile-native-harness.mjs';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { readPackageCatalog } from '../lib/resource-package-catalog.mjs';
import { unpackResourcePackage } from '../lib/resource-package-reader.mjs';
import { prepareDocumentFields, createDocumentFieldDraft } from '../lib/document-field-draft.mjs';
import { WORKSPACE_LAYOUT, PROJECT_TEMPLATE_CATALOG, projectDefinition, validateProjectTypes } from '../lib/project-layout.mjs';
import { bindTemplateRules, portableRule, templateSlots, ruleFormat } from '../../engine/template-rule-binding.mjs';
import { MAX_TEMPLATE_PROGRAM_BYTES, MAX_TEMPLATE_SLOTS, planTemplateRuleCopy, validateTemplateRules } from '../../engine/template-rules.mjs';
import { bindWorkloadFields, MAX_WORKLOAD_FIELDS } from '../../engine/workload-fields.mjs';
import { DRAFT_LIMITS } from '../../engine/leselang-assistant-input.mjs';
import { createStudioComposition } from '../../engine/studio-composition.mjs';
import { createRuleTransfer, createTemplateRulePort } from '../../engine/template-rule-port.mjs';
import { createTemplateTrialPort } from '../../engine/template-rule-trial.mjs';
import { createFieldRule } from '../../engine/leselang-field-rule.mjs';
import { workloadInspection } from '../../engine/leselang-workload-inspection.mjs';
import { code, deferred, native, propertyFixture, useCliWorker } from './helpers/leselang-property-fixture.mjs';

const software = PROJECT_TEMPLATE_CATALOG.templates.find(pkg => pkg.packageId === 'org.viento.software-design');
const type = software.documentTypes.find(t => t.id === 'verification');
const [rule] = type.fieldRules;
const initial = software.templates[type.template];
const text = '\uFEFF# Private draft\r\n名称: 新建验证\r\n额外: "保留"  # formatting\r\n对象: "晨雾"\r\n';
const named = { includeSections: true, includeRulePaths: true };
const options = { includeSections: true, includeRules: true };
const fmt = { text: 'md', sections: 'md', json: 'json', yaml: 'yaml' };
const slot = (...path) => ({ path, kind: 'string' });

async function project(t, source = text) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-template-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const manifest = { format: 'viento-workspace', id: randomUUID(), name: 'Fixture', version: 3, createdAt: 0,
    ...WORKSPACE_LAYOUT, documentTypes: structuredClone(software.documentTypes) };
  for (const dir of ['documents', 'assets', 'templates', 'metadata/assets', 'metadata/documents']) {
    await fs.mkdir(path.join(root, dir), { recursive: true });
  }
  const write = (name, data) => fs.writeFile(path.join(root, name), typeof data === 'string' ? data : JSON.stringify(data));
  for (const [name, data] of Object.entries(software.templates)) await write('templates/' + name, data);
  await write('workspace.json', manifest);
  // The directory fallback here would resolve the generic type.
  const sourcePath = 'documents/harbor.yaml';
  const record = { format: 'viento-document', version: 1, id: randomUUID(), sourcePath,
    documentType: type.id, parserProfile: type.parserProfile, relations: [], assetBindings: [] };
  const registration = 'metadata/documents/' + record.id + '.json';
  await write(registration, record);
  await write(sourcePath, source);
  const read = () => fs.readFile(path.join(root, sourcePath), 'utf8');
  const parse = content => prepareDocumentFields(root, { ...options, sourcePath, content });
  return { root, manifest, write, sourcePath, record, registration, read, parse };
}

function localDraft(source, format, slots, values) {
  const model = createDocumentFieldDraft(source, 'example.' + fmt[format], {}, named);
  model.templateRules = { revision: 'current', rules: [{ ...rule, format, slots }] };
  const draft = bindWorkloadFields({ source, model, readFields: () => model, current: () => true,
    values: values ?? model.fields.map(field => field.value) });
  return { model, draft, catalog: bindTemplateRules(model, draft) };
}

test('template declarations reject executable flags, grants, duplicate identities, unsafe labels and excessive data', () => {
  assert.equal(MAX_TEMPLATE_SLOTS, MAX_WORKLOAD_FIELDS);
  assert.equal(MAX_TEMPLATE_PROGRAM_BYTES, DRAFT_LIMITS.sourceBytes);
  validateTemplateRules([]);
  validateProjectTypes({ version: 3, documentTypes: [type] });
  const first = rule.slots[0];
  let read = false;
  const accessor = { ...rule, get source() { read = true; return rule.source; } };
  assert.throws(() => validateTemplateRules([accessor]), code('template_rule_invalid'));
  assert.equal(read, false);
  for (const patch of [{ id: 'Test' }, { id: 'x'.repeat(65) }, { label: ' ' }, { label: 'off\u202E' },
    { format: 'md' }, { source: ' ' }, { source: '测'.repeat(2731) }, { source: 's\0' }, { slots: [] },
    { slots: [first, { ...first, kind: 'number' }] }, { slots: Array.from({ length: 9 }, (_, i) => slot(String(i))) },
    { slots: [{ ...first, kind: 'image' }] }, { slots: [slot()] }, { slots: [slot(' 标题')] },
    { slots: [slot(...Array(9).fill('a'))] }, { slots: [slot('📘'.repeat(65))] },
    { slots: [{ ...first, value: 'private' }] }, { autoRun: true }, { allowDraft: true }, { model: 'auto' }, { file: 'name.lese' }]) {
    assert.throws(() => validateProjectTypes({ version: 3, documentTypes: [{ ...type, fieldRules: [{ ...rule, ...patch }] }] }),
      code('template_rule_invalid'));
  }
  for (const list of [null, {}, [rule, rule], [null], Array.from({ length: 9 }, (_, i) => ({ ...rule, id: 'r' + i }))]) {
    assert.throws(() => validateTemplateRules(list), code('template_rule_invalid'));
  }
  assert.doesNotMatch(JSON.stringify(projectDefinition({ version: 3, documentTypes: [type] })), /fieldRules|studio\.workload/);
});

test('named paths survive reorder, added fields, sections and separators in real keys', () => {
  for (const [format, source, slots] of [
    ['json', '{"port":{"name":"first"},"port / name":"second"}', [slot('port / name'), slot('port', 'name')]],
    ['yaml', 'A: first\nB: second\n', [slot('B'), slot('A')]],
    ['text', '# Title\n## East\nName: first\n## West\nName: second\n', [slot('West', 'Name'), slot('East', 'Name')]],
    ['sections', '# Title\n## East\nfirst\n## West\nsecond\n', [slot('West'), slot('East')]],
  ]) {
    const { model, draft, catalog } = localDraft(source, format, slots);
    assert.equal(ruleFormat(model), format);
    assert.deepEqual(catalog.select(rule.id).original, ['second', 'first']);
    assert.deepEqual(catalog.binding(rule.id).indices, [1, 0]);
    assert.deepEqual(draft.select([1, 0]).original, ['first', 'second']);
    assert.deepEqual(portableRule(model, catalog.binding(rule.id)), { format, slots, source: rule.source });
  }
});

test('ambiguous, positional, missing, media and retyped fields never fall back to an ordinal', () => {
  for (const [format, source, path, issue, values] of [
    ['text', 'A: first\nA: second\n', ['A'], 'ambiguous'],
    ['text', 'A: +1 One\n+2 Two\nA: Text\n', ['A'], 'ambiguous'],
    ['sections', '# Book\n## Part\nOne\nTwo\n\n## Part\nThree\n', ['Part'], 'ambiguous'],
    ['sections', '# Book\n## Part\n### Detail\nOne\n\n## Part\nThree\n', ['Part'], 'ambiguous'],
    ['sections', '# Book\nOverview\n', ['Body'], 'missing'],
    ['sections', '# Book\n## Body\nOverview\n', ['document', 'Body'], 'missing'],
    ['yaml', 'A: 17\n', ['A'], 'kind'],
    ['yaml', 'A: unchanged\n', ['B'], 'missing'],
    ['json', '{"actors":[{"name":"a"}]}', ['actors','[1]','name'], 'missing'],
    ['json', '{"a":{"b":"1"},"a":{"c":"2"}}', ['a','b'], 'missing'],
    ['json', '{"type":"image","src":"a.png"}', ['src'], 'unavailable'],
    ['json', '{"name":"old"}', ['name'], 'unavailable', ['![media](assets/a.png)']],
    ['text', '# Film\nA: first\nA: Media ![img](assets/a.png)\n', ['A'], 'ambiguous'],
  ]) {
    const { model, catalog } = localDraft(source, format, [slot(...path)], values);
    assert.equal(catalog.entries[0].issue, issue, source);
    assert.equal(catalog.entries[0].slot, 'f1');
    assert.throws(() => catalog.select(rule.id), code('leselang_template_slots'));
    if (!values) assert.equal(portableRule(model, { indices: [0], source: rule.source }) === null,
      !templateSlots(model)[0] || Boolean(templateSlots(model)[0]?.issue));
  }
});

test('reusing a rule preserves its signature across templates and excludes missing, duplicate and retyped targets', () => {
  const source = structuredClone(rule);
  const fields = [slot('名称'), slot('extra'), slot('对象'), slot('重复'), slot('重复'),
    { kind: 'number', path: ['Page'] }, { ...slot('photo'), issue: 'unavailable' }];
  const same = planTemplateRuleCopy(source, { format: 'yaml', fields });
  const expected = rule.slots.map(slot => slot.path);
  assert.deepEqual(same.parameters.map(parameter => parameter.suggested), expected);
  assert.deepEqual(same.resolve(expected).slots, rule.slots);
  const plan = planTemplateRuleCopy(source, { format: 'sections', fields });
  assert.deepEqual(plan.parameters.map(parameter => parameter.suggested), [undefined, undefined]);
  source.source += '\n';
  fields[0].path[0] = 'other';
  for (const paths of [[], [['名称']], [['名称'], ['重复']], [['名称'], ['photo']], [['名称'], ['名称']],
    [['名称'], ['Page']], [['名称'], ['gone']], [['名称'], ['extra'], ['对象']]]) {
    assert.equal(plan.resolve(paths), undefined);
  }
  assert.deepEqual(plan.resolve([['extra'], ['名称']]), {
    source: rule.source, slots: [slot('extra'), slot('名称')], format: 'sections',
  });
});

test('template preview, save and definition import validate the effective declaration without executing it', async t => {
  const f = await project(t);
  const read = () => readProjectConfiguration(f.root);
  const before = await read();
  const value = { type, revision: before.revision, format: 'yaml', content: initial };
  const parsed = previewProjectTemplate(f.manifest, { ...value, includeRuleSlots: true });
  assert.deepEqual(parsed.ruleSlots, { format: 'yaml', fields: [slot('名称'), slot('对象'), slot('预期结果')] });
  assert.equal(before.entries.find(entry => entry.type.id === type.id).problem, '');
  const oldClient = { ...type };
  delete oldClient.fieldRules;
  await assert.rejects(saveProjectTemplate(f.root, { ...value, type: { id: type.id } }), /配置无效/);
  await assert.rejects(saveProjectTemplate(f.root, { ...value, type: oldClient, content: '名称: 标题\n' }), /f1/);
  const bad = { ...rule, slots: [slot('ghost')] };
  const definition = { format: 'viento-project-definition', version: 1, documentTypes: [{ ...type, fieldRules: [bad] }] };
  await assert.rejects(applyProjectDefinition(f.root, definition, { write: true }), /f1/);
  assert.equal((await read()).revision, before.revision);
  assert.equal(await f.read(), text);
  const modified = { ...rule, id: 'port', label: 'Harbor', source: 'fn main(\r\n' };
  const next = await saveProjectTemplate(f.root, { ...value, type: { ...type, fieldRules: [modified] } });
  assert.notEqual(before.revision, next.revision);
  assert.deepEqual((await f.parse(text)).templateRules.rules, [modified]);
  await assert.rejects(saveProjectTemplate(f.root, value), error => error.statusCode === 409);
  const after = await saveProjectTemplate(f.root, { ...value, revision: next.revision, type: oldClient });
  assert.deepEqual((await f.parse(text)).templateRules.rules, [modified]);
  await saveProjectTemplate(f.root, { ...value, revision: after.revision, type: { ...type, fieldRules: [] } });
  assert.deepEqual((await f.parse(text)).templateRules.rules, []);
  assert.equal(await f.read(), text);
});

test('the field endpoint only includes a requested owner and follows registration over guesses or directory', async t => {
  const f = await project(t);
  const body = { content: text, sourcePath: f.sourcePath, documentType: 'component' };
  assert.doesNotMatch(JSON.stringify(await prepareDocumentFields(f.root, body)), /templateRules|rulePath|studio\.workload/);
  const a = await prepareDocumentFields(f.root, { ...options, ...body });
  assert.deepEqual(a.templateRules.rules, [rule]);
  assert.equal(a.templateRules.typeId, type.id);
  const b = await prepareDocumentFields(f.root, { ...body, ...options, sourcePath: 'documents/verification/other.yaml' });
  assert.deepEqual(b.templateRules.rules, []);
  const c = await prepareDocumentFields(f.root, { ...body, ...options, sourcePath: 'documents/new.yaml', documentType: type.id });
  assert.deepEqual(c.templateRules.rules, [rule]);
  assert.notEqual(c.templateRules.revision, a.templateRules.revision);
});

test('the CLI reads the active rule, runs only with two grants and never delegates to a model or saves', native, async t => {
  useCliWorker(t);
  const f = await project(t);
  const base = ['workload', '--root', f.root, '--draft', f.sourcePath];
  const cli = (...args) => runLeselang([...base, ...args], { requestModel() { assert.fail('model requested'); } });
  const list = await cli('--list-rules');
  assert.deepEqual(list.rules[0].indices, [2, 0]);
  assert.doesNotMatch(JSON.stringify(list), /晨雾|保留|studio\.workload/);
  const show = await cli('--rule', rule.id, '--show-rule');
  assert.equal(show.rule.source, rule.source);
  assert.equal(show.revision, list.revision);
  const args = ['--rule', rule.id, '--expected-revision', show.revision];
  for (const grant of ['--allow-draft', '--local-inputs']) {
    await assert.rejects(cli(...args, grant), code('leselang_workload_forbidden'));
  }
  const run = [...args, '--allow-draft', '--local-inputs'];
  for (const more of [['--reply', 'ignored.lese'], ['--card'], ['--goal', 'write'], ['--model', 'external'],
    ['--fields', '0'], ['--allow-repair'], ['--rule', 'duplicate'], ['--show-rule']]) {
    await assert.rejects(cli(...run, ...more), /Usage:/);
  }
  await assert.rejects(cli('--rule', 'other', '--show-rule'), code('leselang_template_missing'));
  const result = await cli(...run);
  assert.deepEqual(result.result, { phase: 'review', values: ['晨雾', '验证 · 晨雾'] });
  const protectedName = await cli(...run, '--preserve', 'f2');
  assert.deepEqual(protectedName.result, { phase: 'review', values: ['晨雾', '新建验证'], preserved: ['f2'] });
  await assert.rejects(cli(...run, '--preserve', 'f3'), code('leselang_draft_unverified'));
  assert.doesNotMatch(JSON.stringify(result), /Private draft|formatting|额外|studio\.workload/);
  assert.equal(await f.read(), text);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runLeselang([...base, ...run], { signal: controller.signal }), { name: 'AbortError' });
  for (const [source, note] of [[initial, '请先填写验证对象'], [text.replace('新建验证', '手写'), '保留已有的验证名称']]) {
    await f.write(f.sourcePath, source);
    await assert.rejects(cli(...run), code('leselang_handoff_stale'));
    const { revision } = await cli('--list-rules');
    const kept = await cli('--rule', rule.id, '--expected-revision', revision, '--allow-draft', '--local-inputs');
    assert.deepEqual(kept.result, { phase: 'keep', note });
    assert.equal(await f.read(), source);
  }
  await f.write(f.sourcePath, text);
  f.manifest.documentTypes.at(-1).fieldRules[0].source += '\n';
  await f.write('workspace.json', f.manifest);
  await assert.rejects(cli(...run), code('leselang_handoff_stale'));
});

test('the CLI can rehearse a saved type before creating any document and detects default or rule changes', native, async t => {
  useCliWorker(t);
  const f = await project(t);
  await fs.unlink(path.join(f.root, f.sourcePath));
  await fs.unlink(path.join(f.root, f.registration));
  const cli = (...args) => runLeselang(['workload', '--root', f.root, '--template', type.id, ...args],
    { requestModel() { assert.fail('template trials do not call a model'); } });
  const run = revision => cli('--rule', rule.id, '--expected-revision', revision, '--allow-draft', '--local-inputs');
  const list = await cli('--list-rules');
  assert.deepEqual(list.rules[0].indices, [1, 0]);
  assert.doesNotMatch(JSON.stringify(list), /新建验证|studio\.workload/);
  const shown = await cli('--rule', rule.id, '--show-rule');
  assert.equal(shown.rule.source, rule.source);
  assert.deepEqual((await run(shown.revision)).result, { phase: 'keep', note: '请先填写验证对象' });
  await assert.rejects(cli('--list-rules', '--draft', f.sourcePath), /Usage:/);
  await assert.rejects(cli('--rule', rule.id, '--allow-draft', '--expected-revision', shown.revision), code('leselang_workload_forbidden'));
  await assert.rejects(cli('--list-fields'), /Usage:/);
  const file = 'templates/' + type.template;
  await f.write(file, text);
  await assert.rejects(run(list.revision), code('leselang_handoff_stale'));
  const next = await cli('--list-rules');
  assert.deepEqual((await run(next.revision)).result, { phase: 'review', values: ['晨雾', '验证 · 晨雾'] });
  const changed = f.manifest.documentTypes.find(item => item.id === type.id);
  changed.fieldRules[0].source += '\n';
  await f.write('workspace.json', f.manifest);
  await assert.rejects(run(next.revision), code('leselang_handoff_stale'));
  assert.deepEqual(await fs.readdir(path.join(f.root, 'documents')), []);
  assert.equal(await fs.readFile(path.join(f.root, file), 'utf8'), text);
});

test('an unsaved rule trial uses the local VM once and has no path to adoption or publication', native, async t => {
  const f = await project(t);
  const host = await propertyFixture(t, { ports: { canFill: () => true, canBindInputs: () => true } });
  const state = { available: true, editable: true, sourceToken: 'first' };
  const calls = [];
  let allowed = true, live = true, intercept;
  const trial = createTemplateTrialPort({ enabled: () => allowed, getContext: () => state,
    async request({ action, ...command }, options) {
      assert.equal(action, 'run');
      assert.equal(command.scope, 'workload-draft');
      calls.push(command.step);
      const result = await host.service.run(command, options);
      if (command.step === 'check') await intercept?.();
      return result;
    },
  });
  const sample = { ...rule, id: 'trial', source: rule.source.replaceAll('验证 · ', 'Sample · ') };
  const parse = content => previewProjectTemplate(f.manifest, {
    type: { ...type, fieldRules: [sample] }, content, format: 'yaml', includeRuleSample: true,
  }).ruleSample;
  const run = patch => trial.run({ workspaceId: f.manifest.id, typeId: type.id, rule: sample, source: text,
    allowDraft: true, localInputs: true, current: () => live, parse, ...patch });
  for (const patch of [{ allowDraft: false }, { localInputs: false }]) {
    await assert.rejects(run(patch), code('leselang_workload_forbidden'));
  }
  allowed = false;
  assert.equal(trial.available(), false);
  await assert.rejects(run(), code('leselang_workload_forbidden'));
  allowed = true;
  for (const patch of [{ typeId: 'other' }, { workspaceId: 'other' }, { rule }]) {
    await assert.rejects(run(patch), code('leselang_template_changed'));
  }
  await assert.rejects(run({ parse(content) { state.sourceToken = 'other'; return parse(content); } }), code('leselang_template_changed'));
  await assert.rejects(run({ parse(content) { allowed = false; trial.refresh(); allowed = true; return parse(content); } }),
    code('leselang_template_changed'));
  assert.deepEqual(calls, []);
  const checked = await run();
  assert.deepEqual(checked.result, { phase: 'review', values: ['晨雾', 'Sample · 晨雾'] });
  assert.deepEqual(Object.keys(checked).sort(), ['fields', 'original', 'result']);
  assert.deepEqual(calls, ['inspect', 'check']);
  const controller = new AbortController();
  intercept = () => controller.abort();
  await assert.rejects(run({ signal: controller.signal }), { name: 'AbortError' });
  intercept = () => { live = false; };
  await assert.rejects(run(), code('leselang_template_changed'));
  assert.equal(calls.filter(step => step === 'check').length, 3);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.root, 'workspace.json'))), f.manifest);
  assert.equal(await fs.readFile(path.join(f.root, 'templates', type.template), 'utf8'), initial);
  assert.equal(await f.read(), text);
});

test('the VM checks one named program, rejects broader operations and leaves the source and handoff intact on conflict', native, async t => {
  const f = await project(t);
  const applied = [];
  const grants = { canFill: () => true, canBindInputs: () => true };
  const host = await propertyFixture(t, { ports: grants });
  async function start() {
    const model = await f.parse(text);
    const draft = bindWorkloadFields({ source: text, model, current: () => true,
      values: model.fields.map(field => field.value), readFields: f.parse, adopt(result) { applied.push(result); return true; } });
    const workload = bindTemplateRules(model, draft).select(rule.id);
    const visit = workloadInspection({ workload, localInputs: true, allowDraft: true, control: host.service.run });
    await visit.inspect();
    const result = await visit.check(rule.source, {});
    return { workload, visit, result };
  }
  const ok = await start();
  const values = await ok.visit.refresh(undefined, ok.result);
  assert.equal(ok.workload.adopt(values), true);
  assert.equal(ok.workload.adopt(values), false);
  assert.equal(applied[0].candidate, text.replace('新建验证', '"验证 · 晨雾"'));
  for (const source of ['fn main(f1: string, f2: string) = studio.draft.replace(value: "not allowed")',
    'fn main(f1: string, f2: string) = studio.workload.fill(f1: f1)', 'fn main(f1: string, f2: string) =']) {
    const current = await start();
    await assert.rejects(current.visit.check(source, {}), error => Boolean(error.errorCode));
  }
  for (const change of ['rule', 'registration', 'document', 'project']) {
    const current = await start();
    const next = structuredClone(f.manifest);
    if (change === 'registration') await f.write(f.registration, { ...f.record, documentType: 'component' });
    if (change === 'rule') next.documentTypes.at(-1).fieldRules[0].source += '\n';
    if (change === 'project') next.id = randomUUID();
    const replacement = randomUUID();
    if (change === 'document') {
      await fs.unlink(path.join(f.root, f.registration));
      await f.write('metadata/documents/' + replacement + '.json', { ...f.record, id: replacement });
    }
    await f.write('workspace.json', next);
    await assert.rejects(current.visit.refresh(undefined, current.result), code('leselang_template_changed'));
    assert.equal(current.workload.adopt(current.result.values), false);
    if (change === 'document') {
      await fs.unlink(path.join(f.root, 'metadata/documents', replacement + '.json'));
    }
    await f.write(f.registration, f.record);
    await f.write('workspace.json', f.manifest);
  }
  assert.equal(applied.length, 1);
  assert.equal(host.calls.length, 0);
  assert.equal(await f.read(), text);
});

test('template controls work without assistant grants and stop on a revocation or new owner', () => {
  const comp = createStudioComposition({ implementations: ['settings', 'world', 'leselang'], connectedPorts: ['leselang'] });
  const caps = { leselangControl: true, leselangWorkload: true, leselangWorkloadInputs: true };
  comp.updateCapabilities(caps);
  assert.equal(comp.discussionAvailable(), false);
  assert.equal(comp.templateRulesAvailable(), true);
  let context = { available: true, editable: true, busy: false, localInputs: true, mountToken: 'editor', sourceToken: 'first' };
  const { catalog } = localDraft('title: title\n', 'yaml', [slot('title')]);
  let attached, starts = 0;
  const port = createTemplateRulePort({ enabled: comp.templateRulesAvailable, getContext: () => context,
    request() { assert.fail('Opening or switching a declaration cannot run the VM'); },
    capture: () => ({ rules: catalog, current: () => true, follow(options) {
      attached = options;
      return { start() { starts++; }, refresh() { if (!options.allowed()) options.release(); } };
    } }) });
  for (const name of Object.keys(caps)) {
    comp.updateCapabilities({ ...caps, [name]: 1 });
    assert.equal(port.available(), false);
    assert.equal(port.prepare(), undefined);
  }
  comp.updateCapabilities(caps);
  const visit = port.prepare();
  assert.equal(visit.follow(rule.id), false);
  assert.equal(visit.follow(rule.id, { allowDraft: true }), false);
  assert.equal(visit.follow(rule.id, { allowDraft: 'true', localInputs: true }), false);
  assert.equal(starts, 0);
  const grant = { allowDraft: true, localInputs: true };
  const newer = port.prepare();
  assert.equal(visit.follow(rule.id, grant), false);
  context.localInputs = false;
  port.refresh();
  context.localInputs = true;
  assert.equal(newer.follow(rule.id, grant), false);
  const current = port.prepare();
  assert.equal(current.follow(rule.id, grant), true);
  assert.equal(starts, 1);
  assert.equal(port.prepare(), undefined);
  assert.equal(port.active(), true);
  assert.equal(attached.allowed(), true);
  context = { ...context, sourceToken: 'first edit' };
  port.refresh();
  assert.equal(port.active(), true);
  context = { ...context, mountToken: 'moved' };
  port.refresh();
  assert.equal(port.active(), false);
  assert.equal(current.follow(rule.id, grant), false);
  assert.equal(starts, 1);
});

test('a staged declaration has only the checked program and semantic slots, never an activation or collected arguments', () => {
  const { model, catalog } = localDraft('title: private\n', 'yaml', [slot('title')]);
  const declaration = portableRule(model, catalog.binding(rule.id));
  const transfer = createRuleTransfer();
  const owner = { workspaceId: 'a', typeId: 'card' };
  assert.equal(transfer.stage(owner, declaration), false);
  transfer.update('a');
  const copy = structuredClone(declaration);
  assert.equal(transfer.stage(owner, copy), true);
  copy.slots[0].path[0] = 'changed';
  assert.equal(transfer.stage(owner, { ...declaration, arguments: { f1: 'private' } }), false);
  assert.equal(transfer.stage(owner, { ...declaration, slots: [{ ...slot('title'), value: 'private' }] }), false);
  assert.equal(transfer.read('a', 'other'), undefined);
  assert.equal(transfer.read('b', 'card'), undefined);
  const stored = transfer.read('a', 'card');
  assert.deepEqual(Object.keys(stored).sort(), ['format', 'slots', 'source']);
  assert.deepEqual(stored.slots, [slot('title')]);
  assert.doesNotMatch(JSON.stringify(stored), /private|arguments|workspaceId|revision|indices/);
  transfer.update('b');
  transfer.update('a');
  assert.equal(transfer.read('a', 'card'), undefined);
  assert.equal(portableRule(localDraft('Name: a\nName: b\n', 'text', [slot('Name')]).model,
    { source: rule.source, indices: [0] }), null);
});

test('stopping a named rule after native dispatch retires a late verified result without a second visit', native, async t => {
  const f = await project(t);
  const host = await propertyFixture(t, { ports: { canFill: () => true, canBindInputs: () => true } });
  const model = await f.parse(text);
  const draft = bindWorkloadFields({ source: text, model, current: () => true, values: model.fields.map(field => field.value),
    readFields: f.parse, adopt() { assert.fail('A stopped preview reached the draft'); } });
  const catalog = bindTemplateRules(model, draft);
  const done = deferred(), release = deferred(), drained = deferred();
  const states = [];
  let runs = 0;
  const controller = createFieldRule({ binding: catalog.binding(rule.id), capture: () => catalog.select(rule.id),
    current: () => true, notify: state => states.push(state.phase),
    async control(command, options) {
      const result = await host.service.run(command, options);
      if (command.step === 'check') {
        runs++;
        done.resolve(options.signal);
        await release.promise;
        drained.resolve();
      }
      return result;
    } });
  t.after(() => { release.resolve(); controller.stop(); });
  controller.check();
  const signal = await done.promise;
  controller.changed();
  controller.stop();
  assert.ok(signal.aborted);
  release.resolve();
  await drained.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(controller.check(), false);
  assert.equal(await controller.take(1), false);
  assert.deepEqual(states, ['checking', 'pending', 'stopped']);
  assert.equal(runs, 1);
  assert.equal(await f.read(), text);
});

test('a resource package carries the parser and template file without installing a Lese program', async t => {
  const f = await project(t);
  const catalog = await readPackageCatalog(f.root);
  const plan = await planExport(f.root, { kind: 'resources', revision: catalog.revision, ids: [f.record.id] });
  const zip = path.join(f.root, 'selected.zip'), staging = path.join(f.root, 'package');
  await fs.mkdir(staging);
  await writeExportZip(plan, zip);
  const pack = await unpackResourcePackage(zip, staging);
  const { fieldRules, ...parser } = type;
  assert.deepEqual(pack.manifest.types, [parser]);
  assert.doesNotMatch(JSON.stringify(pack.manifest), /fieldRules|studio\.workload/);
  assert.equal(await fs.readFile(path.join(pack.content, 'templates', type.template), 'utf8'), initial);
  assert.deepEqual((await f.parse(text)).templateRules.rules, fieldRules);
  const archiveManifest = { ...plan.archiveManifest, types: [type] };
  const other = path.join(f.root, 'with-program.zip'), review = path.join(f.root, 'review');
  await fs.mkdir(review);
  await writeExportZip({ ...plan, archiveManifest }, other);
  await assert.rejects(unpackResourcePackage(other, review), /无效|损坏/);
});

const archive = process.env.VIENTO_TEST_ARCHIVE_BINARY;
const mobile = process.env.VIENTO_MOBILE_STORE_BIN;
test('desktop creation → local edit → archive → mobile storage → desktop keeps custom rules isolated and executable', {
  skip: native.skip || (!archive || !mobile) && 'Set both native test binaries',
}, async t => {
  useCliWorker(t);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-rule-archive-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const tool = async (...args) => JSON.parse((await promisify(execFile)(archive, args)).stdout);
  const { root } = await tool('create', tmp, 'Harbor', software.packageId);
  const second = (await tool('create', tmp, 'Dawn', software.packageId)).root;
  const manifest = async dir => JSON.parse(await fs.readFile(path.join(dir, 'workspace.json')));
  const before = await manifest(root);
  assert.equal(before.projectTemplate.version, '1.1.0');
  assert.notEqual(before.id, (await manifest(second)).id);
  const modified = { ...rule, id: 'topic', label: 'Topic', source: rule.source.replace('验证 · ', 'Review · ') };
  const { revision } = await readProjectConfiguration(root);
  await saveProjectTemplate(root, { revision, type: { ...type, fieldRules: [modified] }, content: initial, format: 'yaml' });
  assert.deepEqual((await manifest(second)).documentTypes, software.documentTypes);
  const incoming = path.join(tmp, 'in.zip'), outgoing = path.join(tmp, 'out.zip');
  await tool('export', root, incoming);
  const library = await nativeMobileLibrary(mobile);
  t.after(() => library.close());
  const call = (action, args) => library.invoke('mobile_storage', { action, ...args });
  const project = await call('importArchive', { path: incoming });
  assert.equal(project.id, before.id);
  assert.deepEqual(project.projectTemplate, before.projectTemplate);
  assert.deepEqual(project.documentTypes.at(-1).fieldRules, [modified]);
  const source = 'documents/verification/example.yaml';
  await call('save', { workspaceId: project.id, payload: { path: source, content: text, documentType: type.id, create: true } });
  await call('exportArchive', { workspaceId: project.id, path: outgoing });
  const restored = (await tool('import', outgoing, tmp)).root;
  assert.deepEqual(await manifest(restored), await manifest(root));
  const args = ['workload', '--root', restored, '--draft', source];
  const listed = await runLeselang([...args, '--list-rules']);
  assert.deepEqual(listed.rules.map(r => r.id), ['topic']);
  const checked = await runLeselang([...args, '--rule', 'topic', '--allow-draft', '--local-inputs', '--expected-revision', listed.revision]);
  assert.deepEqual(checked.result, { phase: 'review', values: ['晨雾', 'Review · 晨雾'] });
  assert.equal(await fs.readFile(path.join(restored, source), 'utf8'), text);
  assert.deepEqual((await manifest(second)).documentTypes, software.documentTypes);
});
