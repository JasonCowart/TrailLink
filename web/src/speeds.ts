// Trail speeds: how fast riders actually ride each trail.
//  - Measured: each finished ride is matched to the trail sections it followed (official trail ids from the trail
//    tiles on the phone, so it works offline) and the MOVING speed on each is kept (stops left out). Rides upload
//    one row per trail and direction; the database pools them (trail_speed_stats).
//  - Estimated: where nobody has ridden yet, a guess from what the trail data says (road or trail, track grade,
//    surface, 50" only, open to cars) and the riders' difficulty rating. Always labelled as an estimate.
import { distanceM } from '../../src/core/geo.ts';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';

export interface SpeedRow { tid: string; fwd: boolean; m: number; s: number }
interface Pt { lat: number; lon: number; t: number }
interface Feat { tid: string; lines: number[][][] }

const MPH = 2.236936;
export const mph = (mps: number) => mps * MPH;

/** Trail features (with their ids) from the full-detail trail tiles around a box. complete = every tile answered
 *  (a missing tile, e.g. outside the trail data, counts as answered; no signal and not saved does not). */
export async function loadTrailFeatures(tileUrl: string, w: number, s: number, e: number, n: number): Promise<{ feats: Feat[]; complete: boolean }> {
  const z = 12, N = 2 ** z;
  const tx = (lon: number) => Math.floor(((lon + 180) / 360) * N);
  const ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * N); };
  const x0 = tx(w - 0.005), x1 = tx(e + 0.005), y0 = ty(n + 0.005), y1 = ty(s - 0.005);
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return { feats: [], complete: false }; // a ride over ~200 km across: skip
  let complete = true;
  const byTid = new Map<string, Feat>();
  const jobs: Promise<void>[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const url = decodeURI(tileUrl).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
    jobs.push(fetch(url).then(async r => {
      if (r.status === 404) return;
      if (!r.ok) { complete = false; return; }
      const t = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
      const layer = t.layers.trails; if (!layer) return;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i), tid = String(f.properties.tid ?? '');
        if (!tid) continue;
        const g = f.toGeoJSON(x, y, z).geometry;
        const lines = g.type === 'LineString' ? [g.coordinates as number[][]] : g.type === 'MultiLineString' ? (g.coordinates as number[][][]) : [];
        const ft = byTid.get(tid) ?? { tid, lines: [] }; ft.lines.push(...lines); byTid.set(tid, ft);
      }
    }).catch(() => { complete = false; }));
  }
  await Promise.all(jobs);
  return { feats: [...byTid.values()], complete };
}

/** Match a ride to trail sections: each point goes to the nearest trail within 20 m; a stretch on one trail of at
 *  least 150 m becomes a row with its moving distance and time and which way along the trail line it went. */
