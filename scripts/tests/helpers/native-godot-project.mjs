import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';

export const linux = { skip: process.platform !== 'linux' && 'Linux native project snapshots require /proc' };
export const validScript = 'extends Node\nfunc _ready():\n    print("STATION_READY")\n    get_tree().quit()\n';
export const brokenScript = 'extends Node\nfunc _ready():\n    var broken =\n';
export function config(entry = 'res://main.tscn') {
  return 'config_version=5\n[application]\nconfig/name="Twilight Station"\nrun/main_scene="' + entry +
    '"\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n';
}

export async function nativeProject(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-station-'));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 }));
  const folder = path.join(root, 'Station sample');
  const write = async (file, text) => {
    const dest = path.join(folder, file);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, text);
  };
  await write('project.godot', config());
  await write('main.tscn', '[gd_scene load_steps=2 format=3 uid="uid://b1zzfz7aa4jg4"]\n' +
    '[ext_resource type="Script" path="res://scripts/start.gd" id="1"]\n' +
    '[node name="Station" type="Node"]\nscript = ExtResource("1")\n');
  await write('scripts/start.gd', validScript);
  const fingerprint = async () => {
    const entries = (await fs.readdir(folder, { recursive: true })).sort();
    const hash = createHash('sha256');
    for (const file of entries) {
      const location = path.join(folder, file);
      hash.update(file + '\0');
      if ((await fs.lstat(location)).isFile()) hash.update(await fs.readFile(location));
    }
    return hash.digest('hex');
  };
  return { root, folder, project: path.join(folder, 'project.godot'), write, fingerprint };
}

// Exercise the real process owner, working directory and argument list
// without requiring a display or installing an editor on CI.
export async function simulatedEditor({ root, folder }, behavior = 'finish') {
  const executable = path.join(root, 'test editor');
  const script = [
    '#!' + process.execPath,
    'const fs = require("node:fs"), path = require("node:path");',
    'const assert = require("node:assert/strict");',
    'const action = ' + JSON.stringify(behavior) + ';',
    'const authors = ' + JSON.stringify(folder) + ';',
    'const cwd = process.cwd(), home = process.env.HOME;',
    'assert.notEqual(cwd,authors); assert(!home.startsWith(authors));',
    'assert.equal(process.env.VIENTO_SESSION_TOKEN,undefined);',
    'assert.equal(process.env.VIENTO_GODOT_PROJECT,undefined);',
    'assert.equal(process.env.VIENTO_LESELANG_WORKER,undefined);',
    'assert.equal(process.env.XDG_DATA_HOME,path.join(home,"data"));',
    'const args=process.argv.slice(2);',
    'fs.appendFileSync(path.join(__dirname, "calls"),JSON.stringify({home,cwd,args})+"\\n");',
    'if(args[0]==="--version"){assert.equal(cwd,home); console.log(action==="old" ? "3.5" : "4.4.stable"); process.exit(0);}',
    'assert.equal(cwd,path.join(home,"project"));assert(fs.existsSync("main.tscn"));',
    'assert(!fs.existsSync(".git"));assert(!fs.existsSync(".viento"));',
    'if(args.length){',
    '  assert.deepEqual(args,["--headless","--import"]);assert(!fs.existsSync(".godot"));',
    '  fs.mkdirSync(".godot");fs.writeFileSync(".godot/cache","imported");',
    '  fs.appendFileSync("project.godot","; imported\\n");',
    '  if(action==="parse")console.error("SCRIPT ERROR: Parse Error: bad syntax\\n at: reload (res://scripts/start.gd:3)");',
    '  process.exit(0);',
    '}',
    'assert.equal(fs.readFileSync(".godot/cache","utf8"),"imported");',
    'fs.writeFileSync(path.join(home,"save"),"temporary");',
    'console.log("VIENTO_EVENT opaque game output");',
    'if(action==="wait")setInterval(()=>{},1000);',
    'if(action==="error"){console.error("ERROR: runtime fault"); process.stdout.write("x".repeat(48000));}',
    'if(action==="flood")process.stdout.write("y".repeat(2 * 1024 * 1024));',
    'if(action==="exit")process.exit(42);',
  ];
  await fs.writeFile(executable, script.join('\n') + '\n', { mode: 0o700 });
  return executable;
}
export async function calls({ root }) {
  const data = await fs.readFile(path.join(root, 'calls'), 'utf8');
  return data.trim().split('\n').map(line => JSON.parse(line));
}
export const review = ({ reviewId, snapshotId }) => ({ reviewId, snapshotId });
export const output = jobId => ({ jobId, logAfter: 0, eventAfter: 0 });
