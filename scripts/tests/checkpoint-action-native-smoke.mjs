// Replay verified snapshots from the action or binding browser driver.
// Each case owns a new build and slot. Launch a fresh process per key.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { validateGameProgressProfile } from '../../engine/game-progress.mjs';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT } from '../../engine/godot-checkpoint-progress-script.mjs';
import { GODOT_PLATFORMER_COURSE_SCRIPT } from '../../engine/godot-platformer-course-script.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { runHostedWindow, progressDriver } from './helpers/hosted-progress-window.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [editor, directory, mode] = process.argv.slice(2);
assert.ok(mode === undefined || mode === '--bindings');
const bindingMode = mode === '--bindings';
const variant = bindingMode ? 'binding' : 'action';
const inputRecord = path.join(editor,variant+'s.json');
const groups = bindingMode ? ['remove','add'] : ['save','continue'];
for (const dir of [editor,directory]) assert.ok(dir?.startsWith('/tmp/') && path.resolve(dir) === dir);
assert.equal(await fs.realpath(editor),editor);
assert.equal(await fs.realpath(path.dirname(directory)),path.dirname(directory));
assert.ok(!directory.startsWith(editor+'/'));
const tool = process.env.VIENTO_GODOT_BIN;
assert.ok(tool && path.isAbsolute(tool));
const read = async file => JSON.parse(await fs.readFile(file,'utf8'));
const digest = async file => hash(await fs.readFile(file));
const grant = path.join(root,'docs/test-results/checkpoint-progress/checkpoint-profile.json');
const profile = validateGameProgressProfile(await read(grant));
const inputs = await read(inputRecord);
assert.ok(inputs.ok && inputs.format === 'viento-checkpoint-'+variant+'-check');
assert.deepEqual(inputs.before,inputs.after);
assert.equal(inputs.gameId,profile.assemblyId);
assert.equal(inputs.driverVersion,await digest(path.join(root,'scripts/tests/checkpoint-'+variant+'-smoke.mjs')));
await fs.mkdir(directory,{ mode:0o700 });
const files = [progressDriver,'scripts/tests/helpers/hosted-progress-window.mjs','scripts/project-build.mjs',
  'scripts/tests/checkpoint-action-native-smoke.mjs','engine/godot-checkpoint-progress-script.mjs','engine/input-map-action.mjs'];
const report = { format:'viento-checkpoint-'+variant+'-runs',schemaVersion:1,ok:false,startedAt:new Date().toISOString(),
  node:process.version,godot:await digest(tool),profile:await digest(grant),input:await digest(inputRecord),
  sources:Object.fromEntries(await Promise.all(files.map(async f=>[f,await digest(path.join(root,f))]))),cases:{} };
const key = (key,ms) => ({ key,ms });

