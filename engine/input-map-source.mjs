// Portable input-map text edits. Publication, paths and revisions belong to
// the caller. A changed binding must not reformat the rest of a saved map.
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import {
  PROJECT_INPUT_MAP_FORMAT, PROJECT_INPUT_MAP_KEYS, inspectProjectInputMap, validateProjectInputMap,
} from './project-input-map.mjs';

const invalid = () => { throw Object.assign(new TypeError('Invalid keyboard mapping edit.'), { errorCode: 'input_map_edit_invalid' }); };
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const modelFor = actions => validateProjectInputMap({ format: PROJECT_INPUT_MAP_FORMAT, schemaVersion: 1, actions });

export function replaceInputKey(keys, from, to) {
  if (!Array.isArray(keys) || !PROJECT_INPUT_MAP_KEYS.includes(from) || !PROJECT_INPUT_MAP_KEYS.includes(to)
    || !keys.includes(from) || keys.includes(to) || keys.length !== new Set(keys).size) invalid();
  return Object.freeze(keys.map(key => key === from ? to : key));
}

export function otherInputActions(actions, index, key) {
  return Object.freeze(actions.flatMap((row, at) => at !== index && row.keys.includes(key) ? [row.name] : []));
}

function sourceEditor(content) {
  const current = inspectProjectInputMap(content);
  const parsed = parseJsonSource(content);
  const range = pointer => locateJsonSource(parsed, pointer) || invalid();
  const raw = r => content.slice(r.start, r.end);
  // Keep object punctuation and field order. Patches can arrive out of order.
  function edit(parent, replacements) {
    let end = parent.end, tail = '';
    for (const [r, insert] of replacements.sort(([a], [b]) => b.start - a.start)) {
      if (r.start < parent.start || r.end > end) invalid();
      tail = insert + content.slice(r.end, end) + tail;
      end = r.start;
    }
    return content.slice(parent.start, end) + tail;
  }
  // Both arrays are nonempty in schema 1. Reuse separator whitespace by
  // position, including mixed line endings. Extend with the last separator.
  function array(pointer, previous, next, identity, render) {
    const spans = previous.map((_, i) => range(pointer + '/' + i));
    // Removing one binding consumes only that token and one separator.
    // Do not shift later separators, which may use different line endings.
    if (pointer.endsWith('/keys') && next.length === previous.length - 1) {
      const removed = previous.findIndex((key, at) => key !== next[at]);
      if (removed >= 0 && next.every((key, at) => key === previous[at < removed ? at : at + 1])) {
        const start = removed ? spans[removed - 1].end : spans[0].start;
        const end = removed ? spans[removed].end : spans[1].start;
        return [{ start, end }, ''];
      }
    }
    const separators = spans.slice(1).map((r, i) => content.slice(spans[i].end, r.start));
    const leading = content.slice(range(pointer).start + 1, spans[0].start);
    const separator = separators.at(-1) ?? ',' + leading;
    const positions = new Map(previous.map((row, i) => [identity(row), i]));
    const reserved = new Set(next.map(row => identity(row)));
    const text = next.map((row, i) => {
      const index = positions.get(identity(row));
      // An ordinary rename can reuse an otherwise unclaimed object at this
      // position. Never give a new row a surviving action's source token.
      const at = index ?? (i < previous.length && !reserved.has(identity(previous[i])) ? i : -1);
      const token = render(row, previous[at], spans[at], pointer + '/' + at, leading);
      return (i ? separators[i - 1] ?? separator : '') + token;
    }).join('');
    return [{ start: spans[0].start, end: spans.at(-1).end }, text];
  }
  function action(row, old, span, pointer, leading) {
    if (!old) {
      const indent = /(\r\n|\n|\r)([ \t]*)$/.exec(leading);
      return indent ? JSON.stringify(row, null, 2).replaceAll('\n', indent[0]) : JSON.stringify(row);
    }
    if (same(row, old)) return raw(span);
    const changes = [];
    if (row.name !== old.name) changes.push([range(pointer + '/name'), JSON.stringify(row.name)]);
    if (!same(row.keys, old.keys)) {
      changes.push(array(pointer + '/keys', old.keys, row.keys, k => k,
        (key, existing, r) => key === existing ? raw(r) : JSON.stringify(key)));
    }
    return edit(span, changes);
  }
  function render(next) {
    if (same(current, next)) return content;
    const [r, text] = array('/actions', current.actions, next.actions, row => row.name, action);
    return content.slice(0, r.start) + text + content.slice(r.end);
  }
  return { current, render, range };
}

function checked(content, model) {
  if (!same(inspectProjectInputMap(content), model)) invalid();
  return content;
}

export function renderInputMap(actions, before = '') {
  const model = modelFor(actions);
  return checked(before === '' ? JSON.stringify(model, null, 2) + '\n' : sourceEditor(before).render(model), model);
}

export function planInputKeyReplacement(content, { action, from, to }) {
  const { current, range, render } = sourceEditor(content);
  const index = current.actions.findIndex(row => row.name === action);
  if (index < 0) invalid();
  const row = current.actions[index], keyIndex = row.keys.indexOf(from);
  const keys = replaceInputKey(row.keys, from, to);
  const next = modelFor(current.actions.map((item, i) => i === index ? { name: action, keys } : item));
  const sourceRange = Object.freeze(range('/actions/' + index + '/keys/' + keyIndex));
  const after = checked(render(next), next);
  if (after !== content.slice(0, sourceRange.start) + JSON.stringify(to) + content.slice(sourceRange.end)) invalid();
  return Object.freeze({ action, from, to, keys, after, sourceRange, sharedWith: otherInputActions(next.actions, index, to) });
}
