import { snapshotRequestError } from '../../engine/editor-request-errors.mjs';

export function catalogUrls(primary, location) {
  return [...new Set([primary, new URL('/web/data/index.json', location).href, new URL('/data/index.json', location).href])];
}

// The lifecycle owns the request. This view holds only enough state to
// redraw an accepted failure and choose the next explicit retry.
export function createIndexLoadView({ button, text, list, status, describe, refresh }) {
  let state = null;

  function updateButton(visible) {
    if (!button) return;
    const force = visible && state.force;
    button.hidden = !visible;
    button.classList.toggle('is-hidden', !visible);
    button.disabled = !visible;
    button.dataset.retryMode = force ? 'force' : 'normal';
    button.textContent = force ? text.actions.retryForceText : text.actions.retryText;
    button.setAttribute('aria-label', force ? text.actions.retryForceText : text.actions.retryListTitle);
  }

  function render() {
    if (!state) return false;
    updateButton(!state.loading);
    if (state.loading) {
      status(text.status.loadingIndex);
      list.skeleton(text.status.loadingIndex);
    } else {
      const message = describe(state.error);
      status(`${text.errors.genericLoadFailureText}：${message}`);
      list.message(`${text.errors.loadFailureText}：${message}${text.errors.loadFailureSuffix}`);
    }
    return true;
  }

  return {
    active: () => state !== null,
    loading() { state = { loading: true }; render(); },
    failed(error, options) {
      state = { error: snapshotRequestError(error), force: Boolean(options.isRetryAttempt) };
      render();
    },
    ready() { state = null; updateButton(false); },
    retry({ forceCacheBust = state?.force } = {}) {
      if (state?.loading) return false;
      return refresh({ isRetryAttempt: true, forceCacheBust: Boolean(forceCacheBust) });
    },
    render,
  };
}
