import { randomUUID } from "node:crypto";
import { isPromise, isProxy } from "node:util/types";
import { json, proposal } from "../agent/data.js";
import { handlerReason, recordInterruption } from "../agent/interruption.js";
import { samePlan } from "../agent/registered-evidence.js";
import { consumePromiseRejection } from "../native-promise.js";
import { readOperationValue } from "../operations/index.js";
import { commitOnlyRegistries } from "../operations/schema.js";
import { createWorkerTransport, exchangeProbe } from "./transport.js";
import { exact, parseWorkerJsonText } from "./worker-protocol.js";
function admitReport(raw, delivered, profile, times) {
    const report = parseWorkerJsonText(raw, 4);
    times?.push(process.hrtime.bigint());
    exact(report, ["schema_version", "kind", "profile", "result", "effects", "fuel_remaining"]);
    exact(report.result, ["type", "value"]);
    if (report.schema_version !== 1 || report.kind !== "operation_task_run" || report.profile !== profile
        || report.effects !== delivered || typeof report.fuel_remaining !== "number" || report.fuel_remaining < 0
        || report.fuel_remaining > 10_000)
        throw new Error("operation_invalid_report");
    // The decoder preserves decimal strings and admits only safe integer JSON numbers.
    readOperationValue(report.result.type, report.result.value);
    if (Array.isArray(report.result.value))
        Object.freeze(report.result.value);
    Object.freeze(report.result);
    return Object.freeze(report);
}
function selectReceipts(names, operations) {
    if (names === undefined)
        return undefined;
    const selected = new Set();
    for (const name of readOperationValue("string_list", names)) {
        const result = operations.find(op => op.name === name)?.result;
        if (selected.has(name) || (result !== "string" && result !== "integer" && result !== "optional_string")) {
            throw new Error("invalid_operation_receipt");
        }
        selected.add(name);
    }
    return selected;
}
function grantList(grants, caps) {
    const permitted = grants();
    if (!Array.isArray(permitted) || permitted.length > caps.size) {
        consumePromiseRejection(permitted);
        throw new Error("operation_invalid_grants");
    }
    return permitted;
}
/** Admission retains this snapshot for the run. Live checks retain no grants. */
export function liveGrants(grants, caps) {
    const unique = new Set();
    for (const cap of grantList(grants, caps)) {
        if (!caps.has(cap) || unique.has(cap))
            throw new Error("operation_invalid_grants");
        unique.add(cap);
    }
    return unique;
}
// Index only declarations. Check one Effect or all steps of a task against
// one fresh, fully validated grant list, including its trailing entries.
export function grantChecker(grants, caps) {
    // The SDK admits 32 operations. A custom registry can describe more.
    if (caps.size > 32)
        return (required) => {
            const current = liveGrants(grants, caps);
            return typeof required === "string" ? current.has(required) : required.every(cap => current.has(cap));
        };
    const bits = new Map();
    for (const cap of caps)
        bits.set(cap, 1 << bits.size);
    return (required) => {
        let seen = 0;
        for (const cap of grantList(grants, caps)) {
            const bit = bits.get(cap);
            if (bit === undefined || (seen & bit) !== 0)
                throw new Error("operation_invalid_grants");
            seen |= bit;
        }
        if (typeof required === "string")
            return (seen & bits.get(required)) !== 0;
        for (const cap of required)
            if ((seen & bits.get(cap)) === 0)
                return false;
        return true;
    };
}
/** Run application-declared scalar operations through the standalone Rust VM. */
export function createNodeOperationHost(options) {
    if (options.profile === "lese.operations")
        return operationHost("lese.operations", options);
    if (options.profile === undefined || options.profile === "javascript.operations") {
        return operationHost("javascript.operations", options);
    }
    throw new Error("operation_invalid_profile");
}
/** Internal task entry. Its private session is always cancelled before host close. */
export function createTaskOperationHost(options) {
    return operationHost("lese.operations", options, true);
}
// Retained evidence never captures the host. A late first read must prefer
// task cancellation. The hint has no link back to the signal or its owner.
function taskEvidence({ plan, report, before, receipts, signal }, after, lifetime, hint) {
    let joined;
    return { plan, report, before, after,
        get signal() {
            hint.read = true;
            return joined ??= AbortSignal.any([signal, lifetime]);
        },
        ...(receipts && { receipts }) };
}
function operationHost(profile, options, taskOwned = false) {
    const { registry, grants, verify, observe, compileDiagnostics, workerReuse } = options;
    const commitOnly = commitOnlyRegistries.has(registry);
    if (typeof grants !== "function" || typeof verify !== "function" || typeof registry?.dispatch !== "function"
        || (workerReuse !== undefined && (profile !== "lese.operations"
            || (workerReuse !== "sequential-v1" && workerReuse !== "sequential-v2")))
        || (observe !== undefined && typeof observe !== "function")
        || (compileDiagnostics !== undefined && compileDiagnostics !== "v1" && compileDiagnostics !== "v2")) {
        throw new Error("operation_invalid_host_options");
    }
    const operations = registry.describe();
    const selected = selectReceipts(options.receiptOperations, operations);
    // Identical raw reports cannot distinguish two calls made with one signal.
    const receiptRuns = selected && new WeakSet();
    const capabilities = new Map(operations.map((op) => [op.name, op.capability]));
    const caps = new Set(capabilities.values());
    const hasLiveGrant = grantChecker(grants, caps);
    const endpoint = Object.freeze({ window: "operations", epoch: randomUUID() });
    let attempt;
    let completion;
    let verificationHint;
    const lifetime = new AbortController();
    const observationHints = observe && { isProxy, layouts: new Int32Array(16) };
    const reportProbe = workerReuse && options[exchangeProbe]?.report;
    let busy = false;
    let serial = 0;
    const carrier = createWorkerTransport(options, {
        profile,
        workerReuse,
        compileDiagnostics,
        operations,
        grants: () => [...attempt.grants],
        retire: () => attempt?.retire(),
    });
    function checkOpen(signal) {
        if (lifetime.signal.aborted || signal.aborted)
            throw new Error("operation_host_closed");
    }
    function available(signal) {
        checkOpen(signal);
        if (busy)
            throw new Error("operation_host_busy");
    }
    function snapshot() {
        if (!observe)
            return undefined;
        const value = observe();
        if (isPromise(value)) {
            consumePromiseRejection(value);
            throw new Error("invalid_agent_record");
        }
        return json(value, "operation_observation", undefined, observationHints);
    }
    async function execute(candidate, signal, log, onProfile) {
        available(signal);
        if (reportProbe)
            reportProbe.length = 0;
        const times = onProfile || log ? undefined : reportProbe;
        if (receiptRuns?.has(signal))
            throw new Error("operation_receipt_signal_reused");
        receiptRuns?.add(signal);
        busy = true;
        completion = undefined;
        // A lazy AbortError stack captured during transport cleanup can keep
        // the timed Effect signals reachable. Create it before dispatch instead.
        const reason = commitOnly ? null : new DOMException("This operation was aborted", "AbortError");
        const effects = new AbortController();
        function retire() {
            if (!effects.signal.aborted)
                effects.abort(reason);
        }
        let interruption;
        try {
            const plan = proposal(candidate);
            const before = snapshot();
            checkOpen(signal);
            const admitted = liveGrants(grants, caps);
            checkOpen(signal);
            if (serial === Number.MAX_SAFE_INTEGER)
                throw new Error("operation_session_exhausted");
            const scope = { ...endpoint, session: `run_${++serial}` };
            let delivered = 0;
            const receipts = selected ? [] : undefined;
            attempt = { retire, grants: admitted };
            // The carrier checks scope, serial, operation name and challenge before delivery.
            async function dispatch(request) {
                try {
                    const deadline = performance.now() + request.budget_ms;
                    // The private gate checks the caller and the absolute deadline at each
                    // authorization boundary. Observers still get a distinct timed signal.
                    const actionSignal = commitOnly ? effects.signal
                        : AbortSignal.any([signal, effects.signal, AbortSignal.timeout(request.budget_ms)]);
                    const allows = (cap) => admitted.has(cap) && hasLiveGrant(cap)
                        && !actionSignal.aborted && !signal.aborted && performance.now() < deadline;
                    // Capture the attempt before dispatch. Only build the reply we send.
                    const { window, epoch, session } = scope;
                    const request_id = request.request_id;
                    let value;
                    try {
                        value = await registry.dispatch(request.operation, request.arguments, { signal: actionSignal, allows });
                        if (!allows(capabilities.get(request.operation)))
                            throw new Error("operation_authority_lost");
                        if (receipts && selected.has(request.operation)) {
                            if (value !== null && typeof value !== "string")
                                throw new Error("invalid_operation_receipt");
                            receipts.push(Object.freeze({ operation: request.operation, requestId: request.request_id, value }));
                        }
                    }
                    catch (error) {
                        if (effects.signal.aborted || signal.aborted)
                            return;
                        const code = handlerReason(error, actionSignal);
                        if (code && !actionSignal.aborted && performance.now() < deadline) {
                            interruption = { operation: request.operation, requestId: request.request_id, code };
                        }
                        retire();
                        await carrier.reply({ transport_version: 1, window, epoch, session, request_id,
                            status: "uncertain", value: null, error: "operation_failed" });
                        return;
                    }
                    delivered++;
                    await carrier.reply({ transport_version: 1, window, epoch, session, request_id,
                        status: "ok", value, error: null });
                }
                catch {
                    // Preserve the rejection turn and the original scope. Successful
                    // requests need no additional promise reaction on the stream path.
                    await undefined;
                    carrier.cancel(scope);
                }
            }
            const raw = await carrier.execute({ scope, log, source: plan.source, arguments: plan.arguments,
                inputMode: Object.hasOwn(plan, "inputMode") ? plan.inputMode : undefined, onRequest(request) {
                    void dispatch(request);
                } }, signal, onProfile);
            times?.push(process.hrtime.bigint());
            checkOpen(signal);
            const report = admitReport(raw, delivered, profile, times);
            times?.push(process.hrtime.bigint());
            completion = { plan, raw, report, signal, before, receipts: receipts && Object.freeze(receipts) };
            return raw;
        }
        catch (error) {
            if (times)
                times.length = 0;
            // An invalid inner report must also invalidate the parked transport.
            carrier.discardIdle();
            if (interruption && !signal.aborted && !lifetime.signal.aborted && error instanceof Error) {
                recordInterruption(error, signal, interruption);
            }
            throw error;
        }
        finally {
            retire();
            attempt = undefined;
            busy = false;
        }
    }
    return {
        async describe(signal) {
            available(signal);
            completion = undefined;
            return carrier.describe(signal);
        },
        execute(plan, signal, log) { return execute(plan, signal, log); },
        executeProfiled(plan, signal, onProfile, log) {
            if (typeof onProfile !== "function")
                return Promise.reject(new Error("operation_invalid_profile_sink"));
            return execute(plan, signal, log, onProfile);
        },
        async verify(raw, candidate, signal) {
            if (busy || lifetime.signal.aborted || signal.aborted)
                return false;
            const evidence = completion;
            // Even identical source, arguments and result bytes may belong to an older submission.
            if (!evidence || signal !== evidence.signal)
                return false;
            completion = undefined;
            if (raw !== evidence.raw)
                return false;
            busy = true;
            try {
                const plan = proposal(candidate);
                if (plan !== evidence.plan && !samePlan(plan, evidence.plan))
                    return false;
                // A verifier that reads signals repeatedly pays for the native join
                // alone. Keep only the last verified task's demand, never its evidence.
                if (taskOwned && !(verificationHint?.read && verificationHint.task === plan.task)) {
                    const after = snapshot();
                    if (signal.aborted || lifetime.signal.aborted)
                        return false;
                    const hint = { task: plan.task, read: false };
                    const verified = await verify(taskEvidence(evidence, after, lifetime.signal, hint));
                    if (verified !== true || signal.aborted || lifetime.signal.aborted)
                        return false;
                    verificationHint = hint;
                    return true;
                }
                // Direct callers own the signal and can abort it after closing the
                // host. Join eagerly here to preserve whichever cancellation wins.
                const verificationSignal = AbortSignal.any([signal, lifetime.signal]);
                const after = snapshot();
                if (verificationSignal.aborted)
                    return false;
                const verified = await verify({ plan: evidence.plan, report: evidence.report,
                    before: evidence.before, after, signal: verificationSignal,
                    ...(evidence.receipts && { receipts: evidence.receipts }) });
                return verified === true && !verificationSignal.aborted;
            }
            finally {
                busy = false;
            }
        },
        close() {
            lifetime.abort();
            completion = undefined;
            attempt?.retire();
            carrier.close(endpoint);
        },
    };
}
