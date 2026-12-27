import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

function relative(root, cwd, file) {
  const result = path.relative(root, path.resolve(cwd, file)).split(path.sep).join('/');
  if (!file || !result || result === '..' || result.startsWith('../') || path.isAbsolute(result)) {
    throw Error('Choose a path within this repository.');
  }
  return result;
}

async function changed(root) {
  const git = async args => {
    const { stdout } = await promisify(execFile)('git', ['--no-optional-locks', ...args],
      { cwd: root, maxBuffer: 16 * 1024 * 1024 });
    return stdout.split('\0').filter(Boolean);
  };
  return [...await git(['diff', '--cached', '--no-ext-diff', '--name-only', '--no-renames', '-z', '--']),
    ...await git(['ls-files', '--modified', '--deleted', '--others', '--exclude-standard', '-z', '--'])];
}

// Filter Git's NUL-delimited output as literal paths. No pathspec, glob or
// filesystem lookup is needed for deleted files or the old name of a rename.
export async function testInputs({ root, cwd = process.cwd(), files, includeChanges, under = [] }) {
  if (under.length && !includeChanges) throw Error('--under requires --changed.');
  const explicit = files.map(file => relative(root, cwd, file));
  const prefixes = new Set(under.map(file => relative(root, cwd, file)));
  const paths = new Set(explicit);
  if (includeChanges) {
    const filters = [...prefixes];
    for (const file of await changed(root)) {
      if (!filters.length || filters.some(prefix => file === prefix || file.startsWith(prefix + '/'))) paths.add(file);
    }
  }
  return [...paths].sort();
}
