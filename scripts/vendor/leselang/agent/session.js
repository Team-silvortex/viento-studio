import { boundedText, errorText, fault, json, proposal } from "./data.js";
import { settleVerificationResult } from "../verification.js";
const CATALOG_LIMIT = 256 * 1024;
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
    async submit(message) {
        if (this.#active)
            fault("agent_task_pending");
        const admitted = boundedText(message, 8192, "message", true);
        if (this.#lastId === Number.MAX_SAFE_INTEGER)
            fault("agent_task_id_exhausted");
        const task = { id: ++this.#lastId, controller: new AbortController(), enteredExecute: false };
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
        this.#state = Object.freeze({
            taskId: task.id, phase,
            possiblePartialEffects: phase === "verified" ? false : task.enteredExecute,
            ...(task.plan ? { summary: task.plan.summary } : {}),
            ...(error ? { error } : {}),
            ...(phase === "failed" && task.verificationFailure ? { verificationFailure: task.verificationFailure } : {}),
        });
        try {
            this.#onEvent?.(this.#state);
        }
        catch { /* Observers cannot grant or reject execution. */ }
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
            const catalog = json(described, "catalog", CATALOG_LIMIT);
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
            const executed = await this.#host.execute(task.plan, signal);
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
            error = status === "cancelled" ? "agent_task_cancelled" : errorText(failure);
        }
        const outcome = Object.freeze({
            taskId: task.id, status,
            possiblePartialEffects: status !== "verified" && task.enteredExecute,
            ...(task.plan ? { plan: task.plan } : {}),
            ...(task.report !== undefined ? { report: task.report } : {}),
            ...(error ? { error } : {}),
            ...(status === "failed" && task.verificationFailure ? { verificationFailure: task.verificationFailure } : {}),
        });
        this.#active = null;
        this.#emit(task, status, error);
        return outcome;
    }
}
