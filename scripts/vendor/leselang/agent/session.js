import { taskLog } from "./log.js";
import { sessionInterruption } from "./interruption.js";
import { consumePromiseRejection } from "../native-promise.js";
import { boundedText, errorText, fault, json, proposal, readCatalog } from "./data.js";
import { settleVerificationResult } from "../verification.js";
/** Guard capture and each freshness check must finish before a decision can proceed. */
export function admitWorkflowGuard(probe) {
    if (typeof probe !== "function") {
        consumePromiseRejection(probe);
        fault("workflow_decision_guard_required");
    }
    return () => {
        const result = probe();
        if (result === true)
            return true;
        consumePromiseRejection(result);
        return false;
    };
}
/**
 * One explicit user submission at a time. Cancellation does not release the
 * slot until outstanding provider/host work settles; late work cannot overlap
 * a new task. The host is responsible for bounded waits and real cancellation.
 */
export class AgentSession {
    #provider;
    #host;
    #onEvent;
    #active = null;
    #lastId = 0;
    #state = Object.freeze({ taskId: 0, phase: "idle", possiblePartialEffects: false });
    constructor(options) {
        if (typeof options.provider?.plan !== "function" ||
            [options.host?.describe, options.host?.execute, options.host?.verify].some((fn) => typeof fn !== "function") ||
            (options.host?.verifyDetailed !== undefined && typeof options.host.verifyDetailed !== "function") ||
            (options.onEvent !== undefined && typeof options.onEvent !== "function"))
            fault("invalid_agent_adapter");
        this.#provider = options.provider;
        this.#host = options.host;
        this.#onEvent = options.onEvent;
    }
    get busy() { return this.#active !== null; }
    get state() { return this.#state; }
    async submit(message, log) {
        if (this.#active)
            fault("agent_task_pending");
        const admitted = boundedText(message, 8192, "message", true);
        if (this.#lastId === Number.MAX_SAFE_INTEGER)
            fault("agent_task_id_exhausted");
        const id = ++this.#lastId;
        const task = { id, controller: new AbortController(), enteredExecute: false, log: log && taskLog(log, id) };
        this.#active = task;
        return this.#run(task, admitted);
    }
    cancel() {
        const task = this.#active;
        if (!task || task.controller.signal.aborted)
            return false;
        task.controller.abort();
        this.#emit(task, "cancelling");
        return true;
    }
    #check(task) {
        if (this.#active !== task || task.controller.signal.aborted)
            fault("agent_task_cancelled");
    }
    #emit(task, phase, error) {
        const state = this.#state = Object.freeze({
            taskId: task.id, phase,
            possiblePartialEffects: phase === "verified" ? false : task.enteredExecute,
            ...(task.plan ? { summary: task.plan.summary } : {}),
            ...(error ? { error } : {}),
            ...(phase === "failed" && task.interruption ? { interruption: task.interruption } : {}),
            ...(phase === "failed" && task.verificationFailure ? { verificationFailure: task.verificationFailure } : {}),
        });
        if (task.log) {
            task.log.agent(state);
            // A synchronous subscriber can cancel or submit the next task.
            if (this.#state !== state)
                return;
        }
        if (this.#onEvent) {
            try {
                consumePromiseRejection(this.#onEvent(state));
            }
            catch { /* Observers cannot grant or reject execution. */ }
        }
    }
    async #run(task, message) {
        const signal = task.controller.signal;
        let status = "failed";
        let error;
        try {
            this.#emit(task, "describing");
            this.#check(task);
            const described = await this.#host.describe(signal);
            this.#check(task);
            const catalog = readCatalog(described);
            this.#check(task);
            this.#emit(task, "planning");
            this.#check(task);
            const planned = await this.#provider.plan(Object.freeze({ taskId: task.id, message, catalog }), signal);
            this.#check(task);
            task.plan = proposal(planned);
            this.#check(task);
            this.#emit(task, "executing");
            this.#check(task);
            task.enteredExecute = true;
            // Keep the public state accurate while awaiting the host without emitting
            // another phase transition. Admission observers can cancel before entry.
            this.#state = Object.freeze({ ...this.#state, possiblePartialEffects: true });
            const executed = task.log ? await this.#host.execute(task.plan, signal, task.log)
                : await this.#host.execute(task.plan, signal);
            this.#check(task);
            task.report = json(executed, "report");
            this.#check(task);
            this.#emit(task, "verifying");
            this.#check(task);
            if (this.#host.verifyDetailed) {
                const verification = await settleVerificationResult(this.#host.verifyDetailed(task.report, task.plan, signal));
                this.#check(task);
                if (!verification.verified) {
                    task.verificationFailure = verification.diagnostic;
                    fault("application_verification_failed");
                }
            }
            else {
                const verified = await this.#host.verify(task.report, task.plan, signal);
                this.#check(task);
                if (verified !== true)
                    fault("application_verification_failed");
            }
            status = "verified";
        }
        catch (failure) {
            status = signal.aborted ? "cancelled" : "failed";
            if (status === "failed" && this.#state.phase === "executing") {
                task.interruption = sessionInterruption(failure, signal);
            }
            error = status === "cancelled" ? "agent_task_cancelled" : errorText(failure);
        }
        const outcome = Object.freeze({
            taskId: task.id, status,
            possiblePartialEffects: status !== "verified" && task.enteredExecute,
            ...(task.plan ? { plan: task.plan } : {}),
            ...(task.report !== undefined ? { report: task.report } : {}),
            ...(error ? { error } : {}),
            ...(task.interruption ? { interruption: task.interruption } : {}),
            ...(status === "failed" && task.verificationFailure ? { verificationFailure: task.verificationFailure } : {}),
        });
        this.#active = null;
        this.#emit(task, status, error);
        return outcome;
    }
}
