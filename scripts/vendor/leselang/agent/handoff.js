import { consumePromiseRejection } from "../native-promise.js";
import { decode, equal, record, text } from "../semantics/json.js";
function identifier(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,64}$/u.test(value))
        throw new Error("invalid_handoff");
    return value;
}
function reference(value) {
    const r = record(value, ["host", "instance", "object", "visit", "revision"]);
    return Object.freeze({
        host: identifier(r.host), instance: identifier(r.instance), object: identifier(r.object),
        visit: identifier(r.visit), revision: identifier(r.revision),
    });
}
export function readObjectReference(value) {
    try {
        return reference(decode(value, 32768));
    }
    catch {
        throw new Error("invalid_handoff_reference");
    }
}
/** Decode strict JSON text or own a plain record. This only validates the data. */
export function readHandoff(value) {
    try {
        const r = record(decode(value, 32768), [
            "schema_version", "profile", "id", "source", "target", "source_task", "target_task", "input", "value",
        ]);
        const payload = text(r.value, 4096);
        if (r.schema_version !== 1n || r.profile !== "lese.handoff" || payload.includes("\0"))
            throw new Error();
        return Object.freeze({
            schema_version: 1, profile: "lese.handoff", id: identifier(r.id),
            source: reference(r.source), target: reference(r.target), source_task: identifier(r.source_task),
            target_task: identifier(r.target_task), input: identifier(r.input), value: payload,
        });
    }
    catch {
        throw new Error("invalid_handoff");
    }
}
/** Reserve before starting the source task. The receiving host supplies a fresh
 * id, the live context and its own authorization for this specific route. */
export function createHandoffReceiver(options) {
    const { currentTarget, authorized } = options;
    const offer = Object.freeze({ id: identifier(options.id), target: readObjectReference(currentTarget()) });
    let spent = false;
    let closed = false;
    function close() { closed = true; }
    function check() {
        if (closed)
            throw new Error("handoff_spent");
        try {
            if (!equal(offer.target, readObjectReference(currentTarget())))
                throw new Error("handoff_stale");
            const live = authorized();
            if (live !== true) {
                consumePromiseRejection(live);
                throw new Error("handoff_denied");
            }
            if (closed)
                throw new Error("handoff_spent");
        }
        catch (error) {
            close();
            throw error;
        }
    }
    check();
    return Object.freeze({
        offer, close,
        accept(delivery, evidence, plan) {
            if (spent || closed)
                throw new Error("handoff_spent");
            spent = true;
            const expected = readHandoff(evidence);
            if (offer.id !== expected.id || !equal(offer.target, expected.target)
                || !equal(readHandoff(delivery), expected) || plan.task !== expected.target_task
                || typeof plan.arguments !== "object" || !equal(decode(plan.arguments, 32768), { [expected.input]: expected.value })) {
                throw new Error("handoff_mismatch");
            }
            check();
            return check;
        },
    });
}
