import { Buffer } from "node:buffer";
import { isOperationScalarType, operationIdentifier, qualifiedOperationName } from "../operations/schema.js";
import { exact } from "./worker-protocol.js";
export class NodeOperationCompileError extends Error {
    diagnostic;
    constructor(message, diagnostic) {
        super(message);
        this.diagnostic = diagnostic;
        this.name = "NodeOperationCompileError";
    }
}
export class NodeOperationCompileReasonError extends Error {
    diagnostic;
    constructor(message, diagnostic) {
        super(message);
        this.diagnostic = diagnostic;
        this.name = "NodeOperationCompileReasonError";
    }
}
function invalid() { throw new Error("node_worker_invalid_diagnostic"); }
/** The enclosing frame was decoded as strict v4 JSON. Retain only admitted diagnostic fields. */
export function readCompileDiagnostic(value, source, version) {
    const code = value && typeof value === "object" && "code" in value && value.code;
    if (version === "v2" && code === "syntax_call_depth_exceeded") {
        exact(value, ["phase", "code"]);
        if (value.phase !== "compile")
            return invalid();
        return Object.freeze({ phase: "compile", code });
    }
    if (version === "v2" && code === "control_source_rejected") {
        exact(value, ["phase", "code", "reason"]);
        const { reason } = value;
        if (value.phase !== "compile" || (reason !== "call_limit" && reason !== "node_limit" && reason !== "depth_limit"))
            return invalid();
        return Object.freeze({ phase: "compile", code, reason });
    }
    const common = ["phase", "code", "operation", "span"];
    const mismatch = code === "argument_type_mismatch";
    exact(value, mismatch ? [...common, "parameter", "expected", "actual"] : common);
    if (value.phase !== "compile" || !qualifiedOperationName(value.operation))
        return invalid();
    exact(value.span, ["start", "end"]);
    const { start, end } = value.span;
    const bytes = Buffer.from(source);
    if (typeof start !== "number" || typeof end !== "number" || start < 0 || end <= start || end > bytes.length
        || (bytes[start] & 0xc0) === 0x80 || (end < bytes.length && (bytes[end] & 0xc0) === 0x80))
        return invalid();
    const span = Object.freeze({ start, end });
    if (code === "unknown_operation") {
        return Object.freeze({ phase: "compile", code, operation: value.operation, span });
    }
    if (!mismatch || !operationIdentifier(value.parameter) || !isOperationScalarType(value.expected)
        || !isOperationScalarType(value.actual) || value.expected === value.actual)
        return invalid();
    return Object.freeze({ phase: "compile", code: "argument_type_mismatch", operation: value.operation, span,
        parameter: value.parameter, expected: value.expected, actual: value.actual });
}
