// Match the complete official starter before offering any missing parameters.
// BOM and line endings affect the saved revision but not these advisory defaults.
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT } from './godot-checkpoint-progress-script.mjs';
import { captureScriptParameterContract } from './script-parameter-interface.mjs';

const limit = 64 * 1024;
const representations = new Set([GODOT_CHECKPOINT_PROGRESS_SCRIPT, GODOT_CHECKPOINT_PROGRESS_SCRIPT.replaceAll('\n', '\r\n')]
  .flatMap(source => [source, '\uFEFF' + source]).filter(source => new TextEncoder().encode(source).length <= limit));

export function hasGodotCheckpointProgressParameterDeclaration(content) {
  return typeof content === 'string' && content.length <= limit && representations.has(content);
}

export function discoverGodotCheckpointProgressParameterContract(content) {
  if (!hasGodotCheckpointProgressParameterDeclaration(content)) return null;
  return captureScriptParameterContract({ format: 'viento-script-parameters', schemaVersion: 1,
    backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready',
    parameters: [{ name: 'course_binding_id', type: 'string', defaultValue: '', referenceKind: '' }] });
}
