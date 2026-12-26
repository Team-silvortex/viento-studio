import path from 'node:path';
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { parseArgs } from 'node:util';
import { changeRegion, sourceFormat } from '../../engine/source-text.mjs';
import { WORKSPACE_LIMITS, exact } from '../../engine/source-contract.mjs';
import { SOURCE_LIMITS, sourceError } from '../../engine/source-limits.mjs';

export const workspaceUsage = ' [--read-only] [--command open|inspect|search|language|review-edit|apply-edit|review-batch|apply-batch|inspect-recovery|recover-batch] [--expected-snapshot sha256:…] [--file relative/path --input candidate.txt] [--expected-edit sha256:…]\n'
  + 'Open starts a local source editor. Use --read-only to disable saves. Inspect reads the selected directory.\n'
  + 'Language uses --file PATH --action symbols|definition|diagnostics|format --expected-snapshot SHA [--line N --column N]. It never saves.\n'
  + 'Review-edit previews a single file. Apply-edit replaces that file after digest verification.\n'
  + 'Search uses --query TEXT [--in-path TEXT] [--match-case] [--whole-word]. Use --expected-snapshot for search and edits.\n'
  + 'Review-batch and apply-batch read --input manifest.json. Apply and recover also require --expected-edit.';

async function candidate(name, max = SOURCE_LIMITS.sourceBytes) {
  const input = await fs.open(name, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await input.stat();
    if (!stat.isFile() || stat.size > max) throw sourceError('workspace_project_limit');
    const buffer = Buffer.alloc(stat.size + 1);
    let count = 0;
    while (count < buffer.length) {
      const { bytesRead } = await input.read(buffer, count, buffer.length - count);
      if (!bytesRead) break;
      count += bytesRead;
    }
    if (count !== stat.size) throw sourceError('workspace_source_changed', 409);
    try { return new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, count)); }
    catch { throw sourceError('workspace_source_encoding'); }
  } finally { await input.close(); }
}

async function batchInput(name, host, base, files, signal) {
  let data;
  try { data = JSON.parse(await candidate(name, WORKSPACE_LIMITS.bytes * 6 + 65536)); }
  catch (error) {
    if (error.errorCode) throw error;
    throw sourceError('workspace_request_invalid', 400);
  }
  if (Array.isArray(data)) {
    if (data.length > WORKSPACE_LIMITS.files) throw sourceError('workspace_batch_limit');
    return data.map(entry => {
      exact(entry, ['path', 'content']);
      const index = files.findIndex(file => file.path === entry.path);
      if (index < 0) throw sourceError('workspace_source_unavailable', 404);
      return { index, content: entry.content };
    });
  }
  exact(data, ['query', 'digest', 'selection', 'replacement']);
  const { edits } = await host.replace({ ...base, drafts: [], ...data }, { signal });
  return edits.map(({ index, content }) => ({ index, content }));
}

