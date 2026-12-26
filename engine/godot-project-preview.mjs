import { SOURCE_LIMITS, sourceError } from './source-limits.mjs';

// A native project is a reviewed set of files. It never claims a World ID,
// a generated build or a Viento gameplay protocol.
export const GODOT_SOURCE_LANGUAGE = Object.freeze({
  namespace: 'godot', fileScope: 'godot-source', searchScope: 'godot-search', info: 'source_info', page: 'source',
});

export const GODOT_PREVIEW_LIMITS = Object.freeze({
  ...SOURCE_LIMITS, diagnostics: 64, importMs: 120000, windowMs: 3600000,
});

export const previewError = sourceError;

// Existing preview clients keep their stable error and warning identifiers.
// Only the adapter translates errors. The shared workspace owns no engine IDs.
export const previewCode = code => code?.replace(/^workspace_/, 'godot_') ?? code;
export function asPreviewError(error) {
  if (error?.errorCode?.startsWith('workspace_')) return previewError(previewCode(error.errorCode), error.statusCode);
  return error;
}

export function nativeFileKind(name) {
  if (name === 'project.godot') return 'project';
  if (/\.(tscn|scn)$/i.test(name)) return 'scene';
  if (/\.(gd|gdshader|gdshaderinc|cs|lese)$/i.test(name)) return 'script';
  return 'resource';
}

export function readableGodotFile(name, bytes) {
  return bytes <= GODOT_PREVIEW_LIMITS.sourceBytes
    && (name === 'project.godot' || /\.(tscn|tres|gd|gdshader|gdshaderinc|cs|lese|cfg|gdextension|json)$/i.test(name));
}

// Read just the strings needed for the preview. Import and runtime validation
// still belong to Godot. Do not evaluate project expressions or load plugins.
export function describeGodotProject(text, files, sceneUids) {
  let section = '', version = false, name = '', entry = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) continue;
    if (line.startsWith('[')) { section = line.split(']')[0].slice(1).trim(); continue; }
    if (section === '' && /^config_version\s*=\s*5\s*(?:;.*)?$/.test(line)) version = true;
    if (section !== 'application') continue;
    const match = /^(config\/name|run\/main_scene)\s*=\s*("(?:[^"\\]|\\.)*")\s*(?:;.*)?$/.exec(line);
    if (!match) continue;
    let value;
    try { value = JSON.parse(match[2]); } catch { continue; }
    if (match[1] === 'config/name') name = value;
    else entry = value;
  }
  if (!version) throw previewError('godot_project_format');
  const mainScene = entry.startsWith('res://') ? entry.slice(6) : sceneUids.get(entry);
  if (!mainScene || !files.some(file => file.path === mainScene && file.kind === 'scene')) {
    throw previewError('godot_entry_missing');
  }
  return { name: name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 160) || 'Godot',
    mainScene, entry, scenes: files.filter(f => f.kind === 'scene').length, scripts: files.filter(f => f.kind === 'script').length };
}
