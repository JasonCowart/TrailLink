// Builds TrailLink's trail layer for the launch states from public sources.
// Runs in GitHub Actions (needs internet). Output: data/out/trails.geojsonseq (one feature per line) + meta.json.
//
//   Forest Service MVUM roads + trails  (legal motor-vehicle routes, vehicle classes, season dates)
//   BLM GTLF routes managed for public motorized use  (OHV designation, allowed vehicles)
//   OpenStreetMap tracks and OHV ways  (community data, fills gaps; NOT a legal designation)
//
// Usage: node data/build-trails.mjs [--states CO,UT] [--osm path/to/osm.geojsonseq]
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : d; };
const STATES = arg('states', 'CO,UT,TX').split(',');
const OSM_FILE = arg('osm', '');
const OUT = fileURLToPath(new URL('./out/', import.meta.url)); // works on Windows too
mkdirSync(OUT, { recursive: true });

// State bounding boxes (west, south, east, north). Agency data is clipped by bbox; BLM is also filtered by state code.
const BBOX = {
  CO: [-109.06, 36.99, -102.04, 41.01],
  UT: [-114.06, 36.99, -109.04, 42.01],
  AZ: [-114.82, 31.33, -109.04, 37.01],
  NV: [-120.01, 35.0, -114.04, 42.01],
  NM: [-109.06, 31.33, -103.0, 37.01],
  WY: [-111.06, 40.99, -104.05, 45.01],
  ID: [-117.25, 41.99, -111.04, 49.01],
  TX: [-106.65, 25.83, -93.5, 36.51],
};

const MVUM = 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_MVUM_01/MapServer';
const BLM = 'https://gis.blm.gov/arcgis/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer';

// ------------------------------------------------------------------ ArcGIS download helpers
async function getJson(url, body, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, body ? { method: 'POST', body: new URLSearchParams(body), headers: { 'content-type': 'application/x-www-form-urlencoded' } } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise(r => setTimeout(r, 2000 * i));
    }
  }
}

/** Every feature of a layer inside a bbox, fetched by object-id chunks (works whether or not the server pages). */
async function* arcgisFeatures(layerUrl, bbox, where = '1=1', outFields = '*') {
  const geom = { geometry: bbox.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' };
  const ids = await getJson(`${layerUrl}/query`, { ...geom, where, returnIdsOnly: 'true', f: 'json' });
  const all = (ids.objectIds ?? []).sort((a, b) => a - b);
  console.log(`  ${layerUrl.split('/').slice(-1)[0]}: ${all.length} features`);
  for (let i = 0; i < all.length; i += 400) {
    const fc = await getJson(`${layerUrl}/query`, {
      objectIds: all.slice(i, i + 400).join(','), outFields, outSR: '4326', returnGeometry: 'true', f: 'geojson',
      geometryPrecision: '6', maxAllowableOffset: '0.00002',
    });
    for (const f of fc.features ?? []) if (f.geometry) yield f;
  }
}

// ------------------------------------------------------------------ normalising
const yes = v => v != null && String(v).trim() !== '' && !/^(closed|no|n|null|none|0)$/i.test(String(v).trim());
const clean = v => (v == null ? undefined : String(v).trim() || undefined);
// Title-case ALL-CAPS names, but leave route codes (anything with a digit) as they are: "BLM T6102E", "FS 412".
const title = s => s && (/\d/.test(s) ? s.toUpperCase() : s.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()));
const YEAR_ROUND = /^0?1\/0?1\s*-\s*12\/31$/;
const BLM_VEHICLES = {
  ALL_MOTO_VEH: 'All motorized vehicles', MTC_ATV_SHARED: 'Motorcycles and ATVs', MTC_ONLY: 'Motorcycles only', ATV_ONLY: 'ATVs only',
  UTV_ATV_MTC: 'UTVs, ATVs and motorcycles', HIGHWAY_LEGAL: 'Highway-legal vehicles', FOUR_WD: '4WD vehicles', '4WD': '4WD vehicles',
};
const blmVehicles = v => { if (!v || /^unk/i.test(v)) return undefined; const k = v.toUpperCase(); return BLM_VEHICLES[k] ?? title(v.replace(/_/g, ' ')); };