export async function workspaceCommand(profile, argv, { signal, onReady } = {}) {
  const { usage, root, launch, open, create } = profile;
  const { values } = parseArgs({ args: argv, options: {
    command: { type: 'string', default: 'open' }, [root]: { type: 'string' }, ...profile.options,
    'expected-snapshot': { type: 'string' }, 'expected-edit': { type: 'string' },
    action: { type: 'string' }, line: { type: 'string' }, column: { type: 'string' },
    query: { type: 'string' }, 'in-path': { type: 'string' }, 'whole-word': { type: 'boolean' }, 'match-case': { type: 'boolean' },
    'read-only': { type: 'boolean' }, file: { type: 'string' }, input: { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) return { usage };
  const { command } = values;
  const editing = ['review-edit', 'apply-edit'].includes(command);
  const batch = ['review-batch', 'apply-batch'].includes(command);
  const search = command === 'search', language = command === 'language';
  const recovery = ['inspect-recovery', 'recover-batch'].includes(command);
  if (!values[root] || command === 'run' && !launch || !editing && !batch && !language && !search && !recovery && !['open', 'inspect', 'run'].includes(command)
    || (editing || batch || search || language || command === 'run') !== Object.hasOwn(values, 'expected-snapshot')
    || (editing || language) !== Object.hasOwn(values, 'file') || (editing || batch) !== Object.hasOwn(values, 'input')
    || language !== Object.hasOwn(values, 'action')
    || ['line', 'column'].some(key => Object.hasOwn(values, key) && (!language || !/^[1-9]\d*$/.test(values[key])))
    || search !== Object.hasOwn(values, 'query')
    || !search && ['whole-word', 'match-case', 'in-path'].some(key => Object.hasOwn(values, key))
    || ['apply-edit', 'apply-batch', 'recover-batch'].includes(command) !== Object.hasOwn(values, 'expected-edit')
    || values['read-only'] && command !== 'open') throw sourceError('workspace_request_invalid', 400);
  const target = { [root]: path.resolve(values[root]), ...profile.resolve?.(values) };
  if (values.command === 'open') {
    const server = await open({ ...target, readOnly: values['read-only'] });
    try {
      signal?.throwIfAborted();
      onReady?.(server.url);
      return server;
    } catch (error) {
      await server.close();
      throw error;
    }
  }
  const host = create(target);
  const stop = () => void host.close();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    signal?.throwIfAborted();
    if (recovery) return await (command === 'inspect-recovery' ? host.inspectRecovery({})
      : host.recoverBatch({ digest: values['expected-edit'] }));
    const { project: { files, ...summary }, reviewId } = await host.inspect();
    if (values.command === 'inspect') return { ...summary, files: files.length };
    signal?.throwIfAborted();
    if (summary.snapshotId !== values['expected-snapshot']) throw sourceError('workspace_source_changed', 409);
    const base = { reviewId, snapshotId: summary.snapshotId };
    if (language) {
      const index = files.findIndex(file => file.path === values.file);
      if (index < 0) throw sourceError('workspace_source_unavailable', 404);
      const query = { index, action: values.action, line: Number(values.line ?? 1), column: Number(values.column ?? 1) };
      const { reviewId: _, resultId, ...result } = await host.language({ ...base, revision: 0, drafts: [], query }, { signal });
      return result;
    }
    if (search) {
      const query = { text: values.query, path: values['in-path'] ?? '', matchCase: Boolean(values['match-case']),
        wholeWord: Boolean(values['whole-word']) };
      const { reviewId: _, ...result } = await host.search({ ...base, query, drafts: [] }, { signal });
      return result;
    }
    if (batch) {
      const edits = await batchInput(values.input, host, base, files, signal);
      const { editId, reviewId: _, ...plan } = await host.reviewBatch({ ...base, edits }, { signal });
      if (command === 'review-batch') {
        const changes = [];
        for (const { path, index } of plan.files) {
          const { content: before } = await host.source({ index, snapshotId: summary.snapshotId }, { signal });
          const { content } = edits.find(change => change.index === index);
          changes.push({ path, ...changeRegion(before, content), originalFormat: sourceFormat(before).label,
            candidateFormat: sourceFormat(content).label });
        }
        return { ...plan, changes };
      }
      signal?.throwIfAborted();
      const result = await host.applyEdit({ editId, digest: values['expected-edit'] });
      return { ...result.lastEdit, snapshotId: result.snapshotId, previousSnapshotId: summary.snapshotId };
    }
    if (editing) {
      const index = files.findIndex(file => file.path === values.file);
      if (index < 0) throw sourceError('workspace_source_unavailable', 404);
      const content = await candidate(values.input);
      const select = { snapshotId: summary.snapshotId, index };
      const { content: before } = await host.source(select);
      const { editId, reviewId: _, ...plan } = await host.reviewEdit({ ...select, reviewId, content }, { signal });
      if (values.command === 'review-edit') return { ...plan, changes: changeRegion(before, content),
        originalFormat: sourceFormat(before).label, candidateFormat: sourceFormat(content).label };
      signal?.throwIfAborted();
      const result = await host.applyEdit({ editId, digest: values['expected-edit'] });
      return { ...result.lastEdit, snapshotId: result.snapshotId, previousSnapshotId: summary.snapshotId };
    }
    signal?.removeEventListener('abort', stop);
    signal?.throwIfAborted();
    return await launch(host, base, summary, signal);
  } finally {
    signal?.removeEventListener('abort', stop);
    await host.close();
  }
}

export async function runWorkspaceCli(command, desktopServer) {
  const argv = process.argv.slice(2), desktop = argv.length === 1 && argv[0] === '--desktop';
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  if (desktop) {
    if (!process.env.VIENTO_SESSION_TOKEN) throw sourceError('workspace_request_invalid');
    let buffer = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => {
      buffer = (buffer + chunk).slice(-64);
      if (buffer.includes('VIENTO_SHUTDOWN\n')) stop();
    });
    process.stdin.once('end', stop);
  }
  try {
    const result = desktop ? await desktopServer({ token: process.env.VIENTO_SESSION_TOKEN, desktop })
      : await command(argv, { signal: controller.signal, onReady: url => console.log('Open Viento Studio at ' + url) });
    if (result.close) {
      if (desktop && !controller.signal.aborted) console.log('VIENTO_EVENT ' + JSON.stringify({ type: 'ready', port: result.port }));
      if (!controller.signal.aborted) await new Promise(resolve => controller.signal.addEventListener('abort', resolve, { once: true }));
      await result.close();
    } else {
      console.log(result.usage || JSON.stringify(result, null, 2));
      if (result.job && result.job.status !== 'succeeded') process.exitCode = 1;
    }
  } finally {
    if (desktop) process.stdin.pause();
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}
