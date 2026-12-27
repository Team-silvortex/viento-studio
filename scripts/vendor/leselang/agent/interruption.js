// Only the originating handler and execution can attach evidence. Never inspect
// application exceptions or infer a reason from the worker's error text.
const handlers = new WeakMap();
const runs = new WeakMap();
export function interruptedHandler(signal, code) {
    const error = new Error("operation_interrupted");
    handlers.set(error, { signal, code });
    return error;
}
export function handlerReason(error, signal) {
    const entry = handlers.get(error);
    return entry?.signal === signal ? entry.code : undefined;
}
export function recordInterruption(error, signal, reason) {
    runs.set(error, { signal, reason: Object.freeze(reason) });
}
/** Read a host-declared reason from the original execute or executeProfiled rejection. */
export function getOperationInterruption(error) {
    return runs.get(error)?.reason;
}
export function sessionInterruption(error, signal) {
    const entry = runs.get(error);
    return entry?.signal === signal ? entry.reason : undefined;
}
