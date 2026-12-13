import assert from 'node:assert/strict';
import { dialogHarness } from '../dialog-harness.mjs';
import { setupFilmTimeline } from '../../../web/modules/app-film-timeline.js';

export async function openFilmLayerForm(t, { base, media, fingerprint, episode, prefix }) {
  const { document } = await dialogHarness('app-scene-behavior-references');
  // Extend only this fixture with the monitor's sibling insertion and decoder teardown.
  const create = document.createElement;
  document.createElement = tag => {
    const node = create(tag);
    if (tag === 'video') node.load = () => {};
    if (tag !== 'div') return node;
    Object.defineProperties(node, {
      firstElementChild:{ get:() => node.children[0] ?? null },
      nextSibling:{ get:() => {
        const list = node.parentElement.children;
        return list[list.indexOf(node) + 1] ?? null;
      } },
    });
    node.insertBefore = (child, next) => {
      const index = next ? node.children.indexOf(next) : node.children.length;
      assert.ok(index >= 0);
      child.parentElement = node;
      node.children.splice(index,0,child);
      return child;
    };
    return node;
  };
  const container = document.createElement('section');
  document.body.append(container);
  const edits = [], pending = [];
  let lang = {};
  const api = setupFilmTimeline({ container, episode:{ ...episode, cuts:[base] }, directory:{ assets:media },
    handoff:{ episode, fingerprint },
    translate:(key,...args) => (lang[key] || key).replace(/\{(\d+)\}/g, (_,i) => args[i]),
    onChange:value => edits.push(value), onPending:(flag,kind) => pending.push(flag ? kind : false) });
  t.after(() => api.dispose());
  const el = id => container.querySelector('#filmCut' + id);
  const field = id => el(prefix + id);
  const update = (id, value) => {
    const input = el(id);
    if (input.type === 'checkbox') { input.checked = value; input.dispatch('change'); }
    else { input.value = String(value); input.dispatch(input.tagName === 'SELECT' ? 'change' : 'input'); }
  };
  const set = (id, value) => update(prefix + id, value);
  field('Open').click();
  return { el, field, set, update, container, pending, click:id => field(id).click(), edits,
    rows:() => edits.at(-1).layers, locale(next) { lang = next; api.refresh(); } };
}
