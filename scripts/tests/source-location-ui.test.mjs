import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import vm from 'node:vm';
import { sourceLocationSelection } from '../../web/modules/app-source-location.js';
import { createSourceDiagnosticSnapshot } from '../../engine/source-diagnostic.mjs';
import { deferred, editorHarness } from './editor-harness.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const digest = source => `sha256:${createHash('sha256').update(source).digest('hex')}`;
const normalize = source => source.replace(/\r\n|\r/g, '\n');
const source = '\uFEFF{\r\n  "title": "旅人😀",\r\n  "actors": [{"speed": 160, "position": [10, 20]}]\r\n}\r\n';
function location(content = source, path = 'documents/scenes/main.json', token = '160', propertyPath = '/actors/0/speed') {
  const start = content.indexOf(token); assert.ok(start >= 0);
  return { objectId: 'scene', sourcePath: path, propertyPath, sourceRevision: digest(content),
    sourceRange: { start, end: start + token.length, encoding: 'utf-16', propertyPath, exact: true } };
}
async function harness(options = {}) {
  const reads = [], writes = [];
  const h = await editorHarness({ readDocSource: async input => {
    reads.push(input); return options.read ? options.read(input) : { content: source, version: '2' };
  }, writeDoc: async input => { writes.push(input); return { version: 'written' }; }, ...(options.crypto ? { crypto: options.crypto } : {}) });
  h.state.workspace = { version: 3, paths: { documents: 'documents' } };
  h.doc.sourcePath = 'documents/scenes/main.json'; h.doc._sourceCachedText = 'old cached text';
  h.runtime.rebuildDocPathCaches(h.state.docs);
  for (const name of ['renderHeroBanner', 'renderSectionCards', 'renderGallery', 'markActiveItem', 'setModeUi']) h.runtime[name] = () => {};
  h.runtime.getHeroImagesForDisplay = () => [];
  h.runtime.logRuntimeErrorOrMessage = (_context, error) => { throw error; };
  const addDoc = () => {
    const doc = { ...h.doc, path: 'scene/other', sourcePath: 'documents/scenes/other.json', _sourceCachedText: 'other cached text' };
    h.state.docs.push(doc); h.runtime.rebuildDocPathCaches(h.state.docs); return doc;
  };
  return { ...h, reads, writes, addDoc };
}
const selected = h => h.source.value.slice(h.source.selectionStart, h.source.selectionEnd);
const flush = () => new Promise(setImmediate);
const opened = result => assert.equal(typeof result?.focus, 'function');

test('exact source selection converts original UTF-16 offsets through BOM, Chinese, emoji and every newline form', () => {
  for (const newline of ['\r\n', '\r', '\n']) {
    const raw = source.replaceAll('\r\n', newline), info = location(raw);
    const result = sourceLocationSelection(raw, info, digest(raw));
    assert.equal(result.status, 'exact'); assert.equal(normalize(raw).slice(result.start, result.end), '160');
    const emoji = location(raw, info.sourcePath, '"旅人😀"', '/title');
    const title = sourceLocationSelection(raw, emoji, digest(raw));
    assert.equal(normalize(raw).slice(title.start, title.end), '"旅人😀"');
    assert.equal(result.start, normalize(raw.slice(0, info.sourceRange.start)).length);
  }
});

test('source selection rejects stale, malformed, ambiguous and split-character ranges without guessing', () => {
  const valid = location();
  assert.deepEqual(sourceLocationSelection(source, valid, digest('changed')), { status: 'stale' });
  for (const change of [value => { value.sourceRevision = null; }, value => { value.sourceRange.start = -1; },
    value => { value.sourceRange.end = source.length + 1; }, value => { value.sourceRange.start = 1.5; },
    value => { value.sourceRange.end = value.sourceRange.start - 1; }, value => { value.sourceRange.encoding = 'utf-8'; },
    value => { value.sourceRange.exact = 'true'; }, value => { value.sourceRange.start = source.indexOf('😀') + 1; },
    value => { value.sourceRange.start = source.indexOf('\r\n') + 1; }]) {
    const altered = structuredClone(valid); change(altered);
    assert.deepEqual(sourceLocationSelection(source, altered, digest(source)), { status: 'unavailable' });
  }
  for (const range of [{ ...valid.sourceRange, exact: false }, { ...valid.sourceRange, propertyPath: '/actors/0' }]) {
    assert.deepEqual(sourceLocationSelection(source, { ...valid, sourceRange: range }, digest(source)), { status: 'approximate' });
  }
});

test('the actual editor source entry opens and selects the observed field without writing or changing line endings', async () => {
  const h = await harness(), info = location();
  opened(await h.runtime.openBuildSource(info.sourcePath, info));
  assert.equal(h.state.isEditing, true); assert.equal(h.state.editInputMode, 'source');
  assert.equal(selected(h), '160'); assert.equal(h.source.value, normalize(source));
  assert.equal(h.runtime.getSourceEditorContent(), source); assert.equal(h.doc._sourceCachedText, source);
  assert.equal(h.state.editHasUnsavedChanges, false); assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.reads.length, 1); assert.equal(h.writes.length, 0);
  assert.match(h.element('docEditStatus').textContent, /已定位来源字段.*\/actors\/0\/speed/);
});

test('uncached source navigation performs one owned read instead of starting a competing automatic preload', async () => {
  const h = await harness(); delete h.doc._sourceCachedText;
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, location()));
  assert.equal(h.reads.length, 1); assert.equal(selected(h), '160');
  assert.equal(h.state.isLoadingSource, false); assert.equal(h.writes.length, 0);
});

