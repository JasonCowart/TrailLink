// Rider status: Fuel stop / Lunch stop / Scenic stop / Broke down. A status is an ordinary group message, so it waits for signal,
// notifies phones and reaches older versions like any other. A rider's newest status message is where they stand now.
import type { ChatMessage } from './messages.ts';

export type StatusKind = 'fuel' | 'lunch' | 'scenic' | 'broke';
export const STATUS_TEXT: Record<StatusKind, string> = { fuel: 'Fuel stop', lunch: 'Lunch stop', scenic: 'Scenic stop', broke: 'Broke down' };
export const ROLLING = 'Rolling again';
export interface RiderStatus { kind: StatusKind; text: string; at: number; msg: ChatMessage }

const HOUR = 3600e3;
/** Forgotten statuses go away by themselves. */
const LASTS: Record<StatusKind, number> = { fuel: 2 * HOUR, lunch: 3 * HOUR, scenic: 2 * HOUR, broke: 12 * HOUR };
const KINDS = Object.keys(STATUS_TEXT) as StatusKind[];
export const statusKind = (m: Pick<ChatMessage, 'kind' | 'body'>): StatusKind | undefined => m.kind === 'quick' ? KINDS.find(k => STATUS_TEXT[k] === m.body) : undefined;

/** Everyone's status now, by rider. Judged by when each message was written, not when it got through. */
export function riderStatuses(thread: ChatMessage[], now = Date.now()): Map<string, RiderStatus> {
  const newest = new Map<string, { at: number; msg: ChatMessage }>();
  for (const msg of thread) {
    if (!statusKind(msg) && !(msg.kind === 'quick' && msg.body === ROLLING)) continue;
    const at = Date.parse(msg.sentAt), was = newest.get(msg.riderId);
    if (!was || at >= was.at) newest.set(msg.riderId, { at, msg });
  }
  const out = new Map<string, RiderStatus>();
  for (const [id, { at, msg }] of newest) { const kind = statusKind(msg); if (kind && now - at < LASTS[kind]) out.set(id, { kind, text: msg.body, at, msg }); }
  return out;
}

/** Notices when a rider with a fuel, lunch or scenic status has stopped and then ridden off, so nobody has to remember to clear it.
 *  Setting it on the way to the gas station is fine: riding only counts after a stop. Broke down is never cleared
 *  this way (being towed looks just like riding). */
export class RollingWatch {
  private id = ''; private stopSince = 0; private rideSince = 0; private stopped = false;
  check(s: RiderStatus | undefined, speed: number, now: number): boolean {
    if (!s || s.kind === 'broke') { this.id = ''; return false; }
    if (s.msg.id !== this.id) { this.id = s.msg.id; this.stopSince = this.rideSince = 0; this.stopped = false; }
    if (speed < 0.7) { this.rideSince = 0; this.stopSince ||= now; if (now - this.stopSince >= 60e3) this.stopped = true; return false; }
    this.stopSince = 0;
    if (speed <= 2.2) { this.rideSince = 0; return false; }
    this.rideSince ||= now;
    return this.stopped && now - this.rideSince >= 30e3;
  }
}
