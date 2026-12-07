// Explicit local CLI: execute a saved-World control program, never apply its
// World proposal. Ordinary World CLI remains the separate publication port.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createWorldCommandService } from './adapters/node-world-commands.mjs';
import { createLeselangService } from './lib/leselang-service.mjs';
import { createScenePhysics2DCreationService } from './lib/scene-physics2d-creation-service.mjs';
import { createStudioWorldReadServices } from './lib/studio-world-read-services.mjs';
import { createSceneAnimationDirectoryService } from './lib/scene-animation-directory-service.mjs';
import { LESELANG_LIMITS } from '../engine/leselang-control.mjs';

export async function runLeselang(argv, { signal } = {}) {
  const { values } = parseArgs({ args: argv, strict: true, options: {
    root: { type: 'string' }, source: { type: 'string' }, catalog: { type: 'boolean' },
    arg: { type: 'string', multiple: true }, 'allow-proposals': { type: 'boolean' },
  } });
  if (!values.root || Boolean(values.catalog) === Boolean(values.source)) {
    throw new Error('Usage: node scripts/leselang.mjs --root <workspace> --catalog | --source <program.lese> [--arg name=value] [--allow-proposals]');
  }
  if (values.catalog && (values.arg || values['allow-proposals'])) throw new Error('Catalog does not accept program options.');
  const root = await fs.realpath(path.resolve(values.root));
  const { queryWorld, behaviorCreation: creation, behaviorReferences: references } = createStudioWorldReadServices(root);
  const executeWorldCommand = createWorldCommandService(root), animation = createSceneAnimationDirectoryService(root), physics = createScenePhysics2DCreationService(root);
  const service = createLeselangService({ queryWorld, executeWorldCommand,
    inspectPhysics2DCreation: payload => physics.inspect(payload),
    inspectBehaviorCreation: payload => creation.inspect(payload), inspectBehaviorReferences: payload => references.inspect(payload), inspectAnimationDirectory: payload => animation.inspect(payload) });
  try {
    if (values.catalog) return await service.catalog();
    const file = await fs.open(path.resolve(values.source), 'r');
    let bytes;
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > LESELANG_LIMITS.sourceBytes) throw new Error('Program source exceeds 16 KiB or is not a regular file.');
      bytes = await file.readFile();
    } finally { await file.close(); }
    if (bytes.length > LESELANG_LIMITS.sourceBytes) throw new Error('Program source exceeds 16 KiB.');
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes), arguments_ = Object.create(null);
    for (const item of values.arg || []) {
      const equals = item.indexOf('=');
      if (equals <= 0 || Object.hasOwn(arguments_, item.slice(0, equals))) throw new Error('Use unique --arg name=value inputs.');
      arguments_[item.slice(0, equals)] = item.slice(equals + 1);
    }
    const view = await queryWorld({ command: 'world.inspect' });
    const result = await service.run({ source, arguments: arguments_, expectedWorldId: view.worldId,
      expectedRevision: view.revision, allowProposals: values['allow-proposals'] === true }, { signal });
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
