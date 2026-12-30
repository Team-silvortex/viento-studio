import {
  countItemPairs, createVientoCatalog, getPurposeGroup, hasVientoTemplate, vientoCategory, vientoTab,
} from './viento-catalog.mjs';

export function projectCategories(workspace) {
  return Boolean(workspace?.projectTypes || workspace?.version === 3);
}

// The example badge and studio profile do not choose a renderer. A layout
// or a project-owned type always takes precedence over historical names.
export function usesVientoDisplay(doc, workspace) {
  return !projectCategories(workspace) && doc?.layout?.schemaVersion !== 'viento-layout-v1' && hasVientoTemplate(doc);
}

export function displayCategory(doc, workspace) {
  return usesVientoDisplay(doc, workspace) ? vientoCategory(doc) : doc?.category || 'other';
}

export function matchesTab(doc, tab = 'all', workspace) {
  if (tab === 'all') return true;
  if (tab.startsWith('type:')) return doc?.category === tab.slice(5);
  return !projectCategories(workspace) && vientoTab(doc) === tab;
}

// Search author-facing values, including nested typed blocks. Never stringify
// the entire row: private editor caches and unsaved bytes are out of scope.
export function collectSearchText(doc) {
  const pieces = new Set(), seen = new Set();
  function add(value) {
    if (value === undefined) return;
    if (value === null || typeof value !== 'object') {
      const text = String(value).trim().toLowerCase();
      if (text) pieces.add(text);
    } else if (!seen.has(value)) {
      seen.add(value);
      if (Array.isArray(value)) value.forEach(add);
      else for (const [key, nested] of Object.entries(value)) { add(key); add(nested); }
    }
  }
  function blocks(list) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item) continue;
      for (const key of ['type', 'title', 'anchor', 'key', 'text', 'value', 'header', 'rows', 'items', 'alt', 'caption']) add(item[key]);
      blocks(item.blocks);
    }
  }
  add(doc.meta?.title);
  add(doc.source?.path || doc.sourcePath || doc.meta?.source);
  for (const key of ['title', 'name', 'path', 'group', 'category', 'type', 'fields', 'content']) add(doc[key]);
  blocks(doc.sections);
  blocks(doc.blocks);
  blocks(doc.outline);
  blocks(doc.layout?.sections);
  return [...pieces].join('\n');
}

function ownership(rows, links) {
  const paths = new Map(rows.filter(row => row.path).map(row => [row.path, row]));
  const parents = new Map(), children = new Map();
  const ownerRefs = new Map(), childRefs = new Map();
  function reference(table, row, target, slot) {
    if (!table.has(row)) table.set(row, new Map());
    const entries = table.get(row);
    if (!entries.has(target) || slot) entries.set(target, {
      path: target.path, title: target.title || target.name || target.path, slot,
    });
  }
  function link(parent, child, relation) {
    if (!parent || !child || parent === child) return;
    // Either side of an explicit edge is enough to navigate in both
    // directions. Historical inline stories remain part of the hero card.
    if (relation) {
      reference(ownerRefs, child, parent, relation.slot);
      reference(childRefs, parent, child, relation.slot);
    }
    if (!parents.has(child)) parents.set(child, new Set());
    parents.get(child).add(parent);
    if (!children.has(parent)) children.set(parent, new Set());
    children.get(parent).add(child);
  }
  for (const row of rows) {
    for (const owner of row.owners || []) link(paths.get(owner?.path), row, owner);
    for (const child of row.ownedDocuments || []) link(row, paths.get(child?.path), child);
  }
  for (const [parent, child] of links) link(parent, child);
  const roots = new Set(rows.filter(row => !parents.has(row)));
  const reached = new Set(roots);
  function visit(nodes) {
    const pending = [...nodes];
    while (pending.length) {
      for (const child of children.get(pending.pop()) || []) {
        if (reached.has(child)) continue;
        reached.add(child);
        pending.push(child);
      }
    }
  }
  visit(roots);
  // Broken indexes may contain cycles with no surviving parent. Reverse
  // finish order visits each such cycle before its downstream documents.
  if (reached.size < rows.length) {
    const finished = [], seen = new Set(reached);
    for (const row of rows) {
      if (seen.has(row)) continue;
      const stack = [[row, false]];
      while (stack.length) {
        const [node, done] = stack.pop();
        if (done) { finished.push(node); continue; }
        if (seen.has(node)) continue;
        seen.add(node);
        stack.push([node, true]);
        for (const child of children.get(node) || []) stack.push([child, false]);
      }
    }
    for (const row of finished.reverse()) {
      if (reached.has(row)) continue;
      roots.add(row);
      reached.add(row);
      visit([row]);
    }
  }
  return {
    parents, roots: rows.filter(row => roots.has(row)),
    owners: row => Array.from(ownerRefs.get(row)?.values() || []),
    children: row => Array.from(childRefs.get(row)?.values() || []),
  };
}