/** utv: 'open' (any width), 'narrow' (only vehicles 50" or less), 'limited' (open with restrictions), 'closed', 'unknown'. */
function fromMvum(p, kind) {
  const wide = yes(p.other_ohv_gt50inches) || yes(p.fourwd_gt50inches);
  const narrow = yes(p.other_ohv_lt50inches) || yes(p.atv);
  const rawDates = clean(p.other_ohv_gt50_datesopen) ?? clean(p.fourwd_gt50_datesopen) ?? clean(p.other_ohv_lt50_datesopen) ?? clean(p.atv_datesopen)
    ?? clean(p.highclearancevehicle_datesopen) ?? clean(p.passengervehicle_datesopen);
  const yearRound = !rawDates || YEAR_ROUND.test(rawDates);
  const dates = rawDates ? (yearRound ? 'Open all year' : `Open ${rawDates}`) : undefined;
  const streetOnly = !wide && !narrow && (yes(p.passengervehicle) || yes(p.highclearancevehicle));
  const vehicles = [
    yes(p.passengervehicle) && 'Passenger cars',
    yes(p.highclearancevehicle) && 'High-clearance vehicles',
    wide && 'UTVs/OHVs over 50"',
    yes(p.other_ohv_lt50inches) && 'OHVs 50" or less',
    yes(p.atv) && 'ATVs',
    yes(p.motorcycle) && 'Motorcycles',
  ].filter(Boolean);
  const route = clean(p.id) ?? clean(p.rte_cn) ?? String(p.objectid);
  return {
    tid: `USFS:${clean(p.securityid) ?? clean(p.adminorg) ?? ''}:${route}`,
    src: 'USFS', kind,
    name: clean(p.name) ? title(p.name) : undefined,
    num: clean(p.id),
    unit: [clean(p.forestname), clean(p.districtname)].filter(Boolean).join(' · ') || undefined,
    // MVUM roads open only to passenger and high-clearance vehicles are for highway-legal vehicles (a street-legal UTV may qualify).
    utv: wide ? 'open' : narrow ? 'narrow' : streetOnly ? 'street' : vehicles.length ? 'closed' : 'unknown',
    seasonal: !yearRound,
    dates,
    vehicles: vehicles.join(', ') || undefined,
  };
}

function fromBlm(p, kind) {
  const dsg = String(p.PLAN_OHV_ROUTE_DSGNTN ?? '').toUpperCase();
  const allowedRaw = clean(p.PLAN_ALLOW_MODE_TRNSPRT);
  const allowed = allowedRaw && !/^unk/i.test(allowedRaw) ? allowedRaw : undefined;
  const lim = clean(p.OHV_ROUTE_DSGNTN_LIM);
  const explain = clean(p.OHV_DSGNTN_LIM_EXPLAIN);
  const utvNamed = allowed ? /UTV|SIDE|OHV|4WD|4X4|ALL/i.test(allowed) : false;
  const atvOnly = allowed ? /ATV|MOTORCYCLE|SINGLE/i.test(allowed) && !utvNamed : false;
  const nm = clean(p.ROUTE_PRMRY_NM);
  return {
    tid: nm ? `BLM:${clean(p.ADMIN_ST) ?? ''}:${nm.toUpperCase()}` : `BLM:${clean(p.GlobalID) ?? clean(p.Original_GlobalID) ?? p.OBJECTID}`,
    src: 'BLM', kind,
    name: clean(p.ROUTE_PRMRY_NM) ? title(p.ROUTE_PRMRY_NM) : undefined,
    num: clean(p.ROUTE_PLAN_ID),
    unit: `BLM ${clean(p.ADMIN_ST) ?? ''}`.trim(),
    utv: dsg === 'CLOSED' ? 'closed' : dsg === 'OPEN' ? (atvOnly ? 'narrow' : 'open') : dsg === 'LIMITED' ? (atvOnly ? 'narrow' : 'limited') : 'unknown',
    seasonal: /SEASON/i.test(lim ?? '') || /season/i.test(explain ?? ''),
    dates: /^(no|none|n|unk.*)$/i.test(clean(p.PLAN_SEASON_RSTRCT_CODE) ?? 'no') ? undefined : clean(p.PLAN_SEASON_RSTRCT_CODE),
    vehicles: blmVehicles(allowed),
    note: [lim && title(lim), explain].filter(Boolean).join(': ') || undefined,
  };
}

