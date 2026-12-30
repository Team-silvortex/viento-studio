// Template settings share the editor window, but each write is checked against
// the manifest and files in the disposable project.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { wait } from './world-build-browser.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';
import { API_PATHS } from '../../../engine/document-contract.mjs';

async function exerciseGroupSave({ evaluate, click, ready, key, value, fill, call }, { root, output, report }) {
  const groups = '#projectFieldGroups', keys = groups + ' textarea';
  const writes = report.projectWrites, selected = await value('#projectTypeList');
  const savedGroups = async () => {
    const manifest = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8'));
    return manifest.documentTypes.find(item => item.id === selected).fieldGroups || [];
  };
  assert.deepEqual(await savedGroups(), []);
  await click('#projectGroupAdd');
  assert.ok(await evaluate("document.activeElement === document.querySelector('#projectFieldGroups input')"));
  await fill(groups + ' input', '演出人员');
  await fill(keys, '姓名\n说明');
  await evaluate("document.activeElement.setSelectionRange(3,5,'backward')");
  await key('s', 'KeyS', 83, 2); await ready('#projectTemplateSave');
  const expected = [{ title: '演出人员', fields: ['姓名', '说明'] }];
  assert.deepEqual(await savedGroups(), expected);
  await fs.writeFile(path.join(output, 'group-save.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.deepEqual(await evaluate("((e)=>[document.activeElement===e,e.selectionStart,e.selectionEnd,e.selectionDirection])(document.querySelector('#projectFieldGroups textarea'))"),
    [true, 3, 5, 'backward']);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(keys), '');
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'true');
  assert.deepEqual(await savedGroups(), expected);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(keys), '姓名\n说明');
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'false');
  assert.equal(report.projectWrites, writes + 1);
  await click(groups + ' button');
  assert.equal(await evaluate('document.activeElement.id'), 'projectGroupAdd');
  await click('#projectTemplateSave'); await ready('#projectTemplateSave');
  assert.deepEqual(await savedGroups(), []);
  assert.equal(report.projectWrites, writes + 2);
  report.steps.push('A keyboard save kept the field group selection. Undo and redo changed only the draft. Removing the group and saving restored the original group list.');
}

