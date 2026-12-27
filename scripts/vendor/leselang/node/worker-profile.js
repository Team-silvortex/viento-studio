/** One host clock per profiled child. Worker fields are elapsed durations on its own clock. */
class WorkerClock {
    start = process.hrtime.bigint();
    spawnReturnedAt;
    readyAt;
    stopAt;
    spawnReturned() {
        this.spawnReturnedAt = process.hrtime.bigint();
    }
    ready() {
        if (this.readyAt !== undefined)
            throw new Error("node_worker_duplicate_ready");
        this.readyAt = process.hrtime.bigint();
    }
    stop() {
        this.stopAt ??= process.hrtime.bigint();
    }
}
export class GuiWorkerClock extends WorkerClock {
    worker = null;
    report(fields, requestCount) {
        const { compile_ns, vm_local_ns, exchange_ns, exchange_count } = fields;
        const duration = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
        if (!duration(compile_ns) || !duration(vm_local_ns) || !duration(exchange_ns) || exchange_count !== requestCount) {
            throw new Error("node_worker_invalid_profile");
        }
        this.worker = { compile_ns, vm_local_ns, exchange_ns, exchange_count: requestCount };
        this.stopAt = process.hrtime.bigint();
    }
    cancel() {
        this.stopAt = process.hrtime.bigint();
        this.worker = null;
    }
    finish(close, requestCount) {
        if (this.spawnReturnedAt === undefined || this.readyAt === undefined || this.stopAt === undefined) {
            throw new Error("node_worker_incomplete_profile");
        }
        return {
            wall_ns: Number(close - this.start),
            startup_ns: Number(this.readyAt - this.start),
            spawn_call_ns: Number(this.spawnReturnedAt - this.start),
            shutdown_ns: Number(close - this.stopAt),
            request_count: requestCount,
            worker_profile: this.worker,
        };
    }
}
const duration = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export class OperationWorkerClock extends WorkerClock {
    handlerStart;
    handled = 0n;
    worker = null;
    request() {
        this.handlerStart = process.hrtime.bigint();
    }
    reply() {
        if (this.handlerStart === undefined)
            return;
        this.handled += process.hrtime.bigint() - this.handlerStart;
        this.handlerStart = undefined;
    }
    terminal(fields, requestCount, success) {
        this.stop();
        if (!fields || typeof fields !== "object" || Array.isArray(fields) || Object.keys(fields).length !== 5)
            return;
        const { compile_ns, vm_local_ns, exchange_ns, exchange_count, effects_accepted } = fields;
        if (!(compile_ns === null || duration(compile_ns)) || !(vm_local_ns === null || duration(vm_local_ns)) ||
            !duration(exchange_ns) || exchange_count !== requestCount || !duration(effects_accepted) ||
            effects_accepted > requestCount || (success && (effects_accepted !== requestCount || compile_ns === null || vm_local_ns === null)))
            return;
        this.worker = { compile_ns, vm_local_ns, exchange_ns, exchange_count: requestCount, effects_accepted };
    }
    summary(close, requestCount, acceptWorker) {
        return {
            wall_ns: Number(close - this.start),
            startup_ns: this.readyAt === undefined ? null : Number(this.readyAt - this.start),
            spawn_call_ns: Number(this.spawnReturnedAt - this.start),
            shutdown_ns: this.stopAt === undefined ? null : Number(close - this.stopAt),
            request_count: requestCount,
            handler_ns: this.handlerStart === undefined ? Number(this.handled) : null,
            worker_profile: acceptWorker ? this.worker : null,
        };
    }
}
