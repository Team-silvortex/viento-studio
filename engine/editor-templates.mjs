// Cache accepted template bytes for one project index. A failed read and
// a valid empty template both open a blank draft, but only success is cached.
export function createEditorTemplates({ slot, source, read, current, busy, apply, failed }) {
  const cache = new Map();

  async function resolve(type, request) {
    const { path, content } = source(type);
    if (!path) return { content: content ?? '' };
    if (cache.has(path)) return { content: cache.get(path) };
    if (!request.current()) return null;
    try {
      const content = await read(path, request.signal);
      if (typeof content !== 'string') throw new TypeError('Expected template text');
      return { path, content };
    } catch (error) {
      return { content: '', error };
    }
  }

  async function run(type, publish) {
    const cancelled = publish ? false : '';
    if (publish && !current(type)) return cancelled;
    const request = slot.begin();
    // Aborting an older request can synchronously start another one.
    if (!request.current()) return cancelled;
    const owns = () => request.current() && (!publish || current(type)) && request.current();
    const release = () => busy(false);
    let result = cancelled;
    try {
      if (publish) {
        request.signal.addEventListener('abort', release, { once: true });
        busy(true);
      }
      if (!owns()) return cancelled;
      const template = await resolve(type, request);
      if (!template || !owns()) return cancelled;
      if (template.path) cache.set(template.path, template.content);
      if (publish) {
        apply(type, template.content, template.error);
        result = owns();
      } else {
        if ('error' in template) failed?.(template.error);
        result = template.content;
      }
    } finally {
      // Release immediately on cancellation even for a transport that ignores
      // its signal. A late completion must never unlock a newer draft.
      request.signal.removeEventListener('abort', release);
      try {
        if (publish && request.current()) release();
      } finally {
        if (!request.finish()) result = cancelled;
      }
    }
    return result;
  }

  return Object.freeze({
    load: type => run(type, false),
    apply: type => run(type, true),
    reset() {
      cache.clear();
      slot.cancel();
    },
  });
}
