import { EventEmitter } from "node:events";
const g = globalThis as unknown as { __buBus?: EventEmitter };
/** In-process event bus (single-process app): "check" events feed the live status pages (SSE). */
export const bus: EventEmitter = (g.__buBus ??= new EventEmitter().setMaxListeners(2000));
export type CheckEvent = { monitorId: string; status: string; latency: number | null; ts: number };
