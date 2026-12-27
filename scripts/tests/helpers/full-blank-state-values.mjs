import assert from 'node:assert/strict';
import { LESELANG_STATE_SCOPE } from '../../../engine/leselang-control.mjs';

// Use the actual controls. No nested JSON is supplied to the author's inputs.
export async function fillFirstRestartValues({ scriptId, params, vmRun, enabled, click, fill, value, wait, call, evaluate, screenshot }) {
  const parent = '#sceneBehaviorCreate', ui = suffix => parent + 'StateValues' + suffix;
  const evidence = { scriptId, comparisons: [], layouts: {} };
  const invoke = async (operation, parameters, extras = {}) => {
    const args = { source_object_id: scriptId, parameters, ...extras }, keys = Object.keys(args);
    const program = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.behavior.state_values.'
      + operation + '(' + keys.map(k => k + ': ' + k).join(', ') + ')';
    const out = await vmRun(program, args, LESELANG_STATE_SCOPE);
    evidence.comparisons.push(operation);
    return out;
  };
  const field = async key => {
    const id = await evaluate("[...document.querySelectorAll('#sceneBehaviorCreateStateValuesRows input')].find(el => el.id.endsWith('Key') && el.value === "
      + JSON.stringify(key) + ")?.id");
    assert.ok(id?.endsWith('Key'), key);
    return '#' + id.slice(0, -3);
  };
  await enabled(parent + 'AddMissingParameters');
  await click(parent + 'AddMissingParameters');
  await enabled(ui('Add'));
  const initial = await params();
  const inner = await invoke('read', initial);
  assert.equal(inner, JSON.parse(initial).state_values_json);
  assert.deepEqual(JSON.parse(inner), { score: 0, health: 100 });
  const health = await field('health');
  await fill(health + 'Value', '1e');
  assert.ok(await evaluate("document.querySelector('#sceneBehaviorCreateStateValuesApply').disabled"));
  await enabled(ui('Discard')); await click(ui('Discard'));
  assert.equal(await params(), initial);
  assert.equal(await value((await field('health')) + 'Value'), '100');
  evidence.discardPreserved = true;
  await fill((await field('health')) + 'Value', '3');
  await click(ui('Add'));
  const added = '#' + await evaluate("[...document.querySelectorAll('#sceneBehaviorCreateStateValuesRows input')].find(el=>el.id.endsWith('Key')&&!el.value).id.slice(0,-3)");
  await fill(added + 'Key', 'door_open');
  await fill(added + 'Type', 'boolean', 'change');
  await fill(added + 'Value', 'false', 'change');
  await enabled(ui('Apply'));
  assert.equal(await params(), initial);
  for (const lang of ['en','ja','zh-CN']) {
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(lang) + ")");
    const measured = await evaluate("(() => {"
      + "const by=k=>document.getElementById('sceneBehaviorCreate'+k), d=by('Dialog'), a=by('StateValuesApply');"
      + "a.scrollIntoView({block:'center'});"
      + "const visible=n=>{const b=n.getBoundingClientRect();return !n.disabled&&b.width>0&&b.top>0&&b.bottom<innerHeight&&b.left>=0&&b.right<=innerWidth&&n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};"
      + "return {page:document.documentElement.scrollWidth,dir:d.clientWidth,scroll:d.scrollWidth,apply:visible(a),cancel:visible(by('StateValuesDiscard')),"
      + "locked:['Save','Check','BindingList','NewScript','Parameters'].every(k=>by(k).disabled)};})()");
    evidence.layouts[lang] = measured;
    await screenshot('full-state-values-' + lang + '-390.png');
    assert.ok(measured.page <= 391 && measured.scroll <= measured.dir + 1 && measured.apply && measured.cancel && measured.locked, JSON.stringify(measured));
    assert.equal(await value(added + 'Value'), 'false');
  }
  await call('Emulation.clearDeviceMetricsOverride');
  await evaluate("(await import('/web/i18n/index.js')).applyLanguage('en')");
  const target = { score: 0, health: 3, door_open: false };
  const replaced = await invoke('replace', initial, { values_json: JSON.stringify(target) });
  const score = await invoke('set', initial, { key: 'health', value_type: 'number', value: '3' });
  const withDoor = await invoke('set', score, { key: 'door_open', value_type: 'boolean', value: 'false' });
  assert.equal(replaced, withDoor);
  assert.equal(await invoke('remove', withDoor, { key: 'door_open' }), score);
  await evaluate("document.getElementById('sceneBehaviorCreateStateValuesApply').focus()");
  await click(ui('Apply'));
  evidence.focusAfterApply = await evaluate('document.activeElement.id');
  assert.equal(evidence.focusAfterApply, 'sceneBehaviorCreateParameters');
  await wait(async () => (await params()) !== initial, 'typed restart values applied');
  assert.equal(await params(), replaced);
  assert.deepEqual(JSON.parse(JSON.parse(replaced).state_values_json), target);
  return { ...evidence, initial, replaced };
}
