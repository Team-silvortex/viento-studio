import { SOURCE_LIMITS } from './source-limits.mjs';

// A plain folder opts into known text formats only. Text is still decoded
// strictly on demand. A suffix never causes an import or program execution.
const code = /\.(?:rs|wgsl|glsl|vert|frag|c|cc|cpp|h|hpp|cs|java|kt|swift|go|py|lua|rb|sh|js|jsx|mjs|cjs|ts|tsx|html?|css|vue|svelte|gd|gdshader|lese|nuis)$/i;
const config = /\.(?:toml|ron|ya?ml|jsonc?|ini|cfg|xml|properties|csv|tsv)$/i;
const prose = /\.(?:txt|md|mdx|rst|org|adoc)$/i;
const special = /^(?:Cargo\.lock|Makefile|CMakeLists\.txt|Dockerfile|README|LICENSE|CHANGELOG)$/i;
export function folderFileKind(relative) {
  const name = relative.split('/').at(-1);
  if (code.test(name)) return 'code';
  if (config.test(name)) return 'config';
  if (prose.test(name) || special.test(name)) return 'text';
  return null;
}
export const readableFolderFile = (relative, bytes) =>
  bytes <= SOURCE_LIMITS.sourceBytes && folderFileKind(relative) !== null;
