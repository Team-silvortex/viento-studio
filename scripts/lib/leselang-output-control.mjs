import { GODOT_SOURCE_PROTOCOL } from '../../engine/leselang-godot-source.mjs';
import { createSourceControl } from './leselang-source-control.mjs';
import { captureLeselangRun, LESELANG_TASK_SCOPE } from '../../engine/leselang-control.mjs';
import { createNodeLeselangRuntime } from './leselang-runtime.mjs';
import { createLeselangTaskService } from './leselang-task-service.mjs';
import { createProjectTaskReader } from './project-task-reader.mjs';

export function createTaskOutputControl(preview, options = {}) {
  const { currentTask, readOutput, readPreviewResult } = preview;
  const { runtime = createNodeLeselangRuntime(), canReadTasks = () => true, timeoutMs = 15000 } = options;
  const read = createProjectTaskReader({ currentTask, readOutput });
  const service = createLeselangTaskService({ previewOnly: true, canReadTasks, runtime, timeoutMs,
    queryTaskOutput: request => request.type === 'previewResult' ? readPreviewResult(request.jobId, request.index) : read(request),
  });
  return createSourceControl(preview, { ...options, runtime }, GODOT_SOURCE_PROTOCOL, {
    scope: LESELANG_TASK_SCOPE, service, capture: captureLeselangRun,
  });
}