export async function exerciseTemplate(browser, { root, output, report, template, longTypes }) {
  const { evaluate, click, ready, key, value, setField, call } = browser;
  const body = '#projectTemplateContent', message = () => evaluate("document.querySelector('#projectSettingsMessage').textContent");
  const readyAgain = () => ready('#projectTemplateSave');
  await click('#docEditBtn');
  await click('#projectSettingsBtn');
  await ready('#projectTypeList');
  if (await value('#projectTypeList') !== 'character') await setField('#projectTypeList', 'character', 'change');
  await ready(body);
  const display = template.replaceAll('\r\n', '\n');
  assert.equal(await value(body), display);
  await click('#projectTemplatePreview');
  await readyAgain();
  assert.match(await message(), /解析通过/);
  await evaluate("((e)=>{e.focus(); const i=e.value.indexOf('黎明');e.setSelectionRange(i,i);})(document.querySelector('#projectTemplateContent'))");
  await call('Input.insertText', { text: '等到' });
  const stalePreview = (await message()).includes('解析通过');
  assert.ok(await evaluate("document.querySelector('#projectTemplatePreviewPanel').hidden"));
  const caret = await evaluate("document.activeElement.selectionStart");
  await key('s', 'KeyS', 83, 2);
  await readyAgain();
  assert.match(await message(), /已保存/);
  const saved = template.replace('黎明时出发。  \n', '等到黎明时出发。  \r\n');
  // Saved templates have their own files. Follow the active manifest and
  // check that the example's original template was also left untouched.
  const templateBytes = async () => {
    const manifest = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8'));
    const type = manifest.documentTypes.find(item => item.id === 'character');
    return fs.readFile(path.join(root, manifest.paths.templates, type.template), 'utf8');
  };
  assert.equal(await fs.readFile(path.join(root, 'templates/character.md'), 'utf8'), template);
  assert.equal(await templateBytes(), saved);
  const refocused = await evaluate("document.activeElement.id==='projectTemplateContent' && document.activeElement.selectionStart===" + caret);
  await key('z', 'KeyZ', 90, 2);
  const undone = await value(body) === display;
  const staleSave = (await message()).includes('已保存');
  assert.equal(await templateBytes(), saved);
  assert.deepEqual({ stalePreview, refocused, undone, staleSave },
    { stalePreview: false, refocused: true, undone: true, staleSave: false });
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'true');
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(body), saved.replaceAll('\r\n', '\n'));
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'false');
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(body), display);
  await key('s', 'KeyS', 83, 2);
  await readyAgain();
  assert.match(await message(), /已保存/);
  assert.equal(await templateBytes(), template);
  await setField('#projectTypeList', 'script', 'change');
  assert.equal(await value(body), display);
  await evaluate("document.querySelector('#projectTemplateContent').focus()");
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(body), display, 'a different template with identical visible text must not inherit the prior redo');
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'false');
  await click('#projectTypeForm details:has(#projectTitleField) summary');
  for (const [id, next] of [['projectTitleField', 'character'], ['projectBoundaryFields', 'script']]) {
    const selector = '#' + id;
    await ready(selector);
    assert.equal(await value(selector), '');
    await click(selector);
    const edit = id === 'projectBoundaryFields' ? '只用于这一类\n\n第二个字段' : '只用于这一类';
    await call('Input.insertText', { text: edit });
    assert.equal(await value(selector), edit);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(selector), '');
    await evaluate("document.querySelector('#projectTypeList').focus()");
    await setField('#projectTypeList', next, 'change');
    assert.equal(await value('#projectTypeList'), next);
    await click(selector);
    await key('Z', 'KeyZ', 90, 10);
    assert.equal(await value(selector), '', id + ' must not inherit another type’s redo');
    assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'false');
  }
  report.steps.push('Switching between types with identical text separated the native history for the template body, title field and multiline boundary keys.');
  const label = '#projectTypeLabel', oldLabel = await value(label);
  await call('Emulation.setDeviceMetricsOverride', { width: 320, height: 480, deviceScaleFactor: 1, mobile: false });
  const labelPosition = () => evaluate("((input) => { const r=input.getBoundingClientRect(); const page=input.closest('dialog'); return { y:r.top, top:page.scrollTop, visible:document.elementFromPoint(r.left+10,r.top+r.height/2)===input }; })(document.querySelector('#projectTypeLabel'))");
  await click(label);
  await evaluate("document.querySelector('#projectTypeLabel').setSelectionRange(0, 0)");
  await call('Input.insertText', { text: '晨间' });
  assert.equal(await value(label), '晨间' + oldLabel);
  report.labelPosition = { before: await labelPosition() };
  assert.ok(report.labelPosition.before.visible);
  await key('s', 'KeyS', 83, 2); await readyAgain();
  assert.match(await message(), /已保存/);
  assert.deepEqual(await evaluate('[document.activeElement.id, document.activeElement.selectionStart, document.activeElement.selectionEnd]'),
    ['projectTypeLabel', 2, 2], 'keyboard save should keep the label caret');
  report.labelPosition.after = await labelPosition();
  await fs.writeFile(path.join(output, 'label-save-320.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.ok(report.labelPosition.after.visible, 'the recovered label caret must be visible after a narrow-window save');
  await call('Emulation.clearDeviceMetricsOverride');
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(label), oldLabel);
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'true');
  await key('s', 'KeyS', 83, 2); await readyAgain();
  assert.match(await message(), /已保存/);
  assert.equal(await value(label), oldLabel);
  assert.equal(await value(body), display);
  assert.equal(await templateBytes(), template);
  report.steps.push('Keyboard save in a type label kept its caret. Undo then Save restored the label without changing the template text.');
  await exerciseGroupSave(browser, { root, output, report });
  const selected = report.typeSelections = [];
  try {
    for (const [width, height] of [[960, 380], [320, 480], [1100, 540]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate("((e) => { e.scrollIntoView({block:'start'});e.focus(); })(document.querySelector('#projectTypeList'))");
      await key('Home', 'Home', 36);
      for (const [id, action, code] of [['scene', 'ArrowDown', 40], ['script', 'End', 35]]) {
        await key(action, action, code);
        const result = await evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
          const list = document.querySelector('#projectTypeList'), option = list.selectedOptions[0];
          const box = list.getBoundingClientRect(), item = option.getBoundingClientRect();
          const visible = [item.top+3,item.bottom-3].every(y=>list.contains(document.elementFromPoint(item.left+8,y)));
          resolve({ id:list.value, label:option.text, field:document.querySelector('#projectTypeLabel').value,
            focused:document.activeElement===list, visible:visible && item.top >= box.top-1 && item.bottom <= box.bottom+1 });
        })))`);
        selected.push({ width, action, ...result });
        if (id === 'script' && (width === 320 || width === 1100)) await fs.writeFile(path.join(output, 'type-keyboard-' + width + '.png'),
          Buffer.from((await call('Page.captureScreenshot', { format:'png' })).data, 'base64'));
        assert.deepEqual(result, { id, label:longTypes[id], field:longTypes[id], focused:true, visible:true });
      }
    }
  } finally { await call('Emulation.clearDeviceMetricsOverride'); }
  report.steps.push('Arrow Down and End revealed the full selected type name and matched its label in the form at three sizes.');
  await click('#projectSettingsClose');
  await wait(() => evaluate("!document.querySelector('#projectSettingsDialog').open"), 'close verified template');
  report.steps.push('Template edits retired stale feedback. Save kept the caret. Undo and redo changed only the draft until the next save restored the original mixed endings.');
}

async function checkTemplateLayout({ evaluate, call, output, report }) {
  const layouts = report.templateViewports = [];
  const names = report.templateNames = [];
  try {
    for (const [width, height] of [[1100, 540], [960, 380], [667, 350], [360, 640], [320, 480], [340, 220]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
      const result = await evaluate(`(() => {
        const dialog = document.querySelector('#projectSettingsDialog');
        const page = dialog.querySelector('.project-settings-body');
        const hidden = ['projectSettingsClose','projectSettingsMessage','projectTypeList','projectTypeAdd','projectTypeLabel','projectTemplateContent',
          'projectTypeCancel','projectTemplatePreview','projectTemplateSave'].filter(id => {
          const el = document.getElementById(id);
          el.scrollIntoView({ block:'start', inline:'nearest' });
          const r = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(r.left + r.width/2, r.top + Math.min(18, r.height/2)));
        });
        const list = document.querySelector('#projectTypeList');
        const labels = [...list.options].map(o => ({ text:o.text, width:o.clientWidth, height:o.clientHeight,
          overflow:Math.max(o.scrollWidth-o.clientWidth, o.scrollHeight-o.clientHeight) }));
        return { labels, hidden, listHeight:list.clientHeight, body:page.clientHeight, horizontal:Math.max(page.scrollWidth-page.clientWidth,dialog.scrollWidth-dialog.clientWidth),
          clipped:getComputedStyle(dialog).overflowY==='hidden' && dialog.scrollHeight>dialog.clientHeight+1 };
      })()`);
      names.push({ width, labels:result.labels }); delete result.labels;
      layouts.push({ width, height, ...result });
      if (width === 960 || width === 320 || width === 1100) {
        await evaluate("document.querySelector('#projectTypeList').scrollIntoView({block:'start'})");
        const image = await call('Page.captureScreenshot', { format:'png' });
        await fs.writeFile(path.join(output, 'template-names-' + width + '.png'), Buffer.from(image.data, 'base64'));
      }
      if (width <= 340 || result.hidden.length) {
        await evaluate("document.querySelector('#projectTemplateContent').scrollIntoView({block:'start'})");
        const image = await call('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, 'template-' + width + '.png'), Buffer.from(image.data, 'base64'));
      }
    }
  } finally { await call('Emulation.clearDeviceMetricsOverride'); }
  assert.deepEqual(layouts.filter(item => !item.body || item.hidden.length || item.horizontal > 1 || item.clipped), []);
  assert.deepEqual(names.flatMap(({width, labels}) => labels.filter(item => !item.width || !item.height || item.overflow > 1)
    .map(item => [width, item.text, item.overflow])), []);
  assert.deepEqual(layouts.filter(item => item.listHeight >= item.height), [], 'the tallest option should not stretch the list beyond the window');
  report.steps.push('Built-in labels and long project type names with a shared prefix fitted the native list at six sizes.');
  report.steps.push('The template warning, type list, new type, first line, cancel, preview, save and exit stayed reachable across six window sizes.');
}

export async function exerciseUnreadTemplate({ evaluate, click, ready, key, value, setField, call }, { root, output, report }) {
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8'));
  const entry = manifest.documentTypes.find(type => type.id === 'character');
  const file = path.join(root, manifest.paths.templates, entry.template), saved = await fs.readFile(file);
  const label = '#projectTypeLabel', message = () => evaluate("document.querySelector('#projectSettingsMessage').textContent");
  const writes = report.projectWrites, dialogs = report.dialogs.length;
  try {
    await fs.writeFile(file, 'x'.repeat(1024 * 1024 + 1));
    const before = await fingerprint(root);
    await click('#projectSettingsBtn');
    await ready('#projectTypeList');
    if (await value('#projectTypeList') !== 'character') await setField('#projectTypeList', 'character', 'change');
    await ready(label);
    assert.match(await message(), /1 MB/);
    assert.equal(await value('#projectTemplateContent'), '');
    await click(label);
    await call('Input.insertText', { text: '短篇' });
    const changed = await value(label);
    await click('#projectTemplatePreview');
    await ready('#projectTemplateSave');
    assert.match(await message(), /1 MB[\s\S]*空白草稿解析通过.*替换原模板/);
    assert.ok(await evaluate("document.querySelector('#projectSettingsMessage').classList.contains('is-warning')"));
    await click(label);
    await key('s', 'KeyS', 83, 2);
    await ready('#projectTemplateSave');
    assert.deepEqual(report.dialogs.slice(dialogs), ['confirm']);
    assert.equal(await evaluate('document.activeElement.id'), 'projectTypeLabel');
    assert.equal(await value(label), changed);
    assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'true');
    assert.equal(report.projectWrites, writes);
    assert.deepEqual(await fingerprint(root), before);
    await fs.writeFile(path.join(output, 'unread-template.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await checkTemplateLayout({ evaluate, call, output, report });
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(label), entry.label);
    await click('#projectSettingsClose');
    await wait(() => evaluate("!document.querySelector('#projectSettingsDialog').open"), 'leave unread template');
    report.steps.push('An oversized template kept its read warning after preview. Declining replacement kept the label, focus and all files without a save request.');
  } finally { await fs.writeFile(file, saved); }
}

// The template write is real in the disposable copy. Only its response is
// adjusted to simulate a readback that cannot supply the template body.
export async function exerciseTemplateReadback({ click, ready, setField, fill, key, call, value, evaluate }, { root, output, report, script }) {
  const body = '#projectTemplateContent', list = '#projectTypeList', dialog = '#projectSettingsDialog';
  const text = '# 第二稿\n\n等雨停。\n', before = report.projectWrites, prompts = report.dialogs.length;
  // Backend detection precedes the catalog. Wait for the same author-facing
  // startup marker as in the first window before clicking the toolbar.
  await ready(script);
  await click('#projectSettingsBtn'); await ready(list);
  if (await value(list) !== 'character') await setField(list, 'character', 'change');
  await fill(body, text);
  const service = "(await import('/web/modules/app-services.js'))";
  await evaluate(`${service}.configureRequestTransport(async (url, options) => {
    const response = await fetch(url, options);
    if (options.method !== 'POST' || url !== ${JSON.stringify(API_PATHS.PROJECT)} || !response.ok) return response;
    const data = await response.json();
    const entry = (data.data ?? data).entries.find(row => row.type.id === 'character');
    entry.content = ''; entry.problem = '模板回读中断';
    return Response.json(data);
  })`);
  try {
    await key('s', 'KeyS', 83, 2);
    await wait(() => report.projectWrites === before + 1, 'template save request');
    await ready('#projectTemplateSave');
  } finally { await evaluate(service + '.configureRequestTransport(null)'); }
  assert.match(await evaluate("document.querySelector('#projectSettingsMessage').textContent"), /模板回读中断/);
  assert.equal(await value(body), text);
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8'));
  const file = path.join(root, manifest.paths.templates, manifest.documentTypes.find(type => type.id === 'character').template);
  const saved = await fs.readFile(file, 'utf8');
  assert.equal(saved.replace(/\r\n?/g, '\n'), text);
  await evaluate("document.querySelector('#projectTemplateContent').select()");
  await key('Delete', 'Delete', 46);
  assert.equal(await value(body), '');
  assert.equal(await evaluate("document.querySelector('#projectSettingsDialog').dataset.dirty"), 'true');
  await setField(list, 'script', 'change');
  assert.equal(await value(list), 'character');
  await key('Escape', 'Escape', 27);
  await wait(() => report.dialogs.length === prompts + 2, 'two decisions to keep the blank body');
  assert.deepEqual(report.dialogs.slice(prompts), ['confirm', 'confirm']);
  assert.equal(await evaluate("document.querySelector('" + dialog + "').open"), true);
  assert.equal(await value(body), '');
  assert.match(await evaluate("document.querySelector('#projectSettingsMessage').textContent"), /模板回读中断/);
  await ready('#projectTypeCancel');
  await fs.writeFile(path.join(output, 'blank-after-readback.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await click(body); await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(body), text);
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  assert.equal(report.projectWrites, before + 1);
  report.steps.push('After a real template save with a simulated readback failure, declining both exits kept an empty draft. Undo returned the text without a second write.');
}
