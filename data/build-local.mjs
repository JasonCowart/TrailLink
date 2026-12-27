// Builds all of TrailLink's trail data on this laptop (Windows is fine, no Linux tools), replacing the old
// GitHub "Trail data" workflow. Output: data/out/tiles/ (what goes in the Cloudflare R2 bucket).
//   node data/build-local.mjs [--states CO,UT,TX]
// Then upload with:  node scripts/upload-trails.mjs
// Steps: 1) state OpenStreetMap files (kept in data/cache, fetched again when older than 6 days),
// 2) OHV park outlines, 3) tracks/roads/park trails out of the OpenStreetMap files (data/osm.mjs),
// 4) Forest Service + BLM routes and the search/overview files (data/build-trails.mjs),
// 5) map tiles (data/tiles.mjs).
import { createReadStream, createWriteStream, cpSync, existsSync, mkdirSync, readdirSync, rmSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { extract } from './osm.mjs';
import { makeTiles } from './tiles.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
process.chdir(ROOT);
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : d; };
const STATES = arg('states', 'CO,UT,TX').split(',').map(s => s.trim().toUpperCase());
const NAMES = { CO: 'colorado', UT: 'utah', AZ: 'arizona', NV: 'nevada', NM: 'new-mexico', WY: 'wyoming', ID: 'idaho', TX: 'texas' };
const OUT = 'data/out', CACHE = 'data/cache';
const t0 = Date.now();
const step = s => console.log(`\n== ${s}  (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
const node = (...args) => { const r = spawnSync(process.execPath, args, { stdio: 'inherit' }); if (r.status !== 0) throw new Error(`${args[0]} failed`); };
async function concat(files, to) {
  const out = createWriteStream(to);
  for (const f of files) if (existsSync(f)) await pipeline(createReadStream(f), out, { end: false });
  await new Promise(r => out.end(r));
}

mkdirSync(CACHE, { recursive: true });
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

step('1. OpenStreetMap state files');
for (const st of STATES) {
  const name = NAMES[st]; if (!name) throw new Error(`unknown state ${st}`);
  const file = `${CACHE}/${name}-latest.osm.pbf`;
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 6 * 86400e3) { console.log(`  ${st}: using the copy from ${statSync(file).mtime.toLocaleDateString()}`); continue; }
  let ok = false;
  for (const url of [`https://download.geofabrik.de/north-america/us/${name}-latest.osm.pbf`, `https://download.openstreetmap.fr/extracts/north-america/us/${name}-latest.osm.pbf`]) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'TrailLink trail-data build' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(`${file}.part`));
      renameSync(`${file}.part`, file);
      console.log(`  ${st}: ${(statSync(file).size / 1e6).toFixed(0)} MB from ${new URL(url).host}`); ok = true; break;
    } catch (e) { console.warn(`  ${st}: ${new URL(url).host} failed (${e.message})`); }
  }
  if (!ok && existsSync(file)) console.warn(`  ${st}: download failed, using the older copy`);
  else if (!ok) throw new Error(`no OpenStreetMap file for ${st}`);
}

step('2. OHV park outlines');
const parkStates = STATES.filter(st => existsSync(`data/${st.toLowerCase()}-ohv-parks.json`));
for (const st of parkStates) node('data/parks.mjs', 'boxes', `data/${st.toLowerCase()}-ohv-parks.json`);
if (!parkStates.length) console.log('  none for these states');

step('3. Tracks, roads and park trails from OpenStreetMap');
for (const st of STATES) {
  console.log(`  ${st}`);
  extract(`${CACHE}/${NAMES[st]}-latest.osm.pbf`, `${OUT}/osm-${st}`, parkStates.includes(st) ? `${OUT}/parks.json` : undefined);
}
await concat(STATES.map(st => `${OUT}/osm-${st}/ohv.geojsonseq`), `${OUT}/osm.geojsonseq`);
await concat(STATES.map(st => `${OUT}/osm-${st}/roads.geojsonseq`), `${OUT}/roads-raw.geojsonseq`);
for (const st of parkStates) for (const f of readdirSync(`${OUT}/osm-${st}`).filter(f => f.startsWith('park-'))) cpSync(`${OUT}/osm-${st}/${f}`, `${OUT}/${f}`);

step('4. Forest Service and BLM routes, search and overview files');
node('data/build-trails.mjs', '--states', STATES.join(','), '--osm', `${OUT}/osm.geojsonseq`);
if (process.env.SUPABASE_ACCESS_TOKEN) node('data/match-rider-trails.mjs', `${OUT}/trails.geojsonseq`);
else console.log('  (rider-mapped trails not re-matched: no Supabase token given; fine for a new, empty database)');

step('5. Map tiles');
const T = `${OUT}/tiles`;
makeTiles(`${OUT}/trails.geojsonseq`, T, { layer: 'trails', minzoom: 5, maxzoom: 12 });
node('data/roads.mjs', `${OUT}/roads-raw.geojsonseq`, `${OUT}/roads.geojsonseq`);
makeTiles(`${OUT}/roads.geojsonseq`, `${T}/roads`, { layer: 'roads', minzoom: 12, maxzoom: 12, limit: false });
for (const f of ['meta.json', 'overview.geojson', 'names.json', 'parks.geojson']) cpSync(`${OUT}/${f}`, `${T}/${f}`);
cpSync(`${OUT}/names`, `${T}/names`, { recursive: true });

let files = 0, bytes = 0;
const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else { files++; bytes += statSync(p).size; } } };
walk(T);
writeFileSync(`${OUT}/build-summary.txt`, `${new Date().toISOString()} ${STATES.join(',')} files=${files} bytes=${bytes}\n`);
step(`Done: ${files.toLocaleString()} files, ${(bytes / 1e6).toFixed(0)} MB in ${T}`);