export function matchRide(points: Pt[], feats: Feat[]): SpeedRow[] {
  if (points.length < 2 || !feats.length) return [];
  const lat0 = points[0].lat * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
  // Segments in a ~55 m grid, each with how far along its line it starts.
  const CELL = 0.0005;
  const grid = new Map<string, number[]>();
  const segs: { f: number; li: number; ax: number; ay: number; bx: number; by: number; at: number; len: number }[] = [];
  feats.forEach((ft, fi) => ft.lines.forEach((line, li) => {
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i];
      const len = Math.hypot((bx - ax) * kx, (by - ay) * ky);
      const id = segs.push({ f: fi, li, ax, ay, bx, by, at: along, len }) - 1;
      along += len;
      for (let cx = Math.floor(Math.min(ax, bx) / CELL); cx <= Math.floor(Math.max(ax, bx) / CELL); cx++)
        for (let cy = Math.floor(Math.min(ay, by) / CELL); cy <= Math.floor(Math.max(ay, by) / CELL); cy++) {
          const k = `${cx}:${cy}`; const a = grid.get(k); if (a) a.push(id); else grid.set(k, [id]);
        }
    }
  }));
  // Nearest trail within 20 m, scored so that (1) we stay on the trail we're already on and (2) an official line
  // (Forest Service, BLM) beats an OpenStreetMap line for the same road lying on top of it. Without this the run
  // hops between overlapping copies and splits into pieces.
  const osm = feats.map(f => f.tid.startsWith('OSM:'));
  const near = (p: Pt, keep: number) => {
    const cx = Math.floor(p.lon / CELL), cy = Math.floor(p.lat / CELL);
    let best = -1, bs = Infinity, bt = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const id of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
      const s = segs[id];
      const vx = (s.bx - s.ax) * kx, vy = (s.by - s.ay) * ky, px = (p.lon - s.ax) * kx, py = (p.lat - s.ay) * ky;
      const L2 = vx * vx + vy * vy, t = L2 ? Math.max(0, Math.min(1, (px * vx + py * vy) / L2)) : 0;
      const d = Math.hypot(px - t * vx, py - t * vy);
      if (d >= 20) continue;
      const score = d + (osm[s.f] ? 10 : 0) - (s.f === keep ? 12 : 0);
      if (score < bs) { bs = score; best = id; bt = t; }
    }
    return best < 0 ? null : { f: segs[best].f, li: segs[best].li, along: segs[best].at + bt * segs[best].len };
  };
  const hits: ({ f: number; li: number; along: number } | null)[] = [];
  for (const p of points) hits.push(near(p, hits[hits.length - 1]?.f ?? -1));
  // Runs of points on the same trail; a one-point blip at a junction doesn't break a run.
  for (let i = 1; i < hits.length - 1; i++) {
    const a = hits[i - 1], b = hits[i], c = hits[i + 1];
    if (a && c && a.f === c.f && (!b || b.f !== a.f)) hits[i] = { f: a.f, li: a.li, along: (a.along + c.along) / 2 };
  }
  const out = new Map<string, SpeedRow>();
  let i = 0;
  while (i < hits.length) {
    const h = hits[i]; if (!h) { i++; continue; }
    let j = i; while (j + 1 < hits.length && hits[j + 1]?.f === h.f) j++;
    let m = 0, s = 0, run = 0;
    for (let k = i + 1; k <= j; k++) {
      const d = distanceM(points[k - 1], points[k]), dt = (points[k].t - points[k - 1].t) / 1000;
      run += d;
      if (dt > 0 && dt <= 60 && d / dt >= 0.9) { m += d; s += dt; } // moving (over ~2 mph); stops and gaps left out
    }
    const end = hits[j]!;
    if (run >= 150 && m >= 150 && s >= 20) {
      const fwd = end.li === h.li ? end.along >= h.along : true;
      const key = `${feats[h.f].tid}|${fwd}`;
      const r = out.get(key) ?? { tid: feats[h.f].tid, fwd, m: 0, s: 0 };
      r.m += m; r.s += s; out.set(key, r);
    }
    i = j + 1;
  }
  return [...out.values()].map(r => ({ ...r, m: Math.round(r.m), s: Math.round(r.s) }));
}

/** A guess at typical moving speed (mph) from the trail data and the riders' difficulty rating. */
export function estimateMph(p: Record<string, unknown>, rating?: number | null): { mph: number; why: string[] } {
  const note = String(p.note ?? '').toLowerCase(), vehicles = String(p.vehicles ?? '');
  const why: string[] = [];
  let v = p.kind === 'road' ? 16 : 10;
  why.push(p.kind === 'road' ? 'road' : 'trail');
  const grade = /track grade (\d)/.exec(note)?.[1];
  if (grade) { v = ({ 1: 25, 2: 20, 3: 15, 4: 11, 5: 8 } as Record<string, number>)[grade] ?? v; why.push(`track grade ${grade}`); }
  const surf = /surface: ([a-z_:]+)/.exec(note)?.[1];
  if (surf) {
    const sv = /asphalt|paved|concrete/.test(surf) ? 30 : /gravel|compacted|fine_gravel/.test(surf) ? 20 : /dirt|ground|earth|unpaved/.test(surf) ? 14
      : /sand/.test(surf) ? 11 : /mud/.test(surf) ? 7 : /rock|stone|boulder/.test(surf) ? 5 : 0;
    if (sv) { v = grade ? (v + sv) / 2 : sv; why.push(surf.replace(/_/g, ' ')); }
  }
  if (/Passenger cars/.test(vehicles)) { v = Math.max(v, 22); why.push('open to cars'); }
  else if (/High-clearance/.test(vehicles)) { v = Math.max(Math.min(v, 15), 12); why.push('high-clearance road'); }
  if (p.utv === 'narrow') { v = Math.min(v, 10); why.push('50" trail'); }
  if (rating != null) {
    const cap = rating >= 8 ? 3 : rating >= 6 ? 6 : rating >= 4 ? 12 : 99;
    if (cap < v) v = cap;
    why.push(`rated ${Math.round(rating)}/10`);
  }
  return { mph: Math.round(v), why };
}

/** "18 min" / "1 h 5 min" for a distance at a speed. */
export function timeFor(meters: number, mps: number): string {
  const min = Math.round(meters / mps / 60);
  return min < 60 ? `${Math.max(1, min)} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}
