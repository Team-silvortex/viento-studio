import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewInputMap } from '../../engine/editor-input-map.mjs';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { transactionHash } from '../lib/world-transaction-state.mjs';
import { editorHarness } from './editor-harness.mjs';

const path = 'documents/input/input-map.json';
const content = JSON.stringify({
  format: 'viento-input-map', schemaVersion: 1, actions: [{ name: 'jump', keys: ['Space'] }],
}, null, 2) + '\n';

async function harness() {
  const writes = [];
  const h = await editorHarness({
    writeDoc: async input => {
      writes.push(input);
      return { ok: true, path: input.pathValue, version: transactionHash(input.content) };
    },
  });
  h.state.workspace = { id: 'work', version: 3, paths: { documents: 'documents' }, documentTypes: [
    { id: 'notes', label: 'Notes', directory: 'notes', parserProfile: 'structured', template: 'notes.md', templateSource: 'templates/notes.md' },
  ] };
  h.runtime.rebuildIndexForDoc = async () => {};
  return { ...h, writes, ports: h.runtime.inputMap };
}

function proposal(ctx) {
  return { mode: ctx.mode, token: ctx.token, before: ctx.content, content, sourcePath: path, documentType: 'notes' };
}

async function edit() {
  const h = await harness();
  const raw = '\uFEFF' + content.replaceAll('\n', '\r\n');
  h.doc.sourcePath = 'docs-standard/' + path;
  h.runtime.readDocSource = async () => ({ content: raw, version: transactionHash(raw) });
  await h.runtime.enterEditMode();
  return { ...h, raw };
}

test('input map host creates only an in-memory registered draft until ordinary save', async () => {
  const h = await harness();
  const result = h.ports.applyDraft(proposal(h.ports.getContext()));
  assert.equal(result.applied, true);
  assert.equal(h.state.isCreating, true);
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  assert.equal(h.writes.length, 0);
  await h.runtime.saveCurrentDoc();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].isCreate, true);
  assert.equal(h.writes[0].pathValue, path);
  assert.equal(h.state.activeEditSourceVersion, transactionHash(content));
  assert.equal(h.state.isCreating, false);
  assert.equal(h.state.editHasUnsavedChanges, false);
});

test('stale, busy and invalid source proposals cannot replace author data', async () => {
  for (const kind of ['stale', 'busy', 'mode', 'invalid', 'path', 'type']) {
    const h = await harness(), p = proposal(h.ports.getContext());
    if (kind === 'stale') h.state.workspace = { ...h.state.workspace };
    if (kind === 'busy') h.state.isSaving = true;
    if (kind === 'mode') h.state.mode = 'browse';
    if (kind === 'invalid') p.content = '{}';
    if (kind === 'path') p.sourcePath = 'documents/../unsafe.json';
    if (kind === 'type') p.documentType = 'missing';
    assert.throws(() => h.ports.applyDraft(p), kind);
    assert.equal(h.state.isCreating, false);
    assert.equal(h.writes.length, 0);
  }
});

test('a failed map save keeps the draft and prevents assembly return until a confirmed retry', async () => {
  const h = await harness(), context = h.ports.assemblyReturn.getContext;
  const save = h.runtime.writeDoc;
  h.ports.applyDraft(proposal(h.ports.getContext()));
  h.runtime.writeDoc = async () => { throw Error('storage offline'); };
  h.runtime.logRuntimeErrorOrMessage = (_label, error) => error.message;
  await h.runtime.saveCurrentDoc();
  assert.equal(context().dirty, true);
  assert.equal(context().creating, true);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  h.runtime.writeDoc = save;
  await h.runtime.saveCurrentDoc();
  assert.equal(context().dirty, false);
  assert.equal(context().creating, false);
  assert.equal(h.writes.length, 1);
});

test('unmodified review preserves BOM and line endings, while forced creation and assembly receive no source bytes', async () => {
  const h = await edit(), owner = h.ports.getContext(), context = h.ports.assemblyReturn.getContext;
  assert.equal(owner.mode, 'edit');
  assert.equal(owner.path, path);
  const created = h.ports.getContext({ create: true });
  assert.equal(created.mode, 'create');
  assert.equal(created.content, '');
  assert.notEqual(created.token, owner.token);
  assert.equal(h.ports.getContext().token, owner.token);
  assert.equal(h.ports.getContext({ create: true }).token, created.token);
  assert.throws(() => h.ports.applyDraft({ ...proposal(created), token: owner.token }));
  assert.throws(() => h.ports.applyDraft({ ...proposal(owner), token: created.token }));
  assert.equal(h.runtime.getCurrentEditContent(), h.raw);
  const checked = reviewInputMap(owner, inspectProjectInputMap(owner.content));
  assert.equal(checked.before, h.raw);
  assert.equal(checked.after, h.raw);
  assert.equal('content' in context(), false);
  const before = context().sourceToken;
  h.state.isMutatingWorld = true;
  assert.equal(context().sourceToken, before);
  assert.equal(context().busy, true);
  assert.equal(context().nonWorldBusy, false);
  h.state.isExporting = true;
  assert.equal(context().nonWorldBusy, true);
  assert.equal(h.writes.length, 0);
});

test('edited input is applied once and a late focus cannot target a newer editor', async () => {
  const h = await edit(), p = proposal(h.ports.getContext());
  const focus = [];
  h.source.focus = () => focus.push('focus');
  const result = h.ports.applyDraft(p);
  assert.equal(result.focus(), true);
  assert.equal(result.focus(), false);
  assert.throws(() => h.ports.applyDraft(p));
  const next = h.ports.applyDraft({ ...proposal(h.ports.getContext()), content: content.replace('jump', 'pause') });
  h.runtime.resetDocEditorState();
  assert.equal(next.focus(), false);
  assert.deepEqual(focus, ['focus']);
  assert.equal(h.writes.length, 0);
});

test('the guard cannot redirect a checked proposal, reenter Apply or replace a newer editor source', async () => {
  const h = await edit(), p = proposal(h.ports.getContext());
  const accepted = h.ports.applyDraft(p, { isCurrent() {
    assert.throws(() => h.ports.applyDraft(p));
    p.content = '{}';
    return true;
  } });
  assert.equal(accepted.content, content);
  assert.equal(h.runtime.getCurrentEditContent(), content);
  const next = proposal(h.ports.getContext());
  assert.throws(() => h.ports.applyDraft(next, { isCurrent() {
    h.doc.sourcePath = 'documents/input/another.json';
    return true;
  } }));
  assert.equal(h.writes.length, 0);
});

test('return ownership changes when an identical row replaces the editor source', async () => {
  const h = await edit(), context = h.ports.assemblyReturn.getContext;
  const before = context().sourceToken, p = proposal(h.ports.getContext());
  h.state.docs = [{ ...h.doc }];
  h.runtime.rebuildDocPathCaches(h.state.docs);
  assert.notEqual(context().sourceToken, before);
  assert.throws(() => h.ports.applyDraft(p));
  assert.equal(h.runtime.getCurrentEditContent(), h.raw);
  assert.equal(h.writes.length, 0);
});
