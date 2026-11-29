// RainViewer: which zoom levels and colour schemes the free tiles allow (status + size of a tile over Kansas/Texas).
const m = await fetch('https://api.rainviewer.com/public/weather-maps.json').then(r => r.json());
const last = m.radar.past.at(-1);
const tile = (z, lon, lat) => { const n = 2 ** z, x = Math.floor((lon + 180) / 360 * n), r = lat * Math.PI / 180, y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); return [z, x, y]; };
for (const z of [5, 6, 7, 8, 9, 10]) for (const c of [2, 4, 6, 8]) {
  const [zz, x, y] = tile(z, -99.3, 37.6);
  const u = `${m.host}${last.path}/256/${zz}/${x}/${y}/${c}/1_1.png`;
  const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer());
  console.log(`z${z} colour ${c}: HTTP ${r.status} ${r.headers.get('content-type')} ${b.length} bytes ${r.headers.get('access-control-allow-origin') ? 'CORS' : ''} ${r.status !== 200 ? b.toString().slice(0, 100) : ''}`);
}
