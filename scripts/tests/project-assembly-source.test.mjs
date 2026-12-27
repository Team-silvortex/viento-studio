import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { renderProjectAssembly } from '../../engine/project-assembly-source.mjs';
import { inspectProjectAssembly, PROJECT_ASSEMBLY_FILE_MAX_BYTES } from '../../engine/project-assembly.mjs';
import { scalarObjectSource } from '../../engine/json-scalar-source.mjs';
import { checkedDocument, reviewDraft, prepareSave, matchesSave } from '../../engine/project-assembly-editor.mjs';

const id = n => String(n).padStart(8, '0') + '-1111-4111-8111-111111111111';
const digest = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const row = n => ({ id:id(n), path:'documents/' + n + '.json', version:digest(String(n)), title:String(n) });
const worldId = 'world:' + 'a'.repeat(64), baseRevision = digest('base');
const catalog = { worldId, baseRevision, scenes:[row(1),row(2),row(3)], inputMaps:[row(6),row(7)],
  defaults:{ documentsPath:'documents',documentTypes:[{ id:'document' }] } };
const assembly = (inputMapId, sceneIds = [id(1),id(2)]) => ({
  format:'viento-project-assembly', schemaVersion:inputMapId ? 2 : 1, title:'风 🎬 "A"',
  sceneIds,entrySceneId:sceneIds[0], ...(inputMapId ? { inputMapId } : {}),
});
const text = value => JSON.stringify(value);
const escaped = value => text(value).replace('0','\\u0030');
const parts = {
  format:'"format" : "viento-project-assembly"',
  schemaVersion:'"schema\\u0056ersion" : 2e0',
  title:'"title":"\\u98ce 🎬 \\"A\\""',
  sceneIds:'"sceneIds" : [\r\n\t\t' + escaped(id(1)) + ',\r\n\t\t' + text(id(2)) + '\r\n\t]',
  entrySceneId:'"entrySceneId": ' + escaped(id(1)),
  inputMapId:'"input\\u004dapId": ' + escaped(id(6)),
};
const example = values => '\uFEFF{\r\n\t' + values.join(',\r\n\t') + '\r\n}\r\n  ';
const before = example(Object.values(parts));
function *orders(names) {
  if (!names.length) yield [];
  for (const name of names) {
    for (const tail of orders(names.filter(key => key !== name))) yield [name,...tail];
  }
}

test('assembly separates the selected input map token from all untouched author bytes and checks its save identity', async () => {
  const original = { ...row(9), worldId, baseRevision, documentType:'document', content:before, version:digest(before) };
  const { value:loaded, draft } = checkedDocument(original);
  assert.equal(reviewDraft({ catalog,loaded,draft }).content,before);
  draft.inputMapId = id(7);
  const preview = reviewDraft({ catalog,loaded,draft,baseline:JSON.stringify(draft) });
  const expected = before.replace(escaped(id(6)),text(id(7)));
  assert.equal(preview.content,expected);
  const { pending, payload } = await prepareSave(preview,draft,catalog);
  assert.equal(payload.content,expected); assert.equal(payload.expectedVersion,digest(before));
  assert.equal(matchesSave(pending,{ ...original,content:expected,version:digest(expected) }),true);
  assert.equal(matchesSave(pending,original),false);
  draft.inputMapId = id(6);
  await assert.rejects(prepareSave(preview,draft,catalog));
});

test('all 720 property orders permit replacement, detachment and reattachment with escaped names, BOM and CRLF', () => {
  let count = 0;
  for (const order of orders(Object.keys(parts))) {
    const source = example(order.map(k => parts[k]));
    assert.equal(renderProjectAssembly(assembly(id(6)),source),source);
    assert.equal(renderProjectAssembly(assembly(id(7)),source),source.replace(escaped(id(6)),text(id(7))));
    const without = renderProjectAssembly(assembly(),source);
    const expected = example(order.filter(name => name !== 'inputMapId').map(k => parts[k])).replace('2e0','1');
    assert.equal(without,expected);
    const added = renderProjectAssembly(assembly(id(6)),without);
    assert.equal(added,expected.replace(parts.schemaVersion.replace('2e0','1'),parts.schemaVersion.replace('2e0','2'))
      .replace('\r\n}',',\r\n\t"inputMapId": '+text(id(6))+'\r\n}'));
    assert.equal(renderProjectAssembly(assembly(),added),without);
    count++;
  }
  assert.equal(count,720);
});

test('member reorder, removal and addition preserve retained tokens and keep the entry independent', () => {
  const changed = { ...assembly(id(6),[id(2),id(1),id(3)]), entrySceneId:id(1) };
  const reordered = renderProjectAssembly(changed,before);
  assert.equal(reordered,before.replace(escaped(id(1))+',\r\n\t\t'+text(id(2)),[text(id(2)),escaped(id(1)),text(id(3))].join(',\r\n\t\t')));
  const reduced = renderProjectAssembly(assembly(undefined,[id(1)]),reordered);
  assert.ok(reduced.includes('"sceneIds" : [\r\n\t\t'+escaped(id(1))+'\r\n\t]'));
  const many = Array.from({ length:32 }, (_, i) => id(i+1));
  const expanded = renderProjectAssembly({ ...assembly(id(81),many),title:'New \\ "Q"',entrySceneId:id(31) },reduced);
  assert.ok(expanded.includes(escaped(id(1))+',\r\n\t\t'+text(id(2))));
  assert.ok(expanded.includes('"entrySceneId": '+text(id(31))));
  assert.equal(inspectProjectAssembly(expanded).value.sceneIds.length,32);
});

test('schema swaps stay exact when punctuation is compact or split across lines', () => {
  for (const separator of [',', ', ', ' ,\n ', '\t,\r\n\t', '\r,\r']) {
    const source = '{'+[parts.format,parts.title,parts.entrySceneId,parts.sceneIds,parts.schemaVersion.replace('2e0','1')].join(separator)+'}';
    const linked = renderProjectAssembly(assembly(id(6)),source);
    assert.equal(renderProjectAssembly(assembly(),linked),source);
    const all = renderProjectAssembly({ ...assembly(),title:'Updated' },linked);
    assert.equal(all,source.replace(parts.title,'"title":"Updated"'));
  }
  const one = text(assembly(undefined,[id(1)]));
  assert.equal(renderProjectAssembly(assembly(),one),text(assembly()));
});

test('unreadable sources, duplicate keys, overflow and ambiguous IDs fail closed, scalar callers still reject nested objects', () => {
  for (const source of ['{}','null',before.replace('"title"', '"title":"Shadow","title"'),before.slice(0,-8)]) {
    assert.throws(()=>renderProjectAssembly(assembly(),source));
  }
  const compact = text(assembly());
  const large = compact+' '.repeat(PROJECT_ASSEMBLY_FILE_MAX_BYTES - Buffer.byteLength(compact));
  assert.equal(renderProjectAssembly(assembly(),large),large);
  assert.throws(()=>renderProjectAssembly(assembly(id(6)),large));
  assert.throws(()=>renderProjectAssembly(assembly(id(1)),before));
  assert.throws(()=>renderProjectAssembly(assembly(undefined,[id(1),id(1)]),before));
  for (const source of [before,'{"flag":{}}','[]','[1]']) {
    assert.throws(()=>scalarObjectSource(source,()=>true,()=>{throw Error('scalar');}),/scalar/);
  }
});
