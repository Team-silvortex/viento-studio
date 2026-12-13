// Exercise a separate native worker proposal against the same pre-save World.
// Restore the original ZIP and copy only the GUI-authored script and registration.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../adapters/node-studio-core.mjs';
import { createWorldQueryService } from '../../adapters/node-world-projection.mjs';
import { createWorldCommandService } from '../../adapters/node-world-commands.mjs';
import { captureBuildSnapshot } from '../../adapters/node-build-snapshot.mjs';
import { createSceneBehaviorCreationService } from '../../lib/scene-behavior-creation-service.mjs';
import { createLeselangService } from '../../lib/leselang-service.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { fingerprint, json } from './world-behavior-create-fixture.mjs';

export async function verifyRunnerProposal(starter, driver, browserPath, binary) {
  const browser = await fs.realpath(browserPath);
  assert.ok(binary && path.isAbsolute(binary), 'Supply the browser run directory and the absolute path of workspace-archive.');
  const worker = process.env.VIENTO_LESELANG_WORKER;
  assert.ok(worker && path.isAbsolute(worker), 'Set VIENTO_LESELANG_WORKER to the native worker.');
  const proof = JSON.parse(await fs.readFile(path.join(browser, 'browser.json')));
  const portable = path.join(browser, 'author');
  assert.equal(proof.status, 'passed');
  assert.deepEqual(proof.lese.edited, { ...starter.defaults, [starter.field]: starter.value });
  assert.deepEqual(await fingerprint(portable), proof.author);
  const archive = fileURLToPath(new URL('../../../docs/test-results/from-blank-platformer/Sky Crossing.viento.zip', import.meta.url));
  assert.equal(hash(await fs.readFile(archive)), proof.baseArchive);
  const workerSha256 = hash(await fs.readFile(worker)).slice(7);
  assert.equal(workerSha256, proof.workerSha256);
  const output = await fs.mkdtemp('/tmp/viento-' + starter.name + '-lese-');
  const work = await fs.mkdtemp('/tmp/viento-' + starter.name + '-apply-');
  const report = { status: 'running', startedAt: new Date().toISOString(), workerSha256,
    driver: hash(await fs.readFile(new URL(driver))), helper: hash(await fs.readFile(new URL(import.meta.url))),
    browser: hash(await fs.readFile(path.join(browser, 'browser.json'))),
    archiveTool: hash(await fs.readFile(binary)), baseArchive: proof.baseArchive, commands: [], checks: [] };
  const meta = id => 'metadata/documents/' + id + '.json';
  const code = errorCode => error => error.errorCode === errorCode;
  let service;
  try {
    const root = await fs.realpath(JSON.parse(execFileSync(binary, ['import', archive, work], { timeout: 30000, encoding: 'utf8' })).root);
    assert.equal(path.dirname(root), await fs.realpath(work));
    const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([file]) => !file.startsWith('.viento/')));
    assert.deepEqual(await authors(), proof.before);
    assert.equal(proof.script.file, 'documents/scripts/' + starter.name + '.txt');
    assert.equal(proof.behavior.file, 'documents/behaviors/' + starter.name + '.json');
    assert.match(proof.script.id, /^[a-f0-9-]{36}$/);
    for (const file of [proof.script.file, meta(proof.script.id)]) {
      await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await fs.copyFile(path.join(portable, file), path.join(root, file), fs.constants.COPYFILE_EXCL);
    }
    const source = path.join(root, proof.script.file);
    assert.equal(hash(await fs.readFile(source)), hash(starter.content), 'Run the editor with the current starter first.');
    const content = await fs.readFile(path.join(portable, proof.behavior.file), 'utf8');
    assert.deepEqual(JSON.parse(content).bindings[0].parameters, proof.lese.edited);
    const before = await authors(), query = createWorldQueryService(root), execute = createWorldCommandService(root);
    const creation = createSceneBehaviorCreationService(root);
    const view = await query({ command: 'world.inspect' });
    const request = {
      source: 'fn main(scene: string, path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene, document_type: "document", source_path: path, content: content)',
      arguments: { scene: proof.scene.id, path: proof.behavior.file, content },
      expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: true,
    };
    let permitted = true, cancelPreview = null;
    service = createLeselangService({
      queryWorld: query, canPropose: () => permitted,
      inspectBehaviorCreation: payload => creation.inspect(payload),
      async executeWorldCommand(command) {
        assert.equal(command.command, 'behavior.create');
        assert.equal(command.content, content); assert.equal(command.sceneObjectId, proof.scene.id);
        assert.deepEqual(command.actorRef, { kind: 'tool', id: 'viento-leselang' });
        report.commands.push(command.mode);
        const result = await execute(command);
        if (command.mode === 'preview') cancelPreview?.abort();
        return result;
      },
    });
    async function preview() {
      const result = await service.run(request);
      assert.equal(result.status, 'verified'); assert.equal(result.proposals.length, 1);
      assert.equal(result.proposals[0].command, 'behavior.create');
      assert.deepEqual(await authors(), before);
      return result.proposals[0];
    }
    await assert.rejects(service.run({ ...request, allowProposals: false }), code('leselang_execution_failed'));
    assert.deepEqual(report.commands, []);
    cancelPreview = new AbortController();
    await assert.rejects(service.run(request, { signal: cancelPreview.signal }), code('leselang_cancelled'));
    cancelPreview = null;
    assert.deepEqual(report.commands, ['preview']); assert.deepEqual(await authors(), before);
    report.checks.push('A missing grant prevented dispatch. Cancellation after preview published no change.');

    const stale = await preview();
    await fs.appendFile(source, '\n# Separate source edit\n');
    const changed = await authors();
    assert.notEqual(changed[proof.script.file], before[proof.script.file]);
    await assert.rejects(service.apply({ proposalId: stale.id }), code('leselang_world_changed'));
    await assert.rejects(service.apply({ proposalId: stale.id }), code('leselang_proposal_missing'));
    assert.deepEqual(await authors(), changed);
    await fs.writeFile(source, starter.content);
    assert.deepEqual(await authors(), before);
    report.checks.push('Changing only the saved script invalidated the reviewed proposal. The changed source survived the refused apply.');

    const proposal = await preview();
    permitted = false;
    await assert.rejects(service.apply({ proposalId: proposal.id }), code('leselang_proposal_forbidden'));
    assert.deepEqual(await authors(), before);
    permitted = true;
    assert.equal((await service.apply({ proposalId: proposal.id })).status, 'applied');
    await assert.rejects(service.apply({ proposalId: proposal.id }), code('leselang_proposal_missing'));
    assert.deepEqual(report.commands, ['preview', 'preview', 'preview', 'apply']);
    const after = await authors();
    const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => before[file] !== after[file]).sort();
    assert.deepEqual(changes, [meta(proof.scene.id), meta(proposal.objectId), proof.behavior.file].sort());
    assert.equal(await fs.readFile(path.join(root, proof.behavior.file), 'utf8'), content);
    assert.equal(after[proof.behavior.file], proof.author[proof.behavior.file]);
    report.checks.push('A revoked grant blocked apply. The explicit application dispatched once and preserved every byte of the reviewed GUI declaration.');

    const frozen = await captureBuildSnapshot(root, proof.assembly.id);
    assert.ok(frozen.ok, json(frozen.diagnostics));
    const member = frozen.plan.scenes[0], binding = member.behaviors.bindings[0];
    assert.equal(binding.instanceId, proof.lese.instance.instanceId);
    assert.equal(binding.implementation.sourceObjectId, proof.script.id);
    assert.deepEqual(binding.parameters, proof.lese.edited);
    assert.deepEqual(frozen.plan.requiredCapabilities, proof.review.capabilities);
    assert.deepEqual(await authors(), after); assert.deepEqual(await fingerprint(portable), proof.author);
    report.applied = { objectId: proposal.objectId, changes, snapshotId: frozen.snapshotId, behaviorSha256: after[proof.behavior.file],
      sceneId: proof.scene.id, bindingId: binding.bindingId, instanceId: binding.instanceId, sourceObjectId: proof.script.id, parameters: binding.parameters };
    report.checks.push('The new registration has its own identity. Its assembly preserved the GUI actor, script, settings and required capabilities.');
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed'; report.error = error.message; throw error;
  } finally {
    service?.dispose(); report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(output, 'lese.json'), json(report));
    await fs.rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    console.log(json({ output, status: report.status, checks: report.checks }));
  }
}
