const ranks = { debug: 1, info: 2, warn: 3, error: 4 };
const runtimeLevels = {
    session_started: "info", session_completed: "info", session_failed: "error", session_cancelled: "warn",
    effect_requested: "debug", effect_authorized: "debug", effect_dispatched: "debug", effect_accepted: "debug",
    effect_rejected: "warn", log_truncated: "warn",
};
const stages = ["poll", "authorize", "dispatch", "accept", "cancel", "output"];
const createdLog = Symbol("SessionLog");
class LogSubscription {
    [createdLog] = true;
    sessionId;
    minLevel;
    #sink;
    #taskId;
    #stepIndex;
    constructor(options, taskId, stepIndex) {
        const { sessionId, minLevel, sink } = options;
        if (typeof sessionId !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(sessionId)
            || typeof minLevel !== "string" || !Object.hasOwn(ranks, minLevel) || typeof sink !== "function")
            throw new Error("invalid_session_log");
        this.sessionId = sessionId;
        this.minLevel = minLevel;
        this.#sink = sink;
        this.#taskId = taskId;
        this.#stepIndex = stepIndex;
        Object.freeze(this);
    }
    /** @internal */
    forTask(taskId, stepIndex) {
        return new LogSubscription({ sessionId: this.sessionId, minLevel: this.minLevel, sink: this.#sink }, taskId, stepIndex);
    }
    /** @internal */
    agent(state) {
        const level = state.phase === "failed" ? "error"
            : state.phase === "cancelled" || state.phase === "cancelling" ? "warn" : "info";
        if (ranks[level] < ranks[this.minLevel])
            return;
        this.#write({ level, event: `agent_${state.phase}`, possible_partial_effects: state.possiblePartialEffects,
            ...(state.stepIndex === undefined ? {} : { step_index: state.stepIndex }) });
    }
    /** Accept one UTF-8-decoded native runtime record for this session. Unrelated diagnostics are ignored. */
    acceptRuntimeLine(line) { return this.readRuntimeLine(line, this.sessionId); }
    /** @internal The fixed Wasm identifier is local to one freshly instantiated module. */
    readRuntimeLine(line, wireId) {
        if (typeof line !== "string" || line.length > 1024)
            return false;
        let data;
        try {
            data = JSON.parse(line);
        }
        catch {
            return false;
        }
        if (!data || data.schema_version !== 1 || data.kind !== "lese_log" || data.session_id !== wireId
            || typeof data.event !== "string" || !Object.hasOwn(runtimeLevels, data.event))
            return false;
        const event = data.event;
        const level = runtimeLevels[event];
        if (data.level !== level)
            return false;
        if (ranks[level] < ranks[this.minLevel])
            return true;
        // Copy only typed native metadata. In particular, arbitrary child diagnostics,
        // source paths, provider messages, challenges and payloads cannot enter the sink.
        const { effect_index, fuel_remaining, operation, stage } = data;
        this.#write({ event, level,
            ...(Number.isSafeInteger(effect_index) && effect_index > 0 ? { effect_index } : {}),
            ...(Number.isSafeInteger(fuel_remaining) && fuel_remaining >= 0 ? { fuel_remaining } : {}),
            ...(typeof operation === "string" && operation.length <= 128
                && /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(operation) ? { operation } : {}),
            ...(stages.includes(stage) ? { stage } : {}),
        });
        return true;
    }
    #write(fields) {
        try {
            const pending = this.#sink(Object.freeze({ schema_version: 1, kind: "lese_log", session_id: this.sessionId,
                ...(this.#taskId === undefined ? {} : { task_id: this.#taskId }),
                ...(this.#stepIndex === undefined ? {} : { step_index: this.#stepIndex }), ...fields }));
            // A host may enqueue storage asynchronously. Never await it on the VM path.
            if (pending && typeof pending === "object" && "then" in pending)
                void Promise.resolve(pending).catch(() => { });
        }
        catch { /* Observer failures cannot grant, refuse or replay effects. */ }
    }
}
export function createSessionLog(options) { return new LogSubscription(options); }
/** @internal Bind native and agent records to the same admitted application task. */
export function taskLog(log, taskId, stepIndex) {
    return log instanceof LogSubscription ? log.forTask(taskId, stepIndex) : undefined;
}
/** @internal Bind a private Wasm instance's events to its host session. */
export function wasmLogLine(log, line) {
    if (log instanceof LogSubscription)
        log.readRuntimeLine(line, "wasm");
}
