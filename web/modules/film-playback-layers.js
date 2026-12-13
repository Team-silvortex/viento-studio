// Reconcile by layer ID. A change of base shot or a neighbouring overlay
// entering the frame must not detach or restart an active video.
export function createLayerMonitor({ screen, plan, episode, createPicture }) {
  const document = screen.ownerDocument;
  const canvas = document.createElement('div');
  canvas.id = 'filmPlayCanvas';
  canvas.style.setProperty('--canvas-ratio', String(episode.width / episode.height));
  const outgoing = document.createElement('div');
  outgoing.id = 'filmPlayOutgoing';
  outgoing.hidden = true;
  canvas.append(outgoing);
  const base = document.createElement('div');
  base.id = 'filmPlayBase';
  canvas.append(base);
  // Guides sit above the entire stack, even when inspecting a hidden layer.
  const guides = document.createElement('div');
  guides.setAttribute('aria-hidden', 'true');
  canvas.append(guides);
  screen.append(canvas);
  const background = createPicture(base, plan, outgoing);
  const active = new Map();
  const frameDuration = plan.rate.denominator / plan.rate.numerator;

  function enter(row, previous) {
    const node = document.createElement('div');
    node.className = 'film-layer';
    node.dataset.layerId = row.id;
    node.dataset.kind = row.kind;
    const guide = document.createElement('div');
    guide.className = 'film-layer-guide';
    guide.dataset.layerId = row.id;
    guide.dataset.kind = row.kind;
    canvas.insertBefore(node, previous.node.nextSibling);
    guides.insertBefore(guide, previous.guide ? previous.guide.nextSibling : guides.firstElementChild);
    if (row.assetId) {
      const monitor = createPicture(node, { rate: plan.rate, clips: [{ ...row, index: 0 }] });
      return { node, guide, monitor };
    }
    const text = document.createElement('span');
    text.textContent = row.text;
    text.dir = 'auto';
    text.style.color = row.color;
    text.style.fontSize = (100 * row.fontSize / episode.width) + 'cqw';
    if (row.backdrop) text.className = 'film-layer-backdrop';
    node.append(text);
    return { node, guide };
  }
  function place(item, row) {
    const last = item.pose;
    if (last && last.x === row.x && last.y === row.y && last.width === row.width
      && last.height === row.height && last.opacity === row.opacity) return;
    const bounds = { left: row.x + '%', top: row.y + '%', width: row.width + '%', height: row.height + '%' };
    Object.assign(item.guide.style, bounds);
    Object.assign(item.node.style, bounds, { opacity: String(row.opacity / 100) });
    item.pose = row;
  }
  function leave(id, item) {
    item.monitor?.dispose();
    item.node.remove();
    item.guide.remove();
    active.delete(id);
  }
  function update(snapshot) {
    background.update(snapshot);
    const { layers = [], timeSeconds, transition } = snapshot.position;
    if (transition || !outgoing.hidden) {
      outgoing.hidden = !transition;
      base.style.opacity = transition?.kind === 'dissolve' ? String(transition.progress) : '';
      base.style.clipPath = transition?.kind === 'wipe' ? 'inset(0 ' + (100 - 100 * transition.progress) + '% 0 0)' : '';
    }
    for (const [id, item] of active) {
      if (!layers.some(row => row.id === id)) leave(id, item);
    }
    let previous = { node: base };
    for (const row of layers) {
      if (!active.has(row.id)) active.set(row.id, enter(row, previous));
      previous = active.get(row.id);
      place(previous, row);
      const { monitor } = previous;
      if (monitor) {
        monitor.update({ status: snapshot.status, time: snapshot.time,
          position: { index: 0, timeSeconds, sourceSeconds: row.sourceFrame * frameDuration } });
      }
    }
  }
  return { update, showGuides(visible) { guides.hidden = !visible; }, dispose() {
    for (const [id, item] of active) leave(id, item);
    background.dispose();
    canvas.remove();
  } };
}
