import { physicsReplayScope, projectReplayScope, runtimeCaseBinding } from '../../engine/project-replay-scope.mjs';
import { controlEditorMarkup, setupProjectControl } from './app-project-control.js';
import { physicsReplayMarkup, setupProjectPhysicsReplay } from './app-project-physics-replay.js';
import { runtimeCaseMarkup, runtimeCaseResultMarkup, setupProjectRuntimeCase } from './app-project-runtime-case.js';

export const runInputMarkup = `${controlEditorMarkup}
${physicsReplayMarkup}
${runtimeCaseMarkup}
    <div id="projectBuildSuites"></div>
    <div id="projectBuildCaseReport"></div>
${runtimeCaseResultMarkup}`;

// Read the owner at interaction time. No panel can start, cancel or poll a
// task on its own. The dialog invokes its synchronous prepare callback only
// after admission and only for a headless run.
export function setupProjectRunInputs(el, {
  node, canRun, run, refresh, read, getContext, documentRequest, physicsReplayJob, physicsObservation, selectSample,
}) {
  const shared = { node, canRun, run, refresh };
  function controlScope() {
    const state = read();
    const { project, build, backend, scene, job, targetId, backendIdentity } = state;
    const owner = build ? JSON.stringify([backendIdentity, build.id, build.snapshotId, targetId]) : '';
    return { ...projectReplayScope(state), project, build, backendId: backend?.id, scene, job, owner };
  }
  function documentState(state) {
    return { ...getContext(), available: state.available, visible: state.open, session: state.session,
      active: state.taskBusy || state.suiteBusy, offline: state.offline };
  }
  const getBinding = () => runtimeCaseBinding(read());
  const control = setupProjectControl(el, { ...shared, getScope: controlScope });
  const cases = setupProjectRuntimeCase(el, {
    ...shared, getScope: controlScope, getBinding,
    getDocumentState: () => documentState(read()), request: documentRequest('管理运行验收文档'),
  });
  const physics = setupProjectPhysicsReplay(el, {
    ...shared, getContext, documentRequest, physicsObservation, selectSample,
    getScope() {
      const state = read();
      const { build, backend, backendIdentity, targetId, session, open, editing } = state;
      return { ...physicsReplayScope(state), build, backendId: backend?.id, backendIdentity, targetId, session,
        open, editable: state.available && open && editing };
    },
    physicsReplayJob() {
      const { available, open, editing } = read();
      return available && open && editing ? physicsReplayJob() : null;
    },
    canInspect() {
      const { checking, suiteBusy, projectBusy } = read();
      return !checking && !cases.isBusy() && !suiteBusy && !projectBusy;
    },
    getDocumentState() {
      const state = read(), base = documentState(state);
      return { ...base, visible: state.open && state.editing, active: base.active || cases.isBusy() || state.projectBusy };
    },
  });
  return {
    getBinding,
    canUseSuites() {
      const state = read();
      return Boolean(projectReplayScope(state).casePlan && (!state.project || state.backend?.capabilities?.includes('project.runtime-case-suite')));
    },
    selectDraft: cases.selectDraft,
    isBusy: () => cases.isBusy() || physics.isBusy(),
    render() { control.render(); physics.render(); cases.render(); },
    closed() { cases.closed(); physics.closed(); },
  };
}
