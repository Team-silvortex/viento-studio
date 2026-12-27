import { projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { PLAYTEST_QUEUE_SIZE } from './project-playtest.mjs';
import { validateProjectAnimationTarget } from './project-animation-targets.mjs';

const primary = ['sceneId', 'visit', 'sequence'];
const owned = [...primary, 'bindingId'];
const kinds = ['eventDelivery', 'completionDelivery', 'audio', 'animation', 'completion', 'entry'];
const queues = ['event', 'completion', 'audio', 'animation'];
const inRange = (value, upper, lower = 1) => Number.isSafeInteger(value) && value >= lower && value <= upper;

function validTrigger(trigger, totals) {
  if (trigger === null) return true; // Earlier formats have no trigger observation.
  if (trigger?.kind === 'direct' || trigger?.kind === 'initial') return exact(trigger, ['kind']);
  if (!['event', 'completed'].includes(trigger?.kind)) return false;
  const event = trigger.kind === 'event';
  const key = event ? 'eventSequence' : 'completionSequence';
  return exact(trigger, ['kind', key, 'subscriptionId'])
    && inRange(trigger[key], event ? totals.eventPublishes : totals.completions)
    && inRange(trigger.subscriptionId, event ? totals.eventRegistrations : totals.completionRegistrations);
}

function same(left, right) {
  return left === right || Boolean(left && right && typeof left === 'object' && typeof right === 'object'
    && exact(right, Object.keys(left)) && Object.keys(left).every(key => same(left[key], right[key])));
}

// Keep the final identity of each stream, independently of the rotating
// samples. A delivery can refer to an older publication, and a target's last
// command can precede the global command watermark.
export function createPlaytestAnchorCheck(scenes) {
  const maxTargets = Math.max(0, ...[...scenes.values()].map(scene => {
    const doc = scene.animation?.document;
    return !doc ? 0 : doc.playbackScope === 'instance' ? new Set(doc.tracks.map(track => track.instanceId)).size : 1;
  }));
  function check(key, frame, last, sequence) {
    const { totals, counts } = frame;
    const row = frame.anchors[key], prior = last?.anchors[key];
    if (!sequence) return row === null;
    if (!row || !inRange(row.visit, totals.sceneVisits) || row.visit === totals.sceneVisits && row.sceneId !== frame.sceneId
      || prior && (row.visit < prior.visit || row.sequence < prior.sequence)) return false;
    const scene = scenes.get(row.sceneId);
    const binding = scene?.behaviors?.bindings.find(item => item.bindingId === row.bindingId);
    if (!scene || key !== 'completion' && !binding) return false;
    if (key === 'eventDelivery' || key === 'completionDelivery') {
      const event = key === 'eventDelivery';
      const position = old => event ? old.handled + old.skipped : old.completionHandled + old.completionSkipped;
      return exact(row, [...owned, 'subscriptionId', 'status']) && ['handled', 'skipped'].includes(row.status)
        && inRange(row.sequence, event ? totals.eventPublishes : totals.completions)
        && inRange(row.subscriptionId, event ? totals.eventRegistrations : totals.completionRegistrations)
        && (!prior || (position(last.counts) === sequence ? same(row, prior)
          : prior.sequence !== row.sequence || row.subscriptionId > prior.subscriptionId));
    }
    if (row.sequence !== sequence || prior?.sequence === sequence && !same(row, prior)) return false;
    if (key === 'entry') return exact(row, [...owned, 'commandSequence', 'trigger'])
      && inRange(row.commandSequence, counts.animationApplied, 0) && validTrigger(row.trigger, totals);
    if (key !== 'completion' && !inRange(row.requestId, totals[key + 'Requests'], sequence)) return false;
    if (key === 'audio') return exact(row, [...owned, 'requestId', 'trackId'])
      && scene.audio?.document.tracks.some(track => track.id === row.trackId);
    try { validateProjectAnimationTarget(scene.animation, row.target, binding); }
    catch { return false; }
    if (key === 'animation') return exact(row, [...owned, 'requestId', 'target']);
    return exact(row, [...primary, 'commandSequence', 'targetCommandSequence', 'target'])
      && inRange(row.commandSequence, counts.animationApplied, 0)
      && (row.targetCommandSequence === null ? row.target.kind === 'scene'
        : inRange(row.targetCommandSequence, row.commandSequence, 0));
  }
  return (frame, last) => {
    const { totals, counts, peaks } = frame;
    const positions = { eventDelivery: counts.handled + counts.skipped,
      completionDelivery: counts.completionHandled + counts.completionSkipped,
      audio: counts.audioApplied, animation: counts.animationApplied,
      completion: totals.completions, entry: totals.animationEntries };
    const limits = { event: totals.eventDeliveries, completion: totals.completionDeliveries,
      audio: totals.audioRequests, animation: totals.animationRequests };
    return exact(peaks, [...queues, 'targets']) && exact(frame.anchors, kinds)
      && queues.every(key => inRange(peaks[key], Math.min(PLAYTEST_QUEUE_SIZE, limits[key]), Math.max(last?.peaks[key] ?? 0, limits[key] ? 1 : 0)))
      && inRange(peaks.targets, Math.min(maxTargets, counts.animationApplied), last?.peaks.targets ?? 0)
      && kinds.every(key => check(key, frame, last, positions[key]));
  };
}
