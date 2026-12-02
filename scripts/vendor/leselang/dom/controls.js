function fail(code) { throw new Error(code); }
function requireFunction(value) {
    if (typeof value !== "function")
        fail("invalid_dom_control_options");
}
const bindings = new WeakMap();
// This guard lasts only for synchronous agent event dispatch, never an await.
let issuing;
function asyncResult(value) {
    if (value instanceof Promise) {
        // Refusing an async input/commit must not create an unhandled rejection.
        void Promise.prototype.then.call(value, undefined, () => { });
        return true;
    }
    return (typeof value === "object" && value !== null || typeof value === "function") && "then" in value;
}
/** Event identity, not ambient context, associates an agent call with its handler. */
function bind(element, options, kind, handler, beforeCommit) {
    requireFunction(options.read);
    requireFunction(options.changed);
    if (options.onError !== undefined)
        requireFunction(options.onError);
    if (beforeCommit !== undefined)
        requireFunction(beforeCommit);
    const read = options.read.bind(options), changed = options.changed.bind(options), onError = options.onError?.bind(options);
    const document = element?.ownerDocument, id = element?.id, tag = element?.tagName;
    const inputType = tag === "INPUT" ? element.type : undefined;
    if (!document || typeof document.getElementById !== "function" || typeof id !== "string" || !id
        || typeof element.addEventListener !== "function" || typeof element.removeEventListener !== "function"
        || typeof element.dispatchEvent !== "function"
        || (kind === "button" ? tag !== "BUTTON" || element.type !== "button"
            : tag !== "TEXTAREA" && (tag !== "INPUT" || !["text", "search", "url", "tel", "email", "password"].includes(inputType)))) {
        fail("invalid_dom_control_element");
    }
    const EventConstructor = document.defaultView?.Event;
    if (typeof EventConstructor !== "function")
        fail("invalid_dom_control_document");
    const eventType = kind === "button" ? "click" : "input";
    const owner = {};
    const ownedEvents = bindings.get(element) ?? new Set();
    if (ownedEvents.has(eventType))
        fail("dom_control_already_bound");
    const seen = new WeakSet();
    const manual = new AbortController();
    let disposed = false, dispatching, handling;
    function current() {
        if (disposed)
            fail("dom_control_disposed");
        if (!element.isConnected || element.ownerDocument !== document || element.id !== id
            || document.getElementById(id) !== element || element.tagName !== tag
            || (kind === "button" && element.type !== "button")
            || (inputType !== undefined && element.type !== inputType)) {
            fail("registered DOM instance has been replaced");
        }
    }
    function actionable() {
        current();
        if (element.disabled || (kind === "text" && element.readOnly))
            fail("dom_control_not_actionable");
    }
    function reject(invocation, error) {
        if (!invocation.failed) {
            invocation.failed = true;
            invocation.error = error;
        }
        invocation.finished = true;
        if (!invocation.notified) {
            invocation.notified = true;
            try {
                asyncResult(onError?.(invocation.error, invocation.origin));
            }
            catch { /* Display callbacks cannot recover an action. */ }
        }
    }
    function context(invocation, original) {
        let committing = false;
        const signal = original?.signal ?? manual.signal;
        const check = () => {
            if (invocation.failed)
                throw invocation.error;
            if (invocation.finished)
                fail("dom_action_finished");
            if (signal.aborted)
                fail("dom_action_cancelled");
            current();
        };
        invocation.check = check;
        invocation.actionable = () => { check(); actionable(); };
        return Object.freeze({ signal,
            commit(mutation) {
                check();
                if (committing)
                    fail("reentrant_commit");
                const run = () => {
                    committing = true;
                    try {
                        check();
                        actionable();
                        if (asyncResult(beforeCommit?.()))
                            fail("async_dom_before_commit");
                        check();
                        actionable();
                        const result = mutation();
                        if (asyncResult(result))
                            fail("async_commit");
                        return result;
                    }
                    finally {
                        committing = false;
                    }
                };
                return original ? original.commit(run) : run();
            },
            changed(...names) {
                check();
                if (!committing)
                    fail("registered_change_outside_commit");
                if (original)
                    original.changed(...names);
                else
                    changed(...names);
            },
        });
    }
    function invocation(event, origin, original) {
        const value = { event, origin, consumed: false, failed: false, notified: false, finished: false };
        value.context = context(value, original);
        return value;
    }
    function receive(event) {
        if (disposed)
            return;
        if (issuing && (issuing.owner !== owner || issuing.event !== event)) {
            issuing.reject(new Error("dom_event_reentry"));
            return;
        }
        const active = dispatching ?? handling;
        if (handling || (dispatching && (event !== dispatching.event || dispatching.consumed)) || seen.has(event)) {
            if (active)
                reject(active, new Error("dom_event_reentry"));
            else
                reject(invocation(event, "manual"), new Error("dom_event_reentry"));
            return;
        }
        const captured = dispatching ?? invocation(event, "manual");
        captured.consumed = true;
        seen.add(event);
        handling = captured;
        try {
            captured.actionable();
            const result = handler(captured);
            if (result !== undefined) {
                if (!(result instanceof Promise))
                    fail("invalid_dom_handler_result");
                captured.completion = Promise.prototype.then.call(result, (value) => {
                    captured.finished = true;
                    if (value !== undefined)
                        fail("invalid_dom_handler_result");
                }, (error) => { captured.finished = true; throw error; });
                // DOM event dispatch does not consume returned promises. Keep the exact
                // invocation's completion while also handling manual async failures.
                void captured.completion.catch((error) => reject(captured, error));
            }
            else
                captured.finished = true;
        }
        catch (error) {
            reject(captured, error);
        }
        finally {
            handling = undefined;
        }
    }
    ownedEvents.add(eventType);
    bindings.set(element, ownedEvents);
    try {
        element.addEventListener(eventType, receive);
    }
    catch (error) {
        ownedEvents.delete(eventType);
        if (!ownedEvents.size)
            bindings.delete(element);
        throw error;
    }
    return {
        read() { current(); const value = read(); current(); return value; },
        async dispatch(original, prepare, text) {
            actionable();
            if (dispatching || handling)
                fail("dom_event_reentry");
            if (issuing) {
                const error = new Error("dom_event_reentry");
                issuing.reject(error);
                throw error;
            }
            const event = new EventConstructor(eventType, { bubbles: true, cancelable: true });
            const captured = invocation(event, "agent", original);
            captured.text = text;
            dispatching = captured;
            issuing = { event, owner, reject: (error) => reject(captured, error) };
            try {
                const emit = () => {
                    if (prepare) {
                        prepare();
                        captured.actionable();
                        element.value = text;
                    }
                    element.dispatchEvent(event);
                };
                if (prepare)
                    captured.context.commit(emit);
                else
                    emit();
            }
            catch (error) {
                reject(captured, error);
            }
            finally {
                dispatching = undefined;
                if (issuing?.owner === owner)
                    issuing = undefined;
            }
            if (captured.failed)
                throw captured.error;
            if (!captured.consumed)
                fail("dom_handler_not_run");
            await captured.completion;
            if (captured.failed)
                throw captured.error;
            if (original.signal.aborted)
                fail("dom_action_cancelled");
            current();
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            manual.abort();
            element.removeEventListener(eventType, receive);
            ownedEvents.delete(eventType);
            if (!ownedEvents.size)
                bindings.delete(element);
        },
    };
}
/** Bind an application-owned button handler; every mutation remains explicit. */
export function createDomButtonControl(options) {
    requireFunction(options?.onClick);
    const onClick = options.onClick.bind(options);
    const binding = bind(options.element, options, "button", ({ context }) => onClick(context), options.beforeCommit?.bind(options));
    return Object.freeze({ control: Object.freeze({ read: binding.read,
            click: (context) => binding.dispatch(context) }), dispose: binding.dispose });
}
/** Assign an agent value and run the same synchronous input handler in one commit. */
export function createDomTextControl(options) {
    requireFunction(options?.onInput);
    if (options.validateText !== undefined)
        requireFunction(options.validateText);
    const onInput = options.onInput.bind(options), validateText = options.validateText?.bind(options), element = options.element;
    const binding = bind(element, options, "text", (invocation) => {
        const input = () => {
            const text = element.value;
            if (invocation.origin === "agent") {
                if (text !== invocation.text)
                    fail("dom_input_value_changed");
            }
            else if (asyncResult(validateText?.(text)))
                fail("async_dom_text_validation");
            invocation.actionable();
            if (element.value !== text)
                fail("dom_input_value_changed");
            const value = onInput(text, Object.freeze({ signal: invocation.context.signal, changed: invocation.context.changed }));
            if (value !== undefined) {
                asyncResult(value);
                fail("invalid_dom_handler_result");
            }
        };
        if (invocation.origin === "agent")
            input();
        else
            invocation.context.commit(input);
    });
    return Object.freeze({ control: Object.freeze({ read: binding.read,
            setText(text, context) {
                return binding.dispatch(context, () => {
                    if (typeof text !== "string")
                        fail("invalid_dom_text");
                    if (asyncResult(validateText?.(text)))
                        fail("async_dom_text_validation");
                }, text);
            } }), dispose: binding.dispose });
}
