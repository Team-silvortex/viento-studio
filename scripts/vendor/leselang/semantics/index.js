import { taskInputs, validate } from "./catalog.js";
import { decode, encoder, fail, list, record, text } from "./json.js";
import { generate } from "./source.js";
import { verifyDetailed } from "./report.js";
function reportConfiguration(options) {
    if (options === undefined)
        return undefined;
    if (!options || typeof options !== "object" || Array.isArray(options)
        || ![Object.prototype, null].includes(Object.getPrototypeOf(options)))
        fail("report options");
    const keys = Reflect.ownKeys(options);
    if (keys.some((key) => key !== "executionReports"))
        fail("report options");
    const field = Object.getOwnPropertyDescriptor(options, "executionReports");
    if (!field)
        return undefined;
    if (!field.enumerable || !("value" in field) || (field.value !== undefined && field.value !== "v1"))
        fail("report options");
    return field.value;
}
/**
 * Validate semantics v1/v2/v3 without a profile-specific strategy or runtime action.
 * Raw JSON preserves duplicate-key and u64 checks; decoded objects must contain
 * only exact safe Number integers. Returned plans contain strings, never BigInt.
 */
export function prepareSemanticCatalog(value, options) {
    const executionReports = reportConfiguration(options);
    const catalog = validate(decode(value, 256 * 1024));
    const tasks = Object.freeze([...catalog.tasks.values()].map((task) => {
        const inputs = taskInputs(task, catalog.semanticVersion);
        return Object.freeze({ id: task.id, summary: task.summary,
            ...(catalog.semanticVersion === 3n ? { inputNames: Object.freeze(inputs) } : inputs.length ? { inputName: inputs[0] } : {}) });
    }));
    return Object.freeze({
        profile: catalog.profile, tasks,
        prepare(taskId, arguments_) {
            const task = catalog.tasks.get(taskId);
            if (!task)
                fail("undeclared task");
            const inputs = taskInputs(task, catalog.semanticVersion);
            const raw = record(decode(arguments_, catalog.semanticVersion === 3n ? 128 * 1024 : 16 * 1024), inputs);
            const args = Object.create(null);
            let bytes = 0;
            for (const input of inputs) {
                args[input] = text(raw[input], 4096);
                bytes += encoder.encode(args[input]).length;
                if (catalog.semanticVersion === 3n && args[input].includes("\0"))
                    fail("task input contains NUL");
            }
            if (catalog.semanticVersion === 3n && bytes > 16 * 1024)
                fail("task argument total bound");
            Object.freeze(args);
            const source = generate(catalog, task);
            const plan = Object.freeze({ task: taskId, summary: task.summary, source, arguments: args,
                ...(catalog.semanticVersion === 3n ? { inputMode: "named_strings" } : {}) });
            const expectedEffects = list(task.steps, 21).filter((step) => record(step).kind === "call").length;
            const checks = Object.freeze(list(record(task.verification).predicates, 64).map((predicate) => record(predicate).id));
            return Object.freeze({ plan, expectedEffects, checks,
                verify: (report) => verifyDetailed(catalog, task, args, expectedEffects, report, executionReports).verified,
                verifyDetailed: (report) => verifyDetailed(catalog, task, args, expectedEffects, report, executionReports) });
        },
    });
}
