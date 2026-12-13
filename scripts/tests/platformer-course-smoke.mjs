import { GODOT_PLATFORMER_COURSE_SCRIPT, GODOT_PLATFORMER_COURSE_DEFAULTS } from '../../engine/godot-platformer-course-script.mjs';
import { verifyRunnerEditor } from './helpers/runner-behavior-browser.mjs';

await verifyRunnerEditor({
  id: 'godot-platformer-course', name: 'course',
  content: GODOT_PLATFORMER_COURSE_SCRIPT, defaults: GODOT_PLATFORMER_COURSE_DEFAULTS,
  field: 'spawn_x', value: 296, screenshot: 'spawn.png',
  capabilities: ['project.scene-restart', 'project.pause'],
}, import.meta.url);
