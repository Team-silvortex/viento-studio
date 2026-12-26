import { leselangError } from '../../engine/leselang-control.mjs';
import { SOURCE_PROTOCOL, captureSourceRun } from '../../engine/leselang-source.mjs';
import { createNodeLeselangRuntime } from './leselang-runtime.mjs';
import { createSourceObservation } from './leselang-source.mjs';

// A single dispatch slot covers the source scopes and any optional
// task reader. A folder does not need to register a runtime or job reader.
export function createSourceControl(ports, {
  canReadSource = () => false, canProposeSource = () => false,
  canReadSearch = () => false, canProposeSearch = () => false,
  canReadLanguage = () => false, canProposeLanguage = () => false,
  runtime = createNodeLeselangRuntime(), timeoutMs = 15000,
} = {}, protocol = SOURCE_PROTOCOL, task) {
  const lifetime = new AbortController();
  const files = createSourceObservation(ports, { runtime, timeoutMs, canReadSource, canProposeSource }, protocol, protocol.file);
  const searches = createSourceObservation(ports, { runtime, timeoutMs,
    canReadSource: canReadSearch, canProposeSource: canProposeSearch }, protocol, protocol.search);
  const languages = createSourceObservation(ports, { runtime, timeoutMs,
    canReadSource: canReadLanguage, canProposeSource: canProposeLanguage }, protocol, protocol.language);
  const bindings = new Map([[protocol.file.scope, files], [protocol.search.scope, searches], [protocol.language.scope, languages]]);
  if (task) bindings.set(task.scope, task.service);
  let active;
  const assertOpen = () => {
    if (lifetime.signal.aborted) throw leselangError('leselang_closed', 'Source host closed.', 409);
  };
  return Object.freeze({
    scopes: Object.freeze([...bindings.keys()]),
    catalog(scope = task?.scope ?? protocol.file.scope) {
      assertOpen();
      const binding = bindings.get(scope);
      if (!binding) throw leselangError('leselang_request_invalid', 'Invalid control scope.');
      return binding.catalog(lifetime.signal);
    },
    async run(raw, { signal: external } = {}) {
      assertOpen();
      const scope = raw && Object.getOwnPropertyDescriptor(raw, 'scope')?.value;
      const binding = bindings.get(scope);
      if (!binding) throw leselangError('leselang_task_read_forbidden', 'Scope unavailable in this session.', 403);
      const request = task && scope === task.scope ? task.capture(raw) : captureSourceRun(raw, protocol);
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const signal = external ? AbortSignal.any([lifetime.signal, external]) : lifetime.signal;
      const session = { signal, adopt(host) { session.host = host; } };
      active = session;
      try {
        session.done = binding.run(request, session);
        return await session.done;
      } finally {
        active = null;
        session.host?.close();
      }
    },
    async close() {
      lifetime.abort();
      const pending = active;
      if (pending?.host) { pending.host.close(); pending.host = null; }
      if (pending) await Promise.allSettled([pending.done]);
    },
  });
}
