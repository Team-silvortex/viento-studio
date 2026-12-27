// Reviewed edits to a single registered input layout. Each proposal scope
// has its own request actions and reviewer. The shared checks bind a review
// to an exact source and to exactly one acknowledged change.
import { canonicalJson } from './canonical-json.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { planInputAction } from './input-map-action.mjs';
import { planBindingChange } from './input-map-bindings.mjs';
import { isProjectInputActionName, PROJECT_INPUT_MAP_KEYS } from './project-input-map.mjs';

export const INPUT_ACTION_COMMAND = 'input.action_add';
export const INPUT_BINDING_COMMANDS = Object.freeze(['input.key_add','input.key_remove']);
const invalid = () => Error('The input edit does not match its reviewed source.');
const id = v => typeof v === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const revision = v => typeof v === 'string' && /^sha256:[a-f0-9]{64}$/.test(v);
const equal = (left,right) => canonicalJson(left) === canonicalJson(right);

function capture(raw, actions) {
  const v = captureSavedQueryData(raw, invalid);
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== 8
    || !actions.includes(v.action) || typeof v.worldId !== 'string' || !/^world:[a-f0-9]{64}$/.test(v.worldId)
    || !id(v.objectId) || !revision(v.baseRevision) || !revision(v.sourceRevision) || !revision(v.afterSourceRevision)
    || v.sourceRevision === v.afterSourceRevision || !isProjectInputActionName(v.actionName)
    || !PROJECT_INPUT_MAP_KEYS.includes(v.key)) throw invalid();
  return Object.freeze(v);
}

export const captureInputActionRequest = raw => capture(raw,['input-action-add']);
export const captureInputBindingRequest = raw => capture(raw,['input-key-add','input-key-remove']);

function reviewContract({ field, captureRequest, intent, replay }) {
  function prepare(source, plan, afterSourceRevision) {
    const { worldId, baseRevision, objectId, sourcePath, sourceRevision, content:beforeText } = source;
    const { action, kind } = intent(plan);
    const { after:content, ...detail } = plan;
    const command = captureRequest({ action, worldId, baseRevision, objectId,
      sourceRevision, afterSourceRevision, actionName:plan.actionName, key:plan.key });
    const review = { command:kind, objectId, baseRevision, sourcePath, sourceRevision, beforeText, content,
      [field]:{ worldId, ...detail, afterSourceRevision } };
    validate(review, { id:worldId, revision:baseRevision });
    return { command, review };
  }

  function validate(p, world) {
    const edit = p?.[field];
    if (!edit || world?.id !== edit.worldId || p.baseRevision !== world?.revision
      || typeof p.sourcePath !== 'string' || !/\.json$/i.test(p.sourcePath)) throw invalid();
    const { worldId, actionName, key, afterSourceRevision } = edit;
    const { action, kind } = intent(edit);
    if (kind !== p.command) throw invalid();
    captureRequest({ action, worldId, baseRevision:p.baseRevision, objectId:p.objectId,
      sourceRevision:p.sourceRevision, afterSourceRevision, actionName, key });
    const { after, ...detail } = replay(p.beforeText,edit);
    if (p.content !== after || !equal(edit,{ worldId, ...detail, afterSourceRevision })) throw invalid();
  }

  function change(p) {
    return { kind:p.command, objectId:p.objectId, sourcePath:p.sourcePath,
      beforeSourceRevision:p.sourceRevision, afterSourceRevision:p[field].afterSourceRevision,
      beforeText:p.beforeText, afterText:p.content };
  }

  function result(p, saved) {
    if (saved?.objectId !== p.objectId || saved.sourcePath !== p.sourcePath || saved.content !== p.content
      || saved.sourceRevision !== p[field].afterSourceRevision || saved.baseRevision !== p.baseRevision) throw invalid();
    const receipt = { status:'applied', worldId:saved.worldId, baseRevision:p.baseRevision,
      revision:saved.revision, changes:[change(p)] };
    validateResult(p,receipt);
    return receipt;
  }

  function validateResult(p, receipt) {
    validate(p, { id:receipt?.worldId, revision:receipt?.baseRevision });
    if (receipt.status !== 'applied' || !revision(receipt.revision) || receipt.revision === p.baseRevision
      || !equal(receipt.changes,[change(p)])) throw invalid();
  }
  return { prepare,validate,result,validateResult };
}

export const { prepare:prepareInputActionReview, validate:validateInputActionReview,
  result:inputActionResult, validateResult:validateInputActionResult } = reviewContract({
  field:'inputAction', captureRequest:captureInputActionRequest,
  intent:() => ({ action:'input-action-add',kind:INPUT_ACTION_COMMAND }),
  replay:(source,edit) => planInputAction(source,edit.actionName,edit.key),
});

export const { prepare:prepareInputBindingReview, validate:validateInputBindingReview,
  result:inputBindingResult, validateResult:validateInputBindingResult } = reviewContract({
  field:'inputKeyChange', captureRequest:captureInputBindingRequest,
  intent:({operation}) => {
    if (operation === 'add') return { action:'input-key-add',kind:'input.key_add' };
    if (operation === 'remove') return { action:'input-key-remove',kind:'input.key_remove' };
    throw invalid();
  },
  replay:(source,edit) => planBindingChange(source,edit.operation,edit.actionName,edit.key),
});
