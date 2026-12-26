import { PROJECT_JOB_OUTPUT_LIMITS } from '../../engine/project-job-output.mjs';

const { logs: logRetentionLimit, events: eventRetentionLimit } = PROJECT_JOB_OUTPUT_LIMITS;
export const createJobRetention = () => ({
  logs: { unit: 'utf16-code-units', limit: logRetentionLimit, total: 0, retained: 0, dropped: 0 },
  events: { unit: 'records', limit: eventRetentionLimit, total: 0, retained: 0, dropped: 0 },
});

export function retainJobOutput(job, text) {
  const logs = job.logs + text;
  let start = Math.max(0, logs.length - logRetentionLimit);
  // Keep the newest complete characters within the existing UTF-16 budget.
  // A boundary inside a surrogate pair drops both code units, never one half.
  if (start > 0 && logs.charCodeAt(start - 1) >= 0xd800 && logs.charCodeAt(start - 1) <= 0xdbff
    && logs.charCodeAt(start) >= 0xdc00 && logs.charCodeAt(start) <= 0xdfff) start++;
  job.logs = logs.slice(start);
  const retention = job.retention.logs;
  retention.total += text.length; retention.retained = job.logs.length;
  retention.dropped = retention.total - retention.retained;
}

export function retainJobEvent(job, event) {
  job.events.push(event);
  if (job.events.length > eventRetentionLimit) job.events.shift();
  const retention = job.retention.events;
  retention.total++; retention.retained = job.events.length;
  retention.dropped = retention.total - retention.retained;
}
