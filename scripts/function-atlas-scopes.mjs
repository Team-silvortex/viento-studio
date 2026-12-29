// Project only explicitly reviewed observations onto existing coordinates.
// Preserve a historical null, and leave absent bindings unassessed.
export function verificationRows(review, atlas) {
  if (!review.verifications?.length) return [];
  const bindings = new Map(atlas.bindings.map(item => [item.id, item]));
  const cells = new Map(atlas.cells.filter(cell => cell.coordinates[3] === 'verification')
    .map(cell => [JSON.stringify(cell.coordinates.slice(0, 3)), cell.value]));
  return review.verifications.flatMap(item => item.bindings.map(id => {
    const binding = bindings.get(id);
    const coordinates = [binding.architecture, binding.function, binding.implementation];
    return { binding: id, feature: binding.function, architecture: binding.architecture, implementation: binding.implementation,
      gate: item.gate, observation: item.observation, original: cells.get(JSON.stringify(coordinates)), level: item.level };
  }));
}

export function workflowSurvey(atlas) {
  const inWorkflows = new Set(atlas.workflows.flatMap(item => [...(item.steps || []), ...(item.gaps || [])]));
  const named = [], empty = [], unreviewed = [];
  for (const item of atlas.workflows) {
    if (!Object.hasOwn(item, 'gaps')) unreviewed.push(item.id);
    else if (item.gaps.length) named.push(item.id);
    else empty.push(item.id);
  }
  return { named, empty, unreviewed, outside: atlas.axes.function.filter(item => !inWorkflows.has(item.id)).map(item => item.id) };
}

// Each listed gap is a relationship to one workflow. A release or an
// acceptance in another workflow cannot resolve all uses of that function.
export function gapGroups(atlas) {
  const groups = new Map();
  for (const flow of atlas.workflows) {
    for (const feature of flow.gaps || []) {
      if (!groups.has(feature)) groups.set(feature, []);
      groups.get(feature).push(flow.id);
    }
  }
  return [...groups].map(([feature, workflows]) => ({ feature, workflows }))
    .sort((a, b) => b.workflows.length - a.workflows.length);
}

export function independentObservations(review) {
  const linked = new Set([...review.gates, ...review.sourceMembership].flatMap(item => item.observations));
  return review.observations.filter(item => !linked.has(item.id)).map(item => item.id);
}

export function reviewInventory(review, atlas) {
  const survey = workflowSurvey(atlas), groups = gapGroups(atlas);
  return {
    observationsOutsideGatesAndReleases: independentObservations(review).length,
    namedGapReferences: groups.reduce((sum, row) => sum + row.workflows.length, 0),
    distinctGapFunctions: groups.length,
    workflowsWithoutGapReview: survey.unreviewed.length,
    workflowsWithNamedGaps: survey.named.length,
    workflowsWithEmptyGaps: survey.empty.length,
    functionsOutsideWorkflows: survey.outside.length,
  };
}
