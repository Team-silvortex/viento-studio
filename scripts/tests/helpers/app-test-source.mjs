// Source discovery and optional case reports must see the same authoring
// code. Generated copies beside the checkout do not add suites or evidence.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { selectBuildOutputs } from '../../lib/build-output-policy.mjs';

const application = ['engine', 'scripts', 'web', 'mobile', 'desktop'];
const native = ['src-tauri/src', 'crates/viento-studio-core/src', 'crates/viento-bevy-runtime/src'];
const manifests = ['package.json', 'package-lock.json', 'scripts/lib/build-output-layout.json',
  'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock', 'crates/viento-studio-core/Cargo.toml',
  'crates/viento-studio-core/Cargo.lock', 'crates/viento-bevy-runtime/Cargo.toml',
  'crates/viento-bevy-runtime/Cargo.lock'];
const layout = JSON.parse(fs.readFileSync(new URL('../../lib/build-output-layout.json', import.meta.url), 'utf8'));
const generated = new Set([...selectBuildOutputs(layout).map(item => item.path), 'web/data', 'desktop/dist']);
const ignored = new Set(['node_modules', '.git', '.tmp', '__pycache__']);

function sourceFiles(root, folders, pattern) {
  const files = [];
  function visit(folder) {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const file = folder + '/' + entry.name;
      if (generated.has(file) || file.startsWith('desktop/.resources-')) continue;
      if (entry.isDirectory() && !ignored.has(entry.name)) visit(file);
      if (entry.isFile() && pattern.test(file)) files.push(file);
    }
  }
  for (const folder of folders) if (fs.existsSync(path.join(root, folder))) visit(folder);
  return files;
}

export function appJavaScriptFiles(root) {
  return sourceFiles(root, application, /\.(?:mjs|js)$/).sort();
}

// Include uncommitted edits. Fixtures, installed binaries and interactive
// evidence still need independent identity and verification.
export function appTestSource(root) {
  const hash = createHash('sha256');
  const files = sourceFiles(root, [...application, ...native], /\.(?:[cm]?js|ts|rs|py|gd|html|css)$/);
  for (const name of manifests) if (fs.existsSync(path.join(root, name))) files.push(name);
  for (const name of files.sort()) {
    const digest = createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest();
    hash.update(name).update('\0').update(digest);
  }
  return hash.digest('hex');
}
