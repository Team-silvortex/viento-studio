// One command owns the exact draft reviewed for a write. The host supplies
// transport, confirmation and a live ownership check, never the next payload.
import { API_ERRORS, normalizeDocumentVersion } from './document-contract.mjs';
import { parseStatusCodeAsNumber } from './editor-request-errors.mjs';
import { canonicalizeSourcePath } from './editor-workspace.mjs';

export function prepareEditorSave(draft, sourcePath) {
  if (!draft.path || typeof draft.content !== 'string') return null;
  if (draft.creating) {
    return Object.freeze({ pathValue: draft.path, content: draft.content, isCreate: true, documentType: draft.documentType });
  }
  if (!draft.editing || !draft.baseline.version || canonicalizeSourcePath(sourcePath) !== draft.path) return null;
  return Object.freeze({ pathValue: sourcePath, content: draft.content, expectedVersion: draft.baseline.version, force: false });
}

function writeError(payload) {
  const message = payload?.error || payload?.message;
  const normalized = typeof message === 'string' ? message.trim().toLowerCase() : '';
  const code = typeof payload?.errorCode === 'string' ? payload.errorCode.trim().toLowerCase() : '';
  return Object.values(API_ERRORS).find(candidate => candidate.toLowerCase() === (code || normalized));
}

function matchesTarget(reply, command) {
  return reply?.path === undefined || (typeof reply.path === 'string'
    && canonicalizeSourcePath(reply.path) === canonicalizeSourcePath(command.pathValue));
}

// Only a recognized conflict may lead to a second write. A cancelled dialog,
// lost response, second conflict or stale session always ends this dispatch.
export async function dispatchEditorSave(command, { write, isCurrent, resolveConflict }) {
  if (!command || !isCurrent()) return { kind: 'stale' };
  let request = command;
  for (;;) {
    let reply;
    try {
      reply = await write(request);
    } catch (error) {
      if (!isCurrent()) return { kind: 'stale' };
      const code = writeError(error?.payload);
      const status = parseStatusCodeAsNumber(error?.status ?? error?.statusCode);
      const reviewed = request !== command;
      if (!matchesTarget(error?.payload, command)) {
        return { kind: 'failed', error, status, reviewed, review: 'unconfirmed' };
      }
      const currentVersion = normalizeDocumentVersion(error?.payload?.currentVersion);
      if (reviewed || request.isCreate || request.force || status !== 409 || code !== API_ERRORS.conflict || !currentVersion) {
        // A missing or unreadable response can follow a completed write.
        // Keep the original diagnostic and distinguish a definite rejection.
        const review = request.isCreate && status === 409 && code === API_ERRORS.alreadyExists ? 'exists'
          : !request.isCreate && status === 404 && code === API_ERRORS.docNotFound ? 'missing'
          : status === 409 && code === API_ERRORS.conflict ? 'conflict'
          : status < 400 || status === 408 || status >= 500 ? 'unconfirmed' : null;
        return { kind: 'failed', error, status, code, reviewed, review };
      }
      const action = await resolveConflict(Object.freeze({ ...error.payload, currentVersion }), isCurrent);
      if (action !== 'force') return { kind: 'resolved', action };
      if (!isCurrent()) return { kind: 'stale' };
      // Approval covers only the version shown in the dialog. Keep the
      // original draft lock intact and let storage reject any later edit.
      request = Object.freeze({ ...command, expectedVersion: currentVersion });
      continue;
    }
    const version = normalizeDocumentVersion(reply?.version);
    if (!version || reply?.ok === false || !matchesTarget(reply, command)) {
      return { kind: 'unconfirmed' };
    }
    // A verified storage receipt can still be observed by the owner of
    // a navigation ticket. Only the current editor may commit the baseline.
    return { kind: isCurrent() ? 'saved' : 'stale', version };
  }
}

// The UI supplies choices, never a replacement write payload. A conflict
// reload must have its own usable revision before the host drops a draft.
export async function resolveEditorConflict(payload, { choose, reload, replace, notice, isCurrent }) {
  const action = await choose(payload);
  if (!isCurrent()) return 'cancel';
  if (action === 'force') {
    const confirmed = await choose(payload, true);
    return confirmed === 'force' && isCurrent() ? 'force' : 'cancel';
  }
  if (action === 'reload') {
    const latest = await reload(isCurrent);
    if (!isCurrent()) return 'keep';
    if (latest?.error) {
      notice('reload-error', latest.error);
      return 'reload-error';
    }
    if (latest && typeof latest.content === 'string' && normalizeDocumentVersion(latest.version)) {
      replace(latest);
      notice('reload');
      return 'reload';
    }
  } else if (action !== 'keep') return 'cancel';
  notice('keep');
  return 'keep';
}

// Own one dispatch through conflict resolution, receipt publication and
// the independent preview refresh. A host can replace its catalog rows
// mid-save, but only an exact draft in the same session can become clean.
export function createEditorSaveCoordinator(session, host) {
  let saving = false;

  async function save() {
    if (saving) return;
    const start = host.context();
    if (start.mismatch) return host.notice('mismatch');
    if (!start.editable || !start.active || start.busy) return;
    const token = session.token;
    const sameSession = now => token === session.token && start.workspace === now.workspace;
    saving = true;
    try {
      host.busy(true);
      if (!host.validate() || !sameSession(host.context())) return;
      const draft = session.publish();
      const source = draft.creating ? draft.path : host.context().source;
      if (!draft.creating && !host.allowed(source)) return;
      const command = prepareEditorSave(draft, source);
      if (!command) return host.notice(draft.baseline.version ? 'keep' : 'missing-version');
      const isCurrent = () => {
        const now = host.context();
        return sameSession(now) && !now.mismatch && now.editable && now.active
          && (draft.creating || now.selected && canonicalizeSourcePath(now.source) === draft.path)
          && session.current() === draft;
      };
      if (!isCurrent()) return;
      const ticket = host.capture(draft.creating);
      host.notice('saving');
      if (draft.creating) session.markCreation(draft, true);
      const result = await dispatchEditorSave(command, {
        isCurrent, write: host.write, resolveConflict: host.conflict,
      });
      if (result.version && !host.context().mismatch) host.receipt(ticket, source, result.version);
      if (!sameSession(host.context())) return;
      if (result.kind === 'resolved') {
        if (result.action === 'cancel' && isCurrent()) host.notice('cancelled');
        return;
      }
      if (result.kind === 'failed' && isCurrent()) {
        if (draft.creating && result.review !== 'unconfirmed') session.markCreation(draft, false);
        if (isCurrent()) return host.failure(result, draft.creating);
        return;
      }
      if (result.kind !== 'saved' || !isCurrent()) {
        // A newer edit of this file still needs the warning. A fresh read
        // has its own revision and must keep its own feedback.
        const live = session.current();
        if (live.baseline === draft.baseline && live.path === draft.path
          && live.creating === draft.creating && live.editing === draft.editing) host.notice('unconfirmed');
        return;
      }

      const doc = host.commit(command, result.version, ticket);
      try {
        await host.refresh(doc, draft.creating ? { preferredPath: source, preferredSourcePath: source } : undefined);
      } catch (error) {
        // Never repeat a confirmed write to retry an index refresh.
        if (sameSession(host.context())) host.refreshFailed(error);
      }
    } finally {
      try {
        host.busy(false);
        session.publish();
      } finally {
        saving = false;
      }
    }
  }
  return Object.freeze({ save });
}