test('deferred editor focus runs once and cannot steal focus after navigation, mode changes or dirty edits', async () => {
  const h = await harness(), result = await h.runtime.openBuildSource(h.doc.sourcePath, location());
  h.source.setSelectionRange(0, 0);
  h.source.focus = () => { h.source.focused = true; h.source.setSelectionRange(0, 0); };
  h.source.focused = false;
  assert.equal(result.focus(), true); assert.equal(h.source.focused, true);
  assert.equal(selected(h), '160', 'restore the verified selection after native focus restoration collapses it');
  h.source.focused = false; assert.equal(result.focus(), false); assert.equal(h.source.focused, false);
  for (const interruption of ['mode', 'legacy', 'newer', 'dirty', 'changed-value', 'changed-cache']) {
    const current = await harness(), pending = await current.runtime.openBuildSource(current.doc.sourcePath, location());
    if (interruption === 'mode') current.runtime.setMode('browse');
    else if (interruption === 'legacy') await current.runtime.openBuildSource(current.doc.sourcePath);
    else if (interruption === 'newer') await current.runtime.openBuildSource(current.doc.sourcePath, location(source, current.doc.sourcePath, '[10, 20]', '/actors/0/position'));
    else if (interruption === 'dirty') { current.source.value += 'dirty'; current.runtime.refreshEditSessionDirtyState(); }
    else if (interruption === 'changed-value') current.source.value += 'modified without an input event';
    else current.doc._sourceCachedText = 'new cache from another reader';
    current.source.focused = false;
    assert.equal(pending.focus(), false, interruption); assert.equal(current.source.focused, false, interruption);
  }
});

test('stale and approximate source locations open current text without selecting the old or nearest range', async () => {
  const changed = source.replace('160', '240').replace('旅人', '改变了的旅人'), stale = await harness({ read: () => ({ content: changed, version: '3' }) });
  opened(await stale.runtime.openBuildSource(location().sourcePath, location()));
  assert.equal(stale.source.value, normalize(changed)); assert.equal(selected(stale), '');
  assert.match(stale.element('docEditStatus').textContent, /原文已变化/); assert.equal(stale.state.editHasUnsavedChanges, false);
  const h = await harness(), missing = location(); missing.sourceRange = { ...missing.sourceRange, start: 1, end: source.length - 2, propertyPath: '', exact: false };
  opened(await h.runtime.openBuildSource(missing.sourcePath, missing));
  assert.equal(selected(h), ''); assert.match(h.element('docEditStatus').textContent, /未选择近似范围/);
  assert.equal(h.writes.length + stale.writes.length, 0);
});

test('same-document unsaved text and cursor survive source navigation, while declined cross-document navigation stays put', async () => {
  const h = await harness(), other = h.addDoc(); h.begin(source, 'baseline');
  h.source.value = normalize(source).replace('160', '999'); h.runtime.refreshEditSessionDirtyState(); h.source.setSelectionRange(7, 11);
  const draft = h.source.value;
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, location()), true);
  assert.equal(h.source.value, draft); assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [7, 11]);
  assert.match(h.element('docEditStatus').textContent, /已保留内容和光标/); assert.equal(h.reads.length, 0);
  assert.equal(await h.runtime.openBuildSource(other.sourcePath, location(source, other.sourcePath)), false);
  assert.equal(h.state.activePath, h.doc.path); assert.equal(h.source.value, draft); assert.equal(h.reads.length, 0);
});

test('a late source read cannot update another document or release its active navigation busy state', async () => {
  const calls = [], h = await harness({ read: input => { const wait = deferred(); calls.push({ ...wait, input }); return wait.promise; } });
  const other = h.addDoc(), infoA = location(), rawB = source.replace('160', '320'), infoB = location(rawB, other.sourcePath, '320');
  const first = h.runtime.openBuildSource(infoA.sourcePath, infoA), second = h.runtime.openBuildSource(infoB.sourcePath, infoB);
  assert.equal(calls.length, 2); assert.equal(h.state.isLoadingSource, true);
  calls[0].resolve({ content: source, version: '1' }); assert.equal(await first, false);
  assert.equal(h.state.activePath, other.path); assert.equal(h.state.isLoadingSource, true);
  assert.equal(h.doc._sourceCachedText, 'old cached text');
  calls[1].resolve({ content: rawB, version: '2' }); opened(await second);
  assert.equal(selected(h), '320'); assert.equal(h.state.isLoadingSource, false); assert.equal(other._sourceVersion, '2');
});

test('the newest source request wins even when two locations target the same document', async () => {
  const calls = [], h = await harness({ read: () => { const wait = deferred(); calls.push(wait); return wait.promise; } });
  const first = h.runtime.openBuildSource(h.doc.sourcePath, location());
  const title = location(source, h.doc.sourcePath, '"旅人😀"', '/title'), second = h.runtime.openBuildSource(h.doc.sourcePath, title);
  calls[0].resolve({ content: source, version: '1' }); assert.equal(await first, false); assert.equal(h.state.isLoadingSource, true);
  calls[1].resolve({ content: source, version: '2' }); opened(await second);
  assert.equal(selected(h), '"旅人😀"'); assert.equal(h.doc._sourceVersion, '2');
});

test('a late revision digest cannot overwrite a newly selected location', async () => {
  const hash = deferred(); let hashes = 0;
  const h = await harness({ crypto: { subtle: { digest: (...args) => ++hashes === 1 ? hash.promise : webcrypto.subtle.digest(...args) } } });
  const first = h.runtime.openBuildSource(h.doc.sourcePath, location()); await flush(); assert.equal(hashes, 1);
  const title = location(source, h.doc.sourcePath, '"旅人😀"', '/title');
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, title)); assert.equal(selected(h), '"旅人😀"');
  hash.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(source)));
  assert.equal(await first, false); assert.equal(selected(h), '"旅人😀"'); assert.equal(h.state.isLoadingSource, false);
});

test('source read and revision digest errors release only their own loading state without changing source or draft', async () => {
  for (const failure of ['read', 'digest']) {
    const h = await harness(failure === 'read' ? { read: () => { throw new Error('read failed'); } }
      : { crypto: { subtle: { digest: async () => { throw new Error('digest failed'); } } } });
    assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, location()), true);
    assert.equal(h.state.isLoadingSource, false); assert.equal(h.state.isEditing, false);
    assert.equal(h.doc._sourceCachedText, 'old cached text'); assert.equal(h.writes.length, 0);
    assert.match(h.element('docEditStatus').textContent, /无法精确定位/);
  }
  const oldHash = deferred(); let hashes = 0;
  const h = await harness({ crypto: { subtle: { digest: (...args) => ++hashes === 1 ? oldHash.promise : webcrypto.subtle.digest(...args) } } });
  const first = h.runtime.openBuildSource(h.doc.sourcePath, location()); await flush();
  const title = location(source, h.doc.sourcePath, '"旅人😀"', '/title');
  await h.runtime.openBuildSource(h.doc.sourcePath, title);
  const status = h.element('docEditStatus').textContent;
  oldHash.reject(new Error('late digest failure'));
  assert.equal(await first, false); assert.equal(selected(h), '"旅人😀"');
  assert.equal(h.element('docEditStatus').textContent, status); assert.equal(h.state.isLoadingSource, false);
});

