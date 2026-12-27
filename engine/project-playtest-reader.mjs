import { createPlaytestAnchorCheck } from './project-playtest-anchors.mjs';
import { projectRuntimeUuid as uuid, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { PLAYTEST, PLAYTEST_PREFIX, PLAYTEST_LIMITS, PLAYTEST_PENDING, PLAYTEST_COUNTERS, nextPlaytestCharge, pendingPlaytestWork } from './project-playtest.mjs';

const keys = ['protocol', 'kind', 'assemblyId', 'sessionId', 'index', 'tick', 'wallMs', 'gameMs', 'sceneId', 'paused',
  'totals', 'counts', 'lastEvent', 'lastState', 'rejected', 'problem', 'anchors', 'peaks'];
const dimensions = Object.keys(PLAYTEST_LIMITS);
const integer = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e10;
const vector = (row, names) => exact(row, names) && names.every(key => integer(row[key]));
const copy = value => JSON.parse(JSON.stringify(value));
const encoder = new TextEncoder();
const normal = /^(?:ready|sample|finished|aborted)$/;
const keyPattern = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/;

// The ordinary trace reader requires a complete ledger. This separate wire
// never feeds it sampled data or invents changes between two observations.
export function createProjectPlaytestReader(plan, { sessionId, onSample } = {}) {
  if (plan?.kind !== 'project' || !uuid(sessionId) || !uuid(plan.assembly?.objectId) || !Array.isArray(plan.scenes)
    || onSample !== undefined && typeof onSample !== 'function') throw new TypeError('A playtest requires a frozen assembly and session.');
  const assemblyId = plan.assembly.objectId;
  const scenes = new Map(plan.scenes.map(scene => [scene.scene.objectId, scene]));
  if (scenes.size !== plan.scenes.length || !scenes.has(plan.entrySceneId)
    || [...scenes.keys()].some(id => !uuid(id))) throw new TypeError('Invalid playtest scene directory.');
  const anchorsValid = createPlaytestAnchorCheck(scenes);
  const hasBinding = (sceneId, id) => uuid(id) && scenes.get(sceneId)?.behaviors?.bindings?.some(b => b.bindingId === id);
  const recent = [], diagnostics = [];
  let last = null, charged, terminal = false, ended = false, pending = '', drop = false;
  const problem = (code, message, frame) => {
    if (diagnostics.length) return;
    const scene = scenes.get(frame?.sceneId);
    const origin = scene?.behaviors?.bindings.find(b => b.bindingId === frame?.problem?.bindingId)?.implementation?.sourceObjectId;
    const source = scene?.behaviors?.sources.find(s => s.objectId === origin) ?? scene?.scene ?? plan.assembly;
    diagnostics.push({ severity: 'error', code, message, objectId: source.objectId, sourcePath: source.sourcePath, propertyPath: '' });
  };
  const invalid = () => problem('runtime_playtest_invalid', 'Invalid or out-of-order playtest observation.');
  const snapshot = () => ({
    format: 'viento-project-playtest', schemaVersion: 1, sessionId, assemblyId,
    phase: diagnostics.length ? 'incomplete' : ended && terminal ? 'finished' : terminal ? 'stopping' : !last ? 'waiting' : last.paused ? 'paused' : 'playing',
    latest: last && copy(last), pending: last && pendingPlaytestWork(last), recent: copy(recent),
    retention: { limit: PLAYTEST.retainedSamples, total: last?.index ?? 0, retained: recent.length,
      dropped: (last?.index ?? 0) - recent.length },
  });
  function origin(row, prior, sequence, visit, sceneId) {
    if (sequence === 0) return row === null;
    return exact(row, ['visit', 'sceneId', 'bindingId', 'sequence', 'label']) && integer(row.visit)
      && row.visit > 0 && row.visit <= visit && (row.visit !== visit || row.sceneId === sceneId)
      && hasBinding(row.sceneId, row.bindingId) && typeof row.label === 'string' && keyPattern.test(row.label)
      && !['constructor', 'prototype', '__proto__'].includes(row.label) && row.sequence === sequence
      && (!prior || row.visit >= prior.visit && (prior.sequence !== sequence || Object.keys(prior).every(k => prior[k] === row[k])));
  }
  function admit(frame) {
    if (terminal || !exact(frame, keys) || frame.protocol !== PLAYTEST.protocol || frame.sessionId !== sessionId
      || frame.assemblyId !== assemblyId || typeof frame.kind !== 'string' || !normal.test(frame.kind)
      || (frame.kind === 'ready') !== !last || frame.index !== (last?.index ?? 0) + 1 || typeof frame.paused !== 'boolean'
      || !integer(frame.tick) || !integer(frame.wallMs) || !integer(frame.gameMs) || frame.wallMs > PLAYTEST.timeoutMs + PLAYTEST.stallMs
      || !vector(frame.totals, dimensions) || !vector(frame.counts, PLAYTEST_COUNTERS)
      || frame.kind !== 'aborted' && (frame.problem !== null || frame.rejected !== '')
      || frame.rejected !== '' && !dimensions.includes(frame.rejected)
      || frame.problem !== null && (!exact(frame.problem, ['code', 'bindingId']) || typeof frame.problem.code !== 'string'
        || !/^runtime_[a-z0-9_]{1,80}$/.test(frame.problem.code)
        || frame.problem.bindingId !== null && !hasBinding(frame.sceneId, frame.problem.bindingId))) return false;
    const { counts: c, totals: t, sceneId, kind } = frame;
    if (!last) {
      if (sceneId !== null || frame.paused || frame.gameMs || frame.wallMs > PLAYTEST.heartbeatMs
        || c.frames !== 1 || dimensions.some(k => t[k]) || PLAYTEST_COUNTERS.some(k => k !== 'frames' && c[k])) return false;
    } else if (frame.wallMs < last.wallMs || kind === 'sample' && frame.wallMs - last.wallMs < PLAYTEST.heartbeatMs
      || frame.gameMs < last.gameMs || PLAYTEST_COUNTERS.some(k => c[k] < last.counts[k])
      || t.sceneVisits < 1 || !scenes.has(sceneId) || t.sceneVisits === 1 && sceneId !== plan.entrySceneId
      || last.totals.sceneVisits === t.sceneVisits && last.sceneId !== sceneId) return false;
    const candidate = nextPlaytestCharge(last, frame, charged);
    if (!candidate || !anchorsValid(frame, last) || c.stateRevision > t.stateMutations
      || c.frames < 1 + c.stateRevision + t.sceneVisits + t.eventPublishes + c.handled + c.skipped
        + t.completions + c.completionHandled + c.completionSkipped + c.audioApplied + c.animationApplied + t.animationEntries
      || !origin(frame.lastEvent, last?.lastEvent, t.eventPublishes, t.sceneVisits, sceneId)
      || !origin(frame.lastState, last?.lastState, c.stateRevision, t.sceneVisits, sceneId)) return false;
    const work = pendingPlaytestWork(frame);
    if (Object.entries(work).some(([k, n]) => n < 0 || n > PLAYTEST_PENDING[k] || kind === 'finished' && n !== 0)
      || kind !== 'aborted' && (c.audioDiscarded || c.animationDiscarded)) return false;
    charged = candidate;
    last = frame;
    terminal = kind === 'finished' || kind === 'aborted';
    recent.push({ index: frame.index, wallMs: frame.wallMs, gameMs: frame.gameMs, tick: frame.tick, paused: frame.paused,
      sceneId, visit: t.sceneVisits, events: t.eventPublishes, revision: c.stateRevision });
    if (recent.length > PLAYTEST.retainedSamples) recent.shift();
    if (kind === 'aborted') problem(frame.problem?.code || (frame.rejected ? 'runtime_playtest_limit' : 'runtime_playtest_aborted'),
      frame.rejected ? 'Playtest burst quota exceeded (' + frame.rejected + ').' : 'The playtest ended without a clean shutdown.', frame);
    return true;
  }
  function line(value) {
    if (!value.startsWith(PLAYTEST_PREFIX) || diagnostics.length) return;
    let frame;
    try {
      if (encoder.encode(value).length > PLAYTEST.maxLine) return invalid();
      frame = JSON.parse(value.slice(PLAYTEST_PREFIX.length));
    } catch { invalid(); return; }
    if (!admit(frame)) { invalid(); return; }
    onSample?.(snapshot());
  }
  return Object.freeze({
    get playtest() { return snapshot(); },
    get diagnostics() { return copy(diagnostics); },
    get lifecycle() { return { started: Boolean(last), completed: ended && terminal && !diagnostics.length }; },
    get events() { return []; },
    push(text) {
      if (ended || diagnostics.length || typeof text !== 'string') return [];
      let start = 0;
      while (start < text.length && !diagnostics.length) {
        const end = text.indexOf('\n', start);
        const stop = end < 0 ? text.length : end;
        if (!drop) {
          const part = text.slice(start, Math.min(stop, start + PLAYTEST.maxLine + 2));
          pending += part;
          if (pending.length > PLAYTEST.maxLine + 1 || stop - start > part.length) {
            if (pending.startsWith(PLAYTEST_PREFIX)) invalid();
            pending = ''; drop = true;
          }
        }
        if (end < 0) break;
        const value = pending;
        pending = ''; drop = false;
        line(value.replace(/\r$/, ''));
        start = end + 1;
      }
      return [];
    },
    finish({ interrupted = false } = {}) {
      if (ended) return;
      ended = true;
      const finalLine = pending;
      pending = '';
      if (finalLine && !drop && !interrupted) line(finalLine);
      if (!terminal || interrupted) problem('runtime_playtest_incomplete', 'The playtest has no confirmed final observation.');
    },
  });
}
