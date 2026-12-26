// Compatibility profile for the existing preview API and grant names.
import { GODOT_SOURCE_LANGUAGE } from './godot-project-preview.mjs';
import { sourceProtocol } from './leselang-source.mjs';

export const GODOT_SOURCE_PROTOCOL = sourceProtocol(GODOT_SOURCE_LANGUAGE, 'godot');
export { sourcePage as godotSourcePage } from './leselang-source.mjs';
