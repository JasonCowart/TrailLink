// Ride plans: tap points on the map at home, the route follows the trails between them, with miles, climbing and time.
import { bearingDeg, distanceM } from '../../src/core/geo.ts';
import { buildGraph, loadRoadLines, loadTrailLines, pathLength, snapNode, trailRoute, type LL, type Route } from './getout.ts';
import { buildProfile, type Profile } from './profile.ts';

export interface Leg { c: [number, number][]; /** r[i]: the stretch into point i is road. */ r?: number[]; /** No trail found: a straight line. */ s?: 1 }
export interface Plan {
  id: string; name: string; by?: string; note?: string; pts: [number, number][]; legs: Leg[]; m: number; at: number;
  /** Elevation along the route: [meters along, meters high]. */
  el?: [number, number][];
}
const ll = (c: [number, number]): LL => ({ lon: c[0], lat: c[1] });
const round = (n: number) => Math.round(n * 1e5) / 1e5;

// The trail network around the points, kept while planning so each tap is quick.
let net: { w: number; s: number; e: number; n: number; g: ReturnType<typeof buildGraph>; empty: boolean } | null = null;
async function network(tiles: string, a: LL, b: LL) {
  const M = 0.02, w = Math.min(a.lon, b.lon) - M, e = Math.max(a.lon, b.lon) + M, s = Math.min(a.lat, b.lat) - M, n = Math.max(a.lat, b.lat) + M;
  if (net && !net.empty && w >= net.w && e <= net.e && s >= net.s && n <= net.n) return net;
  const lo = { lon: w - 0.03, lat: s - 0.03 }, hi = { lon: e + 0.03, lat: n + 0.03 };
  const [t, r] = await Promise.all([loadTrailLines(tiles, lo, hi, 0), loadRoadLines(tiles, lo, hi, 0)]);
  return (net = { w: lo.lon, s: lo.lat, e: hi.lon, n: hi.lat, g: buildGraph(t, r), empty: !t.length && !r.length });
}
/** Move a tap onto the trail it was meant for (within reach meters), if there is one. */
export async function snapTap(tiles: string, p: [number, number], reach: number): Promise<[number, number]> {
  const g = (await network(tiles, ll(p), ll(p))).g, s = snapNode(g, ll(p), reach);
  return s ? [round(s.lon), round(s.lat)] : p;
}
/** The way between two points: along the trails and roads, or a straight line if they don't connect sensibly. */
export async function planLeg(tiles: string, a: [number, number], b: [number, number]): Promise<Leg> {
  const direct = distanceM(ll(a), ll(b)), straight: Leg = { c: [a, b], s: 1 };
  if (direct < 5) return { c: [a, b] };
  const g = (await network(tiles, ll(a), ll(b))).g, r = trailRoute(g, ll(a), ll(b));
  if (!r || r.via !== 'trails' || r.length > direct * 6 + 3000) return straight;
  // The first and last points repeat the taps themselves once they're snapped to the trail.
  const c: [number, number][] = [], road: number[] = [];
  r.coords.forEach((p, i) => {
    const q: [number, number] = [round(p.lon), round(p.lat)], last = c[c.length - 1];
    if (last && distanceM(ll(last), p) < (i === r.coords.length - 1 ? 1 : 12)) return;
    c.push(q); road.push(r.road?.[i] ? 1 : 0);
  });
  if (c.length < 2) return { c: [a, b] };
  return road.some(Boolean) ? { c, r: road } : { c };
}
export const legM = (l: Leg) => pathLength(l.c.map(ll));
export const planMeters = (legs: Leg[]) => legs.reduce((m, l) => m + legM(l), 0);
export function roadMeters(legs: Leg[]) {
  let m = 0; for (const l of legs) for (let i = 1; i < l.c.length; i++) if (l.r?.[i]) m += distanceM(ll(l.c[i - 1]), ll(l.c[i]));
  return m;
}
/** The whole plan as one route to follow (optionally the other way around). */
export function planRoute(p: Pick<Plan, 'legs'>, backwards = false): Route {
  const coords: LL[] = [], road: boolean[] = [], straight: boolean[] = [];
  for (const l of p.legs) l.c.forEach((c, i) => {
    if (i === 0 && coords.length) return;
    // A point at least every 60 m, so your spot on a long straight stretch is known too.
    if (i > 0) { const a = coords[coords.length - 1], b = ll(c), n = Math.floor(distanceM(a, b) / 60); for (let k = 1; k < n; k++) { coords.push({ lat: a.lat + (b.lat - a.lat) * k / n, lon: a.lon + (b.lon - a.lon) * k / n }); road.push(!!l.r?.[i]); straight.push(!!l.s); } }
    coords.push(ll(c)); road.push(!!l.r?.[i]); straight.push(!!l.s && i > 0);
  });
  if (backwards) { coords.reverse(); for (const f of [road, straight]) { f.push(f.shift()!); f.reverse(); } }
  return { coords, length: pathLength(coords), via: 'trails', road, straight, roadM: roadMeters(p.legs) };
}
export interface PlanSpot { index: number; off: number; remaining: number; ahead: LL; done: number }
/** Where you are on a planned route. Unlike Get me out, it can cross itself or end where it starts, so it only looks a
 *  little way ahead of the last spot; when you're nowhere near that, it finds the earliest place you could be. */
