import { GODOT_PLATFORMER_COURSE_SCRIPT, GODOT_PLATFORMER_COURSE_DEFAULTS } from '../../engine/godot-platformer-course-script.mjs';
import { verifyRunnerProposal } from './helpers/runner-behavior-lese.mjs';

await verifyRunnerProposal({
  name: 'course', content: GODOT_PLATFORMER_COURSE_SCRIPT, defaults: GODOT_PLATFORMER_COURSE_DEFAULTS,
  field: 'spawn_x', value: 296,
}, import.meta.url, process.argv[2], process.argv[3]);
