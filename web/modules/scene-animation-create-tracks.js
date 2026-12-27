// The form may contain unfinished numbers and targets missing after a refresh.
// Never coerce them while switching tracks. Rust validates completed values.
const endpoints = { offset2d: ['100', '0'], rotation2d: ['90', '0'], scale2d: ['2', '2'], opacity: ['0', '0'] };

export function newAnimationTrack(trackId, Instance, Property = 'offset2d') {
  const [EndX, EndY] = endpoints[Property];
  return { trackId, Instance, Property, EndX, EndY };
}

export function animationTrackChoices(tracks, active, targets) {
  const selected = tracks[active];
  const names = new Map(targets.map((item, index) => [item.instanceId, { ...item, index }]));
  const occupied = new Map();
  let issue;
  for (const [index, track] of tracks.entries()) {
    const key = track.Instance + '/' + track.Property;
    if (!names.has(track.Instance)) issue ??= { index };
    else if (occupied.has(key)) issue ??= { index, other: occupied.get(key) };
    occupied.set(key, index);
  }
  const free = (target, property) => !occupied.has(target.instanceId + '/' + property);
  const current = names.get(selected.Instance);
  const copies = !current || tracks.length >= 32 ? [] : targets.filter(target => free(target, selected.Property));
  // Prefer the next instance of the same definition. Display this choice
  // before accepting it and never remap an existing track on refresh.
  const next = copies.find(item => item.objectId === current.objectId && names.get(item.instanceId).index > current.index)
    || copies.find(item => item.objectId === current.objectId) || copies[0];
  let add;
  if (tracks.length < 32) {
    for (const target of current ? [current, ...targets] : targets) {
      const property = Object.keys(endpoints).find(key => free(target, key));
      if (property) { add = { instance: target.instanceId, property }; break; }
    }
  }
  return { names, copies, next: next?.instanceId, add, issue };
}
