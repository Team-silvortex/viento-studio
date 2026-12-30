// Project tasks expose a bounded view to automation. Capture only the
// read methods so this adapter cannot dispatch commands or reopen a project.
export function createProjectTaskReader({
  currentTask, readPlayer, readPlaytest, readProgress, readDiagnostic, readDiagnosticChanges, readDiagnosticSources, readDiagnosticIndices,
  readSceneChanges, readOutput,
}) {
  return request => {
    if (request.type === 'current') return currentTask();
    if (request.type === 'standalone') return readPlayer(request.jobId);
    if (request.type === 'progress') return readProgress(request.jobId);
    if (request.type === 'playtest') return readPlaytest(request.jobId);
    if (request.type === 'diagnostic') return readDiagnostic(request.jobId, request.index);
    if (request.type === 'diagnosticChanges') return readDiagnosticChanges(request.jobId, request.previousJobId);
    if (request.type === 'diagnosticSources') return readDiagnosticSources(request.jobId, request.previousJobId);
    if (request.type === 'sceneChanges') return readSceneChanges(request.jobId, request.previousJobId);
    if (request.type === 'diagnosticIndices') {
      const { jobId, previousJobId, change, severity, sourcePath } = request;
      return readDiagnosticIndices(jobId, { previousJobId, change, severity,
        ...(sourcePath === undefined ? {} : { sourcePath }) });
    }
    if (request.type !== 'summary' && request.type !== 'logs') throw new TypeError('Invalid trusted task inspection.');
    return readOutput({ jobId: request.jobId, logAfter: request.logAfter ?? 0, eventAfter: 0,
      logLimit: request.type === 'logs' ? 256 : 0, eventLimit: 0 });
  };
}
