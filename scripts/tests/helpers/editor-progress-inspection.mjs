import assert from 'node:assert/strict';
import { wait } from './world-build-browser.mjs';

// Read completed requests that the actual controls sent. Never manufacture
// a review or emulate a write by submitting a different API request.
export function inspectEditorProgress({ call, evaluate }, panel, report) {
  const element = (suffix, field) => evaluate("document.querySelector('" + panel(suffix) + "')." + field);
  const latest = action => report.posts.filter(item => item.payload.action === action).at(-1);
  const response = async (action, expected = 200) => {
    await wait(() => latest(action)?.finished, action + ' completed');
    const row = latest(action);
    assert.equal(row.status, expected, action);
    const { body, base64Encoded } = await call('Network.getResponseBody', { requestId: row.requestId });
    const payload = JSON.parse(base64Encoded ? Buffer.from(body, 'base64') : body);
    return payload.data ?? payload;
  };
  return { element, latest, response };
}
