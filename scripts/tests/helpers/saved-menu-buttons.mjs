import assert from 'node:assert/strict';

export const savedRetryLabel = 'Try again · 再试一次 · もう一度';

// Exercise a genuine existing binding and the separate, read-only Lese console.
// Only the parent dialog can turn these candidate values into an ordinary draft.
export async function editSavedMenuButtons({ enabled, click, value, fill, wait, evaluate, parameters, initialValues, screenshot }) {
  const row = suffix => '#sceneBehaviorsMenuTargets' + suffix;
  const disabled = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').disabled');
  const steps = [];
  async function use(example, inputs, control = 'UseButton') {
    const before = await parameters();
    await enabled(row(control)); await click(row(control));
    await wait(async () => (await parameters()).items_json !== before.items_json, example);
    const after = await parameters();
    assert.deepEqual({ ...after, items_json: null }, { ...before, items_json: null });
    steps.push({ example, before, after, inputs });
  }
  const original = await parameters();
  await enabled('#sceneBehaviorsCheck'); await click('#sceneBehaviorsCheck'); await enabled('#sceneBehaviorsApply');
  await enabled(row('EditLabel')); await click(row('EditLabel')); await fill(row('Label'), 'Cancel this one');
  for (const item of ['Check', 'Apply', 'AddBinding', 'Binding', 'Source', 'AddParameter']) {
    assert.equal(await disabled('#sceneBehaviors' + item), true, item);
  }
  await click(row('CancelButton')); await enabled('#sceneBehaviorsApply'); assert.deepEqual(await parameters(), original);
  await click(row('AddAction')); await fill(row('Action'), 'restart', 'change');
  const temp = { item_id: 'scratch_restart', label: 'Temporary restart', command: 'restart' };
  await fill(row('ActionId'), temp.item_id); await fill(row('Label'), temp.label);
  await use('buttonAppend', temp);
  assert.equal(await disabled('#sceneBehaviorsApply'), true);
  assert.equal(await value(row('Order')), temp.item_id);
  await use('buttonMove', { item_id: temp.item_id, direction: 'up' }, 'MoveUp');
  const moved = await parameters();
  assert.equal(JSON.parse(moved.items_json).at(-2).id, temp.item_id);
  await enabled(row('Remove')); await click(row('Remove')); await click(row('CancelButton'));
  assert.deepEqual(await parameters(), moved);
  await click(row('Remove')); await use('buttonRemove', { item_id: temp.item_id });
  assert.deepEqual(await parameters(), original);
  await enabled(row('Order')); await fill(row('Order'), 'retry', 'change');
  await enabled(row('EditLabel')); await click(row('EditLabel')); await fill(row('Label'), savedRetryLabel);
  await evaluate("document.querySelector('#sceneBehaviorsMenuTargetsLabel').scrollIntoView({block:'center'})");
  await screenshot('saved-menu-rename.png');
  await use('buttonLabel', { item_id: 'retry', label: savedRetryLabel });
  const retry = JSON.parse((await parameters()).items_json).find(button => button.id === 'retry');
  assert.equal(retry.label, savedRetryLabel);
  assert.deepEqual(retry.values, initialValues);
  return steps;
}

export async function compareSavedMenuButtons({ enabled, click, fill, wait, evaluate, value, sceneId, assemblyId, steps, screenshot }) {
  const ui = suffix => '#leselangControl' + suffix;
  const text = suffix => evaluate('document.querySelector(' + JSON.stringify(ui(suffix)) + ').textContent');
  await enabled(ui('Btn')); await click(ui('Btn')); await enabled(ui('Run'));
  await fill(ui('Scope'), 'menu-edit', 'change'); await enabled(ui('Run'));
  const results = [];
  for (const { before, after, example, inputs } of steps) {
    await fill(ui('Example'), example, 'change'); await enabled(ui('LoadExample')); await click(ui('LoadExample'));
    const program = await value(ui('Source'));
    const args = { scene_object_id: sceneId, assembly_object_id: assemblyId, parameters: JSON.stringify(before), ...inputs };
    assert.deepEqual(Object.keys(JSON.parse(await value(ui('Arguments')))).sort(), Object.keys(args).sort());
    await fill(ui('Arguments'), JSON.stringify(args, null, 2));
    await enabled(ui('Run')); await click(ui('Run'));
    await wait(() => evaluate("document.querySelector('#leselangControlDialog').getAttribute('aria-busy')==='false'"), example);
    assert.equal(await evaluate("document.querySelector('#leselangControlReport').hidden"), false, await text('Diagnostic'));
    const run = JSON.parse(await text('Result'));
    assert.equal(run.effects, 1); assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
    const fragment = JSON.parse(run.result.value);
    assert.deepEqual(fragment, after);
    results.push({ example, program, args, run });
  }
  await screenshot('saved-menu-compare.png');
  return results;
}
