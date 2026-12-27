// Linux opt-in. Compare the actual World form and Lese console on two
// freshly restored copies of the same scene. A third copy checks conflict recovery.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { animationFixture, sceneId } from './helpers/world-animation-create-fixture.mjs';
import { createSceneAnimationCreationService } from '../lib/scene-animation-creation-service.mjs';
import { canonicalizeSourcePath } from '../../engine/editor-workspace.mjs';
import { sampleSceneAnimation } from '../../engine/scene-animation-core.mjs';

const output = await fs.mkdtemp(path.join(os.tmpdir(), 'animation-tracks-'));
const hash = data => createHash('sha256').update(data).digest('hex');
const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const report = { startedAt: new Date().toISOString(), ok: false, node: process.version, runs: [] };
console.log('Evidence', output);

async function exercise(route) {
  const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
  const log = { route, errors: [], posts: [], screenshots: [], layouts: {}, operations: [] };
  report.runs.push(log);
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-animation-'));
  cleanup.push(() => fs.rm(temp, { recursive: true, force: true }));
  let editor;
  try {
    const example = await animationFixture(fixture);
    const port = createSceneAnimationCreationService(example.root);
    const catalog = await port.inspect({ sceneObjectId: sceneId });
    assert.equal(catalog.status, 'empty');
    const [left, right] = catalog.targets;
    const settings = { durationSeconds: 2, loop: true, tracks: [
      { instanceId: left.instanceId, property: 'rotation2d', endValue: 360 },
      { instanceId: right.instanceId, property: 'offset2d', endValue: [0, -12] },
      { instanceId: right.instanceId, property: 'rotation2d', endValue: 360 },
    ] };
    editor = await openBuildEditor({ fixture, temporary: temp, author: example.root, output, report: log });
    const { call, click, ready, evaluate, authors, capture } = editor;
    const text = selector => evaluate(element(selector) + '.textContent');
    const value = selector => evaluate(element(selector) + '.value');
    const edit = async (selector, input, type = 'input') => {
      await ready(selector);
      await evaluate(`(() => { const field = ${element(selector)}; field.value = ${JSON.stringify(input)};
        field.dispatchEvent(new Event('${type}', { bubbles: true })); })()`);
      assert.equal(await value(selector), input);
    };
    const setLanguage = locale => evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(locale)})`);
    await ready('#worldBrowserBtn');
    await setLanguage('en');
    const prefix = route === 'lese' ? '#leselangControl' : '#sceneAnimationCreate';
    const fill = (field, v, type) => edit(prefix + field, v, type);
    const choose = (field, v) => fill(field, v, 'change');
    const press = field => click(prefix + field);
    const openWorld = async () => {
      await click('#worldBrowserBtn');
      await edit('#worldSearch', sceneId);
      await click('#worldObjects button.world-object');
      await ready('#worldObjectActions');
      if (await evaluate("document.querySelector('#worldObjectActionList').hidden")) await click('#worldObjectActions');
      await click('[data-author-command="animation.create"]');
    };
    const inspectLayout = async (target, save) => {
      for (const [language, width] of [['ja', 390], ['zh-CN', 390], ['en', 1280]]) {
        const height = width === 390 ? 844 : 920;
        await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await setLanguage(language);
        await evaluate(element(prefix + target) + '.scrollIntoView({ block: "center", behavior: "instant" })');
        const layout = await evaluate(`(() => {
          const d = ${element(prefix + 'Dialog')}, item = ${element(prefix + target)}, confirm = ${element(prefix + save)};
          const visible = el => {
            const box = el.getBoundingClientRect();
            return el.checkVisibility() && box.height > 0 && box.left >= 0 && box.top >= 0
              && box.right <= innerWidth && box.bottom <= innerHeight;
          };
          return { width: innerWidth, noOverflow: d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth
            && item.closest('div').scrollWidth <= item.closest('div').clientWidth,
            confirm: visible(confirm) && !confirm.disabled, target: visible(item),
            title: ${element(prefix + 'Title')}.textContent };
        })()`);
        log.layouts[language] = layout;
        await capture(route + '-' + language + '-' + width + '.png');
        assert.ok(layout.confirm && layout.noOverflow && layout.target, JSON.stringify(layout));
      }
    };
    const control = async () => {
      await click('#leselangControlBtn');
      await ready('#leselangControlRun');
      await edit('#leselangControlScope', 'animation-create', 'change');
      await ready('#leselangControlRun');
    };
    const load = async example => {
      await choose('Example', example);
      // Accept only the replacement of the disposable console's example.
      await Promise.all([press('LoadExample'), wait(async () => {
        try { await call('Page.handleJavaScriptDialog', { accept: true }); return true; } catch { return false; }
      }, 'load example')]);
    };
    const run = async args => {
      await fill('Arguments', JSON.stringify(args, null, 2));
      await press('Run');
      await ready(prefix + 'Run');
      assert.equal(await evaluate(element(prefix + 'Report') + '.hidden'), false, await text(prefix + 'Diagnostic'));
      const response = JSON.parse(await text(prefix + 'Result'));
      log.operations.push({ example: await value(prefix + 'Example'), effects: response.effects });
      assert.equal(response.effects, 1);
      return response.result.value;
    };
    if (route === 'conflict') {
      await openWorld();
      await fill('Path', 'documents/animations/local.json');
      await choose('Property', 'rotation2d'); await fill('EndX', '315');
      await press('Copy'); await fill('EndX', '270.00');
      await press('Check'); await ready(prefix + 'Save');
      const local = JSON.parse(await text(prefix + 'SourceText'));
      assert.equal(local.tracks.length, 2);
      assert.deepEqual(await authors(), log.before);
      // The other editor goes through the same world transaction service,
      // with an independently reviewed identity and revision.
      assert.equal((await example.execute({ ...example.input, mode: 'preview' })).status, 'preview');
      assert.equal((await example.execute(example.input)).status, 'applied');
      const competing = await authors();
      assert.notDeepEqual(competing, log.before);
      await press('Save');
      await ready(prefix + 'Refresh');
      assert.equal(await evaluate(element(prefix + 'Save') + '.disabled'), true);
      assert.deepEqual(await authors(), competing);
      await press('Refresh'); await ready(prefix + 'Discard');
      assert.equal(await evaluate(element(prefix + 'Open') + '.disabled'), true);
      assert.equal(await evaluate(element(prefix + 'Dialog') + '.dataset.dirty'), 'true');
      const draft = JSON.parse(await value(prefix + 'RetainedText'));
      assert.equal(draft.Path, 'documents/animations/local.json');
      assert.deepEqual(draft.tracks.map(row => row.EndX), ['315', '270.00']);
      assert.deepEqual(draft.tracks.map(row => row.trackId), local.tracks.map(row => row.id));
      await press('SelectDraft');
      assert.equal(await evaluate('(() => { const e = ' + element(prefix + 'RetainedText') +
        '; return e.readOnly && e.selectionStart === 0 && e.selectionEnd === e.value.length; })()'), true);
      await inspectLayout('RetainedText', 'Discard');
      assert.deepEqual(JSON.parse(await value(prefix + 'RetainedText')), draft);
      const existing = await port.inspect({ sceneObjectId: sceneId });
      assert.equal(existing.manifest.content, example.input.content);
      assert.deepEqual(await authors(), competing);
      assert.deepEqual(log.errors, []); assert.deepEqual(log.posts, []);
      log.conflict = { unchanged: true, retainedTracks: draft.tracks.length, savedSha256: hash(example.input.content) };
      log.ok = true;
      return;
    }
    let source;
    if (route === 'form') {
      await openWorld();
      await fill('Path', example.input.sourcePath);
      await choose('Property', 'rotation2d');
      await fill('EndX', '360');
      await choose('Loop', 'true');
      await choose('CopyTarget', right.instanceId);
      await press('Copy');
      await press('Add');
      await fill('EndX', '0');
      await fill('EndY', '-12');
      await press('Up');
      await press('Check');
      await ready(prefix + 'Save');
      const reviewed = JSON.parse(await text(prefix + 'SourceText'));
      await choose('Track', reviewed.tracks[0].id);
      assert.equal(await value(prefix + 'Instance'), left.instanceId);
      await choose('Track', reviewed.tracks[1].id);
      await choose('Property', 'rotation2d');
      assert.equal(await evaluate(element(prefix + 'Check') + '.disabled'), true);
      assert.equal(await evaluate(element(prefix + 'Save') + '.disabled'), true);
      assert.equal(await evaluate(element(prefix + 'TrackIssue') + '.hidden'), false);
      await choose('Property', 'offset2d'); await fill('EndX', '0'); await fill('EndY', '-12');
      await press('Check'); await ready(prefix + 'Save');
      await inspectLayout('Track', 'Save');
      source = await text(prefix + 'SourceText');
      assert.deepEqual(JSON.parse(source), reviewed);
      assert.deepEqual(await authors(), log.before);
      await press('Save'); await ready(prefix + 'Open');
      await press('Close'); await click('#worldClose');
    } else {
      await control();
      const args = { scene_object_id: sceneId };
      const info = JSON.parse(await run(args));
      assert.equal(info.status, 'empty'); assert.equal(info.targetCount, 2);
      await load('animationTypes');
      assert.deepEqual((await run(args)).map(JSON.parse), catalog.documentTypes);
      await load('animationTargets');
      assert.deepEqual((await run(args)).map(JSON.parse), catalog.targets);
      await load('animationCreate');
      const proposalArgs = { ...args, document_type: example.input.documentType,
        source_path: example.input.sourcePath, settings: JSON.stringify(settings) };
      await run(proposalArgs); await ready(prefix + 'Apply');
      await fill('Arguments', JSON.stringify(proposalArgs) + ' ');
      assert.equal(await evaluate(element(prefix + 'Apply') + '.disabled'), true);
      await run(proposalArgs); await ready(prefix + 'Apply');
      await inspectLayout('ReviewTitle', 'Apply');
      source = await text(prefix + 'ProposalContent');
      assert.deepEqual(await authors(), log.before);
      await press('Apply');
      await wait(() => evaluate(element(prefix + 'Dialog') + '.getAttribute("aria-busy") === "false"'), 'applied');
      const receipt = JSON.parse(await text(prefix + 'Result'));
      assert.equal(receipt.status, 'applied', await text(prefix + 'Diagnostic'));
      assert.equal(receipt.result.receipt.state, 'committed');
      assert.equal(receipt.result.changes[0].afterText, source);
      await press('Refresh'); await ready(prefix + 'Run'); await load('animationTracks');
      const saved = (await run(args)).map(JSON.parse);
      assert.deepEqual(saved.map(row => row.trackId), JSON.parse(source).tracks.map(track => track.id));
      await press('Close');
    }
    const after = await authors();
    const observed = await port.inspect({ sceneObjectId: sceneId });
    assert.equal(observed.status, 'ready');
    const manifest = observed.manifest;
    log.changed = [...new Set([...Object.keys(log.before), ...Object.keys(after)])].filter(file => log.before[file] !== after[file]).sort();
    assert.deepEqual(log.changed, [manifest.sourcePath, 'metadata/documents/' + manifest.objectId + '.json', example.files[2]].sort());
    assert.equal(manifest.content, source);
    assert.equal(manifest.sourcePath, example.input.sourcePath);
    assert.equal(manifest.trackCount, 3);
    assert.match(await fs.readFile(path.join(example.root, example.files[2]), 'utf8'), /900719925474099312345.*保留/);
    const doc = JSON.parse(source);
    assert.deepEqual(doc.tracks.map(track => ({ instanceId: track.instanceId, property: track.property,
      endValue: track.keyframes[1].value })), settings.tracks);
    assert.equal(new Set(doc.tracks.map(track => track.id)).size, 3);
    assert.deepEqual(sampleSceneAnimation(doc, 1).values.map(v => v.value), [180, [0, -6], 180]);
    assert.deepEqual(sampleSceneAnimation(doc, 2).values.map(v => v.value), [0, [0, 0], 0]);
    log.sourceSha256 = hash(source);
    await openWorld(); await ready('#sceneAnimationCreateOpen');
    assert.ok((await text('#sceneAnimationCreateManifest')).includes(manifest.sourcePath));
    await click('#sceneAnimationCreateOpen');
    await wait(() => evaluate("(await import('/web/modules/app-state.js')).appState.isEditing"), 'animation source editor');
    await ready('#sceneAnimationBtn');
    assert.equal(canonicalizeSourcePath(await evaluate("(await import('/web/modules/app-state.js')).appState.activeEditSource")), manifest.sourcePath);
    assert.equal(await value('#docSourceEditor'), source);
    log.opened = await text('#docEditStatus');
    assert.ok(log.opened.includes(manifest.sourcePath), log.opened);
    assert.deepEqual(await authors(), after);
    assert.deepEqual(log.errors, []); assert.deepEqual(log.posts, []);
    log.ok = true;
    return { ...doc, tracks: doc.tracks.map(({ id, ...track }) => track) };
  } catch (error) {
    if (editor) {
      await editor.capture(route + '-failure.png').catch(() => {});
      log.failure = await editor.evaluate("document.body.innerText.slice(-1200)").catch(() => '');
    }
    throw error;
  } finally {
    for (const fn of cleanup.reverse()) await fn();
  }
}

try {
  const form = await exercise('form');
  assert.deepEqual(await exercise('lese'), form);
  await exercise('conflict');
  report.ok = true;
  console.log('World and Lese created and reopened equivalent animations. A stale review preserved the competing file and both unsaved tracks.');
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n');
}
