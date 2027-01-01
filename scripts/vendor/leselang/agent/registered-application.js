import { applicationBinder } from "../bridge.js";
import { consumePromiseRejection } from "../native-promise.js";
import { applicationEvidence } from "./registered-evidence.js";
// Only the exact frozen SDK connection owns this reader. A wrapper may
// reconcile a separate application model in observe() and must run as given.
const snapshotReaders = new WeakMap();
export function registeredSnapshotReader(application) {
    return snapshotReaders.get(application);
}
function invalid() { throw new Error("invalid_registered_application_controls"); }
function declaration(name, control) {
    if (!control || typeof control !== "object" || Array.isArray(control)
        || ![Object.prototype, null].includes(Object.getPrototypeOf(control)))
        invalid();
    const methods = Object.getOwnPropertyDescriptors(control);
    if (Reflect.ownKeys(control).some((method) => !["read", "setText", "click"].includes(method)))
        invalid();
    for (const method of ["read", "setText", "click"]) {
        const descriptor = methods[method];
        if (descriptor && (!("value" in descriptor) || typeof descriptor.value !== "function"))
            invalid();
    }
    if (!methods.read)
        invalid();
    // Capture function identities once without calling any application reader.
    return Object.freeze({ name, read: methods.read.value.bind(control),
        setText: methods.setText?.value.bind(control), click: methods.click?.value.bind(control) });
}
/**
 * Fixed registered objects with application-owned readers and action handlers.
 * Mutations remain explicit synchronous commit callbacks, including after any
 * await. No scheduler, retry, rollback or cached application evidence is added.
 */
export function createRegisteredApplication(controls) {
    const engine = applicationEngine(controls, false);
    snapshotReaders.set(engine.application, engine.snapshot);
    return engine.application;
}
/**
 * Explicit mounting for at most 64 predeclared names. Structural changes never
 * retry an action, reuse an old generation or roll back domain side effects.
 */
