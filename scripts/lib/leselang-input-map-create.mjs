// The worker supplies action names and physical keys, never source bytes,
// registration metadata or an object ID. The editor owns the document format.
import { randomUUID } from 'node:crypto';
import { contentRevision, contentDigest } from './content-revision.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { conflictsWithSourcePath } from '../../engine/document-contract.mjs';
import { createInputMapSource, sharedInputMapKeys } from '../../engine/input-map-creation.mjs';
import { validateInputMapCreationResult } from '../../engine/input-map-creation-review.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { PROJECT_INPUT_MAP_KEYS } from '../../engine/project-input-map.mjs';
import { leselangError, leselangJson, leselangPage, leselangText } from '../../engine/leselang-control.mjs';
import { checkSignal, freeze } from './leselang-execution.mjs';

const unavailable = () => leselangError('leselang_input_creation_unavailable',
  'Creating an input map requires a registered v2 or v3 workspace.', 422);
const badMap = () => leselangError('leselang_input_creation_invalid',
  'Choose a new JSON path under the document root, a project type and an array of actions with physical keys.', 422);

export function createLeselangInputCreationHandlers({ inspect, view, signal, conflict, assertProposal, prepareProposal }) {
  let owner;
  async function read() {
    checkSignal(signal);
    if (owner) return owner;
    const capture = await inspect();
    checkSignal(signal);
    if (capture?.worldId !== view.worldId || capture.revision !== view.revision) throw conflict();
    if (![2, 3].includes(capture.version) || !capture.documentRoot || !Array.isArray(capture.documentTypes)
      || !capture.documentTypes.length) throw unavailable();
    owner = freeze(structuredClone(capture));
    return owner;
  }

  async function plan({ document_type: type, source_path: path, actions_json: json }) {
    const catalog = await read();
    leselangText(json);
    const parsed = parseJsonSource(json);
    if (!parsed.ok) throw badMap();
    let content;
    try { content = createInputMapSource(catalog, { actions: parsed.value, path, type }); }
    catch { throw badMap(); }
    if (view.objects.some(o => o.documentRefs.some(ref => conflictsWithSourcePath(path, ref.sourcePath)))) {
      throw leselangError('leselang_input_path_conflict', 'The saved World already uses this document path.', 409);
    }
    const { parserProfile } = catalog.documentTypes.find(t => t.id === type);
    return { documentRoot: catalog.documentRoot, parserProfile, documentType: type, sourcePath: path,
      sourceRevision: contentRevision(content), content, actions: parsed.value };
  }

  return {
    'studio.input_map.creation.summary': async () => {
      const { worldId, revision, documentRoot, documentTypes } = await read();
      return leselangJson({ worldId, revision, documentRoot, typeCount: documentTypes.length,
        keyCount: PROJECT_INPUT_MAP_KEYS.length });
    },
    'studio.input_map.creation.types.page': async ({ offset }) =>
      leselangPage((await read()).documentTypes, offset, leselangJson),
    'studio.input_map.creation.keys.page': async ({ offset }) => {
      await read();
      return leselangPage(PROJECT_INPUT_MAP_KEYS, offset);
    },
    'studio.input_map.creation.preview': async args => {
      const { content, actions, ...summary } = await plan(args);
      return leselangJson({ ...summary, bytes: Buffer.byteLength(content), actionCount: actions.length,
        bindingCount: actions.reduce((total, row) => total + row.keys.length, 0), sharedKeys: sharedInputMapKeys(actions) });
    },
    'studio.input_map.propose_create': async (args, context) => {
      assertProposal();
      const { documentRoot, parserProfile, sourceRevision, content, documentType, sourcePath } = await plan(args);
      checkSignal(context.signal);
      const input = freeze({ command: 'object.create', worldId: view.worldId, baseRevision: view.revision,
        objectId: randomUUID(), documentType, sourcePath, content, actorRef: { kind: 'tool', id: 'viento-leselang' } });
      const proposalId = 'proposal:' + contentDigest(canonicalJson(input));
      return prepareProposal({ ...input, mode: 'preview' }, context, preview => {
        const inputCreation = { worldId: view.worldId, documentRoot, parserProfile, sourceRevision, proposalId, revision: preview.revision };
        validateInputMapCreationResult({ ...input, inputCreation, changes: preview.changes }, preview, 'preview');
        return inputCreation;
      });
    },
  };
}
