// Group line: where each rider is along the trail compared to everyone else, so you can see who's falling behind.
// Every rider's recent path (breadcrumbs from the shared positions, kept on this phone) is collected. The longest one,
// continued by whoever rode on past its end, is the reference trail. Three things keep it honest:
//  * Riding back on the same trail passes every spot twice, so a rider is placed by how they got there (their last
//    stretch of path), not just by the nearest point.
//  * The gap between two riders is the shortest way along the trail between them, on any pass: riders who are
//    together are never "miles behind".
//  * Positions arrive at different times (or not at all without signal), so two riders are compared at the same
//    moment: the time of the older position.
import { distanceM } from '../../src/core/geo.ts';

export interface LL { lat: number; lon: number }
/** t = when the rider was there (ms). */
export interface Seen extends LL { t: number }
interface Crumb extends LL { t?: number }
/** A rider on the line, last rider first. gap = meters along the trail to the rider just behind (0 for the last). */
export interface LinePlace { riderId: string; along: number; gap: number; t: number }

const MAX_POINTS = 2000;
const OFF_TRAIL = 250;   // farther than this from the reference trail: not placed
const SAME_SPOT = 60;    // passes this much farther than the nearest one still count as "here" (GPS error)
const HISTORY = 40;      // crumbs used to tell which pass a rider is on
export const BEHIND_M = 805;       // half a mile
const STILL_BEHIND_M = 700;        // once behind, stay behind until clearly closer (no flicker)
const TOGETHER_M = 150;            // this close in a straight line: they can see each other
const HOLD_MS = 30_000;            // a gap must last this long before it's a warning

/** The reference trail in meters on a flat grid (plenty accurate over a day's ride). */
class Trail {
  x: number[] = []; y: number[] = []; cum: number[] = [0];
  kx: number; ky = 111195; o: LL;
  constructor(pts: LL[]) {
    this.o = pts[0]; this.kx = 111195 * Math.cos(pts[0].lat * Math.PI / 180);
    for (const p of pts) this.push(p);
  }
  xy(p: LL): [number, number] { return [(p.lon - this.o.lon) * this.kx, (p.lat - this.o.lat) * this.ky]; }
  push(p: LL) {
    const [x, y] = this.xy(p), n = this.x.length;
    if (n) this.cum[n] = this.cum[n - 1] + Math.hypot(x - this.x[n - 1], y - this.y[n - 1]);
    this.x.push(x); this.y.push(y);
  }
  get length() { return this.cum[this.cum.length - 1]; }
  /** Every place on the trail that is at this spot: [meters along, meters off], one per pass, nearest first. */
  passes(p: LL, reach = OFF_TRAIL): [number, number][] {
    const [px, py] = this.xy(p), near: [number, number][] = [];
    let best = reach;
    for (let i = 1; i < this.x.length; i++) {
      const ax = this.x[i - 1], ay = this.y[i - 1], dx = this.x[i] - ax, dy = this.y[i] - ay, len = this.cum[i] - this.cum[i - 1];
      if (Math.abs(px - ax) > reach + len || Math.abs(py - ay) > reach + len) continue;
      const k = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (len * len))) : 0;
      const d = Math.hypot(px - ax - k * dx, py - ay - k * dy);
      if (d < reach) { near.push([this.cum[i - 1] + k * len, d]); if (d < best) best = d; }
    }
    const out: [number, number][] = [];
    for (const c of near.filter(c => c[1] <= best + SAME_SPOT).sort((a, b) => a[1] - b[1]))
      if (out.every(o => Math.abs(o[0] - c[0]) > 80)) out.push(c);
    return out;
  }
  /** Which way the trail runs at this many meters along (unit vector). */
  dir(along: number): [number, number] {
    let i = 1; while (i < this.cum.length - 1 && this.cum[i] < along) i++;
    let a = i - 1; while (a > 0 && this.cum[i] - this.cum[a] < 40) a--;
    const dx = this.x[i] - this.x[a], dy = this.y[i] - this.y[a], n = Math.hypot(dx, dy) || 1;
    return [dx / n, dy / n];
  }
}

