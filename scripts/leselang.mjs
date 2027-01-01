// Explicit local CLI: execute saved-World control without applying proposals,
// or read one host-selected durable progress profile without author World.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { createWorldCommandService } from './adapters/node-world-commands.mjs';
import { createFilmEpisodeService } from './lib/film-episode-service.mjs';
import { createInputActionPublisher, createInputBindingPublisher } from './lib/input-action-publisher.mjs';
import { createProjectAssemblyDocumentService } from './lib/project-assembly-documents.mjs';
import { createLeselangService } from './lib/leselang-service.mjs';
import { createStudioWorldReadServices } from './lib/studio-world-read-services.mjs';
import { LESELANG_WORLD_SCOPES } from '../engine/leselang-scopes.mjs';
import { LESELANG_LIMITS, LESELANG_ACTION_SCOPE, LESELANG_PROFILE_DRAFT_SCOPE, LESELANG_STATE_SCOPE, isLeselangProposalScope, isLeselangFilmScope, isLeselangWorldReadScope } from '../engine/leselang-control.mjs';
import { LESELANG_PROGRESS_SCOPE } from '../engine/leselang-progress-control.mjs';
import { gameProgressIdentity, validateGameProgressProfile, GAME_PROGRESS_LIMITS } from '../engine/game-progress.mjs';
import { parseJsonSource } from '../engine/json-source.mjs';
import { bindGameProgressTransfer } from './adapters/node-game-progress-transfer.mjs';
import { createGameProgressStore } from './adapters/node-game-progress.mjs';
import { createLeselangProgressService } from './lib/leselang-progress-service.mjs';

async function readBoundedText(filename, maximum, label, preserveBom = false) {
  const file = await fs.open(path.resolve(filename), 'r'); let bytes;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maximum) throw new Error(`${label} exceeds its byte budget or is not a regular file.`);
    bytes = await file.readFile();
  } finally { await file.close(); }
  if (bytes.length > maximum) throw new Error(`${label} exceeds its byte budget.`);
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: preserveBom }).decode(bytes);
}
async function readProgram(values) {
  const source = await readBoundedText(values.source, LESELANG_LIMITS.sourceBytes, 'Program source'), arguments_ = Object.create(null);
  for (const item of values.arg || []) {
    const equals = item.indexOf('=');
    if (equals <= 0 || Object.hasOwn(arguments_, item.slice(0, equals))) throw new Error('Use unique --arg name=value inputs.');
    arguments_[item.slice(0, equals)] = item.slice(equals + 1);
  }
  return { source, arguments: arguments_ };
}
async function runProgress(values, signal) {
  if (!values['progress-profile'] || !path.isAbsolute(values['progress-profile']) || values.root !== undefined || values['allow-proposals'] !== undefined) {
    throw new Error('Game-progress reads require --progress-profile <absolute profile.json> and do not accept World options.');
  }
  if (values.catalog && values['expected-revision'] !== undefined) throw new Error('Catalog does not accept an expected revision.');
  const parsed = parseJsonSource(await readBoundedText(values['progress-profile'], GAME_PROGRESS_LIMITS.fileBytes, 'Progress profile'));
  if (!parsed.ok) throw new Error('Progress profile must be unambiguous JSON.');
  const profile = validateGameProgressProfile(parsed.value), identity = gameProgressIdentity(profile);
  const dataRoot = values['data-root'] ? path.resolve(values['data-root']) : undefined;
  const store = createGameProgressStore({ profile, dataRoot });
  const progressQuery = read => (selected, options) => {
    if (!isDeepStrictEqual(selected, identity)) throw new Error('This CLI host exposes only its explicit progress profile.');
    return read(options);
  };
  const queryProgressSnapshot = progressQuery(store.read);
  const transfer = values['progress-transfer'];
  const service = createLeselangProgressService({ queryProgressSnapshot, progressProfile: profile,
    queryProgressTransfer: transfer === undefined ? undefined : progressQuery(bindGameProgressTransfer({ file: transfer, dataRoot })),
    queryProgressRecovery: progressQuery(store.reviewRecovery), canReadProgress: () => true });
  try {
    if (values.catalog) return await service.catalog({ scope: LESELANG_PROGRESS_SCOPE, identity }, { signal });
    const program = await readProgram(values), pinned = values['expected-revision'];
    if (pinned !== undefined && pinned !== 'missing' && !/^sha256:[a-f0-9]{64}$/.test(pinned)) {
      throw new Error('Use --expected-revision missing or an exact sha256 revision.');
    }
    const current = pinned === undefined ? await queryProgressSnapshot(identity, { signal }) : null;
    const expectedRevision = current ? current.revision : pinned === 'missing' ? null : pinned;
    const blocked = current && current.revision === null && ['busy', 'interrupted'].includes(current.status);
    return await service.run({ scope: LESELANG_PROGRESS_SCOPE, ...program, expectedIdentity: identity,
      expectedRevision, ...(blocked ? { expectedStatus: current.status } : {}) }, { signal });
  } finally { service.dispose(); }
}

