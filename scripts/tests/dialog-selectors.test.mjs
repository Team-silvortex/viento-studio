import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness } from './dialog-harness.mjs';

test('dialog queries preserve DOM order, checked state, grouped selectors and live edits', async () => {
  const { document } = await dialogHarness('app-project-build');
  const root = document.createElement('section');
  root.id = 'pick';
  root.innerHTML = '<div><button id="pick" class="item" data-test="a">first</button></div>'
    + '<input id="other" type="checkbox" class="item" checked><button id="pick" data-test="b">last</button>';
  const [first, other, last] = root.querySelectorAll('input:checked, #pick');
  assert.equal(first.getAttribute('data-test'), 'a');
  assert.ok(root.querySelector('#pick') === first);
  assert.ok(root.querySelector('button.item[data-test="a"]') === first);
  assert.ok(root.querySelector('.item, #pick') === first);
  assert.equal(root.querySelectorAll('.item, #pick').length, 3);
  assert.ok(root.querySelector('input[type="checkbox"]:checked') === other);
  other.checked = false;
  assert.equal(root.querySelector('input:checked'), null);
  first.remove();
  assert.ok(root.querySelector('#pick') === last);
  last.id = 'moved';
  assert.equal(root.querySelector('#pick'), null);
  root.replaceChildren(other);
  assert.equal(root.querySelectorAll('[data-test]').length, 0);
});

test('single result queries stop after the first hit and never share elements between dialogs', async () => {
  const a = await dialogHarness('app-project-build');
  const b = await dialogHarness('app-project-build');
  assert.ok(a.runtime.setupProjectControl !== b.runtime.setupProjectControl);
  assert.ok(a.element('projectBuildBtn') !== b.element('projectBuildBtn'));
  a.element('projectBuildBtn').id = 'isolated';
  assert.equal(a.element('projectBuildBtn'), null);
  assert.equal(b.element('projectBuildBtn').id, 'projectBuildBtn');
  const root = a.document.createElement('section');
  root.innerHTML = '<button id="hit"></button><button id="unread"></button>';
  Object.defineProperty(root.children[1], 'id', { get: () => { throw new Error('Read past the first match.'); } });
  assert.ok(root.querySelector('#hit') === root.children[0]);
});
