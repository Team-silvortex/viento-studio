const U32_MAX = 0xffff_ffff;
const MAX_OBJECTS = 64;
const MAX_TEXT_BYTES = 4096;
const MAX_BUDGET_MS = 5000;
const encoder = new TextEncoder();
class Fault extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
function reject(code) {
    throw new Fault(code);
}
function record(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        reject("malformed_request");
    }
    return value;
}
function exact(value, keys) {
    const actual = Object.keys(value);
    if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) {
        reject("malformed_request");
    }
}
function integer(value, minimum = 0, maximum = U32_MAX) {
    if (!Number.isInteger(value) || typeof value !== "number" || value < minimum || value > maximum) {
        reject("malformed_request");
    }
    return value;
}
function text(value, limit = MAX_TEXT_BYTES) {
    if (typeof value !== "string" || encoder.encode(value).length > limit) {
        reject("malformed_request");
    }
    // JSON cannot transport isolated UTF-16 surrogates into Rust String faithfully.
    for (let index = 0; index < value.length; index += 1) {
        const unit = value.charCodeAt(index);
        if (unit >= 0xd800 && unit <= 0xdbff) {
            const next = value.charCodeAt(++index);
            if (!(next >= 0xdc00 && next <= 0xdfff))
                reject("malformed_request");
        }
        else if (unit >= 0xdc00 && unit <= 0xdfff) {
            reject("malformed_request");
        }
    }
    return value;
}
function key(value) {
    const result = text(value, 64);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(result))
        reject("malformed_request");
    return result;
}
function state(value) {
    try {
        if (typeof value.enabled !== "boolean" || typeof value.editable !== "boolean") {
            reject("invalid_state");
        }
        return Object.freeze({
            role: text(value.role, 64),
            title: text(value.title),
            value: text(value.value),
            enabled: value.enabled,
            editable: value.editable,
            clicks: integer(value.clicks),
        });
    }
    catch {
        return reject("invalid_state");
    }
}
function same(left, right) {
    return left.role === right.role && left.title === right.title && left.value === right.value &&
        left.enabled === right.enabled && left.editable === right.editable && left.clicks === right.clicks;
}
/** One trusted application endpoint and one execution session own this bridge. */
export class Bridge {
    scope;
    #entries = new Map();
    #lastRequest = 0;
    #pending = null;
    #live = true;
    #granted = true;
    constructor(scope) {
        this.scope = Object.freeze({ window: key(scope.window), epoch: key(scope.epoch), session: key(scope.session) });
    }
    /** Whether this execution has been permanently closed or cancelled. */
    get closed() { return !this.#live; }
    register(name, adapter) {
        this.#requireLive();
        key(name);
        const previous = this.#entries.get(name);
        if (previous?.adapter)
            reject("duplicate_object");
        if (!previous && this.#entries.size >= MAX_OBJECTS)
            reject("object_limit");
        const observed = state(adapter.read());
        // Readers are application callbacks and may close or reenter this bridge.
        this.#requireLive();
        if (this.#entries.get(name) !== previous)
            reject("stale_object");
        if (!previous && this.#entries.size >= MAX_OBJECTS)
            reject("object_limit");
        const generation = previous ? this.#nextGeneration(previous) : 1;
        this.#entries.set(name, { name, generation, revision: 0, adapter, observed });
    }
    replace(name, adapter) {
        this.#requireLive();
        const previous = this.#entry(name);
        const previousGeneration = previous.generation;
        const previousAdapter = previous.adapter;
        const observed = state(adapter.read());
        this.#requireLive();
        if (this.#entries.get(name) !== previous || previous.generation !== previousGeneration
            || previous.adapter !== previousAdapter)
            reject("stale_object");
        const generation = this.#nextGeneration(previous);
        // A distinct entry also fences callbacks retaining the previous adapter.
        this.#entries.set(name, { name, generation, revision: 0, adapter, observed });
    }
    unregister(name) {
        this.#requireLive();
        const entry = this.#entry(name);
        entry.generation = this.#nextGeneration(entry);
        entry.adapter = null;
    }
    /** Record model changes, including ABA or dependencies invisible to read(). */
    changed(name) {
        this.#requireLive();
        this.#advance(this.#entry(name));
    }
    cancel(session) {
        if (session !== this.scope.session)
            return;
        this.#live = false;
        this.#pending?.controller.abort();
    }
    revoke() {
        this.#granted = false;
        this.#pending?.controller.abort();
    }
    close() {
        this.#live = false;
        this.#pending?.controller.abort();
    }
    async handle(input) {
        let requestId = 0;
        let pending = null;
        try {
            const envelope = record(input);
            if (typeof envelope.request_id === "number" && Number.isInteger(envelope.request_id) &&
                envelope.request_id >= 1 && envelope.request_id <= U32_MAX)
                requestId = envelope.request_id;
            const request = this.#request(input);
            requestId = request.request_id;
            this.#requireLive();
            if (!this.#granted)
                reject("revoked");
            if (this.#pending)
                reject("busy");
            if (request.request_id !== this.#lastRequest + 1)
                reject("request_order");
            this.#lastRequest = request.request_id;
            pending = {
                request, controller: new AbortController(), deadline: performance.now() + request.budget_ms,
                entry: null, generation: 0, revision: 0, invoked: false, committing: false,
            };
            this.#pending = pending;
            const value = await this.#dispatch(pending);
            this.#fence(pending, false);
            return this.#reply(requestId, "ok", value, null);
        }
        catch (error) {
            return this.#reply(requestId, pending?.invoked ? "uncertain" : "rejected", null, error instanceof Fault ? error.code : "adapter_failed");
        }
        finally {
            if (pending && this.#pending === pending)
                this.#pending = null;
        }
    }
    #request(input) {
        const request = record(input);
        exact(request, ["transport_version", "window", "epoch", "session", "request_id", "budget_ms", "operation", "arguments"]);
        if (request.transport_version !== 1)
            reject("transport_version");
        integer(request.request_id, 1);
        integer(request.budget_ms, 1, MAX_BUDGET_MS);
        if (request.window !== this.scope.window)
            reject("wrong_window");
        if (request.epoch !== this.scope.epoch)
            reject("wrong_epoch");
        if (request.session !== this.scope.session)
            reject("wrong_session");
        const args = record(request.arguments);
        let admitted;
        switch (request.operation) {
            case "gui.list":
                exact(args, []);
                admitted = {};
                break;
            case "gui.find":
                exact(args, ["name"]);
                admitted = { name: key(args.name) };
                break;
            case "gui.observe":
                exact(args, ["target"]);
                admitted = { target: this.#target(args.target) };
                break;
            case "gui.set_text":
                exact(args, ["target", "expected_revision", "text"]);
                admitted = { target: this.#target(args.target), expected_revision: integer(args.expected_revision), text: text(args.text) };
                break;
            case "gui.click":
                exact(args, ["target", "expected_revision"]);
                admitted = { target: this.#target(args.target), expected_revision: integer(args.expected_revision) };
                break;
            default: reject("unknown_operation");
        }
        // Own admitted data before yielding to callbacks; callers cannot edit an in-flight request.
        return {
            transport_version: 1, ...this.scope, request_id: request.request_id,
            budget_ms: request.budget_ms, operation: request.operation,
            arguments: admitted,
        };
    }
    #target(value) {
        const target = record(value);
        exact(target, ["name", "generation"]);
        return { name: key(target.name), generation: integer(target.generation, 1) };
    }
    #reply(requestId, status, value, error) {
        return { transport_version: 1, ...this.scope, request_id: requestId, status, value, error };
    }
    async #dispatch(pending) {
        const { operation, arguments: args } = pending.request;
        if (operation === "gui.list") {
            return [...this.#entries.values()].filter((entry) => entry.adapter !== null).map((entry) => entry.name);
        }
        if (operation === "gui.find") {
            const entry = this.#entry(args.name);
            this.#refresh(entry);
            return { name: entry.name, generation: entry.generation };
        }
        const target = this.#target(args.target);
        const entry = this.#entry(target.name);
        if (entry.generation !== target.generation)
            reject("stale_object");
        const observed = this.#refresh(entry);
        if (operation === "gui.observe")
            return this.#snapshot(entry, observed);
        if (entry.revision !== args.expected_revision)
            reject("stale_revision");
        if (!observed.enabled)
            reject("disabled");
        if (operation === "gui.set_text" && (observed.role !== "text_field" || !observed.editable || !entry.adapter?.setText)) {
            reject("not_editable");
        }
        if (operation === "gui.click" && (observed.role !== "button" || !entry.adapter?.click)) {
            reject("not_clickable");
        }
        // Admission fences re-use even when invocation subsequently rejects.
        this.#advance(entry);
        pending.entry = entry;
        pending.generation = entry.generation;
        pending.revision = entry.revision;
        const context = Object.freeze({
            signal: pending.controller.signal,
            commit: (mutation) => {
                this.#fence(pending);
                if (pending.committing)
                    reject("reentrant_commit");
                this.#advance(entry);
                pending.revision = entry.revision;
                pending.committing = true;
                try {
                    const result = mutation();
                    if (result && typeof result.then === "function")
                        reject("async_commit");
                    // The synchronous callback can call changed() for its own event handlers.
                    if (!entry.adapter || this.#entries.get(entry.name) !== entry || entry.generation !== pending.generation) {
                        reject("stale_object");
                    }
                    this.#refresh(entry);
                    pending.revision = entry.revision;
                    return result;
                }
                finally {
                    pending.committing = false;
                }
            },
        });
        let timer;
        let abort;
        try {
            const interrupted = new Promise((_, fail) => {
                timer = setTimeout(() => {
                    // Timer rounding can invoke this callback just before the fractional
                    // deadline. Settle its explicit cause before the abort listener runs.
                    fail(new Fault("deadline"));
                    pending.controller.abort();
                }, Math.max(0, pending.deadline - performance.now()));
                abort = () => fail(new Fault(performance.now() >= pending.deadline ? "deadline" : "cancelled"));
                pending.controller.signal.addEventListener("abort", abort, { once: true });
            });
            const completion = Promise.resolve().then(() => {
                this.#fence(pending);
                pending.invoked = true;
                return operation === "gui.set_text"
                    ? entry.adapter.setText(args.text, context)
                    : entry.adapter.click(context);
            });
            await Promise.race([completion, interrupted]);
            this.#fence(pending, false);
            return true;
        }
        finally {
            if (timer !== undefined)
                clearTimeout(timer);
            if (abort)
                pending.controller.signal.removeEventListener("abort", abort);
        }
    }
    #snapshot(entry, observed) {
        return { identifier: entry.name, generation: entry.generation, revision: entry.revision, ...observed };
    }
    #authority(pending) {
        this.#requireLive();
        if (!this.#granted)
            reject("revoked");
        if (this.#pending !== pending || pending.controller.signal.aborted)
            reject("cancelled");
        if (performance.now() >= pending.deadline)
            reject("deadline");
    }
    #fence(pending, requireActionable = true) {
        this.#authority(pending);
        if (pending.entry) {
            const entry = pending.entry;
            if (this.#entries.get(entry.name) !== entry || !entry.adapter || entry.generation !== pending.generation) {
                reject("stale_object");
            }
            this.#refresh(entry);
            // A reader is application code: it can revoke, close or replace the
            // object while returning an otherwise identical state. Recheck after it.
            this.#authority(pending);
            if (this.#entries.get(entry.name) !== entry || !entry.adapter || entry.generation !== pending.generation) {
                reject("stale_object");
            }
            if (entry.revision !== pending.revision)
                reject("stale_revision");
            // Invocation and every mutation require current actionability. Settlement
            // may observe a control disabled or made read-only by its own successful
            // commit. Its captured revision must still match: external changes,
            // including disabling outside that commit, remain stale.
            if (requireActionable && !entry.observed.enabled)
                reject("disabled");
            if (requireActionable && pending.request.operation === "gui.set_text" && !entry.observed.editable)
                reject("not_editable");
        }
    }
    #entry(name) {
        const entry = this.#entries.get(name);
        if (!entry?.adapter)
            reject("unknown_object");
        return entry;
    }
    #refresh(entry) {
        if (!entry.adapter)
            reject("stale_object");
        const adapter = entry.adapter;
        const generation = entry.generation;
        const observed = state(adapter.read());
        this.#requireLive();
        if (this.#entries.get(entry.name) !== entry || entry.generation !== generation
            || entry.adapter !== adapter)
            reject("stale_object");
        if (!same(observed, entry.observed)) {
            this.#advance(entry);
            entry.observed = observed;
        }
        return observed;
    }
    #nextGeneration(entry) {
        if (entry.generation === U32_MAX) {
            entry.adapter = null;
            return reject("generation_exhausted");
        }
        return entry.generation + 1;
    }
    #advance(entry) {
        if (entry.revision === U32_MAX) {
            entry.adapter = null;
            reject("revision_exhausted");
        }
        entry.revision += 1;
    }
    #requireLive() {
        if (!this.#live)
            reject("closed");
    }
}
