// One owner per read channel. A transport may ignore abort or have finished
// reading while verification is still in flight. Only the owner can publish
// or release a channel. An abort listener can synchronously start another read.
export function createReadSlot() {
  let active = null;
  function cancel() {
    const previous = active;
    active = null;
    previous?.abort();
  }
  function begin() {
    const previous = active;
    const controller = new AbortController();
    active = controller;
    previous?.abort();
    const { signal } = controller;
    const current = () => active === controller;

    // The transport or a local digest may ignore abort. End the caller's
    // wait anyway, and keep a rejection handler on the abandoned work.
    async function wait(operation) {
      if (!current()) return null;
      let cancel;
      const cancelled = new Promise(resolve => { cancel = () => resolve(null); });
      signal.addEventListener('abort', cancel, { once: true });
      try {
        return await Promise.race([cancelled, operation()]);
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    }

    return Object.freeze({
      signal, current, wait,
      finish() {
        if (active !== controller) return false;
        active = null;
        return true;
      },
    });
  }
  return Object.freeze({ begin, cancel });
}

// Refreshing an index and reading a document have different lifetimes.
// Switching documents retires the editor reads without stopping a refresh.
// Writes and published commands never participate in read cancellation.
export function createEditorReads() {
  const source = createReadSlot(), navigation = createReadSlot();
  const template = createReadSlot(), fields = createReadSlot();
  return Object.freeze({
    catalog: createReadSlot(), source, navigation, template, fields,
    cancelSession() {
      source.cancel();
      navigation.cancel();
      template.cancel();
      fields.cancel();
    },
  });
}
