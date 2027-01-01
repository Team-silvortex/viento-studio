import { userError } from './user-message.mjs';
import { sourceExtension } from './source-path.mjs';
import { parseDocument, isMap, isSeq, isScalar } from 'yaml';
import { parseTextContent } from './parser.mjs';
import { parserOptionsForSource } from './legacy-profile.mjs';
import { splitValueFields } from './document-values.mjs';
import { sectionFields } from './section-fields.mjs';
import { MEDIA_KINDS } from './media-format.mjs';

const invalid = message => userError(message, 400, 'field_draft_invalid');
const number = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

// Values point into the current draft, never the generated, lossy display index.
export function createDocumentFieldDraft(content, sourcePath, descriptor = {}, { includeSections = false, includeRulePaths = false } = {}) {
  const extension = sourceExtension(sourcePath).toLowerCase();
  const format = extension === '.json' ? 'json' : ['.yaml', '.yml'].includes(extension) ? 'yaml' : 'text';
  const fields = [];
  let omitted = 0;
  const groupFor = key => descriptor.fieldGroups?.find(group => group.fields.includes(key))?.title;
  const add = (field, rulePath) => {
    if (fields.length >= 2000) throw invalid('字段过多，请使用源码或分段编辑。');
    fields.push({ id: String(fields.length), ...field, ...(includeRulePaths && rulePath ? { rulePath } : {}) });
  };
  if (format === 'text') {
    const parsed = parseTextContent(content, sourcePath, { ...parserOptionsForSource(sourcePath, descriptor), captureSourceRanges: true });
    let section = '';
    const splitPaths = new Set();
    for (const block of parsed.blocks) {
      if (block.type === 'heading') section = block.level === 1 && block.title === parsed.title ? '' : block.title;
      if (block.type !== 'kv') continue;
      const path = includeRulePaths && (section ? [section, block.key] : [block.key]);
      const [start, end] = block.sourceRange;
      const value = content.slice(start, end).replace(/\r\n|\r/g, '\n');
      if (splitValueFields(value)) {
        if (path) splitPaths.add(JSON.stringify(path));
        const group = groupFor(block.key) ?? (section || block.key);
        for (const line of content.slice(start, end).matchAll(/[^\r\n]+/g)) {
          if (!line[0].trim()) continue;
          const named = line[0].match(/^(\s*[^:：]+[:：]\s*)(.+?)\s*$/);
          const numeric = !named && line[0].match(/^(\s*)([+\-−]?\d\S*)\s+(.+?)\s*$/);
          const label = named ? line[0].slice(0, named[1].length).replace(/[:：]\s*$/, '').trim() : numeric[3];
          const text = named ? named[2] : numeric[2], at = start + line.index + (named ? named[1].length : numeric[1].length);
          add({ key: block.key, group, label: group === block.key ? label : `${block.key} / ${label}`,
            kind: number.test(text) ? 'number' : 'string', value: text, start: at, end: at + text.length });
        }
        continue;
      }
      const kind = number.test(value) ? 'number' : /^(true|false)$/.test(value) ? 'boolean' : 'string';
      add({ key: block.key, group: groupFor(block.key) ?? section, label: block.key, kind, value, start, end }, path);
    }
    // A split block is still a use of the same name, even though it has
    // no editable parent row in Fields.
    if (splitPaths.size) for (const field of fields) {
      if (field.rulePath && splitPaths.has(JSON.stringify(field.rulePath))) field.ruleAmbiguous = true;
    }
    if (includeSections === true && !fields.length && descriptor.parserProfile !== 'legacy-hero') {
      const headings = new Map();
      if (includeRulePaths) for (const block of parsed.blocks) {
        if (block.type === 'heading' && block.level > 1) headings.set(block.title, (headings.get(block.title) ?? 0) + 1);
      }
      sectionFields(content, parsed.blocks, (field, body) => {
        // Count even headings whose prose or nested content cannot be a slot.
        if (!body && headings.get(field.label) > 1) field.ruleAmbiguous = true;
        add(field, body ? ['document', 'Body'] : [field.label]);
      });
      if (fields.length) return { format, fields, omitted, layout: 'sections' };
    }
  } else {
    const bom = content.startsWith('\uFEFF') ? 1 : 0, source = content.slice(bom);
    if (format === 'json') {
      try { JSON.parse(source); } catch { throw invalid('请先在源码中修正 JSON 语法，再编辑字段。'); }
    }
    // Bare CR is legal JSON whitespace but not a line break for the YAML
    // tokenizer. Only its scratch input changes. Ranges still index content.
    const tokens = format === 'json' ? source.replace(/\r(?!\n)/g, '\n') : source;
    const parsed = parseDocument(tokens, { keepSourceTokens: true, intAsBigInt: true, uniqueKeys: format !== 'json' });
    if (parsed.errors.length) throw invalid('请先在源码中修正 YAML 语法，再编辑字段。');
    const visit = (node, keys = [], depth = 0, mediaReference = false, named = includeRulePaths) => {
      if (depth > 40) throw invalid('字段层级过深，请使用源码编辑。');
      // Aliases, anchors and custom tags are shared or specially typed values.
      // Do not silently turn them into unrelated plain scalars.
      if (!node || node.anchor || node.tag) { omitted++; return; }
      if (isMap(node)) {
        if (!node.items.length) omitted++;
        // A sequence or repeated parent key cannot identify a durable slot.
        // Still expose its ordinary field spans to the author.
        const names = named && new Set(), repeated = new Set();
        if (named) for (const { key } of node.items) {
          if (isScalar(key) && names.has(key.value)) repeated.add(key.value);
          else if (isScalar(key)) names.add(key.value);
        }
        let typeField, srcField;
        for (const pair of node.items) {
          if (!isScalar(pair.key) || pair.key.value === null || pair.key.anchor || pair.key.tag) { omitted++; continue; }
          const field = visit(pair.value, [...keys, String(pair.key.value)], depth + 1,
            pair.key.value === 'src' && MEDIA_KINDS.includes(node.get('type')) ? node.get('type') : false,
            named && typeof pair.key.value === 'string' && !repeated.has(pair.key.value));
          if (pair.key.value === 'type') typeField = typeField === undefined && field?.kind === 'string' ? field : null;
          if (pair.key.value === 'src') srcField = srcField === undefined && field?.kind === 'string' ? field : null;
        }
        // Bind only direct, unique siblings within this map. Display labels
        // may repeat across array entries and are not field identities.
        if (typeField && srcField) srcField.mediaTypeFieldId = typeField.id;
      } else if (isSeq(node)) {
        if (!node.items.length) omitted++;
        node.items.forEach((value, index) => visit(value, [...keys, `[${index + 1}]`], depth + 1, false, false));
      } else if (isScalar(node) && node.range && ['string', 'number', 'bigint', 'boolean'].includes(typeof node.value)) {
        const kind = typeof node.value === 'bigint' ? 'number' : typeof node.value;
        const start = node.range[0] + bom, end = node.range[1] + bom;
        const raw = content.slice(start, end);
        const value = kind === 'number' && number.test(raw) ? raw : String(node.value);
        // A YAML block's header (unlike an ordinary scalar's comment)
        // is inside the replacement span. Retain its spacing and notes
        // beside the quoted replacement, including an empty final block.
        const header = node.srcToken?.type === 'block-scalar'
          ? node.srcToken.props.filter(token => token.type === 'space' || token.type === 'comment')
            .map(token => token.source).join('') : '';
        add({ key: keys[0] || '', group: groupFor(keys[0]) ?? (keys.length > 1 ? keys[0] : ''),
          label: keys.length > 1 ? keys.slice(1).join(' / ') : keys[0] || '$', kind, value, start, end, mediaReference,
          // A block scalar consumes its final line break. Keep the following key on a new line.
          suffix: header + (raw.match(/(?:\r\n|\r|\n)$/)?.[0] || '') }, named && keys.length ? keys : undefined);
        return fields.at(-1);
      } else omitted++;
    };
    visit(parsed.contents);
  }
  return { format, fields, omitted };
}
