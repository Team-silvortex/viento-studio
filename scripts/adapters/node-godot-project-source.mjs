import path from 'node:path';
import { asPreviewError, previewError, describeGodotProject, nativeFileKind, readableGodotFile } from '../../engine/godot-project-preview.mjs';
import { sourceRoot, inspectSourceIndex } from './node-source-index.mjs';
import { createLocalSourceStore } from './node-source-store.mjs';

const skipped = new Set(['build', 'exports', 'node_modules']);
const policy = Object.freeze({
  journal: 'godot-edits',
  skip: (name, directory) => name.startsWith('.') && name !== '.gdignore' || directory && skipped.has(name),
  kind: nativeFileKind,
  reviewInfo: project => ({ mainScene: project.mainScene }),
  readable: readableGodotFile,
  metadata() {
    let config;
    const sceneUids = new Map();
    return {
      sample(name) {
        if (name === 'project.godot') return { text: true };
        if (/\.tscn$/i.test(name)) return { header: 4096 };
      },
      observe(name, text) {
        if (name === 'project.godot') { config = text; return; }
        const uid = /^\s*\[gd_scene[^\]\n]*\buid="(uid:\/\/[a-z0-9]+)"/.exec(text)?.[1];
        if (uid) sceneUids.set(uid, sceneUids.has(uid) ? null : name);
      },
      describe(files) {
        if (config === undefined) throw previewError('godot_source_invalid');
        return describeGodotProject(config, files, sceneUids);
      },
    };
  },
});

export function nativeProjectRoot(selected) {
  try {
    const absolute = sourceRoot(selected);
    return path.basename(absolute) === 'project.godot' ? sourceRoot(path.dirname(absolute)) : absolute;
  } catch (error) { throw asPreviewError(error); }
}

export const godotSourceStore = root => createLocalSourceStore(root, policy);

// The runner materializes a fresh launch tree through the same index policy.
export async function inspectNativeProject(root, options) {
  try { return await inspectSourceIndex(root, policy, options); }
  catch (error) { throw asPreviewError(error); }
}
