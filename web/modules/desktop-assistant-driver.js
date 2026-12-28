// Loaded only by a private desktop startup that has supplied a model driver.
// The provider and its credentials remain in the owning process.
export function desktopAssistantProviders(binding, providers) {
  return providers.map(provider => ({ ...provider, models: provider.models.map(model => ({
    ...model, requestModel: desktopAssistantDriver(binding, provider.id + '/' + model.id),
  })) }));
}

export function desktopAssistantDriver(binding, model) {
  return async (card, { signal, onProgress }) => {
    signal.throwIfAborted();
    onProgress('requesting');
    const response = await fetch('/__desktop/assistant/reply', {
      method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ binding, id: crypto.randomUUID(), model, card }),
    });
    signal.throwIfAborted();
    if (response.status === 429) return { finish: 'limited' };
    if ([401, 403, 410].includes(response.status)) return { finish: 'denied' };
    if (response.status !== 200) throw Error('No assistant receipt.');
    onProgress('receiving');
    return response.json();
  };
}
