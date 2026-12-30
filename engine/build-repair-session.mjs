import { BUILD_DIAGNOSTIC_LIMIT } from './build-diagnostic.mjs';
import { diagnosticStep } from './build-diagnostic-navigation.mjs';
import { resolveBuildRepairTarget } from './build-repair.mjs';
import { captureObjectActions } from './object-actions.mjs';

// The source owns its saved revision. Build owns the report, the filtered
// orders and any plan it starts. Only a fresh read can connect the two.
export function createBuildRepairSession({ getContext, modal, present, read, openReview, clearDiagnostic, focus }) {
  let available = false, owner = null;
  const matches = (item, ctx) => item && item === owner && available && ctx.editing && item.workspaceId === ctx.workspaceId
    && item.session === ctx.session && item.origin.sourcePath === ctx.path;
  const unchanged = (item, ctx) => matches(item, ctx) && !ctx.dirty && !ctx.saving && ctx.sourceMode && ctx.version === item.savedRevision;
  const ready = (item, ctx) => unchanged(item, ctx) && !ctx.busy;
  const pending = item => item.request && !item.request.opened;

  function retire(item) {
    const request = item.request;
    item.request = null;
    // Once open, the panel owns its own work, including cancellation.
    if (request && !request.opened) request.controller.abort();
  }
  function clear() {
    const retired = owner;
    owner = null;
    if (retired) retire(retired);
    if (!owner) present(null);
  }
  function begin({ diagnostic, member, title, targetPath, navigation, back }) {
    clear();
    const origin = member ?? diagnostic;
    const ctx = getContext();
    if (!available || !ctx.editing || !ctx.sourceMode || !ctx.workspaceId || !ctx.version
      || ctx.dirty || !origin || ctx.path !== origin.sourcePath || !origin.sourceRevision) return;
    const unchanged = ctx.version === origin.sourceRevision;
    // A reviewed member may have no diagnostics at all. Never synthesize a
    // problem cursor or carry an old member across a changed source read.
    if (member && (!unchanged || !member.memberId || diagnostic)) return;
    // Saving later cannot make an already stale location eligible.
    const { index, count = BUILD_DIAGNOSTIC_LIMIT } = origin;
    const canLocateRepair = !member && unchanged && origin.kind === 'plan' && typeof origin.jobId === 'string' && origin.jobId.length > 0
      && Number.isSafeInteger(index) && index >= 0 && Number.isSafeInteger(count) && index < count && count <= BUILD_DIAGNOSTIC_LIMIT;
    owner = { origin, title, targetPath, previousJobId: origin.jobId, session: ctx.session, canLocateRepair,
      workspaceId: ctx.workspaceId, savedRevision: ctx.version, navigation: !member && unchanged ? navigation : null,
      back: !member && unchanged && typeof back === 'function' ? back : null };
    refresh();
  }

  // The problem order may have one row even when other files match.
  function problemOrder(item) {
    const indices = item.navigation?.indices;
    return indices?.length > 1 && indices.includes(item.origin.index) ? indices : null;
  }
  function fileOrder(item) {
    return typeof item.navigation?.moveFile === 'function' ? item.navigation.files : null;
  }
  function refresh() {
    const item = owner;
    if (!item) return;
    const ctx = getContext();
    if (!matches(item, ctx) || !ctx.saving && ctx.version !== item.savedRevision) { clear(); return; }
    if (item.request && !item.request.isCurrent()) retire(item);
    if (owner !== item) return;
    const order = problemOrder(item);
    present({
      visible: ctx.sourceMode, title: item.title, targetPath: item.targetPath,
      pending: pending(item) ? item.request.kind : null, blocked: Boolean(pending(item)) || !ready(item, ctx),
      position: order ? order.indexOf(item.origin.index) + 1 : 0, total: order?.length ?? 0, files: fileOrder(item),
      back: Boolean(item.back), saving: ctx.saving, dirty: ctx.dirty, error: item.error,
      reported: item.reported, kind: item.origin.kind, saved: item.saved,
      sourceIssue: item.canLocateRepair && !item.saved && !pending(item) && ready(item, ctx) ? item.origin : null,
    });
  }

  // Each attempt owns its callbacks even if two reviews use the same saved
  // revision. Interaction supersedes a read only until the panel opens.
  function start(item, kind) {
    const ctx = getContext();
    if (!ready(item, ctx) || pending(item) || modal()) return null;
    const { epoch, interaction } = ctx;
    const controller = new AbortController();
    let revoked = false, focused = false;
    const request = {
      kind, controller, opened: false,
      isCurrent() {
        if (revoked || item.request !== request) return false;
        const now = getContext();
        // Looking up another row inside the open report can be cancelled.
        // Keep its return path, but never transfer focus during the lookup.
        const locating = request.opened && now.locating;
        if (!unchanged(item, now) || now.busy && !locating || now.epoch !== epoch
          || !request.opened && now.interaction !== interaction) revoked = true;
        return !revoked;
      },
      leave() {
        if (!request.opened || !request.isCurrent() || getContext().busy) return false;
        clear();
        return true;
      },
      focus(navigation) {
        if (focused || !request.opened || !request.isCurrent() || getContext().busy || modal()) return;
        focused = true;
        if (kind === 'back') { item.navigation = navigation ?? null; refresh(); }
        if (request.isCurrent()) focus(kind);
      },
      finish() {
        if (owner !== item || item.request !== request) return;
        if (!request.opened) item.request = null;
        refresh();
      },
    };
    item.request = request;
    item.error = null;
    if (kind === 'review') item.reported = null;
    refresh();
    return request.isCurrent() ? request : null;
  }

  function step(direction, file = false) {
    const item = owner;
    if (!item?.navigation || direction !== 1 && direction !== -1) return false;
    const index = file ? null : diagnosticStep(problemOrder(item) ?? [], item.origin.index, direction);
    if (file ? !fileOrder(item) : index === null) return false;
    const request = start(item, 'step');
    if (!request) return false;
    void move(item, request, file, file ? direction : index);
    return true;
  }
  async function move(item, request, file, destination) {
    const isCurrent = () => request.isCurrent() && !modal();
    try {
      const context = { signal: request.controller.signal, isCurrent };
      const opened = await (file ? item.navigation.moveFile(destination, context) : item.navigation.move(destination, context));
      // Opening another file can already have installed a new source session.
      if (!opened && isCurrent()) { item.navigation = null; item.error = 'changed'; }
    } catch {
      if (isCurrent()) { item.navigation = null; item.error = 'unlocated'; }
    } finally { request.finish(); }
  }
  function expire(item, reason) {
    item.back = null; item.navigation = null; item.error = reason;
  }
  async function returnToProblems() {
    const item = owner;
    if (!item?.back) return;
    const request = start(item, 'back');
    if (!request) return;
    const { isCurrent, controller, focus, leave } = request;
    try {
      const restored = await item.back(item.origin.index, { signal: controller.signal, isCurrent, focus, leave });
      if (!isCurrent()) return;
      request.opened = restored === true;
      if (!request.opened && !modal()) expire(item, 'expired');
    } catch (error) {
      if (!isCurrent() || modal()) return;
      if ([404, 409].includes(error?.status ?? error?.statusCode)) expire(item, 'expired');
      else item.error = 'reportFailed';
    } finally { request.finish(); }
  }
  async function recheck() {
    const item = owner, request = start(item, 'review');
    if (!request) return;
    const { isCurrent, controller, focus, leave } = request;
    try {
      const directory = await read({ command: 'object.list' }, controller.signal);
      if (!isCurrent() || modal()) return;
      const expected = resolveBuildRepairTarget(item, directory);
      const actions = await read({ command: 'object.actions', objectId: expected.objectId, expectedRevision: expected.revision }, controller.signal);
      if (!isCurrent() || modal()) return;
      const receipt = captureObjectActions(actions, expected);
      if (receipt.targetKind !== item.origin.targetKind
        || !receipt.actions.some(row => row.id === 'build.plan' && row.status === 'available')) {
        expire(item, 'unavailable'); return;
      }
      // Only the first accepted recheck may use the original row as a hint.
      const repaired = item.saved && item.canLocateRepair && item.previousJobId === item.origin.jobId;
      let reported = false;
      request.opened = openReview({ receipt, title: item.title, path: item.targetPath, isCurrent, focus, leave, fromSource: true,
        backendId: item.origin.backendId, previousJobId: item.previousJobId,
        ...(repaired ? { repaired: item.origin } : {}),
        onReviewed(jobId, count) {
          if (reported || !request.opened || !isCurrent()) return;
          reported = true;
          item.previousJobId = jobId;
          if (count === undefined) item.error = 'incomplete';
          else { item.reported = count; clearDiagnostic?.(); }
          refresh();
        },
      }) === true;
      if (!request.opened) item.error = 'busy';
      else { item.back = null; item.navigation = null; item.canLocateRepair = false; }
    } catch (error) {
      if (!isCurrent()) return;
      if ([404, 409].includes(error?.status ?? error?.statusCode) || error?.errorCode === 'object_actions_invalid') {
        expire(item, item.origin.memberId ? 'memberConflict' : 'conflict');
      }
      else item.error = 'reviewFailed';
    } finally { request.finish(); }
  }

  return Object.freeze({ begin, refresh, clear, step, returnToProblems, recheck,
    setAvailable(value) { available = value === true; refresh(); },
    captureSave() {
      if (!matches(owner, getContext())) return null;
      owner.ticket = Object.freeze({});
      return owner.ticket;
    },
    abandonSave(ticket) {
      if (ticket && owner?.ticket === ticket) clear();
    },
    saved(ticket, path, revision) {
      const item = owner;
      if (!ticket || item?.ticket !== ticket || path !== item.origin.sourcePath || !matches(item, getContext())) return;
      item.ticket = null;
      if (!/^sha256:[0-9a-f]{64}$/.test(revision)) { clear(); return; }
      item.navigation = null; item.back = null; item.savedRevision = revision; item.saved = true; item.reported = null; item.error = null;
      retire(item);
      return true;
    },
  });
}