export class Breadcrumbs {
  private key: string;
  private paths: Record<string, Crumb[]>;
  /** The newest time heard from each rider, also when they haven't moved. */
  private heard: Record<string, number> = {};
  constructor(key: string) {
    this.key = key;
    try { this.paths = JSON.parse(localStorage.getItem(key) ?? '{}'); } catch { this.paths = {}; }
  }
  /** Add a rider's latest position (ignored unless they moved 15 m). False = a bad GPS reading: don't use it. */
  add(riderId: string, p: Seen): boolean {
    const path = (this.paths[riderId] ??= []);
    const last = path[path.length - 1], heard = Math.max(this.heard[riderId] ?? 0, last?.t ?? 0);
    if (p.t < heard) return true;
    // Faster than 110 mph since the last word from them (100 m allowed for GPS error): a wild reading.
    if (last && heard && distanceM(last, p) > 100 + (p.t - heard) / 1000 * 50) return false;
    this.heard[riderId] = p.t;
    if (last && distanceM(last, p) < 15) return true;
    path.push({ lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), t: p.t });
    if (path.length > MAX_POINTS) path.splice(0, path.length - MAX_POINTS);
    return true;
  }
  /** A rider's kept path, oldest first. */
  path(riderId: string): readonly Crumb[] { return this.paths[riderId] ?? []; }
  /** Miles each rider covered (from the kept path). */
  miles(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, path] of Object.entries(this.paths)) out[id] = pathLength(path) / 1609.344;
    return out;
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.paths)); } catch { /* full */ } }
  clear() { this.paths = {}; this.heard = {}; this.save(); }

  /** The reference trail: the longest path, continued by riders who rode on past its end. */
  private trail(): Trail | null {
    const all = Object.values(this.paths).filter(p => p.length > 1).map(p => ({ p, len: pathLength(p) })).sort((a, b) => b.len - a.len);
    if (!all.length || all[0].len < 100) return null;
    const ref = new Trail(all[0].p), rest = all.slice(1).map(a => a.p);
    for (let round = 0; round < rest.length; round++) {
      const end: LL = { lat: ref.o.lat + ref.y[ref.y.length - 1] / ref.ky, lon: ref.o.lon + ref.x[ref.x.length - 1] / ref.kx };
      const [ex, ey] = ref.dir(ref.length);
      let tail: Crumb[] | null = null, tailLen = 30;
      for (const p of rest) {
        // Where this rider passed the end going the same way; the pass that fits the distance ridden so far best.
        const t = new Trail(p);
        const hit = t.passes(end, SAME_SPOT).filter(([a]) => { const [dx, dy] = t.dir(Math.min(t.length, a + 20)); return dx * ex + dy * ey > 0.3; })
          .sort((a, b) => Math.abs(a[0] - ref.length) - Math.abs(b[0] - ref.length))[0];
        if (!hit || t.length - hit[0] <= tailLen) continue;
        tail = p.filter((_, i) => t.cum[i] > hit[0] + 5); tailLen = t.length - hit[0];
      }
      if (!tail?.length) break;
      for (const c of tail) ref.push(c);
    }
    return ref;
  }

  /** How far along the trail a rider is: the pass that best explains their last stretch of riding. */
  private along(ref: Trail, id: string, p: LL): number | null {
    const path = this.paths[id] ?? [], steps: LL[] = [...path.slice(-HISTORY), p];
    let prev: { a: number; cost: number }[] = [], from: LL | null = null;
    for (const s of steps) {
      const here = ref.passes(s);
      if (!here.length) { prev = []; from = null; continue; } // off the reference trail: start over
      const d = from ? distanceM(from, s) : 0;
      prev = here.map(([a, off]) => {
        let c = 0;
        if (prev.length) c = Math.min(...prev.map(q => {
          const m = a - q.a; // forward should match the ground covered (a trail can wind); backward counts against it
          return q.cost + (m >= 0 ? Math.max(0, m - 1.5 * d - 60) + Math.max(0, d - m - 60) : -m);
        }));
        return { a, cost: c + off * 0.3 };
      });
      from = s;
    }
    if (!prev.length) return null;
    // Still a tie (parked, or laps in the same direction): the pass closest to the distance they rode.
    const rode = pathLength(path);
    return prev.map(q => ({ a: q.a, c: q.cost + 0.02 * Math.abs(q.a - rode) })).sort((x, y) => x.c - y.c)[0].a;
  }

  /** Where a rider was at that moment. */
  private at(id: string, now: Seen, t: number): LL {
    if (t >= now.t) return now;
    const path = this.paths[id] ?? [];
    let i = path.length - 1; while (i >= 0 && !(path[i].t != null && path[i].t! <= t)) i--;
    if (i < 0) return path[0] ?? now;
    const a = path[i], b: Crumb = path[i + 1] ?? now;
    if (b.t == null || b.t <= a.t!) return a;
    const k = Math.min(1, (t - a.t!) / (b.t - a.t!));
    return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k };
  }

  /** Everyone on the line, last rider first, with the gaps between them. Riders off the trail aren't placed. */
  places(now: Record<string, Seen>): LinePlace[] | null {
    const ref = this.trail(); if (!ref) return null;
    const on: LinePlace[] = [];
    for (const [riderId, p] of Object.entries(now)) {
      const along = this.along(ref, riderId, p);
      if (along != null) on.push({ riderId, along, gap: 0, t: p.t });
    }
    if (on.length < 2) return null;
    on.sort((a, b) => a.along - b.along);
    for (let i = 1; i < on.length; i++) {
      const a = on[i - 1].riderId, b = on[i].riderId, t = Math.min(now[a].t, now[b].t);
      const pa = this.at(a, now[a], t), pb = this.at(b, now[b], t);
      let gap = Infinity;
      for (const [x] of ref.passes(pa)) for (const [y] of ref.passes(pb)) gap = Math.min(gap, Math.abs(x - y));
      if (!Number.isFinite(gap)) gap = on[i].along - on[i - 1].along;
      on[i].gap = distanceM(pa, pb) < TOGETHER_M ? Math.min(gap, distanceM(pa, pb)) : gap;
    }
    return on;
  }
}
function pathLength(p: LL[]) { let m = 0; for (let i = 1; i < p.length; i++) m += distanceM(p[i - 1], p[i]); return m; }

/** Decides when a gap is a warning: over half a mile, for 30 seconds. Then until it's clearly closed again. */
export class BehindWatch {
  private since = 0; private on = false;
  /** The biggest gap, the riders below it (last rider first), the rider just ahead of it, and whether it's a warning. */
  check(places: LinePlace[], now: number): { behind: LinePlace[]; gap: number; below: LinePlace[]; ahead?: LinePlace; settled: boolean } {
    let at = 0; for (let i = 1; i < places.length; i++) if (!at || places[i].gap > places[at].gap) at = i;
    const gap = at ? places[at].gap : 0, below = places.slice(0, at), ahead = places[at];
    if (gap <= (this.on ? STILL_BEHIND_M : BEHIND_M)) { this.on = false; this.since = 0; return { behind: [], gap, below, ahead, settled: true }; }
    this.since ||= now;
    if (now - this.since >= HOLD_MS) this.on = true;
    return { behind: this.on ? below : [], gap, below, ahead, settled: this.on };
  }
}