export function planProgress(r: Route, p: LL, from: number, course: number | null = null): PlanSpot {
  const c = r.coords;
  /** Riding against the route here (when it's known which way you're going): probably the other pass over this trail. */
  const against = (k: number) => { if (course == null || c.length < 2) return 0; const a = Math.max(0, Math.min(k, c.length - 2)), t = Math.abs(((bearingDeg(c[a], c[a + 1]) - course + 540) % 360) - 180); return t > 110 ? 80 : 0; };
  // Around the last spot, a match costs a little more the farther along (and more so, back) it is: on the way back over
  // the same trail that keeps you moving forward through the turn instead of matching the way out.
  const at = { i: from, d: Infinity }; let cost = Infinity;
  const look = (k: number, run: number, w: number) => { const d = distanceM(p, c[k]); if (d + run * w >= cost) return; const v = d + run * w + against(k); if (v < cost) { cost = v; at.i = k; at.d = d; } };
  for (let k = Math.max(0, from), run = 0; k < c.length && run < 800; k++) { look(k, run, 0.03); if (k + 1 < c.length) run += distanceM(c[k], c[k + 1]); }
  for (let k = from - 1, run = 0; k >= 0 && run < 200; k--) { run += distanceM(c[k], c[k + 1]); look(k, run, 0.1); }
  if (at.d > 120) {
    // Lost track (a GPS gap, or joining partway): the best match anywhere, rather still ahead than already ridden.
    let best = Infinity, i = -1, d = Infinity;
    for (let k = 0; k < c.length; k++) { const q = distanceM(p, c[k]); if (q > at.d - 60) continue; const v = q + against(k) + (k < from ? 40 : 0) + k * 0.0001; if (v < best - (k ? 0.5 : 0)) { best = v; i = k; d = q; } }
    if (i >= 0) { at.i = i; at.d = d; }
  }
  let remaining = at.d < 60 ? 0 : at.d, ahead = c[c.length - 1], acc = 0, found = false;
  for (let i = at.i + 1; i < c.length; i++) { const d = distanceM(c[i - 1], c[i]); remaining += d; acc += d; if (!found && acc >= 80) { ahead = c[i]; found = true; } }
  return { index: at.i, off: at.d, remaining, ahead: at.d > 75 ? c[at.i] : ahead, done: r.length - (remaining - (at.d < 60 ? 0 : at.d)) };
}

