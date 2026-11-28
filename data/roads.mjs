// Roads for routing only (Get me out can cross a road between trail systems): OpenStreetMap highways from trunk
// down to unclassified (county roads), with just the road type and name kept. Input/output: GeoJSON sequence.
//   node data/roads.mjs in.geojsonseq out.geojsonseq
import { createReadStream, createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
const [, , inFile, outFile] = process.argv;
const out = createWriteStream(outFile);
let n = 0;
for await (const line of createInterface({ input: createReadStream(inFile) })) {
  const s = line.replace(/^\x1e/, '').trim(); if (!s) continue;
  const f = JSON.parse(s); const p = f.properties ?? {};
  if (f.geometry?.type !== 'LineString') continue;
  const h = String(p.highway ?? '').replace('_link', '');
  out.write(JSON.stringify({ type: 'Feature', geometry: f.geometry, properties: { h, n: p.ref || p.name || undefined } }) + '\n'); n++;
}
await new Promise(r => out.end(r));
console.log(`roads: ${n}`);
