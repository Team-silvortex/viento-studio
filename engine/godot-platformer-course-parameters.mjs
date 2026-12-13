// Match the complete official starter before offering any missing parameters.
// BOM and line endings affect the saved revision but not these advisory defaults.
import { GODOT_PLATFORMER_COURSE_DEFAULTS, GODOT_PLATFORMER_COURSE_SCRIPT } from './godot-platformer-course-script.mjs';
import { captureScriptParameterContract } from './script-parameter-interface.mjs';

const limit = 64 * 1024;
const representations = new Set([GODOT_PLATFORMER_COURSE_SCRIPT, GODOT_PLATFORMER_COURSE_SCRIPT.replaceAll('\n', '\r\n')]
  .flatMap(source => [source, '\uFEFF' + source]).filter(source => new TextEncoder().encode(source).length <= limit));

export function hasGodotPlatformerCourseParameterDeclaration(content) {
  return typeof content === 'string' && content.length <= limit && representations.has(content);
}

export function discoverGodotPlatformerCourseParameterContract(content) {
  if (!hasGodotPlatformerCourseParameterDeclaration(content)) return null;
  return captureScriptParameterContract({ format: 'viento-script-parameters', schemaVersion: 1,
    backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready',
    parameters: Object.entries(GODOT_PLATFORMER_COURSE_DEFAULTS).map(([name, defaultValue]) =>
      ({ name, type: typeof defaultValue, defaultValue, referenceKind: '' })) });
}