function fromOsm(p) {
  const access = (p.atv ?? p.ohv ?? p.motor_vehicle ?? p.access ?? '').toLowerCase();
  return {
    tid: `OSM:${p['@id'] ?? ''}`,
    src: 'OSM', kind: p.highway === 'track' ? 'road' : 'trail',
    name: clean(p.name), num: clean(p.ref),
    utv: /^(no|private)$/.test(access) ? 'closed' : 'unknown',
    note: [p.tracktype && `Track grade ${p.tracktype.replace('grade', '')}`, p.surface && `Surface: ${p.surface}`, clean(p.width) && `Width: ${p.width}`].filter(Boolean).join(' · ') || undefined,
  };
}

// ------------------------------------------------------------------ main
const out = createWriteStream(`${OUT}trails.geojsonseq`);
const counts = {};
// Overview for zoomed-out maps: trails binned into ~5 km cells, one dot per cell with how many routes it holds.
const CELL = 0.05;
const cells = new Map();
function midpoint(geometry) {
  const line = geometry.type === 'MultiLineString' ? geometry.coordinates.reduce((a, b) => (b.length > a.length ? b : a), []) : geometry.coordinates;
  return line?.length ? line[Math.floor(line.length / 2)] : null;
}
// Search index: named routes grouped by name within ~0.5° (so a long road split into many pieces is one result).
const names = new Map();
function bboxOf(geometry) {
  const lines = geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates];
  let w = 180, s = 90, e = -180, n = -90;
  for (const l of lines) for (const [x, y] of l) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}
const emit = (geometry, props) => {
  for (const k of Object.keys(props)) if (props[k] === undefined || props[k] === false) delete props[k];
  const label = props.name || props.num;
  if (label && geometry?.coordinates?.length) {
    const b = bboxOf(geometry), key = `${String(label).toLowerCase()}|${Math.floor(b[0] * 2)}:${Math.floor(b[1] * 2)}`;
    const r = names.get(key);
    if (r) { r[1] = Math.min(r[1], b[0]); r[2] = Math.min(r[2], b[1]); r[3] = Math.max(r[3], b[2]); r[4] = Math.max(r[4], b[3]); }
    else names.set(key, [props.name && props.num && !String(props.name).includes(props.num) ? `${props.name} (${props.num})` : label, ...b, props.tid ?? '', props.utv ?? '']);
  }
  out.write(JSON.stringify({ type: 'Feature', geometry, properties: props }) + '\n');
  counts[props.src] = (counts[props.src] ?? 0) + 1;
  const m = midpoint(geometry);
  if (m) {
    const key = `${Math.floor(m[0] / CELL)}:${Math.floor(m[1] / CELL)}`;
    const c = cells.get(key) ?? { x: 0, y: 0, n: 0, legal: 0 };
    c.x += m[0]; c.y += m[1]; c.n++;
    if (props.src !== 'OSM' && (props.utv === 'open' || props.utv === 'limited')) c.legal++;
    cells.set(key, c);
  }
};