test('a mode change or a newer legacy link cancels pending precise selection', async () => {
  for (const interruption of ['mode', 'legacy']) {
    const read = deferred(), h = await harness({ read: () => read.promise });
    const pending = h.runtime.openBuildSource(h.doc.sourcePath, location());
    if (interruption === 'mode') h.runtime.setMode('browse');
    else assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, { sourcePath: h.doc.sourcePath }), true);
    const text = h.source.value;
    read.resolve({ content: source, version: '2' });
    assert.equal(await pending, false); assert.equal(h.source.value, text); assert.equal(h.state.isEditing, false);
    assert.equal(h.state.isLoadingSource, false); assert.equal(h.doc._sourceCachedText, 'old cached text');
    assert.equal(h.writes.length, 0);
  }
});

test('navigation checks catalog identity and newly dirty text after asynchronous reads', async () => {
  for (const replace of [false, true]) {
    const read = deferred(), h = await harness({ read: () => read.promise });
    const pending = h.runtime.openBuildSource(h.doc.sourcePath, location());
    if (replace) { h.state.docs = [{ ...h.doc, _sourceCachedText: 'replacement catalog content' }]; h.runtime.rebuildDocPathCaches(h.state.docs); }
    else { h.begin(source); h.source.value = 'draft created during read'; h.runtime.refreshEditSessionDirtyState(); }
    read.resolve({ content: source, version: 'late' });
    assert.equal(await pending, !replace);
    if (replace) assert.equal(h.state.docs[0]._sourceCachedText, 'replacement catalog content');
    else { assert.equal(h.source.value, 'draft created during read'); assert.equal(h.state.editHasUnsavedChanges, true); }
    assert.equal(h.state.isLoadingSource, false); assert.equal(h.writes.length, 0);
  }
});

test('legacy links retain document navigation and malformed locations never select another file', async () => {
  const h = await harness();
  assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, { sourcePath: h.doc.sourcePath, propertyPath: '/actors/0/speed' }), true);
  assert.equal(h.state.isEditing, false); assert.equal(h.reads.length, 0);
  const wrong = { ...location(), sourcePath: 'documents/other.json' };
  assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, wrong), true);
  assert.equal(h.state.isEditing, false); assert.equal(h.reads.length, 0);
  await assert.rejects(h.runtime.openBuildSource('documents/missing.json', location()), /unavailable/);
});

test('ambiguous catalog paths cannot redirect legacy or precise links to another source', async () => {
  const h = await harness(), other = h.addDoc();
  h.state.docs.push({ ...other, sourcePath: 'documents/scenes/wrong.json' });
  h.runtime.rebuildDocPathCaches(h.state.docs);
  h.begin(source, digest(source)); h.source.setSelectionRange(2, 5);
  for (const target of [null, location(source, other.sourcePath)]) {
    assert.equal(await h.runtime.openBuildSource(other.sourcePath, target), false);
    assert.equal(h.state.activePath, h.doc.path); assert.equal(h.state.activeEditSource, h.doc.sourcePath);
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [2, 5]);
  }
  assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
});

test('source navigation messages and scene declaration links have English and Japanese translations', () => {
  for (const key of ['已打开文档，但无法精确定位来源。请刷新构建或场景预览后重试。',
    '当前文档有未保存草稿，已保留内容和光标；请保存或取消修改后再定位来源。', '已定位来源字段：{0}',
    '原文已变化，已打开当前文档；请刷新构建或场景预览后重新定位。', '该字段没有独立的原文位置，已打开来源文档，未选择近似范围。', '打开场景声明']) {
    assert.ok(en[key], `English: ${key}`); assert.ok(ja[key], `Japanese: ${key}`);
  }
});

test('scene preview captures exact unsaved text and the original baseline without reading or saving', async () => {
  const h = await harness(); h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath;
  const draft = source.replace('160', '2.5e2');
  h.source.value = normalize(draft); h.runtime.refreshEditSessionDirtyState();
  const result = await h.runtime.getScenePreviewDraft(h.doc.sourcePath);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { sourcePath: h.doc.sourcePath, baseSourceRevision: digest(source), content: draft });
  assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
  assert.equal(await h.runtime.getScenePreviewDraft('documents/scenes/other.json'), null);
  h.state.isCreating = true; assert.equal(await h.runtime.getScenePreviewDraft(h.doc.sourcePath), null);
  h.state.isCreating = false; h.source.value = normalize(source); h.runtime.refreshEditSessionDirtyState();
  assert.equal(await h.runtime.getScenePreviewDraft(h.doc.sourcePath), null);
});

test('scene draft capture rejects changed content or a mismatched recovery baseline during asynchronous hashing', async () => {
  const pending = deferred();
  const h = await harness({ crypto: { subtle: { digest: () => pending.promise } } });
  h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath; h.source.value = normalize(source.replace('160', '250')); h.runtime.refreshEditSessionDirtyState();
  const request = h.runtime.getScenePreviewDraft(h.doc.sourcePath);
  h.source.value += ' '; h.runtime.refreshEditSessionDirtyState();
  pending.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(source)));
  assert.equal(await request, null);
  const other = await harness(); other.begin(source, digest('different baseline')); other.state.activeEditSource = other.doc.sourcePath;
  other.source.value += ' '; other.runtime.refreshEditSessionDirtyState();
  assert.equal(await other.runtime.getScenePreviewDraft(other.doc.sourcePath), null);
});

test('draft source navigation selects current unsaved Unicode/CRLF text and restores focus without disk reads', async () => {
  const h = await harness(); h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath;
  const draft = source.replace('旅人😀', '草稿😀🌿').replace('160', '250');
  h.source.value = normalize(draft); h.runtime.refreshEditSessionDirtyState();
  const info = { ...location(draft, h.doc.sourcePath, '250'), previewDraft: true };
  let current = true;
  const opened = await h.runtime.openBuildSource(h.doc.sourcePath, info, { isCurrent: () => current });
  assert.equal(selected(h), '250'); assert.equal(h.runtime.getSourceEditorContent(), draft);
  current = false; // The preview closes normally after the editor accepts the location.
  h.source.setSelectionRange(0, 0); assert.equal(opened.focus(), true); assert.equal(selected(h), '250');
  assert.equal(opened.focus(), false); assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
  assert.match(h.element('docEditStatus').textContent, /已定位草稿字段/);
});

