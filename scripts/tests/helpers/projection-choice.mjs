import assert from 'node:assert/strict';

// Every new projection starts without a template, even after using this dialog before.
export async function chooseNewProjectionTemplate({ enabled, click, fill, evaluate }, key) {
  await enabled('#worldProjectionCreate');
  await click('#worldProjectionCreate');
  await enabled('#objectProjectionTemplate');
  const selection = () => evaluate("document.querySelector('#objectProjectionTemplate').value");
  assert.equal(await selection(), '', 'Choose a template for this projection');
  assert.equal(await evaluate("document.querySelector('#objectProjectionCheck').disabled"), true);
  assert.equal(await evaluate("document.querySelector('#objectProjectionSave').disabled"), true);
  await fill('#objectProjectionTemplate', key, 'change');
  assert.equal(await selection(), key, 'The selected template must be available');
  await enabled('#objectProjectionCheck');
}
