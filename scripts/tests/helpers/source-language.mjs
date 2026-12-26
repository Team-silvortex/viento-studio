import { review } from './source-folder.mjs';

export function descriptor(view, path, action, line = 1, column = 1) {
  const index = view.project.files.findIndex(file => file.path === path);
  if (index === -1) throw Error('Missing fixture file ' + path);
  return { ...review(view), revision: 0, drafts: [], query: { index, action, line, column } };
}
