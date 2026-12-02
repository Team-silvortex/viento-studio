/** One host clock per profiled child. Worker fields are elapsed durations on its own clock. */
export class GuiWorkerClock {
    start = process.hrtime.bigint();
    spawnReturnedAt;
    readyAt;
    stopAt;
    worker = null;
    spawnReturned() {
        this.spawnReturnedAt = process.hrtime.bigint();
    }
    ready() {
        if (this.readyAt !== undefined)
            throw new Error("node_worker_duplicate_ready");
        this.readyAt = process.hrtime.bigint();
    }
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
