// Only the complete starter has this advisory contract. Byte identity and
// build diagnostics still use the original saved source.
import { GODOT_CHARACTER_HEALTH_DEFAULTS, GODOT_CHARACTER_HEALTH_SCRIPT } from './godot-character-health-script.mjs';
import { captureScriptParameterContract } from './script-parameter-interface.mjs';

const limit = 64 * 1024;
const representations = new Set([GODOT_CHARACTER_HEALTH_SCRIPT, GODOT_CHARACTER_HEALTH_SCRIPT.replaceAll('\n', '\r\n')]
  .flatMap(source => [source, '\uFEFF' + source]).filter(source => new TextEncoder().encode(source).length <= limit));

export function hasGodotCharacterHealthParameterDeclaration(content) {
  return typeof content === 'string' && content.length <= limit && representations.has(content);
}

export function discoverGodotCharacterHealthParameterContract(content) {
  if (!hasGodotCharacterHealthParameterDeclaration(content)) return null;
  return captureScriptParameterContract({ format: 'viento-script-parameters', schemaVersion: 1,
    backendId: 'org.viento.godot4', language: 'gdscript', status: 'ready',
    parameters: Object.entries(GODOT_CHARACTER_HEALTH_DEFAULTS).map(([name, defaultValue]) =>
      ({ name, type: typeof defaultValue, defaultValue, referenceKind: '' })) });
}
