import { fitsUtf8, textBytes } from "./data.js";
import { list, record, uint } from "../semantics/json.js";
const evidenceLimit = 128 * 1024;
const inventoryFields = ["clicks", "editable", "enabled", "identifier", "role", "title", "value"];
/** Detach bounded application data without calling getters or coercions. */
function ownEvidence(value, input = "values") {
    const seen = new Set();
    let nodes = 0;
    let bytes = 0;
    function copy(value, depth, knownAsciiKey = false) {
        if (++nodes > 8192 || depth > 32)
            throw new Error("invalid_application_evidence");
        if (value === null || typeof value === "boolean")
            return value;
        if (typeof value === "number" && Number.isSafeInteger(value))
            return value;
        if (typeof value === "string") {
            bytes += knownAsciiKey ? value.length : textBytes(value, evidenceLimit - bytes, "application_evidence");
            if (bytes > evidenceLimit)
                throw new Error("invalid_application_evidence");
            return value;
        }
        if (typeof value !== "object" || value === null || seen.has(value))
            throw new Error("invalid_application_evidence");
        seen.add(value);
        try {
            if (Array.isArray(value)) {
                if (value.length > 8192 || Reflect.ownKeys(value).length !== value.length + 1)
                    throw new Error("invalid_application_evidence");
                return Array.from({ length: value.length }, (_, index) => {
                    const field = Object.getOwnPropertyDescriptor(value, String(index));
                    if (!field || !("value" in field) || !field.enumerable)
                        throw new Error("invalid_application_evidence");
                    return copy(field.value, depth + 1);
                });
            }
            // Only the application reader supplies captured descriptors, one record
            // per top-level control. Nested values still go through ordinary checks.
            const captured = input === "captured_controls" && depth === 1 ? value : undefined;
            const prototype = captured ? captured.prototype : Object.getPrototypeOf(value);
            if (prototype !== Object.prototype && prototype !== null)
                throw new Error("invalid_application_evidence");
            const keys = Reflect.ownKeys(captured ? captured.fields : value);
            const inventory = keys.length === inventoryFields.length
                && keys.every((key) => typeof key === "string" && inventoryFields.includes(key));
            let orderedKeys = inventoryFields;
            if (!inventory) {
                if (keys.length > 8192 || keys.some((key) => typeof key !== "string"))
                    throw new Error("invalid_application_evidence");
                orderedKeys = keys.sort();
            }
            const result = Object.create(null);
            for (const key of orderedKeys) {
                const field = captured ? captured.fields[key] : Object.getOwnPropertyDescriptor(value, key);
                if (!field || !("value" in field) || !field.enumerable)
                    throw new Error("invalid_application_evidence");
                copy(key, depth + 1, inventory);
                result[key] = copy(field.value, depth + 1);
            }
            return result;
        }
        finally {
            seen.delete(value);
        }
    }
    return copy(value, 0);
}
function serializeEvidence(owned) {
    const result = JSON.stringify(owned);
    if (!fitsUtf8(result, evidenceLimit))
        throw new Error("invalid_application_evidence");
    return result;
}
function checkedInventory(rows) {
    if (!validInventory(rows)) {
        // The escaped size limit takes precedence over invalid application rows.
        serializeEvidence(rows);
        throw new Error("invalid_application_observation");
    }
    return rows;
}
function validInventory(rows) {
    if (!Array.isArray(rows) || rows.length > 64)
        return false;
    const identifiers = new Set();
    for (const row of rows) {
        if (!row || typeof row !== "object" || Array.isArray(row)
            || Object.keys(row).length !== inventoryFields.length
            || typeof row.enabled !== "boolean" || typeof row.editable !== "boolean"
            || !Number.isInteger(row.clicks) || row.clicks < 0 || row.clicks > 0xffff_ffff) {
            return false;
        }
        for (const field of ["identifier", "role", "title", "value"]) {
            if (typeof row[field] !== "string" || !fitsUtf8(row[field], 4096)) {
                return false;
            }
        }
        if (!row.identifier || identifiers.has(row.identifier))
            return false;
        identifiers.add(row.identifier);
    }
    return true;
}
function sortedSnapshot(rows) {
    rows.sort((left, right) => left.identifier < right.identifier ? -1 : left.identifier > right.identifier ? 1 : 0);
    return serializeEvidence(rows);
}
export function snapshots(value) {
    return sortedSnapshot(checkedInventory(ownEvidence(value)));
}
/** Return independent plain records in the order the application read them. */
export function applicationObservationRows(controls) {
    const rows = checkedInventory(ownEvidence(controls, "captured_controls"));
    serializeEvidence(rows);
    if (rows.some((row) => !fitsUtf8(row.role, 64)))
        throw new Error("invalid_application_observation");
    // JSON represents -0 as 0. Keep the public observation in that same form.
    return rows.map((row) => ({ ...row, clicks: row.clicks || 0 }));
}
export function samePlan(left, right) {
    return left.task === right.task && left.source === right.source
        && left.inputMode === right.inputMode
        && serializeEvidence(ownEvidence(left.arguments)) === serializeEvidence(ownEvidence(right.arguments));
}
function reportSnapshots(value) {
    // readReport has already detached these rows. Preserve canonical key order
    // while converting the exact wire count to the application's u32 Number.
    const rows = list(value, 64).map((entry) => {
        const row = record(entry, inventoryFields);
        return { __proto__: null, clicks: Number(uint(row.clicks, 0xffffffffn)), editable: row.editable,
            enabled: row.enabled, identifier: row.identifier, role: row.role, title: row.title, value: row.value };
    });
    if (!validInventory(rows))
        throw new Error("invalid_application_observation");
    return sortedSnapshot(rows);
}
export function observations(report, fields) {
    return { before: reportSnapshots(report[fields.before]), after: reportSnapshots(report[fields.after]) };
}
