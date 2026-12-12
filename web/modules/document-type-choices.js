// A local type ID or display label carries no cross-project meaning.
// Use the initial value only for a new draft, never to rebase a choice.
export function initialDocumentType(types) {
  return types.length === 1 ? types[0].id : '';
}

export function documentTypeChoices(types, placeholder) {
  const labels = new Set(), duplicates = new Set();
  for (const { label } of types) {
    if (labels.has(label)) duplicates.add(label);
    labels.add(label);
  }
  const choices = types.map(({ id, label }) => [id, duplicates.has(label) ? `${label} · ${id}` : label]);
  if (types.length !== 1) choices.unshift(['', placeholder]);
  return choices;
}