// One instance belongs to one accepted index. Store a single folded text per
// row, then cache recent queries instead of expanding all substrings per tab.
export function createDocumentCatalog({ workspace, docs = [] } = {}) {
  const rows = Array.isArray(docs) ? docs.filter(row => row && typeof row === 'object') : [];
  const typed = projectCategories(workspace);
  const explicit = rows.some(row => Array.isArray(row.owners) || Array.isArray(row.ownedDocuments));
  const old = row => usesVientoDisplay(row, workspace);
  const legacy = createVientoCatalog(typed || explicit ? [] : rows.filter(old));
  const { parents, roots, owners, children } = ownership(rows, legacy.links);
  const text = new Map(), queries = new Map(), grouped = new WeakMap();
  const tabs = typed ? (workspace.documentTypes || []).map(type => 'type:' + type.id) : ['hero', 'item', 'other'];
  const counts = Object.fromEntries(tabs.map(tab => [tab, 0]));
  counts.all = roots.length;
  for (const row of roots) {
    const tab = typed ? 'type:' + row.category : vientoTab(row);
    if (Object.hasOwn(counts, tab)) counts[tab]++;
  }
  Object.freeze(counts);

  function indexedText(row) {
    if (text.has(row)) return text.get(row);
    const primary = typeof row._searchText === 'string' ? row._searchText.toLowerCase() : collectSearchText(row);
    const embedded = old(row) && row.backstory;
    const value = embedded ? primary + '\n' + collectSearchText(embedded) : primary;
    text.set(row, value);
    return value;
  }

  function filter(keyword = '', tab = 'all') {
    const query = String(keyword ?? '').trim().toLowerCase();
    if (!query && tab === 'all') return roots;
    const key = JSON.stringify([tab, query]);
    if (queries.has(key)) return queries.get(key);
    const found = new Set();
    if (query) {
      for (const row of rows) if (indexedText(row).includes(query)) found.add(row);
      // Newly added owners are visited as well, even when a child is shared.
      for (const row of found) for (const parent of parents.get(row) || []) found.add(parent);
    }
    const result = roots.filter(row => matchesTab(row, tab, workspace) && (!query || found.has(row)));
    if (queries.size >= 60) queries.delete(queries.keys().next().value);
    queries.set(key, result);
    return result;
  }

  function groups(filtered = roots) {
    if (grouped.has(filtered)) return grouped.get(filtered);
    const pairs = typed ? null : countItemPairs(filtered.filter(old));
    const result = new Map();
    for (const doc of filtered) {
      const category = displayCategory(doc, workspace);
      // An absent group has no authored label. Keep it distinct from a
      // group literally named “其他” in every display language.
      const group = old(doc) ? getPurposeGroup(doc, pairs) : doc.group || '';
      if (!result.has(category)) result.set(category, new Map());
      const buckets = result.get(category);
      if (!buckets.has(group)) buckets.set(group, []);
      buckets.get(group).push(doc);
    }
    grouped.set(filtered, result);
    return result;
  }

  return Object.freeze({
    filter, groups, owners, children, counts: () => counts,
    backstory: doc => old(doc) ? legacy.backstory(doc) : null,
  });
}