export async function runLeselang(argv, { signal, requestModel, modelProviders } = {}) {
  if (['assistant', 'harness', 'workload'].includes(argv[0])) {
    const { runLeseDiscussion, runLesePropertyHarness, runLeseWorkload } = await import('./lib/leselang-harness-cli.mjs');
    const { assistantModelOptions } = await import('../engine/assistant-models.mjs');
    const options = assistantModelOptions({ requestModel, modelProviders });
    if (argv[0] === 'assistant' && argv.length === 2 && argv[1] === '--list-models') {
      if (signal) signal.throwIfAborted();
      return { models: options.modelCatalog?.choices ?? [] };
    }
    const run = { assistant: runLeseDiscussion, harness: runLesePropertyHarness, workload: runLeseWorkload }[argv[0]];
    return run(argv.slice(1), { ...options, signal, readBoundedText });
  }
  const { values, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    root: { type: 'string' }, source: { type: 'string' }, catalog: { type: 'boolean' },
    arg: { type: 'string', multiple: true }, 'allow-proposals': { type: 'boolean' },
    scope: { type: 'string' }, 'progress-profile': { type: 'string' }, 'progress-transfer': { type: 'string' }, 'data-root': { type: 'string' }, 'expected-revision': { type: 'string' },
  } });
  if (values.scope === LESELANG_PROGRESS_SCOPE || values['progress-transfer'] !== undefined) {
    const selectors = tokens.filter(item => item.kind === 'option' && item.name !== 'arg').map(item => item.name);
    if (new Set(selectors).size !== selectors.length) throw new Error('Use a single value for each progress option.');
    if (values['data-root'] === '') throw new Error('Choose an explicit data root or omit --data-root.');
  }
  const namedScopes = LESELANG_WORLD_SCOPES.map(item => item.scope);
  if (Boolean(values.catalog) === Boolean(values.source)) {
    throw new Error('Usage: node scripts/leselang.mjs (--root <workspace> [--scope ' + namedScopes.join('|') + '] | --scope game-progress --progress-profile <absolute profile.json> [--progress-transfer <absolute file>]) (--catalog | --source <program.lese> [--expected-revision <revision>] [--arg name=value])');
  }
  if (values.catalog && (values.arg || values['allow-proposals'])) throw new Error('Catalog does not accept program options.');
  if (values.scope === LESELANG_PROGRESS_SCOPE) return runProgress(values, signal);
  const scopedRead = isLeselangWorldReadScope(values.scope);
  const proposalScope = isLeselangProposalScope(values.scope);
  if (scopedRead && (values['allow-proposals'] !== undefined || values.catalog && values['expected-revision'] !== undefined)) {
    const label = isLeselangFilmScope(values.scope) ? 'Film episodes' : values.scope === LESELANG_ACTION_SCOPE ? 'Object action discovery'
      : values.scope === LESELANG_PROFILE_DRAFT_SCOPE ? 'Save profile drafting'
      : values.scope === LESELANG_STATE_SCOPE ? 'Behavior state editing' : 'Menu editing';
    throw new Error(`${label} is read-only. Only runs accept --expected-revision.`);
  }
  // A default World read may need the revision of a preceding object-actions lookup.
  if (values.catalog && values['expected-revision'] !== undefined) throw new Error('Catalog does not accept an expected revision.');
  if (tokens.filter(item => item.kind === 'option' && item.name === 'expected-revision').length > 1) {
    throw new Error('Use a single --expected-revision.');
  }
  if (!values.root || values.scope !== undefined && !scopedRead && !proposalScope
    || values['progress-profile'] !== undefined || values['progress-transfer'] !== undefined || values['data-root'] !== undefined) {
    throw new Error('Use --root for World control, ' + namedScopes.slice(0, -1).join(', ') + ' or ' + namedScopes.at(-1) + ', or --scope game-progress --progress-profile <absolute profile.json> [--data-root <local data>] [--progress-transfer <absolute file>] for independent progress reads.');
  }
  const root = await fs.realpath(path.resolve(values.root));
  const { controls } = createStudioWorldReadServices(root);
  const service = createLeselangService({ ...controls,
    executeWorldCommand: createWorldCommandService(root),
    filmEpisode: createFilmEpisodeService(root),
    publishInputAction: createInputActionPublisher(root),
    publishInputBinding: createInputBindingPublisher(root),
    assemblyDocuments: createProjectAssemblyDocumentService(root),
  });
  try {
    if (values.catalog) return await service.catalog(scopedRead || proposalScope ? { scope: values.scope } : {}, { signal });
    const { source, arguments: arguments_ } = await readProgram(values);
    const view = await controls.queryWorld({ command: 'world.inspect' });
    const result = await service.run({ source, arguments: arguments_, expectedWorldId: view.worldId,
      expectedRevision: values['expected-revision'] ?? view.revision,
      ...(values.scope ? { scope: values.scope } : {}),
      ...(scopedRead ? {} : { allowProposals: values['allow-proposals'] === true }) }, { signal });
    // This process has no later apply session. Include the original domain request
    // assembled from verified preview evidence for an explicit separate command.
    const proposals = result.proposals.map(proposal => ({ ...proposal,
      ...(proposal.inputSelection ? { publisher: 'project-build' } : {}),
      ...(proposal.inputAction ? { publisher: 'input-action' } : {}),
      ...(proposal.inputKeyChange ? { publisher: 'input-binding' } : {}),
      applyRequest: service.proposalApplyRequest({ proposalId: proposal.id }) }));
    return { ...result, proposals };
  } finally { service.dispose(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel); process.once('SIGTERM', cancel);
  runLeselang(process.argv.slice(2), { signal: controller.signal }).then(result => {
    console.log(JSON.stringify(result, null, 2));
    const card = ['harness', 'assistant', 'workload'].includes(process.argv[2]) && result.status === 'ready' && result.card;
    if (result.status && result.status !== 'verified' && !card) process.exitCode = 1;
  }).catch(error => {
    console.error(JSON.stringify({ ok: false, error: error.message, errorCode: error.errorCode || 'leselang_cli_failed', ...error.payload }));
    process.exitCode = 1;
  }).finally(() => { process.removeListener('SIGINT', cancel); process.removeListener('SIGTERM', cancel); });
}