test('stale, approximate or missing draft ranges keep both text and caret; foreign draft navigation never selects a document', async () => {
  const h = await harness(); h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath;
  const draft = source.replace('160', '250'); h.source.value = normalize(draft); h.runtime.refreshEditSessionDirtyState();
  const exact = location(draft, h.doc.sourcePath, '250');
  const cases = [location(source), { ...exact, sourceRange: { ...exact.sourceRange, exact: false } }, { ...exact, sourceRange: undefined }];
  for (const info of cases) {
    h.source.setSelectionRange(2, 5);
    assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, { ...info, previewDraft: true }), true);
    assert.equal(h.source.selectionStart, 2); assert.equal(h.source.selectionEnd, 5);
    assert.equal(h.runtime.getSourceEditorContent(), draft);
  }
  const other = h.addDoc();
  assert.equal(await h.runtime.openBuildSource(other.sourcePath, { ...exact, sourcePath: other.sourcePath, previewDraft: true }), false);
  assert.equal(h.state.activePath, h.doc.path); assert.equal(h.state.editHasUnsavedChanges, true);
  assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
});

test('draft source hash and deferred focus cannot overwrite or steal focus from newer edits', async () => {
  for (const phase of ['hash', 'focus']) {
    const pending = deferred();
    const h = await harness(phase === 'hash' ? { crypto: { subtle: { digest: () => pending.promise } } } : {});
    h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath; const draft = source.replace('160', '250');
    h.source.value = normalize(draft); h.runtime.refreshEditSessionDirtyState();
    const request = h.runtime.openBuildSource(h.doc.sourcePath, { ...location(draft, h.doc.sourcePath, '250'), previewDraft: true });
    const opened = phase === 'focus' ? await request : null;
    h.source.value += ' '; h.runtime.refreshEditSessionDirtyState(); h.source.setSelectionRange(1, 1);
    if (phase === 'hash') {
      pending.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(draft)));
      assert.equal(await request, false);
    } else assert.equal(opened.focus(), false);
    assert.equal(h.source.selectionStart, 1); assert.equal(h.source.selectionEnd, 1);
    assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
  }
});

for (const reason of ['caller cancellation', 'user interaction']) {
  test(`draft navigation respects ${reason} while hashing unchanged text`, async () => {
    const hash = deferred(), draft = source.replace('160', '250');
    const h = await harness({ crypto: { subtle: { digest: () => hash.promise } } });
    h.begin(source, digest(source)); h.source.value = normalize(draft); h.runtime.refreshEditSessionDirtyState();
    const target = { ...location(draft, h.doc.sourcePath, '250'), previewDraft: true };
    let current = true;
    h.source.setSelectionRange(4, 9); h.source.scrollTop = 31;
    const pending = h.runtime.openBuildSource(h.doc.sourcePath, target, { isCurrent: () => current });
    if (reason === 'caller cancellation') current = false;
    else h.runtime.markSourceInteraction();
    hash.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(draft)));
    assert.equal(await pending, false);
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [4, 9]); assert.equal(h.source.scrollTop, 31);
    assert.equal(h.runtime.getSourceEditorContent(), draft); assert.equal(h.state.editHasUnsavedChanges, true);
    assert.equal(h.reads.length, 0); assert.equal(h.writes.length, 0);
  });
}

test('unchanged editor UI refreshes do not invalidate a pending draft hash or its later focus', async () => {
  const pending = deferred(); const h = await harness({ crypto: { subtle: { digest: () => pending.promise } } });
  h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath;
  h.source.value = normalize(source.replace('160', '250')); h.runtime.refreshEditSessionDirtyState();
  const request = h.runtime.getScenePreviewDraft(h.doc.sourcePath);
  h.runtime.updateEditUnsavedUi(); h.runtime.updateEditUnsavedUi();
  pending.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(source)));
  assert.equal((await request).content, source.replace('160', '250'));
  const current = await harness(); current.begin(source, digest(source)); current.state.activeEditSource = current.doc.sourcePath;
  const draft = source.replace('160', '250'); current.source.value = normalize(draft); current.runtime.refreshEditSessionDirtyState();
  const result = await current.runtime.openBuildSource(current.doc.sourcePath, { ...location(draft, current.doc.sourcePath, '250'), previewDraft: true });
  current.runtime.updateEditUnsavedUi(); assert.equal(result.focus(), true); assert.equal(selected(current), '250');
});

test('created behavior source navigation pins bytes and enters the source editor with a deferred focus receipt', async () => {
  const h = await harness({crypto:webcrypto}), result = await h.runtime.openAuthorSource(h.doc.sourcePath,{sourceRevision:digest(source)});
  opened(result); assert.equal(h.state.isEditing,true); assert.equal(h.state.editInputMode,'source');
  assert.equal(h.runtime.getSourceEditorContent(),source); assert.equal(h.state.editHasUnsavedChanges,false); assert.equal(h.reads.length,1); assert.equal(h.writes.length,0);
  assert.equal(result.focus(),true); assert.equal(result.focus(),false); assert.match(h.element('docEditStatus').textContent,/已打开行为原文/);
});
test('author navigation refuses stale bytes, failed reads, dirty drafts and busy host state',async()=>{
 for(const mode of ['stale','failed','dirty','busy','invalid']){
  const h=await harness({crypto:webcrypto,read:()=>mode==='failed'?{error:'unavailable'}:{content:source,version:'2'}});
  if(mode==='dirty'){h.begin(source,'baseline');h.source.value+='draft';h.runtime.refreshEditSessionDirtyState();}
  if(mode==='busy')h.state.isSaving=true;
  const result=await h.runtime.openAuthorSource(h.doc.sourcePath,{sourceRevision:mode==='invalid'?'bad':digest(mode==='stale'?'different':source)});
  assert.equal(result,false,mode);assert.equal(h.writes.length,0);if(mode==='dirty')assert.match(h.source.value,/draft$/);
 }
});
test('late author navigation cannot activate after its owning dialog closes or a newer document wins',async()=>{
 for(const mode of ['closed','navigate','dirty']){
  const waiting=deferred(),h=await harness({crypto:webcrypto,read:()=>waiting.promise});let current=true;
  const pending=h.runtime.openAuthorSource(h.doc.sourcePath,{sourceRevision:digest(source),isCurrent:()=>current});
  if(mode==='closed')current=false;
  if(mode==='navigate')await h.runtime.openBuildSource(h.addDoc().sourcePath);
  if(mode==='dirty'){h.begin(source,'baseline');h.source.value+='draft';h.runtime.refreshEditSessionDirtyState();}
  waiting.resolve({content:source,version:'2'});assert.equal(await pending,false,mode);assert.equal(h.writes.length,0);if(mode==='dirty')assert.match(h.source.value,/draft$/);
 }
});

