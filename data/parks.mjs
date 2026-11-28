// OHV parks for mostly-private states (data/<state>-ohv-parks.json, hand-checked): outlines and the boxes to cut
// their trails out of the state's OpenStreetMap extract.
//   node data/parks.mjs boxes data/tx-ohv-parks.json   → writes data/out/parks.json (with outlines), prints "i w,s,e,n"
// Outline: the park's OpenStreetMap area (looked up by id), else a circle of r meters around the point. Parks with
// neither only get a marker on the map (no trails from the data; riders can record and add them).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [, , mode, file] = process.argv;
const parks = JSON.parse(readFileSync(file, 'utf8'));
const UA = 'TrailLink trail-data build (github.com/JasonCowart/TrailLink)';
mkdirSync('data/out', { recursive: true });
if (mode === 'boxes') {
  for (const [i, p] of parks.entries()) {
    if (p.osm) {
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/lookup?format=geojson&polygon_geojson=1&osm_ids=${p.osm}`, { headers: { 'user-agent': UA } }).then(r => r.json());
        const g = r.features?.[0]?.geometry;
        if (g?.type === 'Polygon' || g?.type === 'MultiPolygon') p.outline = g;
      } catch (e) { console.error(`${p.name}: outline lookup failed (${e.message})`); }
      await new Promise(r => setTimeout(r, 1100));
    }
    let w, s, e, n;
    if (p.outline) {
      const pts = (p.outline.type === 'Polygon' ? [p.outline.coordinates] : p.outline.coordinates).flat(2);
      w = Math.min(...pts.map(q => q[0])); e = Math.max(...pts.map(q => q[0])); s = Math.min(...pts.map(q => q[1])); n = Math.max(...pts.map(q => q[1]));
    } else if (p.r) {
      const dy = p.r / 111000, dx = p.r / (111000 * Math.cos(p.lat * Math.PI / 180));
      w = p.lon - dx; e = p.lon + dx; s = p.lat - dy; n = p.lat + dy;
    } else continue;
    p.box = [w, s, e, n];
    console.log(`${i} ${[w, s, e, n].map(v => v.toFixed(5)).join(',')}`);
  }
  writeFileSync('data/out/parks.json', JSON.stringify(parks));
  console.error(`parks: ${parks.length}, with an outline ${parks.filter(p => p.outline).length}, with a radius ${parks.filter(p => !p.outline && p.r).length}`);
}