// ---------------------------------------------------------------- elevation (USGS 3DEP, free, no key)
const USGS_ELEV = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples';
/** Points every 40 m or more along the route, at most 400. */
export function samplePoints(r: Route): { d: number; p: LL }[] {
  const step = Math.max(40, r.length / 400), out: { d: number; p: LL }[] = [{ d: 0, p: r.coords[0] }];
  let d = 0, next = step;
  for (let i = 1; i < r.coords.length; i++) {
    const a = r.coords[i - 1], b = r.coords[i], len = distanceM(a, b);
    while (len && next <= d + len) { const k = (next - d) / len; out.push({ d: next, p: { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k } }); next += step; }
    d += len;
  }
  if (r.length - out[out.length - 1].d > step / 3) out.push({ d: r.length, p: r.coords[r.coords.length - 1] });
  return out;
}
/** Heights along a route: from the 3D map's tiles (quick, and with no signal where they're saved), else from the USGS. */
export async function fetchElevation(r: Route, tiles: (pts: LL[]) => Promise<(number | null)[]>, usgs = true): Promise<[number, number][] | null> {
  const s = samplePoints(r), mine = await tiles(s.map(q => q.p)).catch((): (number | null)[] => []);
  if (mine.length === s.length && !mine.includes(null)) return s.map((q, i) => [Math.round(q.d), Math.round(mine[i]! * 10) / 10]);
  return usgs ? usgsElevation(s) : null;
}
async function usgsElevation(s: { d: number; p: LL }[]): Promise<[number, number][] | null> {
  const high: (number | null)[] = s.map(() => null), size = Math.max(25, Math.ceil(s.length / 6));
  await Promise.all(Array.from({ length: Math.ceil(s.length / size) }, async (_, k) => {
    const part = s.slice(k * size, (k + 1) * size);
    const body = new URLSearchParams({ f: 'json', geometryType: 'esriGeometryMultipoint', returnFirstValueOnly: 'true', interpolation: 'RSP_BilinearInterpolation',
      geometry: JSON.stringify({ points: part.map(q => [+q.p.lon.toFixed(6), +q.p.lat.toFixed(6)]), spatialReference: { wkid: 4326 } }) });
    for (let tries = 0; tries < 2; tries++) try {
      const res = await fetch(USGS_ELEV, { method: 'POST', body, signal: AbortSignal.timeout(45000) }), j = await res.json() as { samples?: { locationId: number; value: string }[] };
      if (!j.samples?.length) continue;
      for (const x of j.samples) { const v = Number(x.value); if (Number.isFinite(v) && v > -500) high[k * size + x.locationId] = v; }
      return;
    } catch { /* once more */ }
  }));
  const out = s.flatMap((q, i): [number, number][] => high[i] == null ? [] : [[Math.round(q.d), Math.round(high[i]! * 10) / 10]]);
  return out.length > s.length * 0.7 ? out : null;
}
/** The plan's climb chart (same drawing as a recorded ride's). */
export function planProfile(p: Pick<Plan, 'legs' | 'el'>): Profile | null {
  if (!p.el || p.el.length < 3) return null;
  const s = samplePoints(planRoute(p)), el = p.el; let k = 1;
  const high = (d: number) => { while (k < el.length - 1 && el[k][0] < d) k++; const [d0, e0] = el[k - 1], [d1, e1] = el[k]; return e0 + (e1 - e0) * Math.max(0, Math.min(1, (d - d0) / Math.max(1, d1 - d0))); };
  const pr = buildProfile(s.map(q => ({ lat: q.p.lat, lon: q.p.lon, t: 0, alt: high(q.d) })));
  if (!pr) return null;
  // Distances along the real route, not straight from sample to sample.
  pr.d = s.map(q => q.d); pr.total = pr.d[pr.d.length - 1]; return pr;
}
/** Climbing still ahead from this many meters along. */
export function climbLeft(pr: Profile, done: number): number {
  let up = 0, ref = NaN;
  for (let i = 0; i < pr.d.length; i++) { if (pr.d[i] < done) continue; const v = pr.e[i]; if (Number.isNaN(ref)) ref = v; if (v - ref >= 3) { up += v - ref; ref = v; } else if (ref - v >= 3) ref = v; }
  return up;
}
/** Small boxes along a route (about a mile to each side), for saving its maps. */
export function corridor(r: Route, side = 0.016): { w: number; s: number; e: number; n: number }[] {
  const out: { w: number; s: number; e: number; n: number }[] = []; let last: LL | null = null;
  for (const p of [...r.coords, r.coords[r.coords.length - 1]]) if (!last || distanceM(last, p) > 1200) { last = p; out.push({ w: p.lon - side * 1.25, s: p.lat - side, e: p.lon + side * 1.25, n: p.lat + side }); }
  return out;
}
