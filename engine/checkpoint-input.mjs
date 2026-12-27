// Key sharing is allowed for ordinary actions. The hosted checkpoint
// starter requires every physical key of both shortcuts to be unique.
export const CHECKPOINT_INPUT_ACTIONS = Object.freeze(['save_checkpoint', 'continue_checkpoint']);
// At most 16 keys. Show one competing action per key in map order and
// count the rest so even a 64-action map fits one Lese result row.
export function checkpointSharedKeys(available, name, keys) {
  const shared = [];
  for (const key of keys) {
    const others = available.filter(row => row.name !== name && row.keys.includes(key));
    if (others.length) shared.push({ key, action: others[0].name, additional: others.length - 1 });
  }
  return shared;
}

// The first competing assignment in map order owns the diagnostic.
export function checkpointConflictBinding(available, name) {
  const target = available.find(row => row.name === name);
  if (!target) return null;
  const [hit] = checkpointSharedKeys(available, name, target.keys);
  if (!hit) return null;
  const index = available.findIndex(row => row.name === hit.action);
  const keyIndex = available[index].keys.indexOf(hit.key);
  return Object.freeze({ actionName:hit.action, key:hit.key, index, keyIndex,
    propertyPath:'/actions/' + index + '/keys/' + keyIndex });
}

export function checkpointInputMapping(available, name) {
  const row = available.find(item => item.name === name);
  const keys = row?.keys || Object.freeze([]);
  const conflict = checkpointSharedKeys(available, name, keys).length > 0;
  return Object.freeze({ name, keys, status: !row ? 'missing' : conflict ? 'shared' : 'ready' });
}
