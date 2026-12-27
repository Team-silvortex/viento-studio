// The picker can answer before the POST finishes. Listen first and settle
// once. Losing contact after handoff cannot establish cancellation or failure.
export function saveDesktopProgress(review, revision, { signal, surface = window,
  send = fetch, requestId = crypto.randomUUID(), timeout = 300000 } = {}) {
  if (signal?.aborted) return Promise.resolve('cancelled');
  return new Promise(resolve => {
    const controller = new AbortController();
    let settled = false;
    const finish = outcome => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      surface.removeEventListener('viento-progress-export-result', receive);
      signal?.removeEventListener('abort', lost);
      controller.abort();
      resolve(outcome);
    };
    const lost = () => finish('unknown');
    const receive = ({ detail }) => {
      if (detail?.requestId !== requestId || detail.transferRevision !== revision) return;
      finish(['saved', 'cancelled', 'failed'].includes(detail.outcome) ? detail.outcome : 'unknown');
    };
    const timer = setTimeout(lost, timeout);
    surface.addEventListener('viento-progress-export-result', receive);
    signal?.addEventListener('abort', lost, { once: true });
    try {
      const request = send('/__desktop/progress-export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ requestId, transferRevision: revision, buildId: review.buildId, progressReviewId: review.reviewId }),
      });
      Promise.resolve(request).then(response => {
        if (response.status === 204) return;
        if ([400, 401, 403, 404, 409, 410, 422, 503].includes(response.status)) finish('rejected');
        else lost();
      }).catch(lost);
    } catch { lost(); }
  });
}
