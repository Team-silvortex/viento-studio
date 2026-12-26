import { LANGUAGE_LIMITS } from './source-language.mjs';

// A conservative line index for folders without a compiler. These are
// declaration candidates, never a type inference or a runtime diagnostic.
const patterns = {
  gdscript: /^\s*(?:@\w+(?:\([^)]*\))?\s+)*(?:static\s+)?(func|class_name|class|signal|enum|const|var)\s+([$_\p{ID_Start}][$_\p{ID_Continue}]*)/du,
  rust: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:(?:async|unsafe|const)\s+)*(fn|struct|enum|trait|mod|type|const|static)\s+([_\p{ID_Start}][_\p{ID_Continue}]*)/du,
  python: /^\s*(?:async\s+)?(def|class)\s+([_\p{ID_Start}][_\p{ID_Continue}]*)/du,
  script: /^\s*(?:(?:export|default|async|declare|abstract)\s+)*(function|class|interface|type|enum|const|let|var)\s+([$_\p{ID_Start}][$_\p{ID_Continue}]*)/du,
  lese: /^\s*(fn)\s+([_\p{ID_Start}][_\p{ID_Continue}]*)/du,
};
export const scriptLanguages = Object.freeze({
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascriptreact',
  ts: 'typescript', tsx: 'typescriptreact',
});

function identifier(text, offset) {
  for (const match of text.matchAll(/[$_\p{ID_Start}][$_\p{ID_Continue}]*/gu)) {
    if (match.index > offset) break;
    if (offset <= match.index + match[0].length) return match[0];
  }
}

function declarations(languages, pattern) {
  return { id: 'declarations', languages, actions: ['symbols', 'definition'], related: ['definition'],
    analyze({ action, document, offset, documents }) {
      const items = [];
      const target = action === 'definition' ? identifier(document.text, offset) : null;
      if (target === undefined) return { items };
      for (const { text, index } of documents) {
        for (const line of text.matchAll(/[^\n]+/g)) {
          const match = pattern.exec(line[0]);
          if (!match || target && match[2] !== target) continue;
          const [from, to] = match.indices[2];
          items.push({ index, start: line.index + from, end: line.index + to, label: match[1] + ' ' + match[2] });
          if (items.length > LANGUAGE_LIMITS.items) return { items };
        }
      }
      return { items };
    },
  };
}

export const declarationProviders = [
  declarations({ gd: 'gdscript' }, patterns.gdscript),
  declarations({ rs: 'rust' }, patterns.rust),
  declarations({ py: 'python' }, patterns.python),
  declarations({ lese: 'lese' }, patterns.lese),
  declarations(scriptLanguages, patterns.script),
];
