// Reads a state's OpenStreetMap extract (.osm.pbf from Geofabrik) and writes the ways TrailLink needs as GeoJSON
// sequences, the same files the old Linux tool (osmium) made. Plain Node, no packages: runs on Windows.
//   node data/osm.mjs <state.osm.pbf> <outdir> [<parks.json>]
// Writes <outdir>/ohv.geojsonseq   tracks and ATV/OHV ways (properties: all tags + "@id")
//        <outdir>/roads.geojsonseq trunk..unclassified roads for Get me out routing (properties: all tags)
//        <outdir>/park-<i>.geojsonseq  tracks/paths touching each OHV park's box (when parks.json is given)
// Two passes over the file: 1) find the ways we want and the points (nodes) they use, 2) read those points'
// positions, then write each way's line. Files from Geofabrik list all nodes before all ways, as this assumes.
import { closeSync, existsSync, openSync, readFileSync, readSync, writeSync, mkdirSync, fstatSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

// ------------------------------------------------------------------ minimal protobuf reading
class Pb {
  constructor(buf, start = 0, end = buf.length) { this.b = buf; this.p = start; this.end = end; }
  more() { return this.p < this.end; }
  varint() {
    const b = this.b; let v = 0, mul = 1, x;
    do { x = b[this.p++]; v += (x & 0x7f) * mul; mul *= 128; } while (x & 0x80);
    return v;
  }
  svarint() { const v = this.varint(); return v % 2 === 1 ? -(v + 1) / 2 : v / 2; } // zigzag, safe beyond 32 bits
  tag() { const t = this.varint(); return [Math.floor(t / 8), t & 7]; }
  bytes() { const n = this.varint(); const s = this.p; this.p += n; return [s, this.p]; }
  skip(wire) {
    if (wire === 0) this.varint(); else if (wire === 1) this.p += 8; else if (wire === 2) { const n = this.varint(); this.p += n; } else if (wire === 5) this.p += 4;
    else throw new Error(`bad protobuf wire type ${wire}`);
  }
  packed(signed, out = []) { const [s, e] = this.bytes(); const r = new Pb(this.b, s, e); while (r.more()) out.push(signed ? r.svarint() : r.varint()); return out; }
}

// ------------------------------------------------------------------ file blocks
function* blocks(path) {
  const fd = openSync(path, 'r'); const size = fstatSync(fd).size; let pos = 0;
  const len4 = Buffer.alloc(4);
  try {
    while (pos < size) {
      readSync(fd, len4, 0, 4, pos); pos += 4;
      const hl = len4.readUInt32BE(0); const hb = Buffer.alloc(hl); readSync(fd, hb, 0, hl, pos); pos += hl;
      let type = '', dsize = 0; const h = new Pb(hb);
      while (h.more()) { const [f, w] = h.tag(); if (f === 1) { const [s, e] = h.bytes(); type = hb.toString('utf8', s, e); } else if (f === 3) dsize = h.varint(); else h.skip(w); }
      const bb = Buffer.alloc(dsize); readSync(fd, bb, 0, dsize, pos); pos += dsize;
      if (type !== 'OSMData') continue;
      const b = new Pb(bb); let data = null;
      while (b.more()) { const [f, w] = b.tag(); if (f === 1) { const [s, e] = b.bytes(); data = bb.subarray(s, e); } else if (f === 3) { const [s, e] = b.bytes(); data = inflateSync(bb.subarray(s, e)); } else b.skip(w); }
      if (!data) throw new Error('unsupported compression in .osm.pbf (only zlib is handled)');
      yield data;
    }
  } finally { closeSync(fd); }
}

/** Decodes one PrimitiveBlock; calls onNodes(ids, lats, lons) for node groups and onWay(id, tags, refs) for ways. */
function readBlock(buf, { nodes, onNodes, onWay }) {
  const r = new Pb(buf); const strings = []; const groups = [];
  let gran = 100, latOff = 0, lonOff = 0;
  while (r.more()) {
    const [f, w] = r.tag();
    if (f === 1) { const [s, e] = r.bytes(); const st = new Pb(buf, s, e); while (st.more()) { const [ff, ww] = st.tag(); if (ff === 1) { const [a, z] = st.bytes(); strings.push(buf.toString('utf8', a, z)); } else st.skip(ww); } }
    else if (f === 2) groups.push(r.bytes());
    else if (f === 17) gran = r.varint(); else if (f === 19) latOff = r.varint(); else if (f === 20) lonOff = r.varint();
    else r.skip(w);
  }
  for (const [gs, ge] of groups) {
    const g = new Pb(buf, gs, ge);
    while (g.more()) {
      const [f, w] = g.tag();
      if (f === 2 && nodes) { // dense nodes
        const [s, e] = g.bytes(); const d = new Pb(buf, s, e); let ids = [], lats = [], lons = [];
        while (d.more()) { const [ff, ww] = d.tag(); if (ff === 1) ids = d.packed(true); else if (ff === 8) lats = d.packed(true); else if (ff === 9) lons = d.packed(true); else d.skip(ww); }
        let id = 0, lat = 0, lon = 0;
        for (let i = 0; i < ids.length; i++) { id += ids[i]; lat += lats[i]; lon += lons[i]; ids[i] = id; lats[i] = (latOff + gran * lat) * 1e-9; lons[i] = (lonOff + gran * lon) * 1e-9; }
        onNodes(ids, lats, lons);
      } else if (f === 1 && nodes) { // plain node (rare in extracts)
        const [s, e] = g.bytes(); const n = new Pb(buf, s, e); let id = 0, lat = 0, lon = 0;
        while (n.more()) { const [ff, ww] = n.tag(); if (ff === 1) id = n.svarint(); else if (ff === 8) lat = n.svarint(); else if (ff === 9) lon = n.svarint(); else n.skip(ww); }
        onNodes([id], [(latOff + gran * lat) * 1e-9], [(lonOff + gran * lon) * 1e-9]);
      } else if (f === 3 && onWay) {
        const [s, e] = g.bytes(); const wy = new Pb(buf, s, e); let id = 0, keys = [], vals = [], refs = [];
        while (wy.more()) { const [ff, ww] = wy.tag(); if (ff === 1) id = wy.varint(); else if (ff === 2) keys = wy.packed(false); else if (ff === 3) vals = wy.packed(false); else if (ff === 8) refs = wy.packed(true); else wy.skip(ww); }
        const tags = {}; for (let i = 0; i < keys.length; i++) tags[strings[keys[i]]] = strings[vals[i]];
        let ref = 0; for (let i = 0; i < refs.length; i++) { ref += refs[i]; refs[i] = ref; }
        onWay(id, tags, refs);
      } else g.skip(w);
    }
  }
}

// ------------------------------------------------------------------ what we keep (same rules as the old osmium filters)
const OK = /^(yes|designated|permissive)$/;
const ROADS = new Set(['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified']);
const PARK_WAYS = new Set(['track', 'path', 'bridleway', 'unclassified']);
const isOhv = t => t.highway === 'track' || OK.test(t.atv ?? '') || OK.test(t.ohv ?? '');
const isRoad = t => ROADS.has(t.highway);
const isParkWay = t => PARK_WAYS.has(t.highway);

/** Buffered line writer (fast, synchronous). */
class Out {
  constructor(path) { this.fd = openSync(path, 'w'); this.parts = []; this.size = 0; this.count = 0; }
  line(s) { this.parts.push(s, '\n'); this.size += s.length; this.count++; if (this.size > 1 << 20) this.flush(); }
  flush() { if (this.parts.length) writeSync(this.fd, this.parts.join('')); this.parts = []; this.size = 0; }
  close() { this.flush(); closeSync(this.fd); }
}

export function extract(pbf, outDir, parksFile) {
  mkdirSync(outDir, { recursive: true });
  const parks = parksFile && existsSync(parksFile) ? JSON.parse(readFileSync(parksFile, 'utf8')).map((p, i) => ({ i, box: p.box })).filter(p => p.box) : [];
  const t0 = Date.now();

  // Pass 1: the points used by the ways we want.
  let need = new Float64Array(1 << 22), nNeed = 0;
  const add = refs => {
    if (nNeed + refs.length > need.length) { const bigger = new Float64Array(Math.max(need.length * 2, nNeed + refs.length)); bigger.set(need.subarray(0, nNeed)); need = bigger; }
    for (const r of refs) need[nNeed++] = r;
  };
  for (const buf of blocks(pbf)) readBlock(buf, { onWay: (id, t, refs) => { if (t.area !== 'yes' && (isOhv(t) || isRoad(t) || (parks.length && isParkWay(t)))) add(refs); } });
  let ids = need.subarray(0, nNeed).sort();
  let u = 0; for (let i = 0; i < ids.length; i++) if (i === 0 || ids[i] !== ids[i - 1]) ids[u++] = ids[i];
  ids = ids.slice(0, u); need = null;
  console.log(`  pass 1: ${u.toLocaleString()} points needed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);

  // Pass 2: positions of those points, then each wanted way's line.
  const lat = new Float64Array(u).fill(NaN), lon = new Float64Array(u).fill(NaN);
  const find = id => { let lo = 0, hi = u - 1; while (lo <= hi) { const m = (lo + hi) >> 1; const v = ids[m]; if (v === id) return m; if (v < id) lo = m + 1; else hi = m - 1; } return -1; };
  let cursor = 0;
  const onNodes = (nid, la, lo) => {
    for (let i = 0; i < nid.length; i++) {
      const id = nid[i];
      // Nodes come in id order (Geofabrik files are sorted): walk forward through the sorted needed list.
      while (cursor < u && ids[cursor] < id) cursor++;
      if (cursor < u && ids[cursor] === id) { lat[cursor] = la[i]; lon[cursor] = lo[i]; }
    }
  };
  const ohv = new Out(`${outDir}/ohv.geojsonseq`), roads = new Out(`${outDir}/roads.geojsonseq`);
  const parkOut = new Map(parks.map(p => [p.i, new Out(`${outDir}/park-${p.i}.geojsonseq`)]));
  let missing = 0;
  const onWay = (id, t, refs) => {
    if (t.area === 'yes') return;
    const o = isOhv(t), r = isRoad(t), pk = parks.length && isParkWay(t);
    if (!o && !r && !pk) return;
    const coords = [];
    for (const ref of refs) {
      const k = find(ref); if (k < 0 || Number.isNaN(lat[k])) { missing++; continue; }
      const c = [+lon[k].toFixed(7), +lat[k].toFixed(7)];
      const last = coords[coords.length - 1]; if (!last || last[0] !== c[0] || last[1] !== c[1]) coords.push(c);
    }
    if (coords.length < 2) return;
    const geometry = { type: 'LineString', coordinates: coords };
    if (o) ohv.line(JSON.stringify({ type: 'Feature', geometry, properties: { '@id': id, ...t } }));
    if (r) roads.line(JSON.stringify({ type: 'Feature', geometry, properties: t }));
    if (pk) for (const p of parks) {
      const [w, s, e, n] = p.box;
      if (coords.some(([x, y]) => x >= w && x <= e && y >= s && y <= n)) parkOut.get(p.i).line(JSON.stringify({ type: 'Feature', geometry, properties: { '@id': id, ...t } }));
    }
  };
  for (const buf of blocks(pbf)) readBlock(buf, { nodes: true, onNodes, onWay });
  ohv.close(); roads.close();
  for (const [i, o] of parkOut) { o.close(); console.log(`  park ${i}: ${o.count} ways in its box`); }
  console.log(`  pass 2: ${ohv.count.toLocaleString()} tracks/OHV ways, ${roads.count.toLocaleString()} roads${missing ? `, ${missing} points missing` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s total)`);
  return { ohv: ohv.count, roads: roads.count };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , pbf, outDir, parks] = process.argv;
  if (!pbf || !outDir) { console.error('usage: node data/osm.mjs <state.osm.pbf> <outdir> [parks.json]'); process.exit(1); }
  extract(pbf, outDir, parks);
}