test('created author source focus receipt is not consumed while a nested dialog still makes the editor inert',async()=>{
 const h=await harness({crypto:webcrypto}),result=await h.runtime.openAuthorSource(h.doc.sourcePath,{sourceRevision:digest(source)});
 const original=h.runtime.document.querySelector;h.runtime.document.querySelector=selector=>selector==='dialog[open]'?{}:original?.(selector);
 assert.equal(result.focus(),false);h.runtime.document.querySelector=original;assert.equal(result.focus(),true);assert.equal(result.focus(),false);
});

test('created author source transfers focus ownership after its initiating dialog closes normally', async () => {
  const h = await harness(); let dialogOpen = true, focuses = 0;
  h.source.focus = () => { focuses++; h.source.setSelectionRange(0, 0); };
  // The build host supplies dialog.open as part of isCurrent while source is
  // loading, then closes that dialog before invoking the returned focus receipt.
  const receipt = await h.runtime.openAuthorSource(h.doc.sourcePath, {
    sourceRevision: digest(source), isCurrent: () => dialogOpen,
  });
  opened(receipt); assert.equal(focuses, 0);
  const token = h.runtime.sourceEditorContext().sourceToken;
  dialogOpen = false;
  assert.equal(receipt.focus(), true);
  assert.equal(focuses, 1); assert.equal(receipt.focus(), false);
  assert.equal(h.runtime.sourceEditorContext().sourceToken, token);
  assert.equal(h.runtime.getSourceEditorContent(), source); assert.equal(h.writes.length, 0);
});

async function diagnosticHarness(options) {
  const h = await harness(options), snapshots = [];
  h.runtime.__captureDiagnostic = value => { snapshots.push(createSourceDiagnosticSnapshot(value)); };
  vm.runInContext('sourceDiagnosticController = { refresh() {}, show(value) { __captureDiagnostic(value); } };', h.runtime);
  return { ...h, snapshots };
}
const diagnosticContext = () => ({ diagnostic: { code: 'build_actor_value', severity: 'warning',
  messageKey: '角色字段的值不符合要求，请检查标出的位置。', detail: '原始细节 <img src=x onerror=bad()> 😀' } });

test('saved and draft focus receipts cannot apply old selection after a synchronous focus listener changes ownership', async () => {
  for (const draft of [false, true]) {
    for (const change of ['document', 'text', 'mode', 'busy', 'interaction', 'modal']) {
      const h = await harness();
      if (draft) { h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath; }
      const receipt = await h.runtime.openBuildSource(h.doc.sourcePath, { ...location(), ...(draft ? { previewDraft: true } : {}) });
      let oldSelectionWrites = 0;
      h.source.focus = () => {
        h.source.selectionStart = 2; h.source.selectionEnd = 5; h.source.scrollTop = 147;
        if (change === 'document') h.state.activePath = 'other/document';
        if (change === 'text') h.source.value += 'replacement';
        if (change === 'mode') h.state.editInputMode = 'fields';
        if (change === 'busy') h.state.isSaving = true;
        if (change === 'interaction') h.runtime.markSourceInteraction();
        if (change === 'modal') h.runtime.document.querySelector = () => ({});
      };
      h.source.setSelectionRange = () => { oldSelectionWrites++; };
      assert.equal(receipt.focus(), false, `${draft}:${change}`);
      assert.equal(oldSelectionWrites, 0); assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [2, 5]);
      assert.equal(h.source.scrollTop, 147); assert.equal(h.writes.length, 0);
    }
  }
});

test('new user interaction prevents deferred saved and draft navigation from replacing a newer caret', async () => {
  for (const draft of [false, true]) {
    const h = await harness();
    if (draft) { h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath; }
    const receipt = await h.runtime.openBuildSource(h.doc.sourcePath, { ...location(), ...(draft ? { previewDraft: true } : {}) });
    h.source.setSelectionRange(4, 9); h.source.scrollTop = 31; h.source.focused = false;
    h.runtime.markSourceInteraction();
    assert.equal(receipt.focus(), false); assert.equal(h.source.focused, false);
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [4, 9]); assert.equal(h.source.scrollTop, 31);
    assert.equal(h.writes.length, 0);
  }
});

test('busy and modal gates defer focus without consuming the current source receipt', async () => {
  for (const draft of [false, true]) {
    const h = await harness();
    if (draft) { h.begin(source, digest(source)); h.state.activeEditSource = h.doc.sourcePath; }
    const receipt = await h.runtime.openBuildSource(h.doc.sourcePath, { ...location(), ...(draft ? { previewDraft: true } : {}) });
    h.source.setSelectionRange(1, 1); h.source.focused = false; h.state.isSaving = true;
    assert.equal(receipt.focus(), false); assert.equal(h.source.focused, false);
    h.state.isSaving = false; h.runtime.document.querySelector = () => ({});
    assert.equal(receipt.focus(), false); assert.equal(h.source.focused, false);
    h.runtime.document.querySelector = () => null;
    assert.equal(receipt.focus(), true); assert.equal(selected(h), '160'); assert.equal(receipt.focus(), false);
    assert.equal(h.writes.length, 0);
  }
});

