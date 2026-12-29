// Offline replay uses the same visit and provider contract as an embedded
// driver. A real adapter can only be supplied by the embedding application.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prepareDocumentFields, createDocumentFieldDraft } from './document-field-draft.mjs';
import { bindWorkloadFields } from '../../engine/workload-fields.mjs';
import { createWorkloadHarness, workloadVisit } from '../../engine/leselang-workload.mjs';
import { previewTemplateRule } from '../../engine/template-rule-trial.mjs';
import { bindTemplateRules } from '../../engine/template-rule-binding.mjs';
import { parseArgs } from 'node:util';
import { leselangError } from '../../engine/leselang-control.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { discussionVisit, createDiscussionHarness } from '../../engine/leselang-assistant.mjs';
import { DRAFT_LIMITS, propertyTarget } from '../../engine/leselang-property-draft.mjs';
import { createPropertyHarness, inspectPropertyCard } from '../../engine/leselang-property-harness.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createStudioWorldReadServices } from './studio-world-read-services.mjs';
import { createLeselangService } from './leselang-service.mjs';
import { checkSignal } from './leselang-execution.mjs';

const usage = () => { throw new Error('Usage: leselang harness --root <workspace> --object <id> --property <path> --goal <text> '
  + '--allow-draft (--card | --expected-revision <sha256:...> --reply <file.lese> ...) [--allow-observation] [--allow-repair] [--quote <pair.json>]'); };

function selectedDriver(key, { requestModel, modelCatalog }) {
  if (key === undefined) return requestModel;
  if (!modelCatalog || requestModel !== undefined) throw TypeError('This host has no model picker.');
  return modelCatalog.resolve(key).requestModel;
}

export async function runLesePropertyHarness(argv, ports) {
  const { signal, readBoundedText } = ports;
  const { values, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    model: { type: 'string' }, root: { type: 'string' }, object: { type: 'string' }, property: { type: 'string' }, goal: { type: 'string' },
    'expected-revision': { type: 'string' }, quote: { type: 'string' }, card: { type: 'boolean' }, reply: { type: 'string', multiple: true },
    'allow-draft': { type: 'boolean' }, 'allow-observation': { type: 'boolean' }, 'allow-repair': { type: 'boolean' },
  } });
  const requestModel = selectedDriver(values.model, ports);
  const selectors = tokens.filter(token => token.kind === 'option' && token.name !== 'reply').map(token => token.name);
  const allowObservation = values['allow-observation'] === true, allowRepair = values['allow-repair'] === true;
  const files = values.reply ?? [], pinned = values['expected-revision'];
  if (!values.root || !values.object || !values.property || !values.goal?.trim() || !values['allow-draft']
    || selectors.length !== new Set(selectors).size || files.length > 1 + Number(allowObservation) + Number(allowRepair)
    || files.some(file => !file) || requestModel !== undefined && typeof requestModel !== 'function'
    || [values.card, files.length > 0, Boolean(requestModel)].filter(Boolean).length !== 1
    || !values.card && !pinned) usage();
  if (signal) checkSignal(signal);
  const quote = await readQuote(values.quote, readBoundedText);
  const root = await fs.realpath(path.resolve(values.root));
  const { controls } = createStudioWorldReadServices(root);
  const view = await controls.queryWorld({ command: 'world.inspect' });
  if (pinned !== undefined && pinned !== view.revision) throw leselangError('leselang_world_changed', 'Refresh the saved field and its revision.', 409);
  const object = view.objects.find(row => row.id === values.object);
  const binding = object?.propertyBindings.find(item => item.propertyPath === values.property);
  if (!binding) throw leselangError('leselang_object_missing', 'Choose a registered saved field.', 404);
  const target = propertyTarget({ id: view.worldId, revision: view.revision }, object, binding);
  const service = createLeselangService({ ...controls, executeWorldCommand: createWorldCommandService(root) });
  try {
    const options = { goal: values.goal, quote, target, control: service.run, allowDraft: true, allowObservation, allowRepair, signal };
    if (values.card) return { status: 'ready', target, card: await inspectPropertyCard(options) };
    return await execute(createPropertyHarness, options, files, requestModel, readBoundedText);
  } finally { service.dispose(); }
}

async function readQuote(file, readBoundedText) {
  if (file === undefined) return;
  const parsed = parseJsonSource(await readBoundedText(file, 40960, 'Quoted exchange'));
  if (!parsed.ok) throw new Error('Expected one quoted exchange as unambiguous JSON.');
  return parsed.value;
}

