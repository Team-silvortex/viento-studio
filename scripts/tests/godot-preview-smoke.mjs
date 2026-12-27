// Opt-in Linux integration. Only the disposable project below can be run.
// Requires a graphical display (or Xvfb), Godot 4, Chrome and the Rust VM.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { wait, viewer } from './helpers/source-browser.mjs';
import { editorSmokeHost } from './helpers/prepared-editor-runtime.mjs';
import { nativeProject, brokenScript, validScript } from './helpers/native-godot-project.mjs';

const editor = await editorSmokeHost();
const { startGodotPreviewServer } = await editor.service(new URL('../lib/godot-preview-server.mjs', import.meta.url));
const cleanup = [], errors = [];
async function smoke() {
  assert.equal(process.platform, 'linux');
  assert.ok(process.env.VIENTO_GODOT_BIN, 'Set VIENTO_GODOT_BIN to a trusted Godot 4 editor');
  const f = await nativeProject({ after: action => cleanup.push(action) });
  // This fixture exercises source repair and rerun without playing audio.
  // Keep window diagnostics strict even when CI has no physical sound device.
  await fs.appendFile(f.project, '\n[audio]\ndriver/driver="Dummy"\n');
  const entry = path.join(f.folder, 'main.tscn');
  const secondFile = 'scripts/follow.gd';
  const follow = 'extends Node\nfunc _ready():\n    var target = get_node_or_null("Missing")\n    print(target.get_parent())\n';
  const fix = '    print("FOLLOW_READY", target)';
  await f.write(secondFile, follow);
  await f.write('main.tscn', (await fs.readFile(entry, 'utf8'))
    .replace('load_steps=2', 'load_steps=3').replace('[node name=', '[ext_resource type="Script" path="res://scripts/follow.gd" id="2"]\n[node name=')
    + '[node name="Second" type="Node" parent="."]\nscript = ExtResource("2")\n');
  const app = await startGodotPreviewServer({ project: f.project, executable: process.env.VIENTO_GODOT_BIN, windowMs: 45000 });
  cleanup.push(() => app.close());
  const { click, ready, text, state, evaluate, call, reload } = await viewer(path.join(f.root, 'browser'), app.url, cleanup, errors, '#run');
  const result = async () => {
    await click('[data-tab=lese]');
    await click('#taskPreview');
    await ready('#taskPreview');
    return JSON.parse(await text('#taskResult'));
  };
  const run = async () => { await click('#run'); await click('#confirmRun'); };
  async function refresh() {
    const old = await text('#revision');
    await click('#refresh');
    await wait(async () => (await text('#revision')) !== old, 'a new source snapshot');
    await ready('#run');
    assert.ok(await evaluate("document.querySelector('#back').disabled && document.querySelector('#forward').disabled"));
  }
  assert.equal(await text('#title'), 'Twilight Station');
  assert.equal(await text('#path'), 'main.tscn');
  await click('[data-kind=scene]');
  await click('#code .reference');
  await ready('#findButton');
  assert.equal(await text('#path'), 'scripts/start.gd');
  await click('#back');
  await ready('#findButton');
  assert.equal(await text('#path'), 'main.tscn');
  assert.equal(await text('#fileCount'), '1');
  await click('#forward');
  await ready('#findButton');
  assert.equal(await text('#path'), 'scripts/start.gd');
  await click('#openConfig');
  await click('#findButton');
  await evaluate("document.querySelector('#query').value = 'run/main_scene'; document.querySelector('#query').dispatchEvent(new Event('input'))");
  assert.match(await text('#code .focus'), /main\.tscn/);
  await click('#hideFind');
  for (const [locale, label] of [['en', 'Run project'], ['ja', '実行'], ['zh-CN', '运行工程']]) {
    await click('#settingsBtn');
    await evaluate("document.querySelector('#languageSelect').value = " + JSON.stringify(locale)
      + "; document.querySelector('#languageSelect').dispatchEvent(new Event('change'))");
    await wait(async () => (await text('#run')).includes(label), locale);
    await click('#settingsDialog button');
    await call('Emulation.setDeviceMetricsOverride', { width: 760, height: 540, deviceScaleFactor: 1, mobile: false });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
  }
  await click('#run');
  await click('#trust [value=cancel]');
  await ready('#run');
  assert.ok(await evaluate("document.querySelector('#stop').hidden"));
  await click('#run');
  await f.write('scripts/start.gd', brokenScript);
  await click('#confirmRun');
  await state('failed');
  const changed = await result();
  assert.equal(changed.errorCode, 'godot_source_changed');
  assert.equal(changed.version, null);
  await refresh();
  const broken = await f.fingerprint();
  await run();
  await state('failed');
  await click('[data-tab=problems]');
  await click('button.problem');
  await ready('#code .focus');
  assert.equal(await text('#path'), 'scripts/start.gd');
  assert.match(await text('#code .focus'), /broken/);
  const first = await result();
  await click('#taskLogs');
  await ready('#taskLogs');
  assert.ok(await evaluate("document.querySelector('#taskPreview').getBoundingClientRect().top >= document.querySelector('#lese').getBoundingClientRect().top"));
  assert.equal(first.problem.sourcePath, 'scripts/start.gd');
  assert.equal(first.problem.line, 3);
  assert.equal(await f.fingerprint(), broken);

  const field = id => evaluate('document.getElementById(' + JSON.stringify(id) + ').value');
  const firstRevision = await text('#revision');
  await click('#startEdit');
  assert.equal(await field('sourceInput'), brokenScript);
  await evaluate("document.querySelector('#sourceInput').select()");
  // A CJK preedit must stay native and cannot be saved until committed.
  await call('Input.imeSetComposition', { text: '天气と雪', selectionStart: 4, selectionEnd: 4 });
  assert.ok(await evaluate("document.querySelector('#editHighlight').hidden && document.querySelector('#reviewEdit').disabled"));
  await call('Input.insertText', { text: '天气と雪' });
  await ready('#reviewEdit');
  assert.equal(await field('sourceInput'), '天气と雪');
  await evaluate("document.querySelector('#sourceInput').select()");
  await call('Input.insertText', { text: validScript });
  assert.match(await text('#editHighlight .keyword'), /extends/);
  assert.ok(await evaluate("!document.querySelector('#editHighlight button')"));
  await click('#mainScene');
  await ready('#startEdit');
  assert.ok(await evaluate("!document.querySelector('#discardDraft').open && document.querySelector('#editState').classList.contains('is-unsaved')"));
  await click('#draftTabs [data-path="scripts/start.gd"]');
  assert.equal(await field('sourceInput'), validScript);
  await click('#reviewEdit');
  await ready('#confirmRerun');
  assert.match(await text('#sourceBefore'), /var broken/);
  assert.match(await text('#sourceAfter'), /STATION_READY/);
  assert.equal(await f.fingerprint(), broken);
  await click('#editReview [value=back]');
  await click('#reviewEdit');
  await click('#confirmRerun');
  await wait(async () => await text('#revision') !== firstRevision, 'saved first repair');
  await state('failed');
  await wait(async () => await text('#path') === secondFile, 'automatic next diagnostic');
  await ready('#code .focus');
  assert.match(await text('#code .focus'), /target\.get_parent/);
  assert.equal(await fs.readFile(path.join(f.folder, 'scripts/start.gd'), 'utf8'), validScript);
  const followResult = await result();
  assert.equal(followResult.problem.sourcePath, secondFile);
  assert.equal(followResult.problem.line, 4);
  assert.notEqual(followResult.jobId, first.jobId);
  const interim = await f.fingerprint();
  await click('#proposeLine');
  assert.equal(await field('lineContent'), '    print(target.get_parent())');
  await evaluate("document.querySelector('#lineContent').select()");
  await call('Input.insertText', { text: fix });
  await click('#confirmLine');
  await ready('#sourceInput');
  const fixedFollow = follow.replace('    print(target.get_parent())', fix);
  assert.equal(await field('sourceInput'), fixedFollow);
  assert.equal(await f.fingerprint(), interim);
  await click('#reviewEdit');
  await click('#confirmRerun');
  await state('succeeded');
  assert.equal(await fs.readFile(path.join(f.folder, secondFile), 'utf8'), fixedFollow);
  const repaired = await f.fingerprint();
  await wait(async () => (await text('#logs')).includes('FOLLOW_READY'), 'second script output');
  await wait(async () => (await text('#logs')).includes('STATION_READY'), 'preview output');
  const second = await result();
  assert.equal(second.status, 'succeeded');
  assert.notEqual(first.snapshotId, second.snapshotId);
  assert.equal(second.problem, null);
  await click('#undoSave');
  await ready('#sourceInput');
  assert.equal(await field('sourceInput'), follow);
  await click('#stopEdit');
  await click('#discardConfirm');
  assert.equal(await f.fingerprint(), repaired);

  await f.write('scripts/start.gd', validScript.replace('    get_tree().quit()', '    print("WAITING")'));
  await refresh();
  const third = await f.fingerprint();
  await run();
  await wait(async () => (await text('#logs')).includes('WAITING'), 'live game', 60000);
  await reload('#stop');
  await click('#stop');
  await state('cancelled');
  const stopped = await result();
  assert.equal(stopped.status, 'cancelled');
  assert.notEqual(stopped.jobId, second.jobId);
  assert.equal(await f.fingerprint(), third);

  // A live game can keep a window open after a script error. Finish its
  // owned job before switching from a diagnostic to an editable draft.
  const startFile = 'scripts/start.gd';
  await f.write(startFile, validScript.replace('    get_tree().quit()', '    print("WAITING")\n    push_error("LATE_PROBLEM")'));
  const repairedLive = await f.fingerprint();
  await f.write(secondFile, follow);
  await refresh();
  await click('#mainScene');
  await run();
  await wait(async () => (await text('#logs')).includes('WAITING'), 'running with script error', 60000);
  await wait(async () => await text('#path') === secondFile, 'live diagnostic');
  await ready('#code .focus');
  await ready('#stop');
  await ready('#nextProblem');
  const cycle = async reverse => {
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key: 'F8', code: 'F8', windowsVirtualKeyCode: 119, modifiers: reverse ? 8 : 0 });
    }
    await ready('#code .focus');
  };
  await cycle(false);
  assert.equal(await text('#path'), startFile);
  assert.match(await text('#problems [aria-current=true] code'), /start\.gd:5$/);
  assert.equal((await result()).problem.sourcePath, startFile);
  await cycle(true);
  assert.equal(await text('#path'), secondFile);
  assert.match(await text('#problems [aria-current=true] code'), /follow\.gd:4$/);
  assert.equal((await result()).problem.sourcePath, secondFile);
  assert.equal(await text('#startEdit'), '停止并编辑');
  await click('#startEdit');
  await state('cancelled');
  await ready('#sourceInput');
  assert.equal(await field('sourceInput'), follow);
  assert.match(await text('#caret'), /4/);
  await evaluate("document.querySelector('#sourceInput').select()");
  await call('Input.insertText', { text: fixedFollow });
  await click('#nextProblem');
  await ready('#startEdit');
  assert.equal(await text('#path'), startFile);
  assert.ok(await evaluate("!document.querySelector('#discardDraft').open"));
  await click('#prevProblem');
  await ready('#sourceInput');
  assert.equal(await text('#path'), secondFile);
  assert.equal(await field('sourceInput'), fixedFollow);
  await click('#reviewEdit');
  await ready('#confirmSave');
  const external = follow.replace('print(target.get_parent())', 'print("EXTERNAL")');
  await f.write(secondFile, external);
  const outside = await f.fingerprint();
  await click('#confirmSave');
  await click('#compareSource');
  await ready('#confirmRebase');
  assert.match(await text('#sourceBefore'), /EXTERNAL/);
  assert.match(await text('#sourceAfter'), /FOLLOW_READY/);
  await click('#confirmRebase');
  await ready('#reviewEdit');
  assert.equal(await field('sourceInput'), fixedFollow);
  assert.equal(await f.fingerprint(), outside);
  await click('#reviewEdit');
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await f.fingerprint(), repairedLive);
  assert.ok(await evaluate("document.querySelector('#stop').hidden"));
  // Two broken scripts and one deliberate decoy. Search from the failed
  // run, stage a verified subset and check that a batch can undo as a set.
  const brokenStart = validScript.replace('print(', 'broken_call(') + '# broken_call\n';
  const brokenFollow = fixedFollow.replace('print(', 'broken_call(');
  await f.write(startFile, brokenStart);
  await f.write(secondFile, brokenFollow);
  await refresh();
  const beforeBatch = await f.fingerprint();
  await run();
  await state('failed');
  await ready('#code .focus');
  const keys = async (key, modifiers) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent',
      { type, key, modifiers, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
  };
  const fill = async (id, text) => {
    await ready('#' + id);
    await evaluate('document.getElementById(' + JSON.stringify(id) + ').select()');
    await call('Input.insertText', { text });
  };
  await keys('f', 10);
  await fill('searchText', 'broken_call');
  await fill('searchPath', '.gd');
  await click('#wholeWord');
  await click('#searchSubmit');
  await ready('[data-hit="2"]');
  assert.equal(await evaluate("document.querySelectorAll('.hit-row').length"), 3);
  await click('[data-hit="0"]');
  await ready('#sourceInput');
  assert.equal(await text('#path'), secondFile);
  const selection = "document.getElementById('sourceInput')";
  assert.equal(await evaluate(selection + '.value.slice(' + selection + '.selectionStart,' + selection + '.selectionEnd)'), 'broken_call');
  await click('#nextHit');
  await wait(async () => await text('#path') === startFile && await field('sourceInput') === brokenStart, 'second result');
  await click('.hit-row:last-child input');
  await fill('replacement', 'print');
  await click('#leseSelection');
  await ready('#reviewAll');
  await ready('#undoReplace');
  assert.equal(await f.fingerprint(), beforeBatch);
  assert.equal(await evaluate("document.querySelectorAll('.draft-tab.dirty').length"), 2);
  await click('#undoReplace');
  assert.equal(await evaluate("document.querySelectorAll('.draft-tab.dirty').length"), 0);
  await click('#searchSubmit');
  await ready('[data-hit="2"]');
  await click('.hit-row:last-child input');
  await click('#draftSelection');
  await ready('#reviewAll');
  await fill('searchText', 'print');
  await click('#searchSubmit');
  await ready('[data-hit="1"]');
  assert.ok(await evaluate("document.querySelector('#leseSelection').disabled"));
  await click('[data-hit="0"]');
  assert.equal(await field('sourceInput'), fixedFollow);
  await keys('s', 2);
  await ready('#confirmSave');
  assert.equal(await evaluate("document.querySelector('#confirmRerun').hidden"), true);
  await click('#editReview [value=back]');
  await keys('s', 10);
  await ready('#confirmRerun');
  assert.equal(await evaluate("document.querySelectorAll('#reviewFiles button').length"), 2);
  await click('#reviewFiles button:last-child');
  assert.match(await text('#sourceBefore'), /broken_call/);
  assert.match(await text('#sourceAfter'), /print/);
  assert.equal(await f.fingerprint(), beforeBatch);
  await click('#confirmRerun');
  await state('succeeded');
  await wait(async () => (await text('#logs')).includes('STATION_READY'), 'batch output');
  assert.equal(await fs.readFile(path.join(f.folder, startFile), 'utf8'), validScript + '# broken_call\n');
  assert.equal(await fs.readFile(path.join(f.folder, secondFile), 'utf8'), fixedFollow);
  const savedBatch = await f.fingerprint();
  await click('#undoSave');
  await ready('#reviewAll');
  assert.equal(await f.fingerprint(), savedBatch);
  await click('#refresh');
  await ready('#discardConfirm');
  assert.match(await text('#discardPath'), /follow\.gd/);
  assert.match(await text('#discardPath'), /start\.gd/);
  await click('#discardDraft [value=keep]');
  await click('#reviewAll');
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await f.fingerprint(), beforeBatch);

  // Keep an independent change in the background. A conflict on a later
  // line must bring that line into view before the first local change.
  await click('#showFiles');
  await click('.file[title="scripts/start.gd"]');
  await click('#startEdit');
  await fill('sourceInput', validScript + '# broken_call\n');
  await click('.file[title="scripts/follow.gd"]');
  await click('#startEdit');
  await fill('sourceInput', fixedFollow + '\n# draft');
  await click('#reviewAll');
  await ready('#confirmSave');
  await f.write(secondFile, brokenFollow + '\n# EXTERNAL_BATCH');
  const conflict = await f.fingerprint();
  await click('#confirmSave');
  await click('#compareSource');
  await ready('#confirmRebase');
  await ready('.disk-changed[aria-pressed=true]');
  assert.equal(await text('#reviewPath'), secondFile);
  assert.match(await text('#sourceBefore'), /EXTERNAL_BATCH/);
  await click('#previousChange');
  assert.match(await text('#sourceBefore'), /broken_call/);
  await click('#nextChange');
  await click('#confirmRebase');
  assert.equal(await f.fingerprint(), conflict);
  await click('#reviewEdit');
  await ready('#confirmSave');
  assert.ok(await evaluate("document.querySelector('#confirmRerun').hidden"));
  await click('#confirmSave');
  await wait(async () => await evaluate("document.querySelectorAll('.draft-tab.dirty').length === 1"), 'one remaining draft');
  await click('#draftTabs [data-path="scripts/start.gd"]');
  assert.equal(await field('sourceInput'), validScript + '# broken_call\n');
  assert.equal(await fs.readFile(path.join(f.folder, startFile), 'utf8'), brokenStart);
  assert.equal(await fs.readFile(path.join(f.folder, secondFile), 'utf8'), fixedFollow + '\n# draft');
  await click('#reviewEdit');
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await fs.readFile(path.join(f.folder, startFile), 'utf8'), validScript + '# broken_call\n');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ...await editor.verified(), browser: (await call('Browser.getVersion')).product, engine: second.version, fixtureAudioDriver: 'Dummy',
    stale: changed.errorCode, line: first.problem.line, nextLine: followResult.problem.line, nextFile: followResult.problem.sourcePath,
    rerun: second.status, afterReload: stopped.status, liveStopAndEdit: true, keyboardAndLeseAgree: true,
    externalChangeReviewed: true, onlyReviewedSaves: true, batchRerun: true,
    preservedDecoy: true, batchUndo: true, savedAndDraftSearch: true, leseSelectedReplace: true,
    partialSaveKeepsDraft: true, conflictFocused: true }));
}

try { await smoke(); }
finally {
  const failed = [];
  for (const clean of cleanup.reverse()) {
    try { await clean(); } catch (error) { failed.push(error); }
  }
  if (failed.length) throw new AggregateError(failed, 'Test cleanup failed');
}