test('only explicit diagnostic navigation binds a normalized snapshot after owned source verification', async () => {
  const h = await diagnosticHarness(), context = diagnosticContext();
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, location()));
  assert.equal(h.snapshots.length, 0, 'scene and legacy source links do not fabricate diagnostics');
  const beforeWrites = h.writes.length;
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, location(), context));
  assert.equal(h.snapshots.length, 1);
  const result = h.snapshots[0], expected = sourceLocationSelection(source, location(), digest(source));
  assert.deepEqual(result, { sourcePath: h.doc.sourcePath, propertyPath: '/actors/0/speed',
    sourceRevision: digest(source), ...context.diagnostic, status: 'exact', range: { start: expected.start, end: expected.end } });
  assert.equal(h.source.value.slice(result.range.start, result.range.end), '160');
  assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.range));
  assert.equal(h.runtime.getSourceEditorContent(), source); assert.equal(h.state.editHasUnsavedChanges, false);
  assert.equal(h.writes.length, beforeWrites);
});

test('source navigation snapshots the requested field and nested range before reading', async () => {
  const read = deferred(), h = await diagnosticHarness({ read: () => read.promise });
  const target = location(), replacement = location(source, h.doc.sourcePath, '"旅人😀"', '/title');
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, target, diagnosticContext());
  target.propertyPath = replacement.propertyPath;
  Object.assign(target.sourceRange, replacement.sourceRange);
  read.resolve({ content: source, version: '2' });
  opened(await pending);
  assert.equal(selected(h), '160'); assert.equal(h.snapshots[0].propertyPath, '/actors/0/speed');
  assert.equal(h.reads.length, 1); assert.equal(h.writes.length, 0);
});

test('stale approximate and unavailable diagnostics keep their explicit state without an exact range', async () => {
  for (const status of ['stale', 'approximate', 'unavailable']) {
    const content = status === 'stale' ? source.replace('160', '240') : source;
    const h = await diagnosticHarness({ read: () => ({ content, version: '3' }) }), info = location();
    if (status === 'approximate') info.sourceRange.exact = false;
    if (status === 'unavailable') info.sourceRange.start = -1;
    opened(await h.runtime.openBuildSource(h.doc.sourcePath, info, diagnosticContext()));
    assert.equal(h.snapshots.length, 1); assert.equal(h.snapshots[0].status, status);
    assert.equal(Object.hasOwn(h.snapshots[0], 'range'), false); assert.equal(selected(h), '');
    assert.equal(h.source.value, normalize(content)); assert.equal(h.state.editHasUnsavedChanges, false); assert.equal(h.writes.length, 0);
  }
});

test('failed reads and protected drafts cannot bind diagnostic context', async () => {
  for (const failure of ['read', 'digest', 'dirty', 'busy']) {
    const h = await diagnosticHarness(failure === 'read' ? { read: () => { throw Error('missing'); } }
      : failure === 'digest' ? { crypto: { subtle: { digest: async () => { throw Error('failed'); } } } } : {});
    if (failure === 'dirty') { h.begin(source, digest(source)); h.source.value += 'draft'; h.runtime.refreshEditSessionDirtyState(); }
    if (failure === 'busy') h.state.isSaving = true;
    const text = h.source.value;
    await h.runtime.openBuildSource(h.doc.sourcePath, location(), diagnosticContext());
    assert.equal(h.snapshots.length, 0, failure); assert.equal(h.writes.length, 0);
    if (failure === 'dirty') { assert.equal(h.source.value, text); assert.equal(h.state.editHasUnsavedChanges, true); }
    else { assert.equal(h.state.isEditing, false); assert.equal(h.doc._sourceCachedText, 'old cached text'); }
  }
});

test('late superseded reads cannot publish a diagnostic on the newly active document', async () => {
  const waiting = deferred(), h = await diagnosticHarness({ read: () => waiting.promise });
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location(), diagnosticContext());
  assert.equal(h.snapshots.length, 0);
  await h.runtime.openBuildSource(h.addDoc().sourcePath);
  waiting.resolve({ content: source, version: 'late' });
  assert.equal(await pending, false); assert.equal(h.snapshots.length, 0); assert.equal(h.writes.length, 0);
});

test('diagnostic activation defers all focus until its guarded receipt is used', async () => {
  const h = await diagnosticHarness(); let focuses = 0;
  h.source.focus = () => { focuses++; };
  const receipt = await h.runtime.openBuildSource(h.doc.sourcePath, location(), diagnosticContext());
  opened(receipt); assert.equal(focuses, 0); assert.equal(h.snapshots.length, 1); assert.equal(selected(h), '160');
  assert.equal(receipt.focus(), true); assert.equal(focuses, 1); assert.equal(h.writes.length, 0);
});

test('synchronous activation callbacks cannot bind or select an old diagnostic after source ownership changes', async () => {
  const h = await diagnosticHarness(), activate = h.runtime.activateSourceEditor;
  h.runtime.activateSourceEditor = (...args) => {
    activate(...args); h.state.activePath = 'other/document'; h.source.value = 'replacement source';
    h.source.setSelectionRange(2, 4); h.source.scrollTop = 119;
  };
  const result = await h.runtime.openBuildSource(h.doc.sourcePath, location(), diagnosticContext());
  assert.equal(result, false); assert.equal(h.snapshots.length, 0);
  assert.equal(h.source.value, 'replacement source'); assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [2, 4]);
  assert.equal(h.source.scrollTop, 119); assert.equal(h.writes.length, 0);
});

test('a diagnostic without source coordinates opens its text and binds only an unavailable location', async () => {
  const h = await diagnosticHarness();
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, { sourcePath: h.doc.sourcePath }, diagnosticContext()));
  assert.equal(h.reads.length, 1); assert.equal(h.snapshots.length, 1);
  assert.equal(h.snapshots[0].status, 'unavailable'); assert.equal(h.snapshots[0].propertyPath, '');
  assert.equal(h.snapshots[0].sourceRevision, ''); assert.equal(Object.hasOwn(h.snapshots[0], 'range'), false);
  assert.equal(selected(h), ''); assert.equal(h.source.value, normalize(source)); assert.equal(h.writes.length, 0);
});

test('problem result ownership is checked before navigation and again after source reads', async () => {
  const idle = await harness(); let current = false;
  assert.equal(await idle.runtime.openBuildSource(idle.doc.sourcePath, location(), { isCurrent: () => current }), false);
  assert.equal(idle.reads.length, 0);
  const read = deferred(), h = await harness({ read: () => read.promise }); current = true;
  h.begin(source, digest(source)); h.runtime.setEditorStatus('Previous source status');
  const before = h.doc._sourceCachedText;
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location(), { isCurrent: () => current });
  assert.equal(h.state.isLoadingSource, true);
  current = false; read.resolve({ content: source, version: 'obsolete-task' });
  assert.equal(await pending, false);
  assert.equal(h.doc._sourceCachedText, before); assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.element('docEditStatus').textContent, 'Previous source status');
  assert.equal(h.writes.length, 0);
});

