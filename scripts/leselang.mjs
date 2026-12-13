// Explicit local CLI: execute saved-World control without applying proposals,
// or read one host-selected durable progress profile without author World.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { createWorldCommandService } from './adapters/node-world-commands.mjs';
import { createFilmEpisodeService } from './lib/film-episode-service.mjs';
import { createLeselangService } from './lib/leselang-service.mjs';
import { createScenePhysics2DCreationService } from './lib/scene-physics2d-creation-service.mjs';
import { createStudioWorldReadServices } from './lib/studio-world-read-services.mjs';
import { createSceneAnimationDirectoryService } from './lib/scene-animation-directory-service.mjs';
import { LESELANG_LIMITS, LESELANG_ACTION_SCOPE, isLeselangFilmScope, isLeselangWorldReadScope } from '../engine/leselang-control.mjs';
import { LESELANG_PROGRESS_SCOPE } from '../engine/leselang-progress-control.mjs';
import { gameProgressIdentity, validateGameProgressProfile, GAME_PROGRESS_LIMITS } from '../engine/game-progress.mjs';
import { parseJsonSource } from '../engine/json-source.mjs';
import { createGameProgressStore } from './adapters/node-game-progress.mjs';
import { createLeselangProgressService } from './lib/leselang-progress-service.mjs';

async function readBoundedText(filename, maximum, label) {
  const file = await fs.open(path.resolve(filename), 'r'); let bytes;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maximum) throw new Error(`${label} exceeds its byte budget or is not a regular file.`);
    bytes = await file.readFile();
  } finally { await file.close(); }
  if (bytes.length > maximum) throw new Error(`${label} exceeds its byte budget.`);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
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
  const store = createGameProgressStore({ profile, ...(values['data-root'] ? { dataRoot: path.resolve(values['data-root']) } : {}) });
  const progressQuery = read => (selected, options) => {
    if (!isDeepStrictEqual(selected, identity)) throw new Error('This CLI host exposes only its explicit progress profile.');
    return read(options);
  };
  const queryProgressSnapshot = progressQuery(store.read);
  const service = createLeselangProgressService({ queryProgressSnapshot,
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

export async function runLeselang(argv, { signal } = {}) {
  const { values } = parseArgs({ args: argv, strict: true, options: {
    root: { type: 'string' }, source: { type: 'string' }, catalog: { type: 'boolean' },
    arg: { type: 'string', multiple: true }, 'allow-proposals': { type: 'boolean' },
    scope: { type: 'string' }, 'progress-profile': { type: 'string' }, 'data-root': { type: 'string' }, 'expected-revision': { type: 'string' },
  } });
  if (Boolean(values.catalog) === Boolean(values.source)) {
    throw new Error('Usage: node scripts/leselang.mjs (--root <workspace> [--scope object-actions|menu-edit|film|film-motion] | --scope game-progress --progress-profile <absolute profile.json>) (--catalog | --source <program.lese>) [--arg name=value]');
  }
  if (values.catalog && (values.arg || values['allow-proposals'])) throw new Error('Catalog does not accept program options.');
  if (values.scope === LESELANG_PROGRESS_SCOPE) return runProgress(values, signal);
  const scopedRead = isLeselangWorldReadScope(values.scope);
  if (scopedRead && (values['allow-proposals'] !== undefined || values.catalog && values['expected-revision'] !== undefined)) {
    const label = isLeselangFilmScope(values.scope) ? 'Film episodes' : values.scope === LESELANG_ACTION_SCOPE ? 'Object action discovery' : 'Menu editing';
    throw new Error(`${label} is read-only. Only runs accept --expected-revision.`);
  }
  if (!values.root || !scopedRead && (values.scope !== undefined || values['expected-revision'] !== undefined)
    || values['progress-profile'] !== undefined || values['data-root'] !== undefined) {
    throw new Error('Use --root for World control, object-actions, menu-edit, film or film-motion, or --scope game-progress --progress-profile <absolute profile.json> [--data-root <local data>] for independent progress reads.');
  }
  const root = await fs.realpath(path.resolve(values.root));
  const { queryWorld, behaviorCreation: creation, behaviorReferences: references } = createStudioWorldReadServices(root);
  const executeWorldCommand = createWorldCommandService(root), animation = createSceneAnimationDirectoryService(root), physics = createScenePhysics2DCreationService(root);
  const service = createLeselangService({ queryWorld, executeWorldCommand, filmEpisode: createFilmEpisodeService(root),
    inspectPhysics2DCreation: payload => physics.inspect(payload),
    inspectBehaviorCreation: payload => creation.inspect(payload), inspectBehaviorReferences: payload => references.inspect(payload), inspectAnimationDirectory: payload => animation.inspect(payload) });
  try {
    if (values.catalog) return await service.catalog(scopedRead ? { scope: values.scope } : {}, { signal });
    const { source, arguments: arguments_ } = await readProgram(values);
    const view = await queryWorld({ command: 'world.inspect' });
    const result = await service.run({ source, arguments: arguments_, expectedWorldId: view.worldId,
      expectedRevision: values['expected-revision'] ?? view.revision,
      ...(scopedRead ? { scope: values.scope } : { allowProposals: values['allow-proposals'] === true }) }, { signal });
    // This process has no later apply session. Include an ordinary World request
    // assembled from verified preview evidence for an explicit separate command.
    const proposals = result.proposals.map(proposal => ({ ...proposal,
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
    if (result.status && result.status !== 'verified') process.exitCode = 1;
  }).catch(error => {
    console.error(JSON.stringify({ ok: false, error: error.message, errorCode: error.errorCode || 'leselang_cli_failed', ...error.payload }));
    process.exitCode = 1;
  }).finally(() => { process.removeListener('SIGINT', cancel); process.removeListener('SIGTERM', cancel); });
}
