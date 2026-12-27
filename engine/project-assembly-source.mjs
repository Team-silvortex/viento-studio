// Preserve the original assembly around the author's edits. This layer
// understands no workspace paths, grants, host commands or rendering.
import { inspectProjectAssembly, validateProjectAssembly } from './project-assembly.mjs';
import { locateJsonSource } from './json-source.mjs';
import { objectMemberSource, planScalarInsert, planScalarRemoval } from './json-scalar-source.mjs';
import { canonicalJson } from './canonical-json.mjs';

const invalid = () => { throw Error('Cannot preserve the reviewed project assembly source.'); };

function members(source, previous, next) {
  const { parsed, content } = source;
  const spans = previous.map((_, index) => locateJsonSource(parsed, '/sceneIds/' + index));
  if (spans.some(span => !span?.exact || span.encoding !== 'utf-16')) invalid();
  const tokens = new Map(previous.map((id, index) => [id, content.slice(spans[index].start, spans[index].end)]));
  const open = source.rows.find(row => row.name === 'sceneIds').range.start + 1;
  const gap = index => content.slice(spans[index - 1].end, spans[index].start);
  const first = spans[0].start;
  const separator = spans.length > 1 ? gap(spans.length - 1) : ',' + content.slice(open, first);
  const insert = next.map((id, index) => {
    const before = !index ? '' : index < spans.length ? gap(index) : separator;
    return before + (tokens.get(id) ?? JSON.stringify(id));
  }).join('');
  return { start: first, end: spans.at(-1).end, insert };
}

export function renderProjectAssembly(value, before = '') {
  const next = validateProjectAssembly(value);
  let content = before;
  if (content === '') content = JSON.stringify(next, null, 2) + '\n';
  else {
    const previous = inspectProjectAssembly(content);
    if (!previous.recognized || !previous.ok) invalid();
    const source = objectMemberSource(content, name => Object.hasOwn(previous.value, name), invalid);
    const changes = [];
    for (const [index, row] of source.rows.entries()) {
      if (row.name === 'inputMapId' && !next.inputMapId) {
        changes.push(planScalarRemoval(source, index));
      } else if (row.name === 'sceneIds') {
        if (row.value.length !== next.sceneIds.length || row.value.some((id, i) => id !== next.sceneIds[i])) {
          changes.push(members(source, row.value, next.sceneIds));
        }
      } else if (row.value !== next[row.name]) {
        changes.push({ ...row.range, insert: JSON.stringify(next[row.name]) });
      }
    }
    if (next.inputMapId && !previous.value.inputMapId) {
      changes.push(planScalarInsert(source, 'inputMapId', JSON.stringify(next.inputMapId)));
    }
    let limit = before.length;
    for (const { start, end, insert } of changes.sort((a, b) => b.start - a.start)) {
      if (start > end || end > limit) invalid();
      content = content.slice(0, start) + insert + content.slice(end);
      limit = start;
    }
  }
  const verified = inspectProjectAssembly(content);
  if (!verified.recognized || !verified.ok || canonicalJson(verified.value) !== canonicalJson(next)) invalid();
  return content;
}
