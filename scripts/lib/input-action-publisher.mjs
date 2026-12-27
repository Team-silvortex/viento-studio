// A narrow registered-document update. Neither a path nor replacement
// content is accepted from the worker, console or a command file.
import path from 'node:path';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { createDocumentStore } from '../../engine/document-store.mjs';
import { getCreatePathError } from '../../engine/document-contract.mjs';
import { planBindingChange } from '../../engine/input-map-bindings.mjs';
import { captureInputActionRequest, captureInputBindingRequest } from '../../engine/input-action-review.mjs';
import { planInputAction } from '../../engine/input-map-action.mjs';
import { createError } from '../../engine/service-error.mjs';
import { readWorldSnapshot } from '../adapters/node-world-snapshot.mjs';
import { createNodeDocumentStorage } from '../adapters/node-document-storage.mjs';
import { transactionHash } from './world-transaction-state.mjs';
import { resolveContainedPath } from './contained-path.mjs';

const conflict = () => createError(409,'The saved input map or project changed.',{},'input_action_conflict');

export function createInputActionPublisher(root, options) {
  return publisher(root, options, captureInputActionRequest,
    (source,request) => planInputAction(source, request.actionName, request.key));
}

export function createInputBindingPublisher(root, options) {
  return publisher(root, options, captureInputBindingRequest,
    (source,request) => planBindingChange(source, request.action === 'input-key-add' ? 'add' : 'remove', request.actionName, request.key));
}

function publisher(root, { onWrite, beforePublish, resolvePath } = {}, capture, plan) {
  return async function publish(raw, {signal, allowed} = {}) {
    const request = capture(raw);
    const { objectId, worldId, baseRevision, sourceRevision, afterSourceRevision } = request;
    function check() {
      signal?.throwIfAborted();
      if (allowed && !allowed()) throw conflict();
    }
    async function inspect(before) {
      check();
      const { source, projection:{world} } = await readWorldSnapshot(root);
      check();
      const matches = source.documents.filter(doc => doc.record?.id === objectId);
      const doc = matches.length === 1 ? matches[0] : null;
      const prefix = source.definition.paths.documents + '/';
      if (world.id !== worldId || (before ? world.revision !== baseRevision : world.revision === baseRevision)
        || !doc || doc.sourceRevision !== (before ? sourceRevision : afterSourceRevision)
        || getCreatePathError(doc.sourcePath) || !doc.sourcePath.startsWith(prefix) || !/\.json$/i.test(doc.sourcePath)
        || typeof doc.content !== 'string' || transactionHash(doc.content) !== doc.sourceRevision) throw conflict();
      return {doc, prefix, revision:world.revision};
    }
    const {doc, prefix} = await inspect(true);
    const {sourcePath} = doc;
    const {after} = plan(doc.content,request);
    if (transactionHash(after) !== afterSourceRevision) throw conflict();
    const sameRegistration = next => next.sourcePath === sourcePath && canonicalJson(next.record) === canonicalJson(doc.record);
    const storage = createNodeDocumentStorage({
      root,
      resolvePath: resolvePath || (async relativePath => ({
        relativePath, absolutePath:await resolveContainedPath(root,path.join(root,relativePath)), exists:true,
      })),
      async prepareWrite({reference,content,create,previous}) {
        if (reference.path !== sourcePath || create || content !== after || previous.version !== sourceRevision) throw conflict();
        return async () => {
          await beforePublish?.();
          const fresh = await inspect(true);
          if (fresh.prefix !== prefix || !sameRegistration(fresh.doc) || fresh.doc.content !== doc.content) throw conflict();
          check();
        };
      },
    });
    // The shared store owns document/registry locks, the version check,
    // World transaction fence, atomic replacement and index invalidation.
    const store = createDocumentStore({ storage, editablePrefixes:[prefix], onWrite });
    await store.writeDoc({ path:sourcePath, content:after, expectedVersion:sourceRevision });
    const saved = await inspect(false);
    if (!sameRegistration(saved.doc) || saved.doc.content !== after) throw conflict();
    return { objectId, worldId, baseRevision, revision:saved.revision, sourcePath, sourceRevision:afterSourceRevision, content:after };
  };
}