test('a replaced problem result during revision hashing cannot activate its old source', async () => {
  const hash = deferred(); let current = true;
  const h = await harness({ crypto: { subtle: { digest: () => hash.promise } } });
  const before = h.doc._sourceCachedText;
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location(), { isCurrent: () => current });
  await flush(); current = false;
  hash.resolve(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(source)));
  assert.equal(await pending, false); assert.equal(h.doc._sourceCachedText, before);
  assert.equal(h.state.isLoadingSource, false); assert.equal(h.writes.length, 0);
});

test('completed problem navigation hands focus off after its dialog closes without retaining dialog ownership', async () => {
  const h = await harness(); let current = true;
  const result = await h.runtime.openBuildSource(h.doc.sourcePath, location(), { isCurrent: () => current });
  opened(result); current = false;
  h.source.setSelectionRange(0, 0); assert.equal(result.focus(), true); assert.equal(selected(h), '160');
  assert.equal(result.focus(), false); assert.equal(h.writes.length, 0);
});

test('stepping across documents preflights destination bytes, then selects the correct raw UTF-16 field in one read', async () => {
  const other = source.replace('160', '98765');
  const h = await harness({ read: async ({ pathValue }) => {
    const content = pathValue.endsWith('other.json') ? other : source;
    return { content, version: digest(content) };
  } });
  const doc = h.addDoc(), target = location(other, doc.sourcePath, '98765');
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, location()));
  const context = { stepCurrent: () => true, isCurrent: () => true };
  const result = await h.runtime.openBuildSource(doc.sourcePath, target, context);
  opened(result); result.focus();
  assert.equal(h.state.activePath, doc.path);
  assert.equal(h.runtime.getSourceEditorContent(), other);
  assert.equal(selected(h), '98765'); assert.equal(h.reads.length, 2);
  const title = location(other, doc.sourcePath, '"旅人😀"', '/title');
  opened(await h.runtime.openBuildSource(doc.sourcePath, title, context));
  assert.equal(selected(h), '"旅人😀"'); assert.equal(h.reads.length, 3);
  assert.equal(h.writes.length, 0); assert.equal(h.state.editHasUnsavedChanges, false);
});

test('a newer navigation supersedes a cross-file preflight even with both callers still active', async () => {
  const read = deferred(), h = await harness({ read: ({ pathValue }) => pathValue.endsWith('other.json')
    ? read.promise : { content: source, version: digest(source) } });
  const other = h.addDoc(), context = { stepCurrent: () => true, isCurrent: () => true };
  opened(await h.runtime.openBuildSource(h.doc.sourcePath, location()));
  const pending = h.runtime.openBuildSource(other.sourcePath, location(source, other.sourcePath), context);
  assert.equal(h.reads.length, 2);
  const title = location(source, h.doc.sourcePath, '"旅人😀"', '/title');
  const newer = await h.runtime.openBuildSource(h.doc.sourcePath, title);
  opened(newer); assert.equal(selected(h), '"旅人😀"');
  assert.equal(h.reads[1].signal.aborted, true);
  read.resolve({ content: source, version: digest(source) });
  assert.equal(await pending, false); assert.equal(h.state.activePath, h.doc.path);
  assert.equal(selected(h), '"旅人😀"'); assert.equal(newer.focus(), true);
  assert.equal(other._sourceCachedText, 'other cached text'); assert.equal(h.writes.length, 0);
});

test('late, externally changed or unavailable destinations leave the current file and caret untouched', async () => {
  for (const mode of ['stale', 'task', 'editor', 'draft', 'missing', 'interaction']) {
    const pause = deferred();
    const h = await harness({ read: async ({ pathValue }) => pathValue.endsWith('other.json')
      ? pause.promise : { content: source, version: digest(source) } });
    const doc = h.addDoc(), target = location(source, doc.sourcePath);
    opened(await h.runtime.openBuildSource(h.doc.sourcePath, location()));
    const context = { stepCurrent: () => true, isCurrent: () => true };
    const pending = h.runtime.openBuildSource(doc.sourcePath, target, context);
    assert.equal(h.state.activePath, h.doc.path);
    if (mode === 'task') context.isCurrent = () => false;
    if (mode === 'editor') context.stepCurrent = () => false;
    if (mode === 'interaction') h.runtime.markSourceInteraction();
    if (mode === 'draft') h.state.editHasUnsavedChanges = true;
    if (mode === 'missing') pause.reject(new Error('not found'));
    else pause.resolve({ content: mode === 'stale' ? source + '\n' : source, version: digest(source) });
    assert.equal(await pending, false, mode);
    assert.equal(h.state.activePath, h.doc.path);
    assert.equal(selected(h), '160'); assert.equal(doc._sourceCachedText, 'other cached text');
    assert.equal(h.runtime.getSourceEditorContent(), source); assert.equal(h.writes.length, 0);
  }
});

for (const phase of ['read', 'hash', 'draft', 'step']) {
  test('cancelling a pending ' + phase + ' releases the caller before the old result and preserves the active editor', async () => {
    const slow = deferred(), started = deferred();
    const hashing = phase === 'hash' || phase === 'draft';
    const h = await harness({
      read: () => {
        if (hashing) return { content: source, version: '1' };
        started.resolve();
        return slow.promise;
      },
      ...(hashing ? { crypto: { subtle: { digest() { started.resolve(); return slow.promise; } } } } : {}),
    });
    h.begin(source, digest(source));
    const token = h.runtime.sourceEditorContext().sourceToken;
    const path = phase === 'step' ? h.addDoc().sourcePath : h.doc.sourcePath;
    const pending = h.runtime.openBuildSource(path, { ...location(source, path), previewDraft: phase === 'draft' },
      phase === 'step' ? { stepCurrent: () => true } : null);
    await started.promise;
    h.source.setSelectionRange(4, 8);
    h.runtime.markSourceInteraction();
    const outcome = await Promise.race([pending, flush().then(() => 'still waiting')]);
    slow.reject(new Error('obsolete response'));
    await pending;
    await flush();
    assert.equal(outcome, false);
    assert.equal(h.runtime.sourceEditorContext().sourceToken, token);
    assert.equal(h.state.activePath, h.doc.path);
    assert.equal(h.runtime.getCurrentEditContent(), source);
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [4, 8]);
    assert.equal(h.state.isLoadingSource, false);
    assert.equal(h.writes.length, 0);
  });
}