async function execute(makeTask, options, files, requestModel, readBoundedText) {
  const replies = [];
  for (const file of files) replies.push(await readBoundedText(file, DRAFT_LIMITS.sourceBytes, 'Lese reply'));
  let index = 0;
  const task = makeTask({ ...options, request: requestModel ?? (() => ({ finish: 'complete', text: replies[index++] })) });
  const result = await task.run();
  if (index !== replies.length) throw new Error('The task ended before all supplied replies were consumed.');
  return { status: 'verified', result, events: task.events };
}

export async function runLeseDiscussion(argv, ports) {
  const { signal, readBoundedText } = ports;
  const { values, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    model: { type: 'string' }, goal: { type: 'string' }, quote: { type: 'string' }, 'allow-reply': { type: 'boolean' },
    'allow-repair': { type: 'boolean' }, card: { type: 'boolean' }, reply: { type: 'string', multiple: true },
  } });
  const requestModel = selectedDriver(values.model, ports);
  const flags = tokens.filter(t => t.kind === 'option' && t.name !== 'reply').map(t => t.name);
  const allowRepair = values['allow-repair'] === true, files = values.reply ?? [];
  if (!values.goal?.trim() || !values['allow-reply'] || flags.length !== new Set(flags).size
    || files.some(name => !name) || files.length > 1 + Number(allowRepair)
    || requestModel !== undefined && typeof requestModel !== 'function'
    || [values.card, files.length > 0, Boolean(requestModel)].filter(Boolean).length !== 1) {
    throw new Error('Usage: leselang assistant --goal <text> --allow-reply (--card | --reply <file.lese> ...) [--allow-repair] [--quote <pair.json>]');
  }
  if (signal) checkSignal(signal);
  const quote = await readQuote(values.quote, readBoundedText);
  const unavailable = () => { throw new Error('A discussion has no World.'); };
  const service = createLeselangService({ queryWorld: unavailable, executeWorldCommand: unavailable,
    canPropose: () => false, canReply: () => true });
  try {
    const options = { goal: values.goal, quote, allowReply: true, allowRepair, signal, control: service.run };
    if (values.card) return { status: 'ready', card: await discussionVisit(options).prepare({ signal }) };
    return await execute(createDiscussionHarness, options, files, requestModel, readBoundedText);
  } finally { service.dispose(); }
}

async function templateSample(root, id, stale) {
  const { readRuleTemplate } = await import('./project-service.mjs');
  const entry = await readRuleTemplate(root, id).catch(() => undefined);
  if (!entry) throw leselangError('leselang_template_missing', 'Check the template and its type.', 404);
  const read = async () => {
    const next = await readRuleTemplate(root, id).catch(() => undefined);
    if (next?.revision !== entry.revision) throw stale();
    return entry.content;
  };
  return { sourcePath: 'template:' + id, source: entry.content, read, parse: entry.parse };
}

async function documentDraft(root, pathInput, named, readBoundedText, usage) {
  const file = path.resolve(root || '.', pathInput);
  const sourcePath = root ? path.relative(root, file).split(path.sep).join('/') : path.basename(file);
  if (root && (sourcePath.startsWith('../') || path.isAbsolute(sourcePath) || await fs.realpath(file) !== file)) usage();
  return { sourcePath, read: () => readBoundedText(file, 2 * 1024 * 1024, 'Field draft', true),
    parse: content => root ? prepareDocumentFields(root, { content, sourcePath, includeSections: true, includeRules: named })
      : createDocumentFieldDraft(content, sourcePath, {}, { includeSections: true }) };
}