async function exercise(prefix,group) {
  const rebound = group === 'continue', alternate = group === 'add';
  const given = inputs.cases[prefix], author = path.join(editor,prefix+'-final');
  assert.ok(given.ok);
  assert.equal(await fs.realpath(author),author);
  for (const f of await fs.readdir(author,{recursive:true,withFileTypes:true})) assert.ok(f.isFile() || f.isDirectory());
  const before = await fingerprint(author);
  assert.deepEqual(before,given.snapshot);
  const map = 'documents/inputs/checkpoint.json';
  assert.equal(before[map],given.after[map]);
  assert.deepEqual(before,{...inputs.before,[map]:given.after[map]});
  const controls = await read(path.join(author,map));
  assert.deepEqual(controls.actions.find(a=>a.name === 'continue_checkpoint').keys,alternate ? ['KeyC','KeyT'] : [rebound?'KeyA':'KeyC']);
  if (bindingMode) assert.deepEqual(controls.actions.find(a=>a.name === 'pause').keys,['KeyP']);
  assert.deepEqual(controls.actions.find(a=>a.name === 'save_checkpoint').keys,['KeyS']);
  if (rebound) assert.deepEqual(controls.actions.find(a=>a.name === 'menu').keys,['KeyP','KeyC']);
  const { bindings,sceneObjectId:scene } = await read(path.join(author,'documents/behaviors/course.json'));
  const course = bindings[0], companion = bindings.at(-1);
  assert.equal(await fs.readFile(path.join(author,'documents/scripts/checkpoint.txt'),'utf8'),GODOT_CHECKPOINT_PROGRESS_SCRIPT);
  assert.equal(await fs.readFile(path.join(author,'documents/scripts/course.txt'),'utf8'),GODOT_PLATFORMER_COURSE_SCRIPT);
  assert.equal(companion.parameters.course_binding_id,course.bindingId);
  const [flag,falls] = profile.keys, slot = 'course.' + course.bindingId + '.slot';
  assert.equal(flag,'course.'+course.bindingId+'.checkpoint');
  const dir = path.join(directory,prefix), dataRoot = path.join(dir,'slots'), build = path.join(dir,'build');
  await fs.mkdir(dir);
  const env = { ...process.env,VIENTO_PROGRESS_WINDOW_TITLE:'Sky Crossing',XDG_CACHE_HOME:path.join(dir,'cache'),
    XDG_CONFIG_HOME:path.join(dir,'config'),XDG_DATA_HOME:path.join(dir,'data'),PULSE_SERVER:'unix:/nonexistent' };
  execFileSync(process.execPath,['scripts/project-build.mjs','--command','build','--root',author,'--target',inputs.gameId,
    '--tool',tool,'--output',build,'--timeout-ms','90000'],{ cwd:root,env,encoding:'utf8',timeout:120000,maxBuffer:32*1024**2 });
  const manifest = await read(path.join(build,'build.json'));
  const store = createGameProgressStore({ profile,dataRoot });
  const inventory = await fingerprint(build);
  const result = report.cases[prefix] = { map:before[map],snapshotId:manifest.snapshotId,buildId:manifest.buildId,
    tool:manifest.tool,backend:manifest.backend.version,buildFiles:Object.keys(inventory).length,runs:[] };
  const capture = name=>({capture:path.join(dir,name+'.png')});
  async function play(name,actions) {
    const { record,input } = await runHostedWindow({ root,env,build,tool,grant,dataRoot,actions });
    assert.equal(record.lifecycle.completed,true);
    assert.equal(record.snapshotId,manifest.snapshotId);
    const player = record.runtime.actors.find(row=>row.instanceId===course.instanceId);
    assert.equal(player.positionCurrent,true);
    const project = record.runtime.project;
    const run = { name,sessionId:record.sessionId,input:input.map(x=>x.capture?path.basename(x.capture):x),
      progress:record.progress,visits:project.visits.map(x=>x.sceneId),position:player.position,
      state:Object.fromEntries(project.sharedState.entries.map(row=>[row.key,row.value])),
      events:record.events.filter(e=>e.event==='event-publish').map(e=>e.name),
      slot:record.events.filter(e=>e.event==='state' && e.key===slot && e.bindingId===companion.bindingId).map(e=>e.value),
      captures:Object.fromEntries(await Promise.all(actions.filter(x=>x.capture).map(async x=>[path.basename(x.capture),await digest(x.capture)]))) };
    // Each successful launch appends exactly one ledger. Account for it,
    // re-read that receipt and pin it across every subsequent launch.
    assert.match(record.sessionId,/^[a-f0-9-]{36}$/);
    const relative = 'sessions/' + record.sessionId + '/session.json', file = path.join(build,relative);
    assert.equal(Object.hasOwn(inventory,relative),false);
    assert.deepEqual(await read(file),record);
    run.receipt = inventory[relative] = await digest(file);
    assert.deepEqual(await fingerprint(build),inventory);
    result.runs.push(run);
    console.log(prefix,name,run.events.join(', '),run.state[slot]);
    return run;
  }
  assert.equal((await store.read()).status,'missing');
  const first = await play('save',[key('Right',790),capture('active'),key('s',750),{wait:400},capture('saved')]);
  assert.equal(first.progress.initial.status,'missing');
  assert.deepEqual(first.events,['hazard.entered','health.hurt','course.checkpoint']);
  const checkpoint = await store.read();
  assert.equal(checkpoint.status,'ready');
  assert.equal(checkpoint.generation,1);
  assert.deepEqual(checkpoint.entries,[{key:flag,value:true}]);
  assert.deepEqual(first.progress.receipts,[{requestId:1,status:'saved',revision:checkpoint.revision}]);
  assert.deepEqual(first.slot.slice(-2),['pending','saved']);
  if (rebound || group === 'remove') {
    const old = await play(rebound?'old-continue':'before-add',[key(rebound?'c':'t',240),{wait:520},capture('unchanged')]);
    assert.deepEqual(old.progress.initial,checkpoint);
    assert.deepEqual(old.progress.receipts,[]);
    assert.deepEqual(old.visits,[scene]);
    assert.deepEqual(old.events,[]);
    assert.notEqual(old.state[flag],true);
    assert.notEqual(old.state[slot],'continued');
    assert.deepEqual(await store.read(),checkpoint);
  }
  for (const shortcut of alternate ? ['c','t'] : [rebound?'a':'c']) {
    const suffix = shortcut === 't' ? '-secondary' : '';
    const next = await play('continue'+suffix,[capture('prompt'+suffix),key(shortcut,240),{wait:520},capture('continued'+suffix)]);
    assert.deepEqual(next.progress.initial,checkpoint);
    assert.deepEqual(next.progress.receipts,[]);
    assert.deepEqual(next.visits,[scene,scene]);
    assert.deepEqual(next.events,['course.respawn']);
    assert.equal(next.state[flag],true);
    assert.equal(next.state[slot],'continued');
    assert.equal(next.state[falls],0);
    assert.equal(next.state.health,2);
    assert.equal(next.position[0],course.parameters.spawn_x);
    assert.ok(Math.abs(next.position[1]-420)<1);
    assert.deepEqual(await store.read(),checkpoint);
  }
  assert.equal(new Set(result.runs.map(r=>r.sessionId)).size,result.runs.length);
  assert.deepEqual(await store.read(),checkpoint);
  assert.deepEqual(await fingerprint(build),inventory);
  assert.deepEqual(await fingerprint(author),before);
  result.unchanged = true;
}
try {
  for (const name of groups) {
    for (const route of ['editor','lese']) await exercise(name+'-'+route,name);
    assert.equal(report.cases[name+'-editor'].snapshotId,report.cases[name+'-lese'].snapshotId);
  }
  assert.notEqual(report.cases[groups[0]+'-editor'].snapshotId,report.cases[groups[1]+'-editor'].snapshotId);
  report.ok = true;
} catch(error) {
  report.failure = String(error.stack || error);
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(directory,'runtime.json'),json(report),{flag:'wx'});
}
