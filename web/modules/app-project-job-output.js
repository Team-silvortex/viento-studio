import { captureProjectJobOutputRequest, validateProjectJobOutput } from '../../engine/project-job-output.mjs';
import { t as translate } from '../i18n/index.js';

const marker = value => value?.format === 'viento-project-job-output-reference' && value.schemaVersion === 1
  && Object.keys(value).length === 2;
const counters = (value, unit, limit, length) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = Object.fromEntries(['unit', 'limit', 'total', 'retained', 'dropped'].map(key => [key, Object.getOwnPropertyDescriptor(value, key)?.value]));
  if (fields.unit !== unit || fields.limit !== limit
    || !['total', 'retained', 'dropped'].every(key => Number.isSafeInteger(fields[key]) && fields[key] >= 0)
    || fields.retained > limit || fields.total < fields.retained || fields.dropped !== fields.total - fields.retained
    || length !== undefined && fields.retained !== length) return null;
  return fields;
};
const emptyStream = () => ({ first: 0, total: 0, start: 0, next: 0, text: '', items: [], revision: 0, valid: false });

// One current read owner, one in-flight request, and only the host's retained
// output window. This controller owns no build cancellation or author command.
export function createProjectJobOutputController({ request, onChange = () => {}, isCurrent = () => true } = {}) {
  if (typeof request !== 'function') throw new TypeError('A trusted output read port is required.');
  let owner = '', current = null, active = null, epoch = 0, pulse, demanded = false, logsOpen = false;
  let logs = emptyStream(), events = emptyStream(), legacy = null, compact = false, invalid = false, error = '', queued = false;
  const abort = () => { const pending = active; active = null; pending?.controller.abort(); epoch++; queued = false; };
  const reset = () => { abort(); logs = emptyStream(); events = emptyStream(); legacy = null; invalid = false; error = ''; };
  function trim(stream, metadata) {
    if (!metadata) { stream.valid = false; return; }
    stream.valid = true; stream.first = Math.max(stream.first, metadata.dropped); stream.total = Math.max(stream.total, metadata.total);
    if (stream.start < stream.first) {
      const removed = Math.min(Math.max(0, stream.next - stream.start), stream.first - stream.start);
      if (removed) { stream.text = stream.text.slice(removed); stream.items = stream.items.slice(removed); stream.start += removed; stream.revision++; }
    }
  }
  const needs = () => demanded && compact && !invalid && events.valid && logs.valid
    && (events.next < events.total || events.next < events.first || logsOpen && (logs.next < logs.total || logs.next < logs.first));
  function view() {
    const validLogs = legacy ? counters(legacy.retention?.logs, 'utf16-code-units', 32768, typeof legacy.logs === 'string' ? legacy.logs.length : -1) : logs.valid
      ? { unit: 'utf16-code-units', limit: 32768, total: logs.total, retained: logs.total - logs.first, dropped: logs.first } : null;
    const validEvents = legacy ? counters(legacy.retention?.events, 'records', 128, Array.isArray(legacy.events) ? legacy.events.length : -1) : events.valid
      ? { unit: 'records', limit: 128, total: events.total, retained: events.total - events.first, dropped: events.first } : null;
    return { compact, invalid, pending: Boolean(active), error, partial: needs(), logsOpen,
      logs: legacy ? legacy.logs || '' : logs.text, events: legacy ? legacy.events || [] : events.items,
      logRevision: logs.revision, eventRevision: events.revision, owner,
      retention: { logs: validLogs, events: validEvents },
      loaded: { logs: logs.text.length, events: events.items.length },
    };
  }
  function append(stream, chunk, eventStream) {
    trim(stream, { dropped: chunk.dropped, total: chunk.total });
    // An older packet cannot revive a prefix removed by a newer status poll.
    const from = Math.max(chunk.from, stream.first, stream.next), count = Math.max(0, chunk.next - from);
    if (chunk.from > stream.next) {
      stream.text = ''; stream.items = []; stream.start = chunk.from; stream.next = chunk.from; stream.revision++;
    }
    if (count) {
      const offset = from - chunk.from;
      if (stream.next < from) { stream.text = ''; stream.items = []; stream.start = from; stream.next = from; }
      if (eventStream) stream.items = stream.items.concat(chunk.items.slice(offset));
      else stream.text += chunk.text.slice(offset);
      stream.next = from + count; stream.revision++;
    }
    trim(stream, { dropped: stream.first, total: stream.total });
  }
  function start() {
    if (active || !needs()) return;
    let input;
    try { input = captureProjectJobOutputRequest({ jobId: current.job.id, logAfter: logs.next, eventAfter: events.next,
      logLimit: logsOpen ? 32768 : 0, eventLimit: 128 }); }
    catch { invalid = true; return; }
    const controller = new AbortController(), context = Object.freeze({ token: current.token, jobId: current.job.id, backendId: current.job.backendId,
      buildId: current.job.buildId ?? null, snapshotId: current.job.snapshotId ?? null, kind: current.job.kind, logs: Boolean(input.logLimit) });
    const operation = { owner, epoch, input, controller, context }; active = operation; error = ''; queued = false;
    const owns = () => active === operation && operation.owner === owner && operation.epoch === epoch && demanded && !controller.signal.aborted && isCurrent(context);
    Promise.resolve().then(() => {
      if (!owns()) return null;
      return request(input, { signal: controller.signal });
    }).then(result => {
      if (!owns()) return;
      const value = validateProjectJobOutput(result, input), job = current.job;
      if (value.backendId !== job.backendId || value.buildId !== (job.buildId ?? null) || value.snapshotId !== (job.snapshotId ?? null)
        || value.kind !== job.kind) throw new TypeError('Output task identity changed.');
      if (input.logLimit) append(logs, value.logs, false);
      if (input.eventLimit) append(events, value.events, true);
    }).catch(failure => { if (owns()) error = String(failure?.errorCode || failure?.message || 'output_unavailable').slice(0, 256); })
      .finally(() => {
        if (active !== operation) return;
        active = null; const again = queued; queued = false;
        if (again && !error) start();
        onChange();
      });
  }
  return Object.freeze({
    update(input) {
      const job = input.job || null, nextCompact = marker(job?.output), nextOwner = job
        ? JSON.stringify([input.token, job.id, job.backendId, job.buildId ?? null, job.snapshotId ?? null, job.kind]) : '';
      const nextDemand = input.visible === true && Boolean(job), nextLogs = input.logsOpen === true;
      const changed = nextOwner !== owner || nextCompact !== compact;
      if (changed) { reset(); owner = nextOwner; pulse = undefined; }
      const trigger = changed || input.pulse !== pulse || !demanded && nextDemand || !logsOpen && nextLogs;
      if (demanded && !nextDemand) reset();
      else if (logsOpen && !nextLogs) abort();
      demanded = nextDemand; logsOpen = nextLogs; compact = nextCompact; current = input; pulse = input.pulse;
      if (compact) {
        legacy = null;
        trim(logs, counters(job?.retention?.logs, 'utf16-code-units', 32768));
        trim(events, counters(job?.retention?.events, 'records', 128));
        invalid = !logs.valid || !events.valid;
      } else legacy = job;
      if (trigger && needs()) { if (active) queued = true; else start(); }
      return view();
    },
    refresh() { if (active) queued = true; else start(); onChange(); },
    view,
    close() { reset(); owner = ''; current = null; demanded = false; compact = false; pulse = undefined; },
  });
}