// A standalone draft uses its extension. With --root, resolve its registered
// project parser and field groups again on every inspection, just like Studio.
export async function runLeseWorkload(argv, ports) {
  const { signal, readBoundedText } = ports;
  const { values: v, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    draft: { type: 'string' }, root: { type: 'string' }, 'list-fields': { type: 'boolean' }, 'local-inputs': { type: 'boolean' },
    'list-rules': { type: 'boolean' }, rule: { type: 'string' }, 'show-rule': { type: 'boolean' }, template: { type: 'string' },
    fields: { type: 'string' }, model: { type: 'string' }, goal: { type: 'string' }, preserve: { type: 'string' },
    'expected-revision': { type: 'string' }, card: { type: 'boolean' }, reply: { type: 'string', multiple: true },
    'allow-draft': { type: 'boolean' }, 'allow-repair': { type: 'boolean' },
  } });
  const usage = () => { throw Error('Usage: leselang workload [--root <project>] (--draft <file> | --template <type-id>) '
    + '(--list-fields | --fields 0,1 --goal <text> --allow-draft [--local-inputs [--preserve f1]] (--card | --expected-revision <sha256:...> --reply <file.lese> ...) '
    + '| --list-rules | --rule <id> (--show-rule | --allow-draft --local-inputs [--preserve f1] --expected-revision <sha256:...>))'); };
  const switches = tokens.filter(t => t.name !== 'reply').map(t => t.name);
  const named = v.rule !== undefined || v['list-rules'] || v['show-rule'];
  const requestModel = named ? undefined : selectedDriver(v.model, ports);
  const list = v['list-fields'], allowRepair = v['allow-repair'] === true, replies = v.reply ?? [];
  if (v.root === '' || switches.length !== new Set(switches).size) usage();
  if (v.preserve !== undefined && (!v['local-inputs'] || !/^f[1-8](?:,f[1-8]){0,6}$/.test(v.preserve))) usage();
  if (v.template !== undefined) {
    if (!named || !v.template || v.draft !== undefined) usage();
  } else if (!v.draft || !['.md', '.txt', '.json', '.yaml', '.yml'].includes(path.extname(v.draft).toLowerCase())) usage();
  if (named) {
    if (!v.root || (!v['list-rules'] && !v.rule)) usage();
    const allowed = v['list-rules'] ? ['list-rules'] : v['show-rule'] ? ['rule', 'show-rule']
      : ['rule', 'allow-draft', 'local-inputs', 'expected-revision', 'preserve'];
    if (tokens.some(t => !['root', 'draft', 'template', ...allowed].includes(t.name))) usage();
    if (!v['list-rules'] && !v['show-rule']) {
      if (!v['allow-draft'] || !v['local-inputs']) throw leselangError('leselang_workload_forbidden', 'Grant this draft and local inputs.', 403);
      if (!v['expected-revision']) usage();
    }
  } else if (list) {
    if (tokens.some(t => !['draft', 'root', 'list-fields'].includes(t.name))) usage();
  } else if (!v['allow-draft'] || !v.goal?.trim() || !v.fields || !/^(?:0|[1-9]\d{0,3})(?:,(?:0|[1-9]\d{0,3})){0,7}$/.test(v.fields)
    || replies.length > 1 + Number(allowRepair) || replies.some(file => !file)
    || [v.card, replies.length > 0, Boolean(requestModel)].filter(Boolean).length !== 1
    || !v.card && !v['expected-revision']) usage();

  signal?.throwIfAborted();
  const root = v.root && await fs.realpath(path.resolve(v.root));
  const stale = () => leselangError('leselang_handoff_stale', 'Refresh the draft and its field layout.', 409);
  const input = v.template ? await templateSample(root, v.template, stale)
    : await documentDraft(root, v.draft, named, readBoundedText, usage);
  const { sourcePath, read, parse } = input;
  const source = input.source ?? await read();
  const model = await parse(source);
  const revision = 'sha256:' + createHash('sha256').update(JSON.stringify([sourcePath, source, model])).digest('hex');
  if (v['expected-revision'] !== undefined && v['expected-revision'] !== revision) throw stale();
  async function readFields(content, stop) {
    stop?.throwIfAborted();
    const result = await parse(content);
    if (await read() !== source) throw stale();
    stop?.throwIfAborted();
    return result;
  }
  const draft = bindWorkloadFields({ source, model, values: model.fields.map(field => field.value),
    current: () => !signal?.aborted, readFields });
  signal?.throwIfAborted();
  if (list) return { status: 'verified', revision, fields: draft.choices.map(({ value, ...rest }) => rest) };
  const catalog = named && bindTemplateRules(model, draft);
  if (v['list-rules']) return { status: 'verified', revision,
    rules: catalog?.entries.map(({ source, ...entry }) => entry) ?? [] };
  const entry = named && catalog?.entries.find(rule => rule.id === v.rule);
  if (named && !entry) throw leselangError('leselang_template_missing', 'No such rule on this document type.', 404);
  if (v['show-rule']) return { status: 'verified', revision, rule: entry };
  const workload = named ? undefined : draft.select(v.fields.split(',').map(Number));
  const unavailable = () => { throw new Error('A template visit has no World.'); };
  const service = createLeselangService({ queryWorld: unavailable, executeWorldCommand: unavailable,
    canPropose: () => false, canFill: () => true, canBindInputs: () => v['local-inputs'] === true });
  try {
    const options = { goal: v.goal, allowDraft: true, localInputs: v['local-inputs'], preserve: v.preserve?.split(','),
      allowRepair, signal, workload, control: service.run };
    if (named) {
      const { fields, result } = await previewTemplateRule({ ...options, catalog, id: v.rule });
      return { status: 'verified', revision, rule: v.rule, fields, result };
    }
    if (v.card) return { status: 'ready', revision, card: await workloadVisit(options).prepare({ signal }) };
    const verified = await execute(createWorkloadHarness, options, replies, requestModel, readBoundedText);
    await workload.inspect(signal);
    return { ...verified, revision, fields: workload.fields };
  } finally { service.dispose(); }
}
