// Looks up each park in data/<file> with OpenStreetMap's Nominatim (1 request a second, per its usage policy) and
// prints what it found: kind of place, outline size and centre. Used to check the park list before a build.
import { readFileSync } from 'node:fs';
const file = process.argv[2] ?? 'data/tx-ohv-parks.json';
const parks = JSON.parse(readFileSync(file, 'utf8'));
const UA = 'TrailLink trail-data build (github.com/JasonCowart/TrailLink)';
for (const p of parks) {
  if (p.addr) {
    const u = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(p.addr)}`;
    const c = await fetch(u).then(r => r.json()).catch(() => null);
    const m = c?.result?.addressMatches?.[0];
    console.log(`\n# ${p.name}  [census: ${p.addr}]  ${m ? `${m.coordinates.y.toFixed(4)},${m.coordinates.x.toFixed(4)}  ${m.matchedAddress}` : 'no match'}`);
  }
  for (const q of [p.q, ...(p.alt ?? [])].filter(Boolean)) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=us&q=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { 'user-agent': UA } }).then(r => r.json()).catch(e => ({ error: e.message }));
    await new Promise(r => setTimeout(r, 1100));
    const hits = Array.isArray(r) ? r : [];
    console.log(`\n# ${p.name}  [query: ${q}]  ${hits.length} hit(s)`);
    for (const h of hits) {
      const [s, n, w, e] = h.boundingbox.map(Number);
      const km = (Math.abs(e - w) * 94) .toFixed(1) + 'x' + (Math.abs(n - s) * 111).toFixed(1) + ' km';
      console.log(`  ${h.osm_type}/${h.osm_id} ${h.category}=${h.type}  ${(+h.lat).toFixed(4)},${(+h.lon).toFixed(4)}  box ${km}  ${h.display_name.slice(0, 110)}`);
    }
    if (hits.length) break;
  }
}
