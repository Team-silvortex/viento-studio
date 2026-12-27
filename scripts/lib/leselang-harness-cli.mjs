// Offline replay uses the same visit and provider contract as an embedded
// driver. A real adapter can only be supplied by the embedding application.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { leselangError } from '../../engine/leselang-control.mjs';
import { DRAFT_LIMITS, propertyTarget } from '../../engine/leselang-property-draft.mjs';
import { createPropertyHarness, inspectPropertyCard } from '../../engine/leselang-property-harness.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createStudioWorldReadServices } from './studio-world-read-services.mjs';
import { createLeselangService } from './leselang-service.mjs';
import { checkSignal } from './leselang-execution.mjs';

const usage = () => { throw new Error('Usage: leselang harness --root <workspace> --object <id> --property <path> --goal <text> '
  + '--allow-draft (--card | --expected-revision <sha256:...> --reply <file.lese> ...) [--allow-observation] [--allow-repair]'); };

export async function runLesePropertyHarness(argv, { signal, requestModel, readBoundedText }) {
  const { values, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    root: { type: 'string' }, object: { type: 'string' }, property: { type: 'string' }, goal: { type: 'string' },
    'expected-revision': { type: 'string' }, card: { type: 'boolean' }, reply: { type: 'string', multiple: true },
    'allow-draft': { type: 'boolean' }, 'allow-observation': { type: 'boolean' }, 'allow-repair': { type: 'boolean' },
  } });
  const selectors = tokens.filter(token => token.kind === 'option' && token.name !== 'reply').map(token => token.name);
  const allowObservation = values['allow-observation'] === true, allowRepair = values['allow-repair'] === true;
  const files = values.reply ?? [], pinned = values['expected-revision'];
  if (!values.root || !values.object || !values.property || !values.goal?.trim() || !values['allow-draft']
    || selectors.length !== new Set(selectors).size || files.length > 1 + Number(allowObservation) + Number(allowRepair)
    || files.some(file => !file) || requestModel !== undefined && typeof requestModel !== 'function'
    || [values.card, files.length > 0, Boolean(requestModel)].filter(Boolean).length !== 1
    || !values.card && !pinned) usage();
  if (signal) checkSignal(signal);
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
    const options = { goal: values.goal, target, control: service.run, allowDraft: true, allowObservation, allowRepair, signal };
    if (values.card) return { status: 'ready', target, card: await inspectPropertyCard(options) };
    const replies = [];
    for (const file of files) replies.push(await readBoundedText(file, DRAFT_LIMITS.sourceBytes, 'Lese reply'));
    let index = 0;
    const task = createPropertyHarness({ ...options, request: requestModel ?? (() =>
      ({ finish: 'complete', text: replies[index++] })) });
    const result = await task.run();
    if (index !== replies.length) throw new Error('The task ended before all supplied replies were consumed.');
    return { status: 'verified', result, events: task.events };
  } finally { service.dispose(); }
}