test('a failed same-file lookup keeps the editor session until a verified replacement actually opens', async () => {
  const next = deferred();
  const h = await harness({ read: () => h.reads.length === 1 ? { ok: false } : next.promise });
  h.begin(source, digest(source));
  const token = () => h.runtime.sourceEditorContext().sourceToken;
  const initial = token();
  assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, location()), true);
  assert.equal(token(), initial);
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location());
  assert.equal(token(), initial);
  next.resolve({ content: source, version: digest(source) });
  const result = await pending;
  opened(result);
  assert.notEqual(token(), initial);
  assert.equal(result.focus(), true);
  assert.equal(selected(h), '160');
});

test('new user input cancels a pending saved-source read immediately and keeps the current selection', async () => {
  const read = deferred(), h = await harness({ read: () => read.promise });
  h.begin(source, digest(source)); h.runtime.setEditorStatus('Ready');
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location());
  h.source.setSelectionRange(3, 6); h.runtime.markSourceInteraction();
  assert.equal(h.reads[0].signal.aborted, true);
  assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.element('docEditStatus').textContent, 'Ready');
  read.resolve({ content: source, version: 'ignored' });
  assert.equal(await pending, false);
  assert.deepEqual([h.source.selectionStart, h.source.selectionEnd], [3, 6]);
  assert.equal(h.writes.length, 0);
});

test('a mismatched workspace retires pending navigation before it can load a reused source path', async () => {
  const read = deferred(), h = await harness({ read: () => read.promise });
  h.state.workspace = { ...h.state.workspace, id: 'original' };
  h.begin(source, digest(source));
  h.runtime.logRuntimeErrorOrMessage = () => {};
  h.runtime.loadDocIndexPayload = async () => ({ payload: { workspace: { id: 'other' }, docs: [h.doc] } });
  const pending = h.runtime.openBuildSource(h.doc.sourcePath, location());
  await assert.rejects(h.runtime.loadData({ throwOnError: true }), /目录不属于/);
  assert.ok(h.reads[0].signal.aborted);
  read.resolve({ content: 'wrong project', version: 'ignored' });
  assert.equal(await pending, false);
  assert.equal(await h.runtime.openBuildSource(h.doc.sourcePath, location()), false);
  assert.equal(h.runtime.getCurrentEditContent(), source);
  assert.equal(h.reads.length, 1);
  assert.equal(h.writes.length, 0);
});

test('an abort handler starting a third navigation keeps its destination', async () => {
  const read = deferred();
  let newest;
  const h = await harness({ read: ({ signal }) => {
    if (h.reads.length > 1) return { content: source, version: 'newest' };
    signal.addEventListener('abort', () => {
      newest = h.runtime.openBuildSource(h.doc.sourcePath, location(source, h.doc.sourcePath, '"旅人😀"', '/title'));
    });
    return read.promise;
  } });
  const other = h.addDoc();
  const first = h.runtime.openBuildSource(h.doc.sourcePath, location());
  const second = h.runtime.openBuildSource(other.sourcePath, location(source, other.sourcePath));
  read.resolve({ content: source, version: 'late' });
  assert.equal(await first, false);
  assert.equal(await second, false);
  opened(await newest);
  assert.equal(h.state.activePath, h.doc.path);
  assert.equal(selected(h), '"旅人😀"');
  assert.equal(h.reads.length, 2);
});

test('a source preload abort that navigates away cannot leave the editor busy', async () => {
  const pending = deferred();
  let newer;
  const h = await harness({ read: ({ signal }) => {
    signal.addEventListener('abort', () => { newer = h.runtime.openBuildSource(other.sourcePath); });
    return pending.promise;
  } });
  const other = h.addDoc();
  delete h.doc._sourceCachedText;
  const first = h.runtime.editorSource.preview(h.doc);
  const interrupted = h.runtime.openBuildSource(h.doc.sourcePath, location());
  pending.resolve({ content: source, version: 'obsolete' });
  assert.equal(await first, null);
  assert.equal(await interrupted, false);
  assert.equal(await newer, true);
  assert.equal(h.state.activePath, other.path);
  assert.equal(h.state.isLoadingSource, false);
  assert.equal(h.reads.length, 1);
});

for (const entry of ['author', 'build']) {
  test(entry + ' approval cannot invalidate a newer navigation started by the callback', async () => {
    const h = await harness(), other = h.addDoc();
    let newer;
    const isCurrent = () => {
      newer ??= h.runtime.openBuildSource(h.doc.sourcePath, location());
      return true;
    };
    const pending = entry === 'author'
      ? h.runtime.openAuthorSource(other.sourcePath, { sourceRevision: digest(source), isCurrent })
      : h.runtime.openBuildSource(other.sourcePath, location(source, other.sourcePath), { isCurrent });
    assert.equal(await pending, false);
    opened(await newer);
    assert.equal(h.state.activePath, h.doc.path);
    assert.equal(selected(h), '160');
    assert.equal(h.reads.length, 1);
  });
}

test('draft and composition share only the verified baseline and can retry a failed hash', async () => {
  let attempts = 0;
  const h = await harness({ crypto: { subtle: { digest: (...args) => {
    if (++attempts === 1) return Promise.reject(Error('digest unavailable'));
    return webcrypto.subtle.digest(...args);
  } } } });
  h.begin(source, digest(source));
  const path = h.doc.sourcePath;
  assert.equal(await h.runtime.getScenePreviewDraft(path), null);
  await assert.rejects(h.runtime.getSceneCompositionSource(path), /digest unavailable/);
  assert.equal((await h.runtime.getSceneCompositionSource(path)).baseSourceRevision, digest(source));
  h.source.value += ' changed'; h.runtime.refreshEditSessionDirtyState();
  const draft = await h.runtime.getScenePreviewDraft(path);
  assert.equal(draft.content, h.runtime.getCurrentEditContent());
  assert.equal(draft.baseSourceRevision, digest(source));
  assert.equal(attempts, 2);
});
