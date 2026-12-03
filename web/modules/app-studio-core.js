import { initializeStudioCore, getStudioCoreMetadata } from '../../engine/studio-core.mjs';
import { loadBrowserCore } from './studio-core-loader.js';

if (!getStudioCoreMetadata().ready) await initializeStudioCore(loadBrowserCore);