for (const st of STATES) {
  const bbox = BBOX[st];
  if (!bbox) throw new Error(`No bbox for ${st}`);
  console.log(`== ${st}`);
  // Forest Service: layer 1 = roads, 2 = trails. Neighbouring states' routes inside the bbox are kept too (harmless).
  for (const [layer, kind] of [[1, 'road'], [2, 'trail']]) {
    for await (const f of arcgisFeatures(`${MVUM}/${layer}`, bbox)) emit(f.geometry, fromMvum(f.properties, kind));
  }
  // BLM: 0/1 = roads (public / limited public motorized), 2/3 = trails (public / limited public motorized).
  for (const [layer, kind] of [[0, 'road'], [1, 'road'], [2, 'trail'], [3, 'trail']]) {
    try {
      for await (const f of arcgisFeatures(`${BLM}/${layer}`, bbox, `ADMIN_ST = '${st}'`)) emit(f.geometry, fromBlm(f.properties, kind));
    } catch (e) { console.warn(`  BLM layer ${layer} skipped: ${e.message}`); }
  }
}

// ------------------------------------------------------------------ mostly-private states
// In states that are mostly private land (Texas), OpenStreetMap "tracks" are mainly farm and ranch tracks: pieces
// in the middle of fields that go nowhere and that nobody may ride. There we keep an OpenStreetMap way only if it
// is tagged for ATVs/OHVs (usually inside an OHV park) or lies on National Forest System land (Forest Service
// ownership polygons; national forests in Texas are checkerboarded with private land, so the proclaimed boundary
// isn't enough). Official Forest Service and BLM routes are always kept. Public-land states are unchanged.
const PRIVATE_STATES = { TX: [[-106.65, 25.83, -103.05, 32.0], [-103.05, 25.83, -94.0, 33.9], [-103.05, 33.9, -100.0, 36.5]] };
const privateBoxes = STATES.flatMap(st => PRIVATE_STATES[st] ?? []);
const inBoxes = (x, y, boxes) => boxes.some(([w, s, e, n]) => x >= w && x <= e && y >= s && y <= n);
// Candidate Forest Service ownership layers, tried in order (service names change now and then).
const FS_LAND = [
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_01/MapServer/0',
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_SurfaceOwnership_01/MapServer/0',
  'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_ForestSystemBoundaries_01/MapServer/0',
];
const publicRings = []; // [w, s, e, n, ring][]
async function loadPublicLand(box) {
  for (const url of FS_LAND) {
    try {
      const geom = { geometry: box.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' };
      const ids = await getJson(`${url}/query`, { ...geom, where: '1=1', returnIdsOnly: 'true', f: 'json' }, 2);
      const all = (ids.objectIds ?? []).sort((a, b) => a - b);
      if (!all.length) { console.log(`  ${url.split('/').slice(-3, -2)[0]}: none here`); return true; }
      for (let i = 0; i < all.length; i += 200) {
        const fc = await getJson(`${url}/query`, { objectIds: all.slice(i, i + 200).join(','), outFields: 'OBJECTID', outSR: '4326', returnGeometry: 'true', f: 'geojson', geometryPrecision: '5', maxAllowableOffset: '0.0003' });
        for (const f of fc.features ?? []) {
          const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
          for (const poly of polys) for (const ring of poly) {
            let w = 180, e = -180, s = 90, n = -90;
            for (const [x, y] of ring) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
            publicRings.push([w, s, e, n, ring]);
          }
        }
      }
      console.log(`  public land from ${url.split('/').slice(-3, -2)[0]}: ${all.length} areas, ${publicRings.length} rings so far`);
      return true;
    } catch (e) { console.warn(`  ${url.split('/').slice(-3, -2)[0]} not usable: ${String(e.message).slice(0, 120)}`); }
  }
  return false;
}
// Even-odd over all rings: holes (private inholdings) cancel out.
function onPublicLand(x, y) {
  let inside = false;
  for (const [w, s, e, n, ring] of publicRings) {
    if (x < w || x > e || y < s || y > n) continue;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
const OHV_OK = /^(yes|designated|permissive)$/i;
const privateCount = { kept_tagged: 0, kept_public: 0, dropped: 0 };
let publicLandOk = true;
if (privateBoxes.length) {
  console.log('== Public land (for mostly-private states)');
  for (const box of privateBoxes) publicLandOk = (await loadPublicLand(box)) && publicLandOk;
  if (!publicLandOk) console.warn('::warning::Forest Service land layer unavailable: in mostly-private states only OHV-tagged OpenStreetMap ways are kept');
}
function keepOsm(f) {
  const line = f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
  const mid = line[Math.floor(line.length / 2)];
  if (!mid || !inBoxes(mid[0], mid[1], privateBoxes)) return true;
  const p = f.properties ?? {};
  if (p.highway !== 'track' || OHV_OK.test(p.atv ?? '') || OHV_OK.test(p.ohv ?? '')) { privateCount.kept_tagged++; return true; }
  // On public land if most of a handful of points along it are.
  const step = Math.max(1, Math.floor(line.length / 6)); let on = 0, n = 0;
  for (let i = 0; i < line.length; i += step) { n++; if (onPublicLand(line[i][0], line[i][1])) on++; }
  if (on * 2 >= n && on > 0) { privateCount.kept_public++; return true; }
  privateCount.dropped++; return false;
}

// ------------------------------------------------------------------ OHV parks (mostly-private states)
// Hand-checked park list (data/<st>-ohv-parks.json → data/out/parks.json with outlines, by data/parks.mjs). Every
// park becomes a marker (parks.geojson + search); parks with an outline or radius also get the OpenStreetMap
// tracks and paths inside it (cut out by the workflow into data/out/park-<i>.geojsonseq), labelled with the park.
const parkTids = new Set();
const parkPoints = [];
const PARKS_FILE = `${OUT}parks.json`;
function inOutline(x, y, p) {
  if (p.outline) {
    const polys = p.outline.type === 'Polygon' ? [p.outline.coordinates] : p.outline.coordinates;
    let inside = false;
    for (const poly of polys) for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  if (p.r) return Math.hypot((x - p.lon) * 111000 * Math.cos(p.lat * Math.PI / 180), (y - p.lat) * 111000) <= p.r;
  return false;
}
if (existsSync(PARKS_FILE)) {
  console.log('== OHV parks');
  const parks = JSON.parse(readFileSync(PARKS_FILE, 'utf8'));
  for (const [i, p] of parks.entries()) {
    let n = 0;
    const f = `${OUT}park-${i}.geojsonseq`;
    if (p.box && existsSync(f)) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        const t = line.replace(/^\x1e/, '').trim(); if (!t) continue;
        const ft = JSON.parse(t);
        if (ft.geometry?.type !== 'LineString') continue;
        const c = ft.geometry.coordinates, mid = c[Math.floor(c.length / 2)];
        if (!inOutline(mid[0], mid[1], p)) continue;
        const props = fromOsm(ft.properties ?? {});
        if (parkTids.has(props.tid)) continue;
        props.unit = p.name;
        props.utv = p.utv ? 'limited' : 'narrow';
        props.note = [`${p.type === 'public' ? 'Public OHV area: Texas OHV decal required' : 'Private park: day fee, waiver and park rules'}. ${p.vehicles}.`, props.note].filter(Boolean).join(' ');
        parkTids.add(props.tid); emit(ft.geometry, props); n++;
      }
    }
    const [w, s, e, nn] = p.box ?? [p.lon - 0.01, p.lat - 0.01, p.lon + 0.01, p.lat + 0.01];
    names.set(`park|${i}`, [p.name, w, s, e, nn, `PARK:${i}`, 'park']);
    parkPoints.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: { id: i, name: p.name, type: p.type, utv: p.utv ? 1 : 0, vehicles: p.vehicles, addr: p.addr ?? '', trails: n, box: [w, s, e, nn].map(v => +v.toFixed(5)).join(',') } });
    console.log(`  ${p.name}: ${n} trail pieces${p.outline ? ' (outline)' : p.r ? ` (within ${p.r} m)` : ' (marker only)'}`);
  }
}
writeFileSync(`${OUT}parks.geojson`, JSON.stringify({ type: 'FeatureCollection', features: parkPoints }));