export function createDynamicRegisteredApplication(slots) {
    const engine = applicationEngine(slots, true);
    const application = Object.freeze({ ...engine.application, mount: engine.mount, replace: engine.replace,
        unmount: engine.unmount, bindingRevision: engine.bindingRevision });
    snapshotReaders.set(application, engine.snapshot);
    return application;
}
function applicationEngine(controls, dynamic) {
    if (!controls || typeof controls !== "object" || Array.isArray(controls)
        || ![Object.prototype, null].includes(Object.getPrototypeOf(controls)))
        invalid();
    const keys = Reflect.ownKeys(controls);
    if (keys.length > 64 || keys.some((name) => typeof name !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(name)))
        invalid();
    const slots = new Map(keys.map((key) => {
        const name = key;
        const field = Object.getOwnPropertyDescriptor(controls, name);
        if (!field || !("value" in field) || !field.enumerable)
            invalid();
        return [name, dynamic && field.value === null ? null : declaration(name, field.value)];
    }));
    let active = null;
    let revision = 0;
    const bindingRevision = () => revision;
    let busy = false;
    let readers = 0;
    function available() {
        if (dynamic && (busy || readers))
            throw new Error("registered_application_busy");
    }
    function read(declared) {
        const before = revision;
        readers++;
        try {
            const value = declared.read();
            if (dynamic && revision !== before)
                throw new Error("registered_application_bindings_changed");
            return value;
        }
        finally {
            readers--;
        }
    }
    function checkedNames(values) {
        if (values.some((name) => typeof name !== "string" || !slots.has(name))) {
            throw new Error("unknown_registered_control");
        }
        return [...new Set(values)];
    }
    function requireAttached(attachment) {
        if (active !== attachment || attachment.detached || attachment.bridge.closed) {
            throw new Error("registered_application_detached");
        }
    }
    function actionContext(attachment, original, declared) {
        const capturedRevision = revision;
        let committing = false;
        function current() {
            requireAttached(attachment);
            if (dynamic && (revision !== capturedRevision || slots.get(declared.name) !== declared)) {
                throw new Error("registered_application_bindings_changed");
            }
        }
        return Object.freeze({
            signal: original.signal,
            commit(mutation) {
                current();
                return original.commit(() => {
                    current();
                    committing = true;
                    try {
                        return mutation();
                    }
                    finally {
                        committing = false;
                    }
                });
            },
            changed(...values) {
                const selected = checkedNames(values);
                if (!committing)
                    throw new Error("registered_change_outside_commit");
                current();
                if (original.signal.aborted)
                    throw new Error("registered_action_cancelled");
                // The enclosing original.commit supplied authority and revision gates.
                // Reentering it here would reject both nesting and self-disabling actions.
                for (const name of selected)
                    if (slots.get(name))
                        attachment.bridge.changed(name);
            },
        });
    }
    function adapter(attachment, declared) {
        const value = { read: () => read(declared) };
        if (declared.setText)
            value.setText = (text, context) => declared.setText(text, actionContext(attachment, context, declared));
        if (declared.click)
            value.click = (context) => declared.click(actionContext(attachment, context, declared));
        if (dynamic)
            attachment.bind(value, bindingRevision);
        return value;
    }
    function retire(attachment) {
        attachment.detached = true;
        try {
            attachment.bridge.close();
        }
        finally {
            if (active === attachment && !attachment.attaching)
                active = null;
        }
    }
    function change(kind, name, control) {
        available();
        if (typeof name !== "string" || !slots.has(name))
            throw new Error("unknown_registered_control");
        const previous = slots.get(name) ?? null;
        if (kind === "mount" ? previous !== null : previous === null) {
            throw new Error(kind === "mount" ? "registered_control_already_mounted" : "registered_control_not_mounted");
        }
        if (revision === Number.MAX_SAFE_INTEGER)
            throw new Error("registered_binding_revision_exhausted");
        busy = true;
        let attachment = null;
        try {
            const next = kind === "unmount" ? null : declaration(name, control);
            attachment = active;
            if (attachment) {
                requireAttached(attachment);
                if (kind === "mount")
                    attachment.bridge.register(name, adapter(attachment, next));
                else if (kind === "replace")
                    attachment.bridge.replace(name, adapter(attachment, next));
                else
                    attachment.bridge.unregister(name);
                requireAttached(attachment);
            }
            // No application callback can run between these two publication writes.
            slots.set(name, next);
            revision++;
        }
        catch (error) {
            // A Bridge failure can have invalidated an entry before throwing. Never
            // leave a live session with mismatched tables; keep declarations recoverable.
            if (attachment)
                retire(attachment);
            throw error;
        }
        finally {
            busy = false;
        }
    }
    function observe(order) {
        available();
        const before = revision;
        if (dynamic)
            busy = true;
        try {
            // Dynamic changes are blocked throughout the read. The map already
            // gives us declaration order, including slots mounted after creation.
            const rows = [];
            for (const declared of slots.values()) {
                if (!declared)
                    continue;
                const { name } = declared;
                const value = read(declared);
                if (!value || typeof value !== "object" || Array.isArray(value)
                    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
                    consumePromiseRejection(value);
                    throw new Error("invalid_application_observation");
                }
                const fields = Object.getOwnPropertyDescriptors(value);
                if (Object.hasOwn(fields, "identifier"))
                    throw new Error("invalid_application_observation");
                // Capture now so a later reader cannot replace this control's fields.
                rows.push({ prototype: Object.getPrototypeOf(value), fields, identifier: name });
            }
            const owned = applicationEvidence(rows, order);
            if (dynamic && revision !== before)
                throw new Error("registered_application_bindings_changed");
            return owned;
        }
        finally {
            if (dynamic)
                busy = false;
        }
    }
    const application = Object.freeze({
        attach(bridge) {
            if (active)
                throw new Error("registered_application_already_attached");
            available();
            const bind = applicationBinder(bridge);
            if (!bind)
                throw new Error("registered_application_detached");
            // Keep this slot through all reader callbacks, even a reentrant detach.
            const attachment = { bridge, bind, attaching: true, detached: false };
            active = attachment;
            if (dynamic)
                busy = true;
            try {
                for (const declared of slots.values()) {
                    if (!declared)
                        continue;
                    bridge.register(declared.name, adapter(attachment, declared));
                    requireAttached(attachment);
                }
                requireAttached(attachment);
            }
            catch (error) {
                bridge.close();
                if (active === attachment)
                    active = null;
                throw error;
            }
            finally {
                attachment.attaching = false;
                if (dynamic)
                    busy = false;
            }
        },
        detach(bridge) {
            if (dynamic && active?.bridge === bridge)
                active.detached = true;
            bridge.close();
            if (active?.bridge === bridge) {
                active.detached = true;
                if (!active.attaching)
                    active = null;
            }
        },
        observe() {
            return observe("declared").rows;
        },
        changed(...values) {
            const selected = checkedNames(values);
            available();
            if (!active)
                return;
            const attachment = active;
            requireAttached(attachment);
            if (attachment.attaching)
                throw new Error("registered_application_attaching");
            for (const name of selected)
                if (slots.get(name))
                    attachment.bridge.changed(name);
        },
    });
    return { application,
        // Only the public, declaration-order read can skip serialization.
        snapshot: () => observe("canonical").snapshot,
        mount: (name, control) => change("mount", name, control),
        replace: (name, control) => change("replace", name, control),
        unmount: (name) => change("unmount", name),
        bindingRevision };
}
