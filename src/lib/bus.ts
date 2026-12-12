import { EventEmitter } from "node:events";
const g = globalThis as unknown as { __buBus?: EventEmitter };
/**
 * In-process event bus: "check" events feed the live status pages (SSE) on a single instance (SQLite).
 * With PostgreSQL the check may run on another instance, so the stream route polls the database instead.
 */
export const bus: EventEmitter = (g.__buBus ??= new EventEmitter().setMaxListeners(2000));
export type CheckEvent = { monitorId: string; status: string; latency: number | null; ts: number };
export const publishCheck = (ev: CheckEvent) => { bus.emit("check", ev); };
