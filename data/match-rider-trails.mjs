// After a trail-data build: find rider-mapped trails that the official data now covers, so the app can hide the
// duplicate line, combine ratings and keep "First mapped by" credit. Nothing in rider_trails is changed or deleted.
// A rider trail matches an official route when at least 80% of points every 20 m along it lie within 20 m of that
// route. Prints counts only (the repo is public).
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const REF = (await import('../scripts/secret.mjs').then(m => m.project())).ref, TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const FILE = process.argv[2] ?? 'data/out/trails.geojsonseq';
if (!TOKEN) { console.log('No SUPABASE_ACCESS_TOKEN: skipping rider trail matching.'); process.exit(0); }
async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`database query -> HTTP ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}
const R = 6371000, rad = d => d * Math.PI / 180;
const dist = (a, b) => { const x = rad(b[0] - a[0]) * Math.cos(rad((a[1] + b[1]) / 2)), y = rad(b[1] - a[1]); return Math.sqrt(x * x + y * y) * R; };
// Distance from point p to segment ab, in metres (flat approximation, fine at these scales).
function segDist(p, a, b) {
  const k = Math.cos(rad(p[1])), ax = (a[0] - p[0]) * k, ay = a[1] - p[1], bx = (b[0] - p[0]) * k, by = b[1] - p[1];
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y) * rad(1) * R;
}
function sample(coords, step = 20) {
  const out = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i], d = dist(a, b);
    for (let s = step; s < d; s += step) out.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]);
    out.push(b);
  }
  return out;
}

const rows = await sql(`select id, name, ST_AsGeoJSON(geom)::json as g from public.rider_trails`);
console.log(`rider trails: ${rows.length}`);
if (!rows.length) process.exit(0);
const riders = rows.map(r => ({ id: r.id, pts: sample(r.g.coordinates) }));
// Grid of rider sample points (0.002° cells) → which official segments come near them.
const CELL = 0.002, key = (x, y) => `${Math.floor(x / CELL)}:${Math.floor(y / CELL)}`;
const near = new Map(); // cell -> [{tid,name,a,b}]
const cells = new Set(riders.flatMap(r => r.pts.map(p => key(p[0], p[1]))));
const rl = createInterface({ input: createReadStream(FILE) });
let kept = 0;
for await (const line of rl) {
  if (!line.trim()) continue;
  const f = JSON.parse(line), g = f.geometry;
  const lines = g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i];
    // Every cell the segment's box touches, widened by one cell (20 m tolerance).
    const x0 = Math.floor(Math.min(a[0], b[0]) / CELL) - 1, x1 = Math.floor(Math.max(a[0], b[0]) / CELL) + 1;
    const y0 = Math.floor(Math.min(a[1], b[1]) / CELL) - 1, y1 = Math.floor(Math.max(a[1], b[1]) / CELL) + 1;
    if ((x1 - x0) * (y1 - y0) > 400) continue; // very long segments: skip (rare)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const k = `${x}:${y}`; if (!cells.has(k)) continue;
      (near.get(k) ?? near.set(k, []).get(k)).push({ tid: f.properties.tid, name: f.properties.name ?? f.properties.num ?? null, a, b }); kept++;
    }
  }
}
console.log(`official segments near rider trails: ${kept}`);
const matches = [];
for (const r of riders) {
  const hits = new Map(); let matched = 0;
  for (const p of r.pts) {
    let best = null, bd = 20;
    for (const s of near.get(key(p[0], p[1])) ?? []) { const d = segDist(p, s.a, s.b); if (d < bd) { bd = d; best = s; } }
    if (best) { matched++; const h = hits.get(best.tid) ?? { n: 0, name: best.name }; h.n++; hits.set(best.tid, h); }
  }
  const top = [...hits.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  const overlap = top ? top[1].n / r.pts.length : 0;
  if (top && overlap >= 0.8) matches.push({ id: r.id, tid: top[0], name: top[1].name, overlap });
}
const lit = v => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
await sql(`begin; delete from public.trail_matches;${matches.length ? ` insert into public.trail_matches (rider_trail_id, tid, name, overlap) values ${matches.map(m => `(${lit(m.id)}, ${lit(m.tid)}, ${lit(m.name?.slice(0, 120))}, ${m.overlap.toFixed(3)})`).join(',')};` : ''} commit;`);
console.log(`matched: ${matches.length} of ${riders.length} rider trails`);
