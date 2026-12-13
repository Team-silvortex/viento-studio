// Run with the Chrome path first, then --proposal <browser-output> <workspace-archive>.
import { GODOT_CHARACTER_HEALTH_SCRIPT, GODOT_CHARACTER_HEALTH_DEFAULTS } from '../../engine/godot-character-health-script.mjs';
import { verifyRunnerEditor } from './helpers/runner-behavior-browser.mjs';
import { verifyRunnerProposal } from './helpers/runner-behavior-lese.mjs';

const health = {
  id: 'godot-character-health', name: 'health',
  content: GODOT_CHARACTER_HEALTH_SCRIPT, defaults: GODOT_CHARACTER_HEALTH_DEFAULTS,
  field: 'max_health', value: 2, screenshot: 'health.png',
  capabilities: ['physics.character2d', 'behavior.gdscript'],
};

if (process.argv[2] === '--proposal') {
  await verifyRunnerProposal(health, import.meta.url, process.argv[3], process.argv[4]);
} else {
  await verifyRunnerEditor(health, import.meta.url);
}