if (OSM_FILE && existsSync(OSM_FILE)) {
  console.log('== OpenStreetMap');
  const rl = createInterface({ input: createReadStream(OSM_FILE) });
  for await (const line of rl) {
    const s = line.replace(/^\x1e/, '').trim();
    if (!s) continue;
    const f = JSON.parse(s);
    if (parkTids.has(`OSM:${f.properties?.['@id'] ?? ''}`)) continue; // already added with its park
    if ((f.geometry?.type === 'LineString' || f.geometry?.type === 'MultiLineString') && keepOsm(f)) emit(f.geometry, fromOsm(f.properties ?? {}));
  }
  if (privateBoxes.length) console.log(`  mostly-private states: kept ${privateCount.kept_tagged} OHV-tagged, ${privateCount.kept_public} on Forest Service land; dropped ${privateCount.dropped} farm/ranch tracks`);
}

await new Promise(r => out.end(r));
writeFileSync(`${OUT}overview.geojson`, JSON.stringify({
  type: 'FeatureCollection',
  features: [...cells.values()].map(c => ({
    type: 'Feature',
    properties: { n: c.n, legal: c.legal },
    geometry: { type: 'Point', coordinates: [+(c.x / c.n).toFixed(4), +(c.y / c.n).toFixed(4)] },
  })),
}));
console.log(`overview: ${cells.size} dots`);
writeFileSync(`${OUT}names.json`, JSON.stringify([...names.values()].map(r => [r[0], ...r.slice(1, 5).map(v => +v.toFixed(4)), r[5], r[6]]))); // older app versions
// Search index in 2° squares, compact text (one route per line, tab-separated): name, west, south (×10⁴),
// width, height (×10⁴), short id (o: OSM, f: USFS, b: BLM, p: park), access letter. The app loads the squares
// around the rider first and the rest only on request.
const ACCESS = { open: 'o', limited: 'l', narrow: 'n', street: 's', closed: 'c', unknown: '', park: 'p' };
const SHORT = [['OSM:', 'o:'], ['USFS:', 'f:'], ['BLM:', 'b:'], ['PARK:', 'p:']];
const cellsOut = new Map();
for (const r of names.values()) {
  const [nm, w, s0, e, n] = r;
  const key = `${Math.floor((w + e) / 4)}_${Math.floor((s0 + n) / 4)}`;
  let tid = String(r[5] ?? ''); for (const [a, b] of SHORT) if (tid.startsWith(a)) { tid = b + tid.slice(a.length); break; }
  const line = [String(nm).replace(/[\t\n]/g, ' '), Math.round(w * 1e4), Math.round(s0 * 1e4), Math.round((e - w) * 1e4), Math.round((n - s0) * 1e4), tid, ACCESS[r[6]] ?? ''].join('\t');
  (cellsOut.get(key) ?? cellsOut.set(key, []).get(key)).push(line);
}
mkdirSync(`${OUT}names`, { recursive: true });
const index = {};
for (const [k, lines] of cellsOut) { writeFileSync(`${OUT}names/${k}.tsv`, lines.join('\n')); index[k] = lines.length; }
writeFileSync(`${OUT}names/index.json`, JSON.stringify(index));
console.log(`search squares: ${cellsOut.size}`);
console.log(`search index: ${names.size} named routes`);
const meta = { built: new Date().toISOString(), states: STATES, counts, sources: {
  USFS: 'USDA Forest Service Motor Vehicle Use Map (EDW_MVUM_01)',
  BLM: 'BLM National GTLF Public Display (routes managed for public motorized use)',
  OSM: 'OpenStreetMap contributors (ODbL), via Geofabrik',
} };
writeFileSync(`${OUT}meta.json`, JSON.stringify(meta, null, 2));
console.log(JSON.stringify(meta, null, 2));
if (!counts.USFS && !counts.BLM) { console.error('No agency data downloaded'); process.exit(1); }