// The existing elements remain in place. Only demanded bounded output is
// formatted; semantic observations and diagnostics keep their own controllers.
export function setupProjectJobOutput({ elements, getContext, request, onChange = () => {}, t = translate } = {}) {
  const el = elements, document = el.logs.ownerDocument;
  const controller = createProjectJobOutputController({ request, onChange, isCurrent(expected) {
    const context = getContext(), job = context.job;
    return context.visible === true && context.token === expected.token && job?.id === expected.jobId && job.backendId === expected.backendId
      && (job.buildId ?? null) === expected.buildId && (job.snapshotId ?? null) === expected.snapshotId && job.kind === expected.kind
      && (!expected.logs || el.details.open);
  } });
  let behaviorSignature = '', rawSignature = '';
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
  function render(job, errorDetails = '') {
    const context = getContext(), state = controller.update({ ...context, job, logsOpen: el.details.open });
    const logInfo = state.retention.logs, eventInfo = state.retention.events;
    el.logRetention.hidden = el.eventRetention.hidden = !job;
    setText(el.logRetention, !job ? '' : logInfo
      ? t('日志：保留 {0} / 共 {1} 个 UTF-16 代码单元，上限 {2}；较早部分已移出 {3} 个。', logInfo.retained, logInfo.total, logInfo.limit, logInfo.dropped)
      : t('日志：留存信息不可用。'));
    setText(el.eventRetention, !job ? '' : eventInfo
      ? t('原始事件摘要：保留 {0} / 共 {1} 条，上限 {2}；已移出 {3} 条。此处不是项目事件账本。', eventInfo.retained, eventInfo.total, eventInfo.limit, eventInfo.dropped)
      : t('原始事件摘要：留存信息不可用。此处不是项目事件账本。'));
    const retainedEvents = state.compact ? eventInfo?.retained || 0 : Array.isArray(state.events) ? state.events.length : 0;
    el.eventCount.hidden = !retainedEvents;
    setText(el.eventCount, t('当前保留 {0} 条原始运行事件摘要；内容见原始细节。', retainedEvents));
    const behaviorKey = state.compact ? JSON.stringify([state.owner, state.eventRevision, t('行为事件')]) : JSON.stringify([state.events, t('行为事件')]);
    if (behaviorSignature !== behaviorKey) {
      behaviorSignature = behaviorKey; el.behaviorList.replaceChildren();
      for (const event of Array.isArray(state.events) ? state.events : []) {
        if (event?.event !== 'behavior' || !['instanceId', 'bindingId', 'name'].every(key => typeof event[key] === 'string')
          || !Array.isArray(event.arguments) || !event.arguments.every(value => value === null || typeof value === 'string'
            || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value))) continue;
        const row = document.createElement('li'); row.className = 'build-monospace';
        row.textContent = t('实例 {0} · 行为 {1} · 事件 {2} · 参数 {3}', event.instanceId, event.bindingId, event.name, JSON.stringify(event.arguments)); el.behaviorList.append(row);
      }
    }
    el.behaviorSection.hidden = !el.behaviorList.children.length;
    const message = state.invalid ? t('任务输出留存信息无效，请刷新状态。') : state.error ? t('任务输出读取失败；已读取的片段保留，请重试。')
      : state.pending ? t('正在读取任务输出…') : state.partial ? t('仍有保留输出未读取，可继续读取。') : '';
    el.status.hidden = !state.compact || !message; setText(el.status, message);
    el.more.hidden = !state.compact || !context.visible || !state.partial && !state.error;
    el.more.disabled = state.pending || state.invalid; setText(el.more, t('继续读取输出'));
    if (!state.compact || context.visible && el.details.open) {
      const signature = JSON.stringify([state.compact ? state.owner : '', state.compact ? [state.logRevision, state.eventRevision] : [state.logs, state.events],
        errorDetails, job?.diagnostics || [], state.pending, state.error, t('暂无日志。')]);
      if (signature !== rawSignature) {
        rawSignature = signature;
        setText(el.logs, [errorDetails, ...(job?.diagnostics || []).map(item => JSON.stringify(item, null, 2)),
          ...(Array.isArray(state.events) ? state.events : []).map(item => JSON.stringify(item)), typeof state.logs === 'string' ? state.logs : ''].filter(Boolean).join('\n\n') || t('暂无日志。'));
      }
    }
    return state;
  }
  el.details.addEventListener('toggle', () => { render(getContext().job, getContext().errorDetails); });
  el.more.addEventListener('click', () => controller.refresh());
  return Object.freeze({ render, closed() { controller.close(); behaviorSignature = rawSignature = ''; el.behaviorList.replaceChildren(); el.logs.textContent = ''; },
    refresh: () => controller.refresh(), view: () => controller.view() });
}
