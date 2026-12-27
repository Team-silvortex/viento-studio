// Derive the deliberately shared secondary shortcut in a new fixture only.
// The archived checkpoint example and its imported source remain unchanged.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const from = await fs.realpath(process.env.VIENTO_CHECKPOINT_INPUT_SOURCE);
const to = path.resolve(process.env.VIENTO_CHECKPOINT_INPUT_SAMPLE);
assert.ok(from.startsWith('/tmp/') && to.startsWith('/tmp/') && !to.startsWith(from+'/') && from!==to);
assert.equal(await fs.realpath(path.dirname(to)),path.dirname(to));
for (const f of await fs.readdir(from,{recursive:true,withFileTypes:true})) assert.ok(f.isFile() || f.isDirectory());
const before = await fingerprint(from);
const read = async file => JSON.parse(await fs.readFile(path.join(from,file),'utf8'));
const { inputMapId } = await read('documents/projects/crossing.json');
assert.match(inputMapId,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const record = await read('metadata/documents/'+inputMapId+'.json');
assert.equal(record.id,inputMapId);
assert.equal(record.sourcePath,'documents/inputs/checkpoint.json');
const map = await read(record.sourcePath);
assert.deepEqual(map.actions,[{name:'save_checkpoint',keys:['KeyS']},{name:'continue_checkpoint',keys:['KeyC']}]);
const id = 'faa8f851-d79e-4603-b311-9f17f42dd156', sourcePath = 'documents/inputs/shared.json';
const write = (file,content) => fs.writeFile(path.join(to,file),JSON.stringify(content,null,2)+'\n',{flag:'wx'});
await fs.mkdir(to,{mode:0o700});
for (const entry of await fs.readdir(from)) {
  await fs.cp(path.join(from,entry),path.join(to,entry),{recursive:true,force:false,errorOnExist:true});
}
assert.deepEqual(await fingerprint(to),before);
await write(sourcePath,{...map,actions:[...map.actions,{name:'pause',keys:['KeyP','KeyS']}]});
await write('metadata/documents/'+id+'.json',{...record,id,sourcePath});
const after = await fingerprint(to);
assert.deepEqual(Object.keys(after).filter(name=>before[name]!==after[name]).sort(),
  [sourcePath,'metadata/documents/'+id+'.json'].sort());
assert.deepEqual(await fingerprint(from),before);
console.log('Checkpoint sample ready.',Object.keys(before).length,'files retained and 2 added.');
