// Inspect only the bound, unmodified Studio starter. Project membership and
// character identity are known here, after every scene has been resolved.
import { GODOT_PLATFORMER_COURSE_SCRIPT, GODOT_PLATFORMER_COURSE_DEFAULTS as defaults } from './godot-platformer-course-script.mjs';
import { inspectProjectStarterBindings } from './project-starter-bindings.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

function inspectParameters(parameters, initialY, sceneId, members, report) {
  const values = { ...defaults };
  let geometryValid = true;
  for (const [key, value] of Object.entries(parameters)) {
    if (!Object.hasOwn(defaults, key)) {
      report(key, 'parameter', 'Use only exported course parameters.', 'unknown');
    } else if (key === 'target_scene_id') {
      if (value !== '' && (!uuid(value) || value === sceneId || !members.has(value))) {
        report(key, 'target', 'Choose another assembly member or leave the finish target empty.', 'member');
      }
    } else if (!Number.isFinite(value) || Math.abs(value) > 1000000 || (key === 'zone_width' || key === 'zone_height') && value <= 0) {
      report(key, 'parameter', 'Use finite coordinates within ±1000000 and strictly positive zone sizes within that range.', 'number');
      geometryValid = false;
    } else values[key] = value;
  }
  if (!geometryValid) return;
  const { checkpoint_x, checkpoint_y, finish_x, finish_y, zone_width, zone_height, spawn_y, fall_y } = values;
  const changed = (...names) => names.find(name => values[name] !== defaults[name]) || names[0];
  if (Math.abs(finish_x - checkpoint_x) <= zone_width && Math.abs(finish_y - checkpoint_y) <= zone_height) {
    report(changed('finish_x', 'finish_y', 'checkpoint_x', 'checkpoint_y', 'zone_width', 'zone_height'),
      'overlap', 'Keep the checkpoint and finish areas separate, including their edges.', 'touch');
  }
  const failed = [
    ['spawn_y', spawn_y], ['checkpoint_y', checkpoint_y + zone_height / 2], ['finish_y', finish_y + zone_height / 2], ['fall_y', Number.isFinite(initialY) ? initialY : -Infinity],
  ].find(([, edge]) => edge >= fall_y);
  if (failed) report(changed('fall_y', failed[0], 'zone_height'), 'fall',
    'Place both spawn positions and both complete trigger areas above the fall line.', failed[0]);
}

export function inspectProjectPlatformerCourseReferences(inputScenes, documents = []) {
  return inspectProjectStarterBindings(inputScenes, documents, {
    starter: GODOT_PLATFORMER_COURSE_SCRIPT, code: 'build_platformer_course_', label: 'platformer course',
  }, (matches, sceneId, members) => {
    for (const { character, gravity, initialY, duplicate, parameters, report } of matches) {
      if (!character || !gravity || !Number.isFinite(initialY)) {
        report('', 'player', 'Bind the course to a character with gravity enabled.', 'motion');
      }
      if (duplicate) report('', 'player', 'Bind only one course controller to each player.', 'duplicate');
      inspectParameters(parameters, initialY, sceneId, members, report);
    }
  });
}
